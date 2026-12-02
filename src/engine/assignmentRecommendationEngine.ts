/**
 * LEONI QualiTrack - Moteur Pur de Recommandation Explicable des Postes (Phase 2B)
 *
 * GARANTIES ARCHITECTURALES :
 * - Fonction pure et déterministe : aucun accès à localStorage, React, Date.now(),
 *   Math.random(), fetch ou repositoryInstance.
 * - Toute comparaison temporelle utilise exclusivement `referenceDateIso` injectée.
 * - Le statut explicite de recommandation prime toujours sur le score numérique secondaire.
 * - Une bonne note théorique ne compense jamais une compétence pratique manquante ou insuffisante.
 * - Une urgence de production ne masque ni n'annule jamais une exigence critique non satisfaite.
 * - Les données historiques héritées (testPratiqueValide, ecoleScorePratique, GestureEvaluationReport)
 *   ne satisfont jamais une exigence pratique structurée.
 * - Les grilles pratiques restent en BROUILLON : le résultat est toujours une aide à la décision
 *   de démonstration à valider par LEONI.
 */

import {
  ASSIGNMENT_RECOMMENDATION_DEMO_DISCLAIMER,
  ASSIGNMENT_RECOMMENDATION_MODEL_VERSION,
  AssignmentRecommendationParameters,
  AssignmentRecommendationProductionContext,
  AssignmentRecommendationResult,
  DEFAULT_RECOMMENDATION_WEIGHTS,
  PracticalRequirementEvaluationResult,
  PracticalRequirementStatus,
  WorkstationPracticalRequirement,
  WorkstationRecommendationStatus
} from '../types/assignmentRecommendation';
import {
  ALL_PRACTICAL_EXERCISE_FAMILIES,
  PRACTICAL_EXERCISE_FAMILIES,
  PracticalExerciseAttempt
} from '../types/practicalExercises';
import {
  AssignmentSuggestion,
  GestureEvaluationReport,
  ProductionNeed,
  Recruit,
  RoleValidationRecord,
  Workstation
} from '../types';
import { PracticalExerciseEngine } from './practicalExerciseEngine';
import { evaluatePracticalAttemptCoValidation } from './qualificationEligibilityEngine';

export interface EvaluateWorkstationRecommendationInput {
  recruit: Recruit;
  workstation: Workstation;
  productionNeeds: ProductionNeed[];
  /** Si non fourni, utilise `workstation.exigencesPratiques || []` */
  practicalRequirements?: WorkstationPracticalRequirement[];
  practicalAttempts: PracticalExerciseAttempt[];
  legacyGestureReports?: GestureEvaluationReport[];
  /** Phase 3A : enregistrements de co-validation Qualité sur exercices pratiques */
  roleValidations?: RoleValidationRecord[];
  parameters: AssignmentRecommendationParameters;
  /** Date ISO injectée pour garantir un calcul 100 % pur et déterministe */
  referenceDateIso: string;
}

export interface EvaluateAllWorkstationsInput {
  recruit: Recruit;
  workstations: Workstation[];
  productionNeeds: ProductionNeed[];
  practicalAttempts: PracticalExerciseAttempt[];
  legacyGestureReports?: GestureEvaluationReport[];
  roleValidations?: RoleValidationRecord[];
  parameters: AssignmentRecommendationParameters;
  referenceDateIso: string;
}

const STATUS_SORT_RANK: Record<WorkstationRecommendationStatus, number> = {
  COMPATIBLE: 0,
  COMPATIBLE_AVEC_ACCOMPAGNEMENT: 1,
  DONNEES_INSUFFISANTES: 2,
  NON_RECOMMANDE: 3
};

const NEED_PRIORITY_RANK: Record<ProductionNeed['priorite'], number> = {
  CRITIQUE: 0,
  URGENTE: 1,
  NORMALE: 2
};

/**
 * Hachage déterministe FNV-1a (non cryptographique) destiné uniquement à l'empreinte
 * de fraîcheur des données d'entrée (`dataFingerprint`) et aux identifiants reproductibles.
 */
function deterministicHashHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0').toUpperCase();
}

/**
 * Ajoute un nombre de mois à une date ISO de manière pure (sans horloge système).
 */
function addMonthsIso(baseIso: string, months: number): string | null {
  const parsed = Date.parse(baseIso);
  if (!Number.isFinite(parsed) || !Number.isFinite(months) || months <= 0) return null;
  const date = new Date(parsed);
  const targetYear = date.getUTCFullYear();
  const targetMonth = date.getUTCMonth() + Math.floor(months);
  const targetDay = date.getUTCDate();
  const result = new Date(
    Date.UTC(
      targetYear,
      targetMonth,
      1,
      date.getUTCHours(),
      date.getUTCMinutes(),
      date.getUTCSeconds(),
      date.getUTCMilliseconds()
    )
  );
  const maxDayInMonth = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)
  ).getUTCDate();
  result.setUTCDate(Math.min(targetDay, maxDayInMonth));
  return result.toISOString();
}

function getAttemptChronoTs(attempt: PracticalExerciseAttempt): number {
  const raw =
    attempt.dateCloture ||
    attempt.horodatageDerniereModification ||
    attempt.dateDebut ||
    attempt.horodatageCreation;
  const ts = Date.parse(raw);
  return Number.isFinite(ts) ? ts : 0;
}

function compareAttemptsDesc(a: PracticalExerciseAttempt, b: PracticalExerciseAttempt): number {
  const tsDiff = getAttemptChronoTs(b) - getAttemptChronoTs(a);
  if (tsDiff !== 0) return tsDiff;
  const verDiff = (b.versionTentative || 1) - (a.versionTentative || 1);
  if (verDiff !== 0) return verDiff;
  return b.id.localeCompare(a.id);
}

function formatIsoDay(iso: string | undefined): string {
  if (!iso) return '—';
  return iso.slice(0, 10);
}

function normalizeWeights(params: AssignmentRecommendationParameters): {
  pratique: number;
  theorie: number;
  assiduite: number;
} {
  const p = Number.isFinite(params.poidsPratique) && params.poidsPratique >= 0 ? params.poidsPratique : DEFAULT_RECOMMENDATION_WEIGHTS.pratique;
  const t = Number.isFinite(params.poidsTheorie) && params.poidsTheorie >= 0 ? params.poidsTheorie : DEFAULT_RECOMMENDATION_WEIGHTS.theorie;
  const a = Number.isFinite(params.poidsAssiduite) && params.poidsAssiduite >= 0 ? params.poidsAssiduite : DEFAULT_RECOMMENDATION_WEIGHTS.assiduite;
  const sum = p + t + a;
  if (sum <= 0) {
    return {
      pratique: DEFAULT_RECOMMENDATION_WEIGHTS.pratique,
      theorie: DEFAULT_RECOMMENDATION_WEIGHTS.theorie,
      assiduite: DEFAULT_RECOMMENDATION_WEIGHTS.assiduite
    };
  }
  return {
    pratique: Math.round((p / sum) * 1000) / 1000,
    theorie: Math.round((t / sum) * 1000) / 1000,
    assiduite: Math.round((a / sum) * 1000) / 1000
  };
}

function computeExpirationInfo(
  attempt: PracticalExerciseAttempt,
  requirement: WorkstationPracticalRequirement,
  parameters: AssignmentRecommendationParameters,
  referenceDateIso: string
): { isExpired: boolean; effectiveExpirationIso?: string } {
  const refTs = Date.parse(referenceDateIso);
  if (!Number.isFinite(refTs)) {
    return { isExpired: false, effectiveExpirationIso: attempt.dateExpiration };
  }

  const candidateDates: string[] = [];
  if (attempt.dateExpiration && Number.isFinite(Date.parse(attempt.dateExpiration))) {
    candidateDates.push(attempt.dateExpiration);
  }

  const validityMonths =
    requirement.dureeValiditeMois ?? parameters.validiteExercicePratiqueDefautMois;
  if (typeof validityMonths === 'number' && validityMonths > 0) {
    const baseDate =
      attempt.dateCloture || attempt.horodatageDerniereModification || attempt.dateDebut;
    const calculated = addMonthsIso(baseDate, validityMonths);
    if (calculated) {
      candidateDates.push(calculated);
    }
  }

  if (candidateDates.length === 0) {
    return { isExpired: false };
  }

  candidateDates.sort((a, b) => Date.parse(a) - Date.parse(b));
  const earliestExpiration = candidateDates[0];
  return {
    isExpired: Date.parse(earliestExpiration) < refTs,
    effectiveExpirationIso: earliestExpiration
  };
}

function findApplicableOpenNeed(
  workstation: Workstation,
  productionNeeds: ProductionNeed[]
): { need?: ProductionNeed; context?: AssignmentRecommendationProductionContext } {
  const openNeeds = productionNeeds
    .filter(
      (n) =>
        n.workstationId === workstation.id &&
        (n.statut === 'OUVERT' || n.statut === 'PARTIEL') &&
        n.quantiteDemandee - n.quantitePourvue > 0
    )
    .sort((a, b) => {
      const pDiff = NEED_PRIORITY_RANK[a.priorite] - NEED_PRIORITY_RANK[b.priorite];
      if (pDiff !== 0) return pDiff;
      return a.dateCible.localeCompare(b.dateCible);
    });

  const best = openNeeds[0];
  if (!best) return {};

  return {
    need: best,
    context: {
      needId: best.id,
      priorite: best.priorite,
      placesRestantes: Math.max(0, best.quantiteDemandee - best.quantitePourvue),
      quantiteDemandee: best.quantiteDemandee,
      quantitePourvue: best.quantitePourvue,
      statut: best.statut,
      dateCible: best.dateCible,
      estDistinctDeCompatibilite: true
    }
  };
}

/**
 * Évalue une exigence pratique donnée d'un poste à partir des tentatives de la recrue.
 * Applique strictement toutes les règles de cycle de vie :
 * - BROUILLON, ANNULEE, REPRISE_DEMANDEE, EXPIREE, VERSION_GRILLE_INCOMPATIBLE ;
 * - cohérence workstationId si exigée ;
 * - distinction explicite entre NON_EVALUEE et DONNEES_HISTORIQUES_UNIQUEMENT.
 */
export function evaluateSinglePracticalRequirement(
  recruit: Recruit,
  workstation: Workstation,
  requirement: WorkstationPracticalRequirement,
  practicalAttempts: PracticalExerciseAttempt[],
  legacyGestureReports: GestureEvaluationReport[],
  parameters: AssignmentRecommendationParameters,
  referenceDateIso: string,
  roleValidations: RoleValidationRecord[] = []
): PracticalRequirementEvaluationResult {
  const familyMeta = PRACTICAL_EXERCISE_FAMILIES[requirement.exerciseFamily];
  const familyFr = familyMeta?.label.fr || requirement.exerciseFamily;
  const familyEn = familyMeta?.label.en || requirement.exerciseFamily;
  const familyAr = familyMeta?.label.ar || requirement.exerciseFamily;

  const avertissementsFr: string[] = [];
  const avertissementsEn: string[] = [];
  const avertissementsAr: string[] = [];

  // Filtrage strict par recrue, famille (et exerciseId / workstationId si configurés)
  const familyAttempts = practicalAttempts.filter((a) => {
    if (a.recrueId !== recruit.id) return false;
    if (a.famille !== requirement.exerciseFamily) return false;
    if (requirement.exerciseId && a.exerciseId !== requirement.exerciseId) return false;
    return true;
  });

  const scopedAttempts = requirement.exigerCoherencePoste
    ? familyAttempts.filter((a) => a.workstationId === workstation.id)
    : familyAttempts;

  if (
    requirement.exigerCoherencePoste &&
    familyAttempts.length > scopedAttempts.length
  ) {
    avertissementsFr.push(
      `Tentative(s) détectée(s) sur un autre poste ignorée(s) : ce poste exige une évaluation ciblée sur ${workstation.code}.`
    );
    avertissementsEn.push(
      `Attempt(s) recorded on another workstation ignored: this station requires an evaluation targeting ${workstation.code}.`
    );
    avertissementsAr.push(
      `تم استبعاد محاولات مسجلة في منصب آخر لأن هذا المنصب يشترط تقييماً موجهاً نحو ${workstation.code}.`
    );
  }

  const drafts = scopedAttempts
    .filter((a) => a.statut === 'BROUILLON')
    .sort(compareAttemptsDesc);
  const cancelled = scopedAttempts
    .filter((a) => a.statut === 'ANNULEE')
    .sort(compareAttemptsDesc);
  const closed = scopedAttempts
    .filter((a) => a.statut === 'COMPLETE')
    .sort(compareAttemptsDesc);

  const latestDraft = drafts[0];
  const latestClosed = closed[0];

  // Sélection Phase 2A officielle pour référence (utile pour détecter une ancienne tentative valide supplantée)
  const latestPhase2AValid = PracticalExerciseEngine.selectLatestValidAttempt(scopedAttempts, {
    recrueId: recruit.id,
    famille: requirement.exerciseFamily,
    exerciseId: requirement.exerciseId,
    nowIso: referenceDateIso
  });

  // Détection des données historiques héritées pour cette recrue
  const recruitLegacyReports = legacyGestureReports.filter((r) => r.recrueId === recruit.id);
  const hasLegacyData =
    recruit.testPratiqueValide === true ||
    typeof recruit.ecoleScorePratique === 'number' ||
    recruitLegacyReports.length > 0;

  const hasNonPositiveLegacyReport = recruitLegacyReports.some(
    (r) => r.resultatFinal === 'A_REVOIR' || r.resultatFinal === 'ECHEC'
  );

  const makeAccompanimentText = () => {
    if (requirement.commentaireAccompagnement) {
      return {
        fr: requirement.commentaireAccompagnement,
        en: requirement.commentaireAccompagnement,
        ar: requirement.commentaireAccompagnement
      };
    }
    return {
      fr: `Planifier l’exercice pratique « ${familyFr} » (niveau cible ${requirement.niveauMinimalRequis}%) avec accompagnement formateur.`,
      en: `Schedule practical exercise "${familyEn}" (target level ${requirement.niveauMinimalRequis}%) with trainer coaching.`,
      ar: `برمجة التمرين التطبيقي « ${familyAr} » (المستوى المطلوب ${requirement.niveauMinimalRequis}%) بمرافقة المؤطر.`
    };
  };

  // =========================================================================
  // CAS 1 : Aucune tentative clôturée (COMPLETE)
  // =========================================================================
  if (!latestClosed) {
    if (latestDraft) {
      avertissementsFr.push(
        `Un brouillon non clôturé existe (${latestDraft.id}, mis à jour le ${formatIsoDay(latestDraft.horodatageDerniereModification)}). Un brouillon ne constitue jamais une validation exploitable.`
      );
      avertissementsEn.push(
        `An unclosed draft exists (${latestDraft.id}, updated ${formatIsoDay(latestDraft.horodatageDerniereModification)}). A draft is never an actionable validation.`
      );
      avertissementsAr.push(
        `توجد مسودة غير مغلقة (${latestDraft.id}). المسودة لا تُعد أبداً مصادقة قابلة للاستغلال.`
      );
    }

    if (cancelled.length > 0) {
      avertissementsFr.push(
        `${cancelled.length} tentative(s) annulée(s) présente(s) dans l'historique — aucune tentative valide active.`
      );
      avertissementsEn.push(
        `${cancelled.length} cancelled attempt(s) found in history — no active valid attempt.`
      );
      avertissementsAr.push(
        `توجد ${cancelled.length} محاولة ملغاة في السجل — لا توجد أي محاولة صالحة حالياً.`
      );
    }

    if (hasLegacyData && !latestDraft && cancelled.length === 0) {
      if (hasNonPositiveLegacyReport) {
        avertissementsFr.push(
          `Rapport gestuel historique en échec ou à revoir détecté : ne constitue pas une preuve positive.`
        );
        avertissementsEn.push(
          `Historical gesture report marked fail or review detected: does not count as positive evidence.`
        );
        avertissementsAr.push(
          `تم رصد تقرير قديم بحالة فشل أو إعادة مراجعة: لا يُعد دليلاً إيجابياً.`
        );
      }

      const accomp = makeAccompanimentText();
      return {
        requirement,
        statut: 'DONNEES_HISTORIQUES_UNIQUEMENT',
        conforme: false,
        bloquant: false,
        derogeable: requirement.derogeable,
        versionGrilleAttendue: requirement.versionGrilleAttendue,
        scoreMoyenIndicatifPourcent: null,
        niveauMinimalRequis: requirement.niveauMinimalRequis,
        criteresCritiquesSousSeuilCount: 0,
        estDonneeHistoriqueUniquement: true,
        detailsFr: `Données historiques héritées uniquement : aucune tentative structurée valide pour « ${familyFr} » (niveau requis ${requirement.niveauMinimalRequis}%). Les anciens indicateurs ne se substituent pas à un exercice pratique structuré.`,
        detailsEn: `Legacy historical data only: no valid structured attempt for "${familyEn}" (required level ${requirement.niveauMinimalRequis}%). Legacy indicators do not substitute for a structured practical exercise.`,
        detailsAr: `معطيات تاريخية قديمة فقط: لا توجد محاولة منظمة صالحة لتمرين « ${familyAr} » (المستوى المطلوب ${requirement.niveauMinimalRequis}%).`,
        avertissementsFr,
        avertissementsEn,
        avertissementsAr,
        accompagnementRequisFr: !requirement.obligatoire ? accomp.fr : undefined,
        accompagnementRequisEn: !requirement.obligatoire ? accomp.en : undefined,
        accompagnementRequisAr: !requirement.obligatoire ? accomp.ar : undefined
      };
    }

    const accomp = makeAccompanimentText();
    return {
      requirement,
      statut: 'NON_EVALUEE',
      conforme: false,
      bloquant: false,
      derogeable: requirement.derogeable,
      brouillonEnCoursId: latestDraft?.id,
      brouillonEnCoursDate: latestDraft?.horodatageDerniereModification,
      versionGrilleAttendue: requirement.versionGrilleAttendue,
      scoreMoyenIndicatifPourcent: null,
      niveauMinimalRequis: requirement.niveauMinimalRequis,
      criteresCritiquesSousSeuilCount: 0,
      estDonneeHistoriqueUniquement: false,
      detailsFr: latestDraft
        ? `Exercice « ${familyFr} » non évalué (brouillon en cours non clôturé). Niveau requis : ${requirement.niveauMinimalRequis}%.`
        : `Exercice pratique « ${familyFr} » non encore évalué (niveau requis : ${requirement.niveauMinimalRequis}%).`,
      detailsEn: latestDraft
        ? `Exercise "${familyEn}" not evaluated (unclosed draft in progress). Required level: ${requirement.niveauMinimalRequis}%.`
        : `Practical exercise "${familyEn}" not yet evaluated (required level: ${requirement.niveauMinimalRequis}%).`,
      detailsAr: latestDraft
        ? `تمرين « ${familyAr} » غير مقيّم (مسودة مفتوحة غير مغلقة). المستوى المطلوب: ${requirement.niveauMinimalRequis}%.`
        : `التمرين التطبيقي « ${familyAr} » غير مقيّم بعد (المستوى المطلوب: ${requirement.niveauMinimalRequis}%).`,
      avertissementsFr,
      avertissementsEn,
      avertissementsAr,
      accompagnementRequisFr: !requirement.obligatoire ? accomp.fr : undefined,
      accompagnementRequisEn: !requirement.obligatoire ? accomp.en : undefined,
      accompagnementRequisAr: !requirement.obligatoire ? accomp.ar : undefined
    };
  }

  // Note informative si une tentative annulée existe alors qu'une tentative clôturée antérieure subsiste
  if (cancelled.length > 0) {
    const newestCancelled = cancelled[0];
    if (getAttemptChronoTs(newestCancelled) >= getAttemptChronoTs(latestClosed)) {
      avertissementsFr.push(
        `Une tentative ultérieure (${newestCancelled.id}) a été annulée ; la tentative clôturée précédente (${latestClosed.id}) demeure conservée dans l'historique.`
      );
      avertissementsEn.push(
        `A later attempt (${newestCancelled.id}) was cancelled; the previous closed attempt (${latestClosed.id}) remains preserved in history.`
      );
      avertissementsAr.push(
        `تم إلغاء محاولة لاحقة (${newestCancelled.id}) مع الاحتفاظ بالمحاولة المغلقة السابقة (${latestClosed.id}).`
      );
    }
  }

  // Recalcul pur de la synthèse depuis le snapshot figé de la tentative clôturée
  const verifiedSummary = PracticalExerciseEngine.evaluateAttempt(
    latestClosed.definitionSnapshot,
    latestClosed.evaluations
  );
  const evalDate =
    latestClosed.dateCloture ||
    latestClosed.horodatageDerniereModification ||
    latestClosed.dateDebut;
  const observedVersion = latestClosed.definitionSnapshot.versionGrille;

  // =========================================================================
  // CAS 2 : La tentative clôturée la plus récente demande une reprise (REPRISE_DEMANDEE)
  // Ne jamais présenter silencieusement une ancienne tentative valide comme statut courant valide !
  // =========================================================================
  if (latestClosed.decisionHumaine.decision === 'REPRISE_DEMANDEE') {
    if (latestPhase2AValid && latestPhase2AValid.id !== latestClosed.id) {
      avertissementsFr.push(
        `Une tentative antérieure valide (${latestPhase2AValid.id}) existe mais est invalidée par la reprise ultérieure demandée le ${formatIsoDay(evalDate)} (${latestClosed.id}).`
      );
      avertissementsEn.push(
        `An earlier valid attempt (${latestPhase2AValid.id}) exists but is superseded by the more recent rework request on ${formatIsoDay(evalDate)} (${latestClosed.id}).`
      );
      avertissementsAr.push(
        `توجد محاولة صالحة سابقة (${latestPhase2AValid.id}) لكنها أصبحت غير معتمدة بعد طلب الإعادة الأحدث بتاريخ ${formatIsoDay(evalDate)}.`
      );
    }

    const accomp = makeAccompanimentText();
    return {
      requirement,
      statut: 'INSUFFISANTE',
      conforme: false,
      bloquant: requirement.obligatoire,
      derogeable: requirement.derogeable,
      tentativeRetenueId: latestClosed.id,
      tentativeRetenue: latestClosed,
      tentativeRepriseRecenteId: latestClosed.id,
      brouillonEnCoursId:
        latestDraft && getAttemptChronoTs(latestDraft) >= getAttemptChronoTs(latestClosed)
          ? latestDraft.id
          : undefined,
      brouillonEnCoursDate:
        latestDraft && getAttemptChronoTs(latestDraft) >= getAttemptChronoTs(latestClosed)
          ? latestDraft.horodatageDerniereModification
          : undefined,
      versionGrilleObservee: observedVersion,
      versionGrilleAttendue: requirement.versionGrilleAttendue,
      dateDerniereEvaluation: evalDate,
      scoreMoyenIndicatifPourcent: verifiedSummary.scoreMoyenIndicatifPourcent,
      niveauMinimalRequis: requirement.niveauMinimalRequis,
      criteresCritiquesSousSeuilCount: verifiedSummary.criteresCritiquesSousSeuil.length,
      estDonneeHistoriqueUniquement: false,
      detailsFr: `Reprise demandée par le formateur sur « ${familyFr} » le ${formatIsoDay(evalDate)} (${latestClosed.decisionHumaine.commentaire || 'reprise requise'}). Compétence insuffisante pour affectation.`,
      detailsEn: `Trainer requested rework on "${familyEn}" on ${formatIsoDay(evalDate)} (${latestClosed.decisionHumaine.commentaire || 'rework required'}). Skill insufficient for assignment.`,
      detailsAr: `طلب المؤطر إعادة التمرين « ${familyAr} » بتاريخ ${formatIsoDay(evalDate)}. الكفاءة غير كافية للتعيين.`,
      avertissementsFr,
      avertissementsEn,
      avertissementsAr,
      accompagnementRequisFr: !requirement.obligatoire ? accomp.fr : undefined,
      accompagnementRequisEn: !requirement.obligatoire ? accomp.en : undefined,
      accompagnementRequisAr: !requirement.obligatoire ? accomp.ar : undefined
    };
  }

  // Décision encore en attente sur une tentative clôturée atypique
  if (latestClosed.decisionHumaine.decision !== 'VALIDE_FORMATEUR') {
    const accomp = makeAccompanimentText();
    return {
      requirement,
      statut: 'NON_EVALUEE',
      conforme: false,
      bloquant: false,
      derogeable: requirement.derogeable,
      tentativeRetenueId: latestClosed.id,
      tentativeRetenue: latestClosed,
      versionGrilleObservee: observedVersion,
      versionGrilleAttendue: requirement.versionGrilleAttendue,
      dateDerniereEvaluation: evalDate,
      scoreMoyenIndicatifPourcent: verifiedSummary.scoreMoyenIndicatifPourcent,
      niveauMinimalRequis: requirement.niveauMinimalRequis,
      criteresCritiquesSousSeuilCount: verifiedSummary.criteresCritiquesSousSeuil.length,
      estDonneeHistoriqueUniquement: false,
      detailsFr: `Décision humaine du formateur en attente sur « ${familyFr} » (${latestClosed.id}).`,
      detailsEn: `Human trainer decision still pending on "${familyEn}" (${latestClosed.id}).`,
      detailsAr: `قرار المؤطر البشري ما يزال قيد الانتظار لتمرين « ${familyAr} ».`,
      avertissementsFr,
      avertissementsEn,
      avertissementsAr,
      accompagnementRequisFr: !requirement.obligatoire ? accomp.fr : undefined,
      accompagnementRequisEn: !requirement.obligatoire ? accomp.en : undefined,
      accompagnementRequisAr: !requirement.obligatoire ? accomp.ar : undefined
    };
  }

  // =========================================================================
  // CAS 3 : Vérification de compatibilité de la version de grille
  // =========================================================================
  if (
    requirement.versionGrilleAttendue &&
    requirement.versionGrilleAttendue.trim().length > 0 &&
    observedVersion !== requirement.versionGrilleAttendue.trim()
  ) {
    const accomp = makeAccompanimentText();
    return {
      requirement,
      statut: 'VERSION_GRILLE_INCOMPATIBLE',
      conforme: false,
      bloquant: requirement.obligatoire,
      derogeable: requirement.derogeable,
      tentativeRetenueId: latestClosed.id,
      tentativeRetenue: latestClosed,
      versionGrilleObservee: observedVersion,
      versionGrilleAttendue: requirement.versionGrilleAttendue,
      dateDerniereEvaluation: evalDate,
      scoreMoyenIndicatifPourcent: verifiedSummary.scoreMoyenIndicatifPourcent,
      niveauMinimalRequis: requirement.niveauMinimalRequis,
      criteresCritiquesSousSeuilCount: verifiedSummary.criteresCritiquesSousSeuil.length,
      estDonneeHistoriqueUniquement: false,
      detailsFr: `Version de grille incompatible pour « ${familyFr} » : tentative évaluée sur ${observedVersion}, version attendue par le poste : ${requirement.versionGrilleAttendue}.`,
      detailsEn: `Incompatible rubric version for "${familyEn}": attempt evaluated on ${observedVersion}, workstation requires ${requirement.versionGrilleAttendue}.`,
      detailsAr: `إصدار الشبكة غير متوافق لتمرين « ${familyAr} »: المحاولة على ${observedVersion} والمطلوب ${requirement.versionGrilleAttendue}.`,
      avertissementsFr,
      avertissementsEn,
      avertissementsAr,
      accompagnementRequisFr: !requirement.obligatoire ? accomp.fr : undefined,
      accompagnementRequisEn: !requirement.obligatoire ? accomp.en : undefined,
      accompagnementRequisAr: !requirement.obligatoire ? accomp.ar : undefined
    };
  }

  // =========================================================================
  // CAS 4 : Vérification d'expiration (dateExpiration ou dureeValiditeMois)
  // =========================================================================
  const expInfo = computeExpirationInfo(
    latestClosed,
    requirement,
    parameters,
    referenceDateIso
  );
  if (expInfo.isExpired) {
    const accomp = makeAccompanimentText();
    return {
      requirement,
      statut: 'EXPIREE',
      conforme: false,
      bloquant: requirement.obligatoire,
      derogeable: requirement.derogeable,
      tentativeRetenueId: latestClosed.id,
      tentativeRetenue: latestClosed,
      versionGrilleObservee: observedVersion,
      versionGrilleAttendue: requirement.versionGrilleAttendue,
      dateDerniereEvaluation: evalDate,
      dateExpirationCalculee: expInfo.effectiveExpirationIso,
      scoreMoyenIndicatifPourcent: verifiedSummary.scoreMoyenIndicatifPourcent,
      niveauMinimalRequis: requirement.niveauMinimalRequis,
      criteresCritiquesSousSeuilCount: verifiedSummary.criteresCritiquesSousSeuil.length,
      estDonneeHistoriqueUniquement: false,
      detailsFr: `Tentative pratique « ${familyFr} » expirée le ${formatIsoDay(expInfo.effectiveExpirationIso)} (évaluée le ${formatIsoDay(evalDate)}). Réévaluation pratique requise.`,
      detailsEn: `Practical attempt for "${familyEn}" expired on ${formatIsoDay(expInfo.effectiveExpirationIso)} (evaluated on ${formatIsoDay(evalDate)}). Practical re-evaluation required.`,
      detailsAr: `انتهت صلاحية التمرين التطبيقي « ${familyAr} » بتاريخ ${formatIsoDay(expInfo.effectiveExpirationIso)}. يلزم إعادة التقييم.`,
      avertissementsFr,
      avertissementsEn,
      avertissementsAr,
      accompagnementRequisFr: !requirement.obligatoire ? accomp.fr : undefined,
      accompagnementRequisEn: !requirement.obligatoire ? accomp.en : undefined,
      accompagnementRequisAr: !requirement.obligatoire ? accomp.ar : undefined
    };
  }

  // =========================================================================
  // CAS 5 : Vérification des critères critiques et du niveau minimal requis
  // =========================================================================
  const hasCriticalFailure =
    verifiedSummary.propositionCalculee !== 'PRETE_POUR_VALIDATION' ||
    verifiedSummary.criteresCritiquesSousSeuil.length > 0;
  const meanScore = verifiedSummary.scoreMoyenIndicatifPourcent;
  const meetsMinLevel =
    meanScore !== null && meanScore >= requirement.niveauMinimalRequis;

  if (hasCriticalFailure || !meetsMinLevel) {
    const reasonDetailFr = hasCriticalFailure
      ? `${verifiedSummary.criteresCritiquesSousSeuil.length} critère(s) critique(s) sous seuil sur « ${familyFr} » (proposition : ${verifiedSummary.propositionCalculee}).`
      : `Niveau indicatif obtenu (${meanScore ?? 0}%) inférieur au niveau minimal requis par le poste (${requirement.niveauMinimalRequis}%) sur « ${familyFr} ».`;
    const reasonDetailEn = hasCriticalFailure
      ? `${verifiedSummary.criteresCritiquesSousSeuil.length} critical criterion(s) below threshold on "${familyEn}" (outcome: ${verifiedSummary.propositionCalculee}).`
      : `Indicative level achieved (${meanScore ?? 0}%) is below the workstation minimum requirement (${requirement.niveauMinimalRequis}%) on "${familyEn}".`;
    const reasonDetailAr = hasCriticalFailure
      ? `${verifiedSummary.criteresCritiquesSousSeuil.length} معايير حرجة دون العتبة في « ${familyAr} ».`
      : `المستوى المحقق (${meanScore ?? 0}%) أقل من الحد الأدنى المطلوب للمنصب (${requirement.niveauMinimalRequis}%) في « ${familyAr} ».`;

    const accomp = makeAccompanimentText();
    return {
      requirement,
      statut: 'INSUFFISANTE',
      conforme: false,
      bloquant: requirement.obligatoire,
      derogeable: requirement.derogeable,
      tentativeRetenueId: latestClosed.id,
      tentativeRetenue: latestClosed,
      versionGrilleObservee: observedVersion,
      versionGrilleAttendue: requirement.versionGrilleAttendue,
      dateDerniereEvaluation: evalDate,
      dateExpirationCalculee: expInfo.effectiveExpirationIso,
      scoreMoyenIndicatifPourcent: meanScore,
      niveauMinimalRequis: requirement.niveauMinimalRequis,
      criteresCritiquesSousSeuilCount: verifiedSummary.criteresCritiquesSousSeuil.length,
      estDonneeHistoriqueUniquement: false,
      detailsFr: reasonDetailFr,
      detailsEn: reasonDetailEn,
      detailsAr: reasonDetailAr,
      avertissementsFr,
      avertissementsEn,
      avertissementsAr,
      accompagnementRequisFr: !requirement.obligatoire ? accomp.fr : undefined,
      accompagnementRequisEn: !requirement.obligatoire ? accomp.en : undefined,
      accompagnementRequisAr: !requirement.obligatoire ? accomp.ar : undefined
    };
  }

  // =========================================================================
  // CAS 6 : Vérification d'un brouillon de révision plus récent
  // =========================================================================
  const hasNewerDraft =
    Boolean(latestDraft) &&
    (latestDraft.tentativePrecedenteId === latestClosed.id ||
      getAttemptChronoTs(latestDraft) > getAttemptChronoTs(latestClosed));

  if (hasNewerDraft && latestDraft) {
    avertissementsFr.push(
      `Révision en cours (brouillon ${latestDraft.id} du ${formatIsoDay(latestDraft.horodatageDerniereModification)}) : la tentative valide du ${formatIsoDay(evalDate)} reste affichée à titre provisoire.`
    );
    avertissementsEn.push(
      `Revision in progress (draft ${latestDraft.id} from ${formatIsoDay(latestDraft.horodatageDerniereModification)}): the valid attempt from ${formatIsoDay(evalDate)} is provisionally retained.`
    );
    avertissementsAr.push(
      `مراجعة قيد الإنجاز (مسودة ${latestDraft.id}): يتم الاحتفاظ مؤقتاً بالمحاولة الصالحة بتاريخ ${formatIsoDay(evalDate)}.`
    );

    return {
      requirement,
      statut: 'REVISION_EN_COURS',
      conforme: true,
      bloquant: false,
      derogeable: requirement.derogeable,
      tentativeRetenueId: latestClosed.id,
      tentativeRetenue: latestClosed,
      brouillonEnCoursId: latestDraft.id,
      brouillonEnCoursDate: latestDraft.horodatageDerniereModification,
      versionGrilleObservee: observedVersion,
      versionGrilleAttendue: requirement.versionGrilleAttendue,
      dateDerniereEvaluation: evalDate,
      dateExpirationCalculee: expInfo.effectiveExpirationIso,
      scoreMoyenIndicatifPourcent: meanScore,
      niveauMinimalRequis: requirement.niveauMinimalRequis,
      criteresCritiquesSousSeuilCount: 0,
      estDonneeHistoriqueUniquement: false,
      detailsFr: `Validée le ${formatIsoDay(evalDate)} (${meanScore}% indicatif, grille ${observedVersion}), mais une révision brouillon est en cours.`,
      detailsEn: `Validated on ${formatIsoDay(evalDate)} (${meanScore}% indicative, rubric ${observedVersion}), with a draft revision currently in progress.`,
      detailsAr: `مصادق عليها بتاريخ ${formatIsoDay(evalDate)} (${meanScore}%) مع وجود مراجعة مسودة قيد الإنجاز.`,
      avertissementsFr,
      avertissementsEn,
      avertissementsAr,
      accompagnementRequisFr: `Clôturer la révision pratique en cours sur « ${familyFr} » avant autonomie complète.`,
      accompagnementRequisEn: `Close the ongoing practical revision on "${familyEn}" before full autonomy.`,
      accompagnementRequisAr: `إغلاق المراجعة التطبيقية الجارية في « ${familyAr} » قبل الاستقلالية الكاملة.`
    };
  }

  // =========================================================================
  // CAS 6B (Phase 3A) : Vérification de la co-validation Qualité si exigée
  // =========================================================================
  const coValResult = evaluatePracticalAttemptCoValidation(
    latestClosed,
    Boolean(requirement.exigeCoValidationQualite),
    roleValidations
  );

  if (latestClosed.definitionSnapshot.statut === 'BROUILLON') {
    avertissementsFr.push(
      `Grille pratique « ${familyFr} » (${observedVersion}) en statut BROUILLON : résultat de simulation à valider par LEONI.`
    );
    avertissementsEn.push(
      `Practical rubric "${familyEn}" (${observedVersion}) is in DRAFT status: simulation result pending LEONI validation.`
    );
    avertissementsAr.push(
      `شبكة التمرين « ${familyAr} » (${observedVersion}) في حالة مسودة: نتيجة تجريبية بانتظار مصادقة ليوني.`
    );
  }

  if (requirement.exigeCoValidationQualite) {
    if (coValResult.statut === 'REFUSEE_QUALITE') {
      const motif = coValResult.latestRecord?.commentaire || 'refus Qualité consigné';
      return {
        requirement,
        statut: 'REFUSEE_QUALITE',
        conforme: false,
        bloquant: requirement.obligatoire,
        derogeable: false, // Co-validation Qualité refusée : non dérogeable
        tentativeRetenueId: latestClosed.id,
        tentativeRetenue: latestClosed,
        versionGrilleObservee: observedVersion,
        versionGrilleAttendue: requirement.versionGrilleAttendue,
        dateDerniereEvaluation: evalDate,
        dateExpirationCalculee: expInfo.effectiveExpirationIso,
        scoreMoyenIndicatifPourcent: meanScore,
        niveauMinimalRequis: requirement.niveauMinimalRequis,
        criteresCritiquesSousSeuilCount: 0,
        estDonneeHistoriqueUniquement: false,
        coValidationQualiteStatut: 'REFUSEE_QUALITE',
        coValidationQualiteRecordId: coValResult.latestRecord?.id,
        detailsFr: `Co-validation Qualité REFUSÉE sur « ${familyFr} » (${latestClosed.id} v${latestClosed.versionTentative}) : ${motif}. Nouvelle évaluation requise.`,
        detailsEn: `Quality co-validation REFUSED on "${familyEn}" (${latestClosed.id} v${latestClosed.versionTentative}): ${motif}. Re-evaluation required.`,
        detailsAr: `تم رفض المصادقة المشتركة للجودة على « ${familyAr} » (${latestClosed.id}): ${motif}.`,
        avertissementsFr,
        avertissementsEn,
        avertissementsAr
      };
    }

    if (coValResult.statut === 'EN_ATTENTE_QUALITE') {
      return {
        requirement,
        statut: 'EN_ATTENTE_CO_VALIDATION_QUALITE',
        conforme: false,
        bloquant: false,
        derogeable: false,
        tentativeRetenueId: latestClosed.id,
        tentativeRetenue: latestClosed,
        versionGrilleObservee: observedVersion,
        versionGrilleAttendue: requirement.versionGrilleAttendue,
        dateDerniereEvaluation: evalDate,
        dateExpirationCalculee: expInfo.effectiveExpirationIso,
        scoreMoyenIndicatifPourcent: meanScore,
        niveauMinimalRequis: requirement.niveauMinimalRequis,
        criteresCritiquesSousSeuilCount: 0,
        estDonneeHistoriqueUniquement: false,
        coValidationQualiteStatut: 'EN_ATTENTE_QUALITE',
        coValidationQualiteRecordId: coValResult.latestRecord?.id,
        detailsFr: `Validée formateur sur « ${familyFr} » (${meanScore}%, ${latestClosed.id} v${latestClosed.versionTentative}), mais EN ATTENTE de co-validation Qualité obligatoire sur ce poste.`,
        detailsEn: `Trainer-validated on "${familyEn}" (${meanScore}%, ${latestClosed.id} v${latestClosed.versionTentative}), but PENDING mandatory Quality co-validation for this workstation.`,
        detailsAr: `مصادق عليها من المؤطر في « ${familyAr} » لكنها بانتظار المصادقة المشتركة الإجبارية للجودة.`,
        avertissementsFr,
        avertissementsEn,
        avertissementsAr
      };
    }
  }

  // =========================================================================
  // CAS 7 : Exigence pleinement VALIDEE
  // =========================================================================
  return {
    requirement,
    statut: 'VALIDEE',
    conforme: true,
    bloquant: false,
    derogeable: requirement.derogeable,
    tentativeRetenueId: latestClosed.id,
    tentativeRetenue: latestClosed,
    versionGrilleObservee: observedVersion,
    versionGrilleAttendue: requirement.versionGrilleAttendue,
    dateDerniereEvaluation: evalDate,
    dateExpirationCalculee: expInfo.effectiveExpirationIso,
    scoreMoyenIndicatifPourcent: meanScore,
    niveauMinimalRequis: requirement.niveauMinimalRequis,
    criteresCritiquesSousSeuilCount: 0,
    estDonneeHistoriqueUniquement: false,
    coValidationQualiteStatut: coValResult.statut,
    coValidationQualiteRecordId: coValResult.latestRecord?.id,
    detailsFr: requirement.exigeCoValidationQualite
      ? `Exigence « ${familyFr} » validée formateur ET co-validée Qualité (${meanScore}% ≥ ${requirement.niveauMinimalRequis}%, grille ${observedVersion}).`
      : `Exigence « ${familyFr} » validée le ${formatIsoDay(evalDate)} (moyenne indicative ${meanScore}% ≥ ${requirement.niveauMinimalRequis}%, grille ${observedVersion}).`,
    detailsEn: requirement.exigeCoValidationQualite
      ? `Requirement "${familyEn}" trainer-validated AND Quality co-validated (${meanScore}% ≥ ${requirement.niveauMinimalRequis}%, rubric ${observedVersion}).`
      : `Requirement "${familyEn}" validated on ${formatIsoDay(evalDate)} (indicative mean ${meanScore}% ≥ ${requirement.niveauMinimalRequis}%, rubric ${observedVersion}).`,
    detailsAr: requirement.exigeCoValidationQualite
      ? `تمت المصادقة على « ${familyAr} » من طرف المؤطر والجودة معاً (${meanScore}%).`
      : `تمت المصادقة على « ${familyAr} » بتاريخ ${formatIsoDay(evalDate)} (المعدل ${meanScore}% ≥ ${requirement.niveauMinimalRequis}%).`,
    avertissementsFr,
    avertissementsEn,
    avertissementsAr
  };
}

/**
 * Calcule une empreinte déterministe des données utilisées pour recommander un poste.
 */
function buildDataFingerprint(
  recruit: Recruit,
  workstation: Workstation,
  requirements: WorkstationPracticalRequirement[],
  relevantAttempts: PracticalExerciseAttempt[],
  parameters: AssignmentRecommendationParameters,
  roleValidations: RoleValidationRecord[] = []
): string {
  const canonical = {
    r: {
      id: recruit.id,
      j: recruit.ecoleJoursValides,
      th: recruit.ecoleScoreTheorie ?? null,
      ev: recruit.ecoleValidee,
      dip: Boolean(recruit.documents?.DOC_DIPLOME),
      tpv: recruit.testPratiqueValide
    },
    w: {
      id: workstation.id,
      typ: workstation.typologie,
      pre: workstation.prerequis,
      req: requirements.map((q) => ({
        id: q.id,
        f: q.exerciseFamily,
        ex: q.exerciseId || null,
        vg: q.versionGrilleAttendue || null,
        ob: q.obligatoire,
        min: q.niveauMinimalRequis,
        val: q.dureeValiditeMois ?? null,
        cr: q.criticite,
        der: q.derogeable,
        wp: Boolean(q.exigerCoherencePoste),
        cq: Boolean(q.exigeCoValidationQualite)
      }))
    },
    a: [...relevantAttempts]
      .sort((x, y) => x.id.localeCompare(y.id))
      .map((a) => ({
        id: a.id,
        v: a.versionTentative,
        f: a.famille,
        ex: a.exerciseId,
        ws: a.workstationId || null,
        st: a.statut,
        dec: a.decisionHumaine.decision,
        prop: a.propositionCalculee,
        vg: a.definitionSnapshot.versionGrille,
        cl: a.dateCloture || null,
        exp: a.dateExpiration || null,
        mod: a.horodatageDerniereModification,
        sc: a.resumeCalcul.scoreMoyenIndicatifPourcent
      })),
    q: roleValidations
      .filter(
        (rv) =>
          rv.recrueId === recruit.id &&
          rv.objetType === 'PRACTICAL_ATTEMPT' &&
          rv.typeValidation === 'CO_VALIDATION_PRATIQUE_QUALITE'
      )
      .sort((x, y) => x.id.localeCompare(y.id))
      .map((rv) => ({
        id: rv.id,
        oid: rv.objetId,
        ov: rv.objetVersion,
        d: rv.decision,
        s: rv.statutCourant,
        fp: rv.empreinteDonneesValidees
      })),
    p: {
      v: parameters.modelVersion,
      d: parameters.dureeEcoleJoursRequis,
      s: parameters.seuilNoteCritiqueDefaut,
      wp: parameters.poidsPratique,
      wt: parameters.poidsTheorie,
      wa: parameters.poidsAssiduite,
      vm: parameters.validiteExercicePratiqueDefautMois ?? null
    }
  };

  return `FP-${deterministicHashHex(JSON.stringify(canonical))}`;
}

export class AssignmentRecommendationEngine {
  /**
   * Évalue de façon pure, déterministe et entièrement explicable la recommandation d'un poste
   * pour une recrue donnée à une date de référence injectée.
   */
  public static evaluateWorkstationRecommendation(
    input: EvaluateWorkstationRecommendationInput
  ): AssignmentRecommendationResult {
    const {
      recruit,
      workstation,
      productionNeeds,
      practicalAttempts,
      legacyGestureReports = [],
      roleValidations = [],
      parameters,
      referenceDateIso
    } = input;

    const requirements: WorkstationPracticalRequirement[] =
      input.practicalRequirements ?? workstation.exigencesPratiques ?? [];

    const weights = normalizeWeights(parameters);

    // 1. Vérification des prérequis école (assiduité, théorie, diplôme)
    const joursRequis =
      workstation.prerequis?.assiduiteMinJours ?? parameters.dureeEcoleJoursRequis ?? 5;
    const joursValides = recruit.ecoleJoursValides || 0;
    const assiduiteConforme = joursValides >= joursRequis;

    const noteTheorieMin =
      workstation.prerequis?.noteEcoleMin ??
      (workstation.typologie === 'CRITIQUE' ? parameters.seuilNoteCritiqueDefaut : 12);
    const noteTheorie = recruit.ecoleScoreTheorie;
    const hasTheoryScore = typeof noteTheorie === 'number' && Number.isFinite(noteTheorie);
    const noteTheorieConforme = hasTheoryScore && noteTheorie >= noteTheorieMin;

    const diplomeExige = Boolean(workstation.prerequis?.diplomeExige);
    const diplomeConforme = !diplomeExige || Boolean(recruit.documents?.['DOC_DIPLOME']);

    // 2. Évaluation détaillée de chaque exigence pratique configurée
    const evaluatedRequirements = requirements.map((req) =>
      evaluateSinglePracticalRequirement(
        recruit,
        workstation,
        req,
        practicalAttempts,
        legacyGestureReports,
        parameters,
        referenceDateIso,
        roleValidations
      )
    );

    const mandatoryReqs = evaluatedRequirements.filter((r) => r.requirement.obligatoire);
    const optionalReqs = evaluatedRequirements.filter((r) => !r.requirement.obligatoire);

    const nombreExigencesPratiquesTotal = evaluatedRequirements.length;
    const nombreExigencesObligatoires = mandatoryReqs.length;
    const nombreExigencesValidees = evaluatedRequirements.filter(
      (r) => r.statut === 'VALIDEE' || r.statut === 'REVISION_EN_COURS'
    ).length;
    const nombreExigencesManquantes = evaluatedRequirements.filter(
      (r) =>
        r.statut === 'NON_EVALUEE' ||
        r.statut === 'DONNEES_HISTORIQUES_UNIQUEMENT' ||
        r.statut === 'EN_ATTENTE_CO_VALIDATION_QUALITE'
    ).length;
    const nombreExigencesInsuffisantesOuExpirees = evaluatedRequirements.filter(
      (r) =>
        r.statut === 'INSUFFISANTE' ||
        r.statut === 'EXPIREE' ||
        r.statut === 'VERSION_GRILLE_INCOMPATIBLE' ||
        r.statut === 'REFUSEE_QUALITE'
    ).length;

    const contientDonneesHistoriquesUniquement = evaluatedRequirements.some(
      (r) => r.statut === 'DONNEES_HISTORIQUES_UNIQUEMENT'
    );

    // 3. Collecte des raisons positives, points bloquants, données manquantes, accompagnements et avertissements
    const raisonsPositivesFr: string[] = [];
    const raisonsPositivesEn: string[] = [];
    const raisonsPositivesAr: string[] = [];

    const pointsBloquantsFr: string[] = [];
    const pointsBloquantsEn: string[] = [];
    const pointsBloquantsAr: string[] = [];

    const donneesManquantesFr: string[] = [];
    const donneesManquantesEn: string[] = [];
    const donneesManquantesAr: string[] = [];

    const accompagnementRequisFr: string[] = [];
    const accompagnementRequisEn: string[] = [];
    const accompagnementRequisAr: string[] = [];

    const avertissementsFr: string[] = [];
    const avertissementsEn: string[] = [];
    const avertissementsAr: string[] = [];

    const exigencesNonDerogeablesEnDefaut: string[] = [];

    // 3a. Prérequis école
    if (assiduiteConforme) {
      raisonsPositivesFr.push(`Assiduité école conforme (${joursValides}/${joursRequis} jours).`);
      raisonsPositivesEn.push(`School attendance compliant (${joursValides}/${joursRequis} days).`);
      raisonsPositivesAr.push(`المواظبة في المدرسة مطابقة (${joursValides}/${joursRequis} أيام).`);
    } else {
      pointsBloquantsFr.push(
        `Assiduité école insuffisante (${joursValides}/${joursRequis} jours requis).`
      );
      pointsBloquantsEn.push(
        `Insufficient school attendance (${joursValides}/${joursRequis} days required).`
      );
      pointsBloquantsAr.push(
        `مواظبة المدرسة غير كافية (${joursValides}/${joursRequis} أيام مطلوبة).`
      );
    }

    if (hasTheoryScore) {
      if (noteTheorieConforme) {
        raisonsPositivesFr.push(
          `Note théorique conforme (${noteTheorie}/20 ≥ ${noteTheorieMin}/20 requis).`
        );
        raisonsPositivesEn.push(
          `Theoretical exam compliant (${noteTheorie}/20 ≥ ${noteTheorieMin}/20 required).`
        );
        raisonsPositivesAr.push(
          `النقطة النظرية مطابقة (${noteTheorie}/20 ≥ ${noteTheorieMin}/20).`
        );
      } else {
        pointsBloquantsFr.push(
          `Note théorique insuffisante (${noteTheorie}/20 — seuil requis : ${noteTheorieMin}/20).`
        );
        pointsBloquantsEn.push(
          `Insufficient theoretical score (${noteTheorie}/20 — required threshold: ${noteTheorieMin}/20).`
        );
        pointsBloquantsAr.push(
          `النقطة النظرية غير كافية (${noteTheorie}/20 — العتبة المطلوبة: ${noteTheorieMin}/20).`
        );
      }
    } else if (noteTheorieMin > 0) {
      donneesManquantesFr.push(
        `Note théorique école non renseignée (seuil requis : ${noteTheorieMin}/20).`
      );
      donneesManquantesEn.push(
        `School theoretical score not recorded (required threshold: ${noteTheorieMin}/20).`
      );
      donneesManquantesAr.push(
        `النقطة النظرية غير مسجلة (العتبة المطلوبة: ${noteTheorieMin}/20).`
      );
    }

    if (diplomeExige && !diplomeConforme) {
      accompagnementRequisFr.push(
        `Justificatif de diplôme exigé par la fiche poste à compléter dans le dossier RH.`
      );
      accompagnementRequisEn.push(
        `Diploma document required by the workstation profile must be added to the HR file.`
      );
      accompagnementRequisAr.push(
        `يلزم استكمال وثيقة الدبلوم المطلوبة في الملف الإداري للمنصب.`
      );
    }

    if (parameters.exigerValidationEcolePourAffectation && !recruit.ecoleValidee) {
      accompagnementRequisFr.push(
        `Décision formelle de validation fin d'école encore non prononcée.`
      );
      accompagnementRequisEn.push(
        `Formal end-of-school validation decision not yet finalized.`
      );
      accompagnementRequisAr.push(
        `قرار المصادقة النهائية على المدرسة لم يُسجّل بعد.`
      );
    }

    // 3b. Exigences pratiques
    if (requirements.length === 0) {
      raisonsPositivesFr.push(
        `Aucune des 3 familles d'exercices pratiques (enrubannage, insertion, test électrique) n'est exigée pour ce poste.`
      );
      raisonsPositivesEn.push(
        `None of the 3 practical exercise families (taping, terminal insertion, electrical testing) is required for this workstation.`
      );
      raisonsPositivesAr.push(
        `لا يشترط هذا المنصب أياً من عائلات التمارين التطبيقية الثلاث.`
      );
    }

    for (const ev of evaluatedRequirements) {
      const fam = PRACTICAL_EXERCISE_FAMILIES[ev.requirement.exerciseFamily];
      const famLabelFr = fam?.label.fr || ev.requirement.exerciseFamily;

      avertissementsFr.push(...ev.avertissementsFr);
      avertissementsEn.push(...ev.avertissementsEn);
      avertissementsAr.push(...ev.avertissementsAr);

      if (ev.statut === 'VALIDEE') {
        raisonsPositivesFr.push(ev.detailsFr);
        raisonsPositivesEn.push(ev.detailsEn);
        raisonsPositivesAr.push(ev.detailsAr);
      } else if (ev.statut === 'REVISION_EN_COURS') {
        raisonsPositivesFr.push(ev.detailsFr);
        raisonsPositivesEn.push(ev.detailsEn);
        raisonsPositivesAr.push(ev.detailsAr);
        if (ev.accompagnementRequisFr) accompagnementRequisFr.push(ev.accompagnementRequisFr);
        if (ev.accompagnementRequisEn) accompagnementRequisEn.push(ev.accompagnementRequisEn);
        if (ev.accompagnementRequisAr) accompagnementRequisAr.push(ev.accompagnementRequisAr);
      } else if (
        ev.statut === 'NON_EVALUEE' ||
        ev.statut === 'DONNEES_HISTORIQUES_UNIQUEMENT' ||
        ev.statut === 'EN_ATTENTE_CO_VALIDATION_QUALITE'
      ) {
        if (ev.requirement.obligatoire) {
          donneesManquantesFr.push(ev.detailsFr);
          donneesManquantesEn.push(ev.detailsEn);
          donneesManquantesAr.push(ev.detailsAr);
          if (!ev.derogeable) {
            exigencesNonDerogeablesEnDefaut.push(
              `${famLabelFr} (${
                ev.statut === 'EN_ATTENTE_CO_VALIDATION_QUALITE'
                  ? 'co-validation Qualité en attente'
                  : ev.statut === 'DONNEES_HISTORIQUES_UNIQUEMENT'
                  ? 'données historiques uniquement'
                  : 'non évaluée'
              })`
            );
          }
        } else {
          if (ev.accompagnementRequisFr) accompagnementRequisFr.push(ev.accompagnementRequisFr);
          if (ev.accompagnementRequisEn) accompagnementRequisEn.push(ev.accompagnementRequisEn);
          if (ev.accompagnementRequisAr) accompagnementRequisAr.push(ev.accompagnementRequisAr);
        }
      } else {
        // INSUFFISANTE | EXPIREE | VERSION_GRILLE_INCOMPATIBLE | REFUSEE_QUALITE
        if (ev.requirement.obligatoire) {
          pointsBloquantsFr.push(ev.detailsFr);
          pointsBloquantsEn.push(ev.detailsEn);
          pointsBloquantsAr.push(ev.detailsAr);
          if (!ev.derogeable) {
            exigencesNonDerogeablesEnDefaut.push(`${famLabelFr} (${ev.statut})`);
          }
        } else {
          if (ev.accompagnementRequisFr) accompagnementRequisFr.push(ev.accompagnementRequisFr);
          if (ev.accompagnementRequisEn) accompagnementRequisEn.push(ev.accompagnementRequisEn);
          if (ev.accompagnementRequisAr) accompagnementRequisAr.push(ev.accompagnementRequisAr);
        }
      }
    }

    // 4. Statut explicite déterministe (le statut prime toujours sur le score)
    const hasMandatoryPracticalBlockingFailure = mandatoryReqs.some(
      (r) =>
        r.statut === 'INSUFFISANTE' ||
        r.statut === 'EXPIREE' ||
        r.statut === 'VERSION_GRILLE_INCOMPATIBLE' ||
        r.statut === 'REFUSEE_QUALITE'
    );
    const hasSchoolBlockingFailure =
      !assiduiteConforme || (hasTheoryScore && !noteTheorieConforme);

    const hasMissingMandatoryPractical = mandatoryReqs.some(
      (r) =>
        r.statut === 'NON_EVALUEE' ||
        r.statut === 'DONNEES_HISTORIQUES_UNIQUEMENT' ||
        r.statut === 'EN_ATTENTE_CO_VALIDATION_QUALITE'
    );
    const hasMissingTheoryData = !hasTheoryScore && noteTheorieMin > 0;

    const hasMandatoryRevisionInProgress = mandatoryReqs.some(
      (r) => r.statut === 'REVISION_EN_COURS'
    );
    const hasOptionalGap = optionalReqs.some((r) => r.statut !== 'VALIDEE');

    let statutRecommandation: WorkstationRecommendationStatus;
    if (hasMandatoryPracticalBlockingFailure || hasSchoolBlockingFailure) {
      statutRecommandation = 'NON_RECOMMANDE';
    } else if (hasMissingMandatoryPractical || hasMissingTheoryData) {
      statutRecommandation = 'DONNEES_INSUFFISANTES';
    } else if (
      hasMandatoryRevisionInProgress ||
      hasOptionalGap ||
      accompagnementRequisFr.length > 0
    ) {
      statutRecommandation = 'COMPATIBLE_AVEC_ACCOMPAGNEMENT';
    } else {
      statutRecommandation = 'COMPATIBLE';
    }

    // 5. Score indicatif secondaire (jamais substitutif au statut, jamais compensé par la théorie)
    const theoryComponent = hasTheoryScore
      ? Math.min(100, Math.max(0, Math.round((noteTheorie / 20) * 100)))
      : 0;
    const attendanceComponent = Math.min(
      100,
      Math.max(0, Math.round((joursValides / Math.max(1, joursRequis)) * 100))
    );

    let scoreIndicatif: number | null = null;
    let formuleScoreIndicatifFr = '';
    let formuleScoreIndicatifEn = '';

    if (statutRecommandation === 'DONNEES_INSUFFISANTES') {
      scoreIndicatif = null;
      formuleScoreIndicatifFr =
        'Score non calculé : au moins une donnée pratique ou théorique obligatoire manque (la théorie ne compense jamais une donnée pratique manquante).';
      formuleScoreIndicatifEn =
        'Score not computed: at least one mandatory practical or theoretical input is missing (theory never compensates missing practical data).';
    } else if (requirements.length === 0) {
      const sumTA = weights.theorie + weights.assiduite;
      const wT = sumTA > 0 ? weights.theorie / sumTA : 0.6;
      const wA = sumTA > 0 ? weights.assiduite / sumTA : 0.4;
      const raw = Math.round(theoryComponent * wT + attendanceComponent * wA);
      scoreIndicatif = statutRecommandation === 'NON_RECOMMANDE' ? Math.min(raw, 59) : raw;
      formuleScoreIndicatifFr = `Poste sans exigence pratique : ${Math.round(wT * 100)}% Théorie (${theoryComponent}%) + ${Math.round(wA * 100)}% Assiduité (${attendanceComponent}%)${statutRecommandation === 'NON_RECOMMANDE' ? ' [plafonné < 60% car non recommandé]' : ''}.`;
      formuleScoreIndicatifEn = `No practical requirement station: ${Math.round(wT * 100)}% Theory (${theoryComponent}%) + ${Math.round(wA * 100)}% Attendance (${attendanceComponent}%)${statutRecommandation === 'NON_RECOMMANDE' ? ' [capped < 60% as not recommended]' : ''}.`;
    } else {
      const perReqScores = evaluatedRequirements.map((r) => {
        if (r.statut === 'VALIDEE' || r.statut === 'REVISION_EN_COURS') {
          return r.scoreMoyenIndicatifPourcent ?? 0;
        }
        if (r.statut === 'INSUFFISANTE') {
          return Math.min(r.scoreMoyenIndicatifPourcent ?? 0, Math.max(0, r.niveauMinimalRequis - 25));
        }
        return 0;
      });
      const practicalComponent = Math.round(
        perReqScores.reduce((acc, v) => acc + v, 0) / perReqScores.length
      );
      const raw = Math.round(
        practicalComponent * weights.pratique +
          theoryComponent * weights.theorie +
          attendanceComponent * weights.assiduite
      );
      scoreIndicatif = statutRecommandation === 'NON_RECOMMANDE' ? Math.min(raw, 59) : raw;
      formuleScoreIndicatifFr = `Formule provisoire à valider LEONI : ${Math.round(weights.pratique * 100)}% Pratique (${practicalComponent}%) + ${Math.round(weights.theorie * 100)}% Théorie (${theoryComponent}%) + ${Math.round(weights.assiduite * 100)}% Assiduité (${attendanceComponent}%)${statutRecommandation === 'NON_RECOMMANDE' ? ' [plafonné < 60% car exigence bloquante non satisfaite]' : ''}.`;
      formuleScoreIndicatifEn = `Provisional formula pending LEONI validation: ${Math.round(weights.pratique * 100)}% Practical (${practicalComponent}%) + ${Math.round(weights.theorie * 100)}% Theory (${theoryComponent}%) + ${Math.round(weights.assiduite * 100)}% Attendance (${attendanceComponent}%)${statutRecommandation === 'NON_RECOMMANDE' ? ' [capped < 60% due to unmet blocking requirement]' : ''}.`;
    }

    // 6. Besoin de production (strictement séparé de la compatibilité)
    const { context: besoinProduction } = findApplicableOpenNeed(workstation, productionNeeds);

    // 7. Empreinte déterministe & ID
    const relevantAttempts = practicalAttempts.filter((a) => a.recrueId === recruit.id);
    const dataFingerprint = buildDataFingerprint(
      recruit,
      workstation,
      requirements,
      relevantAttempts,
      parameters,
      roleValidations
    );
    const recId = `REC-${recruit.id}-${workstation.id}-${dataFingerprint.slice(3)}`;

    const derogationPossible = exigencesNonDerogeablesEnDefaut.length === 0;

    return {
      id: recId,
      modelVersion: parameters.modelVersion || ASSIGNMENT_RECOMMENDATION_MODEL_VERSION,
      estAideDecisionDemonstration: true,
      mentionLimitationMetierFr: ASSIGNMENT_RECOMMENDATION_DEMO_DISCLAIMER.fr,
      mentionLimitationMetierEn: ASSIGNMENT_RECOMMENDATION_DEMO_DISCLAIMER.en,
      mentionLimitationMetierAr: ASSIGNMENT_RECOMMENDATION_DEMO_DISCLAIMER.ar,
      recrueId: recruit.id,
      workstationId: workstation.id,
      referenceDateIso,
      dataFingerprint,
      statutRecommandation,
      estCompatibleOuAccompagne:
        statutRecommandation === 'COMPATIBLE' ||
        statutRecommandation === 'COMPATIBLE_AVEC_ACCOMPAGNEMENT',
      scoreIndicatif,
      formuleScoreIndicatifFr,
      formuleScoreIndicatifEn,
      poidsUtilises: {
        pratique: weights.pratique,
        theorie: weights.theorie,
        assiduite: weights.assiduite,
        statut: 'PROVISOIRE_A_VALIDER_LEONI'
      },
      exigencesPratiquesEvaluees: evaluatedRequirements,
      nombreExigencesPratiquesTotal,
      nombreExigencesObligatoires,
      nombreExigencesValidees,
      nombreExigencesManquantes,
      nombreExigencesInsuffisantesOuExpirees,
      prerequisEcole: {
        assiduiteConforme,
        joursValides,
        joursRequis,
        noteTheorieConforme,
        noteTheorie,
        noteTheorieMin,
        ecoleValidee: Boolean(recruit.ecoleValidee),
        diplomeConforme,
        diplomeExige
      },
      besoinProduction,
      raisonsPositivesFr,
      raisonsPositivesEn,
      raisonsPositivesAr,
      pointsBloquantsFr,
      pointsBloquantsEn,
      pointsBloquantsAr,
      donneesManquantesFr,
      donneesManquantesEn,
      donneesManquantesAr,
      accompagnementRequisFr,
      accompagnementRequisEn,
      accompagnementRequisAr,
      avertissementsFr,
      avertissementsEn,
      avertissementsAr,
      derogationPossible,
      exigencesNonDerogeablesEnDefaut,
      contientDonneesHistoriquesUniquement
    };
  }

  /**
   * Évalue et trie de manière déterministe tous les postes candidats pour une recrue.
   * Le statut de recommandation prime toujours sur l'urgence de production et le score secondaire.
   */
  public static evaluateAllWorkstationsForRecruit(
    input: EvaluateAllWorkstationsInput
  ): AssignmentSuggestion[] {
    const {
      recruit,
      workstations,
      productionNeeds,
      practicalAttempts,
      legacyGestureReports = [],
      roleValidations = [],
      parameters,
      referenceDateIso
    } = input;

    const suggestions: AssignmentSuggestion[] = workstations.map((workstation) => {
      const recommendation = this.evaluateWorkstationRecommendation({
        recruit,
        workstation,
        productionNeeds,
        practicalAttempts,
        legacyGestureReports,
        roleValidations,
        parameters,
        referenceDateIso
      });

      const { need: openNeed } = findApplicableOpenNeed(workstation, productionNeeds);

      const allBlockingAndMissingFr = [
        ...recommendation.pointsBloquantsFr,
        ...recommendation.donneesManquantesFr
      ];
      const allBlockingAndMissingAr = [
        ...recommendation.pointsBloquantsAr,
        ...recommendation.donneesManquantesAr
      ];

      return {
        workstationId: workstation.id,
        workstation,
        scoreCompatibilite: recommendation.scoreIndicatif ?? 0,
        statutRecommandation: recommendation.statutRecommandation,
        recommande: recommendation.estCompatibleOuAccompagne,
        raisonsCompatibiliteFr: recommendation.raisonsPositivesFr,
        raisonsCompatibiliteAr: recommendation.raisonsPositivesAr,
        prerequisConformes: recommendation.statutRecommandation === 'COMPATIBLE',
        pointsBloquantsFr: allBlockingAndMissingFr.length > 0 ? allBlockingAndMissingFr : undefined,
        pointsBloquantsAr: allBlockingAndMissingAr.length > 0 ? allBlockingAndMissingAr : undefined,
        besoinOuvert: openNeed,
        recommendation
      };
    });

    // Tri déterministe :
    // 1. Statut explicite (COMPATIBLE < ACCOMPAGNEMENT < DONNEES_INSUFFISANTES < NON_RECOMMANDE)
    // 2. Uniquement pour les postes compatibles/accompagnés : priorité besoin production ouvert
    // 3. Score indicatif secondaire décroissant
    // 4. Code poste croissant (tie-breaker strictement déterministe)
    suggestions.sort((a, b) => {
      const statusDiff =
        STATUS_SORT_RANK[a.statutRecommandation] - STATUS_SORT_RANK[b.statutRecommandation];
      if (statusDiff !== 0) return statusDiff;

      if (a.recommendation.estCompatibleOuAccompagne && b.recommendation.estCompatibleOuAccompagne) {
        const needRankA = a.besoinOuvert ? NEED_PRIORITY_RANK[a.besoinOuvert.priorite] : 99;
        const needRankB = b.besoinOuvert ? NEED_PRIORITY_RANK[b.besoinOuvert.priorite] : 99;
        if (needRankA !== needRankB) return needRankA - needRankB;
      }

      const scoreA = a.recommendation.scoreIndicatif ?? -1;
      const scoreB = b.recommendation.scoreIndicatif ?? -1;
      if (scoreB !== scoreA) return scoreB - scoreA;

      return a.workstation.code.localeCompare(b.workstation.code);
    });

    return suggestions;
  }

  /**
   * Utilitaire pur : vérifie quelles familles pratiques sont couvertes par au moins une tentative valide.
   */
  public static getRecruitValidatedFamilies(
    recruitId: string,
    practicalAttempts: PracticalExerciseAttempt[],
    referenceDateIso: string
  ): Array<{
    family: (typeof ALL_PRACTICAL_EXERCISE_FAMILIES)[number];
    attempt: PracticalExerciseAttempt;
  }> {
    const validated: Array<{
      family: (typeof ALL_PRACTICAL_EXERCISE_FAMILIES)[number];
      attempt: PracticalExerciseAttempt;
    }> = [];

    for (const family of ALL_PRACTICAL_EXERCISE_FAMILIES) {
      const latest = PracticalExerciseEngine.selectLatestValidAttempt(practicalAttempts, {
        recrueId: recruitId,
        famille: family,
        nowIso: referenceDateIso
      });
      if (latest) {
        validated.push({ family, attempt: latest });
      }
    }

    return validated;
  }
}
