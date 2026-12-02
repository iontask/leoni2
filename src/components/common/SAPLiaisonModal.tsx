/**
 * LEONI QualiTrack - Phase 7 : Adaptateur Isolé de Liaison SAP RH (CSV local)
 *
 * POSITIONNEMENT IMPÉRATIF :
 * « Adaptateur CSV de démonstration – aucune connexion directe à SAP configurée. »
 *
 * Fonctionnalités Phase 7 :
 * 1. Export CSV RFC 4180 sûr (BOM UTF-8, protection injection formules, masquage CIN selon rôle, traçabilité de lot).
 * 2. Import CSV par fichier (.csv) ou collage, avec prévisualisation obligatoire avant application (aucune mutation avant confirmation).
 * 3. Détection des rejeux par empreinte, conflits de matricule (résolution humaine motivée obligatoire), doublons, CIN inconnus, divergences nom/site/date.
 * 4. Filtres par statut de ligne, téléchargement du rapport d'erreurs CSV (sans CIN complet), application partielle des seules lignes valides.
 * 5. Historique persistant des lots CSV locaux (schéma v10) et spécification honnête de la future zone temporaire.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Building2,
  Download,
  UploadCloud,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  FileSpreadsheet,
  History,
  Layers,
  Copy,
  Eye,
  ShieldAlert,
  FileWarning,
  RefreshCw,
  Filter
} from 'lucide-react';
import {
  Language,
  Recruit,
  SapConflictResolutionChoice,
  SapCsvBatch,
  SapReconciliationApplyResult,
  SapReconciliationPreviewResult,
  SapReconciliationRowClassification,
  Site,
  UserProfile,
  canRoleViewFullCinInCsv,
  SAP_DEMO_ADAPTER_NOTICE
} from '../../types';
import { sapConnector } from '../../services/sapConnector';
import { repositoryInstance } from '../../repositories/storageRepository';
import { CsvDelimiter } from '../../utils/csvUtils';
import { TRANSLATIONS, L } from '../../i18n/translations';

interface SAPLiaisonModalProps {
  isOpen: boolean;
  onClose: () => void;
  recruits: Recruit[];
  currentSite: Site | null;
  currentUser: UserProfile;
  lang: Language;
  onRefreshAll?: () => Promise<void>;
  /** Conservé pour compatibilité ascendante éventuelle */
  onReconcileBatch?: (
    items: Array<{ cin: string; matricule: string }>
  ) => Promise<{ successCount: number; errors: string[] }>;
}

type ModalTab = 'EXPORT' | 'IMPORT' | 'HISTORY' | 'STAGING';
type PreviewFilter = 'ALL' | 'VALID' | 'UNCHANGED' | 'CONFLICT' | 'REJECTED';

function triggerCsvDownload(csvData: string, fileName: string) {
  const blob = new Blob([csvData], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const SAPLiaisonModal: React.FC<SAPLiaisonModalProps> = ({
  isOpen,
  onClose,
  recruits,
  currentSite,
  currentUser,
  lang,
  onRefreshAll
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>('EXPORT');
  const [exportDelimiter, setExportDelimiter] = useState<CsvDelimiter>(';');
  const [forceMaskCin, setForceMaskCin] = useState<boolean>(false);
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);

  const [csvInput, setCsvInput] = useState('');
  const [fileName, setFileName] = useState('retour_matricules_local.csv');
  const [preview, setPreview] = useState<SapReconciliationPreviewResult | null>(null);
  const [previewFilter, setPreviewFilter] = useState<PreviewFilter>('ALL');
  const [conflictResolutions, setConflictResolutions] = useState<
    Record<number, SapConflictResolutionChoice>
  >({});
  const [applyResult, setApplyResult] = useState<SapReconciliationApplyResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [batches, setBatches] = useState<SapCsvBatch[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadBatches = useCallback(async () => {
    try {
      const list = await repositoryInstance.getSapCsvBatches();
      setBatches(list);
    } catch {
      setBatches([]);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      void loadBatches();
      setExportFeedback(null);
      setErrorBanner(null);
    }
  }, [isOpen, loadBatches]);

  const roleAllowsFullCin = canRoleViewFullCinInCsv(currentUser.role);
  const effectiveMaskCin = !roleAllowsFullCin || forceMaskCin;
  const siteCode = currentSite?.code || 'LEONI-BSK';

  const pendingSAPRecruits = useMemo(
    () => recruits.filter((r) => !r.matricule || r.statutLiaisonSAP !== 'RECONCILIE'),
    [recruits]
  );

  // Construire un exemple réaliste à partir des recrues locales existantes sans inventer de faux CIN
  const sampleCsvContent = useMemo(() => {
    const candidates = recruits.slice(0, 3);
    if (candidates.length === 0) {
      return `CIN;Matricule;Statut;Remarques\nBK654321;LEO-26-8801;VALIDE;Exemple retour fichier CSV`;
    }
    const lines = ['CIN;Matricule;Statut;Remarques'];
    candidates.forEach((r, idx) => {
      const mat = r.matricule || `LEO-26-88${String(idx + 1).padStart(2, '0')}`;
      lines.push(`${r.cin};${mat};VALIDE;Exemple local pour démonstration`);
    });
    return lines.join('\n');
  }, [recruits]);

  const filteredPreviewRows = useMemo(() => {
    if (!preview) return [];
    return preview.rows.filter((row) => {
      if (previewFilter === 'ALL') return true;
      if (previewFilter === 'VALID') return row.classification === 'VALIDE_NOUVEAU';
      if (previewFilter === 'UNCHANGED') return row.classification === 'INCHANGE_IDEMPOTENT';
      if (previewFilter === 'CONFLICT') return row.classification === 'CONFLIT_MATRICULE';
      if (previewFilter === 'REJECTED') {
        return row.classification === 'REJET_SOURCE' || row.classification === 'INVALIDE';
      }
      return true;
    });
  }, [preview, previewFilter]);

  const resolvedConflictCountReady = useMemo(() => {
    if (!preview) return 0;
    return preview.rows.filter((row) => {
      if (row.classification !== 'CONFLIT_MATRICULE') return false;
      const choice = conflictResolutions[row.ligne];
      return choice?.action === 'REMPLACER_MATRICULE' && (choice.motif?.trim().length || 0) > 0;
    }).length;
  }, [preview, conflictResolutions]);

  if (!isOpen) return null;

  const t = TRANSLATIONS[lang];
  const isRtl = lang === 'ar';

  const handleCsvTextChange = (nextText: string, nextFileName?: string) => {
    setCsvInput(nextText);
    if (nextFileName) setFileName(nextFileName);
    // Toute modification invalide l'aperçu précédent : prévisualisation obligatoire avant application
    setPreview(null);
    setApplyResult(null);
    setConflictResolutions({});
    setErrorBanner(null);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setErrorBanner(
        L(
          lang,
          'Fichier trop volumineux : la taille maximale autorisée pour l’adaptateur CSV local est de 2 Mo.',
          'File too large: maximum allowed size for the local CSV adapter is 2 MB.',
          'حجم الملف كبير جداً: الحد الأقصى المسموح به هو 2 ميغابايت.'
        )
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      handleCsvTextChange(content, file.name);
    };
    reader.onerror = () => {
      setErrorBanner(
        L(
          lang,
          'Impossible de lire le fichier CSV sélectionné.',
          'Unable to read the selected CSV file.',
          'تعذر قراءة ملف CSV المحدد.'
        )
      );
    };
    reader.readAsText(file, 'UTF-8');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDownloadSAPExport = async () => {
    setLoading(true);
    setExportFeedback(null);
    try {
      const csvData = sapConnector.exportRecruitsToCSV(recruits, siteCode, {
        userRole: currentUser.role,
        delimiter: exportDelimiter,
        includeBom: true,
        forceMaskCin: effectiveMaskCin
      });
      const exportName = `LEONI_SAP_EXPORT_${siteCode}_${new Date().toISOString().split('T')[0]}.csv`;
      triggerCsvDownload(csvData, exportName);

      const batch = await repositoryInstance.recordSapExportBatch({
        recruitsCount: recruits.length,
        siteCode,
        fileName: exportName,
        csvContent: csvData,
        author: currentUser,
        warnings: effectiveMaskCin ? ['CIN masqués dans le fichier CSV exporté.'] : []
      });
      await loadBatches();
      if (onRefreshAll) await onRefreshAll();

      setExportFeedback(
        L(
          lang,
          `Fichier exporté localement (${batch.nomFichier} — ${batch.nombreLignesTotal} ligne(s), lot ${batch.id}). Aucune transmission réseau effectuée.`,
          `File exported locally (${batch.nomFichier} — ${batch.nombreLignesTotal} row(s), batch ${batch.id}). No network transfer performed.`,
          `تم تصدير الملف محلياً (${batch.nomFichier} — ${batch.nombreLignesTotal} سطر). لم يتم إرسال أي بيانات عبر الشبكة.`
        )
      );
    } catch (err: unknown) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : L(lang, 'Erreur lors de la génération du fichier CSV.', 'Error generating CSV file.', 'خطأ أثناء إنشاء ملف CSV.')
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRunPreview = async () => {
    if (!csvInput.trim()) return;
    setLoading(true);
    setErrorBanner(null);
    setApplyResult(null);
    try {
      const res = await repositoryInstance.previewSapReconciliationBatch({
        csvContent: csvInput,
        fileName
      });
      setPreview(res);
      setPreviewFilter('ALL');
      // Initialiser les choix par défaut pour les conflits : CONSERVER_ANCIEN (jamais d'écrasement par défaut)
      const defaults: Record<number, SapConflictResolutionChoice> = {};
      for (const row of res.rows) {
        if (row.classification === 'CONFLIT_MATRICULE') {
          defaults[row.ligne] = { action: 'CONSERVER_ANCIEN', motif: '' };
        }
      }
      setConflictResolutions(defaults);
    } catch (err: unknown) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : L(lang, 'Erreur lors de l’analyse du CSV.', 'Error parsing CSV.', 'خطأ أثناء تحليل ملف CSV.')
      );
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmApply = async () => {
    if (!preview) return;
    setLoading(true);
    setErrorBanner(null);
    try {
      const res = await repositoryInstance.applySapReconciliationBatch({
        csvContent: csvInput,
        fileName,
        author: currentUser,
        conflictResolutions
      });
      setApplyResult(res);
      await loadBatches();
      if (onRefreshAll) {
        await onRefreshAll();
      }
      // Recalculer l'aperçu à jour après application pour refléter l'état réel
      const refreshedPreview = await repositoryInstance.previewSapReconciliationBatch({
        csvContent: csvInput,
        fileName
      });
      setPreview(refreshedPreview);
    } catch (err: unknown) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : L(lang, 'Erreur lors du rapprochement local.', 'Error during local reconciliation.', 'خطأ أثناء المطابقة المحلية.')
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadPreviewErrors = () => {
    if (!preview) return;
    const csv = sapConnector.generateErrorReportCSV(preview, { delimiter: ';', includeBom: true });
    triggerCsvDownload(
      csv,
      `LEONI_RAPPORT_ERREURS_CSV_${new Date().toISOString().split('T')[0]}.csv`
    );
  };

  const handleDownloadBatchErrors = (batch: SapCsvBatch) => {
    const csv = sapConnector.generateErrorReportCSV(batch, { delimiter: ';', includeBom: true });
    triggerCsvDownload(csv, `LEONI_RAPPORT_ERREURS_${batch.id}.csv`);
  };

  const renderStatusBadge = (classification: SapReconciliationRowClassification) => {
    switch (classification) {
      case 'VALIDE_NOUVEAU':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
            {L(lang, 'Valide (nouveau)', 'Valid (new)', 'صالح (جديد)')}
          </span>
        );
      case 'INCHANGE_IDEMPOTENT':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
            {L(lang, 'Inchangée (déjà à jour)', 'Unchanged (already matched)', 'دون تغيير')}
          </span>
        );
      case 'CONFLIT_MATRICULE':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
            {L(lang, 'Conflit matricule', 'ID conflict', 'تعارض الرقم')}
          </span>
        );
      case 'REJET_SOURCE':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
            {L(lang, 'Rejetée source', 'Source rejected', 'مرفوض من المصدر')}
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-rose-100 text-rose-900 border border-rose-300">
            {L(lang, 'Invalide', 'Invalid', 'غير صالح')}
          </span>
        );
    }
  };

  const renderBatchStatusBadge = (status: SapCsvBatch['statut']) => {
    const styles: Record<SapCsvBatch['statut'], string> = {
      PREVIEW: 'bg-slate-100 text-slate-700 border-slate-200',
      RECONCILIE: 'bg-emerald-100 text-emerald-800 border-emerald-200',
      TRAITE: 'bg-blue-100 text-blue-800 border-blue-200',
      PARTIELLEMENT_TRAITE: 'bg-amber-100 text-amber-900 border-amber-300',
      REJETE: 'bg-rose-100 text-rose-800 border-rose-200'
    };
    return (
      <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold border ${styles[status]}`}>
        {status}
      </span>
    );
  };

  const stagingInfo = sapConnector.getStagingAreaInfo(batches);
  const totalPreviewErrorsOrWarnings = preview
    ? preview.erreursGlobales.length +
      preview.rows.reduce((sum, r) => sum + r.erreurs.length + r.divergences.length, 0)
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      <div
        data-demo-target="modal-sap-liaison"
        className="w-full max-w-5xl max-h-[92vh] flex flex-col bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden text-slate-800"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-700 text-white flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 truncate">
                {L(lang, 'Adaptateur CSV Local — Liaison RH / SAP', 'Local CSV Adapter — HR / SAP Exchange', 'محول CSV المحلي — تبادل الموارد البشرية / SAP')}
              </h2>
              <p className="text-xs text-slate-500">
                {L(
                  lang,
                  'Échanges par fichiers CSV RFC 4180, prévisualisation obligatoire, rapprochement idempotent et traçabilité des lots.',
                  'RFC 4180 CSV file exchange, mandatory preview, idempotent reconciliation, and local batch traceability.',
                  'تبادل ملفات CSV ومعاينة إلزامية قبل التطبيق ومطابقة محلية متتبعة.'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer shrink-0"
            aria-label={t.close}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mention explicite obligatoire */}
        <div className="px-5 py-2.5 bg-amber-50 border-b border-amber-200 text-amber-950 text-xs font-semibold flex items-center justify-between gap-2 flex-wrap shrink-0">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              {L(
                lang,
                SAP_DEMO_ADAPTER_NOTICE.fr,
                SAP_DEMO_ADAPTER_NOTICE.en,
                SAP_DEMO_ADAPTER_NOTICE.ar
              )}
            </span>
          </div>
          <span className="text-[11px] font-medium text-amber-800">
            {L(
              lang,
              'Traitement 100 % local dans le navigateur (zéro appel réseau).',
              '100% local browser processing (zero network calls).',
              'معالجة محلية بالكامل داخل المتصفح (بدون اتصال بالشبكة).'
            )}
          </span>
        </div>

        {/* Navigation onglets */}
        <div className="flex border-b border-slate-200 bg-slate-100/70 px-5 pt-2 gap-1.5 text-xs font-bold overflow-x-auto shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('EXPORT')}
            className={`min-h-[44px] px-4 py-2 rounded-t-xl transition-all cursor-pointer shrink-0 flex items-center gap-1.5 ${
              activeTab === 'EXPORT'
                ? 'bg-white text-blue-700 border-t border-x border-slate-200 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>{L(lang, `1. Export CSV (${recruits.length})`, `1. Export CSV (${recruits.length})`, `1. تصدير CSV (${recruits.length})`)}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('IMPORT')}
            className={`min-h-[44px] px-4 py-2 rounded-t-xl transition-all cursor-pointer shrink-0 flex items-center gap-1.5 ${
              activeTab === 'IMPORT'
                ? 'bg-white text-blue-700 border-t border-x border-slate-200 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UploadCloud className="w-3.5 h-3.5" />
            <span>{L(lang, '2. Import & Réconciliation', '2. Import & Reconcile', '2. استيراد ومطابقة')}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('HISTORY')}
            className={`min-h-[44px] px-4 py-2 rounded-t-xl transition-all cursor-pointer shrink-0 flex items-center gap-1.5 ${
              activeTab === 'HISTORY'
                ? 'bg-white text-blue-700 border-t border-x border-slate-200 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>{L(lang, `3. Historique des lots (${batches.length})`, `3. Batch History (${batches.length})`, `3. سجل الدفعات (${batches.length})`)}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('STAGING')}
            className={`min-h-[44px] px-4 py-2 rounded-t-xl transition-all cursor-pointer shrink-0 flex items-center gap-1.5 ${
              activeTab === 'STAGING'
                ? 'bg-white text-blue-700 border-t border-x border-slate-200 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{L(lang, '4. Zone Temporaire (Spec)', '4. Staging Spec', '4. المنطقة المؤقتة')}</span>
          </button>
        </div>

        {/* Corps défilable */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1 text-xs sm:text-sm">
          {errorBanner && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorBanner}</span>
            </div>
          )}

          {/* ONGLET 1 : EXPORT CSV */}
          {activeTab === 'EXPORT' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-blue-50/60 border border-blue-200 text-xs space-y-2">
                <span className="font-bold text-blue-900 block">
                  {L(
                    lang,
                    'Export CSV RFC 4180 (compatible Excel UTF-8 BOM, protégé contre l’injection de formules)',
                    'RFC 4180 CSV Export (Excel UTF-8 BOM compatible, formula-injection protected)',
                    'تصدير CSV متوافق مع Excel ومحمي ضد حقن الصيغ'
                  )}
                </span>
                <p className="text-blue-800">
                  {L(
                    lang,
                    `Le fichier CSV généré localement contient uniquement les champs structurés d’embauche pour le site ${siteCode} (sans pièce jointe ni base64). Les dates sont au format ISO (AAAA-MM-JJ) et les textes commençant par =, +, -, @ sont neutralisés.`,
                    `The locally generated CSV contains only structured hiring fields for plant ${siteCode} (no attachments or base64). Dates use ISO format (YYYY-MM-DD) and text cells starting with =, +, -, @ are neutralized.`,
                    `يحتوي ملف CSV المحلي على بيانات التوظيف المهيكلة فقط للموقع ${siteCode} بدون مرفقات.`
                  )}
                </p>
                <div className="font-mono text-[11px] bg-white p-2 rounded-md border border-blue-200 text-slate-700 overflow-x-auto">
                  CIN{exportDelimiter}Nom{exportDelimiter}Prenom{exportDelimiter}DateNaissance_ISO{exportDelimiter}Telephone{exportDelimiter}Site_Code{exportDelimiter}DateEntree_ISO{exportDelimiter}SegmentPrevisionnel{exportDelimiter}Statut_Integration
                </div>
              </div>

              {/* Options d'export & confidentialité CIN */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <span className="font-bold text-slate-800 block">
                    {L(lang, 'Séparateur CSV', 'CSV Delimiter', 'الفاصل في ملف CSV')}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setExportDelimiter(';')}
                      className={`min-h-[44px] flex-1 px-3 py-2 rounded-lg font-bold border cursor-pointer ${
                        exportDelimiter === ';'
                          ? 'bg-blue-700 text-white border-blue-700'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      {L(lang, 'Point-virgule ( ; ) — Excel FR', 'Semicolon ( ; )', 'فاصلة منقوطة ( ; )')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setExportDelimiter(',')}
                      className={`min-h-[44px] flex-1 px-3 py-2 rounded-lg font-bold border cursor-pointer ${
                        exportDelimiter === ','
                          ? 'bg-blue-700 text-white border-blue-700'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      {L(lang, 'Virgule ( , ) — Standard', 'Comma ( , )', 'فاصلة ( , )')}
                    </button>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <span className="font-bold text-slate-800 block">
                    {L(lang, 'Confidentialité CIN dans l’export', 'National ID Privacy in Export', 'خصوصية رقم البطاقة في التصدير')}
                  </span>
                  {roleAllowsFullCin ? (
                    <label className="flex items-start gap-2.5 cursor-pointer min-h-[44px] items-center">
                      <input
                        type="checkbox"
                        checked={forceMaskCin}
                        onChange={(e) => setForceMaskCin(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300"
                      />
                      <span className="text-slate-700">
                        {L(
                          lang,
                          'Masquer les CIN dans ce fichier (recommandé hors transmission RH nominative).',
                          'Mask National IDs in this file (recommended outside HR hiring exchange).',
                          'إخفاء أرقام البطاقة الوطنية في هذا الملف.'
                        )}
                      </span>
                    </label>
                  ) : (
                    <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                      {L(
                        lang,
                        `Rôle simulé (${currentUser.role}) : les CIN seront automatiquement masqués dans le CSV exporté.`,
                        `Simulated role (${currentUser.role}): National IDs will be automatically masked in the exported CSV.`,
                        `الدور المحاكى (${currentUser.role}): سيتم إخفاء أرقام البطاقة الوطنية تلقائياً في الملف المصدر.`
                      )}
                    </div>
                  )}
                </div>
              </div>

              {exportFeedback && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>{exportFeedback}</span>
                </div>
              )}

              <div className="flex items-center justify-between p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs gap-3 flex-wrap">
                <div>
                  <span className="font-bold text-slate-800 block">
                    {L(lang, 'Recrues locales disponibles pour export CSV', 'Local recruits available for CSV export', 'المجندون المتاحون لتصدير CSV')}
                  </span>
                  <span className="text-slate-500">
                    {L(
                      lang,
                      `${recruits.length} recrue(s) au total dont ${pendingSAPRecruits.length} sans matricule définitif • CIN ${effectiveMaskCin ? 'masqués' : 'complets (rôle habilité)'}`,
                      `${recruits.length} total recruit(s), ${pendingSAPRecruits.length} without permanent ID • National IDs ${effectiveMaskCin ? 'masked' : 'full (authorized role)'}`,
                      `${recruits.length} مجند إجمالاً منهم ${pendingSAPRecruits.length} بدون رقم مهني نهائي`
                    )}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleDownloadSAPExport}
                  className="min-h-[48px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white font-bold flex items-center gap-2 shadow-xs cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>{L(lang, 'Exporter le fichier CSV local', 'Export Local CSV File', 'تصدير ملف CSV محلياً')}</span>
                </button>
              </div>
            </div>
          )}

          {/* ONGLET 2 : IMPORT & RÉCONCILIATION */}
          {activeTab === 'IMPORT' && (
            <div className="space-y-4">
              {/* Zone chargement fichier + collage */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 items-stretch">
                <label className="p-4 rounded-xl border-2 border-dashed border-slate-300 hover:border-blue-600 bg-slate-50 hover:bg-blue-50/50 transition-colors cursor-pointer flex flex-col items-center justify-center text-center gap-2 min-h-[120px]">
                  <UploadCloud className="w-6 h-6 text-blue-700" />
                  <span className="text-xs font-bold text-slate-800">
                    {L(lang, 'Sélectionner un fichier .csv', 'Select a .csv file', 'اختر ملف .csv')}
                  </span>
                  <span className="text-[11px] text-slate-500 truncate max-w-full">
                    {fileName}
                  </span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>

                <div className="lg:col-span-2 space-y-2 flex flex-col">
                  <div className="flex items-center justify-between text-xs gap-2 flex-wrap">
                    <span className="font-bold text-slate-700">
                      {L(
                        lang,
                        'Ou collez le contenu CSV de retour (colonnes attendues : CIN, Matricule, Statut, Remarques) :',
                        'Or paste return CSV content (expected columns: CIN, Matricule, Statut, Remarques):',
                        'أو الصق محتوى ملف CSV للعودة:'
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCsvTextChange(sampleCsvContent, 'exemple_retour_matricules.csv')}
                      className="min-h-[36px] px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 inline-flex items-center gap-1 font-semibold cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{L(lang, 'Charger un exemple local', 'Load local sample', 'تحميل مثال محلي')}</span>
                    </button>
                  </div>
                  <textarea
                    value={csvInput}
                    onChange={(e) => handleCsvTextChange(e.target.value)}
                    placeholder="CIN;Matricule;Statut;Remarques&#10;BK654321;LEO-26-8801;VALIDE;Fiche créée"
                    rows={5}
                    className="w-full flex-1 font-mono text-xs rounded-xl border border-slate-300 p-3 bg-slate-50 focus:bg-white outline-hidden"
                  />
                </div>
              </div>

              {/* Action Prévisualisation obligatoire */}
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <span className="text-xs text-slate-500">
                  {L(
                    lang,
                    'Étape 1 obligatoire : prévisualisez le fichier avant toute modification de la base locale.',
                    'Mandatory Step 1: preview the file before modifying local data.',
                    'الخطوة 1 إلزامية: معاينة الملف قبل أي تعديل محلي.'
                  )}
                </span>
                <button
                  type="button"
                  disabled={loading || !csvInput.trim()}
                  onClick={handleRunPreview}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 cursor-pointer"
                >
                  <Eye className="w-4 h-4" />
                  <span>
                    {loading
                      ? L(lang, 'Analyse en cours...', 'Analyzing...', 'جاري التحليل...')
                      : L(lang, 'Prévisualiser avant application', 'Preview Before Applying', 'معاينة قبل التطبيق')}
                  </span>
                </button>
              </div>

              {/* Résultat post-application locale */}
              {applyResult && (
                <div
                  className={`p-4 rounded-xl border text-xs space-y-1.5 ${
                    applyResult.batch.statut === 'RECONCILIE' || applyResult.batch.statut === 'TRAITE'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      : applyResult.batch.statut === 'PARTIELLEMENT_TRAITE'
                        ? 'bg-amber-50 border-amber-300 text-amber-950'
                        : 'bg-rose-50 border-rose-200 text-rose-950'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-bold flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{applyResult.statutTraitementLocal}</span>
                    </span>
                    <span className="font-mono text-[11px]">Lot : {applyResult.batch.id}</span>
                  </div>
                  <p>
                    {L(
                      lang,
                      `${applyResult.appliedCount} recrue(s) rapprochée(s) localement (dont ${applyResult.resolvedConflictsCount} conflit(s) résolu(s)), ${applyResult.unchangedCount} inchangée(s), ${applyResult.skippedConflictsCount} conflit(s) non résolu(s), ${applyResult.rejectedCount} rejetée(s).`,
                      `${applyResult.appliedCount} recruit(s) matched locally (${applyResult.resolvedConflictsCount} resolved conflict(s)), ${applyResult.unchangedCount} unchanged, ${applyResult.skippedConflictsCount} unresolved conflict(s), ${applyResult.rejectedCount} rejected.`,
                      `تمت مطابقة ${applyResult.appliedCount} محلياً، ${applyResult.unchangedCount} بدون تغيير، ${applyResult.skippedConflictsCount} تعارض، ${applyResult.rejectedCount} مرفوض.`
                    )}
                  </p>
                </div>
              )}

              {/* Aperçu détaillé */}
              {preview && (
                <div className="space-y-3 border border-slate-200 rounded-xl p-4 bg-slate-50/70">
                  {/* Alertes rejeu & avertissements globaux */}
                  {preview.estRejeu && (
                    <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs flex items-start gap-2">
                      <RefreshCw className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold block">
                          {L(lang, 'Rejeu détecté (empreinte identique)', 'Replay detected (identical fingerprint)', 'تم اكتشاف إعادة تشغيل مطابقة')}
                        </span>
                        <span>
                          {L(
                            lang,
                            `Ce fichier correspond déjà au lot ${preview.lotOriginalId} (${preview.lotOriginalDate?.slice(0, 10) || ''}). L’opération reste idempotente : aucun doublon ni réécriture silencieuse.`,
                            `This file matches existing batch ${preview.lotOriginalId} (${preview.lotOriginalDate?.slice(0, 10) || ''}). Processing remains idempotent: no duplicates or silent overwrites.`,
                            `هذا الملف يطابق الدفعة السابقة ${preview.lotOriginalId}.`
                          )}
                        </span>
                      </div>
                    </div>
                  )}

                  {preview.erreursGlobales.length > 0 && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs space-y-1">
                      <span className="font-bold flex items-center gap-1.5">
                        <ShieldAlert className="w-4 h-4 text-rose-700" />
                        {L(lang, 'Erreurs structurelles du fichier CSV', 'CSV structural errors', 'أخطاء هيكلية في ملف CSV')}
                      </span>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {preview.erreursGlobales.map((err, i) => (
                          <li key={i}>
                            {L(lang, 'Ligne', 'Line', 'السطر')} {err.ligne} [{err.code}] : {err.message}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {preview.avertissements.length > 0 && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1">
                      <span className="font-bold flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-amber-700" />
                        {L(lang, 'Avertissements détectés', 'Warnings detected', 'تحذيرات')}
                      </span>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {preview.avertissements.map((w, i) => (
                          <li key={i}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Compteurs synthétiques */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-center text-xs">
                    <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                      <div className="text-[11px] text-slate-500">{L(lang, 'Total', 'Total', 'الإجمالي')}</div>
                      <div className="text-base font-bold text-slate-900">{preview.totalLignes}</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200">
                      <div className="text-[11px] text-emerald-700">{L(lang, 'Valides', 'Valid', 'صالح')}</div>
                      <div className="text-base font-bold text-emerald-900">{preview.lignesValidesNouvelles}</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-100 border border-slate-200">
                      <div className="text-[11px] text-slate-600">{L(lang, 'Inchangées', 'Unchanged', 'دون تغيير')}</div>
                      <div className="text-base font-bold text-slate-800">{preview.lignesInchangees}</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200">
                      <div className="text-[11px] text-amber-800">{L(lang, 'Conflits', 'Conflicts', 'تعارض')}</div>
                      <div className="text-base font-bold text-amber-950">{preview.lignesConflits}</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200">
                      <div className="text-[11px] text-rose-700">{L(lang, 'Rejetées / Err.', 'Rejected / Err.', 'مرفوض')}</div>
                      <div className="text-base font-bold text-rose-900">
                        {preview.lignesRejeteesSource + preview.lignesInvalides}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-indigo-50 border border-indigo-200">
                      <div className="text-[11px] text-indigo-700">{L(lang, 'Divergences', 'Divergences', 'اختلافات')}</div>
                      <div className="text-base font-bold text-indigo-900">{preview.lignesAvecDivergences}</div>
                    </div>
                  </div>

                  {/* Barre de filtres + rapport d'erreurs */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap text-xs">
                      <Filter className="w-3.5 h-3.5 text-slate-500" />
                      {(
                        [
                          ['ALL', L(lang, 'Toutes', 'All', 'الكل')],
                          ['VALID', L(lang, 'Valides', 'Valid', 'صالحة')],
                          ['UNCHANGED', L(lang, 'Inchangées', 'Unchanged', 'دون تغيير')],
                          ['CONFLICT', L(lang, 'Conflits', 'Conflicts', 'تعارض')],
                          ['REJECTED', L(lang, 'Rejetées / Erreurs', 'Rejected / Errors', 'مرفوضة')]
                        ] as Array<[PreviewFilter, string]>
                      ).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setPreviewFilter(key)}
                          className={`min-h-[36px] px-3 py-1 rounded-lg font-semibold border cursor-pointer ${
                            previewFilter === key
                              ? 'bg-blue-700 text-white border-blue-700'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    {totalPreviewErrorsOrWarnings > 0 && (
                      <button
                        type="button"
                        onClick={handleDownloadPreviewErrors}
                        className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-white border border-rose-300 text-rose-800 hover:bg-rose-50 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileWarning className="w-3.5 h-3.5" />
                        <span>
                          {L(
                            lang,
                            'Télécharger le rapport d’erreurs CSV (CIN masqué)',
                            'Download Error Report CSV (masked ID)',
                            'تحميل تقرير الأخطاء CSV'
                          )}
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Tableau ligne par ligne */}
                  {filteredPreviewRows.length > 0 ? (
                    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                      <table className="w-full text-xs text-left border-collapse">
                        <thead className="bg-slate-100 text-slate-700">
                          <tr>
                            <th className="px-3 py-2 font-bold">#</th>
                            <th className="px-3 py-2 font-bold">{L(lang, 'CIN (masqué)', 'National ID (masked)', 'البطاقة (مخفية)')}</th>
                            <th className="px-3 py-2 font-bold">{L(lang, 'Dossier local', 'Local Record', 'الملف المحلي')}</th>
                            <th className="px-3 py-2 font-bold">{L(lang, 'Matricule', 'Employee ID', 'الرقم المهني')}</th>
                            <th className="px-3 py-2 font-bold">{L(lang, 'Statut', 'Status', 'الحالة')}</th>
                            <th className="px-3 py-2 font-bold">{L(lang, 'Détails / Décision', 'Details / Decision', 'التفاصيل / القرار')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {filteredPreviewRows.map((row) => {
                            const conflictChoice = conflictResolutions[row.ligne] || {
                              action: 'CONSERVER_ANCIEN',
                              motif: ''
                            };
                            return (
                              <tr key={`${row.ligne}-${row.cinMasque}`} className="align-top">
                                <td className="px-3 py-2.5 font-mono text-slate-500">{row.ligne}</td>
                                <td className="px-3 py-2.5 font-mono font-semibold text-slate-800">
                                  {row.cinMasque}
                                </td>
                                <td className="px-3 py-2.5">
                                  {row.recrueNomComplet ? (
                                    <div>
                                      <div className="font-semibold text-slate-900">{row.recrueNomComplet}</div>
                                      <div className="text-[11px] text-slate-500 font-mono">{row.recrueId}</div>
                                    </div>
                                  ) : (
                                    <span className="text-slate-400 italic">
                                      {L(lang, 'Aucun dossier', 'No record', 'لا يوجد ملف')}
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-2.5 font-mono">
                                  {row.ancienMatricule && (
                                    <div className="text-[11px] text-slate-500">
                                      {L(lang, 'Actuel :', 'Current:', 'الحالي:')} {row.ancienMatricule}
                                    </div>
                                  )}
                                  {row.nouveauMatricule && (
                                    <div className="font-bold text-slate-900">
                                      → {row.nouveauMatricule}
                                    </div>
                                  )}
                                </td>
                                <td className="px-3 py-2.5">{renderStatusBadge(row.classification)}</td>
                                <td className="px-3 py-2.5 space-y-1.5 min-w-[240px]">
                                  {row.erreurs.map((err, idx) => (
                                    <div key={idx} className="text-rose-800 text-[11px]">
                                      • {err.message}
                                    </div>
                                  ))}
                                  {row.divergences.map((div, idx) => (
                                    <div key={idx} className="text-amber-800 text-[11px]">
                                      ⚠ {div.message}
                                    </div>
                                  ))}
                                  {row.classification === 'CONFLIT_MATRICULE' && (
                                    <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 space-y-1.5">
                                      <div className="flex gap-2 flex-wrap">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setConflictResolutions((prev) => ({
                                              ...prev,
                                              [row.ligne]: { action: 'CONSERVER_ANCIEN', motif: '' }
                                            }))
                                          }
                                          className={`min-h-[36px] px-2.5 py-1 rounded-md text-[11px] font-bold border cursor-pointer ${
                                            conflictChoice.action === 'CONSERVER_ANCIEN'
                                              ? 'bg-slate-800 text-white border-slate-800'
                                              : 'bg-white text-slate-700 border-slate-300'
                                          }`}
                                        >
                                          {L(lang, 'Conserver l’existant', 'Keep existing', 'الاحتفاظ بالحالي')}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setConflictResolutions((prev) => ({
                                              ...prev,
                                              [row.ligne]: {
                                                action: 'REMPLACER_MATRICULE',
                                                motif: prev[row.ligne]?.motif || ''
                                              }
                                            }))
                                          }
                                          className={`min-h-[36px] px-2.5 py-1 rounded-md text-[11px] font-bold border cursor-pointer ${
                                            conflictChoice.action === 'REMPLACER_MATRICULE'
                                              ? 'bg-amber-700 text-white border-amber-700'
                                              : 'bg-white text-amber-900 border-amber-300'
                                          }`}
                                        >
                                          {L(lang, 'Remplacer (motif requis)', 'Replace (reason required)', 'استبدال (السبب إلزامي)')}
                                        </button>
                                      </div>
                                      {conflictChoice.action === 'REMPLACER_MATRICULE' && (
                                        <input
                                          type="text"
                                          value={conflictChoice.motif || ''}
                                          onChange={(e) =>
                                            setConflictResolutions((prev) => ({
                                              ...prev,
                                              [row.ligne]: {
                                                action: 'REMPLACER_MATRICULE',
                                                motif: e.target.value
                                              }
                                            }))
                                          }
                                          placeholder={L(
                                            lang,
                                            'Motif obligatoire de remplacement (l’ancien matricule reste historisé)...',
                                            'Mandatory replacement reason (previous ID remains in history)...',
                                            'سبب الاستبدال الإلزامي...'
                                          )}
                                          className="w-full px-2.5 py-1.5 rounded-md border border-amber-300 bg-white text-[11px]"
                                        />
                                      )}
                                    </div>
                                  )}
                                  {row.classification === 'VALIDE_NOUVEAU' && row.erreurs.length === 0 && (
                                    <span className="text-emerald-700 text-[11px]">
                                      {L(lang, 'Prête pour rapprochement local.', 'Ready for local reconciliation.', 'جاهز للمطابقة المحلية.')}
                                    </span>
                                  )}
                                  {row.classification === 'INCHANGE_IDEMPOTENT' && (
                                    <span className="text-slate-500 text-[11px]">
                                      {L(lang, 'Matricule déjà identique (aucune écriture).', 'Already identical ID (no write).', 'الرقم متطابق بالفعل.')}
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="p-4 text-center text-xs text-slate-500 bg-white rounded-xl border border-slate-200">
                      {L(lang, 'Aucune ligne pour ce filtre.', 'No rows match this filter.', 'لا توجد أسطر لهذا الفلتر.')}
                    </div>
                  )}

                  {/* Bouton de confirmation finale */}
                  <div className="flex items-center justify-between gap-3 pt-2 flex-wrap">
                    <div className="text-xs text-slate-600">
                      {L(
                        lang,
                        `Seules ${preview.lignesValidesNouvelles + resolvedConflictCountReady} ligne(s) valide(s)/résolue(s) seront appliquées localement. Les conflits non résolus et erreurs seront ignorés sans écrasement.`,
                        `Only ${preview.lignesValidesNouvelles + resolvedConflictCountReady} valid/resolved row(s) will be applied locally. Unresolved conflicts and errors are skipped safely.`,
                        `سيتم تطبيق ${preview.lignesValidesNouvelles + resolvedConflictCountReady} سطر صالح فقط محلياً.`
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={loading || !preview.parseOk}
                      onClick={handleConfirmApply}
                      className="min-h-[48px] px-6 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white font-bold text-xs sm:text-sm flex items-center gap-2 cursor-pointer shadow-xs"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {loading
                          ? L(lang, 'Application...', 'Applying...', 'جاري التطبيق...')
                          : L(lang, 'Confirmer le rapprochement local', 'Confirm Local Reconciliation', 'تأكيد المطابقة المحلية')}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ONGLET 3 : HISTORIQUE DES LOTS */}
          {activeTab === 'HISTORY' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
                <span className="font-bold text-slate-800">
                  {L(
                    lang,
                    'Historique local des lots CSV (exports et imports de réconciliation)',
                    'Local CSV Batch History (exports and reconciliation imports)',
                    'السجل المحلي لدفعات ملفات CSV'
                  )}
                </span>
                <span className="text-slate-500">
                  {L(lang, 'Aucun CIN complet n’est stocké dans cet historique.', 'No full National ID is stored in this history.', 'لا يتم تخزين أي رقم بطاقة كامل في هذا السجل.')}
                </span>
              </div>

              {batches.length === 0 ? (
                <div className="p-8 text-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 text-xs">
                  {L(
                    lang,
                    'Aucun lot CSV enregistré pour le moment. Réalisez un export ou un import de réconciliation pour créer une trace de lot.',
                    'No CSV batch recorded yet. Run an export or reconciliation import to create a batch record.',
                    'لا توجد دفعات CSV مسجلة حتى الآن.'
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {batches.map((batch) => (
                    <div
                      key={batch.id}
                      className="p-4 rounded-xl border border-slate-200 bg-white space-y-2 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-slate-900 flex items-center gap-1.5">
                              <FileSpreadsheet className="w-4 h-4 text-blue-700" />
                              <span>{batch.nomFichier}</span>
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[10px]">
                              {batch.type}
                            </span>
                            {renderBatchStatusBadge(batch.statut)}
                            {batch.estRejeu && (
                              <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-800 border border-blue-200 text-[10px] font-bold">
                                {L(lang, 'REJEU', 'REPLAY', 'إعادة تشغيل')}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {batch.statutTraitementLocal} • {batch.dateTraitement.replace('T', ' ').slice(0, 19)} • {batch.auteurNom} ({batch.auteurRole})
                          </div>
                        </div>

                        {batch.erreursParLigne.length > 0 && (
                          <button
                            type="button"
                            onClick={() => handleDownloadBatchErrors(batch)}
                            className="min-h-[36px] px-3 py-1 rounded-lg border border-rose-300 text-rose-800 hover:bg-rose-50 font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>{L(lang, `Rapport (${batch.erreursParLigne.length})`, `Report (${batch.erreursParLigne.length})`, `تقرير (${batch.erreursParLigne.length})`)}</span>
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px] bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                        <div>
                          <span className="text-slate-500 block">{L(lang, 'Lignes', 'Rows', 'الأسطر')}</span>
                          <span className="font-bold text-slate-900">{batch.nombreLignesTotal}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">{L(lang, 'Acceptées', 'Accepted', 'مقبولة')}</span>
                          <span className="font-bold text-emerald-700">{batch.lignesAcceptees}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">{L(lang, 'Inchangées', 'Unchanged', 'دون تغيير')}</span>
                          <span className="font-bold text-slate-700">{batch.lignesInchangees}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">{L(lang, 'Conflits', 'Conflicts', 'تعارض')}</span>
                          <span className="font-bold text-amber-800">{batch.lignesConflits}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">{L(lang, 'Rejetées', 'Rejected', 'مرفوضة')}</span>
                          <span className="font-bold text-rose-700">{batch.lignesRejetees}</span>
                        </div>
                      </div>

                      <div className="text-[11px] text-slate-500 font-mono flex flex-wrap gap-x-4 gap-y-1">
                        <span>ID: {batch.id}</span>
                        <span>{L(lang, 'Empreinte:', 'Fingerprint:', 'البصمة:')} {batch.empreinteContenu}</span>
                        {batch.lotOriginalId && <span>{L(lang, 'Lot original:', 'Original batch:', 'الدفعة الأصلية:')} {batch.lotOriginalId}</span>}
                        {batch.lotsLiesIds.length > 0 && (
                          <span>{L(lang, 'Lots liés:', 'Linked batches:', 'دفعات مرتبطة:')} {batch.lotsLiesIds.join(', ')}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ONGLET 4 : SPÉCIFICATION ZONE TEMPORAIRE */}
          {activeTab === 'STAGING' && (
            <div className="space-y-3 p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700">
              <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                <Layers className="w-5 h-5 text-blue-700" />
                {L(lang, 'Spécification d’Interface : Zone Temporaire SAP (Staged Area)', 'Interface Specification: SAP Staging Area', 'مواصفات واجهة المنطقة المؤقتة لـ SAP')}
              </div>
              <p>
                {L(
                  lang,
                  'Aucune connexion directe à SAP n’est configurée ni simulée. Cette section documente uniquement le contrat d’interface cible pour une intégration industrielle ultérieure validée par l’IT Groupe.',
                  'No direct SAP connection is configured or simulated. This section solely documents the target interface contract for future IT-approved industrial integration.',
                  'لا يوجد أي اتصال مباشر مُعد مع نظام SAP. توثق هذه الصفحة فقط عقد الواجهة المستقبلي.'
                )}
              </p>
              <div className="bg-white p-3 rounded-lg border border-slate-200 space-y-1 font-mono text-[11px]">
                <div className="text-blue-700 font-bold">
                  {L(lang, '// Contrat d’interface TypeScript + état local actuel :', '// TypeScript interface contract + current local counters:', '// عقد واجهة TypeScript والحالة المحلية:')}
                </div>
                <div>interface ISAPStagingArea &#123;</div>
                <div className="pl-4">stagedBatchesCount: number; // local = {stagingInfo.stagedBatchesCount}</div>
                <div className="pl-4">lastSyncTimestamp?: string; // dernier lot local = {stagingInfo.lastSyncTimestamp || 'aucun'}</div>
                <div>&#125;</div>
              </div>
              <p className="text-slate-500">
                {L(
                  lang,
                  'Toutes les opérations actuelles reposent exclusivement sur des fichiers CSV traités localement dans le navigateur.',
                  'All current operations rely exclusively on CSV files processed locally in the browser.',
                  'تعتمد جميع العمليات الحالية حصرياً على ملفات CSV المعالجة محلياً.'
                )}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
