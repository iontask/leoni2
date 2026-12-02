/**
 * LEONI QualiTrack - Phase 6 : Centre d'Alertes Internes avant Échéance
 *
 * GARANTIES STRICTES :
 * - Alertes internes de démonstration uniquement : AUCUN e-mail envoyé, AUCUN appel réseau.
 * - Couvre les nouvelles recrues qualifiées production (requalification J+90 fiable)
 *   et les employés en poste (qualifications par poste 3/6/12 mois & compétences).
 * - Aucun raccourci « Marquer comme réévalué » : les évaluations se font dans les modules sources.
 * - Identité minimale uniquement (jamais de CIN complet, téléphone ou date de naissance).
 * - Multilingue FR / EN / AR (RTL natif) et tactile tablette (min-h-[44px]).
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Bell,
  BellOff,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Filter,
  History,
  Info,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  ShieldAlert,
  UserCheck,
  X,
  XCircle
} from 'lucide-react';
import { Language, Site, UserProfile, UserRole, Workstation } from '../../types';
import {
  ALERTS_DEMO_NOTICE,
  ALERT_ACKNOWLEDGMENT_NOTICE,
  ALERT_ROLE_VISIBILITY_SIMULATION_NOTICE,
  ALERT_RULES_PROVISIONAL_NOTICE,
  AlertDataAnomaly,
  AlertFilterCriteria,
  AlertRule,
  AlertSeverity,
  AlertStatus,
  AlertSyncExecutionResult,
  AlertTargetType,
  AlertVisibilityScope,
  CompetencyAlert,
  getAlertSeverityLabel,
  getAlertStatusLabel,
  getAlertTargetTypeLabel
} from '../../types/alerts';
import {
  computeAlertsKpis,
  exportAlertsToCsv,
  filterCompetencyAlerts
} from '../../engine/competencyAlertsEngine';
import { repositoryInstance } from '../../repositories/storageRepository';
import { L, getRoleLabel, getSiteDisplayName } from '../../i18n/translations';

interface AlertsModuleProps {
  currentSiteId: string;
  sites: Site[];
  currentUser: UserProfile;
  lang: Language;
  onOpenEmployeeDossier: (employeeId: string) => void;
  onOpenRecruitDossier: (recruitId: string) => void;
  onRefreshParent: () => Promise<void>;
}

type AlertsTab = 'center' | 'anomalies' | 'rules';

type ActionModalMode = 'acknowledge' | 'reopen' | 'resolve' | 'cancel';

const ALL_CONFIGURABLE_ROLES: UserRole[] = [
  'FORMATEUR_TERRAIN',
  'SHIFT_LEADER',
  'RESPONSABLE_PRODUCTION',
  'QUALITE',
  'REFERENT_LEARNING',
  'AQL',
  'ADMINISTRATION',
  'DRH_DIRECTION',
  'FORMATEUR_ECOLE',
  'ADMIN'
];

function getTodayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

function getSeverityBadgeClass(severity: AlertSeverity): string {
  switch (severity) {
    case 'OVERDUE':
      return 'bg-rose-100 text-rose-900 border-rose-300';
    case 'DUE':
      return 'bg-orange-100 text-orange-900 border-orange-300';
    case 'WARNING':
      return 'bg-amber-100 text-amber-900 border-amber-300';
    case 'INFO':
    default:
      return 'bg-sky-100 text-sky-900 border-sky-300';
  }
}

function getStatusBadgeClass(status: AlertStatus): string {
  switch (status) {
    case 'ACTIVE':
      return 'bg-blue-50 text-blue-900 border-blue-200';
    case 'ACKNOWLEDGED':
      return 'bg-indigo-100 text-indigo-900 border-indigo-300';
    case 'RESOLVED':
      return 'bg-emerald-100 text-emerald-900 border-emerald-300';
    case 'CANCELLED':
    default:
      return 'bg-slate-100 text-slate-700 border-slate-300';
  }
}

export const AlertsModule: React.FC<AlertsModuleProps> = ({
  currentSiteId,
  sites,
  currentUser,
  lang,
  onOpenEmployeeDossier,
  onOpenRecruitDossier,
  onRefreshParent
}) => {
  const [activeTab, setActiveTab] = useState<AlertsTab>('center');
  const [referenceDateYmd, setReferenceDateYmd] = useState<string>(getTodayYmd);
  const [loading, setLoading] = useState<boolean>(true);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [syncSummary, setSyncSummary] = useState<AlertSyncExecutionResult | null>(null);

  // Données chargées
  const [alerts, setAlerts] = useState<CompetencyAlert[]>([]);
  const [anomalies, setAnomalies] = useState<AlertDataAnomaly[]>([]);
  const [rules, setRules] = useState<AlertRule[]>([]);
  const [workstations, setWorkstations] = useState<Workstation[]>([]);

  // Filtres du centre d'alertes
  const [siteFilter, setSiteFilter] = useState<string>(currentSiteId || 'ALL');
  const [populationFilter, setPopulationFilter] = useState<'ALL' | 'RECRUE' | 'EMPLOYE'>('ALL');
  const [teamFilter, setTeamFilter] = useState<string>('ALL');
  const [segmentFilter, setSegmentFilter] = useState<string>('ALL');
  const [workstationFilter, setWorkstationFilter] = useState<string>('ALL');
  const [targetTypeFilter, setTargetTypeFilter] = useState<'ALL' | AlertTargetType>('ALL');
  const [severityFilter, setSeverityFilter] = useState<'ALL' | AlertSeverity>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OPEN' | AlertStatus>('OPEN');
  const [recipientRoleFilter, setRecipientRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [periodFilter, setPeriodFilter] = useState<
    'ALL' | 'OVERDUE' | 'TODAY' | 'NEXT_7_DAYS' | 'NEXT_15_DAYS' | 'NEXT_30_DAYS'
  >('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [restrictToMyRole, setRestrictToMyRole] = useState<boolean>(false);

  // Modales (Action & Historique)
  const [historyAlert, setHistoryAlert] = useState<CompetencyAlert | null>(null);
  const [actionModal, setActionModal] = useState<{
    mode: ActionModalMode;
    alert: CompetencyAlert;
  } | null>(null);
  const [actionReason, setActionReason] = useState<string>('');
  const [actionComment, setActionComment] = useState<string>('');
  const [actionSubmitting, setActionSubmitting] = useState<boolean>(false);

  // Édition des règles provisoires
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [editOffsetsText, setEditOffsetsText] = useState<string>('30, 15, 7');
  const [editOverdueDays, setEditOverdueDays] = useState<number>(1);
  const [editScope, setEditScope] = useState<AlertVisibilityScope>('SITE');
  const [editRoles, setEditRoles] = useState<UserRole[]>([]);
  const [editActive, setEditActive] = useState<boolean>(true);
  const [savingRule, setSavingRule] = useState<boolean>(false);

  const canManageRules = useMemo(
    () =>
      ['ADMIN', 'ADMINISTRATION', 'REFERENT_LEARNING', 'QUALITE'].includes(currentUser.role),
    [currentUser.role]
  );

  const canCancelAlerts = useMemo(
    () =>
      ['ADMIN', 'ADMINISTRATION', 'REFERENT_LEARNING', 'QUALITE', 'RESPONSABLE_PRODUCTION'].includes(
        currentUser.role
      ),
    [currentUser.role]
  );

  const canReopenAlert = useCallback(
    (alert: CompetencyAlert) =>
      alert.status === 'ACKNOWLEDGED' &&
      (['ADMIN', 'ADMINISTRATION', 'REFERENT_LEARNING', 'QUALITE', 'RESPONSABLE_PRODUCTION', 'SHIFT_LEADER'].includes(
        currentUser.role
      ) ||
        alert.acknowledgedByMatricule === currentUser.matricule),
    [currentUser.role, currentUser.matricule]
  );

  const syncAndLoad = useCallback(
    async (refYmd: string, explicitAuthor?: UserProfile) => {
      setSyncing(true);
      setErrorBanner(null);
      try {
        const res = await repositoryInstance.synchronizeCompetencyAlerts({
          referenceDateYmd: refYmd,
          author: explicitAuthor
        });
        setSyncSummary(res);
        const [loadedAlerts, loadedRules, loadedWs] = await Promise.all([
          repositoryInstance.getCompetencyAlerts(),
          repositoryInstance.getAlertRules(),
          repositoryInstance.getAllWorkstations()
        ]);
        setAlerts(loadedAlerts);
        setAnomalies(res.anomalies);
        setRules(loadedRules);
        setWorkstations(loadedWs);
        await onRefreshParent();
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : String(err));
      } finally {
        setSyncing(false);
        setLoading(false);
      }
    },
    [onRefreshParent]
  );

  // Synchronisation initiale à l'ouverture du Centre d'Alertes et sur changement de date métier
  useEffect(() => {
    void syncAndLoad(referenceDateYmd);
  }, [referenceDateYmd, syncAndLoad]);

  // Aligne le filtre site par défaut lorsque l'utilisateur change de site global
  useEffect(() => {
    setSiteFilter(currentSiteId || 'ALL');
  }, [currentSiteId]);

  // Valeurs distinctes pour filtres Équipe / Segment
  const distinctTeams = useMemo(() => {
    const set = new Set<string>();
    alerts.forEach((a) => {
      if (a.equipe) set.add(a.equipe);
    });
    return Array.from(set).sort();
  }, [alerts]);

  const distinctSegments = useMemo(() => {
    const set = new Set<string>();
    alerts.forEach((a) => {
      if (a.segment) set.add(a.segment);
    });
    return Array.from(set).sort();
  }, [alerts]);

  const activeFilters: AlertFilterCriteria = useMemo(
    () => ({
      siteId: siteFilter,
      population: populationFilter,
      equipe: teamFilter,
      segment: segmentFilter,
      workstationId: workstationFilter,
      targetType: targetTypeFilter,
      severity: severityFilter,
      status: statusFilter,
      recipientRole: recipientRoleFilter,
      period: periodFilter,
      search: searchQuery,
      restrictToSimulatedRole: restrictToMyRole ? currentUser.role : undefined
    }),
    [
      siteFilter,
      populationFilter,
      teamFilter,
      segmentFilter,
      workstationFilter,
      targetTypeFilter,
      severityFilter,
      statusFilter,
      recipientRoleFilter,
      periodFilter,
      searchQuery,
      restrictToMyRole,
      currentUser.role
    ]
  );

  const filteredAlerts = useMemo(
    () => filterCompetencyAlerts(alerts, activeFilters),
    [alerts, activeFilters]
  );

  const scopedAlertsForKpi = useMemo(
    () =>
      filterCompetencyAlerts(alerts, {
        siteId: siteFilter,
        population: populationFilter,
        restrictToSimulatedRole: restrictToMyRole ? currentUser.role : undefined
      }),
    [alerts, siteFilter, populationFilter, restrictToMyRole, currentUser.role]
  );

  const filteredAnomalies = useMemo(() => {
    return anomalies.filter((an) => {
      if (siteFilter !== 'ALL' && an.siteId !== siteFilter) return false;
      if (populationFilter !== 'ALL' && an.population !== populationFilter) return false;
      return true;
    });
  }, [anomalies, siteFilter, populationFilter]);

  const kpis = useMemo(
    () => computeAlertsKpis(scopedAlertsForKpi, filteredAnomalies.length),
    [scopedAlertsForKpi, filteredAnomalies.length]
  );

  const handleExportCsv = () => {
    const csv = exportAlertsToCsv(filteredAlerts);
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `leoni-qualitrack-alertes-${referenceDateYmd}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const openActionModal = (mode: ActionModalMode, alert: CompetencyAlert) => {
    setErrorBanner(null);
    setActionReason('');
    setActionComment('');
    setActionModal({ mode, alert });
  };

  const handleConfirmAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionModal) return;
    setActionSubmitting(true);
    setErrorBanner(null);
    try {
      const { mode, alert } = actionModal;
      if (mode === 'acknowledge') {
        await repositoryInstance.acknowledgeCompetencyAlert(alert.id, actionComment, currentUser, {
          referenceDateYmd
        });
      } else if (mode === 'reopen') {
        await repositoryInstance.reopenCompetencyAlert(alert.id, actionComment, currentUser, {
          referenceDateYmd
        });
      } else if (mode === 'resolve') {
        await repositoryInstance.resolveCompetencyAlert(
          alert.id,
          { motif: actionReason, commentaire: actionComment },
          currentUser,
          { referenceDateYmd }
        );
      } else if (mode === 'cancel') {
        await repositoryInstance.cancelCompetencyAlert(
          alert.id,
          { motif: actionReason },
          currentUser,
          { referenceDateYmd }
        );
      }
      setActionModal(null);
      const updated = await repositoryInstance.getCompetencyAlerts();
      setAlerts(updated);
      await onRefreshParent();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    } finally {
      setActionSubmitting(false);
    }
  };

  const startEditRule = (rule: AlertRule) => {
    setEditingRuleId(rule.id);
    setEditOffsetsText(rule.offsetsDays.join(', '));
    setEditOverdueDays(rule.seuilRetardJours);
    setEditScope(rule.perimetreVisibilite);
    setEditRoles([...rule.rolesDestinataires]);
    setEditActive(rule.active);
    setErrorBanner(null);
  };

  const handleToggleRuleRole = (role: UserRole) => {
    setEditRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
    );
  };

  const handleSaveRule = async (ruleId: string) => {
    setSavingRule(true);
    setErrorBanner(null);
    try {
      const parsedOffsets = editOffsetsText
        .split(/[,;\s]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => Number(s));

      await repositoryInstance.updateAlertRule(
        ruleId,
        {
          active: editActive,
          offsetsDays: parsedOffsets,
          seuilRetardJours: editOverdueDays,
          perimetreVisibilite: editScope,
          rolesDestinataires: editRoles
        },
        currentUser,
        { referenceDateYmd }
      );
      setEditingRuleId(null);
      const [loadedAlerts, loadedRules, loadedAnomalies] = await Promise.all([
        repositoryInstance.getCompetencyAlerts(),
        repositoryInstance.getAlertRules(),
        repositoryInstance.getAlertDataAnomalies(referenceDateYmd)
      ]);
      setAlerts(loadedAlerts);
      setRules(loadedRules);
      setAnomalies(loadedAnomalies);
      await onRefreshParent();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingRule(false);
    }
  };

  const handleQuickToggleRuleActive = async (rule: AlertRule) => {
    setErrorBanner(null);
    try {
      await repositoryInstance.updateAlertRule(
        rule.id,
        { active: !rule.active },
        currentUser,
        { referenceDateYmd }
      );
      const [loadedAlerts, loadedRules] = await Promise.all([
        repositoryInstance.getCompetencyAlerts(),
        repositoryInstance.getAlertRules()
      ]);
      setAlerts(loadedAlerts);
      setRules(loadedRules);
      await onRefreshParent();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    }
  };

  const formatDaysDelta = (daysUntilDue: number): string => {
    if (daysUntilDue < 0) {
      const abs = Math.abs(daysUntilDue);
      return L(lang, `${abs} j de retard`, `${abs}d overdue`, `متأخر بـ ${abs} يوم`);
    }
    if (daysUntilDue === 0) {
      return L(lang, 'Aujourd’hui (J0)', 'Today (D0)', 'اليوم (J0)');
    }
    return L(lang, `Dans ${daysUntilDue} j`, `In ${daysUntilDue}d`, `بعد ${daysUntilDue} يوم`);
  };

  const getSiteLabel = (siteId: string): string => {
    const s = sites.find((item) => item.id === siteId);
    return s ? getSiteDisplayName(s.nom, lang) : siteId;
  };

  return (
    <div className="space-y-5">
      {/* Bandeau obligatoire : alertes internes uniquement, zéro e-mail */}
      <div
        role="status"
        className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
      >
        <div className="flex items-start gap-2.5">
          <Bell className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm space-y-0.5">
            <p className="font-bold">{ALERTS_DEMO_NOTICE[lang]}</p>
            <p className="text-xs text-amber-900/90">{ALERT_ACKNOWLEDGMENT_NOTICE[lang]}</p>
          </div>
        </div>
        <span className="text-[11px] font-mono font-bold px-2.5 py-1 rounded-md bg-amber-100 border border-amber-300 text-amber-900 shrink-0 self-start sm:self-center">
          IN-APP ONLY • ZERO EMAIL
        </span>
      </div>

      {/* En-tête du Centre d'Alertes */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
              <Bell className="w-6 h-6 text-blue-700" />
              {L(
                lang,
                'Centre d’Alertes Internes avant Échéance',
                'Internal Pre-Due Alerts Center',
                'مركز التنبيهات الداخلية قبل الاستحقاق'
              )}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              {L(
                lang,
                'Suivi des échéances de requalification J+90 (nouvelles recrues qualifiées production) et des cycles de réévaluation 3/6/12 mois (employés en poste).',
                'Tracks 90-day requalification due dates (production-qualified recruits) and 3/6/12-month reevaluation cycles (active employees).',
                'تتبع مواعيد إعادة التأهيل بعد 90 يوماً (المجندون المؤهلون) ودورات إعادة التقييم 3/6/12 شهراً (الموظفون).'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 min-h-[44px] text-xs font-semibold text-slate-700">
              <Calendar className="w-4 h-4 text-slate-500 shrink-0" />
              <span>{L(lang, 'Date métier :', 'Business date:', 'تاريخ المرجع:')}</span>
              <input
                type="date"
                value={referenceDateYmd}
                onChange={(e) => {
                  if (e.target.value) setReferenceDateYmd(e.target.value);
                }}
                className="bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-mono text-slate-900 focus:outline-hidden focus:border-blue-600"
              />
            </label>

            <button
              type="button"
              onClick={() => void syncAndLoad(referenceDateYmd, currentUser)}
              disabled={syncing}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
              <span>
                {L(lang, 'Recalculer les alertes', 'Recalculate alerts', 'إعادة حساب التنبيهات')}
              </span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredAlerts.length === 0}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 border border-slate-300 text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer transition-colors"
              title={L(
                lang,
                'Export CSV sans CIN ni donnée personnelle sensible',
                'CSV export without national ID or sensitive personal data',
                'تصدير CSV بدون رقم البطاقة الوطنية أو بيانات شخصية حساسة'
              )}
            >
              <Download className="w-4 h-4 text-slate-600" />
              <span>{L(lang, 'Exporter CSV', 'Export CSV', 'تصدير CSV')}</span>
            </button>
          </div>
        </div>

        {/* Résumé technique de la dernière synchronisation */}
        {syncSummary && (
          <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-semibold text-slate-700">
                {L(lang, 'Dernière synchronisation :', 'Last synchronization:', 'آخر مزامنة:')}{' '}
                <span className="font-mono">{syncSummary.referenceDateYmd}</span>
              </span>
              <span>
                {L(lang, 'Créées', 'Created', 'جديدة')}: <strong>{syncSummary.createdCount}</strong>
              </span>
              <span>
                {L(lang, 'Mises à jour', 'Updated', 'محدّثة')}: <strong>{syncSummary.updatedCount}</strong>
              </span>
              <span>
                {L(lang, 'Résolues auto', 'Auto-resolved', 'محلولة تلقائياً')}:{' '}
                <strong>{syncSummary.autoResolvedCount}</strong>
              </span>
              <span>
                {L(lang, 'Annulées auto', 'Auto-cancelled', 'ملغاة تلقائياً')}:{' '}
                <strong>{syncSummary.autoCancelledCount}</strong>
              </span>
            </div>
            <span className="text-[11px] text-slate-500">
              {L(
                lang,
                'Aucune qualification ou date source n’est modifiée par le moteur d’alertes.',
                'No qualification or source due date is modified by the alerts engine.',
                'لا يغيّر محرك التنبيهات أي تأهيل أو تاريخ استحقاق مصدر.'
              )}
            </span>
          </div>
        )}
      </div>

      {errorBanner && (
        <div
          role="alert"
          className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-rose-900 text-xs sm:text-sm flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertOctagon className="w-4 h-4 shrink-0" />
            <span className="font-medium">{errorBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="p-1 text-rose-700 hover:text-rose-950 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 6 Cartes KPI */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            {L(lang, 'Total actives', 'Total open', 'إجمالي النشطة')}
          </p>
          <p className="text-2xl font-black text-slate-900 mt-1 font-mono">{kpis.totalActive}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {L(lang, 'Ouvertes & acquittées', 'Active & acknowledged', 'نشطة ومطّلع عليها')}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-amber-200 p-3.5 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
            {L(lang, 'Bientôt dues', 'Soon due', 'قريبة الاستحقاق')}
          </p>
          <p className="text-2xl font-black text-amber-800 mt-1 font-mono">{kpis.soonDue}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {L(lang, 'Jalons J-30 / J-15 / J-7', 'D-30 / D-15 / D-7', 'تذكيرات 30/15/7 يوماً')}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-orange-200 p-3.5 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-orange-700">
            {L(lang, 'Dues aujourd’hui', 'Due today', 'مستحقة اليوم')}
          </p>
          <p className="text-2xl font-black text-orange-800 mt-1 font-mono">{kpis.dueToday}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {L(lang, 'Échéance J0', 'D0 deadline', 'تاريخ الاستحقاق J0')}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-rose-200 p-3.5 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
            {L(lang, 'En retard', 'Overdue', 'متأخرة')}
          </p>
          <p className="text-2xl font-black text-rose-800 mt-1 font-mono">{kpis.overdue}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {L(lang, 'Échéance dépassée', 'Past due date', 'تجاوزت الموعد')}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-indigo-200 p-3.5 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
            {L(lang, 'Acquittées', 'Acknowledged', 'تم الاطلاع')}
          </p>
          <p className="text-2xl font-black text-indigo-800 mt-1 font-mono">
            {kpis.acknowledgedUnresolved}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {L(lang, 'Non encore résolues', 'Still unresolved', 'غير محلولة بعد')}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('anomalies')}
          className="text-start bg-white rounded-xl border border-slate-200 hover:border-amber-400 p-3.5 shadow-2xs cursor-pointer transition-colors"
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
            {L(lang, 'Anomalies dates', 'Date anomalies', 'شذوذ التواريخ')}
          </p>
          <p className="text-2xl font-black text-slate-900 mt-1 font-mono">{kpis.anomaliesCount}</p>
          <p className="text-[11px] text-amber-700 font-semibold mt-0.5">
            {L(lang, 'Voir onglet Admin →', 'Open Admin tab →', 'عرض التبويب ←')}
          </p>
        </button>
      </div>

      {/* Navigation des sous-onglets */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('center')}
          className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer transition-colors ${
            activeTab === 'center'
              ? 'bg-blue-700 text-white shadow-2xs'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Bell className="w-4 h-4" />
          <span>{L(lang, 'Centre d’alertes', 'Alerts Center', 'مركز التنبيهات')}</span>
          <span
            className={`px-1.5 py-0.5 rounded text-[11px] font-mono ${
              activeTab === 'center' ? 'bg-blue-800 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            {filteredAlerts.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('anomalies')}
          className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer transition-colors ${
            activeTab === 'anomalies'
              ? 'bg-blue-700 text-white shadow-2xs'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <ShieldAlert className="w-4 h-4" />
          <span>
            {L(
              lang,
              'Anomalies de dates (Administration)',
              'Date Anomalies (Admin)',
              'شذوذ التواريخ (الإدارة)'
            )}
          </span>
          <span
            className={`px-1.5 py-0.5 rounded text-[11px] font-mono ${
              activeTab === 'anomalies'
                ? 'bg-blue-800 text-white'
                : filteredAnomalies.length > 0
                ? 'bg-amber-100 text-amber-900'
                : 'bg-slate-100 text-slate-700'
            }`}
          >
            {filteredAnomalies.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('rules')}
          className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer transition-colors ${
            activeTab === 'rules'
              ? 'bg-blue-700 text-white shadow-2xs'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Settings2 className="w-4 h-4" />
          <span>
            {L(
              lang,
              'Règles provisoires (J-30 / J-15 / J-7)',
              'Provisional Rules (D-30 / D-15 / D-7)',
              'القواعد المؤقتة (30/15/7 يوماً)'
            )}
          </span>
          <span
            className={`px-1.5 py-0.5 rounded text-[11px] font-mono ${
              activeTab === 'rules' ? 'bg-blue-800 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            {rules.length}
          </span>
        </button>
      </div>

      {/* ================================================================= */}
      {/* ONGLET 1 : CENTRE D'ALERTES (FILTRES + TABLE + ACTIONS)           */}
      {/* ================================================================= */}
      {activeTab === 'center' && (
        <div className="space-y-4">
          {/* Barre de filtres */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-600">
                <Filter className="w-4 h-4 text-blue-700" />
                <span>{L(lang, 'Filtres multi-critères', 'Multi-criteria filters', 'تصفية متعددة المعايير')}</span>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer min-h-[36px]">
                <input
                  type="checkbox"
                  checked={restrictToMyRole}
                  onChange={(e) => setRestrictToMyRole(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                <span>
                  {L(
                    lang,
                    `Vue limitée à mon rôle simulé (${getRoleLabel(currentUser.role, lang)})`,
                    `Filter to my simulated role (${getRoleLabel(currentUser.role, lang)})`,
                    `عرض مقتصر على دوري المحاكى (${getRoleLabel(currentUser.role, lang)})`
                  )}
                </span>
              </label>
            </div>

            {restrictToMyRole && (
              <div className="text-[11px] bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-slate-600 flex items-center gap-2">
                <Info className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>{ALERT_ROLE_VISIBILITY_SIMULATION_NOTICE[lang]}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-2.5">
              {/* Recherche */}
              <div className="relative sm:col-span-2 lg:col-span-2 xl:col-span-2">
                <Search className="w-4 h-4 text-slate-400 absolute ltr:left-3 rtl:right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={L(
                    lang,
                    'Rechercher nom, matricule, poste ou compétence...',
                    'Search name, ID, workstation or competency...',
                    'ابحث بالاسم أو الرقم التسجيلي أو المنصب أو الكفاءة...'
                  )}
                  className="w-full min-h-[44px] text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl ltr:pl-9 rtl:pr-9 px-3 focus:bg-white focus:outline-hidden focus:border-blue-600"
                />
              </div>

              {/* Site */}
              <select
                value={siteFilter}
                onChange={(e) => setSiteFilter(e.target.value)}
                aria-label={L(lang, 'Site', 'Site', 'الموقع')}
                className="min-h-[44px] text-xs bg-white border border-slate-300 rounded-xl px-3 font-medium text-slate-800 focus:outline-hidden focus:border-blue-600"
              >
                <option value="ALL">{L(lang, 'Tous les sites', 'All sites', 'جميع المواقع')}</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {getSiteDisplayName(s.nom, lang)}
                  </option>
                ))}
              </select>

              {/* Population */}
              <select
                value={populationFilter}
                onChange={(e) => setPopulationFilter(e.target.value as 'ALL' | 'RECRUE' | 'EMPLOYE')}
                aria-label={L(lang, 'Population', 'Population', 'الفئة')}
                className="min-h-[44px] text-xs bg-white border border-slate-300 rounded-xl px-3 font-medium text-slate-800 focus:outline-hidden focus:border-blue-600"
              >
                <option value="ALL">
                  {L(lang, 'Recrues & Employés', 'Recruits & Employees', 'المجندون والموظفون')}
                </option>
                <option value="RECRUE">
                  {L(lang, 'Nouvelles recrues (90J)', 'New recruits (90d)', 'المجندون الجدد (90 يوماً)')}
                </option>
                <option value="EMPLOYE">
                  {L(lang, 'Employés en poste', 'Active employees', 'الموظفون في المنصب')}
                </option>
              </select>

              {/* Type de cible */}
              <select
                value={targetTypeFilter}
                onChange={(e) => setTargetTypeFilter(e.target.value as 'ALL' | AlertTargetType)}
                aria-label={L(lang, 'Type de cible', 'Target type', 'نوع الهدف')}
                className="min-h-[44px] text-xs bg-white border border-slate-300 rounded-xl px-3 font-medium text-slate-800 focus:outline-hidden focus:border-blue-600"
              >
                <option value="ALL">{L(lang, 'Tous types de cible', 'All target types', 'جميع أنواع الأهداف')}</option>
                <option value="RECRUE_REQUALIFICATION_90J">
                  {getAlertTargetTypeLabel('RECRUE_REQUALIFICATION_90J', lang)}
                </option>
                <option value="EMPLOYE_QUALIFICATION_POSTE">
                  {getAlertTargetTypeLabel('EMPLOYE_QUALIFICATION_POSTE', lang)}
                </option>
                <option value="EMPLOYE_COMPETENCE">
                  {getAlertTargetTypeLabel('EMPLOYE_COMPETENCE', lang)}
                </option>
              </select>

              {/* Statut */}
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'OPEN' | AlertStatus)}
                aria-label={L(lang, 'Statut', 'Status', 'الحالة')}
                className="min-h-[44px] text-xs bg-white border border-slate-300 rounded-xl px-3 font-medium text-slate-800 focus:outline-hidden focus:border-blue-600"
              >
                <option value="OPEN">
                  {L(lang, 'Ouvertes (Actives + Acquittées)', 'Open (Active + Acknowledged)', 'المفتوحة (نشطة + مطّلع عليها)')}
                </option>
                <option value="ALL">{L(lang, 'Tous statuts (avec historique)', 'All statuses (with history)', 'جميع الحالات')}</option>
                <option value="ACTIVE">{getAlertStatusLabel('ACTIVE', lang)}</option>
                <option value="ACKNOWLEDGED">{getAlertStatusLabel('ACKNOWLEDGED', lang)}</option>
                <option value="RESOLVED">{getAlertStatusLabel('RESOLVED', lang)}</option>
                <option value="CANCELLED">{getAlertStatusLabel('CANCELLED', lang)}</option>
              </select>

              {/* Sévérité */}
              <select
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value as 'ALL' | AlertSeverity)}
                aria-label={L(lang, 'Sévérité', 'Severity', 'الخطورة')}
                className="min-h-[44px] text-xs bg-white border border-slate-300 rounded-xl px-3 font-medium text-slate-800 focus:outline-hidden focus:border-blue-600"
              >
                <option value="ALL">{L(lang, 'Toutes sévérités', 'All severities', 'جميع المستويات')}</option>
                <option value="OVERDUE">{getAlertSeverityLabel('OVERDUE', lang)}</option>
                <option value="DUE">{getAlertSeverityLabel('DUE', lang)}</option>
                <option value="WARNING">{getAlertSeverityLabel('WARNING', lang)}</option>
                <option value="INFO">{getAlertSeverityLabel('INFO', lang)}</option>
              </select>

              {/* Période */}
              <select
                value={periodFilter}
                onChange={(e) =>
                  setPeriodFilter(
                    e.target.value as
                      | 'ALL'
                      | 'OVERDUE'
                      | 'TODAY'
                      | 'NEXT_7_DAYS'
                      | 'NEXT_15_DAYS'
                      | 'NEXT_30_DAYS'
                  )
                }
                aria-label={L(lang, 'Période', 'Period', 'الفترة')}
                className="min-h-[44px] text-xs bg-white border border-slate-300 rounded-xl px-3 font-medium text-slate-800 focus:outline-hidden focus:border-blue-600"
              >
                <option value="ALL">{L(lang, 'Toutes périodes', 'All periods', 'جميع الفترات')}</option>
                <option value="OVERDUE">{L(lang, 'En retard (< 0j)', 'Overdue (< 0d)', 'متأخرة')}</option>
                <option value="TODAY">{L(lang, 'Aujourd’hui (J0)', 'Today (D0)', 'اليوم')}</option>
                <option value="NEXT_7_DAYS">{L(lang, '0 à 7 jours', 'Next 7 days', 'خلال 7 أيام')}</option>
                <option value="NEXT_15_DAYS">{L(lang, '0 à 15 jours', 'Next 15 days', 'خلال 15 يوماً')}</option>
                <option value="NEXT_30_DAYS">{L(lang, '0 à 30 jours', 'Next 30 days', 'خلال 30 يوماً')}</option>
              </select>

              {/* Équipe */}
              <select
                value={teamFilter}
                onChange={(e) => setTeamFilter(e.target.value)}
                aria-label={L(lang, 'Équipe', 'Team', 'الفريق')}
                className="min-h-[44px] text-xs bg-white border border-slate-300 rounded-xl px-3 font-medium text-slate-800 focus:outline-hidden focus:border-blue-600"
              >
                <option value="ALL">{L(lang, 'Toutes équipes', 'All teams', 'جميع الفرق')}</option>
                {distinctTeams.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>

              {/* Segment */}
              <select
                value={segmentFilter}
                onChange={(e) => setSegmentFilter(e.target.value)}
                aria-label={L(lang, 'Segment', 'Segment', 'القطاع')}
                className="min-h-[44px] text-xs bg-white border border-slate-300 rounded-xl px-3 font-medium text-slate-800 focus:outline-hidden focus:border-blue-600"
              >
                <option value="ALL">{L(lang, 'Tous segments', 'All segments', 'جميع القطاعات')}</option>
                {distinctSegments.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              {/* Poste */}
              <select
                value={workstationFilter}
                onChange={(e) => setWorkstationFilter(e.target.value)}
                aria-label={L(lang, 'Poste', 'Workstation', 'المنصب')}
                className="min-h-[44px] text-xs bg-white border border-slate-300 rounded-xl px-3 font-medium text-slate-800 focus:outline-hidden focus:border-blue-600"
              >
                <option value="ALL">{L(lang, 'Tous postes', 'All workstations', 'جميع المناصب')}</option>
                {workstations.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} — {w.intituleFr}
                  </option>
                ))}
              </select>

              {/* Rôle destinataire */}
              <select
                value={recipientRoleFilter}
                onChange={(e) => setRecipientRoleFilter(e.target.value as 'ALL' | UserRole)}
                aria-label={L(lang, 'Rôle destinataire', 'Recipient role', 'الدور المستلم')}
                className="min-h-[44px] text-xs bg-white border border-slate-300 rounded-xl px-3 font-medium text-slate-800 focus:outline-hidden focus:border-blue-600"
              >
                <option value="ALL">
                  {L(lang, 'Tous rôles destinataires', 'All recipient roles', 'جميع الأدوار المستلمة')}
                </option>
                {ALL_CONFIGURABLE_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {getRoleLabel(r, lang)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Liste des alertes */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            {loading ? (
              <div className="p-10 text-center text-sm text-slate-500">
                {L(lang, 'Synchronisation des alertes internes...', 'Synchronizing internal alerts...', 'جارٍ مزامنة التنبيهات الداخلية...')}
              </div>
            ) : filteredAlerts.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                <p className="text-sm font-bold text-slate-800">
                  {L(
                    lang,
                    'Aucune alerte interne ne correspond aux filtres actifs.',
                    'No internal alert matches the active filters.',
                    'لا يوجد أي تنبيه داخلي يطابق معايير التصفية الحالية.'
                  )}
                </p>
                <p className="text-xs text-slate-500">
                  {L(
                    lang,
                    'Modifiez les filtres, changez la date métier de référence ou vérifiez l’onglet Anomalies de dates.',
                    'Adjust filters, change the reference business date, or check the Date Anomalies tab.',
                    'عدّل الفلاتر أو تاريخ المرجع أو راجع تبويب شذوذ التواريخ.'
                  )}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-start border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    <tr>
                      <th className="px-3.5 py-3 text-start">
                        {L(lang, 'Personne & Site', 'Person & Site', 'الشخص والموقع')}
                      </th>
                      <th className="px-3.5 py-3 text-start">
                        {L(lang, 'Cible & Objet', 'Target & Subject', 'الهدف والموضوع')}
                      </th>
                      <th className="px-3.5 py-3 text-start">
                        {L(lang, 'Échéance', 'Due Date', 'الاستحقاق')}
                      </th>
                      <th className="px-3.5 py-3 text-start">
                        {L(lang, 'Sévérité & Statut', 'Severity & Status', 'الخطورة والحالة')}
                      </th>
                      <th className="px-3.5 py-3 text-start">
                        {L(lang, 'Rôles destinataires', 'Recipient Roles', 'الأدوار المستلمة')}
                      </th>
                      <th className="px-3.5 py-3 text-end">
                        {L(lang, 'Actions & Source', 'Actions & Source', 'الإجراءات والمصدر')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAlerts.map((alert) => {
                      const isOpen = alert.status === 'ACTIVE' || alert.status === 'ACKNOWLEDGED';
                      return (
                        <tr key={alert.id} className="hover:bg-slate-50/70 align-top">
                          <td className="px-3.5 py-3">
                            <div className="font-bold text-slate-900">{alert.personDisplayName}</div>
                            <div className="text-[11px] font-mono text-slate-500">
                              {alert.personMatricule || L(lang, 'Sans matricule', 'No ID', 'بدون رقم')} •{' '}
                              {alert.population === 'RECRUE'
                                ? L(lang, 'Recrue', 'Recruit', 'مجند')
                                : L(lang, 'Employé', 'Employee', 'موظف')}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {getSiteLabel(alert.siteId)}
                              {alert.equipe ? ` • ${alert.equipe}` : ''}
                              {alert.segment ? ` • ${alert.segment}` : ''}
                            </div>
                          </td>

                          <td className="px-3.5 py-3 max-w-xs">
                            <div className="font-semibold text-slate-800">
                              {getAlertTargetTypeLabel(alert.targetType, lang)}
                            </div>
                            {alert.workstationCode && (
                              <div className="text-[11px] text-slate-600 mt-0.5">
                                <span className="font-mono font-bold text-slate-800">
                                  {alert.workstationCode}
                                </span>
                                {alert.workstationLabel ? ` — ${alert.workstationLabel}` : ''}
                              </div>
                            )}
                            {alert.competencyCode && (
                              <div className="text-[11px] text-blue-800 mt-0.5 font-medium">
                                [{alert.competencyCode}] {alert.competencyLabel}
                              </div>
                            )}
                            <div className="text-[10px] font-mono text-slate-500 mt-1">
                              {alert.ruleCode} v{alert.ruleVersion} • J-{alert.offsetDays} (
                              {L(lang, 'décl.', 'sched.', 'موعد')}: {alert.scheduledNotificationDate})
                            </div>
                          </td>

                          <td className="px-3.5 py-3 whitespace-nowrap">
                            <div className="font-mono font-bold text-slate-900">{alert.dueDate}</div>
                            <div
                              className={`text-[11px] font-bold mt-0.5 ${
                                alert.daysUntilDue < 0
                                  ? 'text-rose-700'
                                  : alert.daysUntilDue === 0
                                  ? 'text-orange-700'
                                  : alert.daysUntilDue <= 15
                                  ? 'text-amber-700'
                                  : 'text-slate-600'
                              }`}
                            >
                              {formatDaysDelta(alert.daysUntilDue)}
                            </div>
                            {alert.expirationDate && alert.expirationDate !== alert.dueDate && (
                              <div className="text-[10px] text-slate-500 font-mono">
                                Exp: {alert.expirationDate}
                              </div>
                            )}
                          </td>

                          <td className="px-3.5 py-3 space-y-1.5">
                            <div className="flex flex-wrap gap-1">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-bold ${getSeverityBadgeClass(
                                  alert.severity
                                )}`}
                              >
                                {getAlertSeverityLabel(alert.severity, lang)}
                              </span>
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-bold ${getStatusBadgeClass(
                                  alert.status
                                )}`}
                              >
                                {getAlertStatusLabel(alert.status, lang)}
                              </span>
                            </div>

                            {alert.status === 'ACKNOWLEDGED' && alert.acknowledgedByNom && (
                              <div className="text-[11px] text-indigo-900 bg-indigo-50/70 border border-indigo-200 rounded-lg px-2 py-1">
                                <span className="font-semibold">
                                  {L(lang, 'Pris en charge par', 'Acknowledged by', 'تكفل به')}:{' '}
                                  {alert.acknowledgedByNom}
                                </span>
                                {alert.acknowledgedComment && (
                                  <p className="text-indigo-800/90 mt-0.5 italic">
                                    « {alert.acknowledgedComment} »
                                  </p>
                                )}
                              </div>
                            )}

                            {alert.status === 'RESOLVED' && alert.resolutionReason && (
                              <div className="text-[11px] text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-2 py-1">
                                {alert.resolutionReason}
                              </div>
                            )}

                            {alert.status === 'CANCELLED' && alert.cancelledReason && (
                              <div className="text-[11px] text-slate-700 bg-slate-100 border border-slate-200 rounded-lg px-2 py-1">
                                {alert.cancelledReason}
                              </div>
                            )}
                          </td>

                          <td className="px-3.5 py-3">
                            <div className="flex flex-wrap gap-1 max-w-[180px]">
                              {alert.assignedRoles.map((r) => (
                                <span
                                  key={r}
                                  className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold"
                                >
                                  {getRoleLabel(r, lang)}
                                </span>
                              ))}
                            </div>
                          </td>

                          <td className="px-3.5 py-3">
                            <div className="flex flex-wrap justify-end gap-1.5">
                              {/* Lien direct vers dossier source */}
                              {alert.employeeId && (
                                <button
                                  type="button"
                                  onClick={() => onOpenEmployeeDossier(alert.employeeId!)}
                                  className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 hover:text-blue-800 text-slate-700 font-bold text-[11px] flex items-center gap-1 cursor-pointer transition-colors"
                                  title={L(
                                    lang,
                                    'Ouvrir la fiche employé pour enregistrer une réévaluation réelle',
                                    'Open employee record to record an actual reevaluation',
                                    'فتح ملف الموظف لتسجيل إعادة تقييم فعلية'
                                  )}
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                  <span>{L(lang, 'Fiche employé', 'Employee', 'ملف الموظف')}</span>
                                </button>
                              )}
                              {alert.recrueId && (
                                <button
                                  type="button"
                                  onClick={() => onOpenRecruitDossier(alert.recrueId!)}
                                  className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 hover:text-blue-800 text-slate-700 font-bold text-[11px] flex items-center gap-1 cursor-pointer transition-colors"
                                  title={L(
                                    lang,
                                    'Ouvrir le dossier recrue (requalification 90J)',
                                    'Open recruit file (90d requalification)',
                                    'فتح ملف المجند (إعادة التأهيل 90 يوماً)'
                                  )}
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                  <span>{L(lang, 'Dossier recrue', 'Recruit', 'ملف المجند')}</span>
                                </button>
                              )}

                              {alert.status === 'ACTIVE' && (
                                <button
                                  type="button"
                                  onClick={() => openActionModal('acknowledge', alert)}
                                  className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                                >
                                  <UserCheck className="w-3.5 h-3.5" />
                                  <span>{L(lang, 'Acquitter', 'Acknowledge', 'تأكيد الاطلاع')}</span>
                                </button>
                              )}

                              {canReopenAlert(alert) && (
                                <button
                                  type="button"
                                  onClick={() => openActionModal('reopen', alert)}
                                  className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>{L(lang, 'Rouvrir', 'Reopen', 'إعادة فتح')}</span>
                                </button>
                              )}

                              {isOpen && (
                                <button
                                  type="button"
                                  onClick={() => openActionModal('resolve', alert)}
                                  className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>{L(lang, 'Résoudre', 'Resolve', 'إغلاق')}</span>
                                </button>
                              )}

                              {isOpen && canCancelAlerts && (
                                <button
                                  type="button"
                                  onClick={() => openActionModal('cancel', alert)}
                                  className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  <span>{L(lang, 'Annuler', 'Cancel', 'إلغاء')}</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => setHistoryAlert(alert)}
                                className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                                title={L(lang, 'Voir l’historique immuable', 'View immutable history', 'عرض السجل')}
                              >
                                <History className="w-3.5 h-3.5" />
                                <span>{alert.history.length}</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* ONGLET 2 : ANOMALIES DE DATES (ADMINISTRATION)                    */}
      {/* ================================================================= */}
      {activeTab === 'anomalies' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-4">
          <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-950">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                {L(
                  lang,
                  'Anomalies de planification / dates manquantes ou non fiables',
                  'Scheduling anomalies / missing or unreliable dates',
                  'شذوذ التخطيط / تواريخ مفقودة أو غير موثوقة'
                )}
              </p>
              <p className="mt-0.5 text-amber-900">
                {L(
                  lang,
                  'Le moteur d’alertes ne fabrique jamais de fausse date d’échéance. Les dossiers sans date fiable (NON_PLANIFIEE ou qualification historique sans date enregistrée) sont isolés ici pour vérification.',
                  'The alerts engine never fabricates a due date. Records without a reliable date (unplanned or historical qualification without recorded date) are isolated here for review.',
                  'لا يختلق محرك التنبيهات أي تاريخ استحقاق وهمي. تُعزل الملفات التي تفتقر إلى تاريخ موثوق هنا للمراجعة.'
                )}
              </p>
            </div>
          </div>

          {filteredAnomalies.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              <CheckCircle2 className="w-9 h-9 text-emerald-500 mx-auto mb-2" />
              {L(
                lang,
                'Aucune anomalie de date détectée pour ce périmètre.',
                'No date anomaly detected for this scope.',
                'لم يتم رصد أي شذوذ في التواريخ لهذا النطاق.'
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredAnomalies.map((an) => (
                <div
                  key={an.id}
                  className="rounded-xl border border-amber-200 bg-amber-50/40 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-950 text-[10px] font-mono font-bold">
                        {an.code}
                      </span>
                      <span className="text-xs font-bold text-slate-900">{an.personDisplayName}</span>
                      {an.personMatricule && (
                        <span className="text-[11px] font-mono text-slate-600">
                          [{an.personMatricule}]
                        </span>
                      )}
                      <span className="text-[11px] text-slate-500">• {getSiteLabel(an.siteId)}</span>
                    </div>
                    <p className="text-xs text-slate-700">
                      {lang === 'ar' ? an.messageAr : lang === 'en' ? an.messageEn : an.messageFr}
                    </p>
                  </div>

                  <div className="shrink-0">
                    {an.employeeId && (
                      <button
                        type="button"
                        onClick={() => onOpenEmployeeDossier(an.employeeId!)}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white hover:bg-blue-50 border border-slate-300 text-slate-800 hover:text-blue-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>{L(lang, 'Ouvrir fiche employé', 'Open employee', 'فتح ملف الموظف')}</span>
                      </button>
                    )}
                    {an.recrueId && (
                      <button
                        type="button"
                        onClick={() => onOpenRecruitDossier(an.recrueId!)}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white hover:bg-blue-50 border border-slate-300 text-slate-800 hover:text-blue-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>{L(lang, 'Ouvrir dossier recrue', 'Open recruit', 'فتح ملف المجند')}</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* ONGLET 3 : RÈGLES PROVISOIRES (J-30 / J-15 / J-7)                 */}
      {/* ================================================================= */}
      {activeTab === 'rules' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-3.5 text-xs text-blue-950 flex items-start gap-2.5">
            <Info className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold">{ALERT_RULES_PROVISIONAL_NOTICE[lang]}</p>
              {!canManageRules && (
                <p className="text-blue-900">
                  {L(
                    lang,
                    'Consultation en lecture seule pour votre rôle simulé. Modification réservée à ADMIN, ADMINISTRATION, REFERENT_LEARNING ou QUALITE.',
                    'Read-only view for your simulated role. Editing requires ADMIN, ADMINISTRATION, REFERENT_LEARNING, or QUALITE.',
                    'عرض للقراءة فقط لدورك المحاكى. التعديل محصور للمسؤول أو مرجع التعلم أو الجودة.'
                  )}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4">
            {rules.map((rule) => {
              const isEditing = editingRuleId === rule.id;
              return (
                <div
                  key={rule.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-extrabold px-2 py-0.5 rounded bg-slate-900 text-white">
                          {rule.code}
                        </span>
                        <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          v{rule.version}
                        </span>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                          {rule.statut}
                        </span>
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded border ${
                            rule.active
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-300'
                          }`}
                        >
                          {rule.active
                            ? L(lang, 'Active', 'Active', 'نشطة')
                            : L(lang, 'Désactivée', 'Disabled', 'معطلة')}
                        </span>
                      </div>
                      <h3 className="text-sm sm:text-base font-bold text-slate-900">
                        {rule.libelle[lang]}
                      </h3>
                      <p className="text-xs text-slate-600">{rule.description[lang]}</p>
                    </div>

                    {canManageRules && !isEditing && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleQuickToggleRuleActive(rule)}
                          className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${
                            rule.active
                              ? 'bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-200'
                              : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                          }`}
                        >
                          {rule.active ? <BellOff className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
                          <span>
                            {rule.active
                              ? L(lang, 'Désactiver', 'Disable', 'تعطيل')
                              : L(lang, 'Activer', 'Enable', 'تفعيل')}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditRule(rule)}
                          className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer"
                        >
                          {L(lang, 'Configurer', 'Configure', 'تعديل')}
                        </button>
                      </div>
                    )}
                  </div>

                  {!isEditing ? (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 text-xs">
                      <div>
                        <span className="text-slate-500 font-semibold block">
                          {L(lang, 'Jalons avant échéance', 'Pre-due offsets', 'فترات التذكير')}
                        </span>
                        <span className="font-mono font-bold text-slate-900">
                          {rule.offsetsDays.map((d) => `J-${d}`).join(' • ')}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 font-semibold block">
                          {L(lang, 'Seuil de retard (OVERDUE)', 'Overdue threshold', 'عتبة التأخر')}
                        </span>
                        <span className="font-mono font-bold text-slate-900">
                          J+{rule.seuilRetardJours} ({rule.perimetreVisibilite})
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 font-semibold block">
                          {L(lang, 'Rôles destinataires (simulés)', 'Recipient roles (simulated)', 'الأدوار المستلمة')}
                        </span>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {rule.rolesDestinataires.map((r) => (
                            <span
                              key={r}
                              className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold"
                            >
                              {getRoleLabel(r, lang)}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-3 border-t border-slate-200 space-y-3 bg-slate-50 rounded-xl p-3.5">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <label className="text-xs font-semibold text-slate-700 space-y-1">
                          <span>
                            {L(
                              lang,
                              'Jalons en jours (séparés par virgule)',
                              'Offsets in days (comma-separated)',
                              'أيام التذكير (مفصولة بفاصلة)'
                            )}
                          </span>
                          <input
                            type="text"
                            value={editOffsetsText}
                            onChange={(e) => setEditOffsetsText(e.target.value)}
                            className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white font-mono text-xs"
                            placeholder="30, 15, 7"
                          />
                        </label>

                        <label className="text-xs font-semibold text-slate-700 space-y-1">
                          <span>
                            {L(lang, 'Seuil retard (jours >= 1)', 'Overdue threshold (days >= 1)', 'عتبة التأخر (أيام)')}
                          </span>
                          <input
                            type="number"
                            min={1}
                            max={90}
                            value={editOverdueDays}
                            onChange={(e) => setEditOverdueDays(Number(e.target.value))}
                            className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white font-mono text-xs"
                          />
                        </label>

                        <label className="text-xs font-semibold text-slate-700 space-y-1">
                          <span>
                            {L(lang, 'Périmètre de visibilité', 'Visibility scope', 'نطاق الرؤية')}
                          </span>
                          <select
                            value={editScope}
                            onChange={(e) => setEditScope(e.target.value as AlertVisibilityScope)}
                            className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
                          >
                            <option value="SITE">SITE</option>
                            <option value="EQUIPE">EQUIPE</option>
                            <option value="SEGMENT">SEGMENT</option>
                            <option value="GLOBAL">GLOBAL</option>
                          </select>
                        </label>
                      </div>

                      <div className="space-y-1.5">
                        <span className="text-xs font-semibold text-slate-700 block">
                          {L(lang, 'Rôles destinataires :', 'Recipient roles:', 'الأدوار المستلمة:')}
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {ALL_CONFIGURABLE_ROLES.map((role) => (
                            <label
                              key={role}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={editRoles.includes(role)}
                                onChange={() => handleToggleRuleRole(role)}
                                className="rounded text-blue-700"
                              />
                              <span>{getRoleLabel(role, lang)}</span>
                            </label>
                          ))}
                        </div>
                      </div>

                      <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editActive}
                          onChange={(e) => setEditActive(e.target.checked)}
                          className="w-4 h-4 rounded text-blue-700"
                        />
                        <span>
                          {L(
                            lang,
                            'Règle active (désactiver annule les alertes ouvertes tout en conservant leur historique)',
                            'Rule active (disabling cancels open alerts while preserving history)',
                            'قاعدة نشطة (تعطيلها يلغي التنبيهات المفتوحة مع حفظ السجل)'
                          )}
                        </span>
                      </label>

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingRuleId(null)}
                          className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
                        >
                          {L(lang, 'Annuler', 'Cancel', 'إلغاء')}
                        </button>
                        <button
                          type="button"
                          disabled={savingRule}
                          onClick={() => void handleSaveRule(rule.id)}
                          className="min-h-[40px] px-4 py-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                        >
                          {L(lang, 'Enregistrer la nouvelle version', 'Save new version', 'حفظ النسخة الجديدة')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODALE D'ACTION (ACQUITTER / ROUVRIR / RÉSOUDRE / ANNULER)        */}
      {/* ================================================================= */}
      {actionModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleConfirmAction(e)}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  {actionModal.mode === 'acknowledge' &&
                    L(lang, 'Acquitter l’alerte (prise en charge)', 'Acknowledge alert', 'تأكيد الاطلاع على التنبيه')}
                  {actionModal.mode === 'reopen' &&
                    L(lang, 'Rouvrir l’acquittement', 'Reopen acknowledgment', 'إعادة فتح التنبيه')}
                  {actionModal.mode === 'resolve' &&
                    L(lang, 'Résolution manuelle motivée', 'Manual motivated resolution', 'إغلاق يدوي مبرر')}
                  {actionModal.mode === 'cancel' &&
                    L(lang, 'Annulation motivée de l’alerte', 'Motivated alert cancellation', 'إلغاء مبرر للتنبيه')}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {actionModal.alert.personDisplayName} •{' '}
                  {getAlertTargetTypeLabel(actionModal.alert.targetType, lang)} ({actionModal.alert.dueDate})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {actionModal.mode === 'acknowledge' && (
              <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-3 text-xs text-indigo-950">
                {ALERT_ACKNOWLEDGMENT_NOTICE[lang]}
              </div>
            )}

            {actionModal.mode === 'resolve' && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950">
                {L(
                  lang,
                  'Important : résoudre manuellement une alerte ne crée aucune réévaluation et ne modifie aucune qualification ni compétence. Pour réévaluer l’opérateur, ouvrez sa fiche source.',
                  'Important: manually resolving an alert does not create a reevaluation and never modifies any qualification or competency. Open the source record to perform a real evaluation.',
                  'مهم: الإغلاق اليدوي للتنبيه لا ينشئ إعادة تقييم ولا يعدّل أي تأهيل أو كفاءة. افتح الملف المصدر لتسجيل تقييم فعلي.'
                )}
              </div>
            )}

            {(actionModal.mode === 'resolve' || actionModal.mode === 'cancel') && (
              <label className="block space-y-1 text-xs font-bold text-slate-700">
                <span>
                  {L(lang, 'Motif obligatoire (min. 5 caractères) *', 'Mandatory reason (min. 5 chars) *', 'السبب الإلزامي (5 أحرف على الأقل) *')}
                </span>
                <input
                  type="text"
                  required
                  minLength={5}
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-xs font-normal"
                  placeholder={L(
                    lang,
                    'Ex : Réévaluation planifiée hors périmètre / doublon administratif...',
                    'E.g. Administrative closure reason...',
                    'مثال: سبب الإغلاق أو الإلغاء...'
                  )}
                />
              </label>
            )}

            {actionModal.mode !== 'cancel' && (
              <label className="block space-y-1 text-xs font-bold text-slate-700">
                <span>
                  {actionModal.mode === 'resolve'
                    ? L(lang, 'Commentaire complémentaire (optionnel)', 'Additional comment (optional)', 'تعليق إضافي (اختياري)')
                    : L(lang, 'Commentaire obligatoire (min. 3 caractères) *', 'Mandatory comment (min. 3 chars) *', 'تعليق إلزامي (3 أحرف على الأقل) *')}
                </span>
                <textarea
                  required={actionModal.mode !== 'resolve'}
                  minLength={actionModal.mode !== 'resolve' ? 3 : undefined}
                  rows={3}
                  value={actionComment}
                  onChange={(e) => setActionComment(e.target.value)}
                  className="w-full p-3 rounded-xl border border-slate-300 text-xs font-normal"
                  placeholder={L(
                    lang,
                    'Précisez l’action engagée (ex : créneau terrain planifié avec le formateur)...',
                    'Specify follow-up action taken...',
                    'حدد الإجراء المتخذ للمتابعة...'
                  )}
                />
              </label>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
              >
                {L(lang, 'Fermer', 'Close', 'إغلاق')}
              </button>
              <button
                type="submit"
                disabled={actionSubmitting}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
              >
                {L(lang, 'Confirmer', 'Confirm', 'تأكيد')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODALE HISTORIQUE APPEND-ONLY D'UNE ALERTE                        */}
      {/* ================================================================= */}
      {historyAlert && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col">
            <div className="p-4 sm:p-5 border-b border-slate-200 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <History className="w-5 h-5 text-blue-700" />
                  {L(lang, 'Historique immuable de l’alerte', 'Immutable alert history', 'السجل غير القابل للتعديل للتنبيه')}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {historyAlert.personDisplayName} • {historyAlert.ruleCode} v{historyAlert.ruleVersion} •{' '}
                  <span className="font-mono">{historyAlert.functionalKey}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryAlert(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-2.5">
              {historyAlert.history.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-bold text-slate-900">{ev.eventType}</span>
                    <span className="font-mono text-[11px] text-slate-500 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {ev.occurredAt}
                      {ev.referenceDateYmd ? ` (réf. ${ev.referenceDateYmd})` : ''}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600">
                    {ev.actorNom} ({ev.actorMatricule} • {ev.actorRole})
                    {ev.previousStatus || ev.newStatus
                      ? ` • ${ev.previousStatus || '—'} → ${ev.newStatus || '—'}`
                      : ''}
                    {ev.previousSeverity || ev.newSeverity
                      ? ` • ${ev.previousSeverity || '—'} → ${ev.newSeverity || '—'}`
                      : ''}
                  </div>
                  {ev.reason && <p className="text-slate-800 font-medium">{ev.reason}</p>}
                  {ev.comment && <p className="text-slate-700 italic">« {ev.comment} »</p>}
                </div>
              ))}
            </div>

            <div className="p-4 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setHistoryAlert(null)}
                className="min-h-[40px] px-4 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                {L(lang, 'Fermer', 'Close', 'إغلاق')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
