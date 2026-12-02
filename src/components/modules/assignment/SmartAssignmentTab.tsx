/**
 * LEONI QualiTrack - Phase 2B : Recommandation Explicable des Postes (J5+)
 * - Aide à la décision de démonstration (grilles pratiques en BROUILLON à valider par LEONI).
 * - Statut de recommandation affiché AVANT tout score indicatif secondaire.
 * - Détail par exigence pratique (VALIDEE, INSUFFISANTE, NON_EVALUEE, EXPIREE, VERSION_GRILLE_INCOMPATIBLE,
 *   REVISION_EN_COURS, DONNEES_HISTORIQUES_UNIQUEMENT) avec raccourci direct vers l'exercice à évaluer.
 * - Besoin de production affiché distinctement de la compatibilité.
 * - Aucune validation pratique automatique ni valeur fabriquée lors de l'affectation ou d'une dérogation.
 */

import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  CheckCircle2,
  Lock,
  AlertTriangle,
  XCircle,
  ThumbsDown,
  Info,
  ChevronDown,
  ChevronUp,
  History,
  Wrench,
  RefreshCw,
  ShieldAlert,
  Target
} from 'lucide-react';
import {
  ASSIGNMENT_RECOMMENDATION_DEMO_DISCLAIMER,
  AssignmentRecommendationResult,
  AssignmentSuggestion,
  Language,
  PRACTICAL_EXERCISE_FAMILIES,
  PracticalExerciseFamily,
  PracticalRequirementStatus,
  Recruit,
  SystemParameter,
  UserProfile,
  Workstation,
  WorkstationRecommendationStatus,
  getLocalizedText
} from '../../../types';
import { TRANSLATIONS, L, formatDateDisplay, maskCIN } from '../../../i18n/translations';
import { RecruitStatusBadge } from '../../common/RecruitStatusBadge';
import { repositoryInstance } from '../../../repositories/storageRepository';
import { PokaYokeEngine } from '../../../engine/pokaYoke';

interface SmartAssignmentTabProps {
  recruits: Recruit[];
  workstations: Workstation[];
  currentUser: UserProfile;
  parameters: SystemParameter[];
  lang: Language;
  onAssignStation: (
    recruitId: string,
    workstationId: string,
    options?: {
      scoreSuggestion?: number | null;
      justificationSuggestion?: string;
      expectedDataFingerprint?: string;
    }
  ) => Promise<void>;
  onTriggerPokaYoke: (
    action: string,
    recruit: Recruit,
    ws?: Workstation,
    options?: {
      recommendation?: AssignmentRecommendationResult;
      expectedDataFingerprint?: string;
      onSuccess?: () => Promise<void> | void;
    }
  ) => void;
  onSelectRecruit: (recruit: Recruit) => void;
  onRefreshParent: () => Promise<void>;
  onOpenPracticalExercise?: (
    recruitId: string,
    family: PracticalExerciseFamily,
    workstationId?: string,
    exerciseId?: string
  ) => void;
}

const getRecommendationStatusMeta = (
  status: WorkstationRecommendationStatus,
  lang: Language
): { label: string; className: string } => {
  switch (status) {
    case 'COMPATIBLE':
      return {
        label: L(lang, 'Compatible', 'Compatible', 'متوافق'),
        className: 'bg-emerald-100 text-emerald-900 border-emerald-300'
      };
    case 'COMPATIBLE_AVEC_ACCOMPAGNEMENT':
      return {
        label: L(
          lang,
          'Compatible avec accompagnement',
          'Compatible with supervision',
          'متوافق مع مرافقة'
        ),
        className: 'bg-sky-100 text-sky-900 border-sky-300'
      };
    case 'DONNEES_INSUFFISANTES':
      return {
        label: L(lang, 'Données insuffisantes', 'Insufficient data', 'بيانات غير كافية'),
        className: 'bg-amber-100 text-amber-900 border-amber-300'
      };
    case 'NON_RECOMMANDE':
    default:
      return {
        label: L(lang, 'Non recommandé', 'Not recommended', 'غير موصى به'),
        className: 'bg-rose-100 text-rose-900 border-rose-300'
      };
  }
};

const getRequirementStatusMeta = (
  status: PracticalRequirementStatus,
  lang: Language
): { label: string; className: string } => {
  switch (status) {
    case 'VALIDEE':
      return {
        label: L(lang, 'Validée', 'Validated', 'مصادق عليه'),
        className: 'bg-emerald-100 text-emerald-800 border-emerald-200'
      };
    case 'REVISION_EN_COURS':
      return {
        label: L(lang, 'Révision en cours (brouillon)', 'Revision in progress (draft)', 'مراجعة جارية (مسودة)'),
        className: 'bg-sky-100 text-sky-800 border-sky-200'
      };
    case 'NON_EVALUEE':
      return {
        label: L(lang, 'Non évaluée', 'Not assessed', 'غير مقيم'),
        className: 'bg-amber-100 text-amber-900 border-amber-200'
      };
    case 'DONNEES_HISTORIQUES_UNIQUEMENT':
      return {
        label: L(lang, 'Historique uniquement', 'Legacy data only', 'بيانات قديمة فقط'),
        className: 'bg-amber-100 text-amber-900 border-amber-300'
      };
    case 'EXPIREE':
      return {
        label: L(lang, 'Expirée', 'Expired', 'منتهي الصلاحية'),
        className: 'bg-orange-100 text-orange-900 border-orange-300'
      };
    case 'VERSION_GRILLE_INCOMPATIBLE':
      return {
        label: L(lang, 'Version grille incompatible', 'Incompatible rubric version', 'إصدار شبكة غير متوافق'),
        className: 'bg-purple-100 text-purple-900 border-purple-300'
      };
    case 'EN_ATTENTE_CO_VALIDATION_QUALITE':
      return {
        label: L(
          lang,
          'En attente co-validation Qualité',
          'Awaiting Quality co-validation',
          'بانتظار المصادقة المشتركة للجودة'
        ),
        className: 'bg-amber-100 text-amber-950 border-amber-300'
      };
    case 'REFUSEE_QUALITE':
      return {
        label: L(
          lang,
          'Co-validation Qualité refusée',
          'Quality co-validation refused',
          'رفض المصادقة المشتركة للجودة'
        ),
        className: 'bg-rose-100 text-rose-950 border-rose-300'
      };
    case 'INSUFFISANTE':
    default:
      return {
        label: L(lang, 'Insuffisante', 'Insufficient', 'غير كافٍ'),
        className: 'bg-rose-100 text-rose-900 border-rose-200'
      };
  }
};

export const SmartAssignmentTab: React.FC<SmartAssignmentTabProps> = ({
  recruits,
  workstations,
  currentUser,
  parameters,
  lang,
  onAssignStation,
  onTriggerPokaYoke,
  onRefreshParent,
  onOpenPracticalExercise
}) => {
  const t = TRANSLATIONS[lang];
  const [suggestionsMap, setSuggestionsMap] = useState<Record<string, AssignmentSuggestion[]>>({});
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [expandedRecruitId, setExpandedRecruitId] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'warning' | 'error' | 'info';
    text: string;
  } | null>(null);

  // Modal de refus motivé
  const [rejectionModal, setRejectionModal] = useState<{
    isOpen: boolean;
    recruit: Recruit | null;
    workstation: Workstation | null;
    motif: string;
  }>({
    isOpen: false,
    recruit: null,
    workstation: null,
    motif: ''
  });

  const [isSubmitting, setIsSubmitting] = useState(false);

  const candidateRecruits = recruits.filter(
    (r) => r.statut === 'EN_ECOLE' || r.statut === 'EN_APPRENTISSAGE_POSTE'
  );

  const workstationsKey = workstations
    .map((w) => `${w.id}:${(w.exigencesPratiques || []).length}:${w.prerequis.noteEcoleMin}`)
    .join('|');

  useEffect(() => {
    loadAllSuggestions();
  }, [recruits.length, workstationsKey]);

  const loadAllSuggestions = async () => {
    try {
      setLoadingSuggestions(true);
      const map: Record<string, AssignmentSuggestion[]> = {};
      for (const rec of candidateRecruits.slice(0, 30)) {
        const suggs = await repositoryInstance.calculateAssignmentSuggestions(rec.id);
        map[rec.id] = suggs;
      }
      setSuggestionsMap(map);
      if (candidateRecruits[0] && !expandedRecruitId) {
        setExpandedRecruitId(candidateRecruits[0].id);
      }
    } finally {
      setLoadingSuggestions(false);
    }
  };

  const handleApplyAssignment = async (recruit: Recruit, suggestion: AssignmentSuggestion) => {
    const ws = suggestion.workstation;
    const recommendation = suggestion.recommendation;
    setFeedbackBanner(null);

    const pokaAction =
      ws.typologie === 'CRITIQUE' ? 'AFFECTATION_POSTE_CRITIQUE' : 'AFFECTATION_POSTE';

    const check = PokaYokeEngine.evaluate(pokaAction, {
      recruit,
      currentUser,
      parameters,
      workstation: ws,
      recommendation
    });

    if (!check.autorise) {
      onTriggerPokaYoke(pokaAction, recruit, ws, {
        recommendation,
        expectedDataFingerprint: recommendation?.dataFingerprint,
        onSuccess: loadAllSuggestions
      });
      return;
    }

    try {
      setIsSubmitting(true);
      await onAssignStation(recruit.id, ws.id, {
        scoreSuggestion: recommendation ? recommendation.scoreIndicatif : suggestion.scoreCompatibilite,
        justificationSuggestion: (
          recommendation?.raisonsPositivesFr || suggestion.raisonsCompatibiliteFr
        ).join(' | '),
        expectedDataFingerprint: recommendation?.dataFingerprint
      });
      await onRefreshParent();
      await loadAllSuggestions();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.startsWith('STALE_RECOMMENDATION:')) {
        setFeedbackBanner({
          type: 'warning',
          text: msg.replace('STALE_RECOMMENDATION:', '').trim()
        });
        await loadAllSuggestions();
      } else {
        setFeedbackBanner({
          type: 'error',
          text: msg
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenRejection = (recruit: Recruit, ws: Workstation) => {
    setRejectionModal({
      isOpen: true,
      recruit,
      workstation: ws,
      motif: ''
    });
  };

  const handleConfirmRejection = async () => {
    if (!rejectionModal.recruit || !rejectionModal.workstation || !rejectionModal.motif.trim()) return;

    try {
      setIsSubmitting(true);
      await repositoryInstance.recordAssignmentRejection(
        rejectionModal.recruit.id,
        rejectionModal.workstation.id,
        rejectionModal.motif.trim(),
        currentUser
      );
      setRejectionModal({ isOpen: false, recruit: null, workstation: null, motif: '' });
      await onRefreshParent();
      await loadAllSuggestions();
    } finally {
      setIsSubmitting(false);
    }
  };

  const getFamilyLabel = (family: PracticalExerciseFamily) =>
    getLocalizedText(PRACTICAL_EXERCISE_FAMILIES[family].label, lang);

  return (
    <div className="space-y-5">
      {/* Bandeau obligatoire d'honnêteté prototype (Phase 2B) */}
      <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 flex items-start gap-3 text-xs text-amber-950">
        <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <div className="font-bold">
            {L(
              lang,
              'Aide à la décision de démonstration — Grilles pratiques en BROUILLON (à valider par LEONI)',
              'Demonstration Decision Support — DRAFT Practical Rubrics (pending LEONI validation)',
              'مساعدة قرار تجريبية — شبكات التمارين التطبيقية في حالة مسودة (بانتظار مصادقة LEONI)'
            )}
          </div>
          <p className="text-[11px] text-amber-900 leading-relaxed">
            {getLocalizedText(ASSIGNMENT_RECOMMENDATION_DEMO_DISCLAIMER, lang)}
          </p>
        </div>
      </div>

      {/* En-tête explicatif */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-indigo-600" />
            <span>{t.tabSmartAssignment}</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {L(
              lang,
              'Moteur déterministe explicable : évalue chaque exigence pratique structurée par poste avant tout score indicatif secondaire, sans compenser une lacune pratique par la théorie ou l’urgence production.',
              'Deterministic explainable engine: evaluates every structured practical requirement per workstation before any secondary indicative score, without letting theory or production urgency override practical gaps.'
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadAllSuggestions}
            disabled={loadingSuggestions}
            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingSuggestions ? 'animate-spin' : ''}`} />
            <span>{L(lang, 'Actualiser', 'Refresh')}</span>
          </button>
          <div className="text-xs font-mono font-bold text-slate-600 bg-slate-100 px-3 py-2 rounded-xl">
            <span>
              {candidateRecruits.length} {L(lang, 'opérateurs candidats', 'candidate operators')}
            </span>
          </div>
        </div>
      </div>

      {feedbackBanner && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-start justify-between gap-3 ${
            feedbackBanner.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-amber-50 border-amber-300 text-amber-950'
          }`}
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{feedbackBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-xs font-bold underline shrink-0 cursor-pointer"
          >
            {t.close}
          </button>
        </div>
      )}

      {/* Liste des recrues candidates avec recommandations explicables */}
      <div className="space-y-4">
        {candidateRecruits.map((recruit) => {
          const suggestions = suggestionsMap[recruit.id] || [];
          const isExpanded = expandedRecruitId === recruit.id;
          const rejections = recruit.historiqueRefusAffectation || [];
          const isSchoolOk = recruit.ecoleValidee && recruit.ecoleJoursValides >= 5;
          const isDerogationAssigned = Boolean(recruit.traceAffectation?.estDerogation);

          return (
            <div
              key={recruit.id}
              className={`bg-white rounded-2xl border transition-all shadow-2xs ${
                isExpanded ? 'border-blue-400 ring-2 ring-blue-50' : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              {/* Ligne récapitulative recrue */}
              <div
                onClick={() => setExpandedRecruitId(isExpanded ? null : recruit.id)}
                className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 cursor-pointer"
              >
                <div className="flex items-start sm:items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-800 font-bold flex items-center justify-center shrink-0">
                    {recruit.prenom.charAt(0)}
                    {recruit.nom.charAt(0)}
                  </div>

                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900 text-sm sm:text-base">
                        {recruit.nom} {recruit.prenom}
                      </span>
                      <RecruitStatusBadge status={recruit.statut} size="sm" lang={lang} />
                      {recruit.workstationNature && (
                        <span
                          className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                            recruit.workstationNature === 'CRITIQUE'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {recruit.workstationNature === 'CRITIQUE'
                            ? L(lang, 'Critique', 'Critical', 'حرج')
                            : L(lang, 'Initial', 'Initial', 'أولي')}
                        </span>
                      )}
                      {isDerogationAssigned && (
                        <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                          {L(lang, 'Affectation dérogatoire', 'Waiver assignment', 'تعيين استثنائي')}
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2 font-mono">
                      <span>
                        {t.cin}: {maskCIN(recruit.cin, currentUser.role)}
                      </span>
                      <span>•</span>
                      <span>
                        {L(lang, 'Assiduité', 'Attendance')}: {recruit.ecoleJoursValides}/5
                        {L(lang, 'j', 'd')} {isSchoolOk ? '✓' : '⚠️'}
                      </span>
                      <span>•</span>
                      <span>
                        {L(lang, 'Théorie', 'Theory')}: {recruit.ecoleScoreTheorie ?? '—'} / 20
                      </span>
                      {recruit.ecoleScorePratique !== undefined && (
                        <>
                          <span>•</span>
                          <span className="text-slate-400">
                            {L(lang, 'Pratique école (héritée)', 'School practical (legacy)')}:{' '}
                            {recruit.ecoleScorePratique}/20
                          </span>
                        </>
                      )}
                      {recruit.segmentPrevisionnel && (
                        <>
                          <span>•</span>
                          <span className="text-indigo-600 font-semibold">
                            {L(lang, 'Cible', 'Target')}: {recruit.segmentPrevisionnel}
                          </span>
                        </>
                      )}
                    </div>

                    {isDerogationAssigned && recruit.traceAffectation && (
                      <div className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1 mt-1 inline-block">
                        {L(lang, 'Statut initial conservé', 'Preserved initial status')} :{' '}
                        <strong>{recruit.traceAffectation.statutRecommandationInitial || '—'}</strong>
                        {recruit.traceAffectation.motifDerogation && (
                          <> — « {recruit.traceAffectation.motifDerogation} »</>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {rejections.length > 0 && (
                    <span className="text-[11px] font-bold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200 flex items-center gap-1">
                      <History className="w-3.5 h-3.5 text-amber-600" />
                      <span>
                        {rejections.length} {L(lang, 'refus consigné(s)', 'logged rejection(s)')}
                      </span>
                    </span>
                  )}

                  <div className="text-right">
                    <span className="text-xs font-bold text-blue-700 block">
                      {suggestions.length} {L(lang, 'postes analysés', 'workstations analyzed')}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {isExpanded
                        ? L(lang, 'Masquer l’analyse', 'Hide analysis')
                        : L(lang, 'Voir recommandations', 'View recommendations')}
                    </span>
                  </div>

                  <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-500">
                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </div>
                </div>
              </div>

              {/* Panneau déplié des recommandations explicables */}
              {isExpanded && (
                <div className="p-4 sm:p-5 border-t border-slate-100 bg-slate-50/50 space-y-4">
                  {/* Historique des refus antérieurs s'il existe */}
                  {rejections.length > 0 && (
                    <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5 space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                        <History className="w-4 h-4 text-amber-600" />
                        <span>
                          {L(
                            lang,
                            'Historique des suggestions refusées pour cette recrue',
                            'History of rejected suggestions for this recruit'
                          )}
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {rejections.map((rej) => (
                          <div
                            key={rej.id}
                            className="text-xs text-amber-800 bg-white/80 p-2 rounded-lg border border-amber-100"
                          >
                            <div className="flex items-center justify-between font-mono text-[11px]">
                              <span className="font-bold">{rej.workstationIntitule}</span>
                              <span>
                                {formatDateDisplay(rej.dateRefus)} {L(lang, 'par', 'by')}{' '}
                                {rej.refuseParNom}
                              </span>
                            </div>
                            <div className="text-[11px] mt-0.5 text-slate-700 italic">
                              « {rej.motifRefus} »
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Recommandations ordonnées par statut (puis score secondaire, puis besoin) */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        {L(
                          lang,
                          'Analyse explicable par poste (statut prioritaire avant score indicatif)',
                          'Explainable Workstation Analysis (status precedes indicative score)'
                        )}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {L(
                          lang,
                          'Décision humaine obligatoire • Aucune validation pratique automatique',
                          'Human decision mandatory • Zero automatic practical validation'
                        )}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-3">
                      {suggestions.map((sugg) => {
                        const ws = sugg.workstation;
                        const rec = sugg.recommendation;
                        const status = rec?.statutRecommandation || sugg.statutRecommandation || 'DONNEES_INSUFFISANTES';
                        const statusMeta = getRecommendationStatusMeta(status, lang);
                        const isCritical = ws.typologie === 'CRITIQUE';
                        const isCurrentPost = recruit.workstationId === ws.id;
                        const canAssignNormally =
                          sugg.prerequisConformes &&
                          (status === 'COMPATIBLE' || status === 'COMPATIBLE_AVEC_ACCOMPAGNEMENT');
                        const derogationAllowed = rec ? rec.derogationPossible : true;

                        return (
                          <div
                            key={ws.id}
                            className={`p-4 rounded-xl border bg-white space-y-3 transition-all ${
                              status === 'COMPATIBLE'
                                ? 'border-emerald-300 ring-1 ring-emerald-100 shadow-2xs'
                                : status === 'COMPATIBLE_AVEC_ACCOMPAGNEMENT'
                                ? 'border-sky-300 ring-1 ring-sky-100 shadow-2xs'
                                : status === 'DONNEES_INSUFFISANTES'
                                ? 'border-amber-200'
                                : 'border-rose-200'
                            }`}
                          >
                            {/* En-tête poste : STATUT DE RECOMMANDATION EN PREMIER, score indicatif en secondaire */}
                            <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                              <div className="space-y-1.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={`text-[11px] font-extrabold uppercase px-2.5 py-0.5 rounded-full border ${statusMeta.className}`}
                                  >
                                    {statusMeta.label}
                                  </span>

                                  <span className="font-mono text-xs font-extrabold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                                    {ws.code}
                                  </span>
                                  <span className="font-bold text-sm text-slate-900">
                                    {lang === 'ar' ? ws.intituleAr : ws.intituleFr}
                                  </span>
                                  <span
                                    className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                                      isCritical
                                        ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                        : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                    }`}
                                  >
                                    {isCritical ? t.workstationCritical : t.workstationInitial}
                                  </span>
                                  {isCurrentPost && (
                                    <span className="text-[10px] font-bold bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full">
                                      {L(lang, 'Poste Actuel', 'Current Station')}
                                    </span>
                                  )}
                                </div>

                                <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                                  <span>
                                    {L(lang, 'Segment', 'Segment')} : {ws.segment}
                                  </span>
                                  <span>•</span>
                                  <span>
                                    {L(lang, 'Ligne', 'Line')} : {ws.ligne}
                                  </span>
                                  <span>•</span>
                                  <span>
                                    {L(lang, 'Formateur', 'Trainer')} : {ws.formateurReferentNom}
                                  </span>
                                </div>
                              </div>

                              {/* Score indicatif secondaire */}
                              <div className="flex items-center gap-3 shrink-0 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                                <div className="text-right">
                                  <div className="text-sm font-extrabold font-mono text-slate-800">
                                    {rec && rec.scoreIndicatif !== null
                                      ? `${rec.scoreIndicatif}%`
                                      : '—'}
                                  </div>
                                  <span className="text-[10px] text-slate-500 font-semibold block">
                                    {L(lang, 'Score indicatif (secondaire)', 'Indicative score (secondary)')}
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Besoin de production ouvert : affiché SÉPARÉMENT de la compatibilité */}
                            {rec?.besoinProduction && rec.besoinProduction.placesRestantes > 0 && (
                              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-indigo-50/70 border border-indigo-200 text-[11px] text-indigo-950">
                                <div className="flex items-center gap-1.5 font-semibold">
                                  <Target className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                                  <span>
                                    {L(lang, 'Besoin production ouvert', 'Open production need')} :{' '}
                                    <strong>
                                      {rec.besoinProduction.placesRestantes}{' '}
                                      {L(lang, 'poste(s) restant(s)', 'slot(s) remaining')}
                                    </strong>{' '}
                                    ({L(lang, 'priorité', 'priority')}{' '}
                                    <strong>{rec.besoinProduction.priorite}</strong>)
                                  </span>
                                </div>
                                <span className="text-[10px] text-indigo-700 italic">
                                  {L(
                                    lang,
                                    'Information opérationnelle — ne modifie pas la compatibilité',
                                    'Operational info — does not override compatibility'
                                  )}
                                </span>
                              </div>
                            )}

                            {/* Détail des exigences pratiques structurées du poste */}
                            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/80 space-y-2 text-xs">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-bold text-slate-700 flex items-center gap-1.5 text-[11px] uppercase tracking-wider">
                                  <Wrench className="w-3.5 h-3.5 text-blue-600" />
                                  <span>
                                    {L(
                                      lang,
                                      'Exigences pratiques structurées du poste',
                                      'Structured Workstation Practical Requirements'
                                    )}
                                  </span>
                                </span>
                                <span className="text-[10px] text-slate-500 font-mono">
                                  {rec ? rec.exigencesPratiquesEvaluees.length : 0}{' '}
                                  {L(lang, 'exigence(s) démo (BROUILLON)', 'demo req(s) (DRAFT)')}
                                </span>
                              </div>

                              {rec && rec.exigencesPratiquesEvaluees.length > 0 ? (
                                <div className="space-y-1.5">
                                  {rec.exigencesPratiquesEvaluees.map((reqEval) => {
                                    const reqMeta = getRequirementStatusMeta(reqEval.statut, lang);
                                    const needsAction = reqEval.statut !== 'VALIDEE';

                                    return (
                                      <div
                                        key={reqEval.requirement.id}
                                        className="p-2.5 rounded-lg bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                      >
                                        <div className="space-y-0.5">
                                          <div className="flex flex-wrap items-center gap-1.5">
                                            <span className="font-bold text-slate-900 text-xs">
                                              {getFamilyLabel(reqEval.requirement.exerciseFamily)}
                                            </span>
                                            <span
                                              className={`text-[10px] font-bold px-2 py-0.5 rounded border ${reqMeta.className}`}
                                            >
                                              {reqMeta.label}
                                            </span>
                                            <span
                                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                                                reqEval.requirement.obligatoire
                                                  ? 'bg-slate-200 text-slate-800'
                                                  : 'bg-slate-100 text-slate-600'
                                              }`}
                                            >
                                              {reqEval.requirement.obligatoire
                                                ? L(lang, 'Obligatoire', 'Mandatory')
                                                : L(lang, 'Optionnelle', 'Optional')}
                                            </span>
                                            {!reqEval.derogeable && (
                                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-800">
                                                {L(lang, 'Non dérogeable', 'Non-derogable')}
                                              </span>
                                            )}
                                            <span className="text-[10px] font-mono text-slate-500">
                                              {L(lang, 'Seuil', 'Min')} ≥ {reqEval.niveauMinimalRequis}%
                                              {reqEval.scoreMoyenIndicatifPourcent !== null &&
                                                ` • ${L(lang, 'Obs.', 'Obs.')} ${reqEval.scoreMoyenIndicatifPourcent}%`}
                                            </span>
                                          </div>

                                          <p className="text-[11px] text-slate-600">
                                            {lang === 'ar'
                                              ? reqEval.detailsAr
                                              : lang === 'en'
                                              ? reqEval.detailsEn
                                              : reqEval.detailsFr}
                                          </p>

                                          <div className="text-[10px] text-slate-400 font-mono flex flex-wrap gap-2">
                                            {reqEval.versionGrilleObservee && (
                                              <span>
                                                {L(lang, 'Grille', 'Rubric')}: {reqEval.versionGrilleObservee}
                                              </span>
                                            )}
                                            {reqEval.dateDerniereEvaluation && (
                                              <span>
                                                • {L(lang, 'Évalué le', 'Assessed')}:{' '}
                                                {formatDateDisplay(reqEval.dateDerniereEvaluation)}
                                              </span>
                                            )}
                                            {reqEval.brouillonEnCoursId && (
                                              <span className="text-sky-700 font-semibold">
                                                • {L(lang, 'Brouillon en cours présent', 'Active draft present')}
                                              </span>
                                            )}
                                          </div>
                                        </div>

                                        {needsAction && onOpenPracticalExercise && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              onOpenPracticalExercise(
                                                recruit.id,
                                                reqEval.requirement.exerciseFamily,
                                                ws.id,
                                                reqEval.requirement.exerciseId
                                              )
                                            }
                                            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-[11px] font-bold shrink-0 cursor-pointer"
                                          >
                                            {L(
                                              lang,
                                              'Évaluer / compléter l’exercice',
                                              'Assess / complete exercise',
                                              'تقييم / إكمال التمرين'
                                            )}
                                          </button>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : (
                                <p className="text-[11px] text-slate-500">
                                  {L(
                                    lang,
                                    'Aucune exigence pratique structurée configurée pour ce poste (compatibilité déterminée par les prérequis école).',
                                    'No structured practical requirement configured for this workstation (compatibility driven by school prerequisites).'
                                  )}
                                </p>
                              )}
                            </div>

                            {/* Justifications, Accompagnement, Avertissements & Blocages */}
                            <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 space-y-2 text-xs">
                              <span className="font-bold text-slate-700 flex items-center gap-1.5 text-[11px] uppercase tracking-wider">
                                <Info className="w-3.5 h-3.5 text-blue-600" />
                                <span>{t.whyThisSuggestion}</span>
                              </span>

                              <ul className="space-y-1 pl-4 list-disc text-slate-600 text-[11px]">
                                {(lang === 'ar'
                                  ? sugg.raisonsCompatibiliteAr
                                  : sugg.raisonsCompatibiliteFr
                                ).map((r, i) => (
                                  <li key={i}>{r}</li>
                                ))}
                              </ul>

                              {rec && rec.accompagnementRequisFr.length > 0 && (
                                <div className="bg-sky-50 border border-sky-200 p-2 rounded-lg text-sky-900 text-[11px] space-y-1">
                                  <span className="font-bold block">
                                    {L(lang, 'Accompagnement recommandé au poste :', 'Recommended on-station coaching:')}
                                  </span>
                                  <ul className="list-disc pl-4 space-y-0.5">
                                    {(lang === 'ar'
                                      ? rec.accompagnementRequisAr
                                      : lang === 'en'
                                      ? rec.accompagnementRequisEn
                                      : rec.accompagnementRequisFr
                                    ).map((item, idx) => (
                                      <li key={idx}>{item}</li>
                                    ))}
                                  </ul>
                                </div>
                              )}

                              {rec && rec.avertissementsFr.length > 0 && (
                                <div className="bg-amber-50 border border-amber-200 p-2 rounded-lg text-amber-900 text-[11px] space-y-1">
                                  <span className="font-bold flex items-center gap-1">
                                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                                    <span>{L(lang, 'Avertissements :', 'Warnings:')}</span>
                                  </span>
                                  <ul className="list-disc pl-4 space-y-0.5">
                                    {(lang === 'ar'
                                      ? rec.avertissementsAr
                                      : lang === 'en'
                                      ? rec.avertissementsEn
                                      : rec.avertissementsFr
                                    ).map((w, idx) => (
                                      <li key={idx}>{w}</li>
                                    ))}
                                  </ul>
                                </div>
                              )}

                              {rec && rec.pointsBloquantsFr.length > 0 && (
                                <div className="bg-rose-50 border border-rose-200 p-2 rounded-lg text-rose-800 text-[11px] space-y-1">
                                  <span className="font-bold flex items-center gap-1">
                                    <Lock className="w-3.5 h-3.5 text-rose-600" />
                                    <span>
                                      {L(
                                        lang,
                                        'Points bloquants (Verrou Poka-Yoke) :',
                                        'Blocking points (Poka-Yoke Lock):'
                                      )}
                                    </span>
                                  </span>
                                  <ul className="list-disc pl-4 space-y-0.5">
                                    {(lang === 'ar'
                                      ? rec.pointsBloquantsAr
                                      : lang === 'en'
                                      ? rec.pointsBloquantsEn
                                      : rec.pointsBloquantsFr
                                    ).map((pb, pbi) => (
                                      <li key={pbi}>{pb}</li>
                                    ))}
                                  </ul>
                                </div>
                              )}

                              {rec && (
                                <div className="text-[10px] text-slate-400 font-mono pt-1 border-t border-slate-200/60">
                                  {lang === 'en'
                                    ? rec.formuleScoreIndicatifEn
                                    : rec.formuleScoreIndicatifFr}{' '}
                                  • {rec.modelVersion}
                                </div>
                              )}
                            </div>

                            {/* Actions d'affectation ou de refus avec motif */}
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                              <div className="text-[11px] text-slate-400 font-mono">
                                {L(lang, 'Prérequis école', 'School prerequisites')} :{' '}
                                {L(lang, 'Assiduité', 'Attendance')} {ws.prerequis.assiduiteMinJours}
                                {L(lang, 'j', 'd')} • {L(lang, 'Théorie min', 'Min theory')}{' '}
                                {ws.prerequis.noteEcoleMin}/20
                              </div>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleOpenRejection(recruit, ws)}
                                  className="min-h-[44px] px-3 py-1.5 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-600 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                                >
                                  <ThumbsDown className="w-3.5 h-3.5 text-slate-500" />
                                  <span>{t.rejectSuggestion}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleApplyAssignment(recruit, sugg)}
                                  disabled={isSubmitting}
                                  className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer shadow-2xs transition-colors ${
                                    !canAssignNormally
                                      ? !derogationAllowed
                                        ? 'bg-rose-100 hover:bg-rose-200 text-rose-900 border border-rose-300'
                                        : 'bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300'
                                      : 'bg-blue-700 hover:bg-blue-800 text-white'
                                  }`}
                                >
                                  {!canAssignNormally ? (
                                    !derogationAllowed ? (
                                      <>
                                        <XCircle className="w-4 h-4 text-rose-700" />
                                        <span>
                                          {L(
                                            lang,
                                            'Bloqué (non dérogeable)',
                                            'Blocked (non-derogable)'
                                          )}
                                        </span>
                                      </>
                                    ) : (
                                      <>
                                        <Lock className="w-4 h-4 text-rose-600" />
                                        <span>
                                          {L(
                                            lang,
                                            'Verrou Poka-Yoke (Dérogation)',
                                            'Poka-Yoke Lock (Waiver)'
                                          )}
                                        </span>
                                      </>
                                    )
                                  ) : (
                                    <>
                                      <CheckCircle2 className="w-4 h-4" />
                                      <span>
                                        {isCurrentPost
                                          ? L(lang, 'Confirmer le poste', 'Confirm workstation')
                                          : t.confirmAssignment}
                                      </span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Modal Saisie du motif impératif de refus de suggestion */}
      {rejectionModal.isOpen && rejectionModal.recruit && rejectionModal.workstation && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                <ThumbsDown className="w-5 h-5 text-amber-600" />
                <span>{t.rejectSuggestion}</span>
              </h3>
              <button
                type="button"
                onClick={() =>
                  setRejectionModal({ isOpen: false, recruit: null, workstation: null, motif: '' })
                }
                className="text-slate-400 hover:text-slate-600 text-sm font-bold min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                ✕
              </button>
            </div>

            <div className="bg-amber-50 p-3.5 rounded-xl border border-amber-200 text-xs text-amber-900 space-y-1">
              <span className="font-bold block">
                {L(lang, 'Consignation de la décision formateur :', 'Trainer decision log:')}
              </span>
              <p>
                {L(lang, 'Vous refusez l’affectation de', 'You are rejecting the assignment of')}{' '}
                <strong>
                  {rejectionModal.recruit.nom} {rejectionModal.recruit.prenom}
                </strong>{' '}
                {L(lang, 'au poste', 'to workstation')}{' '}
                <strong>
                  {rejectionModal.workstation.code} ({rejectionModal.workstation.intituleFr})
                </strong>
                .
              </p>
              <p className="text-[11px] text-amber-800">
                {L(
                  lang,
                  'Le motif saisi sera audité et conservé dans l’historique local de la recrue.',
                  'The reason entered will be audited and kept in the recruit’s local history.'
                )}
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">
                {t.rejectionReasonPrompt} <span className="text-rose-600">*</span>
              </label>
              <textarea
                value={rejectionModal.motif}
                onChange={(e) => setRejectionModal((prev) => ({ ...prev, motif: e.target.value }))}
                placeholder={L(
                  lang,
                  'Ex : Réorientation vers poste initial insertion pour consolidation du geste...',
                  'E.g.: Redirect to initial insertion station to consolidate gesture precision...'
                )}
                rows={3}
                className="w-full p-3 rounded-xl border border-slate-300 text-xs sm:text-sm focus:border-amber-600 focus:outline-hidden"
                required
              />
            </div>

            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">
                {L(lang, 'Motifs fréquents atelier :', 'Common shop-floor reasons:')}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(lang === 'en'
                  ? [
                      'Gesture consolidation required on initial workstation',
                      'High fine dexterity better suited for insertion station',
                      'Headcount balancing preference for Cabin Segment',
                      'Visual aptitude better aligned with dimensional control'
                    ]
                  : [
                      'Consolidation du geste sur poste initial requise',
                      'Dextérité fine supérieure orientée vers insertion',
                      'Préférence pour équilibrage effectif Segment Habitacle',
                      'Aptitude visuelle testée plus adaptée au contrôle géométrique'
                    ]
                ).map((sugMotif, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setRejectionModal((prev) => ({ ...prev, motif: sugMotif }))}
                    className="text-[11px] bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-1 rounded-md text-left cursor-pointer"
                  >
                    {sugMotif}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() =>
                  setRejectionModal({ isOpen: false, recruit: null, workstation: null, motif: '' })
                }
                className="min-h-[48px] px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={handleConfirmRejection}
                disabled={!rejectionModal.motif.trim() || isSubmitting}
                className="min-h-[48px] px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs sm:text-sm cursor-pointer shadow-2xs disabled:opacity-50"
              >
                {isSubmitting
                  ? L(lang, 'Consignation...', 'Logging...')
                  : L(lang, 'Confirmer le refus', 'Confirm rejection')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
