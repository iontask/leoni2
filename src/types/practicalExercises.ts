/**
 * LEONI QualiTrack - Modèle structuré des Exercices Pratiques (Phase 2A)
 *
 * Couvre les trois familles d'exercices pratiques :
 * - TAPING (Enrubannage)
 * - TERMINAL_INSERTION (Insertion de bornes & verrouillage)
 * - ELECTRICAL_TEST (Tests électriques)
 *
 * PRINCIPES DIRECTEURS :
 * - Utilise exclusivement l'échelle graduée provisoire (NON_EVALUE / 0 / 25 / 50 / 75 / 100).
 * - N'utilise pas une note globale sur 20 comme source de vérité.
 * - Conserve un instantané complet et immuable de la définition (et version de grille) dans chaque tentative.
 * - Distingue strictement la proposition calculée de la décision humaine du formateur.
 * - Ne stocke jamais de contenu binaire (image/PDF en base64) dans localStorage : uniquement des métadonnées.
 * - Les grilles initiales sont des grilles de démonstration (statut BROUILLON) à valider par LEONI.
 */

import type { CompetencyLevel, EvaluationValue } from './evaluationScale';
import type { Language, UserRole } from './index';

export type PracticalExerciseFamily = 'TAPING' | 'TERMINAL_INSERTION' | 'ELECTRICAL_TEST';

export type PracticalExerciseDefinitionStatus = 'BROUILLON' | 'ACTIF' | 'ARCHIVE';

export type PracticalExerciseAttemptStatus = 'BROUILLON' | 'COMPLETE' | 'ANNULEE';

export type PracticalExerciseProposedOutcome =
  | 'INCOMPLETE'
  | 'A_REVOIR'
  | 'PRETE_POUR_VALIDATION';

export type PracticalExerciseHumanDecision =
  | 'EN_ATTENTE'
  | 'VALIDE_FORMATEUR'
  | 'REPRISE_DEMANDEE';

export interface LocalizedText {
  fr: string;
  en: string;
  ar: string;
}

export const PRACTICAL_EXERCISES_MODEL_VERSION = 'LEONI_PRACTICAL_EXERCISES_DRAFT_V1' as const;

export const DEFAULT_PRACTICAL_CRITICAL_MIN_LEVEL: CompetencyLevel = 100;

export const PRACTICAL_DEMO_GRID_DISCLAIMER: LocalizedText = {
  fr: 'Grille de démonstration à valider par LEONI — ne constitue pas une instruction opératoire officielle.',
  en: 'Demonstration rubric pending LEONI validation — does not constitute an official work instruction.',
  ar: 'شبكة تجريبية بانتظار مصادقة ليوني — لا تُعد تعليمة عمل رسمية.'
};

export interface PracticalExerciseFamilyMeta {
  family: PracticalExerciseFamily;
  code: string;
  label: LocalizedText;
  shortLabel: LocalizedText;
  description: LocalizedText;
}

export const PRACTICAL_EXERCISE_FAMILIES: Record<
  PracticalExerciseFamily,
  PracticalExerciseFamilyMeta
> = {
  TAPING: {
    family: 'TAPING',
    code: 'FAM_TAPING',
    label: {
      fr: 'Enrubannage',
      en: 'Harness Taping',
      ar: 'لف الأشرطة (Enrubannage)'
    },
    shortLabel: {
      fr: 'Enrubannage',
      en: 'Taping',
      ar: 'اللف'
    },
    description: {
      fr: 'Observation guidée de la préparation, de la régularité et de la finition d’enrubannage selon la consigne de l’exercice.',
      en: 'Guided observation of taping preparation, regularity, and finishing per the exercise instructions.',
      ar: 'ملاحظة موجهة لتحضير وانتظام وإنهاء لف الأشرطة وفق تعليمات التمرين.'
    }
  },
  TERMINAL_INSERTION: {
    family: 'TERMINAL_INSERTION',
    code: 'FAM_TERMINAL_INSERTION',
    label: {
      fr: 'Insertion de bornes & verrouillage',
      en: 'Terminal Insertion & Locking',
      ar: 'إدخال المرابط والتقفيل'
    },
    shortLabel: {
      fr: 'Insertion bornes',
      en: 'Terminal insertion',
      ar: 'إدخال المرابط'
    },
    description: {
      fr: 'Observation guidée de l’identification fil/cavité, de l’insertion axiale, du verrouillage et du contrôle Push-Pull.',
      en: 'Guided observation of wire/cavity identification, axial insertion, locking, and Push-Pull verification.',
      ar: 'ملاحظة موجهة لتحديد السلك والتجويف، الإدخال المحوري، التقفيل واختبار السحب اليدوي.'
    }
  },
  ELECTRICAL_TEST: {
    family: 'ELECTRICAL_TEST',
    code: 'FAM_ELECTRICAL_TEST',
    label: {
      fr: 'Tests électriques',
      en: 'Electrical Testing',
      ar: 'الاختبارات الكهربائية'
    },
    shortLabel: {
      fr: 'Tests électriques',
      en: 'Electrical test',
      ar: 'اختبار كهربائي'
    },
    description: {
      fr: 'Observation encadrée de la préparation du banc, du raccordement, de la lecture du résultat et de l’isolement des défauts (uniquement sur instruction LEONI validée).',
      en: 'Supervised observation of test bench preparation, mating, result reading, and defect isolation (requires officially validated LEONI instruction).',
      ar: 'ملاحظة مؤطرة لتحضير منصة الاختبار، التوصيل، قراءة النتيجة وعزل العيوب (يتطلب تعليمة ليوني مصادق عليها).'
    }
  }
};

export const ALL_PRACTICAL_EXERCISE_FAMILIES: readonly PracticalExerciseFamily[] = [
  'TAPING',
  'TERMINAL_INSERTION',
  'ELECTRICAL_TEST'
] as const;

export interface PracticalExerciseCriterion {
  /** Identifiant stable du critère dans la grille */
  id: string;
  /** Code métier court (ex: TAP-01) */
  code: string;
  /** Ordre d'affichage */
  ordre: number;
  /** Si true, un critère NON_EVALUE rend la tentative INCOMPLETE */
  obligatoire: boolean;
  /** Si true, un niveau inférieur à niveauMinimalRequis déclenche A_REVOIR */
  critique: boolean;
  /** Niveau minimal requis sur l'échelle 0 / 25 / 50 / 75 / 100 */
  niveauMinimalRequis: CompetencyLevel;
  /** Libellé centralisé FR / EN / AR */
  libelle: LocalizedText;
  /** Consigne observable centralisée FR / EN / AR */
  consigneObservable: LocalizedText;
}

export interface PracticalExerciseDefinition {
  /** Identifiant stable de l'exercice */
  id: string;
  famille: PracticalExerciseFamily;
  code: string;
  titre: LocalizedText;
  /** Version explicite de la grille (ex: 1.0.0-draft) */
  versionGrille: string;
  statut: PracticalExerciseDefinitionStatus;
  objectifPedagogique: LocalizedText;
  consignesSecurite: LocalizedText[];
  prerequisSecurite: LocalizedText[];
  criteres: PracticalExerciseCriterion[];
  dateCreation: string; // ISO
  datePublication?: string; // ISO (renseignée lors de la publication ACTIF)
  /** Mention explicite indiquant que la grille est une grille de démonstration à valider par LEONI */
  mentionValidationMetier: LocalizedText;
}

export interface PracticalExerciseAISuggestion {
  observation?: string;
  horodatage: string;
  modele: string;
  /** Toujours vrai : une suggestion IA ne clôture ni ne valide jamais une tentative */
  estSuggestionUniquement: true;
}

export interface PracticalExerciseCriterionEvaluation {
  criterionId: string;
  criterionCode: string;
  niveauEvaluation: EvaluationValue;
  observationFormateur?: string;
  evaluatedAt?: string;
  evaluatedBy?: string;
  suggestionIA?: PracticalExerciseAISuggestion;
}

/**
 * Métadonnées de preuve uniquement — aucun contenu binaire (base64 / data URI image ou PDF)
 * ne doit être persisté dans localStorage.
 */
export interface PracticalExerciseEvidenceMetadata {
  id: string;
  type: 'ILLUSTRATION_DEMO' | 'REFERENCE_MEDIA_LOCAL' | 'DOCUMENT_EXTERNE';
  nomFichier: string;
  typeMime?: string;
  tailleOctets?: number;
  horodatage: string;
  estIllustrationDemo: boolean;
  description?: string;
}

export interface PracticalExerciseEvaluationSummary {
  evaluationScaleVersion: string;
  totalCriteres: number;
  criteresEvaluesCount: number;
  criteresNonEvaluesCount: number;
  criteresAZeroCount: number;
  completudePourcent: number;
  /**
   * Moyenne arithmétique NON PONDÉRÉE des seuls critères effectivement évalués (0..100),
   * ou null si aucun critère n'est évalué. Strictement indicative (aucune pondération officielle inventée).
   */
  scoreMoyenIndicatifPourcent: number | null;
  estMoyenneIndicativeNonPonderee: true;
  criteresObligatoiresNonEvalues: Array<{
    criterionId: string;
    code: string;
    libelle: LocalizedText;
  }>;
  criteresCritiquesSousSeuil: Array<{
    criterionId: string;
    code: string;
    libelle: LocalizedText;
    niveauActuel: EvaluationValue;
    niveauRequis: CompetencyLevel;
  }>;
  propositionCalculee: PracticalExerciseProposedOutcome;
  explicationProposition: LocalizedText;
}

export interface PracticalExerciseHumanDecisionRecord {
  decision: PracticalExerciseHumanDecision;
  commentaire: string;
  decideParMatricule?: string;
  decideParNom?: string;
  decideParRole?: UserRole;
  dateDecision?: string;
  /** Garde-fou explicite Phase 2A : la validation formateur ne vaut ni qualification production ni visa Qualité */
  neConstituePasQualificationProduction: true;
  neRemplacePasCoValidationQualite: true;
}

export type PracticalQualityCoValidationStatus =
  | 'NON_REQUISE'
  | 'EN_ATTENTE_QUALITE'
  | 'CO_VALIDEE_QUALITE'
  | 'REFUSEE_QUALITE';

export interface PracticalQualityCoValidationSummary {
  statut: PracticalQualityCoValidationStatus;
  validationRecordId?: string;
  decision?: 'ACCORDE' | 'REFUSE';
  decideParMatricule?: string;
  decideParNom?: string;
  decideParRole?: UserRole;
  dateDecision?: string;
  commentaire?: string;
  empreinteTentative?: string;
  roleSimuleNonAuthentifie: true;
}

export interface PracticalExerciseAttempt {
  id: string;
  recrueId: string;
  exerciseId: string;
  famille: PracticalExerciseFamily;
  /** Numéro de version au sein de la chaîne de corrections (1, 2, 3...) */
  versionTentative: number;
  /** Instantané complet et figé de la définition et de la version de grille utilisées */
  definitionSnapshot: PracticalExerciseDefinition;
  workstationId?: string;
  dateDebut: string; // ISO
  dateCloture?: string; // ISO
  dateExpiration?: string; // ISO optionnelle (permet d'exclure une tentative expirée)
  statut: PracticalExerciseAttemptStatus;
  evaluationScaleVersion: string;
  evaluations: PracticalExerciseCriterionEvaluation[];
  observationGlobaleFormateur: string;
  formateurMatricule: string;
  formateurNom: string;
  formateurRole: UserRole;
  horodatageCreation: string;
  horodatageDerniereModification: string;
  propositionCalculee: PracticalExerciseProposedOutcome;
  resumeCalcul: PracticalExerciseEvaluationSummary;
  decisionHumaine: PracticalExerciseHumanDecisionRecord;
  /** Phase 3A : résumé de la co-validation Qualité sur cette version précise de tentative (jamais reconduite sur une nouvelle version) */
  coValidationQualite?: PracticalQualityCoValidationSummary;
  /** Métadonnées de preuves uniquement (jamais de binaire base64) */
  preuvesMetadata: PracticalExerciseEvidenceMetadata[];
  /** Lien vers la tentative précédente en cas de correction / nouvelle version */
  tentativePrecedenteId?: string;
  /** Motif de création d'une nouvelle version ou correction */
  motifCorrection?: string;
  /** Motif obligatoire d'annulation (la tentative n'est jamais supprimée) */
  motifAnnulation?: string;
  annuleeParMatricule?: string;
  annuleeParNom?: string;
  dateAnnulation?: string;
}

export function getLocalizedText(text: LocalizedText, lang: Language): string {
  if (lang === 'ar') return text.ar;
  if (lang === 'en') return text.en;
  return text.fr;
}
