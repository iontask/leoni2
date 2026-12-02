/**
 * LEONI QualiTrack - Modèle de Recommandation Explicable des Postes (Phase 2B)
 *
 * PRINCIPES DIRECTEURS :
 * - Les grilles pratiques restent en BROUILLON : toute recommandation est présentée comme
 *   une aide à la décision de démonstration à valider par LEONI, jamais comme une habilitation
 *   ou une qualification production LEONI.
 * - Les exigences pratiques sont configurables par poste sans dupliquer les grilles dans le poste.
 * - Le statut explicite de recommandation prime toujours sur un score numérique secondaire.
 * - Aucune donnée historique héritée (testPratiqueValide, ecoleScorePratique, GestureEvaluationReport)
 *   ne peut se substituer à une tentative pratique structurée valide.
 * - L'urgence de production est distincte de la compatibilité technique et ne compense jamais
 *   une exigence critique non satisfaite.
 */

import type { CompetencyLevel } from './evaluationScale';
import type { PracticalExerciseAttempt, PracticalExerciseFamily } from './practicalExercises';
import type { ProductionNeed, UserRole } from './index';

export const ASSIGNMENT_RECOMMENDATION_MODEL_VERSION = 'LEONI_ASSIGNMENT_REC_DRAFT_V1' as const;

export const ASSIGNMENT_RECOMMENDATION_DEMO_DISCLAIMER = {
  fr: 'Aide à la décision de démonstration (grilles BROUILLON à valider par LEONI) — ne constitue ni une habilitation ni une qualification production LEONI.',
  en: 'Demonstration decision aid (DRAFT rubrics pending LEONI validation) — does not constitute an official LEONI authorization or production qualification.',
  ar: 'أداة مساعدة تجريبية لاتخاذ القرار (شبكات مسودة بانتظار مصادقة ليوني) — لا تُعد تأهيلاً رسمياً أو مصادقة إنتاج من ليوني.'
} as const;

export const WORKSTATION_REQUIREMENTS_DEMO_NOTICE = {
  fr: 'Configuration de démonstration à valider par LEONI — aucune règle officielle n’est inférée automatiquement du titre du poste.',
  en: 'Demonstration configuration pending LEONI validation — no official rule is automatically inferred from the workstation title.',
  ar: 'إعداد تجريبي بانتظار مصادقة ليوني — لا يتم استنتاج أي قاعدة رسمية تلقائياً من اسم المنصب.'
} as const;

export const DEFAULT_RECOMMENDATION_WEIGHTS = {
  pratique: 0.6,
  theorie: 0.25,
  assiduite: 0.15,
  statut: 'PROVISOIRE_A_VALIDER_LEONI' as const
};

/**
 * Exigence pratique configurable rattachée à un poste de travail.
 * Référence une famille d'exercice (et optionnellement un exerciseId / versionGrilleAttendue)
 * sans jamais dupliquer la définition des critères dans le poste.
 */
export interface WorkstationPracticalRequirement {
  id: string;
  exerciseFamily: PracticalExerciseFamily;
  /** Optionnel : cible une définition d'exercice précise */
  exerciseId?: string;
  /** Optionnel : si renseigné, exige une correspondance exacte avec definitionSnapshot.versionGrille */
  versionGrilleAttendue?: string;
  /** Si true, l'absence d'évaluation ou l'insuffisance bloque ou rend les données insuffisantes */
  obligatoire: boolean;
  /** Niveau minimal requis sur l'échelle 0 / 25 / 50 / 75 / 100 */
  niveauMinimalRequis: CompetencyLevel;
  /** Optionnel : durée de validité maximale en mois depuis dateCloture */
  dureeValiditeMois?: number;
  /** Optionnel : marqueur informatif pour la future Phase 3 (co-validation Qualité non active en Phase 2B) */
  exigeCoValidationQualite?: boolean;
  /** Criticité de l'exigence : CRITIQUE bloque la recommandation en cas de défaut */
  criticite: 'CRITIQUE' | 'STANDARD';
  /** Définit explicitement si une affectation dérogatoire encadrée est autorisée sur cette exigence */
  derogeable: boolean;
  /** Optionnel : si true, la tentative doit viser explicitement le workstationId du poste évalué */
  exigerCoherencePoste?: boolean;
  /** Consigne d'accompagnement en cas d'écart toléré sur une exigence optionnelle/dérogeable */
  commentaireAccompagnement?: string;
}

export type PracticalRequirementStatus =
  | 'VALIDEE'
  | 'INSUFFISANTE'
  | 'NON_EVALUEE'
  | 'EXPIREE'
  | 'VERSION_GRILLE_INCOMPATIBLE'
  | 'REVISION_EN_COURS'
  | 'DONNEES_HISTORIQUES_UNIQUEMENT'
  | 'EN_ATTENTE_CO_VALIDATION_QUALITE'
  | 'REFUSEE_QUALITE';

export type WorkstationRecommendationStatus =
  | 'COMPATIBLE'
  | 'COMPATIBLE_AVEC_ACCOMPAGNEMENT'
  | 'NON_RECOMMANDE'
  | 'DONNEES_INSUFFISANTES';

export interface PracticalRequirementEvaluationResult {
  requirement: WorkstationPracticalRequirement;
  statut: PracticalRequirementStatus;
  conforme: boolean;
  bloquant: boolean;
  derogeable: boolean;
  tentativeRetenueId?: string;
  tentativeRetenue?: PracticalExerciseAttempt;
  tentativeRepriseRecenteId?: string;
  brouillonEnCoursId?: string;
  brouillonEnCoursDate?: string;
  versionGrilleObservee?: string;
  versionGrilleAttendue?: string;
  dateDerniereEvaluation?: string;
  dateExpirationCalculee?: string;
  scoreMoyenIndicatifPourcent: number | null;
  niveauMinimalRequis: CompetencyLevel;
  criteresCritiquesSousSeuilCount: number;
  estDonneeHistoriqueUniquement: boolean;
  /** Phase 3A : traçabilité de la co-validation Qualité lorsque exigée sur le poste */
  coValidationQualiteStatut?: import('./practicalExercises').PracticalQualityCoValidationStatus;
  coValidationQualiteRecordId?: string;
  detailsFr: string;
  detailsEn: string;
  detailsAr: string;
  avertissementsFr: string[];
  avertissementsEn: string[];
  avertissementsAr: string[];
  accompagnementRequisFr?: string;
  accompagnementRequisEn?: string;
  accompagnementRequisAr?: string;
}

export interface AssignmentRecommendationParameters {
  modelVersion: string;
  dureeEcoleJoursRequis: number;
  seuilNoteCritiqueDefaut: number;
  poidsPratique: number;
  poidsTheorie: number;
  poidsAssiduite: number;
  validiteExercicePratiqueDefautMois?: number;
  exigerValidationEcolePourAffectation?: boolean;
}

export interface AssignmentRecommendationSchoolCheck {
  assiduiteConforme: boolean;
  joursValides: number;
  joursRequis: number;
  noteTheorieConforme: boolean;
  noteTheorie?: number;
  noteTheorieMin: number;
  ecoleValidee: boolean;
  diplomeConforme: boolean;
  diplomeExige: boolean;
}

export interface AssignmentRecommendationProductionContext {
  needId: string;
  priorite: ProductionNeed['priorite'];
  placesRestantes: number;
  quantiteDemandee: number;
  quantitePourvue: number;
  statut: ProductionNeed['statut'];
  dateCible: string;
  /** Toujours vrai : le besoin production est présenté séparément et ne force jamais une compatibilité */
  estDistinctDeCompatibilite: true;
}

export interface AssignmentRecommendationResult {
  id: string;
  modelVersion: string;
  estAideDecisionDemonstration: true;
  mentionLimitationMetierFr: string;
  mentionLimitationMetierEn: string;
  mentionLimitationMetierAr: string;
  recrueId: string;
  workstationId: string;
  referenceDateIso: string;
  /** Empreinte déterministe des données d'entrée pour détecter tout changement avant confirmation */
  dataFingerprint: string;
  statutRecommandation: WorkstationRecommendationStatus;
  estCompatibleOuAccompagne: boolean;
  /**
   * Score numérique secondaire strictement indicatif (0..100) ou null lorsque les données
   * pratiques obligatoires manquent. Ne remplace jamais le statut explicite.
   */
  scoreIndicatif: number | null;
  formuleScoreIndicatifFr: string;
  formuleScoreIndicatifEn: string;
  poidsUtilises: {
    pratique: number;
    theorie: number;
    assiduite: number;
    statut: 'PROVISOIRE_A_VALIDER_LEONI';
  };
  exigencesPratiquesEvaluees: PracticalRequirementEvaluationResult[];
  nombreExigencesPratiquesTotal: number;
  nombreExigencesObligatoires: number;
  nombreExigencesValidees: number;
  nombreExigencesManquantes: number;
  nombreExigencesInsuffisantesOuExpirees: number;
  prerequisEcole: AssignmentRecommendationSchoolCheck;
  besoinProduction?: AssignmentRecommendationProductionContext;
  raisonsPositivesFr: string[];
  raisonsPositivesEn: string[];
  raisonsPositivesAr: string[];
  pointsBloquantsFr: string[];
  pointsBloquantsEn: string[];
  pointsBloquantsAr: string[];
  donneesManquantesFr: string[];
  donneesManquantesEn: string[];
  donneesManquantesAr: string[];
  accompagnementRequisFr: string[];
  accompagnementRequisEn: string[];
  accompagnementRequisAr: string[];
  avertissementsFr: string[];
  avertissementsEn: string[];
  avertissementsAr: string[];
  derogationPossible: boolean;
  exigencesNonDerogeablesEnDefaut: string[];
  contientDonneesHistoriquesUniquement: boolean;
}

/**
 * Instantané immuable persisté au moment de la confirmation d'affectation (normale ou dérogatoire).
 */
export interface AssignmentRecommendationSnapshot {
  id: string;
  recrueId: string;
  workstationId: string;
  workstationCode: string;
  workstationIntitule: string;
  createdAt: string;
  referenceDateIso: string;
  dataFingerprint: string;
  statutRecommandationInitial: WorkstationRecommendationStatus;
  scoreIndicatifInitial: number | null;
  estDerogation: boolean;
  motifDerogation?: string;
  decisionPriseParMatricule: string;
  decisionPriseParNom: string;
  decisionPriseParRole: UserRole;
  /** Rappel honnête du prototype : aucun rôle n'est authentifié par backend */
  roleSimuleNonAuthentifie: true;
  recommendation: AssignmentRecommendationResult;
}
