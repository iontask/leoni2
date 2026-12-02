/**
 * LEONI QualiTrack - Modèle centralisé d'échelle d'évaluation graduée (Phase 1)
 *
 * IMPORTANT :
 * Cette échelle (0 / 25 / 50 / 75 / 100 % + NON_EVALUE) est une
 * « échelle provisoire à valider par LEONI » (RH Learning & Qualité).
 * Elle ne constitue pas une norme officielle LEONI validée tant qu'elle n'a pas
 * fait l'objet d'une validation métier formelle.
 *
 * Les libellés sont centralisés ici (FR / EN / AR) et modifiables sans toucher
 * aux moteurs de calcul.
 */

import type { Language } from './index';

export type CompetencyLevel = 0 | 25 | 50 | 75 | 100;
export type EvaluationValue = CompetencyLevel | 'NON_EVALUE';

export const EVALUATION_SCALE_VERSION = 'LEONI_5_LEVELS_DRAFT_V1' as const;

export const COMPETENCY_LEVELS: readonly CompetencyLevel[] = [0, 25, 50, 75, 100] as const;

export const ALL_EVALUATION_VALUES: readonly EvaluationValue[] = [
  'NON_EVALUE',
  0,
  25,
  50,
  75,
  100
] as const;

/**
 * Hypothèse de démonstration par défaut pour le niveau minimal requis sur un critère bloquant.
 * Paramétrable via NIVEAU_MIN_CRITERE_BLOQUANT_CM (à valider par RH Learning & Qualité LEONI).
 */
export const DEFAULT_BLOCKING_CRITERION_MIN_LEVEL: CompetencyLevel = 100;

export interface EvaluationScaleLevelConfig {
  value: EvaluationValue;
  shortLabelFr: string;
  shortLabelEn: string;
  shortLabelAr: string;
  labelFr: string;
  labelEn: string;
  labelAr: string;
  descriptionFr: string;
  descriptionEn: string;
  descriptionAr: string;
}

export const PROVISIONAL_SCALE_BANNER_TEXT = {
  fr: 'Échelle provisoire à valider par LEONI (0 / 25 / 50 / 75 / 100 %)',
  en: 'Provisional scale pending LEONI validation (0 / 25 / 50 / 75 / 100%)',
  ar: 'سلم مؤقت بانتظار مصادقة ليوني (0 / 25 / 50 / 75 / 100%)'
} as const;

/**
 * Libellés provisoires centralisés (FR / EN / AR), modifiables sans toucher aux moteurs de calcul.
 */
export const PROVISIONAL_EVALUATION_SCALE_LABELS: Record<EvaluationValue, EvaluationScaleLevelConfig> = {
  NON_EVALUE: {
    value: 'NON_EVALUE',
    shortLabelFr: 'Non évalué',
    shortLabelEn: 'Not evaluated',
    shortLabelAr: 'غير مقيّم',
    labelFr: 'Non évalué',
    labelEn: 'Not evaluated',
    labelAr: 'غير مقيّم',
    descriptionFr: 'Pas encore évalué',
    descriptionEn: 'Not evaluated yet',
    descriptionAr: 'لم يتم التقييم بعد'
  },
  0: {
    value: 0,
    shortLabelFr: '0 %',
    shortLabelEn: '0%',
    shortLabelAr: '0%',
    labelFr: '0 % — Non maîtrisé',
    labelEn: '0% — Not mastered',
    labelAr: '0% — غير متقن',
    descriptionFr: 'Non maîtrisé',
    descriptionEn: 'Not mastered',
    descriptionAr: 'غير متقن'
  },
  25: {
    value: 25,
    shortLabelFr: '25 %',
    shortLabelEn: '25%',
    shortLabelAr: '25%',
    labelFr: '25 % — Notion initiale',
    labelEn: '25% — Initial awareness',
    labelAr: '25% — معرفة أولية',
    descriptionFr: 'Notion initiale',
    descriptionEn: 'Initial awareness',
    descriptionAr: 'معرفة أولية'
  },
  50: {
    value: 50,
    shortLabelFr: '50 %',
    shortLabelEn: '50%',
    shortLabelAr: '50%',
    labelFr: '50 % — Partiellement maîtrisé',
    labelEn: '50% — Partially mastered',
    labelAr: '50% — إتقان جزئي',
    descriptionFr: 'Partiellement maîtrisé, accompagnement nécessaire',
    descriptionEn: 'Partially mastered, coaching required',
    descriptionAr: 'إتقان جزئي، يتطلب مرافقة'
  },
  75: {
    value: 75,
    shortLabelFr: '75 %',
    shortLabelEn: '75%',
    shortLabelAr: '75%',
    labelFr: '75 % — Maîtrisé avec contrôle renforcé',
    labelEn: '75% — Mastered with reinforced check',
    labelAr: '75% — متقن مع مراقبة معززة',
    descriptionFr: 'Maîtrisé avec contrôle renforcé',
    descriptionEn: 'Mastered with reinforced inspection',
    descriptionAr: 'متقن مع مراقبة معززة'
  },
  100: {
    value: 100,
    shortLabelFr: '100 %',
    shortLabelEn: '100%',
    shortLabelAr: '100%',
    labelFr: '100 % — Autonome et conforme',
    labelEn: '100% — Autonomous and compliant',
    labelAr: '100% — مستقل ومطابق',
    descriptionFr: 'Autonome et conforme',
    descriptionEn: 'Autonomous and compliant',
    descriptionAr: 'مستقل ومطابق'
  }
};

/**
 * Métadonnées partagées pour tout critère évalué avec l'échelle graduée
 * (Carré Magique aujourd'hui, et réutilisable par les futurs exercices pratiques).
 */
export interface GradedEvaluationMetadata {
  evaluationScaleVersion?: string;
  evaluatedAt?: string;
  evaluatedBy?: string;
  evaluatedByMatricule?: string;
  observation?: string;
  niveauRequis?: CompetencyLevel;
}

export function isCompetencyLevel(value: unknown): value is CompetencyLevel {
  return value === 0 || value === 25 || value === 50 || value === 75 || value === 100;
}

export function isEvaluationValue(value: unknown): value is EvaluationValue {
  return value === 'NON_EVALUE' || isCompetencyLevel(value);
}

/**
 * Conversion contrôlée des anciens statuts binaires lors de la migration.
 * Règle stricte : ne crée jamais rétroactivement de niveau 25, 50 ou 75.
 */
export function mapLegacyStatusToEvaluationValue(
  statut: 'OK' | 'NOK' | 'NON_EVALUE' | undefined
): EvaluationValue {
  if (statut === 'OK') return 100;
  if (statut === 'NOK') return 0;
  return 'NON_EVALUE';
}

/**
 * Dérive un statut binaire de conformité (OK / NOK / NON_EVALUE) pour rétrocompatibilité,
 * sans confondre un niveau gradué intermédiaire (ex: 75 %) avec une conformité complète si le requis est 100 %.
 */
export function deriveComplianceStatusFromEvaluationValue(
  value: EvaluationValue,
  requiredLevel: CompetencyLevel = DEFAULT_BLOCKING_CRITERION_MIN_LEVEL
): 'OK' | 'NOK' | 'NON_EVALUE' {
  if (value === 'NON_EVALUE') return 'NON_EVALUE';
  return value >= requiredLevel ? 'OK' : 'NOK';
}

/**
 * Vérifie si une valeur d'évaluation satisfait un niveau minimal requis.
 * Un critère NON_EVALUE n'est jamais conforme.
 */
export function meetsRequiredCompetencyLevel(
  value: EvaluationValue,
  requiredLevel: CompetencyLevel = DEFAULT_BLOCKING_CRITERION_MIN_LEVEL
): boolean {
  return isCompetencyLevel(value) && value >= requiredLevel;
}

export function getEvaluationLevelConfig(value: EvaluationValue): EvaluationScaleLevelConfig {
  return PROVISIONAL_EVALUATION_SCALE_LABELS[value];
}

export function getEvaluationShortLabel(value: EvaluationValue, lang: Language): string {
  const cfg = PROVISIONAL_EVALUATION_SCALE_LABELS[value];
  if (lang === 'ar') return cfg.shortLabelAr;
  if (lang === 'en') return cfg.shortLabelEn;
  return cfg.shortLabelFr;
}

export function getEvaluationDescription(value: EvaluationValue, lang: Language): string {
  const cfg = PROVISIONAL_EVALUATION_SCALE_LABELS[value];
  if (lang === 'ar') return cfg.descriptionAr;
  if (lang === 'en') return cfg.descriptionEn;
  return cfg.descriptionFr;
}

export function getEvaluationFullLabel(value: EvaluationValue, lang: Language): string {
  const cfg = PROVISIONAL_EVALUATION_SCALE_LABELS[value];
  if (lang === 'ar') return cfg.labelAr;
  if (lang === 'en') return cfg.labelEn;
  return cfg.labelFr;
}

export function normalizeBlockingMinLevel(raw: unknown): CompetencyLevel {
  const num = Number(raw);
  if (isCompetencyLevel(num)) return num;
  return DEFAULT_BLOCKING_CRITERION_MIN_LEVEL;
}
