import React, { useMemo, useState, Suspense, lazy } from 'react';
import {
  AlertTriangle,
  Archive,
  BookOpen,
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  FilePlus2,
  FileText,
  History,
  Image as ImageIcon,
  Info,
  Link as LinkIcon,
  Plus,
  Send,
  Upload,
  Video,
  X
} from 'lucide-react';
import {
  Language,
  Recruit,
  TrainingContent,
  TrainingContentMediaType,
  TrainingContentStatus,
  TrainingTheme,
  UserProfile
} from '../../../types';
import {
  ANTIVIRUS_PRODUCTION_NOTICE,
  DEMO_SUPPORT_WATERMARK_NOTICE,
  SUPPORT_CONSULTATION_HONESTY_NOTICE,
  getDocumentNotice
} from '../../../types/documents';
import { L, TRANSLATIONS, formatDateDisplay } from '../../../i18n/translations';
import { repositoryInstance } from '../../../repositories/storageRepository';

const DocumentViewerModal = lazy(() =>
  import('../../viewers/DocumentViewerModal').then((m) => ({ default: m.DocumentViewerModal }))
);

interface SchoolSupportsTabProps {
  contents: TrainingContent[];
  recruits: Recruit[];
  currentUser: UserProfile;
  lang: Language;
  onMarkConsulted: (contentId: string, recruitId: string) => Promise<void>;
  onRefreshSupports?: () => Promise<void>;
}

interface ActiveViewerState {
  isOpen: boolean;
  title: string;
  subtitle?: string;
  mediaType: TrainingContentMediaType | 'UNAVAILABLE';
  blob?: Blob | null;
  url?: string | null;
  mimeType?: string;
  fileName?: string;
  versionBadge?: string;
  isDemoMaterial?: boolean;
  unavailableReason?: string;
  contentId?: string;
}

const INITIAL_VIEWER_STATE: ActiveViewerState = {
  isOpen: false,
  title: '',
  mediaType: 'UNAVAILABLE'
};

export const SchoolSupportsTab: React.FC<SchoolSupportsTabProps> = ({
  contents,
  recruits,
  currentUser,
  lang,
  onMarkConsulted,
  onRefreshSupports
}) => {
  const t = TRANSLATIONS[lang];
  const canManage = repositoryInstance.canRoleManageTrainingContents(currentUser.role);

  const [selectedDay, setSelectedDay] = useState<number | 'ALL'>('ALL');
  const [selectedTheme, setSelectedTheme] = useState<TrainingTheme | 'ALL'>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<TrainingContentStatus | 'ALL'>(
    canManage ? 'ALL' : 'PUBLIE'
  );
  const [selectedRecruitId, setSelectedRecruitId] = useState<string>(recruits[0]?.id || '');
  const [viewerState, setViewerState] = useState<ActiveViewerState>(INITIAL_VIEWER_STATE);
  const [openingContentId, setOpeningContentId] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<Record<string, boolean>>({});

  // Modal Création d'un nouveau support
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createCode, setCreateCode] = useState('');
  const [createTitreFr, setCreateTitreFr] = useState('');
  const [createTitreEn, setCreateTitreEn] = useState('');
  const [createTitreAr, setCreateTitreAr] = useState('');
  const [createDescriptionFr, setCreateDescriptionFr] = useState('');
  const [createDescriptionAr, setCreateDescriptionAr] = useState('');
  const [createTheme, setCreateTheme] = useState<TrainingTheme>('SECURITE_5S');
  const [createDay, setCreateDay] = useState<number>(1);
  const [createDuration, setCreateDuration] = useState<number>(15);
  const [createLang, setCreateLang] = useState<'fr' | 'en' | 'ar' | 'multi'>('multi');
  const [createMediaType, setCreateMediaType] = useState<TrainingContentMediaType>('PDF');
  const [createStatusInitial, setCreateStatusInitial] = useState<'BROUILLON' | 'PUBLIE'>('BROUILLON');
  const [createExternalUrl, setCreateExternalUrl] = useState('');
  const [createSelectedFile, setCreateSelectedFile] = useState<File | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [isSubmittingCreate, setIsSubmittingCreate] = useState(false);

  // Modal Édition métadonnées
  const [editTarget, setEditTarget] = useState<TrainingContent | null>(null);
  const [editTitreFr, setEditTitreFr] = useState('');
  const [editTitreEn, setEditTitreEn] = useState('');
  const [editTitreAr, setEditTitreAr] = useState('');
  const [editDescriptionFr, setEditDescriptionFr] = useState('');
  const [editDescriptionAr, setEditDescriptionAr] = useState('');
  const [editDay, setEditDay] = useState<number>(1);
  const [editDuration, setEditDuration] = useState<number>(15);
  const [editTheme, setEditTheme] = useState<TrainingTheme>('SECURITE_5S');
  const [editError, setEditError] = useState<string | null>(null);
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);

  // Modal Nouvelle version
  const [versionTarget, setVersionTarget] = useState<TrainingContent | null>(null);
  const [versionMediaType, setVersionMediaType] = useState<TrainingContentMediaType>('PDF');
  const [versionFile, setVersionFile] = useState<File | null>(null);
  const [versionExternalUrl, setVersionExternalUrl] = useState('');
  const [versionMotif, setVersionMotif] = useState('');
  const [versionPublishNow, setVersionPublishNow] = useState(false);
  const [versionError, setVersionError] = useState<string | null>(null);
  const [isSubmittingVersion, setIsSubmittingVersion] = useState(false);

  const days = [1, 2, 3, 4, 5];

  const filtered = useMemo(() => {
    return contents.filter((c) => {
      const effectiveStatus = c.statut || 'PUBLIE';
      if (!canManage && effectiveStatus !== 'PUBLIE') return false;
      if (canManage && selectedStatus !== 'ALL' && effectiveStatus !== selectedStatus) return false;
      if (selectedDay !== 'ALL' && c.jourEcoleRattache !== selectedDay) return false;
      if (selectedTheme !== 'ALL' && c.theme !== selectedTheme) return false;
      return true;
    });
  }, [contents, canManage, selectedStatus, selectedDay, selectedTheme]);

  const activeRecruit = recruits.find((r) => r.id === selectedRecruitId);

  const getLocalizedTitle = (c: TrainingContent) =>
    lang === 'ar' ? c.titreAr || c.titreFr : lang === 'en' ? c.titreEn || c.titreFr : c.titreFr;

  const getLocalizedDescription = (c: TrainingContent) =>
    lang === 'ar'
      ? c.descriptionAr || c.descriptionFr || ''
      : lang === 'en'
      ? c.descriptionEn || c.descriptionFr || ''
      : c.descriptionFr || '';

  const getThemeBadge = (theme: TrainingTheme) => {
    switch (theme) {
      case 'SECURITE_5S':
        return { label: L(lang, '5S & Sécurité', '5S & Safety', '5S والسلامة'), color: 'bg-emerald-100 text-emerald-800' };
      case 'CABLERIE_BASE':
        return { label: L(lang, 'Schémas & Normes DIN', 'Wiring & DIN Standards', 'المخططات ومعايير DIN'), color: 'bg-blue-100 text-blue-800' };
      case 'CONNECTIQUE':
        return { label: L(lang, 'Connectique & Toufix', 'Connectors & Toufix', 'الموصلات وتوفيكس'), color: 'bg-purple-100 text-purple-800' };
      case 'GESTE_POSTE':
        return { label: L(lang, 'Sertissage & Gestuelle', 'Crimping & Technique', 'الكبس والحركات المهنية'), color: 'bg-amber-100 text-amber-800' };
      case 'QUALITE_DEFAUT':
        return { label: L(lang, 'Qualité Zéro Défaut', 'Zero-Defect Quality', 'جودة صفر عيوب'), color: 'bg-rose-100 text-rose-800' };
    }
  };

  const getStatusBadge = (status?: TrainingContentStatus) => {
    const s = status || 'PUBLIE';
    if (s === 'PUBLIE') {
      return {
        label: L(lang, 'Publié', 'Published', 'منشور'),
        className: 'bg-emerald-100 text-emerald-800 border-emerald-200'
      };
    }
    if (s === 'BROUILLON') {
      return {
        label: L(lang, 'Brouillon', 'Draft', 'مسودة'),
        className: 'bg-amber-100 text-amber-900 border-amber-300'
      };
    }
    return {
      label: L(lang, 'Archivé', 'Archived', 'مؤرشف'),
      className: 'bg-slate-200 text-slate-700 border-slate-300'
    };
  };

  const getMediaTypeIcon = (type: TrainingContentMediaType) => {
    switch (type) {
      case 'PDF':
        return <FileText className="w-4 h-4 text-rose-600" />;
      case 'IMAGE':
        return <ImageIcon className="w-4 h-4 text-blue-600" />;
      case 'VIDEO':
        return <Video className="w-4 h-4 text-purple-600" />;
      case 'LIEN':
        return <LinkIcon className="w-4 h-4 text-teal-600" />;
    }
  };

  const handleOpenSupport = async (content: TrainingContent, targetVersion?: number) => {
    setOpeningContentId(content.id);
    setFeedbackBanner(null);
    try {
      const opened = await repositoryInstance.openTrainingContentBinary(content.id, targetVersion);
      const vSnap = opened.versionSnapshot;
      const versionBadge = `v${vSnap.version}`;
      const mediaType: TrainingContentMediaType | 'UNAVAILABLE' = opened.binaryMissing
        ? 'UNAVAILABLE'
        : vSnap.typeSupport;

      setViewerState({
        isOpen: true,
        title: getLocalizedTitle(content),
        subtitle: `${content.code} • J${content.jourEcoleRattache} • ${vSnap.typeSupport}`,
        mediaType,
        blob: opened.blob,
        url: opened.urlSupport || null,
        mimeType: opened.mimeType,
        fileName: opened.fileName,
        versionBadge,
        isDemoMaterial: Boolean(content.contenuDemonstration),
        unavailableReason: opened.binaryMissing
          ? L(
              lang,
              'Le fichier binaire de cette version est absent du stockage local IndexedDB (par exemple après restauration d’un snapshot JSON sans binaires). Réimportez une version valide.',
              'The binary file for this version is missing from local IndexedDB storage (for example after restoring a metadata-only JSON snapshot). Please upload a new version.',
              'الملف الثنائي لهذه النسخة غير متوفر في التخزين المحلي IndexedDB (مثلاً بعد استعادة نسخة JSON بدون ملفات ثنائية).'
            )
          : undefined,
        contentId: content.id
      });
    } catch (err: unknown) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : L(lang, 'Impossible d’ouvrir le support.', 'Unable to open resource.', 'تعذر فتح المحتوى.')
      });
    } finally {
      setOpeningContentId(null);
    }
  };

  const handleMarkConsulted = async (contentId: string) => {
    if (!selectedRecruitId) return;
    await onMarkConsulted(contentId, selectedRecruitId);
  };

  const handleCreateSupportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (!createTitreFr.trim()) {
      setCreateError(L(lang, 'Le titre en français est obligatoire.', 'French title is required.', 'العنوان بالفرنسية إلزامي.'));
      return;
    }
    if (createMediaType === 'LIEN' && !createExternalUrl.trim()) {
      setCreateError(L(lang, 'Veuillez renseigner une URL http(s) valide.', 'Please enter a valid http(s) URL.', 'يرجى إدخال رابط http(s) صالح.'));
      return;
    }
    if (createMediaType !== 'LIEN' && !createSelectedFile) {
      setCreateError(
        L(
          lang,
          'Sélectionnez un fichier binaire (PDF, PNG/JPG/WebP ou MP4/WebM) à stocker dans IndexedDB.',
          'Select a binary file (PDF, PNG/JPG/WebP, or MP4/WebM) to store in IndexedDB.',
          'اختر ملفاً ثنائياً لتخزينه في IndexedDB.'
        )
      );
      return;
    }

    setIsSubmittingCreate(true);
    try {
      await repositoryInstance.createTrainingContent(
        {
          code: createCode.trim() || `SUP-J${createDay}-${Date.now().toString().slice(-4)}`,
          titreFr: createTitreFr.trim(),
          titreEn: createTitreEn.trim() || createTitreFr.trim(),
          titreAr: createTitreAr.trim() || createTitreFr.trim(),
          descriptionFr: createDescriptionFr.trim(),
          descriptionAr: createDescriptionAr.trim(),
          theme: createTheme,
          typeSupport: createMediaType,
          langue: createLang,
          jourEcoleRattache: createDay,
          dureeEstimeeMinutes: Math.max(1, createDuration || 10),
          urlSupport: createMediaType === 'LIEN' ? createExternalUrl.trim() : undefined,
          file: createMediaType !== 'LIEN' ? createSelectedFile || undefined : undefined,
          fileName: createSelectedFile?.name,
          statutInitial: createStatusInitial,
          contenuDemonstration: false
        },
        currentUser
      );
      if (onRefreshSupports) await onRefreshSupports();
      // Reset uniquement après succès (conservation totale des champs en cas d'erreur)
      setCreateModalOpen(false);
      setCreateCode('');
      setCreateTitreFr('');
      setCreateTitreEn('');
      setCreateTitreAr('');
      setCreateDescriptionFr('');
      setCreateDescriptionAr('');
      setCreateExternalUrl('');
      setCreateSelectedFile(null);
      setFeedbackBanner({
        type: 'success',
        message: L(
          lang,
          'Support créé et enregistré (binaire stocké hors localStorage dans IndexedDB).',
          'Training resource created and saved (binary stored in IndexedDB outside localStorage).',
          'تم إنشاء المحتوى وحفظه بنجاح.'
        )
      });
    } catch (err: unknown) {
      setCreateError(err instanceof Error ? err.message : L(lang, 'Erreur lors de la création.', 'Creation failed.', 'فشل الإنشاء.'));
    } finally {
      setIsSubmittingCreate(false);
    }
  };

  const openEditModal = (content: TrainingContent) => {
    setEditTarget(content);
    setEditTitreFr(content.titreFr);
    setEditTitreEn(content.titreEn || '');
    setEditTitreAr(content.titreAr || '');
    setEditDescriptionFr(content.descriptionFr || '');
    setEditDescriptionAr(content.descriptionAr || '');
    setEditDay(content.jourEcoleRattache);
    setEditDuration(content.dureeEstimeeMinutes);
    setEditTheme(content.theme);
    setEditError(null);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setEditError(null);
    if (!editTitreFr.trim()) {
      setEditError(L(lang, 'Le titre est obligatoire.', 'Title is required.', 'العنوان إلزامي.'));
      return;
    }
    setIsSubmittingEdit(true);
    try {
      await repositoryInstance.updateTrainingContentMetadata(
        editTarget.id,
        {
          titreFr: editTitreFr.trim(),
          titreEn: editTitreEn.trim() || editTitreFr.trim(),
          titreAr: editTitreAr.trim() || editTitreFr.trim(),
          descriptionFr: editDescriptionFr.trim(),
          descriptionAr: editDescriptionAr.trim(),
          jourEcoleRattache: editDay,
          dureeEstimeeMinutes: Math.max(1, editDuration || 10),
          theme: editTheme
        },
        currentUser
      );
      if (onRefreshSupports) await onRefreshSupports();
      setEditTarget(null);
      setFeedbackBanner({
        type: 'success',
        message: L(lang, 'Métadonnées du support mises à jour.', 'Resource metadata updated.', 'تم تحديث بيانات المحتوى.')
      });
    } catch (err: unknown) {
      setEditError(err instanceof Error ? err.message : L(lang, 'Erreur de mise à jour.', 'Update failed.', 'فشل التحديث.'));
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  const handlePublish = async (content: TrainingContent) => {
    setFeedbackBanner(null);
    try {
      await repositoryInstance.publishTrainingContent(content.id, currentUser);
      if (onRefreshSupports) await onRefreshSupports();
      setFeedbackBanner({
        type: 'success',
        message: L(lang, `Support « ${content.code} » publié (visible aux formateurs et recrues).`, `Resource "${content.code}" published.`, `تم نشر المحتوى "${content.code}".`)
      });
    } catch (err: unknown) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Erreur publication'
      });
    }
  };

  const handleArchive = async (content: TrainingContent) => {
    setFeedbackBanner(null);
    try {
      await repositoryInstance.archiveTrainingContent(
        content.id,
        currentUser,
        'Archivage depuis la bibliothèque pédagogique'
      );
      if (onRefreshSupports) await onRefreshSupports();
      setFeedbackBanner({
        type: 'success',
        message: L(lang, `Support « ${content.code} » archivé (historique conservé).`, `Resource "${content.code}" archived (history preserved).`, `تمت أرشفة المحتوى "${content.code}".`)
      });
    } catch (err: unknown) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Erreur archivage'
      });
    }
  };

  const openVersionModal = (content: TrainingContent) => {
    setVersionTarget(content);
    setVersionMediaType(content.typeSupport);
    setVersionFile(null);
    setVersionExternalUrl(content.typeSupport === 'LIEN' ? content.urlSupport : '');
    setVersionMotif('');
    setVersionPublishNow(content.statut === 'PUBLIE');
    setVersionError(null);
  };

  const handleCreateVersionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!versionTarget) return;
    setVersionError(null);
    if (versionMediaType === 'LIEN' && !versionExternalUrl.trim()) {
      setVersionError(L(lang, 'URL externe requise.', 'External URL is required.', 'الرابط الخارجي مطلوب.'));
      return;
    }
    if (versionMediaType !== 'LIEN' && !versionFile) {
      setVersionError(L(lang, 'Sélectionnez le nouveau fichier binaire.', 'Select the new binary file.', 'اختر الملف الثنائي الجديد.'));
      return;
    }

    setIsSubmittingVersion(true);
    try {
      const updated = await repositoryInstance.createTrainingContentVersion(
        versionTarget.id,
        {
          typeSupport: versionMediaType,
          file: versionMediaType !== 'LIEN' ? versionFile || undefined : undefined,
          fileName: versionFile?.name,
          urlSupport: versionMediaType === 'LIEN' ? versionExternalUrl.trim() : undefined,
          motifVersion: versionMotif.trim() || undefined,
          publishImmediately: versionPublishNow
        },
        currentUser
      );
      if (onRefreshSupports) await onRefreshSupports();
      setVersionTarget(null);
      setVersionFile(null);
      setFeedbackBanner({
        type: 'success',
        message: L(
          lang,
          `Version v${updated.version} créée pour « ${updated.code} ». Les versions antérieures restent consultables et immuables.`,
          `Version v${updated.version} created for "${updated.code}". Previous versions remain immutable and viewable.`,
          `تم إنشاء النسخة v${updated.version} بنجاح مع الحفاظ على النسخ السابقة.`
        )
      });
    } catch (err: unknown) {
      setVersionError(err instanceof Error ? err.message : L(lang, 'Erreur création de version.', 'Version creation failed.', 'فشل إنشاء النسخة.'));
    } finally {
      setIsSubmittingVersion(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* En-tête + Notice d'honnêteté pédagogique + Filtres */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-blue-700" />
              {L(lang, 'Supports de cours & bibliothèque documentaire (J1 à J5)', 'Training Materials & Document Library (D1–D5)', 'المكتبة الرقمية لمدرسة التكوين')}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {L(
                lang,
                'Consultation réelle PDF (PDF.js local), images, vidéos et liens vérifiés. Stockage des nouveaux fichiers dans IndexedDB avec gestion de versions.',
                'Real PDF viewing (local PDF.js), images, videos, and verified links. New binaries stored in IndexedDB with version history.',
                'عرض فعلي لملفات PDF والصور والفيديو والروابط الموثقة مع إدارة الإصدارات والتخزين في IndexedDB.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Choix de la recrue active pour consultation technique */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-500 whitespace-nowrap">
                {L(lang, 'Journal consultation :', 'View log recruit:', 'تسجيل الاطلاع:')}
              </span>
              <select
                value={selectedRecruitId}
                onChange={(e) => setSelectedRecruitId(e.target.value)}
                className="min-h-[42px] px-3 rounded-xl border border-slate-300 text-xs text-slate-900 font-semibold bg-white"
              >
                {recruits.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.nom} {r.prenom}
                  </option>
                ))}
              </select>
            </div>

            {canManage && (
              <button
                type="button"
                onClick={() => {
                  setCreateError(null);
                  setCreateModalOpen(true);
                }}
                className="min-h-[42px] px-3.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>{L(lang, 'Ajouter un support', 'Add Resource', 'إضافة محتوى')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Bandeau d'honnêteté sur la consultation technique */}
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 flex items-start gap-2">
          <Info className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
          <span>{getDocumentNotice(SUPPORT_CONSULTATION_HONESTY_NOTICE, lang)}</span>
        </div>

        {feedbackBanner && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
              feedbackBanner.type === 'success'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                : 'bg-rose-50 border-rose-300 text-rose-900'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedbackBanner.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
              )}
              <span>{feedbackBanner.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedbackBanner(null)}
              className="text-xs font-bold underline cursor-pointer"
            >
              {t.close}
            </button>
          </div>
        )}

        {/* Filtres par Jour, Thème et Statut (si gestionnaire) */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <div className="flex bg-slate-100 p-1 rounded-xl flex-wrap">
            <button
              type="button"
              onClick={() => setSelectedDay('ALL')}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                selectedDay === 'ALL'
                  ? 'bg-white text-blue-800 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {L(lang, 'J1–J5', 'D1–D5', 'ي1–ي5')}
            </button>
            {days.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setSelectedDay(d)}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  selectedDay === d
                    ? 'bg-blue-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {L(lang, `J${d}`, `D${d}`, `ي${d}`)}
              </button>
            ))}
          </div>

          <div className="flex bg-slate-100 p-1 rounded-xl flex-wrap">
            {(
              [
                ['ALL', L(lang, 'Tous les thèmes', 'All Topics', 'كل المواضيع')],
                ['SECURITE_5S', L(lang, '5S / Sécurité', '5S / Safety', '5S / السلامة')],
                ['CABLERIE_BASE', L(lang, 'Normes DIN', 'DIN Standards', 'معايير DIN')],
                ['CONNECTIQUE', L(lang, 'Connectique', 'Connectors', 'الموصلات')],
                ['GESTE_POSTE', L(lang, 'Gestuelle', 'Technique', 'الحركات')],
                ['QUALITE_DEFAUT', L(lang, 'Qualité', 'Quality', 'الجودة')]
              ] as Array<[TrainingTheme | 'ALL', string]>
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setSelectedTheme(val)}
                className={`min-h-[38px] px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  selectedTheme === val
                    ? 'bg-white text-blue-800 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {canManage && (
            <div className="flex bg-slate-100 p-1 rounded-xl flex-wrap">
              {(
                [
                  ['ALL', L(lang, 'Tous statuts', 'All statuses', 'كل الحالات')],
                  ['PUBLIE', L(lang, 'Publiés', 'Published', 'منشور')],
                  ['BROUILLON', L(lang, 'Brouillons', 'Drafts', 'مسودة')],
                  ['ARCHIVE', L(lang, 'Archivés', 'Archived', 'مؤرشف')]
                ] as Array<[TrainingContentStatus | 'ALL', string]>
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setSelectedStatus(val)}
                  className={`min-h-[38px] px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    selectedStatus === val
                      ? 'bg-slate-900 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Grille des supports */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          {L(
            lang,
            'Aucun support ne correspond aux filtres sélectionnés.',
            'No training resources match the selected filters.',
            'لا توجد محتويات مطابقة للمعايير المختارة.'
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((content) => {
            const themeInfo = getThemeBadge(content.theme);
            const statusInfo = getStatusBadge(content.statut);
            const hasConsulted = activeRecruit
              ? content.consulteParRecrues.includes(activeRecruit.id)
              : false;
            const versionCount = content.historiqueVersions?.length || 1;
            const isHistoryOpen = Boolean(expandedHistoryIds[content.id]);

            return (
              <div
                key={content.id}
                className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs hover:shadow-md transition-shadow flex flex-col justify-between"
              >
                <div className="p-4 sm:p-5 space-y-3">
                  {/* Header carte */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 text-blue-800 font-extrabold text-xs flex items-center justify-center font-mono">
                        J{content.jourEcoleRattache}
                      </span>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${themeInfo.color}`}>
                        {themeInfo.label}
                      </span>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${statusInfo.className}`}>
                        {statusInfo.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-600 text-xs font-mono">
                      {getMediaTypeIcon(content.typeSupport)}
                      <span className="font-bold">{content.typeSupport}</span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-700">
                        v{content.version || 1}
                      </span>
                    </div>
                  </div>

                  {/* Bandeau support fictif de démonstration */}
                  {content.contenuDemonstration && (
                    <div className="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-900">
                      {getDocumentNotice(DEMO_SUPPORT_WATERMARK_NOTICE, lang)}
                    </div>
                  )}

                  {/* Titre & Description */}
                  <div>
                    <div className="text-[11px] font-mono text-slate-400">{content.code}</div>
                    <h3 className="font-bold text-sm text-slate-900 line-clamp-2 mt-0.5">
                      {getLocalizedTitle(content)}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1 line-clamp-3">
                      {getLocalizedDescription(content)}
                    </p>
                  </div>

                  {/* Métadonnées version / auteur / date */}
                  <div className="text-[11px] text-slate-500 space-y-1 pt-2 border-t border-slate-100">
                    <div className="flex items-center justify-between font-mono">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        ~{content.dureeEstimeeMinutes} min
                      </span>
                      <span>
                        {L(lang, 'Consultations tech. :', 'Tech. views:', 'اطلاعات تقنية:')}{' '}
                        <strong>{content.consulteParRecrues.length}</strong>
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-400">
                      <span className="truncate">
                        {content.auteurNom || 'LEONI Learning'}
                        {content.datePublication ? ` • ${formatDateDisplay(content.datePublication)}` : ''}
                      </span>
                      {versionCount > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedHistoryIds((prev) => ({ ...prev, [content.id]: !prev[content.id] }))
                          }
                          className="text-blue-700 hover:underline font-bold flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <History className="w-3 h-3" />
                          <span>
                            {versionCount} {L(lang, 'versions', 'versions', 'نسخ')}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Historique des versions consultables */}
                  {isHistoryOpen && content.historiqueVersions && content.historiqueVersions.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        {L(lang, 'Historique immuable des versions', 'Immutable Version History', 'سجل الإصدارات الثابت')}
                      </div>
                      {content.historiqueVersions
                        .slice()
                        .sort((a, b) => b.version - a.version)
                        .map((vSnap) => (
                          <div
                            key={vSnap.version}
                            className="flex items-center justify-between gap-2 text-[11px] bg-white px-2 py-1.5 rounded-lg border border-slate-200"
                          >
                            <div className="min-w-0">
                              <span className="font-mono font-bold text-slate-800">v{vSnap.version}</span>{' '}
                              <span className="text-slate-500">({vSnap.typeSupport})</span>
                              {vSnap.motifVersion && (
                                <span className="block text-[10px] text-slate-400 truncate">{vSnap.motifVersion}</span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleOpenSupport(content, vSnap.version)}
                              className="px-2 py-1 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[10px] cursor-pointer shrink-0"
                            >
                              {L(lang, 'Ouvrir', 'Open', 'فتح')} v{vSnap.version}
                            </button>
                          </div>
                        ))}
                    </div>
                  )}

                  {/* Actions de gouvernance (Admin / Administration / Référent Learning) */}
                  {canManage && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => openEditModal(content)}
                        className="px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>{L(lang, 'Métadonnées', 'Metadata', 'تعديل')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openVersionModal(content)}
                        className="px-2 py-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <FilePlus2 className="w-3 h-3" />
                        <span>{L(lang, 'Nouvelle version', 'New version', 'إصدار جديد')}</span>
                      </button>

                      {content.statut === 'BROUILLON' && (
                        <button
                          type="button"
                          onClick={() => handlePublish(content)}
                          className="px-2 py-1 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Send className="w-3 h-3" />
                          <span>{L(lang, 'Publier', 'Publish', 'نشر')}</span>
                        </button>
                      )}

                      {content.statut !== 'ARCHIVE' && (
                        <button
                          type="button"
                          onClick={() => handleArchive(content)}
                          className="px-2 py-1 rounded-lg border border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Archive className="w-3 h-3" />
                          <span>{L(lang, 'Archiver', 'Archive', 'أرشفة')}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Actions bas de carte */}
                <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={openingContentId === content.id}
                    onClick={() => handleOpenSupport(content)}
                    className="min-h-[42px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Eye className="w-4 h-4 text-blue-700" />
                    <span>
                      {openingContentId === content.id
                        ? L(lang, 'Ouverture...', 'Opening...', 'جاري الفتح...')
                        : L(lang, 'Consulter', 'Open', 'عرض')}
                    </span>
                  </button>

                  {hasConsulted ? (
                    <span
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 bg-slate-200/80 px-2.5 py-1.5 rounded-lg border border-slate-300"
                      title={getDocumentNotice(SUPPORT_CONSULTATION_HONESTY_NOTICE, lang)}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-blue-700" />
                      <span>{L(lang, 'Ouverture consignée', 'View logged', 'تم تسجيل الاطلاع')}</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={!selectedRecruitId}
                      onClick={() => handleMarkConsulted(content.id)}
                      className="min-h-[42px] px-3 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                      title={getDocumentNotice(SUPPORT_CONSULTATION_HONESTY_NOTICE, lang)}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{L(lang, 'Consigner vue tech.', 'Log tech. view', 'تسجيل اطلاع تقني')}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Visionneuse réelle (PDF.js / Image / Vidéo / Lien / Indisponible) */}
      {viewerState.isOpen && (
        <Suspense
          fallback={
            <div role="status" className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center text-white text-sm font-semibold">
              {L(lang, 'Ouverture de la visionneuse documentaire...', 'Opening document viewer...', 'جارٍ فتح عارض الوثائق...')}
            </div>
          }
        >
          <DocumentViewerModal
            isOpen={viewerState.isOpen}
            onClose={() => setViewerState(INITIAL_VIEWER_STATE)}
            lang={lang}
            title={viewerState.title}
            subtitle={viewerState.subtitle}
            mediaType={viewerState.mediaType}
            blob={viewerState.blob}
            url={viewerState.url}
            mimeType={viewerState.mimeType}
            fileName={viewerState.fileName}
            versionBadge={viewerState.versionBadge}
            isDemoMaterial={viewerState.isDemoMaterial}
            unavailableReason={viewerState.unavailableReason}
            consultationNotice={getDocumentNotice(SUPPORT_CONSULTATION_HONESTY_NOTICE, lang)}
          />
        </Suspense>
      )}

      {/* Modal : Créer un nouveau support */}
      {createModalOpen && canManage && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleCreateSupportSubmit}
            className="bg-white rounded-2xl max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]"
          >
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <Upload className="w-4 h-4 text-blue-700" />
                {L(lang, 'Ajouter un support de formation (IndexedDB)', 'Add Training Resource (IndexedDB)', 'إضافة محتوى تكويني')}
              </h3>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-200 flex items-center justify-center text-slate-600 cursor-pointer"
                aria-label={t.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3.5 text-xs">
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
                {getDocumentNotice(ANTIVIRUS_PRODUCTION_NOTICE, lang)}
              </div>

              {createError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 font-semibold flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{createError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">{L(lang, 'Code support', 'Resource Code', 'الرمز')}</label>
                  <input
                    type="text"
                    value={createCode}
                    onChange={(e) => setCreateCode(e.target.value)}
                    placeholder="SUP-J2-01"
                    className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">{L(lang, 'Type de support', 'Media Type', 'النوع')}</label>
                  <select
                    value={createMediaType}
                    onChange={(e) => setCreateMediaType(e.target.value as TrainingContentMediaType)}
                    className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white font-semibold"
                  >
                    <option value="PDF">PDF (.pdf)</option>
                    <option value="IMAGE">IMAGE (.png, .jpg, .webp)</option>
                    <option value="VIDEO">VIDEO (.mp4, .webm)</option>
                    <option value="LIEN">{L(lang, 'LIEN externe (http/https)', 'External LINK (http/https)', 'رابط خارجي')}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">{L(lang, 'Titre (FR) *', 'Title (FR) *', 'العنوان (FR) *')}</label>
                <input
                  type="text"
                  value={createTitreFr}
                  onChange={(e) => setCreateTitreFr(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">{L(lang, 'Titre (EN)', 'Title (EN)', 'العنوان (EN)')}</label>
                  <input
                    type="text"
                    value={createTitreEn}
                    onChange={(e) => setCreateTitreEn(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">{L(lang, 'Titre (AR)', 'Title (AR)', 'العنوان (AR)')}</label>
                  <input
                    type="text"
                    value={createTitreAr}
                    onChange={(e) => setCreateTitreAr(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">{L(lang, 'Thème', 'Topic', 'الموضوع')}</label>
                  <select
                    value={createTheme}
                    onChange={(e) => setCreateTheme(e.target.value as TrainingTheme)}
                    className="w-full min-h-[40px] px-2 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="SECURITE_5S">5S / Sécurité</option>
                    <option value="CABLERIE_BASE">Normes DIN</option>
                    <option value="CONNECTIQUE">Connectique</option>
                    <option value="GESTE_POSTE">Gestuelle</option>
                    <option value="QUALITE_DEFAUT">Qualité</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">{L(lang, 'Jour école', 'School Day', 'اليوم')}</label>
                  <select
                    value={createDay}
                    onChange={(e) => setCreateDay(Number(e.target.value))}
                    className="w-full min-h-[40px] px-2 rounded-lg border border-slate-300 bg-white"
                  >
                    {days.map((d) => (
                      <option key={d} value={d}>
                        J{d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">{L(lang, 'Statut initial', 'Initial status', 'الحالة الأولية')}</label>
                  <select
                    value={createStatusInitial}
                    onChange={(e) => setCreateStatusInitial(e.target.value as 'BROUILLON' | 'PUBLIE')}
                    className="w-full min-h-[40px] px-2 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="BROUILLON">{L(lang, 'Brouillon', 'Draft', 'مسودة')}</option>
                    <option value="PUBLIE">{L(lang, 'Publié', 'Published', 'منشور')}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">{L(lang, 'Durée estimée (min)', 'Est. duration (min)', 'المدة (د)')}</label>
                  <input
                    type="number"
                    min={1}
                    max={240}
                    value={createDuration}
                    onChange={(e) => setCreateDuration(Number(e.target.value))}
                    className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">{L(lang, 'Langue du support', 'Resource language', 'اللغة')}</label>
                  <select
                    value={createLang}
                    onChange={(e) => setCreateLang(e.target.value as 'fr' | 'en' | 'ar' | 'multi')}
                    className="w-full min-h-[40px] px-2 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="multi">FR / EN / AR</option>
                    <option value="fr">FR</option>
                    <option value="en">EN</option>
                    <option value="ar">AR</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">{L(lang, 'Description (FR)', 'Description (FR)', 'الوصف (FR)')}</label>
                <textarea
                  rows={2}
                  value={createDescriptionFr}
                  onChange={(e) => setCreateDescriptionFr(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-slate-300"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">{L(lang, 'Description (AR)', 'Description (AR)', 'الوصف (AR)')}</label>
                <textarea
                  rows={2}
                  value={createDescriptionAr}
                  onChange={(e) => setCreateDescriptionAr(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-slate-300"
                />
              </div>

              {createMediaType === 'LIEN' ? (
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    {L(lang, 'URL (https:// ou chemin local /) *', 'URL (https:// or local / path) *', 'الرابط (https:// أو مسار محلي /) *')}
                  </label>
                  <input
                    type="url"
                    value={createExternalUrl}
                    onChange={(e) => setCreateExternalUrl(e.target.value)}
                    placeholder="https://intranet.leoni.example/guides/5s"
                    className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 font-mono"
                  />
                </div>
              ) : (
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    {L(lang, 'Fichier binaire (stocké dans IndexedDB) *', 'Binary file (stored in IndexedDB) *', 'الملف الثنائي *')}
                  </label>
                  <input
                    type="file"
                    accept={
                      createMediaType === 'PDF'
                        ? '.pdf,application/pdf,.pptx,.ppt'
                        : createMediaType === 'IMAGE'
                        ? 'image/png,image/jpeg,image/webp'
                        : 'video/mp4,video/webm'
                    }
                    onChange={(e) => setCreateSelectedFile(e.target.files?.[0] || null)}
                    className="w-full text-xs file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-blue-50 file:text-blue-700 file:font-bold"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    {L(
                      lang,
                      'Formats acceptés : PDF réel (%PDF-), PNG, JPEG, WebP, MP4, WebM. Les fichiers PowerPoint (.ppt/.pptx) doivent être convertis en PDF avant import.',
                      'Accepted formats: real PDF (%PDF-), PNG, JPEG, WebP, MP4, WebM. PowerPoint files (.ppt/.pptx) must be converted to PDF before import.',
                      'الصيغ المقبولة: PDF وPNG وJPEG وWebP وMP4 وWebM. يجب تحويل PowerPoint إلى PDF قبل الاستيراد.'
                    )}
                  </p>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="min-h-[42px] px-4 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={isSubmittingCreate}
                className="min-h-[42px] px-5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {isSubmittingCreate
                  ? L(lang, 'Validation & enregistrement...', 'Validating & saving...', 'جاري الحفظ...')
                  : L(lang, 'Enregistrer le support', 'Save Resource', 'حفظ المحتوى')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal : Éditer les métadonnées */}
      {editTarget && canManage && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleEditSubmit}
            className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden"
          >
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900">
                {L(lang, `Modifier métadonnées — ${editTarget.code}`, `Edit Metadata — ${editTarget.code}`, `تعديل البيانات — ${editTarget.code}`)}
              </h3>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="w-8 h-8 rounded-lg hover:bg-slate-200 flex items-center justify-center text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              {editError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-300 text-rose-900 font-semibold">
                  {editError}
                </div>
              )}
              <div>
                <label className="font-bold text-slate-700 block mb-1">Titre (FR) *</label>
                <input
                  type="text"
                  value={editTitreFr}
                  onChange={(e) => setEditTitreFr(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Titre (EN)</label>
                  <input
                    type="text"
                    value={editTitreEn}
                    onChange={(e) => setEditTitreEn(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Titre (AR)</label>
                  <input
                    type="text"
                    value={editTitreAr}
                    onChange={(e) => setEditTitreAr(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">{L(lang, 'Thème', 'Topic', 'الموضوع')}</label>
                  <select
                    value={editTheme}
                    onChange={(e) => setEditTheme(e.target.value as TrainingTheme)}
                    className="w-full min-h-[40px] px-2 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="SECURITE_5S">5S / Sécurité</option>
                    <option value="CABLERIE_BASE">Normes DIN</option>
                    <option value="CONNECTIQUE">Connectique</option>
                    <option value="GESTE_POSTE">Gestuelle</option>
                    <option value="QUALITE_DEFAUT">Qualité</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">{L(lang, 'Jour', 'Day', 'اليوم')}</label>
                  <select
                    value={editDay}
                    onChange={(e) => setEditDay(Number(e.target.value))}
                    className="w-full min-h-[40px] px-2 rounded-lg border border-slate-300 bg-white"
                  >
                    {days.map((d) => (
                      <option key={d} value={d}>
                        J{d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">{L(lang, 'Durée (min)', 'Duration', 'المدة')}</label>
                  <input
                    type="number"
                    min={1}
                    value={editDuration}
                    onChange={(e) => setEditDuration(Number(e.target.value))}
                    className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300"
                  />
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Description (FR)</label>
                <textarea
                  rows={2}
                  value={editDescriptionFr}
                  onChange={(e) => setEditDescriptionFr(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Description (AR)</label>
                <textarea
                  rows={2}
                  value={editDescriptionAr}
                  onChange={(e) => setEditDescriptionAr(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-slate-300"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="min-h-[40px] px-4 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={isSubmittingEdit}
                className="min-h-[40px] px-5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {L(lang, 'Enregistrer', 'Save', 'حفظ')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal : Nouvelle version immuable */}
      {versionTarget && canManage && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleCreateVersionSubmit}
            className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden"
          >
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900">
                {L(
                  lang,
                  `Nouvelle version v${(versionTarget.version || 1) + 1} — ${versionTarget.code}`,
                  `New version v${(versionTarget.version || 1) + 1} — ${versionTarget.code}`,
                  `إصدار جديد v${(versionTarget.version || 1) + 1} — ${versionTarget.code}`
                )}
              </h3>
              <button
                type="button"
                onClick={() => setVersionTarget(null)}
                className="w-8 h-8 rounded-lg hover:bg-slate-200 flex items-center justify-center text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-950 text-[11px]">
                {L(
                  lang,
                  `La version actuelle (v${versionTarget.version || 1}) sera conservée intacte dans l'historique sans écrasement.`,
                  `Current version (v${versionTarget.version || 1}) will remain intact in version history without being overwritten.`,
                  `ستظل النسخة الحالية (v${versionTarget.version || 1}) محفوظة في السجل دون حذف.`
                )}
              </div>

              {versionError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 font-semibold flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{versionError}</span>
                </div>
              )}

              <div>
                <label className="font-bold text-slate-700 block mb-1">{L(lang, 'Format', 'Format', 'الصيغة')}</label>
                <select
                  value={versionMediaType}
                  onChange={(e) => setVersionMediaType(e.target.value as TrainingContentMediaType)}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white font-semibold"
                >
                  <option value="PDF">PDF</option>
                  <option value="IMAGE">IMAGE</option>
                  <option value="VIDEO">VIDEO</option>
                  <option value="LIEN">LIEN</option>
                </select>
              </div>

              {versionMediaType === 'LIEN' ? (
                <div>
                  <label className="font-bold text-slate-700 block mb-1">URL externe (http/https) *</label>
                  <input
                    type="url"
                    value={versionExternalUrl}
                    onChange={(e) => setVersionExternalUrl(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 font-mono"
                  />
                </div>
              ) : (
                <div>
                  <label className="font-bold text-slate-700 block mb-1">{L(lang, 'Nouveau fichier binaire *', 'New binary file *', 'الملف الثنائي الجديد *')}</label>
                  <input
                    type="file"
                    accept={
                      versionMediaType === 'PDF'
                        ? '.pdf,application/pdf,.pptx,.ppt'
                        : versionMediaType === 'IMAGE'
                        ? 'image/png,image/jpeg,image/webp'
                        : 'video/mp4,video/webm'
                    }
                    onChange={(e) => setVersionFile(e.target.files?.[0] || null)}
                    className="w-full text-xs file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-blue-50 file:text-blue-700 file:font-bold"
                  />
                </div>
              )}

              <div>
                <label className="font-bold text-slate-700 block mb-1">{L(lang, 'Motif / note de révision', 'Revision note', 'ملاحظة المراجعة')}</label>
                <input
                  type="text"
                  value={versionMotif}
                  onChange={(e) => setVersionMotif(e.target.value)}
                  placeholder={L(lang, 'Ex: Mise à jour schéma connecteur', 'e.g. Updated connector diagram', 'مثال: تحديث المخطط')}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300"
                />
              </div>

              <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={versionPublishNow}
                  onChange={(e) => setVersionPublishNow(e.target.checked)}
                  className="w-4 h-4 rounded text-blue-700"
                />
                <span>{L(lang, 'Publier immédiatement cette nouvelle version', 'Publish this new version immediately', 'نشر هذا الإصدار فوراً')}</span>
              </label>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setVersionTarget(null)}
                className="min-h-[40px] px-4 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={isSubmittingVersion}
                className="min-h-[40px] px-5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {isSubmittingVersion
                  ? L(lang, 'Enregistrement...', 'Saving...', 'جاري الحفظ...')
                  : L(lang, 'Créer la version', 'Create version', 'إنشاء الإصدار')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
