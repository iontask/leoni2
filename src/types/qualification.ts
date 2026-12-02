/**
 * LEONI QualiTrack - Types & Contrats de données pour la Validation de la Qualification (Phase 3A)
 *
 * PRINCIPES FONDAMENTAUX PHASE 3A :
 * - Séparation stricte entre le cycle de vie du parcours d'intégration (`RecruitLifecycle`)
 *   et le statut de qualification production (`ProductionQualificationStatus`).
 * - Les champs hérités (`Recruit.statut`, `Recruit.qualifiee`) restent conservés en compatibilité
 *   ascendante, avec repérage explicite des qualifications historiques migrées (`HistoricalQualificationMetadata`).
 * - Formalisation des visas de démonstration non authentifiés (`RoleValidationRecord`) liés à une
 *   empreinte déterministe de données (`empreinteDonneesValidees`) et à la version de l'objet.
 * - Matrice de droits étendue, versionnée et provisoire en attente de validation LEONI.
 * - Instantané immuable de décision (`QualificationDecisionSnapshot`) prêt pour le futur passeport Phase 3B,
 *   sans duplication de données personnelles sensibles (pas de CIN complète ni de téléphone).
 */

import { DecisionValidationType } from './carreMagique';
import {
  Recruit,
  RecruitStatus,
  UserRole,
  WorkstationNature
} from './index';
import type { PracticalExerciseFamily } from './practicalExercises';

// ============================================================================
// 1. SÉPARATION PARCOURS D'INTÉGRATION VS QUALIFICATION PRODUCTION
// ============================================================================

export type RecruitLifecycle =
  | 'EN_ECOLE'
  | 'EN_APPRENTISSAGE_POSTE'
  | 'PARCOURS_A_COMPLETER'
  | 'PARCOURS_VALIDATION_EN_ATTENTE'
  | 'PARCOURS_VALIDE'
  | 'PROLONGATION'
  | 'ARCHIVE';

export type ProductionQualificationStatus =
  | 'NON_DEMANDEE'
  | 'INCOMPLETE'
  | 'PRETE_POUR_DECISION'
  | 'QUALIFIEE_PRODUCTION'
  | 'NON_QUALIFIEE'
  | 'SUSPENDUE'
  | 'EXPIREE';

export interface HistoricalQualificationMetadata {
  estQualificationHistorique: true;
  sourceStatutLegacy: RecruitStatus;
  dateMigration: string;
  preuvesCompletesObservees: boolean;
  visasFormalisesManquants: boolean;
  avertissementFr: string;
  avertissementEn: string;
  avertissementAr: string;
}

export interface ResolvedRecruitLifecycleState {
  parcoursStatut: RecruitLifecycle;
  qualificationProductionStatut: ProductionQualificationStatus;
  estQualificationHistorique: boolean;
  /** True uniquement pour une qualification production validée selon le workflow Phase 3A (non historique) */
  estQualifieeProductionPhase3A: boolean;
  /** True si qualifiée en production (Phase 3A ou historique migrée) */
  estQualifieeProductionOuHistorique: boolean;
  avertissementHistorique?: HistoricalQualificationMetadata;
}

// ============================================================================
// 2. VISAS DE DÉMONSTRATION NON AUTHENTIFIÉS (`RoleValidationRecord`)
// ============================================================================

export const DEMO_VISA_NOTICE = {
  fr: 'Visa de démonstration non authentifié',
  en: 'Unauthenticated demonstration visa',
  ar: 'تأشيرة تجريبية غير مصادق عليها'
} as const;

export const TECHNICAL_INTEGRITY_HASH_NOTICE = {
  fr: 'Empreinte technique d’intégrité de démonstration (FNV-1a non cryptographique) — ne constitue ni une signature électronique certifiée ni une preuve juridique.',
  en: 'Demonstration technical integrity hash (non-cryptographic FNV-1a) — does not constitute a certified electronic signature or legal proof.',
  ar: 'بصمة تقنية تجريبية للسلامة (غير تشفيرية) — لا تُعد توقيعاً إلكترونياً معتمداً ولا دليلاً قانونياً.'
} as const;

export type ValidationObjectType =
  | 'PRACTICAL_ATTEMPT'
  | 'CARRE_MAGIQUE'
  | 'QUALIFICATION_DOSSIER';

export type ValidationActionType =
  | 'VALIDATION_PRATIQUE_FORMATEUR'
  | 'CO_VALIDATION_PRATIQUE_QUALITE'
  | 'VISA_FORMATEUR_CARRE_MAGIQUE'
  | 'VISA_SHIFT_LEADER'
  | 'VISA_PRODUCTION_RFM'
  | 'VISA_QUALITE_FINAL'
  | 'DECISION_FINALE_QUALIFICATION'
  | 'REOUVERTURE_QUALIFICATION'
  | 'REVOCATION_VISA'
  | 'DEROGATION_QUALIFICATION';

export const ALL_VALIDATION_ACTIONS: readonly ValidationActionType[] = [
  'VALIDATION_PRATIQUE_FORMATEUR',
  'CO_VALIDATION_PRATIQUE_QUALITE',
  'VISA_FORMATEUR_CARRE_MAGIQUE',
  'VISA_SHIFT_LEADER',
  'VISA_PRODUCTION_RFM',
  'VISA_QUALITE_FINAL',
  'DECISION_FINALE_QUALIFICATION',
  'REOUVERTURE_QUALIFICATION',
  'REVOCATION_VISA',
  'DEROGATION_QUALIFICATION'
] as const;

export type RoleValidationDecision = 'ACCORDE' | 'REFUSE';

export type RoleValidationCurrentStatus = 'ACTIF' | 'OBSOLETE' | 'REVOQUE';

export type EffectiveVisaStatus =
  | 'ACCORDE'
  | 'REFUSE'
  | 'OBSOLETE'
  | 'REVOQUE'
  | 'EN_ATTENTE';

export interface RoleValidationRecord {
  id: string;
  recrueId: string;
  objetType: ValidationObjectType;
  objetId: string;
  objetVersion: number;
  typeValidation: ValidationActionType;
  roleRequis: UserRole;
  utilisateurSimuleNom: string;
  matriculeSimule: string;
  roleSimuleUtilise: UserRole;
  dateValidation: string; // ISO
  decision: RoleValidationDecision;
  statutCourant: RoleValidationCurrentStatus;
  commentaire: string;
  empreinteDonneesValidees: string;
  mentionDemonstration: string;
  /** Toujours true dans ce prototype : aucun rôle n'est authentifié côté serveur */
  roleSimuleNonAuthentifie: true;
  matriceDroitsVersion: number;
  obsoleteDate?: string;
  obsoleteMotif?: string;
  revocationId?: string;
  revoqueParNom?: string;
  revoqueParMatricule?: string;
  revoqueParRole?: UserRole;
  revoqueDate?: string;
  motifRevocation?: string;
}

// ============================================================================
// 3. MATRICE DE DROITS DE VALIDATION ÉTENDUE & VERSIONNÉE
// ============================================================================

export interface ValidationActionRule {
  action: ValidationActionType;
  libelleFr: string;
  libelleEn: string;
  libelleAr: string;
  rolesAutorises: UserRole[];
  obligatoire: boolean;
  ordre?: number;
  /** Si true sur DECISION_FINALE_QUALIFICATION, le décideur doit avoir un rôle ou identifiant distinct des visas préalables */
  exigerRoleDistinctDesVisas?: boolean;
  derogeable?: boolean;
  nonDerogeableRaisonFr?: string;
}

export interface ValidationRightsRule {
  workstationNature: WorkstationNature;
  rolesHabilitesDecisionFinale: UserRole[];
  rolesHabilitesVisaQualite: UserRole[];
  rolesHabilitesVisaProduction: UserRole[];
  rolesHabilitesDerogation: UserRole[];
  exigerControleFormateur: boolean;
  exigerControleAQL: boolean;
  exigerControleShiftLeader: boolean;
  dureeMaximaleDerogationJours: number;
  /** Phase 3A : règles détaillées par action de validation */
  actions?: Record<ValidationActionType, ValidationActionRule>;
}

export interface ValidationRightsMatrix {
  initial: ValidationRightsRule;
  critique: ValidationRightsRule;
  /** Phase 3A : versionnage et statut provisoire en attente de validation LEONI */
  versionMatrice?: number;
  statutMatrice?: 'PROVISOIRE_A_VALIDER_LEONI' | 'VALIDEE_LEONI';
  mentionValidationMetier?: string;
  derniereMiseAJour: string;
  modifieParNom: string;
  modifieParMatricule?: string;
}

export interface ValidationRightsMatrixVersionRecord {
  id: string;
  versionMatrice: number;
  dateVersion: string;
  auteurMatricule: string;
  auteurNom: string;
  auteurRole: UserRole;
  motifModification: string;
  matrice: ValidationRightsMatrix;
}

// ============================================================================
// 4. ÉVALUATION PURE D'ÉLIGIBILITÉ À LA QUALIFICATION PRODUCTION
// ============================================================================

export type PrerequisiteEvaluationState =
  | 'SATISFAIT'
  | 'NON_SATISFAIT'
  | 'DONNEE_MANQUANTE'
  | 'HISTORIQUE_NON_EQUIVALENT'
  | 'NON_APPLICABLE';

export interface QualificationPrerequisiteItem {
  code: string;
  categorie:
    | 'ECOLE'
    | 'AFFECTATION'
    | 'PRATIQUE'
    | 'CO_VALIDATION_QUALITE'
    | 'SUIVI_POSTE'
    | 'CARRE_MAGIQUE'
    | 'AQL'
    | 'PROLONGATION'
    | 'VISA';
  obligatoire: boolean;
  derogeable: boolean;
  statut: PrerequisiteEvaluationState;
  libelleFr: string;
  libelleEn: string;
  libelleAr: string;
  detailsFr: string;
  detailsEn: string;
  detailsAr: string;
}

export interface RequiredVisaEvaluation {
  action: ValidationActionType;
  objetType: ValidationObjectType;
  objetId: string;
  objetVersion: number;
  obligatoire: boolean;
  derogeable: boolean;
  ordre?: number;
  rolesAutorises: UserRole[];
  statutEffectif: EffectiveVisaStatus;
  dernierEnregistrement?: RoleValidationRecord;
  empreinteAttendue: string;
  libelleFr: string;
  libelleEn: string;
  libelleAr: string;
  motifStatutFr: string;
  motifStatutEn: string;
  motifStatutAr: string;
}

export interface QualificationEligibilityResult {
  recrueId: string;
  workstationId?: string;
  workstationNature: WorkstationNature;
  referenceDateIso: string;
  dataFingerprint: string;
  carreMagiqueFingerprint: string;
  matriceDroitsVersion: number;
  /** Statuts courants résolus (sans mutation) */
  statutCourant: ResolvedRecruitLifecycleState;
  /** Propositions calculées par le moteur pur (jamais appliquées automatiquement) */
  parcoursPropose: RecruitLifecycle;
  qualificationProposee: ProductionQualificationStatus;
  /** Capacités exactes */
  parcoursEligibleValidation: boolean;
  canQualifyProduction: boolean;
  canQualifyWithDerogation: boolean;
  /** Détail structuré des prérequis & visas */
  prerequis: QualificationPrerequisiteItem[];
  visasRequis: RequiredVisaEvaluation[];
  donneesManquantes: QualificationPrerequisiteItem[];
  pointsBloquants: QualificationPrerequisiteItem[];
  nonDerogeablesEnDefaut: QualificationPrerequisiteItem[];
  visasObsoletes: RequiredVisaEvaluation[];
  visasRefuses: RequiredVisaEvaluation[];
  visasEnAttente: RequiredVisaEvaluation[];
  coValidationsPratiquesManquantesOuRefusees: Array<{
    exerciseFamily: PracticalExerciseFamily;
    attemptId?: string;
    statut: 'EN_ATTENTE_QUALITE' | 'REFUSEE_QUALITE' | 'NON_EVALUEE';
    detailsFr: string;
  }>;
  /** Séparation stricte des rôles */
  exigerRoleDistinctDesVisas: boolean;
  rolesAyantDejaViseDossier: UserRole[];
  matriculesAyantDejaViseDossier: string[];
  /** Indicateurs synthétiques (jamais fabriqués : null si absent) */
  scoreCarreMagiquePourcent: number | null;
  completudeCarreMagiquePourcent: number | null;
  tauxAQLObserve: number | null;
  joursSuiviObserves: number;
  joursSuiviRequis: number;
  criteresBloquantsNOK: Array<{ numero: number | string; libelleFr: string }>;
  estEnProlongationActive: boolean;
  avertissementsFr: string[];
  avertissementsEn: string[];
  avertissementsAr: string[];
}

// ============================================================================
// 5. INSTANTANÉ IMMUABLE DE DÉCISION DE QUALIFICATION (PRÊT PASSEPORT 3B)
// ============================================================================

export type ProductionFinalDecisionOutcome = 'QUALIFIEE_PRODUCTION' | 'NON_QUALIFIEE';

export interface QualificationSnapshotReopeningEvent {
  id: string;
  dateReouverture: string;
  motif: string;
  auteurMatricule: string;
  auteurNom: string;
  auteurRole: UserRole;
  roleSimuleNonAuthentifie: true;
}

export interface QualificationDecisionSnapshot {
  id: string;
  recrueId: string;
  versionDecision: number;
  dateDecision: string; // ISO
  statutSnapshot: 'ACTIF' | 'REOUVERT_OU_ANNULE';
  statutParcours: RecruitLifecycle;
  statutQualificationProduction: ProductionQualificationStatus;
  decisionProduction: ProductionFinalDecisionOutcome;
  decisionCarreMagiqueAssociee?: DecisionValidationType;
  estQualificationHistorique: false;

  /** Identification non sensible de l'opérateur (JAMAIS de CIN complète ni téléphone) */
  operateurResume: {
    recrueId: string;
    matricule?: string;
    nom: string;
    prenom: string;
    cinMasquee: string;
  };

  siteId: string;
  siteCode?: string;
  siteNom?: string;
  workstationId: string;
  workstationCode: string;
  workstationIntitule: string;
  workstationNature: WorkstationNature;
  segment?: string;
  ligne?: string;

  /** Phase 3B (optionnel, rétrocompatible v6) : bornes chronologiques figées du parcours */
  periodeParcoursSnapshot?: {
    dateEntree?: string;
    dateAffectation?: string;
    dateDebutSuivi?: string;
    dateFinSuivi?: string;
  };

  affectationSnapshot: {
    dateAffectation?: string;
    estDerogationAffectation: boolean;
    recommendationSnapshotId?: string;
    statutRecommandationInitial?: string;
  };

  ecoleSnapshot: {
    joursValides: number;
    joursRequis: number;
    noteTheorieSur20: number | null;
    notePratiqueLegacySur20: number | null;
    ecoleValidee: boolean;
    dateValidationEcole?: string;
  };

  pratiquesRetenuesSnapshot: Array<{
    exerciseFamily: PracticalExerciseFamily;
    exerciseCode?: string;
    exerciseTitreFr?: string;
    exerciseTitreEn?: string;
    exerciseTitreAr?: string;
    attemptId: string;
    versionTentative: number;
    versionGrille: string;
    statutGrille: string;
    dateCloture?: string;
    scoreMoyenIndicatifPourcent: number | null;
    criteresEvaluesCount?: number;
    criteresTotalCount?: number;
    criteresNonEvaluesCount?: number;
    criteresCritiquesNonConformes?: Array<{
      code: string;
      libelleFr: string;
      niveau: string | number;
    }>;
    decisionFormateur: string;
    coValidationQualiteRequise: boolean;
    coValidationQualiteStatut: string;
    coValidationQualiteRecordId?: string;
    coValidationQualiteParNom?: string;
    coValidationQualiteDate?: string;
    coValidationQualiteCommentaire?: string;
  }>;

  carreMagiqueSnapshot: {
    sheetId?: string;
    versionEvaluation?: number;
    evaluationScaleVersion?: string;
    joursSuiviCompletes: number;
    joursSuiviRequis?: number;
    scorePhase1Sur1?: number | null;
    scorePhase2Sur1?: number | null;
    scorePhase3Sur1?: number | null;
    scorePhase1Pourcent?: number | null;
    scorePhase2Pourcent?: number | null;
    scorePhase3Pourcent?: number | null;
    scoreGlobalPourcent: number | null;
    completudePourcent: number | null;
    criteresEvaluesCount?: number;
    criteresTotalCount?: number;
    criteresNonEvaluesCount?: number;
    niveauMinBloquantRequis?: number;
    criteresBloquantsConformes: boolean;
    criteresBloquantsNOK: Array<{ numero: number | string; libelleFr: string }>;
    tauxAQLObserve: number | null;
    totalDefautsEnregistres?: number;
    joursAvecAlerteDefautsCount?: number;
    prolongationEnregistree?: {
      estEnProlongation: boolean;
      joursProlongation?: number;
      motif?: string;
    };
    observationsChronologiques?: PassportLearningObservation[];
  };

  visasEtCoValidations: Array<{
    validationId: string;
    typeValidation: ValidationActionType;
    objetType: ValidationObjectType;
    objetId: string;
    objetVersion: number;
    decision: RoleValidationDecision;
    statutAuMomentDecision: RoleValidationCurrentStatus;
    roleSimuleUtilise: UserRole;
    utilisateurSimuleNom: string;
    matriculeSimule: string;
    dateValidation: string;
    commentaire: string;
    empreinteDonneesValidees: string;
    mentionDemonstration: string;
    roleSimuleNonAuthentifie: true;
  }>;

  derogation?: {
    estDerogation: true;
    motif: string;
    dureeJours: number;
    expireLe: string;
    accordeeParMatricule: string;
    accordeeParNom: string;
    accordeeParRole: UserRole;
    elementsDeroges: string[];
    roleSimuleNonAuthentifie: true;
  };

  planActionSiNonQualifiee?: {
    motifRefus: string;
    planAction: string;
    prolongationJours?: number;
  };

  matriceDroitsVersion: number;
  versionsGrillesPratiques: string[];

  propositionCalculee: {
    parcoursPropose: RecruitLifecycle;
    qualificationProposee: ProductionQualificationStatus;
    canQualifyWithoutDerogation: boolean;
    pointsBloquantsFr: string[];
    donneesManquantesFr: string[];
  };

  decisionHumaine: {
    decision: ProductionFinalDecisionOutcome;
    commentaire: string;
    decideParMatricule: string;
    decideParNom: string;
    decideParRole: UserRole;
    dateDecision: string;
    roleSimuleNonAuthentifie: true;
  };

  empreinteDonneesDossier: string;
  /** Hash technique non cryptographique d'intégrité de l'instantané */
  empreinteIntegriteTechnique: string;
  estHashTechniqueNonCryptographique: true;
  mentionIntegriteTechnique: string;

  /** Journal immuable d'annulation / réouverture (ne modifie jamais la décision d'origine) */
  reouvertureEvents: QualificationSnapshotReopeningEvent[];

  /** Résumé prêt pour le futur passeport Phase 3B */
  passportReadySummary: {
    estPretPourPasseport3B: true;
    statutAffichageParcours: RecruitLifecycle;
    statutAffichageQualification: ProductionQualificationStatus;
    posteCode: string;
    posteIntitule: string;
    posteNature: WorkstationNature;
    dateDecision: string;
    versionDecision: number;
    avecDerogation: boolean;
    dateExpirationDerogation?: string;
    dateCibleRequalification90J?: string;
    mentionPrototype: string;
  };
}

// ============================================================================
// 5B. TYPES PASSEPORT DE QUALIFICATION (PHASE 3B — LECTURE SEULE D'INSTANTANÉ)
// ============================================================================

export interface PassportLearningObservation {
  date: string; // YYYY-MM-DD (exclusivement issu d'une évaluation datée réelle)
  source: 'CARRE_MAGIQUE' | 'EXERCICE_PRATIQUE' | 'SUIVI_POSTE';
  libelleFr: string;
  libelleEn: string;
  libelleAr: string;
  /** Score Carré Magique réel en % (0..100) ou null si non évalué à cette date */
  scoreCarreMagiquePourcent: number | null;
  /** Score moyen indicatif d'exercice pratique réel en % (0..100) ou null si non évalué à cette date */
  scorePratiquePourcent: number | null;
  /** Complétude réelle Carré Magique en % (0..100) ou null si non évaluée à cette date */
  completudePourcent: number | null;
  /** Nombre réel de défauts relevés ce jour (peut valoir 0) ou null si non relevé */
  nombreDefautsJour?: number | null;
}

export type PassportVersionStatus = 'ACTIVE' | 'REMPLACEE' | 'ROUVERTE' | 'REVOQUEE';

export interface PassportVersionOption {
  snapshotId: string;
  versionDecision: number;
  dateDecision: string;
  decisionProduction: ProductionFinalDecisionOutcome;
  statutQualificationProduction: ProductionQualificationStatus;
  statutVersion: PassportVersionStatus;
  workstationCode: string;
  workstationIntitule: string;
  workstationNature: WorkstationNature;
  auteurDecisionNom: string;
  auteurDecisionRole: UserRole;
  avecDerogation: boolean;
  reouverturesCount: number;
}

export interface SnapshotIntegrityVerificationResult {
  isTechnicallyCoherent: boolean;
  hashMatches: boolean;
  structuralChecksOk: boolean;
  expectedHash: string;
  recordedHash: string;
  anomaliesFr: string[];
  anomaliesEn: string[];
  anomaliesAr: string[];
  warningTitleFr?: string;
  warningTitleEn?: string;
  warningTitleAr?: string;
  technicalHashDisclaimerFr: string;
  technicalHashDisclaimerEn: string;
  technicalHashDisclaimerAr: string;
}

export interface PassportLearningCurveModel {
  hasEnoughData: boolean;
  pointsCount: number;
  insufficientHistoryMessageFr: string;
  insufficientHistoryMessageEn: string;
  insufficientHistoryMessageAr: string;
  series: {
    carreMagique: {
      unit: '%';
      labelFr: string;
      labelEn: string;
      labelAr: string;
      validPointsCount: number;
    };
    pratique: {
      unit: '%';
      labelFr: string;
      labelEn: string;
      labelAr: string;
      validPointsCount: number;
    };
    completude: {
      unit: '%';
      labelFr: string;
      labelEn: string;
      labelAr: string;
      validPointsCount: number;
    };
  };
  rows: PassportLearningObservation[];
}

export interface QualificationPassportViewModel {
  mode: 'SNAPSHOT_FINAL' | 'BROUILLON_APERCU';
  /** Filigrane explicite uniquement en mode BROUILLON_APERCU */
  watermarkLabel?: {
    fr: string;
    en: string;
    ar: string;
  };
  snapshotId: string | null;
  versionDecision: number | null;
  statutVersion: PassportVersionStatus | 'BROUILLON';
  dossierHasNewerVersion: boolean;
  newerVersionNumber?: number;
  newerSnapshotId?: string;
  dossierHasEvolvedSinceSnapshot: boolean;
  integrity: SnapshotIntegrityVerificationResult | null;

  sectionA_Identification: {
    nom: string;
    prenom: string;
    matricule: string | null;
    cinMasquee: string;
    siteId: string;
    siteCode: string | null;
    siteNom: string | null;
    segment: string | null;
    ligne: string | null;
    workstationCode: string;
    workstationIntitule: string;
    workstationNature: WorkstationNature;
    periodeParcours: {
      dateEntree: string | null;
      dateAffectation: string | null;
      dateDebutSuivi: string | null;
      dateFinSuivi: string | null;
      dateDecision: string | null;
    };
    decisionId: string | null;
    versionDecision: number | null;
  };

  sectionB_Statuts: {
    statutParcours: RecruitLifecycle;
    statutQualificationProduction: ProductionQualificationStatus;
    estParcoursValide: boolean;
    estQualifieProduction: boolean;
    estQualificationHistoriqueSansSnapshot: boolean;
    contientGrillesEnBrouillon: boolean;
    echelleEvaluationProvisoire: boolean;
    dateCibleRequalification90J: string | null;
    mentionPrototype: string;
  };

  sectionC_Ecole: {
    joursValides: number;
    joursRequis: number;
    ecoleValidee: boolean;
    dateValidationEcole: string | null;
    /** Conservée strictement en /20 sans conversion */
    noteTheorieSur20: number | null;
    /** Résultat pratique historique hérité strictement séparé des preuves structurées, en /20 sans conversion */
    notePratiqueLegacySur20: number | null;
  };

  sectionD_ExercicesPratiques: Array<{
    exerciseFamily: PracticalExerciseFamily;
    exerciseCode: string | null;
    exerciseTitreFr: string | null;
    exerciseTitreEn: string | null;
    exerciseTitreAr: string | null;
    attemptId: string;
    versionTentative: number;
    versionGrille: string;
    statutGrille: string;
    dateCloture: string | null;
    decisionFormateur: string;
    scoreMoyenIndicatifPourcent: number | null;
    criteresEvaluesCount: number | null;
    criteresTotalCount: number | null;
    criteresNonEvaluesCount: number | null;
    criteresCritiquesNonConformes: Array<{
      code: string;
      libelleFr: string;
      niveau: string | number;
    }>;
    coValidationQualiteRequise: boolean;
    coValidationQualiteStatut: string;
    coValidationQualiteRecordId: string | null;
    coValidationQualiteParNom: string | null;
    coValidationQualiteDate: string | null;
    coValidationQualiteCommentaire: string | null;
  }>;

  sectionE_SuiviCarreMagique: {
    sheetId: string | null;
    versionEvaluation: number | null;
    evaluationScaleVersion: string | null;
    joursSuiviCompletes: number;
    joursSuiviRequis: number | null;
    dateDebutSuivi: string | null;
    dateFinSuivi: string | null;
    scorePhase1Sur1: number | null;
    scorePhase2Sur1: number | null;
    scorePhase3Sur1: number | null;
    scorePhase1Pourcent: number | null;
    scorePhase2Pourcent: number | null;
    scorePhase3Pourcent: number | null;
    scoreGlobalPourcent: number | null;
    completudePourcent: number | null;
    criteresEvaluesCount: number | null;
    criteresTotalCount: number | null;
    criteresNonEvaluesCount: number | null;
    niveauMinBloquantRequis: number | null;
    criteresBloquantsConformes: boolean | null;
    criteresBloquantsNOK: Array<{ numero: number | string; libelleFr: string }>;
    tauxAQLObserve: number | null;
    totalDefautsEnregistres: number | null;
    joursAvecAlerteDefautsCount: number | null;
    prolongationEnregistree: {
      estEnProlongation: boolean;
      joursProlongation?: number;
      motif?: string;
    } | null;
    learningCurve: PassportLearningCurveModel;
  };

  sectionF_Decision: {
    propositionCalculee: {
      parcoursPropose: RecruitLifecycle;
      qualificationProposee: ProductionQualificationStatus;
      canQualifyWithoutDerogation: boolean;
      pointsBloquantsFr: string[];
      donneesManquantesFr: string[];
    };
    decisionHumaine: {
      decision: ProductionFinalDecisionOutcome | null;
      commentaire: string;
      decideParNom: string | null;
      decideParMatricule: string | null;
      decideParRole: UserRole | null;
      dateDecision: string | null;
      roleSimuleNonAuthentifie: true;
    };
    planActionSiNonQualifiee: {
      motifRefus: string;
      planAction: string;
      prolongationJours?: number;
    } | null;
    derogation: {
      estDerogation: true;
      motif: string;
      dureeJours: number;
      expireLe: string;
      accordeeParNom: string;
      accordeeParMatricule: string;
      accordeeParRole: UserRole;
      elementsDeroges: string[];
    } | null;
    differencePropositionVsDecision: {
      hasDifference: boolean;
      summaryFr: string;
      summaryEn: string;
      summaryAr: string;
    };
  };

  sectionG_Visas: {
    mentionDemonstrationFr: string;
    mentionDemonstrationEn: string;
    mentionDemonstrationAr: string;
    items: Array<{
      validationId: string;
      typeValidation: ValidationActionType;
      objetType: ValidationObjectType;
      objetId: string;
      objetVersion: number;
      decision: RoleValidationDecision;
      statut: RoleValidationCurrentStatus;
      roleSimuleUtilise: UserRole;
      utilisateurSimuleNom: string;
      matriculeSimule: string;
      dateValidation: string;
      commentaire: string;
      empreinteDonneesValidees: string;
      mentionDemonstration: string;
    }>;
  };

  sectionH_Tracabilite: {
    versionsGrillesPratiques: string[];
    matriceDroitsVersion: number | null;
    decisionId: string | null;
    versionDecision: number | null;
    empreinteDonneesDossier: string | null;
    empreinteIntegriteTechnique: string | null;
    mentionIntegriteTechniqueFr: string;
    mentionIntegriteTechniqueEn: string;
    mentionIntegriteTechniqueAr: string;
    reouvertureEvents: QualificationSnapshotReopeningEvent[];
  };
}

// ============================================================================
// 6. TYPES EXISTANTS CONSERVÉS POUR COMPATIBILITÉ ASCENDANTE
// ============================================================================

export interface QualificationDecisionRecord {
  id: string;
  recrueId: string;
  matricule: string;
  nom: string;
  prenom: string;
  siteId: string;
  workstationId: string;
  workstationCode: string;
  workstationIntitule: string;
  typologiePoste: WorkstationNature; // INITIAL ou CRITIQUE

  // Résultat de la décision
  decision: DecisionValidationType;
  scoreTotalPourcent: number; // 0..100%
  scoreTotalSur1: number; // 0..1.00
  criteresBloquantsConformes: boolean;
  criteresBloquantsNOK: Array<{ numero: number | string; libelleFr: string }>;

  // Contrôle Poka-Yoke des prérequis opérationnels (Formateur, AQL, Shift Leader)
  prerequisFormateurTerrainOk: boolean;
  prerequisAqlOk: boolean;
  prerequisShiftLeaderOk: boolean;

  // Date et Validateur habilité
  dateDecision: string; // ISO
  validateurMatricule: string;
  validateurNom: string;
  validateurRole: UserRole;

  // Double visa
  visaQualiteSigne: boolean;
  visaQualitePar?: string;
  visaQualiteDate?: string;
  visaProductionSigne: boolean;
  visaProductionPar?: string;
  visaProductionDate?: string;

  // Dérogation éventuelle
  estDerogation: boolean;
  motifDerogation?: string;
  dureeDerogationJours?: number;
  derogationExpireLe?: string;

  // Prolongation éventuelle
  estEnProlongation: boolean;
  joursProlongationAccordee?: number;
  nouvelleDateFinPrevue?: string;
  motifProlongation?: string;

  // Requalification 90J planifiée
  requalification90JPlanifiee: boolean;
  dateCibleRequalification90J?: string;
  statutRequalification90J?: 'NON_APPLICABLE' | 'PLANIFIEE' | 'EN_COURS' | 'REUSSIE' | 'RETROGRADEE';

  commentaires?: string;

  /** Phase 3A : lien optionnel vers l'instantané immuable et statuts séparés */
  decisionSnapshotId?: string;
  versionDecision?: number;
  statutParcours?: RecruitLifecycle;
  statutQualificationProduction?: ProductionQualificationStatus;
  decisionProduction?: ProductionFinalDecisionOutcome;
  planActionSiNonQualifiee?: string;
}

export interface Requalification90JRecord {
  id: string;
  recrueId: string;
  matricule: string;
  nom: string;
  prenom: string;
  workstationCode: string;
  workstationIntitule: string;
  dateDebut90J: string; // Date de qualification initiale
  dateEcheance90J: string; // Date cible (J+90)
  joursRestants: number;
  statut: 'A_VENIR' | 'RAPPEL_15J' | 'A_EVALUER' | 'VALIDE' | 'RETROGRADE';
  scoreRequalification: number; // /1.00
  criteresR1aR7Statuts: Record<string, 'OK' | 'NOK' | 'NON_EVALUE'>;
  decisionRequalification?: 'MAINTIEN_AUTONOME' | 'RETROGRADATION_NIVEAU_L' | 'PROLONGATION_TUTORAT';
  evalueParMatricule?: string;
  evalueParNom?: string;
  dateEvaluation?: string;
  observations?: string;
}

export interface AuditEvidenceBundle {
  recrue: Recruit;
  ficheDecision?: QualificationDecisionRecord;
  /** Phase 3A : historique immuable des instantanés de décision */
  decisionSnapshots?: QualificationDecisionSnapshot[];
  /** Phase 3A : enregistrements de visas de démonstration non authentifiés */
  roleValidations?: RoleValidationRecord[];
  ficheCarreMagique?: import('./carreMagique').CarreMagiqueSheet;
  evaluationCarreMagique?: import('./carreMagique').DecisionValidationResult;
  rapportGesteIA?: import('./index').GestureEvaluationReport;
  /** Phase 2B : séparation stricte des preuves pratiques structurées (Phase 2A) et des traces historiques héritées */
  preuvesPratiquesStructurees?: {
    tentativesValidesCount: number;
    famillesValidees: PracticalExerciseFamily[];
    derniereDateValidation?: string;
    statutGrilles: 'BROUILLON_A_VALIDER_LEONI';
  };
  preuvesPratiquesHistoriques?: {
    hasLegacyBooleanValide: boolean;
    hasLegacyGestureReport: boolean;
    legacyGestureResultat?: import('./index').GestureEvaluationReport['resultatFinal'];
    estPreuvePositiveHistorique: boolean;
    noteCompatibiliteTemporaire: string;
  };
  documentsDossier: Array<{
    code: string;
    libelleFr: string;
    depose: boolean;
    nomFichier?: string;
    tailleKo?: number;
    dateDepot?: string;
  }>;
  parcoursEcole: {
    joursValides: number;
    dureeRequise: number;
    noteTheorie?: number;
    notePratique?: number;
    validee: boolean;
    dateValidation?: string;
  };
  historiqueVisas: Array<{
    titre: string;
    role: string;
    signataire: string;
    horodatage: string;
    codePersonnel: string;
    statutCourant?: RoleValidationCurrentStatus;
    decision?: RoleValidationDecision;
  }>;
  journalAuditAssocie: import('./index').AuditLog[];
  indiceCompletudePreuves: number; // 0..100%
  tempsRechercheEstimeSecondes: number; // < 120s pour audit
}
