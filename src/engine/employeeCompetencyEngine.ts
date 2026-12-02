/**
 * LEONI QualiTrack - Moteur Pur Phase 5 : Employés en poste, Compétences,
 * Qualifications par poste et Calcul Calendaire des Échéances (3 / 6 / 12 mois).
 *
 * GARANTIES STRICTES :
 * - Fonction pure : AUCUN accès à localStorage, React, Date.now(), new Date(), Math.random(), fetch ou repository.
 * - Toute date métier est manipulée en format strict YYYY-MM-DD sans décalage UTC ni fuseau local.
 * - La date de référence (`referenceDateYmd`) est TOUJOURS injectée explicitement.
 * - Politique d'ajout de mois explicite : dernier jour du mois cible si le jour source n'existe pas
 *   (ex: 2026-01-31 + 3 mois -> 2026-04-30 ; 2024-02-29 + 12 mois -> 2025-02-28 ; 2023-11-30 + 3 mois -> 2024-02-29).
 * - Hiérarchie de périodicité documentée : qualification individuelle > poste > valeur globale provisoire.
 * - Aucune règle automatique inventée fondée sur la criticité du poste tant que LEONI ne l'a pas validée.
 * - Une compétence à 100 % ne vaut JAMAIS qualification active sans validation et décision humaine.
 * - Un changement de poste ne transfère JAMAIS automatiquement la qualification active de l'ancien poste.
 * - Aucune alerte ni aucun e-mail généré ici : expose uniquement les données propres pour la future Phase 6.
 */

import { Workstation } from '../types';
import {
  CompetencyLevel,
  EvaluationValue,
  isCompetencyLevel,
  meetsRequiredCompetencyLevel
} from '../types/evaluationScale';
import {
  ALLOWED_REEVALUATION_PERIODICITIES,
  CompetencyCheckState,
  CompetencyDefinition,
  DEFAULT_GLOBAL_PERIODICITY_MONTHS,
  DEFAULT_SOON_DUE_THRESHOLD_DAYS,
  DueDateStatus,
  Employee,
  EmployeeCompetencyAssessment,
  EmployeePosteQualification,
  EmployeePosteQualificationStatus,
  EvaluatedDueDateInfo,
  EvaluatedEmployeeWorkstationQualification,
  EvaluatedWorkstationCompetencyItem,
  PeriodicityRuleSource,
  Phase6DueDateCandidate,
  ReevaluationPeriodicityMonths,
  WorkstationCompetencyRequirement,
  WorkstationCoverageSummary
} from '../types/employees';
import { PracticalExerciseAttempt } from '../types/practicalExercises';

// ============================================================================
// 1. ARITHMÉTIQUE CALENDAIRE MÉTIER YYYY-MM-DD (ZÉRO DÉCALAGE UTC)
// ============================================================================

const YMD_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function getDaysInMonth(year: number, month: number): number {
  switch (month) {
    case 1:
    case 3:
    case 5:
    case 7:
    case 8:
    case 10:
    case 12:
      return 31;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    case 2:
      return isLeapYear(year) ? 29 : 28;
    default:
      return 0;
  }
}

export function parseBusinessDate(
  ymd: string | undefined | null
): { year: number; month: number; day: number } | null {
  if (!ymd || typeof ymd !== 'string') return null;
  const trimmed = ymd.trim();
  const match = YMD_REGEX.exec(trimmed);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (!Number.isInteger(year) || year < 1900 || year > 2200) return null;
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;
  const maxDay = getDaysInMonth(year, month);
  if (!Number.isInteger(day) || day < 1 || day > maxDay) return null;

  return { year, month, day };
}

export function isValidBusinessDate(ymd: string | undefined | null): boolean {
  return parseBusinessDate(ymd) !== null;
}

export function formatBusinessDate(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Ajoute 3, 6 ou 12 mois calendaires à une date métier YYYY-MM-DD.
 * Politique explicite : si le jour source n'existe pas dans le mois cible,
 * la date est ramenée au dernier jour du mois cible.
 */
export function addCalendarMonths(
  ymd: string,
  months: ReevaluationPeriodicityMonths
): string {
  const parsed = parseBusinessDate(ymd);
  if (!parsed) {
    throw new Error(`Date métier invalide (YYYY-MM-DD attendu) : "${ymd}"`);
  }
  if (!isValidPeriodicityMonths(months)) {
    throw new Error(`Périodicité invalide (3, 6 ou 12 mois attendus) : ${String(months)}`);
  }

  const zeroBasedMonth = parsed.month - 1 + months;
  const targetYear = parsed.year + Math.floor(zeroBasedMonth / 12);
  const targetMonth = (zeroBasedMonth % 12) + 1;
  const maxDayInTarget = getDaysInMonth(targetYear, targetMonth);
  const targetDay = Math.min(parsed.day, maxDayInTarget);

  return formatBusinessDate(targetYear, targetMonth, targetDay);
}

/**
 * Calcule (toYmd - fromYmd) en nombre entier exact de jours calendaires,
 * sans aucune dépendance au fuseau horaire local ni à l'heure d'été.
 */
export function diffBusinessDays(fromYmd: string, toYmd: string): number {
  const a = parseBusinessDate(fromYmd);
  const b = parseBusinessDate(toYmd);
  if (!a || !b) {
    throw new Error(`Dates métier invalides pour calcul d’écart : "${fromYmd}" -> "${toYmd}"`);
  }
  const utcA = Date.UTC(a.year, a.month - 1, a.day);
  const utcB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((utcB - utcA) / 86_400_000);
}

export function compareBusinessDates(aYmd: string, bYmd: string): -1 | 0 | 1 {
  const diff = diffBusinessDays(bYmd, aYmd);
  if (diff < 0) return -1;
  if (diff > 0) return 1;
  return 0;
}

// ============================================================================
// 2. PÉRIODICITÉ CONFIGURABLE (QUALIFICATION > POSTE > GLOBALE PROVISOIRE)
// ============================================================================

export function isValidPeriodicityMonths(value: unknown): value is ReevaluationPeriodicityMonths {
  return value === 3 || value === 6 || value === 12;
}

export function normalizePeriodicityMonths(
  value: unknown,
  fallback: ReevaluationPeriodicityMonths = DEFAULT_GLOBAL_PERIODICITY_MONTHS
): ReevaluationPeriodicityMonths {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (isValidPeriodicityMonths(n)) return n;
  return fallback;
}

export function resolveEffectivePeriodicity(params: {
  qualificationPeriodicity?: ReevaluationPeriodicityMonths;
  workstationPeriodicity?: ReevaluationPeriodicityMonths;
  globalPeriodicity?: ReevaluationPeriodicityMonths;
}): {
  periodicityMonths: ReevaluationPeriodicityMonths;
  source: PeriodicityRuleSource;
} {
  if (isValidPeriodicityMonths(params.qualificationPeriodicity)) {
    return {
      periodicityMonths: params.qualificationPeriodicity,
      source: 'QUALIFICATION_INDIVIDUELLE'
    };
  }
  if (isValidPeriodicityMonths(params.workstationPeriodicity)) {
    return {
      periodicityMonths: params.workstationPeriodicity,
      source: 'POSTE'
    };
  }
  return {
    periodicityMonths: normalizePeriodicityMonths(
      params.globalPeriodicity,
      DEFAULT_GLOBAL_PERIODICITY_MONTHS
    ),
    source: 'GLOBAL_PROVISOIRE'
  };
}

/**
 * Évalue le statut d'échéance à une date de référence injectée (`referenceDateYmd`).
 * - Si aucune date due ni d'expiration : NON_PLANIFIEE
 * - Si expirationDateYmd est définie et strictement dépassée (reference > expiration) : EXPIREE
 * - Sinon si dueDateYmd est définie et strictement dépassée (reference > due) : EN_RETARD
 * - Sinon si dueDateYmd est dans les `soonThresholdDays` prochains jours (0 <= diff <= threshold) : BIENTOT_DUE
 * - Sinon : A_VENIR
 */
export function evaluateDueDateStatus(params: {
  dueDateYmd?: string;
  expirationDateYmd?: string;
  referenceDateYmd: string;
  soonThresholdDays?: number;
  periodicityMonths?: ReevaluationPeriodicityMonths;
  periodicitySource?: PeriodicityRuleSource;
}): EvaluatedDueDateInfo {
  const {
    dueDateYmd,
    expirationDateYmd,
    referenceDateYmd,
    soonThresholdDays = DEFAULT_SOON_DUE_THRESHOLD_DAYS,
    periodicityMonths = DEFAULT_GLOBAL_PERIODICITY_MONTHS,
    periodicitySource = 'GLOBAL_PROVISOIRE'
  } = params;

  const validRef = isValidBusinessDate(referenceDateYmd);
  const validDue = isValidBusinessDate(dueDateYmd);
  const validExp = isValidBusinessDate(expirationDateYmd);

  if (!validRef || (!validDue && !validExp)) {
    return {
      dueDate: validDue ? dueDateYmd : undefined,
      expirationDate: validExp ? expirationDateYmd : undefined,
      referenceDateYmd,
      status: 'NON_PLANIFIEE',
      daysUntilDue: null,
      daysUntilExpiration: null,
      periodicityMonths,
      periodicitySource
    };
  }

  const daysUntilDue = validDue ? diffBusinessDays(referenceDateYmd, dueDateYmd!) : null;
  const daysUntilExpiration = validExp ? diffBusinessDays(referenceDateYmd, expirationDateYmd!) : null;

  let status: DueDateStatus = 'A_VENIR';
  if (daysUntilExpiration !== null && daysUntilExpiration < 0) {
    status = 'EXPIREE';
  } else if (daysUntilDue !== null && daysUntilDue < 0) {
    status = 'EN_RETARD';
  } else if (daysUntilDue !== null && daysUntilDue <= soonThresholdDays) {
    status = 'BIENTOT_DUE';
  } else if (daysUntilDue === null && daysUntilExpiration !== null && daysUntilExpiration <= soonThresholdDays) {
    status = 'BIENTOT_DUE';
  } else {
    status = 'A_VENIR';
  }

  return {
    dueDate: validDue ? dueDateYmd : undefined,
    expirationDate: validExp ? expirationDateYmd : undefined,
    referenceDateYmd,
    status,
    daysUntilDue,
    daysUntilExpiration,
    periodicityMonths,
    periodicitySource
  };
}

// ============================================================================
// 3. SÉLECTION DES ÉVALUATIONS & VÉRIFICATION DE COMPÉTENCES
// ============================================================================

export function isAssessmentExpired(
  assessment: EmployeeCompetencyAssessment,
  referenceDateYmd: string
): boolean {
  if (!assessment.dateExpiration || !isValidBusinessDate(assessment.dateExpiration)) {
    return false;
  }
  if (!isValidBusinessDate(referenceDateYmd)) return false;
  return diffBusinessDays(referenceDateYmd, assessment.dateExpiration) < 0;
}

/**
 * Retourne la dernière évaluation clôturée (VALIDEE ou REFUSEE) pour un couple (employeeId, competencyId).
 * Ignore les BROUILLON et ANNULEE pour le calcul de qualification (ils restent accessibles dans l'historique).
 */
export function getLatestClosedAssessment(
  assessments: EmployeeCompetencyAssessment[],
  employeeId: string,
  competencyId: string
): EmployeeCompetencyAssessment | undefined {
  const candidates = assessments.filter(
    (a) =>
      a.employeeId === employeeId &&
      a.competencyId === competencyId &&
      (a.statut === 'VALIDEE' || a.statut === 'REFUSEE')
  );
  if (candidates.length === 0) return undefined;

  return [...candidates].sort((a, b) => {
    if (b.versionEvaluation !== a.versionEvaluation) {
      return b.versionEvaluation - a.versionEvaluation;
    }
    if (b.dateEvaluation !== a.dateEvaluation) {
      return b.dateEvaluation.localeCompare(a.dateEvaluation);
    }
    return b.createdAt.localeCompare(a.createdAt);
  })[0];
}

/**
 * Retourne tout l'historique trié (du plus récent au plus ancien) pour (employeeId, competencyId).
 */
export function getAssessmentHistory(
  assessments: EmployeeCompetencyAssessment[],
  employeeId: string,
  competencyId?: string
): EmployeeCompetencyAssessment[] {
  return assessments
    .filter(
      (a) =>
        a.employeeId === employeeId &&
        (!competencyId || a.competencyId === competencyId)
    )
    .sort((a, b) => {
      if (b.dateEvaluation !== a.dateEvaluation) {
        return b.dateEvaluation.localeCompare(a.dateEvaluation);
      }
      if (b.versionEvaluation !== a.versionEvaluation) {
        return b.versionEvaluation - a.versionEvaluation;
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
}

export function isCompetencyVersionCompatible(
  assessmentVersion: string | undefined,
  requiredVersion: string | undefined
): boolean {
  if (!requiredVersion) return true;
  if (!assessmentVersion) return false;
  return assessmentVersion.trim() === requiredVersion.trim();
}

// ============================================================================
// 4. ÉVALUATION PURE DE LA QUALIFICATION D'UN EMPLOYÉ SUR UN POSTE
// ============================================================================

export interface EvaluateQualificationInput {
  employee: Employee;
  workstation: Workstation;
  competencyDefinitions: CompetencyDefinition[];
  assessments: EmployeeCompetencyAssessment[];
  storedQualification?: EmployeePosteQualification;
  referenceDateYmd: string;
  globalPeriodicityMonths?: ReevaluationPeriodicityMonths;
  soonThresholdDays?: number;
}

export function evaluateEmployeeWorkstationQualification(
  input: EvaluateQualificationInput
): EvaluatedEmployeeWorkstationQualification {
  const {
    employee,
    workstation,
    competencyDefinitions,
    assessments,
    storedQualification,
    referenceDateYmd,
    globalPeriodicityMonths = DEFAULT_GLOBAL_PERIODICITY_MONTHS,
    soonThresholdDays = DEFAULT_SOON_DUE_THRESHOLD_DAYS
  } = input;

  const compById = new Map<string, CompetencyDefinition>(
    competencyDefinitions.map((c) => [c.id, c])
  );

  const requirements: WorkstationCompetencyRequirement[] =
    workstation.competencesRequisesEmployes || [];

  const resolvedPeriodicity = resolveEffectivePeriodicity({
    qualificationPeriodicity: storedQualification?.periodiciteReevaluationMois,
    workstationPeriodicity: workstation.periodiciteReevaluationMois,
    globalPeriodicity: globalPeriodicityMonths
  });

  const competencyItems: EvaluatedWorkstationCompetencyItem[] = requirements.map((req) => {
    const def = compById.get(req.competencyId);
    const code = def?.code || req.competencyId;
    const label = def?.libelle || {
      fr: req.competencyId,
      en: req.competencyId,
      ar: req.competencyId
    };
    const versionRequise = req.competencyVersionRequise || def?.version;
    const latest = getLatestClosedAssessment(assessments, employee.id, req.competencyId);

    if (!latest) {
      return {
        competencyId: req.competencyId,
        competencyCode: code,
        competencyLabel: label,
        obligatoire: req.obligatoire,
        niveauMinimalRequis: req.niveauMinimalRequis,
        versionRequise,
        coValidationQualiteRequise: req.coValidationQualiteRequise,
        niveauActuel: 'NON_EVALUE',
        dueStatus: 'NON_PLANIFIEE',
        checkState: 'MANQUANTE',
        detailFr: `Compétence ${code} manquante (aucune évaluation clôturée).`,
        detailEn: `Competency ${code} missing (no closed assessment).`,
        detailAr: `الكفاءة ${code} مفقودة (لا يوجد تقييم مختوم).`
      };
    }

    const dueInfo = evaluateDueDateStatus({
      dueDateYmd: latest.dateExpiration,
      expirationDateYmd: latest.dateExpiration,
      referenceDateYmd,
      soonThresholdDays,
      periodicityMonths: resolvedPeriodicity.periodicityMonths,
      periodicitySource: resolvedPeriodicity.source
    });

    const expired = isAssessmentExpired(latest, referenceDateYmd);
    const versionOk = isCompetencyVersionCompatible(latest.competencyVersion, versionRequise);
    const coValRequired = req.coValidationQualiteRequise || latest.coValidationQualiteRequise;
    const coValStatus = latest.coValidationQualite?.statut || (coValRequired ? 'EN_ATTENTE_QUALITE' : 'NON_REQUISE');

    let checkState: CompetencyCheckState = 'CONFORME';
    let detailFr = `Conforme (${latest.niveau} % ≥ ${req.niveauMinimalRequis} %).`;
    let detailEn = `Compliant (${latest.niveau}% ≥ ${req.niveauMinimalRequis}%).`;
    let detailAr = `مطابق (${latest.niveau}% ≥ ${req.niveauMinimalRequis}%).`;

    if (latest.statut === 'REFUSEE') {
      checkState = 'REFUSEE';
      detailFr = `Évaluation v${latest.versionEvaluation} refusée le ${latest.dateEvaluation}.`;
      detailEn = `Assessment v${latest.versionEvaluation} refused on ${latest.dateEvaluation}.`;
      detailAr = `تم رفض التقييم v${latest.versionEvaluation} بتاريخ ${latest.dateEvaluation}.`;
    } else if (latest.niveau === 'NON_EVALUE') {
      checkState = 'NON_EVALUE';
      detailFr = `Compétence ${code} marquée NON_EVALUE (distinct de 0 %).`;
      detailEn = `Competency ${code} marked NOT EVALUATED (distinct from 0%).`;
      detailAr = `الكفاءة ${code} محددة كـ غير مقيّمة (مختلفة عن 0%).`;
    } else if (expired) {
      checkState = 'EXPIREE';
      detailFr = `Évaluation expirée le ${latest.dateExpiration} (réévaluation requise).`;
      detailEn = `Assessment expired on ${latest.dateExpiration} (reevaluation required).`;
      detailAr = `انتهت صلاحية التقييم بتاريخ ${latest.dateExpiration} (يتطلب إعادة تقييم).`;
    } else if (!versionOk) {
      checkState = 'VERSION_INCOMPATIBLE';
      detailFr = `Version de grille incompatible (${latest.competencyVersion} ≠ ${versionRequise}).`;
      detailEn = `Incompatible rubric version (${latest.competencyVersion} ≠ ${versionRequise}).`;
      detailAr = `نسخة الشبكة غير متوافقة (${latest.competencyVersion} ≠ ${versionRequise}).`;
    } else if (!meetsRequiredCompetencyLevel(latest.niveau, req.niveauMinimalRequis)) {
      checkState = 'NIVEAU_INSUFFISANT';
      detailFr = `Niveau ${latest.niveau} % insuffisant (requis ≥ ${req.niveauMinimalRequis} %).`;
      detailEn = `Level ${latest.niveau}% below minimum (required ≥ ${req.niveauMinimalRequis}%).`;
      detailAr = `المستوى ${latest.niveau}% أقل من المطلوب (المطلوب ≥ ${req.niveauMinimalRequis}%).`;
    } else if (coValRequired && coValStatus === 'REFUSEE') {
      checkState = 'CO_VALIDATION_QUALITE_REFUSEE';
      detailFr = `Co-validation Qualité refusée sur l’évaluation v${latest.versionEvaluation}.`;
      detailEn = `Quality co-validation refused on assessment v${latest.versionEvaluation}.`;
      detailAr = `تم رفض المصادقة المشتركة للجودة على التقييم v${latest.versionEvaluation}.`;
    } else if (coValRequired && coValStatus !== 'CO_VALIDEE') {
      checkState = 'CO_VALIDATION_QUALITE_MANQUANTE';
      detailFr = `Co-validation Qualité requise en attente sur l’évaluation v${latest.versionEvaluation}.`;
      detailEn = `Required Quality co-validation pending on assessment v${latest.versionEvaluation}.`;
      detailAr = `المصادقة المشتركة للجودة المطلوبة قيد الانتظار على التقييم v${latest.versionEvaluation}.`;
    }

    return {
      competencyId: req.competencyId,
      competencyCode: code,
      competencyLabel: label,
      obligatoire: req.obligatoire,
      niveauMinimalRequis: req.niveauMinimalRequis,
      versionRequise,
      coValidationQualiteRequise: coValRequired,
      latestAssessment: latest,
      niveauActuel: latest.niveau,
      dateEvaluation: latest.dateEvaluation,
      dateExpiration: latest.dateExpiration,
      dueStatus: dueInfo.status,
      checkState,
      detailFr,
      detailEn,
      detailAr
    };
  });

  const requiredItems = competencyItems.filter((i) => i.obligatoire);
  const missingCompetencies = requiredItems.filter(
    (i) => i.checkState === 'MANQUANTE' || i.checkState === 'NON_EVALUE'
  );
  const expiredCompetencies = requiredItems.filter((i) => i.checkState === 'EXPIREE');
  const incompatibleVersionCompetencies = requiredItems.filter(
    (i) => i.checkState === 'VERSION_INCOMPATIBLE'
  );
  const pendingCoValidations = requiredItems.filter(
    (i) =>
      i.checkState === 'CO_VALIDATION_QUALITE_MANQUANTE' ||
      i.checkState === 'CO_VALIDATION_QUALITE_REFUSEE'
  );
  const insufficientCompetencies = requiredItems.filter(
    (i) => i.checkState === 'NIVEAU_INSUFFISANT' || i.checkState === 'REFUSEE'
  );

  const allRequiredCompetenciesCompliant =
    requiredItems.length > 0 && requiredItems.every((i) => i.checkState === 'CONFORME');

  // Visas requis sur la qualification du poste
  const requiredVisas: Array<'VALIDATION_FORMATEUR' | 'CO_VALIDATION_QUALITE' | 'VALIDATION_PRODUCTION'> =
    storedQualification?.validationsRequises ||
    (workstation.typologie === 'CRITIQUE'
      ? ['VALIDATION_FORMATEUR', 'CO_VALIDATION_QUALITE', 'VALIDATION_PRODUCTION']
      : ['VALIDATION_FORMATEUR', 'VALIDATION_PRODUCTION']);

  const grantedVisas = new Set(
    (storedQualification?.validationsPresentes || [])
      .filter((v) => v.decision === 'ACCORDE')
      .map((v) => v.typeVisa)
  );
  const missingQualificationVisas = requiredVisas.filter((v) => !grantedVisas.has(v));
  const allRequiredValidationsPresent = missingQualificationVisas.length === 0;

  // Calcul de l'échéance de la qualification du poste
  const computedDueDate =
    storedQualification?.prochaineEvaluationDue ||
    (storedQualification?.dateObtention
      ? addCalendarMonths(storedQualification.dateObtention, resolvedPeriodicity.periodicityMonths)
      : undefined);

  const dueInfo = evaluateDueDateStatus({
    dueDateYmd: computedDueDate,
    expirationDateYmd: storedQualification?.dateExpiration,
    referenceDateYmd,
    soonThresholdDays,
    periodicityMonths: resolvedPeriodicity.periodicityMonths,
    periodicitySource: resolvedPeriodicity.source
  });

  const storedStatus: EmployeePosteQualificationStatus =
    storedQualification?.statut || 'NON_EVALUEE';

  const blockingReasonsFr: string[] = [];
  const blockingReasonsEn: string[] = [];
  const blockingReasonsAr: string[] = [];

  if (requiredItems.length === 0) {
    blockingReasonsFr.push('Aucune compétence requise configurée pour ce poste.');
    blockingReasonsEn.push('No required competencies configured for this workstation.');
    blockingReasonsAr.push('لم يتم تكوين أي كفاءات مطلوبة لهذا المنصب.');
  }

  for (const item of requiredItems) {
    if (item.checkState !== 'CONFORME') {
      blockingReasonsFr.push(`${item.competencyCode} : ${item.detailFr}`);
      blockingReasonsEn.push(`${item.competencyCode}: ${item.detailEn}`);
      blockingReasonsAr.push(`${item.competencyCode}: ${item.detailAr}`);
    }
  }

  if (missingQualificationVisas.length > 0) {
    blockingReasonsFr.push(
      `Validation(s) humaine(s) requise(s) manquante(s) : ${missingQualificationVisas.join(', ')}.`
    );
    blockingReasonsEn.push(
      `Missing required human validation(s): ${missingQualificationVisas.join(', ')}.`
    );
    blockingReasonsAr.push(
      `المصادقات البشرية المطلوبة الناقصة: ${missingQualificationVisas.join(', ')}.`
    );
  }

  // Détermination du statut effectif (sans JAMAIS activer automatiquement une qualification)
  let effectiveStatus: EmployeePosteQualificationStatus;
  if (storedStatus === 'SUSPENDUE' || storedStatus === 'RETIREE') {
    effectiveStatus = storedStatus;
  } else if (storedStatus === 'ACTIVE') {
    if (dueInfo.status === 'EXPIREE' || expiredCompetencies.length > 0) {
      effectiveStatus = 'EXPIREE';
      if (dueInfo.status === 'EXPIREE') {
        blockingReasonsFr.push(`Qualification poste expirée le ${dueInfo.expirationDate}.`);
        blockingReasonsEn.push(`Workstation qualification expired on ${dueInfo.expirationDate}.`);
        blockingReasonsAr.push(`انتهت صلاحية تأهيل المنصب بتاريخ ${dueInfo.expirationDate}.`);
      }
    } else if (!allRequiredCompetenciesCompliant) {
      effectiveStatus = 'INCOMPLETE';
    } else {
      effectiveStatus = 'ACTIVE';
    }
  } else if (storedStatus === 'EXPIREE') {
    effectiveStatus = 'EXPIREE';
  } else {
    // Pas encore ACTIVE : même si 100 % conforme, reste EN_ATTENTE_VALIDATION jusqu'à décision humaine explicite !
    const hasAnyAssessment = competencyItems.some((i) => i.latestAssessment !== undefined);
    if (!hasAnyAssessment) {
      effectiveStatus = 'NON_EVALUEE';
    } else if (expiredCompetencies.length > 0) {
      effectiveStatus = 'EXPIREE';
    } else if (allRequiredCompetenciesCompliant) {
      effectiveStatus = 'EN_ATTENTE_VALIDATION';
    } else {
      effectiveStatus = 'INCOMPLETE';
    }
  }

  const canActivateQualification =
    allRequiredCompetenciesCompliant &&
    allRequiredValidationsPresent &&
    employee.statut === 'ACTIF' &&
    storedStatus !== 'RETIREE';

  return {
    employeeId: employee.id,
    workstationId: workstation.id,
    workstationCode: workstation.code,
    workstationIntituleFr: workstation.intituleFr,
    storedQualification,
    storedStatus,
    effectiveStatus,
    allRequiredCompetenciesCompliant,
    allRequiredValidationsPresent,
    canActivateQualification,
    competencyItems,
    missingCompetencies,
    expiredCompetencies,
    incompatibleVersionCompetencies,
    pendingCoValidations,
    insufficientCompetencies,
    missingQualificationVisas,
    dueInfo,
    blockingReasonsFr,
    blockingReasonsEn,
    blockingReasonsAr
  };
}

// ============================================================================
// 5. AGRÉGATION VUE POSTE (EFFECTIF PRÉSENT VS EFFECTIF QUALIFIÉ)
// ============================================================================

export function evaluateWorkstationCoverage(params: {
  workstation: Workstation;
  employees: Employee[];
  competencyDefinitions: CompetencyDefinition[];
  assessments: EmployeeCompetencyAssessment[];
  qualifications: EmployeePosteQualification[];
  referenceDateYmd: string;
  globalPeriodicityMonths?: ReevaluationPeriodicityMonths;
  soonThresholdDays?: number;
}): WorkstationCoverageSummary {
  const {
    workstation,
    employees,
    competencyDefinitions,
    assessments,
    qualifications,
    referenceDateYmd,
    globalPeriodicityMonths = DEFAULT_GLOBAL_PERIODICITY_MONTHS,
    soonThresholdDays = DEFAULT_SOON_DUE_THRESHOLD_DAYS
  } = params;

  const qualByEmp = new Map<string, EmployeePosteQualification>();
  for (const q of qualifications) {
    if (q.workstationId === workstation.id) {
      qualByEmp.set(q.employeeId, q);
    }
  }

  const resolvedWsPeriodicity = resolveEffectivePeriodicity({
    workstationPeriodicity: workstation.periodiciteReevaluationMois,
    globalPeriodicity: globalPeriodicityMonths
  });

  const activeEmployees = employees.filter((e) => e.statut === 'ACTIF');
  const assignedList = activeEmployees.filter((e) => e.postePrincipalId === workstation.id);

  const assignedEmployees = assignedList.map((employee) => ({
    employee,
    evaluation: evaluateEmployeeWorkstationQualification({
      employee,
      workstation,
      competencyDefinitions,
      assessments,
      storedQualification: qualByEmp.get(employee.id),
      referenceDateYmd,
      globalPeriodicityMonths,
      soonThresholdDays
    })
  }));

  // Employés polyvalents (poste principal différent mais possédant une qualification sur ce poste)
  const otherQualifiedEmployees = activeEmployees
    .filter((e) => e.postePrincipalId !== workstation.id && qualByEmp.has(e.id))
    .map((employee) => ({
      employee,
      evaluation: evaluateEmployeeWorkstationQualification({
        employee,
        workstation,
        competencyDefinitions,
        assessments,
        storedQualification: qualByEmp.get(employee.id),
        referenceDateYmd,
        globalPeriodicityMonths,
        soonThresholdDays
      })
    }));

  const effectifPresentCount = assignedEmployees.length;
  const effectifQualifieActifCount = assignedEmployees.filter(
    (item) => item.evaluation.effectiveStatus === 'ACTIVE'
  ).length;
  const totalEmployesQualifiesCount =
    effectifQualifieActifCount +
    otherQualifiedEmployees.filter((item) => item.evaluation.effectiveStatus === 'ACTIVE').length;

  const allChecked = [...assignedEmployees, ...otherQualifiedEmployees];
  const qualificationsExpireesOuAReevaluerCount = allChecked.filter(
    (item) =>
      item.evaluation.effectiveStatus === 'EXPIREE' ||
      item.evaluation.dueInfo.status === 'EXPIREE' ||
      item.evaluation.dueInfo.status === 'EN_RETARD' ||
      item.evaluation.dueInfo.status === 'BIENTOT_DUE'
  ).length;

  const employesAvecCompetencesManquantesCount = assignedEmployees.filter(
    (item) => item.evaluation.missingCompetencies.length > 0
  ).length;

  return {
    workstationId: workstation.id,
    workstationCode: workstation.code,
    workstationIntituleFr: workstation.intituleFr,
    workstationIntituleAr: workstation.intituleAr,
    siteId: workstation.siteId,
    segment: workstation.segment,
    ligne: workstation.ligne,
    periodicityMonths: resolvedWsPeriodicity.periodicityMonths,
    periodicitySource: resolvedWsPeriodicity.source,
    requiredCompetenciesCount: (workstation.competencesRequisesEmployes || []).length,
    effectifPresentCount,
    effectifQualifieActifCount,
    totalEmployesQualifiesCount,
    qualificationsExpireesOuAReevaluerCount,
    employesAvecCompetencesManquantesCount,
    assignedEmployees,
    otherQualifiedEmployees
  };
}

// ============================================================================
// 6. PRÉPARATION PROPRE DES ÉCHÉANCES POUR LA FUTURE PHASE 6 (ALERTES)
// ============================================================================

export function buildPhase6DueDateCandidates(params: {
  employees: Employee[];
  workstations: Workstation[];
  competencyDefinitions: CompetencyDefinition[];
  assessments: EmployeeCompetencyAssessment[];
  qualifications: EmployeePosteQualification[];
  referenceDateYmd: string;
  globalPeriodicityMonths?: ReevaluationPeriodicityMonths;
  soonThresholdDays?: number;
}): Phase6DueDateCandidate[] {
  const {
    employees,
    workstations,
    competencyDefinitions,
    assessments,
    qualifications,
    referenceDateYmd,
    globalPeriodicityMonths = DEFAULT_GLOBAL_PERIODICITY_MONTHS,
    soonThresholdDays = DEFAULT_SOON_DUE_THRESHOLD_DAYS
  } = params;

  const empById = new Map(employees.map((e) => [e.id, e]));
  const wsById = new Map(workstations.map((w) => [w.id, w]));
  const compById = new Map(competencyDefinitions.map((c) => [c.id, c]));

  const candidates: Phase6DueDateCandidate[] = [];

  for (const qual of qualifications) {
    const emp = empById.get(qual.employeeId);
    if (!emp || emp.statut !== 'ACTIF') continue;
    const ws = wsById.get(qual.workstationId);
    const resolvedP = resolveEffectivePeriodicity({
      qualificationPeriodicity: qual.periodiciteReevaluationMois,
      workstationPeriodicity: ws?.periodiciteReevaluationMois,
      globalPeriodicity: globalPeriodicityMonths
    });

    const dueDate =
      qual.prochaineEvaluationDue ||
      (qual.dateObtention ? addCalendarMonths(qual.dateObtention, resolvedP.periodicityMonths) : undefined);

    const dueInfo = evaluateDueDateStatus({
      dueDateYmd: dueDate,
      expirationDateYmd: qual.dateExpiration,
      referenceDateYmd,
      soonThresholdDays,
      periodicityMonths: resolvedP.periodicityMonths,
      periodicitySource: resolvedP.source
    });

    candidates.push({
      id: `due-qual-${qual.id}`,
      targetType: 'QUALIFICATION_POSTE',
      employeeId: emp.id,
      matricule: emp.matricule,
      employeeDisplayName: `${emp.nom} ${emp.prenom}`,
      siteId: emp.siteId,
      equipe: emp.equipe,
      segment: emp.segment,
      workstationId: qual.workstationId,
      workstationCode: ws?.code,
      dueDate: dueInfo.dueDate,
      expirationDate: dueInfo.expirationDate,
      referenceDateYmd,
      daysUntilDue: dueInfo.daysUntilDue,
      daysUntilExpiration: dueInfo.daysUntilExpiration,
      dueStatus: dueInfo.status,
      periodicityMonths: resolvedP.periodicityMonths,
      periodicitySource: resolvedP.source,
      soonThresholdDaysUsed: soonThresholdDays
    });
  }

  // Compétences évaluées (dernière version clôturée par couple employé/compétence)
  const seenEmpComp = new Set<string>();
  for (const emp of employees) {
    if (emp.statut !== 'ACTIF') continue;
    const empAssessments = assessments.filter((a) => a.employeeId === emp.id);
    for (const a of empAssessments) {
      const pairKey = `${emp.id}::${a.competencyId}`;
      if (seenEmpComp.has(pairKey)) continue;
      seenEmpComp.add(pairKey);

      const latest = getLatestClosedAssessment(assessments, emp.id, a.competencyId);
      if (!latest || !latest.dateExpiration) continue;

      const comp = compById.get(latest.competencyId);
      const ws = latest.workstationId ? wsById.get(latest.workstationId) : wsById.get(emp.postePrincipalId);
      const resolvedP = resolveEffectivePeriodicity({
        workstationPeriodicity: ws?.periodiciteReevaluationMois,
        globalPeriodicity: globalPeriodicityMonths
      });

      const dueInfo = evaluateDueDateStatus({
        dueDateYmd: latest.dateExpiration,
        expirationDateYmd: latest.dateExpiration,
        referenceDateYmd,
        soonThresholdDays,
        periodicityMonths: latest.periodiciteAppliqueeMois || resolvedP.periodicityMonths,
        periodicitySource:
          latest.regleExpirationSource && latest.regleExpirationSource !== 'EXPLICITE'
            ? latest.regleExpirationSource
            : resolvedP.source
      });

      candidates.push({
        id: `due-comp-${latest.id}`,
        targetType: 'COMPETENCE',
        employeeId: emp.id,
        matricule: emp.matricule,
        employeeDisplayName: `${emp.nom} ${emp.prenom}`,
        siteId: emp.siteId,
        equipe: emp.equipe,
        segment: emp.segment,
        workstationId: latest.workstationId || emp.postePrincipalId,
        workstationCode: ws?.code,
        competencyId: latest.competencyId,
        competencyCode: comp?.code,
        dueDate: dueInfo.dueDate,
        expirationDate: dueInfo.expirationDate,
        referenceDateYmd,
        daysUntilDue: dueInfo.daysUntilDue,
        daysUntilExpiration: dueInfo.daysUntilExpiration,
        dueStatus: dueInfo.status,
        periodicityMonths: dueInfo.periodicityMonths,
        periodicitySource: dueInfo.periodicitySource,
        soonThresholdDaysUsed: soonThresholdDays
      });
    }
  }

  return candidates;
}

// ============================================================================
// 7. EXTRACTION DE PREUVES COMPATIBLES POUR PASSERELLE RECRUE -> EMPLOYÉ
// ============================================================================

/**
 * Sélectionne uniquement les tentatives pratiques structurées (Phase 2A/3A, échelle 0/25/50/75/100)
 * qui correspondent à une CompetencyDefinition connue, sont complètes, validées formateur et non expirées.
 * Ne convertit JAMAIS une ancienne note /20 ou un ancien rapport gestuel legacy en palier.
 */
export function extractCompatiblePracticalProofsForBridge(params: {
  attempts: PracticalExerciseAttempt[];
  competencyDefinitions: CompetencyDefinition[];
  referenceDateYmd: string;
}): Array<{
  attempt: PracticalExerciseAttempt;
  competency: CompetencyDefinition;
  derivedLevel: CompetencyLevel;
}> {
  const { attempts, competencyDefinitions, referenceDateYmd } = params;
  const compByExerciseId = new Map<string, CompetencyDefinition>();
  const compByFamily = new Map<string, CompetencyDefinition>();

  for (const c of competencyDefinitions) {
    if (c.statut !== 'ACTIF') continue;
    if (c.exerciseId) compByExerciseId.set(c.exerciseId, c);
    if (c.practicalFamily) compByFamily.set(c.practicalFamily, c);
  }

  const latestByComp = new Map<
    string,
    { attempt: PracticalExerciseAttempt; competency: CompetencyDefinition; derivedLevel: CompetencyLevel }
  >();

  for (const att of attempts) {
    if (att.statut !== 'COMPLETE') continue;
    if (att.decisionHumaine.decision !== 'VALIDE_FORMATEUR') continue;
    if (att.dateExpiration) {
      const expYmd = att.dateExpiration.slice(0, 10);
      if (isValidBusinessDate(expYmd) && diffBusinessDays(referenceDateYmd, expYmd) < 0) {
        continue;
      }
    }

    const comp = compByExerciseId.get(att.exerciseId) || compByFamily.get(att.famille);
    if (!comp) continue;

    // N'utilise que les critères réellement évalués sur l'échelle graduée 0/25/50/75/100
    const numericLevels = att.evaluations
      .map((e) => e.niveauEvaluation)
      .filter((v): v is CompetencyLevel => isCompetencyLevel(v));
    if (numericLevels.length === 0) continue;

    // Niveau conservateur = minimum des niveaux observés sur la tentative (sans inventer un palier supérieur)
    const minLevel = Math.min(...numericLevels) as CompetencyLevel;
    const prev = latestByComp.get(comp.id);
    if (!prev || att.versionTentative > prev.attempt.versionTentative) {
      latestByComp.set(comp.id, { attempt: att, competency: comp, derivedLevel: minLevel });
    }
  }

  return Array.from(latestByComp.values());
}

export const EmployeeCompetencyEngine = {
  isLeapYear,
  getDaysInMonth,
  parseBusinessDate,
  isValidBusinessDate,
  formatBusinessDate,
  addCalendarMonths,
  diffBusinessDays,
  compareBusinessDates,
  isValidPeriodicityMonths,
  normalizePeriodicityMonths,
  resolveEffectivePeriodicity,
  evaluateDueDateStatus,
  isAssessmentExpired,
  getLatestClosedAssessment,
  getAssessmentHistory,
  isCompetencyVersionCompatible,
  evaluateEmployeeWorkstationQualification,
  evaluateWorkstationCoverage,
  buildPhase6DueDateCandidates,
  extractCompatiblePracticalProofsForBridge,
  ALLOWED_REEVALUATION_PERIODICITIES
};
