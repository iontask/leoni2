/**
 * LEONI QualiTrack - Stockage Binaire IndexedDB (Phase 4)
 *
 * Implémentation de `IBinaryDocumentStore` pour déplacer les documents binaires
 * (PDF, images, vidéos de démonstration) hors de localStorage.
 *
 * GARANTIES :
 * - Identifiants opaques générés aléatoirement (JAMAIS de CIN ni de nom dans les clés IndexedDB).
 * - Aucune retombée silencieuse sur localStorage / base64 en cas d'indisponibilité ou d'erreur IndexedDB.
 * - Gestion traçable du cycle de vie des Object URLs (`createObjectURL` / `revokeObjectURL`).
 * - Implémentation `InMemoryBinaryDocumentStore` fournie pour les tests unitaires déterministes.
 */

import { IBinaryDocumentStore } from './types';
import { BinaryDocumentStoredMetadata } from '../types/documents';
import { sanitizeDisplayFileName } from '../services/documentValidationService';

export const BINARY_DB_NAME = 'leoni_qualitrack_binary_docs_v1';
export const BINARY_STORE_NAME = 'documents';
export const BINARY_DB_VERSION = 1;

export class BinaryStorageUnavailableError extends Error {
  public readonly code = 'BINARY_STORAGE_UNAVAILABLE';
  constructor(message?: string) {
    super(
      message ||
        'Le stockage binaire local (IndexedDB) est indisponible ou a refusé l’écriture. Aucun repli base64 en localStorage n’a été effectué ; le document n’a pas été enregistré.'
    );
    this.name = 'BinaryStorageUnavailableError';
  }
}

/**
 * Génère un identifiant opaque sans aucune donnée personnelle (ni CIN, ni nom, ni matricule).
 */
export function generateOpaqueBinaryId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `bin-${crypto.randomUUID()}`;
  }
  const randA = Math.random().toString(36).slice(2, 10);
  const randB = Math.random().toString(36).slice(2, 10);
  return `bin-${Date.now().toString(36)}-${randA}-${randB}`;
}

interface StoredBinaryRecord {
  documentId: string;
  blob: Blob;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
  technicalFingerprint?: string;
  storedAt: string;
}

/**
 * Implémentation navigateur sur IndexedDB.
 */
export class IndexedDbBinaryDocumentStore implements IBinaryDocumentStore {
  private dbPromise: Promise<IDBDatabase> | null = null;
  private readonly dbName: string;

  constructor(dbName: string = BINARY_DB_NAME) {
    this.dbName = dbName;
  }

  public isSupported(): boolean {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  }

  private openDatabase(): Promise<IDBDatabase> {
    if (!this.isSupported()) {
      return Promise.reject(
        new BinaryStorageUnavailableError(
          'IndexedDB n’est pas disponible dans ce navigateur. Impossible d’enregistrer le document binaire (aucun repli localStorage).'
        )
      );
    }

    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      try {
        const request = indexedDB.open(this.dbName, BINARY_DB_VERSION);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(BINARY_STORE_NAME)) {
            db.createObjectStore(BINARY_STORE_NAME, { keyPath: 'documentId' });
          }
        };
        request.onsuccess = () => {
          const db = request.result;
          db.onversionchange = () => {
            db.close();
            this.dbPromise = null;
          };
          resolve(db);
        };
        request.onerror = () => {
          this.dbPromise = null;
          reject(
            new BinaryStorageUnavailableError(
              `Impossible d’ouvrir IndexedDB : ${request.error?.message || 'accès refusé'}.`
            )
          );
        };
        request.onblocked = () => {
          this.dbPromise = null;
          reject(
            new BinaryStorageUnavailableError(
              'Ouverture IndexedDB bloquée par un autre onglet. Fermez les autres onglets ou réessayez.'
            )
          );
        };
      } catch (err) {
        this.dbPromise = null;
        reject(
          new BinaryStorageUnavailableError(
            err instanceof Error ? err.message : 'Erreur lors de l’initialisation IndexedDB.'
          )
        );
      }
    });

    return this.dbPromise;
  }

  public async putDocument(
    documentId: string,
    blob: Blob,
    metadata: BinaryDocumentStoredMetadata
  ): Promise<void> {
    const db = await this.openDatabase();
    const record: StoredBinaryRecord = {
      documentId,
      blob,
      mimeType: metadata.mimeType || blob.type || 'application/octet-stream',
      fileName: sanitizeDisplayFileName(metadata.fileName),
      sizeBytes: blob.size,
      technicalFingerprint: metadata.technicalFingerprint,
      storedAt: metadata.storedAt || new Date().toISOString()
    };

    return new Promise<void>((resolve, reject) => {
      try {
        const tx = db.transaction(BINARY_STORE_NAME, 'readwrite');
        const store = tx.objectStore(BINARY_STORE_NAME);
        store.put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => {
          reject(
            new BinaryStorageUnavailableError(
              `Échec d’écriture dans IndexedDB : ${tx.error?.message || 'quota ou accès refusé'}. Le document n’a pas été enregistré.`
            )
          );
        };
        tx.onabort = () => {
          reject(
            new BinaryStorageUnavailableError(
              `Transaction IndexedDB annulée : ${tx.error?.message || 'espace disque saturé ou refus navigateur'}.`
            )
          );
        };
      } catch (err) {
        reject(
          new BinaryStorageUnavailableError(
            err instanceof Error ? err.message : 'Erreur d’écriture IndexedDB.'
          )
        );
      }
    });
  }

  public async getDocument(
    documentId: string
  ): Promise<{
    blob: Blob;
    mimeType: string;
    fileName: string;
    sizeBytes?: number;
    technicalFingerprint?: string;
    storedAt?: string;
  } | null> {
    const db = await this.openDatabase();
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(BINARY_STORE_NAME, 'readonly');
        const store = tx.objectStore(BINARY_STORE_NAME);
        const req = store.get(documentId);
        req.onsuccess = () => {
          const rec = req.result as StoredBinaryRecord | undefined;
          if (!rec || !rec.blob) {
            resolve(null);
            return;
          }
          resolve({
            blob: rec.blob,
            mimeType: rec.mimeType,
            fileName: rec.fileName,
            sizeBytes: rec.sizeBytes,
            technicalFingerprint: rec.technicalFingerprint,
            storedAt: rec.storedAt
          });
        };
        req.onerror = () => {
          reject(
            new BinaryStorageUnavailableError(
              `Erreur de lecture IndexedDB : ${req.error?.message || 'inconnue'}.`
            )
          );
        };
      } catch (err) {
        reject(
          new BinaryStorageUnavailableError(
            err instanceof Error ? err.message : 'Erreur de lecture IndexedDB.'
          )
        );
      }
    });
  }

  public async hasDocument(documentId: string): Promise<boolean> {
    try {
      const doc = await this.getDocument(documentId);
      return doc !== null;
    } catch {
      return false;
    }
  }

  public async deleteDocument(documentId: string): Promise<void> {
    const db = await this.openDatabase();
    return new Promise<void>((resolve, reject) => {
      try {
        const tx = db.transaction(BINARY_STORE_NAME, 'readwrite');
        const store = tx.objectStore(BINARY_STORE_NAME);
        store.delete(documentId);
        tx.oncomplete = () => resolve();
        tx.onerror = () =>
          reject(
            new BinaryStorageUnavailableError(
              `Erreur de suppression IndexedDB : ${tx.error?.message || 'inconnue'}.`
            )
          );
      } catch (err) {
        reject(
          new BinaryStorageUnavailableError(
            err instanceof Error ? err.message : 'Erreur de suppression IndexedDB.'
          )
        );
      }
    });
  }

  public async listDocumentIds(): Promise<string[]> {
    const db = await this.openDatabase();
    return new Promise<string[]>((resolve, reject) => {
      try {
        const tx = db.transaction(BINARY_STORE_NAME, 'readonly');
        const store = tx.objectStore(BINARY_STORE_NAME);
        const req = store.getAllKeys();
        req.onsuccess = () => resolve((req.result as string[]) || []);
        req.onerror = () => reject(new BinaryStorageUnavailableError('Erreur listage IndexedDB.'));
      } catch (err) {
        reject(
          new BinaryStorageUnavailableError(
            err instanceof Error ? err.message : 'Erreur listage IndexedDB.'
          )
        );
      }
    });
  }
}

/**
 * Implémentation en mémoire pour tests unitaires déterministes (sans dépendre d'IndexedDB natif Node).
 */
export class InMemoryBinaryDocumentStore implements IBinaryDocumentStore {
  private readonly records = new Map<string, StoredBinaryRecord>();
  public failWrites = false;
  public failReads = false;
  public failAfterWritesCount: number | null = null;
  private writeCounter = 0;

  public async putDocument(
    documentId: string,
    blob: Blob,
    metadata: BinaryDocumentStoredMetadata
  ): Promise<void> {
    if (this.failWrites) {
      throw new BinaryStorageUnavailableError(
        'Écriture IndexedDB simulée en échec (test indisponibilité).'
      );
    }
    if (this.failAfterWritesCount !== null && this.writeCounter >= this.failAfterWritesCount) {
      throw new BinaryStorageUnavailableError(
        'Échec partiel simulé après N écritures IndexedDB.'
      );
    }
    this.writeCounter++;
    this.records.set(documentId, {
      documentId,
      blob,
      mimeType: metadata.mimeType || blob.type || 'application/octet-stream',
      fileName: sanitizeDisplayFileName(metadata.fileName),
      sizeBytes: blob.size,
      technicalFingerprint: metadata.technicalFingerprint,
      storedAt: metadata.storedAt || new Date().toISOString()
    });
  }

  public async getDocument(documentId: string) {
    if (this.failReads) {
      throw new BinaryStorageUnavailableError('Lecture IndexedDB simulée en échec.');
    }
    const rec = this.records.get(documentId);
    if (!rec) return null;
    return {
      blob: rec.blob,
      mimeType: rec.mimeType,
      fileName: rec.fileName,
      sizeBytes: rec.sizeBytes,
      technicalFingerprint: rec.technicalFingerprint,
      storedAt: rec.storedAt
    };
  }

  public async hasDocument(documentId: string): Promise<boolean> {
    return this.records.has(documentId);
  }

  public async deleteDocument(documentId: string): Promise<void> {
    this.records.delete(documentId);
  }

  public async listDocumentIds(): Promise<string[]> {
    return Array.from(this.records.keys());
  }

  public size(): number {
    return this.records.size;
  }
}

/**
 * Gestionnaire traçable des Object URLs temporaires (`URL.createObjectURL` / `URL.revokeObjectURL`).
 * Garantit qu'aucun lien permanent n'est conservé et que chaque URL est révoquée à la fermeture.
 */
export class TrackedObjectUrlManager {
  private readonly activeUrls = new Set<string>();
  private readonly revokedUrls = new Set<string>();
  private readonly createFn: (blob: Blob) => string;
  private readonly revokeFn: (url: string) => void;

  constructor(deps?: { createObjectURL?: (blob: Blob) => string; revokeObjectURL?: (url: string) => void }) {
    this.createFn = deps?.createObjectURL || ((blob: Blob) => URL.createObjectURL(blob));
    this.revokeFn = deps?.revokeObjectURL || ((url: string) => URL.revokeObjectURL(url));
  }

  public create(blob: Blob): string {
    const url = this.createFn(blob);
    this.activeUrls.add(url);
    return url;
  }

  public revoke(url: string | null | undefined): void {
    if (!url) return;
    if (this.activeUrls.has(url)) {
      this.activeUrls.delete(url);
      this.revokedUrls.add(url);
      try {
        this.revokeFn(url);
      } catch {
        // Ne jamais planter à la fermeture
      }
    }
  }

  public revokeAll(): void {
    for (const url of Array.from(this.activeUrls)) {
      this.revoke(url);
    }
  }

  public getActiveCount(): number {
    return this.activeUrls.size;
  }

  public wasRevoked(url: string): boolean {
    return this.revokedUrls.has(url);
  }
}

export const defaultBinaryDocumentStore: IBinaryDocumentStore =
  typeof indexedDB !== 'undefined' && indexedDB !== null
    ? new IndexedDbBinaryDocumentStore()
    : new InMemoryBinaryDocumentStore();

export const sharedObjectUrlManager = new TrackedObjectUrlManager();
