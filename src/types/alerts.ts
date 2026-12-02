/**
 * LEONI QualiTrack - Phase 6 : Types du Centre d'Alertes Internes avant Échéance
 *
 * Principes directeurs stricts :
 * - Alertes internes persistées (JAMAIS recalculées uniquement en mémoire sans historique).
 * - Couvre 3 sources d'échéances :
 *   1. Nouvelles recrues qualifiées production : requalification J+90 (date fiable uniquement).
 *   2. Employés en poste : qualification par poste (3 / 6 / 12 mois).
 *   3. Employés en poste : compétences évaluées soumises à réévaluation.
 * - ZÉRO envoi d'e-mail, ZÉRO SMTP, ZÉRO connexion SAP, ZÉRO authentification réelle.
 * - Aucune information personnelle sensible inutile (jamais de CIN complet, téléphone ou date de naissance).
 */

import { Language, UserRole } from './index';
import { LocalizedText } from './practicalExercises';

export type AlertTargetType =
  | 'RECRUE_REQUALIFICATION_90J'
  | 'EMPLOYE_QUALIFICATION_POSTE'
  | 'EMPLOYE_COMPETENCE';

export type AlertPopulation = 'RECRUE' | 'EMPLOYE';

export type AlertStatus = 'ACTIVE' | 'ACKNOWLEDGED' | 'RESOLVED' | 'CANCELLED';

export type AlertSeverity = 'INFO' | 'WARNING' | 'DUE' | 'OVERDUE';

export type AlertVisibilityScope = 'SITE' | 'EQUIPE' | 'SEGMENT' | 'GLOBAL';

export type AlertRuleStatus = 'PROVISOIRE_A_VALIDER_LEONI';

export const ALERTS_DEMO_NOTICE: LocalizedText = {
  fr: 'Alertes internes de démonstration uniquement. Aucun e-mail n’est envoyé.',
  en: 'Internal demonstration alerts only. No email is sent.',
  ar: 'تنبيهات داخلية تجريبية فقط. لا يتم إرسال أي بريد إلكتروني.'
};

export const ALERT_RULES_PROVISIONAL_NOTICE: LocalizedText = {
  fr: 'Règles d’alertes provisoires (offsets J-30/J-15/J-7, seuil de retard et destinataires à valider par RH Learning et Qualité LEONI). La visibilité par rôle est simulée en démonstration.',
  en: 'Provisional alert rules (D-30/D-15/D-7 offsets, overdue threshold and recipient roles pending LEONI HR Learning & Quality validation). Role visibility is simulated in demo mode.',
  ar: 'قواعد تنبيه مؤقتة (فترات التذكير 30/15/7 يوماً وعتبة التأخر والأدوار بانتظار اعتماد إدارة التعلم والجودة LEONI). الرؤية حسب الدور هي محاكاة تجريبية فقط.'
};

export const ALERT_ROLE_VISIBILITY_SIMULATION_NOTICE: LocalizedText = {
  fr: 'Visibilité par rôle simulée (démonstration uniquement — aucune restriction de sécurité serveur réelle).',
  en: 'Simulated role visibility (demonstration only — no real server-side security enforcement).',
  ar: 'رؤية محاكاة حسب الدور (للعرض التجريبي فقط — لا توجد حماية خادم فعلية).'
};

export const ALERT_ACKNOWLEDGMENT_NOTICE: LocalizedText = {
  fr: 'L’acquittement indique uniquement une prise en charge : il ne vaut jamais réalisation de la réévaluation et n’arrête pas l’évolution de la sévérité.',
  en: 'Acknowledgment only records awareness/ownership: it never means reevaluation is completed and does not stop severity escalation.',
  ar: 'تأكيد الاطلاع يعني التكفل بالمتابعة فقط: لا يعني أبداً إنجاز إعادة التقييم ولا يوقف تطور درجة الخطورة.'
};

export const DEFAULT_ALERT_OFFSETS_DAYS: readonly number[] = [30, 15, 7];
export const DEFAULT_OVERDUE_THRESHOLD_DAYS = 1;

// ============================================================================
// 1. RÈGLE D'ALERTE CONFIGURABLE (VERSIONNÉE, PROVISOIRE)
// ============================================================================

export interface AlertRule {
  id: string;
  code: string;
  cible: AlertTargetType;
  libelle: LocalizedText;
  description: LocalizedText;
  active: boolean;
  /** Jours avant échéance déclenchant une alerte (ex: [30, 15, 7], entiers positifs triés décroissants) */
  offsetsDays: number[];
  /** Nombre de jours après l'échéance à partir duquel la sévérité passe en OVERDUE (défaut: 1 = lendemain de l'échéance) */
  seuilRetardJours: number;
  rolesDestinataires: UserRole[];
  perimetreVisibilite: AlertVisibilityScope;
  version: number;
  statut: AlertRuleStatus;
  mentionValidationMetier: LocalizedText;
  createdAt: string; // ISO
  updatedAt: string; // ISO
  updatedByMatricule?: string;
  updatedByNom?: string;
  updatedByRole?: UserRole;
}

// ============================================================================
// 2. HISTORIQUE APPEND-ONLY DES ÉVÉNEMENTS D'ALERTE
// ============================================================================

export type AlertEventType =
  | 'CREATED'
  | 'UPDATED'
  | 'SEVERITY_CHANGED'
  | 'ACKNOWLEDGED'
  | 'REOPENED'
  | 'RESOLVED_MANUAL'
  | 'RESOLVED_AUTO'
  | 'CANCELLED_MANUAL'
  | 'CANCELLED_RULE_DISABLED'
  | 'CANCELLED_DUE_DATE_CHANGED'
  | 'CANCELLED_OUT_OF_SCOPE'
  | 'CANCELLED_OFFSET_REMOVED';

export interface AlertEventRecord {
  id: string;
  eventType: AlertEventType;
  occurredAt: string; // ISO
  referenceDateYmd?: string;
  actorMatricule: string;
  actorNom: string;
  actorRole: UserRole | 'SYSTEME_MOTEUR';
  roleSimuleNonAuthentifie: true;
  previousStatus?: AlertStatus;
  newStatus?: AlertStatus;
  previousSeverity?: AlertSeverity;
  newSeverity?: AlertSeverity;
  reason?: string;
  comment?: string;
}

// ============================================================================
// 3. ALERTE PERSISTÉE (CompetencyAlert)
// ============================================================================

export interface CompetencyAlert {
  /** Identifiant stable déterministe dérivé de la clé fonctionnelle */
  id: string;
  /** Clé fonctionnelle déterministe : targetType | targetId | dueDate | offsetDays | cycleVersion */
  functionalKey: string;
  ruleId: string;
  ruleCode: string;
  ruleVersion: number;
  targetType: AlertTargetType;
  /** Identifiant de l'objet métier source (qualificationId, employeeId::competencyId, ou recruitId) */
  targetId: string;
  population: AlertPopulation;
  recrueId?: string;
  employeeId?: string;
  /** Identité strictement minimale (Nom Prénom uniquement — JAMAIS CIN complet ni téléphone) */
  personDisplayName: string;
  personMatricule?: string;
  siteId: string;
  equipe?: string;
  segment?: string;
  workstationId?: string;
  workstationCode?: string;
  workstationLabel?: string;
  competencyId?: string;
  competencyCode?: string;
  competencyLabel?: string;
  qualificationId?: string;
  assessmentId?: string;
  requalification90JId?: string;
  /** Version pertinente du cycle (version évaluation, version décision/qualification) */
  cycleVersion: string;
  /** Empreinte des données métier planifiées (exclut commentaires, libellés libres ou filtres) */
  sourceFingerprint: string;
  /** Date d'échéance métier YYYY-MM-DD (sans décalage UTC) */
  dueDate: string;
  /** Date d'expiration métier YYYY-MM-DD éventuelle */
  expirationDate?: string;
  /** Jalon configuré en jours avant échéance (ex: 30, 15, 7) */
  offsetDays: number;
  /** Date métier planifiée de déclenchement (dueDate - offsetDays) YYYY-MM-DD */
  scheduledNotificationDate: string;
  /** Date/heure technique de première détection (ISO) */
  detectedAt: string;
  /** Dernière date métier d'évaluation YYYY-MM-DD */
  lastEvaluatedReferenceDateYmd: string;
  /** Écart en jours calendaires (dueDate - referenceDateYmd) ; négatif = jours de retard */
  daysUntilDue: number;
  status: AlertStatus;
  severity: AlertSeverity;
  assignedRoles: UserRole[];
  visibilityScope: AlertVisibilityScope;

  // Acquittement (prise en charge — ne vaut jamais résolution)
  acknowledgedByMatricule?: string;
  acknowledgedByNom?: string;
  acknowledgedByRole?: UserRole;
  acknowledgedAt?: string;
  acknowledgedComment?: string;

  // Résolution (manuelle motivée ou automatique sur nouvelle évaluation/qualification valide)
  resolvedByMatricule?: string;
  resolvedByNom?: string;
  resolvedByRole?: UserRole | 'SYSTEME_MOTEUR';
  resolvedAt?: string;
  resolvedComment?: string;
  resolutionReason?: string;

  // Annulation (motif obligatoire)
  cancelledByMatricule?: string;
  cancelledByNom?: string;
  cancelledByRole?: UserRole | 'SYSTEME_MOTEUR';
  cancelledAt?: string;
  cancelledReason?: string;

  /** Historique append-only immuable de tous les événements sur cette alerte */
  history: AlertEventRecord[];
  mentionDemonstration: string;
  updatedAt: string;
}

// ============================================================================
// 4. CANDIDAT NORMALISÉ, ANOMALIES DE DATES & PLAN DE SYNCHRONISATION PUR
// ============================================================================

export type AlertDataAnomalyCode =
  | 'RECRUIT_MISSING_RELIABLE_QUALIFICATION_DATE'
  | 'RECRUIT_HISTORICAL_QUALIFICATION_UNRELIABLE_DATE'
  | 'RECRUIT_INVALID_DUE_DATE'
  | 'EMPLOYEE_QUALIFICATION_UNPLANNED'
  | 'EMPLOYEE_COMPETENCE_UNPLANNED';

export interface AlertDataAnomaly {
  id: string;
  code: AlertDataAnomalyCode;
  targetType: AlertTargetType;
  population: AlertPopulation;
  entityId: string;
  recrueId?: string;
  employeeId?: string;
  personDisplayName: string;
  personMatricule?: string;
  siteId: string;
  equipe?: string;
  segment?: string;
  workstationId?: string;
  workstationCode?: string;
  competencyId?: string;
  competencyCode?: string;
  messageFr: string;
  messageEn: string;
  messageAr: string;
}

export interface NormalizedAlertCandidate {
  targetType: AlertTargetType;
  targetId: string;
  population: AlertPopulation;
  recrueId?: string;
  employeeId?: string;
  personDisplayName: string;
  personMatricule?: string;
  siteId: string;
  equipe?: string;
  segment?: string;
  workstationId?: string;
  workstationCode?: string;
  workstationLabel?: string;
  competencyId?: string;
  competencyCode?: string;
  competencyLabel?: string;
  qualificationId?: string;
  assessmentId?: string;
  requalification90JId?: string;
  cycleVersion: string;
  /** Date métier YYYY-MM-DD, undefined si NON_PLANIFIEE */
  dueDate?: string;
  expirationDate?: string;
  /** True si l'échéance a été satisfaite par une nouvelle évaluation/qualification valide */
  isSatisfied: boolean;
  satisfiedReason?: string;
  /** False si la cible est sortie du périmètre (employé sorti/inactif, recrue archivée, qualif retirée/suspendue) */
  inScope: boolean;
  outOfScopeReason?: string;
}

export interface AlertSyncPlan {
  referenceDateYmd: string;
  technicalTimestampIso: string;
  toCreate: CompetencyAlert[];
  toUpdate: CompetencyAlert[];
  toAutoResolve: CompetencyAlert[];
  toAutoCancel: CompetencyAlert[];
  unchangedIds: string[];
  anomalies: AlertDataAnomaly[];
  nextAlerts: CompetencyAlert[];
}

export interface AlertSyncExecutionResult {
  referenceDateYmd: string;
  technicalTimestampIso: string;
  createdCount: number;
  updatedCount: number;
  autoResolvedCount: number;
  autoCancelledCount: number;
  unchangedCount: number;
  anomaliesCount: number;
  totalAlertsCount: number;
  anomalies: AlertDataAnomaly[];
}

export interface AlertFilterCriteria {
  siteId?: string;
  population?: 'ALL' | AlertPopulation;
  equipe?: string;
  segment?: string;
  workstationId?: string;
  targetType?: 'ALL' | AlertTargetType;
  severity?: 'ALL' | AlertSeverity;
  status?: 'ALL' | 'OPEN' | AlertStatus;
  recipientRole?: 'ALL' | UserRole;
  period?: 'ALL' | 'OVERDUE' | 'TODAY' | 'NEXT_7_DAYS' | 'NEXT_15_DAYS' | 'NEXT_30_DAYS';
  search?: string;
  /** Simulation de visibilité par rôle (démonstration uniquement) */
  restrictToSimulatedRole?: UserRole;
}

export interface AlertsKpiSummary {
  totalActive: number;
  soonDue: number;
  dueToday: number;
  overdue: number;
  acknowledgedUnresolved: number;
  anomaliesCount: number;
  resolvedCount: number;
  cancelledCount: number;
}

// ============================================================================
// 5. LIBELLÉS MULTILINGUES (FR / EN / AR)
// ============================================================================

export function getAlertTargetTypeLabel(targetType: AlertTargetType, lang: Language): string {
  switch (targetType) {
    case 'RECRUE_REQUALIFICATION_90J':
      return lang === 'ar'
        ? 'إعادة تأهيل 90 يوماً (مجند)'
        : lang === 'en'
        ? '90-Day Requalification (Recruit)'
        : 'Requalification 90 jours (Recrue)';
    case 'EMPLOYE_QUALIFICATION_POSTE':
      return lang === 'ar'
        ? 'تأهيل المنصب (موظف)'
        : lang === 'en'
        ? 'Workstation Qualification (Employee)'
        : 'Qualification poste (Employé)';
    case 'EMPLOYE_COMPETENCE':
      return lang === 'ar'
        ? 'إعادة تقييم الكفاءة (موظف)'
        : lang === 'en'
        ? 'Competency Reevaluation (Employee)'
        : 'Réévaluation compétence (Employé)';
  }
}

export function getAlertStatusLabel(status: AlertStatus, lang: Language): string {
  switch (status) {
    case 'ACTIVE':
      return lang === 'ar' ? 'نشط' : lang === 'en' ? 'Active' : 'Active';
    case 'ACKNOWLEDGED':
      return lang === 'ar' ? 'تم الاطلاع' : lang === 'en' ? 'Acknowledged' : 'Acquittée';
    case 'RESOLVED':
      return lang === 'ar' ? 'تمت المعالجة' : lang === 'en' ? 'Resolved' : 'Résolue';
    case 'CANCELLED':
      return lang === 'ar' ? 'ملغاة' : lang === 'en' ? 'Cancelled' : 'Annulée';
  }
}

export function getAlertSeverityLabel(severity: AlertSeverity, lang: Language): string {
  switch (severity) {
    case 'INFO':
      return lang === 'ar' ? 'تذكير (معلومة)' : lang === 'en' ? 'Info (Upcoming)' : 'Information (À venir)';
    case 'WARNING':
      return lang === 'ar' ? 'قريب الاستحقاق' : lang === 'en' ? 'Warning (Soon due)' : 'Bientôt due';
    case 'DUE':
      return lang === 'ar' ? 'مستحق اليوم' : lang === 'en' ? 'Due today' : 'Due aujourd’hui';
    case 'OVERDUE':
      return lang === 'ar' ? 'متأخر' : lang === 'en' ? 'Overdue' : 'En retard';
  }
}
