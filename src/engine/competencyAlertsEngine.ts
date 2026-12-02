/**
 * LEONI QualiTrack - Phase 6 : Moteur Pur d'Alertes Internes avant Échéance
 *
 * GARANTIES STRICTES :
 * - Fonction 100 % pure : AUCUN accès à React, localStorage, repositoryInstance,
 *   Date.now() implicite, new Date(), Math.random() ou fetch.
 * - Toute date métier est manipulée au format YYYY-MM-DD via arithmétique UTC sans décalage local.
 * - Réutilise les moteurs et candidats existants (Phase 3A qualification & Phase 5 employés).
 * - Ne modifie JAMAIS les compétences, qualifications, passeports ou dates d'échéance sources.
 * - Ne crée JAMAIS de fausse date d'échéance en l'absence de date fiable : signale une anomalie.
 * - Idempotence garantie par clé fonctionnelle déterministe.
 */

import { Recruit, UserRole, Workstation } from '../types';
import {
  ALERTS_DEMO_NOTICE,
  ALERT_RULES_PROVISIONAL_NOTICE,
  AlertDataAnomaly,
  AlertEventRecord,
  AlertFilterCriteria,
  AlertRule,
  AlertSeverity,
  AlertsKpiSummary,
  AlertSyncPlan,
  AlertTargetType,
  CompetencyAlert,
  DEFAULT_ALERT_OFFSETS_DAYS,
  DEFAULT_OVERDUE_THRESHOLD_DAYS,
  NormalizedAlertCandidate
} from '../types/alerts';
import {
  CompetencyDefinition,
  Employee,
  EmployeeCompetencyAssessment,
  EmployeePosteQualification,
  Phase6DueDateCandidate
} from '../types/employees';
import { QualificationDecisionSnapshot, Requalification90JRecord } from '../types/qualification';
import {
  diffBusinessDays,
  formatBusinessDate,
  getLatestClosedAssessment,
  isValidBusinessDate,
  parseBusinessDate
} from './employeeCompetencyEngine';
import { serializeCsv } from '../utils/csvUtils';
import { resolveRecruitLifecycleAndQualification } from './qualificationEligibilityEngine';

// ============================================================================
// 1. ARITHMÉTIQUE CALENDAIRE MÉTIER EN JOURS (ZÉRO DÉCALAGE UTC)
// ============================================================================

/**
 * Ajoute (ou soustrait si négatif) un nombre entier de jours calendaires à une date métier YYYY-MM-DD.
 * Utilise exclusivement Date.UTC pour éviter tout décalage lié au fuseau horaire ou à l'heure d'été.
 */
export function addBusinessDays(ymd: string, deltaDays: number): string {
  const parsed = parseBusinessDate(ymd);
  if (!parsed) {
    throw new Error(`Date métier invalide (YYYY-MM-DD attendu) : "${ymd}"`);
  }
  const utcMs = Date.UTC(parsed.year, parsed.month - 1, parsed.day) + deltaDays * 86_400_000;
  const d = new Date(utcMs);
  return formatBusinessDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/**
 * Empreinte déterministe non cryptographique (FNV-1a 32 bits) pour sourceFingerprint et IDs d'événements.
 */
export function computeAlertFingerprint(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

// ============================================================================
// 2. RÈGLES PROVISOIRES PAR DÉFAUT (À VALIDER PAR LEONI)
// ============================================================================

export function createDefaultProvisionalAlertRules(
  createdAtIso: string = '2026-10-01T08:00:00.000Z'
): AlertRule[] {
  return [
    {
      id: 'rule-recrue-req90',
      code: 'RULE-REQ-90J',
      cible: 'RECRUE_REQUALIFICATION_90J',
      libelle: {
        fr: 'Requalification à 90 jours (Nouvelles recrues qualifiées production)',
        en: '90-Day Requalification (Production-Qualified Recruits)',
        ar: 'إعادة التأهيل بعد 90 يوماً (المجندون المؤهلون للإنتاج)'
      },
      description: {
        fr: 'Rappels internes J-30, J-15 et J-7 avant l’échéance de requalification à 90 jours calculée depuis la date fiable de qualification production.',
        en: 'Internal reminders at D-30, D-15, and D-7 prior to the 90-day requalification due date calculated from a reliable production qualification date.',
        ar: 'تذكيرات داخلية قبل 30 و15 و7 أيام من استحقاق إعادة التأهيل بعد 90 يوماً انطلاقاً من تاريخ تأهيل موثوق.'
      },
      active: true,
      offsetsDays: [...DEFAULT_ALERT_OFFSETS_DAYS],
      seuilRetardJours: DEFAULT_OVERDUE_THRESHOLD_DAYS,
      rolesDestinataires: [
        'FORMATEUR_TERRAIN',
        'SHIFT_LEADER',
        'QUALITE',
        'RESPONSABLE_PRODUCTION',
        'REFERENT_LEARNING'
      ],
      perimetreVisibilite: 'SITE',
      version: 1,
      statut: 'PROVISOIRE_A_VALIDER_LEONI',
      mentionValidationMetier: { ...ALERT_RULES_PROVISIONAL_NOTICE },
      createdAt: createdAtIso,
      updatedAt: createdAtIso
    },
    {
      id: 'rule-emp-qualif-poste',
      code: 'RULE-EMP-QUAL-POSTE',
      cible: 'EMPLOYE_QUALIFICATION_POSTE',
      libelle: {
        fr: 'Réévaluation des qualifications par poste (Employés en poste — cycles 3/6/12 mois)',
        en: 'Workstation Qualification Reevaluation (Active Employees — 3/6/12-month cycles)',
        ar: 'إعادة تقييم تأهيل المناصب (الموظفون — دورات 3/6/12 شهراً)'
      },
      description: {
        fr: 'Rappels internes J-30, J-15 et J-7 avant l’échéance de réévaluation d’une qualification de poste employé.',
        en: 'Internal reminders at D-30, D-15, and D-7 prior to an employee workstation qualification reevaluation due date.',
        ar: 'تذكيرات داخلية قبل 30 و15 و7 أيام من موعد إعادة تقييم تأهيل منصب الموظف.'
      },
      active: true,
      offsetsDays: [...DEFAULT_ALERT_OFFSETS_DAYS],
      seuilRetardJours: DEFAULT_OVERDUE_THRESHOLD_DAYS,
      rolesDestinataires: [
        'SHIFT_LEADER',
        'RESPONSABLE_PRODUCTION',
        'QUALITE',
        'REFERENT_LEARNING'
      ],
      perimetreVisibilite: 'SITE',
      version: 1,
      statut: 'PROVISOIRE_A_VALIDER_LEONI',
      mentionValidationMetier: { ...ALERT_RULES_PROVISIONAL_NOTICE },
      createdAt: createdAtIso,
      updatedAt: createdAtIso
    },
    {
      id: 'rule-emp-competence',
      code: 'RULE-EMP-COMPETENCE',
      cible: 'EMPLOYE_COMPETENCE',
      libelle: {
        fr: 'Réévaluation des compétences individuelles (Employés en poste)',
        en: 'Individual Competency Reevaluation (Active Employees)',
        ar: 'إعادة تقييم الكفاءات الفردية (الموظفون)'
      },
      description: {
        fr: 'Rappels internes J-30, J-15 et J-7 avant l’échéance de réévaluation d’une compétence évaluée.',
        en: 'Internal reminders at D-30, D-15, and D-7 prior to an assessed competency expiration/reevaluation due date.',
        ar: 'تذكيرات داخلية قبل 30 و15 و7 أيام من موعد إعادة تقييم كفاءة فردية.'
      },
      active: true,
      offsetsDays: [...DEFAULT_ALERT_OFFSETS_DAYS],
      seuilRetardJours: DEFAULT_OVERDUE_THRESHOLD_DAYS,
      rolesDestinataires: [
        'FORMATEUR_TERRAIN',
        'QUALITE',
        'REFERENT_LEARNING'
      ],
      perimetreVisibilite: 'SITE',
      version: 1,
      statut: 'PROVISOIRE_A_VALIDER_LEONI',
      mentionValidationMetier: { ...ALERT_RULES_PROVISIONAL_NOTICE },
      createdAt: createdAtIso,
      updatedAt: createdAtIso
    }
  ];
}

export function normalizeAlertOffsets(offsets: number[]): number[] {
  const unique = Array.from(
    new Set(
      offsets
        .map((n) => Math.floor(Number(n)))
        .filter((n) => Number.isFinite(n) && n >= 0 && n <= 365)
    )
  );
  return unique.sort((a, b) => b - a);
}

// ============================================================================
// 3. CLÉS FONCTIONNELLES DÉTERMINISTES & CALCUL DE SÉVÉRITÉ
// ============================================================================

export function buildAlertFunctionalKey(params: {
  targetType: AlertTargetType;
  targetId: string;
  dueDate: string;
  offsetDays: number;
  cycleVersion: string;
}): string {
  return `${params.targetType}::${params.targetId}::${params.dueDate}::J-${params.offsetDays}::cv-${params.cycleVersion}`;
}

export function buildAlertSourceFingerprint(candidate: NormalizedAlertCandidate): string {
  // Exclut volontairement commentaires, nom/prénom édités ou filtres UI :
  // ne dépend que des données structurelles de planification et périmètre métier.
  const raw = [
    candidate.targetType,
    candidate.targetId,
    candidate.siteId,
    candidate.workstationId || '',
    candidate.competencyId || '',
    candidate.dueDate || 'UNPLANNED',
    candidate.expirationDate || '',
    candidate.cycleVersion
  ].join('|');
  return `AFP-${computeAlertFingerprint(raw)}`;
}

/**
 * Calcule la sévérité exclusivement avec les dates métier YYYY-MM-DD (zéro décalage UTC).
 * - OVERDUE : échéance dépassée d'au moins `seuilRetardJours` (défaut 1 = lendemain) OU expiration dépassée.
 * - DUE : échéance exactement aujourd'hui (daysUntilDue === 0) ou retard strictement inférieur au seuil configuré.
 * - WARNING : 1 à 15 jours restants (couvre J-15, J-7, etc.).
 * - INFO : > 15 jours restants (couvre J-30, etc.).
 */
export function computeAlertSeverity(params: {
  dueDateYmd: string;
  expirationDateYmd?: string;
  referenceDateYmd: string;
  seuilRetardJours?: number;
}): { severity: AlertSeverity; daysUntilDue: number } {
  const {
    dueDateYmd,
    expirationDateYmd,
    referenceDateYmd,
    seuilRetardJours = DEFAULT_OVERDUE_THRESHOLD_DAYS
  } = params;

  const daysUntilDue = diffBusinessDays(referenceDateYmd, dueDateYmd);
  const daysUntilExpiration =
    expirationDateYmd && isValidBusinessDate(expirationDateYmd)
      ? diffBusinessDays(referenceDateYmd, expirationDateYmd)
      : null;

  const overdueThreshold = Math.max(1, Math.floor(seuilRetardJours));

  if (
    (daysUntilExpiration !== null && daysUntilExpiration < 0) ||
    daysUntilDue <= -overdueThreshold
  ) {
    return { severity: 'OVERDUE', daysUntilDue };
  }
  if (daysUntilDue <= 0) {
    return { severity: 'DUE', daysUntilDue };
  }
  if (daysUntilDue <= 15) {
    return { severity: 'WARNING', daysUntilDue };
  }
  return { severity: 'INFO', daysUntilDue };
}

// ============================================================================
// 4. EXTRACTION DES CANDIDATS D'ÉCHÉANCE (RECRUES + EMPLOYÉS)
// ============================================================================

function extractValidYmd(raw?: string | null): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  const candidate = trimmed.length >= 10 ? trimmed.slice(0, 10) : trimmed;
  return isValidBusinessDate(candidate) ? candidate : undefined;
}

/**
 * Construit les candidats d'échéance J+90 pour les nouvelles recrues qualifiées production.
 * RÈGLES STRICTES :
 * - Ne crée JAMAIS d'alerte pour une simple fin d'école, un parcours validé sans qualification
 *   production, une qualification historique sans date fiable, ou une recrue archivée.
 * - Ne fabrique JAMAIS une date fictive (ex: today) : signale une anomalie d'administration.
 */
export function buildRecruitRequalificationAlertCandidates(params: {
  recruits: Recruit[];
  workstations: Workstation[];
  qualificationSnapshots: QualificationDecisionSnapshot[];
  requalifications90J: Record<string, Requalification90JRecord>;
  referenceDateYmd: string;
}): {
  candidates: NormalizedAlertCandidate[];
  anomalies: AlertDataAnomaly[];
} {
  const { recruits, workstations, qualificationSnapshots, requalifications90J } = params;
  const wsById = new Map(workstations.map((w) => [w.id, w]));

  const latestActiveSnapshotByRecruit = new Map<string, QualificationDecisionSnapshot>();
  for (const snap of qualificationSnapshots) {
    if (snap.statutSnapshot !== 'ACTIF') continue;
    if (snap.decisionProduction !== 'QUALIFIEE_PRODUCTION') continue;
    const prev = latestActiveSnapshotByRecruit.get(snap.recrueId);
    if (!prev || snap.versionDecision > prev.versionDecision) {
      latestActiveSnapshotByRecruit.set(snap.recrueId, snap);
    }
  }

  const candidates: NormalizedAlertCandidate[] = [];
  const anomalies: AlertDataAnomaly[] = [];

  for (const recruit of recruits) {
    const displayName = `${recruit.nom} ${recruit.prenom}`.trim();
    const ws = recruit.workstationId ? wsById.get(recruit.workstationId) : undefined;
    const req90 = requalifications90J[recruit.id];

    // Recrue archivée -> hors périmètre (clôturera/annulera d'éventuelles alertes antérieures ouvertes, jamais de nouvelle alerte)
    if (recruit.estArchive) {
      candidates.push({
        targetType: 'RECRUE_REQUALIFICATION_90J',
        targetId: recruit.id,
        population: 'RECRUE',
        recrueId: recruit.id,
        personDisplayName: displayName,
        personMatricule: recruit.matricule,
        siteId: recruit.siteId,
        segment: recruit.segmentAffectation || recruit.segmentPrevisionnel || ws?.segment,
        workstationId: recruit.workstationId,
        workstationCode: ws?.code,
        workstationLabel: ws?.intituleFr,
        requalification90JId: req90?.id,
        cycleVersion: String(recruit.versionDecisionQualificationCourante || 1),
        isSatisfied: false,
        inScope: false,
        outOfScopeReason: 'RECRUE_ARCHIVEE'
      });
      continue;
    }

    const resolved = resolveRecruitLifecycleAndQualification(recruit);

    // 1. Qualification historique migrée : ne génère JAMAIS d'alerte J+90 ; signale une anomalie si date non fiable
    if (
      resolved.estQualificationHistorique ||
      recruit.qualificationHistorique?.estQualificationHistorique
    ) {
      const hasReliableDate = Boolean(extractValidYmd(recruit.dateQualification));
      if (!hasReliableDate) {
        anomalies.push({
          id: `anom-hist-${recruit.id}`,
          code: 'RECRUIT_HISTORICAL_QUALIFICATION_UNRELIABLE_DATE',
          targetType: 'RECRUE_REQUALIFICATION_90J',
          population: 'RECRUE',
          entityId: recruit.id,
          recrueId: recruit.id,
          personDisplayName: displayName,
          personMatricule: recruit.matricule,
          siteId: recruit.siteId,
          segment: recruit.segmentAffectation || recruit.segmentPrevisionnel || ws?.segment,
          workstationId: recruit.workstationId,
          workstationCode: ws?.code,
          messageFr: `Qualification historique sans date de qualification fiable (${displayName}) : aucune alerte J+90 fictive créée.`,
          messageEn: `Historical qualification without reliable date (${displayName}): no fictitious 90-day alert created.`,
          messageAr: `تأهيل تاريخي دون تاريخ موثوق (${displayName}): لم يتم إنشاء أي تنبيه افتراضي لـ 90 يوماً.`
        });
      }
      continue;
    }

    // 2. Simple fin d'école, parcours validé sans qualification production, en cours ou non qualifiée -> AUCUNE alerte J+90
    if (resolved.qualificationProductionStatut !== 'QUALIFIEE_PRODUCTION') {
      continue;
    }

    // 3. Recrue effectivement QUALIFIEE_PRODUCTION
    const activeSnapshot = latestActiveSnapshotByRecruit.get(recruit.id);

    // Recherche stricte d'une date de qualification enregistrée fiable (JAMAIS today ni fallback fictif)
    const snapshotQualifYmd = extractValidYmd(activeSnapshot?.dateDecision);
    const recruitQualifYmd = extractValidYmd(recruit.dateQualification);
    const reliableQualifYmd = snapshotQualifYmd || recruitQualifYmd;

    const explicitTarget90Ymd =
      extractValidYmd(activeSnapshot?.passportReadySummary?.dateCibleRequalification90J) ||
      (req90 && reliableQualifYmd && extractValidYmd(req90.dateDebut90J) === reliableQualifYmd
        ? extractValidYmd(req90.dateEcheance90J)
        : undefined);

    if (!reliableQualifYmd && !explicitTarget90Ymd) {
      anomalies.push({
        id: `anom-rec-nodate-${recruit.id}`,
        code: 'RECRUIT_MISSING_RELIABLE_QUALIFICATION_DATE',
        targetType: 'RECRUE_REQUALIFICATION_90J',
        population: 'RECRUE',
        entityId: recruit.id,
        recrueId: recruit.id,
        personDisplayName: displayName,
        personMatricule: recruit.matricule,
        siteId: recruit.siteId,
        segment: recruit.segmentAffectation || recruit.segmentPrevisionnel || ws?.segment,
        workstationId: recruit.workstationId,
        workstationCode: ws?.code,
        messageFr: `Recrue qualifiée production sans date de qualification enregistrée fiable (${displayName}) : échéance J+90 NON_PLANIFIEE.`,
        messageEn: `Production-qualified recruit without a reliable recorded qualification date (${displayName}): 90-day due date UNPLANNED.`,
        messageAr: `مجند مؤهل للإنتاج دون تاريخ تأهيل مسجل موثوق (${displayName}): موعد 90 يوماً غير مخطط.`
      });
      continue;
    }

    const dueDate = explicitTarget90Ymd || addBusinessDays(reliableQualifYmd!, 90);
    const cycleVersion = String(
      activeSnapshot?.versionDecision || recruit.versionDecisionQualificationCourante || 1
    );

    const isRequalificationCompleted = Boolean(
      req90 &&
        (req90.statut === 'VALIDE' || req90.statut === 'RETROGRADE') &&
        Boolean(req90.decisionRequalification || req90.dateEvaluation)
    );

    candidates.push({
      targetType: 'RECRUE_REQUALIFICATION_90J',
      targetId: recruit.id,
      population: 'RECRUE',
      recrueId: recruit.id,
      personDisplayName: displayName,
      personMatricule: recruit.matricule,
      siteId: recruit.siteId,
      segment: recruit.segmentAffectation || recruit.segmentPrevisionnel || ws?.segment,
      workstationId: activeSnapshot?.workstationId || recruit.workstationId,
      workstationCode: activeSnapshot?.workstationCode || ws?.code,
      workstationLabel: activeSnapshot?.workstationIntitule || ws?.intituleFr,
      requalification90JId: req90?.id,
      cycleVersion,
      dueDate,
      isSatisfied: isRequalificationCompleted,
      satisfiedReason: isRequalificationCompleted
        ? `Requalification 90J clôturée (${req90?.decisionRequalification || req90?.statut})`
        : undefined,
      inScope: true
    });
  }

  return { candidates, anomalies };
}

/**
 * Construit les candidats d'alertes pour les employés en poste en réutilisant directement
 * les `Phase6DueDateCandidate` produits par `buildPhase6DueDateCandidates` (Phase 5).
 */
export function buildEmployeeAlertCandidatesFromPhase5(params: {
  phase6Candidates: Phase6DueDateCandidate[];
  employees: Employee[];
  workstations: Workstation[];
  competencyDefinitions: CompetencyDefinition[];
  assessments: EmployeeCompetencyAssessment[];
  qualifications: EmployeePosteQualification[];
}): {
  candidates: NormalizedAlertCandidate[];
  anomalies: AlertDataAnomaly[];
} {
  const {
    phase6Candidates,
    employees,
    workstations,
    competencyDefinitions,
    assessments,
    qualifications
  } = params;

  const empById = new Map(employees.map((e) => [e.id, e]));
  const wsById = new Map(workstations.map((w) => [w.id, w]));
  const compById = new Map(competencyDefinitions.map((c) => [c.id, c]));
  const qualById = new Map(qualifications.map((q) => [q.id, q]));

  const candidates: NormalizedAlertCandidate[] = [];
  const anomalies: AlertDataAnomaly[] = [];
  const seenQualTargets = new Set<string>();
  const seenCompTargets = new Set<string>();

  for (const p6 of phase6Candidates) {
    const emp = empById.get(p6.employeeId);
    if (!emp) continue;
    const ws = p6.workstationId ? wsById.get(p6.workstationId) : undefined;

    if (p6.targetType === 'QUALIFICATION_POSTE') {
      const qualId = p6.id.startsWith('due-qual-') ? p6.id.slice('due-qual-'.length) : p6.id;
      const qual =
        qualById.get(qualId) ||
        qualifications.find(
          (q) => q.employeeId === p6.employeeId && q.workstationId === p6.workstationId
        );
      if (!qual) continue;

      const targetId = qual.id;
      seenQualTargets.add(targetId);

      // Une qualification suspendue ou retirée sort du périmètre d'alertes actives
      if (qual.statut === 'SUSPENDUE' || qual.statut === 'RETIREE') {
        candidates.push({
          targetType: 'EMPLOYE_QUALIFICATION_POSTE',
          targetId,
          population: 'EMPLOYE',
          employeeId: emp.id,
          personDisplayName: p6.employeeDisplayName,
          personMatricule: emp.matricule,
          siteId: emp.siteId,
          equipe: emp.equipe,
          segment: emp.segment,
          workstationId: qual.workstationId,
          workstationCode: ws?.code || p6.workstationCode,
          workstationLabel: ws?.intituleFr,
          qualificationId: qual.id,
          cycleVersion: String(Math.max(1, qual.historiqueDecisions.length)),
          dueDate: p6.dueDate,
          expirationDate: p6.expirationDate,
          isSatisfied: false,
          inScope: false,
          outOfScopeReason: `QUALIFICATION_${qual.statut}`
        });
        continue;
      }

      // Qualification sans date d'échéance planifiée (ex: ACTIVE sans date, ou brouillon NON_EVALUEE)
      if (!p6.dueDate || p6.dueStatus === 'NON_PLANIFIEE') {
        if (qual.statut === 'ACTIVE' || qual.statut === 'EXPIREE') {
          anomalies.push({
            id: `anom-emp-qual-${qual.id}`,
            code: 'EMPLOYEE_QUALIFICATION_UNPLANNED',
            targetType: 'EMPLOYE_QUALIFICATION_POSTE',
            population: 'EMPLOYE',
            entityId: qual.id,
            employeeId: emp.id,
            personDisplayName: p6.employeeDisplayName,
            personMatricule: emp.matricule,
            siteId: emp.siteId,
            equipe: emp.equipe,
            segment: emp.segment,
            workstationId: qual.workstationId,
            workstationCode: ws?.code || p6.workstationCode,
            messageFr: `Qualification poste ${ws?.code || qual.workstationId} sans date de réévaluation planifiée (${p6.employeeDisplayName}).`,
            messageEn: `Workstation qualification ${ws?.code || qual.workstationId} has no planned reevaluation date (${p6.employeeDisplayName}).`,
            messageAr: `تأهيل المنصب ${ws?.code || qual.workstationId} بدون تاريخ إعادة تقييم مخطط (${p6.employeeDisplayName}).`
          });
        }
        continue;
      }

      const cycleVersion = qual.dateObtention || 'init';
      candidates.push({
        targetType: 'EMPLOYE_QUALIFICATION_POSTE',
        targetId,
        population: 'EMPLOYE',
        employeeId: emp.id,
        personDisplayName: p6.employeeDisplayName,
        personMatricule: emp.matricule,
        siteId: emp.siteId,
        equipe: emp.equipe,
        segment: emp.segment,
        workstationId: qual.workstationId,
        workstationCode: ws?.code || p6.workstationCode,
        workstationLabel: ws?.intituleFr,
        qualificationId: qual.id,
        cycleVersion,
        dueDate: p6.dueDate,
        expirationDate: p6.expirationDate,
        isSatisfied: false,
        inScope: true
      });
    } else if (p6.targetType === 'COMPETENCE' && p6.competencyId) {
      const comp = compById.get(p6.competencyId);
      const latest = getLatestClosedAssessment(assessments, emp.id, p6.competencyId);
      const targetId = `${emp.id}::${p6.competencyId}`;
      seenCompTargets.add(targetId);

      if (!p6.dueDate || p6.dueStatus === 'NON_PLANIFIEE') {
        anomalies.push({
          id: `anom-emp-comp-${targetId}`,
          code: 'EMPLOYEE_COMPETENCE_UNPLANNED',
          targetType: 'EMPLOYE_COMPETENCE',
          population: 'EMPLOYE',
          entityId: latest?.id || targetId,
          employeeId: emp.id,
          personDisplayName: p6.employeeDisplayName,
          personMatricule: emp.matricule,
          siteId: emp.siteId,
          equipe: emp.equipe,
          segment: emp.segment,
          workstationId: p6.workstationId,
          workstationCode: ws?.code || p6.workstationCode,
          competencyId: p6.competencyId,
          competencyCode: comp?.code || p6.competencyCode,
          messageFr: `Compétence ${comp?.code || p6.competencyId} sans date de réévaluation planifiée (${p6.employeeDisplayName}).`,
          messageEn: `Competency ${comp?.code || p6.competencyId} has no planned reevaluation date (${p6.employeeDisplayName}).`,
          messageAr: `الكفاءة ${comp?.code || p6.competencyId} بدون تاريخ إعادة تقييم مخطط (${p6.employeeDisplayName}).`
        });
        continue;
      }

      const cycleVersion = latest ? `v${latest.versionEvaluation}-${latest.id}` : 'v1';
      candidates.push({
        targetType: 'EMPLOYE_COMPETENCE',
        targetId,
        population: 'EMPLOYE',
        employeeId: emp.id,
        personDisplayName: p6.employeeDisplayName,
        personMatricule: emp.matricule,
        siteId: emp.siteId,
        equipe: emp.equipe,
        segment: emp.segment,
        workstationId: p6.workstationId || emp.postePrincipalId,
        workstationCode: ws?.code || p6.workstationCode,
        workstationLabel: ws?.intituleFr,
        competencyId: p6.competencyId,
        competencyCode: comp?.code || p6.competencyCode,
        competencyLabel: comp?.libelle.fr,
        assessmentId: latest?.id,
        cycleVersion,
        dueDate: p6.dueDate,
        expirationDate: p6.expirationDate,
        isSatisfied: false,
        inScope: true
      });
    }
  }

  // Employés inactifs / sortis : marquer leurs cibles existantes comme hors périmètre (annulation propre)
  for (const emp of employees) {
    if (emp.statut === 'ACTIF') continue;
    const empQuals = qualifications.filter((q) => q.employeeId === emp.id);
    for (const q of empQuals) {
      if (seenQualTargets.has(q.id)) continue;
      const ws = wsById.get(q.workstationId);
      candidates.push({
        targetType: 'EMPLOYE_QUALIFICATION_POSTE',
        targetId: q.id,
        population: 'EMPLOYE',
        employeeId: emp.id,
        personDisplayName: `${emp.nom} ${emp.prenom}`.trim(),
        personMatricule: emp.matricule,
        siteId: emp.siteId,
        equipe: emp.equipe,
        segment: emp.segment,
        workstationId: q.workstationId,
        workstationCode: ws?.code,
        workstationLabel: ws?.intituleFr,
        qualificationId: q.id,
        cycleVersion: String(Math.max(1, q.historiqueDecisions.length)),
        isSatisfied: false,
        inScope: false,
        outOfScopeReason: `EMPLOYE_${emp.statut}`
      });
    }

    const empCompIds = new Set(
      assessments.filter((a) => a.employeeId === emp.id).map((a) => a.competencyId)
    );
    for (const compId of empCompIds) {
      const targetId = `${emp.id}::${compId}`;
      if (seenCompTargets.has(targetId)) continue;
      const comp = compById.get(compId);
      candidates.push({
        targetType: 'EMPLOYE_COMPETENCE',
        targetId,
        population: 'EMPLOYE',
        employeeId: emp.id,
        personDisplayName: `${emp.nom} ${emp.prenom}`.trim(),
        personMatricule: emp.matricule,
        siteId: emp.siteId,
        equipe: emp.equipe,
        segment: emp.segment,
        workstationId: emp.postePrincipalId,
        competencyId: compId,
        competencyCode: comp?.code,
        competencyLabel: comp?.libelle.fr,
        cycleVersion: 'out-of-scope',
        isSatisfied: false,
        inScope: false,
        outOfScopeReason: `EMPLOYE_${emp.statut}`
      });
    }
  }

  // Détecter aussi les évaluations clôturées d'employés actifs dépourvues de dateExpiration (NON_PLANIFIEE)
  for (const emp of employees) {
    if (emp.statut !== 'ACTIF') continue;
    const compIds = new Set(
      assessments.filter((a) => a.employeeId === emp.id).map((a) => a.competencyId)
    );
    for (const compId of compIds) {
      const targetId = `${emp.id}::${compId}`;
      if (seenCompTargets.has(targetId)) continue;
      const latest = getLatestClosedAssessment(assessments, emp.id, compId);
      if (latest && !latest.dateExpiration) {
        const comp = compById.get(compId);
        const ws = wsById.get(latest.workstationId || emp.postePrincipalId);
        anomalies.push({
          id: `anom-emp-comp-${targetId}`,
          code: 'EMPLOYEE_COMPETENCE_UNPLANNED',
          targetType: 'EMPLOYE_COMPETENCE',
          population: 'EMPLOYE',
          entityId: latest.id,
          employeeId: emp.id,
          personDisplayName: `${emp.nom} ${emp.prenom}`.trim(),
          personMatricule: emp.matricule,
          siteId: emp.siteId,
          equipe: emp.equipe,
          segment: emp.segment,
          workstationId: ws?.id,
          workstationCode: ws?.code,
          competencyId: compId,
          competencyCode: comp?.code,
          messageFr: `Compétence ${comp?.code || compId} évaluée sans date d’expiration/réévaluation planifiée (${emp.nom} ${emp.prenom}).`,
          messageEn: `Assessed competency ${comp?.code || compId} has no planned expiration/reevaluation date (${emp.nom} ${emp.prenom}).`,
          messageAr: `الكفاءة ${comp?.code || compId} مقيّمة بدون تاريخ انتهاء/إعادة تقييم مخطط (${emp.nom} ${emp.prenom}).`
        });
      }
    }
  }

  return { candidates, anomalies };
}

// ============================================================================
// 5. MOTEUR PUR DE SYNCHRONISATION DES ALERTES (AUCUN EFFET DE BORD)
// ============================================================================

function cloneAlert(alert: CompetencyAlert): CompetencyAlert {
  return {
    ...alert,
    assignedRoles: [...alert.assignedRoles],
    history: alert.history.map((e) => ({ ...e }))
  };
}

function arraysEqual<T>(a: readonly T[], b: readonly T[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function makeEngineEvent(params: {
  alertId: string;
  eventIndex: number;
  eventType: AlertEventRecord['eventType'];
  occurredAt: string;
  referenceDateYmd: string;
  previousStatus?: CompetencyAlert['status'];
  newStatus?: CompetencyAlert['status'];
  previousSeverity?: AlertSeverity;
  newSeverity?: AlertSeverity;
  reason?: string;
  comment?: string;
}): AlertEventRecord {
  const hash = computeAlertFingerprint(
    `${params.alertId}|${params.eventIndex}|${params.eventType}|${params.referenceDateYmd}|${params.reason || ''}`
  );
  return {
    id: `aevt-${hash}-${params.eventIndex}`,
    eventType: params.eventType,
    occurredAt: params.occurredAt,
    referenceDateYmd: params.referenceDateYmd,
    actorMatricule: 'SYS-ALERTS-ENGINE',
    actorNom: 'Moteur Alertes QualiTrack',
    actorRole: 'SYSTEME_MOTEUR',
    roleSimuleNonAuthentifie: true,
    previousStatus: params.previousStatus,
    newStatus: params.newStatus,
    previousSeverity: params.previousSeverity,
    newSeverity: params.newSeverity,
    reason: params.reason,
    comment: params.comment
  };
}

/**
 * Calcule le plan complet de synchronisation des alertes (créations, mises à jour,
 * résolutions automatiques, annulations automatiques et anomalies) sans aucun effet de bord.
 */
export function computeCompetencyAlertsSyncPlan(params: {
  candidates: NormalizedAlertCandidate[];
  rules: AlertRule[];
  existingAlerts: CompetencyAlert[];
  referenceDateYmd: string;
  technicalTimestampIso: string;
  anomalies?: AlertDataAnomaly[];
}): AlertSyncPlan {
  const {
    candidates,
    rules,
    existingAlerts,
    referenceDateYmd,
    technicalTimestampIso,
    anomalies = []
  } = params;

  if (!isValidBusinessDate(referenceDateYmd)) {
    throw new Error(`Date métier de référence invalide (YYYY-MM-DD attendu) : "${referenceDateYmd}"`);
  }

  const ruleById = new Map(rules.map((r) => [r.id, r]));
  const ruleByTarget = new Map<AlertTargetType, AlertRule>();
  for (const r of rules) {
    ruleByTarget.set(r.cible, r);
  }

  const candidateByComposite = new Map<string, NormalizedAlertCandidate>();
  for (const c of candidates) {
    candidateByComposite.set(`${c.targetType}::${c.targetId}`, c);
  }

  const nextAlertsMap = new Map<string, CompetencyAlert>();
  const toCreate: CompetencyAlert[] = [];
  const toUpdate: CompetencyAlert[] = [];
  const toAutoResolve: CompetencyAlert[] = [];
  const toAutoCancel: CompetencyAlert[] = [];
  const unchangedIds: string[] = [];

  // 1. Traiter toutes les alertes existantes sans jamais supprimer l'historique
  for (const rawExisting of existingAlerts) {
    const existing = cloneAlert(rawExisting);
    const isOpen = existing.status === 'ACTIVE' || existing.status === 'ACKNOWLEDGED';

    if (!isOpen) {
      nextAlertsMap.set(existing.functionalKey, existing);
      unchangedIds.push(existing.id);
      continue;
    }

    const rule = ruleById.get(existing.ruleId) || ruleByTarget.get(existing.targetType);
    const candidate = candidateByComposite.get(`${existing.targetType}::${existing.targetId}`);

    // Cas A : Règle désactivée ou supprimée -> annule les alertes encore ouvertes en conservant ruleVersion & historique
    if (!rule || !rule.active) {
      const prevStatus = existing.status;
      existing.status = 'CANCELLED';
      existing.cancelledAt = technicalTimestampIso;
      existing.cancelledByMatricule = 'SYS-ALERTS-ENGINE';
      existing.cancelledByNom = 'Moteur Alertes QualiTrack';
      existing.cancelledByRole = 'SYSTEME_MOTEUR';
      existing.cancelledReason = 'REGLE_DESACTIVEE';
      existing.updatedAt = technicalTimestampIso;
      existing.history.push(
        makeEngineEvent({
          alertId: existing.id,
          eventIndex: existing.history.length + 1,
          eventType: 'CANCELLED_RULE_DISABLED',
          occurredAt: technicalTimestampIso,
          referenceDateYmd,
          previousStatus: prevStatus,
          newStatus: 'CANCELLED',
          reason: 'REGLE_DESACTIVEE',
          comment: `Règle ${existing.ruleCode} désactivée : alerte ouverte annulée sans suppression d’historique.`
        })
      );
      nextAlertsMap.set(existing.functionalKey, existing);
      toAutoCancel.push(existing);
      continue;
    }

    // Cas B : Cible absente ou explicitement hors périmètre (employé sorti/inactif, recrue archivée, qualif suspendue/retirée)
    if (!candidate || !candidate.inScope) {
      const prevStatus = existing.status;
      const reason = candidate?.outOfScopeReason || 'CIBLE_HORS_PERIMETRE';
      existing.status = 'CANCELLED';
      existing.cancelledAt = technicalTimestampIso;
      existing.cancelledByMatricule = 'SYS-ALERTS-ENGINE';
      existing.cancelledByNom = 'Moteur Alertes QualiTrack';
      existing.cancelledByRole = 'SYSTEME_MOTEUR';
      existing.cancelledReason = reason;
      existing.updatedAt = technicalTimestampIso;
      existing.history.push(
        makeEngineEvent({
          alertId: existing.id,
          eventIndex: existing.history.length + 1,
          eventType: 'CANCELLED_OUT_OF_SCOPE',
          occurredAt: technicalTimestampIso,
          referenceDateYmd,
          previousStatus: prevStatus,
          newStatus: 'CANCELLED',
          reason,
          comment: `Cible retirée du périmètre actif (${reason}).`
        })
      );
      nextAlertsMap.set(existing.functionalKey, existing);
      toAutoCancel.push(existing);
      continue;
    }

    // Cas C : Échéance satisfaite explicitement (ex: requalification 90J validée)
    // OU nouveau cycle valide d'évaluation/qualification (nouvelle version avec nouvelle échéance ultérieure ou nouvelle évaluation)
    const isNewerCycle =
      candidate.cycleVersion !== existing.cycleVersion &&
      Boolean(candidate.dueDate) &&
      (candidate.dueDate! > existing.dueDate || candidate.assessmentId !== existing.assessmentId);

    if (candidate.isSatisfied || isNewerCycle) {
      const prevStatus = existing.status;
      const reason = candidate.isSatisfied
        ? candidate.satisfiedReason || 'ECHEANCE_SATISFAITE'
        : `NOUVEAU_CYCLE_EVALUATION_OU_QUALIFICATION (${candidate.cycleVersion})`;
      existing.status = 'RESOLVED';
      existing.resolvedAt = technicalTimestampIso;
      existing.resolvedByMatricule = 'SYS-ALERTS-ENGINE';
      existing.resolvedByNom = 'Moteur Alertes QualiTrack';
      existing.resolvedByRole = 'SYSTEME_MOTEUR';
      existing.resolutionReason = reason;
      existing.resolvedComment =
        'Résolution automatique constatée suite à une nouvelle évaluation/qualification valide.';
      existing.updatedAt = technicalTimestampIso;
      existing.history.push(
        makeEngineEvent({
          alertId: existing.id,
          eventIndex: existing.history.length + 1,
          eventType: 'RESOLVED_AUTO',
          occurredAt: technicalTimestampIso,
          referenceDateYmd,
          previousStatus: prevStatus,
          newStatus: 'RESOLVED',
          reason,
          comment: existing.resolvedComment
        })
      );
      nextAlertsMap.set(existing.functionalKey, existing);
      toAutoResolve.push(existing);
      continue;
    }

    // Cas D : Modification de la date d'échéance (même cycle, échéance modifiée ou devenue non planifiée)
    if (!candidate.dueDate || candidate.dueDate !== existing.dueDate) {
      const prevStatus = existing.status;
      const reason = candidate.dueDate
        ? `ECHEANCE_MODIFIEE (${existing.dueDate} -> ${candidate.dueDate})`
        : 'ECHEANCE_DEVENUE_NON_PLANIFIEE';
      existing.status = 'CANCELLED';
      existing.cancelledAt = technicalTimestampIso;
      existing.cancelledByMatricule = 'SYS-ALERTS-ENGINE';
      existing.cancelledByNom = 'Moteur Alertes QualiTrack';
      existing.cancelledByRole = 'SYSTEME_MOTEUR';
      existing.cancelledReason = reason;
      existing.updatedAt = technicalTimestampIso;
      existing.history.push(
        makeEngineEvent({
          alertId: existing.id,
          eventIndex: existing.history.length + 1,
          eventType: 'CANCELLED_DUE_DATE_CHANGED',
          occurredAt: technicalTimestampIso,
          referenceDateYmd,
          previousStatus: prevStatus,
          newStatus: 'CANCELLED',
          reason,
          comment: `Ancienne alerte annulée suite à modification de l’échéance (${reason}).`
        })
      );
      nextAlertsMap.set(existing.functionalKey, existing);
      toAutoCancel.push(existing);
      continue;
    }

    // Cas E : L'offset de cette alerte a été retiré de la règle active
    const activeOffsets = normalizeAlertOffsets(rule.offsetsDays);
    if (!activeOffsets.includes(existing.offsetDays)) {
      const prevStatus = existing.status;
      const reason = `OFFSET_J-${existing.offsetDays}_RETIRE_DE_LA_REGLE`;
      existing.status = 'CANCELLED';
      existing.cancelledAt = technicalTimestampIso;
      existing.cancelledByMatricule = 'SYS-ALERTS-ENGINE';
      existing.cancelledByNom = 'Moteur Alertes QualiTrack';
      existing.cancelledByRole = 'SYSTEME_MOTEUR';
      existing.cancelledReason = reason;
      existing.updatedAt = technicalTimestampIso;
      existing.history.push(
        makeEngineEvent({
          alertId: existing.id,
          eventIndex: existing.history.length + 1,
          eventType: 'CANCELLED_OFFSET_REMOVED',
          occurredAt: technicalTimestampIso,
          referenceDateYmd,
          previousStatus: prevStatus,
          newStatus: 'CANCELLED',
          reason,
          comment: `Jalon J-${existing.offsetDays} retiré de la règle ${rule.code} v${rule.version}.`
        })
      );
      nextAlertsMap.set(existing.functionalKey, existing);
      toAutoCancel.push(existing);
      continue;
    }

    // Cas F : Alerte toujours applicable (ACTIVE ou ACKNOWLEDGED)
    // IMPORTANT : L'acquittement ne bloque JAMAIS la mise à jour de la sévérité !
    const { severity: nextSeverity, daysUntilDue: nextDaysUntilDue } = computeAlertSeverity({
      dueDateYmd: existing.dueDate,
      expirationDateYmd: candidate.expirationDate,
      referenceDateYmd,
      seuilRetardJours: rule.seuilRetardJours
    });

    const severityChanged = existing.severity !== nextSeverity;
    const daysChanged = existing.daysUntilDue !== nextDaysUntilDue;
    const rolesChanged = !arraysEqual(existing.assignedRoles, rule.rolesDestinataires);
    const scopeChanged = existing.visibilityScope !== rule.perimetreVisibilite;
    const expChanged = (existing.expirationDate || '') !== (candidate.expirationDate || '');

    // Synchronisation douce de l'affichage (sans recréer l'alerte ni déclencher de faux événement métier)
    const displayChanged =
      existing.personDisplayName !== candidate.personDisplayName ||
      (existing.equipe || '') !== (candidate.equipe || '') ||
      (existing.segment || '') !== (candidate.segment || '');

    if (severityChanged || daysChanged || rolesChanged || scopeChanged || expChanged || displayChanged) {
      const prevSeverity = existing.severity;
      existing.severity = nextSeverity;
      existing.daysUntilDue = nextDaysUntilDue;
      existing.lastEvaluatedReferenceDateYmd = referenceDateYmd;
      existing.assignedRoles = [...rule.rolesDestinataires];
      existing.visibilityScope = rule.perimetreVisibilite;
      existing.expirationDate = candidate.expirationDate;
      existing.personDisplayName = candidate.personDisplayName;
      existing.equipe = candidate.equipe;
      existing.segment = candidate.segment;
      existing.updatedAt = technicalTimestampIso;

      if (severityChanged) {
        existing.history.push(
          makeEngineEvent({
            alertId: existing.id,
            eventIndex: existing.history.length + 1,
            eventType: 'SEVERITY_CHANGED',
            occurredAt: technicalTimestampIso,
            referenceDateYmd,
            previousSeverity: prevSeverity,
            newSeverity: nextSeverity,
            comment: `Évolution de sévérité calculée au ${referenceDateYmd} (${prevSeverity} -> ${nextSeverity}, écart ${nextDaysUntilDue}j).`
          })
        );
      }

      nextAlertsMap.set(existing.functionalKey, existing);
      toUpdate.push(existing);
    } else {
      nextAlertsMap.set(existing.functionalKey, existing);
      unchangedIds.push(existing.id);
    }
  }

  // 2. Créer les nouvelles alertes déclenchées (aucun doublon si functionalKey déjà présente)
  for (const candidate of candidates) {
    if (!candidate.inScope || candidate.isSatisfied || !candidate.dueDate) continue;
    if (!isValidBusinessDate(candidate.dueDate)) continue;

    const rule = ruleByTarget.get(candidate.targetType);
    if (!rule || !rule.active) continue;

    const offsets = normalizeAlertOffsets(rule.offsetsDays);
    const { severity, daysUntilDue } = computeAlertSeverity({
      dueDateYmd: candidate.dueDate,
      expirationDateYmd: candidate.expirationDate,
      referenceDateYmd,
      seuilRetardJours: rule.seuilRetardJours
    });

    const sourceFingerprint = buildAlertSourceFingerprint(candidate);

    for (const offsetDays of offsets) {
      // Déclenchement uniquement à partir de (dueDate - offsetDays)
      if (daysUntilDue > offsetDays) continue;

      const functionalKey = buildAlertFunctionalKey({
        targetType: candidate.targetType,
        targetId: candidate.targetId,
        dueDate: candidate.dueDate,
        offsetDays,
        cycleVersion: candidate.cycleVersion
      });

      // Idempotence stricte : ne recrée jamais une alerte existante (ACTIVE, ACKNOWLEDGED, RESOLVED ou CANCELLED)
      if (nextAlertsMap.has(functionalKey)) continue;

      const scheduledNotificationDate = addBusinessDays(candidate.dueDate, -offsetDays);
      const alertId = `alrt-${computeAlertFingerprint(functionalKey)}-${offsetDays}`;

      const created: CompetencyAlert = {
        id: alertId,
        functionalKey,
        ruleId: rule.id,
        ruleCode: rule.code,
        ruleVersion: rule.version,
        targetType: candidate.targetType,
        targetId: candidate.targetId,
        population: candidate.population,
        recrueId: candidate.recrueId,
        employeeId: candidate.employeeId,
        personDisplayName: candidate.personDisplayName,
        personMatricule: candidate.personMatricule,
        siteId: candidate.siteId,
        equipe: candidate.equipe,
        segment: candidate.segment,
        workstationId: candidate.workstationId,
        workstationCode: candidate.workstationCode,
        workstationLabel: candidate.workstationLabel,
        competencyId: candidate.competencyId,
        competencyCode: candidate.competencyCode,
        competencyLabel: candidate.competencyLabel,
        qualificationId: candidate.qualificationId,
        assessmentId: candidate.assessmentId,
        requalification90JId: candidate.requalification90JId,
        cycleVersion: candidate.cycleVersion,
        sourceFingerprint,
        dueDate: candidate.dueDate,
        expirationDate: candidate.expirationDate,
        offsetDays,
        scheduledNotificationDate,
        detectedAt: technicalTimestampIso,
        lastEvaluatedReferenceDateYmd: referenceDateYmd,
        daysUntilDue,
        status: 'ACTIVE',
        severity,
        assignedRoles: [...rule.rolesDestinataires],
        visibilityScope: rule.perimetreVisibilite,
        history: [
          makeEngineEvent({
            alertId,
            eventIndex: 1,
            eventType: 'CREATED',
            occurredAt: technicalTimestampIso,
            referenceDateYmd,
            newStatus: 'ACTIVE',
            newSeverity: severity,
            comment: `Alerte interne créée (règle ${rule.code} v${rule.version}, jalon J-${offsetDays}, échéance ${candidate.dueDate}).`
          })
        ],
        mentionDemonstration: ALERTS_DEMO_NOTICE.fr,
        updatedAt: technicalTimestampIso
      };

      nextAlertsMap.set(functionalKey, created);
      toCreate.push(created);
    }
  }

  // Tri déterministe : ouvertes d'abord (OVERDUE > DUE > WARNING > INFO), puis par échéance croissante
  const severityRank: Record<AlertSeverity, number> = {
    OVERDUE: 0,
    DUE: 1,
    WARNING: 2,
    INFO: 3
  };
  const statusRank: Record<CompetencyAlert['status'], number> = {
    ACTIVE: 0,
    ACKNOWLEDGED: 1,
    RESOLVED: 2,
    CANCELLED: 3
  };

  const nextAlerts = Array.from(nextAlertsMap.values()).sort((a, b) => {
    const sDiff = statusRank[a.status] - statusRank[b.status];
    if (sDiff !== 0) return sDiff;
    const sevDiff = severityRank[a.severity] - severityRank[b.severity];
    if (sevDiff !== 0) return sevDiff;
    if (a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
    if (a.offsetDays !== b.offsetDays) return a.offsetDays - b.offsetDays;
    return a.id.localeCompare(b.id);
  });

  return {
    referenceDateYmd,
    technicalTimestampIso,
    toCreate,
    toUpdate,
    toAutoResolve,
    toAutoCancel,
    unchangedIds,
    anomalies,
    nextAlerts
  };
}

// ============================================================================
// 6. FILTRAGE, VISIBILITÉ SIMULÉE, KPI ET EXPORT CSV (SANS CIN)
// ============================================================================

export function filterCompetencyAlerts(
  alerts: CompetencyAlert[],
  criteria: AlertFilterCriteria
): CompetencyAlert[] {
  const searchNorm = (criteria.search || '').trim().toLowerCase();

  return alerts.filter((a) => {
    if (criteria.siteId && criteria.siteId !== 'ALL' && a.siteId !== criteria.siteId) {
      return false;
    }
    if (criteria.population && criteria.population !== 'ALL' && a.population !== criteria.population) {
      return false;
    }
    if (criteria.equipe && criteria.equipe !== 'ALL' && (a.equipe || '') !== criteria.equipe) {
      return false;
    }
    if (criteria.segment && criteria.segment !== 'ALL' && (a.segment || '') !== criteria.segment) {
      return false;
    }
    if (
      criteria.workstationId &&
      criteria.workstationId !== 'ALL' &&
      (a.workstationId || '') !== criteria.workstationId
    ) {
      return false;
    }
    if (criteria.targetType && criteria.targetType !== 'ALL' && a.targetType !== criteria.targetType) {
      return false;
    }
    if (criteria.severity && criteria.severity !== 'ALL' && a.severity !== criteria.severity) {
      return false;
    }
    if (criteria.status && criteria.status !== 'ALL') {
      if (criteria.status === 'OPEN') {
        if (a.status !== 'ACTIVE' && a.status !== 'ACKNOWLEDGED') return false;
      } else if (a.status !== criteria.status) {
        return false;
      }
    }
    if (
      criteria.recipientRole &&
      criteria.recipientRole !== 'ALL' &&
      !a.assignedRoles.includes(criteria.recipientRole)
    ) {
      return false;
    }
    // Simulation de visibilité par rôle (ADMIN et DRH_DIRECTION voient tout en démo ; les autres voient les alertes qui leur sont adressées)
    if (
      criteria.restrictToSimulatedRole &&
      criteria.restrictToSimulatedRole !== 'ADMIN' &&
      criteria.restrictToSimulatedRole !== 'DRH_DIRECTION' &&
      !a.assignedRoles.includes(criteria.restrictToSimulatedRole)
    ) {
      return false;
    }

    if (criteria.period && criteria.period !== 'ALL') {
      if (criteria.period === 'OVERDUE' && a.daysUntilDue >= 0) return false;
      if (criteria.period === 'TODAY' && a.daysUntilDue !== 0) return false;
      if (criteria.period === 'NEXT_7_DAYS' && (a.daysUntilDue < 0 || a.daysUntilDue > 7)) {
        return false;
      }
      if (criteria.period === 'NEXT_15_DAYS' && (a.daysUntilDue < 0 || a.daysUntilDue > 15)) {
        return false;
      }
      if (criteria.period === 'NEXT_30_DAYS' && (a.daysUntilDue < 0 || a.daysUntilDue > 30)) {
        return false;
      }
    }

    if (searchNorm) {
      const hay = [
        a.personDisplayName,
        a.personMatricule || '',
        a.workstationCode || '',
        a.workstationLabel || '',
        a.competencyCode || '',
        a.competencyLabel || '',
        a.ruleCode,
        a.segment || '',
        a.equipe || ''
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(searchNorm)) return false;
    }

    return true;
  });
}

export function computeAlertsKpis(
  alerts: CompetencyAlert[],
  anomaliesCount: number
): AlertsKpiSummary {
  const open = alerts.filter((a) => a.status === 'ACTIVE' || a.status === 'ACKNOWLEDGED');
  return {
    totalActive: open.length,
    soonDue: open.filter((a) => a.severity === 'WARNING' || a.severity === 'INFO').length,
    dueToday: open.filter((a) => a.severity === 'DUE').length,
    overdue: open.filter((a) => a.severity === 'OVERDUE').length,
    acknowledgedUnresolved: alerts.filter((a) => a.status === 'ACKNOWLEDGED').length,
    anomaliesCount,
    resolvedCount: alerts.filter((a) => a.status === 'RESOLVED').length,
    cancelledCount: alerts.filter((a) => a.status === 'CANCELLED').length
  };
}

/**
 * Exporte les alertes filtrées au format CSV UTF-8 (séparateur « ; ») pour suivi interne.
 * GARANTIE CONFIDENTIALITÉ : aucun CIN, aucun téléphone, aucune adresse, aucune date de naissance.
 * Protection anti-injection de formules Excel incluse via `serializeCsv`.
 */
export function exportAlertsToCsv(
  alerts: CompetencyAlert[],
  siteCodeById: Record<string, string> = {}
): string {
  const headers = [
    'alertId',
    'population',
    'targetType',
    'personne',
    'matricule',
    'site',
    'equipe',
    'segment',
    'posteCode',
    'competenceCode',
    'echeance',
    'joursEcart',
    'jalonJours',
    'severite',
    'statut',
    'rolesDestinataires',
    'regleCode',
    'regleVersion',
    'acquitteePar',
    'acquitteeLe',
    'resoluePar',
    'resolueMotif',
    'mention'
  ];

  const rows = alerts.map((a) => [
    a.id,
    a.population,
    a.targetType,
    a.personDisplayName,
    a.personMatricule || '',
    siteCodeById[a.siteId] || a.siteId,
    a.equipe || '',
    a.segment || '',
    a.workstationCode || '',
    a.competencyCode || '',
    a.dueDate,
    a.daysUntilDue,
    `J-${a.offsetDays}`,
    a.severity,
    a.status,
    a.assignedRoles.join(', '),
    a.ruleCode,
    a.ruleVersion,
    a.acknowledgedByNom || '',
    a.acknowledgedAt || '',
    a.resolvedByNom || '',
    a.resolutionReason || '',
    ALERTS_DEMO_NOTICE.fr
  ]);

  return serializeCsv(headers, rows, {
    delimiter: ';',
    includeBom: false,
    lineEnding: '\n',
    columnRoles: [
      'identifier',
      'identifier',
      'identifier',
      'text',
      'identifier',
      'identifier',
      'text',
      'text',
      'identifier',
      'identifier',
      'date_iso',
      'number',
      'identifier',
      'identifier',
      'identifier',
      'text',
      'identifier',
      'number',
      'text',
      'date_iso',
      'text',
      'text',
      'text'
    ]
  });
}

export const CompetencyAlertsEngine = {
  addBusinessDays,
  computeAlertFingerprint,
  createDefaultProvisionalAlertRules,
  normalizeAlertOffsets,
  buildAlertFunctionalKey,
  buildAlertSourceFingerprint,
  computeAlertSeverity,
  buildRecruitRequalificationAlertCandidates,
  buildEmployeeAlertCandidatesFromPhase5,
  computeCompetencyAlertsSyncPlan,
  filterCompetencyAlerts,
  computeAlertsKpis,
  exportAlertsToCsv
};
