/**
 * LEONI QualiTrack - Phase 3A : Décision de Qualification Production & Visas Formalisés
 *
 * Principes impératifs :
 * - Sépare strictement « parcours d'intégration validé » (`RecruitLifecycle`) et
 *   « qualification production LEONI » (`ProductionQualificationStatus`).
 * - Affiche les données manquantes et points bloquants AVANT les boutons de décision.
 * - Aucun PIN, aucune donnée fabriquée (`|| 98`, `>= 20`, `'Rachid Amrani'`), aucune auto-signature.
 * - Chaque visa est explicitement identifié comme « Visa de démonstration non authentifié ».
 * - Détecte l'obsolescence des visas après modification des données.
 * - Produit un instantané immuable `QualificationDecisionSnapshot` prêt pour le futur passeport.
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  Award,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ShieldCheck,
  Unlock,
  Clock,
  Printer,
  ChevronRight,
  Ban,
  RotateCcw,
  FileCheck2,
  History,
  Info,
  Lock,
  UserPlus
} from 'lucide-react';
import { Recruit, UserProfile, Language, SystemParameter, PracticalExerciseAttempt } from '../../../types';
import {
  CompetencyDefinition,
  Employee,
  RECRUIT_TO_EMPLOYEE_BRIDGE_NOTICE
} from '../../../types/employees';
import { extractCompatiblePracticalProofsForBridge } from '../../../engine/employeeCompetencyEngine';
import {
  DEMO_VISA_NOTICE,
  QualificationDecisionSnapshot,
  QualificationEligibilityResult,
  RequiredVisaEvaluation,
  TECHNICAL_INTEGRITY_HASH_NOTICE,
  ValidationRightsMatrix
} from '../../../types/qualification';
import {
  TRANSLATIONS,
  L,
  formatDateDisplay,
  getTypologyLabel,
  getRoleLabel,
  maskCIN
} from '../../../i18n/translations';
import { SeparatedQualificationBadges } from '../../common/RecruitStatusBadge';
import {
  QualificationEligibilityEngine,
  isRoleAuthorizedForAction,
  resolveRecruitLifecycleAndQualification
} from '../../../engine/qualificationEligibilityEngine';
import { PROVISIONAL_SCALE_BANNER_TEXT } from '../../../types/evaluationScale';
import { repositoryInstance } from '../../../repositories/storageRepository';

interface QualificationDecisionTabProps {
  recruits: Recruit[];
  currentUser: UserProfile;
  parameters: SystemParameter[];
  lang: Language;
  onRefreshParent: () => Promise<void>;
  onOpenPassport: (recruit: Recruit, snapshotId?: string) => void;
  onSelectRecruit: (recruit: Recruit) => void;
}

export const QualificationDecisionTab: React.FC<QualificationDecisionTabProps> = ({
  recruits,
  currentUser,
  lang,
  onRefreshParent,
  onOpenPassport,
  onSelectRecruit
}) => {
  const t = TRANSLATIONS[lang];

  const candidates = recruits.filter((r) => !r.estArchive);
  const [selectedRecruitId, setSelectedRecruitId] = useState<string>(candidates[0]?.id || '');
  const selectedRecruit = recruits.find((r) => r.id === selectedRecruitId) || candidates[0];

  const [eligibility, setEligibility] = useState<QualificationEligibilityResult | null>(null);
  const [snapshots, setSnapshots] = useState<QualificationDecisionSnapshot[]>([]);
  const [matrix, setMatrix] = useState<ValidationRightsMatrix | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Actions formulaires
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'warning'; text: string } | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Commentaire visa / refus / révocation
  const [visaActionModal, setVisaActionModal] = useState<{
    mode: 'ACCORDE' | 'REFUSE' | 'REVOQUE';
    visa: RequiredVisaEvaluation;
    comment: string;
  } | null>(null);

  // Validation parcours (distincte de qualification production)
  const [pathwayComment, setPathwayComment] = useState('');

  // Décision finale production
  const [decisionOutcome, setDecisionOutcome] = useState<'QUALIFIEE_PRODUCTION' | 'NON_QUALIFIEE'>(
    'QUALIFIEE_PRODUCTION'
  );
  const [decisionComment, setDecisionComment] = useState('');
  const [motifRefus, setMotifRefus] = useState('');
  const [planAction, setPlanAction] = useState('');
  const [prolongationJours, setProlongationJours] = useState<number>(14);

  // Dérogation honnête (uniquement si canQualifyWithDerogation)
  const [showDerogationModal, setShowDerogationModal] = useState(false);
  const [hasDerogation, setHasDerogation] = useState(false);
  const [derogationMotif, setDerogationMotif] = useState('');
  const [derogationDays, setDerogationDays] = useState(7);

  // Réouverture d'un snapshot clôturé
  const [reopenTargetId, setReopenTargetId] = useState<string | null>(null);
  const [reopenMotif, setReopenMotif] = useState('');

  // Phase 5 : Passerelle contrôlée recrue qualifiée production -> employé en poste
  const [linkedEmployee, setLinkedEmployee] = useState<Employee | null>(null);
  const [showBridgeModal, setShowBridgeModal] = useState(false);
  const [bridgeEquipe, setBridgeEquipe] = useState('Matin A');
  const [bridgeMatricule, setBridgeMatricule] = useState('');
  const [bridgeDateEntree, setBridgeDateEntree] = useState(() => new Date().toISOString().slice(0, 10));
  const [bridgeEligibleProofs, setBridgeEligibleProofs] = useState<
    Array<{
      attempt: PracticalExerciseAttempt;
      competency: CompetencyDefinition;
      niveau: number;
    }>
  >([]);
  const [selectedBridgeAttemptIds, setSelectedBridgeAttemptIds] = useState<string[]>([]);

  const loadDossier = useCallback(async (recruitId: string) => {
    setIsLoading(true);
    try {
      const [elig, snaps, mat, empPage] = await Promise.all([
        repositoryInstance.evaluateQualificationEligibility(recruitId),
        repositoryInstance.getQualificationDecisionSnapshots(recruitId),
        repositoryInstance.getValidationRightsMatrix(),
        repositoryInstance.getAllEmployees({ page: 1, pageSize: 10000 })
      ]);
      setEligibility(elig);
      setSnapshots(snaps);
      setMatrix(mat);
      setLinkedEmployee(empPage.data.find((e) => e.recrueOrigineId === recruitId) || null);
    } catch (e: unknown) {
      setNotice({
        type: 'error',
        text: e instanceof Error ? e.message : String(e)
      });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedRecruit?.id) return;
    setHasDerogation(false);
    setDerogationMotif('');
    setNotice(null);
    setShowBridgeModal(false);
    loadDossier(selectedRecruit.id);
  }, [selectedRecruit?.id, loadDossier]);

  const handleOpenBridgeModal = async () => {
    if (!selectedRecruit) return;
    setBusyAction('open_bridge');
    try {
      const [attempts, compDefs] = await Promise.all([
        repositoryInstance.getPracticalExerciseAttempts({ recrueId: selectedRecruit.id }),
        repositoryInstance.getCompetencyDefinitions()
      ]);
      const todayYmd = new Date().toISOString().slice(0, 10);
      const compatible = extractCompatiblePracticalProofsForBridge({
        attempts,
        competencyDefinitions: compDefs,
        referenceDateYmd: todayYmd
      });
      const proofs = compatible.map((c) => ({
        attempt: c.attempt,
        competency: c.competency,
        niveau: c.derivedLevel
      }));

      setBridgeEligibleProofs(proofs);
      setSelectedBridgeAttemptIds(proofs.map((p) => p.attempt.id));
      setBridgeMatricule(selectedRecruit.matricule || '');
      setBridgeEquipe('Matin A');
      setBridgeDateEntree(todayYmd);
      setShowBridgeModal(true);
    } catch (e: unknown) {
      setNotice({
        type: 'error',
        text: e instanceof Error ? e.message : String(e)
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmBridgeToEmployee = async () => {
    if (!selectedRecruit) return;
    setBusyAction('bridge_employee');
    setNotice(null);
    try {
      const result = await repositoryInstance.convertQualifiedRecruitToEmployee(
        {
          recruitId: selectedRecruit.id,
          equipe: bridgeEquipe.trim() || 'Matin A',
          matricule: bridgeMatricule.trim() || undefined,
          dateDebutPoste: bridgeDateEntree,
          selectedPracticalAttemptIds: selectedBridgeAttemptIds,
          referenceDateYmd: bridgeDateEntree
        },
        currentUser
      );
      setShowBridgeModal(false);
      setLinkedEmployee(result.employee);
      setNotice({
        type: 'success',
        text: L(
          lang,
          `Profil employé ${result.employee.matricule} créé (${result.importedAssessments.length} preuve(s) pratique(s) compatible(s) reprise(s)). Le dossier recrue et son passeport restent intacts.`,
          `Employee profile ${result.employee.matricule} created (${result.importedAssessments.length} compatible practical proof(s) carried over). Recruit record and passport remain unchanged.`,
          `تم إنشاء ملف الموظف ${result.employee.matricule} بنجاح دون تعديل ملف المستفيد أو جواز التأهيل.`
        )
      });
      await onRefreshParent();
    } catch (e: unknown) {
      setNotice({
        type: 'error',
        text: e instanceof Error ? e.message : String(e)
      });
    } finally {
      setBusyAction(null);
    }
  };

  if (!selectedRecruit) {
    return (
      <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center text-slate-500">
        {L(lang, 'Aucune recrue disponible pour le suivi de qualification.', 'No recruit available for qualification tracking.')}
      </div>
    );
  }

  const workstationNature = eligibility?.workstationNature || selectedRecruit.workstationNature || 'INITIAL';

  const canValidatePathway = [
    'ADMIN',
    'REFERENT_LEARNING',
    'FORMATEUR_TERRAIN',
    'RESPONSABLE_PRODUCTION',
    'QUALITE'
  ].includes(currentUser.role);

  const canGrantDerogation = matrix
    ? isRoleAuthorizedForAction(matrix, workstationNature, 'DEROGATION_QUALIFICATION', currentUser.role)
    : false;

  const canReopen = matrix
    ? isRoleAuthorizedForAction(matrix, workstationNature, 'REOUVERTURE_QUALIFICATION', currentUser.role)
    : false;

  const authorityCheck =
    eligibility && matrix
      ? QualificationEligibilityEngine.checkFinalDecisionAuthority({
          matrix,
          workstationNature,
          authorRole: currentUser.role,
          authorMatricule: currentUser.matricule,
          eligibility
        })
      : { allowed: false, reasonFr: '', reasonEn: '' };

  const handleSubmitVisaAction = async () => {
    if (!visaActionModal) return;
    const { mode, visa, comment } = visaActionModal;

    if ((mode === 'REFUSE' || mode === 'REVOQUE') && !comment.trim()) {
      setNotice({
        type: 'error',
        text: L(lang, 'Un motif explicite est obligatoire pour un refus ou une révocation.', 'An explicit reason is mandatory for refusal or revocation.')
      });
      return;
    }

    setBusyAction(`visa-${visa.action}`);
    try {
      if (mode === 'REVOQUE' && visa.dernierEnregistrement) {
        await repositoryInstance.revokeRoleValidation(
          visa.dernierEnregistrement.id,
          comment.trim(),
          currentUser
        );
        setNotice({
          type: 'warning',
          text: L(
            lang,
            'Visa de démonstration révoqué (historique conservé). Un nouveau visa est désormais requis.',
            'Demo visa revoked (history preserved). A new visa is now required.'
          )
        });
      } else {
        await repositoryInstance.recordRoleValidation(
          {
            recrueId: selectedRecruit.id,
            objetType: visa.objetType,
            objetId: visa.objetId,
            objetVersion: visa.objetVersion,
            typeValidation: visa.action,
            decision: mode === 'REFUSE' ? 'REFUSE' : 'ACCORDE',
            commentaire: comment.trim()
          },
          currentUser
        );
        setNotice({
          type: mode === 'REFUSE' ? 'warning' : 'success',
          text:
            mode === 'REFUSE'
              ? L(lang, 'Refus motivé consigné (Visa de démonstration non authentifié).', 'Motivated refusal recorded (Unauthenticated demo visa).')
              : L(lang, 'Visa de démonstration non authentifié enregistré.', 'Unauthenticated demo visa recorded.')
        });
      }
      setVisaActionModal(null);
      await onRefreshParent();
      await loadDossier(selectedRecruit.id);
    } catch (e: unknown) {
      setNotice({
        type: 'error',
        text: e instanceof Error ? e.message : String(e)
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleValidatePathway = async () => {
    setBusyAction('pathway');
    try {
      await repositoryInstance.markIntegrationPathwayValidated(
        selectedRecruit.id,
        pathwayComment.trim(),
        currentUser
      );
      setPathwayComment('');
      setNotice({
        type: 'success',
        text: L(
          lang,
          'Parcours d’intégration marqué PARCOURS_VALIDE. Attention : cela n’accorde pas la qualification production LEONI.',
          'Integration pathway marked PARCOURS_VALIDE. Note: this does NOT grant LEONI production qualification.'
        )
      });
      await onRefreshParent();
      await loadDossier(selectedRecruit.id);
    } catch (e: unknown) {
      setNotice({
        type: 'error',
        text: e instanceof Error ? e.message : String(e)
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleFinalizeProductionDecision = async () => {
    setBusyAction('finalize');
    try {
      const snapshot = await repositoryInstance.finalizeProductionQualificationDecision(
        {
          recrueId: selectedRecruit.id,
          decisionProduction: decisionOutcome,
          commentaire: decisionComment.trim(),
          estDerogation: decisionOutcome === 'QUALIFIEE_PRODUCTION' ? hasDerogation : false,
          motifDerogation: hasDerogation ? derogationMotif.trim() : undefined,
          dureeDerogationJours: hasDerogation ? derogationDays : undefined,
          motifRefus: decisionOutcome === 'NON_QUALIFIEE' ? motifRefus.trim() : undefined,
          planAction: decisionOutcome === 'NON_QUALIFIEE' ? planAction.trim() : undefined,
          prolongationJours: decisionOutcome === 'NON_QUALIFIEE' ? prolongationJours : undefined
        },
        currentUser
      );
      setHasDerogation(false);
      setDerogationMotif('');
      setDecisionComment('');
      setMotifRefus('');
      setPlanAction('');
      setNotice({
        type: 'success',
        text: L(
          lang,
          `Décision production « ${snapshot.decisionProduction} » consignée dans l’instantané immuable v${snapshot.versionDecision} (${snapshot.id}).`,
          `Production decision "${snapshot.decisionProduction}" recorded in immutable snapshot v${snapshot.versionDecision} (${snapshot.id}).`
        )
      });
      await onRefreshParent();
      await loadDossier(selectedRecruit.id);
    } catch (e: unknown) {
      setNotice({
        type: 'error',
        text: e instanceof Error ? e.message : String(e)
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleReopenSnapshot = async () => {
    if (!reopenTargetId || !reopenMotif.trim()) {
      setNotice({
        type: 'error',
        text: L(lang, 'Un motif de réouverture est obligatoire.', 'A reopening reason is mandatory.')
      });
      return;
    }
    setBusyAction('reopen');
    try {
      await repositoryInstance.reopenQualificationDecision(
        reopenTargetId,
        reopenMotif.trim(),
        currentUser
      );
      setReopenTargetId(null);
      setReopenMotif('');
      setNotice({
        type: 'warning',
        text: L(
          lang,
          'Dossier réouvert : l’instantané précédent reste immuable dans l’historique et une nouvelle version de décision a été ouverte.',
          'File reopened: the previous snapshot remains immutable in history and a new decision version has been opened.'
        )
      });
      await onRefreshParent();
      await loadDossier(selectedRecruit.id);
    } catch (e: unknown) {
      setNotice({
        type: 'error',
        text: e instanceof Error ? e.message : String(e)
      });
    } finally {
      setBusyAction(null);
    }
  };

  const canSubmitProductionDecision =
    Boolean(eligibility) &&
    authorityCheck.allowed &&
    (decisionOutcome === 'NON_QUALIFIEE'
      ? Boolean(motifRefus.trim() && planAction.trim())
      : Boolean(
          eligibility?.canQualifyProduction ||
            (eligibility?.canQualifyWithDerogation && hasDerogation && derogationMotif.trim())
        ));

  const renderVisaBadge = (status: RequiredVisaEvaluation['statutEffectif']) => {
    switch (status) {
      case 'ACCORDE':
        return (
          <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-300 font-mono text-[10px] font-bold">
            {L(lang, 'ACCORDÉ', 'GRANTED', 'ممنوح')}
          </span>
        );
      case 'REFUSE':
        return (
          <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-900 border border-rose-300 font-mono text-[10px] font-bold">
            {L(lang, 'REFUSÉ', 'REFUSED', 'مرفوض')}
          </span>
        );
      case 'OBSOLETE':
        return (
          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-950 border border-amber-300 font-mono text-[10px] font-bold">
            {L(lang, 'OBSOLÈTE', 'STALE', 'متقادم')}
          </span>
        );
      case 'REVOQUE':
        return (
          <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-900 border border-slate-300 font-mono text-[10px] font-bold">
            {L(lang, 'RÉVOQUÉ', 'REVOKED', 'مسحوب')}
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-300 font-mono text-[10px] font-bold">
            {L(lang, 'EN ATTENTE', 'PENDING', 'قيد الانتظار')}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Bandeau de transparence Prototype Phase 3A */}
      <div className="bg-amber-50 border border-amber-300 rounded-2xl p-3.5 text-xs text-amber-950 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <div className="font-bold">
            {L(
              lang,
              'Workflow de qualification Phase 3A — Visas de démonstration non authentifiés (aucun PIN, aucune signature électronique certifiée)',
              'Phase 3A Qualification Workflow — Unauthenticated Demonstration Visas (no PINs, no certified electronic signatures)',
              'مسار التأهيل للمرحلة 3A — تأشيرات تجريبية غير مصادق عليها (بدون رموز PIN أو توقيع إلكتروني معتمد)'
            )}
          </div>
          <p className="text-[11px] text-amber-900">
            {L(
              lang,
              'La fin de l’école (5j), la fin du suivi au poste (28j) ou la validation du parcours (PARCOURS_VALIDE) ne valent jamais qualification production LEONI (QUALIFIEE_PRODUCTION).',
              'Completing school (5d), workstation follow-up (28d), or pathway validation (PARCOURS_VALIDE) never grants LEONI production qualification (QUALIFIEE_PRODUCTION) on its own.'
            )}
          </p>
        </div>
      </div>

      {/* Sélecteur de candidat */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            {L(lang, 'Sélection du dossier recrue', 'Select recruit file')} ({candidates.length})
          </span>
          <span className="text-xs text-slate-400">
            {L(lang, 'Rôle simulé actif', 'Active simulated role')} :{' '}
            <strong className="text-slate-700">{getRoleLabel(currentUser.role, lang)}</strong>
          </span>
        </div>

        <div className="flex gap-2.5 overflow-x-auto pb-2 scrollbar-thin">
          {candidates.map((cand) => {
            const isSelected = cand.id === selectedRecruit.id;
            const resolved = resolveRecruitLifecycleAndQualification(cand);
            return (
              <button
                key={cand.id}
                type="button"
                onClick={() => setSelectedRecruitId(cand.id)}
                className={`min-h-[52px] px-3.5 py-2 rounded-xl text-left transition-all shrink-0 border cursor-pointer ${
                  isSelected
                    ? 'bg-blue-50 border-blue-500 text-blue-950 ring-2 ring-blue-500/20'
                    : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                }`}
              >
                <div className="font-bold text-xs">
                  {cand.nom} {cand.prenom}
                </div>
                <div className="flex items-center gap-1.5 text-[10px] text-slate-500 mt-0.5 font-mono">
                  <span>{maskCIN(cand.cin, currentUser.role)}</span>
                  <span>•</span>
                  <span>{cand.joursSuiviCompletes}/28{L(lang, 'j', 'd')}</span>
                  <span>•</span>
                  <span className="font-sans font-semibold text-slate-700">
                    {resolved.qualificationProductionStatut === 'QUALIFIEE_PRODUCTION'
                      ? resolved.estQualificationHistorique
                        ? L(lang, 'Qualif. hist.', 'Legacy qual.')
                        : L(lang, 'Qualifiée prod.', 'Prod. qual.')
                      : resolved.parcoursStatut === 'PARCOURS_VALIDE'
                      ? L(lang, 'Parcours validé', 'Pathway valid.')
                      : L(lang, 'En cours', 'In progress')}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {notice && (
        <div
          role="alert"
          className={`p-3.5 rounded-xl text-xs flex items-center justify-between border ${
            notice.type === 'error'
              ? 'bg-rose-50 border-rose-300 text-rose-950'
              : notice.type === 'warning'
              ? 'bg-amber-50 border-amber-300 text-amber-950'
              : 'bg-emerald-50 border-emerald-300 text-emerald-950'
          }`}
        >
          <span className="flex items-center gap-2 font-medium">
            {notice.type === 'error' ? (
              <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
            ) : notice.type === 'warning' ? (
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            )}
            <span>{notice.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="font-bold ml-4 cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

      {/* Cartouche Principal de la Recrue */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 bg-linear-to-r from-slate-50 to-white flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">
                {selectedRecruit.nom} {selectedRecruit.prenom}
              </h2>
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider ${
                  workstationNature === 'CRITIQUE'
                    ? 'bg-rose-100 text-rose-800 border border-rose-200'
                    : 'bg-blue-100 text-blue-800 border border-blue-200'
                }`}
              >
                {workstationNature === 'CRITIQUE' ? t.workstationCritical : t.workstationInitial}
              </span>
            </div>

            {/* Statuts strictement séparés : Parcours vs Qualification Production */}
            <SeparatedQualificationBadges recruit={selectedRecruit} lang={lang} size="md" />

            <div className="text-xs text-slate-500 font-mono flex flex-wrap items-center gap-3 pt-0.5">
              <span>{t.cin} : {maskCIN(selectedRecruit.cin, currentUser.role)}</span>
              <span>•</span>
              <span>{L(lang, 'Matricule', 'Employee ID')} : {selectedRecruit.matricule || selectedRecruit.id}</span>
              <span>•</span>
              <span className="font-sans font-semibold text-slate-800">
                {getTypologyLabel(selectedRecruit.typologiePoste, lang)}
              </span>
              {eligibility && (
                <>
                  <span>•</span>
                  <span>
                    {L(lang, 'Empreinte dossier', 'Dossier fingerprint')} :{' '}
                    <strong>{eligibility.dataFingerprint}</strong>
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {resolveRecruitLifecycleAndQualification(selectedRecruit).qualificationProductionStatut ===
              'QUALIFIEE_PRODUCTION' &&
              !selectedRecruit.estArchive &&
              (linkedEmployee ? (
                <span
                  title={L(
                    lang,
                    'Profil employé déjà créé depuis cette recrue qualifiée',
                    'Employee profile already created from this qualified recruit',
                    'تم إنشاء ملف موظف مسبقاً من هذا المستفيد المؤهل'
                  )}
                  className="min-h-[44px] px-3 py-2 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-semibold flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>
                    {L(lang, 'Employé créé :', 'Employee created:', 'موظف منشأ:')}{' '}
                    <strong className="font-mono">{linkedEmployee.matricule}</strong>
                  </span>
                </span>
              ) : (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleOpenBridgeModal}
                  className="min-h-[44px] px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>
                    {L(lang, 'Créer le profil employé', 'Create Employee Profile', 'إنشاء ملف موظف')}
                  </span>
                </button>
              ))}
            <button
              type="button"
              onClick={() => onOpenPassport(selectedRecruit)}
              className="min-h-[44px] px-3.5 py-2 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4 text-blue-600" />
              <span>{L(lang, 'Aperçu Passeport', 'Passport Preview')}</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectRecruit(selectedRecruit)}
              className="min-h-[44px] px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4 text-slate-500" />
              <span>{L(lang, 'Dossier Complet', 'Full Record')}</span>
            </button>
          </div>
        </div>

        {/* Avertissement explicite si qualification historique migrée */}
        {eligibility?.statutCourant.estQualificationHistorique &&
          eligibility.statutCourant.avertissementHistorique && (
            <div className="px-5 py-3 bg-amber-50 border-b border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
              <History className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <strong className="block">
                  {L(lang, 'Qualification historique migrée (non équivalente automatiquement au workflow Phase 3A)', 'Migrated historical qualification (not automatically equivalent to Phase 3A workflow)')}
                </strong>
                <span>
                  {lang === 'ar'
                    ? eligibility.statutCourant.avertissementHistorique.avertissementAr
                    : lang === 'en'
                    ? eligibility.statutCourant.avertissementHistorique.avertissementEn
                    : eligibility.statutCourant.avertissementHistorique.avertissementFr}
                </span>
              </div>
            </div>
          )}

        {/* Bannière si des visas sont devenus OBSOLETES après modification des données */}
        {eligibility && eligibility.visasObsoletes.length > 0 && (
          <div className="px-5 py-3 bg-rose-50 border-b border-rose-200 text-xs text-rose-950 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <strong className="block">
                {L(
                  lang,
                  `Données modifiées après validation : ${eligibility.visasObsoletes.length} visa(s) devenu(s) OBSOLETE`,
                  `Data changed after validation: ${eligibility.visasObsoletes.length} visa(s) became STALE`
                )}
              </strong>
              <span>
                {L(
                  lang,
                  'Une nouvelle validation humaine explicite est requise sur l’état courant du dossier avant toute décision production.',
                  'A new explicit human validation is required on the current file state before any production decision.'
                )}
              </span>
            </div>
          </div>
        )}

        {isLoading || !eligibility ? (
          <div className="p-8 text-center text-slate-400 text-xs">
            {L(lang, 'Évaluation déterministe du dossier en cours...', 'Evaluating dossier deterministically...')}
          </div>
        ) : (
          <div className="p-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* COLONNE GAUCHE : Données manquantes, Points bloquants & Prérequis AVANT toute décision */}
            <div className="space-y-5">
              {/* 1. Résumé Données manquantes & Blocages en tête */}
              <div className="space-y-2.5">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-700" />
                  <span>
                    {L(
                      lang,
                      '1. Prérequis réels, données manquantes et points bloquants',
                      '1. Actual prerequisites, missing data, and blocking points'
                    )}
                  </span>
                </h3>

                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="p-2.5 rounded-xl border border-amber-200 bg-amber-50">
                    <span className="text-[10px] text-amber-800 block font-semibold">
                      {L(lang, 'Données manquantes', 'Missing data')}
                    </span>
                    <span className="text-base font-black font-mono text-amber-950">
                      {eligibility.donneesManquantes.length}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl border border-rose-200 bg-rose-50">
                    <span className="text-[10px] text-rose-800 block font-semibold">
                      {L(lang, 'Points bloquants', 'Blocking points')}
                    </span>
                    <span className="text-base font-black font-mono text-rose-950">
                      {eligibility.pointsBloquants.length}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-50">
                    <span className="text-[10px] text-slate-600 block font-semibold">
                      {L(lang, 'Score Carré Magique', 'Magic Square Score')}
                    </span>
                    <span className="text-base font-black font-mono text-slate-900">
                      {eligibility.scoreCarreMagiquePourcent !== null
                        ? `${eligibility.scoreCarreMagiquePourcent}%`
                        : '—'}
                    </span>
                  </div>
                </div>

                {/* Liste complète des prérequis évalués (hors visas détaillés ci-dessous) */}
                <div className="space-y-1.5 text-xs">
                  {eligibility.prerequis
                    .filter((p) => p.categorie !== 'VISA')
                    .map((item) => {
                      const isOk = item.statut === 'SATISFAIT';
                      const isMissing =
                        item.statut === 'DONNEE_MANQUANTE' ||
                        item.statut === 'HISTORIQUE_NON_EQUIVALENT';
                      return (
                        <div
                          key={item.code}
                          className={`p-2.5 rounded-xl border flex items-start justify-between gap-2 ${
                            isOk
                              ? 'bg-emerald-50/50 border-emerald-200 text-emerald-950'
                              : isMissing
                              ? 'bg-amber-50/70 border-amber-200 text-amber-950'
                              : 'bg-rose-50 border-rose-200 text-rose-950'
                          }`}
                        >
                          <div className="flex items-start gap-2">
                            {isOk ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            ) : isMissing ? (
                              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                            ) : (
                              <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                            )}
                            <div>
                              <div className="font-bold">
                                {lang === 'ar'
                                  ? item.libelleAr
                                  : lang === 'en'
                                  ? item.libelleEn
                                  : item.libelleFr}
                              </div>
                              <div className="text-[11px] opacity-85">
                                {lang === 'ar'
                                  ? item.detailsAr
                                  : lang === 'en'
                                  ? item.detailsEn
                                  : item.detailsFr}
                              </div>
                            </div>
                          </div>
                          <span className="font-mono font-bold text-[10px] shrink-0 px-1.5 py-0.5 rounded bg-white/70 border border-current/20">
                            {item.statut}
                          </span>
                        </div>
                      );
                    })}
                </div>

                {eligibility.avertissementsFr.length > 0 && (
                  <div className="p-2.5 rounded-xl bg-amber-50/60 border border-amber-200 text-[11px] text-amber-950 space-y-1">
                    <div className="font-bold">{L(lang, 'Avertissements :', 'Warnings:')}</div>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {(lang === 'ar'
                        ? eligibility.avertissementsAr
                        : lang === 'en'
                        ? eligibility.avertissementsEn
                        : eligibility.avertissementsFr
                      ).map((w, idx) => (
                        <li key={idx}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="text-[10px] text-slate-400">
                  {PROVISIONAL_SCALE_BANNER_TEXT[lang]}
                </div>
              </div>

              {/* 2. Visas de démonstration formalisés (zéro PIN, zéro auto-signature) */}
              <div className="space-y-2.5 border-t border-slate-200 pt-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <FileCheck2 className="w-4 h-4 text-indigo-700" />
                    <span>
                      {L(lang, '2. Visas de démonstration non authentifiés', '2. Unauthenticated demonstration visas')}
                    </span>
                  </h3>
                  <span className="text-[10px] font-mono text-slate-500">
                    {L(lang, 'Matrice', 'Matrix')} v{eligibility.matriceDroitsVersion}
                  </span>
                </div>

                <div className="space-y-2 text-xs">
                  {eligibility.visasRequis.map((visa) => {
                    const roleAuthorized = visa.rolesAutorises.includes(currentUser.role);
                    const canRevokeThis =
                      visa.statutEffectif === 'ACCORDE' &&
                      visa.dernierEnregistrement &&
                      (roleAuthorized ||
                        (matrix &&
                          isRoleAuthorizedForAction(
                            matrix,
                            workstationNature,
                            'REVOCATION_VISA',
                            currentUser.role
                          )));

                    return (
                      <div
                        key={visa.action}
                        className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-bold text-slate-900 flex items-center gap-1.5">
                              <span>
                                {lang === 'ar'
                                  ? visa.libelleAr
                                  : lang === 'en'
                                  ? visa.libelleEn
                                  : visa.libelleFr}
                              </span>
                              {visa.obligatoire && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-800 font-semibold">
                                  {L(lang, 'Obligatoire', 'Mandatory')}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-600 mt-0.5">
                              {lang === 'ar'
                                ? visa.motifStatutAr
                                : lang === 'en'
                                ? visa.motifStatutEn
                                : visa.motifStatutFr}
                            </div>
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              {L(lang, 'Rôles autorisés', 'Authorized roles')} :{' '}
                              {visa.rolesAutorises.map((r) => getRoleLabel(r, lang)).join(', ')}
                            </div>
                          </div>
                          {renderVisaBadge(visa.statutEffectif)}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            disabled={!roleAuthorized || busyAction !== null || visa.statutEffectif === 'ACCORDE'}
                            onClick={() =>
                              setVisaActionModal({ mode: 'ACCORDE', visa, comment: '' })
                            }
                            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-[11px] font-bold cursor-pointer disabled:cursor-not-allowed"
                          >
                            {L(lang, 'Accorder (démo)', 'Grant (demo)')}
                          </button>

                          <button
                            type="button"
                            disabled={!roleAuthorized || busyAction !== null}
                            onClick={() =>
                              setVisaActionModal({ mode: 'REFUSE', visa, comment: '' })
                            }
                            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-rose-100 hover:bg-rose-200 disabled:bg-slate-100 disabled:text-slate-400 text-rose-900 border border-rose-300 text-[11px] font-bold cursor-pointer disabled:cursor-not-allowed"
                          >
                            {L(lang, 'Refuser (motif)', 'Refuse (reason)')}
                          </button>

                          {canRevokeThis && (
                            <button
                              type="button"
                              disabled={busyAction !== null}
                              onClick={() =>
                                setVisaActionModal({ mode: 'REVOQUE', visa, comment: '' })
                              }
                              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-[11px] font-bold cursor-pointer"
                            >
                              {L(lang, 'Révoquer', 'Revoke')}
                            </button>
                          )}

                          {!roleAuthorized && (
                            <span className="text-[10px] text-slate-500 flex items-center gap-1">
                              <Lock className="w-3 h-3" />
                              {L(
                                lang,
                                `Rôle actuel (${currentUser.role}) non autorisé pour ce visa`,
                                `Current role (${currentUser.role}) not authorized for this visa`
                              )}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* COLONNE DROITE : Validation du parcours (séparée) + Décision finale production + Instantanés */}
            <div className="space-y-5">
              {/* Étape A : Validation du parcours d'intégration (≠ Qualification production) */}
              <div className="p-4 rounded-2xl border border-sky-200 bg-sky-50/50 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-sky-950 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-sky-700" />
                    <span>
                      {L(lang, 'Étape A — Validation du parcours d’intégration', 'Step A — Integration pathway validation')}
                    </span>
                  </h3>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-sky-100 text-sky-900 border border-sky-200">
                    {eligibility.statutCourant.parcoursStatut}
                  </span>
                </div>

                <p className="text-[11px] text-sky-900">
                  {L(
                    lang,
                    'Valide l’achèvement du parcours (école 5j, suivi 28j, fiche Carré Magique complète). Ne confère PAS la qualification production LEONI.',
                    'Validates pathway completion (5d school, 28d follow-up, complete Magic Square). Does NOT grant LEONI production qualification.'
                  )}
                </p>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={pathwayComment}
                    onChange={(e) => setPathwayComment(e.target.value)}
                    placeholder={L(lang, 'Commentaire validation parcours (optionnel)...', 'Pathway validation comment (optional)...')}
                    className="flex-1 text-xs px-3 py-2 rounded-xl border border-sky-200 bg-white"
                  />
                  <button
                    type="button"
                    disabled={
                      !canValidatePathway ||
                      !eligibility.parcoursEligibleValidation ||
                      eligibility.statutCourant.parcoursStatut === 'PARCOURS_VALIDE' ||
                      busyAction !== null
                    }
                    onClick={handleValidatePathway}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:bg-slate-300 text-white text-xs font-bold shrink-0 cursor-pointer disabled:cursor-not-allowed"
                  >
                    {eligibility.statutCourant.parcoursStatut === 'PARCOURS_VALIDE'
                      ? L(lang, 'Parcours déjà validé', 'Pathway already validated')
                      : L(lang, 'Valider le parcours', 'Validate pathway')}
                  </button>
                </div>
              </div>

              {/* Étape B : Décision finale de qualification production LEONI */}
              <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-4 shadow-2xs">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Award className="w-4 h-4 text-emerald-700" />
                    <span>
                      {L(lang, 'Étape B — Décision finale de qualification production', 'Step B — Final production qualification decision')}
                    </span>
                  </h3>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                    {eligibility.statutCourant.qualificationProductionStatut}
                  </span>
                </div>

                {/* Contrôle d'habilitation et de séparation des rôles */}
                {!authorityCheck.allowed && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-start gap-2">
                    <Lock className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{lang === 'en' ? authorityCheck.reasonEn : authorityCheck.reasonFr}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setDecisionOutcome('QUALIFIEE_PRODUCTION')}
                    className={`min-h-[54px] p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      decisionOutcome === 'QUALIFIEE_PRODUCTION'
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-950 ring-2 ring-emerald-500/20'
                        : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="font-bold text-xs flex items-center gap-1.5">
                      <Award className="w-4 h-4 text-emerald-600" />
                      <span>{L(lang, 'QUALIFIEE_PRODUCTION', 'QUALIFIEE_PRODUCTION')}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      {L(
                        lang,
                        'Exige tous les prérequis, co-validations Qualité et visas à jour.',
                        'Requires all prerequisites, Quality co-validations, and up-to-date visas.'
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDecisionOutcome('NON_QUALIFIEE')}
                    className={`min-h-[54px] p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      decisionOutcome === 'NON_QUALIFIEE'
                        ? 'bg-rose-50 border-rose-500 text-rose-950 ring-2 ring-rose-500/20'
                        : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="font-bold text-xs flex items-center gap-1.5">
                      <Ban className="w-4 h-4 text-rose-600" />
                      <span>{L(lang, 'NON_QUALIFIEE (Prolongation)', 'NON_QUALIFIEE (Extension)')}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      {L(
                        lang,
                        'Motif de refus et plan d’action obligatoires, passage en prolongation.',
                        'Mandatory refusal reason and action plan, moves to extension.'
                      )}
                    </div>
                  </button>
                </div>

                {decisionOutcome === 'NON_QUALIFIEE' && (
                  <div className="p-3 bg-rose-50/60 border border-rose-200 rounded-xl space-y-2.5 text-xs">
                    <div>
                      <label className="font-bold text-rose-950 block mb-1">
                        {L(lang, 'Motif de non-qualification (obligatoire) *', 'Non-qualification reason (mandatory) *')}
                      </label>
                      <input
                        type="text"
                        value={motifRefus}
                        onChange={(e) => setMotifRefus(e.target.value)}
                        placeholder={L(lang, 'Ex : Critères bloquants non atteints / défauts récurrents...', 'E.g.: Blocking criteria unmet / recurring defects...')}
                        className="w-full px-3 py-2 bg-white border border-rose-300 rounded-lg text-xs"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-rose-950 block mb-1">
                        {L(lang, 'Plan d’action correctif (obligatoire) *', 'Corrective action plan (mandatory) *')}
                      </label>
                      <textarea
                        value={planAction}
                        onChange={(e) => setPlanAction(e.target.value)}
                        placeholder={L(lang, 'Ex : Reprise encadrée 14j sur insertion bornes + contrôle Qualité J+7...', 'E.g.: 14d supervised rework on terminal insertion + D+7 Quality check...')}
                        className="w-full px-3 py-2 bg-white border border-rose-300 rounded-lg text-xs h-16 resize-none"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-rose-700" />
                      <label className="font-semibold text-rose-900">
                        {L(lang, 'Durée prolongation :', 'Extension duration:')}
                      </label>
                      <select
                        value={prolongationJours}
                        onChange={(e) => setProlongationJours(Number(e.target.value))}
                        className="px-2.5 py-1.5 bg-white border border-rose-300 rounded-lg font-bold text-xs"
                      >
                        <option value={7}>+7 {L(lang, 'jours', 'days')}</option>
                        <option value={14}>+14 {L(lang, 'jours', 'days')}</option>
                        <option value={21}>+21 {L(lang, 'jours', 'days')}</option>
                      </select>
                    </div>
                  </div>
                )}

                {decisionOutcome === 'QUALIFIEE_PRODUCTION' && hasDerogation && (
                  <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-950 flex items-start justify-between gap-2">
                    <div>
                      <strong className="block">
                        {L(lang, `Dérogation formelle activée (${derogationDays}j) :`, `Formal waiver active (${derogationDays}d):`)}
                      </strong>
                      <span>{derogationMotif}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setHasDerogation(false)}
                      className="text-amber-800 underline font-bold text-[11px] cursor-pointer"
                    >
                      {L(lang, 'Retirer', 'Remove')}
                    </button>
                  </div>
                )}

                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    {L(lang, 'Commentaire de décision :', 'Decision comment:')}
                  </label>
                  <textarea
                    value={decisionComment}
                    onChange={(e) => setDecisionComment(e.target.value)}
                    placeholder={L(lang, 'Observations consignées dans l’instantané immuable...', 'Observations recorded in the immutable snapshot...')}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl h-14 resize-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  {decisionOutcome === 'QUALIFIEE_PRODUCTION' &&
                    !eligibility.canQualifyProduction &&
                    eligibility.canQualifyWithDerogation &&
                    canGrantDerogation &&
                    !hasDerogation && (
                      <button
                        type="button"
                        onClick={() => setShowDerogationModal(true)}
                        className="min-h-[42px] px-3.5 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Unlock className="w-4 h-4 text-amber-700" />
                        <span>{L(lang, 'Dérogation formelle', 'Formal waiver')}</span>
                      </button>
                    )}

                  <button
                    type="button"
                    disabled={!canSubmitProductionDecision || busyAction !== null}
                    onClick={handleFinalizeProductionDecision}
                    className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 text-white text-xs font-bold flex items-center gap-2 ml-auto cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Award className="w-4 h-4" />
                    <span>
                      {busyAction === 'finalize'
                        ? L(lang, 'Enregistrement...', 'Saving...')
                        : L(lang, `Enregistrer ${decisionOutcome}`, `Record ${decisionOutcome}`)}
                    </span>
                  </button>
                </div>
              </div>

              {/* Étape C : Instantanés immuables de décision (prêts pour le passeport Phase 3B) */}
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <History className="w-4 h-4 text-slate-700" />
                    <span>
                      {L(lang, 'Instantanés immuables de décision (prêts passeport)', 'Immutable decision snapshots (passport-ready)')}
                    </span>
                  </h3>
                  <span className="text-[10px] font-mono text-slate-500">
                    {snapshots.length} {L(lang, 'version(s)', 'version(s)')}
                  </span>
                </div>

                {snapshots.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    {L(lang, 'Aucun instantané de décision enregistré pour ce dossier.', 'No decision snapshot recorded for this file yet.')}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {snapshots.map((snap) => (
                      <div
                        key={snap.id}
                        className="p-3 rounded-xl bg-white border border-slate-200 text-xs space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-slate-800">
                              v{snap.versionDecision}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                                snap.decisionProduction === 'QUALIFIEE_PRODUCTION'
                                  ? 'bg-emerald-100 text-emerald-900'
                                  : 'bg-rose-100 text-rose-900'
                              }`}
                            >
                              {snap.decisionProduction}
                            </span>
                            {snap.derogation?.estDerogation && (
                              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[10px]">
                                {L(lang, 'Dérogation', 'Waiver')}
                              </span>
                            )}
                            {snap.reouvertureEvents && snap.reouvertureEvents.length > 0 && (
                              <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-900 font-bold text-[10px]">
                                {L(lang, 'Réouvert', 'Reopened')} ({snap.reouvertureEvents.length})
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-[10px] text-slate-500">
                            {formatDateDisplay(snap.dateDecision)}
                          </span>
                        </div>

                        <div className="text-[11px] text-slate-600 flex flex-wrap gap-x-3 gap-y-0.5">
                          <span>
                            {L(lang, 'Décideur simulé', 'Simulated decider')} :{' '}
                            <strong>{snap.decisionHumaine.decideParNom}</strong> ({snap.decisionHumaine.decideParRole})
                          </span>
                          <span className="font-mono">
                            CIN : {snap.operateurResume.cinMasquee}
                          </span>
                          <span>
                            {L(lang, 'Visas', 'Visas')} : {snap.visasEtCoValidations.length}
                          </span>
                        </div>

                        <div className="text-[10px] font-mono text-slate-500 bg-slate-50 p-1.5 rounded border border-slate-200">
                          <div>Hash : {snap.empreinteIntegriteTechnique}</div>
                          <div className="font-sans italic text-slate-400">
                            {lang === 'ar'
                              ? TECHNICAL_INTEGRITY_HASH_NOTICE.ar
                              : lang === 'en'
                              ? TECHNICAL_INTEGRITY_HASH_NOTICE.en
                              : TECHNICAL_INTEGRITY_HASH_NOTICE.fr}
                          </div>
                        </div>

                        <div className="pt-1 flex flex-wrap items-center justify-end gap-3">
                          <button
                            type="button"
                            onClick={() => onOpenPassport(selectedRecruit, snap.id)}
                            className="text-[11px] font-bold text-blue-700 hover:text-blue-900 flex items-center gap-1 cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>
                              {L(
                                lang,
                                `Consulter Passeport v${snap.versionDecision}`,
                                `View Passport v${snap.versionDecision}`,
                                `معاينة الجواز v${snap.versionDecision}`
                              )}
                            </span>
                          </button>

                          {canReopen && (
                            <button
                              type="button"
                              onClick={() => {
                                setReopenTargetId(snap.id);
                                setReopenMotif('');
                              }}
                              className="text-[11px] font-bold text-indigo-700 hover:text-indigo-900 flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>{L(lang, 'Réouvrir le dossier (nouvelle version)', 'Reopen dossier (new version)', 'إعادة فتح الملف (إصدار جديد)')}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modal Visa de démonstration (Accorder / Refuser / Révoquer) */}
      {visaActionModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-5 space-y-4 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="font-bold text-slate-900 text-sm">
                {visaActionModal.mode === 'ACCORDE'
                  ? L(lang, 'Apposer un visa de démonstration', 'Record demonstration visa')
                  : visaActionModal.mode === 'REFUSE'
                  ? L(lang, 'Consigner un refus motivé', 'Record motivated refusal')
                  : L(lang, 'Révoquer ce visa de démonstration', 'Revoke demonstration visa')}
              </h3>
              <button
                type="button"
                onClick={() => setVisaActionModal(null)}
                className="text-slate-400 hover:text-slate-600 text-lg font-bold cursor-pointer"
              >
                ×
              </button>
            </div>

            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-950">
              <strong>{DEMO_VISA_NOTICE[lang]}</strong> —{' '}
              {L(
                lang,
                `Rôle simulé : ${currentUser.role} (${currentUser.prenom} ${currentUser.nom}). Aucun code PIN n’est demandé.`,
                `Simulated role: ${currentUser.role} (${currentUser.prenom} ${currentUser.nom}). No PIN is requested.`
              )}
            </div>

            <div className="text-xs space-y-1">
              <label className="font-semibold text-slate-700 block">
                {visaActionModal.mode === 'ACCORDE'
                  ? L(lang, 'Commentaire (optionnel) :', 'Comment (optional):')
                  : L(lang, 'Motif obligatoire * :', 'Mandatory reason *:')}
              </label>
              <textarea
                value={visaActionModal.comment}
                onChange={(e) =>
                  setVisaActionModal({ ...visaActionModal, comment: e.target.value })
                }
                className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs h-20 resize-none"
                placeholder={L(lang, 'Saisissez votre observation ou motif...', 'Enter observation or reason...')}
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setVisaActionModal(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                {L(lang, 'Annuler', 'Cancel')}
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleSubmitVisaAction}
                className={`px-4 py-2 rounded-xl text-white text-xs font-bold cursor-pointer ${
                  visaActionModal.mode === 'ACCORDE'
                    ? 'bg-blue-600 hover:bg-blue-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {L(lang, 'Confirmer', 'Confirm')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Dérogation honnête */}
      {showDerogationModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 space-y-4 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Unlock className="w-5 h-5 text-amber-600" />
                {L(lang, 'Dérogation formelle limitée', 'Limited formal waiver')}
              </h3>
              <button
                type="button"
                onClick={() => setShowDerogationModal(false)}
                className="text-slate-400 hover:text-slate-600 text-lg font-bold cursor-pointer"
              >
                ×
              </button>
            </div>

            <p className="text-xs text-slate-600">
              {L(
                lang,
                'Une dérogation ne fabrique jamais de données manquantes, de visas manquants ni de critères bloquants conformes. Elle trace explicitement l’écart dérogeable accordé.',
                'A waiver never fabricates missing data, missing visas, or compliant blocking criteria. It explicitly logs the derogable gap granted.'
              )}
            </p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  {L(lang, 'Motif formel obligatoire * :', 'Mandatory formal justification *:')}
                </label>
                <textarea
                  value={derogationMotif}
                  onChange={(e) => setDerogationMotif(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl h-20 resize-none"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  {L(lang, 'Durée de validité (jours) :', 'Validity duration (days):')}
                </label>
                <select
                  value={derogationDays}
                  onChange={(e) => setDerogationDays(Number(e.target.value))}
                  className="px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold"
                >
                  <option value={5}>5 {L(lang, 'jours', 'days')}</option>
                  <option value={7}>7 {L(lang, 'jours', 'days')}</option>
                  <option value={14}>14 {L(lang, 'jours', 'days')}</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowDerogationModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                {L(lang, 'Annuler', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!derogationMotif.trim()) return;
                  setHasDerogation(true);
                  setShowDerogationModal(false);
                }}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
              >
                {L(lang, 'Activer la dérogation', 'Activate waiver')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Réouverture de dossier */}
      {reopenTargetId && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-5 space-y-4 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-indigo-600" />
                {L(lang, 'Réouvrir le dossier de qualification', 'Reopen qualification file')}
              </h3>
              <button
                type="button"
                onClick={() => setReopenTargetId(null)}
                className="text-slate-400 hover:text-slate-600 text-lg font-bold cursor-pointer"
              >
                ×
              </button>
            </div>

            <p className="text-xs text-slate-600">
              {L(
                lang,
                'L’instantané existant reste immuable dans l’historique. Une nouvelle version de décision sera ouverte et nécessitera de nouveaux visas.',
                'The existing snapshot remains immutable in history. A new decision version will be opened and require new visas.'
              )}
            </p>

            <textarea
              value={reopenMotif}
              onChange={(e) => setReopenMotif(e.target.value)}
              placeholder={L(lang, 'Motif obligatoire de réouverture...', 'Mandatory reopening reason...')}
              className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs h-20 resize-none"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReopenTargetId(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                {L(lang, 'Annuler', 'Cancel')}
              </button>
              <button
                type="button"
                disabled={!reopenMotif.trim() || busyAction !== null}
                onClick={handleReopenSnapshot}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white text-xs font-bold cursor-pointer"
              >
                {L(lang, 'Confirmer la réouverture', 'Confirm reopening')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Phase 5 : Passerelle contrôlée Recrue qualifiée production -> Employé en poste */}
      {showBridgeModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-emerald-700" />
                {L(
                  lang,
                  'Passerelle contrôlée : créer le profil employé en poste',
                  'Controlled Bridge: Create Active Employee Profile',
                  'جسر مضبوط: إنشاء ملف الموظف في المنصب'
                )}
              </h3>
              <button
                type="button"
                onClick={() => setShowBridgeModal(false)}
                className="text-slate-400 hover:text-slate-600 text-lg font-bold cursor-pointer"
              >
                ×
              </button>
            </div>

            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-950 flex items-start gap-2">
              <Info className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
              <span>{RECRUIT_TO_EMPLOYEE_BRIDGE_NOTICE[lang]}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {L(lang, 'Matricule employé *', 'Employee ID *', 'الرقم المهني *')}
                </label>
                <input
                  type="text"
                  value={bridgeMatricule}
                  onChange={(e) => setBridgeMatricule(e.target.value)}
                  placeholder="LEO-26-..."
                  className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {L(lang, 'Équipe *', 'Team *', 'الفريق *')}
                </label>
                <input
                  type="text"
                  value={bridgeEquipe}
                  onChange={(e) => setBridgeEquipe(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {L(lang, 'Date début poste *', 'Station Start Date *', 'تاريخ الدخول للمركز *')}
                </label>
                <input
                  type="date"
                  value={bridgeDateEntree}
                  onChange={(e) => setBridgeDateEntree(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 font-mono"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-800">
                {L(
                  lang,
                  'Preuves pratiques structurées compatibles à reprendre (jamais les notes théoriques /20) :',
                  'Compatible structured practical proofs to carry over (never /20 theory scores):',
                  'إثباتات الاختبارات العملية المهيكلة المتوافقة للنقل (لا تُنقل النقط النظرية /20):'
                )}
              </div>
              {bridgeEligibleProofs.length === 0 ? (
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-500">
                  {L(
                    lang,
                    'Aucune tentative pratique structurée valide compatible détectée. Les compétences pourront être évaluées dans le module Employés en poste.',
                    'No compatible valid structured practical attempts detected. Competencies can be assessed in the Active Employees module.',
                    'لا توجد محاولات عملية مهيكلة متوافقة. يمكن تقييم الكفاءات لاحقاً في وحدة الموظفين.'
                  )}
                </div>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {bridgeEligibleProofs.map((proof) => {
                    const checked = selectedBridgeAttemptIds.includes(proof.attempt.id);
                    return (
                      <label
                        key={proof.attempt.id}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedBridgeAttemptIds((prev) => [...prev, proof.attempt.id]);
                              } else {
                                setSelectedBridgeAttemptIds((prev) =>
                                  prev.filter((id) => id !== proof.attempt.id)
                                );
                              }
                            }}
                          />
                          <div>
                            <div className="font-semibold text-slate-800">
                              {proof.competency.code} — {proof.competency.libelle[lang]}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {L(lang, 'Version', 'Version', 'الإصدار')} v{proof.attempt.versionTentative} ·{' '}
                              {(proof.attempt.dateCloture || proof.attempt.dateDebut).slice(0, 10)}
                            </div>
                          </div>
                        </div>
                        <span className="font-mono font-bold text-blue-800 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">
                          {proof.niveau} %
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowBridgeModal(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                {L(lang, 'Annuler', 'Cancel', 'إلغاء')}
              </button>
              <button
                type="button"
                disabled={busyAction !== null || !bridgeMatricule.trim() || !bridgeEquipe.trim()}
                onClick={handleConfirmBridgeToEmployee}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 text-white text-xs font-bold cursor-pointer"
              >
                {L(lang, 'Confirmer la création', 'Confirm Creation', 'تأكيد الإنشاء')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
