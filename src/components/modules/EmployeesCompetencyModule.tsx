/**
 * LEONI QualiTrack - Phase 5 : Module « Employés en poste », Matrice de Compétences & Cycles de Réévaluation
 *
 * Principes directeurs :
 * - Domaine Employee distinct de Recruit (identité minimale uniquement : aucun téléphone, adresse,
 *   date de naissance, document personnel ou CIN complet).
 * - Matrice de compétences distinguant strictement NON_EVALUE (jamais évalué) de 0 % (évalué à 0 %).
 * - Cycles de réévaluation configurables à 3, 6 ou 12 mois avec priorité individuelle > poste > globale.
 * - Aucune alerte globale ni envoi d'e-mail en Phase 5 (échéances propres préparées pour Phase 6).
 * - Import CSV strictement libellé « Import CSV de démonstration – aucune connexion SAP configurée ».
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Users,
  Grid3X3,
  Wrench,
  FileSpreadsheet,
  Search,
  Plus,
  Calendar,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  ShieldAlert,
  Info,
  X,
  ChevronRight
} from 'lucide-react';
import { Language, Site, SystemParameter, UserProfile, Workstation } from '../../types';
import {
  CompetencyDefinition,
  DueDateStatus,
  Employee,
  EmployeeCompetencyAssessment,
  EmployeeImportBatch,
  EmployeePosteQualification,
  EmployeeStatus,
  EmploymentAssignmentEvent,
  PHASE6_ALERTS_DEFERRED_NOTICE,
  PROVISIONAL_PERIODICITY_NOTICE,
  ReevaluationPeriodicityMonths,
  getDueDateStatusLabel,
  getEmployeeQualificationStatusLabel,
  getEmployeeStatusLabel
} from '../../types/employees';
import {
  evaluateDueDateStatus,
  evaluateEmployeeWorkstationQualification,
  getLatestClosedAssessment
} from '../../engine/employeeCompetencyEngine';
import { repositoryInstance } from '../../repositories/storageRepository';
import { L, getSiteDisplayName } from '../../i18n/translations';
import { EmployeeDetailModal } from './employees/EmployeeDetailModal';
import { WorkstationCompetencyTab } from './employees/WorkstationCompetencyTab';
import { EmployeeCsvImportTab } from './employees/EmployeeCsvImportTab';

interface EmployeesCompetencyModuleProps {
  currentSiteId: string;
  sites: Site[];
  currentUser: UserProfile;
  parameters: SystemParameter[];
  lang: Language;
  initialEmployeeId?: string | null;
  onClearInitialEmployee?: () => void;
  onRefreshParent: () => Promise<void>;
}

type ModuleTab = 'list' | 'matrix' | 'workstations' | 'import';

function parsePeriodicityParam(parameters: SystemParameter[]): ReevaluationPeriodicityMonths {
  const param = parameters.find((p) => p.cle === 'PERIODICITE_REEVALUATION_DEFAUT_MOIS');
  const num = Number(param?.valeur);
  if (num === 3 || num === 6 || num === 12) return num;
  return 12;
}

function parseSoonThresholdParam(parameters: SystemParameter[]): number {
  const param = parameters.find((p) => p.cle === 'SEUIL_BIENTOT_DUE_JOURS');
  const num = Number(param?.valeur);
  if (Number.isFinite(num) && num >= 1 && num <= 180) return Math.floor(num);
  return 30;
}

function getTodayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

export const EmployeesCompetencyModule: React.FC<EmployeesCompetencyModuleProps> = ({
  currentSiteId,
  sites,
  currentUser,
  parameters,
  lang,
  initialEmployeeId,
  onClearInitialEmployee,
  onRefreshParent
}) => {
  const [activeTab, setActiveTab] = useState<ModuleTab>('list');
  const [loading, setLoading] = useState<boolean>(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Données chargées
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [workstations, setWorkstations] = useState<Workstation[]>([]);
  const [competencyDefinitions, setCompetencyDefinitions] = useState<CompetencyDefinition[]>([]);
  const [assessments, setAssessments] = useState<EmployeeCompetencyAssessment[]>([]);
  const [qualifications, setQualifications] = useState<EmployeePosteQualification[]>([]);
  const [assignments, setAssignments] = useState<EmploymentAssignmentEvent[]>([]);
  const [importBatches, setImportBatches] = useState<EmployeeImportBatch[]>([]);

  // Date de référence déterministe pour le calcul des échéances
  const [referenceDateYmd, setReferenceDateYmd] = useState<string>(getTodayYmd);

  // Filtres partagés (Liste & Matrice)
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [siteFilter, setSiteFilter] = useState<string>(currentSiteId);
  const [teamFilter, setTeamFilter] = useState<string>('ALL');
  const [segmentFilter, setSegmentFilter] = useState<string>('ALL');
  const [workstationFilter, setWorkstationFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<EmployeeStatus | 'ALL'>('ALL');
  const [dueStatusFilter, setDueStatusFilter] = useState<DueDateStatus | 'ALL'>('ALL');

  // Modales
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);
  const [selectedCompetencyId, setSelectedCompetencyId] = useState<string | undefined>(undefined);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);

  // Formulaire création employé (identité minimale uniquement)
  const [newMatricule, setNewMatricule] = useState('');
  const [newIdMasque, setNewIdMasque] = useState('');
  const [newNom, setNewNom] = useState('');
  const [newPrenom, setNewPrenom] = useState('');
  const [newSiteId, setNewSiteId] = useState(currentSiteId);
  const [newEquipe, setNewEquipe] = useState('Matin A');
  const [newSegment, setNewSegment] = useState('Faisceau Habitacle');
  const [newLigne, setNewLigne] = useState('');
  const [newPosteId, setNewPosteId] = useState('');
  const [newStatut, setNewStatut] = useState<EmployeeStatus>('ACTIF');
  const [newDateEntree, setNewDateEntree] = useState(getTodayYmd);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const globalPeriodicityMonths = useMemo(() => parsePeriodicityParam(parameters), [parameters]);
  const soonThresholdDays = useMemo(() => parseSoonThresholdParam(parameters), [parameters]);

  useEffect(() => {
    setSiteFilter(currentSiteId);
    setNewSiteId(currentSiteId);
  }, [currentSiteId]);

  useEffect(() => {
    if (initialEmployeeId) {
      setSelectedEmployeeId(initialEmployeeId);
      onClearInitialEmployee?.();
    }
  }, [initialEmployeeId, onClearInitialEmployee]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const [empRes, ws, defs, asms, quals, evts, batches] = await Promise.all([
        repositoryInstance.getAllEmployees({ page: 1, pageSize: 10000 }),
        repositoryInstance.getAllWorkstations(),
        repositoryInstance.getCompetencyDefinitions(),
        repositoryInstance.getEmployeeCompetencyAssessments(),
        repositoryInstance.getEmployeePosteQualifications(),
        repositoryInstance.getEmploymentAssignments(),
        repositoryInstance.getEmployeeImportBatches()
      ]);
      setEmployees(empRes.data);
      setWorkstations(ws);
      setCompetencyDefinitions(defs);
      setAssessments(asms);
      setQualifications(quals);
      setAssignments(evts);
      setImportBatches(batches);
      if (ws.length > 0 && !newPosteId) {
        setNewPosteId(ws[0].id);
      }
    } catch (e: unknown) {
      setErrorBanner(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [newPosteId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleDataChanged = async () => {
    await loadData();
    await onRefreshParent();
  };

  // Options dynamiques pour les filtres
  const teamOptions = useMemo(() => {
    const set = new Set<string>();
    employees.forEach((e) => {
      if (e.equipe) set.add(e.equipe);
    });
    return Array.from(set).sort();
  }, [employees]);

  const segmentOptions = useMemo(() => {
    const set = new Set<string>();
    employees.forEach((e) => {
      if (e.segment) set.add(e.segment);
    });
    return Array.from(set).sort();
  }, [employees]);

  // Évaluation déterministe de chaque employé sur son poste principal
  const evaluatedByEmployeeId = useMemo(() => {
    const map = new Map<
      string,
      ReturnType<typeof evaluateEmployeeWorkstationQualification> | null
    >();
    for (const emp of employees) {
      const ws = workstations.find((w) => w.id === emp.postePrincipalId);
      if (!ws) {
        map.set(emp.id, null);
        continue;
      }
      const storedQualification = qualifications.find(
        (q) => q.employeeId === emp.id && q.workstationId === ws.id
      );
      const empAsms = assessments.filter((a) => a.employeeId === emp.id);
      const evalRes = evaluateEmployeeWorkstationQualification({
        employee: emp,
        workstation: ws,
        storedQualification,
        competencyDefinitions,
        assessments: empAsms,
        referenceDateYmd,
        globalPeriodicityMonths,
        soonThresholdDays
      });
      map.set(emp.id, evalRes);
    }
    return map;
  }, [
    employees,
    workstations,
    qualifications,
    assessments,
    competencyDefinitions,
    referenceDateYmd,
    globalPeriodicityMonths,
    soonThresholdDays
  ]);

  // Employés filtrés
  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return employees.filter((emp) => {
      if (siteFilter !== 'ALL' && emp.siteId !== siteFilter) return false;
      if (teamFilter !== 'ALL' && emp.equipe !== teamFilter) return false;
      if (segmentFilter !== 'ALL' && emp.segment !== segmentFilter) return false;
      if (workstationFilter !== 'ALL' && emp.postePrincipalId !== workstationFilter) return false;
      if (statusFilter !== 'ALL' && emp.statut !== statusFilter) return false;
      if (dueStatusFilter !== 'ALL') {
        const evalRes = evaluatedByEmployeeId.get(emp.id);
        if (!evalRes || evalRes.dueInfo.status !== dueStatusFilter) return false;
      }
      if (q) {
        const hay = `${emp.matricule} ${emp.nom} ${emp.prenom} ${emp.equipe} ${emp.segment}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    employees,
    siteFilter,
    teamFilter,
    segmentFilter,
    workstationFilter,
    statusFilter,
    dueStatusFilter,
    searchQuery,
    evaluatedByEmployeeId
  ]);

  // KPIs de synthèse sur le périmètre filtré par site
  const kpis = useMemo(() => {
    const scoped = employees.filter((e) => siteFilter === 'ALL' || e.siteId === siteFilter);
    const active = scoped.filter((e) => e.statut === 'ACTIF');
    let qualifiedActive = 0;
    let soonOrLate = 0;
    let expired = 0;

    for (const emp of active) {
      const ev = evaluatedByEmployeeId.get(emp.id);
      if (!ev) continue;
      if (ev.effectiveStatus === 'ACTIVE') qualifiedActive += 1;
      if (ev.dueInfo.status === 'BIENTOT_DUE' || ev.dueInfo.status === 'EN_RETARD') {
        soonOrLate += 1;
      }
      if (ev.dueInfo.status === 'EXPIREE') {
        expired += 1;
      }
    }

    return {
      totalActive: active.length,
      totalScoped: scoped.length,
      qualifiedActive,
      soonOrLate,
      expired
    };
  }, [employees, siteFilter, evaluatedByEmployeeId]);

  const selectedEmployee = useMemo(
    () => employees.find((e) => e.id === selectedEmployeeId) || null,
    [employees, selectedEmployeeId]
  );

  const activeCompetencies = useMemo(
    () => competencyDefinitions.filter((c) => c.statut === 'ACTIF'),
    [competencyDefinitions]
  );

  const canCreateEmployee = [
    'ADMIN',
    'ADMINISTRATION',
    'REFERENT_LEARNING',
    'RESPONSABLE_PRODUCTION'
  ].includes(currentUser.role);

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      await repositoryInstance.createEmployee(
        {
          matricule: newMatricule.trim(),
          identifiantNationalMasque: newIdMasque.trim() || undefined,
          nom: newNom.trim(),
          prenom: newPrenom.trim(),
          siteId: newSiteId,
          equipe: newEquipe.trim(),
          segment: newSegment.trim(),
          ligne: newLigne.trim() || undefined,
          postePrincipalId: newPosteId,
          statut: newStatut,
          dateEntree: newDateEntree,
          dateDebutPoste: newDateEntree,
          sourceDonnee: 'MANUEL',
          estDonneeDemonstration: false
        },
        currentUser
      );
      setIsCreateModalOpen(false);
      setNewMatricule('');
      setNewIdMasque('');
      setNewNom('');
      setNewPrenom('');
      setNewLigne('');
      await handleDataChanged();
    } catch (err: unknown) {
      setCreateError(err instanceof Error ? err.message : String(err));
    } finally {
      setCreating(false);
    }
  };

  const renderDueBadge = (status: DueDateStatus, dateEcheance?: string) => {
    const label = getDueDateStatusLabel(status, lang);
    if (status === 'EXPIREE') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-800 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded">
          <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
          <span className="tabular-nums">{dateEcheance || '—'}</span>
          <span>· {label}</span>
        </span>
      );
    }
    if (status === 'EN_RETARD') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-900 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
          <span className="tabular-nums">{dateEcheance || '—'}</span>
          <span>· {label}</span>
        </span>
      );
    }
    if (status === 'BIENTOT_DUE') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
          <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span className="tabular-nums">{dateEcheance || '—'}</span>
          <span>· {label}</span>
        </span>
      );
    }
    if (status === 'A_VENIR') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span className="tabular-nums">{dateEcheance || '—'}</span>
          <span>· {label}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
        <span>{label}</span>
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* En-tête de module */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
              {L(
                lang,
                'Employés en poste — Matrice de compétences & Réévaluations',
                'Active Employees — Competency Matrix & Re-evaluations',
                'الموظفون في المنصب — مصفوفة الكفاءات وإعادة التقييم'
              )}
            </h1>
            <span className="text-[11px] font-semibold text-blue-900 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">
              {L(lang, 'Cycles 3 / 6 / 12 mois', '3 / 6 / 12-month cycles', 'دورات 3 / 6 / 12 شهراً')}
            </span>
          </div>
          <p className="text-xs text-slate-600">
            {L(
              lang,
              'Domaine distinct des nouvelles recrues (identité minimale sans données personnelles sensibles). Évaluations versionnées et qualifications par poste contrôlées.',
              'Domain separate from new recruits (minimal identity without sensitive personal data). Versioned assessments and controlled workstation qualifications.',
              'مجال منفصل عن المستفيدين الجدد (هوية مختصرة دون بيانات شخصية حساسة). تقييمات مؤرخة وتأهيل مضبوط لكل مركز عمل.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Date de référence déterministe */}
          <label className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 min-h-[44px] text-xs text-slate-700">
            <Calendar className="w-4 h-4 text-slate-500 shrink-0" />
            <span className="font-semibold whitespace-nowrap">
              {L(lang, 'Date de réf. :', 'Ref. date:', 'تاريخ المرجع:')}
            </span>
            <input
              type="date"
              value={referenceDateYmd}
              onChange={(e) => {
                if (e.target.value) setReferenceDateYmd(e.target.value);
              }}
              aria-label={L(lang, 'Date de référence pour le calcul des échéances', 'Reference date for due-date calculation', 'تاريخ المرجع لحساب الآجال')}
              className="bg-transparent font-mono font-semibold text-slate-900 outline-hidden"
            />
          </label>

          {canCreateEmployee && (
            <button
              type="button"
              onClick={() => {
                setCreateError(null);
                setIsCreateModalOpen(true);
              }}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>{L(lang, 'Nouvel employé', 'New Employee', 'موظف جديد')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Bandeaux de gouvernance & transparence Phase 5 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5 text-xs text-amber-950 flex items-start gap-2">
          <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <span>
            {PROVISIONAL_PERIODICITY_NOTICE[lang]}{' '}
            <strong className="font-mono tabular-nums">
              ({L(lang, 'Défaut global', 'Global default', 'الافتراضي العام')}: {globalPeriodicityMonths}{' '}
              {L(lang, 'mois', 'mo.', 'أشهر')} ·{' '}
              {L(lang, 'Seuil bientôt due', 'Soon threshold', 'عتبة القرب')}: {soonThresholdDays}j)
            </strong>
          </span>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 text-xs text-slate-700 flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
          <span>{PHASE6_ALERTS_DEFERRED_NOTICE[lang]}</span>
        </div>
      </div>

      {errorBanner && (
        <div role="alert" className="bg-rose-50 border border-rose-200 text-rose-900 rounded-lg px-4 py-3 text-xs font-medium">
          {errorBanner}
        </div>
      )}

      {/* 4 Cartes KPI plates avec chiffres alignés */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            {L(lang, 'Employés actifs', 'Active Employees', 'الموظفون النشطون')}
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">{kpis.totalActive}</span>
            <span className="text-[11px] text-slate-500 tabular-nums">
              / {kpis.totalScoped} {L(lang, 'total', 'total', 'إجمالي')}
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            {L(lang, 'Qualifiés actifs (poste)', 'Active Qualified (Station)', 'مؤهلون نشطون (المركز)')}
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-emerald-700 tabular-nums">{kpis.qualifiedActive}</span>
            <span className="text-[11px] text-emerald-700 font-semibold tabular-nums">
              {kpis.totalActive > 0 ? Math.round((kpis.qualifiedActive / kpis.totalActive) * 100) : 0}%
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            {L(lang, 'Bientôt dues / En retard', 'Due Soon / Overdue', 'قريبة الأجل / متأخرة')}
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-amber-700 tabular-nums">{kpis.soonOrLate}</span>
            <span className="text-[11px] text-slate-500">
              {L(lang, 'À planifier', 'To schedule', 'للتخطيط')}
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            {L(lang, 'Qualifications expirées', 'Expired Qualifications', 'تأهيلات منتهية الصلاحية')}
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-rose-700 tabular-nums">{kpis.expired}</span>
            <span className="text-[11px] text-rose-700 font-medium">
              {L(lang, 'Non actives', 'Inactive', 'غير نشطة')}
            </span>
          </div>
        </div>
      </div>

      {/* Barre d'onglets */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="border-b border-slate-200 px-3 pt-2 flex flex-wrap gap-1 bg-slate-50/70">
          {(
            [
              {
                id: 'list' as ModuleTab,
                icon: Users,
                label: L(lang, 'Liste des employés', 'Employee List', 'قائمة الموظفين'),
                count: filteredEmployees.length
              },
              {
                id: 'matrix' as ModuleTab,
                icon: Grid3X3,
                label: L(lang, 'Matrice de compétences', 'Competency Matrix', 'مصفوفة الكفاءات'),
                count: activeCompetencies.length
              },
              {
                id: 'workstations' as ModuleTab,
                icon: Wrench,
                label: L(lang, 'Vue par poste & Périodicité', 'Workstation View & Cycles', 'عرض حسب المركز والدورات'),
                count: workstations.length
              },
              {
                id: 'import' as ModuleTab,
                icon: FileSpreadsheet,
                label: L(lang, 'Import CSV (démo)', 'CSV Import (demo)', 'استيراد CSV (تجريبي)'),
                count: importBatches.length
              }
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[44px] px-3.5 py-2 text-xs font-bold rounded-t-lg border-b-2 flex items-center gap-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-blue-700 text-blue-800 bg-white'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
                <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 tabular-nums">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Filtres partagés (Liste et Matrice) */}
        {(activeTab === 'list' || activeTab === 'matrix') && (
          <div className="p-3.5 border-b border-slate-200 bg-slate-50/40 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2.5">
            <div className="relative xl:col-span-2">
              <Search className="w-4 h-4 text-slate-400 absolute ltr:left-3 rtl:right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={L(
                  lang,
                  'Rechercher matricule, nom, prénom...',
                  'Search ID, last or first name...',
                  'بحث بالرقم المهني أو الاسم...'
                )}
                className="w-full min-h-[44px] ltr:pl-9 ltr:pr-3 rtl:pr-9 rtl:pl-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:border-blue-600 outline-hidden"
              />
            </div>

            <select
              value={siteFilter}
              onChange={(e) => setSiteFilter(e.target.value)}
              aria-label={L(lang, 'Filtrer par site', 'Filter by site', 'تصفية حسب الموقع')}
              className="min-h-[44px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
            >
              <option value="ALL">{L(lang, 'Tous les sites', 'All sites', 'جميع المواقع')}</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {getSiteDisplayName(s.nom, lang)}
                </option>
              ))}
            </select>

            <select
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value)}
              aria-label={L(lang, 'Filtrer par équipe', 'Filter by team', 'تصفية حسب الفريق')}
              className="min-h-[44px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
            >
              <option value="ALL">{L(lang, 'Toutes équipes', 'All teams', 'كل الفرق')}</option>
              {teamOptions.map((tm) => (
                <option key={tm} value={tm}>
                  {tm}
                </option>
              ))}
            </select>

            <select
              value={segmentFilter}
              onChange={(e) => setSegmentFilter(e.target.value)}
              aria-label={L(lang, 'Filtrer par segment', 'Filter by segment', 'تصفية حسب القسم')}
              className="min-h-[44px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
            >
              <option value="ALL">{L(lang, 'Tous segments', 'All segments', 'كل الأقسام')}</option>
              {segmentOptions.map((seg) => (
                <option key={seg} value={seg}>
                  {seg}
                </option>
              ))}
            </select>

            <select
              value={workstationFilter}
              onChange={(e) => setWorkstationFilter(e.target.value)}
              aria-label={L(lang, 'Filtrer par poste', 'Filter by workstation', 'تصفية حسب المركز')}
              className="min-h-[44px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
            >
              <option value="ALL">{L(lang, 'Tous postes', 'All workstations', 'كل المراكز')}</option>
              {workstations.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.code} — {lang === 'ar' ? w.intituleAr : w.intituleFr}
                </option>
              ))}
            </select>

            <div className="flex gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as EmployeeStatus | 'ALL')}
                aria-label={L(lang, 'Statut employé', 'Employee status', 'حالة الموظف')}
                className="w-1/2 min-h-[44px] px-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
              >
                <option value="ALL">{L(lang, 'Statut', 'Status', 'الحالة')}</option>
                <option value="ACTIF">{getEmployeeStatusLabel('ACTIF', lang)}</option>
                <option value="INACTIF">{getEmployeeStatusLabel('INACTIF', lang)}</option>
                <option value="SORTI">{getEmployeeStatusLabel('SORTI', lang)}</option>
              </select>

              <select
                value={dueStatusFilter}
                onChange={(e) => setDueStatusFilter(e.target.value as DueDateStatus | 'ALL')}
                aria-label={L(lang, 'Statut échéance', 'Due status', 'حالة الأجل')}
                className="w-1/2 min-h-[44px] px-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
              >
                <option value="ALL">{L(lang, 'Échéance', 'Due', 'الأجل')}</option>
                <option value="A_VENIR">{getDueDateStatusLabel('A_VENIR', lang)}</option>
                <option value="BIENTOT_DUE">{getDueDateStatusLabel('BIENTOT_DUE', lang)}</option>
                <option value="EN_RETARD">{getDueDateStatusLabel('EN_RETARD', lang)}</option>
                <option value="EXPIREE">{getDueDateStatusLabel('EXPIREE', lang)}</option>
                <option value="NON_PLANIFIEE">{getDueDateStatusLabel('NON_PLANIFIEE', lang)}</option>
              </select>
            </div>
          </div>
        )}

        {/* CONTENU ONGLET 1 : LISTE DES EMPLOYÉS */}
        {activeTab === 'list' && (
          <div className="overflow-x-auto">
            {loading ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {L(lang, 'Chargement des employés en poste...', 'Loading active employees...', 'جاري تحميل بيانات الموظفين...')}
              </div>
            ) : filteredEmployees.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-700">
                  {L(lang, 'Aucun employé ne correspond aux filtres actifs.', 'No employees match the active filters.', 'لا يوجد موظفون مطابقون لمعايير التصفية.')}
                </p>
                <p className="text-xs text-slate-500">
                  {L(
                    lang,
                    'Ajustez les filtres, créez un employé ou utilisez l’onglet Import CSV de démonstration.',
                    'Adjust filters, create an employee, or use the Demo CSV Import tab.',
                    'قم بتعديل التصفية أو إضافة موظف أو استخدام تبويب استيراد CSV التجريبي.'
                  )}
                </p>
              </div>
            ) : (
              <table className="w-full text-left rtl:text-right border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">{L(lang, 'Matricule', 'Employee ID', 'الرقم المهني')}</th>
                    <th className="py-3 px-4">{L(lang, 'Employé', 'Employee', 'الموظف')}</th>
                    <th className="py-3 px-4">{L(lang, 'Site / Équipe / Segment', 'Site / Team / Segment', 'الموقع / الفريق / القسم')}</th>
                    <th className="py-3 px-4">{L(lang, 'Poste principal', 'Primary Station', 'المركز الرئيسي')}</th>
                    <th className="py-3 px-4">{L(lang, 'Statut employé', 'Status', 'الحالة')}</th>
                    <th className="py-3 px-4">{L(lang, 'Qualification poste', 'Station Qualification', 'تأهيل المركز')}</th>
                    <th className="py-3 px-4">{L(lang, 'Échéance réévaluation', 'Re-evaluation Due', 'موعد إعادة التقييم')}</th>
                    <th className="py-3 px-4 text-right rtl:text-left">{L(lang, 'Fiche', 'Record', 'الملف')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredEmployees.map((emp) => {
                    const site = sites.find((s) => s.id === emp.siteId);
                    const ws = workstations.find((w) => w.id === emp.postePrincipalId);
                    const ev = evaluatedByEmployeeId.get(emp.id);

                    return (
                      <tr
                        key={emp.id}
                        onClick={() => {
                          setSelectedCompetencyId(undefined);
                          setSelectedEmployeeId(emp.id);
                        }}
                        className="hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                          {emp.matricule}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">
                            {emp.nom} {emp.prenom}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                            {emp.estDonneeDemonstration && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                                {L(lang, 'Démo', 'Demo', 'تجريبي')}
                              </span>
                            )}
                            {emp.recrueOrigineId && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
                                {L(lang, 'Issu recrue', 'From recruit', 'من مستفيد')}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          <div className="font-medium">
                            {site ? getSiteDisplayName(site.nom, lang) : emp.siteId}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {emp.equipe} · {emp.segment}
                            {emp.ligne ? ` · ${emp.ligne}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-800">
                            {ws ? `${ws.code} — ${lang === 'ar' ? ws.intituleAr : ws.intituleFr}` : emp.postePrincipalId}
                          </div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            {L(lang, 'Depuis le', 'Since', 'منذ')} {emp.dateDebutPoste}
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${
                              emp.statut === 'ACTIF'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : emp.statut === 'SORTI'
                                ? 'bg-slate-100 text-slate-600 border-slate-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {getEmployeeStatusLabel(emp.statut, lang)}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {ev ? (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold border ${
                                ev.effectiveStatus === 'ACTIVE'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : ev.effectiveStatus === 'EXPIREE' ||
                                    ev.effectiveStatus === 'SUSPENDUE' ||
                                    ev.effectiveStatus === 'RETIREE'
                                  ? 'bg-rose-50 text-rose-800 border-rose-200'
                                  : ev.effectiveStatus === 'EN_ATTENTE_VALIDATION'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              {ev.effectiveStatus === 'ACTIVE' ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              ) : ev.effectiveStatus === 'EXPIREE' ||
                                ev.effectiveStatus === 'SUSPENDUE' ||
                                ev.effectiveStatus === 'RETIREE' ? (
                                <XCircle className="w-3.5 h-3.5 text-rose-600" />
                              ) : (
                                <Clock className="w-3.5 h-3.5 text-amber-600" />
                              )}
                              <span>{getEmployeeQualificationStatusLabel(ev.effectiveStatus, lang)}</span>
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {ev ? (
                            <div className="space-y-0.5">
                              {renderDueBadge(ev.dueInfo.status, ev.dueInfo.dueDate)}
                              <div className="text-[10px] text-slate-500 tabular-nums">
                                {L(lang, 'Cycle', 'Cycle', 'الدورة')} {ev.dueInfo.periodicityMonths}{' '}
                                {L(lang, 'mois', 'mo.', 'أشهر')} ({ev.dueInfo.periodicitySource})
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right rtl:text-left whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedCompetencyId(undefined);
                              setSelectedEmployeeId(emp.id);
                            }}
                            className="min-h-[36px] px-3 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                          >
                            <span>{L(lang, 'Détail', 'Details', 'التفاصيل')}</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* CONTENU ONGLET 2 : MATRICE DE COMPÉTENCES */}
        {activeTab === 'matrix' && (
          <div className="space-y-3 p-4">
            {/* Légende explicite distinguant NON_EVALUE de 0 % */}
            <div className="flex flex-wrap items-center gap-2 text-[11px] bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
              <span className="font-bold text-slate-700 mr-1">
                {L(lang, 'Légende matrice :', 'Matrix legend:', 'مفتاح المصفوفة:')}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-dashed border-slate-300 font-semibold">
                <span>—</span>
                <span>{L(lang, 'NON_EVALUE (aucune évaluation)', 'NOT_EVALUATED (no record)', 'غير مقيّم')}</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200 font-bold">
                <span>0 %</span>
                <span>{L(lang, '(évalué à 0 %)', '(assessed at 0%)', '(مقيّم بـ 0%)')}</span>
              </span>
              <span className="px-2 py-0.5 rounded bg-orange-50 text-orange-800 border border-orange-200 font-bold">25 %</span>
              <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-bold">50 %</span>
              <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 font-bold">75 %</span>
              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">100 %</span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-100 text-rose-900 border border-rose-300 font-bold">
                <XCircle className="w-3 h-3" />
                <span>{L(lang, 'Expirée', 'Expired', 'منتهية')}</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 font-semibold">
                <AlertTriangle className="w-3 h-3" />
                <span>{L(lang, 'Co-val. Qualité en attente', 'Quality co-val. pending', 'بانتظار مصادقة الجودة')}</span>
              </span>
            </div>

            {filteredEmployees.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 border border-slate-200 rounded-lg">
                {L(lang, 'Aucun employé à afficher dans la matrice.', 'No employees to display in the matrix.', 'لا يوجد موظفون للعرض في المصفوفة.')}
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left rtl:text-right border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600">
                      <th className="py-3 px-3 sticky ltr:left-0 rtl:right-0 bg-slate-50 z-10 border-r border-slate-200 min-w-[210px]">
                        {L(lang, 'Employé & Poste', 'Employee & Station', 'الموظف والمركز')}
                      </th>
                      {activeCompetencies.map((comp) => (
                        <th key={comp.id} className="py-2.5 px-2.5 text-center min-w-[125px] border-r border-slate-100 last:border-r-0">
                          <div className="font-mono text-[10px] text-slate-500">{comp.code}</div>
                          <div className="text-[11px] font-bold text-slate-800 leading-tight mt-0.5">
                            {comp.libelle[lang]}
                          </div>
                          <div className="text-[10px] font-normal text-slate-400">v{comp.version}</div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredEmployees.map((emp) => {
                      const ws = workstations.find((w) => w.id === emp.postePrincipalId);
                      const reqCompIds = new Set(
                        (ws?.competencesRequisesEmployes || []).map((r) => r.competencyId)
                      );
                      const empAsms = assessments.filter((a) => a.employeeId === emp.id);

                      return (
                        <tr key={emp.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 sticky ltr:left-0 rtl:right-0 bg-white z-10 border-r border-slate-200">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCompetencyId(undefined);
                                setSelectedEmployeeId(emp.id);
                              }}
                              className="text-left rtl:text-right cursor-pointer group"
                            >
                              <div className="font-semibold text-slate-900 group-hover:text-blue-700">
                                {emp.nom} {emp.prenom}
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono">
                                {emp.matricule} · {ws?.code || emp.postePrincipalId}
                              </div>
                            </button>
                          </td>

                          {activeCompetencies.map((comp) => {
                            const latest = getLatestClosedAssessment(empAsms, emp.id, comp.id);
                            const isRequiredOnStation = reqCompIds.has(comp.id);

                            if (!latest || latest.niveau === 'NON_EVALUE') {
                              return (
                                <td
                                  key={comp.id}
                                  className="p-1.5 text-center border-r border-slate-100 last:border-r-0"
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedCompetencyId(comp.id);
                                      setSelectedEmployeeId(emp.id);
                                    }}
                                    title={L(
                                      lang,
                                      'NON_EVALUE — Cliquer pour saisir une évaluation',
                                      'NOT_EVALUATED — Click to record an assessment',
                                      'غير مقيّم — انقر لإضافة تقييم'
                                    )}
                                    className={`w-full min-h-[48px] rounded-md border border-dashed flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                                      isRequiredOnStation
                                        ? 'border-amber-300 bg-amber-50/40 text-amber-800 hover:bg-amber-50'
                                        : 'border-slate-200 bg-slate-50/60 text-slate-500 hover:bg-slate-100'
                                    }`}
                                  >
                                    <span className="font-mono font-bold text-xs">—</span>
                                    <span className="text-[10px]">
                                      {L(lang, 'Non évalué', 'Not eval.', 'غير مقيّم')}
                                    </span>
                                  </button>
                                </td>
                              );
                            }

                            const dueEval = evaluateDueDateStatus({
                              dueDateYmd: latest.dateExpiration,
                              expirationDateYmd: latest.dateExpiration,
                              referenceDateYmd,
                              soonThresholdDays
                            });
                            const isExpired = dueEval.status === 'EXPIREE';
                            const isQualityPending =
                              latest.coValidationQualiteRequise &&
                              latest.coValidationQualite?.statut !== 'CO_VALIDEE';
                            const isVersionMismatch = latest.competencyVersion !== comp.version;

                            let cellTone = 'bg-emerald-50 text-emerald-900 border-emerald-200';
                            if (isExpired) {
                              cellTone = 'bg-rose-100 text-rose-900 border-rose-300';
                            } else if (latest.niveau === 0) {
                              cellTone = 'bg-rose-50 text-rose-800 border-rose-200';
                            } else if (latest.niveau === 25) {
                              cellTone = 'bg-orange-50 text-orange-800 border-orange-200';
                            } else if (latest.niveau === 50) {
                              cellTone = 'bg-amber-50 text-amber-900 border-amber-200';
                            } else if (latest.niveau === 75) {
                              cellTone = 'bg-blue-50 text-blue-900 border-blue-200';
                            }

                            return (
                              <td
                                key={comp.id}
                                className="p-1.5 text-center border-r border-slate-100 last:border-r-0"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedCompetencyId(comp.id);
                                    setSelectedEmployeeId(emp.id);
                                  }}
                                  className={`w-full min-h-[48px] px-1.5 py-1 rounded-md border flex flex-col items-center justify-center gap-0.5 transition-colors hover:brightness-95 cursor-pointer ${cellTone}`}
                                >
                                  <div className="font-mono font-bold text-xs tabular-nums flex items-center gap-1">
                                    <span>{latest.niveau} %</span>
                                    <span className="text-[10px] font-normal opacity-75">v{latest.versionEvaluation}</span>
                                  </div>
                                  <div className="text-[10px] leading-tight flex items-center gap-1">
                                    {isExpired ? (
                                      <span className="font-bold">
                                        {L(lang, 'Expirée', 'Expired', 'منتهية')}
                                      </span>
                                    ) : isQualityPending ? (
                                      <span className="font-semibold text-amber-900">
                                        {L(lang, 'Qualité ?', 'Quality?', 'الجودة؟')}
                                      </span>
                                    ) : isVersionMismatch ? (
                                      <span className="font-semibold text-rose-800">
                                        {L(lang, 'Grille ≠', 'Rubric ≠', 'شبكة ≠')}
                                      </span>
                                    ) : (
                                      <span className="tabular-nums opacity-80">
                                        {latest.dateExpiration || latest.dateEvaluation}
                                      </span>
                                    )}
                                  </div>
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* CONTENU ONGLET 3 : VUE PAR POSTE */}
        {activeTab === 'workstations' && (
          <div className="p-4">
            <WorkstationCompetencyTab
              workstations={workstations}
              employees={employees.filter((e) => siteFilter === 'ALL' || e.siteId === siteFilter)}
              competencyDefinitions={competencyDefinitions}
              assessments={assessments}
              qualifications={qualifications}
              referenceDateYmd={referenceDateYmd}
              globalPeriodicityMonths={globalPeriodicityMonths}
              soonThresholdDays={soonThresholdDays}
              currentUser={currentUser}
              lang={lang}
              onSelectEmployee={(emp) => {
                setSelectedCompetencyId(undefined);
                setSelectedEmployeeId(emp.id);
              }}
              onDataChanged={handleDataChanged}
            />
          </div>
        )}

        {/* CONTENU ONGLET 4 : IMPORT CSV DE DÉMONSTRATION */}
        {activeTab === 'import' && (
          <div className="p-4">
            <EmployeeCsvImportTab
              sites={sites}
              workstations={workstations}
              employees={employees}
              importBatches={importBatches}
              currentUser={currentUser}
              lang={lang}
              onImportCompleted={handleDataChanged}
            />
          </div>
        )}
      </div>

      {/* Modal Création Employé (Identité minimale) */}
      {isCreateModalOpen && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-xl border border-slate-200 max-w-xl w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {L(lang, 'Créer un employé en poste', 'Create Active Employee', 'إضافة موظف في المنصب')}
                </h2>
                <p className="text-xs text-slate-500">
                  {L(
                    lang,
                    'Identité minimale uniquement (aucun téléphone, adresse, date de naissance, CIN complet ou document personnel).',
                    'Minimal identity only (no phone, address, birth date, full national ID, or personal documents).',
                    'هوية مختصرة فقط (دون هاتف أو عنوان أو تاريخ ميلاد أو بطاقة كاملة أو وثائق شخصية).'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label={L(lang, 'Fermer', 'Close', 'إغلاق')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateEmployee} className="p-5 space-y-4">
              {createError && (
                <div role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 text-xs font-medium">
                  {createError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {L(lang, 'Matricule *', 'Employee ID *', 'الرقم المهني *')}
                  </label>
                  <input
                    type="text"
                    required
                    value={newMatricule}
                    onChange={(e) => setNewMatricule(e.target.value)}
                    placeholder="EMP-BSK-2040"
                    className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {L(lang, 'Identifiant national masqué (optionnel)', 'Masked National ID (optional)', 'معرف وطني مقنّع (اختياري)')}
                  </label>
                  <input
                    type="text"
                    value={newIdMasque}
                    onChange={(e) => setNewIdMasque(e.target.value)}
                    placeholder="BK****42"
                    className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {L(lang, 'Nom *', 'Last Name *', 'النسب *')}
                  </label>
                  <input
                    type="text"
                    required
                    value={newNom}
                    onChange={(e) => setNewNom(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {L(lang, 'Prénom *', 'First Name *', 'الاسم الشخصي *')}
                  </label>
                  <input
                    type="text"
                    required
                    value={newPrenom}
                    onChange={(e) => setNewPrenom(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {L(lang, 'Site *', 'Site *', 'الموقع *')}
                  </label>
                  <select
                    value={newSiteId}
                    onChange={(e) => setNewSiteId(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-xs bg-white"
                  >
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {getSiteDisplayName(s.nom, lang)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {L(lang, 'Équipe *', 'Team *', 'الفريق *')}
                  </label>
                  <input
                    type="text"
                    required
                    value={newEquipe}
                    onChange={(e) => setNewEquipe(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {L(lang, 'Segment *', 'Segment *', 'القسم *')}
                  </label>
                  <input
                    type="text"
                    required
                    value={newSegment}
                    onChange={(e) => setNewSegment(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {L(lang, 'Ligne (optionnelle)', 'Line (optional)', 'الخط (اختياري)')}
                  </label>
                  <input
                    type="text"
                    value={newLigne}
                    onChange={(e) => setNewLigne(e.target.value)}
                    placeholder="Ligne 2"
                    className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {L(lang, 'Poste principal *', 'Primary Workstation *', 'المركز الرئيسي *')}
                  </label>
                  <select
                    value={newPosteId}
                    onChange={(e) => setNewPosteId(e.target.value)}
                    required
                    className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-xs bg-white"
                  >
                    {workstations.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.code} — {lang === 'ar' ? w.intituleAr : w.intituleFr}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {L(lang, 'Statut & Date entrée *', 'Status & Start Date *', 'الحالة وتاريخ الدخول *')}
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={newStatut}
                      onChange={(e) => setNewStatut(e.target.value as EmployeeStatus)}
                      className="w-1/2 min-h-[44px] px-2 rounded-lg border border-slate-300 text-xs bg-white"
                    >
                      <option value="ACTIF">{getEmployeeStatusLabel('ACTIF', lang)}</option>
                      <option value="INACTIF">{getEmployeeStatusLabel('INACTIF', lang)}</option>
                      <option value="SORTI">{getEmployeeStatusLabel('SORTI', lang)}</option>
                    </select>
                    <input
                      type="date"
                      required
                      value={newDateEntree}
                      onChange={(e) => setNewDateEntree(e.target.value)}
                      className="w-1/2 min-h-[44px] px-2 rounded-lg border border-slate-300 text-xs font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  {L(lang, 'Annuler', 'Cancel', 'إلغاء')}
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="min-h-[44px] px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                >
                  {creating
                    ? L(lang, 'Création...', 'Creating...', 'جاري الحفظ...')
                    : L(lang, 'Créer l’employé', 'Create Employee', 'حفظ الموظف')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Fiche Employé */}
      <EmployeeDetailModal
        isOpen={Boolean(selectedEmployee)}
        employee={selectedEmployee}
        initialCompetencyId={selectedCompetencyId}
        sites={sites}
        workstations={workstations}
        competencyDefinitions={competencyDefinitions}
        assessments={assessments}
        qualifications={qualifications}
        assignments={assignments}
        referenceDateYmd={referenceDateYmd}
        globalPeriodicityMonths={globalPeriodicityMonths}
        soonThresholdDays={soonThresholdDays}
        currentUser={currentUser}
        lang={lang}
        onClose={() => {
          setSelectedEmployeeId(null);
          setSelectedCompetencyId(undefined);
        }}
        onDataChanged={handleDataChanged}
      />
    </div>
  );
};
