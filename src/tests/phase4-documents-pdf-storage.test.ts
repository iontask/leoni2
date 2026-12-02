/**
 * LEONI QualiTrack - Suite de tests automatisés Phase 4
 * Couvre :
 * - Absence totale de liens Unsplash dans les supports, questions et pièces recrues
 * - Intégrité des assets locaux de démonstration (/public/demo-supports/*)
 * - Lecture réelle PDF avec pdfjs-dist (valide, corrompu, protégé par mot de passe)
 * - Routage honnête de DocumentViewerModal (PDF / IMAGE / VIDEO / LIEN / UNAVAILABLE)
 * - Validation binaire stricte (magic bytes, vide, trop volumineux, faux PDF, HTML/JS/SVG actif, PPTX refusé)
 * - Stockage binaire hors localStorage (IBinaryDocumentStore / IndexedDB) avec IDs opaques & gestion d'échec sans repli base64
 * - Ouverture réelle des pièces recrues (autorisée vs non autorisée avant lecture binaire, audit sans CIN complet)
 * - Migration contrôlée base64 -> IndexedDB (vérification de relecture, échec partiel sans perte, reprise idempotente)
 * - Snapshots JSON v7 sans binaires + restauration signalant BINAIRE_ABSENT_APRES_RESTAURATION
 * - Gouvernance & versionnement immuable des TrainingContent (BROUILLON / PUBLIE / ARCHIVE, v1 vs v2)
 * - Consultation technique ne validant jamais école ni qualification
 * - Révocation systématique des Object URLs (TrackedObjectUrlManager)
 * - Migration schéma v6 -> v7 préservant les QualificationDecisionSnapshot existants
 */

import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { StorageRepository } from '../repositories/storageRepository';
import {
  PERSISTED_COLLECTIONS,
  STORAGE_MIGRATION_BACKUP_V6_KEY,
  STORAGE_SCHEMA_META_KEY,
  STORAGE_SCHEMA_VERSION,
  computeIntegrityChecksum
} from '../repositories/storageMigration';
import {
  InMemoryBinaryDocumentStore,
  TrackedObjectUrlManager,
  generateOpaqueBinaryId
} from '../repositories/indexedDbBinaryStore';
import {
  INITIAL_QUESTIONS,
  INITIAL_TRAINING_CONTENTS
} from '../repositories/mockData';
import {
  decodeDataUriToBytes,
  sanitizeDisplayFileName,
  validateDocumentBytes,
  validateSafeSupportUrl,
  validateUploadedFile
} from '../services/documentValidationService';
import {
  DEMO_SUPPORT_WATERMARK_NOTICE,
  PPTX_UNAVAILABLE_NOTICE,
  SUPPORT_CONSULTATION_HONESTY_NOTICE
} from '../types/documents';
import { DocumentViewerModal } from '../components/viewers/DocumentViewerModal';
import type { IBinaryDocumentStore } from '../repositories/types';
import type { QualificationDecisionSnapshot, Recruit, TrainingContent, UserProfile } from '../types';

class MemoryStorage implements Storage {
  private data = new Map<string, string>();
  public get length(): number {
    return this.data.size;
  }
  public clear(): void {
    this.data.clear();
  }
  public getItem(key: string): string | null {
    return this.data.has(key) ? this.data.get(key)! : null;
  }
  public key(index: number): string | null {
    return Array.from(this.data.keys())[index] ?? null;
  }
  public removeItem(key: string): void {
    this.data.delete(key);
  }
  public setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
  public dumpAllValues(): string {
    return Array.from(this.data.values()).join('\n');
  }
}

const ADMIN_USER: UserProfile = {
  id: 'usr-admin-p4',
  matricule: 'L-ADM-401',
  nom: 'Alami',
  prenom: 'Samira',
  email: 'samira.alami@leoni.demo',
  role: 'ADMINISTRATION',
  siteId: 'site-bsk'
};

const LEARNING_USER: UserProfile = {
  id: 'usr-learn-p4',
  matricule: 'L-LRN-402',
  nom: 'Chraibi',
  prenom: 'Hicham',
  email: 'hicham.chraibi@leoni.demo',
  role: 'REFERENT_LEARNING',
  siteId: 'site-bsk'
};

const TRAINER_USER: UserProfile = {
  id: 'usr-trn-p4',
  matricule: 'L-TRN-403',
  nom: 'Berrada',
  prenom: 'Hassan',
  email: 'hassan.berrada@leoni.demo',
  role: 'FORMATEUR_ECOLE',
  siteId: 'site-bsk'
};

const QUALITY_USER: UserProfile = {
  id: 'usr-qlt-p4',
  matricule: 'L-QLT-404',
  nom: 'Tazi',
  prenom: 'Khadija',
  email: 'khadija.tazi@leoni.demo',
  role: 'QUALITE',
  siteId: 'site-bsk'
};

const FIELD_TRAINER_USER: UserProfile = {
  id: 'usr-ft-p4',
  matricule: 'L-FT-405',
  nom: 'Mansouri',
  prenom: 'Nadia',
  email: 'nadia.mansouri@leoni.demo',
  role: 'FORMATEUR_TERRAIN',
  siteId: 'site-bsk'
};

function makeMinimalValidPdfBytes(label = 'LEONI Demo PDF'): Uint8Array {
  const safe = label.replace(/[()\\]/g, '');
  const stream = `BT /F1 12 Tf 40 720 Td (${safe}) Tj ET`;
  const parts: string[] = ['%PDF-1.4\n'];
  const offsets: number[] = [];
  const addObj = (n: number, body: string) => {
    offsets[n] = Buffer.byteLength(parts.join(''), 'utf8');
    parts.push(`${n} 0 obj\n${body}\nendobj\n`);
  };
  addObj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  addObj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  addObj(
    3,
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>'
  );
  addObj(4, `<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream`);
  addObj(5, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const xrefOffset = Buffer.byteLength(parts.join(''), 'utf8');
  parts.push(`xref\n0 6\n0000000000 65535 f \n`);
  for (let i = 1; i <= 5; i++) {
    parts.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  parts.push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);
  return new Uint8Array(Buffer.from(parts.join(''), 'utf8'));
}

function makeMinimalValidPngBytes(): Uint8Array {
  // 1x1 transparent PNG valide (signature \x89PNG\r\n\x1a\n)
  const b64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
  return new Uint8Array(Buffer.from(b64, 'base64'));
}

function makeEncryptedMarkerPdfBytes(): Uint8Array {
  // PDF minimal déclarant un dictionnaire /Encrypt (déclenche PasswordException dans pdfjs-dist)
  const content = [
    '%PDF-1.4',
    '1 0 obj',
    '<< /Type /Catalog /Pages 2 0 R >>',
    'endobj',
    '2 0 obj',
    '<< /Type /Pages /Kids [] /Count 0 >>',
    'endobj',
    '3 0 obj',
    '<< /Filter /Standard /V 1 /R 2 /O <0000000000000000000000000000000000000000000000000000000000000000> /U <0000000000000000000000000000000000000000000000000000000000000000> /P -4 >>',
    'endobj',
    'trailer',
    '<< /Size 4 /Root 1 0 R /Encrypt 3 0 R /ID [<0123456789ABCDEF> <0123456789ABCDEF>] >>',
    'startxref',
    '0',
    '%%EOF'
  ].join('\n');
  return new Uint8Array(Buffer.from(content, 'utf8'));
}

describe('Phase 4 — Supports réels, Consultation PDF, IndexedDB & Gouvernance Documentaire', () => {
  it('1. supprime tous les liens Unsplash des données initiales et vérifie les vrais fichiers locaux dans public/demo-supports/', async () => {
    const repo = new StorageRepository(new MemoryStorage(), new InMemoryBinaryDocumentStore());
    const initialRecruits = (await repo.getAllRecruits({ page: 1, pageSize: 100 })).data;
    const serializedSupports = JSON.stringify(INITIAL_TRAINING_CONTENTS);
    const serializedQuestions = JSON.stringify(INITIAL_QUESTIONS);
    const serializedRecruits = JSON.stringify(initialRecruits);

    expect(serializedSupports).not.toContain('images.unsplash.com');
    expect(serializedQuestions).not.toContain('images.unsplash.com');
    expect(serializedRecruits).not.toContain('images.unsplash.com');

    // Vérifier chaque support de démonstration et ses magic bytes réels sur disque
    const publicDir = path.resolve(process.cwd(), 'public');
    for (const content of INITIAL_TRAINING_CONTENTS) {
      expect(content.contenuDemonstration).toBe(true);
      expect(content.statut).toBe('PUBLIE');
      expect(content.version).toBe(1);
      expect(content.sourceType).toBe('LOCAL_ASSET');
      expect(content.urlSupport.startsWith('./demo-supports/')).toBe(true);

      const rel = content.urlSupport.replace(/^\.\//, '');
      const absPath = path.join(publicDir, rel);
      expect(fs.existsSync(absPath)).toBe(true);

      const buf = fs.readFileSync(absPath);
      expect(buf.byteLength).toBeGreaterThan(100);

      if (content.typeSupport === 'PDF') {
        expect(buf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
      } else if (content.typeSupport === 'IMAGE') {
        expect(buf[0]).toBe(0x89);
        expect(buf[1]).toBe(0x50);
        expect(buf[2]).toBe(0x4e);
        expect(buf[3]).toBe(0x47);
      } else if (content.typeSupport === 'VIDEO') {
        expect(buf.subarray(4, 8).toString('ascii')).toBe('ftyp');
      }
    }

    // Illustration question qst-05 locale
    const q5 = INITIAL_QUESTIONS.find((q) => q.id === 'qst-05');
    expect(q5?.imageIllustrationUrl).toBe('./demo-supports/demo-qst05-illustration.svg');
    expect(fs.existsSync(path.join(publicDir, 'demo-supports/demo-qst05-illustration.svg'))).toBe(true);
  });

  it('2. ouvre et parse un vrai PDF multi-pages local (demo-j1-accueil-securite.pdf) avec pdfjs-dist sans CDN externe', async () => {
    const pdfPath = path.resolve(process.cwd(), 'public/demo-supports/demo-j1-accueil-securite.pdf');
    const bytes = new Uint8Array(fs.readFileSync(pdfPath));
    const task = pdfjsLib.getDocument({ data: bytes, useSystemFonts: true });
    const doc = await task.promise;
    expect(doc.numPages).toBe(3);

    const page1 = await doc.getPage(1);
    const viewport = page1.getViewport({ scale: 1 });
    expect(viewport.width).toBeGreaterThan(500);
    expect(viewport.height).toBeGreaterThan(700);
    await task.destroy();
  });

  it('3. détecte proprement un PDF corrompu / tronqué via pdfjs-dist sans crash', async () => {
    const corrupted = new Uint8Array(Buffer.from('%PDF-1.4\n<<<CORRUPTED_BINARY_BODY>>>', 'utf8'));
    const task = pdfjsLib.getDocument({ data: corrupted });
    let caughtError: Error | null = null;
    try {
      await task.promise;
    } catch (err) {
      caughtError = err instanceof Error ? err : new Error(String(err));
    } finally {
      try {
        await task.destroy();
      } catch {
        // Ignorer
      }
    }
    expect(caughtError).not.toBeNull();
  });

  it('4. détecte un PDF protégé par mot de passe (PasswordException) via pdfjs-dist', async () => {
    const encryptedPdf = makeEncryptedMarkerPdfBytes();
    const task = pdfjsLib.getDocument({ data: encryptedPdf });
    let errorName = '';
    try {
      await task.promise;
    } catch (err: unknown) {
      errorName = err instanceof Error ? err.name : String(err);
    } finally {
      try {
        await task.destroy();
      } catch {
        // Ignorer
      }
    }
    expect(errorName).toBe('PasswordException');
  });

  it('5. route honnêtement DocumentViewerModal (PDF, IMAGE, VIDEO, LIEN, UNAVAILABLE) sans rendre un PDF comme <img> ni HTML brut', () => {
    const pdfHtml = renderToStaticMarkup(
      React.createElement(DocumentViewerModal, {
        isOpen: true,
        onClose: () => undefined,
        lang: 'fr',
        title: 'Support PDF Démo',
        mediaType: 'PDF',
        url: './demo-supports/demo-j1-accueil-securite.pdf',
        isDemoMaterial: true,
        consultationNotice: SUPPORT_CONSULTATION_HONESTY_NOTICE.fr
      })
    );
    expect(pdfHtml).toContain(DEMO_SUPPORT_WATERMARK_NOTICE.fr);
    expect(pdfHtml).toContain(SUPPORT_CONSULTATION_HONESTY_NOTICE.fr);
    expect(pdfHtml).not.toMatch(/<img\b/i);

    const imageHtml = renderToStaticMarkup(
      React.createElement(DocumentViewerModal, {
        isOpen: true,
        onClose: () => undefined,
        lang: 'fr',
        title: 'Schéma Démo',
        mediaType: 'IMAGE',
        url: './demo-supports/demo-j3-illustration-demo.png'
      })
    );
    expect(imageHtml).toMatch(/<img\b/i);

    const videoHtml = renderToStaticMarkup(
      React.createElement(DocumentViewerModal, {
        isOpen: true,
        onClose: () => undefined,
        lang: 'fr',
        title: 'Capsule Vidéo Démo',
        mediaType: 'VIDEO',
        url: './demo-supports/demo-j4-capsule-demo.mp4'
      })
    );
    expect(videoHtml).toMatch(/<video\b/i);

    const unavailableHtml = renderToStaticMarkup(
      React.createElement(DocumentViewerModal, {
        isOpen: true,
        onClose: () => undefined,
        lang: 'fr',
        title: 'Pièce absente',
        mediaType: 'UNAVAILABLE',
        unavailableReason: 'Binaire absent après restauration JSON.'
      })
    );
    expect(unavailableHtml).toContain('Binaire absent après restauration JSON.');
    expect(unavailableHtml).not.toMatch(/<img\b/i);

    const dangerousLinkHtml = renderToStaticMarkup(
      React.createElement(DocumentViewerModal, {
        isOpen: true,
        onClose: () => undefined,
        lang: 'fr',
        title: 'Lien suspect',
        mediaType: 'LIEN',
        url: 'javascript:alert(1)'
      })
    );
    expect(dangerousLinkHtml).not.toContain('javascript:alert');
    expect(dangerousLinkHtml).toContain('Schéma d’URL interdit');
  });

  it('6. applique la validation binaire stricte (vide, trop volumineux, faux PDF, HTML/JS/SVG actifs, noms de fichiers, URLs)', () => {
    const emptyRes = validateDocumentBytes(
      { fileName: 'vide.pdf', declaredMimeType: 'application/pdf', bytes: new Uint8Array(0) },
      { context: 'RECRUIT_DOCUMENT', maxSizeBytes: 1024 }
    );
    expect(emptyRes.valid).toBe(false);
    expect(emptyRes.errorCode).toBe('EMPTY_FILE');

    const bigPdf = new Uint8Array(2048);
    bigPdf.set([0x25, 0x50, 0x44, 0x46, 0x2d], 0);
    const tooBigRes = validateDocumentBytes(
      { fileName: 'gros.pdf', declaredMimeType: 'application/pdf', bytes: bigPdf },
      { context: 'RECRUIT_DOCUMENT', maxSizeBytes: 1024 }
    );
    expect(tooBigRes.valid).toBe(false);
    expect(tooBigRes.errorCode).toBe('FILE_TOO_LARGE');

    const fakePdf = validateDocumentBytes(
      {
        fileName: 'faux_document.pdf',
        declaredMimeType: 'application/pdf',
        bytes: new Uint8Array(Buffer.from('Ceci est du texte renomme en pdf', 'utf8'))
      },
      { context: 'RECRUIT_DOCUMENT', maxSizeBytes: 1024 * 1024 }
    );
    expect(fakePdf.valid).toBe(false);
    expect(fakePdf.errorCode).toBe('INVALID_PDF_SIGNATURE');

    const htmlPayload = validateDocumentBytes(
      {
        fileName: 'piege.html',
        declaredMimeType: 'text/html',
        bytes: new Uint8Array(Buffer.from('<html><script>alert(1)</script></html>', 'utf8'))
      },
      { context: 'RECRUIT_DOCUMENT', maxSizeBytes: 1024 * 1024 }
    );
    expect(htmlPayload.valid).toBe(false);
    expect(htmlPayload.errorCode).toBe('ACTIVE_CONTENT_FORBIDDEN');

    const svgInRecruit = validateDocumentBytes(
      {
        fileName: 'vecteur.svg',
        declaredMimeType: 'image/svg+xml',
        bytes: new Uint8Array(Buffer.from('<svg onload="alert(1)"></svg>', 'utf8'))
      },
      { context: 'RECRUIT_DOCUMENT', maxSizeBytes: 1024 * 1024 }
    );
    expect(svgInRecruit.valid).toBe(false);
    expect(svgInRecruit.errorCode).toBe('ACTIVE_CONTENT_FORBIDDEN');

    expect(sanitizeDisplayFileName('../../etc/<script>cni.pdf')).toBe('_script_cni.pdf');
    expect(validateSafeSupportUrl('javascript:alert(1)').valid).toBe(false);
    expect(validateSafeSupportUrl('data:text/html;base64,PGh0bWw+').valid).toBe(false);
    expect(validateSafeSupportUrl('https://intranet.leoni.example/guide').valid).toBe(true);
    expect(validateSafeSupportUrl('./demo-supports/demo-j1-accueil-securite.pdf').valid).toBe(true);
  });

  it('7. refuse explicitement les fichiers PowerPoint (.ppt / .pptx) avec le message exact sans conversion fictive', async () => {
    const fakePptxBytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
    const res = validateDocumentBytes(
      {
        fileName: 'Formation_Cablage_J1.pptx',
        declaredMimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        bytes: fakePptxBytes
      },
      { context: 'TRAINING_SUPPORT', maxSizeBytes: 10 * 1024 * 1024 }
    );
    expect(res.valid).toBe(false);
    expect(res.errorCode).toBe('PPTX_CONVERSION_UNAVAILABLE');
    expect(res.errorMessageFr).toBe(PPTX_UNAVAILABLE_NOTICE.fr);
    expect(res.errorMessageFr).toBe(
      'La conversion PowerPoint en PDF nécessite un service serveur non configuré. Convertissez le document en PDF avant import.'
    );

    // Vérifier aussi via StorageRepository.createTrainingContent
    const storage = new MemoryStorage();
    const binaryStore = new InMemoryBinaryDocumentStore();
    const repo = new StorageRepository(storage, binaryStore);
    const pptxBlob = new Blob([fakePptxBytes], {
      type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    });
    await expect(
      repo.createTrainingContent(
        {
          code: 'SUP-PPTX-01',
          titreFr: 'Support PowerPoint',
          titreAr: 'عرض تقديمي',
          theme: 'SECURITE_5S',
          typeSupport: 'PDF',
          jourEcoleRattache: 1,
          dureeEstimeeMinutes: 15,
          file: pptxBlob,
          fileName: 'cours.pptx'
        },
        ADMIN_USER
      )
    ).rejects.toThrow(PPTX_UNAVAILABLE_NOTICE.fr);
  });

  it('8. stocke les nouveaux documents recrues dans le store binaire (IndexedDB) avec ID opaque et zéro base64 en localStorage', async () => {
    const storage = new MemoryStorage();
    const binaryStore = new InMemoryBinaryDocumentStore();
    const repo = new StorageRepository(storage, binaryStore);

    const recruit = (await repo.getAllRecruits({ page: 1, pageSize: 10 })).data[0];
    const pdfBytes = makeMinimalValidPdfBytes('Contrat Recrue Test');
    const pdfBlob = new Blob([pdfBytes.slice()], { type: 'application/pdf' });

    const { document } = await repo.attachBinaryDocumentToRecruit(
      recruit.id,
      {
        codeRequirement: 'DOC_CONTRAT',
        file: pdfBlob,
        fileName: 'contrat_signe.pdf',
        mimeType: 'application/pdf'
      },
      ADMIN_USER
    );

    expect(document.binaryDocumentId).toBeDefined();
    expect(document.binaryDocumentId!.startsWith('bin-')).toBe(true);
    // Clé opaque : ne contient ni le CIN ni le nom de la recrue
    expect(document.binaryDocumentId!).not.toContain(recruit.cin);
    expect(document.binaryDocumentId!.toLowerCase()).not.toContain(recruit.nom.toLowerCase());
    expect(document.stockageBinaireStatut).toBe('DISPONIBLE_INDEXEDDB');
    expect(document.apercuUrl).toBeUndefined();

    // Vérifier qu'aucun base64 ni binaire n'est stocké dans localStorage
    const allLocalStorageText = storage.dumpAllValues();
    expect(allLocalStorageText).not.toContain('data:application/pdf;base64');
    expect(allLocalStorageText).not.toContain('data:image/');

    // Vérifier la présence effective du binaire dans le store IndexedDB
    const stored = await binaryStore.getDocument(document.binaryDocumentId!);
    expect(stored).not.toBeNull();
    expect(stored!.sizeBytes).toBe(pdfBytes.byteLength);
  });

  it('9. propage une erreur explicite si IndexedDB échoue sans repli vers localStorage ni base64', async () => {
    const storage = new MemoryStorage();
    const failingStore = new InMemoryBinaryDocumentStore();
    failingStore.failWrites = true;
    const repo = new StorageRepository(storage, failingStore);

    const recruit = (await repo.getAllRecruits({ page: 1, pageSize: 10 })).data[0];
    const pdfBytes = makeMinimalValidPdfBytes('Echec IDB');
    const pdfBlob = new Blob([pdfBytes.slice()], { type: 'application/pdf' });

    await expect(
      repo.attachBinaryDocumentToRecruit(
        recruit.id,
        {
          codeRequirement: 'DOC_CERTIFICAT_MEDICAL',
          file: pdfBlob,
          fileName: 'certificat.pdf',
          mimeType: 'application/pdf'
        },
        ADMIN_USER
      )
    ).rejects.toThrow(/IndexedDB/i);

    const updatedRecruit = (await repo.getRecruitById(recruit.id))!;
    expect(updatedRecruit.documents?.DOC_CERTIFICAT_MEDICAL).toBeUndefined();
    expect(storage.dumpAllValues()).not.toContain('data:application/pdf;base64');
  });

  it('10. autorise l’ouverture réelle d’une pièce sensible par ADMIN/ADMINISTRATION et journalise sans CIN complet', async () => {
    const storage = new MemoryStorage();
    const binaryStore = new InMemoryBinaryDocumentStore();
    const repo = new StorageRepository(storage, binaryStore);

    const recruit = (await repo.getAllRecruits({ page: 1, pageSize: 10 })).data[0];
    const pngBytes = makeMinimalValidPngBytes();
    const pngBlob = new Blob([pngBytes.slice()], { type: 'image/png' });

    await repo.attachBinaryDocumentToRecruit(
      recruit.id,
      {
        codeRequirement: 'DOC_CNI',
        file: pngBlob,
        fileName: 'piece_identite.png',
        mimeType: 'image/png'
      },
      ADMIN_USER
    );

    const opened = await repo.openRecruitDocumentBinary(recruit.id, 'DOC_CNI', ADMIN_USER);
    expect(opened.blob).not.toBeNull();
    expect(opened.mimeType).toBe('image/png');
    expect(opened.status).toBe('DISPONIBLE_INDEXEDDB');

    const logs = await repo.getAllAuditLogs({ limit: 20 });
    const consultLog = logs.find(
      (l) =>
        l.action === 'CONSULTATION_DONNEES_SENSIBLES' &&
        l.details.includes('DOC_CNI')
    );
    expect(consultLog).toBeDefined();
    // Aucun CIN complet ni contenu binaire dans le log
    expect(consultLog!.details).not.toContain(recruit.cin);
    expect(consultLog!.details).not.toContain('base64');
  });

  it('11. bloque l’ouverture d’une pièce sensible par un rôle non autorisé AVANT toute lecture du store binaire', async () => {
    const storage = new MemoryStorage();
    const innerStore = new InMemoryBinaryDocumentStore();
    let getDocumentCalls = 0;
    const spyStore: IBinaryDocumentStore = {
      putDocument: (id, blob, meta) => innerStore.putDocument(id, blob, meta),
      getDocument: (id) => {
        getDocumentCalls++;
        return innerStore.getDocument(id);
      },
      hasDocument: (id) => innerStore.hasDocument(id),
      deleteDocument: (id) => innerStore.deleteDocument(id),
      listDocumentIds: () => innerStore.listDocumentIds()
    };

    const repo = new StorageRepository(storage, spyStore);
    const recruit = (await repo.getAllRecruits({ page: 1, pageSize: 10 })).data[0];
    const pngBlob = new Blob([makeMinimalValidPngBytes().slice()], { type: 'image/png' });

    await repo.attachBinaryDocumentToRecruit(
      recruit.id,
      {
        codeRequirement: 'DOC_CASIER',
        file: pngBlob,
        fileName: 'casier_extrait.png',
        mimeType: 'image/png'
      },
      ADMIN_USER
    );

    getDocumentCalls = 0;
    await expect(
      repo.openRecruitDocumentBinary(recruit.id, 'DOC_CASIER', TRAINER_USER)
    ).rejects.toThrow(/Accès refusé/i);
    await expect(
      repo.openRecruitDocumentBinary(recruit.id, 'DOC_CASIER', QUALITY_USER)
    ).rejects.toThrow(/Accès refusé/i);

    // CRITIQUE : le store binaire n'a JAMAIS été lu avant la vérification de droit
    expect(getDocumentCalls).toBe(0);
  });

  it('12. retourne blob=null et statut explicite si un document existe en métadonnées mais sans binaire IndexedDB', async () => {
    const storage = new MemoryStorage();
    const binaryStore = new InMemoryBinaryDocumentStore();
    const repo = new StorageRepository(storage, binaryStore);

    const recruit = (await repo.getAllRecruits({ page: 1, pageSize: 10 })).data[0];
    // DOC_CNI initial dans mockData est en SANS_BINAIRE
    const opened = await repo.openRecruitDocumentBinary(recruit.id, 'DOC_CNI', ADMIN_USER);
    expect(opened.blob).toBeNull();
    expect(opened.status).toBe('SANS_BINAIRE');
  });

  it('13. migre un ancien document base64 vers IndexedDB avec vérification de relecture avant suppression de apercuUrl', async () => {
    const storage = new MemoryStorage();
    const binaryStore = new InMemoryBinaryDocumentStore();
    const repo = new StorageRepository(storage, binaryStore);

    const recruit = (await repo.getAllRecruits({ page: 1, pageSize: 10 })).data[0];
    const pngBytes = makeMinimalValidPngBytes();
    const dataUri = `data:image/png;base64,${Buffer.from(pngBytes).toString('base64')}`;

    await repo.updateRecruit(
      recruit.id,
      {
        documents: {
          ...(recruit.documents || {}),
          DOC_PHOTO: {
            id: 'doc-legacy-b64-1',
            codeRequirement: 'DOC_PHOTO',
            nomFichier: 'photo_identite.png',
            typeMime: 'image/png',
            tailleKo: 1,
            dateDepot: '2026-10-01T10:00:00.000Z',
            deposeParMatricule: ADMIN_USER.matricule,
            apercuUrl: dataUri,
            stockageBinaireStatut: 'LEGACY_BASE64'
          }
        }
      },
      ADMIN_USER,
      'Injection test base64 hérité'
    );

    const report = await repo.migrateLegacyBase64DocumentsToIndexedDb();
    expect(report.totalScannedBase64).toBe(1);
    expect(report.migratedCount).toBe(1);
    expect(report.failedCount).toBe(0);
    expect(report.remainingBase64Count).toBe(0);

    const after = (await repo.getRecruitById(recruit.id))!;
    const migratedDoc = after.documents!.DOC_PHOTO;
    expect(migratedDoc.apercuUrl).toBeUndefined();
    expect(migratedDoc.binaryDocumentId).toBeDefined();
    expect(migratedDoc.stockageBinaireStatut).toBe('DISPONIBLE_INDEXEDDB');
    expect(storage.dumpAllValues()).not.toContain(dataUri);

    // Le binaire relu depuis IndexedDB correspond exactement
    const stored = await binaryStore.getDocument(migratedDoc.binaryDocumentId!);
    expect(stored).not.toBeNull();
    expect(stored!.sizeBytes).toBe(pngBytes.byteLength);
  });

  it('14. préserve les documents non migrés lors d’un échec partiel base64 -> IndexedDB et reprend de manière idempotente', async () => {
    const storage = new MemoryStorage();
    const binaryStore = new InMemoryBinaryDocumentStore();
    const repo = new StorageRepository(storage, binaryStore);

    const recruit = (await repo.getAllRecruits({ page: 1, pageSize: 10 })).data[0];
    const pngBytes = makeMinimalValidPngBytes();
    const dataUri1 = `data:image/png;base64,${Buffer.from(pngBytes).toString('base64')}`;
    const pdfBytes = makeMinimalValidPdfBytes('Migration Partielle');
    const dataUri2 = `data:application/pdf;base64,${Buffer.from(pdfBytes).toString('base64')}`;

    await repo.updateRecruit(
      recruit.id,
      {
        documents: {
          DOC_A: {
            id: 'doc-part-1',
            codeRequirement: 'DOC_A',
            nomFichier: 'doc_a.png',
            typeMime: 'image/png',
            tailleKo: 1,
            dateDepot: '2026-10-01T10:00:00.000Z',
            deposeParMatricule: ADMIN_USER.matricule,
            apercuUrl: dataUri1,
            stockageBinaireStatut: 'LEGACY_BASE64'
          },
          DOC_B: {
            id: 'doc-part-2',
            codeRequirement: 'DOC_B',
            nomFichier: 'doc_b.pdf',
            typeMime: 'application/pdf',
            tailleKo: 1,
            dateDepot: '2026-10-01T10:00:00.000Z',
            deposeParMatricule: ADMIN_USER.matricule,
            apercuUrl: dataUri2,
            stockageBinaireStatut: 'LEGACY_BASE64'
          }
        }
      },
      ADMIN_USER,
      'Injection 2 documents base64'
    );

    // Échec simulé après 1 seule écriture réussie
    binaryStore.failAfterWritesCount = 1;
    const report1 = await repo.migrateLegacyBase64DocumentsToIndexedDb();
    expect(report1.migratedCount).toBe(1);
    expect(report1.failedCount).toBe(1);
    expect(report1.remainingBase64Count).toBe(1);

    // Vérifier que DOC_A est migré et que DOC_B a conservé son base64 intact (zéro perte!)
    const mid = (await repo.getRecruitById(recruit.id))!;
    expect(mid.documents!.DOC_A.stockageBinaireStatut).toBe('DISPONIBLE_INDEXEDDB');
    expect(mid.documents!.DOC_A.apercuUrl).toBeUndefined();
    expect(mid.documents!.DOC_B.apercuUrl).toBe(dataUri2);

    // Rétablissement IndexedDB -> 2e passe reprend uniquement DOC_B sans dupliquer DOC_A
    binaryStore.failAfterWritesCount = null;
    const idBeforeResume = mid.documents!.DOC_A.binaryDocumentId;
    const report2 = await repo.migrateLegacyBase64DocumentsToIndexedDb();
    expect(report2.migratedCount).toBe(1);
    expect(report2.failedCount).toBe(0);
    expect(report2.remainingBase64Count).toBe(0);

    const finalRec = (await repo.getRecruitById(recruit.id))!;
    expect(finalRec.documents!.DOC_A.binaryDocumentId).toBe(idBeforeResume);
    expect(finalRec.documents!.DOC_B.stockageBinaireStatut).toBe('DISPONIBLE_INDEXEDDB');
    expect(finalRec.documents!.DOC_B.apercuUrl).toBeUndefined();

    // 3e passe strictement idempotente (0 migration supplémentaire)
    const report3 = await repo.migrateLegacyBase64DocumentsToIndexedDb();
    expect(report3.totalScannedBase64).toBe(0);
    expect(report3.migratedCount).toBe(0);
    expect((await binaryStore.listDocumentIds()).length).toBe(2);
  });

  it('15 & 16. exporte un snapshot JSON v7 métadonnées seules (sans binaires) et marque BINAIRE_ABSENT_APRES_RESTAURATION si IndexedDB est vide', async () => {
    const storage1 = new MemoryStorage();
    const binaryStore1 = new InMemoryBinaryDocumentStore();
    const repo1 = new StorageRepository(storage1, binaryStore1);

    const recruit = (await repo1.getAllRecruits({ page: 1, pageSize: 10 })).data[0];
    const pdfBlob = new Blob([makeMinimalValidPdfBytes('Piece Snapshot').slice()], {
      type: 'application/pdf'
    });
    const { document } = await repo1.attachBinaryDocumentToRecruit(
      recruit.id,
      {
        codeRequirement: 'DOC_DIPLOME',
        file: pdfBlob,
        fileName: 'diplome.pdf',
        mimeType: 'application/pdf'
      },
      ADMIN_USER
    );

    const snap = await repo1.createDatabaseSnapshot(ADMIN_USER);
    expect(snap.schemaVersion).toBe(10);
    expect(snap.version).toBe('LEONI-DB-v10.0');
    expect(snap.contientBinaires).toBe(false);
    expect(snap.integrityChecksum).toMatch(/^CHK-V10-/);
    expect(snap.integrityChecksum).toBe(computeIntegrityChecksum(snap.payloadJson));
    expect(snap.payloadJson).not.toContain('data:application/pdf;base64');

    // Restauration sur un nouvel environnement dont IndexedDB est vide
    const storage2 = new MemoryStorage();
    const emptyBinaryStore = new InMemoryBinaryDocumentStore();
    const repo2 = new StorageRepository(storage2, emptyBinaryStore);
    const restoreRes = await repo2.restoreDatabaseSnapshot(snap, ADMIN_USER);

    expect(restoreRes.success).toBe(true);
    expect(restoreRes.restoredCollections).toHaveLength(PERSISTED_COLLECTIONS.length);
    expect(restoreRes.missingBinaryDocumentsCount).toBeGreaterThanOrEqual(1);
    expect(restoreRes.warnings.some((w) => w.includes('IndexedDB'))).toBe(true);

    const restoredRecruit = (await repo2.getRecruitById(recruit.id))!;
    const restoredDoc = restoredRecruit.documents!.DOC_DIPLOME;
    expect(restoredDoc.binaryDocumentId).toBe(document.binaryDocumentId);
    expect(restoredDoc.stockageBinaireStatut).toBe('BINAIRE_ABSENT_APRES_RESTAURATION');

    // Ouverture renvoie un état indisponible explicite
    const opened = await repo2.openRecruitDocumentBinary(recruit.id, 'DOC_DIPLOME', ADMIN_USER);
    expect(opened.blob).toBeNull();
    expect(opened.status).toBe('BINAIRE_ABSENT_APRES_RESTAURATION');
  });

  it('17 & 18. gouverne les TrainingContent (BROUILLON / PUBLIE / ARCHIVE, droits admin/learning vs lecture seule)', async () => {
    const storage = new MemoryStorage();
    const binaryStore = new InMemoryBinaryDocumentStore();
    const repo = new StorageRepository(storage, binaryStore);

    const pdfBlob = new Blob([makeMinimalValidPdfBytes('Support Brouillon v1').slice()], {
      type: 'application/pdf'
    });

    // Un formateur ou opérateur ne peut pas créer un support
    await expect(
      repo.createTrainingContent(
        {
          code: 'SUP-REFUS-01',
          titreFr: 'Tentative formateur',
          titreAr: 'محاولة',
          theme: 'SECURITE_5S',
          typeSupport: 'PDF',
          jourEcoleRattache: 1,
          dureeEstimeeMinutes: 10,
          file: pdfBlob,
          fileName: 'refus.pdf'
        },
        TRAINER_USER
      )
    ).rejects.toThrow(/non autorisée/i);

    // Le Référent Learning crée un support en BROUILLON
    const created = await repo.createTrainingContent(
      {
        code: 'SUP-GOV-01',
        titreFr: 'Fiche Sertissage Brouillon',
        titreAr: 'بطاقة الكبس مسودة',
        theme: 'GESTE_POSTE',
        typeSupport: 'PDF',
        jourEcoleRattache: 3,
        dureeEstimeeMinutes: 20,
        file: pdfBlob,
        fileName: 'sertissage_v1.pdf',
        statutInitial: 'BROUILLON'
      },
      LEARNING_USER
    );
    expect(created.statut).toBe('BROUILLON');
    expect(created.version).toBe(1);
    expect(created.binaryDocumentId).toBeDefined();

    // Par défaut (rôles non-admin), le BROUILLON n'apparaît pas
    const publicList = await repo.getTrainingContents();
    expect(publicList.some((c) => c.id === created.id)).toBe(false);

    // Avec includeDrafts=true (admin/learning), le BROUILLON est visible
    const adminList = await repo.getTrainingContents(undefined, undefined, {
      includeDrafts: true,
      includeArchived: true
    });
    expect(adminList.some((c) => c.id === created.id)).toBe(true);

    // Édition métadonnées + publication
    const edited = await repo.updateTrainingContentMetadata(
      created.id,
      { titreFr: 'Fiche Sertissage Validée Interne' },
      ADMIN_USER
    );
    expect(edited.titreFr).toBe('Fiche Sertissage Validée Interne');

    const published = await repo.publishTrainingContent(created.id, ADMIN_USER);
    expect(published.statut).toBe('PUBLIE');
    expect(published.datePublication).toBeDefined();
    expect((await repo.getTrainingContents()).some((c) => c.id === created.id)).toBe(true);

    // Archivage
    const archived = await repo.archiveTrainingContent(created.id, ADMIN_USER, 'Obsolète');
    expect(archived.statut).toBe('ARCHIVE');
    expect((await repo.getTrainingContents()).some((c) => c.id === created.id)).toBe(false);
  });

  it('19. crée une nouvelle version immuable d’un support en conservant v1 et en ouvrant le binaire exact de chaque version', async () => {
    const storage = new MemoryStorage();
    const binaryStore = new InMemoryBinaryDocumentStore();
    const repo = new StorageRepository(storage, binaryStore);

    const v1Bytes = makeMinimalValidPdfBytes('VERSION_ONE_UNIQUE_CONTENT');
    const v2Bytes = makeMinimalValidPdfBytes('VERSION_TWO_UPDATED_LONGER_CONTENT_2026');

    const created = await repo.createTrainingContent(
      {
        code: 'SUP-VER-01',
        titreFr: 'Guide Contrôle Visuel',
        titreAr: 'دليل الفحص البصري',
        theme: 'QUALITE_DEFAUT',
        typeSupport: 'PDF',
        jourEcoleRattache: 5,
        dureeEstimeeMinutes: 25,
        file: new Blob([v1Bytes.slice()], { type: 'application/pdf' }),
        fileName: 'guide_v1.pdf',
        statutInitial: 'PUBLIE'
      },
      ADMIN_USER
    );

    const v2 = await repo.createTrainingContentVersion(
      created.id,
      {
        typeSupport: 'PDF',
        file: new Blob([v2Bytes.slice()], { type: 'application/pdf' }),
        fileName: 'guide_v2.pdf',
        motifVersion: 'Mise à jour norme client',
        publishImmediately: true
      },
      LEARNING_USER
    );

    expect(v2.version).toBe(2);
    expect(v2.historiqueVersions).toHaveLength(2);
    expect(v2.historiqueVersions![0].version).toBe(1);
    expect(v2.historiqueVersions![1].version).toBe(2);
    expect(v2.historiqueVersions![0].binaryDocumentId).not.toBe(v2.historiqueVersions![1].binaryDocumentId);

    // Ouvrir exactement v1 vs v2
    const openedV1 = await repo.openTrainingContentBinary(created.id, 1);
    const openedV2 = await repo.openTrainingContentBinary(created.id, 2);

    expect(openedV1.blob).not.toBeNull();
    expect(openedV2.blob).not.toBeNull();
    const txt1 = Buffer.from(await openedV1.blob!.arrayBuffer()).toString('utf8');
    const txt2 = Buffer.from(await openedV2.blob!.arrayBuffer()).toString('utf8');
    expect(txt1).toContain('VERSION_ONE_UNIQUE_CONTENT');
    expect(txt2).toContain('VERSION_TWO_UPDATED_LONGER_CONTENT_2026');
  });

  it('20. consigne la consultation d’un support comme consultation technique uniquement sans valider école ni qualification', async () => {
    const storage = new MemoryStorage();
    const binaryStore = new InMemoryBinaryDocumentStore();
    const repo = new StorageRepository(storage, binaryStore);

    const recruits = (await repo.getAllRecruits({ page: 1, pageSize: 20 })).data;
    const schoolRecruit = recruits.find((r) => !r.ecoleValidee) || recruits[0];
    const beforeEcoleValidee = schoolRecruit.ecoleValidee;
    const beforeJoursValides = schoolRecruit.ecoleJoursValides;
    const beforeQualifiee = schoolRecruit.qualifiee;

    const contents = await repo.getTrainingContents();
    await repo.markContentConsulted(contents[0].id, schoolRecruit.id, FIELD_TRAINER_USER);

    const afterContents = await repo.getTrainingContents();
    const updatedContent = afterContents.find((c) => c.id === contents[0].id)!;
    expect(updatedContent.consulteParRecrues).toContain(schoolRecruit.id);
    const techEntry = updatedContent.consultationsTechniques?.find((t) => t.recrueId === schoolRecruit.id);
    expect(techEntry).toBeDefined();
    expect(techEntry!.estConsultationTechniqueUniquement).toBe(true);

    const afterRecruit = (await repo.getRecruitById(schoolRecruit.id))!;
    expect(afterRecruit.ecoleValidee).toBe(beforeEcoleValidee);
    expect(afterRecruit.ecoleJoursValides).toBe(beforeJoursValides);
    expect(afterRecruit.qualifiee).toBe(beforeQualifiee);
  });

  it('21. révoque proprement toutes les Object URLs créées via TrackedObjectUrlManager', () => {
    const revoked: string[] = [];
    let counter = 0;
    const manager = new TrackedObjectUrlManager({
      createObjectURL: () => `blob:test-url-${++counter}`,
      revokeObjectURL: (url) => {
        revoked.push(url);
      }
    });

    const u1 = manager.create(new Blob(['a']));
    const u2 = manager.create(new Blob(['b']));
    expect(manager.getActiveCount()).toBe(2);

    manager.revoke(u1);
    expect(manager.getActiveCount()).toBe(1);
    expect(revoked).toEqual([u1]);

    manager.revokeAll();
    expect(manager.getActiveCount()).toBe(0);
    expect(revoked).toEqual([u1, u2]);

    // Vérifier aussi decodeDataUriToBytes et generateOpaqueBinaryId
    const opaqueId = generateOpaqueBinaryId();
    expect(opaqueId).toMatch(/^bin-/);
    const decoded = decodeDataUriToBytes(
      `data:image/png;base64,${Buffer.from(makeMinimalValidPngBytes()).toString('base64')}`
    );
    expect(decoded).not.toBeNull();
    expect(decoded!.mimeType).toBe('image/png');
  });

  it('22. migre v6 -> v7 de façon additive et idempotente, nettoie les anciens supports/CNI Unsplash et préserve intact QualificationDecisionSnapshot', async () => {
    const seedRepo = new StorageRepository(new MemoryStorage(), new InMemoryBinaryDocumentStore());
    const baseRecruit = (await seedRepo.getAllRecruits({ page: 1, pageSize: 10 })).data[0];

    const storage = new MemoryStorage();
    const binaryStore = new InMemoryBinaryDocumentStore();

    // Préparer un état v6 simulé avec :
    // - un support cnt-01 pointant vers Unsplash (format legacy sans version/statut)
    // - une recrue avec DOC_CNI pointant vers Unsplash
    // - un QualificationDecisionSnapshot immuable existant
    const legacyV6Contents = [
      {
        id: 'cnt-01',
        code: 'SUP-J1-01',
        titreFr: 'Ancien support PDF Unsplash',
        titreAr: 'محتوى قديم',
        theme: 'SECURITE_5S',
        typeSupport: 'PDF',
        urlSupport: 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=800',
        jourEcoleRattache: 1,
        dureeEstimeeMinutes: 20,
        consulteParRecrues: ['rec-01']
      }
    ];

    const legacyV6Recruits: Recruit[] = [
      {
        ...baseRecruit,
        documents: {
          DOC_CNI: {
            id: 'doc-cni-v6',
            codeRequirement: 'DOC_CNI',
            nomFichier: 'CNI_BK123456.jpg',
            typeMime: 'image/jpeg',
            tailleKo: 300,
            dateDepot: '2026-10-01T08:00:00.000Z',
            deposeParMatricule: 'L-ADM-101',
            apercuUrl: 'https://images.unsplash.com/photo-1589829545856-d10d557cf95f?w=400'
          }
        }
      }
    ];

    const frozenDecisionSnapshot = {
      id: 'qsnap-v6-immutable',
      recrueId: baseRecruit.id,
      versionDecision: 1,
      estVersionActive: true,
      dateDecision: '2026-11-30T10:00:00.000Z',
      decisionFinale: 'QUALIFIEE_PRODUCTION',
      estDecisionDemonstration: true,
      estDerogation: false,
      commentaireDecision: 'Instantané v6 figé à ne jamais modifier',
      decideParUserId: 'usr-rfm',
      decideParMatricule: 'L-RFM-01',
      decideParNomComplet: 'RFM Test',
      decideParRole: 'RESPONSABLE_PRODUCTION',
      recrueSnapshot: {
        id: baseRecruit.id,
        cinMasque: 'BK••••56',
        nom: baseRecruit.nom,
        prenom: baseRecruit.prenom,
        siteId: baseRecruit.siteId,
        dateEntree: baseRecruit.dateEntree
      },
      ecoleSnapshot: {
        ecoleValidee: true,
        joursValides: 5,
        joursRequis: 5,
        noteTheorieSur20: 18,
        notePratiqueLegacySur20: 17
      },
      exercicesPratiquesSnapshot: {
        famillesRequises: ['TAPING'],
        statutValidationPratique: 'CONFORME',
        tentativesRetenues: []
      },
      carreMagiqueSnapshot: {
        sheetId: 'cm-1',
        versionEvaluation: 1,
        joursSuiviCompletes: 28,
        scoreGlobalPourcent: 100,
        completudePourcent: 100,
        nombreCriteresBloquantsNonConformes: 0,
        statutEvaluation: 'CONFORME',
        criteresEvaluesCount: 16,
        criteresTotalCount: 16
      },
      visasSnapshot: [],
      derogationSnapshot: null,
      matriceDroitsVersion: 1,
      passportReadySummary: {
        estPretPourPasseport3B: true,
        statutAffichageParcours: 'PARCOURS_VALIDE',
        statutAffichageQualification: 'QUALIFIEE_PRODUCTION',
        mentionPrototype: 'Décision de démonstration non authentifiée'
      },
      empreinteTechnique: 'QSNAP-V6-FIXED'
    } as unknown as QualificationDecisionSnapshot;

    const colContents = PERSISTED_COLLECTIONS.find((c) => c.name === 'trainingContents')!;
    const colRecruits = PERSISTED_COLLECTIONS.find((c) => c.name === 'recruits')!;
    const colQSnaps = PERSISTED_COLLECTIONS.find((c) => c.name === 'qualificationDecisionSnapshots')!;

    storage.setItem(colContents.v6Key!, JSON.stringify(legacyV6Contents));
    storage.setItem(colRecruits.v6Key!, JSON.stringify(legacyV6Recruits));
    storage.setItem(colQSnaps.v6Key!, JSON.stringify([frozenDecisionSnapshot]));

    // 1er démarrage : migration v6 -> v10
    const repo1 = new StorageRepository(storage, binaryStore);
    expect(STORAGE_SCHEMA_VERSION).toBe(10);
    expect(repo1.getSchemaVersion()).toBe(10);
    expect(storage.getItem(STORAGE_MIGRATION_BACKUP_V6_KEY)).not.toBeNull();

    const meta = JSON.parse(storage.getItem(STORAGE_SCHEMA_META_KEY)!);
    expect(meta.schemaVersion).toBe(10);
    expect(meta.collectionsCount).toBe(35);

    // Support cnt-01 migré vers le vrai PDF local de démonstration (plus d'Unsplash)
    const migratedContents = await repo1.getTrainingContents(undefined, undefined, {
      includeDrafts: true,
      includeArchived: true
    });
    const cnt01 = migratedContents.find((c) => c.id === 'cnt-01')!;
    expect(cnt01.urlSupport).toBe('./demo-supports/demo-j1-accueil-securite.pdf');
    expect(cnt01.urlSupport).not.toContain('unsplash');
    expect(cnt01.consulteParRecrues).toContain('rec-01');

    // Recrue DOC_CNI nettoyé de son faux aperçu Unsplash sans perdre la pièce
    const migratedRec = (await repo1.getRecruitById(baseRecruit.id))!;
    expect(migratedRec.documents?.DOC_CNI).toBeDefined();
    expect(migratedRec.documents?.DOC_CNI.apercuUrl).toBeUndefined();
    expect(migratedRec.documents?.DOC_CNI.stockageBinaireStatut).toBe('SANS_BINAIRE');

    // QualificationDecisionSnapshot STRICTEMENT intact
    const qSnaps = await repo1.getQualificationDecisionSnapshots(baseRecruit.id);
    expect(qSnaps).toHaveLength(1);
    expect(qSnaps[0]).toEqual(frozenDecisionSnapshot);

    // 2e démarrage : strictement idempotent
    const rawV10ContentsBefore = storage.getItem(colContents.v10Key);
    const repo2 = new StorageRepository(storage, binaryStore);
    expect(storage.getItem(colContents.v10Key)).toBe(rawV10ContentsBefore);
    expect(await repo2.getQualificationDecisionSnapshots(baseRecruit.id)).toEqual([
      frozenDecisionSnapshot
    ]);
    expect(repo2.getStorageWarnings()).toHaveLength(0);
  });
});

// Vérification complémentaire : validateUploadedFile avec File/Blob descriptor
describe('Phase 4 — validateUploadedFile (wrapper File/Blob)', () => {
  it('valide un vrai PDF via Blob descriptor et rejette un faux PNG', async () => {
    const validPdf = await validateUploadedFile(
      {
        file: new Blob([makeMinimalValidPdfBytes('Wrapper Test').slice()], { type: 'application/pdf' }),
        fileName: 'attestation.pdf',
        declaredMimeType: 'application/pdf'
      },
      { context: 'RECRUIT_DOCUMENT', maxSizeBytes: 5 * 1024 * 1024 }
    );
    expect(validPdf.valid).toBe(true);
    expect(validPdf.detectedMimeType).toBe('application/pdf');
    expect(validPdf.detectedMediaType).toBe('PDF');

    const spoofedPng = await validateUploadedFile(
      {
        file: new Blob([Buffer.from('not a png at all')], { type: 'image/png' }),
        fileName: 'fake.png',
        declaredMimeType: 'image/png'
      },
      { context: 'RECRUIT_DOCUMENT', maxSizeBytes: 5 * 1024 * 1024 }
    );
    expect(spoofedPng.valid).toBe(false);
    expect(['UNSUPPORTED_TYPE', 'SIGNATURE_MISMATCH']).toContain(spoofedPng.errorCode);
  });
});
