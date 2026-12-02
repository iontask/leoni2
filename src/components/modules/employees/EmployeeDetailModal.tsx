/**
 * LEONI QualiTrack - Phase 5 : Fiche Détaillée Employé en Poste (Modal / Drawer)
 *
 * Règles métier strictes :
 * - Identité minimale uniquement (jamais téléphone, adresse, date de naissance, CIN complet ou documents).
 * - Évaluations de compétences versionnées (aucun écrasement d'évaluation clôturée).
 * - Qualification par poste distincte des compétences (100 % ≠ ACTIVE sans visas et décision humaine).
 * - Changement de poste tracé dans EmploymentAssignmentEvent sans transfert automatique de qualification.
 * - Périodicité individuelle configurable (3 / 6 / 12 mois ou héritée) avec mention provisoire.
 */

import React, { useMemo, useState } from 'react';
import {
  X,
  User,
  Award,
  Layers,
  History,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  ShieldCheck,
  ArrowRightLeft,
  Plus,
  Calendar,
  Info
} from 'lucide-react';
import { Language, Site, UserProfile, Workstation } from '../../../types';
import {
  ALLOWED_REEVALUATION_PERIODICITIES,
  CompetencyDefinition,
  Employee,
  EmployeeCompetencyAssessment,
  EmployeePosteQualification,
  EmployeeStatus,
  EmploymentAssignmentEvent,
  PROVISIONAL_PERIODICITY_NOTICE,
  ReevaluationPeriodicityMonths,
  getDueDateStatusLabel,
  getEmployeeQualificationStatusLabel,
  getEmployeeStatusLabel
} from '../../../types/employees';
import { EvaluationValue } from '../../../types/evaluationScale';
import { DEMO_VISA_NOTICE } from '../../../types/qualification';

const EVALUATION_VALUES: readonly EvaluationValue[] = ['NON_EVALUE', 0, 25, 50, 75, 100];
import {
  evaluateEmployeeWorkstationQualification,
  getAssessmentHistory
} from '../../../engine/employeeCompetencyEngine';
import { repositoryInstance } from '../../../repositories/storageRepository';
import { L, getRoleLabel } from '../../../i18n/translations';

interface EmployeeDetailModalProps {
  isOpen: boolean;
  employee: Employee | null;
  initialCompetencyId?: string;
  sites: Site[];
  workstations: Workstation[];
  competencyDefinitions: CompetencyDefinition[];
  assessments: EmployeeCompetencyAssessment[];
  qualifications: EmployeePosteQualification[];
  assignments: EmploymentAssignmentEvent[];
  referenceDateYmd: string;
  globalPeriodicityMonths: ReevaluationPeriodicityMonths;
  soonThresholdDays: number;
  currentUser: UserProfile;
  lang: Language;
  onClose: () => void;
  onDataChanged: () => Promise<void>;
}

type DetailTab = 'competencies' | 'qualifications' | 'mobility' | 'history';

export const EmployeeDetailModal: React.FC<EmployeeDetailModalProps> = ({
  isOpen,
  employee,
  initialCompetencyId,
  sites,
  workstations,
  competencyDefinitions,
  assessments,
  qualifications,
  assignments,
  referenceDateYmd,
  globalPeriodicityMonths,
  soonThresholdDays,
  currentUser,
  lang,
  onClose,
  onDataChanged
}) => {
  const [activeTab, setActiveTab] = useState<DetailTab>('competencies');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Formulaire nouvelle version d'évaluation compétence
  const [assessCompId, setAssessCompId] = useState<string>(
    initialCompetencyId || competencyDefinitions[0]?.id || ''
  );
  const [assessLevel, setAssessLevel] = useState<EvaluationValue>(75);
  const [assessDate, setAssessDate] = useState<string>(referenceDateYmd);
  const [assessComment, setAssessComment] = useState<string>('');
  const [assessPeriodicity, setAssessPeriodicity] = useState<string>('');
  const [assessCoValReq, setAssessCoValReq] = useState<boolean>(false);

  // Co-validation Qualité sur évaluation
  const [coValComment, setCoValComment] = useState<string>('');

  // Formulaire qualification poste
  const [selectedQualWsId, setSelectedQualWsId] = useState<string>(employee?.postePrincipalId || '');
  const [qualComment, setQualComment] = useState<string>('');
  const [qualDateObtention, setQualDateObtention] = useState<string>(referenceDateYmd);

  // Formulaire changement de poste
  const [newWsId, setNewWsId] = useState<string>('');
  const [newEquipe, setNewEquipe] = useState<string>(employee?.equipe || '');
  const [newDateEffet, setNewDateEffet] = useState<string>(referenceDateYmd);
  const [changeMotif, setChangeMotif] = useState<string>('');

  // Édition admin (équipe / segment / statut)
  const [editEquipe, setEditEquipe] = useState<string>(employee?.equipe || '');
  const [editSegment, setEditSegment] = useState<string>(employee?.segment || '');
  const [editStatut, setEditStatut] = useState<EmployeeStatus>(employee?.statut || 'ACTIF');

  React.useEffect(() => {
    if (employee) {
      setSelectedQualWsId(employee.postePrincipalId);
      setEditEquipe(employee.equipe);
      setEditSegment(employee.segment);
      setEditStatut(employee.statut);
      setNewEquipe(employee.equipe);
      setNewWsId(workstations.find((w) => w.id !== employee.postePrincipalId)?.id || employee.postePrincipalId);
      setFeedback(null);
    }
    if (initialCompetencyId) {
      setAssessCompId(initialCompetencyId);
      setActiveTab('competencies');
    }
  }, [employee?.id, initialCompetencyId, workstations]);

  const wsById = useMemo(() => new Map(workstations.map((w) => [w.id, w])), [workstations]);
  const siteById = useMemo(() => new Map(sites.map((s) => [s.id, s])), [sites]);

  const empAssessments = useMemo(
    () => (employee ? assessments.filter((a) => a.employeeId === employee.id) : []),
    [assessments, employee]
  );

  const empQualifications = useMemo(
    () => (employee ? qualifications.filter((q) => q.employeeId === employee.id) : []),
    [qualifications, employee]
  );

  const empAssignments = useMemo(
    () => (employee ? assignments.filter((a) => a.employeeId === employee.id) : []),
    [assignments, employee]
  );

  if (!isOpen || !employee) return null;

  const currentWs = wsById.get(employee.postePrincipalId);
  const targetQualWs = wsById.get(selectedQualWsId) || currentWs;
  const storedQualForTarget = targetQualWs
    ? empQualifications.find((q) => q.workstationId === targetQualWs.id)
    : undefined;

  const evaluatedTargetQual = targetQualWs
    ? evaluateEmployeeWorkstationQualification({
        employee,
        workstation: targetQualWs,
        competencyDefinitions,
        assessments: empAssessments,
        storedQualification: storedQualForTarget,
        referenceDateYmd,
        globalPeriodicityMonths,
        soonThresholdDays
      })
    : null;

  const relatedWorkstationIds = Array.from(
    new Set([
      employee.postePrincipalId,
      ...empQualifications.map((q) => q.workstationId)
    ])
  );

  const handleCreateAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assessCompId) return;
    setBusy(true);
    setFeedback(null);
    try {
      const created = await repositoryInstance.createEmployeeCompetencyAssessment(
        {
          employeeId: employee.id,
          competencyId: assessCompId,
          workstationId: employee.postePrincipalId,
          niveau: assessLevel,
          dateEvaluation: assessDate,
          commentaire: assessComment || L(lang, 'Évaluation enregistrée depuis la matrice.', 'Assessment recorded from matrix.', 'تم تسجيل التقييم من المصفوفة.'),
          coValidationQualiteRequise: assessCoValReq,
          periodiciteMois: assessPeriodicity
            ? (Number(assessPeriodicity) as ReevaluationPeriodicityMonths)
            : undefined
        },
        currentUser
      );
      setAssessComment('');
      setFeedback({
        type: 'success',
        text: L(
          lang,
          `Nouvelle version v${created.versionEvaluation} enregistrée (historique précédent préservé, échéance : ${created.dateExpiration || 'Non planifiée'}).`,
          `New version v${created.versionEvaluation} saved (previous history preserved, expiry: ${created.dateExpiration || 'Unscheduled'}).`,
          `تم تسجيل النسخة الجديدة v${created.versionEvaluation} مع الحفاظ على السجل السابق.`
        )
      });
      await onDataChanged();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleCoValidateAssessment = async (assessmentId: string, decision: 'CO_VALIDEE' | 'REFUSEE') => {
    setBusy(true);
    setFeedback(null);
    try {
      await repositoryInstance.recordEmployeeAssessmentQualityCoValidation(
        assessmentId,
        {
          decision,
          commentaire:
            coValComment.trim() ||
            (decision === 'CO_VALIDEE'
              ? 'Co-validation Qualité de démonstration'
              : 'Co-validation Qualité refusée')
        },
        currentUser
      );
      setCoValComment('');
      setFeedback({
        type: 'success',
        text: L(
          lang,
          `Co-validation Qualité (${decision}) consignée (visa de démonstration non authentifié).`,
          `Quality co-validation (${decision}) recorded (unauthenticated demo visa).`,
          `تم تسجيل المصادقة المشتركة للجودة (${decision}).`
        )
      });
      await onDataChanged();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleRecordQualVisa = async (
    typeVisa: 'VALIDATION_FORMATEUR' | 'CO_VALIDATION_QUALITE' | 'VALIDATION_PRODUCTION',
    decision: 'ACCORDE' | 'REFUSE'
  ) => {
    if (!targetQualWs) return;
    setBusy(true);
    setFeedback(null);
    try {
      await repositoryInstance.recordEmployeeQualificationVisa(
        {
          employeeId: employee.id,
          workstationId: targetQualWs.id,
          typeVisa,
          decision,
          commentaire: qualComment.trim() || `Visa ${typeVisa} (${decision})`
        },
        currentUser
      );
      setQualComment('');
      setFeedback({
        type: 'success',
        text: L(
          lang,
          `Visa de démonstration ${typeVisa} (${decision}) enregistré sur ${targetQualWs.code}.`,
          `Demo visa ${typeVisa} (${decision}) recorded on ${targetQualWs.code}.`,
          `تم تسجيل التأشيرة التجريبية ${typeVisa} على ${targetQualWs.code}.`
        )
      });
      await onDataChanged();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleQualDecision = async (
    action: 'ACTIVER' | 'SUSPENDRE' | 'RETIRER' | 'CONFIGURER_PERIODICITE',
    periodicite?: ReevaluationPeriodicityMonths | null
  ) => {
    if (!targetQualWs) return;
    setBusy(true);
    setFeedback(null);
    try {
      const updated = await repositoryInstance.updateEmployeePosteQualificationDecision(
        {
          employeeId: employee.id,
          workstationId: targetQualWs.id,
          action,
          motif: qualComment.trim() || `Décision ${action} depuis la fiche employé`,
          dateObtention: qualDateObtention,
          periodiciteReevaluationMois: periodicite,
          referenceDateYmd
        },
        currentUser
      );
      setQualComment('');
      setFeedback({
        type: 'success',
        text: L(
          lang,
          `Décision ${action} appliquée sur ${targetQualWs.code} (statut : ${updated.statut}, périodicité : ${updated.periodiciteEffectiveMois} mois, prochaine réévaluation : ${updated.prochaineEvaluationDue || 'Non planifiée'}).`,
          `Decision ${action} applied on ${targetQualWs.code} (status: ${updated.statut}, periodicity: ${updated.periodiciteEffectiveMois}m, next due: ${updated.prochaineEvaluationDue || 'Unscheduled'}).`,
          `تم تطبيق القرار ${action} على المنصب ${targetQualWs.code}.`
        )
      });
      await onDataChanged();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleWorkstationChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWsId || newWsId === employee.postePrincipalId) {
      setFeedback({
        type: 'error',
        text: L(lang, 'Sélectionnez un poste différent du poste actuel.', 'Select a workstation different from the current one.', 'اختر منصباً مختلفاً عن المنصب الحالي.')
      });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await repositoryInstance.changeEmployeeWorkstation(
        employee.id,
        {
          nouveauPosteId: newWsId,
          nouvelleEquipe: newEquipe,
          dateEffet: newDateEffet,
          motif: changeMotif
        },
        currentUser
      );
      setChangeMotif('');
      setFeedback({
        type: 'success',
        text: L(
          lang,
          'Changement de poste enregistré. Les compétences individuelles et la qualification de l’ancien poste sont conservées ; aucune qualification n’a été transférée automatiquement sur le nouveau poste.',
          'Workstation change saved. Individual competencies and prior workstation qualification are preserved; no qualification was auto-transferred to the new workstation.',
          'تم تسجيل تغيير المنصب دون نقل تلقائي للتأهيل إلى المنصب الجديد.'
        )
      });
      await onDataChanged();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAdminInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await repositoryInstance.updateEmployeeAdminInfo(
        employee.id,
        {
          equipe: editEquipe,
          segment: editSegment,
          statut: editStatut
        },
        currentUser,
        'Mise à jour informations administratives (fiche employé)'
      );
      setFeedback({
        type: 'success',
        text: L(
          lang,
          'Informations équipe / segment / statut mises à jour (historique des qualifications préservé).',
          'Team / segment / status updated (qualification history preserved).',
          'تم تحديث بيانات الفريق والقطاع والحالة مع الحفاظ على سجل التأهيلات.'
        )
      });
      await onDataChanged();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${employee.nom} ${employee.prenom}`}
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden shadow-xl">
        {/* En-tête fiche employé (identité minimale uniquement) */}
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <User className="w-5 h-5 text-blue-700 shrink-0" />
              <h2 className="text-lg font-bold text-slate-900">
                {employee.nom} {employee.prenom}
              </h2>
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-200 text-slate-800">
                {employee.matricule}
              </span>
              <span className="text-xs font-semibold px-2 py-0.5 rounded border border-slate-300 bg-white text-slate-700">
                {getEmployeeStatusLabel(employee.statut, lang)}
              </span>
              {employee.estDonneeDemonstration && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-950 border border-amber-300">
                  {L(lang, 'Données de démonstration', 'Demo data', 'بيانات تجريبية')}
                </span>
              )}
            </div>
            <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>{siteById.get(employee.siteId)?.code || employee.siteId}</span>
              <span>•</span>
              <span>{employee.segment}</span>
              <span>•</span>
              <span>{employee.equipe}</span>
              {employee.ligne && (
                <>
                  <span>•</span>
                  <span>{employee.ligne}</span>
                </>
              )}
              <span>•</span>
              <span className="font-semibold text-slate-800">
                {L(lang, 'Poste principal', 'Primary station', 'المنصب الرئيسي')} :{' '}
                {currentWs ? `${currentWs.code} — ${lang === 'ar' ? currentWs.intituleAr : currentWs.intituleFr}` : employee.postePrincipalId}
              </span>
              {employee.identifiantNationalMasque && (
                <>
                  <span>•</span>
                  <span className="font-mono">ID : {employee.identifiantNationalMasque}</span>
                </>
              )}
            </div>
            {employee.recrueOrigineId && (
              <div className="text-[11px] text-blue-800 font-medium">
                {L(
                  lang,
                  `Origine : passerelle recrue qualifiée (${employee.recrueOrigineId}${employee.qualificationDecisionSnapshotOrigineId ? ` • instantané ${employee.qualificationDecisionSnapshotOrigineId}` : ''})`,
                  `Source: qualified recruit bridge (${employee.recrueOrigineId}${employee.qualificationDecisionSnapshotOrigineId ? ` • snapshot ${employee.qualificationDecisionSnapshotOrigineId}` : ''})`,
                  `المصدر: جسر مجند مؤهل (${employee.recrueOrigineId})`
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
            aria-label={L(lang, 'Fermer', 'Close', 'إغلاق')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Onglets internes */}
        <div className="px-5 pt-3 border-b border-slate-200 flex flex-wrap gap-2 bg-white">
          {(
            [
              { id: 'competencies', icon: Layers, label: L(lang, 'Compétences & Versions', 'Competencies & Versions', 'الكفاءات والنسخ') },
              { id: 'qualifications', icon: Award, label: L(lang, 'Qualifications Poste & Cycles', 'Workstation Qualifications & Cycles', 'تأهيل المناصب والدورات') },
              { id: 'mobility', icon: ArrowRightLeft, label: L(lang, 'Mobilité & Affectation', 'Mobility & Assignment', 'التنقل والتوجيه') },
              { id: 'history', icon: History, label: L(lang, `Historique (${empAssignments.length})`, `History (${empAssignments.length})`, `السجل (${empAssignments.length})`) }
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[44px] px-3.5 py-2 text-xs font-bold border-b-2 flex items-center gap-2 cursor-pointer transition-colors ${
                  active
                    ? 'border-blue-700 text-blue-800'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Corps scrollable */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {feedback && (
            <div
              role="alert"
              className={`p-3 rounded-lg border text-xs font-medium flex items-center justify-between gap-2 ${
                feedback.type === 'error'
                  ? 'bg-rose-50 border-rose-300 text-rose-900'
                  : 'bg-emerald-50 border-emerald-300 text-emerald-900'
              }`}
            >
              <span>{feedback.text}</span>
              <button type="button" onClick={() => setFeedback(null)} className="font-bold cursor-pointer">
                ×
              </button>
            </div>
          )}

          {/* ONGLET 1 : COMPÉTENCES & VERSIONS */}
          {activeTab === 'competencies' && (
            <div className="space-y-5">
              {/* Formulaire nouvelle version */}
              <form
                onSubmit={handleCreateAssessment}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Plus className="w-4 h-4 text-blue-700" />
                    <span>
                      {L(
                        lang,
                        'Enregistrer une nouvelle version d’évaluation (sans écraser l’historique)',
                        'Record a new assessment version (never overwrites history)',
                        'تسجيل نسخة تقييم جديدة (دون مسح السجل السابق)'
                      )}
                    </span>
                  </h3>
                  <span className="text-[11px] text-slate-500">
                    {L(lang, 'Rôle simulé', 'Simulated role', 'الدور المحاكى')} :{' '}
                    <strong>{getRoleLabel(currentUser.role, lang)}</strong>
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      {L(lang, 'Compétence', 'Competency', 'الكفاءة')}
                    </label>
                    <select
                      value={assessCompId}
                      onChange={(e) => setAssessCompId(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800"
                    >
                      {competencyDefinitions.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code} — {c.libelle[lang] || c.libelle.fr}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      {L(lang, 'Niveau (échelle provisoire)', 'Level (provisional scale)', 'المستوى')}
                    </label>
                    <select
                      value={String(assessLevel)}
                      onChange={(e) =>
                        setAssessLevel(
                          e.target.value === 'NON_EVALUE'
                            ? 'NON_EVALUE'
                            : (Number(e.target.value) as EvaluationValue)
                        )
                      }
                      className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-800 tabular-nums"
                    >
                      {EVALUATION_VALUES.map((val) => (
                        <option key={String(val)} value={String(val)}>
                          {val === 'NON_EVALUE'
                            ? L(lang, 'NON_EVALUE (non évalué)', 'NOT EVALUATED', 'غير مقيّم')
                            : `${val} %`}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      {L(lang, 'Date d’évaluation', 'Assessment date', 'تاريخ التقييم')}
                    </label>
                    <input
                      type="date"
                      value={assessDate}
                      onChange={(e) => setAssessDate(e.target.value)}
                      required
                      className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-mono text-slate-800"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      {L(lang, 'Cycle de validité', 'Validity cycle', 'دورة الصلاحية')}
                    </label>
                    <select
                      value={assessPeriodicity}
                      onChange={(e) => setAssessPeriodicity(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800"
                    >
                      <option value="">
                        {L(lang, 'Hériter (poste / défaut global)', 'Inherit (station / global default)', 'توريث (المنصب / الافتراضي)')}
                      </option>
                      {ALLOWED_REEVALUATION_PERIODICITIES.map((m) => (
                        <option key={m} value={m}>
                          {m} {L(lang, 'mois', 'months', 'أشهر')}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-7">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      {L(lang, 'Observation évaluateur', 'Assessor observation', 'ملاحظة المقيّم')}
                    </label>
                    <input
                      type="text"
                      value={assessComment}
                      onChange={(e) => setAssessComment(e.target.value)}
                      placeholder={L(
                        lang,
                        'Observations factuelles sur le geste ou la maîtrise...',
                        'Factual observations on gesture or mastery...',
                        'ملاحظات واقعية حول الأداء...'
                      )}
                      className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
                    />
                  </div>
                  <div className="sm:col-span-3 flex items-center gap-2 min-h-[44px]">
                    <input
                      id="emp-assess-coval"
                      type="checkbox"
                      checked={assessCoValReq}
                      onChange={(e) => setAssessCoValReq(e.target.checked)}
                      className="w-4 h-4 accent-blue-700"
                    />
                    <label htmlFor="emp-assess-coval" className="text-xs text-slate-700 font-medium">
                      {L(lang, 'Co-validation Qualité requise', 'Quality co-validation required', 'مصادقة الجودة مطلوبة')}
                    </label>
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full min-h-[44px] px-4 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                    >
                      {L(lang, 'Enregistrer', 'Save', 'حفظ')}
                    </button>
                  </div>
                </div>
              </form>

              {/* Liste des compétences et de leur historique */}
              <div className="space-y-3">
                {competencyDefinitions.map((comp) => {
                  const history = getAssessmentHistory(empAssessments, employee.id, comp.id);
                  const latest = history[0];
                  return (
                    <div
                      key={comp.id}
                      className="rounded-xl border border-slate-200 bg-white overflow-hidden"
                    >
                      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-mono text-xs font-bold text-slate-500 ltr:mr-2 rtl:ml-2">
                            {comp.code}
                          </span>
                          <span className="text-sm font-bold text-slate-900">
                            {comp.libelle[lang] || comp.libelle.fr}
                          </span>
                          <span className="text-[11px] text-slate-500 ltr:ml-2 rtl:mr-2">
                            (v{comp.version})
                          </span>
                        </div>
                        <div className="text-xs font-bold tabular-nums">
                          {!latest ? (
                            <span className="text-slate-500">
                              {L(lang, 'Non évaluée', 'Not evaluated', 'غير مقيّمة')}
                            </span>
                          ) : latest.niveau === 'NON_EVALUE' ? (
                            <span className="text-slate-600">NON_EVALUE</span>
                          ) : (
                            <span className="text-blue-800">
                              {latest.niveau} % • v{latest.versionEvaluation}
                            </span>
                          )}
                        </div>
                      </div>

                      {history.length === 0 ? (
                        <div className="p-3 text-xs text-slate-500">
                          {L(lang, 'Aucune évaluation enregistrée pour cette compétence.', 'No assessment recorded for this competency.', 'لا يوجد أي تقييم مسجل لهذه الكفاءة.')}
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-100">
                          {history.map((a) => {
                            const needsCoVal =
                              a.coValidationQualiteRequise &&
                              a.coValidationQualite?.statut !== 'CO_VALIDEE';
                            return (
                              <div key={a.id} className="p-3 text-xs flex flex-col gap-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-2 tabular-nums">
                                    <span className="font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-800">
                                      v{a.versionEvaluation}
                                    </span>
                                    <span className="font-bold text-slate-900">
                                      {a.niveau === 'NON_EVALUE' ? 'NON_EVALUE' : `${a.niveau} %`}
                                    </span>
                                    <span className="text-slate-500">• {a.statut}</span>
                                    <span className="text-slate-600 font-mono">
                                      {L(lang, 'Éval.', 'Eval.', 'تقييم')} {a.dateEvaluation}
                                    </span>
                                    {a.dateExpiration && (
                                      <span className="text-slate-600 font-mono">
                                        → {L(lang, 'Éch.', 'Due', 'الاستحقاق')} {a.dateExpiration}
                                      </span>
                                    )}
                                    <span className="text-slate-500">
                                      ({a.evaluateurNom} — {getRoleLabel(a.evaluateurRole, lang)})
                                    </span>
                                  </div>
                                  {a.coValidationQualiteRequise && (
                                    <span
                                      className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                                        a.coValidationQualite?.statut === 'CO_VALIDEE'
                                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                          : a.coValidationQualite?.statut === 'REFUSEE'
                                          ? 'bg-rose-50 border-rose-300 text-rose-800'
                                          : 'bg-amber-50 border-amber-300 text-amber-900'
                                      }`}
                                    >
                                      {L(lang, 'Qualité', 'Quality', 'الجودة')} :{' '}
                                      {a.coValidationQualite?.statut || 'EN_ATTENTE_QUALITE'}
                                    </span>
                                  )}
                                </div>
                                {a.commentaire && (
                                  <p className="text-slate-600">{a.commentaire}</p>
                                )}
                                {needsCoVal && (currentUser.role === 'QUALITE' || currentUser.role === 'ADMIN') && (
                                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
                                    <input
                                      type="text"
                                      value={coValComment}
                                      onChange={(e) => setCoValComment(e.target.value)}
                                      placeholder={L(lang, 'Commentaire co-validation Qualité...', 'Quality co-validation comment...', 'ملاحظة مصادقة الجودة...')}
                                      className="flex-1 min-w-[200px] min-h-[38px] px-2.5 rounded-lg border border-slate-300 text-xs"
                                    />
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleCoValidateAssessment(a.id, 'CO_VALIDEE')}
                                      className="min-h-[38px] px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                                    >
                                      {L(lang, 'Co-valider Qualité (démo)', 'Quality Co-validate (demo)', 'مصادقة الجودة (تجريبي)')}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleCoValidateAssessment(a.id, 'REFUSEE')}
                                      className="min-h-[38px] px-3 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-bold cursor-pointer"
                                    >
                                      {L(lang, 'Refuser', 'Refuse', 'رفض')}
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ONGLET 2 : QUALIFICATIONS PAR POSTE & PÉRIODICITÉ */}
          {activeTab === 'qualifications' && (
            <div className="space-y-4">
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2">
                <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">{PROVISIONAL_PERIODICITY_NOTICE[lang]}</div>
                  <div className="text-[11px] text-amber-900 mt-0.5">{DEMO_VISA_NOTICE[lang]}</div>
                </div>
              </div>

              {/* Sélecteur de poste à examiner / qualifier */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-600">
                  {L(lang, 'Poste examiné :', 'Workstation:', 'المنصب:')}
                </span>
                {relatedWorkstationIds.map((wsId) => {
                  const ws = wsById.get(wsId);
                  if (!ws) return null;
                  const active = selectedQualWsId === wsId;
                  return (
                    <button
                      key={wsId}
                      type="button"
                      onClick={() => setSelectedQualWsId(wsId)}
                      className={`min-h-[40px] px-3 rounded-lg border text-xs font-bold cursor-pointer ${
                        active
                          ? 'bg-blue-700 text-white border-blue-700'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {ws.code}
                      {wsId === employee.postePrincipalId &&
                        ` (${L(lang, 'Poste principal', 'Primary', 'رئيسي')})`}
                    </button>
                  );
                })}
                <select
                  value={selectedQualWsId}
                  onChange={(e) => setSelectedQualWsId(e.target.value)}
                  className="min-h-[40px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-700"
                  aria-label={L(lang, 'Autre poste', 'Other workstation', 'منصب آخر')}
                >
                  {workstations.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} — {lang === 'ar' ? w.intituleAr : w.intituleFr}
                    </option>
                  ))}
                </select>
              </div>

              {evaluatedTargetQual && targetQualWs && (
                <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        {targetQualWs.code} — {lang === 'ar' ? targetQualWs.intituleAr : targetQualWs.intituleFr}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        {L(lang, 'Périodicité effective', 'Effective periodicity', 'الدورية المطبقة')} :{' '}
                        <strong className="text-slate-800">{evaluatedTargetQual.dueInfo.periodicityMonths} {L(lang, 'mois', 'months', 'أشهر')}</strong>{' '}
                        ({evaluatedTargetQual.dueInfo.periodicitySource}) •{' '}
                        {L(lang, 'Prochaine réévaluation', 'Next reevaluation', 'إعادة التقييم القادمة')} :{' '}
                        <strong className="font-mono text-slate-800">
                          {evaluatedTargetQual.dueInfo.dueDate || L(lang, 'Non planifiée', 'Unscheduled', 'غير مجدولة')}
                        </strong>{' '}
                        ({getDueDateStatusLabel(evaluatedTargetQual.dueInfo.status, lang)})
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2.5 py-1 rounded-lg border text-xs font-bold flex items-center gap-1.5 ${
                          evaluatedTargetQual.effectiveStatus === 'ACTIVE'
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                            : evaluatedTargetQual.effectiveStatus === 'EXPIREE' ||
                              evaluatedTargetQual.effectiveStatus === 'SUSPENDUE' ||
                              evaluatedTargetQual.effectiveStatus === 'RETIREE'
                            ? 'bg-rose-50 border-rose-300 text-rose-900'
                            : 'bg-amber-50 border-amber-300 text-amber-950'
                        }`}
                      >
                        {evaluatedTargetQual.effectiveStatus === 'ACTIVE' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-amber-700" />
                        )}
                        <span>{getEmployeeQualificationStatusLabel(evaluatedTargetQual.effectiveStatus, lang)}</span>
                      </span>
                    </div>
                  </div>

                  {/* Compétences requises pour ce poste */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      {L(lang, 'Compétences requises sur ce poste', 'Required competencies for this workstation', 'الكفاءات المطلوبة لهذا المنصب')}
                    </h4>
                    {evaluatedTargetQual.competencyItems.length === 0 ? (
                      <div className="text-xs text-slate-500">
                        {L(lang, 'Aucune compétence configurée sur ce poste.', 'No competencies configured on this workstation.', 'لا توجد كفاءات مكونة لهذا المنصب.')}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {evaluatedTargetQual.competencyItems.map((item) => (
                          <div
                            key={item.competencyId}
                            className={`p-3 rounded-lg border text-xs flex items-start justify-between gap-2 ${
                              item.checkState === 'CONFORME'
                                ? 'bg-emerald-50/50 border-emerald-200'
                                : 'bg-rose-50/50 border-rose-200'
                            }`}
                          >
                            <div>
                              <div className="font-bold text-slate-900">
                                {item.competencyCode} — {item.competencyLabel[lang] || item.competencyLabel.fr}
                              </div>
                              <div className="text-[11px] text-slate-600 mt-0.5">
                                {lang === 'ar' ? item.detailAr : lang === 'en' ? item.detailEn : item.detailFr}
                              </div>
                            </div>
                            <span className="font-mono font-bold text-slate-800 shrink-0 tabular-nums">
                              {item.niveauActuel === 'NON_EVALUE' ? '—' : `${item.niveauActuel} %`}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Points bloquants */}
                  {evaluatedTargetQual.blockingReasonsFr.length > 0 && (
                    <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-1">
                      <div className="font-bold flex items-center gap-1.5">
                        <XCircle className="w-4 h-4 text-rose-700" />
                        <span>
                          {L(lang, 'Points bloquants avant activation', 'Blocking points before activation', 'نقاط المنع قبل التفعيل')}
                        </span>
                      </div>
                      <ul className="list-disc ltr:pl-5 rtl:pr-5 space-y-0.5">
                        {(lang === 'ar'
                          ? evaluatedTargetQual.blockingReasonsAr
                          : lang === 'en'
                          ? evaluatedTargetQual.blockingReasonsEn
                          : evaluatedTargetQual.blockingReasonsFr
                        ).map((reason, idx) => (
                          <li key={idx}>{reason}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Visas humains de démonstration & décision */}
                  <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-blue-700" />
                        <span>
                          {L(lang, 'Visas de démonstration & décision humaine', 'Demo visas & human decision', 'التأشيرات التجريبية والقرار البشري')}
                        </span>
                      </span>
                      <div className="flex items-center gap-2 text-xs">
                        <span className="text-slate-600 font-semibold">
                          {L(lang, 'Cycle individuel :', 'Individual cycle:', 'الدورة الفردية:')}
                        </span>
                        {([null, 3, 6, 12] as Array<ReevaluationPeriodicityMonths | null>).map((p) => {
                          const isSelected =
                            (p === null && storedQualForTarget?.periodiciteReevaluationMois === undefined) ||
                            storedQualForTarget?.periodiciteReevaluationMois === p;
                          return (
                            <button
                              key={String(p)}
                              type="button"
                              disabled={busy}
                              onClick={() => handleQualDecision('CONFIGURER_PERIODICITE', p)}
                              className={`min-h-[34px] px-2.5 rounded border text-xs font-bold cursor-pointer tabular-nums ${
                                isSelected
                                  ? 'bg-blue-700 text-white border-blue-700'
                                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                              }`}
                            >
                              {p === null ? L(lang, 'Hérité', 'Inherited', 'موروث') : `${p}m`}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={qualComment}
                        onChange={(e) => setQualComment(e.target.value)}
                        placeholder={L(lang, 'Commentaire / motif du visa ou de la décision...', 'Visa or decision comment/reason...', 'تعليق أو سبب التأشيرة/القرار...')}
                        className="min-h-[42px] px-3 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-slate-500 shrink-0" />
                        <input
                          type="date"
                          value={qualDateObtention}
                          onChange={(e) => setQualDateObtention(e.target.value)}
                          className="flex-1 min-h-[42px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-mono"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {(
                        [
                          'VALIDATION_FORMATEUR',
                          'CO_VALIDATION_QUALITE',
                          'VALIDATION_PRODUCTION'
                        ] as const
                      ).map((visaType) => {
                        const existing = storedQualForTarget?.validationsPresentes.find(
                          (v) => v.typeVisa === visaType && v.decision === 'ACCORDE'
                        );
                        return (
                          <button
                            key={visaType}
                            type="button"
                            disabled={busy}
                            onClick={() => handleRecordQualVisa(visaType, 'ACCORDE')}
                            className={`min-h-[40px] px-3 rounded-lg border text-xs font-bold cursor-pointer flex items-center gap-1.5 ${
                              existing
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                                : 'bg-white border-slate-300 hover:bg-slate-100 text-slate-800'
                            }`}
                          >
                            {existing ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" /> : <Clock className="w-3.5 h-3.5 text-slate-500" />}
                            <span>{visaType.replace(/_/g, ' ')}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
                      <button
                        type="button"
                        disabled={busy || !evaluatedTargetQual.canActivateQualification}
                        onClick={() => handleQualDecision('ACTIVER')}
                        className="min-h-[44px] px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-200 disabled:text-slate-500 text-white text-xs font-bold cursor-pointer"
                      >
                        {L(lang, 'Activer qualification poste', 'Activate workstation qualification', 'تفعيل تأهيل المنصب')}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleQualDecision('SUSPENDRE')}
                        className="min-h-[44px] px-3.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs font-bold cursor-pointer"
                      >
                        {L(lang, 'Suspendre', 'Suspend', 'تعليق')}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleQualDecision('RETIRER')}
                        className="min-h-[44px] px-3.5 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-900 text-xs font-bold cursor-pointer"
                      >
                        {L(lang, 'Retirer', 'Revoke', 'سحب')}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ONGLET 3 : MOBILITÉ & AFFECTATION */}
          {activeTab === 'mobility' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Changement de poste */}
              <form
                onSubmit={handleWorkstationChange}
                className="p-4 rounded-xl border border-slate-200 bg-white space-y-3"
              >
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <ArrowRightLeft className="w-4 h-4 text-blue-700" />
                  <span>{L(lang, 'Changement de poste principal', 'Change primary workstation', 'تغيير المنصب الرئيسي')}</span>
                </h3>
                <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                  {L(
                    lang,
                    'Règle métier : un changement de poste conserve les compétences individuelles et l’historique, mais ne transfère jamais automatiquement la qualification active de l’ancien poste.',
                    'Business rule: changing workstation preserves individual competencies and history, but never auto-transfers active qualification from the previous workstation.',
                    'قاعدة عمل: تغيير المنصب يحافظ على الكفاءات الفردية والسجل دون نقل تلقائي لتأهيل المنصب السابق.'
                  )}
                </p>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    {L(lang, 'Nouveau poste', 'New workstation', 'المنصب الجديد')}
                  </label>
                  <select
                    value={newWsId}
                    onChange={(e) => setNewWsId(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-xs"
                  >
                    {workstations.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.code} — {lang === 'ar' ? w.intituleAr : w.intituleFr} ({w.segment})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      {L(lang, 'Date d’effet', 'Effective date', 'تاريخ السريان')}
                    </label>
                    <input
                      type="date"
                      value={newDateEffet}
                      onChange={(e) => setNewDateEffet(e.target.value)}
                      required
                      className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      {L(lang, 'Nouvelle équipe', 'New team', 'الفريق الجديد')}
                    </label>
                    <input
                      type="text"
                      value={newEquipe}
                      onChange={(e) => setNewEquipe(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    {L(lang, 'Motif obligatoire', 'Mandatory reason', 'السبب الإلزامي')}
                  </label>
                  <input
                    type="text"
                    value={changeMotif}
                    onChange={(e) => setChangeMotif(e.target.value)}
                    required
                    minLength={3}
                    placeholder={L(lang, 'Ex. : renfort ligne 2 / polyvalence...', 'E.g., line 2 reinforcement / cross-training...', 'مثال: تعزيز الخط 2...')}
                    className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-xs"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[44px] rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                >
                  {L(lang, 'Enregistrer le changement de poste', 'Record workstation change', 'تسجيل تغيير المنصب')}
                </button>
              </form>

              {/* Édition équipe / segment / statut */}
              <form
                onSubmit={handleSaveAdminInfo}
                className="p-4 rounded-xl border border-slate-200 bg-white space-y-3"
              >
                <h3 className="text-sm font-bold text-slate-900">
                  {L(lang, 'Équipe, segment & statut employé', 'Team, segment & employee status', 'الفريق، القطاع وحالة الموظف')}
                </h3>
                <p className="text-xs text-slate-600">
                  {L(
                    lang,
                    'La mise à jour de l’équipe, du segment ou du statut administratif préserve intégralement l’historique des qualifications.',
                    'Updating team, segment, or status preserves the complete qualification history.',
                    'تحديث الفريق أو القطاع أو الحالة يحافظ على سجل التأهيلات بالكامل.'
                  )}
                </p>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    {L(lang, 'Équipe', 'Team', 'الفريق')}
                  </label>
                  <input
                    type="text"
                    value={editEquipe}
                    onChange={(e) => setEditEquipe(e.target.value)}
                    required
                    className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    {L(lang, 'Segment', 'Segment', 'القطاع')}
                  </label>
                  <input
                    type="text"
                    value={editSegment}
                    onChange={(e) => setEditSegment(e.target.value)}
                    required
                    className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    {L(lang, 'Statut employé', 'Employee status', 'حالة الموظف')}
                  </label>
                  <select
                    value={editStatut}
                    onChange={(e) => setEditStatut(e.target.value as EmployeeStatus)}
                    className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-xs"
                  >
                    {(['ACTIF', 'INACTIF', 'SORTI'] as const).map(
                      (st) => (
                        <option key={st} value={st}>
                          {getEmployeeStatusLabel(st, lang)}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                >
                  {L(lang, 'Enregistrer les modifications', 'Save changes', 'حفظ التعديلات')}
                </button>
              </form>
            </div>
          )}

          {/* ONGLET 4 : HISTORIQUE DES AFFECTATIONS */}
          {activeTab === 'history' && (
            <div className="space-y-2.5">
              {empAssignments.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 border border-slate-200 rounded-xl">
                  {L(lang, 'Aucun mouvement enregistré.', 'No assignment history recorded.', 'لا يوجد أي سجل تنقلات.')}
                </div>
              ) : (
                empAssignments.map((ev) => {
                  const prevWs = ev.ancienPosteId ? wsById.get(ev.ancienPosteId) : undefined;
                  const nextWs = wsById.get(ev.nouveauPosteId);
                  return (
                    <div
                      key={ev.id}
                      className="p-3.5 rounded-xl border border-slate-200 bg-white text-xs flex flex-col gap-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-800">{ev.dateEffet}</span>
                          <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[11px] font-bold text-slate-700">
                            {ev.typeMouvement}
                          </span>
                        </div>
                        <span className="text-slate-500">
                          {ev.auteurNom} ({getRoleLabel(ev.auteurRole, lang)})
                        </span>
                      </div>
                      <div className="text-slate-800 font-medium">
                        {prevWs ? `${prevWs.code} → ` : ''}
                        <strong>{nextWs ? `${nextWs.code} — ${nextWs.intituleFr}` : ev.nouveauPosteId}</strong>
                        {' • '}
                        {ev.nouveauSegment} / {ev.nouvelleEquipe}
                      </div>
                      <div className="text-slate-500">{ev.motif}</div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
