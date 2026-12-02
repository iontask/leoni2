/**
 * LEONI QualiTrack - Modèle de données Phase 5 : Employés en poste, Matrice de compétences
 * et Cycles de réévaluation (3 / 6 / 12 mois).
 *
 * PRINCIPES DIRECTEURS :
 * - Domaine `Employee` strictement distinct de `Recruit` (cycles de vie différents).
 * - Aucune donnée personnelle sensible inutile dans le module matrice :
 *   pas de téléphone, pas d'adresse, pas de date de naissance, pas de document personnel,
 *   et jamais de CIN complet dans les vues matrice (uniquement identifiant national masqué si nécessaire).
 * - Réutilisation stricte de `Site`, `Workstation`, `CompetencyLevel` / `EvaluationValue`,
 *   exercices pratiques et visas de démonstration non authentifiés.
 * - Distinction explicite entre : compétence, poste, qualification sur un poste,
 *   évaluation pratique et habilitation production.
 * - Aucun moteur d'alertes global ni envoi d'e-mail en Phase 5 : les structures d'échéance
 *   sont calculées proprement pour être consommées par la future Phase 6.
 */

import type { CompetencyLevel, EvaluationValue } from './evaluationScale';
import type { Language, UserRole } from './index';
import type { LocalizedText, PracticalExerciseFamily } from './practicalExercises';

export type EmployeeStatus = 'ACTIF' | 'INACTIF' | 'SORTI';

export type EmployeeDataSource = 'IMPORT_CSV' | 'MANUEL' | 'RECRUE_CONVERTIE';

export type ReevaluationPeriodicityMonths = 3 | 6 | 12;

export const ALLOWED_REEVALUATION_PERIODICITIES: readonly ReevaluationPeriodicityMonths[] = [
  3,
  6,
  12
] as const;

export type PeriodicityRuleSource =
  | 'QUALIFICATION_INDIVIDUELLE'
  | 'POSTE'
  | 'GLOBAL_PROVISOIRE';

export type DueDateStatus =
  | 'A_VENIR'
  | 'BIENTOT_DUE'
  | 'EN_RETARD'
  | 'EXPIREE'
  | 'NON_PLANIFIEE';

export const EMPLOYEE_COMPETENCY_REFERENTIAL_VERSION = 'LEONI_COMPETENCY_REF_DRAFT_V1' as const;

export const DEFAULT_GLOBAL_PERIODICITY_MONTHS: ReevaluationPeriodicityMonths = 12;

export const DEFAULT_SOON_DUE_THRESHOLD_DAYS = 30;

export const PROVISIONAL_PERIODICITY_NOTICE: LocalizedText = {
  fr: 'Hypothèses provisoires à valider par RH Learning et Qualité LEONI (périodicité globale par défaut 12 mois, priorité qualification individuelle > poste > globale, seuil « bientôt due » 30 jours, aucune règle automatique liée à la criticité).',
  en: 'Provisional assumptions pending LEONI HR Learning & Quality validation (default global periodicity 12 months, priority individual qualification > workstation > global, "due soon" threshold 30 days, no automatic criticality rule).',
  ar: 'فرضيات مؤقتة بانتظار مصادقة الموارد البشرية والجودة في ليوني (الدورية العامة الافتراضية 12 شهراً، الأولوية: التأهيل الفردي > المنصب > العام، عتبة "قريبة الاستحقاق" 30 يوماً، دون قاعدة تلقائية حسب الخطورة).'
};

export const EMPLOYEE_CSV_DEMO_NOTICE: LocalizedText = {
  fr: 'Import CSV de démonstration – aucune connexion SAP configurée',
  en: 'Demonstration CSV Import – no SAP connection configured',
  ar: 'استيراد CSV تجريبي – لا يوجد اتصال SAP مهيأ'
};

export const RECRUIT_TO_EMPLOYEE_BRIDGE_NOTICE: LocalizedText = {
  fr: 'Passerelle prototype en attente de la future synchronisation RH/SAP — action humaine explicite, sans modification du passeport historique.',
  en: 'Prototype bridge pending future HR/SAP synchronization — explicit human action, preserving the historical qualification passport untouched.',
  ar: 'جسر تجريبي بانتظار المزامنة المستقبلية مع الموارد البشرية/SAP — إجراء بشري صريح دون تعديل جواز التأهيل التاريخي.'
};

export const PHASE6_ALERTS_DEFERRED_NOTICE: LocalizedText = {
  fr: 'Échéances calculées en lecture directe pour la future Phase 6 — aucun centre d’alertes global ni envoi d’e-mail n’est actif dans cette version.',
  en: 'Due dates computed directly for future Phase 6 — no global alert center or email dispatch is active in this version.',
  ar: 'تُحسب تواريخ الاستحقاق مباشرة للمرحلة 6 المستقبلية — لا يوجد مركز تنبيهات شامل ولا إرسال بريد إلكتروني مفعل في هذه النسخة.'
};

// ============================================================================
// 1. DOMAINE EMPLOYÉ EN POSTE (DISTINCT DE RECRUE)
// ============================================================================

export interface Employee {
  /** Identifiant technique stable */
  id: string;
  /** Matricule employé (clé métier unique) */
  matricule: string;
  /** Identifiant national masqué uniquement si nécessaire (jamais de CIN complet) */
  identifiantNationalMasque?: string;
  nom: string;
  prenom: string;
  siteId: string;
  equipe: string;
  segment: string;
  ligne?: string;
  postePrincipalId: string;
  statut: EmployeeStatus;
  /** Date d'entrée entreprise au format métier YYYY-MM-DD */
  dateEntree: string;
  sourceDonnee: EmployeeDataSource;
  /** Lien optionnel vers la recrue d'origine (passerelle explicite) */
  recrueOrigineId?: string;
  /** Lien optionnel vers l'instantané de qualification recrue d'origine (lecture seule) */
  qualificationDecisionSnapshotOrigineId?: string;
  /** Date de début sur le poste principal courant au format métier YYYY-MM-DD */
  dateDebutPoste: string;
  /** Marque explicitement les données synthétiques de démonstration */
  estDonneeDemonstration?: boolean;
  createdAt: string; // ISO
  updatedAt: string; // ISO
  version: number;
}

// ============================================================================
// 2. RÉFÉRENTIEL CONTRÔLÉ DES COMPÉTENCES
// ============================================================================

export type CompetencyFamily =
  | 'TAPING'
  | 'TERMINAL_INSERTION'
  | 'ELECTRICAL_TEST'
  | 'GEOMETRIE_FINITION'
  | 'PREPARATION_SERTISSAGE'
  | 'CONDITIONNEMENT_QUALITE';

export type CompetencyDefinitionStatus = 'ACTIF' | 'ARCHIVE';

export interface CompetencyDefinition {
  id: string;
  code: string;
  famille: CompetencyFamily;
  libelle: LocalizedText;
  description: LocalizedText;
  /** Lien optionnel vers une définition d'exercice pratique existante */
  exerciseId?: string;
  practicalFamily?: PracticalExerciseFamily;
  version: string;
  statut: CompetencyDefinitionStatus;
  estReferentielDemonstration?: boolean;
  mentionValidationMetier?: LocalizedText;
  createdAt: string;
  updatedAt: string;
}

/** Exigence de compétence rattachée à un poste pour la population Employés en poste */
export interface WorkstationCompetencyRequirement {
  competencyId: string;
  /** Version de compétence/grille attendue (détecte les versions incompatibles) */
  competencyVersionRequise?: string;
  niveauMinimalRequis: CompetencyLevel;
  obligatoire: boolean;
  coValidationQualiteRequise: boolean;
}

// ============================================================================
// 3. ÉVALUATIONS DE COMPÉTENCES VERSIONNÉES (IMMUABLES UNE FOIS CLÔTURÉES)
// ============================================================================

export type EmployeeAssessmentStatus = 'BROUILLON' | 'VALIDEE' | 'REFUSEE' | 'ANNULEE';

export type EmployeeCoValidationStatus =
  | 'NON_REQUISE'
  | 'EN_ATTENTE_QUALITE'
  | 'CO_VALIDEE'
  | 'REFUSEE';

export interface EmployeeQualityCoValidation {
  statut: EmployeeCoValidationStatus;
  decideParMatricule?: string;
  decideParNom?: string;
  decideParRole?: UserRole;
  dateDecision?: string; // ISO
  commentaire?: string;
  mentionDemonstration: string;
  roleSimuleNonAuthentifie: true;
}

export interface EmployeeAssessmentModificationEvent {
  date: string; // ISO
  auteurMatricule: string;
  auteurNom: string;
  auteurRole: UserRole;
  action:
    | 'CREATION'
    | 'MISE_A_JOUR_BROUILLON'
    | 'CLOTURE'
    | 'CO_VALIDATION_QUALITE'
    | 'ANNULATION';
  details: string;
  roleSimuleNonAuthentifie: true;
}

export interface EmployeeCompetencyAssessment {
  id: string;
  employeeId: string;
  competencyId: string;
  /** Version du référentiel de compétence au moment de l'évaluation */
  competencyVersion: string;
  workstationId?: string;
  /** Échelle graduée provisoire : NON_EVALUE strictement distinct de 0 */
  niveau: EvaluationValue;
  evaluationScaleVersion: string;
  /** Lien optionnel vers une tentative d'exercice pratique structurée (jamais convertie depuis /20) */
  exerciseAttemptId?: string;
  practicalDefinitionVersion?: string;
  /** Date métier YYYY-MM-DD */
  dateEvaluation: string;
  evaluateurMatricule: string;
  evaluateurNom: string;
  evaluateurRole: UserRole;
  roleSimuleNonAuthentifie: true;
  commentaire: string;
  statut: EmployeeAssessmentStatus;
  coValidationQualiteRequise: boolean;
  coValidationQualite?: EmployeeQualityCoValidation;
  versionEvaluation: number;
  remplaceAssessmentId?: string;
  historiqueModifications: EmployeeAssessmentModificationEvent[];
  /** Date d'expiration calculée (YYYY-MM-DD) ou règle associée */
  dateExpiration?: string;
  periodiciteAppliqueeMois?: ReevaluationPeriodicityMonths;
  regleExpirationSource?: PeriodicityRuleSource | 'EXPLICITE';
  estDonneeDemonstration?: boolean;
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// 4. QUALIFICATION PAR POSTE (DISTINCTE DE COMPÉTENCE INDIVIDUELLE)
// ============================================================================

export type EmployeePosteQualificationStatus =
  | 'NON_EVALUEE'
  | 'INCOMPLETE'
  | 'EN_ATTENTE_VALIDATION'
  | 'ACTIVE'
  | 'SUSPENDUE'
  | 'EXPIREE'
  | 'RETIREE';

export interface EmployeeQualificationValidationVisa {
  id: string;
  typeVisa: 'VALIDATION_FORMATEUR' | 'CO_VALIDATION_QUALITE' | 'VALIDATION_PRODUCTION';
  roleRequis: UserRole;
  roleSimuleUtilise: UserRole;
  auteurMatricule: string;
  auteurNom: string;
  decision: 'ACCORDE' | 'REFUSE';
  dateValidation: string; // ISO
  commentaire: string;
  mentionDemonstration: string;
  roleSimuleNonAuthentifie: true;
}

export interface EmployeeQualificationDecisionEvent {
  id: string;
  dateDecision: string; // ISO
  statutPrecedent: EmployeePosteQualificationStatus;
  statutNouveau: EmployeePosteQualificationStatus;
  auteurMatricule: string;
  auteurNom: string;
  auteurRole: UserRole;
  motif: string;
  mentionDemonstration: string;
  roleSimuleNonAuthentifie: true;
}

export interface EmployeePosteQualification {
  id: string;
  employeeId: string;
  workstationId: string;
  statut: EmployeePosteQualificationStatus;
  /** Date d'obtention (YYYY-MM-DD) lorsqu'activée par décision humaine */
  dateObtention?: string;
  /** Date d'expiration (YYYY-MM-DD) calculée ou explicite */
  dateExpiration?: string;
  /** Périodicité individuelle optionnelle (prioritaire sur poste et globale) */
  periodiciteReevaluationMois?: ReevaluationPeriodicityMonths;
  /** Périodicité effectivement appliquée lors du dernier calcul/décision */
  periodiciteEffectiveMois: ReevaluationPeriodicityMonths;
  sourcePeriodicite: PeriodicityRuleSource;
  /** Prochaine échéance de réévaluation (YYYY-MM-DD) */
  prochaineEvaluationDue?: string;
  validationsRequises: Array<'VALIDATION_FORMATEUR' | 'CO_VALIDATION_QUALITE' | 'VALIDATION_PRODUCTION'>;
  validationsPresentes: EmployeeQualificationValidationVisa[];
  versionReferentiel: string;
  recrueSnapshotOrigineId?: string;
  historiqueDecisions: EmployeeQualificationDecisionEvent[];
  estDonneeDemonstration?: boolean;
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// 5. HISTORIQUE DES AFFECTATIONS
// ============================================================================

export type EmploymentAssignmentEventType =
  | 'AFFECTATION_INITIALE'
  | 'CHANGEMENT_POSTE'
  | 'CHANGEMENT_EQUIPE_SEGMENT'
  | 'CONVERSION_RECRUE'
  | 'IMPORT_CSV';

export interface EmploymentAssignmentEvent {
  id: string;
  employeeId: string;
  ancienPosteId?: string;
  nouveauPosteId: string;
  ancienSegment?: string;
  nouveauSegment: string;
  ancienneEquipe?: string;
  nouvelleEquipe: string;
  ancienneLigne?: string;
  nouvelleLigne?: string;
  typeMouvement: EmploymentAssignmentEventType;
  /** Date métier d'effet YYYY-MM-DD */
  dateEffet: string;
  auteurMatricule: string;
  auteurNom: string;
  auteurRole: UserRole;
  roleSimuleNonAuthentifie: true;
  motif: string;
  createdAt: string;
}

// ============================================================================
// 6. IMPORT CSV EMPLOYÉS (IDEMPOTENT, DÉMONSTRATION SANS CONNEXION SAP)
// ============================================================================

export interface EmployeeCsvRowError {
  ligne: number;
  matricule?: string;
  champ?: string;
  message: string;
}

export interface EmployeeCsvParsedRow {
  ligne: number;
  matricule: string;
  nom: string;
  prenom: string;
  siteId: string;
  siteCode: string;
  equipe: string;
  segment: string;
  ligneProduction?: string;
  postePrincipalId: string;
  posteCode: string;
  statut: EmployeeStatus;
  dateEntree: string;
  dateDebutPoste: string;
  periodiciteReevaluationMois?: ReevaluationPeriodicityMonths;
  rowFingerprint: string;
}

export interface EmployeeCsvPreviewResult {
  fileName: string;
  batchKey: string;
  delimiter: ';' | ',';
  headersValid: boolean;
  missingHeaders: string[];
  ignoredSensitiveColumns: string[];
  totalDataRows: number;
  validRows: EmployeeCsvParsedRow[];
  rejectedRows: EmployeeCsvRowError[];
  mentionDemonstration: string;
}

export interface EmployeeImportBatch {
  id: string;
  batchKey: string;
  fileName: string;
  dateImport: string; // ISO
  auteurMatricule: string;
  auteurNom: string;
  auteurRole: UserRole;
  totalLignes: number;
  creationsCount: number;
  misesAJourCount: number;
  ignoresIdempotentsCount: number;
  rejetsCount: number;
  rowFingerprints: string[];
  erreurs: EmployeeCsvRowError[];
  mentionDemonstration: string;
}

// ============================================================================
// 7. RÉSULTATS CALCULÉS DU MOTEUR PUR & PRÉPARATION PHASE 6 ALERTES
// ============================================================================

export type CompetencyCheckState =
  | 'CONFORME'
  | 'MANQUANTE'
  | 'NON_EVALUE'
  | 'NIVEAU_INSUFFISANT'
  | 'REFUSEE'
  | 'EXPIREE'
  | 'VERSION_INCOMPATIBLE'
  | 'CO_VALIDATION_QUALITE_MANQUANTE'
  | 'CO_VALIDATION_QUALITE_REFUSEE';

export interface EvaluatedWorkstationCompetencyItem {
  competencyId: string;
  competencyCode: string;
  competencyLabel: LocalizedText;
  obligatoire: boolean;
  niveauMinimalRequis: CompetencyLevel;
  versionRequise?: string;
  coValidationQualiteRequise: boolean;
  latestAssessment?: EmployeeCompetencyAssessment;
  niveauActuel: EvaluationValue;
  dateEvaluation?: string;
  dateExpiration?: string;
  dueStatus: DueDateStatus;
  checkState: CompetencyCheckState;
  detailFr: string;
  detailEn: string;
  detailAr: string;
}

export interface EvaluatedDueDateInfo {
  dueDate?: string;
  expirationDate?: string;
  referenceDateYmd: string;
  status: DueDateStatus;
  daysUntilDue: number | null;
  daysUntilExpiration: number | null;
  periodicityMonths: ReevaluationPeriodicityMonths;
  periodicitySource: PeriodicityRuleSource;
}

export interface EvaluatedEmployeeWorkstationQualification {
  employeeId: string;
  workstationId: string;
  workstationCode: string;
  workstationIntituleFr: string;
  storedQualification?: EmployeePosteQualification;
  storedStatus: EmployeePosteQualificationStatus;
  /** Statut calculé en combinant exigences compétences, expirations, versions, validations et décision humaine */
  effectiveStatus: EmployeePosteQualificationStatus;
  /** True uniquement si toutes les compétences requises sont conformes, non expirées, version compatible et co-validées */
  allRequiredCompetenciesCompliant: boolean;
  /** True si toutes les validations humaines requises sur la qualification sont présentes et accordées */
  allRequiredValidationsPresent: boolean;
  /** True si un décideur humain peut activer la qualification (ne bascule JAMAIS automatiquement) */
  canActivateQualification: boolean;
  competencyItems: EvaluatedWorkstationCompetencyItem[];
  missingCompetencies: EvaluatedWorkstationCompetencyItem[];
  expiredCompetencies: EvaluatedWorkstationCompetencyItem[];
  incompatibleVersionCompetencies: EvaluatedWorkstationCompetencyItem[];
  pendingCoValidations: EvaluatedWorkstationCompetencyItem[];
  insufficientCompetencies: EvaluatedWorkstationCompetencyItem[];
  missingQualificationVisas: Array<'VALIDATION_FORMATEUR' | 'CO_VALIDATION_QUALITE' | 'VALIDATION_PRODUCTION'>;
  dueInfo: EvaluatedDueDateInfo;
  blockingReasonsFr: string[];
  blockingReasonsEn: string[];
  blockingReasonsAr: string[];
}

export interface WorkstationCoverageSummary {
  workstationId: string;
  workstationCode: string;
  workstationIntituleFr: string;
  workstationIntituleAr: string;
  siteId: string;
  segment: string;
  ligne: string;
  periodicityMonths: ReevaluationPeriodicityMonths;
  periodicitySource: PeriodicityRuleSource;
  requiredCompetenciesCount: number;
  /** Effectif actif affecté à ce poste (indépendamment de la qualification) */
  effectifPresentCount: number;
  /** Effectif actif affecté ET titulaire d'une qualification ACTIVE conforme non expirée */
  effectifQualifieActifCount: number;
  /** Effectif total (y compris polyvalents d'autres postes) qualifié ACTIVE sur ce poste */
  totalEmployesQualifiesCount: number;
  qualificationsExpireesOuAReevaluerCount: number;
  employesAvecCompetencesManquantesCount: number;
  assignedEmployees: Array<{
    employee: Employee;
    evaluation: EvaluatedEmployeeWorkstationQualification;
  }>;
  otherQualifiedEmployees: Array<{
    employee: Employee;
    evaluation: EvaluatedEmployeeWorkstationQualification;
  }>;
}

/**
 * Structure normalisée exposée pour la future Phase 6 (centre d'alertes & e-mails).
 * Phase 5 calcule uniquement ces échéances sans générer ni envoyer aucune alerte.
 */
export interface Phase6DueDateCandidate {
  id: string;
  targetType: 'QUALIFICATION_POSTE' | 'COMPETENCE';
  employeeId: string;
  matricule: string;
  employeeDisplayName: string;
  siteId: string;
  equipe: string;
  segment: string;
  workstationId?: string;
  workstationCode?: string;
  competencyId?: string;
  competencyCode?: string;
  dueDate?: string;
  expirationDate?: string;
  referenceDateYmd: string;
  daysUntilDue: number | null;
  daysUntilExpiration: number | null;
  dueStatus: DueDateStatus;
  periodicityMonths: ReevaluationPeriodicityMonths;
  periodicitySource: PeriodicityRuleSource;
  soonThresholdDaysUsed: number;
}

export function getDueDateStatusLabel(status: DueDateStatus, lang: Language): string {
  switch (status) {
    case 'A_VENIR':
      return lang === 'ar' ? 'قادمة' : lang === 'en' ? 'Upcoming' : 'À venir';
    case 'BIENTOT_DUE':
      return lang === 'ar' ? 'قريبة الاستحقاق' : lang === 'en' ? 'Due soon' : 'Bientôt due';
    case 'EN_RETARD':
      return lang === 'ar' ? 'متأخرة' : lang === 'en' ? 'Overdue' : 'En retard';
    case 'EXPIREE':
      return lang === 'ar' ? 'منتهية الصلاحية' : lang === 'en' ? 'Expired' : 'Expirée';
    case 'NON_PLANIFIEE':
      return lang === 'ar' ? 'غير مخططة' : lang === 'en' ? 'Not scheduled' : 'Non planifiée';
  }
}

export function getEmployeeQualificationStatusLabel(
  status: EmployeePosteQualificationStatus,
  lang: Language
): string {
  switch (status) {
    case 'NON_EVALUEE':
      return lang === 'ar' ? 'غير مقيّمة' : lang === 'en' ? 'Not evaluated' : 'Non évaluée';
    case 'INCOMPLETE':
      return lang === 'ar' ? 'غير مكتملة' : lang === 'en' ? 'Incomplete' : 'Incomplète';
    case 'EN_ATTENTE_VALIDATION':
      return lang === 'ar'
        ? 'بانتظار المصادقة'
        : lang === 'en'
        ? 'Pending validation'
        : 'En attente de validation';
    case 'ACTIVE':
      return lang === 'ar' ? 'نشطة' : lang === 'en' ? 'Active' : 'Active';
    case 'SUSPENDUE':
      return lang === 'ar' ? 'معلقة' : lang === 'en' ? 'Suspended' : 'Suspendue';
    case 'EXPIREE':
      return lang === 'ar' ? 'منتهية الصلاحية' : lang === 'en' ? 'Expired' : 'Expirée';
    case 'RETIREE':
      return lang === 'ar' ? 'مسحوبة' : lang === 'en' ? 'Withdrawn' : 'Retirée';
  }
}

export function getEmployeeStatusLabel(status: EmployeeStatus, lang: Language): string {
  switch (status) {
    case 'ACTIF':
      return lang === 'ar' ? 'نشط' : lang === 'en' ? 'Active' : 'Actif';
    case 'INACTIF':
      return lang === 'ar' ? 'غير نشط' : lang === 'en' ? 'Inactive' : 'Inactif';
    case 'SORTI':
      return lang === 'ar' ? 'مغادر' : lang === 'en' ? 'Left' : 'Sorti';
  }
}

