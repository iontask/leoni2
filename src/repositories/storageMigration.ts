/**
 * LEONI QualiTrack - Gestion versionnée du stockage local (v1 -> ... -> v9 -> v10) & validation des snapshots
 *
 * Phase 0 (v1 -> v2) : isolation par collection, sauvegardes préalables, gestion QuotaExceededError.
 * Phase 1 (v2 -> v3) : migration contrôlée Carré Magique vers l'échelle 0/25/50/75/100 % + NON_EVALUE.
 * Phase 2A (v3 -> v4) : ajout `practicalExerciseDefinitions`, `practicalExerciseAttempts`.
 * Phase 2B (v4 -> v5) : ajout `assignmentRecommendationSnapshots` et exigences pratiques par poste.
 * Phase 3A (v5 -> v6) : ajout `roleValidations`, `qualificationDecisionSnapshots`, `validationRightsHistory`.
 * Phase 4 (v6 -> v7) : supports pédagogiques réels versionnés + stockage binaire hors localStorage (IndexedDB).
 * Phase 5 (v7 -> v8) : ajout des 6 collections Employés en poste (32 collections).
 * Phase 6 (v8 -> v9) : ajout `alertRules`, `competencyAlerts` (34 collections).
 * Phase 7 (v9 -> v10) :
 * - Ajout de la 35e collection persistée : `sapCsvBatches` (traçabilité locale des lots export/import CSV SAP).
 * - Sauvegarde brute préalable des clés v9 (`leoni_qualitrack_migration_backup_v9`).
 * - Aucune modification des recrues ni des matricules existants lors de la migration.
 * - Compatibilité ascendante de restauration pour les snapshots v1.8 à v10 (avec avertissement si `sapCsvBatches` absent).
 */

import {
  DatabaseSnapshot,
  Question,
  Recruit,
  RecruitDocument,
  StorageSchemaMeta,
  StorageWarning,
  StorageWarningCode,
  TrainingContent,
  TrainingContentVersionSnapshot,
  ValidationRightsMatrix,
  Workstation,
  WORKSTATION_REQUIREMENTS_DEMO_NOTICE
} from '../types';
import {
  CarreMagiqueCriterion,
  CarreMagiqueSheet,
  DecisionValidationType,
  HistoricalCarreMagiqueSnapshot
} from '../types/carreMagique';
import {
  EVALUATION_SCALE_VERSION,
  EvaluationValue,
  deriveComplianceStatusFromEvaluationValue,
  isEvaluationValue,
  mapLegacyStatusToEvaluationValue
} from '../types/evaluationScale';
import { QualificationDecisionRecord } from '../types/qualification';
import {
  buildHistoricalQualificationMetadata,
  normalizeValidationRightsMatrix
} from '../engine/qualificationEligibilityEngine';
import {
  INITIAL_TRAINING_CONTENTS,
  getDefaultDemoWorkstationRequirements
} from './mockData';
import {
  getDefaultDemoWorkstationCompetencyRequirements,
  getDefaultDemoWorkstationPeriodicity
} from './employeeDemoData';

export const STORAGE_SCHEMA_VERSION = 10;
export const STORAGE_SCHEMA_META_KEY = 'leoni_qualitrack_schema_meta_v10';
export const STORAGE_MIGRATION_BACKUP_KEY = 'leoni_qualitrack_migration_backup_v1';
export const STORAGE_MIGRATION_BACKUP_V2_KEY = 'leoni_qualitrack_migration_backup_v2';
export const STORAGE_MIGRATION_BACKUP_V3_KEY = 'leoni_qualitrack_migration_backup_v3';
export const STORAGE_MIGRATION_BACKUP_V4_KEY = 'leoni_qualitrack_migration_backup_v4';
export const STORAGE_MIGRATION_BACKUP_V5_KEY = 'leoni_qualitrack_migration_backup_v5';
export const STORAGE_MIGRATION_BACKUP_V6_KEY = 'leoni_qualitrack_migration_backup_v6';
export const STORAGE_MIGRATION_BACKUP_V7_KEY = 'leoni_qualitrack_migration_backup_v7';
export const STORAGE_MIGRATION_BACKUP_V8_KEY = 'leoni_qualitrack_migration_backup_v8';
export const STORAGE_MIGRATION_BACKUP_V9_KEY = 'leoni_qualitrack_migration_backup_v9';

export type CollectionKind = 'array' | 'record';

export type PersistedCollectionName =
  | 'recruits'
  | 'auditLogs'
  | 'parameters'
  | 'groups'
  | 'documentRequirements'
  | 'attendanceRecords'
  | 'trainingContents'
  | 'questions'
  | 'schoolTests'
  | 'testAttempts'
  | 'workstations'
  | 'productionNeeds'
  | 'rejections'
  | 'gestureReports'
  | 'carreMagiqueSheets'
  | 'qualifDecisions'
  | 'requalifications90J'
  | 'validationRights'
  | 'departures'
  | 'surveys'
  | 'practicalExerciseDefinitions'
  | 'practicalExerciseAttempts'
  | 'assignmentRecommendationSnapshots'
  | 'roleValidations'
  | 'qualificationDecisionSnapshots'
  | 'validationRightsHistory'
  | 'employees'
  | 'competencyDefinitions'
  | 'employeeCompetencyAssessments'
  | 'employeePosteQualifications'
  | 'employmentAssignments'
  | 'employeeImportBatches'
  | 'alertRules'
  | 'competencyAlerts'
  | 'sapCsvBatches';

export interface CollectionStorageDescriptor {
  name: PersistedCollectionName;
  v1Key?: string;
  v2Key?: string;
  v3Key?: string;
  v4Key?: string;
  v5Key?: string;
  v6Key?: string;
  v7Key?: string;
  v8Key?: string;
  v9Key?: string;
  v10Key: string;
  kind: CollectionKind;
}

export const PERSISTED_COLLECTIONS: readonly CollectionStorageDescriptor[] = [
  { name: 'recruits', v1Key: 'leoni_qualitrack_recruits_v1', v2Key: 'leoni_qualitrack_recruits_v2', v3Key: 'leoni_qualitrack_recruits_v3', v4Key: 'leoni_qualitrack_recruits_v4', v5Key: 'leoni_qualitrack_recruits_v5', v6Key: 'leoni_qualitrack_recruits_v6', v7Key: 'leoni_qualitrack_recruits_v7', v8Key: 'leoni_qualitrack_recruits_v8', v9Key: 'leoni_qualitrack_recruits_v9', v10Key: 'leoni_qualitrack_recruits_v10', kind: 'array' },
  { name: 'auditLogs', v1Key: 'leoni_qualitrack_audit_v1', v2Key: 'leoni_qualitrack_audit_v2', v3Key: 'leoni_qualitrack_audit_v3', v4Key: 'leoni_qualitrack_audit_v4', v5Key: 'leoni_qualitrack_audit_v5', v6Key: 'leoni_qualitrack_audit_v6', v7Key: 'leoni_qualitrack_audit_v7', v8Key: 'leoni_qualitrack_audit_v8', v9Key: 'leoni_qualitrack_audit_v9', v10Key: 'leoni_qualitrack_audit_v10', kind: 'array' },
  { name: 'parameters', v1Key: 'leoni_qualitrack_params_v1', v2Key: 'leoni_qualitrack_params_v2', v3Key: 'leoni_qualitrack_params_v3', v4Key: 'leoni_qualitrack_params_v4', v5Key: 'leoni_qualitrack_params_v5', v6Key: 'leoni_qualitrack_params_v6', v7Key: 'leoni_qualitrack_params_v7', v8Key: 'leoni_qualitrack_params_v8', v9Key: 'leoni_qualitrack_params_v9', v10Key: 'leoni_qualitrack_params_v10', kind: 'array' },
  { name: 'groups', v1Key: 'leoni_qualitrack_groups_v1', v2Key: 'leoni_qualitrack_groups_v2', v3Key: 'leoni_qualitrack_groups_v3', v4Key: 'leoni_qualitrack_groups_v4', v5Key: 'leoni_qualitrack_groups_v5', v6Key: 'leoni_qualitrack_groups_v6', v7Key: 'leoni_qualitrack_groups_v7', v8Key: 'leoni_qualitrack_groups_v8', v9Key: 'leoni_qualitrack_groups_v9', v10Key: 'leoni_qualitrack_groups_v10', kind: 'array' },
  { name: 'documentRequirements', v1Key: 'leoni_qualitrack_doc_reqs_v1', v2Key: 'leoni_qualitrack_doc_reqs_v2', v3Key: 'leoni_qualitrack_doc_reqs_v3', v4Key: 'leoni_qualitrack_doc_reqs_v4', v5Key: 'leoni_qualitrack_doc_reqs_v5', v6Key: 'leoni_qualitrack_doc_reqs_v6', v7Key: 'leoni_qualitrack_doc_reqs_v7', v8Key: 'leoni_qualitrack_doc_reqs_v8', v9Key: 'leoni_qualitrack_doc_reqs_v9', v10Key: 'leoni_qualitrack_doc_reqs_v10', kind: 'array' },
  { name: 'attendanceRecords', v1Key: 'leoni_qualitrack_attendance_v1', v2Key: 'leoni_qualitrack_attendance_v2', v3Key: 'leoni_qualitrack_attendance_v3', v4Key: 'leoni_qualitrack_attendance_v4', v5Key: 'leoni_qualitrack_attendance_v5', v6Key: 'leoni_qualitrack_attendance_v6', v7Key: 'leoni_qualitrack_attendance_v7', v8Key: 'leoni_qualitrack_attendance_v8', v9Key: 'leoni_qualitrack_attendance_v9', v10Key: 'leoni_qualitrack_attendance_v10', kind: 'array' },
  { name: 'trainingContents', v1Key: 'leoni_qualitrack_contents_v1', v2Key: 'leoni_qualitrack_contents_v2', v3Key: 'leoni_qualitrack_contents_v3', v4Key: 'leoni_qualitrack_contents_v4', v5Key: 'leoni_qualitrack_contents_v5', v6Key: 'leoni_qualitrack_contents_v6', v7Key: 'leoni_qualitrack_contents_v7', v8Key: 'leoni_qualitrack_contents_v8', v9Key: 'leoni_qualitrack_contents_v9', v10Key: 'leoni_qualitrack_contents_v10', kind: 'array' },
  { name: 'questions', v1Key: 'leoni_qualitrack_questions_v1', v2Key: 'leoni_qualitrack_questions_v2', v3Key: 'leoni_qualitrack_questions_v3', v4Key: 'leoni_qualitrack_questions_v4', v5Key: 'leoni_qualitrack_questions_v5', v6Key: 'leoni_qualitrack_questions_v6', v7Key: 'leoni_qualitrack_questions_v7', v8Key: 'leoni_qualitrack_questions_v8', v9Key: 'leoni_qualitrack_questions_v9', v10Key: 'leoni_qualitrack_questions_v10', kind: 'array' },
  { name: 'schoolTests', v1Key: 'leoni_qualitrack_tests_v1', v2Key: 'leoni_qualitrack_tests_v2', v3Key: 'leoni_qualitrack_tests_v3', v4Key: 'leoni_qualitrack_tests_v4', v5Key: 'leoni_qualitrack_tests_v5', v6Key: 'leoni_qualitrack_tests_v6', v7Key: 'leoni_qualitrack_tests_v7', v8Key: 'leoni_qualitrack_tests_v8', v9Key: 'leoni_qualitrack_tests_v9', v10Key: 'leoni_qualitrack_tests_v10', kind: 'array' },
  { name: 'testAttempts', v1Key: 'leoni_qualitrack_attempts_v1', v2Key: 'leoni_qualitrack_attempts_v2', v3Key: 'leoni_qualitrack_attempts_v3', v4Key: 'leoni_qualitrack_attempts_v4', v5Key: 'leoni_qualitrack_attempts_v5', v6Key: 'leoni_qualitrack_attempts_v6', v7Key: 'leoni_qualitrack_attempts_v7', v8Key: 'leoni_qualitrack_attempts_v8', v9Key: 'leoni_qualitrack_attempts_v9', v10Key: 'leoni_qualitrack_attempts_v10', kind: 'array' },
  { name: 'workstations', v1Key: 'leoni_qualitrack_workstations_v1', v2Key: 'leoni_qualitrack_workstations_v2', v3Key: 'leoni_qualitrack_workstations_v3', v4Key: 'leoni_qualitrack_workstations_v4', v5Key: 'leoni_qualitrack_workstations_v5', v6Key: 'leoni_qualitrack_workstations_v6', v7Key: 'leoni_qualitrack_workstations_v7', v8Key: 'leoni_qualitrack_workstations_v8', v9Key: 'leoni_qualitrack_workstations_v9', v10Key: 'leoni_qualitrack_workstations_v10', kind: 'array' },
  { name: 'productionNeeds', v1Key: 'leoni_qualitrack_prod_needs_v1', v2Key: 'leoni_qualitrack_prod_needs_v2', v3Key: 'leoni_qualitrack_prod_needs_v3', v4Key: 'leoni_qualitrack_prod_needs_v4', v5Key: 'leoni_qualitrack_prod_needs_v5', v6Key: 'leoni_qualitrack_prod_needs_v6', v7Key: 'leoni_qualitrack_prod_needs_v7', v8Key: 'leoni_qualitrack_prod_needs_v8', v9Key: 'leoni_qualitrack_prod_needs_v9', v10Key: 'leoni_qualitrack_prod_needs_v10', kind: 'array' },
  { name: 'rejections', v1Key: 'leoni_qualitrack_rejections_v1', v2Key: 'leoni_qualitrack_rejections_v2', v3Key: 'leoni_qualitrack_rejections_v3', v4Key: 'leoni_qualitrack_rejections_v4', v5Key: 'leoni_qualitrack_rejections_v5', v6Key: 'leoni_qualitrack_rejections_v6', v7Key: 'leoni_qualitrack_rejections_v7', v8Key: 'leoni_qualitrack_rejections_v8', v9Key: 'leoni_qualitrack_rejections_v9', v10Key: 'leoni_qualitrack_rejections_v10', kind: 'array' },
  { name: 'gestureReports', v1Key: 'leoni_qualitrack_gesture_reports_v1', v2Key: 'leoni_qualitrack_gesture_reports_v2', v3Key: 'leoni_qualitrack_gesture_reports_v3', v4Key: 'leoni_qualitrack_gesture_reports_v4', v5Key: 'leoni_qualitrack_gesture_reports_v5', v6Key: 'leoni_qualitrack_gesture_reports_v6', v7Key: 'leoni_qualitrack_gesture_reports_v7', v8Key: 'leoni_qualitrack_gesture_reports_v8', v9Key: 'leoni_qualitrack_gesture_reports_v9', v10Key: 'leoni_qualitrack_gesture_reports_v10', kind: 'array' },
  { name: 'carreMagiqueSheets', v1Key: 'leoni_qualitrack_carre_magique_v1', v2Key: 'leoni_qualitrack_carre_magique_v2', v3Key: 'leoni_qualitrack_carre_magique_v3', v4Key: 'leoni_qualitrack_carre_magique_v4', v5Key: 'leoni_qualitrack_carre_magique_v5', v6Key: 'leoni_qualitrack_carre_magique_v6', v7Key: 'leoni_qualitrack_carre_magique_v7', v8Key: 'leoni_qualitrack_carre_magique_v8', v9Key: 'leoni_qualitrack_carre_magique_v9', v10Key: 'leoni_qualitrack_carre_magique_v10', kind: 'record' },
  { name: 'qualifDecisions', v1Key: 'leoni_qualitrack_qualif_decisions_v1', v2Key: 'leoni_qualitrack_qualif_decisions_v2', v3Key: 'leoni_qualitrack_qualif_decisions_v3', v4Key: 'leoni_qualitrack_qualif_decisions_v4', v5Key: 'leoni_qualitrack_qualif_decisions_v5', v6Key: 'leoni_qualitrack_qualif_decisions_v6', v7Key: 'leoni_qualitrack_qualif_decisions_v7', v8Key: 'leoni_qualitrack_qualif_decisions_v8', v9Key: 'leoni_qualitrack_qualif_decisions_v9', v10Key: 'leoni_qualitrack_qualif_decisions_v10', kind: 'record' },
  { name: 'requalifications90J', v1Key: 'leoni_qualitrack_requalif_90j_v1', v2Key: 'leoni_qualitrack_requalif_90j_v2', v3Key: 'leoni_qualitrack_requalif_90j_v3', v4Key: 'leoni_qualitrack_requalif_90j_v4', v5Key: 'leoni_qualitrack_requalif_90j_v5', v6Key: 'leoni_qualitrack_requalif_90j_v6', v7Key: 'leoni_qualitrack_requalif_90j_v7', v8Key: 'leoni_qualitrack_requalif_90j_v8', v9Key: 'leoni_qualitrack_requalif_90j_v9', v10Key: 'leoni_qualitrack_requalif_90j_v10', kind: 'record' },
  { name: 'validationRights', v1Key: 'leoni_qualitrack_validation_rights_v1', v2Key: 'leoni_qualitrack_validation_rights_v2', v3Key: 'leoni_qualitrack_validation_rights_v3', v4Key: 'leoni_qualitrack_validation_rights_v4', v5Key: 'leoni_qualitrack_validation_rights_v5', v6Key: 'leoni_qualitrack_validation_rights_v6', v7Key: 'leoni_qualitrack_validation_rights_v7', v8Key: 'leoni_qualitrack_validation_rights_v8', v9Key: 'leoni_qualitrack_validation_rights_v9', v10Key: 'leoni_qualitrack_validation_rights_v10', kind: 'record' },
  { name: 'departures', v1Key: 'leoni_qualitrack_departures_v1', v2Key: 'leoni_qualitrack_departures_v2', v3Key: 'leoni_qualitrack_departures_v3', v4Key: 'leoni_qualitrack_departures_v4', v5Key: 'leoni_qualitrack_departures_v5', v6Key: 'leoni_qualitrack_departures_v6', v7Key: 'leoni_qualitrack_departures_v7', v8Key: 'leoni_qualitrack_departures_v8', v9Key: 'leoni_qualitrack_departures_v9', v10Key: 'leoni_qualitrack_departures_v10', kind: 'array' },
  { name: 'surveys', v1Key: 'leoni_qualitrack_surveys_v1', v2Key: 'leoni_qualitrack_surveys_v2', v3Key: 'leoni_qualitrack_surveys_v3', v4Key: 'leoni_qualitrack_surveys_v4', v5Key: 'leoni_qualitrack_surveys_v5', v6Key: 'leoni_qualitrack_surveys_v6', v7Key: 'leoni_qualitrack_surveys_v7', v8Key: 'leoni_qualitrack_surveys_v8', v9Key: 'leoni_qualitrack_surveys_v9', v10Key: 'leoni_qualitrack_surveys_v10', kind: 'array' },
  { name: 'practicalExerciseDefinitions', v4Key: 'leoni_qualitrack_practical_defs_v4', v5Key: 'leoni_qualitrack_practical_defs_v5', v6Key: 'leoni_qualitrack_practical_defs_v6', v7Key: 'leoni_qualitrack_practical_defs_v7', v8Key: 'leoni_qualitrack_practical_defs_v8', v9Key: 'leoni_qualitrack_practical_defs_v9', v10Key: 'leoni_qualitrack_practical_defs_v10', kind: 'array' },
  { name: 'practicalExerciseAttempts', v4Key: 'leoni_qualitrack_practical_attempts_v4', v5Key: 'leoni_qualitrack_practical_attempts_v5', v6Key: 'leoni_qualitrack_practical_attempts_v6', v7Key: 'leoni_qualitrack_practical_attempts_v7', v8Key: 'leoni_qualitrack_practical_attempts_v8', v9Key: 'leoni_qualitrack_practical_attempts_v9', v10Key: 'leoni_qualitrack_practical_attempts_v10', kind: 'array' },
  { name: 'assignmentRecommendationSnapshots', v5Key: 'leoni_qualitrack_assignment_rec_snapshots_v5', v6Key: 'leoni_qualitrack_assignment_rec_snapshots_v6', v7Key: 'leoni_qualitrack_assignment_rec_snapshots_v7', v8Key: 'leoni_qualitrack_assignment_rec_snapshots_v8', v9Key: 'leoni_qualitrack_assignment_rec_snapshots_v9', v10Key: 'leoni_qualitrack_assignment_rec_snapshots_v10', kind: 'array' },
  { name: 'roleValidations', v6Key: 'leoni_qualitrack_role_validations_v6', v7Key: 'leoni_qualitrack_role_validations_v7', v8Key: 'leoni_qualitrack_role_validations_v8', v9Key: 'leoni_qualitrack_role_validations_v9', v10Key: 'leoni_qualitrack_role_validations_v10', kind: 'array' },
  { name: 'qualificationDecisionSnapshots', v6Key: 'leoni_qualitrack_qualif_snapshots_v6', v7Key: 'leoni_qualitrack_qualif_snapshots_v7', v8Key: 'leoni_qualitrack_qualif_snapshots_v8', v9Key: 'leoni_qualitrack_qualif_snapshots_v9', v10Key: 'leoni_qualitrack_qualif_snapshots_v10', kind: 'array' },
  { name: 'validationRightsHistory', v6Key: 'leoni_qualitrack_validation_rights_hist_v6', v7Key: 'leoni_qualitrack_validation_rights_hist_v7', v8Key: 'leoni_qualitrack_validation_rights_hist_v8', v9Key: 'leoni_qualitrack_validation_rights_hist_v9', v10Key: 'leoni_qualitrack_validation_rights_hist_v10', kind: 'array' },
  { name: 'employees', v8Key: 'leoni_qualitrack_employees_v8', v9Key: 'leoni_qualitrack_employees_v9', v10Key: 'leoni_qualitrack_employees_v10', kind: 'array' },
  { name: 'competencyDefinitions', v8Key: 'leoni_qualitrack_competency_defs_v8', v9Key: 'leoni_qualitrack_competency_defs_v9', v10Key: 'leoni_qualitrack_competency_defs_v10', kind: 'array' },
  { name: 'employeeCompetencyAssessments', v8Key: 'leoni_qualitrack_employee_comp_assessments_v8', v9Key: 'leoni_qualitrack_employee_comp_assessments_v9', v10Key: 'leoni_qualitrack_employee_comp_assessments_v10', kind: 'array' },
  { name: 'employeePosteQualifications', v8Key: 'leoni_qualitrack_employee_poste_qualifs_v8', v9Key: 'leoni_qualitrack_employee_poste_qualifs_v9', v10Key: 'leoni_qualitrack_employee_poste_qualifs_v10', kind: 'array' },
  { name: 'employmentAssignments', v8Key: 'leoni_qualitrack_employment_assignments_v8', v9Key: 'leoni_qualitrack_employment_assignments_v9', v10Key: 'leoni_qualitrack_employment_assignments_v10', kind: 'array' },
  { name: 'employeeImportBatches', v8Key: 'leoni_qualitrack_employee_import_batches_v8', v9Key: 'leoni_qualitrack_employee_import_batches_v9', v10Key: 'leoni_qualitrack_employee_import_batches_v10', kind: 'array' },
  { name: 'alertRules', v9Key: 'leoni_qualitrack_alert_rules_v9', v10Key: 'leoni_qualitrack_alert_rules_v10', kind: 'array' },
  { name: 'competencyAlerts', v9Key: 'leoni_qualitrack_competency_alerts_v9', v10Key: 'leoni_qualitrack_competency_alerts_v10', kind: 'array' },
  { name: 'sapCsvBatches', v10Key: 'leoni_qualitrack_sap_csv_batches_v10', kind: 'array' }
] as const;

export const COLLECTION_BY_NAME: Record<PersistedCollectionName, CollectionStorageDescriptor> =
  PERSISTED_COLLECTIONS.reduce((acc, item) => {
    acc[item.name] = item;
    return acc;
  }, {} as Record<PersistedCollectionName, CollectionStorageDescriptor>);

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export interface SafeWriteResult {
  ok: boolean;
  quotaExceeded: boolean;
  warning?: StorageWarning;
}

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number; message?: string };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014 ||
    (typeof e.message === 'string' && e.message.toLowerCase().includes('quota'))
  );
}

export function createStorageWarning(
  code: StorageWarningCode,
  message: string,
  collection?: string,
  key?: string
): StorageWarning {
  return {
    id: `warn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    code,
    collection,
    key,
    message,
    timestamp: new Date().toISOString()
  };
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function matchesCollectionKind(value: unknown, kind: CollectionKind): boolean {
  if (kind === 'array') return Array.isArray(value);
  return isPlainObject(value);
}

const OBSOLETE_SCHEMA_META_KEYS = [
  'leoni_qualitrack_schema_meta_v2',
  'leoni_qualitrack_schema_meta_v3',
  'leoni_qualitrack_schema_meta_v4',
  'leoni_qualitrack_schema_meta_v5',
  'leoni_qualitrack_schema_meta_v6',
  'leoni_qualitrack_schema_meta_v7',
  'leoni_qualitrack_schema_meta_v8',
  'leoni_qualitrack_schema_meta_v9'
] as const;

export function detectHighestLegacySchemaVersion(
  storage: StorageLike | null
): 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | null {
  if (!storage) return null;
  const hasV9 = PERSISTED_COLLECTIONS.some(
    (col) => col.v9Key && storage.getItem(col.v9Key) !== null && storage.getItem(col.v10Key) === null
  );
  if (hasV9) return 9;
  const hasV8 = PERSISTED_COLLECTIONS.some(
    (col) => col.v8Key && storage.getItem(col.v8Key) !== null && storage.getItem(col.v10Key) === null
  );
  if (hasV8) return 8;
  const hasV7 = PERSISTED_COLLECTIONS.some(
    (col) => col.v7Key && storage.getItem(col.v7Key) !== null && storage.getItem(col.v10Key) === null
  );
  if (hasV7) return 7;
  const hasV6 = PERSISTED_COLLECTIONS.some(
    (col) => col.v6Key && storage.getItem(col.v6Key) !== null && storage.getItem(col.v10Key) === null
  );
  if (hasV6) return 6;
  const hasV5 = PERSISTED_COLLECTIONS.some(
    (col) => col.v5Key && storage.getItem(col.v5Key) !== null && storage.getItem(col.v10Key) === null
  );
  if (hasV5) return 5;
  const hasV4 = PERSISTED_COLLECTIONS.some(
    (col) => col.v4Key && storage.getItem(col.v4Key) !== null && storage.getItem(col.v10Key) === null
  );
  if (hasV4) return 4;
  const hasV3 = PERSISTED_COLLECTIONS.some(
    (col) => col.v3Key && storage.getItem(col.v3Key) !== null && storage.getItem(col.v10Key) === null
  );
  if (hasV3) return 3;
  const hasV2 = PERSISTED_COLLECTIONS.some(
    (col) => col.v2Key && storage.getItem(col.v2Key) !== null && storage.getItem(col.v10Key) === null
  );
  if (hasV2) return 2;
  const hasV1 = PERSISTED_COLLECTIONS.some(
    (col) => col.v1Key && storage.getItem(col.v1Key) !== null && storage.getItem(col.v10Key) === null
  );
  if (hasV1) return 1;
  return null;
}

export interface ReclaimLegacyStorageOptions {
  /** Supprime les clés et sauvegardes des versions strictement antérieures à cette version (ex: 9 supprime v1..v8) */
  removeOlderThanVersion?: 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
  /** Supprime les clés v1..v9 pour les collections déjà persistées en v10 */
  removeLegacyKeysAlreadyInV10?: boolean;
  /** Alias rétrocompatible de removeLegacyKeysAlreadyInV10 */
  removeLegacyKeysAlreadyInV9?: boolean;
  /** Alias rétrocompatible de removeLegacyKeysAlreadyInV10 */
  removeLegacyKeysAlreadyInV8?: boolean;
  /** Alias rétrocompatible de removeLegacyKeysAlreadyInV10 */
  removeLegacyKeysAlreadyInV7?: boolean;
  /** Alias rétrocompatible de removeLegacyKeysAlreadyInV10 */
  removeLegacyKeysAlreadyInV6?: boolean;
  /** Alias rétrocompatible de removeLegacyKeysAlreadyInV10 */
  removeLegacyKeysAlreadyInV5?: boolean;
  /** Supprime toutes les sauvegardes de migration v1..v9 (en cas de saturation de quota) */
  removeAllMigrationBackups?: boolean;
  /** Supprime toutes les clés legacy v1..v9 (uniquement après chargement sécurisé en mémoire) */
  removeAllLegacyKeys?: boolean;
}

export function reclaimLegacyStorageSpace(
  storage: StorageLike | null,
  options: ReclaimLegacyStorageOptions = {}
): { removedKeysCount: number; freedCharsEstimate: number } {
  if (!storage || typeof storage.removeItem !== 'function') {
    return { removedKeysCount: 0, freedCharsEstimate: 0 };
  }

  let removedKeysCount = 0;
  let freedCharsEstimate = 0;

  const removeIfPresent = (key?: string) => {
    if (!key) return;
    try {
      const existing = storage.getItem(key);
      if (existing !== null) {
        storage.removeItem!(key);
        removedKeysCount += 1;
        freedCharsEstimate += existing.length;
      }
    } catch {
      // Ignorer si removeItem échoue sur un stockage restreint
    }
  };

  for (const metaKey of OBSOLETE_SCHEMA_META_KEYS) {
    removeIfPresent(metaKey);
  }

  const olderThan = options.removeOlderThanVersion;
  if (olderThan) {
    if (olderThan > 1) removeIfPresent(STORAGE_MIGRATION_BACKUP_KEY);
    if (olderThan > 2) removeIfPresent(STORAGE_MIGRATION_BACKUP_V2_KEY);
    if (olderThan > 3) removeIfPresent(STORAGE_MIGRATION_BACKUP_V3_KEY);
    if (olderThan > 4) removeIfPresent(STORAGE_MIGRATION_BACKUP_V4_KEY);
    if (olderThan > 5) removeIfPresent(STORAGE_MIGRATION_BACKUP_V5_KEY);
    if (olderThan > 6) removeIfPresent(STORAGE_MIGRATION_BACKUP_V6_KEY);
    if (olderThan > 7) removeIfPresent(STORAGE_MIGRATION_BACKUP_V7_KEY);
    if (olderThan > 8) removeIfPresent(STORAGE_MIGRATION_BACKUP_V8_KEY);
    if (olderThan > 9) removeIfPresent(STORAGE_MIGRATION_BACKUP_V9_KEY);
  }

  if (options.removeAllMigrationBackups) {
    removeIfPresent(STORAGE_MIGRATION_BACKUP_KEY);
    removeIfPresent(STORAGE_MIGRATION_BACKUP_V2_KEY);
    removeIfPresent(STORAGE_MIGRATION_BACKUP_V3_KEY);
    removeIfPresent(STORAGE_MIGRATION_BACKUP_V4_KEY);
    removeIfPresent(STORAGE_MIGRATION_BACKUP_V5_KEY);
    removeIfPresent(STORAGE_MIGRATION_BACKUP_V6_KEY);
    removeIfPresent(STORAGE_MIGRATION_BACKUP_V7_KEY);
    removeIfPresent(STORAGE_MIGRATION_BACKUP_V8_KEY);
    removeIfPresent(STORAGE_MIGRATION_BACKUP_V9_KEY);
  }

  const dropAlreadyInV10 = Boolean(
    options.removeLegacyKeysAlreadyInV10 ||
      options.removeLegacyKeysAlreadyInV9 ||
      options.removeLegacyKeysAlreadyInV8 ||
      options.removeLegacyKeysAlreadyInV7 ||
      options.removeLegacyKeysAlreadyInV6 ||
      options.removeLegacyKeysAlreadyInV5
  );

  for (const col of PERSISTED_COLLECTIONS) {
    const hasV10 = storage.getItem(col.v10Key) !== null;
    const shouldDropAllForCol = Boolean(options.removeAllLegacyKeys) || (dropAlreadyInV10 && hasV10);

    if (shouldDropAllForCol) {
      removeIfPresent(col.v1Key);
      removeIfPresent(col.v2Key);
      removeIfPresent(col.v3Key);
      removeIfPresent(col.v4Key);
      removeIfPresent(col.v5Key);
      removeIfPresent(col.v6Key);
      removeIfPresent(col.v7Key);
      removeIfPresent(col.v8Key);
      removeIfPresent(col.v9Key);
      continue;
    }

    if (olderThan) {
      if (olderThan > 1) removeIfPresent(col.v1Key);
      if (olderThan > 2) removeIfPresent(col.v2Key);
      if (olderThan > 3) removeIfPresent(col.v3Key);
      if (olderThan > 4) removeIfPresent(col.v4Key);
      if (olderThan > 5) removeIfPresent(col.v5Key);
      if (olderThan > 6) removeIfPresent(col.v6Key);
      if (olderThan > 7) removeIfPresent(col.v7Key);
      if (olderThan > 8) removeIfPresent(col.v8Key);
      if (olderThan > 9) removeIfPresent(col.v9Key);
    }
  }

  return { removedKeysCount, freedCharsEstimate };
}

export function safeSetStorageItem(
  storage: StorageLike | null,
  key: string,
  value: string,
  collection?: string
): SafeWriteResult {
  if (!storage) {
    return { ok: true, quotaExceeded: false };
  }
  try {
    storage.setItem(key, value);
    return { ok: true, quotaExceeded: false };
  } catch (err) {
    if (isQuotaExceededError(err)) {
      const isBackupWrite = key.includes('migration_backup_');
      const reclaimed = reclaimLegacyStorageSpace(storage, {
        removeLegacyKeysAlreadyInV10: true,
        removeAllMigrationBackups: !isBackupWrite
      });
      if (reclaimed.removedKeysCount > 0) {
        try {
          storage.setItem(key, value);
          return { ok: true, quotaExceeded: false };
        } catch {
          // Poursuivre vers l'avertissement explicite QUOTA_EXCEEDED
        }
      }
      return {
        ok: false,
        quotaExceeded: true,
        warning: createStorageWarning(
          'QUOTA_EXCEEDED',
          `Espace localStorage saturé : impossible d’enregistrer la collection « ${collection || key} » dans le navigateur. Vos modifications restent conservées en mémoire pour cette session ; exportez un snapshot ou libérez de l’espace.`,
          collection,
          key
        )
      };
    }
    return {
      ok: false,
      quotaExceeded: false,
      warning: createStorageWarning(
        'STORAGE_WRITE_ERROR',
        `Échec d’écriture locale pour la collection « ${collection || key} ». L’état en mémoire est conservé.`,
        collection,
        key
      )
    };
  }
}

export interface LoadCollectionResult<T> {
  data: T;
  source:
    | 'v8'
    | 'v9'
    | 'v10'
    | 'migrated_v9'
    | 'migrated_v8'
    | 'migrated_v7'
    | 'migrated_v6'
    | 'migrated_v5'
    | 'migrated_v4'
    | 'migrated_v3'
    | 'migrated_v2'
    | 'migrated_v1'
    | 'default'
    | 'corrupted_fallback';
  warnings: StorageWarning[];
  migratedFromV1: boolean;
  migratedFromV2: boolean;
  migratedFromV3: boolean;
  migratedFromV4: boolean;
  migratedFromV5: boolean;
  migratedFromV6: boolean;
  migratedFromV7: boolean;
  migratedFromV8: boolean;
  migratedFromV9: boolean;
}

/**
 * Migration additive & idempotente v5 -> v6 des recrues :
 * - Sépare explicitement `parcoursStatut` et `qualificationProductionStatut`.
 * - Les recrues historiques `QUALIFIE_AUTONOME` (ou `qualifiee: true`) sans snapshot Phase 3A
 *   sont explicitement marquées `qualificationHistorique` avec avertissement.
 * - Ne fabrique JAMAIS de visas rétroactifs et ne déclare JAMAIS une qualification historique
 *   automatiquement conforme au nouveau workflow Phase 3A.
 */
export function migrateRecruitsToPhase3A(
  recruits: Recruit[],
  migrationDateIso = new Date().toISOString()
): { recruits: Recruit[]; migratedCount: number; historicalMarkedCount: number } {
  let migratedCount = 0;
  let historicalMarkedCount = 0;

  const migrated = recruits.map((r) => {
    if (r.parcoursStatut && r.qualificationProductionStatut) {
      return r;
    }

    migratedCount += 1;

    if (r.estArchive) {
      const isLegacyQual = r.statut === 'QUALIFIE_AUTONOME' || r.qualifiee;
      if (isLegacyQual && !r.derniereDecisionSnapshotId) {
        historicalMarkedCount += 1;
      }
      return {
        ...r,
        parcoursStatut: 'ARCHIVE' as const,
        qualificationProductionStatut: isLegacyQual
          ? ('QUALIFIEE_PRODUCTION' as const)
          : ('NON_DEMANDEE' as const),
        qualificationHistorique:
          isLegacyQual && !r.derniereDecisionSnapshotId
            ? r.qualificationHistorique || buildHistoricalQualificationMetadata(r, migrationDateIso)
            : r.qualificationHistorique
      };
    }

    if (r.statut === 'QUALIFIE_AUTONOME' || r.qualifiee) {
      const isHistorical = !r.derniereDecisionSnapshotId;
      if (isHistorical) historicalMarkedCount += 1;
      return {
        ...r,
        parcoursStatut: 'PARCOURS_VALIDE' as const,
        qualificationProductionStatut: 'QUALIFIEE_PRODUCTION' as const,
        qualificationHistorique: isHistorical
          ? r.qualificationHistorique || buildHistoricalQualificationMetadata(r, migrationDateIso)
          : r.qualificationHistorique
      };
    }

    if (r.statut === 'NON_QUALIFIE_PROLONGATION' || r.estEnProlongation) {
      return {
        ...r,
        parcoursStatut: 'PROLONGATION' as const,
        qualificationProductionStatut: 'NON_QUALIFIEE' as const
      };
    }

    if (r.statut === 'EN_ECOLE') {
      return {
        ...r,
        parcoursStatut: 'EN_ECOLE' as const,
        qualificationProductionStatut: 'NON_DEMANDEE' as const
      };
    }

    // EN_APPRENTISSAGE_POSTE : même avec 28j, jamais qualifié automatiquement
    const jours = r.joursSuiviCompletes || 0;
    return {
      ...r,
      parcoursStatut:
        jours >= 28
          ? ('PARCOURS_VALIDATION_EN_ATTENTE' as const)
          : ('EN_APPRENTISSAGE_POSTE' as const),
      qualificationProductionStatut: 'INCOMPLETE' as const
    };
  });

  return { recruits: migrated, migratedCount, historicalMarkedCount };
}

/**
 * Migration additive & idempotente v5 -> v6 de la matrice de droits de validation.
 */
export function migrateValidationRightsMatrixToV6(
  matrix: ValidationRightsMatrix | null | undefined
): { matrix: ValidationRightsMatrix; changed: boolean } {
  const alreadyV6 = Boolean(
    matrix &&
      typeof matrix.versionMatrice === 'number' &&
      matrix.versionMatrice >= 1 &&
      matrix.statutMatrice &&
      matrix.initial?.actions &&
      matrix.critique?.actions
  );
  const normalized = normalizeValidationRightsMatrix(matrix);
  return { matrix: normalized, changed: !alreadyV6 };
}

/**
 * Migration additive & idempotente v4 -> v5 des postes :
 * - attache des exigences pratiques de démonstration par défaut UNIQUEMENT si `exigencesPratiques` est absent ;
 * - n'écrase jamais une configuration existante (même `[]`) et ne déduit aucune règle officielle du titre.
 */
export function migrateWorkstationsPracticalRequirements(
  workstations: Workstation[]
): { workstations: Workstation[]; migratedCount: number } {
  let migratedCount = 0;
  const migrated = workstations.map((ws) => {
    if (ws.exigencesPratiques !== undefined) {
      return ws;
    }
    migratedCount += 1;
    return {
      ...ws,
      exigencesPratiques: getDefaultDemoWorkstationRequirements(ws.id),
      exigencesPratiquesStatut: ws.exigencesPratiquesStatut || 'BROUILLON',
      mentionValidationExigencesPratiques:
        ws.mentionValidationExigencesPratiques || WORKSTATION_REQUIREMENTS_DEMO_NOTICE.fr
    };
  });
  return { workstations: migrated, migratedCount };
}

/**
 * Migration additive & idempotente v7 -> v8 des postes (Phase 5) :
 * - attache `competencesRequisesEmployes` et `periodiciteReevaluationMois` uniquement lorsqu'ils sont absents (`undefined`) ;
 * - n'écrase jamais une configuration existante (même `[]`) et ne touche jamais aux `exigencesPratiques` recrues.
 */
export function migrateWorkstationsToPhase5(
  workstations: Workstation[]
): { workstations: Workstation[]; migratedCount: number } {
  let migratedCount = 0;
  const migrated = workstations.map((ws) => {
    const needsReqs = ws.competencesRequisesEmployes === undefined;
    const needsPeriod = ws.periodiciteReevaluationMois === undefined;
    if (!needsReqs && !needsPeriod) {
      return ws;
    }
    migratedCount += 1;
    return {
      ...ws,
      competencesRequisesEmployes: needsReqs
        ? getDefaultDemoWorkstationCompetencyRequirements(ws.id)
        : ws.competencesRequisesEmployes,
      periodiciteReevaluationMois: needsPeriod
        ? getDefaultDemoWorkstationPeriodicity(ws.id)
        : ws.periodiciteReevaluationMois
    };
  });
  return { workstations: migrated, migratedCount };
}

function computeLegacyBinaryScore(criteres: CarreMagiqueCriterion[]): {
  scoreTotalPhases123: number;
  scoreTotalPourcent: number;
  tousBloquantsOK: boolean;
} {
  let rawTotal = 0;
  let tousBloquantsOK = true;
  for (const c of criteres) {
    const isPhase123 = c.phase === 'PHASE_1' || c.phase === 'PHASE_2' || c.phase === 'PHASE_3';
    if (!isPhase123) continue;
    const isOk = c.statut === 'OK';
    if (isOk && Number.isFinite(c.coefficient) && c.coefficient > 0) {
      rawTotal += c.coefficient;
    }
    if (c.estBloquant && !isOk) {
      tousBloquantsOK = false;
    }
  }
  const scoreTotalPhases123 = Math.round(rawTotal * 10000) / 10000;
  const scoreTotalPourcent = Math.round(rawTotal * 10000) / 100;
  return { scoreTotalPhases123, scoreTotalPourcent, tousBloquantsOK };
}

function inferLegacyDecision(scorePourcent: number, tousBloquantsOK: boolean): {
  decision: DecisionValidationType;
  labelFr: string;
} {
  if (!tousBloquantsOK) {
    return {
      decision: scorePourcent >= 70 ? 'FORMATION_CIBLEE' : 'NON_VALIDE_PROLONGATION',
      labelFr: 'Historique clôturé — Critère(s) bloquant(s) NOK'
    };
  }
  if (scorePourcent >= 90) return { decision: 'AUTONOME', labelFr: 'Historique clôturé — Opérateur autonome' };
  if (scorePourcent >= 80) return { decision: 'VALIDE_SUIVI_RENFORCE', labelFr: 'Historique clôturé — Suivi renforcé' };
  if (scorePourcent >= 70) return { decision: 'FORMATION_CIBLEE', labelFr: 'Historique clôturé — Formation ciblée' };
  return { decision: 'NON_VALIDE_PROLONGATION', labelFr: 'Historique clôturé — Prolongation' };
}

export function migrateCarreMagiqueSheetToGradedScale(
  sheet: CarreMagiqueSheet,
  historicalDecision?: QualificationDecisionRecord | null,
  historicalRecruit?: Recruit | null
): { sheet: CarreMagiqueSheet; changed: boolean } {
  let changed = false;

  const hasAllFinalVisas = Boolean(
    sheet.visas?.QUALITE?.estSigne && sheet.visas?.RESPONSABLE_PRODUCTION?.estSigne
  );
  const isFinalizedHistorical = Boolean(
    sheet.estCloturee ||
      sheet.instantaneeHistorique ||
      historicalDecision ||
      (historicalRecruit?.qualifiee && hasAllFinalVisas)
  );

  let instantaneeHistorique: HistoricalCarreMagiqueSnapshot | undefined = sheet.instantaneeHistorique;
  if (isFinalizedHistorical && !instantaneeHistorique) {
    const legacyStats = computeLegacyBinaryScore(sheet.criteres || []);
    const inferred = inferLegacyDecision(legacyStats.scoreTotalPourcent, legacyStats.tousBloquantsOK);
    const decisionType: DecisionValidationType = historicalDecision?.decision || inferred.decision;
    const scoreTotalPhases123 =
      historicalDecision?.scoreTotalSur1 !== undefined
        ? historicalDecision.scoreTotalSur1
        : legacyStats.scoreTotalPhases123;
    const scoreTotalPourcent =
      historicalDecision?.scoreTotalPourcent !== undefined
        ? historicalDecision.scoreTotalPourcent
        : legacyStats.scoreTotalPourcent;

    instantaneeHistorique = {
      dateCloture:
        historicalDecision?.dateDecision ||
        historicalRecruit?.dateQualification ||
        sheet.visas?.QUALITE?.dateSignature ||
        sheet.derniereMiseAJour,
      auteurCloture:
        historicalDecision?.validateurNom ||
        sheet.visas?.QUALITE?.signeParNom ||
        historicalRecruit?.visaQualitePar,
      scoreTotalPhases123,
      scoreTotalPourcent,
      decision: decisionType,
      decisionLabelFr: inferred.labelFr,
      evaluationScaleVersionOrigine: sheet.evaluationScaleVersion || 'LEGACY_BINARY_OK_NOK_V2',
      verrouilleContreReecriture: true
    };
    changed = true;
  }

  const migratedCriteria: CarreMagiqueCriterion[] = (sheet.criteres || []).map((c) => {
    const alreadyHasGraded = isEvaluationValue(c.niveauEvaluation);
    const niveauEvaluation: EvaluationValue = alreadyHasGraded
      ? c.niveauEvaluation!
      : mapLegacyStatusToEvaluationValue(c.statut);

    const statutHistoriqueOrigine = c.statutHistoriqueOrigine ?? c.statut;
    const derivedStatut = alreadyHasGraded
      ? c.statut
      : deriveComplianceStatusFromEvaluationValue(niveauEvaluation, c.niveauRequis ?? 100);
    const evaluatedAt = c.evaluatedAt ?? c.dateValidation;
    const evaluatedBy = c.evaluatedBy ?? c.valideParNom;
    const evaluationScaleVersion = c.evaluationScaleVersion ?? EVALUATION_SCALE_VERSION;

    if (
      !alreadyHasGraded ||
      c.statutHistoriqueOrigine !== statutHistoriqueOrigine ||
      c.evaluatedAt !== evaluatedAt ||
      c.evaluatedBy !== evaluatedBy ||
      c.evaluationScaleVersion !== evaluationScaleVersion
    ) {
      changed = true;
      return {
        ...c,
        niveauEvaluation,
        statut: derivedStatut,
        statutHistoriqueOrigine,
        evaluatedAt,
        evaluatedBy,
        evaluationScaleVersion
      };
    }

    return c;
  });

  const nextScaleVersion = sheet.evaluationScaleVersion || EVALUATION_SCALE_VERSION;
  const nextVersionEval = sheet.versionEvaluation ?? 1;
  const nextEstCloturee = isFinalizedHistorical ? true : sheet.estCloturee;

  if (
    !changed &&
    sheet.evaluationScaleVersion === nextScaleVersion &&
    sheet.versionEvaluation === nextVersionEval &&
    sheet.estCloturee === nextEstCloturee
  ) {
    return { sheet, changed: false };
  }

  return {
    changed: true,
    sheet: {
      ...sheet,
      evaluationScaleVersion: nextScaleVersion,
      versionEvaluation: nextVersionEval,
      estCloturee: nextEstCloturee,
      instantaneeHistorique,
      criteres: migratedCriteria
    }
  };
}

export function migrateAllCarreMagiqueSheetsToGradedScale(
  sheets: Record<string, CarreMagiqueSheet>,
  qualifDecisions: Record<string, QualificationDecisionRecord> = {},
  recruits: Recruit[] = []
): { sheets: Record<string, CarreMagiqueSheet>; migratedCount: number } {
  const recruitById = new Map<string, Recruit>();
  for (const r of recruits) {
    recruitById.set(r.id, r);
  }

  let migratedCount = 0;
  const result: Record<string, CarreMagiqueSheet> = {};

  for (const [key, sheet] of Object.entries(sheets)) {
    if (!sheet || typeof sheet !== 'object') continue;
    const res = migrateCarreMagiqueSheetToGradedScale(
      sheet,
      qualifDecisions[sheet.recrueId] || qualifDecisions[key] || null,
      recruitById.get(sheet.recrueId) || recruitById.get(key) || null
    );
    result[key] = res.sheet;
    if (res.changed) migratedCount += 1;
  }

  return { sheets: result, migratedCount };
}

/**
 * Migration additive & idempotente v6 -> v7 des supports pédagogiques (Phase 4) :
 * - Remplace les faux liens Unsplash des supports initiaux `cnt-01..05` par de vrais fichiers locaux.
 * - Complète les métadonnées de version (`version`, `statut`, `sourceType`, `historiqueVersions`).
 */
export function migrateTrainingContentsToPhase4(
  contents: TrainingContent[]
): { contents: TrainingContent[]; migratedCount: number } {
  const defaultById = new Map<string, TrainingContent>(
    INITIAL_TRAINING_CONTENTS.map((item) => [item.id, item])
  );
  let migratedCount = 0;

  const migrated = contents.map((item) => {
    const isUnsplash = typeof item.urlSupport === 'string' && item.urlSupport.includes('images.unsplash.com');
    const canonical = defaultById.get(item.id);

    if (canonical && isUnsplash) {
      migratedCount += 1;
      return {
        ...canonical,
        consulteParRecrues: Array.isArray(item.consulteParRecrues)
          ? [...item.consulteParRecrues]
          : [...canonical.consulteParRecrues]
      };
    }

    const hasVersion = typeof item.version === 'number' && item.version >= 1;
    const hasStatut =
      item.statut === 'BROUILLON' || item.statut === 'PUBLIE' || item.statut === 'ARCHIVE';
    const hasSourceType =
      item.sourceType === 'LOCAL_ASSET' ||
      item.sourceType === 'BINARY_STORE' ||
      item.sourceType === 'EXTERNAL_LINK';
    const hasHistory = Array.isArray(item.historiqueVersions) && item.historiqueVersions.length > 0;

    if (hasVersion && hasStatut && hasSourceType && hasHistory && !isUnsplash) {
      return item;
    }

    migratedCount += 1;
    const version = hasVersion ? item.version : 1;
    const statut = hasStatut ? item.statut : 'PUBLIE';
    const cleanUrl = isUnsplash ? '' : item.urlSupport || '';
    const sourceType = hasSourceType
      ? item.sourceType!
      : item.binaryDocumentId
      ? 'BINARY_STORE'
      : cleanUrl.startsWith('./') || cleanUrl.startsWith('/')
      ? 'LOCAL_ASSET'
      : 'EXTERNAL_LINK';
    const dateCreation = item.dateCreation || '2026-10-01T08:00:00Z';
    const datePublication =
      statut === 'PUBLIE' ? item.datePublication || dateCreation : item.datePublication;
    const auteurNom = item.auteurNom || 'Salma Berrada';
    const auteurMatricule = item.auteurMatricule || 'L-LRN-801';

    const initialSnapshot: TrainingContentVersionSnapshot = {
      version,
      contentId: item.id,
      statut,
      dateCreation,
      datePublication,
      dateArchivage: item.dateArchivage,
      auteurNom,
      auteurMatricule,
      typeSupport: item.typeSupport,
      sourceType,
      urlSupport: cleanUrl,
      binaryDocumentId: item.binaryDocumentId,
      nomFichier: item.nomFichier,
      typeMime: item.typeMime,
      tailleOctets: item.tailleOctets,
      empreinteTechnique: item.empreinteTechnique,
      motifVersion: 'Migration contrôlée v7'
    };

    return {
      ...item,
      urlSupport: cleanUrl,
      sourceType,
      version,
      statut,
      langue: item.langue || 'multi',
      dateCreation,
      datePublication,
      auteurNom,
      auteurMatricule,
      contenuDemonstration: item.contenuDemonstration ?? true,
      historiqueVersions: hasHistory ? item.historiqueVersions : [initialSnapshot]
    };
  });

  return { contents: migrated, migratedCount };
}

/**
 * Migration additive & idempotente v6 -> v7 des métadonnées documentaires recrues (Phase 4) :
 * - Supprime les faux aperçus Unsplash (`images.unsplash.com`).
 * - Marque les anciens aperçus `data:` comme `LEGACY_BASE64` SANS les effacer avant migration vérifiée vers IndexedDB.
 */
export function migrateRecruitDocumentsMetadataToPhase4(
  recruits: Recruit[]
): { recruits: Recruit[]; migratedDocsCount: number; legacyBase64DetectedCount: number } {
  let migratedDocsCount = 0;
  let legacyBase64DetectedCount = 0;

  const migrated = recruits.map((r) => {
    if (!r.documents) return r;
    let recruitChanged = false;
    const nextDocs: Record<string, RecruitDocument> = {};

    for (const [code, doc] of Object.entries(r.documents)) {
      if (!doc) continue;
      const url = typeof doc.apercuUrl === 'string' ? doc.apercuUrl : '';
      const isUnsplash = url.includes('images.unsplash.com');
      const isLegacyDataUri = url.startsWith('data:');

      if (isLegacyDataUri) {
        legacyBase64DetectedCount += 1;
      }

      const desiredStatus = doc.binaryDocumentId
        ? doc.stockageBinaireStatut || 'DISPONIBLE_INDEXEDDB'
        : isLegacyDataUri
        ? 'LEGACY_BASE64'
        : doc.stockageBinaireStatut || 'SANS_BINAIRE';

      if (isUnsplash || doc.stockageBinaireStatut !== desiredStatus) {
        recruitChanged = true;
        migratedDocsCount += 1;
        nextDocs[code] = {
          ...doc,
          apercuUrl: isUnsplash ? undefined : doc.apercuUrl,
          stockageBinaireStatut: desiredStatus
        };
      } else {
        nextDocs[code] = doc;
      }
    }

    return recruitChanged ? { ...r, documents: nextDocs } : r;
  });

  return { recruits: migrated, migratedDocsCount, legacyBase64DetectedCount };
}

/**
 * Remplace l'ancien lien Unsplash d'illustration sur les questions de banque par le SVG local de démonstration.
 */
export function migrateQuestionsToPhase4(
  questions: Question[]
): { questions: Question[]; migratedCount: number } {
  let migratedCount = 0;
  const migrated = questions.map((q) => {
    if (typeof q.imageIllustrationUrl === 'string' && q.imageIllustrationUrl.includes('images.unsplash.com')) {
      migratedCount += 1;
      return {
        ...q,
        imageIllustrationUrl: './demo-supports/demo-qst05-illustration.svg'
      };
    }
    return q;
  });
  return { questions: migrated, migratedCount };
}

/**
 * Produit une copie des recrues garantie sans payload `data:` base64 pour l'export JSON snapshot.
 */
export function sanitizeRecruitsForJsonSnapshot(recruits: Recruit[]): {
  recruits: Recruit[];
  strippedBase64Count: number;
} {
  let strippedBase64Count = 0;
  const sanitized = recruits.map((r) => {
    if (!r.documents) return r;
    let changed = false;
    const nextDocs: Record<string, RecruitDocument> = {};
    for (const [code, doc] of Object.entries(r.documents)) {
      if (doc && typeof doc.apercuUrl === 'string' && doc.apercuUrl.startsWith('data:')) {
        strippedBase64Count += 1;
        changed = true;
        nextDocs[code] = {
          ...doc,
          apercuUrl: undefined,
          stockageBinaireStatut: doc.binaryDocumentId
            ? 'DISPONIBLE_INDEXEDDB'
            : 'BINAIRE_ABSENT_APRES_RESTAURATION'
        };
      } else {
        nextDocs[code] = doc;
      }
    }
    return changed ? { ...r, documents: nextDocs } : r;
  });
  return { recruits: sanitized, strippedBase64Count };
}

function backupRawVersionKeys(
  storage: StorageLike | null,
  version: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9,
  backupKey: string
): { backedUpCount: number; warning?: StorageWarning } {
  if (!storage) return { backedUpCount: 0 };

  const existingRaw = storage.getItem(backupKey);
  let backupMap: Record<string, string> = {};
  if (existingRaw) {
    try {
      const parsed = JSON.parse(existingRaw);
      if (isPlainObject(parsed)) {
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof v === 'string') backupMap[k] = v;
        }
      }
    } catch {
      return {
        backedUpCount: 0,
        warning: createStorageWarning(
          'BACKUP_FAILED',
          `Une sauvegarde de migration v${version} précédente n’a pas pu être lue ; elle a été conservée telle quelle.`,
          undefined,
          backupKey
        )
      };
    }
  }

  let added = 0;
  for (const col of PERSISTED_COLLECTIONS) {
    const srcKey =
      version === 1
        ? col.v1Key
        : version === 2
        ? col.v2Key
        : version === 3
        ? col.v3Key
        : version === 4
        ? col.v4Key
        : version === 5
        ? col.v5Key
        : version === 6
        ? col.v6Key
        : version === 7
        ? col.v7Key
        : version === 8
        ? col.v8Key
        : col.v9Key;
    if (!srcKey) continue;
    const rawSrc = storage.getItem(srcKey);
    const hasV10 = storage.getItem(col.v10Key) !== null;
    if (rawSrc !== null && !hasV10 && backupMap[srcKey] === undefined) {
      backupMap[srcKey] = rawSrc;
      added += 1;
    }
  }

  if (added === 0) {
    return { backedUpCount: Object.keys(backupMap).length };
  }

  const writeRes = safeSetStorageItem(
    storage,
    backupKey,
    JSON.stringify(backupMap),
    `migration_backup_v${version}`
  );
  if (!writeRes.ok) {
    return {
      backedUpCount: 0,
      warning:
        writeRes.warning ||
        createStorageWarning(
          'BACKUP_FAILED',
          `Impossible d’enregistrer la sauvegarde locale préalable avant migration v${version} -> v10 (quota insuffisant). Les clés v${version} d’origine restent intactes.`,
          undefined,
          backupKey
        )
    };
  }

  return { backedUpCount: Object.keys(backupMap).length };
}

export function backupRawV1Keys(storage: StorageLike | null) {
  return backupRawVersionKeys(storage, 1, STORAGE_MIGRATION_BACKUP_KEY);
}
export function backupRawV2Keys(storage: StorageLike | null) {
  return backupRawVersionKeys(storage, 2, STORAGE_MIGRATION_BACKUP_V2_KEY);
}
export function backupRawV3Keys(storage: StorageLike | null) {
  return backupRawVersionKeys(storage, 3, STORAGE_MIGRATION_BACKUP_V3_KEY);
}
export function backupRawV4Keys(storage: StorageLike | null) {
  return backupRawVersionKeys(storage, 4, STORAGE_MIGRATION_BACKUP_V4_KEY);
}
export function backupRawV5Keys(storage: StorageLike | null) {
  return backupRawVersionKeys(storage, 5, STORAGE_MIGRATION_BACKUP_V5_KEY);
}
export function backupRawV6Keys(storage: StorageLike | null) {
  return backupRawVersionKeys(storage, 6, STORAGE_MIGRATION_BACKUP_V6_KEY);
}
export function backupRawV7Keys(storage: StorageLike | null) {
  return backupRawVersionKeys(storage, 7, STORAGE_MIGRATION_BACKUP_V7_KEY);
}
export function backupRawV8Keys(storage: StorageLike | null) {
  return backupRawVersionKeys(storage, 8, STORAGE_MIGRATION_BACKUP_V8_KEY);
}
export function backupRawV9Keys(storage: StorageLike | null) {
  return backupRawVersionKeys(storage, 9, STORAGE_MIGRATION_BACKUP_V9_KEY);
}

/**
 * Charge et migre une collection individuellement (v1..v9 -> v10) de manière additive, idempotente et déterministe.
 */
export function loadAndMigrateCollection<T>(
  storage: StorageLike | null,
  descriptor: CollectionStorageDescriptor,
  getDefault: () => T,
  persistDefaultIfMissing = true
): LoadCollectionResult<T> {
  const warnings: StorageWarning[] = [];
  const baseFlags = {
    migratedFromV1: false,
    migratedFromV2: false,
    migratedFromV3: false,
    migratedFromV4: false,
    migratedFromV5: false,
    migratedFromV6: false,
    migratedFromV7: false,
    migratedFromV8: false,
    migratedFromV9: false
  };

  if (!storage) {
    return { data: getDefault(), source: 'default', warnings, ...baseFlags };
  }

  // 1. Lecture prioritaire de la clé v10 (idempotence)
  const rawV10 = storage.getItem(descriptor.v10Key);
  if (rawV10 !== null) {
    try {
      const parsed: unknown = JSON.parse(rawV10);
      if (!matchesCollectionKind(parsed, descriptor.kind)) {
        throw new Error('Structure JSON v10 inattendue');
      }
      return { data: parsed as T, source: 'v10', warnings, ...baseFlags };
    } catch {
      warnings.push(
        createStorageWarning(
          'INVALID_COLLECTION_JSON',
          `La collection « ${descriptor.name} » (${descriptor.v10Key}) contient un JSON invalide et a été isolée sans affecter les autres données. La valeur brute d’origine a été conservée.`,
          descriptor.name,
          descriptor.v10Key
        )
      );
      return { data: getDefault(), source: 'corrupted_fallback', warnings, ...baseFlags };
    }
  }

  // 2..10 Migrations additives v9 -> v8 -> ... -> v1 vers v10
  const legacyCandidates: Array<{
    version: 9 | 8 | 7 | 6 | 5 | 4 | 3 | 2 | 1;
    key?: string;
    source: LoadCollectionResult<T>['source'];
    flag: keyof typeof baseFlags;
  }> = [
    { version: 9, key: descriptor.v9Key, source: 'migrated_v9', flag: 'migratedFromV9' },
    { version: 8, key: descriptor.v8Key, source: 'migrated_v8', flag: 'migratedFromV8' },
    { version: 7, key: descriptor.v7Key, source: 'migrated_v7', flag: 'migratedFromV7' },
    { version: 6, key: descriptor.v6Key, source: 'migrated_v6', flag: 'migratedFromV6' },
    { version: 5, key: descriptor.v5Key, source: 'migrated_v5', flag: 'migratedFromV5' },
    { version: 4, key: descriptor.v4Key, source: 'migrated_v4', flag: 'migratedFromV4' },
    { version: 3, key: descriptor.v3Key, source: 'migrated_v3', flag: 'migratedFromV3' },
    { version: 2, key: descriptor.v2Key, source: 'migrated_v2', flag: 'migratedFromV2' },
    { version: 1, key: descriptor.v1Key, source: 'migrated_v1', flag: 'migratedFromV1' }
  ];

  for (const cand of legacyCandidates) {
    if (!cand.key) continue;
    const raw = storage.getItem(cand.key);
    if (raw === null) continue;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!matchesCollectionKind(parsed, descriptor.kind)) {
        throw new Error(`Structure JSON v${cand.version} inattendue`);
      }
      const writeRes = safeSetStorageItem(
        storage,
        descriptor.v10Key,
        JSON.stringify(parsed),
        descriptor.name
      );
      if (!writeRes.ok && writeRes.warning) {
        warnings.push(writeRes.warning);
      }
      return {
        data: parsed as T,
        source: cand.source,
        warnings,
        ...baseFlags,
        [cand.flag]: true
      };
    } catch {
      warnings.push(
        createStorageWarning(
          'MIGRATION_FAILED',
          `Échec de migration v${cand.version} -> v10 pour « ${descriptor.name} » (${cand.key} invalide). La valeur brute d’origine et la sauvegarde sont conservées ; les autres collections ont été chargées normalement.`,
          descriptor.name,
          cand.key
        )
      );
      return { data: getDefault(), source: 'corrupted_fallback', warnings, ...baseFlags };
    }
  }

  // 11. Clé absente : initialisation par défaut en v10
  const defaultValue = getDefault();
  if (persistDefaultIfMissing) {
    const writeRes = safeSetStorageItem(
      storage,
      descriptor.v10Key,
      JSON.stringify(defaultValue),
      descriptor.name
    );
    if (!writeRes.ok && writeRes.warning) {
      warnings.push(writeRes.warning);
    }
  }
  return { data: defaultValue, source: 'default', warnings, ...baseFlags };
}

export function readSchemaMeta(storage: StorageLike | null): StorageSchemaMeta | null {
  if (!storage) return null;
  const raw = storage.getItem(STORAGE_SCHEMA_META_KEY);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (isPlainObject(parsed) && typeof parsed.schemaVersion === 'number') {
      return parsed as unknown as StorageSchemaMeta;
    }
  } catch {
    return null;
  }
  return null;
}

export function ensureSchemaMetaV10(
  storage: StorageLike | null,
  backupStored: boolean
): { meta: StorageSchemaMeta; warning?: StorageWarning } {
  const existing = readSchemaMeta(storage);
  if (existing && existing.schemaVersion === STORAGE_SCHEMA_VERSION) {
    return { meta: existing };
  }

  const meta: StorageSchemaMeta = {
    schemaVersion: STORAGE_SCHEMA_VERSION,
    migratedAt: new Date().toISOString(),
    collectionsCount: PERSISTED_COLLECTIONS.length,
    backupStored
  };

  const writeRes = safeSetStorageItem(
    storage,
    STORAGE_SCHEMA_META_KEY,
    JSON.stringify(meta),
    'schema_meta'
  );
  return { meta, warning: writeRes.warning };
}

export const ensureSchemaMetaV9 = ensureSchemaMetaV10;
export const ensureSchemaMetaV8 = ensureSchemaMetaV10;
export const ensureSchemaMetaV7 = ensureSchemaMetaV10;
export const ensureSchemaMetaV6 = ensureSchemaMetaV10;
export const ensureSchemaMetaV5 = ensureSchemaMetaV10;
export const ensureSchemaMetaV4 = ensureSchemaMetaV10;
export const ensureSchemaMetaV3 = ensureSchemaMetaV10;
export const ensureSchemaMetaV2 = ensureSchemaMetaV10;

function computeFnvHashParts(payloadJson: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < payloadJson.length; i++) {
    const ch = payloadJson.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((i & 0xff) << 1);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${part1}${part2}`;
}

/**
 * Contrôle d'intégrité déterministe non cryptographique v10.
 * Ne constitue NI un chiffrement, NI une signature électronique, NI une preuve juridique.
 */
export function computeIntegrityChecksum(payloadJson: string): string {
  return `CHK-V10-${computeFnvHashParts(payloadJson)}`;
}

export function computeV9IntegrityChecksum(payloadJson: string): string {
  return `CHK-V9-${computeFnvHashParts(payloadJson)}`;
}

export function computeV8IntegrityChecksum(payloadJson: string): string {
  return `CHK-V8-${computeFnvHashParts(payloadJson)}`;
}

export function computeV7IntegrityChecksum(payloadJson: string): string {
  return `CHK-V7-${computeFnvHashParts(payloadJson)}`;
}

export function computeV6IntegrityChecksum(payloadJson: string): string {
  return `CHK-V6-${computeFnvHashParts(payloadJson)}`;
}

export function computeV5IntegrityChecksum(payloadJson: string): string {
  return `CHK-V5-${computeFnvHashParts(payloadJson)}`;
}

export function computeV4IntegrityChecksum(payloadJson: string): string {
  return `CHK-V4-${computeFnvHashParts(payloadJson)}`;
}

export function computeV3IntegrityChecksum(payloadJson: string): string {
  return `CHK-V3-${computeFnvHashParts(payloadJson)}`;
}

export function computeV2IntegrityChecksum(payloadJson: string): string {
  return `CHK-V2-${computeFnvHashParts(payloadJson)}`;
}

export function computeLegacyV18Checksum(payloadJson: string): string {
  let hash = 0;
  for (let i = 0; i < payloadJson.length; i++) {
    hash = (hash << 5) - hash + payloadJson.charCodeAt(i);
    hash |= 0;
  }
  return `SHA256-${Math.abs(hash).toString(16).padStart(8, '0')}`;
}

export interface ValidatedSnapshotPayload {
  schemaVersion: number;
  parsed: Record<string, unknown>;
  presentCollections: PersistedCollectionName[];
  missingCollections: PersistedCollectionName[];
}

/**
 * Valide intégralement un snapshot (v1.8, v2, v3, v4, v5, v6, v7 ou v8) AVANT toute mutation.
 */
export function validateSnapshotBeforeRestore(
  snapshot: DatabaseSnapshot | unknown
): { ok: true; validated: ValidatedSnapshotPayload } | { ok: false; error: string } {
  if (!isPlainObject(snapshot)) {
    return { ok: false, error: 'Snapshot invalide : structure racine JSON attendue.' };
  }

  const payloadJson = snapshot.payloadJson;
  if (typeof payloadJson !== 'string' || payloadJson.trim().length === 0) {
    return { ok: false, error: 'Snapshot invalide : champ payloadJson manquant ou vide.' };
  }

  const integrityChecksum =
    typeof snapshot.integrityChecksum === 'string' ? snapshot.integrityChecksum : undefined;
  const legacyChecksum =
    typeof snapshot.checksumSha256 === 'string' ? snapshot.checksumSha256 : undefined;

  const expectedV10 = computeIntegrityChecksum(payloadJson);
  const expectedV9 = computeV9IntegrityChecksum(payloadJson);
  const expectedV8 = computeV8IntegrityChecksum(payloadJson);
  const expectedV7 = computeV7IntegrityChecksum(payloadJson);
  const expectedV6 = computeV6IntegrityChecksum(payloadJson);
  const expectedV5 = computeV5IntegrityChecksum(payloadJson);
  const expectedV4 = computeV4IntegrityChecksum(payloadJson);
  const expectedV3 = computeV3IntegrityChecksum(payloadJson);
  const expectedV2 = computeV2IntegrityChecksum(payloadJson);
  const expectedV18 = computeLegacyV18Checksum(payloadJson);

  if (integrityChecksum) {
    if (
      integrityChecksum !== expectedV10 &&
      integrityChecksum !== expectedV9 &&
      integrityChecksum !== expectedV8 &&
      integrityChecksum !== expectedV7 &&
      integrityChecksum !== expectedV6 &&
      integrityChecksum !== expectedV5 &&
      integrityChecksum !== expectedV4 &&
      integrityChecksum !== expectedV3 &&
      integrityChecksum !== expectedV2
    ) {
      return {
        ok: false,
        error: 'Snapshot rejeté : contrôle d’intégrité incohérent (fichier modifié ou corrompu).'
      };
    }
  } else if (legacyChecksum) {
    if (
      legacyChecksum !== expectedV10 &&
      legacyChecksum !== expectedV9 &&
      legacyChecksum !== expectedV8 &&
      legacyChecksum !== expectedV7 &&
      legacyChecksum !== expectedV6 &&
      legacyChecksum !== expectedV5 &&
      legacyChecksum !== expectedV4 &&
      legacyChecksum !== expectedV3 &&
      legacyChecksum !== expectedV2 &&
      legacyChecksum !== expectedV18
    ) {
      return {
        ok: false,
        error: 'Snapshot rejeté : empreinte de contrôle incohérente (fichier modifié ou corrompu).'
      };
    }
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(payloadJson);
  } catch {
    return { ok: false, error: 'Snapshot rejeté : payloadJson ne contient pas un JSON valide.' };
  }

  if (!isPlainObject(parsed)) {
    return { ok: false, error: 'Snapshot rejeté : payloadJson doit être un objet JSON.' };
  }

  if (!Array.isArray(parsed.recruits) || !Array.isArray(parsed.parameters)) {
    return {
      ok: false,
      error: 'Snapshot rejeté : collections obligatoires (recruits, parameters) absentes ou invalides.'
    };
  }

  const presentCollections: PersistedCollectionName[] = [];
  const missingCollections: PersistedCollectionName[] = [];

  for (const descriptor of PERSISTED_COLLECTIONS) {
    const value = parsed[descriptor.name];
    if (value === undefined) {
      missingCollections.push(descriptor.name);
      continue;
    }
    if (!matchesCollectionKind(value, descriptor.kind)) {
      return {
        ok: false,
        error: `Snapshot rejeté : la collection « ${descriptor.name} » a un type invalide (${descriptor.kind} attendu).`
      };
    }

    // Validation structurelle stricte des collections Phase 3A
    if (descriptor.name === 'roleValidations' && Array.isArray(value)) {
      for (const item of value) {
        if (
          !isPlainObject(item) ||
          typeof item.id !== 'string' ||
          typeof item.recrueId !== 'string' ||
          typeof item.typeValidation !== 'string' ||
          typeof item.empreinteDonneesValidees !== 'string'
        ) {
          return {
            ok: false,
            error:
              'Snapshot rejeté : un enregistrement de « roleValidations » est incomplet ou corrompu.'
          };
        }
      }
    }

    if (descriptor.name === 'qualificationDecisionSnapshots' && Array.isArray(value)) {
      for (const item of value) {
        if (
          !isPlainObject(item) ||
          typeof item.id !== 'string' ||
          typeof item.recrueId !== 'string' ||
          typeof item.versionDecision !== 'number' ||
          typeof item.empreinteIntegriteTechnique !== 'string'
        ) {
          return {
            ok: false,
            error:
              'Snapshot rejeté : un enregistrement de « qualificationDecisionSnapshots » est incomplet ou corrompu.'
          };
        }
      }
    }

    // Validation structurelle des collections Phase 5 (Employés en poste)
    if (descriptor.name === 'employees' && Array.isArray(value)) {
      for (const item of value) {
        if (
          !isPlainObject(item) ||
          typeof item.id !== 'string' ||
          typeof item.matricule !== 'string' ||
          typeof item.nom !== 'string' ||
          typeof item.prenom !== 'string' ||
          typeof item.siteId !== 'string'
        ) {
          return {
            ok: false,
            error: 'Snapshot rejeté : un enregistrement de « employees » est incomplet ou corrompu.'
          };
        }
      }
    }

    if (descriptor.name === 'employeeCompetencyAssessments' && Array.isArray(value)) {
      for (const item of value) {
        if (
          !isPlainObject(item) ||
          typeof item.id !== 'string' ||
          typeof item.employeeId !== 'string' ||
          typeof item.competencyId !== 'string' ||
          typeof item.versionEvaluation !== 'number' ||
          typeof item.dateEvaluation !== 'string'
        ) {
          return {
            ok: false,
            error:
              'Snapshot rejeté : un enregistrement de « employeeCompetencyAssessments » est incomplet ou corrompu.'
          };
        }
      }
    }

    if (descriptor.name === 'employeePosteQualifications' && Array.isArray(value)) {
      for (const item of value) {
        if (
          !isPlainObject(item) ||
          typeof item.id !== 'string' ||
          typeof item.employeeId !== 'string' ||
          typeof item.workstationId !== 'string' ||
          typeof item.statut !== 'string'
        ) {
          return {
            ok: false,
            error:
              'Snapshot rejeté : un enregistrement de « employeePosteQualifications » est incomplet ou corrompu.'
          };
        }
      }
    }

    // Validation structurelle des collections Phase 6 (Alertes internes)
    if (descriptor.name === 'alertRules' && Array.isArray(value)) {
      for (const item of value) {
        if (
          !isPlainObject(item) ||
          typeof item.id !== 'string' ||
          typeof item.code !== 'string' ||
          typeof item.cible !== 'string' ||
          !Array.isArray(item.offsetsDays)
        ) {
          return {
            ok: false,
            error: 'Snapshot rejeté : un enregistrement de « alertRules » est incomplet ou corrompu.'
          };
        }
      }
    }

    if (descriptor.name === 'competencyAlerts' && Array.isArray(value)) {
      for (const item of value) {
        if (
          !isPlainObject(item) ||
          typeof item.id !== 'string' ||
          typeof item.functionalKey !== 'string' ||
          typeof item.targetType !== 'string' ||
          typeof item.dueDate !== 'string' ||
          typeof item.status !== 'string'
        ) {
          return {
            ok: false,
            error:
              'Snapshot rejeté : un enregistrement de « competencyAlerts » est incomplet ou corrompu.'
          };
        }
      }
    }

    // Validation structurelle de la collection Phase 7 (Lots CSV SAP)
    if (descriptor.name === 'sapCsvBatches' && Array.isArray(value)) {
      for (const item of value) {
        if (
          !isPlainObject(item) ||
          typeof item.id !== 'string' ||
          typeof item.type !== 'string' ||
          typeof item.empreinteContenu !== 'string' ||
          typeof item.statut !== 'string'
        ) {
          return {
            ok: false,
            error:
              'Snapshot rejeté : un enregistrement de « sapCsvBatches » est incomplet ou corrompu.'
          };
        }
      }
    }

    presentCollections.push(descriptor.name);
  }

  const detectedVersion =
    typeof snapshot.schemaVersion === 'number'
      ? snapshot.schemaVersion
      : typeof snapshot.version === 'string' && snapshot.version.includes('v10')
      ? 10
      : typeof snapshot.version === 'string' && snapshot.version.includes('v9')
      ? 9
      : typeof snapshot.version === 'string' && snapshot.version.includes('v8')
      ? 8
      : typeof snapshot.version === 'string' && snapshot.version.includes('v7')
      ? 7
      : typeof snapshot.version === 'string' && snapshot.version.includes('v6')
      ? 6
      : typeof snapshot.version === 'string' && snapshot.version.includes('v5')
      ? 5
      : typeof snapshot.version === 'string' && snapshot.version.includes('v4')
      ? 4
      : typeof snapshot.version === 'string' && snapshot.version.includes('v3')
      ? 3
      : typeof snapshot.version === 'string' && snapshot.version.includes('v2')
      ? 2
      : 1;

  return {
    ok: true,
    validated: {
      schemaVersion: detectedVersion,
      parsed,
      presentCollections,
      missingCollections
    }
  };
}
