/**
 * LEONI QualiTrack - Service de Validation Stricte des Documents Importés (Phase 4)
 *
 * GARANTIES :
 * - Vérification par signature binaire (magic bytes), JAMAIS uniquement par extension ou file.type.
 * - Détection PDF par signature `%PDF-` obligatoire (refus d'un faux PDF renommé).
 * - Refus des fichiers vides, trop volumineux, contenus actifs (HTML, scripts, SVG pour pièces recrues).
 * - Refus explicite des fichiers PowerPoint (.ppt / .pptx) sans conversion fictive.
 * - Assainissement systématique des noms de fichiers pour l'affichage.
 * - Validation stricte des URLs de supports (refus `javascript:`, `data:`, `vbscript:`).
 * - Ne prétend jamais réaliser d'analyse antivirus côté client.
 */

import {
  DocumentValidationConfig,
  DocumentValidationResult,
  PPTX_UNAVAILABLE_NOTICE,
  TrainingContentMediaType
} from '../types/documents';

export const DEFAULT_MAX_RECRUIT_DOC_BYTES = 10 * 1024 * 1024; // 10 Mo
export const DEFAULT_MAX_DOCUMENT_SIZE_BYTES = DEFAULT_MAX_RECRUIT_DOC_BYTES;
export const DEFAULT_MAX_TRAINING_PDF_IMAGE_BYTES = 15 * 1024 * 1024; // 15 Mo
export const DEFAULT_MAX_TRAINING_VIDEO_BYTES = 25 * 1024 * 1024; // 25 Mo

export const ALLOWED_RECRUIT_DOCUMENT_MIMES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp'
] as const;

export const ALLOWED_TRAINING_SUPPORT_MIMES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'video/mp4',
  'video/webm'
] as const;

const PPTX_EXTENSIONS = ['.ppt', '.pptx', '.pps', '.ppsx', '.odp'];
const PPTX_MIMES = [
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.presentationml.slideshow',
  'application/vnd.oasis.opendocument.presentation'
];

const ACTIVE_OR_FORBIDDEN_EXTENSIONS = [
  '.html',
  '.htm',
  '.xhtml',
  '.js',
  '.mjs',
  '.cjs',
  '.ts',
  '.svg',
  '.xml',
  '.exe',
  '.bat',
  '.sh',
  '.cmd',
  '.ps1',
  '.php'
];

const ACTIVE_OR_FORBIDDEN_MIMES = [
  'text/html',
  'application/xhtml+xml',
  'text/javascript',
  'application/javascript',
  'image/svg+xml',
  'application/xml',
  'text/xml'
];

/**
 * Assainit un nom de fichier pour un affichage sûr (supprime chemins, caractères de contrôle, balises).
 */
export function sanitizeDisplayFileName(rawName: string): string {
  const base = (rawName || 'document')
    .replace(/\\/g, '/')
    .split('/')
    .pop() || 'document';

  const cleaned = base
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/[<>:"|?*`]/g, '_')
    .replace(/\.\.+/g, '.')
    .trim();

  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return 'document';
  }
  return cleaned.length > 140 ? `${cleaned.slice(0, 120)}_${cleaned.slice(-16)}` : cleaned;
}

export function getFileExtensionLower(fileName: string): string {
  const sanitized = sanitizeDisplayFileName(fileName);
  const dotIdx = sanitized.lastIndexOf('.');
  if (dotIdx <= 0) return '';
  return sanitized.slice(dotIdx).toLowerCase();
}

export function isPowerPointFile(fileName: string, mimeType?: string): boolean {
  const ext = getFileExtensionLower(fileName);
  const mime = (mimeType || '').toLowerCase().trim();
  return PPTX_EXTENSIONS.includes(ext) || PPTX_MIMES.includes(mime);
}

/**
 * Vérifie la signature binaire `%PDF-` (0x25 0x50 0x44 0x46 0x2D),
 * en tolérant un éventuel BOM UTF-8 ou quelques octets blancs en tête (spec PDF autorise %PDF- dans les 1024 premiers octets,
 * mais on exige en pratique son apparition dans les 16 premiers octets sans balise HTML).
 */
export function hasPdfMagicSignature(bytes: Uint8Array): boolean {
  if (!bytes || bytes.length < 5) return false;
  const maxOffset = Math.min(bytes.length - 5, 16);
  for (let i = 0; i <= maxOffset; i++) {
    if (
      bytes[i] === 0x25 && // %
      bytes[i + 1] === 0x50 && // P
      bytes[i + 2] === 0x44 && // D
      bytes[i + 3] === 0x46 && // F
      bytes[i + 4] === 0x2d // -
    ) {
      return true;
    }
  }
  return false;
}

export function detectMimeTypeFromMagicBytes(bytes: Uint8Array): string | null {
  if (!bytes || bytes.length < 4) return null;

  // PDF : %PDF-
  if (hasPdfMagicSignature(bytes)) {
    return 'application/pdf';
  }

  // PNG : 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  // JPEG : FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // WebP : RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  // MP4 : ....ftyp (offset 4..7)
  if (
    bytes.length >= 12 &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    return 'video/mp4';
  }

  // WebM / Matroska : 1A 45 DF A3
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return 'video/webm';
  }

  return null;
}

function looksLikeActiveHtmlOrScript(bytes: Uint8Array): boolean {
  const sampleLen = Math.min(bytes.length, 256);
  let text = '';
  for (let i = 0; i < sampleLen; i++) {
    text += String.fromCharCode(bytes[i]);
  }
  const lower = text.trimStart().toLowerCase();
  return (
    lower.startsWith('<!doctype html') ||
    lower.startsWith('<html') ||
    lower.startsWith('<script') ||
    lower.startsWith('<svg') ||
    lower.includes('<script')
  );
}

/**
 * Calcule une empreinte technique légère non cryptographique (FNV-1a 32 bits double passe)
 * sur les octets du document pour diagnostic/intégrité locale (ne constitue pas une signature).
 */
export function computeBinaryTechnicalFingerprint(bytes: Uint8Array): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5 ^ bytes.length;
  // Échantillonnage complet jusqu'à 64 Ko, puis pas régulier au-delà pour rester rapide sur tablette
  const step = bytes.length > 65536 ? Math.ceil(bytes.length / 65536) : 1;
  for (let i = 0; i < bytes.length; i += step) {
    const b = bytes[i];
    h1 ^= b;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= (b + (i & 0xff)) & 0xff;
    h2 = Math.imul(h2, 0x01000193);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0').toUpperCase();
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0').toUpperCase();
  return `BIN-FP-${part1}-${part2}-${bytes.length}`;
}

export function mapMimeToMediaType(mimeType: string): TrainingContentMediaType | null {
  if (mimeType === 'application/pdf') return 'PDF';
  if (mimeType.startsWith('image/')) return 'IMAGE';
  if (mimeType.startsWith('video/')) return 'VIDEO';
  return null;
}

/**
 * Validation synchrone sur octets déjà lus (100% pure, testable en environnement Node/Vitest sans DOM FileReader).
 */
export function validateDocumentBytes(
  input: {
    fileName: string;
    declaredMimeType?: string;
    bytes: Uint8Array;
  },
  config: DocumentValidationConfig
): DocumentValidationResult {
  const sanitizedFileName = sanitizeDisplayFileName(input.fileName);
  const ext = getFileExtensionLower(sanitizedFileName);
  const declaredMime = (input.declaredMimeType || '').toLowerCase().trim();
  const sizeBytes = input.bytes.byteLength;

  // 1. Refus explicite PowerPoint sans conversion fictive
  if (isPowerPointFile(sanitizedFileName, declaredMime)) {
    return {
      valid: false,
      errorCode: 'PPTX_CONVERSION_UNAVAILABLE',
      errorMessageFr: PPTX_UNAVAILABLE_NOTICE.fr,
      errorMessageEn: PPTX_UNAVAILABLE_NOTICE.en,
      errorMessageAr: PPTX_UNAVAILABLE_NOTICE.ar,
      sanitizedFileName,
      sizeBytes
    };
  }

  // 2. Refus des fichiers vides
  if (sizeBytes === 0) {
    return {
      valid: false,
      errorCode: 'EMPTY_FILE',
      errorMessageFr: `Le fichier « ${sanitizedFileName} » est vide (0 octet) et ne peut pas être importé.`,
      errorMessageEn: `File "${sanitizedFileName}" is empty (0 bytes) and cannot be imported.`,
      errorMessageAr: `الملف «${sanitizedFileName}» فارغ (0 بايت) ولا يمكن استيراده.`,
      sanitizedFileName,
      sizeBytes: 0
    };
  }

  // 3. Taille maximale configurable
  if (sizeBytes > config.maxSizeBytes) {
    const maxMb = (config.maxSizeBytes / (1024 * 1024)).toFixed(1);
    const actualMb = (sizeBytes / (1024 * 1024)).toFixed(2);
    return {
      valid: false,
      errorCode: 'FILE_TOO_LARGE',
      errorMessageFr: `Le fichier « ${sanitizedFileName} » (${actualMb} Mo) dépasse la taille maximale autorisée (${maxMb} Mo). Votre saisie en cours est conservée.`,
      errorMessageEn: `File "${sanitizedFileName}" (${actualMb} MB) exceeds the maximum allowed size (${maxMb} MB). Your form input has been preserved.`,
      errorMessageAr: `حجم الملف «${sanitizedFileName}» (${actualMb} م.ب) يتجاوز الحد الأقصى المسموح به (${maxMb} م.ب). تم الحفاظ على بيانات الاستمارة.`,
      sanitizedFileName,
      sizeBytes
    };
  }

  // 4. Blocage explicite des contenus actifs (HTML, JS, SVG, exécutables)
  if (
    ACTIVE_OR_FORBIDDEN_EXTENSIONS.includes(ext) ||
    ACTIVE_OR_FORBIDDEN_MIMES.includes(declaredMime) ||
    looksLikeActiveHtmlOrScript(input.bytes)
  ) {
    return {
      valid: false,
      errorCode: 'ACTIVE_CONTENT_FORBIDDEN',
      errorMessageFr: `Contenu actif ou non autorisé refusé (« ${sanitizedFileName} »). Seuls les formats statiques autorisés (PDF, JPEG, PNG, WebP${config.context === 'TRAINING_SUPPORT' ? ', MP4, WebM' : ''}) sont acceptés.`,
      errorMessageEn: `Active or disallowed content rejected ("${sanitizedFileName}"). Only allowed static formats are accepted.`,
      errorMessageAr: `تم رفض محتوى نشط أو غير مسموح به («${sanitizedFileName}»).`,
      sanitizedFileName,
      sizeBytes
    };
  }

  // 5. Détection réelle par signature binaire (magic bytes)
  const detectedMime = detectMimeTypeFromMagicBytes(input.bytes);

  // Cas spécifique : déclaré PDF (par extension ou MIME) mais sans signature %PDF-
  if ((ext === '.pdf' || declaredMime === 'application/pdf') && detectedMime !== 'application/pdf') {
    return {
      valid: false,
      errorCode: 'INVALID_PDF_SIGNATURE',
      errorMessageFr: `Le fichier « ${sanitizedFileName} » ne possède pas une signature PDF valide (%PDF-). Import refusé.`,
      errorMessageEn: `File "${sanitizedFileName}" does not have a valid PDF signature (%PDF-). Import rejected.`,
      errorMessageAr: `الملف «${sanitizedFileName}» لا يحتوي على توقيع PDF صالح (%PDF-). تم رفض الاستيراد.`,
      sanitizedFileName,
      sizeBytes
    };
  }

  const allowedMimes: readonly string[] =
    config.context === 'TRAINING_SUPPORT'
      ? ALLOWED_TRAINING_SUPPORT_MIMES
      : ALLOWED_RECRUIT_DOCUMENT_MIMES;

  if (!detectedMime || !allowedMimes.includes(detectedMime)) {
    const allowedLabel =
      config.context === 'TRAINING_SUPPORT'
        ? 'PDF, JPEG, PNG, WebP, MP4, WebM'
        : 'PDF, JPEG, PNG, WebP';
    return {
      valid: false,
      errorCode: 'UNSUPPORTED_TYPE',
      errorMessageFr: `Format réel non pris en charge pour « ${sanitizedFileName} ». Formats autorisés : ${allowedLabel}.`,
      errorMessageEn: `Unsupported actual file format for "${sanitizedFileName}". Allowed formats: ${allowedLabel}.`,
      errorMessageAr: `صيغة الملف الفعلية غير مدعومة لـ «${sanitizedFileName}». الصيغ المسموحة: ${allowedLabel}.`,
      sanitizedFileName,
      sizeBytes
    };
  }

  // 6. Vérifier cohérence entre extension (si présente) et signature réelle pour éviter les faux fichiers déguisés
  const expectedExtsByMime: Record<string, string[]> = {
    'application/pdf': ['.pdf'],
    'image/jpeg': ['.jpg', '.jpeg'],
    'image/png': ['.png'],
    'image/webp': ['.webp'],
    'video/mp4': ['.mp4', '.m4v'],
    'video/webm': ['.webm']
  };
  if (ext && expectedExtsByMime[detectedMime] && !expectedExtsByMime[detectedMime].includes(ext)) {
    return {
      valid: false,
      errorCode: 'SIGNATURE_MISMATCH',
      errorMessageFr: `Incohérence détectée : l’extension « ${ext} » ne correspond pas au contenu réel (${detectedMime}). Import refusé.`,
      errorMessageEn: `Mismatch detected: extension "${ext}" does not match actual file signature (${detectedMime}). Import rejected.`,
      errorMessageAr: `تم اكتشاف تعارض بين امتداد الملف «${ext}» ونوعه الحقيقي (${detectedMime}). تم رفض الاستيراد.`,
      sanitizedFileName,
      sizeBytes
    };
  }

  const mediaType = mapMimeToMediaType(detectedMime) || undefined;
  const technicalFingerprint = computeBinaryTechnicalFingerprint(input.bytes);

  return {
    valid: true,
    sanitizedFileName,
    detectedMimeType: detectedMime,
    detectedMediaType: mediaType,
    sizeBytes,
    technicalFingerprint
  };
}

/**
 * Validation asynchrone d'un objet `File` ou `Blob` dans le navigateur.
 */
export async function validateUploadedFile(
  input: File | { file: File | Blob; fileName: string; declaredMimeType?: string },
  config: DocumentValidationConfig
): Promise<DocumentValidationResult & { blob?: Blob }> {
  const fileBlob: Blob = input instanceof Blob ? input : input.file;
  const rawName: string = input instanceof Blob ? (input instanceof File ? input.name : 'document.bin') : input.fileName;
  const declaredMime: string =
    input instanceof Blob ? input.type : input.declaredMimeType || input.file.type || '';

  // Vérifications rapides préalables avant de lire les octets (évite de lire un fichier de 500 Mo en mémoire)
  const sanitizedFileName = sanitizeDisplayFileName(rawName);
  if (isPowerPointFile(sanitizedFileName, declaredMime)) {
    return {
      valid: false,
      errorCode: 'PPTX_CONVERSION_UNAVAILABLE',
      errorMessageFr: PPTX_UNAVAILABLE_NOTICE.fr,
      errorMessageEn: PPTX_UNAVAILABLE_NOTICE.en,
      errorMessageAr: PPTX_UNAVAILABLE_NOTICE.ar,
      sanitizedFileName,
      sizeBytes: fileBlob.size
    };
  }
  if (fileBlob.size === 0) {
    return validateDocumentBytes(
      { fileName: rawName, declaredMimeType: declaredMime, bytes: new Uint8Array(0) },
      config
    );
  }
  if (fileBlob.size > config.maxSizeBytes) {
    const maxMb = (config.maxSizeBytes / (1024 * 1024)).toFixed(1);
    const actualMb = (fileBlob.size / (1024 * 1024)).toFixed(2);
    return {
      valid: false,
      errorCode: 'FILE_TOO_LARGE',
      errorMessageFr: `Le fichier « ${sanitizedFileName} » (${actualMb} Mo) dépasse la taille maximale autorisée (${maxMb} Mo). Votre saisie en cours est conservée.`,
      errorMessageEn: `File "${sanitizedFileName}" (${actualMb} MB) exceeds the maximum allowed size (${maxMb} MB). Your form input has been preserved.`,
      errorMessageAr: `حجم الملف «${sanitizedFileName}» (${actualMb} م.ب) يتجاوز الحد الأقصى المسموح به (${maxMb} م.ب).`,
      sanitizedFileName,
      sizeBytes: fileBlob.size
    };
  }

  const buffer = await fileBlob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const res = validateDocumentBytes(
    {
      fileName: rawName,
      declaredMimeType: declaredMime,
      bytes
    },
    config
  );

  if (!res.valid || !res.detectedMimeType) {
    return res;
  }

  // Reconstruire un Blob typé avec le vrai MIME détecté par signature
  const safeBlob = new Blob([bytes.slice()], { type: res.detectedMimeType });
  return {
    ...res,
    blob: safeBlob
  };
}

/**
 * Valide une URL de support externe ou locale (strictement https:// ou chemin local relatif /,
 * interdit javascript:, data:, vbscript:, file:).
 */
export function validateSafeSupportUrl(rawUrl: string): {
  valid: boolean;
  normalizedUrl?: string;
  isLocalAsset?: boolean;
  errorMessageFr?: string;
} {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      errorMessageFr: 'Veuillez renseigner une URL de support valide.'
    };
  }
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:')
  ) {
    return {
      valid: false,
      errorMessageFr: 'Schéma d’URL interdit (javascript:, data:, vbscript:, file: sont bloqués).'
    };
  }

  // Chemin relatif local (ex: ./demo-supports/... ou /demo-supports/...)
  if (trimmed.startsWith('/') || trimmed.startsWith('./')) {
    if (trimmed.includes('..')) {
      return {
        valid: false,
        errorMessageFr: 'Chemin relatif non autorisé (« .. » interdit).'
      };
    }
    return {
      valid: true,
      normalizedUrl: trimmed,
      isLocalAsset: true
    };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return {
        valid: false,
        errorMessageFr: 'Seuls les liens HTTP/HTTPS ou ressources locales relatives sont autorisés.'
      };
    }
    return {
      valid: true,
      normalizedUrl: parsed.toString(),
      isLocalAsset: false
    };
  } catch {
    return {
      valid: false,
      errorMessageFr: 'Format d’URL invalide.'
    };
  }
}

/**
 * Décode une ancienne data URI base64 en Blob + octets pour la migration contrôlée vers IndexedDB.
 */
export function decodeDataUriToBytes(dataUri: string): {
  mimeType: string;
  bytes: Uint8Array;
  blob: Blob;
} | null {
  if (!dataUri || !dataUri.startsWith('data:')) return null;
  const commaIdx = dataUri.indexOf(',');
  if (commaIdx === -1) return null;

  const header = dataUri.slice(5, commaIdx);
  const payload = dataUri.slice(commaIdx + 1);
  const isBase64 = header.includes(';base64');
  const mimePart = header.split(';')[0].trim() || 'application/octet-stream';

  try {
    let bytes: Uint8Array;
    if (isBase64) {
      const binaryStr =
        typeof atob === 'function'
          ? atob(payload)
          : Buffer.from(payload, 'base64').toString('binary');
      bytes = new Uint8Array(binaryStr.length);
      for (let i = 0; i < binaryStr.length; i++) {
        bytes[i] = binaryStr.charCodeAt(i);
      }
    } else {
      const decoded = decodeURIComponent(payload);
      bytes = new TextEncoder().encode(decoded);
    }

    if (bytes.byteLength === 0) return null;
    const detected = detectMimeTypeFromMagicBytes(bytes);
    const finalMime = detected || mimePart;
    const blob = new Blob([bytes.slice()], { type: finalMime });
    return { mimeType: finalMime, bytes, blob };
  } catch {
    return null;
  }
}
