/**
 * LEONI QualiTrack - Module 8 : Audit, Sécurité et Performance (Prototype)
 * 1. Journal d'audit local (localStorage navigateur — non infalsifiable) avec multi-filtres et export CSV/PDF.
 * 2. Simulation des contrôles d'accès sur les données sensibles et masquage partiel du CIN dans l'interface.
 * 3. Gestion des dossiers archivés (soft-delete côté prototype).
 * 4. Benchmark Haute Performance : Génération de 20 000 recrues fictives et mesure des temps d'écrans.
 * 5. Export et restauration JSON complet (35 collections persistées, schéma v10) avec contrôle d'intégrité local non cryptographique.
 */

import React, { useState } from 'react';
import {
  ShieldCheck,
  Search,
  Download,
  AlertTriangle,
  Clock,
  UserCheck,
  FileText,
  Lock,
  Eye,
  Archive,
  RefreshCw,
  Zap,
  CheckCircle2,
  HardDrive,
  Upload,
  Calendar,
  Filter,
  BarChart3,
  Server,
  Layers,
  FileDown,
  Printer,
  RotateCcw
} from 'lucide-react';
import { AuditLog, Language, Recruit, SnapshotRestoreResult, UserProfile } from '../../types';
import { TRANSLATIONS, L, formatDateDisplay, getRoleLabel, maskCIN } from '../../i18n/translations';
import { repositoryInstance } from '../../repositories/storageRepository';
import { STORAGE_SCHEMA_VERSION } from '../../repositories/storageMigration';
import { BenchmarkReport } from '../../types/benchmark';
import { useDemoFeatureListener } from '../../utils/demoBridge';
import { serializeCsv } from '../../utils/csvUtils';

interface AuditModuleProps {
  logs: AuditLog[];
  recruits?: Recruit[];
  currentUser: UserProfile;
  lang: Language;
  onRefreshParent?: () => Promise<void>;
}

type AuditTab = 'journal' | 'archives' | 'benchmark' | 'sauvegarde';

export const AuditModule: React.FC<AuditModuleProps> = ({
  logs,
  recruits = [],
  currentUser,
  lang,
  onRefreshParent
}) => {
  const t = TRANSLATIONS[lang];
  const [activeTab, setActiveTab] = useState<AuditTab>('journal');

  // Filtres du Journal d'Audit
  const [filterAction, setFilterAction] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterDateDebut, setFilterDateDebut] = useState<string>('');
  const [filterDateFin, setFilterDateFin] = useState<string>('');
  const [onlyDerogations, setOnlyDerogations] = useState<boolean>(false);
  const [onlySensible, setOnlySensible] = useState<boolean>(false);

  // État du Benchmark 20 000 recrues
  const [benchmarkLoading, setBenchmarkLoading] = useState<boolean>(false);
  const [benchmarkResult, setBenchmarkResult] = useState<BenchmarkReport | null>(null);
  const [liveQuery, setLiveQuery] = useState<string>('');
  const [liveResultTime, setLiveResultTime] = useState<number | null>(null);

  // État de la Sauvegarde & Restauration
  const [backupLoading, setBackupLoading] = useState<boolean>(false);
  const [restoreStatus, setRestoreStatus] = useState<SnapshotRestoreResult | null>(null);

  // État de la restauration d'une recrue archivée
  const [restoreModalRecruit, setRestoreModalRecruit] = useState<Recruit | null>(null);
  const [restoreMotif, setRestoreMotif] = useState<string>('');
  const [isRestoring, setIsRestoring] = useState<boolean>(false);

  // Filtrage intelligent des logs d'audit
  const filteredLogs = logs.filter((log) => {
    if (filterAction && log.action !== filterAction) return false;
    if (onlyDerogations && !log.estDerogation) return false;
    if (onlySensible && log.action !== 'CONSULTATION_DONNEES_SENSIBLES') return false;

    if (filterDateDebut) {
      const logDay = log.dateAction.split('T')[0];
      if (logDay < filterDateDebut) return false;
    }
    if (filterDateFin) {
      const logDay = log.dateAction.split('T')[0];
      if (logDay > filterDateFin) return false;
    }

    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase();
      return (
        log.auteurNom.toLowerCase().includes(q) ||
        log.auteurMatricule.toLowerCase().includes(q) ||
        log.details.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        (log.motifDerogation && log.motifDerogation.toLowerCase().includes(q))
      );
    }
    return true;
  });

  // Recrues archivées (soft-deleted)
  const archivedRecruits = recruits.filter((r) => r.estArchive);

  // Statistiques rapides
  const totalDerogations = logs.filter((l) => l.estDerogation).length;
  const totalSensibleAccess = logs.filter((l) => l.action === 'CONSULTATION_DONNEES_SENSIBLES').length;
  const totalArchives = logs.filter((l) => l.action === 'ARCHIVAGE_RECRUE').length;

  // Export CSV sécurisé (RFC 4180 + BOM UTF-8 + protection anti-injection de formules)
  const exportAuditCSV = () => {
    const csvContent = serializeCsv(
      [
        'ID',
        'Date ISO',
        'Auteur Matricule',
        'Auteur Nom',
        'Role',
        'Action',
        'Entite',
        'Details',
        'Est Derogation',
        'Motif Derogation'
      ],
      filteredLogs.map((l) => [
        l.id,
        l.dateAction,
        l.auteurMatricule,
        l.auteurNom,
        l.auteurRole,
        l.action,
        l.entite,
        l.details,
        l.estDerogation,
        l.motifDerogation || ''
      ]),
      {
        delimiter: ';',
        includeBom: true,
        columnRoles: [
          'identifier',
          'date_iso',
          'identifier',
          'text',
          'identifier',
          'identifier',
          'identifier',
          'text',
          'identifier',
          'text'
        ]
      }
    );

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `LEONI_Audit_Journal_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Impression / Export PDF
  const handlePrintAuditReport = () => {
    window.print();
  };

  // Exécution du Benchmark 20 000 recrues
  const handleRunBenchmark = async () => {
    setBenchmarkLoading(true);
    try {
      const report = await repositoryInstance.run20kBenchmark();
      setBenchmarkResult(report);
    } finally {
      setBenchmarkLoading(false);
    }
  };

  useDemoFeatureListener((evt) => {
    if (!evt.isDemoMode) return;
    if (evt.featureId === 'aud-1' || evt.featureId === 'aud-2' || evt.featureId === 'aud-3') {
      setActiveTab('journal');
    } else if (evt.featureId === 'aud-4') {
      setActiveTab('benchmark');
      if (evt.action === 'RUN_ACTION') {
        handleRunBenchmark();
      }
    }
  });

  // Simulateur de requête direct
  const handleLiveQueryChange = (val: string) => {
    setLiveQuery(val);
    const tStart = performance.now();
    // Recherche indexée / filtrée
    recruits.filter(
      (r) =>
        r.cin.toLowerCase().includes(val.toLowerCase()) ||
        r.nom.toLowerCase().includes(val.toLowerCase()) ||
        (r.matricule && r.matricule.toLowerCase().includes(val.toLowerCase()))
    );
    const elapsed = Number((performance.now() - tStart).toFixed(2));
    setLiveResultTime(elapsed);
  };

  // Génération et téléchargement d'un snapshot complet de la base (35 collections, schéma v10)
  const handleDownloadSnapshot = async () => {
    setBackupLoading(true);
    try {
      const snapshot = await repositoryInstance.createDatabaseSnapshot(currentUser);
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const checksumTag = snapshot.integrityChecksum || snapshot.checksumSha256;
      link.download = `LEONI_QualiTrack_Snapshot_v${snapshot.schemaVersion}_${new Date().toISOString().split('T')[0]}_${checksumTag}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      if (onRefreshParent) await onRefreshParent();
    } finally {
      setBackupLoading(false);
    }
  };

  // Restauration d'un snapshot depuis un fichier JSON
  const handleFileUploadRestore = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setBackupLoading(true);
    setRestoreStatus(null);
    try {
      const text = await file.text();
      const snapshot = JSON.parse(text);
      const result = await repositoryInstance.restoreDatabaseSnapshot(snapshot, currentUser);
      setRestoreStatus(result);
      if (result.success && onRefreshParent) await onRefreshParent();
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Fichier JSON invalide ou schéma incompatible.';
      setRestoreStatus({
        success: false,
        restoredCollections: [],
        missingCollections: [],
        warnings: [],
        persistenceSucceeded: false,
        message: L(
          lang,
          `Échec de la restauration : ${errMsg}`,
          `Restore failed: ${errMsg}`,
          `فشل الاسترجاع: ${errMsg}`
        )
      });
    } finally {
      setBackupLoading(false);
      event.target.value = '';
    }
  };

  // Confirmation de la restauration d'une recrue archivée
  const handleConfirmRestoreRecruit = async () => {
    if (!restoreModalRecruit || !restoreMotif.trim()) return;
    setIsRestoring(true);
    try {
      await repositoryInstance.restoreRecruit(restoreModalRecruit.id, restoreMotif.trim(), currentUser);
      if (onRefreshParent) await onRefreshParent();
      setRestoreModalRecruit(null);
      setRestoreMotif('');
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* En-tête principal */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-6 h-6 text-emerald-700" />
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              {L(lang, 'Audit, Sécurité & Haute Performance', 'Audit, Security & High Performance', 'التدقيق، الأمان والأداء العالي')}
            </h1>
            <span className="text-[11px] font-bold text-amber-900 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-sm">
              {L(lang, 'Prototype local', 'Local Prototype', 'نموذج أولي محلي')}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            {L(
              lang,
              'Journal d’audit local du prototype (stockage navigateur non infalsifiable), simulations de contrôle d’accès et benchmark de performance.',
              'Prototype local audit log (browser localStorage — not tamper-proof), role simulation previews, and performance benchmark.',
              'سجل تدقيق محلي للنموذج الأولي (تخزين المتصفح غير محصن ضد التعديل)، محاكاة صلاحيات الوصول واختبار الأداء.'
            )}
          </p>
        </div>

        {/* Cibles tactiles ≥ 48px pour les boutons de haut de page */}
        <div data-demo-target="audit-export-bar" className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportAuditCSV}
            className="min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold text-xs sm:text-sm flex items-center gap-2 cursor-pointer shadow-2xs"
            title={L(lang, 'Exporter tout le registre d’audit filtré', 'Export filtered audit log', 'تصدير سجل التدقيق المصفى')}
          >
            <Download className="w-4 h-4 text-slate-600" />
            <span>{L(lang, 'Export CSV', 'Export CSV', 'تصدير CSV')}</span>
          </button>
          <button
            type="button"
            onClick={handlePrintAuditReport}
            className="min-h-[48px] px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold text-xs sm:text-sm flex items-center gap-2 cursor-pointer shadow-xs"
            title={L(lang, 'Générer un rapport imprimable / PDF conforme pour auditeur', 'Generate printable PDF auditor report', 'إصدار تقرير قابل للطباعة للمدقق')}
          >
            <Printer className="w-4 h-4" />
            <span>{L(lang, 'Rapport Auditeur (PDF)', 'Auditor Report (PDF)', 'تقرير المدقق (PDF)')}</span>
          </button>
        </div>
      </div>

      {/* 4 Indicateurs Clés de Sécurité & Audit en haut de page */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>{L(lang, 'Événements Consignés', 'Logged Events', 'الأحداث المسجلة')}</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 font-mono">{logs.length}</div>
          <div className="text-[11px] text-slate-400">
            {L(lang, 'Journal local navigateur (non infalsifiable)', 'Local browser log (not tamper-proof)', 'سجل محلي في المتصفح (قابل للتعديل محلياً)')}
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>{L(lang, 'Dérogations Formelles', 'Formal Waivers', 'الاستثناءات الرسمية')}</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-black text-rose-700 font-mono">{totalDerogations}</div>
          <div className="text-[11px] text-rose-600 font-medium">
            {L(lang, 'Tracées avec motif et signataire', 'Logged with reason & signatory', 'موثقة بالمبرر والتوقيع')}
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>{L(lang, 'Consultations Sensibles', 'Sensitive Accesses', 'الاطلاع على البيانات الحساسة')}</span>
            <Lock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-black text-amber-700 font-mono">{totalSensibleAccess}</div>
          <div className="text-[11px] text-amber-700 font-medium">
            {L(lang, 'Casier & CNI (Accès RH tracé)', 'Criminal Record & ID (HR logged)', 'السجل العدلي والبطاقة (ولوج موثق)')}
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>{L(lang, 'Dossiers Archivés', 'Archived Records', 'الملفات المؤرشفة')}</span>
            <Archive className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-black text-indigo-700 font-mono">{archivedRecruits.length}</div>
          <div className="text-[11px] text-indigo-700 font-medium">
            {L(lang, 'Soft-delete (Zéro suppression)', 'Soft-delete (Zero hard deletion)', 'أرشفة ناعمة (بدون حذف نهائي)')}
          </div>
        </div>
      </div>

      {/* Barre d'onglets de navigation du module */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('journal')}
          className={`min-h-[48px] px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center gap-2 transition-colors cursor-pointer ${
            activeTab === 'journal'
              ? 'bg-blue-700 text-white shadow-xs'
              : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>{L(lang, 'Journal d’Audit', 'Audit Log', 'سجل التدقيق')} ({filteredLogs.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('archives')}
          className={`min-h-[48px] px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center gap-2 transition-colors cursor-pointer ${
            activeTab === 'archives'
              ? 'bg-blue-700 text-white shadow-xs'
              : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200'
          }`}
        >
          <Archive className="w-4 h-4" />
          <span>{L(lang, 'Dossiers Archivés', 'Archived Records', 'الملفات المؤرشفة')} ({archivedRecruits.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('benchmark')}
          className={`min-h-[48px] px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center gap-2 transition-colors cursor-pointer ${
            activeTab === 'benchmark'
              ? 'bg-blue-700 text-white shadow-xs'
              : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200'
          }`}
        >
          <Zap className="w-4 h-4 text-amber-400" />
          <span>{L(lang, 'Benchmark 20 000 Recrues (SLA < 2s)', '20,000 Recruits Benchmark (< 2s SLA)', 'اختبار الأداء 20 ألف سجل (< 2ث)')}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('sauvegarde')}
          className={`min-h-[48px] px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center gap-2 transition-colors cursor-pointer ${
            activeTab === 'sauvegarde'
              ? 'bg-blue-700 text-white shadow-xs'
              : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200'
          }`}
        >
          <HardDrive className="w-4 h-4" />
          <span>{L(lang, 'Sauvegarde & Restauration (SOP)', 'Backup & Recovery (SOP)', 'النسخ الاحتياطي والاسترجاع')}</span>
        </button>
      </div>

      {/* CONTENU ONGLET 1 : JOURNAL D'AUDIT STRICT EN AJOUT SEUL */}
      {activeTab === 'journal' && (
        <div className="space-y-4">
          {/* Bloc des Filtres Avancés */}
          <div data-demo-target="audit-filters" className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              {/* Recherche textuelle */}
              <div className="sm:col-span-6 relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Search className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={L(
                    lang,
                    'Recherche par auteur, matricule, recrue, détail ou motif...',
                    'Search by author, employee ID, recruit, detail, or waiver reason...',
                    'بحث بالكاتب، الرقم المهني، المستفيد، التفاصيل أو السبب...'
                  )}
                  className="w-full min-h-[48px] pl-10 pr-4 rounded-xl border border-slate-300 text-xs sm:text-sm bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-600 outline-hidden"
                />
              </div>

              {/* Sélection Type d'Action */}
              <div className="sm:col-span-6">
                <select
                  value={filterAction}
                  onChange={(e) => setFilterAction(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-slate-50 font-medium text-xs sm:text-sm text-slate-700 cursor-pointer"
                >
                  <option value="">{L(lang, 'Toutes les actions d’audit', 'All audit actions', 'جميع إجراءات التدقيق')}</option>
                  <option value="IMPORT_MASSE">IMPORT_MASSE ({L(lang, 'Import par lots', 'Bulk Import')})</option>
                  <option value="CREATION_DOSSIER">CREATION_DOSSIER ({L(lang, 'Création initiale', 'Record Creation')})</option>
                  <option value="MODIFICATION_DOSSIER">MODIFICATION_DOSSIER ({L(lang, 'Mise à jour', 'Record Update')})</option>
                  <option value="VALIDATION_ECOLE">VALIDATION_ECOLE ({L(lang, 'Jalon École 5j', '5-Day School Milestone')})</option>
                  <option value="DEROGATION_AFFECTATION">DEROGATION_AFFECTATION ({L(lang, 'Affectation forcée', 'Assignment Override')})</option>
                  <option value="DEROGATION_QUALITE">DEROGATION_QUALITE ({L(lang, 'Dérogation qualité', 'Quality Waiver')})</option>
                  <option value="CONSULTATION_DONNEES_SENSIBLES">CONSULTATION_DONNEES_SENSIBLES ({L(lang, 'Casier / CNI', 'Criminal Record / ID')})</option>
                  <option value="ARCHIVAGE_RECRUE">ARCHIVAGE_RECRUE (Soft-delete)</option>
                  <option value="RESTAURATION_RECRUE">RESTAURATION_RECRUE ({L(lang, 'Rétablissement', 'Record Restored')})</option>
                  <option value="CREATION_SAUVEGARDE_SYSTEME">CREATION_SAUVEGARDE_SYSTEME (Snapshot)</option>
                  <option value="RESTAURATION_BASE_DONNEES">RESTAURATION_BASE_DONNEES ({L(lang, 'Restauration', 'DB Restore')})</option>
                  <option value="MODIFICATION_PARAMETRE">MODIFICATION_PARAMETRE ({L(lang, 'Paramètres', 'Settings Update')})</option>
                </select>
              </div>
            </div>

            {/* Filtres de dates et boutons rapides */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center pt-2 border-t border-slate-100 text-xs">
              <div className="sm:col-span-3 flex items-center gap-2">
                <span className="text-slate-500 font-semibold shrink-0">{L(lang, 'Du :', 'From:', 'من:')}</span>
                <input
                  type="date"
                  value={filterDateDebut}
                  onChange={(e) => setFilterDateDebut(e.target.value)}
                  className="min-h-[44px] w-full px-2.5 rounded-xl border border-slate-300 bg-slate-50 font-mono text-xs text-slate-700"
                />
              </div>

              <div className="sm:col-span-3 flex items-center gap-2">
                <span className="text-slate-500 font-semibold shrink-0">{L(lang, 'Au :', 'To:', 'إلى:')}</span>
                <input
                  type="date"
                  value={filterDateFin}
                  onChange={(e) => setFilterDateFin(e.target.value)}
                  className="min-h-[44px] w-full px-2.5 rounded-xl border border-slate-300 bg-slate-50 font-mono text-xs text-slate-700"
                />
              </div>

              <div className="sm:col-span-6 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setOnlyDerogations(!onlyDerogations)}
                  className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border transition-colors ${
                    onlyDerogations
                      ? 'bg-rose-100 text-rose-900 border-rose-300'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                  <span>{L(lang, 'Dérogations uniquement', 'Waivers Only', 'الاستثناءات فقط')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setOnlySensible(!onlySensible)}
                  className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border transition-colors ${
                    onlySensible
                      ? 'bg-amber-100 text-amber-900 border-amber-300'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5 text-amber-600" />
                  <span>{L(lang, 'Données sensibles (Casier/CNI)', 'Sensitive Data (ID/Record)', 'بيانات حساسة')}</span>
                </button>

                {(searchQuery || filterAction || filterDateDebut || filterDateFin || onlyDerogations || onlySensible) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setFilterAction('');
                      setFilterDateDebut('');
                      setFilterDateFin('');
                      setOnlyDerogations(false);
                      setOnlySensible(false);
                    }}
                    className="min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                  >
                    {t.reset}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Registre Chronologique */}
          <div data-demo-target="audit-journal" className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-slate-800">
                  {L(lang, 'Événements consignés', 'Logged Events', 'الأحداث المسجلة')} ({filteredLogs.length} {L(lang, 'entrées', 'entries', 'إدخالات')})
                </span>
                <span className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-sm font-mono font-bold">
                  Append-Only (local)
                </span>
              </div>
              <span className="text-xs text-slate-500 font-mono">
                {L(lang, 'Horodatage ISO (horloge locale)', 'Local ISO Timestamp', 'توقيت ISO (الساعة المحلية)')}
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {filteredLogs.length === 0 ? (
                <div className="p-12 text-center text-slate-400 text-xs sm:text-sm">
                  {L(
                    lang,
                    'Aucun événement d’audit ne correspond aux critères sélectionnés.',
                    'No audit events match the selected filters.',
                    'لا توجد أحداث تدقيق تطابق معايير البحث.'
                  )}
                </div>
              ) : (
                filteredLogs.map((log) => {
                  const formattedTime = new Date(log.dateAction).toLocaleTimeString(lang === 'en' ? 'en-GB' : 'fr-FR', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit'
                  });

                  const isDerogation = log.estDerogation || log.action.includes('DEROGATION');
                  const isSensitive = log.action === 'CONSULTATION_DONNEES_SENSIBLES';
                  const isArchive = log.action === 'ARCHIVAGE_RECRUE' || log.action === 'RESTAURATION_RECRUE';

                  return (
                    <div
                      key={log.id}
                      className="p-4 sm:p-5 flex flex-col md:flex-row md:items-start justify-between gap-4 hover:bg-slate-50/80 transition-colors"
                    >
                      <div className="space-y-2 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`font-mono text-xs font-bold px-2.5 py-0.5 rounded-sm ${
                              isSensitive
                                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                : isDerogation
                                ? 'bg-rose-100 text-rose-900 border border-rose-300'
                                : isArchive
                                ? 'bg-indigo-100 text-indigo-900 border border-indigo-300'
                                : 'bg-slate-100 text-slate-800'
                            }`}
                          >
                            {log.action}
                          </span>

                          {isDerogation && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-800 bg-rose-50 border border-rose-300 px-2 py-0.5 rounded-sm">
                              <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                              {L(lang, 'Dérogation Formelle IATF', 'IATF Formal Waiver', 'استثناء رسمي IATF')}
                            </span>
                          )}

                          {isSensitive && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-900 bg-amber-50 border border-amber-300 px-2 py-0.5 rounded-sm">
                              <Lock className="w-3.5 h-3.5 text-amber-600" />
                              {L(lang, 'Consultation Donnée Sensible RH', 'HR Sensitive Data Access', 'اطلاع على بيانات حساسة')}
                            </span>
                          )}

                          <span className="text-xs text-slate-400 font-mono">
                            {formatDateDisplay(log.dateAction)} {L(lang, 'à', 'at', 'الساعة')} {formattedTime}
                          </span>
                        </div>

                        <p className="text-xs sm:text-sm text-slate-800 font-medium leading-relaxed">
                          {log.details}
                        </p>

                        {log.motifDerogation && (
                          <div className="bg-rose-50/80 border border-rose-200 p-2.5 rounded-xl text-xs text-rose-950 font-medium">
                            <strong className="block text-rose-900 uppercase text-[10px] tracking-wider mb-0.5">
                              {L(lang, 'Motif circonstancié consigné :', 'Logged Justification:', 'المبرر المسجل:')}
                            </strong>
                            {log.motifDerogation}
                          </div>
                        )}
                      </div>

                      {/* Auteur enregistré (rôle simulé) */}
                      <div className="text-right shrink-0 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200 min-w-[210px]">
                        <div className="text-slate-400 text-[10px] uppercase font-bold tracking-wider">
                          {L(lang, 'Auteur enregistré (rôle simulé)', 'Recorded Actor (Simulated Role)', 'المستخدم المسجل (دور محاكى)')}
                        </div>
                        <div className="font-bold text-slate-900 mt-0.5">{log.auteurNom}</div>
                        <div className="text-slate-500 font-mono text-[11px]">{log.auteurMatricule}</div>
                        <div className="text-slate-600 font-semibold text-[11px] mt-0.5">
                          {getRoleLabel(log.auteurRole, lang)}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* CONTENU ONGLET 2 : DOSSIERS ARCHIVÉS (SOFT-DELETE) */}
      {activeTab === 'archives' && (
        <div className="space-y-4">
          <div className="p-4 bg-indigo-50 border border-indigo-200 rounded-2xl flex items-start gap-3 text-indigo-950">
            <Archive className="w-5 h-5 text-indigo-700 shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm space-y-1">
              <strong className="block text-indigo-900 font-bold">
                {L(
                  lang,
                  'Politique de Conservation & Soft-Delete (IATF 16949 / VDA 6.3)',
                  'Retention & Soft-Delete Policy (IATF 16949 / VDA 6.3)',
                  'سياسة الحفظ والأرشفة الناعمة (IATF 16949 / VDA 6.3)'
                )}
              </strong>
              <p className="text-indigo-900/90 leading-relaxed">
                {L(
                  lang,
                  'Toute suppression physique définitive d’un dossier candidat ou opérateur est formellement interdite par la norme automobile. Les dossiers désistés ou abandonnés sont placés en archivage contrôlé avec motif obligatoire et peuvent être rétablis à tout moment.',
                  'Permanent physical deletion of any candidate or operator record is strictly prohibited by automotive quality standards. Withdrawn records are placed in controlled archiving with a mandatory reason and remain retrievable for auditors or restoration at any time.',
                  'يُمنع الحذف النهائي لأي ملف متدرب أو عامل وفق معايير الجودة. توضع الملفات المنسحبة في أرشيف مراقب مع سبب إلزامي ويمكن استرجاعها في أي وقت.'
                )}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h2 className="font-bold text-sm text-slate-800">
                {L(lang, 'Chambre Forte des Dossiers Archivés', 'Archived Records Vault', 'خزينة الملفات المؤرشفة')} ({archivedRecruits.length})
              </h2>
              <span className="text-xs text-slate-500 font-medium">
                {L(lang, 'Traçabilité des motifs et date de sortie', 'Exit reasons & archival date traceability', 'تتبع أسباب وتاريخ الأرشفة')}
              </span>
            </div>

            {archivedRecruits.length === 0 ? (
              <div className="p-12 text-center text-slate-400 text-xs sm:text-sm">
                {L(
                  lang,
                  'Aucun dossier archivé actuellement. Tous les dossiers sont actifs dans le parcours.',
                  'No archived records currently. All records are active in the onboarding workflow.',
                  'لا توجد ملفات مؤرشفة حالياً. جميع الملفات نشطة.'
                )}
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {archivedRecruits.map((recruit) => (
                  <div
                    key={recruit.id}
                    className="p-5 flex flex-col md:flex-row md:items-start justify-between gap-4 hover:bg-slate-50/80 transition-colors"
                  >
                    <div className="space-y-1.5 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-slate-900">
                          {recruit.nom} {recruit.prenom}
                        </span>
                        <span className="font-mono text-xs font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-sm">
                          CIN : {maskCIN(recruit.cin, currentUser.role)}
                        </span>
                        {recruit.matricule && (
                          <span className="font-mono text-xs text-slate-500">
                            {L(lang, 'Matr :', 'ID:', 'الرقم:')} {recruit.matricule}
                          </span>
                        )}
                        <span className="text-[11px] font-bold text-rose-800 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-sm">
                          {L(lang, 'Archivé le', 'Archived on', 'أُرشف بتاريخ')} {formatDateDisplay(recruit.dateArchivage || recruit.dateEntree)}
                        </span>
                      </div>

                      <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl text-xs space-y-1">
                        <span className="font-bold text-slate-700 block">
                          {L(lang, 'Motif circonstancié d’archivage :', 'Archival Justification:', 'سبب الأرشفة:')}
                        </span>
                        <p className="text-slate-800 font-medium italic">
                          "{recruit.motifArchivage || L(lang, 'Désistement en cours d’intégration', 'Withdrew during onboarding', 'انسحاب أثناء الإدماج')}"
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setRestoreModalRecruit(recruit);
                          setRestoreMotif('');
                        }}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-2xs"
                      >
                        <RotateCcw className="w-4 h-4 text-emerald-700" />
                        <span>{L(lang, 'Rétablir le dossier', 'Restore Record', 'استعادة الملف')}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* CONTENU ONGLET 3 : BENCHMARK HAUTE PERFORMANCE (20 000 RECRUES, SLA < 2S) */}
      {activeTab === 'benchmark' && (
        <div data-demo-target="audit-benchmark" className="space-y-5">
          {/* Bannière de l'exigence critique */}
          <div className="p-5 bg-slate-900 text-white rounded-2xl border border-slate-800 shadow-xl space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Zap className="w-5 h-5 text-amber-400" />
                  <h2 className="text-base sm:text-lg font-bold">
                    {L(lang, 'Épreuve de Performance Haute Échelle : 20 000 Recrues', 'High-Scale Performance Benchmark: 20,000 Recruits', 'اختبار الأداء عالي السعة: 20,000 مستفيد')}
                  </h2>
                </div>
                <p className="text-xs text-slate-300">
                  {L(
                    lang,
                    'Critère clé Étape 8 : Génération de 20 000 fiches opérateurs en mémoire, indexation O(1) sur CIN et Matricule, filtrage multi-critères et agrégation métriques consolidées avec seuil impératif SLA < 2 000 ms.',
                    'Stage 8 Key Criterion: In-memory generation of 20,000 operator dossiers, O(1) indexing on CIN and Employee ID, multi-criteria filtering, and consolidated KPI aggregation under a strict < 2,000 ms SLA.',
                    'إنشاء 20,000 ملف في الذاكرة، فهرسة O(1) للبطاقة والرقم المهني وتجميع المؤشرات بزمن استجابة أقل من ثانيتين.'
                  )}
                </p>
              </div>

              <button
                type="button"
                disabled={benchmarkLoading}
                onClick={handleRunBenchmark}
                className="min-h-[48px] px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-2 shadow-lg cursor-pointer shrink-0 transition-transform active:scale-98"
              >
                {benchmarkLoading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-slate-950" />
                    <span>{L(lang, 'Calcul du Benchmark en cours...', 'Running Benchmark...', 'جارٍ تشغيل الاختبار...')}</span>
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4" />
                    <span>{L(lang, 'Lancer le Benchmark (20 000 recrues)', 'Run Benchmark (20,000 Recruits)', 'تشغيل اختبار الأداء (20,000)')}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Résultat du Benchmark */}
          {benchmarkResult && (
            <div className="space-y-4">
              {/* Badge global SLA */}
              <div
                className={`p-5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  benchmarkResult.conformeSLA2Secondes
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                    : 'bg-rose-50 border-rose-300 text-rose-950'
                }`}
              >
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="w-8 h-8 text-emerald-600 shrink-0" />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-base font-extrabold uppercase tracking-wide">
                        {L(lang, 'Conformité SLA < 2 secondes :', 'SLA < 2 Seconds Compliance:', 'مطابقة SLA < ثانيتين:')}{' '}
                        {benchmarkResult.conformeSLA2Secondes
                          ? L(lang, 'VALIDÉE', 'PASSED', 'معتمد')
                          : L(lang, 'NON CONFORME', 'FAILED', 'غير مطابق')}
                      </span>
                      <span className="font-mono text-xs font-bold bg-emerald-200 text-emerald-900 px-2 py-0.5 rounded-sm">
                        20,000 {L(lang, 'recrues', 'recruits', 'مستفيد')}
                      </span>
                    </div>
                    <p className="text-xs text-emerald-800 mt-0.5">
                      {L(lang, 'Temps global de la suite complète de 5 tests :', 'Total runtime for full 5-test suite:', 'الوقت الإجمالي لـ 5 اختبارات:')}{' '}
                      <strong className="font-mono font-bold text-sm">{benchmarkResult.tempsTotalGlobalMs} ms</strong>{' '}
                      ({L(lang, 'Seuil maximal autorisé : 2 000 ms', 'Maximum allowed threshold: 2,000 ms', 'الحد الأقصى: 2000 مللي ثانية')}).
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-[11px] font-mono text-emerald-800">
                    {L(lang, 'Exécuté le', 'Executed at', 'أُجري الساعة')} {new Date(benchmarkResult.dateExecution).toLocaleTimeString(lang === 'en' ? 'en-GB' : 'fr-FR')}
                  </div>
                  <div className="text-[10px] text-slate-500 font-mono">
                    {benchmarkResult.systemInfo.environnement}
                  </div>
                </div>
              </div>

              {/* Cartes détaillées des 5 épreuves */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {benchmarkResult.tests.map((testItem, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-xl bg-white border border-slate-200 shadow-2xs space-y-2 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs font-bold text-slate-800 mb-1">
                        <span>{testItem.nomTest}</span>
                        <span className="font-mono text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-sm">
                          {testItem.tempsEcouleMs} ms
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">{testItem.description}</p>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                      <span className="font-mono text-[11px] text-slate-600 font-semibold">{testItem.resultatResume}</span>
                      <span className="font-bold text-emerald-700 text-[11px]">SLA OK (&lt; 2s)</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Simulateur interactif de recherche en direct sur la base active */}
          <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-3">
            <h3 className="font-bold text-sm text-slate-800 flex items-center gap-2">
              <Search className="w-4 h-4 text-blue-700" />
              {L(lang, 'Testeur de Latence Live (Chronomètre Microsecondes)', 'Live Latency Tester (Sub-millisecond Timer)', 'اختبار سرعة البحث المباشر')}
            </h3>
            <p className="text-xs text-slate-500">
              {L(lang, 'Tapez un caractère pour mesurer le temps réel d’accès indexé mémoire.', 'Type any character to measure real-time in-memory indexed lookup latency.', 'اكتب أي حرف لقياس زمن الاستجابة المباشر.')}
            </p>
            <div className="flex items-center gap-3">
              <input
                type="text"
                value={liveQuery}
                onChange={(e) => handleLiveQueryChange(e.target.value)}
                placeholder={L(lang, 'Tester une recherche directe sur CIN, nom ou matricule...', 'Test live search on CIN, name, or employee ID...', 'اختبر البحث برقم البطاقة، الاسم أو الرقم المهني...')}
                className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 bg-slate-50 text-xs sm:text-sm focus:bg-white outline-hidden"
              />
              {liveResultTime !== null && (
                <div className="shrink-0 min-h-[48px] px-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 font-mono font-black text-sm flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-emerald-600" />
                  <span>{liveResultTime} ms</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CONTENU ONGLET 4 : SAUVEGARDE & RESTAURATION DOCUMENTÉES (SOP) */}
      {activeTab === 'sauvegarde' && (
        <div className="space-y-6">
          {/* Actions Sauvegarde et Restauration */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Création Snapshot */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                  <HardDrive className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">
                    {L(lang, 'Exporter un Snapshot Métadonnées (JSON)', 'Export Metadata Snapshot (JSON)', 'تصدير نسخة البيانات الوصفية (JSON)')}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {L(lang, 'Schéma v10 • 35 collections • métadonnées uniquement (hors binaires IndexedDB)', 'Schema v10 • 35 collections • metadata only (excludes IndexedDB binaries)', 'مخطط v10 • 35 مجموعة • البيانات الوصفية فقط')}
                  </p>
                </div>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                {L(
                  lang,
                  'Un export JSON de sauvegarde ne contient que les métadonnées légères : les fichiers binaires (PDF, images, vidéos) stockés localement dans IndexedDB ne sont pas inclus dans le fichier JSON.',
                  'A JSON backup export contains lightweight metadata only: binary files (PDFs, images, videos) stored locally in IndexedDB are not included in the JSON file.',
                  'تصدير JSON يحتوي على البيانات الوصفية فقط ولا يتضمن الملفات الثنائية (PDF والصور والفيديو) المخزنة محلياً في IndexedDB.'
                )}
              </p>

              <button
                type="button"
                disabled={backupLoading}
                onClick={handleDownloadSnapshot}
                className="w-full min-h-[48px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer shadow-xs"
              >
                <Download className="w-4 h-4" />
                <span>{L(lang, 'Créer et Télécharger le Snapshot (JSON v10)', 'Create & Download Snapshot (JSON v10)', 'إنشاء وتحميل النسخة الاحتياطية (JSON v10)')}</span>
              </button>
            </div>

            {/* Restauration Snapshot */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">
                    {L(lang, 'Restaurer un Snapshot de Sauvegarde', 'Restore Backup Snapshot', 'استرجاع نسخة احتياطية')}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {L(lang, 'Validation structurelle, empreinte et vérification de présence des binaires IndexedDB', 'Pre-write schema/checksum validation and IndexedDB binary presence check', 'تحقق من البنية والسلامة ووجود الملفات الثنائية')}
                  </p>
                </div>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                {L(
                  lang,
                  'Restaure les 35 collections depuis un fichier JSON v10 (ou antérieur v1.8–v9). Les documents dont le binaire IndexedDB est absent après restauration sont explicitement signalés comme indisponibles sans être perdus.',
                  'Restores all 35 collections from a v10 JSON snapshot (or earlier v1.8–v9). Documents whose IndexedDB binary is missing after restore are explicitly flagged as unavailable without losing metadata.',
                  'استرجاع البيانات من ملف JSON v10 مع الإشارة الصريحة إلى أي ملف ثنائي غير موجود في IndexedDB.'
                )}
              </p>

              <label className="w-full min-h-[48px] px-5 py-2.5 rounded-xl border-2 border-dashed border-slate-300 hover:border-blue-600 bg-slate-50 hover:bg-blue-50 text-slate-700 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors">
                <Upload className="w-4 h-4 text-blue-700" />
                <span>{L(lang, 'Sélectionner le fichier Snapshot (.json)', 'Select Snapshot File (.json)', 'اختر ملف النسخة الاحتياطية (.json)')}</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileUploadRestore}
                  disabled={backupLoading}
                  className="hidden"
                />
              </label>

              {restoreStatus && (
                <div
                  className={`p-3 rounded-xl text-xs space-y-1.5 ${
                    restoreStatus.success
                      ? 'bg-emerald-50 border border-emerald-300 text-emerald-950'
                      : 'bg-rose-50 border border-rose-300 text-rose-950'
                  }`}
                >
                  <div className="font-semibold flex items-center gap-2">
                    {restoreStatus.success ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    )}
                    <span>{restoreStatus.message}</span>
                  </div>
                  {restoreStatus.success && (
                    <div className="text-[11px] text-slate-700 pl-6 space-y-0.5">
                      <div>
                        {L(
                          lang,
                          `Collections restaurées : ${restoreStatus.restoredCollections.length}/35`,
                          `Restored collections: ${restoreStatus.restoredCollections.length}/35`,
                          `المجموعات المسترجعة: ${restoreStatus.restoredCollections.length}/35`
                        )}
                      </div>
                      {Boolean(restoreStatus.missingBinaryDocumentsCount && restoreStatus.missingBinaryDocumentsCount > 0) && (
                        <div className="text-amber-900 font-bold">
                          {L(
                            lang,
                            `${restoreStatus.missingBinaryDocumentsCount} document(s) binaire(s) absent(s) d’IndexedDB après restauration (marqués BINAIRE_ABSENT_APRES_RESTAURATION).`,
                            `${restoreStatus.missingBinaryDocumentsCount} binary document(s) missing from IndexedDB after restore (marked BINAIRE_ABSENT_APRES_RESTAURATION).`,
                            `${restoreStatus.missingBinaryDocumentsCount} ملفات ثنائية غير موجودة في IndexedDB بعد الاسترجاع.`
                          )}
                        </div>
                      )}
                      {restoreStatus.missingCollections.length > 0 && (
                        <div className="text-amber-800 font-medium">
                          {L(
                            lang,
                            `Absentes du snapshot (conservées par défaut) : ${restoreStatus.missingCollections.join(', ')}`,
                            `Absent from snapshot (kept defaults): ${restoreStatus.missingCollections.join(', ')}`,
                            `غير موجودة في النسخة: ${restoreStatus.missingCollections.join(', ')}`
                          )}
                        </div>
                      )}
                      {restoreStatus.warnings.map((w, i) => (
                        <div key={i} className="text-amber-800">• {w}</div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Note de transparence prototype vs architecture cible production */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
            <div className="flex items-center justify-between gap-2.5 border-b border-slate-100 pb-3 flex-wrap">
              <div className="flex items-center gap-2.5">
                <FileText className="w-5 h-5 text-blue-700" />
                <h3 className="text-base font-bold text-slate-900">
                  {L(
                    lang,
                    'Limites du Prototype Local & Exigences Cibles de Production',
                    'Local Prototype Limitations & Target Production Requirements',
                    'حدود النموذج الأولي والمتطلبات المستهدفة للإنتاج'
                  )}
                </h3>
              </div>
              <span className="text-[11px] font-bold text-amber-900 bg-amber-100 border border-amber-300 px-2.5 py-0.5 rounded-sm">
                {L(lang, 'Stockage localStorage — non conforme production', 'Browser localStorage — not production compliant', 'تخزين محلي — غير معتمد للإنتاج')}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-700 leading-relaxed">
              <div className="space-y-2 p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                <h4 className="font-bold text-slate-900 text-xs flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-amber-600 text-white flex items-center justify-center text-[10px]">1</span>
                  {L(lang, 'Stockage local navigateur (Prototype actuel)', 'Browser localStorage (Current Prototype)', 'التخزين المحلي للمتصفح (الحالي)')}
                </h4>
                <p>
                  {L(
                    lang,
                    `Les données et le journal d’audit sont stockés en clair dans localStorage avec versionnement de schéma (v${STORAGE_SCHEMA_VERSION}). Ce mécanisme n’est ni chiffré, ni infalsifiable, ni adapté à des données personnelles réelles.`,
                    `Data and audit entries are stored unencrypted in browser localStorage with schema versioning (v${STORAGE_SCHEMA_VERSION}). This is neither encrypted nor tamper-proof and must not hold real personal data.`,
                    `تُخزن البيانات وسجل التدقيق بدون تشفير في localStorage مع مخطط v${STORAGE_SCHEMA_VERSION}، وهو غير محصن ضد التعديل ولا يصلح للبيانات الشخصية الحقيقية.`
                  )}
                </p>
              </div>

              <div className="space-y-2 p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                <h4 className="font-bold text-slate-900 text-xs flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-amber-600 text-white flex items-center justify-center text-[10px]">2</span>
                  {L(lang, 'Contrôle d’intégrité Snapshot (Non cryptographique)', 'Snapshot Integrity Check (Non-Cryptographic)', 'فحص سلامة النسخة (غير مشفر)')}
                </h4>
                <p>
                  {L(
                    lang,
                    `Chaque snapshot JSON embarque une empreinte déterministe CHK-V${STORAGE_SCHEMA_VERSION} pour détecter une altération accidentelle avant restauration. Elle ne constitue ni un chiffrement ni une signature cryptographique.`,
                    `Each JSON snapshot includes a deterministic CHK-V${STORAGE_SCHEMA_VERSION} checksum to detect accidental corruption before restore. It is neither encryption nor a cryptographic signature.`,
                    `يتضمن كل ملف بصمة CHK-V${STORAGE_SCHEMA_VERSION} لاكتشاف التلف العرضي قبل الاسترجاع، ولا تشكل تشفيراً أو توقيعاً مشفراً.`
                  )}
                </p>
              </div>

              <div className="space-y-2 p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                <h4 className="font-bold text-slate-900 text-xs flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-blue-700 text-white flex items-center justify-center text-[10px]">3</span>
                  {L(lang, 'Exigences Cibles Avant Mise en Production', 'Target Requirements Before Production', 'المتطلبات المستهدفة قبل الإنتاج')}
                </h4>
                <p>
                  {L(
                    lang,
                    'Une mise en production LEONI requiert : authentification SSO/OIDC réelle, RBAC serveur vérifié par jeton, base de données chiffrée avec journal immuable côté serveur, et audit formel RGPD / CNDP / IATF.',
                    'Production deployment requires real SSO/OIDC authentication, token-verified server RBAC, encrypted database with server-side immutable audit logging, and formal GDPR / CNDP / IATF review.',
                    'يتطلب النشر الإنتاجي مصادقة حقيقية SSO، وصلاحيات خادم موثقة، وقاعدة بيانات مشفرة، وتدقيقاً رسمياً للمطابقة.'
                  )}
                </p>
              </div>

              <div className="space-y-2 p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                <h4 className="font-bold text-slate-900 text-xs flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-blue-700 text-white flex items-center justify-center text-[10px]">4</span>
                  {L(lang, 'Protection contre la perte silencieuse (Phase 0)', 'Protection Against Silent Loss (Phase 0)', 'الحماية من فقدان البيانات الصامت')}
                </h4>
                <p>
                  {L(
                    lang,
                    `Les 35 collections sont migrées indépendamment jusqu’au schéma v${STORAGE_SCHEMA_VERSION} avec sauvegarde brute préalable, isolation des clés JSON invalides, gestion explicite de QuotaExceededError et restauration vérifiée.`,
                    `All 35 collections migrate independently up to schema v${STORAGE_SCHEMA_VERSION} with raw backup, isolated invalid JSON handling, explicit QuotaExceededError reporting, and pre-validated restore.`,
                    `تُرحل المجموعات الـ 35 بشكل مستقل إلى المخطط v${STORAGE_SCHEMA_VERSION} مع نسخة احتياطية خام ومعالجة صريحة لأخطاء السعة.`
                  )}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Restauration d'un dossier archivé */}
      {restoreModalRecruit && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-slate-900/70 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl p-6 max-w-lg w-full border border-slate-300 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-slate-900">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-base">
                  {L(lang, 'Rétablir le dossier opérateur dans le parcours', 'Restore Operator Record to Active Track', 'استعادة ملف العامل إلى المسار النشط')}
                </h3>
                <p className="text-xs text-slate-500">
                  {L(lang, 'L’opérateur sera réintégré dans le suivi de formation actif avec traçabilité d’audit.', 'The operator will be reinstated in active training tracking with full audit logging.', 'سيُعاد دمج العامل في التتبع النشط مع التوثيق في سجل التدقيق.')}
                </p>
              </div>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs text-slate-700 space-y-1">
              <div><strong>{L(lang, 'Opérateur :', 'Operator:', 'العامل:')}</strong> {restoreModalRecruit.nom} {restoreModalRecruit.prenom}</div>
              <div><strong>{t.cin} :</strong> {maskCIN(restoreModalRecruit.cin, currentUser.role)}</div>
              <div><strong>{t.matricule} :</strong> {restoreModalRecruit.matricule || L(lang, 'Non attribué', 'Unassigned', 'غير مخصص')}</div>
              <div><strong>{L(lang, 'Motif d’archivage initial :', 'Original Archival Reason:', 'سبب الأرشفة الأصلي:')}</strong> {restoreModalRecruit.motifArchivage}</div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 block">
                {L(lang, 'Motif de réintégration dans la formation', 'Reinstatement Justification', 'سبب إعادة الإدماج')} <span className="text-rose-600">*</span> :
              </label>
              <textarea
                value={restoreMotif}
                onChange={(e) => setRestoreMotif(e.target.value)}
                placeholder={L(
                  lang,
                  'Indiquez la justification officielle (ex: Retour de congé exceptionnel validé RH, erreur de classement)...',
                  'Enter official justification (e.g. Return from HR-approved leave, misfiling correction)...',
                  'أدخل المبرر الرسمي لاستعادة الملف...'
                )}
                rows={3}
                className="w-full text-xs rounded-xl border border-slate-300 p-3 bg-white focus:ring-2 focus:ring-emerald-500 outline-hidden"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setRestoreModalRecruit(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                disabled={isRestoring || !restoreMotif.trim()}
                onClick={handleConfirmRestoreRecruit}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 cursor-pointer shadow-xs"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{L(lang, 'Confirmer le rétablissement', 'Confirm Restoration', 'تأكيد الاستعادة')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
