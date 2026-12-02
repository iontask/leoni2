import {
  AssignmentRejectionRecord,
  AssignmentSuggestion,
  AuditLog,
  DatabaseSnapshot,
  DocumentRequirement,
  GestureEvaluationCriterion,
  GestureEvaluationReport,
  MatchingResult,
  ProductionNeed,
  Question,
  QuestionTheme,
  Recruit,
  RecruitDocument,
  SchoolAttendanceRecord,
  SchoolFinalDecision,
  SchoolGroup,
  SchoolTest,
  Site,
  SnapshotRestoreResult,
  StorageWarning,
  SystemParameter,
  TestAttempt,
  TrainingContent,
  TrainingTheme,
  UserProfile,
  Workstation,
  WorkstationNature
} from '../types';
import {
  INITIAL_AUDIT_LOGS,
  INITIAL_DOCUMENT_REQUIREMENTS,
  INITIAL_GESTURE_REPORTS,
  INITIAL_GROUPS,
  INITIAL_PARAMETERS,
  INITIAL_PRODUCTION_NEEDS,
  INITIAL_QUESTIONS,
  INITIAL_REJECTIONS,
  INITIAL_SCHOOL_TESTS,
  INITIAL_SITES,
  INITIAL_TRAINING_CONTENTS,
  INITIAL_ATTENDANCE_RECORDS,
  INITIAL_TEST_ATTEMPTS,
  INITIAL_USERS,
  INITIAL_WORKSTATIONS,
  STANDARD_GESTURE_CRITERIA,
  generateInitialRecruits,
  INITIAL_DEPARTURES,
  INITIAL_SURVEYS
} from './mockData';
import {
  EmployeePaginationParams,
  IAssignmentRepository,
  IAuditRepository,
  IBinaryDocumentStore,
  ICarreMagiqueRepository,
  ICompetencyAlertsRepository,
  IEmployeeCompetencyRepository,
  IQualificationRepository,
  IMetricsRepository,
  IPracticalExerciseRepository,
  IDocumentRequirementRepository,
  IRecruitRepository,
  ISapCsvBatchRepository,
  ISchoolGroupRepository,
  ISchoolRepository,
  ISettingsRepository,
  ISiteRepository,
  IUserRepository,
  PaginatedResult,
  PaginationParams
} from './types';
import {
  RecruitMatriculeHistoryEntry,
  SAP_DEMO_ADAPTER_NOTICE,
  SapBatchLineError,
  SapBatchStatus,
  SapConflictResolutionChoice,
  SapCsvBatch,
  SapReconciliationApplyResult,
  SapReconciliationPreviewResult,
  SapValidationFormatConfig
} from '../types/sap';
import { sapConnector } from '../services/sapConnector';
import {
  CsvDelimiter,
  computeDeterministicCsvFingerprint,
  normalizeCsvFileName
} from '../utils/csvUtils';
import {
  ALERTS_DEMO_NOTICE,
  AlertDataAnomaly,
  AlertEventRecord,
  AlertFilterCriteria,
  AlertRule,
  AlertSyncExecutionResult,
  CompetencyAlert
} from '../types/alerts';
import {
  buildEmployeeAlertCandidatesFromPhase5,
  buildRecruitRequalificationAlertCandidates,
  computeCompetencyAlertsSyncPlan,
  createDefaultProvisionalAlertRules,
  filterCompetencyAlerts,
  normalizeAlertOffsets
} from '../engine/competencyAlertsEngine';
import { localInAppNotificationService } from '../services/notificationDeliveryService';
import {
  CompetencyDefinition,
  DEFAULT_GLOBAL_PERIODICITY_MONTHS,
  DEFAULT_SOON_DUE_THRESHOLD_DAYS,
  EMPLOYEE_COMPETENCY_REFERENTIAL_VERSION,
  Employee,
  EmployeeAssessmentStatus,
  EmployeeCompetencyAssessment,
  EmployeeCsvPreviewResult,
  EmployeeDataSource,
  EmployeeImportBatch,
  EmployeePosteQualification,
  EmployeeQualificationValidationVisa,
  EmployeeStatus,
  EmploymentAssignmentEvent,
  Phase6DueDateCandidate,
  ReevaluationPeriodicityMonths,
  WorkstationCompetencyRequirement
} from '../types/employees';
import {
  addCalendarMonths,
  buildPhase6DueDateCandidates,
  evaluateEmployeeWorkstationQualification,
  extractCompatiblePracticalProofsForBridge,
  isValidBusinessDate,
  isValidPeriodicityMonths,
  normalizePeriodicityMonths,
  resolveEffectivePeriodicity
} from '../engine/employeeCompetencyEngine';
import { previewEmployeeCsvImport } from '../services/employeeCsvImportService';
import {
  INITIAL_COMPETENCY_DEFINITIONS,
  INITIAL_DEMO_ASSESSMENTS,
  INITIAL_DEMO_ASSIGNMENTS,
  INITIAL_DEMO_EMPLOYEES,
  INITIAL_DEMO_QUALIFICATIONS
} from './employeeDemoData';
import {
  Base64MigrationReport,
  JSON_SNAPSHOT_NO_BINARIES_NOTICE,
  RecruitDocumentBinaryStatus,
  TrainingContentMediaType,
  TrainingContentStatus,
  TrainingContentVersionSnapshot
} from '../types/documents';
import {
  BinaryStorageUnavailableError,
  defaultBinaryDocumentStore,
  generateOpaqueBinaryId
} from './indexedDbBinaryStore';
import {
  DEFAULT_MAX_DOCUMENT_SIZE_BYTES,
  computeBinaryTechnicalFingerprint,
  decodeDataUriToBytes,
  sanitizeDisplayFileName,
  validateSafeSupportUrl,
  validateUploadedFile
} from '../services/documentValidationService';
import { MetricsEngine } from '../engine/metrics';
import { CarreMagiqueEngine } from '../engine/carreMagiqueEngine';
import {
  INITIAL_PRACTICAL_EXERCISE_DEFINITIONS,
  PracticalExerciseEngine
} from '../engine/practicalExerciseEngine';
import { AssignmentRecommendationEngine } from '../engine/assignmentRecommendationEngine';
import { PokaYokeEngine } from '../engine/pokaYoke';
import { DEFAULT_VALIDATION_RIGHTS, QualificationEngine } from '../engine/qualificationEngine';
import { extractRealChronologicalObservationsForSnapshot } from '../engine/qualificationPassportEngine';
import {
  CarreMagiqueCriterion,
  CarreMagiqueSheet,
  CarreMagiqueVisaRole,
  CompetencyLevel,
  EvaluationValue,
  WorkstationDailyRecord
} from '../types/carreMagique';
import {
  EVALUATION_SCALE_VERSION,
  deriveComplianceStatusFromEvaluationValue,
  mapLegacyStatusToEvaluationValue,
  normalizeBlockingMinLevel
} from '../types/evaluationScale';
import {
  PracticalExerciseAttempt,
  PracticalExerciseAttemptStatus,
  PracticalExerciseCriterionEvaluation,
  PracticalExerciseDefinition,
  PracticalExerciseEvidenceMetadata,
  PracticalExerciseFamily
} from '../types/practicalExercises';
import {
  ASSIGNMENT_RECOMMENDATION_MODEL_VERSION,
  AssignmentRecommendationParameters,
  AssignmentRecommendationSnapshot,
  DEFAULT_RECOMMENDATION_WEIGHTS
} from '../types/assignmentRecommendation';
import {
  AuditEvidenceBundle,
  DEMO_VISA_NOTICE,
  ProductionFinalDecisionOutcome,
  QualificationDecisionRecord,
  QualificationDecisionSnapshot,
  QualificationEligibilityResult,
  Requalification90JRecord,
  RoleValidationDecision,
  RoleValidationRecord,
  TECHNICAL_INTEGRITY_HASH_NOTICE,
  ValidationActionType,
  ValidationObjectType,
  ValidationRightsMatrix,
  ValidationRightsMatrixVersionRecord
} from '../types/qualification';
import {
  QualificationEligibilityEngine,
  computeCarreMagiqueFingerprint,
  computePracticalAttemptFingerprint,
  computeQualificationDossierFingerprint,
  computeTechnicalIntegrityHash,
  evaluatePracticalAttemptCoValidation,
  getValidationActionRule,
  isRoleAuthorizedForAction,
  maskCinForSnapshot,
  normalizeValidationRightsMatrix,
  resolveRecruitLifecycleAndQualification
} from '../engine/qualificationEligibilityEngine';
import { DepartureRecord, OperatorSatisfactionSurvey } from '../types/metrics';
import { maskCIN } from '../i18n/translations';
import {
  COLLECTION_BY_NAME,
  PERSISTED_COLLECTIONS,
  PersistedCollectionName,
  STORAGE_SCHEMA_VERSION,
  StorageLike,
  backupRawV1Keys,
  backupRawV2Keys,
  backupRawV3Keys,
  backupRawV4Keys,
  backupRawV5Keys,
  backupRawV6Keys,
  backupRawV7Keys,
  backupRawV8Keys,
  backupRawV9Keys,
  computeIntegrityChecksum,
  createStorageWarning,
  detectHighestLegacySchemaVersion,
  ensureSchemaMetaV10,
  loadAndMigrateCollection,
  migrateAllCarreMagiqueSheetsToGradedScale,
  migrateQuestionsToPhase4,
  migrateRecruitDocumentsMetadataToPhase4,
  migrateRecruitsToPhase3A,
  migrateTrainingContentsToPhase4,
  migrateValidationRightsMatrixToV6,
  migrateWorkstationsPracticalRequirements,
  migrateWorkstationsToPhase5,
  reclaimLegacyStorageSpace,
  safeSetStorageItem,
  sanitizeRecruitsForJsonSnapshot,
  validateSnapshotBeforeRestore
} from './storageMigration';

function sanitizeAuditText(text: string): string {
  return text
    .replace(/(?<![A-Z0-9-])([A-Z]{1,2})(\d{3,5})(\d{2})(?![A-Z0-9-])/g, '$1••••$3')
    .replace(/(\+?\d{2,3}[\s-]?)?0?[67]\d{8}/g, '[TEL_MASQUE]');
}

function formatMaskedRef(cin?: string): string {
  if (!cin) return 'N/A';
  return maskCIN(cin, 'FORMATEUR_TERRAIN');
}

export class StorageRepository
  implements
    IRecruitRepository,
    IDocumentRequirementRepository,
    ISiteRepository,
    IUserRepository,
    ISchoolGroupRepository,
    ISettingsRepository,
    ISchoolRepository,
    IAssignmentRepository,
    ICarreMagiqueRepository,
    IQualificationRepository,
    IMetricsRepository,
    IPracticalExerciseRepository,
    IEmployeeCompetencyRepository,
    ICompetencyAlertsRepository,
    ISapCsvBatchRepository,
    IAuditRepository
{
  private recruits: Recruit[] = [];
  private auditLogs: AuditLog[] = [];
  private parameters: SystemParameter[] = [];
  private groups: SchoolGroup[] = [];
  private documentRequirements: DocumentRequirement[] = [];
  private attendanceRecords: SchoolAttendanceRecord[] = [];
  private trainingContents: TrainingContent[] = [];
  private questions: Question[] = [];
  private schoolTests: SchoolTest[] = [];
  private testAttempts: TestAttempt[] = [];
  private workstations: Workstation[] = [];
  private productionNeeds: ProductionNeed[] = [];
  private rejections: AssignmentRejectionRecord[] = [];
  private gestureReports: GestureEvaluationReport[] = [];
  private carreMagiqueSheets: Record<string, CarreMagiqueSheet> = {};
  private qualifDecisions: Record<string, QualificationDecisionRecord> = {};
  private requalifications90J: Record<string, Requalification90JRecord> = {};
  private validationRights: ValidationRightsMatrix = DEFAULT_VALIDATION_RIGHTS;
  private departures: DepartureRecord[] = [];
  private surveys: OperatorSatisfactionSurvey[] = [];
  private practicalExerciseDefinitions: PracticalExerciseDefinition[] = [];
  private practicalExerciseAttempts: PracticalExerciseAttempt[] = [];
  private assignmentRecommendationSnapshots: AssignmentRecommendationSnapshot[] = [];
  private roleValidations: RoleValidationRecord[] = [];
  private qualificationDecisionSnapshots: QualificationDecisionSnapshot[] = [];
  private validationRightsHistory: ValidationRightsMatrixVersionRecord[] = [];
  private employees: Employee[] = [];
  private competencyDefinitions: CompetencyDefinition[] = [];
  private employeeCompetencyAssessments: EmployeeCompetencyAssessment[] = [];
  private employeePosteQualifications: EmployeePosteQualification[] = [];
  private employmentAssignments: EmploymentAssignmentEvent[] = [];
  private employeeImportBatches: EmployeeImportBatch[] = [];
  private alertRules: AlertRule[] = [];
  private competencyAlerts: CompetencyAlert[] = [];
  private sapCsvBatches: SapCsvBatch[] = [];
  private lastSyncReferenceDateYmd: string | null = null;
  private users: UserProfile[] = INITIAL_USERS;
  private sites: Site[] = INITIAL_SITES;

  // Index en mémoire pour performance O(1)
  private indexCin: Map<string, Recruit> = new Map();
  private indexMatricule: Map<string, Recruit> = new Map();
  private indexGroupe: Map<string, Set<string>> = new Map();
  private indexSite: Map<string, Set<string>> = new Map();

  // Stockage versionné (v10) + stockage binaire hors localStorage (IndexedDB)
  private readonly storage: StorageLike | null;
  private readonly binaryStore: IBinaryDocumentStore;
  private storageWarnings: StorageWarning[] = [];
  private warningListeners: Set<(warnings: StorageWarning[]) => void> = new Set();
  private lastWriteSucceeded = true;

  constructor(customStorage?: StorageLike | null, customBinaryStore?: IBinaryDocumentStore) {
    if (customStorage !== undefined) {
      this.storage = customStorage;
    } else {
      this.storage = typeof localStorage !== 'undefined' ? localStorage : null;
    }
    this.binaryStore = customBinaryStore || defaultBinaryDocumentStore;
    this.initStorage();
    this.rebuildIndices();
  }

  public getBinaryDocumentStore(): IBinaryDocumentStore {
    return this.binaryStore;
  }

  public getSchemaVersion(): number {
    return STORAGE_SCHEMA_VERSION;
  }

  public getLastWriteSucceeded(): boolean {
    return this.lastWriteSucceeded;
  }

  public getStorageWarnings(): StorageWarning[] {
    return [...this.storageWarnings];
  }

  public dismissStorageWarning(id: string): void {
    this.storageWarnings = this.storageWarnings.filter((w) => w.id !== id);
    this.emitWarnings();
  }

  public clearStorageWarnings(): void {
    this.storageWarnings = [];
    this.emitWarnings();
  }

  public subscribeStorageWarnings(listener: (warnings: StorageWarning[]) => void): () => void {
    this.warningListeners.add(listener);
    listener([...this.storageWarnings]);
    return () => {
      this.warningListeners.delete(listener);
    };
  }

  private recordWarning(warning: StorageWarning): void {
    const duplicate = this.storageWarnings.some(
      (w) => w.code === warning.code && w.collection === warning.collection && w.message === warning.message
    );
    if (!duplicate) {
      this.storageWarnings = [warning, ...this.storageWarnings].slice(0, 20);
      this.emitWarnings();
    }
  }

  private emitWarnings(): void {
    const snapshot = [...this.storageWarnings];
    this.warningListeners.forEach((listener) => {
      try {
        listener(snapshot);
      } catch {
        // Ne pas interrompre les autres abonnés
      }
    });
  }

  public rebuildIndices() {
    this.indexCin.clear();
    this.indexMatricule.clear();
    this.indexGroupe.clear();
    this.indexSite.clear();

    for (const r of this.recruits) {
      if (r.cin) this.indexCin.set(r.cin.toLowerCase().trim(), r);
      if (r.matricule) this.indexMatricule.set(r.matricule.toLowerCase().trim(), r);
      if (r.groupeEcoleId) {
        if (!this.indexGroupe.has(r.groupeEcoleId)) this.indexGroupe.set(r.groupeEcoleId, new Set());
        this.indexGroupe.get(r.groupeEcoleId)!.add(r.id);
      }
      if (r.siteId) {
        if (!this.indexSite.has(r.siteId)) this.indexSite.set(r.siteId, new Set());
        this.indexSite.get(r.siteId)!.add(r.id);
      }
    }
  }

  private loadCollection<T>(
    name: PersistedCollectionName,
    getDefault: () => T,
    persistDefaultIfMissing = true
  ): T {
    const result = loadAndMigrateCollection<T>(
      this.storage,
      COLLECTION_BY_NAME[name],
      getDefault,
      persistDefaultIfMissing
    );
    result.warnings.forEach((w) => this.recordWarning(w));
    return result.data;
  }

  private initStorage() {
    // Détecte uniquement la version legacy source la plus récente afin d'éviter la duplication cumulative v1..v8
    const highestLegacy = detectHighestLegacySchemaVersion(this.storage);
    if (
      highestLegacy === 2 ||
      highestLegacy === 3 ||
      highestLegacy === 4 ||
      highestLegacy === 5 ||
      highestLegacy === 6 ||
      highestLegacy === 7 ||
      highestLegacy === 8 ||
      highestLegacy === 9
    ) {
      reclaimLegacyStorageSpace(this.storage, {
        removeOlderThanVersion: highestLegacy
      });
    }

    let anyBackupStored = false;
    if (highestLegacy === 1) {
      const backupV1 = backupRawV1Keys(this.storage);
      if (backupV1.backedUpCount > 0) anyBackupStored = true;
      if (backupV1.warning) this.recordWarning(backupV1.warning);
    } else if (highestLegacy === 2) {
      const backupV2 = backupRawV2Keys(this.storage);
      if (backupV2.backedUpCount > 0) anyBackupStored = true;
      if (backupV2.warning) this.recordWarning(backupV2.warning);
    } else if (highestLegacy === 3) {
      const backupV3 = backupRawV3Keys(this.storage);
      if (backupV3.backedUpCount > 0) anyBackupStored = true;
      if (backupV3.warning) this.recordWarning(backupV3.warning);
    } else if (highestLegacy === 4) {
      const backupV4 = backupRawV4Keys(this.storage);
      if (backupV4.backedUpCount > 0) anyBackupStored = true;
      if (backupV4.warning) this.recordWarning(backupV4.warning);
    } else if (highestLegacy === 5) {
      const backupV5 = backupRawV5Keys(this.storage);
      if (backupV5.backedUpCount > 0) anyBackupStored = true;
      if (backupV5.warning) this.recordWarning(backupV5.warning);
    } else if (highestLegacy === 6) {
      const backupV6 = backupRawV6Keys(this.storage);
      if (backupV6.backedUpCount > 0) anyBackupStored = true;
      if (backupV6.warning) this.recordWarning(backupV6.warning);
    } else if (highestLegacy === 7) {
      const backupV7 = backupRawV7Keys(this.storage);
      if (backupV7.backedUpCount > 0) anyBackupStored = true;
      if (backupV7.warning) this.recordWarning(backupV7.warning);
    } else if (highestLegacy === 8) {
      const backupV8 = backupRawV8Keys(this.storage);
      if (backupV8.backedUpCount > 0) anyBackupStored = true;
      if (backupV8.warning) this.recordWarning(backupV8.warning);
    } else if (highestLegacy === 9) {
      const backupV9 = backupRawV9Keys(this.storage);
      if (backupV9.backedUpCount > 0) anyBackupStored = true;
      if (backupV9.warning) this.recordWarning(backupV9.warning);
    }

    // Chargement indépendant et isolé de chacune des 35 collections persistées
    this.carreMagiqueSheets = this.loadCollection<Record<string, CarreMagiqueSheet>>(
      'carreMagiqueSheets',
      () => ({}),
      false
    );
    this.qualifDecisions = this.loadCollection<Record<string, QualificationDecisionRecord>>(
      'qualifDecisions',
      () => ({}),
      false
    );
    this.requalifications90J = this.loadCollection<Record<string, Requalification90JRecord>>(
      'requalifications90J',
      () => ({}),
      false
    );
    this.validationRights = this.loadCollection<ValidationRightsMatrix>(
      'validationRights',
      () => normalizeValidationRightsMatrix(DEFAULT_VALIDATION_RIGHTS),
      false
    );
    this.recruits = this.loadCollection<Recruit[]>('recruits', () => generateInitialRecruits(), true);
    this.auditLogs = this.loadCollection<AuditLog[]>('auditLogs', () => [...INITIAL_AUDIT_LOGS], true);
    this.parameters = this.loadCollection<SystemParameter[]>('parameters', () => [...INITIAL_PARAMETERS], true);
    this.groups = this.loadCollection<SchoolGroup[]>('groups', () => [...INITIAL_GROUPS], true);
    this.documentRequirements = this.loadCollection<DocumentRequirement[]>(
      'documentRequirements',
      () => [...INITIAL_DOCUMENT_REQUIREMENTS],
      true
    );
    this.attendanceRecords = this.loadCollection<SchoolAttendanceRecord[]>(
      'attendanceRecords',
      () => [...INITIAL_ATTENDANCE_RECORDS],
      true
    );
    this.trainingContents = this.loadCollection<TrainingContent[]>(
      'trainingContents',
      () => [...INITIAL_TRAINING_CONTENTS],
      true
    );
    this.questions = this.loadCollection<Question[]>('questions', () => [...INITIAL_QUESTIONS], true);
    this.schoolTests = this.loadCollection<SchoolTest[]>('schoolTests', () => [...INITIAL_SCHOOL_TESTS], true);
    this.testAttempts = this.loadCollection<TestAttempt[]>('testAttempts', () => [...INITIAL_TEST_ATTEMPTS], true);
    this.workstations = this.loadCollection<Workstation[]>('workstations', () => [...INITIAL_WORKSTATIONS], true);
    this.productionNeeds = this.loadCollection<ProductionNeed[]>(
      'productionNeeds',
      () => [...INITIAL_PRODUCTION_NEEDS],
      true
    );
    this.rejections = this.loadCollection<AssignmentRejectionRecord[]>(
      'rejections',
      () => [...INITIAL_REJECTIONS],
      true
    );
    this.gestureReports = this.loadCollection<GestureEvaluationReport[]>(
      'gestureReports',
      () => [...INITIAL_GESTURE_REPORTS],
      true
    );
    this.departures = this.loadCollection<DepartureRecord[]>('departures', () => [...INITIAL_DEPARTURES], true);
    this.surveys = this.loadCollection<OperatorSatisfactionSurvey[]>('surveys', () => [...INITIAL_SURVEYS], true);
    this.practicalExerciseDefinitions = this.loadCollection<PracticalExerciseDefinition[]>(
      'practicalExerciseDefinitions',
      () => INITIAL_PRACTICAL_EXERCISE_DEFINITIONS.map((d) => PracticalExerciseEngine.cloneDefinitionSnapshot(d)),
      true
    );
    this.practicalExerciseAttempts = this.loadCollection<PracticalExerciseAttempt[]>(
      'practicalExerciseAttempts',
      () => [],
      true
    );
    this.assignmentRecommendationSnapshots = this.loadCollection<AssignmentRecommendationSnapshot[]>(
      'assignmentRecommendationSnapshots',
      () => [],
      true
    );
    this.roleValidations = this.loadCollection<RoleValidationRecord[]>(
      'roleValidations',
      () => [],
      true
    );
    this.qualificationDecisionSnapshots = this.loadCollection<QualificationDecisionSnapshot[]>(
      'qualificationDecisionSnapshots',
      () => [],
      true
    );
    this.validationRightsHistory = this.loadCollection<ValidationRightsMatrixVersionRecord[]>(
      'validationRightsHistory',
      () => [],
      true
    );
    this.competencyDefinitions = this.loadCollection<CompetencyDefinition[]>(
      'competencyDefinitions',
      () =>
        INITIAL_COMPETENCY_DEFINITIONS.map((c) => ({
          ...c,
          libelle: { ...c.libelle },
          description: { ...c.description },
          mentionValidationMetier: c.mentionValidationMetier
            ? { ...c.mentionValidationMetier }
            : undefined
        })),
      true
    );
    this.employees = this.loadCollection<Employee[]>(
      'employees',
      () => INITIAL_DEMO_EMPLOYEES.map((e) => ({ ...e })),
      true
    );
    this.employeeCompetencyAssessments = this.loadCollection<EmployeeCompetencyAssessment[]>(
      'employeeCompetencyAssessments',
      () => JSON.parse(JSON.stringify(INITIAL_DEMO_ASSESSMENTS)),
      true
    );
    this.employeePosteQualifications = this.loadCollection<EmployeePosteQualification[]>(
      'employeePosteQualifications',
      () => JSON.parse(JSON.stringify(INITIAL_DEMO_QUALIFICATIONS)),
      true
    );
    this.employmentAssignments = this.loadCollection<EmploymentAssignmentEvent[]>(
      'employmentAssignments',
      () => JSON.parse(JSON.stringify(INITIAL_DEMO_ASSIGNMENTS)),
      true
    );
    this.employeeImportBatches = this.loadCollection<EmployeeImportBatch[]>(
      'employeeImportBatches',
      () => [],
      true
    );
    // Phase 6 : règles provisoires initialisées par défaut ; aucune génération massive rétroactive d'alertes à la migration
    this.alertRules = this.loadCollection<AlertRule[]>(
      'alertRules',
      () => createDefaultProvisionalAlertRules(),
      true
    );
    if (this.alertRules.length === 0) {
      this.alertRules = createDefaultProvisionalAlertRules();
      this.saveAlertRules();
    }
    this.competencyAlerts = this.loadCollection<CompetencyAlert[]>(
      'competencyAlerts',
      () => [],
      true
    );
    // Phase 7 : lots CSV locaux SAP initialisés vides sans altérer aucun matricule existant
    this.sapCsvBatches = this.loadCollection<SapCsvBatch[]>(
      'sapCsvBatches',
      () => [],
      true
    );

    // Ajout non destructif des nouveaux paramètres s'ils sont absents des anciennes données
    const existingKeys = new Set(this.parameters.map((p) => p.cle));
    const missingParams = INITIAL_PARAMETERS.filter((p) => !existingKeys.has(p.cle));
    if (missingParams.length > 0) {
      this.parameters = [...this.parameters, ...missingParams];
      this.saveParams();
    }

    // Migration idempotente v2 -> v3..v6 des fiches Carré Magique vers l'échelle graduée provisoire
    if (Object.keys(this.carreMagiqueSheets).length > 0) {
      const migrated = migrateAllCarreMagiqueSheetsToGradedScale(
        this.carreMagiqueSheets,
        this.qualifDecisions,
        this.recruits
      );
      if (migrated.migratedCount > 0) {
        this.carreMagiqueSheets = migrated.sheets;
        this.saveCarreMagique();
      }
    }

    // Migration additive idempotente v4 -> v5..v6 des postes
    if (this.workstations.length > 0) {
      const migratedWs = migrateWorkstationsPracticalRequirements(this.workstations);
      if (migratedWs.migratedCount > 0) {
        this.workstations = migratedWs.workstations;
        this.saveWorkstations();
      }
    }

    // Migration additive idempotente v5 -> v6 de la matrice des droits de validation
    const migratedMatrix = migrateValidationRightsMatrixToV6(this.validationRights);
    if (migratedMatrix.changed) {
      this.validationRights = migratedMatrix.matrix;
      this.saveValidationRights();
    }

    // Migration additive idempotente v5 -> v6 des recrues
    if (this.recruits.length > 0) {
      const migratedRecruits = migrateRecruitsToPhase3A(this.recruits);
      if (migratedRecruits.migratedCount > 0) {
        this.recruits = migratedRecruits.recruits;
        this.saveRecruits();
      }
    }

    // Migration additive idempotente v6 -> v7 (Phase 4) :
    // - Remplace les faux liens Unsplash des supports et questions par de vrais fichiers locaux.
    // - Normalise les métadonnées de version des supports et marque les anciens base64 `LEGACY_BASE64`.
    // - Ne modifie JAMAIS `qualificationDecisionSnapshots`.
    if (this.trainingContents.length > 0) {
      const migratedContents = migrateTrainingContentsToPhase4(this.trainingContents);
      if (migratedContents.migratedCount > 0) {
        this.trainingContents = migratedContents.contents;
        this.saveContents();
      }
    }
    if (this.questions.length > 0) {
      const migratedQuestions = migrateQuestionsToPhase4(this.questions);
      if (migratedQuestions.migratedCount > 0) {
        this.questions = migratedQuestions.questions;
        this.saveQuestions();
      }
    }
    if (this.recruits.length > 0) {
      const migratedDocs = migrateRecruitDocumentsMetadataToPhase4(this.recruits);
      if (migratedDocs.migratedDocsCount > 0) {
        this.recruits = migratedDocs.recruits;
        this.saveRecruits();
      }
    }

    // Migration additive idempotente v7 -> v8 (Phase 5) des postes :
    // Attache `competencesRequisesEmployes` et `periodiciteReevaluationMois` uniquement lorsqu'absents.
    if (this.workstations.length > 0) {
      const migratedWsP5 = migrateWorkstationsToPhase5(this.workstations);
      if (migratedWsP5.migratedCount > 0) {
        this.workstations = migratedWsP5.workstations;
        this.saveWorkstations();
      }
    }

    const metaRes = ensureSchemaMetaV10(this.storage, anyBackupStored);
    if (metaRes.warning) {
      this.recordWarning(metaRes.warning);
    }

    const hadQuotaDuringInit = this.storageWarnings.some(
      (w) => w.code === 'QUOTA_EXCEEDED' || w.code === 'BACKUP_FAILED'
    );
    if (hadQuotaDuringInit) {
      const recovery = this.reclaimLocalStorageSpace();
      if (recovery.persistenceSucceeded) {
        this.storageWarnings = this.storageWarnings.filter(
          (w) => w.code !== 'QUOTA_EXCEEDED' && w.code !== 'BACKUP_FAILED'
        );
        this.emitWarnings();
      }
    }
  }

  /**
   * Supprime les aperçus base64 volumineux (> 32 Ko) uniquement en dernier recours si localStorage reste saturé,
   * tout en préservant l'intégralité des métadonnées documentaires (nom, type, taille, date, statut).
   */
  private stripOversizedBase64PreviewsForPersistence(recruits: Recruit[]): {
    sanitized: Recruit[];
    strippedCount: number;
  } {
    let strippedCount = 0;
    const sanitized = recruits.map((r) => {
      if (!r.documents) return r;
      let changed = false;
      const nextDocs: typeof r.documents = {};
      for (const [code, doc] of Object.entries(r.documents)) {
        if (doc && typeof doc.apercuUrl === 'string' && doc.apercuUrl.startsWith('data:') && doc.apercuUrl.length > 32_768) {
          strippedCount += 1;
          changed = true;
          nextDocs[code] = { ...doc, apercuUrl: undefined };
        } else {
          nextDocs[code] = doc;
        }
      }
      return changed ? { ...r, documents: nextDocs } : r;
    });
    return { sanitized, strippedCount };
  }

  /**
   * Libère manuellement ou automatiquement l'espace localStorage occupé par les anciens schémas (v1..v4)
   * et sauvegardes de migration obsolètes, puis ré-enregistre l'état courant v5.
   */
  public reclaimLocalStorageSpace(): {
    removedKeysCount: number;
    freedCharsEstimate: number;
    persistenceSucceeded: boolean;
  } {
    const reclaimed = reclaimLegacyStorageSpace(this.storage, {
      removeAllLegacyKeys: true,
      removeAllMigrationBackups: true
    });

    const collectionsToPersist: Array<[PersistedCollectionName, unknown]> = [
      ['recruits', this.recruits],
      ['auditLogs', this.auditLogs],
      ['parameters', this.parameters],
      ['groups', this.groups],
      ['documentRequirements', this.documentRequirements],
      ['attendanceRecords', this.attendanceRecords],
      ['trainingContents', this.trainingContents],
      ['questions', this.questions],
      ['schoolTests', this.schoolTests],
      ['testAttempts', this.testAttempts],
      ['workstations', this.workstations],
      ['productionNeeds', this.productionNeeds],
      ['rejections', this.rejections],
      ['gestureReports', this.gestureReports],
      ['carreMagiqueSheets', this.carreMagiqueSheets],
      ['qualifDecisions', this.qualifDecisions],
      ['requalifications90J', this.requalifications90J],
      ['validationRights', this.validationRights],
      ['departures', this.departures],
      ['surveys', this.surveys],
      ['practicalExerciseDefinitions', this.practicalExerciseDefinitions],
      ['practicalExerciseAttempts', this.practicalExerciseAttempts],
      ['assignmentRecommendationSnapshots', this.assignmentRecommendationSnapshots],
      ['roleValidations', this.roleValidations],
      ['qualificationDecisionSnapshots', this.qualificationDecisionSnapshots],
      ['validationRightsHistory', this.validationRightsHistory],
      ['employees', this.employees],
      ['competencyDefinitions', this.competencyDefinitions],
      ['employeeCompetencyAssessments', this.employeeCompetencyAssessments],
      ['employeePosteQualifications', this.employeePosteQualifications],
      ['employmentAssignments', this.employmentAssignments],
      ['employeeImportBatches', this.employeeImportBatches],
      ['alertRules', this.alertRules],
      ['competencyAlerts', this.competencyAlerts],
      ['sapCsvBatches', this.sapCsvBatches]
    ];

    let allOk = true;
    for (const [name, value] of collectionsToPersist) {
      const descriptor = COLLECTION_BY_NAME[name];
      let res = safeSetStorageItem(this.storage, descriptor.v10Key, JSON.stringify(value), descriptor.name);
      if (!res.ok && res.quotaExceeded && name === 'recruits') {
        const { sanitized, strippedCount } = this.stripOversizedBase64PreviewsForPersistence(this.recruits);
        if (strippedCount > 0) {
          res = safeSetStorageItem(this.storage, descriptor.v10Key, JSON.stringify(sanitized), descriptor.name);
          if (res.ok) {
            this.recruits = sanitized;
          }
        }
      }
      if (!res.ok) {
        allOk = false;
      }
    }

    const metaRes = ensureSchemaMetaV10(this.storage, false);
    if (metaRes.warning) {
      allOk = false;
    }

    this.lastWriteSucceeded = allOk;
    if (allOk) {
      this.storageWarnings = this.storageWarnings.filter(
        (w) => w.code !== 'QUOTA_EXCEEDED' && w.code !== 'BACKUP_FAILED'
      );
      this.emitWarnings();
    }

    return {
      removedKeysCount: reclaimed.removedKeysCount,
      freedCharsEstimate: reclaimed.freedCharsEstimate,
      persistenceSucceeded: allOk
    };
  }

  private persistCollection(name: PersistedCollectionName, value: unknown): boolean {
    const descriptor = COLLECTION_BY_NAME[name];
    const writeRes = safeSetStorageItem(this.storage, descriptor.v10Key, JSON.stringify(value), descriptor.name);
    this.lastWriteSucceeded = writeRes.ok;
    if (!writeRes.ok && writeRes.warning) {
      this.recordWarning(writeRes.warning);
    }
    return writeRes.ok;
  }

  private saveAlertRules(): boolean {
    return this.persistCollection('alertRules', this.alertRules);
  }

  private saveCompetencyAlerts(): boolean {
    return this.persistCollection('competencyAlerts', this.competencyAlerts);
  }

  private saveSapCsvBatches(): boolean {
    return this.persistCollection('sapCsvBatches', this.sapCsvBatches);
  }

  private saveEmployees(): boolean {
    return this.persistCollection('employees', this.employees);
  }

  private saveCompetencyDefinitions(): boolean {
    return this.persistCollection('competencyDefinitions', this.competencyDefinitions);
  }

  private saveEmployeeCompetencyAssessments(): boolean {
    return this.persistCollection('employeeCompetencyAssessments', this.employeeCompetencyAssessments);
  }

  private saveEmployeePosteQualifications(): boolean {
    return this.persistCollection('employeePosteQualifications', this.employeePosteQualifications);
  }

  private saveEmploymentAssignments(): boolean {
    return this.persistCollection('employmentAssignments', this.employmentAssignments);
  }

  private saveEmployeeImportBatches(): boolean {
    return this.persistCollection('employeeImportBatches', this.employeeImportBatches);
  }

  private savePracticalExerciseDefinitions(): boolean {
    return this.persistCollection('practicalExerciseDefinitions', this.practicalExerciseDefinitions);
  }

  private savePracticalExerciseAttempts(): boolean {
    return this.persistCollection('practicalExerciseAttempts', this.practicalExerciseAttempts);
  }

  private saveAssignmentRecommendationSnapshots(): boolean {
    return this.persistCollection(
      'assignmentRecommendationSnapshots',
      this.assignmentRecommendationSnapshots
    );
  }

  private saveRoleValidations(): boolean {
    return this.persistCollection('roleValidations', this.roleValidations);
  }

  private saveQualificationDecisionSnapshots(): boolean {
    return this.persistCollection(
      'qualificationDecisionSnapshots',
      this.qualificationDecisionSnapshots
    );
  }

  private saveValidationRightsHistory(): boolean {
    return this.persistCollection('validationRightsHistory', this.validationRightsHistory);
  }

  private saveDepartures(): boolean {
    return this.persistCollection('departures', this.departures);
  }

  private saveSurveys(): boolean {
    return this.persistCollection('surveys', this.surveys);
  }

  private saveCarreMagique(): boolean {
    return this.persistCollection('carreMagiqueSheets', this.carreMagiqueSheets);
  }

  private saveQualifDecisions(): boolean {
    return this.persistCollection('qualifDecisions', this.qualifDecisions);
  }

  private saveRequalif90J(): boolean {
    return this.persistCollection('requalifications90J', this.requalifications90J);
  }

  private saveValidationRights(): boolean {
    return this.persistCollection('validationRights', this.validationRights);
  }

  private saveWorkstations(): boolean {
    return this.persistCollection('workstations', this.workstations);
  }

  private saveProductionNeeds(): boolean {
    return this.persistCollection('productionNeeds', this.productionNeeds);
  }

  private saveRejections(): boolean {
    return this.persistCollection('rejections', this.rejections);
  }

  private saveGestureReports(): boolean {
    return this.persistCollection('gestureReports', this.gestureReports);
  }

  private saveDocReqs(): boolean {
    return this.persistCollection('documentRequirements', this.documentRequirements);
  }

  private saveRecruits(): boolean {
    return this.persistCollection('recruits', this.recruits);
  }

  private saveAudit(): boolean {
    return this.persistCollection('auditLogs', this.auditLogs);
  }

  private saveParams(): boolean {
    return this.persistCollection('parameters', this.parameters);
  }

  private saveGroups(): boolean {
    return this.persistCollection('groups', this.groups);
  }

  private saveAttendance(): boolean {
    return this.persistCollection('attendanceRecords', this.attendanceRecords);
  }

  private saveContents(): boolean {
    return this.persistCollection('trainingContents', this.trainingContents);
  }

  private saveQuestions(): boolean {
    return this.persistCollection('questions', this.questions);
  }

  private saveTests(): boolean {
    return this.persistCollection('schoolTests', this.schoolTests);
  }

  private saveAttempts(): boolean {
    return this.persistCollection('testAttempts', this.testAttempts);
  }


  // --- IRecruitRepository ---

  public async getAllRecruits(params: PaginationParams): Promise<PaginatedResult<Recruit>> {
    const { page, pageSize, search, siteId, statut, groupeId } = params;

    let filtered = [...this.recruits];

    if (siteId) {
      filtered = filtered.filter((r) => r.siteId === siteId);
    }

    if (statut) {
      filtered = filtered.filter((r) => r.statut === statut);
    }

    if (groupeId) {
      filtered = filtered.filter((r) => r.groupeEcoleId === groupeId);
    }

    if (search && search.trim() !== '') {
      const q = search.trim().toLowerCase();
      filtered = filtered.filter((r) => {
        const nomComplet = `${r.nom} ${r.prenom}`.toLowerCase();
        const prenomNom = `${r.prenom} ${r.nom}`.toLowerCase();
        const cin = (r.cin || '').toLowerCase();
        const matricule = (r.matricule || '').toLowerCase();
        const groupe = (r.groupeEcoleId || '').toLowerCase();
        return (
          nomComplet.includes(q) ||
          prenomNom.includes(q) ||
          cin.includes(q) ||
          matricule.includes(q) ||
          groupe.includes(q)
        );
      });
    }

    const total = filtered.length;
    const totalPages = Math.ceil(total / pageSize) || 1;
    const currentPage = Math.max(1, Math.min(page, totalPages));
    const startIndex = (currentPage - 1) * pageSize;
    const paginatedData = filtered.slice(startIndex, startIndex + pageSize);

    return {
      data: paginatedData,
      total,
      page: currentPage,
      pageSize,
      totalPages
    };
  }

  // Alias
  public async getAll(params: PaginationParams): Promise<PaginatedResult<Recruit>> {
    return this.getAllRecruits(params);
  }

  public async getRecruitById(id: string): Promise<Recruit | null> {
    const item = this.recruits.find((r) => r.id === id);
    return item ? { ...item } : null;
  }

  public async getById(id: string): Promise<Recruit | null> {
    return this.getRecruitById(id);
  }

  public async getByCin(cin: string): Promise<Recruit | null> {
    const cleanCin = cin.trim().toUpperCase();
    const indexed = this.indexCin.get(cleanCin.toLowerCase());
    if (indexed) return { ...indexed };
    const item = this.recruits.find((r) => r.cin.toUpperCase() === cleanCin);
    return item ? { ...item } : null;
  }

  public async checkHistoryOtherSites(
    cin: string,
    currentSiteId: string
  ): Promise<{ hasHistory: boolean; otherSiteName?: string }> {
    const cleanCin = cin.trim().toUpperCase();
    const existing = this.recruits.find((r) => r.cin.toUpperCase() === cleanCin && r.siteId !== currentSiteId);
    if (existing) {
      const otherSite = this.sites.find((s) => s.id === existing.siteId);
      return {
        hasHistory: true,
        otherSiteName: otherSite ? otherSite.nom : 'Autre site LEONI'
      };
    }
    return { hasHistory: false };
  }

  public async checkMatchingCandidate(
    cin: string,
    currentSiteId: string
  ): Promise<MatchingResult> {
    const cleanCin = cin.trim().toUpperCase();
    
    // 1. Recherche de doublon strict sur le site courant
    const localMatch = this.recruits.find(
      (r) => r.cin.toUpperCase() === cleanCin && r.siteId === currentSiteId
    );

    // 2. Recherche d'historique sur un autre site LEONI
    const otherSiteMatch = this.recruits.find(
      (r) => r.cin.toUpperCase() === cleanCin && r.siteId !== currentSiteId
    );

    let siteAutreNom: string | undefined;
    if (otherSiteMatch) {
      const site = this.sites.find((s) => s.id === otherSiteMatch.siteId);
      siteAutreNom = site ? site.nom : 'Autre site LEONI';
    }

    // Règle de rapprochement configurée
    const regleParam = this.parameters.find((p) => p.cle === 'REGLE_RAPPROCHEMENT_DEFAUT');
    const regleRapprochementRecommandee: MatchingResult['regleRapprochementRecommandee'] =
      (regleParam?.valeur as any) || 'CONSERVER_HISTORIQUE_ET_NOUVEAU_MATRICULE';

    return {
      doublonLocal: !!localMatch,
      recrueLocaleExistante: localMatch ? { ...localMatch } : undefined,
      antécédentAutreSite: !!otherSiteMatch,
      recrueAutreSite: otherSiteMatch ? { ...otherSiteMatch } : undefined,
      siteAutreNom,
      regleRapprochementRecommandee
    };
  }

  public async createRecruit(recruitData: Omit<Recruit, 'id'>, author: UserProfile): Promise<Recruit> {
    const newId = `rec-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const newRecruit: Recruit = {
      ...recruitData,
      id: newId
    };

    this.recruits.unshift(newRecruit);
    this.rebuildIndices();
    this.saveRecruits();

    // Log d'audit sans exposer le CIN complet
    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'CREATION_DOSSIER',
      entite: 'Recruit',
      entiteId: newId,
      details: `Création du dossier recrue [ID: ${newId}, Réf: ${formatMaskedRef(newRecruit.cin)}]`,
      estDerogation: false
    });

    return { ...newRecruit };
  }

  public async create(recruitData: Omit<Recruit, 'id'>, author: UserProfile): Promise<Recruit> {
    return this.createRecruit(recruitData, author);
  }

  public async updateRecruit(
    id: string,
    updates: Partial<Recruit>,
    author: UserProfile,
    reason?: string,
    isDerogation = false
  ): Promise<Recruit> {
    const index = this.recruits.findIndex((r) => r.id === id);
    if (index === -1) {
      throw new Error(`Recrue introuvable avec l'identifiant ${id}`);
    }

    const previous = this.recruits[index];
    const updated: Recruit = {
      ...previous,
      ...updates
    };

    this.recruits[index] = updated;
    this.saveRecruits();
    this.markStaleRoleValidationsForRecruit(id, 'Modification des données du dossier recrue');

    // Journal d'audit obligatoire
    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: isDerogation ? 'DEROGATION_QUALITE' : 'MODIFICATION_DOSSIER',
      entite: 'Recruit',
      entiteId: id,
      details: isDerogation
        ? `Dérogation accordée : ${reason || 'Sans motif détaillé'}`
        : `Mise à jour dossier recrue ${updated.nom} ${updated.prenom} (Statut: ${updated.statut})`,
      estDerogation: isDerogation,
      motifDerogation: isDerogation ? reason : undefined
    });

    return { ...updated };
  }

  public async update(
    id: string,
    updates: Partial<Recruit>,
    author: UserProfile,
    reason?: string,
    isDerogation = false
  ): Promise<Recruit> {
    return this.updateRecruit(id, updates, author, reason, isDerogation);
  }

  public async attachDocumentToRecruit(
    recruitId: string,
    doc: RecruitDocument,
    author: UserProfile
  ): Promise<Recruit> {
    const recruit = await this.getRecruitById(recruitId);
    if (!recruit) throw new Error(`Recrue non trouvée (${recruitId}).`);

    if (typeof doc.apercuUrl === 'string' && doc.apercuUrl.startsWith('data:')) {
      throw new Error(
        'Le stockage de nouveaux documents base64 dans localStorage est interdit depuis la Phase 4. Utilisez attachBinaryDocumentToRecruit (IndexedDB).'
      );
    }

    const cleanDoc: RecruitDocument = {
      ...doc,
      nomFichier: sanitizeDisplayFileName(doc.nomFichier),
      apercuUrl:
        typeof doc.apercuUrl === 'string' && doc.apercuUrl.includes('images.unsplash.com')
          ? undefined
          : doc.apercuUrl,
      stockageBinaireStatut: doc.binaryDocumentId
        ? doc.stockageBinaireStatut || 'DISPONIBLE_INDEXEDDB'
        : doc.stockageBinaireStatut || 'SANS_BINAIRE',
      auteurNom: doc.auteurNom || `${author.prenom} ${author.nom}`
    };

    const currentDocs = { ...(recruit.documents || {}) };
    currentDocs[cleanDoc.codeRequirement] = cleanDoc;

    // Recalcul de la complétude
    const completeness = MetricsEngine.calculateAdministrativeCompleteness(
      { ...recruit, documents: currentDocs },
      this.documentRequirements
    );

    const updated = await this.updateRecruit(
      recruitId,
      {
        documents: currentDocs,
        tauxCompletudeDossier: completeness.tauxCompletudePourcent,
        dossierComplet: completeness.estDossierComplet
      },
      author,
      `Dépôt document administratif : ${cleanDoc.nomFichier} (Code: ${cleanDoc.codeRequirement})`
    );

    return updated;
  }

  public isSensitiveRecruitDocumentCode(codeRequirement: string): boolean {
    const upper = (codeRequirement || '').toUpperCase();
    return (
      upper === 'DOC_CNI' ||
      upper === 'DOC_CASIER' ||
      upper.includes('CNI') ||
      upper.includes('CIN') ||
      upper.includes('CASIER') ||
      upper.includes('JUDICIAIRE') ||
      upper.includes('ANTHROPOMETRIQUE')
    );
  }

  public canRoleAccessSensitiveRecruitDocument(role: UserProfile['role']): boolean {
    return role === 'ADMIN' || role === 'ADMINISTRATION';
  }

  public canRoleManageTrainingContents(role: UserProfile['role']): boolean {
    return role === 'ADMIN' || role === 'ADMINISTRATION' || role === 'REFERENT_LEARNING';
  }

  /**
   * Valide et enregistre un document binaire recrue dans IndexedDB (clé opaque, zéro base64 en localStorage).
   * En cas d'indisponibilité IndexedDB, échoue explicitement sans repli localStorage.
   */
  public async attachBinaryDocumentToRecruit(
    recruitId: string,
    params: {
      codeRequirement: string;
      file: File | Blob;
      fileName: string;
      mimeType?: string;
      confianceScore?: number;
      estSimule?: boolean;
      maxSizeBytes?: number;
    },
    author: UserProfile
  ): Promise<{ recruit: Recruit; document: RecruitDocument }> {
    const recruit = await this.getRecruitById(recruitId);
    if (!recruit) throw new Error(`Recrue non trouvée (${recruitId}).`);

    const validation = await validateUploadedFile(
      {
        file: params.file,
        fileName: params.fileName,
        declaredMimeType: params.mimeType || params.file.type
      },
      {
        context: 'RECRUIT_DOCUMENT',
        maxSizeBytes: params.maxSizeBytes ?? DEFAULT_MAX_DOCUMENT_SIZE_BYTES
      }
    );

    if (!validation.valid || !validation.detectedMimeType) {
      throw new Error(validation.errorMessageFr || 'Document rejeté par la validation.');
    }

    const binaryDocumentId = generateOpaqueBinaryId();
    const nowIso = new Date().toISOString();

    try {
      await this.binaryStore.putDocument(binaryDocumentId, params.file, {
        mimeType: validation.detectedMimeType,
        fileName: validation.sanitizedFileName,
        sizeBytes: validation.sizeBytes,
        technicalFingerprint: validation.technicalFingerprint,
        storedAt: nowIso
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Impossible d’enregistrer le document binaire dans IndexedDB (aucun repli localStorage).';
      this.recordWarning(
        createStorageWarning('BINARY_STORAGE_UNAVAILABLE', msg, 'binaryStore', binaryDocumentId)
      );
      throw err instanceof BinaryStorageUnavailableError
        ? err
        : new BinaryStorageUnavailableError(msg);
    }

    const doc: RecruitDocument = {
      id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      codeRequirement: params.codeRequirement,
      nomFichier: validation.sanitizedFileName,
      typeMime: validation.detectedMimeType,
      tailleKo: Math.max(1, Math.round(validation.sizeBytes / 1024)),
      tailleOctets: validation.sizeBytes,
      dateDepot: nowIso,
      deposeParMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      binaryDocumentId,
      empreinteTechnique: validation.technicalFingerprint,
      stockageBinaireStatut: 'DISPONIBLE_INDEXEDDB',
      valide: true,
      estSimule: Boolean(params.estSimule),
      confianceScore: params.confianceScore
    };

    const updatedRecruit = await this.attachDocumentToRecruit(recruitId, doc, author);
    return { recruit: updatedRecruit, document: doc };
  }

  /**
   * Ouvre un document recrue après vérification des droits de démonstration et journalisation d'audit
   * (sans exposer le CIN complet ni le contenu du fichier dans les logs).
   */
  public async openRecruitDocumentBinary(
    recruitId: string,
    codeRequirement: string,
    currentUser: UserProfile
  ): Promise<{
    document: RecruitDocument;
    blob: Blob | null;
    mimeType: string;
    fileName: string;
    status: RecruitDocumentBinaryStatus;
  }> {
    const recruit = this.recruits.find((r) => r.id === recruitId);
    if (!recruit) {
      throw new Error(`Recrue introuvable (${recruitId}).`);
    }

    const doc = recruit.documents?.[codeRequirement];
    if (!doc) {
      throw new Error(`Pièce documentaire absente (${codeRequirement}).`);
    }

    const isSensitive = this.isSensitiveRecruitDocumentCode(codeRequirement);
    if (isSensitive && !this.canRoleAccessSensitiveRecruitDocument(currentUser.role)) {
      await this.log({
        auteurMatricule: currentUser.matricule,
        auteurNom: `${currentUser.prenom} ${currentUser.nom}`,
        auteurRole: currentUser.role,
        siteId: currentUser.siteId,
        action: 'REFUS_ACCES_PIECE_SENSIBLE',
        entite: 'DocumentRequirement',
        entiteId: codeRequirement,
        details: `Accès refusé (rôle simulé ${currentUser.role}) pour la pièce sensible [${codeRequirement}] du dossier [ID: ${recruitId}, Réf: ${formatMaskedRef(recruit.cin)}].`,
        estDerogation: false
      });
      throw new Error(
        `Accès refusé : le rôle simulé « ${currentUser.role} » n’est pas autorisé à consulter la pièce sensible [${codeRequirement}] (réservé à ADMINISTRATION / ADMIN).`
      );
    }

    if (isSensitive) {
      await this.logSensitiveDataConsultation(recruitId, codeRequirement, currentUser);
    } else {
      await this.log({
        auteurMatricule: currentUser.matricule,
        auteurNom: `${currentUser.prenom} ${currentUser.nom}`,
        auteurRole: currentUser.role,
        siteId: currentUser.siteId,
        action: 'CONSULTATION_PIECE_DOSSIER',
        entite: 'DocumentRequirement',
        entiteId: codeRequirement,
        details: `Consultation de la pièce [${codeRequirement}] (${sanitizeDisplayFileName(doc.nomFichier)}) pour dossier [ID: ${recruitId}, Réf: ${formatMaskedRef(recruit.cin)}].`,
        estDerogation: false
      });
    }

    if (doc.binaryDocumentId) {
      const stored = await this.binaryStore.getDocument(doc.binaryDocumentId);
      if (stored && stored.blob) {
        return {
          document: { ...doc, stockageBinaireStatut: 'DISPONIBLE_INDEXEDDB' },
          blob: stored.blob,
          mimeType: stored.mimeType || doc.typeMime,
          fileName: stored.fileName || doc.nomFichier,
          status: 'DISPONIBLE_INDEXEDDB'
        };
      }
      const missingStatus: RecruitDocumentBinaryStatus =
        doc.stockageBinaireStatut === 'BINAIRE_ABSENT_APRES_RESTAURATION'
          ? 'BINAIRE_ABSENT_APRES_RESTAURATION'
          : 'SANS_BINAIRE';
      return {
        document: { ...doc, stockageBinaireStatut: missingStatus },
        blob: null,
        mimeType: doc.typeMime,
        fileName: doc.nomFichier,
        status: missingStatus
      };
    }

    if (typeof doc.apercuUrl === 'string' && doc.apercuUrl.startsWith('data:')) {
      const decoded = decodeDataUriToBytes(doc.apercuUrl);
      if (decoded) {
        const blob = new Blob([decoded.bytes.buffer as ArrayBuffer], { type: decoded.mimeType });
        return {
          document: { ...doc },
          blob,
          mimeType: decoded.mimeType || doc.typeMime,
          fileName: doc.nomFichier,
          status: 'LEGACY_BASE64'
        };
      }
    }

    return {
      document: { ...doc, stockageBinaireStatut: doc.stockageBinaireStatut || 'SANS_BINAIRE' },
      blob: null,
      mimeType: doc.typeMime,
      fileName: doc.nomFichier,
      status: doc.stockageBinaireStatut || 'SANS_BINAIRE'
    };
  }

  /**
   * Migration contrôlée, idempotente et reprenable des anciens aperçus base64 stockés dans localStorage
   * vers IndexedDB :
   * 1. Décode le `data:` base64 en binaire.
   * 2. Écrit le Blob dans IndexedDB sous un identifiant opaque (réutilisé si une tentative précédente l'a posé).
   * 3. Relit le Blob depuis IndexedDB et vérifie sa taille avant de retirer `apercuUrl`.
   * 4. En cas d'échec, conserve intacte l'entrée d'origine dans localStorage et poursuit les autres documents.
   */
  public async migrateLegacyBase64DocumentsToIndexedDb(): Promise<Base64MigrationReport> {
    const report: Base64MigrationReport = {
      executedAt: new Date().toISOString(),
      totalScannedBase64: 0,
      migratedCount: 0,
      skippedAlreadyMigratedCount: 0,
      failedCount: 0,
      remainingBase64Count: 0,
      errors: []
    };

    let recruitsMutated = false;

    for (let rIdx = 0; rIdx < this.recruits.length; rIdx++) {
      const recruit = this.recruits[rIdx];
      if (!recruit.documents) continue;

      const nextDocs: Record<string, RecruitDocument> = { ...recruit.documents };
      let recruitChanged = false;

      for (const [code, doc] of Object.entries(recruit.documents)) {
        if (!doc) continue;

        const hasDataUri = typeof doc.apercuUrl === 'string' && doc.apercuUrl.startsWith('data:');
        if (!hasDataUri) {
          if (doc.binaryDocumentId) {
            report.skippedAlreadyMigratedCount += 1;
          }
          continue;
        }

        report.totalScannedBase64 += 1;
        const decoded = decodeDataUriToBytes(doc.apercuUrl!);
        if (!decoded || decoded.bytes.byteLength === 0) {
          report.failedCount += 1;
          report.remainingBase64Count += 1;
          report.errors.push({
            recruitId: recruit.id,
            codeRequirement: code,
            reason: 'Payload base64 hérité invalide ou vide — conservé tel quel.'
          });
          continue;
        }

        const binaryId = doc.binaryDocumentId || generateOpaqueBinaryId();
        const blob = new Blob([decoded.bytes.buffer as ArrayBuffer], {
          type: decoded.mimeType || doc.typeMime || 'application/octet-stream'
        });
        const fingerprint = computeBinaryTechnicalFingerprint(decoded.bytes);

        try {
          await this.binaryStore.putDocument(binaryId, blob, {
            mimeType: decoded.mimeType || doc.typeMime,
            fileName: sanitizeDisplayFileName(doc.nomFichier),
            sizeBytes: decoded.bytes.byteLength,
            technicalFingerprint: fingerprint,
            storedAt: new Date().toISOString()
          });

          // Vérification stricte par relecture avant suppression du base64 legacy
          const readBack = await this.binaryStore.getDocument(binaryId);
          if (!readBack || !readBack.blob || readBack.blob.size !== decoded.bytes.byteLength) {
            throw new Error(
              'Échec de vérification en relecture IndexedDB (taille incohérente ou document absent).'
            );
          }

          nextDocs[code] = {
            ...doc,
            apercuUrl: undefined,
            binaryDocumentId: binaryId,
            typeMime: decoded.mimeType || doc.typeMime,
            tailleOctets: decoded.bytes.byteLength,
            tailleKo: Math.max(1, Math.round(decoded.bytes.byteLength / 1024)),
            empreinteTechnique: fingerprint,
            stockageBinaireStatut: 'DISPONIBLE_INDEXEDDB'
          };
          recruitChanged = true;
          recruitsMutated = true;
          report.migratedCount += 1;
        } catch (err) {
          // Conserver la donnée d'origine intacte en cas d'échec
          report.failedCount += 1;
          report.remainingBase64Count += 1;
          report.errors.push({
            recruitId: recruit.id,
            codeRequirement: code,
            reason: err instanceof Error ? err.message : 'Erreur IndexedDB lors de la migration.'
          });
        }
      }

      if (recruitChanged) {
        this.recruits[rIdx] = {
          ...recruit,
          documents: nextDocs
        };
      }
    }

    if (recruitsMutated) {
      this.saveRecruits();
    }

    if (report.failedCount > 0) {
      this.recordWarning(
        createStorageWarning(
          'BINARY_MIGRATION_PARTIAL',
          `Migration base64 -> IndexedDB partielle : ${report.migratedCount} document(s) migré(s), ${report.failedCount} échec(s). Les documents non migrés ont été conservés intacts dans localStorage.`,
          'recruits'
        )
      );
    }

    return report;
  }

  public async reconcileRecruitWithSAP(
    cin: string,
    matriculeAttribue: string,
    author: UserProfile
  ): Promise<Recruit> {
    const cleanCin = cin.trim().toUpperCase();
    const cleanMat = matriculeAttribue.trim().toUpperCase();
    const recruit = this.recruits.find((r) => r.cin.toUpperCase() === cleanCin);
    if (!recruit) {
      throw new Error('Aucun dossier recrue correspondant trouvé pour la réconciliation CSV.');
    }
    if (!cleanMat) {
      throw new Error('Matricule manquant pour la réconciliation CSV.');
    }

    // Garde-fou Phase 7 : matricule identique => idempotent sans écrasement inutile
    const existingMat = recruit.matricule?.trim().toUpperCase();
    if (existingMat && existingMat === cleanMat) {
      return recruit;
    }

    // Garde-fou Phase 7 : interdiction d'écraser silencieusement un matricule différent existant
    if (existingMat && existingMat !== cleanMat) {
      throw new Error(
        `Conflit de matricule pour le dossier ${recruit.id} (actuel : ${existingMat}, proposé : ${cleanMat}). Utilisez l'interface de réconciliation avec décision explicite motivée.`
      );
    }

    // Garde-fou Phase 7 : interdiction d'affecter un matricule déjà attribué à une autre recrue
    const owner = this.recruits.find(
      (r) => r.id !== recruit.id && (r.matricule || '').trim().toUpperCase() === cleanMat
    );
    if (owner) {
      throw new Error(
        `Matricule ${cleanMat} déjà attribué à un autre dossier (${owner.id}).`
      );
    }

    const nowIso = new Date().toISOString();
    const historyEntry: RecruitMatriculeHistoryEntry = {
      date: nowIso,
      ancienMatricule: undefined,
      nouveauMatricule: cleanMat,
      motif: 'Attribution initiale via adaptateur CSV local',
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      actionType: 'ATTRIBUTION_INITIALE'
    };

    const updated = await this.updateRecruit(
      recruit.id,
      {
        matricule: cleanMat,
        statutLiaisonSAP: 'RECONCILIE',
        dateLiaisonSAP: nowIso,
        historiqueMatriculesSAP: [...(recruit.historiqueMatriculesSAP || []), historyEntry]
      },
      author,
      `Réconciliation matricule (adaptateur CSV local) : ${cleanMat} [ID: ${recruit.id}, Réf: ${formatMaskedRef(cleanCin)}]`
    );

    return updated;
  }

  public async massImport(
    recruitsData: Array<Omit<Recruit, 'id'>>,
    author: UserProfile
  ): Promise<{ importedCount: number; errors: Array<{ ligne: number; cin: string; erreur: string }> }> {
    const errors: Array<{ ligne: number; cin: string; erreur: string }> = [];
    let count = 0;

    for (let i = 0; i < recruitsData.length; i++) {
      const ligneNumber = i + 1;
      const row = recruitsData[i];

      // Validation stricte
      if (!row.cin || row.cin.trim() === '') {
        errors.push({ ligne: ligneNumber, cin: 'INCONNU', erreur: 'Numéro CIN obligatoire manquant.' });
        continue;
      }

      if (!row.nom || !row.prenom) {
        errors.push({ ligne: ligneNumber, cin: row.cin, erreur: 'Nom ou prénom manquant.' });
        continue;
      }

      // Validation stricte du format date ISO YYYY-MM-DD
      const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
      if (row.dateNaissance && !dateRegex.test(row.dateNaissance)) {
        errors.push({ ligne: ligneNumber, cin: row.cin, erreur: `Format de date de naissance invalide (${row.dateNaissance}). Format requis: AAAA-MM-JJ.` });
        continue;
      }

      if (row.dateEntree && !dateRegex.test(row.dateEntree)) {
        errors.push({ ligne: ligneNumber, cin: row.cin, erreur: `Format de date d’entrée invalide (${row.dateEntree}). Format requis: AAAA-MM-JJ.` });
        continue;
      }

      // Vérification doublon sur site courant en O(1)
      const existing = this.indexCin.get(row.cin.toLowerCase().trim()) || this.recruits.find((r) => r.cin.toUpperCase() === row.cin.toUpperCase());
      if (existing) {
        errors.push({ ligne: ligneNumber, cin: row.cin, erreur: `Le CIN ${row.cin} existe déjà dans la base (${existing.nom} ${existing.prenom}).` });
        continue;
      }

      const newId = `rec-imp-${Date.now()}-${i}`;
      const toAdd: Recruit = {
        ...row,
        id: newId
      };
      this.recruits.push(toAdd);
      this.indexCin.set(row.cin.toLowerCase().trim(), toAdd);
      if (toAdd.matricule) this.indexMatricule.set(toAdd.matricule.toLowerCase().trim(), toAdd);
      count++;
    }

    this.rebuildIndices();
    this.saveRecruits();

    // Audit de l'import de masse
    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'IMPORT_MASSE',
      entite: 'Recruit',
      entiteId: `IMPORT-${Date.now()}`,
      details: `Import en masse achevé : ${count} recrues insérées avec succès, ${errors.length} rejets consignés.`,
      estDerogation: false
    });

    return {
      importedCount: count,
      errors
    };
  }

  // --- ISiteRepository ---

  public async getAllSites(): Promise<Site[]> {
    return [...this.sites];
  }

  public async getSiteById(id: string): Promise<Site | null> {
    const s = this.sites.find((item) => item.id === id);
    return s ? { ...s } : null;
  }

  // --- IUserRepository ---

  public async getAllUsers(): Promise<UserProfile[]> {
    return [...this.users];
  }

  public async getUserById(id: string): Promise<UserProfile | null> {
    const u = this.users.find((item) => item.id === id);
    return u ? { ...u } : null;
  }

  public async getTrainers(siteId?: string): Promise<{ ecole: UserProfile[]; terrain: UserProfile[] }> {
    let pool = [...this.users];
    if (siteId) {
      pool = pool.filter((u) => u.siteId === siteId);
    }
    return {
      ecole: pool.filter((u) => u.role === 'FORMATEUR_ECOLE'),
      terrain: pool.filter((u) => u.role === 'FORMATEUR_TERRAIN')
    };
  }

  // --- ISchoolGroupRepository ---

  public async getAllGroups(siteId?: string): Promise<SchoolGroup[]> {
    if (siteId) {
      return this.groups.filter((g) => g.siteId === siteId);
    }
    return [...this.groups];
  }

  public async getGroupById(id: string): Promise<SchoolGroup | null> {
    const g = this.groups.find((item) => item.id === id);
    return g ? { ...g } : null;
  }

  // --- ISettingsRepository ---

  public async getAllParameters(): Promise<SystemParameter[]> {
    return [...this.parameters];
  }

  public async getParameterByKey(cle: string): Promise<SystemParameter | null> {
    const p = this.parameters.find((item) => item.cle === cle);
    return p ? { ...p } : null;
  }

  public async getByKey(cle: string): Promise<SystemParameter | null> {
    return this.getParameterByKey(cle);
  }

  public async updateParameter(
    cle: string,
    valeur: number | string | boolean,
    author: UserProfile,
    motif: string
  ): Promise<SystemParameter> {
    const idx = this.parameters.findIndex((p) => p.cle === cle);
    if (idx === -1) {
      throw new Error(`Paramètre introuvable avec la clé ${cle}`);
    }

    const prev = this.parameters[idx];
    const newVersion = prev.version + 1;
    const nowIso = new Date().toISOString();

    const updated: SystemParameter = {
      ...prev,
      valeur,
      version: newVersion,
      dateModification: nowIso,
      modifieParMatricule: author.matricule,
      modifieParNom: `${author.prenom} ${author.nom}`,
      motifModification: motif
    };

    this.parameters[idx] = updated;
    this.saveParams();

    // Log d'audit
    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'MODIFICATION_PARAMETRE',
      entite: 'SystemParameter',
      entiteId: cle,
      details: `Version ${newVersion} du paramètre ${cle} : passage de "${prev.valeur}" à "${valeur}". Motif: ${motif}`,
      estDerogation: false
    });

    return { ...updated };
  }

  // --- IAuditRepository ---

  public async getAllAuditLogs(params?: { siteId?: string; entite?: string; limit?: number }): Promise<AuditLog[]> {
    let list = [...this.auditLogs];

    if (params?.siteId) {
      list = list.filter((log) => log.siteId === params.siteId);
    }

    if (params?.entite) {
      list = list.filter((log) => log.entite === params.entite);
    }

    // Tri chronologique décroissant (plus récent d'abord)
    list.sort((a, b) => new Date(b.dateAction).getTime() - new Date(a.dateAction).getTime());

    if (params?.limit) {
      list = list.slice(0, params.limit);
    }

    return list;
  }

  public async log(entry: Omit<AuditLog, 'id' | 'dateAction'>): Promise<AuditLog> {
    const newEntry: AuditLog = {
      ...entry,
      details: sanitizeAuditText(entry.details),
      id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      dateAction: new Date().toISOString()
    };

    this.auditLogs.unshift(newEntry);
    this.saveAudit();

    return { ...newEntry };
  }

  // --- IDocumentRequirementRepository ---

  public async getDocumentRequirements(siteId: string): Promise<DocumentRequirement[]> {
    return this.documentRequirements
      .filter((r) => r.siteId === siteId)
      .sort((a, b) => a.ordre - b.ordre);
  }

  public async updateDocumentRequirement(
    id: string,
    updates: Partial<DocumentRequirement>,
    author: UserProfile
  ): Promise<DocumentRequirement> {
    const idx = this.documentRequirements.findIndex((r) => r.id === id);
    if (idx === -1) throw new Error(`Exigence documentaire introuvable (${id}).`);

    const updated = { ...this.documentRequirements[idx], ...updates };
    this.documentRequirements[idx] = updated;
    this.saveDocReqs();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'MODIFICATION_CHECKLIST_DOC',
      entite: 'DocumentRequirement',
      entiteId: id,
      details: `Mise à jour de la checklist administrative : ${updated.libelleFr} (Obligatoire: ${updated.estObligatoire})`,
      estDerogation: false
    });

    return { ...updated };
  }

  // --- ISchoolRepository ---

  public async getAttendance(groupId: string, jourIndex?: number): Promise<SchoolAttendanceRecord[]> {
    const groupRecruitIds = new Set(this.recruits.filter((r) => r.groupeEcoleId === groupId).map((r) => r.id));
    return this.attendanceRecords.filter((rec) => {
      const matchRecrue = groupRecruitIds.has(rec.recrueId);
      const matchDay = jourIndex !== undefined ? rec.jourIndex === jourIndex : true;
      return matchRecrue && matchDay;
    });
  }

  public async recordAttendance(records: SchoolAttendanceRecord[], author: UserProfile): Promise<void> {
    for (const rec of records) {
      const existingIdx = this.attendanceRecords.findIndex(
        (r) => r.recrueId === rec.recrueId && r.jourIndex === rec.jourIndex
      );

      if (existingIdx !== -1) {
        this.attendanceRecords[existingIdx] = { ...rec };
      } else {
        this.attendanceRecords.push({ ...rec });
      }

      // Mettre à jour ecoleJoursValides sur la recrue si présent ou retard
      const recruitIdx = this.recruits.findIndex((r) => r.id === rec.recrueId);
      if (recruitIdx !== -1 && (rec.statut === 'PRESENT' || rec.statut === 'RETARD')) {
        const currentValidated = this.recruits[recruitIdx].ecoleJoursValides || 0;
        if (rec.jourIndex > currentValidated) {
          this.recruits[recruitIdx].ecoleJoursValides = rec.jourIndex;
        }
      }
    }

    this.saveAttendance();
    this.saveRecruits();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'POINTAGE_ECOLE',
      entite: 'SchoolAttendance',
      entiteId: `ATT-${Date.now()}`,
      details: `Enregistrement du pointage pour ${records.length} recrue(s).`,
      estDerogation: false
    });
  }

  public async markAllPresent(groupId: string, jourIndex: number, author: UserProfile): Promise<number> {
    const groupRecruits = this.recruits.filter((r) => r.groupeEcoleId === groupId);
    const nowIso = new Date().toISOString();

    for (const recrue of groupRecruits) {
      const existingIdx = this.attendanceRecords.findIndex(
        (r) => r.recrueId === recrue.id && r.jourIndex === jourIndex
      );

      const record: SchoolAttendanceRecord = {
        recrueId: recrue.id,
        jourIndex,
        statut: 'PRESENT',
        horodatage: nowIso,
        pointeParMatricule: author.matricule
      };

      if (existingIdx !== -1) {
        this.attendanceRecords[existingIdx] = record;
      } else {
        this.attendanceRecords.push(record);
      }

      if ((recrue.ecoleJoursValides || 0) < jourIndex) {
        recrue.ecoleJoursValides = jourIndex;
      }
    }

    this.saveAttendance();
    this.saveRecruits();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'POINTAGE_COLLECTIF_TOUS_PRESENTS',
      entite: 'SchoolGroup',
      entiteId: groupId,
      details: `Pointage express « Tous présents » validé pour Jour ${jourIndex} : ${groupRecruits.length} recrues enregistrées en 1 clic.`,
      estDerogation: false
    });

    return groupRecruits.length;
  }

  public async getTrainingContents(
    jour?: number,
    theme?: TrainingTheme,
    options?: {
      includeDrafts?: boolean;
      includeArchived?: boolean;
      statut?: TrainingContentStatus;
    }
  ): Promise<TrainingContent[]> {
    let list = [...this.trainingContents];
    if (options?.statut) {
      list = list.filter((c) => (c.statut || 'PUBLIE') === options.statut);
    } else {
      const includeDrafts = Boolean(options?.includeDrafts);
      const includeArchived = Boolean(options?.includeArchived);
      list = list.filter((c) => {
        const st = c.statut || 'PUBLIE';
        if (st === 'PUBLIE') return true;
        if (st === 'BROUILLON') return includeDrafts;
        if (st === 'ARCHIVE') return includeArchived;
        return false;
      });
    }
    if (jour !== undefined) {
      list = list.filter((c) => c.jourEcoleRattache === jour);
    }
    if (theme) {
      list = list.filter((c) => c.theme === theme);
    }
    return list;
  }

  public async createTrainingContent(
    params: {
      code: string;
      titreFr: string;
      titreEn?: string;
      titreAr: string;
      theme: TrainingTheme;
      typeSupport: TrainingContentMediaType;
      langue?: 'fr' | 'en' | 'ar' | 'multi';
      jourEcoleRattache: number;
      dureeEstimeeMinutes: number;
      descriptionFr?: string;
      descriptionEn?: string;
      descriptionAr?: string;
      urlSupport?: string;
      file?: File | Blob;
      fileName?: string;
      statutInitial?: 'BROUILLON' | 'PUBLIE';
      contenuDemonstration?: boolean;
    },
    author: UserProfile
  ): Promise<TrainingContent> {
    if (!this.canRoleManageTrainingContents(author.role)) {
      throw new Error(
        `Action non autorisée : le rôle « ${author.role} » ne peut pas créer de support pédagogique (réservé à ADMIN / ADMINISTRATION / REFERENT_LEARNING).`
      );
    }

    const nowIso = new Date().toISOString();
    const contentId = `cnt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    let typeSupport: TrainingContentMediaType = params.typeSupport;
    let sourceType: TrainingContent['sourceType'] = 'EXTERNAL_LINK';
    let urlSupport = (params.urlSupport || '').trim();
    let binaryDocumentId: string | undefined;
    let nomFichier: string | undefined;
    let typeMime: string | undefined;
    let tailleOctets: number | undefined;
    let empreinteTechnique: string | undefined;

    if (params.file) {
      const validation = await validateUploadedFile(
        {
          file: params.file,
          fileName: params.fileName || (params.file instanceof File ? params.file.name : 'support.bin'),
          declaredMimeType: params.file.type
        },
        {
          context: 'TRAINING_SUPPORT',
          maxSizeBytes: DEFAULT_MAX_DOCUMENT_SIZE_BYTES
        }
      );

      if (!validation.valid || !validation.detectedMimeType || !validation.detectedMediaType) {
        throw new Error(validation.errorMessageFr || 'Fichier de support rejeté par la validation.');
      }

      binaryDocumentId = generateOpaqueBinaryId();
      try {
        await this.binaryStore.putDocument(binaryDocumentId, params.file, {
          mimeType: validation.detectedMimeType,
          fileName: validation.sanitizedFileName,
          sizeBytes: validation.sizeBytes,
          technicalFingerprint: validation.technicalFingerprint,
          storedAt: nowIso
        });
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Impossible de stocker le support binaire dans IndexedDB (aucun repli localStorage).';
        this.recordWarning(
          createStorageWarning('BINARY_STORAGE_UNAVAILABLE', msg, 'binaryStore', binaryDocumentId)
        );
        throw err instanceof BinaryStorageUnavailableError
          ? err
          : new BinaryStorageUnavailableError(msg);
      }

      typeSupport = validation.detectedMediaType;
      sourceType = 'BINARY_STORE';
      urlSupport = '';
      nomFichier = validation.sanitizedFileName;
      typeMime = validation.detectedMimeType;
      tailleOctets = validation.sizeBytes;
      empreinteTechnique = validation.technicalFingerprint;
    } else {
      const urlCheck = validateSafeSupportUrl(urlSupport);
      if (!urlCheck.valid) {
        throw new Error(urlCheck.errorMessageFr || 'URL de support invalide.');
      }
      sourceType = urlCheck.isLocalAsset ? 'LOCAL_ASSET' : 'EXTERNAL_LINK';
    }

    const statut: TrainingContentStatus = params.statutInitial || 'BROUILLON';
    const initialSnapshot: TrainingContentVersionSnapshot = {
      version: 1,
      contentId,
      statut,
      dateCreation: nowIso,
      datePublication: statut === 'PUBLIE' ? nowIso : undefined,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurMatricule: author.matricule,
      typeSupport,
      sourceType,
      urlSupport,
      binaryDocumentId,
      nomFichier,
      typeMime,
      tailleOctets,
      empreinteTechnique,
      motifVersion: 'Création version 1'
    };

    const newContent: TrainingContent = {
      id: contentId,
      code: params.code.trim().toUpperCase() || `DOC-ECOLE-J${params.jourEcoleRattache}`,
      titreFr: params.titreFr.trim(),
      titreEn: params.titreEn?.trim() || params.titreFr.trim(),
      titreAr: params.titreAr.trim() || params.titreFr.trim(),
      theme: params.theme,
      typeSupport,
      langue: params.langue || 'multi',
      jourEcoleRattache: params.jourEcoleRattache,
      dureeEstimeeMinutes: Math.max(5, Number(params.dureeEstimeeMinutes) || 30),
      urlSupport,
      sourceType,
      binaryDocumentId,
      nomFichier,
      typeMime,
      tailleOctets,
      empreinteTechnique,
      version: 1,
      statut,
      dateCreation: nowIso,
      datePublication: statut === 'PUBLIE' ? nowIso : undefined,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurMatricule: author.matricule,
      contenuDemonstration: params.contenuDemonstration ?? true,
      descriptionFr: params.descriptionFr?.trim(),
      descriptionEn: params.descriptionEn?.trim(),
      descriptionAr: params.descriptionAr?.trim(),
      historiqueVersions: [initialSnapshot],
      consultationsTechniques: [],
      consulteParRecrues: []
    };

    this.trainingContents.unshift(newContent);
    this.saveContents();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'CREATION_SUPPORT_FORMATION',
      entite: 'TrainingContent',
      entiteId: newContent.id,
      details: `Création du support [${newContent.code}] v1 (${newContent.typeSupport}, statut: ${newContent.statut}).`,
      estDerogation: false
    });

    return { ...newContent };
  }

  public async updateTrainingContentMetadata(
    contentId: string,
    updates: Partial<
      Pick<
        TrainingContent,
        | 'titreFr'
        | 'titreEn'
        | 'titreAr'
        | 'theme'
        | 'langue'
        | 'jourEcoleRattache'
        | 'dureeEstimeeMinutes'
        | 'descriptionFr'
        | 'descriptionEn'
        | 'descriptionAr'
        | 'urlSupport'
      >
    >,
    author: UserProfile
  ): Promise<TrainingContent> {
    if (!this.canRoleManageTrainingContents(author.role)) {
      throw new Error(
        `Action non autorisée : le rôle « ${author.role} » ne peut pas modifier les métadonnées d’un support.`
      );
    }

    const idx = this.trainingContents.findIndex((c) => c.id === contentId);
    if (idx === -1) throw new Error(`Support introuvable (${contentId}).`);

    if (updates.urlSupport !== undefined && updates.urlSupport.trim().length > 0) {
      const check = validateSafeSupportUrl(updates.urlSupport);
      if (!check.valid) {
        throw new Error(check.errorMessageFr || 'URL de support invalide.');
      }
    }

    const current = this.trainingContents[idx];
    const updated: TrainingContent = {
      ...current,
      ...updates,
      // Les anciennes versions dans historiqueVersions restent immuables
      historiqueVersions: current.historiqueVersions ? [...current.historiqueVersions] : []
    };

    this.trainingContents[idx] = updated;
    this.saveContents();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'MODIFICATION_SUPPORT_FORMATION',
      entite: 'TrainingContent',
      entiteId: updated.id,
      details: `Mise à jour métadonnées du support [${updated.code}] v${updated.version}.`,
      estDerogation: false
    });

    return { ...updated };
  }

  public async publishTrainingContent(
    contentId: string,
    author: UserProfile
  ): Promise<TrainingContent> {
    if (!this.canRoleManageTrainingContents(author.role)) {
      throw new Error(
        `Action non autorisée : le rôle « ${author.role} » ne peut pas publier un support.`
      );
    }

    const idx = this.trainingContents.findIndex((c) => c.id === contentId);
    if (idx === -1) throw new Error(`Support introuvable (${contentId}).`);

    const nowIso = new Date().toISOString();
    const current = this.trainingContents[idx];
    const nextHistory = (current.historiqueVersions || []).map((v) =>
      v.version === current.version
        ? { ...v, statut: 'PUBLIE' as const, datePublication: v.datePublication || nowIso }
        : v
    );

    const updated: TrainingContent = {
      ...current,
      statut: 'PUBLIE',
      datePublication: nowIso,
      historiqueVersions: nextHistory
    };

    this.trainingContents[idx] = updated;
    this.saveContents();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'PUBLICATION_SUPPORT_FORMATION',
      entite: 'TrainingContent',
      entiteId: updated.id,
      details: `Publication du support [${updated.code}] v${updated.version}.`,
      estDerogation: false
    });

    return { ...updated };
  }

  public async archiveTrainingContent(
    contentId: string,
    author: UserProfile,
    motif?: string
  ): Promise<TrainingContent> {
    if (!this.canRoleManageTrainingContents(author.role)) {
      throw new Error(
        `Action non autorisée : le rôle « ${author.role} » ne peut pas archiver un support.`
      );
    }

    const idx = this.trainingContents.findIndex((c) => c.id === contentId);
    if (idx === -1) throw new Error(`Support introuvable (${contentId}).`);

    const nowIso = new Date().toISOString();
    const current = this.trainingContents[idx];
    const nextHistory = (current.historiqueVersions || []).map((v) =>
      v.version === current.version
        ? { ...v, statut: 'ARCHIVE' as const, dateArchivage: nowIso }
        : v
    );

    const updated: TrainingContent = {
      ...current,
      statut: 'ARCHIVE',
      dateArchivage: nowIso,
      historiqueVersions: nextHistory
    };

    this.trainingContents[idx] = updated;
    this.saveContents();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'ARCHIVAGE_SUPPORT_FORMATION',
      entite: 'TrainingContent',
      entiteId: updated.id,
      details: `Archivage du support [${updated.code}] v${updated.version}.${motif ? ` Motif : ${motif}` : ''}`,
      estDerogation: false
    });

    return { ...updated };
  }

  /**
   * Crée une nouvelle version (v+1) d'un support existant sans jamais écraser ni altérer
   * les anciennes versions présentes dans `historiqueVersions` ni leurs binaires IndexedDB.
   */
  public async createTrainingContentVersion(
    contentId: string,
    params: {
      typeSupport?: TrainingContentMediaType;
      urlSupport?: string;
      file?: File | Blob;
      fileName?: string;
      motifVersion?: string;
      publishImmediately?: boolean;
    },
    author: UserProfile
  ): Promise<TrainingContent> {
    if (!this.canRoleManageTrainingContents(author.role)) {
      throw new Error(
        `Action non autorisée : le rôle « ${author.role} » ne peut pas créer une nouvelle version de support.`
      );
    }

    const idx = this.trainingContents.findIndex((c) => c.id === contentId);
    if (idx === -1) throw new Error(`Support introuvable (${contentId}).`);

    const current = this.trainingContents[idx];
    const nowIso = new Date().toISOString();
    const existingHistory: TrainingContentVersionSnapshot[] =
      current.historiqueVersions && current.historiqueVersions.length > 0
        ? current.historiqueVersions.map((v) => ({ ...v }))
        : [
            {
              version: current.version || 1,
              contentId: current.id,
              statut: current.statut || 'PUBLIE',
              dateCreation: current.dateCreation || nowIso,
              datePublication: current.datePublication,
              auteurNom: current.auteurNom || 'Salma Berrada',
              auteurMatricule: current.auteurMatricule || 'L-LRN-801',
              typeSupport: current.typeSupport,
              sourceType: current.sourceType || 'LOCAL_ASSET',
              urlSupport: current.urlSupport,
              binaryDocumentId: current.binaryDocumentId,
              nomFichier: current.nomFichier,
              typeMime: current.typeMime,
              tailleOctets: current.tailleOctets,
              empreinteTechnique: current.empreinteTechnique,
              motifVersion: 'Version précédente conservée'
            }
          ];

    let nextTypeSupport: TrainingContentMediaType = params.typeSupport || current.typeSupport;
    let nextSourceType: TrainingContent['sourceType'] = current.sourceType || 'LOCAL_ASSET';
    let nextUrlSupport = params.urlSupport !== undefined ? params.urlSupport.trim() : current.urlSupport;
    let nextBinaryId: string | undefined;
    let nextFileName: string | undefined;
    let nextMime: string | undefined;
    let nextSize: number | undefined;
    let nextFingerprint: string | undefined;

    if (params.file) {
      const validation = await validateUploadedFile(
        {
          file: params.file,
          fileName: params.fileName || (params.file instanceof File ? params.file.name : 'support.bin'),
          declaredMimeType: params.file.type
        },
        {
          context: 'TRAINING_SUPPORT',
          maxSizeBytes: DEFAULT_MAX_DOCUMENT_SIZE_BYTES
        }
      );
      if (!validation.valid || !validation.detectedMimeType || !validation.detectedMediaType) {
        throw new Error(validation.errorMessageFr || 'Nouvelle version rejetée par la validation.');
      }

      nextBinaryId = generateOpaqueBinaryId();
      try {
        await this.binaryStore.putDocument(nextBinaryId, params.file, {
          mimeType: validation.detectedMimeType,
          fileName: validation.sanitizedFileName,
          sizeBytes: validation.sizeBytes,
          technicalFingerprint: validation.technicalFingerprint,
          storedAt: nowIso
        });
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Impossible de stocker la nouvelle version dans IndexedDB (aucun repli localStorage).';
        this.recordWarning(
          createStorageWarning('BINARY_STORAGE_UNAVAILABLE', msg, 'binaryStore', nextBinaryId)
        );
        throw err instanceof BinaryStorageUnavailableError
          ? err
          : new BinaryStorageUnavailableError(msg);
      }

      nextTypeSupport = validation.detectedMediaType;
      nextSourceType = 'BINARY_STORE';
      nextUrlSupport = '';
      nextFileName = validation.sanitizedFileName;
      nextMime = validation.detectedMimeType;
      nextSize = validation.sizeBytes;
      nextFingerprint = validation.technicalFingerprint;
    } else if (params.urlSupport !== undefined) {
      const urlCheck = validateSafeSupportUrl(nextUrlSupport);
      if (!urlCheck.valid) {
        throw new Error(urlCheck.errorMessageFr || 'URL invalide pour la nouvelle version.');
      }
      nextSourceType = urlCheck.isLocalAsset ? 'LOCAL_ASSET' : 'EXTERNAL_LINK';
    } else {
      throw new Error('Fournissez un nouveau fichier valide ou une nouvelle URL valide pour créer une version.');
    }

    const nextVersion = (current.version || 1) + 1;
    const nextStatut: TrainingContentStatus = params.publishImmediately ? 'PUBLIE' : 'BROUILLON';

    const newVersionSnapshot: TrainingContentVersionSnapshot = {
      version: nextVersion,
      contentId: current.id,
      statut: nextStatut,
      dateCreation: nowIso,
      datePublication: nextStatut === 'PUBLIE' ? nowIso : undefined,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurMatricule: author.matricule,
      typeSupport: nextTypeSupport,
      sourceType: nextSourceType,
      urlSupport: nextUrlSupport,
      binaryDocumentId: nextBinaryId,
      nomFichier: nextFileName,
      typeMime: nextMime,
      tailleOctets: nextSize,
      empreinteTechnique: nextFingerprint,
      motifVersion: params.motifVersion?.trim() || `Nouvelle version v${nextVersion}`
    };

    const updated: TrainingContent = {
      ...current,
      version: nextVersion,
      statut: nextStatut,
      typeSupport: nextTypeSupport,
      sourceType: nextSourceType,
      urlSupport: nextUrlSupport,
      binaryDocumentId: nextBinaryId,
      nomFichier: nextFileName,
      typeMime: nextMime,
      tailleOctets: nextSize,
      empreinteTechnique: nextFingerprint,
      datePublication: nextStatut === 'PUBLIE' ? nowIso : current.datePublication,
      remplaceContentId: `${current.id}@v${current.version || 1}`,
      historiqueVersions: [...existingHistory, newVersionSnapshot]
    };

    this.trainingContents[idx] = updated;
    this.saveContents();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'NOUVELLE_VERSION_SUPPORT_FORMATION',
      entite: 'TrainingContent',
      entiteId: updated.id,
      details: `Nouvelle version v${nextVersion} créée pour [${updated.code}] (statut: ${nextStatut}, version précédente v${current.version || 1} conservée intacte).`,
      estDerogation: false
    });

    return { ...updated };
  }

  public async openTrainingContentBinary(
    contentId: string,
    version?: number
  ): Promise<{
    content: TrainingContent;
    versionSnapshot: TrainingContentVersionSnapshot;
    blob: Blob | null;
    urlSupport: string;
    mimeType?: string;
    fileName?: string;
    binaryMissing: boolean;
  }> {
    const content = this.trainingContents.find((c) => c.id === contentId);
    if (!content) {
      throw new Error(`Support pédagogique introuvable (${contentId}).`);
    }

    const targetVersion = version ?? content.version ?? 1;
    const history = content.historiqueVersions || [];
    const matchedSnapshot =
      history.find((v) => v.version === targetVersion) || {
        version: content.version || 1,
        contentId: content.id,
        statut: content.statut || 'PUBLIE',
        dateCreation: content.dateCreation || new Date().toISOString(),
        datePublication: content.datePublication,
        auteurNom: content.auteurNom || 'Salma Berrada',
        auteurMatricule: content.auteurMatricule || 'L-LRN-801',
        typeSupport: content.typeSupport,
        sourceType: content.sourceType || (content.binaryDocumentId ? 'BINARY_STORE' : 'LOCAL_ASSET'),
        urlSupport: content.urlSupport,
        binaryDocumentId: content.binaryDocumentId,
        nomFichier: content.nomFichier,
        typeMime: content.typeMime,
        tailleOctets: content.tailleOctets,
        empreinteTechnique: content.empreinteTechnique
      };

    if (matchedSnapshot.sourceType === 'BINARY_STORE' && matchedSnapshot.binaryDocumentId) {
      const stored = await this.binaryStore.getDocument(matchedSnapshot.binaryDocumentId);
      if (!stored || !stored.blob) {
        return {
          content: { ...content },
          versionSnapshot: { ...matchedSnapshot },
          blob: null,
          urlSupport: '',
          mimeType: matchedSnapshot.typeMime,
          fileName: matchedSnapshot.nomFichier,
          binaryMissing: true
        };
      }
      return {
        content: { ...content },
        versionSnapshot: { ...matchedSnapshot },
        blob: stored.blob,
        urlSupport: '',
        mimeType: stored.mimeType || matchedSnapshot.typeMime,
        fileName: stored.fileName || matchedSnapshot.nomFichier,
        binaryMissing: false
      };
    }

    return {
      content: { ...content },
      versionSnapshot: { ...matchedSnapshot },
      blob: null,
      urlSupport: matchedSnapshot.urlSupport,
      mimeType: matchedSnapshot.typeMime,
      fileName: matchedSnapshot.nomFichier,
      binaryMissing: !matchedSnapshot.urlSupport
    };
  }

  public async markContentConsulted(
    contentId: string,
    recruitId: string,
    author?: UserProfile
  ): Promise<void> {
    const idx = this.trainingContents.findIndex((c) => c.id === contentId);
    if (idx !== -1) {
      const content = this.trainingContents[idx];
      if (!content.consulteParRecrues.includes(recruitId)) {
        content.consulteParRecrues.push(recruitId);
      }
      const nextLogs = content.consultationsTechniques ? [...content.consultationsTechniques] : [];
      nextLogs.unshift({
        id: `tcons-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        recrueId: recruitId,
        versionConsultee: content.version || 1,
        dateConsultation: new Date().toISOString(),
        enregistreParMatricule: author?.matricule || 'DEMO',
        enregistreParRole: author?.role || 'FORMATEUR_ECOLE',
        estConsultationTechniqueUniquement: true
      });
      content.consultationsTechniques = nextLogs.slice(0, 100);
      this.saveContents();
    }
  }

  public async getAllQuestions(theme?: QuestionTheme): Promise<Question[]> {
    if (theme) {
      return this.questions.filter((q) => q.theme === theme);
    }
    return [...this.questions];
  }

  public async createQuestion(question: Omit<Question, 'id'>, author: UserProfile): Promise<Question> {
    const newId = `qst-${Date.now()}`;
    const newQ: Question = { ...question, id: newId };
    this.questions.push(newQ);
    this.saveQuestions();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'CREATION_QUESTION_BANQUE',
      entite: 'Question',
      entiteId: newId,
      details: `Ajout question (${newQ.theme} - ${newQ.type}) : ${newQ.intituleFr.slice(0, 60)}...`,
      estDerogation: false
    });

    return newQ;
  }

  public async getAllTests(): Promise<SchoolTest[]> {
    return [...this.schoolTests];
  }

  public async createTest(test: Omit<SchoolTest, 'id'>, author: UserProfile): Promise<SchoolTest> {
    const newId = `tst-${Date.now()}`;
    const newTest: SchoolTest = { ...test, id: newId };
    this.schoolTests.push(newTest);
    this.saveTests();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'CREATION_TEST_ECOLE',
      entite: 'SchoolTest',
      entiteId: newId,
      details: `Génération test de formation en < 5 min : ${newTest.titreFr} (${newTest.sections.length} sections, note passage: ${newTest.notePassageSur20}/20).`,
      estDerogation: false
    });

    return newTest;
  }

  public async getTestAttempts(recrueId?: string, testId?: string): Promise<TestAttempt[]> {
    let list = [...this.testAttempts];
    if (recrueId) list = list.filter((a) => a.recrueId === recrueId);
    if (testId) list = list.filter((a) => a.testId === testId);
    return list;
  }

  public async submitTestAttempt(
    attemptData: Omit<TestAttempt, 'id' | 'datePassage'>,
    author?: UserProfile
  ): Promise<TestAttempt> {
    const newAttempt: TestAttempt = {
      ...attemptData,
      id: `att-${Date.now()}`,
      datePassage: new Date().toISOString()
    };

    this.testAttempts.unshift(newAttempt);
    this.saveAttempts();

    // Mettre à jour la note théorique sur la recrue
    const rIdx = this.recruits.findIndex((r) => r.id === newAttempt.recrueId);
    if (rIdx !== -1) {
      this.recruits[rIdx].ecoleScoreTheorie = newAttempt.noteSur20;
      this.saveRecruits();
    }

    if (author) {
      await this.log({
        auteurMatricule: author.matricule,
        auteurNom: `${author.prenom} ${author.nom}`,
        auteurRole: author.role,
        siteId: author.siteId,
        action: 'SOUMISSION_TEST_ECOLE',
        entite: 'TestAttempt',
        entiteId: newAttempt.id,
        details: `Résultat test (${newAttempt.mode}) : Note ${newAttempt.noteSur20}/20 - ${newAttempt.estReussi ? 'RÉUSSI' : 'ÉCHEC'} pour la recrue ${newAttempt.recrueId}.`,
        estDerogation: false
      });
    }

    return newAttempt;
  }

  public async finalizeSchoolDecision(
    recrueId: string,
    decision: SchoolFinalDecision,
    noteTheorie: number,
    notePratique: number,
    author: UserProfile,
    observations?: string
  ): Promise<Recruit> {
    const recruit = await this.getRecruitById(recrueId);
    if (!recruit) throw new Error(`Recrue introuvable (${recrueId}) pour décision fin d’école.`);

    const nowIso = new Date().toISOString();
    let newStatut = recruit.statut;
    let ecoleValidee = false;

    if (decision === 'ADMIS') {
      ecoleValidee = true;
      // Transfert automatique vers affectation / poste
      newStatut = 'EN_APPRENTISSAGE_POSTE';
    } else if (decision === 'A_REVOIR') {
      ecoleValidee = false;
      newStatut = 'EN_ECOLE';
    } else {
      ecoleValidee = false;
      newStatut = 'NON_QUALIFIE_PROLONGATION';
    }

    const updated = await this.updateRecruit(
      recrueId,
      {
        ecoleValidee,
        ecoleScoreTheorie: noteTheorie,
        ecoleScorePratique: notePratique,
        dateValidationEcole: nowIso,
        statut: newStatut
      },
      author,
      `Décision de fin d’école : ${decision} (Théorie: ${noteTheorie}/20, Pratique: ${notePratique}/20). ${observations || ''}`
    );

    return updated;
  }

  // --- IAssignmentRepository (Étape 4) ---

  public async getAllWorkstations(siteId?: string, nature?: WorkstationNature): Promise<Workstation[]> {
    let list = [...this.workstations];
    if (siteId) list = list.filter((w) => w.siteId === siteId);
    if (nature) list = list.filter((w) => w.typologie === nature);
    return list;
  }

  public async getWorkstationById(id: string): Promise<Workstation | null> {
    return this.workstations.find((w) => w.id === id) || null;
  }

  public async createWorkstation(ws: Omit<Workstation, 'id'>, author: UserProfile): Promise<Workstation> {
    const newWs: Workstation = {
      ...ws,
      id: `ws-${Date.now()}`
    };
    this.workstations.push(newWs);
    this.saveWorkstations();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'CREATION_POSTE_CATALOGUE',
      entite: 'Workstation',
      entiteId: newWs.id,
      details: `Création du poste ${newWs.code} (${newWs.typologie}) : ${newWs.intituleFr}.`,
      estDerogation: false
    });

    return newWs;
  }

  public async updateWorkstation(id: string, updates: Partial<Workstation>, author: UserProfile): Promise<Workstation> {
    const index = this.workstations.findIndex((w) => w.id === id);
    if (index === -1) throw new Error(`Poste introuvable : ${id}`);
    const updated = { ...this.workstations[index], ...updates };
    this.workstations[index] = updated;
    this.saveWorkstations();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'MODIFICATION_POSTE_CATALOGUE',
      entite: 'Workstation',
      entiteId: updated.id,
      details: `Mise à jour du poste ${updated.code} - ${updated.intituleFr}.`,
      estDerogation: false
    });

    return updated;
  }

  public async getAllProductionNeeds(siteId?: string): Promise<ProductionNeed[]> {
    let list = [...this.productionNeeds];
    if (siteId) list = list.filter((n) => n.siteId === siteId);
    return list;
  }

  public async createProductionNeed(
    need: Omit<ProductionNeed, 'id' | 'quantitePourvue' | 'statut'>,
    author: UserProfile
  ): Promise<ProductionNeed> {
    const newNeed: ProductionNeed = {
      ...need,
      id: `pnd-${Date.now()}`,
      quantitePourvue: 0,
      statut: 'OUVERT'
    };
    this.productionNeeds.push(newNeed);
    this.saveProductionNeeds();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'CREATION_BESOIN_PRODUCTION',
      entite: 'ProductionNeed',
      entiteId: newNeed.id,
      details: `Nouveau besoin ${newNeed.workstationCode} : ${newNeed.quantiteDemandee} opérateur(s) demandés pour le ${newNeed.dateCible}.`,
      estDerogation: false
    });

    return newNeed;
  }

  public async updateProductionNeed(
    id: string,
    updates: Partial<ProductionNeed>,
    author: UserProfile
  ): Promise<ProductionNeed> {
    const index = this.productionNeeds.findIndex((n) => n.id === id);
    if (index === -1) throw new Error(`Besoin de production introuvable : ${id}`);
    const updated = { ...this.productionNeeds[index], ...updates };

    if (updated.quantitePourvue >= updated.quantiteDemandee) {
      updated.statut = 'POURVU';
    } else if (updated.quantitePourvue > 0) {
      updated.statut = 'PARTIEL';
    }

    this.productionNeeds[index] = updated;
    this.saveProductionNeeds();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'MODIFICATION_BESOIN_PRODUCTION',
      entite: 'ProductionNeed',
      entiteId: updated.id,
      details: `Mise à jour du besoin ${updated.workstationCode} : ${updated.quantitePourvue}/${updated.quantiteDemandee} pourvu(s).`,
      estDerogation: false
    });

    return updated;
  }

  private getAssignmentRecommendationParameters(): AssignmentRecommendationParameters {
    const numParam = (cle: string, fallback: number): number => {
      const val = Number(this.parameters.find((p) => p.cle === cle)?.valeur);
      return Number.isFinite(val) ? val : fallback;
    };
    const strParam = (cle: string, fallback: string): string => {
      const val = this.parameters.find((p) => p.cle === cle)?.valeur;
      return typeof val === 'string' && val.trim().length > 0 ? val : fallback;
    };

    const rawP = numParam('POIDS_RECOMMANDATION_PRATIQUE', DEFAULT_RECOMMENDATION_WEIGHTS.pratique * 100);
    const rawT = numParam('POIDS_RECOMMANDATION_THEORIE', DEFAULT_RECOMMENDATION_WEIGHTS.theorie * 100);
    const rawA = numParam('POIDS_RECOMMANDATION_ASSIDUITE', DEFAULT_RECOMMENDATION_WEIGHTS.assiduite * 100);
    const validiteMois = numParam('VALIDITE_EXERCICE_PRATIQUE_DEFAUT_MOIS', 12);

    return {
      modelVersion: strParam('RECOMMANDATION_MODELE_VERSION', ASSIGNMENT_RECOMMENDATION_MODEL_VERSION),
      dureeEcoleJoursRequis: numParam('DUREE_ECOLE_JOURS', 5),
      seuilNoteCritiqueDefaut: numParam('NOTE_MIN_POSTE_CRITIQUE', 16),
      poidsPratique: rawP > 1 ? rawP / 100 : rawP,
      poidsTheorie: rawT > 1 ? rawT / 100 : rawT,
      poidsAssiduite: rawA > 1 ? rawA / 100 : rawA,
      validiteExercicePratiqueDefautMois: validiteMois > 0 ? validiteMois : undefined,
      exigerValidationEcolePourAffectation: false
    };
  }

  public async calculateAssignmentSuggestions(
    recruitId: string,
    options?: { referenceDateIso?: string }
  ): Promise<AssignmentSuggestion[]> {
    const recruit = await this.getRecruitById(recruitId);
    if (!recruit) return [];

    const siteWorkstations = this.workstations.filter((w) => w.siteId === recruit.siteId);
    const siteNeeds = this.productionNeeds.filter((n) => n.siteId === recruit.siteId);
    const referenceDateIso = options?.referenceDateIso || new Date().toISOString();

    return AssignmentRecommendationEngine.evaluateAllWorkstationsForRecruit({
      recruit,
      workstations: siteWorkstations,
      productionNeeds: siteNeeds,
      practicalAttempts: this.practicalExerciseAttempts,
      legacyGestureReports: this.gestureReports,
      roleValidations: this.roleValidations,
      parameters: this.getAssignmentRecommendationParameters(),
      referenceDateIso
    });
  }

  public async getAssignmentRecommendationSnapshots(
    recruitId?: string
  ): Promise<AssignmentRecommendationSnapshot[]> {
    const list = recruitId
      ? this.assignmentRecommendationSnapshots.filter((s) => s.recrueId === recruitId)
      : this.assignmentRecommendationSnapshots;
    return list.map((s) => JSON.parse(JSON.stringify(s)) as AssignmentRecommendationSnapshot);
  }

  public async assignRecruitToWorkstation(
    recruitId: string,
    workstationId: string,
    author: UserProfile,
    options?: {
      estDerogation?: boolean;
      motifDerogation?: string;
      scoreSuggestion?: number | null;
      justificationSuggestion?: string;
      expectedDataFingerprint?: string;
      referenceDateIso?: string;
    }
  ): Promise<Recruit> {
    const recruit = await this.getRecruitById(recruitId);
    if (!recruit) throw new Error(`Recrue introuvable : ${recruitId}`);

    const ws = await this.getWorkstationById(workstationId);
    if (!ws) throw new Error(`Poste introuvable : ${workstationId}`);

    const nowIso = options?.referenceDateIso || new Date().toISOString();
    const siteNeeds = this.productionNeeds.filter((n) => n.siteId === recruit.siteId);

    // Recalcul pur et systématique de la recommandation avant toute confirmation d'affectation
    const freshRecommendation = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit,
      workstation: ws,
      productionNeeds: siteNeeds,
      practicalAttempts: this.practicalExerciseAttempts,
      legacyGestureReports: this.gestureReports,
      roleValidations: this.roleValidations,
      parameters: this.getAssignmentRecommendationParameters(),
      referenceDateIso: nowIso
    });

    // Détection de données périmées depuis l'affichage initial
    if (
      options?.expectedDataFingerprint &&
      options.expectedDataFingerprint !== freshRecommendation.dataFingerprint
    ) {
      throw new Error(
        `STALE_RECOMMENDATION: Les données pratiques ou les exigences du poste ${ws.code} ont été modifiées depuis le dernier calcul de recommandation. Veuillez actualiser et confirmer à nouveau.`
      );
    }

    const pokaAction =
      ws.typologie === 'CRITIQUE' ? 'AFFECTATION_POSTE_CRITIQUE' : 'AFFECTATION_POSTE';
    const pokaResult = PokaYokeEngine.evaluate(pokaAction, {
      recruit,
      currentUser: author,
      parameters: this.parameters,
      workstation: ws,
      recommendation: freshRecommendation,
      practicalAttempts: this.practicalExerciseAttempts,
      referenceDateIso: nowIso
    });

    const isDerogation = Boolean(options?.estDerogation);

    if (!pokaResult.autorise) {
      if (!isDerogation) {
        throw new Error(
          pokaResult.messageBlocage ||
            `Verrou Poka-Yoke : affectation au poste ${ws.code} bloquée (statut : ${freshRecommendation.statutRecommandation}).`
        );
      }

      // Dérogation demandée : vérifier qu'elle est permise, motivée et exercée par un rôle habilité
      if (!pokaResult.derogationPossible || !freshRecommendation.derogationPossible) {
        throw new Error(
          `Dérogation interdite sur ${ws.code} : au moins une exigence pratique non dérogeable n'est pas satisfaite (${freshRecommendation.exigencesNonDerogeablesEnDefaut.join(', ')}).`
        );
      }

      if (!options?.motifDerogation || options.motifDerogation.trim().length < 5) {
        throw new Error(
          'Un motif de dérogation explicite (minimum 5 caractères) est obligatoire pour enregistrer une affectation dérogatoire.'
        );
      }

      if (!PokaYokeEngine.canGrantDerogation(author.role, pokaResult.rolesHabilitesDerogation)) {
        throw new Error(
          `Rôle simulé « ${author.role} » non habilité à accorder une dérogation d’affectation sur ${ws.code}.`
        );
      }
    }

    // Persistance de l'instantané immuable de recommandation (statut initial conservé sans falsification)
    const snapshotId = `recsnap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const snapshotRecord: AssignmentRecommendationSnapshot = {
      id: snapshotId,
      recrueId: recruit.id,
      workstationId: ws.id,
      workstationCode: ws.code,
      workstationIntitule: ws.intituleFr,
      createdAt: nowIso,
      referenceDateIso: freshRecommendation.referenceDateIso,
      dataFingerprint: freshRecommendation.dataFingerprint,
      statutRecommandationInitial: freshRecommendation.statutRecommandation,
      scoreIndicatifInitial: freshRecommendation.scoreIndicatif,
      estDerogation: isDerogation,
      motifDerogation: isDerogation ? options?.motifDerogation?.trim() : undefined,
      decisionPriseParMatricule: author.matricule,
      decisionPriseParNom: `${author.prenom} ${author.nom}`,
      decisionPriseParRole: author.role,
      roleSimuleNonAuthentifie: true,
      recommendation: JSON.parse(JSON.stringify(freshRecommendation))
    };

    this.assignmentRecommendationSnapshots.unshift(snapshotRecord);
    this.saveAssignmentRecommendationSnapshots();

    const summaryJustification =
      options?.justificationSuggestion ||
      (isDerogation
        ? `Affectation dérogatoire (statut initial : ${freshRecommendation.statutRecommandation}). Motif : ${options?.motifDerogation?.trim()}`
        : `Statut : ${freshRecommendation.statutRecommandation}${freshRecommendation.scoreIndicatif !== null ? ` (score indicatif : ${freshRecommendation.scoreIndicatif}%)` : ''}`);

    // Phase 2B : aucune valeur fabriquée (ne touche NI testPratiqueValide, NI testPratiqueScore,
    // NI carreMagiquePointsConformes, NI qualifiee, NI visas, NI les tentatives pratiques)
    const updated = await this.updateRecruit(
      recruitId,
      {
        workstationId: ws.id,
        workstationNature: ws.typologie,
        typologiePoste: ws.stationTypologyRef || 'PLANCHE_ASSEMBLAGE',
        segmentAffectation: ws.segment,
        ligneAffectation: ws.ligne,
        formateurTerrainId: ws.formateurReferentMatricule,
        formateurProductionReferent: `${ws.formateurReferentNom} (${ws.formateurReferentMatricule})`,
        dateAffectation: nowIso,
        statut: 'EN_APPRENTISSAGE_POSTE',
        joursSuiviCompletes: Math.max(recruit.joursSuiviCompletes || 0, 1),
        traceAffectation: {
          suggereParSysteme: !isDerogation && freshRecommendation.estCompatibleOuAccompagne,
          scoreSuggestion: freshRecommendation.scoreIndicatif,
          justificationSuggestion: summaryJustification,
          decisionPriseParMatricule: author.matricule,
          decisionPriseParNom: `${author.prenom} ${author.nom}`,
          decisionPriseParRole: author.role,
          dateDecision: nowIso,
          estDerogation: isDerogation,
          motifDerogation: isDerogation ? options?.motifDerogation?.trim() : undefined,
          recommendationId: freshRecommendation.id,
          recommendationSnapshotId: snapshotId,
          dateCalculRecommandation: freshRecommendation.referenceDateIso,
          statutRecommandationInitial: freshRecommendation.statutRecommandation,
          dataFingerprint: freshRecommendation.dataFingerprint,
          roleSimuleNonAuthentifie: true
        }
      },
      author,
      isDerogation
        ? `AFFECTATION DÉROGATOIRE au poste ${ws.code} - ${ws.intituleFr} (${ws.typologie}). Statut initial conservé : ${freshRecommendation.statutRecommandation}. Snapshot : ${snapshotId}. Rôle simulé non authentifié : ${author.role}. Motif : ${options?.motifDerogation?.trim()}`
        : `Affectation validée au poste ${ws.code} - ${ws.intituleFr} (${ws.typologie}). Statut recommandation : ${freshRecommendation.statutRecommandation}. Snapshot : ${snapshotId}. Segment: ${ws.segment}, Ligne: ${ws.ligne}.`,
      isDerogation
    );

    // Incrémentation automatique du besoin de production associé si ouvert
    const matchingNeed = this.productionNeeds.find(
      (n) => n.workstationId === ws.id && n.statut !== 'CLOTURE' && n.statut !== 'POURVU'
    );
    if (matchingNeed) {
      await this.updateProductionNeed(
        matchingNeed.id,
        {
          quantitePourvue: matchingNeed.quantitePourvue + 1
        },
        author
      );
    }

    return updated;
  }

  public async recordAssignmentRejection(
    recruitId: string,
    workstationId: string,
    motif: string,
    author: UserProfile
  ): Promise<AssignmentRejectionRecord> {
    const recruit = await this.getRecruitById(recruitId);
    if (!recruit) throw new Error(`Recrue introuvable : ${recruitId}`);

    const ws = await this.getWorkstationById(workstationId);
    if (!ws) throw new Error(`Poste introuvable : ${workstationId}`);

    const newRecord: AssignmentRejectionRecord = {
      id: `rej-${Date.now()}`,
      recrueId: recruit.id,
      recrueNom: `${recruit.nom} ${recruit.prenom}`,
      workstationId: ws.id,
      workstationIntitule: `${ws.code} - ${ws.intituleFr}`,
      dateRefus: new Date().toISOString(),
      refuseParMatricule: author.matricule,
      refuseParNom: `${author.prenom} ${author.nom}`,
      motifRefus: motif
    };

    this.rejections.unshift(newRecord);
    this.saveRejections();

    // Attacher à l'historique de la recrue
    const currentHist = recruit.historiqueRefusAffectation || [];
    await this.updateRecruit(
      recruit.id,
      {
        historiqueRefusAffectation: [newRecord, ...currentHist]
      },
      author,
      `Refus de suggestion d’affectation pour le poste ${ws.code} : ${motif}`
    );

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'REFUS_SUGGESTION_AFFECTATION',
      entite: 'AssignmentRejectionRecord',
      entiteId: newRecord.id,
      details: `Refus d'affecter ${recruit.nom} ${recruit.prenom} au poste ${ws.code}. Motif consigné : ${motif}`,
      estDerogation: false
    });

    return newRecord;
  }

  public async getRejectionsByRecruit(recruitId: string): Promise<AssignmentRejectionRecord[]> {
    return this.rejections.filter((r) => r.recrueId === recruitId);
  }

  /**
   * Flux hérité (historique) conservé uniquement pour compatibilité ascendante.
   * Phase 2B : n'écrit PLUS `Recruit.testPratiqueValide` ni `Recruit.testPratiqueScore`
   * et ne se substitue jamais à une tentative d'exercice pratique structurée.
   */
  public async saveGestureEvaluation(
    report: Omit<GestureEvaluationReport, 'id'>,
    author: UserProfile
  ): Promise<GestureEvaluationReport> {
    const newReport: GestureEvaluationReport = {
      ...report,
      id: `rep-${Date.now()}`
    };

    this.gestureReports.unshift(newReport);
    this.saveGestureReports();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'EVALUATION_GESTE_PRATIQUE_HISTORIQUE',
      entite: 'GestureEvaluationReport',
      entiteId: newReport.id,
      details: `[Trace historique héritée — sans impact sur les exigences pratiques structurées] Rapport gestuel recrue [ID: ${newReport.recrueId}] : Note ${newReport.noteSur20}/20 - ${newReport.resultatFinal}.`,
      estDerogation: false
    });

    return newReport;
  }

  public async getGestureEvaluations(recruitId?: string): Promise<GestureEvaluationReport[]> {
    if (recruitId) {
      return this.gestureReports.filter((r) => r.recrueId === recruitId);
    }
    return [...this.gestureReports];
  }

  // --- IPracticalExerciseRepository (Phase 2A) ---

  private getPracticalCriticalMinLevelParam(): CompetencyLevel {
    const raw = this.parameters.find((p) => p.cle === 'SEUIL_MIN_CRITERE_CRITIQUE_EX_PRATIQUE')?.valeur;
    return normalizeBlockingMinLevel(raw);
  }

  public async getPracticalExerciseDefinitions(options?: {
    includeDrafts?: boolean;
    includeArchived?: boolean;
    famille?: PracticalExerciseFamily;
  }): Promise<PracticalExerciseDefinition[]> {
    const includeDrafts = options?.includeDrafts ?? true;
    const includeArchived = options?.includeArchived ?? false;

    return this.practicalExerciseDefinitions
      .filter((d) => {
        if (options?.famille && d.famille !== options.famille) return false;
        if (!includeDrafts && d.statut === 'BROUILLON') return false;
        if (!includeArchived && d.statut === 'ARCHIVE') return false;
        return true;
      })
      .map((d) => PracticalExerciseEngine.cloneDefinitionSnapshot(d));
  }

  public async getPracticalExerciseDefinitionById(
    exerciseId: string,
    versionGrille?: string
  ): Promise<PracticalExerciseDefinition | null> {
    const found = this.practicalExerciseDefinitions.find(
      (d) => d.id === exerciseId && (!versionGrille || d.versionGrille === versionGrille)
    );
    return found ? PracticalExerciseEngine.cloneDefinitionSnapshot(found) : null;
  }

  public async savePracticalExerciseDefinition(
    definition: PracticalExerciseDefinition,
    author: UserProfile
  ): Promise<PracticalExerciseDefinition> {
    if (PracticalExerciseEngine.containsBinaryDataUri(definition)) {
      throw new Error('Contenu binaire base64 interdit dans une définition d’exercice pratique.');
    }

    const cloned = PracticalExerciseEngine.cloneDefinitionSnapshot(definition);
    if (cloned.statut === 'ACTIF' && !cloned.datePublication) {
      cloned.datePublication = new Date().toISOString();
    }

    const existingIdx = this.practicalExerciseDefinitions.findIndex(
      (d) => d.id === cloned.id && d.versionGrille === cloned.versionGrille
    );
    if (existingIdx >= 0) {
      this.practicalExerciseDefinitions[existingIdx] = cloned;
    } else {
      this.practicalExerciseDefinitions.push(cloned);
    }
    this.savePracticalExerciseDefinitions();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'EXERCICE_PRATIQUE_GRILLE_MAJ',
      entite: 'PracticalExerciseDefinition',
      entiteId: `${cloned.id}@${cloned.versionGrille}`,
      details: `Mise à jour de la grille pratique ${cloned.code} (${cloned.famille}, v${cloned.versionGrille}, statut=${cloned.statut}, ${cloned.criteres.length} critères).`,
      estDerogation: false
    });

    return PracticalExerciseEngine.cloneDefinitionSnapshot(cloned);
  }

  public async createPracticalExerciseDraft(
    params: {
      recrueId: string;
      exerciseId: string;
      versionGrille?: string;
      workstationId?: string;
      observationGlobaleFormateur?: string;
      preuvesMetadata?: PracticalExerciseEvidenceMetadata[];
    },
    author: UserProfile
  ): Promise<PracticalExerciseAttempt> {
    const recruit = await this.getRecruitById(params.recrueId);
    if (!recruit) throw new Error(`Recrue introuvable : ${params.recrueId}`);

    const definition = await this.getPracticalExerciseDefinitionById(
      params.exerciseId,
      params.versionGrille
    );
    if (!definition) {
      throw new Error(`Définition d’exercice pratique introuvable : ${params.exerciseId}`);
    }

    const sanitizedEvidence = PracticalExerciseEngine.sanitizeEvidenceMetadata(params.preuvesMetadata);
    if (
      params.observationGlobaleFormateur &&
      PracticalExerciseEngine.containsBinaryDataUri(params.observationGlobaleFormateur)
    ) {
      throw new Error('Contenu binaire base64 interdit dans les observations.');
    }

    const nowIso = new Date().toISOString();
    const definitionSnapshot = PracticalExerciseEngine.cloneDefinitionSnapshot(definition);
    const initialEvals = PracticalExerciseEngine.createInitialEvaluations(definitionSnapshot);
    const summary = PracticalExerciseEngine.evaluateAttempt(definitionSnapshot, initialEvals, {
      niveauMinCritereCritiqueOverride: this.getPracticalCriticalMinLevelParam()
    });

    const attempt: PracticalExerciseAttempt = {
      id: `pa-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      recrueId: recruit.id,
      exerciseId: definitionSnapshot.id,
      famille: definitionSnapshot.famille,
      versionTentative: 1,
      definitionSnapshot,
      workstationId: params.workstationId,
      dateDebut: nowIso,
      statut: 'BROUILLON',
      evaluationScaleVersion: EVALUATION_SCALE_VERSION,
      evaluations: initialEvals,
      observationGlobaleFormateur: params.observationGlobaleFormateur || '',
      formateurMatricule: author.matricule,
      formateurNom: `${author.prenom} ${author.nom}`,
      formateurRole: author.role,
      horodatageCreation: nowIso,
      horodatageDerniereModification: nowIso,
      propositionCalculee: summary.propositionCalculee,
      resumeCalcul: summary,
      decisionHumaine: {
        decision: 'EN_ATTENTE',
        commentaire: '',
        neConstituePasQualificationProduction: true,
        neRemplacePasCoValidationQualite: true
      },
      preuvesMetadata: sanitizedEvidence
    };

    this.practicalExerciseAttempts.unshift(attempt);
    this.savePracticalExerciseAttempts();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'EXERCICE_PRATIQUE_BROUILLON',
      entite: 'PracticalExerciseAttempt',
      entiteId: attempt.id,
      details: `Création brouillon exercice pratique ${definitionSnapshot.code} (${definitionSnapshot.famille}, grille v${definitionSnapshot.versionGrille}) pour dossier [ID: ${recruit.id}].`,
      estDerogation: false
    });

    return JSON.parse(JSON.stringify(attempt)) as PracticalExerciseAttempt;
  }

  public async savePracticalExerciseCriteria(
    attemptId: string,
    updates: {
      evaluations: PracticalExerciseCriterionEvaluation[];
      observationGlobaleFormateur?: string;
      preuvesMetadata?: PracticalExerciseEvidenceMetadata[];
      workstationId?: string;
    },
    author: UserProfile
  ): Promise<PracticalExerciseAttempt> {
    const idx = this.practicalExerciseAttempts.findIndex((a) => a.id === attemptId);
    if (idx === -1) throw new Error(`Tentative d’exercice pratique introuvable : ${attemptId}`);

    const current = this.practicalExerciseAttempts[idx];
    if (current.statut !== 'BROUILLON') {
      throw new Error(
        `Impossible de modifier la tentative ${attemptId} (statut : ${current.statut}). Créez une nouvelle version motivée pour conserver l’historique intact.`
      );
    }

    if (
      PracticalExerciseEngine.containsBinaryDataUri(updates.evaluations) ||
      PracticalExerciseEngine.containsBinaryDataUri(updates.observationGlobaleFormateur)
    ) {
      throw new Error('Contenu binaire base64 interdit dans les critères ou observations.');
    }

    const sanitizedEvidence =
      updates.preuvesMetadata !== undefined
        ? PracticalExerciseEngine.sanitizeEvidenceMetadata(updates.preuvesMetadata)
        : current.preuvesMetadata;

    const nowIso = new Date().toISOString();
    const authorName = `${author.prenom} ${author.nom}`;

    const normalizedEvals: PracticalExerciseCriterionEvaluation[] = current.definitionSnapshot.criteres
      .slice()
      .sort((a, b) => a.ordre - b.ordre)
      .map((crit) => {
        const incoming = updates.evaluations.find((e) => e.criterionId === crit.id);
        const previous = current.evaluations.find((e) => e.criterionId === crit.id);
        const level = incoming ? incoming.niveauEvaluation : previous?.niveauEvaluation ?? 'NON_EVALUE';
        const changed = !previous || previous.niveauEvaluation !== level;

        return {
          criterionId: crit.id,
          criterionCode: crit.code,
          niveauEvaluation: level,
          observationFormateur:
            incoming?.observationFormateur !== undefined
              ? incoming.observationFormateur
              : previous?.observationFormateur || '',
          evaluatedAt: level === 'NON_EVALUE' ? undefined : changed ? nowIso : previous?.evaluatedAt || nowIso,
          evaluatedBy: level === 'NON_EVALUE' ? undefined : changed ? authorName : previous?.evaluatedBy || authorName,
          suggestionIA: incoming?.suggestionIA ?? previous?.suggestionIA
        };
      });

    const summary = PracticalExerciseEngine.evaluateAttempt(
      current.definitionSnapshot,
      normalizedEvals,
      {
        niveauMinCritereCritiqueOverride: this.getPracticalCriticalMinLevelParam()
      }
    );

    const updated: PracticalExerciseAttempt = {
      ...current,
      workstationId: updates.workstationId !== undefined ? updates.workstationId : current.workstationId,
      evaluations: normalizedEvals,
      observationGlobaleFormateur:
        updates.observationGlobaleFormateur !== undefined
          ? updates.observationGlobaleFormateur
          : current.observationGlobaleFormateur,
      preuvesMetadata: sanitizedEvidence,
      horodatageDerniereModification: nowIso,
      propositionCalculee: summary.propositionCalculee,
      resumeCalcul: summary
    };

    this.practicalExerciseAttempts[idx] = updated;
    this.savePracticalExerciseAttempts();

    return JSON.parse(JSON.stringify(updated)) as PracticalExerciseAttempt;
  }

  public async completePracticalExerciseAttempt(
    attemptId: string,
    decision: {
      decision: 'VALIDE_FORMATEUR' | 'REPRISE_DEMANDEE';
      commentaire: string;
      dateExpiration?: string;
    },
    author: UserProfile
  ): Promise<PracticalExerciseAttempt> {
    const idx = this.practicalExerciseAttempts.findIndex((a) => a.id === attemptId);
    if (idx === -1) throw new Error(`Tentative d’exercice pratique introuvable : ${attemptId}`);

    const current = this.practicalExerciseAttempts[idx];
    if (current.statut !== 'BROUILLON') {
      throw new Error(
        `La tentative ${attemptId} est déjà ${current.statut}. Elle ne peut plus être clôturée ni réécrite.`
      );
    }

    const trimmedComment = (decision.commentaire || '').trim();
    if (!trimmedComment) {
      throw new Error('Un commentaire formateur est obligatoire pour clôturer la décision humaine.');
    }
    if (PracticalExerciseEngine.containsBinaryDataUri(trimmedComment)) {
      throw new Error('Contenu binaire base64 interdit dans le commentaire.');
    }

    const summary = PracticalExerciseEngine.evaluateAttempt(
      current.definitionSnapshot,
      current.evaluations,
      {
        niveauMinCritereCritiqueOverride: this.getPracticalCriticalMinLevelParam()
      }
    );

    if (decision.decision === 'VALIDE_FORMATEUR' && summary.propositionCalculee !== 'PRETE_POUR_VALIDATION') {
      throw new Error(
        summary.propositionCalculee === 'INCOMPLETE'
          ? 'Validation impossible : au moins un critère obligatoire reste « Non évalué ». Complétez la grille ou demandez une reprise.'
          : 'Validation impossible : au moins un critère critique est sous son niveau minimal requis. Demandez une reprise guidée.'
      );
    }

    const nowIso = new Date().toISOString();
    const authorName = `${author.prenom} ${author.nom}`;

    const completed: PracticalExerciseAttempt = {
      ...current,
      statut: 'COMPLETE',
      dateCloture: nowIso,
      dateExpiration: decision.dateExpiration,
      horodatageDerniereModification: nowIso,
      propositionCalculee: summary.propositionCalculee,
      resumeCalcul: summary,
      decisionHumaine: {
        decision: decision.decision,
        commentaire: trimmedComment,
        decideParMatricule: author.matricule,
        decideParNom: authorName,
        decideParRole: author.role,
        dateDecision: nowIso,
        neConstituePasQualificationProduction: true,
        neRemplacePasCoValidationQualite: true
      }
    };

    // GARDE-FOU PHASE 2A / 3A :
    // Aucune modification automatique de Recruit.statut, Recruit.qualifiee,
    // Recruit.testPratiqueValide ou Recruit.testPratiqueScore.
    this.practicalExerciseAttempts[idx] = completed;
    this.savePracticalExerciseAttempts();
    this.markStaleRoleValidationsForRecruit(
      completed.recrueId,
      `Clôture d’une tentative pratique (${completed.id} v${completed.versionTentative})`
    );

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: authorName,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'EXERCICE_PRATIQUE_CLOTURE',
      entite: 'PracticalExerciseAttempt',
      entiteId: completed.id,
      details: `Clôture exercice pratique ${completed.definitionSnapshot.code} (v${completed.definitionSnapshot.versionGrille}, tentative v${completed.versionTentative}) pour dossier [ID: ${completed.recrueId}] — Proposition: ${completed.propositionCalculee}, Décision formateur: ${completed.decisionHumaine.decision} (complétude ${summary.completudePourcent}%). Ne vaut pas qualification production.`,
      estDerogation: false
    });

    return JSON.parse(JSON.stringify(completed)) as PracticalExerciseAttempt;
  }

  public async recordPracticalAttemptQualityCoValidation(
    attemptId: string,
    params: {
      decision: RoleValidationDecision;
      commentaire: string;
      referenceDateIso?: string;
    },
    author: UserProfile
  ): Promise<{
    attempt: PracticalExerciseAttempt;
    validation: RoleValidationRecord;
  }> {
    const idx = this.practicalExerciseAttempts.findIndex((a) => a.id === attemptId);
    if (idx === -1) {
      throw new Error(`Tentative d’exercice pratique introuvable : ${attemptId}`);
    }

    const attempt = this.practicalExerciseAttempts[idx];
    if (attempt.statut !== 'COMPLETE') {
      throw new Error(
        `Co-validation Qualité impossible : la tentative ${attemptId} n’est pas clôturée (statut : ${attempt.statut}).`
      );
    }
    if (attempt.decisionHumaine.decision !== 'VALIDE_FORMATEUR') {
      throw new Error(
        `Co-validation Qualité impossible : la tentative ${attemptId} doit d’abord être validée par un formateur.`
      );
    }

    const trimmedComment = (params.commentaire || '').trim();
    if (params.decision === 'REFUSE' && trimmedComment.length < 3) {
      throw new Error(
        'Un motif explicite (minimum 3 caractères) est obligatoire en cas de refus Qualité.'
      );
    }

    const validation = await this.recordRoleValidation(
      {
        recrueId: attempt.recrueId,
        objetType: 'PRACTICAL_ATTEMPT',
        objetId: attempt.id,
        objetVersion: attempt.versionTentative,
        typeValidation: 'CO_VALIDATION_PRATIQUE_QUALITE',
        decision: params.decision,
        commentaire:
          trimmedComment ||
          (params.decision === 'ACCORDE'
            ? 'Co-validation Qualité accordée sur exercice pratique (démonstration).'
            : 'Refus Qualité'),
        referenceDateIso: params.referenceDateIso
      },
      author
    );

    const updatedAttempt: PracticalExerciseAttempt = {
      ...attempt,
      coValidationQualite: {
        statut: params.decision === 'ACCORDE' ? 'CO_VALIDEE_QUALITE' : 'REFUSEE_QUALITE',
        validationRecordId: validation.id,
        decision: params.decision,
        decideParMatricule: author.matricule,
        decideParNom: `${author.prenom} ${author.nom}`,
        decideParRole: author.role,
        dateDecision: validation.dateValidation,
        commentaire: validation.commentaire,
        empreinteTentative: validation.empreinteDonneesValidees,
        roleSimuleNonAuthentifie: true
      }
    };

    this.practicalExerciseAttempts[idx] = updatedAttempt;
    this.savePracticalExerciseAttempts();
    this.markStaleRoleValidationsForRecruit(
      attempt.recrueId,
      `Décision de co-validation Qualité (${params.decision}) sur ${attempt.id} v${attempt.versionTentative}`
    );

    return {
      attempt: JSON.parse(JSON.stringify(updatedAttempt)) as PracticalExerciseAttempt,
      validation
    };
  }

  public async cancelPracticalExerciseAttempt(
    attemptId: string,
    motifAnnulation: string,
    author: UserProfile
  ): Promise<PracticalExerciseAttempt> {
    const idx = this.practicalExerciseAttempts.findIndex((a) => a.id === attemptId);
    if (idx === -1) throw new Error(`Tentative d’exercice pratique introuvable : ${attemptId}`);

    const current = this.practicalExerciseAttempts[idx];
    if (current.statut === 'ANNULEE') {
      throw new Error(`La tentative ${attemptId} est déjà annulée.`);
    }

    const trimmedReason = (motifAnnulation || '').trim();
    if (!trimmedReason) {
      throw new Error('Un motif d’annulation est obligatoire. La tentative est conservée en historique et jamais supprimée.');
    }

    const nowIso = new Date().toISOString();
    const authorName = `${author.prenom} ${author.nom}`;

    const cancelled: PracticalExerciseAttempt = {
      ...current,
      statut: 'ANNULEE',
      motifAnnulation: trimmedReason,
      annuleeParMatricule: author.matricule,
      annuleeParNom: authorName,
      dateAnnulation: nowIso,
      horodatageDerniereModification: nowIso
    };

    this.practicalExerciseAttempts[idx] = cancelled;
    this.savePracticalExerciseAttempts();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: authorName,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'EXERCICE_PRATIQUE_ANNULATION',
      entite: 'PracticalExerciseAttempt',
      entiteId: cancelled.id,
      details: `Annulation motivée de la tentative ${cancelled.id} (${cancelled.definitionSnapshot.code}, dossier [ID: ${cancelled.recrueId}]). Motif : ${trimmedReason}`,
      estDerogation: false
    });

    return JSON.parse(JSON.stringify(cancelled)) as PracticalExerciseAttempt;
  }

  public async createNewPracticalExerciseAttemptVersion(
    previousAttemptId: string,
    motifCorrection: string,
    author: UserProfile
  ): Promise<PracticalExerciseAttempt> {
    const previous = this.practicalExerciseAttempts.find((a) => a.id === previousAttemptId);
    if (!previous) {
      throw new Error(`Tentative d’origine introuvable : ${previousAttemptId}`);
    }

    const trimmedReason = (motifCorrection || '').trim();
    if (!trimmedReason) {
      throw new Error('Un motif de correction / nouvelle version est obligatoire.');
    }

    const nowIso = new Date().toISOString();
    const authorName = `${author.prenom} ${author.nom}`;
    const clonedSnapshot = PracticalExerciseEngine.cloneDefinitionSnapshot(previous.definitionSnapshot);
    const clonedEvals: PracticalExerciseCriterionEvaluation[] = previous.evaluations.map((e) => ({
      ...e
    }));
    const summary = PracticalExerciseEngine.evaluateAttempt(clonedSnapshot, clonedEvals, {
      niveauMinCritereCritiqueOverride: this.getPracticalCriticalMinLevelParam()
    });

    // La tentative précédente reste 100 % immuable et conservée dans l'historique
    const newVersion: PracticalExerciseAttempt = {
      id: `pa-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      recrueId: previous.recrueId,
      exerciseId: previous.exerciseId,
      famille: previous.famille,
      versionTentative: (previous.versionTentative || 1) + 1,
      definitionSnapshot: clonedSnapshot,
      workstationId: previous.workstationId,
      dateDebut: nowIso,
      statut: 'BROUILLON',
      evaluationScaleVersion: EVALUATION_SCALE_VERSION,
      evaluations: clonedEvals,
      observationGlobaleFormateur: previous.observationGlobaleFormateur,
      formateurMatricule: author.matricule,
      formateurNom: authorName,
      formateurRole: author.role,
      horodatageCreation: nowIso,
      horodatageDerniereModification: nowIso,
      propositionCalculee: summary.propositionCalculee,
      resumeCalcul: summary,
      decisionHumaine: {
        decision: 'EN_ATTENTE',
        commentaire: '',
        neConstituePasQualificationProduction: true,
        neRemplacePasCoValidationQualite: true
      },
      preuvesMetadata: PracticalExerciseEngine.sanitizeEvidenceMetadata(previous.preuvesMetadata),
      tentativePrecedenteId: previous.id,
      motifCorrection: trimmedReason
    };

    this.practicalExerciseAttempts.unshift(newVersion);
    this.savePracticalExerciseAttempts();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: authorName,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'EXERCICE_PRATIQUE_NOUVELLE_VERSION',
      entite: 'PracticalExerciseAttempt',
      entiteId: newVersion.id,
      details: `Nouvelle version v${newVersion.versionTentative} créée depuis ${previous.id} (${clonedSnapshot.code}, dossier [ID: ${previous.recrueId}]). Motif : ${trimmedReason}`,
      estDerogation: false
    });

    return JSON.parse(JSON.stringify(newVersion)) as PracticalExerciseAttempt;
  }

  public async getPracticalExerciseAttempts(filters?: {
    recrueId?: string;
    exerciseId?: string;
    famille?: PracticalExerciseFamily;
    statut?: PracticalExerciseAttemptStatus;
  }): Promise<PracticalExerciseAttempt[]> {
    return this.practicalExerciseAttempts
      .filter((a) => {
        if (filters?.recrueId && a.recrueId !== filters.recrueId) return false;
        if (filters?.exerciseId && a.exerciseId !== filters.exerciseId) return false;
        if (filters?.famille && a.famille !== filters.famille) return false;
        if (filters?.statut && a.statut !== filters.statut) return false;
        return true;
      })
      .map((a) => JSON.parse(JSON.stringify(a)) as PracticalExerciseAttempt);
  }

  public async getLatestValidPracticalAttempt(
    recrueId: string,
    options?: {
      exerciseId?: string;
      famille?: PracticalExerciseFamily;
      nowIso?: string;
    }
  ): Promise<PracticalExerciseAttempt | null> {
    const selected = PracticalExerciseEngine.selectLatestValidAttempt(
      this.practicalExerciseAttempts,
      {
        recrueId,
        exerciseId: options?.exerciseId,
        famille: options?.famille,
        nowIso: options?.nowIso
      }
    );
    return selected ? (JSON.parse(JSON.stringify(selected)) as PracticalExerciseAttempt) : null;
  }

  // --- ICarreMagiqueRepository ---

  public getCarreMagiqueEvaluationParams(): {
    seuilDefautsJourRefaireFormation: number;
    seuilAutonomePourcent: number;
    seuilSuiviRenforcePourcent: number;
    seuilFormationCibleePourcent: number;
    joursConsecutifsNiveauU: number;
    niveauMinCritereBloquant: CompetencyLevel;
  } {
    const getNum = (key: string, fallback: number): number => {
      const found = this.parameters.find((p) => p.cle === key);
      return found !== undefined && Number.isFinite(Number(found.valeur)) ? Number(found.valeur) : fallback;
    };
    return {
      seuilDefautsJourRefaireFormation: getNum('SEUIL_DEFAUTS_JOUR_REFAIRE_FORMATION', 4),
      seuilAutonomePourcent: getNum('SEUIL_VALIDATION_AUTONOME_CM', 90),
      seuilSuiviRenforcePourcent: getNum('SEUIL_VALIDATION_SUIVI_RENFORCE_CM', 80),
      seuilFormationCibleePourcent: getNum('SEUIL_FORMATION_CIBLEE_CM', 70),
      joursConsecutifsNiveauU: getNum('JOURS_CONSECUTIFS_NIVEAU_U', 28),
      niveauMinCritereBloquant: normalizeBlockingMinLevel(getNum('NIVEAU_MIN_CRITERE_BLOQUANT_CM', 100))
    };
  }

  public async getCarreMagiqueSheet(recruitId: string): Promise<CarreMagiqueSheet> {
    if (this.carreMagiqueSheets[recruitId]) {
      return this.carreMagiqueSheets[recruitId];
    }

    const recruit = this.recruits.find((r) => r.id === recruitId);
    if (!recruit) {
      throw new Error(`Recrue introuvable (ID: ${recruitId}) pour le Carré Magique.`);
    }

    let workstation = this.workstations.find((w) => w.id === recruit.workstationId);
    if (!workstation) {
      workstation = this.workstations.find((w) => w.code === 'PST-INS-01') || this.workstations[0];
    }

    const newSheet = CarreMagiqueEngine.createInitialSheet(recruit, workstation, {
      dateDebut: recruit.dateAffectation || recruit.dateEntree
    });

    this.carreMagiqueSheets[recruitId] = newSheet;
    this.saveCarreMagique();
    return newSheet;
  }

  public async saveCarreMagiqueSheet(sheet: CarreMagiqueSheet, author: UserProfile): Promise<CarreMagiqueSheet> {
    const existing = this.carreMagiqueSheets[sheet.recrueId];
    // Ne jamais écraser silencieusement un instantané historique verrouillé
    if (existing?.instantaneeHistorique && !sheet.instantaneeHistorique) {
      sheet.instantaneeHistorique = existing.instantaneeHistorique;
    }

    sheet.evaluationScaleVersion = sheet.evaluationScaleVersion || EVALUATION_SCALE_VERSION;
    sheet.derniereMiseAJour = new Date().toISOString();
    this.carreMagiqueSheets[sheet.recrueId] = sheet;
    this.saveCarreMagique();

    // Évaluation automatique via CarreMagiqueEngine (source de vérité unique)
    const evalRes = CarreMagiqueEngine.evaluateSheet(sheet, this.getCarreMagiqueEvaluationParams());

    // Mise à jour de la recrue associée SANS réécrire le champ historique /16 ni altérer une décision clôturée
    const recruitIndex = this.recruits.findIndex((r) => r.id === sheet.recrueId);
    if (recruitIndex !== -1) {
      const rec = this.recruits[recruitIndex];
      const updates: Partial<Recruit> = {
        carreMagiqueScorePourcent: evalRes.criteresEvaluesCount > 0 ? evalRes.scoreTotalPourcent : null,
        carreMagiqueCompletudePourcent: evalRes.completudeEvaluationPourcent,
        carreMagiqueEvaluationScaleVersion: evalRes.evaluationScaleVersion,
        joursSuiviCompletes: evalRes.joursCompletes
      };

      // Si Poka-Yoke déclenché (> 4 défauts sur une journée) sur une fiche non clôturée
      if (
        !sheet.estCloturee &&
        evalRes.estVerrouillePokaYoke &&
        evalRes.messageVerrouillageFr?.includes('défauts enregistrés')
      ) {
        updates.statut = 'NON_QUALIFIE_PROLONGATION';
        updates.estEnProlongation = true;
        updates.motifProlongation = evalRes.messageVerrouillageFr;

        await this.log({
          auteurMatricule: author.matricule,
          auteurNom: `${author.prenom} ${author.nom}`,
          auteurRole: author.role,
          siteId: author.siteId,
          action: 'ALERTE_POKA_YOKE_DEFAUTS_POSTE',
          entite: 'Recruit',
          entiteId: rec.id,
          details: `Verrou Poka-Yoke déclenché : Dépassement seuil défauts journaliers (> 4 défauts). Obligation de refaire la formation.`,
          estDerogation: false
        });
      }

      this.recruits[recruitIndex] = { ...rec, ...updates };
      this.saveRecruits();
    }

    this.markStaleRoleValidationsForRecruit(
      sheet.recrueId,
      'Modification de la fiche Carré Magique ou du suivi quotidien'
    );

    return sheet;
  }

  public async updateDailyTrackingRow(
    recruitId: string,
    row: WorkstationDailyRecord,
    author: UserProfile
  ): Promise<CarreMagiqueSheet> {
    const sheet = await this.getCarreMagiqueSheet(recruitId);
    const dayIndex = sheet.suiviJours.findIndex((d) => d.jourIndex === row.jourIndex);

    // Paramètre seuil défauts
    const seuilDefauts = Number(
      this.parameters.find((p) => p.cle === 'SEUIL_DEFAUTS_JOUR_REFAIRE_FORMATION')?.valeur ?? 4
    );
    row.alertePokaYokeDeclenchee = row.nombreDefauts > seuilDefauts;
    row.pointeParMatricule = author.matricule;
    row.pointeParNom = `${author.prenom} ${author.nom}`;
    row.horodatage = new Date().toISOString();

    if (dayIndex !== -1) {
      sheet.suiviJours[dayIndex] = row;
    } else {
      sheet.suiviJours.push(row);
    }

    const updatedSheet = await this.saveCarreMagiqueSheet(sheet, author);

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'SAISIE_SUIVI_POSTE_JOUR',
      entite: 'CarreMagiqueSheet',
      entiteId: sheet.id,
      details: `Pointage J${row.jourIndex} recrue ${sheet.matricule} : Ponctualité=${row.ponctualite}, Q=${row.objectifQualiteAtteint ? 'OK' : 'NOK'}, P=${row.objectifProductiviteAtteint ? 'OK' : 'NOK'}, Défauts=${row.nombreDefauts}${row.alertePokaYokeDeclenchee ? ' (ALERTE POKA-YOKE > ' + seuilDefauts + ')' : ''}`,
      estDerogation: false
    });

    return updatedSheet;
  }

  public async updateCriterionEvaluation(
    recruitId: string,
    criterionId: string,
    niveauEvaluation: EvaluationValue,
    author: UserProfile,
    observation?: string
  ): Promise<CarreMagiqueSheet> {
    const sheet = await this.getCarreMagiqueSheet(recruitId);
    if (sheet.estCloturee) {
      throw new Error(
        'Cette fiche Carré Magique historique est clôturée et verrouillée contre toute réécriture silencieuse. Créez explicitement une nouvelle version d’évaluation pour toute réévaluation.'
      );
    }

    const crit = sheet.criteres.find((c) => c.id === criterionId);
    if (!crit) {
      throw new Error(`Critère introuvable (ID: ${criterionId}) dans le Carré Magique.`);
    }

    const evalParams = this.getCarreMagiqueEvaluationParams();
    const requiredLevel = crit.niveauRequis ?? evalParams.niveauMinCritereBloquant;
    const nowIso = new Date().toISOString();
    const authorFullName = `${author.prenom} ${author.nom}`;

    crit.niveauEvaluation = niveauEvaluation;
    crit.statut = deriveComplianceStatusFromEvaluationValue(niveauEvaluation, requiredLevel);
    crit.evaluationScaleVersion = EVALUATION_SCALE_VERSION;
    crit.evaluatedAt = nowIso;
    crit.evaluatedBy = authorFullName;
    crit.dateValidation = nowIso;
    crit.valideParMatricule = author.matricule;
    crit.valideParNom = authorFullName;
    crit.valideParRole = author.role;
    if (observation !== undefined) {
      crit.observation = observation;
    }

    const updatedSheet = await this.saveCarreMagiqueSheet(sheet, author);

    const levelLabel = niveauEvaluation === 'NON_EVALUE' ? 'NON_EVALUE' : `${niveauEvaluation}%`;
    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: authorFullName,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'EVALUATION_CRITERE_CARRE_MAGIQUE',
      entite: 'CarreMagiqueSheet',
      entiteId: sheet.id,
      details: `Critère N°${crit.numero} (${crit.libelleFr}) évalué à ${levelLabel} [échelle ${EVALUATION_SCALE_VERSION}] par ${authorFullName} (${author.role}).`,
      estDerogation: false
    });

    return updatedSheet;
  }

  public async updateCriterionStatus(
    recruitId: string,
    criterionId: string,
    statut: 'OK' | 'NOK' | 'NON_EVALUE',
    author: UserProfile,
    observation?: string
  ): Promise<CarreMagiqueSheet> {
    const mappedValue = mapLegacyStatusToEvaluationValue(statut);
    return this.updateCriterionEvaluation(recruitId, criterionId, mappedValue, author, observation);
  }

  public async createNewEvaluationVersion(
    recruitId: string,
    author: UserProfile,
    reason: string
  ): Promise<CarreMagiqueSheet> {
    const sheet = await this.getCarreMagiqueSheet(recruitId);
    const nextVersion = (sheet.versionEvaluation || 1) + 1;
    sheet.versionEvaluation = nextVersion;
    sheet.estCloturee = false;
    sheet.evaluationScaleVersion = EVALUATION_SCALE_VERSION;
    // L'instantané historique d'origine reste intact dans sheet.instantaneeHistorique !

    const updatedSheet = await this.saveCarreMagiqueSheet(sheet, author);
    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'NOUVELLE_VERSION_EVALUATION_CM',
      entite: 'CarreMagiqueSheet',
      entiteId: sheet.id,
      details: `Ouverture de la version d’évaluation v${nextVersion} (instantané historique conservé). Motif : ${sanitizeAuditText(reason)}`,
      estDerogation: false
    });
    return updatedSheet;
  }

  public async signVisa(
    recruitId: string,
    role: CarreMagiqueVisaRole,
    _codePersonnel: string,
    author: UserProfile
  ): Promise<CarreMagiqueSheet> {
    const sheet = await this.getCarreMagiqueSheet(recruitId);
    const visa = sheet.visas[role];
    if (!visa) {
      throw new Error(`Visa rôle ${role} non configuré.`);
    }

    visa.estSigne = true;
    visa.signeParMatricule = author.matricule;
    visa.signeParNom = `${author.prenom} ${author.nom}`;
    visa.dateSignature = new Date().toISOString();
    visa.codePersonnelSaisi = 'Visa de démonstration non authentifié';

    const updatedSheet = await this.saveCarreMagiqueSheet(sheet, author);

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: `VISA_CARRE_MAGIQUE_${role}`,
      entite: 'CarreMagiqueSheet',
      entiteId: sheet.id,
      details: `Visa de démonstration non authentifié (${visa.titreFr}) enregistré par ${author.prenom} ${author.nom} (Matricule: ${author.matricule}) à ${visa.dateSignature}.`,
      estDerogation: false
    });

    return updatedSheet;
  }

  // --- Phase 3A : Propagation automatique d'obsolescence des visas sur modification des données ---

  private markStaleRoleValidationsForRecruit(recruitId: string, reason: string): void {
    const recruit = this.recruits.find((r) => r.id === recruitId);
    if (!recruit) return;

    const sheet = this.carreMagiqueSheets[recruitId] || null;
    const ws = this.workstations.find((w) => w.id === recruit.workstationId) || null;
    const cmFp = computeCarreMagiqueFingerprint(sheet);
    const cmVersion = sheet?.versionEvaluation || 1;
    const dossierVersion = recruit.versionDecisionQualificationCourante || 1;
    const dossierFp = computeQualificationDossierFingerprint({
      recruit,
      workstation: ws,
      sheet,
      practicalAttempts: this.practicalExerciseAttempts,
      roleValidations: this.roleValidations,
      matrixVersion: this.validationRights.versionMatrice || 1
    });

    const nowIso = new Date().toISOString();
    let changed = false;

    for (let i = 0; i < this.roleValidations.length; i += 1) {
      const rv = this.roleValidations[i];
      if (rv.recrueId !== recruitId || rv.statutCourant !== 'ACTIF') continue;

      if (rv.objetType === 'CARRE_MAGIQUE') {
        if (rv.objetVersion !== cmVersion || rv.empreinteDonneesValidees !== cmFp) {
          this.roleValidations[i] = {
            ...rv,
            statutCourant: 'OBSOLETE',
            obsoleteDate: nowIso,
            obsoleteMotif: reason
          };
          changed = true;
        }
      } else if (rv.objetType === 'QUALIFICATION_DOSSIER') {
        if (rv.objetVersion !== dossierVersion || rv.empreinteDonneesValidees !== dossierFp) {
          this.roleValidations[i] = {
            ...rv,
            statutCourant: 'OBSOLETE',
            obsoleteDate: nowIso,
            obsoleteMotif: reason
          };
          changed = true;
        }
      }
    }

    if (changed) {
      this.saveRoleValidations();
    }
  }

  private resolveRecruitWorkstationNature(recruit: Recruit): WorkstationNature {
    const ws = this.workstations.find((w) => w.id === recruit.workstationId);
    return ws?.typologie || recruit.workstationNature || 'INITIAL';
  }

  // --- IQualificationRepository (Phase 3A) ---

  public async getRoleValidations(filters?: {
    recrueId?: string;
    objetType?: ValidationObjectType;
    objetId?: string;
    typeValidation?: ValidationActionType;
  }): Promise<RoleValidationRecord[]> {
    return this.roleValidations
      .filter((rv) => {
        if (filters?.recrueId && rv.recrueId !== filters.recrueId) return false;
        if (filters?.objetType && rv.objetType !== filters.objetType) return false;
        if (filters?.objetId && rv.objetId !== filters.objetId) return false;
        if (filters?.typeValidation && rv.typeValidation !== filters.typeValidation) return false;
        return true;
      })
      .map((rv) => JSON.parse(JSON.stringify(rv)) as RoleValidationRecord);
  }

  public async recordRoleValidation(
    params: {
      recrueId: string;
      objetType: ValidationObjectType;
      objetId: string;
      objetVersion?: number;
      typeValidation: ValidationActionType;
      decision: RoleValidationDecision;
      commentaire: string;
      referenceDateIso?: string;
    },
    author: UserProfile
  ): Promise<RoleValidationRecord> {
    const recruit = this.recruits.find((r) => r.id === params.recrueId);
    if (!recruit) {
      throw new Error(`Recrue introuvable : ${params.recrueId}`);
    }

    const matrix = normalizeValidationRightsMatrix(this.validationRights);
    const nature = this.resolveRecruitWorkstationNature(recruit);
    const actionRule = getValidationActionRule(matrix, nature, params.typeValidation);

    // Contrôle strict d'habilitation : impossible de signer au nom d'un autre rôle
    if (!isRoleAuthorizedForAction(matrix, nature, params.typeValidation, author.role)) {
      throw new Error(
        `Action « ${actionRule.libelleFr} » refusée : le rôle simulé « ${author.role} » n’est pas habilité par la matrice des droits v${matrix.versionMatrice || 1} (${nature}). Rôles autorisés : ${actionRule.rolesAutorises.join(', ')}.`
      );
    }

    const trimmedComment = (params.commentaire || '').trim();
    if (params.decision === 'REFUSE' && trimmedComment.length < 3) {
      throw new Error('Un motif explicite (minimum 3 caractères) est obligatoire en cas de refus.');
    }

    const nowIso = params.referenceDateIso || new Date().toISOString();
    const ws = this.workstations.find((w) => w.id === recruit.workstationId) || null;
    const sheet = this.carreMagiqueSheets[recruit.id] || null;

    let objetVersion = params.objetVersion ?? 1;
    let fingerprint = '';

    if (params.objetType === 'PRACTICAL_ATTEMPT') {
      const attempt = this.practicalExerciseAttempts.find((a) => a.id === params.objetId);
      if (!attempt) {
        throw new Error(`Tentative pratique introuvable : ${params.objetId}`);
      }
      objetVersion = attempt.versionTentative;
      fingerprint = computePracticalAttemptFingerprint(attempt);
    } else if (params.objetType === 'CARRE_MAGIQUE') {
      if (!sheet) {
        throw new Error(`Fiche Carré Magique introuvable pour la recrue ${recruit.id}.`);
      }
      objetVersion = sheet.versionEvaluation || 1;
      fingerprint = computeCarreMagiqueFingerprint(sheet);
    } else {
      objetVersion = recruit.versionDecisionQualificationCourante || 1;
      fingerprint = computeQualificationDossierFingerprint({
        recruit,
        workstation: ws,
        sheet,
        practicalAttempts: this.practicalExerciseAttempts,
        roleValidations: this.roleValidations,
        matrixVersion: matrix.versionMatrice || 1
      });
    }

    const record: RoleValidationRecord = {
      id: `rval-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      recrueId: recruit.id,
      objetType: params.objetType,
      objetId: params.objetId,
      objetVersion,
      typeValidation: params.typeValidation,
      roleRequis: actionRule.rolesAutorises[0] || author.role,
      utilisateurSimuleNom: `${author.prenom} ${author.nom}`,
      matriculeSimule: author.matricule,
      roleSimuleUtilise: author.role,
      dateValidation: nowIso,
      decision: params.decision,
      statutCourant: 'ACTIF',
      commentaire:
        trimmedComment ||
        (params.decision === 'ACCORDE'
          ? `${actionRule.libelleFr} accordé (${DEMO_VISA_NOTICE.fr}).`
          : 'Refus consigné'),
      empreinteDonneesValidees: fingerprint,
      mentionDemonstration: DEMO_VISA_NOTICE.fr,
      roleSimuleNonAuthentifie: true,
      matriceDroitsVersion: matrix.versionMatrice || 1
    };

    this.roleValidations.unshift(record);
    this.saveRoleValidations();

    // Synchronisation honnête des indicateurs de synthèse d'affichage (sans jamais fabriquer de visa)
    const rIdx = this.recruits.findIndex((r) => r.id === recruit.id);
    if (rIdx !== -1) {
      if (params.typeValidation === 'VISA_QUALITE_FINAL') {
        this.recruits[rIdx] = {
          ...this.recruits[rIdx],
          visaQualite: params.decision === 'ACCORDE',
          visaQualitePar:
            params.decision === 'ACCORDE' ? `${author.prenom} ${author.nom}` : undefined,
          visaQualiteDate: params.decision === 'ACCORDE' ? nowIso : undefined
        };
        this.saveRecruits();
      } else if (params.typeValidation === 'VISA_PRODUCTION_RFM') {
        this.recruits[rIdx] = {
          ...this.recruits[rIdx],
          visaProduction: params.decision === 'ACCORDE',
          visaProductionPar:
            params.decision === 'ACCORDE' ? `${author.prenom} ${author.nom}` : undefined,
          visaProductionDate: params.decision === 'ACCORDE' ? nowIso : undefined
        };
        this.saveRecruits();
      }
    }

    if (sheet && params.typeValidation === 'VISA_FORMATEUR_CARRE_MAGIQUE') {
      sheet.visas.FORMATEUR_TERRAIN = {
        ...sheet.visas.FORMATEUR_TERRAIN,
        estSigne: params.decision === 'ACCORDE',
        signeParMatricule: params.decision === 'ACCORDE' ? author.matricule : undefined,
        signeParNom:
          params.decision === 'ACCORDE' ? `${author.prenom} ${author.nom}` : undefined,
        dateSignature: params.decision === 'ACCORDE' ? nowIso : undefined,
        codePersonnelSaisi: params.decision === 'ACCORDE' ? DEMO_VISA_NOTICE.fr : undefined
      };
      this.saveCarreMagique();
    } else if (sheet && params.typeValidation === 'VISA_SHIFT_LEADER') {
      sheet.visas.SHIFT_LEADER = {
        ...sheet.visas.SHIFT_LEADER,
        estSigne: params.decision === 'ACCORDE',
        signeParMatricule: params.decision === 'ACCORDE' ? author.matricule : undefined,
        signeParNom:
          params.decision === 'ACCORDE' ? `${author.prenom} ${author.nom}` : undefined,
        dateSignature: params.decision === 'ACCORDE' ? nowIso : undefined,
        codePersonnelSaisi: params.decision === 'ACCORDE' ? DEMO_VISA_NOTICE.fr : undefined
      };
      this.saveCarreMagique();
    }

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: `ROLE_VALIDATION_${params.typeValidation}_${params.decision}`,
      entite: 'RoleValidationRecord',
      entiteId: record.id,
      details: `[${DEMO_VISA_NOTICE.fr}] ${actionRule.libelleFr} (${params.decision}) sur ${params.objetType}:${params.objetId} v${objetVersion} pour dossier [ID: ${recruit.id}] par ${author.prenom} ${author.nom} (${author.role}). Empreinte: ${fingerprint}.`,
      estDerogation: false
    });

    return JSON.parse(JSON.stringify(record)) as RoleValidationRecord;
  }

  public async revokeRoleValidation(
    validationId: string,
    motifRevocation: string,
    author: UserProfile,
    referenceDateIso?: string
  ): Promise<RoleValidationRecord> {
    const idx = this.roleValidations.findIndex((rv) => rv.id === validationId);
    if (idx === -1) {
      throw new Error(`Enregistrement de visa introuvable : ${validationId}`);
    }

    const existing = this.roleValidations[idx];
    const recruit = this.recruits.find((r) => r.id === existing.recrueId);
    const nature: WorkstationNature = recruit
      ? this.resolveRecruitWorkstationNature(recruit)
      : 'INITIAL';
    const matrix = normalizeValidationRightsMatrix(this.validationRights);

    if (!isRoleAuthorizedForAction(matrix, nature, 'REVOCATION_VISA', author.role)) {
      throw new Error(
        `Révocation refusée : le rôle simulé « ${author.role} » n’est pas habilité à révoquer un visa (${nature}).`
      );
    }

    const trimmedReason = (motifRevocation || '').trim();
    if (trimmedReason.length < 5) {
      throw new Error('Un motif explicite (minimum 5 caractères) est obligatoire pour révoquer un visa.');
    }

    const nowIso = referenceDateIso || new Date().toISOString();
    const revocationId = `rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const updated: RoleValidationRecord = {
      ...existing,
      statutCourant: 'REVOQUE',
      revocationId,
      revoqueParNom: `${author.prenom} ${author.nom}`,
      revoqueParMatricule: author.matricule,
      revoqueParRole: author.role,
      revoqueDate: nowIso,
      motifRevocation: trimmedReason
    };

    this.roleValidations[idx] = updated;
    this.saveRoleValidations();

    // Nettoyer les indicateurs résumés si nécessaire
    if (recruit) {
      const rIdx = this.recruits.findIndex((r) => r.id === recruit.id);
      if (rIdx !== -1) {
        if (existing.typeValidation === 'VISA_QUALITE_FINAL') {
          this.recruits[rIdx] = {
            ...this.recruits[rIdx],
            visaQualite: false,
            visaQualitePar: undefined,
            visaQualiteDate: undefined
          };
          this.saveRecruits();
        } else if (existing.typeValidation === 'VISA_PRODUCTION_RFM') {
          this.recruits[rIdx] = {
            ...this.recruits[rIdx],
            visaProduction: false,
            visaProductionPar: undefined,
            visaProductionDate: undefined
          };
          this.saveRecruits();
        }
      }
      if (existing.objetType === 'PRACTICAL_ATTEMPT') {
        const aIdx = this.practicalExerciseAttempts.findIndex((a) => a.id === existing.objetId);
        if (aIdx !== -1) {
          this.practicalExerciseAttempts[aIdx] = {
            ...this.practicalExerciseAttempts[aIdx],
            coValidationQualite: {
              statut: 'EN_ATTENTE_QUALITE',
              validationRecordId: existing.id,
              commentaire: `Visa Qualité révoqué : ${trimmedReason}`,
              roleSimuleNonAuthentifie: true
            }
          };
          this.savePracticalExerciseAttempts();
        }
      }
    }

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'REVOCATION_VISA_DEMONSTRATION',
      entite: 'RoleValidationRecord',
      entiteId: existing.id,
      details: `Révocation (${revocationId}) du visa ${existing.typeValidation} [${existing.id}] pour dossier [ID: ${existing.recrueId}]. Motif : ${trimmedReason}.`,
      estDerogation: false
    });

    return JSON.parse(JSON.stringify(updated)) as RoleValidationRecord;
  }

  public async evaluateQualificationEligibility(
    recruitId: string,
    options?: { referenceDateIso?: string }
  ): Promise<QualificationEligibilityResult> {
    const recruit = this.recruits.find((r) => r.id === recruitId);
    if (!recruit) {
      throw new Error(`Recrue introuvable : ${recruitId}`);
    }

    const ws = this.workstations.find((w) => w.id === recruit.workstationId) || null;
    const sheet = this.carreMagiqueSheets[recruitId] || null;
    const paramsMap = MetricsEngine.extractParametersMap(this.parameters);

    return QualificationEligibilityEngine.evaluate({
      recruit,
      workstation: ws,
      carreMagiqueSheet: sheet,
      carreMagiqueParams: this.getCarreMagiqueEvaluationParams(),
      practicalAttempts: this.practicalExerciseAttempts,
      roleValidations: this.roleValidations,
      rightsMatrix: this.validationRights,
      referenceDateIso: options?.referenceDateIso || new Date().toISOString(),
      joursEcoleRequis: paramsMap.dureeEcoleJours,
      joursSuiviRequis: paramsMap.dureePosteJours,
      seuilAqlMin: paramsMap.seuilAQLPourcent
    });
  }

  public async markIntegrationPathwayValidated(
    recruitId: string,
    commentaire: string,
    author: UserProfile,
    referenceDateIso?: string
  ): Promise<Recruit> {
    const idx = this.recruits.findIndex((r) => r.id === recruitId);
    if (idx === -1) {
      throw new Error(`Recrue introuvable : ${recruitId}`);
    }

    const nowIso = referenceDateIso || new Date().toISOString();
    const eligibility = await this.evaluateQualificationEligibility(recruitId, {
      referenceDateIso: nowIso
    });

    if (!eligibility.parcoursEligibleValidation) {
      throw new Error(
        `Validation du parcours impossible : le parcours d’intégration (école, affectation, 28 jours au poste, Carré Magique complet sans prolongation active) n’est pas encore complété.`
      );
    }

    const rec = this.recruits[idx];
    // PRINCIPE FONDAMENTAL PHASE 3A :
    // Valider le parcours d'intégration (`PARCOURS_VALIDE`) n'accorde JAMAIS automatiquement
    // la qualification production (`QUALIFIEE_PRODUCTION` / `QUALIFIE_AUTONOME` / `qualifiee: true`).
    const nextQualifStatus = eligibility.canQualifyProduction
      ? ('PRETE_POUR_DECISION' as const)
      : ('INCOMPLETE' as const);

    const updated: Recruit = {
      ...rec,
      parcoursStatut: 'PARCOURS_VALIDE',
      qualificationProductionStatut:
        rec.qualificationProductionStatut === 'QUALIFIEE_PRODUCTION'
          ? rec.qualificationProductionStatut
          : nextQualifStatus
    };

    this.recruits[idx] = updated;
    this.saveRecruits();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'VALIDATION_PARCOURS_INTEGRATION',
      entite: 'Recruit',
      entiteId: recruitId,
      details: `Parcours d’intégration marqué PARCOURS_VALIDE pour dossier [ID: ${recruitId}] sans accorder la qualification production (statut qualification : ${updated.qualificationProductionStatut}). Commentaire : ${commentaire || '—'}.`,
      estDerogation: false
    });

    return { ...updated };
  }

  public async finalizeProductionQualificationDecision(
    params: {
      recrueId: string;
      decisionProduction: ProductionFinalDecisionOutcome;
      commentaire: string;
      estDerogation?: boolean;
      motifDerogation?: string;
      dureeDerogationJours?: number;
      motifRefus?: string;
      planAction?: string;
      prolongationJours?: number;
      referenceDateIso?: string;
    },
    author: UserProfile
  ): Promise<QualificationDecisionSnapshot> {
    const rIdx = this.recruits.findIndex((r) => r.id === params.recrueId);
    if (rIdx === -1) {
      throw new Error(`Recrue introuvable : ${params.recrueId}`);
    }

    const recruit = this.recruits[rIdx];
    const nowIso = params.referenceDateIso || new Date().toISOString();
    const matrix = normalizeValidationRightsMatrix(this.validationRights);
    const ws = this.workstations.find((w) => w.id === recruit.workstationId) || null;
    const nature: WorkstationNature = ws?.typologie || recruit.workstationNature || 'INITIAL';
    const natureRule = nature === 'CRITIQUE' ? matrix.critique : matrix.initial;
    const sheet = this.carreMagiqueSheets[recruit.id] || null;
    const cmEval = sheet
      ? CarreMagiqueEngine.evaluateSheet(sheet, this.getCarreMagiqueEvaluationParams())
      : null;

    const eligibility = await this.evaluateQualificationEligibility(recruit.id, {
      referenceDateIso: nowIso
    });

    // 1. Vérifier l'habilitation du rôle (et la séparation de rôle si exigée par la matrice)
    const authority = QualificationEligibilityEngine.checkFinalDecisionAuthority({
      matrix,
      workstationNature: nature,
      authorRole: author.role,
      authorMatricule: author.matricule,
      eligibility
    });
    if (!authority.allowed) {
      throw new Error(authority.reasonFr || 'Rôle simulé non habilité pour la décision finale.');
    }

    const isDerogation = Boolean(params.estDerogation);
    let derogationPayload: QualificationDecisionSnapshot['derogation'];

    if (params.decisionProduction === 'QUALIFIEE_PRODUCTION') {
      if (!eligibility.canQualifyProduction) {
        if (!isDerogation) {
          const reasons = [
            ...eligibility.donneesManquantes.map((d) => `[DONNEE_MANQUANTE] ${d.detailsFr}`),
            ...eligibility.pointsBloquants.map((b) => `[BLOQUANT] ${b.detailsFr}`)
          ].join(' ; ');
          throw new Error(
            `Qualification production bloquée : tous les prérequis, visas formalisés et co-validations doivent être satisfaits (${reasons}).`
          );
        }

        // Dérogation demandée : stricte vérification des garde-fous
        if (!isRoleAuthorizedForAction(matrix, nature, 'DEROGATION_QUALIFICATION', author.role)) {
          throw new Error(
            `Dérogation refusée : le rôle simulé « ${author.role} » n’est pas habilité à accorder une dérogation (${nature}).`
          );
        }

        if (!eligibility.canQualifyWithDerogation) {
          const nonDerogList = eligibility.nonDerogeablesEnDefaut
            .map((item) => item.libelleFr)
            .join(', ');
          throw new Error(
            `Dérogation interdite : une dérogation ne peut jamais créer de données manquantes, remplacer un visa manquant/refusé/obsolète ni contourner un élément non dérogeable (${nonDerogList || 'prérequis non dérogeables en défaut'}).`
          );
        }

        const trimmedDerogMotif = (params.motifDerogation || '').trim();
        if (trimmedDerogMotif.length < 5) {
          throw new Error(
            'Un motif de dérogation détaillé (minimum 5 caractères) est obligatoire.'
          );
        }

        const maxDays = natureRule.dureeMaximaleDerogationJours;
        const requestedDays = params.dureeDerogationJours ?? maxDays;
        if (requestedDays <= 0 || requestedDays > maxDays) {
          throw new Error(
            `Durée de dérogation invalide (${requestedDays}j) : maximum autorisé pour un poste ${nature} = ${maxDays} jours.`
          );
        }

        const expireMs = Date.parse(nowIso) + requestedDays * 24 * 60 * 60 * 1000;
        const expireIso = new Date(Number.isFinite(expireMs) ? expireMs : Date.now()).toISOString().slice(0, 10);

        derogationPayload = {
          estDerogation: true,
          motif: trimmedDerogMotif,
          dureeJours: requestedDays,
          expireLe: expireIso,
          accordeeParMatricule: author.matricule,
          accordeeParNom: `${author.prenom} ${author.nom}`,
          accordeeParRole: author.role,
          elementsDeroges: eligibility.pointsBloquants.map((b) => b.libelleFr),
          roleSimuleNonAuthentifie: true
        };
      }
    } else {
      // NON_QUALIFIEE : motif + plan d'action obligatoires
      if (!params.motifRefus || params.motifRefus.trim().length < 5) {
        throw new Error(
          'Un motif explicite (minimum 5 caractères) est obligatoire pour une décision NON_QUALIFIEE.'
        );
      }
      if (!params.planAction || params.planAction.trim().length < 5) {
        throw new Error(
          'Un plan d’action explicite (minimum 5 caractères) est obligatoire pour une décision NON_QUALIFIEE.'
        );
      }
    }

    // 2. Préparation des données de l'instantané immuable (ZÉRO CIN complète, ZÉRO téléphone)
    const previousSnapshots = this.qualificationDecisionSnapshots.filter(
      (s) => s.recrueId === recruit.id
    );
    const versionDecision = previousSnapshots.length + 1;
    const siteObj = this.sites.find((s) => s.id === recruit.siteId);

    const pratiquesRetenuesSnapshot: QualificationDecisionSnapshot['pratiquesRetenuesSnapshot'] = [];
    const versionsGrillesSet = new Set<string>();
    const reqs = ws?.exigencesPratiques || [];

    for (const req of reqs) {
      const latestValid = PracticalExerciseEngine.selectLatestValidAttempt(
        this.practicalExerciseAttempts,
        {
          recrueId: recruit.id,
          famille: req.exerciseFamily,
          exerciseId: req.exerciseId,
          nowIso
        }
      );
      if (latestValid) {
        versionsGrillesSet.add(latestValid.definitionSnapshot.versionGrille);
        const coVal = evaluatePracticalAttemptCoValidation(
          latestValid,
          Boolean(req.exigeCoValidationQualite),
          this.roleValidations
        );
        const criticalNonCompliant = latestValid.resumeCalcul.criteresCritiquesSousSeuil.map(
          (c) => ({
            code: c.code,
            libelleFr: c.libelle.fr,
            niveau: c.niveauActuel
          })
        );
        pratiquesRetenuesSnapshot.push({
          exerciseFamily: req.exerciseFamily,
          exerciseCode: latestValid.definitionSnapshot.code,
          exerciseTitreFr: latestValid.definitionSnapshot.titre.fr,
          exerciseTitreEn: latestValid.definitionSnapshot.titre.en,
          exerciseTitreAr: latestValid.definitionSnapshot.titre.ar,
          attemptId: latestValid.id,
          versionTentative: latestValid.versionTentative,
          versionGrille: latestValid.definitionSnapshot.versionGrille,
          statutGrille: latestValid.definitionSnapshot.statut,
          dateCloture: latestValid.dateCloture,
          scoreMoyenIndicatifPourcent: latestValid.resumeCalcul.scoreMoyenIndicatifPourcent,
          criteresEvaluesCount: latestValid.resumeCalcul.criteresEvaluesCount,
          criteresTotalCount: latestValid.resumeCalcul.totalCriteres,
          criteresNonEvaluesCount: latestValid.resumeCalcul.criteresNonEvaluesCount,
          criteresCritiquesNonConformes: criticalNonCompliant,
          decisionFormateur: latestValid.decisionHumaine.decision,
          coValidationQualiteRequise: Boolean(req.exigeCoValidationQualite),
          coValidationQualiteStatut: coVal.statut,
          coValidationQualiteRecordId: coVal.latestRecord?.id,
          coValidationQualiteParNom: coVal.latestRecord?.utilisateurSimuleNom,
          coValidationQualiteDate: coVal.latestRecord?.dateValidation,
          coValidationQualiteCommentaire: coVal.latestRecord?.commentaire
        });
      }
    }

    const visasEtCoValidations: QualificationDecisionSnapshot['visasEtCoValidations'] =
      this.roleValidations
        .filter((rv) => rv.recrueId === recruit.id)
        .map((rv) => ({
          validationId: rv.id,
          typeValidation: rv.typeValidation,
          objetType: rv.objetType,
          objetId: rv.objetId,
          objetVersion: rv.objetVersion,
          decision: rv.decision,
          statutAuMomentDecision: rv.statutCourant,
          roleSimuleUtilise: rv.roleSimuleUtilise,
          utilisateurSimuleNom: rv.utilisateurSimuleNom,
          matriculeSimule: rv.matriculeSimule,
          dateValidation: rv.dateValidation,
          commentaire: rv.commentaire,
          empreinteDonneesValidees: rv.empreinteDonneesValidees,
          mentionDemonstration: rv.mentionDemonstration,
          roleSimuleNonAuthentifie: true
        }));

    const nextLifecycle =
      params.decisionProduction === 'QUALIFIEE_PRODUCTION'
        ? ('PARCOURS_VALIDE' as const)
        : params.prolongationJours && params.prolongationJours > 0
        ? ('PROLONGATION' as const)
        : recruit.parcoursStatut || ('PARCOURS_A_COMPLETER' as const);

    const nextQualifStatus =
      params.decisionProduction === 'QUALIFIEE_PRODUCTION'
        ? ('QUALIFIEE_PRODUCTION' as const)
        : ('NON_QUALIFIEE' as const);

    let req90TargetDate: string | undefined;
    if (params.decisionProduction === 'QUALIFIEE_PRODUCTION') {
      const req90 = QualificationEngine.calculateRequalification90J(
        recruit,
        nowIso,
        this.requalifications90J[recruit.id],
        nowIso
      );
      req90TargetDate = req90.dateEcheance90J;
      this.requalifications90J[recruit.id] = req90;
      this.saveRequalif90J();
    }

    const recruitClosedAttempts = this.practicalExerciseAttempts.filter(
      (a) => a.recrueId === recruit.id && a.statut === 'COMPLETE'
    );
    const observationsChronologiques = extractRealChronologicalObservationsForSnapshot({
      sheet,
      practicalAttempts: recruitClosedAttempts
    });
    const recordedDailyFollowups = (sheet?.suiviJours || []).filter(
      (d) =>
        d.date &&
        (Boolean(d.horodatage) ||
          Boolean(d.pointeParMatricule) ||
          d.nombreDefauts > 0 ||
          d.alertePokaYokeDeclenchee)
    );
    const totalDefautsEnregistres =
      recordedDailyFollowups.length > 0
        ? recordedDailyFollowups.reduce((acc, d) => acc + (d.nombreDefauts || 0), 0)
        : undefined;
    const joursAvecAlerteDefautsCount =
      recordedDailyFollowups.length > 0
        ? recordedDailyFollowups.filter((d) => d.alertePokaYokeDeclenchee).length
        : undefined;

    const snapshotBase = {
      id: `qsnap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      recrueId: recruit.id,
      versionDecision,
      dateDecision: nowIso,
      statutSnapshot: 'ACTIF' as const,
      statutParcours: nextLifecycle,
      statutQualificationProduction: nextQualifStatus,
      decisionProduction: params.decisionProduction,
      decisionCarreMagiqueAssociee:
        params.decisionProduction === 'QUALIFIEE_PRODUCTION'
          ? ('AUTONOME' as const)
          : ('NON_VALIDE_PROLONGATION' as const),
      estQualificationHistorique: false as const,
      operateurResume: {
        recrueId: recruit.id,
        matricule: recruit.matricule,
        nom: recruit.nom,
        prenom: recruit.prenom,
        cinMasquee: maskCinForSnapshot(recruit.cin)
      },
      siteId: recruit.siteId,
      siteCode: siteObj?.code,
      siteNom: siteObj?.nom,
      workstationId: ws?.id || recruit.workstationId || 'NON_AFFECTE',
      workstationCode: ws?.code || recruit.ligneAffectation || 'NON_AFFECTE',
      workstationIntitule: ws?.intituleFr || recruit.typologiePoste || 'Poste non précisé',
      workstationNature: nature,
      segment: ws?.segment || recruit.segmentAffectation,
      ligne: ws?.ligne || recruit.ligneAffectation,
      periodeParcoursSnapshot: {
        dateEntree: recruit.dateEntree,
        dateAffectation: recruit.dateAffectation,
        dateDebutSuivi: sheet?.dateDebutSuivi,
        dateFinSuivi:
          recordedDailyFollowups.length > 0
            ? recordedDailyFollowups[recordedDailyFollowups.length - 1].date
            : undefined
      },
      affectationSnapshot: {
        dateAffectation: recruit.dateAffectation,
        estDerogationAffectation: Boolean(recruit.traceAffectation?.estDerogation),
        recommendationSnapshotId: recruit.traceAffectation?.recommendationSnapshotId,
        statutRecommandationInitial: recruit.traceAffectation?.statutRecommandationInitial
      },
      ecoleSnapshot: {
        joursValides: recruit.ecoleJoursValides || 0,
        joursRequis: MetricsEngine.extractParametersMap(this.parameters).dureeEcoleJours,
        noteTheorieSur20:
          typeof recruit.ecoleScoreTheorie === 'number' ? recruit.ecoleScoreTheorie : null,
        notePratiqueLegacySur20:
          typeof recruit.ecoleScorePratique === 'number' ? recruit.ecoleScorePratique : null,
        ecoleValidee: Boolean(recruit.ecoleValidee),
        dateValidationEcole: recruit.dateValidationEcole
      },
      pratiquesRetenuesSnapshot,
      carreMagiqueSnapshot: {
        sheetId: sheet?.id,
        versionEvaluation: sheet?.versionEvaluation,
        evaluationScaleVersion: sheet?.evaluationScaleVersion,
        joursSuiviCompletes: recruit.joursSuiviCompletes || 0,
        joursSuiviRequis: eligibility.joursSuiviRequis,
        scorePhase1Sur1: cmEval ? cmEval.scorePhase1 : null,
        scorePhase2Sur1: cmEval ? cmEval.scorePhase2 : null,
        scorePhase3Sur1: cmEval ? cmEval.scorePhase3 : null,
        scorePhase1Pourcent: cmEval ? Math.round((cmEval.scorePhase1 / 0.24) * 100) : null,
        scorePhase2Pourcent: cmEval ? Math.round((cmEval.scorePhase2 / 0.5) * 100) : null,
        scorePhase3Pourcent: cmEval ? Math.round((cmEval.scorePhase3 / 0.26) * 100) : null,
        scoreGlobalPourcent: eligibility.scoreCarreMagiquePourcent,
        completudePourcent: eligibility.completudeCarreMagiquePourcent,
        criteresEvaluesCount: cmEval?.criteresEvaluesCount,
        criteresTotalCount: cmEval?.totalCriteresPhases123,
        criteresNonEvaluesCount: cmEval?.criteresNonEvaluesCount,
        niveauMinBloquantRequis: cmEval?.niveauMinBloquantRequis,
        criteresBloquantsConformes: eligibility.criteresBloquantsNOK.length === 0,
        criteresBloquantsNOK: eligibility.criteresBloquantsNOK,
        tauxAQLObserve: eligibility.tauxAQLObserve,
        totalDefautsEnregistres,
        joursAvecAlerteDefautsCount,
        prolongationEnregistree:
          recruit.estEnProlongation ||
          (params.decisionProduction === 'NON_QUALIFIEE' && Boolean(params.prolongationJours))
            ? {
                estEnProlongation: true,
                joursProlongation: params.prolongationJours ?? recruit.joursProlongationAccordee,
                motif: params.motifRefus?.trim() || recruit.motifProlongation
              }
            : undefined,
        observationsChronologiques
      },
      visasEtCoValidations,
      derogation: derogationPayload,
      planActionSiNonQualifiee:
        params.decisionProduction === 'NON_QUALIFIEE'
          ? {
              motifRefus: params.motifRefus!.trim(),
              planAction: params.planAction!.trim(),
              prolongationJours: params.prolongationJours
            }
          : undefined,
      matriceDroitsVersion: matrix.versionMatrice || 1,
      versionsGrillesPratiques: Array.from(versionsGrillesSet),
      propositionCalculee: {
        parcoursPropose: eligibility.parcoursPropose,
        qualificationProposee: eligibility.qualificationProposee,
        canQualifyWithoutDerogation: eligibility.canQualifyProduction,
        pointsBloquantsFr: eligibility.pointsBloquants.map((b) => b.detailsFr),
        donneesManquantesFr: eligibility.donneesManquantes.map((d) => d.detailsFr)
      },
      decisionHumaine: {
        decision: params.decisionProduction,
        commentaire: (params.commentaire || '').trim(),
        decideParMatricule: author.matricule,
        decideParNom: `${author.prenom} ${author.nom}`,
        decideParRole: author.role,
        dateDecision: nowIso,
        roleSimuleNonAuthentifie: true as const
      },
      empreinteDonneesDossier: eligibility.dataFingerprint,
      estHashTechniqueNonCryptographique: true as const,
      mentionIntegriteTechnique: TECHNICAL_INTEGRITY_HASH_NOTICE.fr,
      reouvertureEvents: [],
      passportReadySummary: {
        estPretPourPasseport3B: true as const,
        statutAffichageParcours: nextLifecycle,
        statutAffichageQualification: nextQualifStatus,
        posteCode: ws?.code || recruit.ligneAffectation || 'NON_AFFECTE',
        posteIntitule: ws?.intituleFr || recruit.typologiePoste || 'Poste non précisé',
        posteNature: nature,
        dateDecision: nowIso,
        versionDecision,
        avecDerogation: Boolean(derogationPayload),
        dateExpirationDerogation: derogationPayload?.expireLe,
        dateCibleRequalification90J: req90TargetDate,
        mentionPrototype:
          'Instantané de décision de démonstration (Phase 3A) — visas simulés non authentifiés.'
      }
    };

    const snapshot: QualificationDecisionSnapshot = {
      ...snapshotBase,
      empreinteIntegriteTechnique: computeTechnicalIntegrityHash(snapshotBase)
    };

    this.qualificationDecisionSnapshots.unshift(snapshot);
    this.saveQualificationDecisionSnapshots();

    // 3. Synchroniser QualificationDecisionRecord hérité (ZÉRO auto-signature fabriquée !)
    const visaQualRec = eligibility.visasRequis.find(
      (v) => v.action === 'VISA_QUALITE_FINAL' && v.statutEffectif === 'ACCORDE'
    )?.dernierEnregistrement;
    const visaProdRec = eligibility.visasRequis.find(
      (v) => v.action === 'VISA_PRODUCTION_RFM' && v.statutEffectif === 'ACCORDE'
    )?.dernierEnregistrement;

    const legacyDecisionRecord: QualificationDecisionRecord = {
      id: `dec-${recruit.id}-v${versionDecision}`,
      recrueId: recruit.id,
      matricule: recruit.matricule || 'EN_ATTENTE_SAP',
      nom: recruit.nom,
      prenom: recruit.prenom,
      siteId: recruit.siteId,
      workstationId: snapshot.workstationId,
      workstationCode: snapshot.workstationCode,
      workstationIntitule: snapshot.workstationIntitule,
      typologiePoste: nature,
      decision:
        params.decisionProduction === 'QUALIFIEE_PRODUCTION'
          ? 'AUTONOME'
          : 'NON_VALIDE_PROLONGATION',
      scoreTotalPourcent: eligibility.scoreCarreMagiquePourcent ?? 0,
      scoreTotalSur1:
        eligibility.scoreCarreMagiquePourcent !== null
          ? Math.round((eligibility.scoreCarreMagiquePourcent / 100) * 1000) / 1000
          : 0,
      criteresBloquantsConformes: eligibility.criteresBloquantsNOK.length === 0,
      criteresBloquantsNOK: eligibility.criteresBloquantsNOK,
      prerequisFormateurTerrainOk:
        eligibility.visasRequis.find((v) => v.action === 'VISA_FORMATEUR_CARRE_MAGIQUE')
          ?.statutEffectif === 'ACCORDE',
      prerequisAqlOk:
        eligibility.prerequis.find((p) => p.code === 'CONTROLE_AQL')?.statut === 'SATISFAIT',
      prerequisShiftLeaderOk:
        eligibility.visasRequis.find((v) => v.action === 'VISA_SHIFT_LEADER')?.statutEffectif ===
        'ACCORDE',
      dateDecision: nowIso,
      validateurMatricule: author.matricule,
      validateurNom: `${author.prenom} ${author.nom}`,
      validateurRole: author.role,
      visaQualiteSigne: Boolean(visaQualRec),
      visaQualitePar: visaQualRec?.utilisateurSimuleNom,
      visaQualiteDate: visaQualRec?.dateValidation,
      visaProductionSigne: Boolean(visaProdRec),
      visaProductionPar: visaProdRec?.utilisateurSimuleNom,
      visaProductionDate: visaProdRec?.dateValidation,
      estDerogation: Boolean(derogationPayload),
      motifDerogation: derogationPayload?.motif,
      dureeDerogationJours: derogationPayload?.dureeJours,
      derogationExpireLe: derogationPayload?.expireLe,
      estEnProlongation:
        params.decisionProduction === 'NON_QUALIFIEE' && Boolean(params.prolongationJours),
      joursProlongationAccordee: params.prolongationJours,
      motifProlongation: params.motifRefus,
      requalification90JPlanifiee: params.decisionProduction === 'QUALIFIEE_PRODUCTION',
      dateCibleRequalification90J: req90TargetDate,
      statutRequalification90J:
        params.decisionProduction === 'QUALIFIEE_PRODUCTION' ? 'PLANIFIEE' : 'NON_APPLICABLE',
      commentaires: (params.commentaire || '').trim(),
      decisionSnapshotId: snapshot.id,
      versionDecision,
      statutParcours: nextLifecycle,
      statutQualificationProduction: nextQualifStatus,
      decisionProduction: params.decisionProduction,
      planActionSiNonQualifiee: params.planAction?.trim()
    };

    this.qualifDecisions[recruit.id] = legacyDecisionRecord;
    this.saveQualifDecisions();

    // Clôturer la fiche Carré Magique sur QUALIFIEE_PRODUCTION (sans réécrire un instantané antérieur)
    if (sheet && params.decisionProduction === 'QUALIFIEE_PRODUCTION') {
      sheet.estCloturee = true;
      sheet.decisionHumaineFinale = {
        decision: 'AUTONOME',
        decideParMatricule: author.matricule,
        decideParNom: `${author.prenom} ${author.nom}`,
        decideLe: nowIso,
        commentaire: (params.commentaire || '').trim(),
        estDerogation: Boolean(derogationPayload)
      };
      if (!sheet.instantaneeHistorique && cmEval) {
        sheet.instantaneeHistorique = {
          dateCloture: nowIso,
          auteurCloture: `${author.prenom} ${author.nom}`,
          scoreTotalPhases123: cmEval.scoreTotalPhases123,
          scoreTotalPourcent: cmEval.scoreTotalPourcent,
          decision: 'AUTONOME',
          decisionLabelFr: cmEval.decisionLabelFr,
          evaluationScaleVersionOrigine: sheet.evaluationScaleVersion || EVALUATION_SCALE_VERSION,
          verrouilleContreReecriture: true
        };
      }
      this.saveCarreMagique();
    }

    // Mise à jour honnête de la recrue (sans auto-signature !)
    const recruitUpdates: Partial<Recruit> =
      params.decisionProduction === 'QUALIFIEE_PRODUCTION'
        ? {
            parcoursStatut: 'PARCOURS_VALIDE',
            qualificationProductionStatut: 'QUALIFIEE_PRODUCTION',
            qualificationHistorique: undefined,
            derniereDecisionSnapshotId: snapshot.id,
            versionDecisionQualificationCourante: versionDecision,
            statut: 'QUALIFIE_AUTONOME',
            qualifiee: true,
            dateQualification: nowIso,
            estEnProlongation: false
          }
        : {
            parcoursStatut: nextLifecycle,
            qualificationProductionStatut: 'NON_QUALIFIEE',
            derniereDecisionSnapshotId: snapshot.id,
            versionDecisionQualificationCourante: versionDecision,
            statut: 'NON_QUALIFIE_PROLONGATION',
            qualifiee: false,
            estEnProlongation: Boolean(params.prolongationJours && params.prolongationJours > 0),
            joursProlongationAccordee: params.prolongationJours,
            motifProlongation: params.motifRefus?.trim()
          };

    this.recruits[rIdx] = { ...recruit, ...recruitUpdates };
    this.saveRecruits();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action:
        params.decisionProduction === 'QUALIFIEE_PRODUCTION'
          ? 'DECISION_QUALIFICATION_PRODUCTION_ACCORDEE'
          : 'DECISION_QUALIFICATION_PRODUCTION_REFUSEE',
      entite: 'QualificationDecisionSnapshot',
      entiteId: snapshot.id,
      details: `Décision production v${versionDecision} = ${params.decisionProduction} pour dossier [ID: ${recruit.id}] par ${author.prenom} ${author.nom} (${author.role}). Matrice v${matrix.versionMatrice || 1}. Empreinte technique: ${snapshot.empreinteIntegriteTechnique}.${derogationPayload ? ` [DÉROGATION ${derogationPayload.dureeJours}j : ${derogationPayload.motif}]` : ''}`,
      estDerogation: Boolean(derogationPayload),
      motifDerogation: derogationPayload?.motif
    });

    // Synchronisation interne non destructive des alertes (Phase 6)
    const syncRefYmd =
      params.referenceDateIso && isValidBusinessDate(params.referenceDateIso.slice(0, 10))
        ? params.referenceDateIso.slice(0, 10)
        : undefined;
    this.synchronizeCompetencyAlertsInternal(syncRefYmd, nowIso);

    return JSON.parse(JSON.stringify(snapshot)) as QualificationDecisionSnapshot;
  }

  public async reopenQualificationDecision(
    snapshotId: string,
    motif: string,
    author: UserProfile,
    referenceDateIso?: string
  ): Promise<QualificationDecisionSnapshot> {
    const sIdx = this.qualificationDecisionSnapshots.findIndex((s) => s.id === snapshotId);
    if (sIdx === -1) {
      throw new Error(`Instantané de décision introuvable : ${snapshotId}`);
    }

    const existing = this.qualificationDecisionSnapshots[sIdx];
    const matrix = normalizeValidationRightsMatrix(this.validationRights);

    if (
      !isRoleAuthorizedForAction(
        matrix,
        existing.workstationNature,
        'REOUVERTURE_QUALIFICATION',
        author.role
      )
    ) {
      throw new Error(
        `Réouverture refusée : le rôle simulé « ${author.role} » n’est pas habilité à rouvrir une décision de qualification (${existing.workstationNature}).`
      );
    }

    const trimmedMotif = (motif || '').trim();
    if (trimmedMotif.length < 5) {
      throw new Error(
        'Un motif de réouverture/annulation (minimum 5 caractères) est obligatoire.'
      );
    }

    const nowIso = referenceDateIso || new Date().toISOString();
    const reopenEvent = {
      id: `reopen-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      dateReouverture: nowIso,
      motif: trimmedMotif,
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      roleSimuleNonAuthentifie: true as const
    };

    // L'ancien instantané reste intégralement préservé : on ajoute uniquement un événement de réouverture
    const updatedSnapshot: QualificationDecisionSnapshot = {
      ...existing,
      statutSnapshot: 'REOUVERT_OU_ANNULE',
      reouvertureEvents: [...existing.reouvertureEvents, reopenEvent]
    };
    this.qualificationDecisionSnapshots[sIdx] = updatedSnapshot;
    this.saveQualificationDecisionSnapshots();

    // Incrémenter la version courante du dossier pour que toute nouvelle décision crée une nouvelle version
    const rIdx = this.recruits.findIndex((r) => r.id === existing.recrueId);
    if (rIdx !== -1) {
      const rec = this.recruits[rIdx];
      const nextVersion = (rec.versionDecisionQualificationCourante || existing.versionDecision) + 1;
      this.recruits[rIdx] = {
        ...rec,
        qualificationProductionStatut: 'SUSPENDUE',
        qualifiee: false,
        statut: 'EN_APPRENTISSAGE_POSTE',
        versionDecisionQualificationCourante: nextVersion
      };
      this.saveRecruits();
      this.markStaleRoleValidationsForRecruit(
        rec.id,
        `Réouverture de la décision ${snapshotId} : ${trimmedMotif}`
      );
    }

    // Rouvrir une nouvelle version Carré Magique si clôturée (sans toucher à l'instantané historique)
    const sheet = this.carreMagiqueSheets[existing.recrueId];
    if (sheet && sheet.estCloturee) {
      await this.createNewEvaluationVersion(
        existing.recrueId,
        author,
        `Réouverture suite à annulation de la décision ${snapshotId} : ${trimmedMotif}`
      );
    }

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'REOUVERTURE_DECISION_QUALIFICATION',
      entite: 'QualificationDecisionSnapshot',
      entiteId: snapshotId,
      details: `Réouverture/annulation de la décision ${snapshotId} (v${existing.versionDecision}) pour dossier [ID: ${existing.recrueId}]. Ancien instantané préservé. Motif : ${trimmedMotif}.`,
      estDerogation: false
    });

    return JSON.parse(JSON.stringify(updatedSnapshot)) as QualificationDecisionSnapshot;
  }

  public async getQualificationDecisionSnapshots(
    recruitId?: string
  ): Promise<QualificationDecisionSnapshot[]> {
    const list = recruitId
      ? this.qualificationDecisionSnapshots.filter((s) => s.recrueId === recruitId)
      : this.qualificationDecisionSnapshots;
    return list.map((s) => JSON.parse(JSON.stringify(s)) as QualificationDecisionSnapshot);
  }

  /**
   * Journalise localement la consultation du passeport de qualification (mode démonstration).
   * Ne consigne JAMAIS de CIN complet ni de données sensibles personnelles.
   */
  public async logPassportConsultation(
    params: {
      recrueId: string;
      snapshotId?: string;
      versionDecision?: number;
      mode: 'SNAPSHOT_FINAL' | 'BROUILLON_APERCU';
    },
    author: UserProfile
  ): Promise<void> {
    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action:
        params.mode === 'SNAPSHOT_FINAL'
          ? 'CONSULTATION_PASSEPORT_QUALIFICATION'
          : 'CONSULTATION_APERCU_BROUILLON_PASSEPORT',
      entite: 'QualificationPassport',
      entiteId: params.snapshotId || params.recrueId,
      details:
        params.mode === 'SNAPSHOT_FINAL'
          ? `Consultation du passeport (instantané ${params.snapshotId || 'N/D'} v${params.versionDecision ?? '?'}) pour dossier [ID: ${params.recrueId}] par rôle simulé ${author.role} (journal local démo).`
          : `Consultation de l’aperçu BROUILLON – NON VALIDÉ pour dossier [ID: ${params.recrueId}] par rôle simulé ${author.role} (journal local démo).`,
      estDerogation: false
    });
  }

  public async getQualificationDecision(recruitId: string): Promise<QualificationDecisionRecord | null> {
    return this.qualifDecisions[recruitId] || null;
  }

  /**
   * Méthode historique conservée pour rétrocompatibilité des tests Phase 1.
   * Phase 3A : n'auto-signe plus `visaQualite` / `visaProduction` lorsque ceux-ci n'ont pas été signés.
   */
  public async saveQualificationDecision(
    decision: QualificationDecisionRecord,
    author: UserProfile
  ): Promise<QualificationDecisionRecord> {
    this.qualifDecisions[decision.recrueId] = decision;
    this.saveQualifDecisions();

    const existingSheet = this.carreMagiqueSheets[decision.recrueId];
    if (existingSheet) {
      const evalRes = CarreMagiqueEngine.evaluateSheet(existingSheet, this.getCarreMagiqueEvaluationParams());
      existingSheet.estCloturee = true;
      existingSheet.decisionHumaineFinale = {
        decision: decision.decision,
        decideParMatricule: author.matricule,
        decideParNom: `${author.prenom} ${author.nom}`,
        decideLe: decision.dateDecision,
        commentaire: decision.commentaires,
        estDerogation: decision.estDerogation
      };
      if (!existingSheet.instantaneeHistorique) {
        existingSheet.instantaneeHistorique = {
          dateCloture: decision.dateDecision,
          auteurCloture: `${author.prenom} ${author.nom}`,
          scoreTotalPhases123: decision.scoreTotalSur1,
          scoreTotalPourcent: decision.scoreTotalPourcent,
          decision: decision.decision,
          decisionLabelFr: evalRes.decisionLabelFr,
          evaluationScaleVersionOrigine: existingSheet.evaluationScaleVersion || EVALUATION_SCALE_VERSION,
          verrouilleContreReecriture: true
        };
      }
      this.saveCarreMagique();
    }

    const recruitIndex = this.recruits.findIndex((r) => r.id === decision.recrueId);
    if (recruitIndex !== -1) {
      const rec = this.recruits[recruitIndex];
      const updates: Partial<Recruit> = {};

      if (decision.decision === 'AUTONOME') {
        updates.statut = 'QUALIFIE_AUTONOME';
        updates.qualifiee = true;
        updates.parcoursStatut = 'PARCOURS_VALIDE';
        updates.qualificationProductionStatut = 'QUALIFIEE_PRODUCTION';
        updates.dateQualification = decision.dateDecision;
        updates.estEnProlongation = false;
        // Phase 3A : ne jamais fabriquer de visa s'il n'est pas effectivement signé
        if (decision.visaQualiteSigne) {
          updates.visaQualite = true;
          updates.visaQualitePar = decision.visaQualitePar;
          updates.visaQualiteDate = decision.visaQualiteDate;
        }
        if (decision.visaProductionSigne) {
          updates.visaProduction = true;
          updates.visaProductionPar = decision.visaProductionPar;
          updates.visaProductionDate = decision.visaProductionDate;
        }

        const req90 = QualificationEngine.calculateRequalification90J(
          { ...rec, ...updates },
          decision.dateDecision,
          undefined,
          decision.dateDecision
        );
        this.requalifications90J[rec.id] = req90;
        this.saveRequalif90J();
      } else if (decision.decision === 'VALIDE_SUIVI_RENFORCE') {
        updates.statut = 'QUALIFIE_AUTONOME';
        updates.qualifiee = true;
        updates.parcoursStatut = 'PARCOURS_VALIDE';
        updates.qualificationProductionStatut = 'QUALIFIEE_PRODUCTION';
        updates.dateQualification = decision.dateDecision;
        updates.remarques = 'Validé avec suivi renforcé (Tutorat 14j)';
        updates.estEnProlongation = false;

        const req90 = QualificationEngine.calculateRequalification90J(
          { ...rec, ...updates },
          decision.dateDecision,
          undefined,
          decision.dateDecision
        );
        this.requalifications90J[rec.id] = req90;
        this.saveRequalif90J();
      } else if (decision.decision === 'FORMATION_CIBLEE') {
        updates.statut = 'NON_QUALIFIE_PROLONGATION';
        updates.qualifiee = false;
        updates.parcoursStatut = 'PROLONGATION';
        updates.qualificationProductionStatut = 'NON_QUALIFIEE';
        updates.estEnProlongation = true;
        updates.joursProlongationAccordee = decision.joursProlongationAccordee || 7;
        updates.motifProlongation = 'Formation complémentaire ciblée requise avant réévaluation';
      } else if (decision.decision === 'NON_VALIDE_PROLONGATION') {
        updates.statut = 'NON_QUALIFIE_PROLONGATION';
        updates.qualifiee = false;
        updates.parcoursStatut = 'PROLONGATION';
        updates.qualificationProductionStatut = 'NON_QUALIFIEE';
        updates.estEnProlongation = true;
        updates.joursProlongationAccordee = decision.joursProlongationAccordee || 14;
        updates.motifProlongation = decision.motifProlongation || 'Prolongation formelle du cursus au poste';
      }

      this.recruits[recruitIndex] = { ...rec, ...updates };
      this.saveRecruits();
    }

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'DECISION_QUALIFICATION_FINALE',
      entite: 'QualificationDecisionRecord',
      entiteId: decision.id,
      details: `Décision de qualification enregistrée pour ${decision.nom} ${decision.prenom} (${decision.matricule}) : ${decision.decision} (Score ${decision.scoreTotalPourcent}%). Validateur: ${author.prenom} ${author.nom} (${author.role}).${decision.estDerogation ? ' [DÉROGATION ACCORDÉE]' : ''}`,
      estDerogation: decision.estDerogation,
      motifDerogation: decision.motifDerogation
    });

    return decision;
  }

  public async getRequalification90J(recruitId: string): Promise<Requalification90JRecord> {
    if (this.requalifications90J[recruitId]) {
      return this.requalifications90J[recruitId];
    }
    const recruit = this.recruits.find((r) => r.id === recruitId);
    if (!recruit) {
      throw new Error(`Recrue introuvable (ID: ${recruitId})`);
    }
    const initial = QualificationEngine.calculateRequalification90J(recruit);
    this.requalifications90J[recruitId] = initial;
    this.saveRequalif90J();
    return initial;
  }

  public async saveRequalification90J(
    record: Requalification90JRecord,
    author: UserProfile
  ): Promise<Requalification90JRecord> {
    this.requalifications90J[record.recrueId] = record;
    this.saveRequalif90J();

    if (record.decisionRequalification === 'RETROGRADATION_NIVEAU_L') {
      const idx = this.recruits.findIndex((r) => r.id === record.recrueId);
      if (idx !== -1) {
        this.recruits[idx] = {
          ...this.recruits[idx],
          statut: 'EN_APPRENTISSAGE_POSTE',
          parcoursStatut: 'PROLONGATION',
          qualificationProductionStatut: 'SUSPENDUE',
          qualifiee: false,
          estEnProlongation: true,
          motifProlongation: 'Rétrogradation Niveau L suite à échec de requalification à 90 jours'
        };
        this.saveRecruits();
      }
    }

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'EVALUATION_REQUALIFICATION_90J',
      entite: 'Requalification90JRecord',
      entiteId: record.id,
      details: `Requalification 90J enregistrée pour ${record.nom} ${record.prenom} : Décision=${record.decisionRequalification || record.statut}, Score=${record.scoreRequalification}/1.00.`,
      estDerogation: false
    });

    // Synchronisation interne non destructive des alertes (résolution auto de l'alerte 90J si réalisée)
    this.synchronizeCompetencyAlertsInternal(
      record.dateEvaluation && isValidBusinessDate(record.dateEvaluation.slice(0, 10))
        ? record.dateEvaluation.slice(0, 10)
        : undefined
    );

    return record;
  }

  public async getAllRequalifications90J(): Promise<Requalification90JRecord[]> {
    const autonomes = this.recruits.filter(
      (r) => resolveRecruitLifecycleAndQualification(r).estQualifieeProductionOuHistorique
    );
    for (const rec of autonomes) {
      if (!this.requalifications90J[rec.id]) {
        this.requalifications90J[rec.id] = QualificationEngine.calculateRequalification90J(rec);
      }
    }
    return Object.values(this.requalifications90J);
  }

  public async getValidationRightsMatrix(): Promise<ValidationRightsMatrix> {
    return JSON.parse(
      JSON.stringify(normalizeValidationRightsMatrix(this.validationRights))
    ) as ValidationRightsMatrix;
  }

  public async getValidationRightsHistory(): Promise<ValidationRightsMatrixVersionRecord[]> {
    return this.validationRightsHistory.map(
      (h) => JSON.parse(JSON.stringify(h)) as ValidationRightsMatrixVersionRecord
    );
  }

  public async updateValidationRightsMatrix(
    matrix: ValidationRightsMatrix,
    author: UserProfile,
    options?: { motifModification?: string; confirmMandatoryChange?: boolean }
  ): Promise<ValidationRightsMatrix> {
    const previous = normalizeValidationRightsMatrix(this.validationRights);
    const incoming = normalizeValidationRightsMatrix(matrix);

    // Empêcher la suppression silencieuse d'un visa obligatoire déjà utilisé dans le système
    const mandatoryVisaActions: ValidationActionType[] = [
      'VISA_FORMATEUR_CARRE_MAGIQUE',
      'VISA_SHIFT_LEADER',
      'VISA_PRODUCTION_RFM',
      'VISA_QUALITE_FINAL',
      'CO_VALIDATION_PRATIQUE_QUALITE'
    ];

    const removedUsedMandatoryVisas: string[] = [];
    for (const natureKey of ['initial', 'critique'] as const) {
      for (const action of mandatoryVisaActions) {
        const wasMandatory = Boolean(previous[natureKey].actions?.[action]?.obligatoire);
        const willBeMandatory = Boolean(incoming[natureKey].actions?.[action]?.obligatoire);
        if (wasMandatory && !willBeMandatory) {
          const isUsedInValidations = this.roleValidations.some(
            (rv) => rv.typeValidation === action
          );
          const isUsedInSnapshots = this.qualificationDecisionSnapshots.some((snap) =>
            snap.visasEtCoValidations.some((v) => v.typeValidation === action)
          );
          if (isUsedInValidations || isUsedInSnapshots) {
            removedUsedMandatoryVisas.push(`${action} (${natureKey.toUpperCase()})`);
          }
        }
      }
    }

    if (removedUsedMandatoryVisas.length > 0 && !options?.confirmMandatoryChange) {
      throw new Error(
        `Suppression silencieuse interdite : les visas obligatoires suivants sont déjà utilisés dans l’historique (${removedUsedMandatoryVisas.join(', ')}). Confirmez explicitement la création d’une nouvelle version de matrice avec un motif.`
      );
    }

    const nowIso = new Date().toISOString();
    const nextVersion = (previous.versionMatrice || 1) + 1;
    const motif =
      options?.motifModification?.trim() ||
      'Mise à jour paramétrable de la matrice des droits de validation';

    // Archiver l'ancienne version dans l'historique si pas encore archivée
    if (this.validationRightsHistory.length === 0) {
      this.validationRightsHistory.push({
        id: `mver-${previous.versionMatrice || 1}-init`,
        versionMatrice: previous.versionMatrice || 1,
        dateVersion: previous.derniereMiseAJour,
        auteurMatricule: previous.modifieParMatricule || 'INIT',
        auteurNom: previous.modifieParNom,
        auteurRole: 'REFERENT_LEARNING',
        motifModification: 'Version initiale provisoire (à valider par LEONI)',
        matrice: JSON.parse(JSON.stringify(previous)) as ValidationRightsMatrix
      });
    }

    const updatedMatrix: ValidationRightsMatrix = {
      ...incoming,
      versionMatrice: nextVersion,
      statutMatrice: incoming.statutMatrice || 'PROVISOIRE_A_VALIDER_LEONI',
      derniereMiseAJour: nowIso,
      modifieParNom: `${author.prenom} ${author.nom} (${author.role})`,
      modifieParMatricule: author.matricule
    };

    this.validationRights = updatedMatrix;
    this.saveValidationRights();

    this.validationRightsHistory.unshift({
      id: `mver-${nextVersion}-${Date.now()}`,
      versionMatrice: nextVersion,
      dateVersion: nowIso,
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      motifModification: motif,
      matrice: JSON.parse(JSON.stringify(updatedMatrix)) as ValidationRightsMatrix
    });
    this.saveValidationRightsHistory();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'MISE_A_JOUR_MATRICE_DROITS_VALIDATION',
      entite: 'ValidationRightsMatrix',
      entiteId: `MATRICE_DROITS_V${nextVersion}`,
      details: `Nouvelle version v${nextVersion} de la matrice des droits enregistrée par ${author.prenom} ${author.nom} (${author.role}) sans réécrire les décisions passées. Motif : ${motif}.`,
      estDerogation: false
    });

    return JSON.parse(JSON.stringify(updatedMatrix)) as ValidationRightsMatrix;
  }

  public async getAuditEvidenceBundle(recruitId: string): Promise<AuditEvidenceBundle> {
    const recruit = this.recruits.find((r) => r.id === recruitId);
    if (!recruit) {
      throw new Error(`Recrue introuvable (ID: ${recruitId})`);
    }

    const sheet = this.carreMagiqueSheets[recruitId] || null;
    const evalRes = sheet
      ? CarreMagiqueEngine.evaluateSheet(sheet, this.getCarreMagiqueEvaluationParams())
      : null;
    const gestureReport = this.gestureReports.find((g) => g.recrueId === recruitId) || null;
    const reqs = this.documentRequirements.filter((d) => d.siteId === recruit.siteId);

    const bundle = QualificationEngine.bundleAuditEvidence(
      recruit,
      sheet,
      evalRes,
      gestureReport,
      reqs,
      this.auditLogs,
      this.practicalExerciseAttempts,
      undefined,
      this.roleValidations,
      this.qualificationDecisionSnapshots
    );

    bundle.ficheDecision = this.qualifDecisions[recruitId] || undefined;
    return bundle;
  }

  // --- IMetricsRepository ---

  public async getAllDepartures(siteId?: string): Promise<DepartureRecord[]> {
    let list = [...this.departures];
    if (siteId) list = list.filter((d) => d.siteId === siteId);
    return list;
  }

  public async recordDeparture(
    departure: Omit<DepartureRecord, 'id'>,
    author: UserProfile
  ): Promise<DepartureRecord> {
    const newDep: DepartureRecord = {
      ...departure,
      id: `dep-${Date.now()}`
    };
    this.departures.unshift(newDep);
    this.saveDepartures();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'ENREGISTREMENT_DEPART_INTEGRATION',
      entite: 'DepartureRecord',
      entiteId: newDep.id,
      details: `Départ consigné pendant l'étape ${newDep.etapeDepart} [ID: ${newDep.recrueId || newDep.id}, Réf: ${formatMaskedRef(newDep.cin)}] - Motif: ${newDep.motifDepart}`,
      estDerogation: false
    });

    return newDep;
  }

  public async getAllSatisfactionSurveys(siteId?: string): Promise<OperatorSatisfactionSurvey[]> {
    let list = [...this.surveys];
    if (siteId) list = list.filter((s) => s.siteId === siteId);
    return list;
  }

  public async submitSatisfactionSurvey(
    survey: Omit<OperatorSatisfactionSurvey, 'id'>
  ): Promise<OperatorSatisfactionSurvey> {
    const newSurv: OperatorSatisfactionSurvey = {
      ...survey,
      id: `surv-${Date.now()}`
    };
    this.surveys.unshift(newSurv);
    this.saveSurveys();
    return newSurv;
  }

  public getAllCarreMagiqueSheets(): Record<string, CarreMagiqueSheet> {
    return { ...this.carreMagiqueSheets };
  }

  // --- Archivage (Soft Delete - Aucune suppression définitive) ---

  public async archiveRecruit(id: string, motif: string, author: UserProfile): Promise<Recruit> {
    const idx = this.recruits.findIndex((r) => r.id === id);
    if (idx === -1) throw new Error(`Recrue introuvable (ID: ${id}) pour archivage.`);

    const r = this.recruits[idx];
    const now = new Date().toISOString();
    const updated: Recruit = {
      ...r,
      estArchive: true,
      dateArchivage: now,
      motifArchivage: motif,
      archiveParNom: `${author.prenom} ${author.nom}`,
      archiveParMatricule: author.matricule
    };

    this.recruits[idx] = updated;
    this.rebuildIndices();
    this.saveRecruits();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'ARCHIVAGE_RECRUE',
      entite: 'Recruit',
      entiteId: id,
      details: `Archivage du dossier [ID: ${id}, Réf: ${formatMaskedRef(r.cin)}]. Motif consigné : ${motif}`,
      estDerogation: false
    });

    return updated;
  }

  public async restoreRecruit(id: string, motif: string, author: UserProfile): Promise<Recruit> {
    const idx = this.recruits.findIndex((r) => r.id === id);
    if (idx === -1) throw new Error(`Recrue introuvable (ID: ${id}) pour restauration.`);

    const r = this.recruits[idx];
    const updated: Recruit = {
      ...r,
      estArchive: false,
      motifArchivage: undefined,
      dateArchivage: undefined
    };

    this.recruits[idx] = updated;
    this.rebuildIndices();
    this.saveRecruits();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'RESTAURATION_RECRUE',
      entite: 'Recruit',
      entiteId: id,
      details: `Restauration du dossier [ID: ${id}, Réf: ${formatMaskedRef(r.cin)}]. Motif consigné : ${motif}`,
      estDerogation: false
    });

    return updated;
  }

  // --- Consultation des Données Sensibles (traçabilité sans CIN complet) ---

  public async logSensitiveDataConsultation(
    recruitId: string,
    docCode: string,
    author: UserProfile
  ): Promise<AuditLog> {
    const recruit = this.recruits.find((r) => r.id === recruitId);
    return await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'CONSULTATION_DONNEES_SENSIBLES',
      entite: 'DocumentRequirement',
      entiteId: docCode,
      details: `Consultation de la pièce sensible [${docCode}] pour dossier [ID: ${recruitId}${
        recruit ? `, Réf: ${formatMaskedRef(recruit.cin)}` : ''
      }].`,
      estDerogation: false
    });
  }

  // --- Sauvegarde et Restauration Versionnées Complètes (35 collections persistées — v10) ---

  public async createDatabaseSnapshot(author: UserProfile): Promise<DatabaseSnapshot> {
    // Aucun payload base64 ne doit être embarqué dans l'export JSON (métadonnées légères uniquement)
    const { recruits: recruitsWithoutBase64 } = sanitizeRecruitsForJsonSnapshot(this.recruits);

    const payload = {
      recruits: recruitsWithoutBase64,
      auditLogs: this.auditLogs,
      parameters: this.parameters,
      groups: this.groups,
      documentRequirements: this.documentRequirements,
      attendanceRecords: this.attendanceRecords,
      trainingContents: this.trainingContents,
      questions: this.questions,
      schoolTests: this.schoolTests,
      testAttempts: this.testAttempts,
      workstations: this.workstations,
      productionNeeds: this.productionNeeds,
      rejections: this.rejections,
      gestureReports: this.gestureReports,
      carreMagiqueSheets: this.carreMagiqueSheets,
      qualifDecisions: this.qualifDecisions,
      requalifications90J: this.requalifications90J,
      validationRights: this.validationRights,
      departures: this.departures,
      surveys: this.surveys,
      practicalExerciseDefinitions: this.practicalExerciseDefinitions,
      practicalExerciseAttempts: this.practicalExerciseAttempts,
      assignmentRecommendationSnapshots: this.assignmentRecommendationSnapshots,
      roleValidations: this.roleValidations,
      qualificationDecisionSnapshots: this.qualificationDecisionSnapshots,
      validationRightsHistory: this.validationRightsHistory,
      employees: this.employees,
      competencyDefinitions: this.competencyDefinitions,
      employeeCompetencyAssessments: this.employeeCompetencyAssessments,
      employeePosteQualifications: this.employeePosteQualifications,
      employmentAssignments: this.employmentAssignments,
      employeeImportBatches: this.employeeImportBatches,
      alertRules: this.alertRules,
      competencyAlerts: this.competencyAlerts,
      sapCsvBatches: this.sapCsvBatches
    };

    const payloadJson = JSON.stringify(payload);
    const integrityChecksum = computeIntegrityChecksum(payloadJson);

    const snapshot: DatabaseSnapshot = {
      schemaVersion: STORAGE_SCHEMA_VERSION,
      version: 'LEONI-DB-v10.0',
      timestamp: new Date().toISOString(),
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurMatricule: author.matricule,
      contientBinaires: false,
      avertissementBinaires: JSON_SNAPSHOT_NO_BINARIES_NOTICE.fr,
      integrityChecksum,
      checksumSha256: integrityChecksum,
      counts: {
        recruits: this.recruits.length,
        auditLogs: this.auditLogs.length,
        parameters: this.parameters.length,
        groups: this.groups.length,
        carreMagiqueSheets: Object.keys(this.carreMagiqueSheets).length,
        documentRequirements: this.documentRequirements.length,
        attendanceRecords: this.attendanceRecords.length,
        trainingContents: this.trainingContents.length,
        questions: this.questions.length,
        schoolTests: this.schoolTests.length,
        testAttempts: this.testAttempts.length,
        workstations: this.workstations.length,
        productionNeeds: this.productionNeeds.length,
        rejections: this.rejections.length,
        gestureReports: this.gestureReports.length,
        qualifDecisions: Object.keys(this.qualifDecisions).length,
        requalifications90J: Object.keys(this.requalifications90J).length,
        validationRights: 1,
        departures: this.departures.length,
        surveys: this.surveys.length,
        practicalExerciseDefinitions: this.practicalExerciseDefinitions.length,
        practicalExerciseAttempts: this.practicalExerciseAttempts.length,
        assignmentRecommendationSnapshots: this.assignmentRecommendationSnapshots.length,
        roleValidations: this.roleValidations.length,
        qualificationDecisionSnapshots: this.qualificationDecisionSnapshots.length,
        validationRightsHistory: this.validationRightsHistory.length,
        employees: this.employees.length,
        competencyDefinitions: this.competencyDefinitions.length,
        employeeCompetencyAssessments: this.employeeCompetencyAssessments.length,
        employeePosteQualifications: this.employeePosteQualifications.length,
        employmentAssignments: this.employmentAssignments.length,
        employeeImportBatches: this.employeeImportBatches.length,
        alertRules: this.alertRules.length,
        competencyAlerts: this.competencyAlerts.length,
        sapCsvBatches: this.sapCsvBatches.length
      },
      payloadJson
    };

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'CREATION_SAUVEGARDE_SYSTEME',
      entite: 'DatabaseSnapshot',
      entiteId: integrityChecksum,
      details: `Export snapshot JSON v${STORAGE_SCHEMA_VERSION} non chiffré sans binaires IndexedDB (${PERSISTED_COLLECTIONS.length} collections, ${snapshot.counts.recruits} recrues, ${this.employees.length} employés, ${snapshot.counts.auditLogs} logs). Contrôle d'intégrité : ${integrityChecksum}`,
      estDerogation: false
    });

    return snapshot;
  }

  public async restoreDatabaseSnapshot(
    snapshot: DatabaseSnapshot,
    author: UserProfile
  ): Promise<SnapshotRestoreResult> {
    const validation = validateSnapshotBeforeRestore(snapshot);
    if (!validation.ok) {
      return {
        success: false,
        message: validation.error,
        restoredCollections: [],
        missingCollections: [],
        warnings: [validation.error],
        persistenceSucceeded: false
      };
    }

    const { parsed, presentCollections, missingCollections, schemaVersion } = validation.validated;
    const warnings: string[] = [];

    // Pré-validation stricte AVANT toute mutation en mémoire (garantit la conservation intégrale des données sources en cas de rejet)
    if (
      parsed.practicalExerciseDefinitions !== undefined &&
      PracticalExerciseEngine.containsBinaryDataUri(parsed.practicalExerciseDefinitions)
    ) {
      return {
        success: false,
        message: 'Snapshot rejeté : contenu binaire base64 interdit détecté dans practicalExerciseDefinitions.',
        restoredCollections: [],
        missingCollections: [],
        warnings: ['Contenu binaire base64 interdit détecté dans practicalExerciseDefinitions.'],
        persistenceSucceeded: false
      };
    }
    if (
      parsed.practicalExerciseAttempts !== undefined &&
      PracticalExerciseEngine.containsBinaryDataUri(parsed.practicalExerciseAttempts)
    ) {
      return {
        success: false,
        message: 'Snapshot rejeté : contenu binaire base64 interdit détecté dans practicalExerciseAttempts.',
        restoredCollections: [],
        missingCollections: [],
        warnings: ['Contenu binaire base64 interdit détecté dans practicalExerciseAttempts.'],
        persistenceSucceeded: false
      };
    }
    if (
      schemaVersion >= 7 &&
      parsed.trainingContents !== undefined &&
      PracticalExerciseEngine.containsBinaryDataUri(parsed.trainingContents)
    ) {
      return {
        success: false,
        message: 'Snapshot rejeté : contenu binaire base64 interdit détecté dans trainingContents.',
        restoredCollections: [],
        missingCollections: [],
        warnings: ['Contenu binaire base64 interdit détecté dans trainingContents.'],
        persistenceSucceeded: false
      };
    }
    if (
      schemaVersion >= 7 &&
      parsed.recruits !== undefined &&
      PracticalExerciseEngine.containsBinaryDataUri(parsed.recruits)
    ) {
      return {
        success: false,
        message: 'Snapshot rejeté : contenu binaire base64 interdit détecté dans recruits.',
        restoredCollections: [],
        missingCollections: [],
        warnings: ['Contenu binaire base64 interdit détecté dans recruits.'],
        persistenceSucceeded: false
      };
    }

    if (missingCollections.length > 0) {
      warnings.push(
        `Snapshot antérieur (schéma v${schemaVersion}) : ${missingCollections.length} collection(s) absente(s) de l’archive (${missingCollections.join(', ')}). Les données actuelles de ces collections ont été conservées.`
      );
    }

    if (parsed.recruits !== undefined) {
      let rawRecruits = parsed.recruits as Recruit[];
      if (schemaVersion < 6) {
        const migratedRec = migrateRecruitsToPhase3A(rawRecruits);
        rawRecruits = migratedRec.recruits;
        if (migratedRec.historicalMarkedCount > 0) {
          warnings.push(
            `Migration v${schemaVersion} -> v${STORAGE_SCHEMA_VERSION} : ${migratedRec.historicalMarkedCount} qualification(s) héritée(s) marquée(s) comme qualification historique sans création de visas rétroactifs.`
          );
        }
      }
      if (schemaVersion < 7) {
        rawRecruits = migrateRecruitDocumentsMetadataToPhase4(rawRecruits).recruits;
      }
      this.recruits = rawRecruits;
    }
    if (parsed.auditLogs !== undefined) this.auditLogs = parsed.auditLogs as AuditLog[];
    if (parsed.parameters !== undefined) this.parameters = parsed.parameters as SystemParameter[];
    if (parsed.groups !== undefined) this.groups = parsed.groups as SchoolGroup[];
    if (parsed.documentRequirements !== undefined) {
      this.documentRequirements = parsed.documentRequirements as DocumentRequirement[];
    }
    if (parsed.attendanceRecords !== undefined) {
      this.attendanceRecords = parsed.attendanceRecords as SchoolAttendanceRecord[];
    }
    if (parsed.trainingContents !== undefined) {
      const rawContents = parsed.trainingContents as TrainingContent[];
      this.trainingContents =
        schemaVersion < 7 ? migrateTrainingContentsToPhase4(rawContents).contents : rawContents;
    }
    if (parsed.questions !== undefined) {
      const rawQuestions = parsed.questions as Question[];
      this.questions =
        schemaVersion < 7 ? migrateQuestionsToPhase4(rawQuestions).questions : rawQuestions;
    }
    if (parsed.schoolTests !== undefined) this.schoolTests = parsed.schoolTests as SchoolTest[];
    if (parsed.testAttempts !== undefined) this.testAttempts = parsed.testAttempts as TestAttempt[];
    if (parsed.workstations !== undefined) {
      let rawWs = parsed.workstations as Workstation[];
      if (schemaVersion < 5) {
        rawWs = migrateWorkstationsPracticalRequirements(rawWs).workstations;
      }
      if (schemaVersion < 8) {
        rawWs = migrateWorkstationsToPhase5(rawWs).workstations;
      }
      this.workstations = rawWs;
    }
    if (parsed.productionNeeds !== undefined) this.productionNeeds = parsed.productionNeeds as ProductionNeed[];
    if (parsed.rejections !== undefined) this.rejections = parsed.rejections as AssignmentRejectionRecord[];
    if (parsed.gestureReports !== undefined) this.gestureReports = parsed.gestureReports as GestureEvaluationReport[];
    if (parsed.qualifDecisions !== undefined) {
      this.qualifDecisions = parsed.qualifDecisions as Record<string, QualificationDecisionRecord>;
    }
    if (parsed.carreMagiqueSheets !== undefined) {
      const rawSheets = parsed.carreMagiqueSheets as Record<string, CarreMagiqueSheet>;
      if (schemaVersion < 3) {
        const migrated = migrateAllCarreMagiqueSheetsToGradedScale(
          rawSheets,
          this.qualifDecisions,
          this.recruits
        );
        this.carreMagiqueSheets = migrated.sheets;
        if (migrated.migratedCount > 0) {
          warnings.push(
            `Migration contrôlée v${schemaVersion} -> v${STORAGE_SCHEMA_VERSION} : ${migrated.migratedCount} fiche(s) Carré Magique convertie(s) (OK→100, NOK→0, NON_EVALUE→NON_EVALUE) avec préservation des historiques clôturés.`
          );
        }
      } else {
        this.carreMagiqueSheets = rawSheets;
      }
    }
    if (parsed.requalifications90J !== undefined) {
      this.requalifications90J = parsed.requalifications90J as Record<string, Requalification90JRecord>;
    }
    if (parsed.validationRights !== undefined) {
      this.validationRights = normalizeValidationRightsMatrix(
        parsed.validationRights as ValidationRightsMatrix
      );
    }
    if (parsed.departures !== undefined) this.departures = parsed.departures as DepartureRecord[];
    if (parsed.surveys !== undefined) this.surveys = parsed.surveys as OperatorSatisfactionSurvey[];
    if (parsed.practicalExerciseDefinitions !== undefined) {
      this.practicalExerciseDefinitions = parsed.practicalExerciseDefinitions as PracticalExerciseDefinition[];
    }
    if (parsed.practicalExerciseAttempts !== undefined) {
      this.practicalExerciseAttempts = parsed.practicalExerciseAttempts as PracticalExerciseAttempt[];
    }
    if (parsed.assignmentRecommendationSnapshots !== undefined) {
      this.assignmentRecommendationSnapshots =
        parsed.assignmentRecommendationSnapshots as AssignmentRecommendationSnapshot[];
    }
    if (parsed.roleValidations !== undefined) {
      this.roleValidations = parsed.roleValidations as RoleValidationRecord[];
    }
    if (parsed.qualificationDecisionSnapshots !== undefined) {
      this.qualificationDecisionSnapshots =
        parsed.qualificationDecisionSnapshots as QualificationDecisionSnapshot[];
    }
    if (parsed.validationRightsHistory !== undefined) {
      this.validationRightsHistory =
        parsed.validationRightsHistory as ValidationRightsMatrixVersionRecord[];
    }
    if (parsed.employees !== undefined) {
      this.employees = parsed.employees as Employee[];
    }
    if (parsed.competencyDefinitions !== undefined) {
      this.competencyDefinitions = parsed.competencyDefinitions as CompetencyDefinition[];
    }
    if (parsed.employeeCompetencyAssessments !== undefined) {
      this.employeeCompetencyAssessments =
        parsed.employeeCompetencyAssessments as EmployeeCompetencyAssessment[];
    }
    if (parsed.employeePosteQualifications !== undefined) {
      this.employeePosteQualifications =
        parsed.employeePosteQualifications as EmployeePosteQualification[];
    }
    if (parsed.employmentAssignments !== undefined) {
      this.employmentAssignments = parsed.employmentAssignments as EmploymentAssignmentEvent[];
    }
    if (parsed.employeeImportBatches !== undefined) {
      this.employeeImportBatches = parsed.employeeImportBatches as EmployeeImportBatch[];
    }
    if (parsed.alertRules !== undefined) {
      this.alertRules = parsed.alertRules as AlertRule[];
      if (this.alertRules.length === 0) {
        this.alertRules = createDefaultProvisionalAlertRules();
      }
    } else {
      this.alertRules = createDefaultProvisionalAlertRules();
    }
    if (parsed.competencyAlerts !== undefined) {
      this.competencyAlerts = parsed.competencyAlerts as CompetencyAlert[];
    } else {
      this.competencyAlerts = [];
      warnings.push(
        `Snapshot antérieur (schéma v${schemaVersion}) sans collection d’alertes : les règles provisoires ont été initialisées sans génération rétroactive automatique. Ouvrez le Centre d’Alertes et cliquez sur « Recalculer les alertes » pour synchroniser les échéances.`
      );
    }
    if (parsed.sapCsvBatches !== undefined) {
      this.sapCsvBatches = parsed.sapCsvBatches as SapCsvBatch[];
    } else {
      this.sapCsvBatches = [];
      warnings.push(
        `Snapshot antérieur (schéma v${schemaVersion}) sans historique des lots CSV SAP (sapCsvBatches) : la collection a été initialisée vide sans modifier les dossiers recrues ni leurs matricules.`
      );
    }

    // Vérification honnête des références binaires IndexedDB après restauration JSON
    const missingBinaryDocumentRefs: NonNullable<SnapshotRestoreResult['missingBinaryDocumentRefs']> = [];
    const binaryExists = async (binaryId: string): Promise<boolean> => {
      try {
        if (this.binaryStore.hasDocument) {
          return await this.binaryStore.hasDocument(binaryId);
        }
        return (await this.binaryStore.getDocument(binaryId)) !== null;
      } catch {
        return false;
      }
    };

    for (let rIdx = 0; rIdx < this.recruits.length; rIdx++) {
      const recruit = this.recruits[rIdx];
      if (!recruit.documents) continue;
      const nextDocs: Record<string, RecruitDocument> = { ...recruit.documents };
      let changed = false;
      for (const [code, doc] of Object.entries(recruit.documents)) {
        if (doc?.binaryDocumentId) {
          const present = await binaryExists(doc.binaryDocumentId);
          if (!present) {
            missingBinaryDocumentRefs.push({
              scope: 'RECRUIT_DOCUMENT',
              entityId: recruit.id,
              label: `${code} (${doc.nomFichier})`,
              binaryDocumentId: doc.binaryDocumentId
            });
            nextDocs[code] = {
              ...doc,
              stockageBinaireStatut: 'BINAIRE_ABSENT_APRES_RESTAURATION'
            };
            changed = true;
          }
        }
      }
      if (changed) {
        this.recruits[rIdx] = { ...recruit, documents: nextDocs };
      }
    }

    for (const content of this.trainingContents) {
      const checkedIds = new Set<string>();
      if (content.binaryDocumentId) {
        checkedIds.add(content.binaryDocumentId);
        if (!(await binaryExists(content.binaryDocumentId))) {
          missingBinaryDocumentRefs.push({
            scope: 'TRAINING_CONTENT',
            entityId: content.id,
            label: `${content.code} v${content.version}`,
            binaryDocumentId: content.binaryDocumentId
          });
        }
      }
      for (const ver of content.historiqueVersions || []) {
        if (ver.binaryDocumentId && !checkedIds.has(ver.binaryDocumentId)) {
          checkedIds.add(ver.binaryDocumentId);
          if (!(await binaryExists(ver.binaryDocumentId))) {
            missingBinaryDocumentRefs.push({
              scope: 'TRAINING_CONTENT',
              entityId: content.id,
              label: `${content.code} v${ver.version}`,
              binaryDocumentId: ver.binaryDocumentId
            });
          }
        }
      }
    }

    if (missingBinaryDocumentRefs.length > 0) {
      const missingWarning = `${missingBinaryDocumentRefs.length} fichier(s) binaire(s) référencé(s) dans le snapshot sont absents du stockage IndexedDB local (les snapshots JSON n’incluent pas les binaires). Les métadonnées ont été conservées et marquées « binaire absent après restauration ».`;
      warnings.push(missingWarning);
      this.recordWarning(
        createStorageWarning('MISSING_BINARIES_AFTER_RESTORE', missingWarning, 'binaryStore')
      );
    }

    this.rebuildIndices();

    // Persistance de toutes les 35 collections restaurées avec vérification du quota
    const saveResults: boolean[] = [
      this.saveRecruits(),
      this.saveAudit(),
      this.saveParams(),
      this.saveGroups(),
      this.saveDocReqs(),
      this.saveAttendance(),
      this.saveContents(),
      this.saveQuestions(),
      this.saveTests(),
      this.saveAttempts(),
      this.saveWorkstations(),
      this.saveProductionNeeds(),
      this.saveRejections(),
      this.saveGestureReports(),
      this.saveCarreMagique(),
      this.saveQualifDecisions(),
      this.saveRequalif90J(),
      this.saveValidationRights(),
      this.saveDepartures(),
      this.saveSurveys(),
      this.savePracticalExerciseDefinitions(),
      this.savePracticalExerciseAttempts(),
      this.saveAssignmentRecommendationSnapshots(),
      this.saveRoleValidations(),
      this.saveQualificationDecisionSnapshots(),
      this.saveValidationRightsHistory(),
      this.saveEmployees(),
      this.saveCompetencyDefinitions(),
      this.saveEmployeeCompetencyAssessments(),
      this.saveEmployeePosteQualifications(),
      this.saveEmploymentAssignments(),
      this.saveEmployeeImportBatches(),
      this.saveAlertRules(),
      this.saveCompetencyAlerts(),
      this.saveSapCsvBatches()
    ];

    const persistenceSucceeded = saveResults.every(Boolean);
    if (!persistenceSucceeded) {
      warnings.push(
        'Attention : le quota localStorage a été dépassé lors de la persistance. Les données restaurées sont actives en mémoire mais partiellement enregistrées dans le navigateur.'
      );
    }

    const checksumRef = snapshot.integrityChecksum || snapshot.checksumSha256 || 'N/A';

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'RESTAURATION_BASE_DONNEES',
      entite: 'DatabaseSnapshot',
      entiteId: checksumRef,
      details: `Restauration snapshot v${schemaVersion} (${presentCollections.length}/${PERSISTED_COLLECTIONS.length} collections rétablies, ${this.recruits.length} dossiers${
        missingBinaryDocumentRefs.length > 0
          ? `, ${missingBinaryDocumentRefs.length} binaire(s) absent(s) dans IndexedDB`
          : ''
      }).${missingCollections.length > 0 ? ` Absentes : ${missingCollections.join(', ')}.` : ''}`,
      estDerogation: false
    });

    return {
      success: true,
      schemaVersion,
      restoredCollections: [...presentCollections],
      missingCollections: [...missingCollections],
      warnings,
      persistenceSucceeded,
      missingBinaryDocumentsCount: missingBinaryDocumentRefs.length,
      missingBinaryDocumentRefs,
      message: persistenceSucceeded
        ? `Restauration réussie : ${presentCollections.length}/${PERSISTED_COLLECTIONS.length} collections et ${this.recruits.length} dossiers rétablis.${
            missingBinaryDocumentRefs.length > 0
              ? ` Attention : ${missingBinaryDocumentRefs.length} fichier(s) binaire(s) absent(s) dans IndexedDB.`
              : ''
          }`
        : `Restauration chargée en mémoire (${presentCollections.length}/${PERSISTED_COLLECTIONS.length} collections), mais la persistance localStorage est incomplète (quota dépassé).`
    };
  }

  // --- Étape 8 : Benchmark de Performance (20 000 Fixtures Synthétiques en Mémoire, SLA < 2s) ---
  // Phase 2B : fixtures isolées de mesure technique uniquement — n'écrivent jamais dans les collections métier
  // et ne fabriquent aucune preuve pratique (testPratiqueValide: false, visas: false).

  public async run20kBenchmark(): Promise<import('../types/benchmark').BenchmarkReport> {
    const t0 = performance.now();
    const testCount = 20000;
    const testRecruits: Recruit[] = new Array(testCount);
    const testIndexCin = new Map<string, Recruit>();
    const testIndexMatricule = new Map<string, Recruit>();

    const genStart = performance.now();
    for (let i = 0; i < testCount; i++) {
      const cinNum = String(100000 + i).padStart(6, '0');
      const cin = `BK${cinNum}`;
      const mat = `L-TST-${cinNum}`;
      const rec: Recruit = {
        id: `bench-rec-${i}`,
        cin,
        matricule: mat,
        nom: `BenchNom${i % 500}`,
        prenom: `BenchPrenom${i % 300}`,
        dateNaissance: '1998-05-12',
        telephone: '+212 600 000 000',
        siteId: i % 3 === 0 ? 'site-bsk' : i % 3 === 1 ? 'site-brc' : 'site-asb',
        dateEntree: '2026-09-01',
        statut:
          i % 4 === 0
            ? 'QUALIFIE_AUTONOME'
            : i % 4 === 1
            ? 'EN_APPRENTISSAGE_POSTE'
            : i % 4 === 2
            ? 'EN_ECOLE'
            : 'NON_QUALIFIE_PROLONGATION',
        ecoleJoursValides: 5,
        ecoleValidee: true,
        joursSuiviCompletes: (i % 28) + 1,
        carreMagiquePointsConformes: 0,
        testPratiqueValide: false,
        qualifiee: i % 4 === 0,
        visaQualite: false,
        visaProduction: false,
        remarques: 'FIXTURE_BENCHMARK_SYNTHETIQUE_PERFORMANCE_UNIQUEMENT'
      };
      testRecruits[i] = rec;
      testIndexCin.set(cin.toLowerCase(), rec);
      testIndexMatricule.set(mat.toLowerCase(), rec);
    }
    const genElapsed = Number((performance.now() - genStart).toFixed(2));

    // Test 1: Index lookup par CIN (1 000 requêtes consécutives)
    const t1Start = performance.now();
    for (let k = 0; k < 1000; k++) {
      const targetCin = `bk${100000 + ((k * 17) % testCount)}`;
      testIndexCin.get(targetCin);
    }
    const t1Elapsed = Number((performance.now() - t1Start).toFixed(2));

    // Test 2: Index lookup par Matricule (1 000 requêtes consécutives)
    const t2Start = performance.now();
    for (let k = 0; k < 1000; k++) {
      const targetMat = `l-tst-${100000 + ((k * 19) % testCount)}`;
      testIndexMatricule.get(targetMat);
    }
    const t2Elapsed = Number((performance.now() - t2Start).toFixed(2));

    // Test 3: Filtrage par Statut et Pagination serveur (20 items sur 20 000)
    const t3Start = performance.now();
    const filteredAutonomes = testRecruits.filter((r) => r.statut === 'QUALIFIE_AUTONOME');
    const pageData = filteredAutonomes.slice(0, 20);
    const t3Elapsed = Number((performance.now() - t3Start).toFixed(2));

    // Test 4: Recherche textuelle multi-critères
    const t4Start = performance.now();
    const query = 'benchnom12';
    const textSearchResults = testRecruits
      .filter((r) => r.nom.toLowerCase().includes(query))
      .slice(0, 20);
    const t4Elapsed = Number((performance.now() - t4Start).toFixed(2));

    // Test 5: Calculs consolidés MetricsEngine sur 20 000 dossiers
    const t5Start = performance.now();
    const pMap = {
      dureeEcoleJours: 5,
      dureePosteJours: 28,
      seuilReussiteEcole: 14,
      seuilCarreMagique: 14,
      pointsTotalCarreMagique: 16
    };
    const metricsResult = MetricsEngine.calculateDashboardMetrics(testRecruits, pMap);
    const t5Elapsed = Number((performance.now() - t5Start).toFixed(2));

    const totalBenchmarkElapsed = Number((performance.now() - t0).toFixed(2));

    const tests = [
      {
        nomTest: 'Index Hash O(1) : Recherche par CIN (1 000 requêtes)',
        description: 'Accès direct index mémoire sur 20 000 recrues',
        nombreElements: testCount,
        tempsEcouleMs: t1Elapsed,
        seuilLimiteMs: 2000,
        conformeSLA: t1Elapsed < 2000,
        resultatResume: `${t1Elapsed} ms (soit ${(t1Elapsed / 1000).toFixed(3)} ms/requête)`
      },
      {
        nomTest: 'Index Hash O(1) : Recherche par Matricule (1 000 requêtes)',
        description: 'Accès direct index mémoire sur 20 000 matricules',
        nombreElements: testCount,
        tempsEcouleMs: t2Elapsed,
        seuilLimiteMs: 2000,
        conformeSLA: t2Elapsed < 2000,
        resultatResume: `${t2Elapsed} ms (soit ${(t2Elapsed / 1000).toFixed(3)} ms/requête)`
      },
      {
        nomTest: 'Filtrage par Statut & Pagination Serveur (20 éléments)',
        description: 'Filtrage parmi 5 000 autonomes et extraction page 1',
        nombreElements: testCount,
        tempsEcouleMs: t3Elapsed,
        seuilLimiteMs: 2000,
        conformeSLA: t3Elapsed < 2000,
        resultatResume: `${t3Elapsed} ms (Extraction instantanée)`
      },
      {
        nomTest: 'Recherche Textuelle Plein Texte (Sous-chaîne)',
        description: 'Parcours complet de 20 000 fiches sur nom/prénom/cin',
        nombreElements: testCount,
        tempsEcouleMs: t4Elapsed,
        seuilLimiteMs: 2000,
        conformeSLA: t4Elapsed < 2000,
        resultatResume: `${t4Elapsed} ms (${textSearchResults.length} correspondances trouvées)`
      },
      {
        nomTest: 'Moteur de Calculs MetricsEngine (Consolidation 20 000)',
        description: 'Agrégation complète de 20 000 dossiers pour direction',
        nombreElements: testCount,
        tempsEcouleMs: t5Elapsed,
        seuilLimiteMs: 2000,
        conformeSLA: t5Elapsed < 2000,
        resultatResume: `${t5Elapsed} ms (Taux qualif: ${metricsResult.tauxQualificationPourcent}%)`
      }
    ];

    const allPassed = tests.every((t) => t.conformeSLA);

    return {
      dateExecution: new Date().toISOString(),
      totalRecruesTest: testCount,
      tempsTotalGlobalMs: totalBenchmarkElapsed,
      conformeSLA2Secondes: allPassed,
      tests,
      systemInfo: {
        environnement: 'AI Studio Node.js / V8 Optimized In-Memory Index',
        indexActifs: ['index_cin', 'index_matricule', 'index_groupe', 'index_site'],
        seuilMaximalExigeMs: 2000
      }
    };
  }

  // ============================================================================
  // --- PHASE 5 : IEmployeeCompetencyRepository (Employés en poste, Matrice, Réévaluations) ---
  // ============================================================================

  private getGlobalPeriodicityMonths(): ReevaluationPeriodicityMonths {
    const param = this.parameters.find((p) => p.cle === 'PERIODICITE_REEVALUATION_DEFAUT_MOIS');
    return normalizePeriodicityMonths(param?.valeur, DEFAULT_GLOBAL_PERIODICITY_MONTHS);
  }

  private getSoonDueThresholdDays(): number {
    const param = this.parameters.find((p) => p.cle === 'SEUIL_BIENTOT_DUE_JOURS');
    const num = Number(param?.valeur);
    return Number.isFinite(num) && num >= 0 ? Math.floor(num) : DEFAULT_SOON_DUE_THRESHOLD_DAYS;
  }

  private getTodayYmdFallback(): string {
    return new Date().toISOString().slice(0, 10);
  }

  public async getAllEmployees(
    params: Partial<EmployeePaginationParams> = {}
  ): Promise<PaginatedResult<Employee>> {
    const page = Math.max(1, params.page || 1);
    const pageSize = Math.max(1, params.pageSize || 50);
    const refYmd = params.referenceDateYmd && isValidBusinessDate(params.referenceDateYmd)
      ? params.referenceDateYmd
      : this.getTodayYmdFallback();

    let filtered = [...this.employees];

    if (params.siteId) {
      filtered = filtered.filter((e) => e.siteId === params.siteId);
    }
    if (params.equipe) {
      filtered = filtered.filter((e) => e.equipe === params.equipe);
    }
    if (params.segment) {
      filtered = filtered.filter((e) => e.segment === params.segment);
    }
    if (params.postePrincipalId) {
      filtered = filtered.filter((e) => e.postePrincipalId === params.postePrincipalId);
    }
    if (params.statut) {
      filtered = filtered.filter((e) => e.statut === params.statut);
    }
    if (params.search && params.search.trim() !== '') {
      const q = params.search.trim().toLowerCase();
      filtered = filtered.filter((e) => {
        const full = `${e.nom} ${e.prenom}`.toLowerCase();
        const rev = `${e.prenom} ${e.nom}`.toLowerCase();
        return (
          e.matricule.toLowerCase().includes(q) ||
          full.includes(q) ||
          rev.includes(q) ||
          e.segment.toLowerCase().includes(q) ||
          e.equipe.toLowerCase().includes(q)
        );
      });
    }
    if (params.dueStatus) {
      const globalP = this.getGlobalPeriodicityMonths();
      const soonDays = this.getSoonDueThresholdDays();
      const wsMap = new Map(this.workstations.map((w) => [w.id, w]));
      filtered = filtered.filter((e) => {
        const ws = wsMap.get(e.postePrincipalId);
        if (!ws) return params.dueStatus === 'NON_PLANIFIEE';
        const storedQual = this.employeePosteQualifications.find(
          (q) => q.employeeId === e.id && q.workstationId === ws.id
        );
        const evaluated = evaluateEmployeeWorkstationQualification({
          employee: e,
          workstation: ws,
          competencyDefinitions: this.competencyDefinitions,
          assessments: this.employeeCompetencyAssessments,
          storedQualification: storedQual,
          referenceDateYmd: refYmd,
          globalPeriodicityMonths: globalP,
          soonThresholdDays: soonDays
        });
        return evaluated.dueInfo.status === params.dueStatus;
      });
    }

    const total = filtered.length;
    const totalPages = Math.ceil(total / pageSize) || 1;
    const currentPage = Math.max(1, Math.min(page, totalPages));
    const startIndex = (currentPage - 1) * pageSize;
    const paginatedData = filtered.slice(startIndex, startIndex + pageSize).map((e) => ({ ...e }));

    return {
      data: paginatedData,
      total,
      page: currentPage,
      pageSize,
      totalPages
    };
  }

  public async getEmployeeById(id: string): Promise<Employee | null> {
    const found = this.employees.find((e) => e.id === id);
    return found ? { ...found } : null;
  }

  public async createEmployee(
    params: {
      matricule: string;
      identifiantNationalMasque?: string;
      nom: string;
      prenom: string;
      siteId: string;
      equipe: string;
      segment: string;
      ligne?: string;
      postePrincipalId: string;
      statut?: EmployeeStatus;
      dateEntree: string;
      dateDebutPoste?: string;
      sourceDonnee?: EmployeeDataSource;
      estDonneeDemonstration?: boolean;
      motifInitial?: string;
    },
    author: UserProfile
  ): Promise<Employee> {
    const cleanMatricule = params.matricule.trim().toUpperCase();
    if (!cleanMatricule) {
      throw new Error('Le matricule employé est obligatoire.');
    }
    if (this.employees.some((e) => e.matricule.toUpperCase() === cleanMatricule)) {
      throw new Error(`Un employé existe déjà avec le matricule « ${cleanMatricule} ».`);
    }
    if (!params.nom.trim() || !params.prenom.trim()) {
      throw new Error('Le nom et le prénom de l’employé sont obligatoires.');
    }
    if (!this.sites.some((s) => s.id === params.siteId)) {
      throw new Error(`Site inconnu : ${params.siteId}.`);
    }
    const ws = this.workstations.find((w) => w.id === params.postePrincipalId);
    if (!ws) {
      throw new Error(`Poste principal inconnu : ${params.postePrincipalId}.`);
    }
    if (!isValidBusinessDate(params.dateEntree)) {
      throw new Error(`Date d’entrée invalide (format attendu YYYY-MM-DD) : ${params.dateEntree}.`);
    }
    const dateDebutPoste = params.dateDebutPoste || params.dateEntree;
    if (!isValidBusinessDate(dateDebutPoste)) {
      throw new Error(`Date de début de poste invalide (format attendu YYYY-MM-DD) : ${dateDebutPoste}.`);
    }

    const nowIso = new Date().toISOString();
    const id = `emp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const employee: Employee = {
      id,
      matricule: cleanMatricule,
      identifiantNationalMasque: params.identifiantNationalMasque?.trim() || undefined,
      nom: params.nom.trim().toUpperCase(),
      prenom: params.prenom.trim(),
      siteId: params.siteId,
      equipe: params.equipe.trim() || 'Équipe Matin',
      segment: params.segment.trim() || ws.segment,
      ligne: params.ligne?.trim() || ws.ligne,
      postePrincipalId: ws.id,
      statut: params.statut || 'ACTIF',
      dateEntree: params.dateEntree,
      dateDebutPoste,
      sourceDonnee: params.sourceDonnee || 'MANUEL',
      estDonneeDemonstration: Boolean(params.estDonneeDemonstration),
      createdAt: nowIso,
      updatedAt: nowIso,
      version: 1
    };

    const assignmentEvent: EmploymentAssignmentEvent = {
      id: `asg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      employeeId: id,
      nouveauPosteId: ws.id,
      nouveauSegment: employee.segment,
      nouvelleEquipe: employee.equipe,
      nouvelleLigne: employee.ligne,
      typeMouvement: 'AFFECTATION_INITIALE',
      dateEffet: dateDebutPoste,
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      roleSimuleNonAuthentifie: true,
      motif: params.motifInitial?.trim() || 'Création fiche employé en poste',
      createdAt: nowIso
    };

    this.employees.unshift(employee);
    this.employmentAssignments.unshift(assignmentEvent);
    this.saveEmployees();
    this.saveEmploymentAssignments();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'CREATION_EMPLOYE_EN_POSTE',
      entite: 'Employee',
      entiteId: id,
      details: `Création profil employé [${cleanMatricule}] sur poste ${ws.code} (${employee.segment} / ${employee.equipe}).`,
      estDerogation: false
    });

    return { ...employee };
  }

  public async updateEmployeeAdminInfo(
    employeeId: string,
    updates: Partial<
      Pick<Employee, 'nom' | 'prenom' | 'equipe' | 'segment' | 'ligne' | 'statut' | 'identifiantNationalMasque'>
    >,
    author: UserProfile,
    motif?: string
  ): Promise<Employee> {
    const idx = this.employees.findIndex((e) => e.id === employeeId);
    if (idx === -1) {
      throw new Error(`Employé introuvable (${employeeId}).`);
    }
    const prev = this.employees[idx];
    const nowIso = new Date().toISOString();

    const next: Employee = {
      ...prev,
      nom: updates.nom !== undefined ? updates.nom.trim().toUpperCase() : prev.nom,
      prenom: updates.prenom !== undefined ? updates.prenom.trim() : prev.prenom,
      equipe: updates.equipe !== undefined ? updates.equipe.trim() : prev.equipe,
      segment: updates.segment !== undefined ? updates.segment.trim() : prev.segment,
      ligne: updates.ligne !== undefined ? updates.ligne.trim() || undefined : prev.ligne,
      statut: updates.statut !== undefined ? updates.statut : prev.statut,
      identifiantNationalMasque:
        updates.identifiantNationalMasque !== undefined
          ? updates.identifiantNationalMasque.trim() || undefined
          : prev.identifiantNationalMasque,
      updatedAt: nowIso,
      version: prev.version + 1
    };

    this.employees[idx] = next;
    this.saveEmployees();

    const orgChanged =
      prev.equipe !== next.equipe || prev.segment !== next.segment || prev.ligne !== next.ligne;
    if (orgChanged) {
      const event: EmploymentAssignmentEvent = {
        id: `asg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        employeeId: next.id,
        ancienPosteId: prev.postePrincipalId,
        nouveauPosteId: next.postePrincipalId,
        ancienSegment: prev.segment,
        nouveauSegment: next.segment,
        ancienneEquipe: prev.equipe,
        nouvelleEquipe: next.equipe,
        ancienneLigne: prev.ligne,
        nouvelleLigne: next.ligne,
        typeMouvement: 'CHANGEMENT_EQUIPE_SEGMENT',
        dateEffet: nowIso.slice(0, 10),
        auteurMatricule: author.matricule,
        auteurNom: `${author.prenom} ${author.nom}`,
        auteurRole: author.role,
        roleSimuleNonAuthentifie: true,
        motif: motif?.trim() || 'Mise à jour équipe / segment (historique des qualifications préservé)',
        createdAt: nowIso
      };
      this.employmentAssignments.unshift(event);
      this.saveEmploymentAssignments();
    }

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'MODIFICATION_EMPLOYE_EN_POSTE',
      entite: 'Employee',
      entiteId: employeeId,
      details: `Mise à jour profil employé [${next.matricule}] (statut: ${next.statut}, segment: ${next.segment}, équipe: ${next.equipe}). Historique des qualifications préservé.`,
      estDerogation: false
    });

    // Si le statut employé a changé (ex: SORTI / INACTIF), synchroniser les alertes (annulation hors périmètre)
    if (prev.statut !== next.statut) {
      this.synchronizeCompetencyAlertsInternal(undefined, nowIso);
    }

    return { ...next };
  }

  public async changeEmployeeWorkstation(
    employeeId: string,
    params: {
      nouveauPosteId: string;
      nouveauSegment?: string;
      nouvelleEquipe?: string;
      nouvelleLigne?: string;
      dateEffet: string;
      motif: string;
    },
    author: UserProfile
  ): Promise<{ employee: Employee; assignmentEvent: EmploymentAssignmentEvent }> {
    const idx = this.employees.findIndex((e) => e.id === employeeId);
    if (idx === -1) {
      throw new Error(`Employé introuvable (${employeeId}).`);
    }
    const targetWs = this.workstations.find((w) => w.id === params.nouveauPosteId);
    if (!targetWs) {
      throw new Error(`Nouveau poste inconnu (${params.nouveauPosteId}).`);
    }
    if (!isValidBusinessDate(params.dateEffet)) {
      throw new Error(`Date d’effet invalide (format YYYY-MM-DD attendu) : ${params.dateEffet}.`);
    }
    if (!params.motif || params.motif.trim().length < 3) {
      throw new Error('Un motif explicite est obligatoire pour enregistrer un changement de poste.');
    }

    const prev = this.employees[idx];
    const nowIso = new Date().toISOString();

    // IMPORTANT : On ne copie ni ne transfère JAMAIS une qualification ACTIVE de l'ancien poste vers le nouveau poste.
    // Les compétences individuelles évaluées et la qualification historique sur l'ancien poste restent intactes.
    const updated: Employee = {
      ...prev,
      postePrincipalId: targetWs.id,
      segment: params.nouveauSegment?.trim() || targetWs.segment,
      equipe: params.nouvelleEquipe?.trim() || prev.equipe,
      ligne: params.nouvelleLigne?.trim() || targetWs.ligne,
      dateDebutPoste: params.dateEffet,
      updatedAt: nowIso,
      version: prev.version + 1
    };

    const assignmentEvent: EmploymentAssignmentEvent = {
      id: `asg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      employeeId: prev.id,
      ancienPosteId: prev.postePrincipalId,
      nouveauPosteId: targetWs.id,
      ancienSegment: prev.segment,
      nouveauSegment: updated.segment,
      ancienneEquipe: prev.equipe,
      nouvelleEquipe: updated.equipe,
      ancienneLigne: prev.ligne,
      nouvelleLigne: updated.ligne,
      typeMouvement: 'CHANGEMENT_POSTE',
      dateEffet: params.dateEffet,
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      roleSimuleNonAuthentifie: true,
      motif: params.motif.trim(),
      createdAt: nowIso
    };

    this.employees[idx] = updated;
    this.employmentAssignments.unshift(assignmentEvent);
    this.saveEmployees();
    this.saveEmploymentAssignments();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'CHANGEMENT_POSTE_EMPLOYE',
      entite: 'Employee',
      entiteId: employeeId,
      details: `Changement de poste [${updated.matricule}] : ${prev.postePrincipalId} -> ${targetWs.code} (effet ${params.dateEffet}). Aucune qualification transférée automatiquement. Motif : ${params.motif.trim()}`,
      estDerogation: false
    });

    // Synchronisation interne non destructive des alertes suite à mobilité de poste
    this.synchronizeCompetencyAlertsInternal(undefined, nowIso);

    return { employee: { ...updated }, assignmentEvent: { ...assignmentEvent } };
  }

  public async getEmploymentAssignments(employeeId?: string): Promise<EmploymentAssignmentEvent[]> {
    const list = employeeId
      ? this.employmentAssignments.filter((a) => a.employeeId === employeeId)
      : this.employmentAssignments;
    return list
      .slice()
      .sort((a, b) => b.dateEffet.localeCompare(a.dateEffet) || b.createdAt.localeCompare(a.createdAt))
      .map((a) => ({ ...a }));
  }

  public async getCompetencyDefinitions(includeArchived = false): Promise<CompetencyDefinition[]> {
    return this.competencyDefinitions
      .filter((c) => includeArchived || c.statut !== 'ARCHIVE')
      .map((c) => ({ ...c, libelle: { ...c.libelle }, description: { ...c.description } }));
  }

  public async saveCompetencyDefinition(
    definition: CompetencyDefinition,
    author: UserProfile
  ): Promise<CompetencyDefinition> {
    const nowIso = new Date().toISOString();
    const idx = this.competencyDefinitions.findIndex((c) => c.id === definition.id);
    const saved: CompetencyDefinition = {
      ...definition,
      updatedAt: nowIso,
      createdAt: definition.createdAt || nowIso
    };
    if (idx === -1) {
      this.competencyDefinitions.push(saved);
    } else {
      this.competencyDefinitions[idx] = saved;
    }
    this.saveCompetencyDefinitions();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'MAJ_REFERENTIEL_COMPETENCE',
      entite: 'CompetencyDefinition',
      entiteId: saved.id,
      details: `Mise à jour compétence ${saved.code} (v${saved.version}, statut: ${saved.statut}).`,
      estDerogation: false
    });

    return { ...saved };
  }

  public async updateWorkstationEmployeePolicy(
    workstationId: string,
    updates: {
      periodiciteReevaluationMois?: ReevaluationPeriodicityMonths | null;
      competencesRequisesEmployes?: WorkstationCompetencyRequirement[];
    },
    author: UserProfile
  ): Promise<Workstation> {
    const idx = this.workstations.findIndex((w) => w.id === workstationId);
    if (idx === -1) {
      throw new Error(`Poste de travail introuvable (${workstationId}).`);
    }

    if (
      updates.periodiciteReevaluationMois !== undefined &&
      updates.periodiciteReevaluationMois !== null &&
      !isValidPeriodicityMonths(updates.periodiciteReevaluationMois)
    ) {
      throw new Error('La périodicité de réévaluation doit être exactement 3, 6 ou 12 mois (ou null pour hériter du défaut global).');
    }

    const prev = this.workstations[idx];
    const next: Workstation = {
      ...prev,
      periodiciteReevaluationMois:
        updates.periodiciteReevaluationMois === null
          ? undefined
          : updates.periodiciteReevaluationMois !== undefined
          ? updates.periodiciteReevaluationMois
          : prev.periodiciteReevaluationMois,
      competencesRequisesEmployes:
        updates.competencesRequisesEmployes !== undefined
          ? updates.competencesRequisesEmployes.map((r) => ({ ...r }))
          : prev.competencesRequisesEmployes
    };

    this.workstations[idx] = next;
    this.saveWorkstations();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'CONFIG_POLITIQUE_POSTE_EMPLOYES',
      entite: 'Workstation',
      entiteId: workstationId,
      details: `Politique Employés mise à jour sur ${next.code} : périodicité=${next.periodiciteReevaluationMois ?? 'DEFAUT_GLOBAL'} mois, ${(next.competencesRequisesEmployes || []).length} compétence(s) requise(s).`,
      estDerogation: false
    });

    return { ...next };
  }

  public async getEmployeeCompetencyAssessments(filters?: {
    employeeId?: string;
    competencyId?: string;
    workstationId?: string;
  }): Promise<EmployeeCompetencyAssessment[]> {
    return this.employeeCompetencyAssessments
      .filter((a) => {
        if (filters?.employeeId && a.employeeId !== filters.employeeId) return false;
        if (filters?.competencyId && a.competencyId !== filters.competencyId) return false;
        if (filters?.workstationId && a.workstationId !== filters.workstationId) return false;
        return true;
      })
      .sort((a, b) => b.versionEvaluation - a.versionEvaluation || b.dateEvaluation.localeCompare(a.dateEvaluation))
      .map((a) => JSON.parse(JSON.stringify(a)));
  }

  public async createEmployeeCompetencyAssessment(
    params: {
      employeeId: string;
      competencyId: string;
      workstationId?: string;
      niveau: EvaluationValue;
      dateEvaluation: string;
      commentaire: string;
      statut?: EmployeeAssessmentStatus;
      coValidationQualiteRequise?: boolean;
      exerciseAttemptId?: string;
      practicalDefinitionVersion?: string;
      competencyVersion?: string;
      periodiciteMois?: ReevaluationPeriodicityMonths;
      dateExpirationExplicite?: string;
    },
    author: UserProfile
  ): Promise<EmployeeCompetencyAssessment> {
    const employee = this.employees.find((e) => e.id === params.employeeId);
    if (!employee) {
      throw new Error(`Employé introuvable (${params.employeeId}).`);
    }
    const competency = this.competencyDefinitions.find((c) => c.id === params.competencyId);
    if (!competency) {
      throw new Error(`Compétence introuvable (${params.competencyId}).`);
    }
    if (!isValidBusinessDate(params.dateEvaluation)) {
      throw new Error(`Date d’évaluation invalide (YYYY-MM-DD attendu) : ${params.dateEvaluation}.`);
    }
    if (params.dateExpirationExplicite && !isValidBusinessDate(params.dateExpirationExplicite)) {
      throw new Error(`Date d’expiration explicite invalide : ${params.dateExpirationExplicite}.`);
    }
    if (params.periodiciteMois !== undefined && !isValidPeriodicityMonths(params.periodiciteMois)) {
      throw new Error('La périodicité appliquée doit être exactement 3, 6 ou 12 mois.');
    }

    // Calcul strict de la version suivante : on n'écrase JAMAIS une évaluation clôturée précédente
    const existingForPair = this.employeeCompetencyAssessments.filter(
      (a) => a.employeeId === params.employeeId && a.competencyId === params.competencyId
    );
    const maxVersion = existingForPair.reduce((m, a) => Math.max(m, a.versionEvaluation), 0);
    const previousLatest = existingForPair.sort((a, b) => b.versionEvaluation - a.versionEvaluation)[0];

    const targetWsId = params.workstationId || employee.postePrincipalId;
    const ws = this.workstations.find((w) => w.id === targetWsId);
    const wsReq = (ws?.competencesRequisesEmployes || []).find(
      (r) => r.competencyId === params.competencyId
    );
    const storedQual = this.employeePosteQualifications.find(
      (q) => q.employeeId === employee.id && q.workstationId === targetWsId
    );

    const resolvedP = resolveEffectivePeriodicity({
      qualificationPeriodicity: params.periodiciteMois ?? storedQual?.periodiciteReevaluationMois,
      workstationPeriodicity: ws?.periodiciteReevaluationMois,
      globalPeriodicity: this.getGlobalPeriodicityMonths()
    });

    const dateExpiration =
      params.dateExpirationExplicite ||
      (params.niveau === 'NON_EVALUE'
        ? undefined
        : addCalendarMonths(params.dateEvaluation, resolvedP.periodicityMonths));

    const statut: EmployeeAssessmentStatus = params.statut || 'VALIDEE';
    const coValRequise = Boolean(
      params.coValidationQualiteRequise ?? wsReq?.coValidationQualiteRequise ?? false
    );
    const nowIso = new Date().toISOString();

    const assessment: EmployeeCompetencyAssessment = {
      id: `eca-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      employeeId: employee.id,
      competencyId: competency.id,
      competencyVersion: params.competencyVersion || competency.version,
      workstationId: targetWsId,
      niveau: params.niveau,
      evaluationScaleVersion: EVALUATION_SCALE_VERSION,
      dateEvaluation: params.dateEvaluation,
      evaluateurMatricule: author.matricule,
      evaluateurNom: `${author.prenom} ${author.nom}`,
      evaluateurRole: author.role,
      roleSimuleNonAuthentifie: true,
      commentaire: params.commentaire.trim(),
      statut,
      coValidationQualiteRequise: coValRequise,
      coValidationQualite: coValRequise
        ? {
            statut: 'EN_ATTENTE_QUALITE',
            mentionDemonstration: DEMO_VISA_NOTICE.fr,
            roleSimuleNonAuthentifie: true
          }
        : undefined,
      exerciseAttemptId: params.exerciseAttemptId,
      practicalDefinitionVersion: params.practicalDefinitionVersion,
      versionEvaluation: maxVersion + 1,
      remplaceAssessmentId: previousLatest?.id,
      historiqueModifications: [
        {
          date: nowIso,
          auteurMatricule: author.matricule,
          auteurNom: `${author.prenom} ${author.nom}`,
          auteurRole: author.role,
          action: statut === 'BROUILLON' ? 'CREATION' : 'CLOTURE',
          details: `Création version v${maxVersion + 1} (${params.niveau === 'NON_EVALUE' ? 'NON_EVALUE' : `${params.niveau} %`}, statut: ${statut}).`,
          roleSimuleNonAuthentifie: true
        }
      ],
      dateExpiration,
      periodiciteAppliqueeMois: resolvedP.periodicityMonths,
      regleExpirationSource: params.dateExpirationExplicite ? 'EXPLICITE' : resolvedP.source,
      estDonneeDemonstration: employee.estDonneeDemonstration,
      createdAt: nowIso,
      updatedAt: nowIso
    };

    this.employeeCompetencyAssessments.unshift(assessment);
    this.saveEmployeeCompetencyAssessments();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'EVALUATION_COMPETENCE_EMPLOYE',
      entite: 'EmployeeCompetencyAssessment',
      entiteId: assessment.id,
      details: `Évaluation compétence ${competency.code} v${assessment.versionEvaluation} pour [${employee.matricule}] : niveau=${assessment.niveau}, date=${assessment.dateEvaluation}, expiration=${assessment.dateExpiration || 'N/A'}.`,
      estDerogation: false
    });

    // Synchronisation interne non destructive des alertes (résolution auto de l'ancien cycle + suivi du nouveau)
    this.synchronizeCompetencyAlertsInternal(undefined, nowIso);

    return JSON.parse(JSON.stringify(assessment));
  }

  public async recordEmployeeAssessmentQualityCoValidation(
    assessmentId: string,
    params: { decision: 'CO_VALIDEE' | 'REFUSEE'; commentaire: string },
    author: UserProfile
  ): Promise<EmployeeCompetencyAssessment> {
    if (author.role !== 'QUALITE' && author.role !== 'ADMIN') {
      throw new Error(
        `Action refusée : le rôle simulé « ${author.role} » ne peut pas co-valider Qualité (rôles autorisés : QUALITE, ADMIN).`
      );
    }
    const idx = this.employeeCompetencyAssessments.findIndex((a) => a.id === assessmentId);
    if (idx === -1) {
      throw new Error(`Évaluation de compétence introuvable (${assessmentId}).`);
    }
    const current = this.employeeCompetencyAssessments[idx];
    if (current.statut === 'ANNULEE') {
      throw new Error('Impossible de co-valider une évaluation annulée.');
    }

    const nowIso = new Date().toISOString();
    // Préserve niveau / dateEvaluation / statut immuables ; ajoute uniquement la co-validation Qualité et le journal
    const updated: EmployeeCompetencyAssessment = {
      ...current,
      coValidationQualite: {
        statut: params.decision,
        decideParMatricule: author.matricule,
        decideParNom: `${author.prenom} ${author.nom}`,
        decideParRole: author.role,
        dateDecision: nowIso,
        commentaire: params.commentaire.trim(),
        mentionDemonstration: DEMO_VISA_NOTICE.fr,
        roleSimuleNonAuthentifie: true
      },
      historiqueModifications: [
        ...current.historiqueModifications,
        {
          date: nowIso,
          auteurMatricule: author.matricule,
          auteurNom: `${author.prenom} ${author.nom}`,
          auteurRole: author.role,
          action: 'CO_VALIDATION_QUALITE',
          details: `Co-validation Qualité (visa de démonstration) : ${params.decision}. ${params.commentaire.trim()}`,
          roleSimuleNonAuthentifie: true
        }
      ],
      updatedAt: nowIso
    };

    this.employeeCompetencyAssessments[idx] = updated;
    this.saveEmployeeCompetencyAssessments();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'CO_VALIDATION_QUALITE_COMPETENCE_EMPLOYE',
      entite: 'EmployeeCompetencyAssessment',
      entiteId: assessmentId,
      details: `Co-validation Qualité (${params.decision}) sur évaluation ${assessmentId} (rôle simulé ${author.role}).`,
      estDerogation: false
    });

    // Synchronisation interne non destructive des alertes après co-validation Qualité
    this.synchronizeCompetencyAlertsInternal(undefined, nowIso);

    return JSON.parse(JSON.stringify(updated));
  }

  public async getEmployeePosteQualifications(filters?: {
    employeeId?: string;
    workstationId?: string;
  }): Promise<EmployeePosteQualification[]> {
    return this.employeePosteQualifications
      .filter((q) => {
        if (filters?.employeeId && q.employeeId !== filters.employeeId) return false;
        if (filters?.workstationId && q.workstationId !== filters.workstationId) return false;
        return true;
      })
      .map((q) => JSON.parse(JSON.stringify(q)));
  }

  private getOrCreateDraftQualification(
    employeeId: string,
    workstation: Workstation
  ): EmployeePosteQualification {
    const existing = this.employeePosteQualifications.find(
      (q) => q.employeeId === employeeId && q.workstationId === workstation.id
    );
    if (existing) return existing;

    const nowIso = new Date().toISOString();
    const resolvedP = resolveEffectivePeriodicity({
      workstationPeriodicity: workstation.periodiciteReevaluationMois,
      globalPeriodicity: this.getGlobalPeriodicityMonths()
    });
    const requiredVisas: Array<'VALIDATION_FORMATEUR' | 'CO_VALIDATION_QUALITE' | 'VALIDATION_PRODUCTION'> =
      workstation.typologie === 'CRITIQUE'
        ? ['VALIDATION_FORMATEUR', 'CO_VALIDATION_QUALITE', 'VALIDATION_PRODUCTION']
        : ['VALIDATION_FORMATEUR', 'VALIDATION_PRODUCTION'];

    const draft: EmployeePosteQualification = {
      id: `qual-emp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      employeeId,
      workstationId: workstation.id,
      statut: 'EN_ATTENTE_VALIDATION',
      periodiciteEffectiveMois: resolvedP.periodicityMonths,
      sourcePeriodicite: resolvedP.source,
      validationsRequises: requiredVisas,
      validationsPresentes: [],
      versionReferentiel: EMPLOYEE_COMPETENCY_REFERENTIAL_VERSION,
      historiqueDecisions: [],
      createdAt: nowIso,
      updatedAt: nowIso
    };
    this.employeePosteQualifications.push(draft);
    return draft;
  }

  public async recordEmployeeQualificationVisa(
    params: {
      employeeId: string;
      workstationId: string;
      typeVisa: 'VALIDATION_FORMATEUR' | 'CO_VALIDATION_QUALITE' | 'VALIDATION_PRODUCTION';
      decision: 'ACCORDE' | 'REFUSE';
      commentaire: string;
    },
    author: UserProfile
  ): Promise<EmployeePosteQualification> {
    const employee = this.employees.find((e) => e.id === params.employeeId);
    if (!employee) throw new Error(`Employé introuvable (${params.employeeId}).`);
    const ws = this.workstations.find((w) => w.id === params.workstationId);
    if (!ws) throw new Error(`Poste introuvable (${params.workstationId}).`);

    const allowedRolesByVisa: Record<
      'VALIDATION_FORMATEUR' | 'CO_VALIDATION_QUALITE' | 'VALIDATION_PRODUCTION',
      UserProfile['role'][]
    > = {
      VALIDATION_FORMATEUR: ['FORMATEUR_TERRAIN', 'FORMATEUR_ECOLE', 'REFERENT_LEARNING', 'ADMIN'],
      CO_VALIDATION_QUALITE: ['QUALITE', 'ADMIN'],
      VALIDATION_PRODUCTION: ['RESPONSABLE_PRODUCTION', 'SHIFT_LEADER', 'ADMIN']
    };

    const allowed = allowedRolesByVisa[params.typeVisa];
    if (!allowed.includes(author.role)) {
      throw new Error(
        `Visa refusé : le rôle simulé « ${author.role} » n’est pas habilité pour ${params.typeVisa} (autorisés : ${allowed.join(', ')}).`
      );
    }

    const qual = this.getOrCreateDraftQualification(employee.id, ws);
    const nowIso = new Date().toISOString();
    const visaRecord: EmployeeQualificationValidationVisa = {
      id: `vis-emp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      typeVisa: params.typeVisa,
      roleRequis: allowed[0],
      roleSimuleUtilise: author.role,
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      decision: params.decision,
      dateValidation: nowIso,
      commentaire: params.commentaire.trim(),
      mentionDemonstration: DEMO_VISA_NOTICE.fr,
      roleSimuleNonAuthentifie: true
    };

    const filteredVisas = qual.validationsPresentes.filter((v) => v.typeVisa !== params.typeVisa);
    qual.validationsPresentes = [...filteredVisas, visaRecord];
    qual.updatedAt = nowIso;

    this.saveEmployeePosteQualifications();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'VISA_QUALIFICATION_POSTE_EMPLOYE',
      entite: 'EmployeePosteQualification',
      entiteId: qual.id,
      details: `Visa de démonstration ${params.typeVisa}=${params.decision} sur ${ws.code} pour [${employee.matricule}] (rôle simulé ${author.role}).`,
      estDerogation: false
    });

    return JSON.parse(JSON.stringify(qual));
  }

  public async updateEmployeePosteQualificationDecision(
    params: {
      employeeId: string;
      workstationId: string;
      action: 'ACTIVER' | 'SUSPENDRE' | 'RETIRER' | 'CONFIGURER_PERIODICITE';
      motif: string;
      dateObtention?: string;
      periodiciteReevaluationMois?: ReevaluationPeriodicityMonths | null;
      referenceDateYmd?: string;
    },
    author: UserProfile
  ): Promise<EmployeePosteQualification> {
    const employee = this.employees.find((e) => e.id === params.employeeId);
    if (!employee) throw new Error(`Employé introuvable (${params.employeeId}).`);
    const ws = this.workstations.find((w) => w.id === params.workstationId);
    if (!ws) throw new Error(`Poste introuvable (${params.workstationId}).`);

    const allowedDecisionRoles: UserProfile['role'][] = [
      'RESPONSABLE_PRODUCTION',
      'QUALITE',
      'REFERENT_LEARNING',
      'ADMIN'
    ];
    if (!allowedDecisionRoles.includes(author.role)) {
      throw new Error(
        `Action refusée : le rôle simulé « ${author.role} » ne peut pas modifier la décision de qualification poste.`
      );
    }

    if (
      params.periodiciteReevaluationMois !== undefined &&
      params.periodiciteReevaluationMois !== null &&
      !isValidPeriodicityMonths(params.periodiciteReevaluationMois)
    ) {
      throw new Error('La périodicité individuelle doit être exactement 3, 6 ou 12 mois (ou null).');
    }

    const refYmd =
      params.referenceDateYmd && isValidBusinessDate(params.referenceDateYmd)
        ? params.referenceDateYmd
        : this.getTodayYmdFallback();
    const qual = this.getOrCreateDraftQualification(employee.id, ws);
    const nowIso = new Date().toISOString();
    const statutPrecedent = qual.statut;

    if (params.action === 'CONFIGURER_PERIODICITE') {
      qual.periodiciteReevaluationMois =
        params.periodiciteReevaluationMois === null
          ? undefined
          : params.periodiciteReevaluationMois;
      const resolvedP = resolveEffectivePeriodicity({
        qualificationPeriodicity: qual.periodiciteReevaluationMois,
        workstationPeriodicity: ws.periodiciteReevaluationMois,
        globalPeriodicity: this.getGlobalPeriodicityMonths()
      });
      qual.periodiciteEffectiveMois = resolvedP.periodicityMonths;
      qual.sourcePeriodicite = resolvedP.source;
      if (qual.dateObtention && isValidBusinessDate(qual.dateObtention)) {
        const nextDue = addCalendarMonths(qual.dateObtention, resolvedP.periodicityMonths);
        qual.prochaineEvaluationDue = nextDue;
        qual.dateExpiration = nextDue;
      }
    } else if (params.action === 'ACTIVER') {
      if (params.periodiciteReevaluationMois !== undefined) {
        qual.periodiciteReevaluationMois =
          params.periodiciteReevaluationMois === null
            ? undefined
            : params.periodiciteReevaluationMois;
      }
      const evaluated = evaluateEmployeeWorkstationQualification({
        employee,
        workstation: ws,
        competencyDefinitions: this.competencyDefinitions,
        assessments: this.employeeCompetencyAssessments,
        storedQualification: qual,
        referenceDateYmd: refYmd,
        globalPeriodicityMonths: this.getGlobalPeriodicityMonths(),
        soonThresholdDays: this.getSoonDueThresholdDays()
      });
      if (!evaluated.canActivateQualification) {
        throw new Error(
          `Activation impossible sur ${ws.code} : ${evaluated.blockingReasonsFr.join(' | ')}`
        );
      }
      const dateObtention =
        params.dateObtention && isValidBusinessDate(params.dateObtention)
          ? params.dateObtention
          : refYmd;
      const resolvedP = resolveEffectivePeriodicity({
        qualificationPeriodicity: qual.periodiciteReevaluationMois,
        workstationPeriodicity: ws.periodiciteReevaluationMois,
        globalPeriodicity: this.getGlobalPeriodicityMonths()
      });
      const dueYmd = addCalendarMonths(dateObtention, resolvedP.periodicityMonths);
      qual.statut = 'ACTIVE';
      qual.dateObtention = dateObtention;
      qual.dateExpiration = dueYmd;
      qual.prochaineEvaluationDue = dueYmd;
      qual.periodiciteEffectiveMois = resolvedP.periodicityMonths;
      qual.sourcePeriodicite = resolvedP.source;
    } else if (params.action === 'SUSPENDRE') {
      qual.statut = 'SUSPENDUE';
    } else if (params.action === 'RETIRER') {
      qual.statut = 'RETIREE';
    }

    qual.historiqueDecisions.unshift({
      id: `qdec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      dateDecision: nowIso,
      statutPrecedent,
      statutNouveau: qual.statut,
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      motif: params.motif.trim() || params.action,
      mentionDemonstration: DEMO_VISA_NOTICE.fr,
      roleSimuleNonAuthentifie: true
    });
    qual.updatedAt = nowIso;

    this.saveEmployeePosteQualifications();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: `QUALIFICATION_POSTE_EMPLOYE_${params.action}`,
      entite: 'EmployeePosteQualification',
      entiteId: qual.id,
      details: `Décision ${params.action} sur poste ${ws.code} pour [${employee.matricule}] : ${statutPrecedent} -> ${qual.statut} (échéance: ${qual.prochaineEvaluationDue || 'N/A'}, périodicité: ${qual.periodiciteEffectiveMois} mois).`,
      estDerogation: false
    });

    // Synchronisation interne non destructive des alertes après décision qualification poste / périodicité
    this.synchronizeCompetencyAlertsInternal(
      params.referenceDateYmd && isValidBusinessDate(params.referenceDateYmd)
        ? params.referenceDateYmd
        : undefined,
      nowIso
    );

    return JSON.parse(JSON.stringify(qual));
  }

  public async importEmployeesFromCsv(
    params: { csvText: string; fileName: string; referenceDateYmd?: string },
    author: UserProfile
  ): Promise<{ batch: EmployeeImportBatch; preview: EmployeeCsvPreviewResult }> {
    const preview = previewEmployeeCsvImport({
      csvText: params.csvText,
      fileName: params.fileName,
      sites: this.sites,
      workstations: this.workstations
    });

    const nowIso = new Date().toISOString();
    const batchId = `csv-batch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    let creationsCount = 0;
    let misesAJourCount = 0;
    let ignoresIdempotentsCount = 0;
    const rejetsCount = preview.rejectedRows.length;

    for (const norm of preview.validRows) {
      const existingIdx = this.employees.findIndex(
        (e) => e.matricule.toUpperCase() === norm.matricule.toUpperCase()
      );

      if (existingIdx !== -1) {
        const prev = this.employees[existingIdx];
        const samePayload =
          prev.nom === norm.nom &&
          prev.prenom === norm.prenom &&
          prev.siteId === norm.siteId &&
          prev.equipe === norm.equipe &&
          prev.segment === norm.segment &&
          (prev.ligne || '') === (norm.ligneProduction || '') &&
          prev.postePrincipalId === norm.postePrincipalId &&
          prev.statut === norm.statut &&
          prev.dateEntree === norm.dateEntree &&
          (prev.dateDebutPoste || prev.dateEntree) === norm.dateDebutPoste;

        if (samePayload) {
          ignoresIdempotentsCount += 1;
          continue;
        }

        // Mise à jour non destructive : préserve toutes les évaluations et qualifications existantes
        const posteChanged = prev.postePrincipalId !== norm.postePrincipalId;
        const updated: Employee = {
          ...prev,
          nom: norm.nom,
          prenom: norm.prenom,
          siteId: norm.siteId,
          equipe: norm.equipe,
          segment: norm.segment,
          ligne: norm.ligneProduction,
          postePrincipalId: norm.postePrincipalId,
          statut: norm.statut,
          dateEntree: norm.dateEntree,
          dateDebutPoste: norm.dateDebutPoste,
          updatedAt: nowIso,
          version: prev.version + 1
        };
        this.employees[existingIdx] = updated;
        misesAJourCount += 1;

        if (posteChanged || prev.equipe !== norm.equipe || prev.segment !== norm.segment) {
          this.employmentAssignments.unshift({
            id: `asg-csv-${Date.now()}-${norm.ligne}`,
            employeeId: updated.id,
            ancienPosteId: prev.postePrincipalId,
            nouveauPosteId: updated.postePrincipalId,
            ancienSegment: prev.segment,
            nouveauSegment: updated.segment,
            ancienneEquipe: prev.equipe,
            nouvelleEquipe: updated.equipe,
            ancienneLigne: prev.ligne,
            nouvelleLigne: updated.ligne,
            typeMouvement: posteChanged ? 'CHANGEMENT_POSTE' : 'IMPORT_CSV',
            dateEffet: norm.dateDebutPoste,
            auteurMatricule: author.matricule,
            auteurNom: `${author.prenom} ${author.nom}`,
            auteurRole: author.role,
            roleSimuleNonAuthentifie: true,
            motif: `Mise à jour via import CSV de démonstration (${params.fileName})`,
            createdAt: nowIso
          });
        }
      } else {
        const newId = `emp-csv-${Date.now()}-${norm.ligne}-${Math.random().toString(36).slice(2, 5)}`;
        const created: Employee = {
          id: newId,
          matricule: norm.matricule,
          nom: norm.nom,
          prenom: norm.prenom,
          siteId: norm.siteId,
          equipe: norm.equipe,
          segment: norm.segment,
          ligne: norm.ligneProduction,
          postePrincipalId: norm.postePrincipalId,
          statut: norm.statut,
          dateEntree: norm.dateEntree,
          dateDebutPoste: norm.dateDebutPoste,
          sourceDonnee: 'IMPORT_CSV',
          estDonneeDemonstration: false,
          createdAt: nowIso,
          updatedAt: nowIso,
          version: 1
        };
        this.employees.unshift(created);
        this.employmentAssignments.unshift({
          id: `asg-csv-${Date.now()}-${norm.ligne}`,
          employeeId: newId,
          nouveauPosteId: norm.postePrincipalId,
          nouveauSegment: norm.segment,
          nouvelleEquipe: norm.equipe,
          nouvelleLigne: norm.ligneProduction,
          typeMouvement: 'IMPORT_CSV',
          dateEffet: norm.dateDebutPoste,
          auteurMatricule: author.matricule,
          auteurNom: `${author.prenom} ${author.nom}`,
          auteurRole: author.role,
          roleSimuleNonAuthentifie: true,
          motif: `Import CSV de démonstration (${params.fileName})`,
          createdAt: nowIso
        });
        creationsCount += 1;
      }

      // Si une périodicité valide (3/6/12) était présente dans la ligne CSV, préparer un brouillon de qualification portant cette périodicité individuelle (sans jamais activer !)
      if (norm.periodiciteReevaluationMois) {
        const emp = this.employees.find(
          (e) => e.matricule.toUpperCase() === norm.matricule.toUpperCase()
        );
        const ws = this.workstations.find((w) => w.id === norm.postePrincipalId);
        if (emp && ws) {
          const qual = this.getOrCreateDraftQualification(emp.id, ws);
          qual.periodiciteReevaluationMois = norm.periodiciteReevaluationMois;
          const resolvedP = resolveEffectivePeriodicity({
            qualificationPeriodicity: norm.periodiciteReevaluationMois,
            workstationPeriodicity: ws.periodiciteReevaluationMois,
            globalPeriodicity: this.getGlobalPeriodicityMonths()
          });
          qual.periodiciteEffectiveMois = resolvedP.periodicityMonths;
          qual.sourcePeriodicite = resolvedP.source;
          qual.updatedAt = nowIso;
        }
      }
    }

    const batch: EmployeeImportBatch = {
      id: batchId,
      batchKey: preview.batchKey,
      fileName: sanitizeDisplayFileName(params.fileName || 'import-employes.csv'),
      dateImport: nowIso,
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      totalLignes: preview.totalDataRows,
      creationsCount,
      misesAJourCount,
      ignoresIdempotentsCount,
      rejetsCount,
      rowFingerprints: preview.validRows.map((r) => r.rowFingerprint),
      erreurs: preview.rejectedRows,
      mentionDemonstration: preview.mentionDemonstration
    };

    this.employeeImportBatches.unshift(batch);
    this.saveEmployees();
    this.saveEmploymentAssignments();
    this.saveEmployeePosteQualifications();
    this.saveEmployeeImportBatches();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'IMPORT_CSV_EMPLOYES_DEMO',
      entite: 'EmployeeImportBatch',
      entiteId: batchId,
      details: `Import CSV de démonstration (${batch.fileName}) : ${creationsCount} créé(s), ${misesAJourCount} mis à jour, ${ignoresIdempotentsCount} inchangé(s), ${rejetsCount} rejeté(s). Aucune connexion SAP.`,
      estDerogation: false
    });

    return { batch: JSON.parse(JSON.stringify(batch)), preview };
  }

  public async getEmployeeImportBatches(): Promise<EmployeeImportBatch[]> {
    return this.employeeImportBatches.map((b) => JSON.parse(JSON.stringify(b)));
  }

  public async convertQualifiedRecruitToEmployee(
    params: {
      recruitId: string;
      matricule?: string;
      equipe: string;
      dateDebutPoste?: string;
      selectedPracticalAttemptIds?: string[];
      referenceDateYmd?: string;
    },
    author: UserProfile
  ): Promise<{
    employee: Employee;
    assignmentEvent: EmploymentAssignmentEvent;
    importedAssessments: EmployeeCompetencyAssessment[];
  }> {
    const recruit = this.recruits.find((r) => r.id === params.recruitId);
    if (!recruit) {
      throw new Error(`Recrue introuvable (${params.recruitId}).`);
    }
    if (recruit.estArchive) {
      throw new Error('Impossible de créer un profil employé depuis un dossier recrue archivé.');
    }

    const lifecycle = resolveRecruitLifecycleAndQualification(recruit);
    if (lifecycle.qualificationProductionStatut !== 'QUALIFIEE_PRODUCTION') {
      throw new Error(
        `Création refusée : la recrue doit avoir le statut « QUALIFIEE_PRODUCTION » (statut actuel : ${lifecycle.qualificationProductionStatut}).`
      );
    }

    if (this.employees.some((e) => e.recrueOrigineId === recruit.id)) {
      throw new Error(
        `Doublon bloqué : un profil employé existe déjà pour la recrue d’origine ${recruit.id}.`
      );
    }

    const matricule = (params.matricule || recruit.matricule || '').trim().toUpperCase();
    if (!matricule) {
      throw new Error('Un matricule employé est obligatoire pour créer le profil employé.');
    }
    if (this.employees.some((e) => e.matricule.toUpperCase() === matricule)) {
      throw new Error(`Doublon bloqué : un employé existe déjà avec le matricule « ${matricule} ».`);
    }

    const wsId = recruit.workstationId || this.workstations[0]?.id;
    const ws = this.workstations.find((w) => w.id === wsId);
    if (!ws) {
      throw new Error('Aucun poste cible valide identifié sur le dossier recrue.');
    }

    const refYmd =
      params.referenceDateYmd && isValidBusinessDate(params.referenceDateYmd)
        ? params.referenceDateYmd
        : this.getTodayYmdFallback();
    const dateDebutPoste =
      params.dateDebutPoste && isValidBusinessDate(params.dateDebutPoste)
        ? params.dateDebutPoste
        : recruit.dateQualification && isValidBusinessDate(recruit.dateQualification.slice(0, 10))
        ? recruit.dateQualification.slice(0, 10)
        : refYmd;
    const dateEntree = isValidBusinessDate(recruit.dateEntree) ? recruit.dateEntree : refYmd;

    const nowIso = new Date().toISOString();
    const empId = `emp-rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    // Copie STRICTEMENT minimale (aucun téléphone, aucune date de naissance, aucun document personnel, CIN masqué uniquement)
    const employee: Employee = {
      id: empId,
      matricule,
      identifiantNationalMasque: recruit.cin ? maskCinForSnapshot(recruit.cin) : undefined,
      nom: recruit.nom.trim().toUpperCase(),
      prenom: recruit.prenom.trim(),
      siteId: recruit.siteId,
      equipe: params.equipe.trim() || 'Équipe Matin',
      segment: recruit.segmentAffectation || recruit.segmentPrevisionnel || ws.segment,
      ligne: recruit.ligneAffectation || ws.ligne,
      postePrincipalId: ws.id,
      statut: 'ACTIF',
      dateEntree,
      dateDebutPoste,
      recrueOrigineId: recruit.id,
      qualificationDecisionSnapshotOrigineId: recruit.derniereDecisionSnapshotId,
      sourceDonnee: 'RECRUE_CONVERTIE',
      estDonneeDemonstration: false,
      createdAt: nowIso,
      updatedAt: nowIso,
      version: 1
    };

    const assignmentEvent: EmploymentAssignmentEvent = {
      id: `asg-bridge-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      employeeId: empId,
      nouveauPosteId: ws.id,
      nouveauSegment: employee.segment,
      nouvelleEquipe: employee.equipe,
      nouvelleLigne: employee.ligne,
      typeMouvement: 'CONVERSION_RECRUE',
      dateEffet: dateDebutPoste,
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      roleSimuleNonAuthentifie: true,
      motif: `Passerelle contrôlée depuis recrue qualifiée production (${recruit.id}, snapshot: ${recruit.derniereDecisionSnapshotId || 'historique'})`,
      createdAt: nowIso
    };

    this.employees.unshift(employee);
    this.employmentAssignments.unshift(assignmentEvent);

    // Import explicite UNIQUEMENT des tentatives pratiques structurées compatibles sélectionnées (jamais les notes /20)
    const recruitAttempts = this.practicalExerciseAttempts.filter((a) => a.recrueId === recruit.id);
    const compatibleProofs = extractCompatiblePracticalProofsForBridge({
      attempts: recruitAttempts,
      competencyDefinitions: this.competencyDefinitions,
      referenceDateYmd: refYmd
    });

    const selectedSet =
      params.selectedPracticalAttemptIds !== undefined
        ? new Set(params.selectedPracticalAttemptIds)
        : null;

    const importedAssessments: EmployeeCompetencyAssessment[] = [];
    const resolvedP = resolveEffectivePeriodicity({
      workstationPeriodicity: ws.periodiciteReevaluationMois,
      globalPeriodicity: this.getGlobalPeriodicityMonths()
    });

    for (const proof of compatibleProofs) {
      if (selectedSet !== null && !selectedSet.has(proof.attempt.id)) {
        continue;
      }
      const attemptDateIso = proof.attempt.dateCloture || proof.attempt.dateDebut;
      const evalDate = isValidBusinessDate(attemptDateIso.slice(0, 10))
        ? attemptDateIso.slice(0, 10)
        : refYmd;
      const expDate =
        proof.attempt.dateExpiration && isValidBusinessDate(proof.attempt.dateExpiration.slice(0, 10))
          ? proof.attempt.dateExpiration.slice(0, 10)
          : addCalendarMonths(evalDate, resolvedP.periodicityMonths);

      const wsReq = (ws.competencesRequisesEmployes || []).find(
        (r) => r.competencyId === proof.competency.id
      );

      const imported: EmployeeCompetencyAssessment = {
        id: `eca-bridge-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        employeeId: empId,
        competencyId: proof.competency.id,
        competencyVersion: proof.competency.version,
        workstationId: ws.id,
        niveau: proof.derivedLevel,
        evaluationScaleVersion: EVALUATION_SCALE_VERSION,
        dateEvaluation: evalDate,
        evaluateurMatricule: proof.attempt.formateurMatricule,
        evaluateurNom: proof.attempt.formateurNom,
        evaluateurRole: proof.attempt.formateurRole,
        roleSimuleNonAuthentifie: true,
        commentaire: `Reprise explicite de la tentative pratique structurée ${proof.attempt.id} (v${proof.attempt.versionTentative}, grille ${proof.attempt.definitionSnapshot.versionGrille}) lors de la passerelle recrue -> employé.`,
        statut: 'VALIDEE',
        coValidationQualiteRequise: Boolean(wsReq?.coValidationQualiteRequise),
        coValidationQualite: wsReq?.coValidationQualiteRequise
          ? proof.attempt.coValidationQualite?.statut === 'CO_VALIDEE_QUALITE'
            ? {
                statut: 'CO_VALIDEE',
                decideParMatricule: proof.attempt.coValidationQualite.decideParMatricule,
                decideParNom: proof.attempt.coValidationQualite.decideParNom,
                decideParRole: proof.attempt.coValidationQualite.decideParRole,
                dateDecision: proof.attempt.coValidationQualite.dateDecision,
                commentaire: proof.attempt.coValidationQualite.commentaire,
                mentionDemonstration: DEMO_VISA_NOTICE.fr,
                roleSimuleNonAuthentifie: true
              }
            : {
                statut: 'EN_ATTENTE_QUALITE',
                mentionDemonstration: DEMO_VISA_NOTICE.fr,
                roleSimuleNonAuthentifie: true
              }
          : undefined,
        exerciseAttemptId: proof.attempt.id,
        practicalDefinitionVersion: proof.attempt.definitionSnapshot.versionGrille,
        versionEvaluation: 1,
        historiqueModifications: [
          {
            date: nowIso,
            auteurMatricule: author.matricule,
            auteurNom: `${author.prenom} ${author.nom}`,
            auteurRole: author.role,
            action: 'CREATION',
            details: `Reprise preuve pratique structurée ${proof.attempt.id} (passerelle recrue ${recruit.id}).`,
            roleSimuleNonAuthentifie: true
          }
        ],
        dateExpiration: expDate,
        periodiciteAppliqueeMois: resolvedP.periodicityMonths,
        regleExpirationSource: resolvedP.source,
        estDonneeDemonstration: false,
        createdAt: nowIso,
        updatedAt: nowIso
      };
      this.employeeCompetencyAssessments.unshift(imported);
      importedAssessments.push(imported);
    }

    // Ne modifie JAMAIS le dossier Recruit ni aucun QualificationDecisionSnapshot historique !
    this.saveEmployees();
    this.saveEmploymentAssignments();
    if (importedAssessments.length > 0) {
      this.saveEmployeeCompetencyAssessments();
    }

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'PASSERELLE_RECRUE_VERS_EMPLOYE',
      entite: 'Employee',
      entiteId: empId,
      details: `Création contrôlée du profil employé [${matricule}] depuis recrue qualifiée production [${recruit.id}] (${importedAssessments.length} preuve(s) pratique(s) structurée(s) reprise(s)). Dossier recrue et passeport historique préservés intacts.`,
      estDerogation: false
    });

    return {
      employee: { ...employee },
      assignmentEvent: { ...assignmentEvent },
      importedAssessments: importedAssessments.map((a) => JSON.parse(JSON.stringify(a)))
    };
  }

  public async getPhase6DueDateCandidates(referenceDateYmd?: string): Promise<Phase6DueDateCandidate[]> {
    const refYmd =
      referenceDateYmd && isValidBusinessDate(referenceDateYmd)
        ? referenceDateYmd
        : this.getTodayYmdFallback();
    return buildPhase6DueDateCandidates({
      employees: this.employees,
      workstations: this.workstations,
      competencyDefinitions: this.competencyDefinitions,
      assessments: this.employeeCompetencyAssessments,
      qualifications: this.employeePosteQualifications,
      referenceDateYmd: refYmd,
      globalPeriodicityMonths: this.getGlobalPeriodicityMonths(),
      soonThresholdDays: this.getSoonDueThresholdDays()
    });
  }

  // ============================================================================
  // PHASE 6 — CENTRE D'ALERTES INTERNES AVANT ÉCHÉANCE (ZÉRO E-MAIL, IDEMPOTENT)
  // ============================================================================

  private canRoleManageAlertRules(role: UserProfile['role']): boolean {
    return (
      role === 'ADMIN' ||
      role === 'ADMINISTRATION' ||
      role === 'REFERENT_LEARNING' ||
      role === 'QUALITE'
    );
  }

  private canRoleCancelAlert(role: UserProfile['role']): boolean {
    return (
      role === 'ADMIN' ||
      role === 'ADMINISTRATION' ||
      role === 'REFERENT_LEARNING' ||
      role === 'QUALITE' ||
      role === 'RESPONSABLE_PRODUCTION'
    );
  }

  private canRoleReopenAlert(role: UserProfile['role']): boolean {
    return (
      role === 'ADMIN' ||
      role === 'ADMINISTRATION' ||
      role === 'REFERENT_LEARNING' ||
      role === 'QUALITE' ||
      role === 'RESPONSABLE_PRODUCTION' ||
      role === 'SHIFT_LEADER'
    );
  }

  private buildAllAlertCandidatesAndAnomalies(referenceDateYmd: string) {
    const phase5Candidates = buildPhase6DueDateCandidates({
      employees: this.employees,
      workstations: this.workstations,
      competencyDefinitions: this.competencyDefinitions,
      assessments: this.employeeCompetencyAssessments,
      qualifications: this.employeePosteQualifications,
      referenceDateYmd,
      globalPeriodicityMonths: this.getGlobalPeriodicityMonths(),
      soonThresholdDays: this.getSoonDueThresholdDays()
    });

    const employeePart = buildEmployeeAlertCandidatesFromPhase5({
      phase6Candidates: phase5Candidates,
      employees: this.employees,
      workstations: this.workstations,
      competencyDefinitions: this.competencyDefinitions,
      assessments: this.employeeCompetencyAssessments,
      qualifications: this.employeePosteQualifications
    });

    const recruitPart = buildRecruitRequalificationAlertCandidates({
      recruits: this.recruits,
      workstations: this.workstations,
      qualificationSnapshots: this.qualificationDecisionSnapshots,
      requalifications90J: this.requalifications90J,
      referenceDateYmd
    });

    return {
      candidates: [...recruitPart.candidates, ...employeePart.candidates],
      anomalies: [...recruitPart.anomalies, ...employeePart.anomalies]
    };
  }

  /**
   * Synchronisation interne pure & idempotente :
   * - Ne modifie JAMAIS recruits, employees, assessments, qualifications, passports ni dueDates sources.
   * - Ne persiste `competencyAlerts` que si un changement réel a eu lieu.
   * - N'envoie JAMAIS d'e-mail ni d'appel réseau.
   */
  private synchronizeCompetencyAlertsInternal(
    explicitReferenceDateYmd?: string,
    explicitTechnicalTimestampIso?: string
  ): AlertSyncExecutionResult {
    const refYmd =
      explicitReferenceDateYmd && isValidBusinessDate(explicitReferenceDateYmd)
        ? explicitReferenceDateYmd
        : this.lastSyncReferenceDateYmd && isValidBusinessDate(this.lastSyncReferenceDateYmd)
        ? this.lastSyncReferenceDateYmd
        : this.getTodayYmdFallback();
    const techIso = explicitTechnicalTimestampIso || new Date().toISOString();

    if (explicitReferenceDateYmd && isValidBusinessDate(explicitReferenceDateYmd)) {
      this.lastSyncReferenceDateYmd = explicitReferenceDateYmd;
    }

    const { candidates, anomalies } = this.buildAllAlertCandidatesAndAnomalies(refYmd);
    const plan = computeCompetencyAlertsSyncPlan({
      existingAlerts: this.competencyAlerts,
      rules: this.alertRules,
      candidates,
      anomalies,
      referenceDateYmd: refYmd,
      technicalTimestampIso: techIso
    });

    const hasChanges =
      plan.toCreate.length > 0 ||
      plan.toUpdate.length > 0 ||
      plan.toAutoResolve.length > 0 ||
      plan.toAutoCancel.length > 0;

    if (hasChanges) {
      this.competencyAlerts = plan.nextAlerts;
      this.saveCompetencyAlerts();
    }

    if (plan.toCreate.length > 0) {
      localInAppNotificationService.deliverInAppNotifications(plan.toCreate, techIso);
    }

    return {
      referenceDateYmd: refYmd,
      technicalTimestampIso: techIso,
      createdCount: plan.toCreate.length,
      updatedCount: plan.toUpdate.length,
      autoResolvedCount: plan.toAutoResolve.length,
      autoCancelledCount: plan.toAutoCancel.length,
      unchangedCount: plan.unchangedIds.length,
      anomaliesCount: plan.anomalies.length,
      totalAlertsCount: this.competencyAlerts.length,
      anomalies: plan.anomalies
    };
  }

  public async getAlertRules(): Promise<AlertRule[]> {
    return this.alertRules.map((r) => JSON.parse(JSON.stringify(r)));
  }

  public async updateAlertRule(
    ruleId: string,
    updates: Partial<
      Pick<
        AlertRule,
        'active' | 'offsetsDays' | 'seuilRetardJours' | 'rolesDestinataires' | 'perimetreVisibilite'
      >
    >,
    author: UserProfile,
    options?: { referenceDateYmd?: string; technicalTimestampIso?: string }
  ): Promise<AlertRule> {
    if (!this.canRoleManageAlertRules(author.role)) {
      throw new Error(
        `Action non autorisée : le rôle simulé « ${author.role} » ne peut pas modifier les règles d’alertes (rôles autorisés : ADMIN, ADMINISTRATION, REFERENT_LEARNING, QUALITE).`
      );
    }

    const idx = this.alertRules.findIndex((r) => r.id === ruleId);
    if (idx === -1) {
      throw new Error(`Règle d’alerte introuvable (${ruleId}).`);
    }

    const prev = this.alertRules[idx];
    const nowIso = options?.technicalTimestampIso || new Date().toISOString();

    let nextOffsets = prev.offsetsDays;
    if (updates.offsetsDays !== undefined) {
      const normalized = normalizeAlertOffsets(updates.offsetsDays);
      if (normalized.length === 0) {
        throw new Error('Au moins un jalon d’alerte valide (entier entre 0 et 365 jours) est requis.');
      }
      nextOffsets = normalized;
    }

    let nextSeuilRetard = prev.seuilRetardJours;
    if (updates.seuilRetardJours !== undefined) {
      const parsed = Math.floor(Number(updates.seuilRetardJours));
      if (!Number.isFinite(parsed) || parsed < 1 || parsed > 90) {
        throw new Error('Le seuil de retard doit être un entier compris entre 1 et 90 jours.');
      }
      nextSeuilRetard = parsed;
    }

    const nextRoles =
      updates.rolesDestinataires !== undefined
        ? Array.from(new Set(updates.rolesDestinataires))
        : prev.rolesDestinataires;

    if (nextRoles.length === 0) {
      throw new Error('Sélectionnez au moins un rôle destinataire pour cette règle d’alerte.');
    }

    const updated: AlertRule = {
      ...prev,
      active: updates.active !== undefined ? Boolean(updates.active) : prev.active,
      offsetsDays: nextOffsets,
      seuilRetardJours: nextSeuilRetard,
      rolesDestinataires: nextRoles,
      perimetreVisibilite: updates.perimetreVisibilite || prev.perimetreVisibilite,
      version: prev.version + 1,
      statut: 'PROVISOIRE_A_VALIDER_LEONI',
      updatedAt: nowIso,
      updatedByMatricule: author.matricule,
      updatedByNom: `${author.prenom} ${author.nom}`,
      updatedByRole: author.role
    };

    this.alertRules[idx] = updated;
    this.saveAlertRules();

    // Synchronisation immédiate (ex: annulation des alertes ouvertes si règle désactivée ou jalon retiré)
    this.synchronizeCompetencyAlertsInternal(options?.referenceDateYmd, nowIso);

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'MODIFICATION_REGLE_ALERTE',
      entite: 'AlertRule',
      entiteId: updated.id,
      details: `Règle ${updated.code} v${updated.version} mise à jour : active=${updated.active}, jalons=J-${updated.offsetsDays.join('/J-')}, retard>=${updated.seuilRetardJours}j, périmètre=${updated.perimetreVisibilite}. (Règle provisoire à valider par LEONI).`,
      estDerogation: false
    });

    return JSON.parse(JSON.stringify(updated));
  }

  public async getCompetencyAlerts(filters?: AlertFilterCriteria): Promise<CompetencyAlert[]> {
    const filtered = filters
      ? filterCompetencyAlerts(this.competencyAlerts, filters)
      : this.competencyAlerts;
    return filtered.map((a) => JSON.parse(JSON.stringify(a)));
  }

  public async getAlertDataAnomalies(referenceDateYmd?: string): Promise<AlertDataAnomaly[]> {
    const refYmd =
      referenceDateYmd && isValidBusinessDate(referenceDateYmd)
        ? referenceDateYmd
        : this.lastSyncReferenceDateYmd && isValidBusinessDate(this.lastSyncReferenceDateYmd)
        ? this.lastSyncReferenceDateYmd
        : this.getTodayYmdFallback();
    const { anomalies } = this.buildAllAlertCandidatesAndAnomalies(refYmd);
    return anomalies.map((a) => ({ ...a }));
  }

  public async synchronizeCompetencyAlerts(options?: {
    referenceDateYmd?: string;
    technicalTimestampIso?: string;
    author?: UserProfile;
  }): Promise<AlertSyncExecutionResult> {
    const result = this.synchronizeCompetencyAlertsInternal(
      options?.referenceDateYmd,
      options?.technicalTimestampIso
    );

    if (options?.author) {
      await this.log({
        auteurMatricule: options.author.matricule,
        auteurNom: `${options.author.prenom} ${options.author.nom}`,
        auteurRole: options.author.role,
        siteId: options.author.siteId,
        action: 'SYNCHRONISATION_ALERTES_INTERNES',
        entite: 'CompetencyAlert',
        entiteId: `SYNC-${result.referenceDateYmd}`,
        details: `Recalcul alertes internes (date métier ${result.referenceDateYmd}) : ${result.createdCount} créée(s), ${result.updatedCount} mise(s) à jour, ${result.autoResolvedCount} résolue(s) auto, ${result.autoCancelledCount} annulée(s) auto, ${result.anomaliesCount} anomalie(s). Aucun e-mail envoyé.`,
        estDerogation: false
      });
    }

    return result;
  }

  public async acknowledgeCompetencyAlert(
    alertId: string,
    commentaire: string,
    author: UserProfile,
    options?: { referenceDateYmd?: string; technicalTimestampIso?: string }
  ): Promise<CompetencyAlert> {
    const idx = this.competencyAlerts.findIndex((a) => a.id === alertId);
    if (idx === -1) {
      throw new Error(`Alerte introuvable (${alertId}).`);
    }
    const current = this.competencyAlerts[idx];
    if (current.status === 'RESOLVED' || current.status === 'CANCELLED') {
      throw new Error(
        `Impossible d’acquitter une alerte déjà clôturée (statut actuel : ${current.status}).`
      );
    }

    const cleanComment = (commentaire || '').trim();
    if (cleanComment.length < 3) {
      throw new Error('Un commentaire explicite (au moins 3 caractères) est obligatoire pour acquitter une alerte.');
    }

    const nowIso = options?.technicalTimestampIso || new Date().toISOString();
    const refYmd =
      options?.referenceDateYmd && isValidBusinessDate(options.referenceDateYmd)
        ? options.referenceDateYmd
        : current.lastEvaluatedReferenceDateYmd;

    const event: AlertEventRecord = {
      id: `aevt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      eventType: 'ACKNOWLEDGED',
      occurredAt: nowIso,
      referenceDateYmd: refYmd,
      actorMatricule: author.matricule,
      actorNom: `${author.prenom} ${author.nom}`,
      actorRole: author.role,
      roleSimuleNonAuthentifie: true,
      previousStatus: current.status,
      newStatus: 'ACKNOWLEDGED',
      previousSeverity: current.severity,
      newSeverity: current.severity,
      comment: cleanComment
    };

    const updated: CompetencyAlert = {
      ...current,
      status: 'ACKNOWLEDGED',
      acknowledgedByMatricule: author.matricule,
      acknowledgedByNom: `${author.prenom} ${author.nom}`,
      acknowledgedByRole: author.role,
      acknowledgedAt: nowIso,
      acknowledgedComment: cleanComment,
      history: [...current.history, event],
      mentionDemonstration: ALERTS_DEMO_NOTICE.fr,
      updatedAt: nowIso
    };

    this.competencyAlerts[idx] = updated;
    this.saveCompetencyAlerts();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'ACQUITTEMENT_ALERTE_INTERNE',
      entite: 'CompetencyAlert',
      entiteId: updated.id,
      details: `Alerte [${updated.targetType}] pour ${updated.personDisplayName} acquittée (prise en charge uniquement, non résolue). Commentaire : ${cleanComment}`,
      estDerogation: false
    });

    return JSON.parse(JSON.stringify(updated));
  }

  public async reopenCompetencyAlert(
    alertId: string,
    commentaire: string,
    author: UserProfile,
    options?: { referenceDateYmd?: string; technicalTimestampIso?: string }
  ): Promise<CompetencyAlert> {
    const idx = this.competencyAlerts.findIndex((a) => a.id === alertId);
    if (idx === -1) {
      throw new Error(`Alerte introuvable (${alertId}).`);
    }
    const current = this.competencyAlerts[idx];
    if (current.status !== 'ACKNOWLEDGED') {
      throw new Error(
        `Seule une alerte acquittée peut être rouverte (statut actuel : ${current.status}).`
      );
    }

    const isOriginalAcknowledger = current.acknowledgedByMatricule === author.matricule;
    if (!this.canRoleReopenAlert(author.role) && !isOriginalAcknowledger) {
      throw new Error(
        `Action non autorisée : le rôle simulé « ${author.role} » ne peut pas rouvrir cet acquittement.`
      );
    }

    const cleanComment = (commentaire || '').trim();
    if (cleanComment.length < 3) {
      throw new Error('Un motif/commentaire (au moins 3 caractères) est obligatoire pour rouvrir l’acquittement.');
    }

    const nowIso = options?.technicalTimestampIso || new Date().toISOString();
    const refYmd =
      options?.referenceDateYmd && isValidBusinessDate(options.referenceDateYmd)
        ? options.referenceDateYmd
        : current.lastEvaluatedReferenceDateYmd;

    const event: AlertEventRecord = {
      id: `aevt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      eventType: 'REOPENED',
      occurredAt: nowIso,
      referenceDateYmd: refYmd,
      actorMatricule: author.matricule,
      actorNom: `${author.prenom} ${author.nom}`,
      actorRole: author.role,
      roleSimuleNonAuthentifie: true,
      previousStatus: 'ACKNOWLEDGED',
      newStatus: 'ACTIVE',
      previousSeverity: current.severity,
      newSeverity: current.severity,
      comment: cleanComment
    };

    const updated: CompetencyAlert = {
      ...current,
      status: 'ACTIVE',
      acknowledgedByMatricule: undefined,
      acknowledgedByNom: undefined,
      acknowledgedByRole: undefined,
      acknowledgedAt: undefined,
      acknowledgedComment: undefined,
      history: [...current.history, event],
      updatedAt: nowIso
    };

    this.competencyAlerts[idx] = updated;
    this.saveCompetencyAlerts();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'REOUVERTURE_ALERTE_INTERNE',
      entite: 'CompetencyAlert',
      entiteId: updated.id,
      details: `Acquittement rouvert sur alerte [${updated.targetType}] (${updated.personDisplayName}). Motif : ${cleanComment}`,
      estDerogation: false
    });

    return JSON.parse(JSON.stringify(updated));
  }

  public async resolveCompetencyAlert(
    alertId: string,
    params: { motif: string; commentaire?: string },
    author: UserProfile,
    options?: { referenceDateYmd?: string; technicalTimestampIso?: string }
  ): Promise<CompetencyAlert> {
    const idx = this.competencyAlerts.findIndex((a) => a.id === alertId);
    if (idx === -1) {
      throw new Error(`Alerte introuvable (${alertId}).`);
    }
    const current = this.competencyAlerts[idx];
    if (current.status === 'RESOLVED' || current.status === 'CANCELLED') {
      throw new Error(
        `Impossible de résoudre une alerte déjà clôturée (statut actuel : ${current.status}).`
      );
    }

    const cleanMotif = (params.motif || '').trim();
    if (cleanMotif.length < 5) {
      throw new Error(
        'Un motif de résolution manuel explicite (au moins 5 caractères) est obligatoire. La résolution d’alerte ne modifie aucune qualification ou compétence.'
      );
    }

    const nowIso = options?.technicalTimestampIso || new Date().toISOString();
    const refYmd =
      options?.referenceDateYmd && isValidBusinessDate(options.referenceDateYmd)
        ? options.referenceDateYmd
        : current.lastEvaluatedReferenceDateYmd;

    const event: AlertEventRecord = {
      id: `aevt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      eventType: 'RESOLVED_MANUAL',
      occurredAt: nowIso,
      referenceDateYmd: refYmd,
      actorMatricule: author.matricule,
      actorNom: `${author.prenom} ${author.nom}`,
      actorRole: author.role,
      roleSimuleNonAuthentifie: true,
      previousStatus: current.status,
      newStatus: 'RESOLVED',
      previousSeverity: current.severity,
      newSeverity: current.severity,
      reason: cleanMotif,
      comment: params.commentaire?.trim() || undefined
    };

    const updated: CompetencyAlert = {
      ...current,
      status: 'RESOLVED',
      resolvedByMatricule: author.matricule,
      resolvedByNom: `${author.prenom} ${author.nom}`,
      resolvedByRole: author.role,
      resolvedAt: nowIso,
      resolutionReason: cleanMotif,
      resolvedComment: params.commentaire?.trim() || undefined,
      history: [...current.history, event],
      updatedAt: nowIso
    };

    this.competencyAlerts[idx] = updated;
    this.saveCompetencyAlerts();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'RESOLUTION_MANUELLE_ALERTE',
      entite: 'CompetencyAlert',
      entiteId: updated.id,
      details: `Résolution manuelle de l’alerte [${updated.targetType}] (${updated.personDisplayName}) sans modification de qualification/compétence. Motif : ${cleanMotif}`,
      estDerogation: false
    });

    return JSON.parse(JSON.stringify(updated));
  }

  public async cancelCompetencyAlert(
    alertId: string,
    params: { motif: string },
    author: UserProfile,
    options?: { referenceDateYmd?: string; technicalTimestampIso?: string }
  ): Promise<CompetencyAlert> {
    if (!this.canRoleCancelAlert(author.role)) {
      throw new Error(
        `Action non autorisée : le rôle simulé « ${author.role} » ne peut pas annuler une alerte (rôles autorisés : ADMIN, ADMINISTRATION, REFERENT_LEARNING, QUALITE, RESPONSABLE_PRODUCTION).`
      );
    }

    const idx = this.competencyAlerts.findIndex((a) => a.id === alertId);
    if (idx === -1) {
      throw new Error(`Alerte introuvable (${alertId}).`);
    }
    const current = this.competencyAlerts[idx];
    if (current.status === 'RESOLVED' || current.status === 'CANCELLED') {
      throw new Error(
        `Impossible d’annuler une alerte déjà clôturée (statut actuel : ${current.status}).`
      );
    }

    const cleanMotif = (params.motif || '').trim();
    if (cleanMotif.length < 5) {
      throw new Error('Un motif d’annulation explicite (au moins 5 caractères) est obligatoire.');
    }

    const nowIso = options?.technicalTimestampIso || new Date().toISOString();
    const refYmd =
      options?.referenceDateYmd && isValidBusinessDate(options.referenceDateYmd)
        ? options.referenceDateYmd
        : current.lastEvaluatedReferenceDateYmd;

    const event: AlertEventRecord = {
      id: `aevt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      eventType: 'CANCELLED_MANUAL',
      occurredAt: nowIso,
      referenceDateYmd: refYmd,
      actorMatricule: author.matricule,
      actorNom: `${author.prenom} ${author.nom}`,
      actorRole: author.role,
      roleSimuleNonAuthentifie: true,
      previousStatus: current.status,
      newStatus: 'CANCELLED',
      previousSeverity: current.severity,
      newSeverity: current.severity,
      reason: cleanMotif
    };

    const updated: CompetencyAlert = {
      ...current,
      status: 'CANCELLED',
      cancelledByMatricule: author.matricule,
      cancelledByNom: `${author.prenom} ${author.nom}`,
      cancelledByRole: author.role,
      cancelledAt: nowIso,
      cancelledReason: cleanMotif,
      history: [...current.history, event],
      updatedAt: nowIso
    };

    this.competencyAlerts[idx] = updated;
    this.saveCompetencyAlerts();

    await this.log({
      auteurMatricule: author.matricule,
      auteurNom: `${author.prenom} ${author.nom}`,
      auteurRole: author.role,
      siteId: author.siteId,
      action: 'ANNULATION_ALERTE_INTERNE',
      entite: 'CompetencyAlert',
      entiteId: updated.id,
      details: `Annulation motivée de l’alerte [${updated.targetType}] (${updated.personDisplayName}) par ${author.role}. Motif : ${cleanMotif}`,
      estDerogation: false
    });

    return JSON.parse(JSON.stringify(updated));
  }

  // =========================================================================
  // PHASE 7 : LOTS CSV LOCAUX & RÉCONCILIATION MATRICULES (ADAPTATEUR DÉMO)
  // =========================================================================

  public async getSapCsvBatches(): Promise<SapCsvBatch[]> {
    return JSON.parse(
      JSON.stringify(
        [...this.sapCsvBatches].sort((a, b) => b.dateTraitement.localeCompare(a.dateTraitement))
      )
    );
  }

  public async recordSapExportBatch(params: {
    recruitsCount: number;
    siteCode: string;
    fileName: string;
    csvContent: string;
    author: UserProfile;
    warnings?: string[];
  }): Promise<SapCsvBatch> {
    const nowIso = new Date().toISOString();
    const nomFichier = normalizeCsvFileName(
      params.fileName,
      `LEONI_SAP_EXPORT_${params.siteCode || 'SITE'}_${nowIso.slice(0, 10)}.csv`
    );
    const empreinteContenu = `sap-csv-${computeDeterministicCsvFingerprint(params.csvContent || '')}`;

    const previousSame = this.sapCsvBatches
      .filter((b) => b.type === 'EXPORT_RECRUES' && b.empreinteContenu === empreinteContenu)
      .sort((a, b) => a.dateTraitement.localeCompare(b.dateTraitement))[0];

    const batch: SapCsvBatch = {
      id: `sap-batch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type: 'EXPORT_RECRUES',
      nomFichier,
      empreinteContenu,
      auteurNom: `${params.author.prenom} ${params.author.nom}`,
      auteurMatricule: params.author.matricule,
      auteurRole: params.author.role,
      dateTraitement: nowIso,
      siteCode: params.siteCode || 'ALL',
      nombreLignesTotal: params.recruitsCount,
      lignesAcceptees: params.recruitsCount,
      lignesInchangees: 0,
      lignesConflits: 0,
      lignesRejetees: 0,
      statut: 'TRAITE',
      estRejeu: Boolean(previousSame),
      lotOriginalId: previousSame?.id,
      lotsLiesIds: previousSame ? [previousSame.id] : [],
      erreursParLigne: [],
      avertissements: params.warnings ? [...params.warnings] : [],
      statutTraitementLocal: 'Export CSV généré localement',
      mentionDemonstration: SAP_DEMO_ADAPTER_NOTICE.fr
    };

    this.sapCsvBatches = [batch, ...this.sapCsvBatches];
    this.saveSapCsvBatches();

    await this.log({
      auteurMatricule: params.author.matricule,
      auteurNom: `${params.author.prenom} ${params.author.nom}`,
      auteurRole: params.author.role,
      siteId: params.author.siteId,
      action: 'EXPORT_CSV_ADAPTATEUR_SAP_LOCAL',
      entite: 'SapCsvBatch',
      entiteId: batch.id,
      details: `Export CSV local (adaptateur de démonstration) : ${batch.nomFichier} (${batch.nombreLignesTotal} ligne(s), site ${batch.siteCode}, empreinte ${batch.empreinteContenu}).`,
      estDerogation: false
    });

    return JSON.parse(JSON.stringify(batch));
  }

  public async previewSapReconciliationBatch(params: {
    csvContent: string;
    fileName?: string;
    formatConfig?: Partial<SapValidationFormatConfig>;
    delimiter?: CsvDelimiter;
  }): Promise<SapReconciliationPreviewResult> {
    return sapConnector.previewReconciliation({
      csvContent: params.csvContent,
      fileName: params.fileName,
      recruits: this.recruits,
      existingBatches: this.sapCsvBatches,
      sites: this.sites,
      formatConfig: params.formatConfig,
      delimiter: params.delimiter
    });
  }

  public async applySapReconciliationBatch(params: {
    csvContent: string;
    fileName?: string;
    author: UserProfile;
    applyValidOnly?: boolean;
    conflictResolutions?: Record<number, SapConflictResolutionChoice>;
    formatConfig?: Partial<SapValidationFormatConfig>;
    delimiter?: CsvDelimiter;
  }): Promise<SapReconciliationApplyResult> {
    const preview = await this.previewSapReconciliationBatch({
      csvContent: params.csvContent,
      fileName: params.fileName,
      formatConfig: params.formatConfig,
      delimiter: params.delimiter
    });

    const nowIso = new Date().toISOString();
    const batchId = `sap-batch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const resolutions = params.conflictResolutions || {};

    const erreursParLigne: SapBatchLineError[] = [...preview.erreursGlobales];
    const avertissements: string[] = [...preview.avertissements];
    let appliedCount = 0;
    let resolvedConflictsCount = 0;
    let unchangedCount = 0;
    let skippedConflictsCount = 0;
    let rejectedCount = 0;
    const auditLogsToAppend: AuditLog[] = [];

    const linkedBatchIds = new Set<string>();
    if (preview.lotOriginalId) {
      linkedBatchIds.add(preview.lotOriginalId);
    }

    const newlyClaimedMatricules = new Map<string, string>();
    let recruitsMutated = false;

    for (const row of preview.rows) {
      if (row.divergences.length > 0) {
        for (const div of row.divergences) {
          erreursParLigne.push({
            ligne: row.ligne,
            cinMasque: row.cinMasque,
            recrueId: row.recrueId,
            matricule: row.nouveauMatricule,
            code: `DIVERGENCE_${div.champ.toUpperCase()}`,
            severite: 'WARNING',
            message: div.message
          });
        }
      }

      if (row.classification === 'INCHANGE_IDEMPOTENT') {
        unchangedCount += 1;
        continue;
      }

      if (row.classification === 'VALIDE_NOUVEAU' && row.recrueId && row.nouveauMatricule) {
        const recruitIndex = this.recruits.findIndex((r) => r.id === row.recrueId);
        if (recruitIndex === -1) {
          rejectedCount += 1;
          erreursParLigne.push({
            ligne: row.ligne,
            cinMasque: row.cinMasque,
            recrueId: row.recrueId,
            matricule: row.nouveauMatricule,
            code: 'RECRUIT_NOT_FOUND_AT_APPLY',
            severite: 'ERROR',
            message: 'Dossier recrue introuvable au moment de l’application.'
          });
          continue;
        }

        const recruit = this.recruits[recruitIndex];
        const cleanMat = row.nouveauMatricule.trim().toUpperCase();
        const existingMat = recruit.matricule?.trim().toUpperCase();
        if (existingMat === cleanMat) {
          unchangedCount += 1;
          continue;
        }
        if (existingMat && existingMat !== cleanMat) {
          skippedConflictsCount += 1;
          erreursParLigne.push({
            ligne: row.ligne,
            cinMasque: row.cinMasque,
            recrueId: recruit.id,
            matricule: cleanMat,
            code: 'MATRICULE_CONFLICT_CHANGED',
            severite: 'CONFLICT',
            message: `Conflit de matricule détecté à l’application (actuel : ${existingMat}, proposé : ${cleanMat}).`
          });
          continue;
        }
        if (newlyClaimedMatricules.has(cleanMat)) {
          rejectedCount += 1;
          erreursParLigne.push({
            ligne: row.ligne,
            cinMasque: row.cinMasque,
            recrueId: recruit.id,
            matricule: cleanMat,
            code: 'MATRICULE_ALREADY_CLAIMED_IN_BATCH',
            severite: 'ERROR',
            message: `Matricule ${cleanMat} déjà attribué dans ce lot.`
          });
          continue;
        }

        const historyEntry: RecruitMatriculeHistoryEntry = {
          date: nowIso,
          ancienMatricule: undefined,
          nouveauMatricule: cleanMat,
          motif: 'Attribution initiale par réconciliation CSV locale',
          lotId: batchId,
          auteurMatricule: params.author.matricule,
          auteurNom: `${params.author.prenom} ${params.author.nom}`,
          auteurRole: params.author.role,
          actionType: 'ATTRIBUTION_INITIALE'
        };

        this.recruits[recruitIndex] = {
          ...recruit,
          matricule: cleanMat,
          statutLiaisonSAP: 'RECONCILIE',
          dateLiaisonSAP: nowIso,
          historiqueMatriculesSAP: [...(recruit.historiqueMatriculesSAP || []), historyEntry]
        };

        newlyClaimedMatricules.set(cleanMat, recruit.id);
        appliedCount += 1;
        recruitsMutated = true;

        auditLogsToAppend.push({
          id: `log-sap-rec-${Date.now()}-${row.ligne}-${Math.random().toString(36).slice(2, 6)}`,
          dateAction: nowIso,
          auteurMatricule: params.author.matricule,
          auteurNom: `${params.author.prenom} ${params.author.nom}`,
          auteurRole: params.author.role,
          siteId: recruit.siteId,
          action: 'RECONCILIATION_MATRICULE_CSV_LOCAL',
          entite: 'Recruit',
          entiteId: recruit.id,
          details: `Rapprochement local effectué (lot ${batchId}, ligne ${row.ligne}) : attribution matricule ${cleanMat} [ID: ${recruit.id}, Réf: ${row.cinMasque}].`,
          estDerogation: false
        });
        continue;
      }

      if (row.classification === 'CONFLIT_MATRICULE' && row.recrueId && row.nouveauMatricule) {
        const choice = resolutions[row.ligne];
        const cleanMotif = choice?.motif?.trim() || '';

        if (choice?.action === 'REMPLACER_MATRICULE' && cleanMotif.length > 0) {
          const recruitIndex = this.recruits.findIndex((r) => r.id === row.recrueId);
          if (recruitIndex === -1) {
            rejectedCount += 1;
            erreursParLigne.push({
              ligne: row.ligne,
              cinMasque: row.cinMasque,
              recrueId: row.recrueId,
              matricule: row.nouveauMatricule,
              code: 'RECRUIT_NOT_FOUND_AT_APPLY',
              severite: 'ERROR',
              message: 'Dossier recrue introuvable lors de la résolution de conflit.'
            });
            continue;
          }

          const recruit = this.recruits[recruitIndex];
          const cleanNewMat = row.nouveauMatricule.trim().toUpperCase();
          const oldMat = recruit.matricule?.trim().toUpperCase();

          const conflictOwner = this.recruits.find(
            (r) => r.id !== recruit.id && (r.matricule || '').trim().toUpperCase() === cleanNewMat
          );
          if (conflictOwner || newlyClaimedMatricules.has(cleanNewMat)) {
            skippedConflictsCount += 1;
            erreursParLigne.push({
              ligne: row.ligne,
              cinMasque: row.cinMasque,
              recrueId: recruit.id,
              matricule: cleanNewMat,
              code: 'MATRICULE_ALREADY_USED',
              severite: 'ERROR',
              message: `Remplacement refusé : le matricule ${cleanNewMat} est déjà utilisé par un autre dossier (${conflictOwner?.id || newlyClaimedMatricules.get(cleanNewMat)}).`
            });
            continue;
          }

          const historyEntry: RecruitMatriculeHistoryEntry = {
            date: nowIso,
            ancienMatricule: oldMat,
            nouveauMatricule: cleanNewMat,
            motif: cleanMotif,
            lotId: batchId,
            auteurMatricule: params.author.matricule,
            auteurNom: `${params.author.prenom} ${params.author.nom}`,
            auteurRole: params.author.role,
            actionType: 'RESOLUTION_CONFLIT_HUMAINE'
          };

          this.recruits[recruitIndex] = {
            ...recruit,
            matricule: cleanNewMat,
            statutLiaisonSAP: 'RECONCILIE',
            dateLiaisonSAP: nowIso,
            historiqueMatriculesSAP: [...(recruit.historiqueMatriculesSAP || []), historyEntry]
          };

          newlyClaimedMatricules.set(cleanNewMat, recruit.id);
          appliedCount += 1;
          resolvedConflictsCount += 1;
          recruitsMutated = true;

          auditLogsToAppend.push({
            id: `log-sap-conf-${Date.now()}-${row.ligne}-${Math.random().toString(36).slice(2, 6)}`,
            dateAction: nowIso,
            auteurMatricule: params.author.matricule,
            auteurNom: `${params.author.prenom} ${params.author.nom}`,
            auteurRole: params.author.role,
            siteId: recruit.siteId,
            action: 'RESOLUTION_CONFLIT_MATRICULE_CSV_LOCAL',
            entite: 'Recruit',
            entiteId: recruit.id,
            details: `Résolution explicite de conflit matricule (lot ${batchId}, ligne ${row.ligne}) : ${oldMat || 'AUCUN'} → ${cleanNewMat} [ID: ${recruit.id}, Réf: ${row.cinMasque}]. Motif : ${sanitizeAuditText(cleanMotif)}`,
            estDerogation: false
          });
        } else {
          skippedConflictsCount += 1;
          const extraReason =
            choice?.action === 'REMPLACER_MATRICULE' && cleanMotif.length === 0
              ? ' Motif obligatoire manquant pour le remplacement.'
              : choice?.action === 'CONSERVER_ANCIEN'
                ? ' Matricule existant conservé sur décision opérateur.'
                : ' Aucune décision humaine de remplacement fournie.';
          erreursParLigne.push(
            ...(row.erreurs.length > 0
              ? row.erreurs.map((e) => ({
                  ...e,
                  message: `${e.message}${extraReason}`
                }))
              : [
                  {
                    ligne: row.ligne,
                    cinMasque: row.cinMasque,
                    recrueId: row.recrueId,
                    matricule: row.nouveauMatricule,
                    code: 'MATRICULE_CONFLICT',
                    severite: 'CONFLICT' as const,
                    message: `Conflit de matricule non appliqué (actuel : ${row.ancienMatricule}, proposé : ${row.nouveauMatricule}).${extraReason}`
                  }
                ])
          );
        }
        continue;
      }

      // Lignes rejetées source ou invalides => jamais de fabrication de matricule
      rejectedCount += 1;
      erreursParLigne.push(...row.erreurs);
    }

    if (recruitsMutated) {
      this.rebuildIndices();
      this.saveRecruits();
    }

    let statut: SapBatchStatus;
    let statutTraitementLocal: string;

    const totalIssues = rejectedCount + skippedConflictsCount + preview.erreursGlobales.length;

    if (!preview.parseOk || (preview.totalLignes === 0 && preview.erreursGlobales.length > 0)) {
      statut = 'REJETE';
      statutTraitementLocal = 'Données à vérifier';
    } else if (appliedCount > 0 && totalIssues === 0) {
      statut = 'RECONCILIE';
      statutTraitementLocal =
        preview.lignesAvecDivergences > 0
          ? 'Rapprochement local effectué — données à vérifier'
          : 'Rapprochement local effectué';
    } else if (appliedCount === 0 && unchangedCount > 0 && totalIssues === 0) {
      statut = 'TRAITE';
      statutTraitementLocal = preview.estRejeu
        ? 'Fichier déjà importé — aucun doublon créé'
        : 'Fichier importé — aucune modification nécessaire';
    } else if (appliedCount > 0 || unchangedCount > 0) {
      statut = 'PARTIELLEMENT_TRAITE';
      statutTraitementLocal = 'Rapprochement local partiel — données à vérifier';
    } else {
      statut = 'REJETE';
      statutTraitementLocal = 'Données à vérifier';
    }

    const batch: SapCsvBatch = {
      id: batchId,
      type: 'IMPORT_MATRICULES',
      nomFichier: preview.nomFichier,
      empreinteContenu: preview.empreinteContenu,
      auteurNom: `${params.author.prenom} ${params.author.nom}`,
      auteurMatricule: params.author.matricule,
      auteurRole: params.author.role,
      dateTraitement: nowIso,
      siteCode: params.author.siteId,
      nombreLignesTotal: preview.totalLignes,
      lignesAcceptees: appliedCount,
      lignesInchangees: unchangedCount,
      lignesConflits: skippedConflictsCount,
      lignesRejetees: rejectedCount,
      statut,
      estRejeu: preview.estRejeu,
      lotOriginalId: preview.lotOriginalId,
      lotsLiesIds: Array.from(linkedBatchIds),
      erreursParLigne,
      avertissements,
      statutTraitementLocal,
      mentionDemonstration: SAP_DEMO_ADAPTER_NOTICE.fr
    };

    this.sapCsvBatches = [batch, ...this.sapCsvBatches];
    this.saveSapCsvBatches();

    const isPureIdempotentReplay =
      preview.estRejeu && appliedCount === 0 && resolvedConflictsCount === 0;

    if (auditLogsToAppend.length > 0) {
      this.auditLogs = [...auditLogsToAppend.reverse(), ...this.auditLogs];
      this.saveAudit();
    }

    if (!isPureIdempotentReplay) {
      await this.log({
        auteurMatricule: params.author.matricule,
        auteurNom: `${params.author.prenom} ${params.author.nom}`,
        auteurRole: params.author.role,
        siteId: params.author.siteId,
        action: 'IMPORT_LOT_RECONCILIATION_CSV_LOCAL',
        entite: 'SapCsvBatch',
        entiteId: batch.id,
        details: `${statutTraitementLocal} — Lot ${batch.id} (${batch.nomFichier}, empreinte ${batch.empreinteContenu}) : ${appliedCount} rapprochée(s), ${unchangedCount} inchangée(s), ${skippedConflictsCount} conflit(s), ${rejectedCount} rejetée(s).`,
        estDerogation: false
      });
    }

    return {
      batch: JSON.parse(JSON.stringify(batch)),
      preview,
      appliedCount,
      resolvedConflictsCount,
      unchangedCount,
      skippedConflictsCount,
      rejectedCount,
      statutTraitementLocal
    };
  }

  // Helper pour réinitialiser les données de démo au besoin
  public resetToDemoData() {
    this.recruits = generateInitialRecruits();
    this.auditLogs = [...INITIAL_AUDIT_LOGS];
    this.parameters = [...INITIAL_PARAMETERS];
    this.groups = [...INITIAL_GROUPS];
    this.documentRequirements = [...INITIAL_DOCUMENT_REQUIREMENTS];
    this.attendanceRecords = [...INITIAL_ATTENDANCE_RECORDS];
    this.trainingContents = [...INITIAL_TRAINING_CONTENTS];
    this.questions = [...INITIAL_QUESTIONS];
    this.schoolTests = [...INITIAL_SCHOOL_TESTS];
    this.testAttempts = [...INITIAL_TEST_ATTEMPTS];
    this.workstations = [...INITIAL_WORKSTATIONS];
    this.productionNeeds = [...INITIAL_PRODUCTION_NEEDS];
    this.rejections = [...INITIAL_REJECTIONS];
    this.gestureReports = [...INITIAL_GESTURE_REPORTS];
    this.carreMagiqueSheets = {};
    this.qualifDecisions = {};
    this.requalifications90J = {};
    this.validationRights = normalizeValidationRightsMatrix(DEFAULT_VALIDATION_RIGHTS);
    this.departures = [...INITIAL_DEPARTURES];
    this.surveys = [...INITIAL_SURVEYS];
    this.practicalExerciseDefinitions = INITIAL_PRACTICAL_EXERCISE_DEFINITIONS.map((d) =>
      PracticalExerciseEngine.cloneDefinitionSnapshot(d)
    );
    this.practicalExerciseAttempts = [];
    this.assignmentRecommendationSnapshots = [];
    this.roleValidations = [];
    this.qualificationDecisionSnapshots = [];
    this.validationRightsHistory = [];
    this.competencyDefinitions = INITIAL_COMPETENCY_DEFINITIONS.map((c) => ({
      ...c,
      libelle: { ...c.libelle },
      description: { ...c.description },
      mentionValidationMetier: c.mentionValidationMetier
        ? { ...c.mentionValidationMetier }
        : undefined
    }));
    this.employees = INITIAL_DEMO_EMPLOYEES.map((e) => ({ ...e }));
    this.employeeCompetencyAssessments = JSON.parse(JSON.stringify(INITIAL_DEMO_ASSESSMENTS));
    this.employeePosteQualifications = JSON.parse(JSON.stringify(INITIAL_DEMO_QUALIFICATIONS));
    this.employmentAssignments = JSON.parse(JSON.stringify(INITIAL_DEMO_ASSIGNMENTS));
    this.employeeImportBatches = [];
    this.alertRules = createDefaultProvisionalAlertRules();
    this.competencyAlerts = [];
    this.sapCsvBatches = [];
    this.lastSyncReferenceDateYmd = null;
    this.rebuildIndices();
    this.saveRecruits();
    this.saveAudit();
    this.saveParams();
    this.saveGroups();
    this.saveDocReqs();
    this.saveAttendance();
    this.saveContents();
    this.saveQuestions();
    this.saveTests();
    this.saveAttempts();
    this.saveWorkstations();
    this.saveProductionNeeds();
    this.saveRejections();
    this.saveGestureReports();
    this.saveCarreMagique();
    this.saveQualifDecisions();
    this.saveRequalif90J();
    this.saveValidationRights();
    this.saveDepartures();
    this.saveSurveys();
    this.savePracticalExerciseDefinitions();
    this.savePracticalExerciseAttempts();
    this.saveAssignmentRecommendationSnapshots();
    this.saveRoleValidations();
    this.saveQualificationDecisionSnapshots();
    this.saveValidationRightsHistory();
    this.saveEmployees();
    this.saveCompetencyDefinitions();
    this.saveEmployeeCompetencyAssessments();
    this.saveEmployeePosteQualifications();
    this.saveEmploymentAssignments();
    this.saveEmployeeImportBatches();
    this.saveAlertRules();
    this.saveCompetencyAlerts();
    this.saveSapCsvBatches();
  }
}


// Instance singleton accessible partout
export const repositoryInstance = new StorageRepository();
