import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  FileText,
  Film,
  Image as ImageIcon,
  Link as LinkIcon,
  ShieldAlert,
  X,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { Language } from '../../types';
import {
  DEMO_SUPPORT_WATERMARK_NOTICE,
  PRODUCTION_AUTH_DOC_REMINDER,
  TrainingContentMediaType,
  getDocumentNotice
} from '../../types/documents';
import { TrackedObjectUrlManager, sharedObjectUrlManager } from '../../repositories/indexedDbBinaryStore';
import { validateSafeSupportUrl } from '../../services/documentValidationService';
import { PdfDocumentViewer, PdfSourceInput } from './PdfDocumentViewer';

export interface DocumentViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  title: string;
  subtitle?: string;
  mediaType: TrainingContentMediaType | 'UNAVAILABLE';
  blob?: Blob | null;
  url?: string | null;
  mimeType?: string;
  fileName?: string;
  versionBadge?: string;
  isDemoMaterial?: boolean;
  isSensitiveRecruitDoc?: boolean;
  unavailableReason?: string;
  consultationNotice?: string;
  objectUrlManager?: TrackedObjectUrlManager;
}

const MODAL_TEXT = {
  fr: {
    close: 'Fermer',
    unavailableTitle: 'Document binaire indisponible',
    unavailableDefault:
      'Aucun fichier binaire exploitable n’est disponible pour cet élément dans le stockage local IndexedDB.',
    imageError: 'Impossible de charger cette image (fichier absent, altéré ou ressource externe inaccessible).',
    videoError: 'Impossible de lire cette vidéo dans le navigateur (format ou ressource indisponible).',
    invalidLink: 'Lien externe bloqué par la validation de sécurité (protocole non autorisé).',
    openExternalLink: 'Ouvrir le lien externe vérifié',
    externalLinkNote: 'Ressource externe déclarée comme lien (jamais présentée comme un PDF interne).',
    resetZoom: '100%'
  },
  en: {
    close: 'Close',
    unavailableTitle: 'Binary document unavailable',
    unavailableDefault:
      'No usable binary file is available for this item in local IndexedDB storage.',
    imageError: 'Unable to load this image (missing, corrupted, or unreachable resource).',
    videoError: 'Unable to play this video in the browser (unsupported format or missing resource).',
    invalidLink: 'External link blocked by security validation (disallowed protocol).',
    openExternalLink: 'Open verified external link',
    externalLinkNote: 'External resource declared as a link (never presented as an internal PDF).',
    resetZoom: '100%'
  },
  ar: {
    close: 'إغلاق',
    unavailableTitle: 'الملف الثنائي غير متوفر',
    unavailableDefault: 'لا يوجد ملف ثنائي متاح لهذا العنصر في التخزين المحلي IndexedDB.',
    imageError: 'تعذر تحميل هذه الصورة (الملف مفقود أو تالف أو الرابط غير متاح).',
    videoError: 'تعذر تشغيل هذا الفيديو في المتصفح (الصيغة غير مدعومة أو الملف مفقود).',
    invalidLink: 'تم حظر الرابط الخارجي بسبب التحقق الأمني (بروتوكول غير مسموح).',
    openExternalLink: 'فتح الرابط الخارجي المتحقق منه',
    externalLinkNote: 'مورد خارجي مصرح به كرابط فقط (لا يُعرض أبداً كملف PDF داخلي).',
    resetZoom: '100%'
  }
} as const;

export const DocumentViewerModal: React.FC<DocumentViewerModalProps> = ({
  isOpen,
  onClose,
  lang,
  title,
  subtitle,
  mediaType,
  blob,
  url,
  mimeType,
  fileName,
  versionBadge,
  isDemoMaterial = false,
  isSensitiveRecruitDoc = false,
  unavailableReason,
  consultationNotice,
  objectUrlManager = sharedObjectUrlManager
}) => {
  const t = MODAL_TEXT[lang] || MODAL_TEXT.fr;
  const isRtl = lang === 'ar';

  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [imageZoom, setImageZoom] = useState<number>(1);
  const [mediaLoadError, setMediaLoadError] = useState<boolean>(false);

  // Création & révocation systématique de l'Object URL temporaire (uniquement pour IMAGE / VIDEO depuis Blob)
  useEffect(() => {
    setMediaLoadError(false);
    setImageZoom(1);

    if (!isOpen || !blob || mediaType === 'PDF' || mediaType === 'UNAVAILABLE') {
      setObjectUrl(null);
      return;
    }

    const createdUrl = objectUrlManager.create(blob);
    setObjectUrl(createdUrl);

    return () => {
      objectUrlManager.revoke(createdUrl);
      setObjectUrl(null);
    };
  }, [isOpen, blob, mediaType, objectUrlManager]);

  // Touche Échap pour fermer proprement
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const pdfSource: PdfSourceInput | null = useMemo(() => {
    if (mediaType !== 'PDF') return null;
    if (blob) return { type: 'blob', blob };
    if (url && url.trim().length > 0) return { type: 'url', url: url.trim() };
    return null;
  }, [mediaType, blob, url]);

  const resolvedMediaSrc = useMemo(() => {
    if (objectUrl) return objectUrl;
    if (url && url.trim().length > 0) return url.trim();
    return null;
  }, [objectUrl, url]);

  const linkValidation = useMemo(() => {
    if (mediaType !== 'LIEN' || !url) return null;
    return validateSafeSupportUrl(url);
  }, [mediaType, url]);

  if (!isOpen) return null;

  const renderIcon = () => {
    if (mediaType === 'PDF') return <FileText className="w-5 h-5 text-red-600" />;
    if (mediaType === 'IMAGE') return <ImageIcon className="w-5 h-5 text-blue-600" />;
    if (mediaType === 'VIDEO') return <Film className="w-5 h-5 text-purple-600" />;
    if (mediaType === 'LIEN') return <LinkIcon className="w-5 h-5 text-emerald-600" />;
    return <AlertTriangle className="w-5 h-5 text-amber-600" />;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        className="w-full max-w-4xl max-h-[92vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
      >
        {/* En-tête */}
        <div className="flex items-start justify-between gap-3 px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <div className="flex items-start gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-white border border-slate-200 shrink-0">
              {renderIcon()}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-bold text-slate-900 text-base truncate">{title}</h3>
                {versionBadge && (
                  <span className="px-2 py-0.5 text-[11px] font-mono font-bold rounded bg-slate-200 text-slate-800">
                    {versionBadge}
                  </span>
                )}
                {mimeType && (
                  <span className="px-2 py-0.5 text-[11px] font-mono rounded bg-blue-50 text-blue-800 border border-blue-200">
                    {mimeType}
                  </span>
                )}
              </div>
              {(subtitle || fileName) && (
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  {subtitle || fileName}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Bandeaux honnêtes */}
        {isSensitiveRecruitDoc && (
          <div className="px-5 py-2 bg-amber-50 border-b border-amber-200 text-amber-900 text-xs flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
            <span>{getDocumentNotice(PRODUCTION_AUTH_DOC_REMINDER, lang)}</span>
          </div>
        )}
        {consultationNotice && (
          <div className="px-5 py-2 bg-blue-50 border-b border-blue-200 text-blue-900 text-xs">
            {consultationNotice}
          </div>
        )}

        {/* Corps selon le type réel du média */}
        <div className="flex-1 overflow-auto p-4 bg-white">
          {mediaType === 'UNAVAILABLE' ||
          (mediaType === 'PDF' && !pdfSource) ||
          ((mediaType === 'IMAGE' || mediaType === 'VIDEO') && !resolvedMediaSrc) ? (
            <div className="my-8 max-w-xl mx-auto p-6 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 space-y-2 text-center">
              <AlertTriangle className="w-8 h-8 text-amber-600 mx-auto" />
              <h4 className="font-bold text-sm">{t.unavailableTitle}</h4>
              <p className="text-xs text-amber-900">
                {unavailableReason || t.unavailableDefault}
              </p>
            </div>
          ) : mediaType === 'PDF' && pdfSource ? (
            <PdfDocumentViewer
              source={pdfSource}
              title={title}
              lang={lang}
              showDemoWatermark={isDemoMaterial}
            />
          ) : mediaType === 'IMAGE' && resolvedMediaSrc ? (
            <div className="space-y-3">
              {isDemoMaterial && (
                <div className="px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold text-center">
                  {getDocumentNotice(DEMO_SUPPORT_WATERMARK_NOTICE, lang)}
                </div>
              )}
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setImageZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                  aria-label="Zoom out"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setImageZoom(1)}
                  className="px-2 py-1 text-xs font-mono rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  {Math.round(imageZoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => setImageZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                  aria-label="Zoom in"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
              </div>
              {mediaLoadError ? (
                <div role="alert" className="p-5 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs text-center space-y-2">
                  <AlertTriangle className="w-6 h-6 text-red-600 mx-auto" />
                  <p className="font-semibold">{t.imageError}</p>
                </div>
              ) : (
                <div
                  dir="ltr"
                  className="overflow-auto bg-slate-100 rounded-xl border border-slate-200 p-4 flex items-center justify-center min-h-[320px] max-h-[65vh]"
                >
                  <img
                    src={resolvedMediaSrc}
                    alt={title}
                    onError={() => setMediaLoadError(true)}
                    style={{ transform: `scale(${imageZoom})`, transformOrigin: 'center center' }}
                    className="max-w-full max-h-[60vh] object-contain rounded shadow transition-transform"
                  />
                </div>
              )}
            </div>
          ) : mediaType === 'VIDEO' && resolvedMediaSrc ? (
            <div className="space-y-3">
              {isDemoMaterial && (
                <div className="px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold text-center">
                  {getDocumentNotice(DEMO_SUPPORT_WATERMARK_NOTICE, lang)}
                </div>
              )}
              {mediaLoadError ? (
                <div role="alert" className="p-5 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs text-center space-y-2">
                  <AlertTriangle className="w-6 h-6 text-red-600 mx-auto" />
                  <p className="font-semibold">{t.videoError}</p>
                </div>
              ) : (
                <div
                  dir="ltr"
                  className="bg-slate-950 rounded-xl overflow-hidden border border-slate-800 flex items-center justify-center p-2"
                >
                  <video
                    controls
                    playsInline
                    preload="metadata"
                    src={resolvedMediaSrc}
                    onError={() => setMediaLoadError(true)}
                    className="w-full max-h-[62vh] rounded"
                  />
                </div>
              )}
            </div>
          ) : mediaType === 'LIEN' ? (
            <div className="my-6 max-w-xl mx-auto p-6 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <p className="text-xs text-slate-600">{t.externalLinkNote}</p>
              {linkValidation?.valid && url ? (
                <div className="space-y-3">
                  <p className="font-mono text-xs bg-white border border-slate-200 rounded-lg p-2.5 break-all text-slate-800">
                    {url}
                  </p>
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#003366] text-white text-xs font-semibold hover:bg-[#002855]"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>{t.openExternalLink}</span>
                  </a>
                </div>
              ) : (
                <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs font-semibold">
                  {linkValidation?.errorMessageFr || t.invalidLink}
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
