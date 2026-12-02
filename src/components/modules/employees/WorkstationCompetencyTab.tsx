/**
 * LEONI QualiTrack - Phase 5 : Vue par Poste (Couverture qualifiée vs Effectif présent & Périodicité)
 *
 * Distingue strictement :
 * - effectif présent affecté au poste
 * - effectif qualifié actif sur ce poste
 * Permet de configurer la périodicité par poste (3 / 6 / 12 mois ou défaut global provisoire)
 * sans jamais inventer de règle automatique fondée sur la criticité.
 */

import React, { useMemo, useState } from 'react';
import {
  Wrench,
  Users,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Info
} from 'lucide-react';
import { Language, UserProfile, Workstation } from '../../../types';
import {
  ALLOWED_REEVALUATION_PERIODICITIES,
  CompetencyDefinition,
  Employee,
  EmployeeCompetencyAssessment,
  EmployeePosteQualification,
  PROVISIONAL_PERIODICITY_NOTICE,
  ReevaluationPeriodicityMonths,
  getDueDateStatusLabel,
  getEmployeeQualificationStatusLabel
} from '../../../types/employees';
import { evaluateWorkstationCoverage } from '../../../engine/employeeCompetencyEngine';
import { repositoryInstance } from '../../../repositories/storageRepository';
import { L } from '../../../i18n/translations';

interface WorkstationCompetencyTabProps {
  workstations: Workstation[];
  employees: Employee[];
  competencyDefinitions: CompetencyDefinition[];
  assessments: EmployeeCompetencyAssessment[];
  qualifications: EmployeePosteQualification[];
  referenceDateYmd: string;
  globalPeriodicityMonths: ReevaluationPeriodicityMonths;
  soonThresholdDays: number;
  currentUser: UserProfile;
  lang: Language;
  onSelectEmployee: (emp: Employee) => void;
  onDataChanged: () => Promise<void>;
}

export const WorkstationCompetencyTab: React.FC<WorkstationCompetencyTabProps> = ({
  workstations,
  employees,
  competencyDefinitions,
  assessments,
  qualifications,
  referenceDateYmd,
  globalPeriodicityMonths,
  soonThresholdDays,
  currentUser,
  lang,
  onSelectEmployee,
  onDataChanged
}) => {
  const [selectedWsId, setSelectedWsId] = useState<string>(workstations[0]?.id || '');
  const [busyWsId, setBusyWsId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const canConfigurePolicy = [
    'ADMIN',
    'REFERENT_LEARNING',
    'QUALITE',
    'RESPONSABLE_PRODUCTION'
  ].includes(currentUser.role);

  const coverages = useMemo(
    () =>
      workstations.map((ws) =>
        evaluateWorkstationCoverage({
          workstation: ws,
          employees,
          competencyDefinitions,
          assessments,
          qualifications,
          referenceDateYmd,
          globalPeriodicityMonths,
          soonThresholdDays
        })
      ),
    [
      workstations,
      employees,
      competencyDefinitions,
      assessments,
      qualifications,
      referenceDateYmd,
      globalPeriodicityMonths,
      soonThresholdDays
    ]
  );

  const wsById = useMemo(() => new Map(workstations.map((w) => [w.id, w])), [workstations]);
  const selectedCoverage = coverages.find((c) => c.workstationId === selectedWsId) || coverages[0];
  const selectedWs = selectedCoverage ? wsById.get(selectedCoverage.workstationId) : undefined;
  const compById = useMemo(
    () => new Map(competencyDefinitions.map((c) => [c.id, c])),
    [competencyDefinitions]
  );

  const handleSetPeriodicity = async (
    ws: Workstation,
    value: ReevaluationPeriodicityMonths | null
  ) => {
    setBusyWsId(ws.id);
    setNotice(null);
    try {
      await repositoryInstance.updateWorkstationEmployeePolicy(
        ws.id,
        { periodiciteReevaluationMois: value },
        currentUser
      );
      setNotice(
        L(
          lang,
          `Périodicité de réévaluation mise à jour pour ${ws.code} : ${value ? `${value} mois` : `défaut global (${globalPeriodicityMonths} mois)`}.`,
          `Reevaluation periodicity updated for ${ws.code}: ${value ? `${value} months` : `global default (${globalPeriodicityMonths} months)`}.`,
          `تم تحديث دورية إعادة التقييم للمنصب ${ws.code}.`
        )
      );
      await onDataChanged();
    } finally {
      setBusyWsId(null);
    }
  };

  if (workstations.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
        {L(lang, 'Aucun poste de travail configuré sur ce site.', 'No workstation configured on this site.', 'لا يوجد أي منصب عمل مكون في هذا الموقع.')}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2">
        <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <span>{PROVISIONAL_PERIODICITY_NOTICE[lang]}</span>
      </div>

      {notice && (
        <div
          role="status"
          className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium"
        >
          {notice}
        </div>
      )}

      {/* Grille synthétique des postes */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {coverages.map((cov) => {
          const isSelected = selectedCoverage?.workstationId === cov.workstationId;
          return (
            <button
              key={cov.workstationId}
              type="button"
              onClick={() => setSelectedWsId(cov.workstationId)}
              className={`text-start p-4 rounded-xl border transition-colors cursor-pointer space-y-2.5 ${
                isSelected
                  ? 'bg-blue-50/70 border-blue-600'
                  : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-xs font-bold text-slate-500">
                    {cov.workstationCode} • {cov.segment}
                  </div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5">
                    {lang === 'ar' ? cov.workstationIntituleAr : cov.workstationIntituleFr}
                  </div>
                </div>
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 tabular-nums shrink-0">
                  {cov.periodicityMonths}m
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1 text-xs tabular-nums">
                <div className="p-2 rounded-lg bg-slate-50 border border-slate-200/80">
                  <div className="text-[11px] text-slate-500">
                    {L(lang, 'Présents sur poste', 'Assigned on station', 'المعينون بالمنصب')}
                  </div>
                  <div className="text-base font-bold text-slate-900">{cov.effectifPresentCount}</div>
                </div>
                <div className="p-2 rounded-lg bg-emerald-50/60 border border-emerald-200/80">
                  <div className="text-[11px] text-emerald-800">
                    {L(lang, 'Qualifiés actifs', 'Active qualified', 'مؤهلون نشطون')}
                  </div>
                  <div className="text-base font-bold text-emerald-900">
                    {cov.effectifQualifieActifCount}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 tabular-nums">
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                  {L(lang, 'À réévaluer / expirées', 'Due / expired', 'لإعادة التقييم')} :{' '}
                  <strong>{cov.qualificationsExpireesOuAReevaluerCount}</strong>
                </span>
                <span className="flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                  {L(lang, 'Compétences manquantes', 'Missing skills', 'كفاءات ناقصة')} :{' '}
                  <strong>{cov.employesAvecCompetencesManquantesCount}</strong>
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Détail du poste sélectionné */}
      {selectedCoverage && selectedWs && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-200">
            <div>
              <div className="flex items-center gap-2">
                <Wrench className="w-4 h-4 text-blue-700" />
                <h3 className="text-base font-bold text-slate-900">
                  {selectedCoverage.workstationCode} —{' '}
                  {lang === 'ar'
                    ? selectedCoverage.workstationIntituleAr
                    : selectedCoverage.workstationIntituleFr}
                </h3>
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {L(lang, 'Compétences requises', 'Required competencies', 'الكفاءات المطلوبة')} :{' '}
                {(selectedWs.competencesRequisesEmployes || []).length === 0
                  ? L(lang, 'Aucune', 'None', 'لا شيء')
                  : (selectedWs.competencesRequisesEmployes || [])
                      .map((r) => {
                        const c = compById.get(r.competencyId);
                        return `${c?.code || r.competencyId} (≥ ${r.niveauMinimalRequis}%${r.coValidationQualiteRequise ? ', Qualité' : ''})`;
                      })
                      .join(' • ')}
              </div>
            </div>

            {/* Configuration périodicité du poste */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-bold text-slate-600 ltr:mr-1 rtl:ml-1">
                {L(lang, 'Cycle réévaluation :', 'Reevaluation cycle:', 'دورة إعادة التقييم:')}
              </span>
              {([null, ...ALLOWED_REEVALUATION_PERIODICITIES] as Array<
                ReevaluationPeriodicityMonths | null
              >).map((val) => {
                const isSelected =
                  (val === null && selectedWs.periodiciteReevaluationMois === undefined) ||
                  selectedWs.periodiciteReevaluationMois === val;
                return (
                  <button
                    key={String(val)}
                    type="button"
                    disabled={!canConfigurePolicy || busyWsId === selectedWs.id}
                    onClick={() => handleSetPeriodicity(selectedWs, val)}
                    className={`min-h-[38px] px-3 rounded-lg border text-xs font-bold tabular-nums cursor-pointer disabled:opacity-50 ${
                      isSelected
                        ? 'bg-blue-700 text-white border-blue-700'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {val === null
                      ? L(lang, `Défaut (${globalPeriodicityMonths}m)`, `Default (${globalPeriodicityMonths}m)`, `افتراضي (${globalPeriodicityMonths}ش)`)
                      : `${val} ${L(lang, 'mois', 'm', 'أشهر')}`}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tableau des employés affectés à ce poste */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Users className="w-4 h-4" />
              <span>
                {L(
                  lang,
                  `Employés affectés au poste (${selectedCoverage.assignedEmployees.length})`,
                  `Employees assigned to workstation (${selectedCoverage.assignedEmployees.length})`,
                  `الموظفون المعينون بالمنصب (${selectedCoverage.assignedEmployees.length})`
                )}
              </span>
            </h4>

            {selectedCoverage.assignedEmployees.length === 0 ? (
              <div className="p-4 text-xs text-slate-500 bg-slate-50 rounded-lg border border-slate-200">
                {L(lang, 'Aucun employé actif affecté en poste principal sur ce poste.', 'No active employee assigned to this workstation.', 'لا يوجد أي موظف نشط معين في هذا المنصب.')}
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-xs text-start border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-600">
                    <tr>
                      <th className="p-2.5 text-start">{L(lang, 'Employé', 'Employee', 'الموظف')}</th>
                      <th className="p-2.5 text-start">{L(lang, 'Équipe', 'Team', 'الفريق')}</th>
                      <th className="p-2.5 text-start">{L(lang, 'Qualification poste', 'Station qual.', 'تأهيل المنصب')}</th>
                      <th className="p-2.5 text-start">{L(lang, 'Prochaine rééval.', 'Next due', 'إعادة التقييم')}</th>
                      <th className="p-2.5 text-start">{L(lang, 'Points d’attention', 'Attention points', 'ملاحظات')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedCoverage.assignedEmployees.map(({ employee, evaluation }) => (
                      <tr
                        key={employee.id}
                        onClick={() => onSelectEmployee(employee)}
                        className="hover:bg-slate-50 cursor-pointer"
                      >
                        <td className="p-2.5">
                          <div className="font-bold text-slate-900">
                            {employee.nom} {employee.prenom}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500">{employee.matricule}</div>
                        </td>
                        <td className="p-2.5 text-slate-700">{employee.equipe}</td>
                        <td className="p-2.5">
                          <span
                            className={`inline-flex items-center gap-1 font-bold ${
                              evaluation.effectiveStatus === 'ACTIVE'
                                ? 'text-emerald-800'
                                : evaluation.effectiveStatus === 'EXPIREE'
                                ? 'text-rose-800'
                                : 'text-amber-800'
                            }`}
                          >
                            {evaluation.effectiveStatus === 'ACTIVE' ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <AlertTriangle className="w-3.5 h-3.5" />
                            )}
                            {getEmployeeQualificationStatusLabel(evaluation.effectiveStatus, lang)}
                          </span>
                        </td>
                        <td className="p-2.5 font-mono tabular-nums">
                          <div>{evaluation.dueInfo.dueDate || '—'}</div>
                          <div className="text-[11px] font-sans text-slate-500">
                            {getDueDateStatusLabel(evaluation.dueInfo.status, lang)}
                          </div>
                        </td>
                        <td className="p-2.5 text-slate-600">
                          {evaluation.blockingReasonsFr.length === 0
                            ? L(lang, 'Conforme', 'Compliant', 'مطابق')
                            : (lang === 'ar'
                                ? evaluation.blockingReasonsAr
                                : lang === 'en'
                                ? evaluation.blockingReasonsEn
                                : evaluation.blockingReasonsFr)[0]}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Autres employés polyvalents qualifiés sur ce poste */}
          {selectedCoverage.otherQualifiedEmployees.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {L(
                  lang,
                  `Autres employés qualifiés sur ce poste (polyvalence / historique : ${selectedCoverage.otherQualifiedEmployees.length})`,
                  `Other qualified employees on this workstation (${selectedCoverage.otherQualifiedEmployees.length})`,
                  `موظفون آخرون مؤهلون لهذا المنصب (${selectedCoverage.otherQualifiedEmployees.length})`
                )}
              </h4>
              <div className="flex flex-wrap gap-2">
                {selectedCoverage.otherQualifiedEmployees.map(({ employee, evaluation }) => (
                  <button
                    key={employee.id}
                    type="button"
                    onClick={() => onSelectEmployee(employee)}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs text-slate-800 flex items-center gap-2 cursor-pointer"
                  >
                    <span className="font-bold">
                      {employee.nom} {employee.prenom}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">{employee.matricule}</span>
                    <span className="text-emerald-700 font-semibold">
                      ({getEmployeeQualificationStatusLabel(evaluation.effectiveStatus, lang)})
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
