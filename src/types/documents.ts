/**
 * LEONI QualiTrack - Types Documentaires, Validation & Stockage Binaire (Phase 4)
 *
 * PRINCIPES DIRECTEURS :
 * - Séparation stricte entre métadonnées légères (localStorage) et binaires (IndexedDB).
 * - Identifiants opaques pour les blobs (aucun CIN ni donnée nominative dans les clés).
 * - Aucune conversion PowerPoint fictive (interface uniquement).
 * - Aucune promesse d'antivirus client (contrôle antivirus serveur requis en production).
 * - Consultation technique d'un support ≠ preuve de compréhension / formation terminée / maîtrise.
 */

import type { Language, UserRole } from './index';

export type RecruitDocumentBinaryStatus =
  | 'DISPONIBLE_INDEXEDDB'
  | 'MIGRATION_EN_ATTENTE'
  | 'BINAIRE_ABSENT_APRES_RESTAURATION'
  | 'LEGACY_BASE64'
  | 'SANS_BINAIRE';

export type TrainingContentStatus = 'BROUILLON' | 'PUBLIE' | 'ARCHIVE';

export type TrainingContentMediaType = 'PDF' | 'IMAGE' | 'VIDEO' | 'LIEN';

export type TrainingContentSourceType = 'LOCAL_ASSET' | 'BINARY_STORE' | 'EXTERNAL_LINK';

export interface TrainingContentVersionSnapshot {
  version: number;
  contentId: string;
  statut: TrainingContentStatus;
  dateCreation: string;
  datePublication?: string;
  dateArchivage?: string;
  auteurNom: string;
  auteurMatricule: string;
  typeSupport: TrainingContentMediaType;
  sourceType: TrainingContentSourceType;
  urlSupport: string;
  binaryDocumentId?: string;
  nomFichier?: string;
  typeMime?: string;
  tailleOctets?: number;
  empreinteTechnique?: string;
  motifVersion?: string;
}

export interface TrainingContentTechnicalConsultation {
  id: string;
  recrueId: string;
  versionConsultee: number;
  dateConsultation: string;
  enregistreParMatricule: string;
  enregistreParRole: UserRole;
  /** Toujours true : une ouverture ne vaut ni compréhension ni validation pédagogique */
  estConsultationTechniqueUniquement: true;
}

export interface BinaryDocumentStoredMetadata {
  mimeType: string;
  fileName: string;
  sizeBytes?: number;
  technicalFingerprint?: string;
  storedAt?: string;
}

export interface BinaryDocumentEntry {
  documentId: string;
  blob: Blob;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
  technicalFingerprint?: string;
  storedAt: string;
}

export interface Base64MigrationItemError {
  recruitId: string;
  codeRequirement: string;
  reason: string;
}

export interface Base64MigrationReport {
  executedAt: string;
  totalScannedBase64: number;
  migratedCount: number;
  skippedAlreadyMigratedCount: number;
  failedCount: number;
  remainingBase64Count: number;
  errors: Base64MigrationItemError[];
}

export interface DocumentValidationConfig {
  /** Taille maximale autorisée en octets (ex: 10 Mo par défaut) */
  maxSizeBytes: number;
  /** Contexte de dépôt : pièce administrative recrue ou support de formation */
  context: 'RECRUIT_DOCUMENT' | 'TRAINING_SUPPORT';
}

export type DocumentValidationErrorCode =
  | 'EMPTY_FILE'
  | 'FILE_TOO_LARGE'
  | 'PPTX_CONVERSION_UNAVAILABLE'
  | 'UNSUPPORTED_TYPE'
  | 'INVALID_PDF_SIGNATURE'
  | 'SIGNATURE_MISMATCH'
  | 'ACTIVE_CONTENT_FORBIDDEN'
  | 'INVALID_URL';

export interface DocumentValidationResult {
  valid: boolean;
  errorCode?: DocumentValidationErrorCode;
  errorMessageFr?: string;
  errorMessageEn?: string;
  errorMessageAr?: string;
  sanitizedFileName: string;
  detectedMimeType?: string;
  detectedMediaType?: TrainingContentMediaType;
  sizeBytes: number;
  technicalFingerprint?: string;
}

/**
 * Interface de service dédiée à une future conversion serveur PowerPoint -> PDF.
 * Aucune implémentation simulée ou fictive n'est fournie dans ce prototype.
 */
export interface IPowerPointToPdfConverter {
  isConfigured(): Promise<boolean>;
  convertToPdf(file: File): Promise<Blob>;
}

export const PPTX_UNAVAILABLE_NOTICE = {
  fr: 'La conversion PowerPoint en PDF nécessite un service serveur non configuré. Convertissez le document en PDF avant import.',
  en: 'PowerPoint to PDF conversion requires an unconfigured server service. Convert the document to PDF before importing.',
  ar: 'تحويل ملفات PowerPoint إلى PDF يتطلب خدمة خادم غير مُعدّة. يُرجى تحويل المستند إلى PDF قبل الاستيراد.'
} as const;

export const ANTIVIRUS_PRODUCTION_NOTICE = {
  fr: 'Prototype navigateur : aucun contrôle antivirus n’est exécuté côté client. Une analyse antivirus et une validation serveur seront requises en production.',
  en: 'Browser prototype: no client-side antivirus scanning is performed. Server-side antivirus scanning and validation are required in production.',
  ar: 'نموذج متصفح: لا يتم إجراء فحص مكافحة فيروسات على المتصفح. يتطلب الإنتاج فحصاً وتحققاً على مستوى الخادم.'
} as const;

export const JSON_SNAPSHOT_NO_BINARIES_NOTICE = {
  fr: 'Un export JSON de sauvegarde ne contient que les métadonnées légères : les fichiers binaires (PDF, images, vidéos) stockés localement dans IndexedDB ne sont pas inclus dans le fichier JSON.',
  en: 'A JSON backup export contains lightweight metadata only: binary files (PDFs, images, videos) stored locally in IndexedDB are not included in the JSON file.',
  ar: 'تصدير JSON يحتوي على البيانات الوصفية فقط ولا يتضمن الملفات الثنائية (PDF والصور والفيديو) المخزنة محلياً في IndexedDB.'
} as const;

export const DEMO_SUPPORT_WATERMARK_NOTICE = {
  fr: 'Support fictif de démonstration – non validé par LEONI',
  en: 'Fictional demonstration material – not validated by LEONI',
  ar: 'محتوى تجريبي افتراضي – غير مصادق عليه من طرف ليوني'
} as const;

export const SUPPORT_CONSULTATION_HONESTY_NOTICE = {
  fr: 'L’ouverture d’un support enregistre uniquement une consultation technique de démonstration : elle ne constitue ni une preuve de compréhension, ni une formation terminée, ni une validation pédagogique.',
  en: 'Opening a training resource records a technical demonstration view only: it does not prove comprehension, completed training, or pedagogical validation.',
  ar: 'فتح المحتوى يسجل اطلاعاً تقنياً تجريبياً فقط ولا يُعد دليلاً على الفهم أو إتمام التكوين أو مصادقة بيداغوجية.'
} as const;

export const PRODUCTION_AUTH_DOC_REMINDER = {
  fr: 'Contrôle d’accès de démonstration (rôle simulé) : en production, la protection des pièces sensibles (CNI, casier) nécessite une authentification serveur, un RBAC serveur et un stockage documentaire chiffré.',
  en: 'Demonstration access control (simulated role): in production, protecting sensitive files (ID card, background check) requires server authentication, server-side RBAC, and encrypted document storage.',
  ar: 'تحكم تجريبي بالوصول (دور محاكى): في بيئة الإنتاج تتطلب حماية الوثائق الحساسة مصادقة وصلاحيات على الخادم وتخزيناً مشفراً.'
} as const;

export function getDocumentNotice(
  notice: { fr: string; en: string; ar: string },
  lang: Language
): string {
  return lang === 'ar' ? notice.ar : lang === 'en' ? notice.en : notice.fr;
}
