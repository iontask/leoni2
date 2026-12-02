/**
 * LEONI QualiTrack - Fiche Détail Recrue (Dossier Industriel)
 * Affiche l'historique multisite éventuel, le statut avec badge permanent, et les jalons du parcours 33 jours.
 * Sécurité & Confidentialité : Masquage partiel du CIN (sauf ADMINISTRATION), accès aux pièces sensibles
 * (Casier judiciaire, CNI) strictement réservé à l'Administration avec consultation journalisée,
 * et archivage (soft-delete) avec motif obligatoire consigné.
 */

import React, { Suspense, lazy, useState, useRef, useEffect } from 'react';
import {
  X,
  Building2,
  Calendar,
  Phone,
  FileCheck2,
  Award,
  AlertTriangle,
  Clock,
  Layers,
  Wrench,
  ShieldCheck,
  FileText,
  Upload,
  Camera,
  CheckCircle2,
  AlertCircle,
  Lock,
  Eye,
  Archive,
  DownloadCloud,
  Loader2,
  Sparkles
} from 'lucide-react';
import { Recruit, UserProfile, Language, SystemParameter, DocumentRequirement } from '../../types';
import {
  ANTIVIRUS_PRODUCTION_NOTICE,
  PRODUCTION_AUTH_DOC_REMINDER,
  TrainingContentMediaType,
  getDocumentNotice
} from '../../types/documents';
import { TRANSLATIONS, L, formatDateDisplay, getTypologyLabel, getRoleLabel, getDocRequirementLabel, maskCIN } from '../../i18n/translations';
import { RecruitStatusBadge } from './RecruitStatusBadge';
import { MetricsEngine } from '../../engine/metrics';
import { repositoryInstance } from '../../repositories/storageRepository';
import { scanDocumentWithOCR, getOCRServiceStatus, OCRServiceStatus } from '../../services/ocrService';
const DocumentViewerModal = lazy(() =>
  import('../viewers/DocumentViewerModal').then((m) => ({ default: m.DocumentViewerModal }))
);

interface RecruitDetailModalProps {
  recruit: Recruit | null;
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserProfile;
  parameters: SystemParameter[];
  requirements?: DocumentRequirement[];
  lang: Language;
  onNavigateToModule?: (module: 'AFFECTATION' | 'QUALIFICATION') => void;
  onRefreshParent?: () => Promise<void>;
}

export const RecruitDetailModal: React.FC<RecruitDetailModalProps> = ({
  recruit,
  isOpen,
  onClose,
  currentUser,
  parameters,
  requirements = [],
  lang,
  onNavigateToModule,
  onRefreshParent
}) => {
  const [archiveModalOpen, setArchiveModalOpen] = useState(false);
  const [motifArchivage, setMotifArchivage] = useState('');
  const [isSubmittingArchive, setIsSubmittingArchive] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [consultationNotice, setConsultationNotice] = useState<{ type: 'info' | 'error'; text: string } | null>(null);
  const [uploadingReqCode, setUploadingReqCode] = useState<string | null>(null);
  const [uploadMode, setUploadMode] = useState<'DIRECT' | 'OCR'>('DIRECT');
  const [activeReqCodeForUpload, setActiveReqCodeForUpload] = useState<string | null>(null);
  const [openingDocCode, setOpeningDocCode] = useState<string | null>(null);
  const [docViewerState, setDocViewerState] = useState<{
    isOpen: boolean;
    title: string;
    subtitle?: string;
    mediaType: TrainingContentMediaType | 'UNAVAILABLE';
    blob?: Blob | null;
    mimeType?: string;
    fileName?: string;
    isSensitive?: boolean;
    unavailableReason?: string;
  }>({
    isOpen: false,
    title: '',
    mediaType: 'UNAVAILABLE'
  });
  const [ocrStatus, setOcrStatus] = useState<OCRServiceStatus>({
    available: false,
    code: 'OCR_NOT_CONFIGURED',
    message: 'OCR non configuré'
  });
  const fileInputDetailRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    getOCRServiceStatus().then((status) => {
      if (active) setOcrStatus(status);
    });
    return () => {
      active = false;
    };
  }, [isOpen]);

  const handleTriggerDocUpload = (reqCode: string, mode: 'DIRECT' | 'OCR') => {
    setActiveReqCodeForUpload(reqCode);
    setUploadMode(mode);
    if (fileInputDetailRef.current) {
      fileInputDetailRef.current.value = '';
      fileInputDetailRef.current.click();
    }
  };

  const handleDocFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeReqCodeForUpload || !recruit) return;
    const targetCode = activeReqCodeForUpload;
    const mode = uploadMode;
    setUploadingReqCode(targetCode);
    setConsultationNotice(null);

    try {
      let confianceScore: number | undefined;
      let estSimule: boolean | undefined;

      if (mode === 'OCR') {
        const ocrRes = await scanDocumentWithOCR(file, { requirementCode: targetCode });
        confianceScore = ocrRes.confianceScore;
        estSimule = ocrRes.estSimule;
      }

      const attached = await repositoryInstance.attachBinaryDocumentToRecruit(
        recruit.id,
        {
          codeRequirement: targetCode,
          file,
          fileName: file.name,
          mimeType: file.type,
          confianceScore,
          estSimule
        },
        currentUser
      );

      recruit.documents = attached.recruit.documents;
      recruit.tauxCompletudeDossier = attached.recruit.tauxCompletudeDossier;
      recruit.dossierComplet = attached.recruit.dossierComplet;

      if (onRefreshParent) {
        await onRefreshParent();
      }

      setConsultationNotice({
        type: 'info',
        text:
          mode === 'OCR' && confianceScore !== undefined
            ? L(
                lang,
                `Document « ${attached.document.nomFichier} » analysé (${confianceScore}% confiance) et enregistré dans IndexedDB (hors localStorage).`,
                `Document "${attached.document.nomFichier}" scanned (${confianceScore}% confidence) and stored in IndexedDB (outside localStorage).`,
                `تم مسح الوثيقة "${attached.document.nomFichier}" وحفظها في IndexedDB بنجاح.`
              )
            : L(
                lang,
                `Document « ${attached.document.nomFichier} » vérifié et enregistré dans IndexedDB (métadonnées seules dans localStorage).`,
                `Document "${attached.document.nomFichier}" validated and stored in IndexedDB (metadata only in localStorage).`,
                `تم التحقق من الوثيقة "${attached.document.nomFichier}" وحفظها في IndexedDB.`
              )
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Impossible d'importer le document";
      setConsultationNotice({
        type: 'error',
        text: msg
      });
    } finally {
      setUploadingReqCode(null);
      setActiveReqCodeForUpload(null);
    }
  };

  if (!isOpen || !recruit) return null;

  const t = TRANSLATIONS[lang];
  const pMap = MetricsEngine.extractParametersMap(parameters);
  const metrics = MetricsEngine.calculateRecruitMetrics(recruit, pMap);

  const canAccessSensitive = currentUser.role === 'ADMINISTRATION' || currentUser.role === 'ADMIN';

  const isSensitiveDocument = (code: string) => {
    const c = code.toUpperCase();
    return c.includes('CASIER') || c.includes('CNI') || c.includes('CIN') || c.includes('JUDICIAIRE') || c === 'DOC_CNI' || c === 'DOC_CASIER';
  };

  const handleOpenRecruitDocument = async (reqCode: string, docName: string, isSensitive: boolean) => {
    if (isSensitive && !canAccessSensitive) {
      setConsultationNotice({
        type: 'error',
        text: L(
          lang,
          'Accès refusé : la consultation des pièces sensibles (CNI / Casier) est réservée aux rôles ADMIN et ADMINISTRATION.',
          'Access denied: viewing sensitive files (ID card / background check) is restricted to ADMIN and ADMINISTRATION roles.',
          'الولوج مرفوض: الاطلاع على الوثائق الحساسة محصور لأدوار الإدارة.'
        )
      });
      return;
    }

    setOpeningDocCode(reqCode);
    setConsultationNotice(null);
    try {
      const opened = await repositoryInstance.openRecruitDocumentBinary(recruit.id, reqCode, currentUser);
      if (onRefreshParent) await onRefreshParent();

      let mediaType: TrainingContentMediaType | 'UNAVAILABLE' = 'UNAVAILABLE';
      let unavailableReason: string | undefined;

      if (opened.blob) {
        if (opened.mimeType === 'application/pdf') {
          mediaType = 'PDF';
        } else if (opened.mimeType.startsWith('image/')) {
          mediaType = 'IMAGE';
        } else {
          mediaType = 'UNAVAILABLE';
          unavailableReason = L(
            lang,
            `Format binaire non prévisualisable en sécurité (${opened.mimeType}).`,
            `Binary format cannot be safely previewed (${opened.mimeType}).`,
            `صيغة الملف غير قابلة للمعاينة الآمنة (${opened.mimeType}).`
          );
        }
      } else {
        mediaType = 'UNAVAILABLE';
        if (opened.status === 'BINAIRE_ABSENT_APRES_RESTAURATION') {
          unavailableReason = L(
            lang,
            'Le fichier binaire n’est plus présent dans IndexedDB après restauration d’un snapshot JSON (les snapshots JSON ne contiennent que les métadonnées). Veuillez réimporter la pièce.',
            'The binary file is missing from IndexedDB after restoring a metadata-only JSON snapshot. Please upload the document again.',
            'الملف الثنائي غير موجود في IndexedDB بعد استرجاع نسخة JSON. يُرجى إعادة رفع الوثيقة.'
          );
        } else {
          unavailableReason = L(
            lang,
            'Cette pièce dispose uniquement de métadonnées enregistrées (aucun fichier binaire stocké dans IndexedDB). Utilisez le bouton « Importer » pour joindre un PDF ou une image réelle.',
            'This document has metadata only (no binary file stored in IndexedDB). Use the "Upload" button to attach a real PDF or image.',
            'تتوفر هذه الوثيقة على بيانات وصفية فقط دون ملف ثنائي في IndexedDB. استخدم زر الاستيراد لإرفاق ملف PDF أو صورة.'
          );
        }
      }

      setDocViewerState({
        isOpen: true,
        title: `${docName} — ${recruit.nom} ${recruit.prenom}`,
        subtitle: `${reqCode} • ${opened.fileName}`,
        mediaType,
        blob: opened.blob,
        mimeType: opened.mimeType,
        fileName: opened.fileName,
        isSensitive,
        unavailableReason
      });

      if (isSensitive) {
        setConsultationNotice({
          type: 'info',
          text: L(
            lang,
            `Consultation de « ${docName} » consignée au journal d'audit (matricule ${currentUser.matricule}, sans CIN complet).`,
            `Access to "${docName}" logged in the audit trail (ID ${currentUser.matricule}, without full National ID).`,
            `تم تسجيل الاطلاع على "${docName}" في سجل التدقيق (${currentUser.matricule}).`
          )
        });
      }
    } catch (err: unknown) {
      setConsultationNotice({
        type: 'error',
        text: err instanceof Error ? err.message : L(lang, 'Impossible d’ouvrir la pièce.', 'Unable to open document.', 'تعذر فتح الوثيقة.')
      });
    } finally {
      setOpeningDocCode(null);
    }
  };

  const handleConfirmArchive = async () => {
    if (!motifArchivage.trim()) {
      setArchiveError(
        L(
          lang,
          'Le motif circonstancié est obligatoire pour archiver le dossier (exigence IATF 16949 / VDA 6.3).',
          'A detailed justification is mandatory to archive the file (IATF 16949 / VDA 6.3 requirement).',
          'المبرر المفصل إلزامي لأرشفة الملف (متطلب IATF 16949 / VDA 6.3).'
        )
      );
      return;
    }
    setIsSubmittingArchive(true);
    setArchiveError(null);
    try {
      await repositoryInstance.archiveRecruit(recruit.id, motifArchivage.trim(), currentUser);
      if (onRefreshParent) await onRefreshParent();
      setArchiveModalOpen(false);
      onClose();
    } catch (err: any) {
      setArchiveError(err.message || L(lang, "Erreur lors de l'archivage.", 'Error while archiving file.', 'خطأ أثناء الأرشفة.'));
    } finally {
      setIsSubmittingArchive(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 md:p-6 overflow-y-auto"
        role="dialog"
        aria-modal="true"
      >
        <div className="w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden text-slate-800 flex flex-col max-h-[92vh]">
          {/* En-tête */}
          <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-b border-slate-200">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-blue-700 text-white flex items-center justify-center font-bold text-lg shadow-sm">
                {recruit.prenom[0]}
                {recruit.nom[0]}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900">
                    {recruit.nom} {recruit.prenom}
                  </h2>
                  <RecruitStatusBadge status={recruit.statut} size="sm" lang={lang} />
                  {recruit.estArchive && (
                    <span className="text-xs font-bold text-slate-700 bg-slate-200 border border-slate-300 px-2 py-0.5 rounded-sm">
                      {L(lang, 'Dossier Archivé', 'Archived File', 'ملف مؤرشف')}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-500 mt-0.5">
                  <span className="font-mono font-medium">
                    {t.cin}: <span className="font-bold text-slate-800">{maskCIN(recruit.cin, currentUser.role)}</span>
                    {!canAccessSensitive && (
                      <span className="text-[10px] text-slate-400 ml-1">
                        {L(lang, '(Affichage partiel - Donnée sensible)', '(Partially masked - Sensitive data)', '(عرض جزئي - معطى حساس)')}
                      </span>
                    )}
                  </span>
                  <span>•</span>
                  <span className="font-mono">
                    {L(lang, 'Matr', 'ID', 'الرقم')}: {recruit.matricule || L(lang, 'Non attribué', 'Not assigned', 'غير مسند')}
                  </span>
                </div>
              </div>
            </div>
            <button
              onClick={onClose}
              className="w-12 h-12 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 focus:outline-hidden cursor-pointer"
              aria-label={t.close}
            >
              <X className="w-6 h-6" />
            </button>
          </div>

          {/* Corps défilant */}
          <div className="p-6 overflow-y-auto space-y-6 text-sm">
            {/* Notification de consultation / import documentaire */}
            {consultationNotice && (
              <div
                className={`p-3 rounded-xl text-xs flex items-start justify-between gap-2 border ${
                  consultationNotice.type === 'error'
                    ? 'bg-rose-50 border-rose-300 text-rose-900'
                    : 'bg-blue-50 border-blue-200 text-blue-900'
                }`}
              >
                <div className="flex items-start gap-2">
                  {consultationNotice.type === 'error' ? (
                    <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                  ) : (
                    <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                  )}
                  <span>{consultationNotice.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setConsultationNotice(null)}
                  className="font-bold underline shrink-0 cursor-pointer"
                >
                  {t.close}
                </button>
              </div>
            )}

            {/* Alerte antécédent multisite si détecté */}
            {recruit.aHistoriqueAutreSite && (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 flex items-start gap-3 text-amber-900">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-xs uppercase tracking-wide">
                    {t.multiSiteAlert}
                  </p>
                  <p className="text-xs mt-0.5">
                    {L(lang, 'Dossier historique identifié sur le site :', 'Previous record identified at plant:', 'تم رصد سجل سابق في الموقع:')}{' '}
                    <span className="font-semibold">{recruit.siteOriginePrecedent || L(lang, 'Site externe LEONI', 'External LEONI plant', 'موقع ليوني آخر')}</span>.{' '}
                    {L(
                      lang,
                      'Les jalons antérieurs et motifs d’évaluation ont été consolidés sans rupture de suivi.',
                      'Prior milestones and evaluation history have been consolidated without continuity loss.',
                      'تم دمج المراحل والتقييمات السابقة دون انقطاع في التتبع.'
                    )}
                  </p>
                </div>
              </div>
            )}

            {/* Synthèse globale du parcours (33 jours) */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-blue-700" />
                  {L(
                    lang,
                    'Progression globale du parcours (École 5j + Poste 28j = 33 jours)',
                    'Overall Journey Progress (School 5d + Workstation 28d = 33 days)',
                    'التقدم الإجمالي للمسار (المدرسة 5 أيام + المركز 28 يوماً = 33 يوماً)'
                  )}
                </span>
                <span className="text-sm font-extrabold text-blue-700 font-mono">
                  {metrics.progressionGlobalePourcent}% ({metrics.joursTotalEffectues}/33 {L(lang, 'jours', 'days', 'يوماً')})
                </span>
              </div>
              <div className="w-full bg-slate-200 rounded-full h-3 overflow-hidden">
                <div
                  className="bg-blue-600 h-3 rounded-full transition-all duration-300"
                  style={{ width: `${metrics.progressionGlobalePourcent}%` }}
                />
              </div>
            </div>

            {/* Grille des étapes */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Étape 1 & Données RH */}
              <div className="border border-slate-200 rounded-xl p-4 bg-white space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-xs text-slate-500 uppercase tracking-wider flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-blue-700" />
                    {L(lang, 'Identité & Administration RH', 'Identity & HR Administration', 'الهوية والإدارة البشرية')}
                  </h3>
                  <span
                    className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-sm ${
                      recruit.statutLiaisonSAP === 'RECONCILIE'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {recruit.statutLiaisonSAP === 'RECONCILIE'
                      ? L(lang, 'SAP Réconcilié', 'SAP Reconciled', 'تمت مطابقة SAP')
                      : L(lang, 'En attente SAP', 'Pending SAP', 'في انتظار SAP')}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-slate-400 block">{t.entryDate}</span>
                    <span className="font-medium text-slate-800">{formatDateDisplay(recruit.dateEntree)}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">{t.birthDate}</span>
                    <span className="font-medium text-slate-800">{formatDateDisplay(recruit.dateNaissance)}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">{t.phone}</span>
                    <span className="font-medium text-slate-800 font-mono">
                      {canAccessSensitive ? recruit.telephone || '-' : L(lang, '•••••••••• (Protégé)', '•••••••••• (Protected)', '•••••••••• (محمي)')}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">{t.group}</span>
                    <span className="font-medium text-slate-800 font-mono">{recruit.groupeEcoleId || L(lang, 'Non assigné', 'Unassigned', 'غير معين')}</span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-400 block">{L(lang, 'Segment Prévisionnel', 'Planned Segment', 'القطاع المرتقب')}</span>
                    <span className="font-semibold text-slate-800">{recruit.segmentPrevisionnel || 'Faisceau Habitacle'}</span>
                  </div>
                </div>
              </div>

              {/* Checklist Administrative Paramétrable & Données Sensibles */}
              <div className="border border-slate-200 rounded-xl p-4 bg-white space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-xs text-slate-500 uppercase tracking-wider flex items-center gap-2">
                    <FileText className="w-4 h-4 text-blue-700" />
                    {L(lang, 'Checklist & Données Sensibles', 'Checklist & Sensitive Docs', 'الوثائق والمعطيات الحساسة')} ({recruit.tauxCompletudeDossier || 0}%)
                  </h3>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-sm ${
                      recruit.dossierComplet ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {recruit.dossierComplet
                      ? L(lang, 'Dossier Conforme', 'File Compliant', 'ملف مطابق')
                      : L(lang, 'Pièces Manquantes', 'Missing Documents', 'وثائق ناقصة')}
                  </span>
                </div>

                <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-[10px] text-amber-900 leading-relaxed">
                  {getDocumentNotice(ANTIVIRUS_PRODUCTION_NOTICE, lang)}
                </div>

                <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                  {(requirements || []).map((req) => {
                    const doc = recruit.documents ? recruit.documents[req.code] : undefined;
                    const isSensitive = isSensitiveDocument(req.code);
                    const reqLabel = getDocRequirementLabel(req, lang);
                    const hasBinaryInIdb = doc?.stockageBinaireStatut === 'DISPONIBLE_INDEXEDDB';
                    const isMissingAfterRestore = doc?.stockageBinaireStatut === 'BINAIRE_ABSENT_APRES_RESTAURATION';

                    return (
                      <div
                        key={req.id}
                        className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2 min-w-0">
                            {doc ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            ) : (
                              <AlertCircle
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  req.estObligatoire ? 'text-rose-500' : 'text-slate-400'
                                }`}
                              />
                            )}
                            <span className={`font-semibold truncate ${doc ? 'text-slate-800' : 'text-slate-500'}`}>
                              {reqLabel}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 flex-wrap">
                            {doc ? (
                              <>
                                <span className="text-[10px] text-emerald-700 font-mono font-bold bg-emerald-50 px-1.5 py-0.5 rounded-xs border border-emerald-200">
                                  {hasBinaryInIdb
                                    ? L(lang, 'IndexedDB', 'IndexedDB', 'IndexedDB')
                                    : isMissingAfterRestore
                                    ? L(lang, 'Binaire absent', 'Binary missing', 'ملف مفقود')
                                    : L(lang, 'Métadonnées', 'Metadata', 'بيانات')}
                                </span>
                                {doc.confianceScore !== undefined && (
                                  <span className="text-[10px] text-slate-500 font-mono bg-slate-100 px-1.5 py-0.5 rounded-xs">
                                    OCR: {doc.confianceScore}%
                                  </span>
                                )}
                                {!isSensitive && (
                                  <button
                                    type="button"
                                    disabled={openingDocCode === req.code}
                                    onClick={() => handleOpenRecruitDocument(req.code, reqLabel, false)}
                                    className="px-2 py-0.5 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[10px] flex items-center gap-1 cursor-pointer border border-blue-200"
                                  >
                                    <Eye className="w-3 h-3" />
                                    <span>{L(lang, 'Ouvrir', 'Open', 'فتح')}</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={uploadingReqCode === req.code}
                                  onClick={() => handleTriggerDocUpload(req.code, 'DIRECT')}
                                  className="px-2 py-0.5 rounded bg-white hover:bg-slate-100 text-slate-700 font-semibold text-[10px] flex items-center gap-1 cursor-pointer border border-slate-200"
                                  title={L(lang, 'Remplacer par un fichier PDF ou image stocké dans IndexedDB', 'Replace with a PDF or image stored in IndexedDB', 'استبدال بملف PDF أو صورة')}
                                >
                                  <Upload className="w-3 h-3" />
                                  <span>{L(lang, 'Importer', 'Upload', 'رفع')}</span>
                                </button>
                              </>
                            ) : (
                              <>
                                <span className="text-[10px] text-rose-600 font-bold bg-rose-50 px-1.5 py-0.5 rounded-xs border border-rose-200">
                                  {L(lang, 'Non fournie', 'Missing', 'غير متوفرة')}
                                </span>
                                <button
                                  type="button"
                                  disabled={uploadingReqCode === req.code}
                                  onClick={() => handleTriggerDocUpload(req.code, 'DIRECT')}
                                  className="min-h-[26px] px-2 py-0.5 rounded bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-800 font-bold text-[10px] flex items-center gap-1 cursor-pointer border border-emerald-200"
                                  title={L(lang, 'Importer un PDF ou une image dans IndexedDB', 'Upload a PDF or image to IndexedDB', 'استيراد ملف PDF أو صورة')}
                                >
                                  {uploadingReqCode === req.code && uploadMode === 'DIRECT' ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <Upload className="w-3 h-3" />
                                  )}
                                  <span>{L(lang, 'Importer', 'Upload', 'رفع')}</span>
                                </button>
                                {ocrStatus.available && (
                                  <button
                                    type="button"
                                    disabled={uploadingReqCode === req.code}
                                    onClick={() => handleTriggerDocUpload(req.code, 'OCR')}
                                    className="min-h-[26px] px-2 py-0.5 rounded bg-blue-50 hover:bg-blue-100 disabled:opacity-50 text-blue-700 font-bold text-[10px] flex items-center gap-1 cursor-pointer border border-blue-200"
                                  >
                                    {uploadingReqCode === req.code && uploadMode === 'OCR' ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Camera className="w-3 h-3" />
                                    )}
                                    <span>{L(lang, 'OCR', 'OCR', 'OCR')}</span>
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>

                        {/* Traitement spécifique des pièces sensibles (Casier judiciaire & CNI) */}
                        {isSensitive && (
                          <div className="pt-1 border-t border-slate-200 flex items-center justify-between gap-2 text-[11px]">
                            {canAccessSensitive ? (
                              <div className="flex items-center justify-between w-full gap-2">
                                <span className="text-amber-800 flex items-center gap-1 font-medium">
                                  <ShieldCheck className="w-3 h-3 text-amber-700 shrink-0" />
                                  {L(lang, 'Pièce sensible (contrôle démo)', 'Sensitive doc (demo check)', 'وثيقة حساسة')}
                                </span>
                                {doc && (
                                  <button
                                    type="button"
                                    disabled={openingDocCode === req.code}
                                    onClick={() => handleOpenRecruitDocument(req.code, reqLabel, true)}
                                    className="px-2 py-1 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold flex items-center gap-1 cursor-pointer border border-blue-200 shadow-2xs shrink-0"
                                  >
                                    <Eye className="w-3 h-3" />
                                    <span>
                                      {openingDocCode === req.code
                                        ? L(lang, 'Ouverture...', 'Opening...', 'جاري الفتح...')
                                        : L(lang, 'Ouvrir (Journalisé)', 'Open (Audit Logged)', 'فتح (مسجل)')}
                                    </span>
                                  </button>
                                )}
                              </div>
                            ) : (
                              <div className="w-full flex items-center gap-1.5 text-slate-500 bg-slate-100 p-1.5 rounded text-[10px]">
                                <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                                <span>{L(lang, "Fichier verrouillé : consultation réservée à l'Administration RH (rôle démo)", 'Locked file: access restricted to HR Administration (demo role)', 'ملف مقفل: الولوج محصور لإدارة الموارد البشرية')}</span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                <p className="text-[10px] text-slate-500 leading-relaxed">
                  {getDocumentNotice(PRODUCTION_AUTH_DOC_REMINDER, lang)}
                </p>
              </div>

              {/* Étape 2 : École de formation (5 jours) */}
              <div className="border border-slate-200 rounded-xl p-4 bg-white space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-xs text-slate-500 uppercase tracking-wider flex items-center gap-2">
                    <FileCheck2 className="w-4 h-4 text-sky-600" />
                    {L(lang, 'École de Câblage (5 jours)', 'Wire-Harness School (5 days)', 'مدرسة التكوين (5 أيام)')}
                  </h3>
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-sm ${
                      recruit.ecoleValidee ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {recruit.ecoleValidee
                      ? L(lang, 'Validée', 'Validated', 'مصادق عليها')
                      : `${recruit.ecoleJoursValides}/5 ${L(lang, 'jours', 'days', 'أيام')}`}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-slate-400 block">{t.theoryScore}</span>
                    <span className="font-bold text-slate-800 font-mono">
                      {recruit.ecoleScoreTheorie !== undefined ? `${recruit.ecoleScoreTheorie}/20` : L(lang, 'En attente', 'Pending', 'قيد الانتظار')}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">{t.practiceScore}</span>
                    <span className="font-bold text-slate-800 font-mono">
                      {recruit.ecoleScorePratique !== undefined ? `${recruit.ecoleScorePratique}/20` : L(lang, 'En attente', 'Pending', 'قيد الانتظار')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Étape 3 : Affectation au poste */}
              <div className="border border-slate-200 rounded-xl p-4 bg-white space-y-3">
                <h3 className="font-bold text-xs text-slate-500 uppercase tracking-wider flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-indigo-600" />
                  {L(lang, 'Affectation & Typologie Poste', 'Assignment & Station Typology', 'التوجيه ونوع المركز')}
                </h3>
                <div className="space-y-1.5 text-xs">
                  <div>
                    <span className="text-slate-400 block">{t.station} :</span>
                    <span className="font-semibold text-slate-800">
                      {getTypologyLabel(recruit.typologiePoste, lang)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-slate-400 block">{t.line}</span>
                      <span className="font-medium text-slate-700">{recruit.ligneAffectation || '-'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">{t.segment}</span>
                      <span className="font-medium text-slate-700">{recruit.segmentAffectation || '-'}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Étape 4 & 5 : Suivi Poste (28j) & Carré Magique */}
              <div className="border border-slate-200 rounded-xl p-4 bg-white space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-xs text-slate-500 uppercase tracking-wider flex items-center gap-2">
                    <Layers className="w-4 h-4 text-amber-600" />
                    {L(lang, 'Carré Magique (28 jours)', 'Magic Square (28 days)', 'المربع السحري (28 يوماً)')}
                  </h3>
                  <span className="font-mono text-xs font-bold text-amber-900 bg-amber-50 px-2 py-0.5 rounded-sm border border-amber-200">
                    {recruit.joursSuiviCompletes}/28 {L(lang, 'jours', 'days', 'يوماً')}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-slate-400 block">{L(lang, 'Score Carré Magique', 'Magic Square Score', 'نتيجة المربع السحري')}</span>
                    <span className="font-bold text-slate-800 font-mono">
                      {recruit.carreMagiqueScorePourcent !== undefined && recruit.carreMagiqueScorePourcent !== null ? (
                        <>
                          {recruit.carreMagiqueScorePourcent}%
                          {recruit.carreMagiqueCompletudePourcent !== undefined && (
                            <span className="text-[11px] font-normal text-slate-500 ml-1">
                              ({L(lang, 'complétude', 'completeness')} {recruit.carreMagiqueCompletudePourcent}%)
                            </span>
                          )}
                        </>
                      ) : recruit.carreMagiquePointsConformes > 0 ? (
                        <>
                          {recruit.carreMagiquePointsConformes}/16 {L(lang, 'pts (hérité)', 'pts (legacy)', 'نقطة (قديم)')} ({metrics.scoreConformiteCarreMagiquePourcent}%)
                        </>
                      ) : (
                        L(lang, 'Non évalué', 'Not evaluated', 'غير مقيّم')
                      )}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">{t.complianceAQL}</span>
                    <span className="font-bold text-slate-800 font-mono">
                      {recruit.tauxRespectAQL ? `${recruit.tauxRespectAQL}%` : '-'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Bloc Validation de Qualification */}
            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50 space-y-3">
              <h3 className="font-bold text-xs text-slate-500 uppercase tracking-wider flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                {L(lang, 'Visas de démonstration (non authentifiés) & Habilitation', 'Demonstration Visas (Unauthenticated) & Qualification', 'تأشيرات تجريبية (غير مصادق عليها) والتأهيل')}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-white rounded-lg border border-slate-200 flex items-center justify-between">
                  <div>
                    <span className="font-bold text-slate-800 block">{t.visaQuality}</span>
                    <span className="text-slate-500 text-[11px]">
                      {recruit.visaQualite
                        ? L(lang, `Visé (démo) par ${recruit.visaQualitePar}`, `Demo visa by ${recruit.visaQualitePar}`, `تأشيرة تجريبية من ${recruit.visaQualitePar}`)
                        : L(lang, 'En attente de visa Qualité', 'Awaiting Quality visa', 'في انتظار تأشيرة الجودة')}
                    </span>
                  </div>
                  <span
                    className={`px-2 py-1 rounded-md font-semibold text-[11px] ${
                      recruit.visaQualite ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {recruit.visaQualite ? L(lang, 'Visé (démo)', 'Demo visa', 'مؤشر (تجريبي)') : L(lang, 'Non visé', 'Pending', 'غير مؤشر')}
                  </span>
                </div>

                <div className="p-3 bg-white rounded-lg border border-slate-200 flex items-center justify-between">
                  <div>
                    <span className="font-bold text-slate-800 block">{t.visaProd}</span>
                    <span className="text-slate-500 text-[11px]">
                      {recruit.visaProduction
                        ? L(lang, `Visé (démo) par ${recruit.visaProductionPar}`, `Demo visa by ${recruit.visaProductionPar}`, `تأشيرة تجريبية من ${recruit.visaProductionPar}`)
                        : L(lang, 'En attente de visa RFM', 'Awaiting Production (RFM) visa', 'في انتظار تأشيرة الإنتاج')}
                    </span>
                  </div>
                  <span
                    className={`px-2 py-1 rounded-md font-semibold text-[11px] ${
                      recruit.visaProduction ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {recruit.visaProduction ? L(lang, 'Visé (démo)', 'Demo visa', 'مؤشر (تجريبي)') : L(lang, 'Non visé', 'Pending', 'غير مؤشر')}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Pied de modal avec cibles tactiles ≥ 48px */}
          <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-500">
                {L(lang, 'Profil actif :', 'Active role:', 'الدور النشط:')} <strong className="text-slate-800">{getRoleLabel(currentUser.role, lang)}</strong>
              </span>

              {/* Bouton Archiver (Soft-Delete) réservé RH */}
              {canAccessSensitive && !recruit.estArchive && (
                <button
                  type="button"
                  onClick={() => setArchiveModalOpen(true)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-600 hover:text-rose-700 hover:bg-rose-50 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  title={L(lang, 'Archivage avec motif obligatoire (aucune suppression définitive)', 'Archive with mandatory justification (no hard deletion)', 'أرشفة مع مبرر إلزامي')}
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>{L(lang, 'Archiver le dossier', 'Archive file', 'أرشفة الملف')}</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {recruit.statut === 'EN_ECOLE' && onNavigateToModule && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateToModule('AFFECTATION');
                  }}
                  className="min-h-[48px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold text-xs md:text-sm flex items-center gap-2 shadow-xs cursor-pointer"
                >
                  <Wrench className="w-4 h-4" />
                  <span>{L(lang, 'Ouvrir module Affectation', 'Open Assignment Module', 'فتح وحدة التوجيه')}</span>
                </button>
              )}

              {recruit.statut === 'EN_APPRENTISSAGE_POSTE' && onNavigateToModule && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateToModule('QUALIFICATION');
                  }}
                  className="min-h-[48px] px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-xs md:text-sm flex items-center gap-2 shadow-xs cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{L(lang, 'Ouvrir module Qualification', 'Open Qualification Module', 'فتح وحدة التأهيل')}</span>
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="min-h-[48px] px-6 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-medium text-xs md:text-sm cursor-pointer"
              >
                {t.close}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Modal de confirmation d'archivage avec motif obligatoire */}
      {archiveModalOpen && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-slate-900/70 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl p-6 max-w-lg w-full border border-slate-300 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-slate-900">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                <Archive className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-base">
                  {L(lang, 'Archiver le dossier opérateur (Soft-Delete)', 'Archive Operator File (Soft-Delete)', 'أرشفة ملف المشغل')}
                </h3>
                <p className="text-xs text-slate-500">
                  {L(
                    lang,
                    "Aucune suppression définitive autorisée selon IATF 16949. Le dossier est retiré du flux actif et conservé dans le registre d'audit.",
                    'No permanent deletion is permitted under IATF 16949. The file is removed from the active workflow and retained in the audit log.',
                    'لا يسمح بالحذف النهائي بموجب IATF 16949. يُسحب الملف من المسار النشط ويُحفظ في سجل التدقيق.'
                  )}
                </p>
              </div>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs text-slate-700 space-y-1">
              <div><strong>{L(lang, 'Opérateur :', 'Operator:', 'المشغل:')}</strong> {recruit.nom} {recruit.prenom}</div>
              <div><strong>{t.cin} :</strong> {maskCIN(recruit.cin, currentUser.role)}</div>
              <div><strong>{t.matricule} :</strong> {recruit.matricule || L(lang, 'Non attribué', 'Not assigned', 'غير مسند')}</div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 block">
                {L(lang, "Motif circonstancié d'archivage", 'Detailed Archiving Reason', 'سبب الأرشفة المفصل')} <span className="text-rose-600">*</span> :
              </label>
              <textarea
                value={motifArchivage}
                onChange={(e) => setMotifArchivage(e.target.value)}
                placeholder={L(
                  lang,
                  'Indiquez la raison exacte (ex: Désistement candidat le J3, départ volontaire avant fin intégration, fin de contrat)...',
                  'Specify the exact reason (e.g., Candidate withdrew on D3, voluntary departure before onboarding end, contract ended)...',
                  'حدد السبب الدقيق (مثلاً: انسحاب المترشح في اليوم 3، مغادرة طوعية، نهاية العقد)...'
                )}
                rows={3}
                className="w-full text-xs rounded-xl border border-slate-300 p-3 bg-white focus:ring-2 focus:ring-amber-500 outline-hidden"
              />
              {archiveError && (
                <p className="text-xs text-rose-600 font-medium">{archiveError}</p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setArchiveModalOpen(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                disabled={isSubmittingArchive || !motifArchivage.trim()}
                onClick={handleConfirmArchive}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 cursor-pointer shadow-xs"
              >
                <Archive className="w-4 h-4" />
                <span>{L(lang, "Confirmer l'archivage", 'Confirm Archive', 'تأكيد الأرشفة')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Visionneuse réelle de document recrue (PDF.js / Image / Indisponible — chargée à la demande) */}
      {docViewerState.isOpen && (
        <Suspense fallback={null}>
          <DocumentViewerModal
            isOpen={docViewerState.isOpen}
            onClose={() =>
              setDocViewerState({
                isOpen: false,
                title: '',
                mediaType: 'UNAVAILABLE'
              })
            }
            lang={lang}
            title={docViewerState.title}
            subtitle={docViewerState.subtitle}
            mediaType={docViewerState.mediaType}
            blob={docViewerState.blob}
            mimeType={docViewerState.mimeType}
            fileName={docViewerState.fileName}
            isSensitiveRecruitDoc={Boolean(docViewerState.isSensitive)}
            unavailableReason={docViewerState.unavailableReason}
          />
        </Suspense>
      )}

      {/* Input de fichier masqué pour import réel dans IndexedDB (PDF / PNG / JPG / WebP) */}
      <input
        ref={fileInputDetailRef}
        type="file"
        accept="application/pdf,image/png,image/jpeg,image/webp,.pdf,.png,.jpg,.jpeg,.webp"
        className="hidden"
        onChange={handleDocFileSelected}
      />
    </>
  );
};
