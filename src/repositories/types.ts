/**
 * LEONI QualiTrack - Interfaces des Repositories
 * Permet l'interchangeabilité de la base de données (In-Memory, LocalStorage, Cloud SQL, Firestore, API LEONI).
 */

import { AuditLog, Recruit, RecruitStatus, SchoolGroup, Site, SystemParameter, UserProfile } from '../types';

export interface PaginationParams {
  page: number;
  pageSize: number;
  search?: string;
  siteId?: string;
  statut?: RecruitStatus;
  groupeId?: string;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface IRecruitRepository {
  getAllRecruits(params: PaginationParams): Promise<PaginatedResult<Recruit>>;
  getRecruitById(id: string): Promise<Recruit | null>;
  getByCin(cin: string): Promise<Recruit | null>;
  checkHistoryOtherSites(cin: string, currentSiteId: string): Promise<{ hasHistory: boolean; otherSiteName?: string }>;
  checkMatchingCandidate(cin: string, currentSiteId: string): Promise<import('../types').MatchingResult>;
  createRecruit(recruit: Omit<Recruit, 'id'>, author: UserProfile): Promise<Recruit>;
  updateRecruit(id: string, updates: Partial<Recruit>, author: UserProfile, reason?: string, isDerogation?: boolean): Promise<Recruit>;
  attachDocumentToRecruit(recruitId: string, doc: import('../types').RecruitDocument, author: UserProfile): Promise<Recruit>;
  attachBinaryDocumentToRecruit(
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
  ): Promise<{ recruit: Recruit; document: import('../types').RecruitDocument }>;
  openRecruitDocumentBinary(
    recruitId: string,
    codeRequirement: string,
    currentUser: UserProfile
  ): Promise<{
    document: import('../types').RecruitDocument;
    blob: Blob | null;
    mimeType: string;
    fileName: string;
    status: import('../types').RecruitDocumentBinaryStatus;
  }>;
  migrateLegacyBase64DocumentsToIndexedDb(): Promise<import('../types').Base64MigrationReport>;
  reconcileRecruitWithSAP(cin: string, matriculeAttribue: string, author: UserProfile): Promise<Recruit>;
  massImport(recruitsData: Array<Omit<Recruit, 'id'>>, author: UserProfile): Promise<{ importedCount: number; errors: Array<{ ligne: number; cin: string; erreur: string }> }>;
  archiveRecruit(id: string, motif: string, author: UserProfile): Promise<Recruit>;
  restoreRecruit(id: string, motif: string, author: UserProfile): Promise<Recruit>;
}

export interface IDocumentRequirementRepository {
  getDocumentRequirements(siteId: string): Promise<import('../types').DocumentRequirement[]>;
  updateDocumentRequirement(id: string, updates: Partial<import('../types').DocumentRequirement>, author: UserProfile): Promise<import('../types').DocumentRequirement>;
}

export interface ISiteRepository {
  getAllSites(): Promise<Site[]>;
  getSiteById(id: string): Promise<Site | null>;
}

export interface IUserRepository {
  getAllUsers(): Promise<UserProfile[]>;
  getUserById(id: string): Promise<UserProfile | null>;
  getTrainers(siteId?: string): Promise<{ ecole: UserProfile[]; terrain: UserProfile[] }>;
}

export interface ISchoolGroupRepository {
  getAllGroups(siteId?: string): Promise<SchoolGroup[]>;
  getGroupById(id: string): Promise<SchoolGroup | null>;
}

export interface ISettingsRepository {
  getAllParameters(): Promise<SystemParameter[]>;
  getParameterByKey(cle: string): Promise<SystemParameter | null>;
  updateParameter(cle: string, valeur: number | string | boolean, author: UserProfile, motif: string): Promise<SystemParameter>;
}

export interface ISchoolRepository {
  getAttendance(groupId: string, jourIndex?: number): Promise<import('../types').SchoolAttendanceRecord[]>;
  recordAttendance(records: import('../types').SchoolAttendanceRecord[], author: UserProfile): Promise<void>;
  markAllPresent(groupId: string, jourIndex: number, author: UserProfile): Promise<number>;
  getTrainingContents(
    jour?: number,
    theme?: import('../types').TrainingTheme,
    options?: {
      includeDrafts?: boolean;
      includeArchived?: boolean;
      statut?: import('../types').TrainingContentStatus;
    }
  ): Promise<import('../types').TrainingContent[]>;
  createTrainingContent(
    params: {
      code: string;
      titreFr: string;
      titreEn?: string;
      titreAr: string;
      theme: import('../types').TrainingTheme;
      typeSupport: import('../types').TrainingContentMediaType;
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
  ): Promise<import('../types').TrainingContent>;
  updateTrainingContentMetadata(
    contentId: string,
    updates: Partial<
      Pick<
        import('../types').TrainingContent,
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
  ): Promise<import('../types').TrainingContent>;
  publishTrainingContent(contentId: string, author: UserProfile): Promise<import('../types').TrainingContent>;
  archiveTrainingContent(contentId: string, author: UserProfile, motif?: string): Promise<import('../types').TrainingContent>;
  createTrainingContentVersion(
    contentId: string,
    params: {
      typeSupport?: import('../types').TrainingContentMediaType;
      urlSupport?: string;
      file?: File | Blob;
      fileName?: string;
      motifVersion?: string;
      publishImmediately?: boolean;
    },
    author: UserProfile
  ): Promise<import('../types').TrainingContent>;
  openTrainingContentBinary(
    contentId: string,
    version?: number
  ): Promise<{
    content: import('../types').TrainingContent;
    versionSnapshot: import('../types').TrainingContentVersionSnapshot;
    blob: Blob | null;
    urlSupport: string;
    mimeType?: string;
    fileName?: string;
    binaryMissing: boolean;
  }>;
  markContentConsulted(contentId: string, recruitId: string, author?: UserProfile): Promise<void>;
  getAllQuestions(theme?: import('../types').QuestionTheme): Promise<import('../types').Question[]>;
  createQuestion(question: Omit<import('../types').Question, 'id'>, author: UserProfile): Promise<import('../types').Question>;
  getAllTests(): Promise<import('../types').SchoolTest[]>;
  createTest(test: Omit<import('../types').SchoolTest, 'id'>, author: UserProfile): Promise<import('../types').SchoolTest>;
  getTestAttempts(recrueId?: string, testId?: string): Promise<import('../types').TestAttempt[]>;
  submitTestAttempt(attempt: Omit<import('../types').TestAttempt, 'id' | 'datePassage'>, author?: UserProfile): Promise<import('../types').TestAttempt>;
  finalizeSchoolDecision(
    recrueId: string,
    decision: import('../types').SchoolFinalDecision,
    noteTheorie: number,
    notePratique: number,
    author: UserProfile,
    observations?: string
  ): Promise<Recruit>;
}

export interface IAssignmentRepository {
  getAllWorkstations(siteId?: string, nature?: import('../types').WorkstationNature): Promise<import('../types').Workstation[]>;
  getWorkstationById(id: string): Promise<import('../types').Workstation | null>;
  createWorkstation(ws: Omit<import('../types').Workstation, 'id'>, author: UserProfile): Promise<import('../types').Workstation>;
  updateWorkstation(id: string, updates: Partial<import('../types').Workstation>, author: UserProfile): Promise<import('../types').Workstation>;
  getAllProductionNeeds(siteId?: string): Promise<import('../types').ProductionNeed[]>;
  createProductionNeed(need: Omit<import('../types').ProductionNeed, 'id' | 'quantitePourvue' | 'statut'>, author: UserProfile): Promise<import('../types').ProductionNeed>;
  updateProductionNeed(id: string, updates: Partial<import('../types').ProductionNeed>, author: UserProfile): Promise<import('../types').ProductionNeed>;
  calculateAssignmentSuggestions(
    recruitId: string,
    options?: { referenceDateIso?: string }
  ): Promise<import('../types').AssignmentSuggestion[]>;
  getAssignmentRecommendationSnapshots(
    recruitId?: string
  ): Promise<import('../types').AssignmentRecommendationSnapshot[]>;
  assignRecruitToWorkstation(
    recruitId: string,
    workstationId: string,
    author: UserProfile,
    options?: {
      estDerogation?: boolean;
      motifDerogation?: string;
      scoreSuggestion?: number | null;
      justificationSuggestion?: string;
      /** Empreinte attendue depuis l'écran d'affectation : déclenche une erreur explicite si les données ont changé */
      expectedDataFingerprint?: string;
      referenceDateIso?: string;
    }
  ): Promise<Recruit>;
  recordAssignmentRejection(
    recruitId: string,
    workstationId: string,
    motif: string,
    author: UserProfile
  ): Promise<import('../types').AssignmentRejectionRecord>;
  getRejectionsByRecruit(recruitId: string): Promise<import('../types').AssignmentRejectionRecord[]>;
  saveGestureEvaluation(
    report: Omit<import('../types').GestureEvaluationReport, 'id'>,
    author: UserProfile
  ): Promise<import('../types').GestureEvaluationReport>;
  getGestureEvaluations(recruitId?: string): Promise<import('../types').GestureEvaluationReport[]>;
}

/**
 * Interface de stockage binaire hors localStorage (IndexedDB côté prototype navigateur,
 * stockage serveur chiffré en production).
 */
export interface IBinaryDocumentStore {
  putDocument(
    documentId: string,
    blob: Blob,
    metadata: import('../types/documents').BinaryDocumentStoredMetadata
  ): Promise<void>;
  getDocument(documentId: string): Promise<{
    blob: Blob;
    mimeType: string;
    fileName: string;
    sizeBytes?: number;
    technicalFingerprint?: string;
    storedAt?: string;
  } | null>;
  hasDocument?(documentId: string): Promise<boolean>;
  deleteDocument(documentId: string): Promise<void>;
  listDocumentIds?(): Promise<string[]>;
}

export interface IAuditRepository {
  getAllAuditLogs(params?: { siteId?: string; entite?: string; limit?: number }): Promise<AuditLog[]>;
  log(entry: Omit<AuditLog, 'id' | 'dateAction'>): Promise<AuditLog>;
  logSensitiveDataConsultation(recruitId: string, docCode: string, author: UserProfile): Promise<AuditLog>;
  createDatabaseSnapshot(author: UserProfile): Promise<import('../types').DatabaseSnapshot>;
  restoreDatabaseSnapshot(
    snapshot: import('../types').DatabaseSnapshot,
    author: UserProfile
  ): Promise<import('../types').SnapshotRestoreResult>;
  run20kBenchmark(): Promise<import('../types/benchmark').BenchmarkReport>;
}

export interface ICarreMagiqueRepository {
  getCarreMagiqueSheet(recruitId: string): Promise<import('../types').CarreMagiqueSheet>;
  saveCarreMagiqueSheet(sheet: import('../types').CarreMagiqueSheet, author: UserProfile): Promise<import('../types').CarreMagiqueSheet>;
  updateDailyTrackingRow(
    recruitId: string,
    row: import('../types').WorkstationDailyRecord,
    author: UserProfile
  ): Promise<import('../types').CarreMagiqueSheet>;
  updateCriterionEvaluation(
    recruitId: string,
    criterionId: string,
    niveauEvaluation: import('../types').EvaluationValue,
    author: UserProfile,
    observation?: string
  ): Promise<import('../types').CarreMagiqueSheet>;
  updateCriterionStatus(
    recruitId: string,
    criterionId: string,
    statut: 'OK' | 'NOK' | 'NON_EVALUE',
    author: UserProfile,
    observation?: string
  ): Promise<import('../types').CarreMagiqueSheet>;
  createNewEvaluationVersion(
    recruitId: string,
    author: UserProfile,
    reason: string
  ): Promise<import('../types').CarreMagiqueSheet>;
  signVisa(
    recruitId: string,
    role: import('../types').CarreMagiqueVisaRole,
    codePersonnel: string,
    author: UserProfile
  ): Promise<import('../types').CarreMagiqueSheet>;
}

export interface IQualificationRepository {
  getQualificationDecision(recruitId: string): Promise<import('../types').QualificationDecisionRecord | null>;
  saveQualificationDecision(
    decision: import('../types').QualificationDecisionRecord,
    author: UserProfile
  ): Promise<import('../types').QualificationDecisionRecord>;
  getRequalification90J(recruitId: string): Promise<import('../types').Requalification90JRecord>;
  saveRequalification90J(
    record: import('../types').Requalification90JRecord,
    author: UserProfile
  ): Promise<import('../types').Requalification90JRecord>;
  getAllRequalifications90J(): Promise<import('../types').Requalification90JRecord[]>;
  getValidationRightsMatrix(): Promise<import('../types').ValidationRightsMatrix>;
  updateValidationRightsMatrix(
    matrix: import('../types').ValidationRightsMatrix,
    author: UserProfile,
    options?: { motifModification?: string; confirmMandatoryChange?: boolean }
  ): Promise<import('../types').ValidationRightsMatrix>;
  getValidationRightsHistory(): Promise<import('../types').ValidationRightsMatrixVersionRecord[]>;
  getRoleValidations(filters?: {
    recrueId?: string;
    objetType?: import('../types').ValidationObjectType;
    objetId?: string;
    typeValidation?: import('../types').ValidationActionType;
  }): Promise<import('../types').RoleValidationRecord[]>;
  recordRoleValidation(
    params: {
      recrueId: string;
      objetType: import('../types').ValidationObjectType;
      objetId: string;
      objetVersion?: number;
      typeValidation: import('../types').ValidationActionType;
      decision: import('../types').RoleValidationDecision;
      commentaire: string;
      referenceDateIso?: string;
    },
    author: UserProfile
  ): Promise<import('../types').RoleValidationRecord>;
  revokeRoleValidation(
    validationId: string,
    motifRevocation: string,
    author: UserProfile,
    referenceDateIso?: string
  ): Promise<import('../types').RoleValidationRecord>;
  evaluateQualificationEligibility(
    recruitId: string,
    options?: { referenceDateIso?: string }
  ): Promise<import('../types').QualificationEligibilityResult>;
  markIntegrationPathwayValidated(
    recruitId: string,
    commentaire: string,
    author: UserProfile,
    referenceDateIso?: string
  ): Promise<Recruit>;
  finalizeProductionQualificationDecision(
    params: {
      recrueId: string;
      decisionProduction: import('../types').ProductionFinalDecisionOutcome;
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
  ): Promise<import('../types').QualificationDecisionSnapshot>;
  reopenQualificationDecision(
    snapshotId: string,
    motif: string,
    author: UserProfile,
    referenceDateIso?: string
  ): Promise<import('../types').QualificationDecisionSnapshot>;
  getQualificationDecisionSnapshots(
    recruitId?: string
  ): Promise<import('../types').QualificationDecisionSnapshot[]>;
  logPassportConsultation(
    params: {
      recrueId: string;
      snapshotId?: string;
      versionDecision?: number;
      mode: 'SNAPSHOT_FINAL' | 'BROUILLON_APERCU';
    },
    author: UserProfile
  ): Promise<void>;
  getAuditEvidenceBundle(recruitId: string): Promise<import('../types').AuditEvidenceBundle>;
}

export interface IMetricsRepository {
  getAllDepartures(siteId?: string): Promise<import('../types/metrics').DepartureRecord[]>;
  recordDeparture(
    departure: Omit<import('../types/metrics').DepartureRecord, 'id'>,
    author: UserProfile
  ): Promise<import('../types/metrics').DepartureRecord>;
  getAllSatisfactionSurveys(siteId?: string): Promise<import('../types/metrics').OperatorSatisfactionSurvey[]>;
  submitSatisfactionSurvey(
    survey: Omit<import('../types/metrics').OperatorSatisfactionSurvey, 'id'>
  ): Promise<import('../types/metrics').OperatorSatisfactionSurvey>;
}

export interface IPracticalExerciseRepository {
  getPracticalExerciseDefinitions(options?: {
    includeDrafts?: boolean;
    includeArchived?: boolean;
    famille?: import('../types/practicalExercises').PracticalExerciseFamily;
  }): Promise<import('../types/practicalExercises').PracticalExerciseDefinition[]>;
  getPracticalExerciseDefinitionById(
    exerciseId: string,
    versionGrille?: string
  ): Promise<import('../types/practicalExercises').PracticalExerciseDefinition | null>;
  savePracticalExerciseDefinition(
    definition: import('../types/practicalExercises').PracticalExerciseDefinition,
    author: UserProfile
  ): Promise<import('../types/practicalExercises').PracticalExerciseDefinition>;
  createPracticalExerciseDraft(
    params: {
      recrueId: string;
      exerciseId: string;
      versionGrille?: string;
      workstationId?: string;
      observationGlobaleFormateur?: string;
      preuvesMetadata?: import('../types/practicalExercises').PracticalExerciseEvidenceMetadata[];
    },
    author: UserProfile
  ): Promise<import('../types/practicalExercises').PracticalExerciseAttempt>;
  savePracticalExerciseCriteria(
    attemptId: string,
    updates: {
      evaluations: import('../types/practicalExercises').PracticalExerciseCriterionEvaluation[];
      observationGlobaleFormateur?: string;
      preuvesMetadata?: import('../types/practicalExercises').PracticalExerciseEvidenceMetadata[];
      workstationId?: string;
    },
    author: UserProfile
  ): Promise<import('../types/practicalExercises').PracticalExerciseAttempt>;
  completePracticalExerciseAttempt(
    attemptId: string,
    decision: {
      decision: 'VALIDE_FORMATEUR' | 'REPRISE_DEMANDEE';
      commentaire: string;
      dateExpiration?: string;
    },
    author: UserProfile
  ): Promise<import('../types/practicalExercises').PracticalExerciseAttempt>;
  recordPracticalAttemptQualityCoValidation(
    attemptId: string,
    params: {
      decision: import('../types').RoleValidationDecision;
      commentaire: string;
      referenceDateIso?: string;
    },
    author: UserProfile
  ): Promise<{
    attempt: import('../types/practicalExercises').PracticalExerciseAttempt;
    validation: import('../types').RoleValidationRecord;
  }>;
  cancelPracticalExerciseAttempt(
    attemptId: string,
    motifAnnulation: string,
    author: UserProfile
  ): Promise<import('../types/practicalExercises').PracticalExerciseAttempt>;
  createNewPracticalExerciseAttemptVersion(
    previousAttemptId: string,
    motifCorrection: string,
    author: UserProfile
  ): Promise<import('../types/practicalExercises').PracticalExerciseAttempt>;
  getPracticalExerciseAttempts(filters?: {
    recrueId?: string;
    exerciseId?: string;
    famille?: import('../types/practicalExercises').PracticalExerciseFamily;
    statut?: import('../types/practicalExercises').PracticalExerciseAttemptStatus;
  }): Promise<import('../types/practicalExercises').PracticalExerciseAttempt[]>;
  getLatestValidPracticalAttempt(
    recrueId: string,
    options?: {
      exerciseId?: string;
      famille?: import('../types/practicalExercises').PracticalExerciseFamily;
      nowIso?: string;
    }
  ): Promise<import('../types/practicalExercises').PracticalExerciseAttempt | null>;
}

export interface EmployeePaginationParams {
  page: number;
  pageSize: number;
  search?: string;
  siteId?: string;
  equipe?: string;
  segment?: string;
  postePrincipalId?: string;
  statut?: import('../types/employees').EmployeeStatus;
  dueStatus?: import('../types/employees').DueDateStatus;
  referenceDateYmd?: string;
}

export interface IEmployeeCompetencyRepository {
  getAllEmployees(params?: Partial<EmployeePaginationParams>): Promise<PaginatedResult<import('../types/employees').Employee>>;
  getEmployeeById(id: string): Promise<import('../types/employees').Employee | null>;
  createEmployee(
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
      statut?: import('../types/employees').EmployeeStatus;
      dateEntree: string;
      dateDebutPoste?: string;
      sourceDonnee?: import('../types/employees').EmployeeDataSource;
      estDonneeDemonstration?: boolean;
      motifInitial?: string;
    },
    author: UserProfile
  ): Promise<import('../types/employees').Employee>;
  updateEmployeeAdminInfo(
    employeeId: string,
    updates: Partial<
      Pick<
        import('../types/employees').Employee,
        'nom' | 'prenom' | 'equipe' | 'segment' | 'ligne' | 'statut' | 'identifiantNationalMasque'
      >
    >,
    author: UserProfile,
    motif?: string
  ): Promise<import('../types/employees').Employee>;
  changeEmployeeWorkstation(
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
  ): Promise<{
    employee: import('../types/employees').Employee;
    assignmentEvent: import('../types/employees').EmploymentAssignmentEvent;
  }>;
  getEmploymentAssignments(employeeId?: string): Promise<import('../types/employees').EmploymentAssignmentEvent[]>;
  getCompetencyDefinitions(includeArchived?: boolean): Promise<import('../types/employees').CompetencyDefinition[]>;
  saveCompetencyDefinition(
    definition: import('../types/employees').CompetencyDefinition,
    author: UserProfile
  ): Promise<import('../types/employees').CompetencyDefinition>;
  updateWorkstationEmployeePolicy(
    workstationId: string,
    updates: {
      periodiciteReevaluationMois?: import('../types/employees').ReevaluationPeriodicityMonths | null;
      competencesRequisesEmployes?: import('../types/employees').WorkstationCompetencyRequirement[];
    },
    author: UserProfile
  ): Promise<import('../types').Workstation>;
  getEmployeeCompetencyAssessments(filters?: {
    employeeId?: string;
    competencyId?: string;
    workstationId?: string;
  }): Promise<import('../types/employees').EmployeeCompetencyAssessment[]>;
  createEmployeeCompetencyAssessment(
    params: {
      employeeId: string;
      competencyId: string;
      workstationId?: string;
      niveau: import('../types/evaluationScale').EvaluationValue;
      dateEvaluation: string;
      commentaire: string;
      statut?: import('../types/employees').EmployeeAssessmentStatus;
      coValidationQualiteRequise?: boolean;
      exerciseAttemptId?: string;
      practicalDefinitionVersion?: string;
      competencyVersion?: string;
      periodiciteMois?: import('../types/employees').ReevaluationPeriodicityMonths;
      dateExpirationExplicite?: string;
    },
    author: UserProfile
  ): Promise<import('../types/employees').EmployeeCompetencyAssessment>;
  recordEmployeeAssessmentQualityCoValidation(
    assessmentId: string,
    params: {
      decision: 'CO_VALIDEE' | 'REFUSEE';
      commentaire: string;
    },
    author: UserProfile
  ): Promise<import('../types/employees').EmployeeCompetencyAssessment>;
  getEmployeePosteQualifications(filters?: {
    employeeId?: string;
    workstationId?: string;
  }): Promise<import('../types/employees').EmployeePosteQualification[]>;
  recordEmployeeQualificationVisa(
    params: {
      employeeId: string;
      workstationId: string;
      typeVisa: 'VALIDATION_FORMATEUR' | 'CO_VALIDATION_QUALITE' | 'VALIDATION_PRODUCTION';
      decision: 'ACCORDE' | 'REFUSE';
      commentaire: string;
    },
    author: UserProfile
  ): Promise<import('../types/employees').EmployeePosteQualification>;
  updateEmployeePosteQualificationDecision(
    params: {
      employeeId: string;
      workstationId: string;
      action: 'ACTIVER' | 'SUSPENDRE' | 'RETIRER' | 'CONFIGURER_PERIODICITE';
      motif: string;
      dateObtention?: string;
      periodiciteReevaluationMois?: import('../types/employees').ReevaluationPeriodicityMonths | null;
      referenceDateYmd?: string;
    },
    author: UserProfile
  ): Promise<import('../types/employees').EmployeePosteQualification>;
  importEmployeesFromCsv(
    params: {
      csvText: string;
      fileName: string;
      referenceDateYmd?: string;
    },
    author: UserProfile
  ): Promise<{
    batch: import('../types/employees').EmployeeImportBatch;
    preview: import('../types/employees').EmployeeCsvPreviewResult;
  }>;
  getEmployeeImportBatches(): Promise<import('../types/employees').EmployeeImportBatch[]>;
  convertQualifiedRecruitToEmployee(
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
    employee: import('../types/employees').Employee;
    assignmentEvent: import('../types/employees').EmploymentAssignmentEvent;
    importedAssessments: import('../types/employees').EmployeeCompetencyAssessment[];
  }>;
  getPhase6DueDateCandidates(referenceDateYmd?: string): Promise<import('../types/employees').Phase6DueDateCandidate[]>;
}

export interface ICompetencyAlertsRepository {
  getAlertRules(): Promise<import('../types/alerts').AlertRule[]>;
  updateAlertRule(
    ruleId: string,
    updates: Partial<
      Pick<
        import('../types/alerts').AlertRule,
        'active' | 'offsetsDays' | 'seuilRetardJours' | 'rolesDestinataires' | 'perimetreVisibilite'
      >
    >,
    author: UserProfile,
    options?: { referenceDateYmd?: string; technicalTimestampIso?: string }
  ): Promise<import('../types/alerts').AlertRule>;
  getCompetencyAlerts(
    filters?: import('../types/alerts').AlertFilterCriteria
  ): Promise<import('../types/alerts').CompetencyAlert[]>;
  getAlertDataAnomalies(
    referenceDateYmd?: string
  ): Promise<import('../types/alerts').AlertDataAnomaly[]>;
  synchronizeCompetencyAlerts(options?: {
    referenceDateYmd?: string;
    technicalTimestampIso?: string;
    author?: UserProfile;
  }): Promise<import('../types/alerts').AlertSyncExecutionResult>;
  acknowledgeCompetencyAlert(
    alertId: string,
    commentaire: string,
    author: UserProfile,
    options?: { referenceDateYmd?: string; technicalTimestampIso?: string }
  ): Promise<import('../types/alerts').CompetencyAlert>;
  reopenCompetencyAlert(
    alertId: string,
    commentaire: string,
    author: UserProfile,
    options?: { referenceDateYmd?: string; technicalTimestampIso?: string }
  ): Promise<import('../types/alerts').CompetencyAlert>;
  resolveCompetencyAlert(
    alertId: string,
    params: { motif: string; commentaire?: string },
    author: UserProfile,
    options?: { referenceDateYmd?: string; technicalTimestampIso?: string }
  ): Promise<import('../types/alerts').CompetencyAlert>;
  cancelCompetencyAlert(
    alertId: string,
    params: { motif: string },
    author: UserProfile,
    options?: { referenceDateYmd?: string; technicalTimestampIso?: string }
  ): Promise<import('../types/alerts').CompetencyAlert>;
}

export interface ISapCsvBatchRepository {
  getSapCsvBatches(): Promise<import('../types/sap').SapCsvBatch[]>;
  recordSapExportBatch(params: {
    recruitsCount: number;
    siteCode: string;
    fileName: string;
    csvContent: string;
    author: UserProfile;
    warnings?: string[];
  }): Promise<import('../types/sap').SapCsvBatch>;
  previewSapReconciliationBatch(params: {
    csvContent: string;
    fileName?: string;
    formatConfig?: Partial<import('../types/sap').SapValidationFormatConfig>;
    delimiter?: import('../utils/csvUtils').CsvDelimiter;
  }): Promise<import('../types/sap').SapReconciliationPreviewResult>;
  applySapReconciliationBatch(params: {
    csvContent: string;
    fileName?: string;
    author: UserProfile;
    applyValidOnly?: boolean;
    conflictResolutions?: Record<number, import('../types/sap').SapConflictResolutionChoice>;
    formatConfig?: Partial<import('../types/sap').SapValidationFormatConfig>;
    delimiter?: import('../utils/csvUtils').CsvDelimiter;
  }): Promise<import('../types/sap').SapReconciliationApplyResult>;
}





