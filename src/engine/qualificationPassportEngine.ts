/**
 * LEONI QualiTrack - Moteur Pur du Passeport de Qualification (Phase 3B)
 *
 * GARANTIES ARCHITECTURALES :
 * - 100 % pur et déterministe : aucun accès à localStorage, React, Date.now(), Math.random() ou repositoryInstance.
 * - SOURCE UNIQUE : `buildPassportViewModelFromSnapshot` lit EXCLUSIVEMENT le `QualificationDecisionSnapshot`
 *   sélectionné et son `passportReadySummary`. Il n'accepte ni `Recruit`, ni `CarreMagiqueSheet`,
 *   ni `RoleValidationRecord[]` en entrée, rendant techniquement impossible tout recalcul silencieux
 *   ou toute fuite de données actuelles du dossier dans un passeport historique.
 * - COURBE HONNÊTE : n'invente jamais de points intermédiaires ni de date du jour ; conserve les vrais zéros
 *   et laisse les périodes non évaluées à `null` (trous visuels, jamais convertis en 0).
 * - INTÉGRITÉ TECHNIQUE : vérifie la cohérence du hash technique non cryptographique et de la structure
 *   sans jamais altérer l'instantané ni présenter le checksum comme une preuve d'authenticité.
 */

import {
  CarreMagiqueSheet,
  DEMO_VISA_NOTICE,
  DecisionValidationResult,
  PassportLearningCurveModel,
  PassportLearningObservation,
  PassportVersionOption,
  PassportVersionStatus,
  PracticalExerciseAttempt,
  ProductionQualificationStatus,
  QualificationDecisionSnapshot,
  QualificationEligibilityResult,
  QualificationPassportViewModel,
  Recruit,
  RoleValidationRecord,
  SnapshotIntegrityVerificationResult,
  TECHNICAL_INTEGRITY_HASH_NOTICE,
  Workstation
} from '../types';
import {
  computeTechnicalIntegrityHash,
  maskCinForSnapshot,
  resolveRecruitLifecycleAndQualification
} from './qualificationEligibilityEngine';

export const PASSPORT_TECHNICAL_HASH_NOTICE = {
  fr: 'Empreinte d’intégrité technique – ne constitue pas une signature électronique ni une preuve d’authenticité.',
  en: 'Technical integrity fingerprint – does not constitute an electronic signature or proof of authenticity.',
  ar: 'بصمة سلامة تقنية – لا تُعد توقيعاً إلكترونياً ولا دليلاً على الأصالة.'
} as const;

export const PASSPORT_DEMO_VISAS_NOTICE = {
  fr: 'Visas de démonstration non authentifiés',
  en: 'Unauthenticated demonstration visas',
  ar: 'تأشيرات تجريبية غير مصادق عليها'
} as const;

export const PASSPORT_DRAFT_WATERMARK = {
  fr: 'BROUILLON – NON VALIDÉ',
  en: 'DRAFT – NOT VALIDATED',
  ar: 'مسودة – غير مصادق عليها'
} as const;

export const PASSPORT_INSUFFICIENT_CURVE_NOTICE = {
  fr: 'Historique insuffisant pour tracer la courbe',
  en: 'Insufficient history to plot the curve',
  ar: 'السجل غير كافٍ لرسم المنحنى'
} as const;

export const PASSPORT_INTEGRITY_WARNING_TITLE = {
  fr: 'Cohérence technique à vérifier',
  en: 'Technical consistency to verify',
  ar: 'يجب التحقق من التناسق التقني'
} as const;

/**
 * Vérifie la cohérence technique d'un instantané immuable SANS JAMAIS le modifier.
 * Prend en compte de façon légitime les réouvertures (`statutSnapshot`, `reouvertureEvents`)
 * ajoutées après la création de l'instantané.
 */
export function verifyQualificationSnapshotIntegrity(
  snapshot: QualificationDecisionSnapshot
): SnapshotIntegrityVerificationResult {
  const anomaliesFr: string[] = [];
  const anomaliesEn: string[] = [];
  const anomaliesAr: string[] = [];

  // Reconstituer la base canonique d'origine sans altérer l'ordre des clés ni l'objet source
  const { empreinteIntegriteTechnique: recordedHash, ...rest } = snapshot;
  const canonicalBase = {
    ...rest,
    statutSnapshot: 'ACTIF' as const,
    reouvertureEvents: []
  };

  const expectedHash = computeTechnicalIntegrityHash(canonicalBase);
  const hashMatches = Boolean(recordedHash) && recordedHash === expectedHash;

  if (!hashMatches) {
    anomaliesFr.push(
      `L’empreinte technique enregistrée (${recordedHash || 'absente'}) ne correspond pas à l’empreinte recalculée (${expectedHash}).`
    );
    anomaliesEn.push(
      `Recorded technical fingerprint (${recordedHash || 'missing'}) does not match recomputed fingerprint (${expectedHash}).`
    );
    anomaliesAr.push(
      `البصمة التقنية المسجلة (${recordedHash || 'غير موجودة'}) لا تطابق البصمة المعاد حسابها (${expectedHash}).`
    );
  }

  // Vérifications structurelles internes (exclusivement sur l'instantané)
  if (!snapshot.passportReadySummary || !snapshot.passportReadySummary.estPretPourPasseport3B) {
    anomaliesFr.push('Bloc passportReadySummary absent ou non marqué prêt pour le passeport.');
    anomaliesEn.push('Missing or unready passportReadySummary block.');
    anomaliesAr.push('ملخص الجواز غير موجود أو غير مكتمل.');
  }

  if (snapshot.passportReadySummary) {
    if (snapshot.passportReadySummary.versionDecision !== snapshot.versionDecision) {
      anomaliesFr.push(
        `Incohérence de version entre l’instantané (v${snapshot.versionDecision}) et passportReadySummary (v${snapshot.passportReadySummary.versionDecision}).`
      );
      anomaliesEn.push(
        `Version mismatch between snapshot (v${snapshot.versionDecision}) and passportReadySummary (v${snapshot.passportReadySummary.versionDecision}).`
      );
      anomaliesAr.push('عدم تطابق رقم النسخة بين اللقطة وملخص الجواز.');
    }

    if (snapshot.passportReadySummary.dateDecision !== snapshot.dateDecision) {
      anomaliesFr.push('Incohérence de date de décision entre l’instantané et passportReadySummary.');
      anomaliesEn.push('Decision date mismatch between snapshot and passportReadySummary.');
      anomaliesAr.push('عدم تطابق تاريخ القرار بين اللقطة وملخص الجواز.');
    }

    if (
      snapshot.passportReadySummary.statutAffichageQualification !==
      snapshot.statutQualificationProduction
    ) {
      anomaliesFr.push(
        'Incohérence du statut de qualification production entre l’instantané et passportReadySummary.'
      );
      anomaliesEn.push(
        'Production qualification status mismatch between snapshot and passportReadySummary.'
      );
      anomaliesAr.push('عدم تطابق حالة التأهيل الإنتاجي بين اللقطة وملخص الجواز.');
    }
  }

  if (snapshot.decisionHumaine?.decision !== snapshot.decisionProduction) {
    anomaliesFr.push(
      'Incohérence entre decisionProduction et decisionHumaine.decision.'
    );
    anomaliesEn.push(
      'Mismatch between decisionProduction and decisionHumaine.decision.'
    );
    anomaliesAr.push('عدم تطابق بين قرار الإنتاج والقرار البشري المسجل.');
  }

  if (
    snapshot.decisionProduction === 'QUALIFIEE_PRODUCTION' &&
    snapshot.statutQualificationProduction !== 'QUALIFIEE_PRODUCTION'
  ) {
    anomaliesFr.push(
      'La décision est QUALIFIEE_PRODUCTION mais statutQualificationProduction diffère.'
    );
    anomaliesEn.push(
      'Decision is QUALIFIEE_PRODUCTION but statutQualificationProduction differs.'
    );
    anomaliesAr.push('القرار هو مؤهل للإنتاج لكن حالة التأهيل مختلفة.');
  }

  if (
    !snapshot.operateurResume?.cinMasquee ||
    !snapshot.operateurResume.cinMasquee.includes('*')
  ) {
    anomaliesFr.push('Le champ CIN de l’instantané ne respecte pas le format masqué attendu.');
    anomaliesEn.push('Snapshot CIN field does not follow the expected masked format.');
    anomaliesAr.push('رقم البطاقة الوطنية في اللقطة لا يحترم صيغة الإخفاء المطلوبة.');
  }

  const structuralChecksOk = anomaliesFr.length === (hashMatches ? 0 : 1);
  const isTechnicallyCoherent = hashMatches && anomaliesFr.length === 0;

  return {
    isTechnicallyCoherent,
    hashMatches,
    structuralChecksOk,
    expectedHash,
    recordedHash: recordedHash || '',
    anomaliesFr,
    anomaliesEn,
    anomaliesAr,
    warningTitleFr: isTechnicallyCoherent ? undefined : PASSPORT_INTEGRITY_WARNING_TITLE.fr,
    warningTitleEn: isTechnicallyCoherent ? undefined : PASSPORT_INTEGRITY_WARNING_TITLE.en,
    warningTitleAr: isTechnicallyCoherent ? undefined : PASSPORT_INTEGRITY_WARNING_TITLE.ar,
    technicalHashDisclaimerFr: PASSPORT_TECHNICAL_HASH_NOTICE.fr,
    technicalHashDisclaimerEn: PASSPORT_TECHNICAL_HASH_NOTICE.en,
    technicalHashDisclaimerAr: PASSPORT_TECHNICAL_HASH_NOTICE.ar
  };
}

/**
 * Détermine le statut d'une version de décision parmi l'ensemble des instantanés d'un dossier.
 */
export function resolveSnapshotVersionStatus(
  snapshot: QualificationDecisionSnapshot,
  allSnapshotsForRecruit: QualificationDecisionSnapshot[]
): PassportVersionStatus {
  const maxVersion = allSnapshotsForRecruit.reduce(
    (max, s) => Math.max(max, s.versionDecision),
    snapshot.versionDecision
  );

  if (
    snapshot.statutQualificationProduction === 'SUSPENDUE' ||
    snapshot.statutQualificationProduction === 'EXPIREE'
  ) {
    return 'REVOQUEE';
  }
  if (snapshot.statutSnapshot === 'REOUVERT_OU_ANNULE' || snapshot.reouvertureEvents.length > 0) {
    return 'ROUVERTE';
  }
  if (snapshot.versionDecision < maxVersion) {
    return 'REMPLACEE';
  }
  return 'ACTIVE';
}

/**
 * Construit la liste ordonnée des versions sélectionnables (de la plus récente à la plus ancienne).
 */
export function classifySnapshotVersions(
  snapshotsForRecruit: QualificationDecisionSnapshot[]
): PassportVersionOption[] {
  const sorted = [...snapshotsForRecruit].sort((a, b) => b.versionDecision - a.versionDecision);
  return sorted.map((snap) => ({
    snapshotId: snap.id,
    versionDecision: snap.versionDecision,
    dateDecision: snap.dateDecision,
    decisionProduction: snap.decisionProduction,
    statutQualificationProduction: snap.statutQualificationProduction,
    statutVersion: resolveSnapshotVersionStatus(snap, sorted),
    workstationCode: snap.passportReadySummary?.posteCode || snap.workstationCode,
    workstationIntitule: snap.passportReadySummary?.posteIntitule || snap.workstationIntitule,
    workstationNature: snap.passportReadySummary?.posteNature || snap.workstationNature,
    auteurDecisionNom: snap.decisionHumaine.decideParNom,
    auteurDecisionRole: snap.decisionHumaine.decideParRole,
    avecDerogation: Boolean(snap.derogation?.estDerogation),
    reouverturesCount: snap.reouvertureEvents.length
  }));
}

/**
 * Sélectionne par défaut la dernière décision applicable (active en priorité, sinon dernière version).
 */
export function selectDefaultPassportSnapshot(
  snapshotsForRecruit: QualificationDecisionSnapshot[]
): QualificationDecisionSnapshot | null {
  if (!snapshotsForRecruit || snapshotsForRecruit.length === 0) return null;
  const sorted = [...snapshotsForRecruit].sort((a, b) => b.versionDecision - a.versionDecision);
  const latestActive = sorted.find(
    (s) => s.statutSnapshot === 'ACTIF' && s.reouvertureEvents.length === 0
  );
  return latestActive || sorted[0];
}

/**
 * Extrait les observations datées RÉELLES pour la courbe d'apprentissage exclusivement à partir
 * des données figées dans l'instantané.
 *
 * RÈGLES STRICTES :
 * - N'invente aucun point intermédiaire.
 * - N'ajoute jamais la date du jour.
 * - Conserve les vraies valeurs 0 (0 !== null).
 * - Laisse les périodes sans mesure à null (jamais remplacées par 0).
 */
export function buildLearningCurveModel(
  frozenObservations: PassportLearningObservation[] | undefined,
  pratiquesRetenuesSnapshot: QualificationDecisionSnapshot['pratiquesRetenuesSnapshot']
): PassportLearningCurveModel {
  const byDate = new Map<string, PassportLearningObservation>();

  // 1. Observations chronologiques explicitement figées dans l'instantané
  if (Array.isArray(frozenObservations)) {
    for (const obs of frozenObservations) {
      if (!obs || !obs.date || obs.date.trim().length < 10) continue;
      const day = obs.date.slice(0, 10);
      const existing = byDate.get(day);
      if (!existing) {
        byDate.set(day, {
          date: day,
          source: obs.source,
          libelleFr: obs.libelleFr,
          libelleEn: obs.libelleEn,
          libelleAr: obs.libelleAr,
          scoreCarreMagiquePourcent:
            typeof obs.scoreCarreMagiquePourcent === 'number' &&
            Number.isFinite(obs.scoreCarreMagiquePourcent)
              ? obs.scoreCarreMagiquePourcent
              : null,
          scorePratiquePourcent:
            typeof obs.scorePratiquePourcent === 'number' &&
            Number.isFinite(obs.scorePratiquePourcent)
              ? obs.scorePratiquePourcent
              : null,
          completudePourcent:
            typeof obs.completudePourcent === 'number' && Number.isFinite(obs.completudePourcent)
              ? obs.completudePourcent
              : null,
          nombreDefautsJour:
            typeof obs.nombreDefautsJour === 'number' && Number.isFinite(obs.nombreDefautsJour)
              ? obs.nombreDefautsJour
              : null
        });
      } else {
        // Fusion honnête sur la même date réelle sans écraser une vraie valeur (y compris 0)
        byDate.set(day, {
          ...existing,
          libelleFr:
            existing.libelleFr === obs.libelleFr
              ? existing.libelleFr
              : `${existing.libelleFr} · ${obs.libelleFr}`,
          libelleEn:
            existing.libelleEn === obs.libelleEn
              ? existing.libelleEn
              : `${existing.libelleEn} · ${obs.libelleEn}`,
          libelleAr:
            existing.libelleAr === obs.libelleAr
              ? existing.libelleAr
              : `${existing.libelleAr} · ${obs.libelleAr}`,
          scoreCarreMagiquePourcent:
            typeof obs.scoreCarreMagiquePourcent === 'number'
              ? obs.scoreCarreMagiquePourcent
              : existing.scoreCarreMagiquePourcent,
          scorePratiquePourcent:
            typeof obs.scorePratiquePourcent === 'number'
              ? obs.scorePratiquePourcent
              : existing.scorePratiquePourcent,
          completudePourcent:
            typeof obs.completudePourcent === 'number'
              ? obs.completudePourcent
              : existing.completudePourcent,
          nombreDefautsJour:
            typeof obs.nombreDefautsJour === 'number'
              ? obs.nombreDefautsJour
              : existing.nombreDefautsJour
        });
      }
    }
  }

  // 2. Si aucune observation pratique n'était déjà capturée dans observationsChronologiques,
  //    extraire les tentatives pratiques datées figées dans `pratiquesRetenuesSnapshot`
  if (Array.isArray(pratiquesRetenuesSnapshot)) {
    for (const p of pratiquesRetenuesSnapshot) {
      if (!p.dateCloture || p.dateCloture.trim().length < 10) continue;
      if (typeof p.scoreMoyenIndicatifPourcent !== 'number') continue;
      const day = p.dateCloture.slice(0, 10);
      const existing = byDate.get(day);
      if (!existing) {
        byDate.set(day, {
          date: day,
          source: 'EXERCICE_PRATIQUE',
          libelleFr: `Exercice pratique ${p.exerciseCode || p.exerciseFamily}`,
          libelleEn: `Practical exercise ${p.exerciseCode || p.exerciseFamily}`,
          libelleAr: `تمرين عملي ${p.exerciseCode || p.exerciseFamily}`,
          scoreCarreMagiquePourcent: null,
          scorePratiquePourcent: p.scoreMoyenIndicatifPourcent,
          completudePourcent: null,
          nombreDefautsJour: null
        });
      } else if (existing.scorePratiquePourcent === null) {
        byDate.set(day, {
          ...existing,
          scorePratiquePourcent: p.scoreMoyenIndicatifPourcent
        });
      }
    }
  }

  const rows = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));

  const cmCount = rows.filter((r) => typeof r.scoreCarreMagiquePourcent === 'number').length;
  const prCount = rows.filter((r) => typeof r.scorePratiquePourcent === 'number').length;
  const compCount = rows.filter((r) => typeof r.completudePourcent === 'number').length;

  // Au moins 2 points datés contenant au moins une métrique numérique (0 inclus) pour tracer une courbe
  const rowsWithAnyMetric = rows.filter(
    (r) =>
      typeof r.scoreCarreMagiquePourcent === 'number' ||
      typeof r.scorePratiquePourcent === 'number' ||
      typeof r.completudePourcent === 'number'
  );
  const hasEnoughData = rowsWithAnyMetric.length >= 2;

  return {
    hasEnoughData,
    pointsCount: rowsWithAnyMetric.length,
    insufficientHistoryMessageFr: PASSPORT_INSUFFICIENT_CURVE_NOTICE.fr,
    insufficientHistoryMessageEn: PASSPORT_INSUFFICIENT_CURVE_NOTICE.en,
    insufficientHistoryMessageAr: PASSPORT_INSUFFICIENT_CURVE_NOTICE.ar,
    series: {
      carreMagique: {
        unit: '%',
        labelFr: 'Score Carré Magique (%)',
        labelEn: 'Magic Square Score (%)',
        labelAr: 'معدل المربع السحري (%)',
        validPointsCount: cmCount
      },
      pratique: {
        unit: '%',
        labelFr: 'Score exercices pratiques (%)',
        labelEn: 'Practical Exercises Score (%)',
        labelAr: 'معدل التمارين العملية (%)',
        validPointsCount: prCount
      },
      completude: {
        unit: '%',
        labelFr: 'Complétude évaluation (%)',
        labelEn: 'Evaluation Completeness (%)',
        labelAr: 'اكتمال التقييم (%)',
        validPointsCount: compCount
      }
    },
    rows
  };
}

/**
 * Extrait les observations chronologiques réelles au moment de la création d'un instantané
 * (utilisé exclusivement à l'enregistrement de la décision, jamais après coup).
 */
export function extractRealChronologicalObservationsForSnapshot(params: {
  sheet: CarreMagiqueSheet | null;
  practicalAttempts: PracticalExerciseAttempt[];
}): PassportLearningObservation[] {
  const { sheet, practicalAttempts } = params;
  const byDate = new Map<string, PassportLearningObservation>();

  // 1. Critères Carré Magique ayant une date réelle (`evaluatedAt` ou `dateValidation`)
  if (sheet) {
    const p123 = sheet.criteres.filter(
      (c) => c.phase === 'PHASE_1' || c.phase === 'PHASE_2' || c.phase === 'PHASE_3'
    );
    const totalCoeff = p123.reduce((acc, c) => acc + c.coefficient, 0);
    const totalCriteria = p123.length;

    const datedCriteria = p123
      .map((c) => {
        const rawDate = c.evaluatedAt || c.dateValidation;
        const day = rawDate && rawDate.length >= 10 ? rawDate.slice(0, 10) : null;
        return { crit: c, day };
      })
      .filter((item): item is { crit: CarreMagiqueSheet['criteres'][number]; day: string } =>
        Boolean(item.day)
      );

    const distinctDays = Array.from(new Set(datedCriteria.map((d) => d.day))).sort();

    for (const day of distinctDays) {
      const upToDay = datedCriteria.filter((d) => d.day <= day);
      const evaluated = upToDay.filter(
        (d) => typeof d.crit.niveauEvaluation === 'number' && Number.isFinite(d.crit.niveauEvaluation)
      );
      if (evaluated.length === 0) continue;

      const weightedSum = evaluated.reduce(
        (acc, d) => acc + d.crit.coefficient * ((d.crit.niveauEvaluation as number) / 100),
        0
      );
      const scorePct =
        totalCoeff > 0 ? Math.round((weightedSum / totalCoeff) * 100) : 0;
      const completudePct =
        totalCriteria > 0 ? Math.round((evaluated.length / totalCriteria) * 100) : 0;

      byDate.set(day, {
        date: day,
        source: 'CARRE_MAGIQUE',
        libelleFr: `Évaluation Carré Magique (${evaluated.length}/${totalCriteria} critères)`,
        libelleEn: `Magic Square evaluation (${evaluated.length}/${totalCriteria} criteria)`,
        libelleAr: `تقييم المربع السحري (${evaluated.length}/${totalCriteria})`,
        scoreCarreMagiquePourcent: scorePct,
        scorePratiquePourcent: null,
        completudePourcent: completudePct,
        nombreDefautsJour: null
      });
    }

    // 2. Jours de suivi réellement pointés (pour tracer les défauts sans inventer de % Carré Magique)
    const recordedDays = (sheet.suiviJours || []).filter(
      (d) =>
        d.date &&
        d.date.length >= 10 &&
        (Boolean(d.horodatage) ||
          Boolean(d.pointeParMatricule) ||
          d.nombreDefauts > 0 ||
          d.alertePokaYokeDeclenchee)
    );
    for (const dayRec of recordedDays) {
      const day = dayRec.date.slice(0, 10);
      const existing = byDate.get(day);
      if (existing) {
        byDate.set(day, {
          ...existing,
          nombreDefautsJour: dayRec.nombreDefauts
        });
      }
      // Note : si aucun score Carré Magique ni pratique n'a été mesuré ce jour,
      // on ne crée pas de faux point % à 0 pour la courbe.
    }
  }

  // 3. Tentatives pratiques clôturées ayant une date réelle `dateCloture`
  const closedAttempts = practicalAttempts
    .filter(
      (a) =>
        a.statut === 'COMPLETE' &&
        Boolean(a.dateCloture) &&
        typeof a.resumeCalcul.scoreMoyenIndicatifPourcent === 'number'
    )
    .sort((a, b) => (a.dateCloture || '').localeCompare(b.dateCloture || ''));

  for (const attempt of closedAttempts) {
    const day = attempt.dateCloture!.slice(0, 10);
    const score = attempt.resumeCalcul.scoreMoyenIndicatifPourcent!;
    const existing = byDate.get(day);
    if (!existing) {
      byDate.set(day, {
        date: day,
        source: 'EXERCICE_PRATIQUE',
        libelleFr: `Exercice pratique ${attempt.definitionSnapshot.code} (v${attempt.versionTentative})`,
        libelleEn: `Practical exercise ${attempt.definitionSnapshot.code} (v${attempt.versionTentative})`,
        libelleAr: `تمرين عملي ${attempt.definitionSnapshot.code}`,
        scoreCarreMagiquePourcent: null,
        scorePratiquePourcent: score,
        completudePourcent: null,
        nombreDefautsJour: null
      });
    } else {
      byDate.set(day, {
        ...existing,
        scorePratiquePourcent: score
      });
    }
  }

  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

function buildProposalVsDecisionDiff(snapshot: QualificationDecisionSnapshot): {
  hasDifference: boolean;
  summaryFr: string;
  summaryEn: string;
  summaryAr: string;
} {
  const proposed = snapshot.propositionCalculee.qualificationProposee;
  const decided = snapshot.decisionHumaine.decision;
  const withDerog = Boolean(snapshot.derogation?.estDerogation);

  if (decided === 'QUALIFIEE_PRODUCTION' && withDerog) {
    return {
      hasDifference: true,
      summaryFr: `Écart tracé : la proposition calculée indiquait « ${proposed} » (qualification sans dérogation impossible) ; la décision humaine a accordé « QUALIFIEE_PRODUCTION » sous dérogation formelle (${snapshot.derogation!.dureeJours} j).`,
      summaryEn: `Recorded divergence: calculated proposal was "${proposed}" (unconditional qualification blocked); human decision granted "QUALIFIEE_PRODUCTION" under formal waiver (${snapshot.derogation!.dureeJours} d).`,
      summaryAr: `فارق مسجل: المقترح المحسوب كان «${proposed}»، وتم منح التأهيل الإنتاجي بقرار بشري واستثناء رسمي (${snapshot.derogation!.dureeJours} يوم).`
    };
  }

  if (decided === 'QUALIFIEE_PRODUCTION' && proposed !== 'PRETE_POUR_DECISION' && proposed !== 'QUALIFIEE_PRODUCTION') {
    return {
      hasDifference: true,
      summaryFr: `Écart constaté : proposition calculée « ${proposed} » vs décision humaine « ${decided} ».`,
      summaryEn: `Divergence noted: calculated proposal "${proposed}" vs human decision "${decided}".`,
      summaryAr: `فارق مسجل: المقترح المحسوب «${proposed}» مقابل القرار البشري «${decided}».`
    };
  }

  if (decided === 'NON_QUALIFIEE' && proposed === 'PRETE_POUR_DECISION') {
    return {
      hasDifference: true,
      summaryFr:
        'Décision humaine plus stricte que la proposition calculée : le dossier était « PRETE_POUR_DECISION » mais le décideur a prononcé « NON_QUALIFIEE ».',
      summaryEn:
        'Human decision stricter than calculated proposal: file was "PRETE_POUR_DECISION" but decider issued "NON_QUALIFIEE".',
      summaryAr:
        'القرار البشري أكثر صرامة من المقترح المحسوب: كان الملف جاهزاً للقرار لكن تم تسجيل «غير مؤهل».'
    };
  }

  return {
    hasDifference: false,
    summaryFr: `Décision humaine cohérente avec la proposition calculée (${proposed} → ${decided}).`,
    summaryEn: `Human decision aligned with calculated proposal (${proposed} → ${decided}).`,
    summaryAr: `القرار البشري متوافق مع المقترح المحسوب (${proposed} ← ${decided}).`
  };
}

/**
 * SOURCE UNIQUE DU PASSEPORT FINAL :
 * Construit le modèle complet du passeport EXCLUSIVEMENT à partir du `QualificationDecisionSnapshot`
 * choisi et de son `passportReadySummary`.
 * Ne reçoit AUCUN objet mutable du dossier (`Recruit`, `CarreMagiqueSheet`, `RoleValidationRecord[]`).
 */
export function buildPassportViewModelFromSnapshot(params: {
  snapshot: QualificationDecisionSnapshot;
  allSnapshotsForRecruit: QualificationDecisionSnapshot[];
  /** Uniquement pour le bandeau informatif HORS IMPRESSION indiquant si le dossier a évolué */
  currentDossierFingerprint?: string | null;
}): QualificationPassportViewModel {
  const { snapshot, allSnapshotsForRecruit, currentDossierFingerprint } = params;

  const sortedVersions = [...allSnapshotsForRecruit].sort(
    (a, b) => b.versionDecision - a.versionDecision
  );
  const latestSnapshot = sortedVersions[0] || snapshot;
  const dossierHasNewerVersion = latestSnapshot.versionDecision > snapshot.versionDecision;
  const dossierHasEvolvedSinceSnapshot =
    dossierHasNewerVersion ||
    Boolean(
      currentDossierFingerprint &&
        snapshot.empreinteDonneesDossier &&
        currentDossierFingerprint !== snapshot.empreinteDonneesDossier
    );

  const statutVersion = resolveSnapshotVersionStatus(snapshot, sortedVersions);
  const integrity = verifyQualificationSnapshotIntegrity(snapshot);

  const summary = snapshot.passportReadySummary;
  const statutParcours = summary?.statutAffichageParcours || snapshot.statutParcours;
  const statutQualification =
    summary?.statutAffichageQualification || snapshot.statutQualificationProduction;

  const contientGrillesEnBrouillon = snapshot.pratiquesRetenuesSnapshot.some(
    (p) => p.statutGrille === 'BROUILLON'
  );

  const learningCurve = buildLearningCurveModel(
    snapshot.carreMagiqueSnapshot.observationsChronologiques,
    snapshot.pratiquesRetenuesSnapshot
  );

  return {
    mode: 'SNAPSHOT_FINAL',
    snapshotId: snapshot.id,
    versionDecision: snapshot.versionDecision,
    statutVersion,
    dossierHasNewerVersion,
    newerVersionNumber: dossierHasNewerVersion ? latestSnapshot.versionDecision : undefined,
    newerSnapshotId: dossierHasNewerVersion ? latestSnapshot.id : undefined,
    dossierHasEvolvedSinceSnapshot,
    integrity,

    sectionA_Identification: {
      nom: snapshot.operateurResume.nom,
      prenom: snapshot.operateurResume.prenom,
      matricule: snapshot.operateurResume.matricule || null,
      cinMasquee: snapshot.operateurResume.cinMasquee,
      siteId: snapshot.siteId,
      siteCode: snapshot.siteCode || null,
      siteNom: snapshot.siteNom || null,
      segment: snapshot.segment || null,
      ligne: snapshot.ligne || null,
      workstationCode: summary?.posteCode || snapshot.workstationCode,
      workstationIntitule: summary?.posteIntitule || snapshot.workstationIntitule,
      workstationNature: summary?.posteNature || snapshot.workstationNature,
      periodeParcours: {
        dateEntree: snapshot.periodeParcoursSnapshot?.dateEntree || null,
        dateAffectation:
          snapshot.periodeParcoursSnapshot?.dateAffectation ||
          snapshot.affectationSnapshot?.dateAffectation ||
          null,
        dateDebutSuivi: snapshot.periodeParcoursSnapshot?.dateDebutSuivi || null,
        dateFinSuivi: snapshot.periodeParcoursSnapshot?.dateFinSuivi || null,
        dateDecision: summary?.dateDecision || snapshot.dateDecision
      },
      decisionId: snapshot.id,
      versionDecision: snapshot.versionDecision
    },

    sectionB_Statuts: {
      statutParcours,
      statutQualificationProduction: statutQualification,
      estParcoursValide: statutParcours === 'PARCOURS_VALIDE',
      estQualifieProduction: statutQualification === 'QUALIFIEE_PRODUCTION',
      estQualificationHistoriqueSansSnapshot: false,
      contientGrillesEnBrouillon,
      echelleEvaluationProvisoire: true,
      dateCibleRequalification90J: summary?.dateCibleRequalification90J || null,
      mentionPrototype:
        summary?.mentionPrototype ||
        'Instantané de décision de démonstration — visas simulés non authentifiés.'
    },

    sectionC_Ecole: {
      joursValides: snapshot.ecoleSnapshot.joursValides,
      joursRequis: snapshot.ecoleSnapshot.joursRequis,
      ecoleValidee: snapshot.ecoleSnapshot.ecoleValidee,
      dateValidationEcole: snapshot.ecoleSnapshot.dateValidationEcole || null,
      noteTheorieSur20: snapshot.ecoleSnapshot.noteTheorieSur20,
      notePratiqueLegacySur20: snapshot.ecoleSnapshot.notePratiqueLegacySur20
    },

    sectionD_ExercicesPratiques: snapshot.pratiquesRetenuesSnapshot.map((p) => ({
      exerciseFamily: p.exerciseFamily,
      exerciseCode: p.exerciseCode || null,
      exerciseTitreFr: p.exerciseTitreFr || null,
      exerciseTitreEn: p.exerciseTitreEn || null,
      exerciseTitreAr: p.exerciseTitreAr || null,
      attemptId: p.attemptId,
      versionTentative: p.versionTentative,
      versionGrille: p.versionGrille,
      statutGrille: p.statutGrille,
      dateCloture: p.dateCloture || null,
      decisionFormateur: p.decisionFormateur,
      scoreMoyenIndicatifPourcent: p.scoreMoyenIndicatifPourcent,
      criteresEvaluesCount: p.criteresEvaluesCount ?? null,
      criteresTotalCount: p.criteresTotalCount ?? null,
      criteresNonEvaluesCount: p.criteresNonEvaluesCount ?? null,
      criteresCritiquesNonConformes: p.criteresCritiquesNonConformes || [],
      coValidationQualiteRequise: p.coValidationQualiteRequise,
      coValidationQualiteStatut: p.coValidationQualiteStatut,
      coValidationQualiteRecordId: p.coValidationQualiteRecordId || null,
      coValidationQualiteParNom: p.coValidationQualiteParNom || null,
      coValidationQualiteDate: p.coValidationQualiteDate || null,
      coValidationQualiteCommentaire: p.coValidationQualiteCommentaire || null
    })),

    sectionE_SuiviCarreMagique: {
      sheetId: snapshot.carreMagiqueSnapshot.sheetId || null,
      versionEvaluation: snapshot.carreMagiqueSnapshot.versionEvaluation ?? null,
      evaluationScaleVersion: snapshot.carreMagiqueSnapshot.evaluationScaleVersion || null,
      joursSuiviCompletes: snapshot.carreMagiqueSnapshot.joursSuiviCompletes,
      joursSuiviRequis: snapshot.carreMagiqueSnapshot.joursSuiviRequis ?? null,
      dateDebutSuivi: snapshot.periodeParcoursSnapshot?.dateDebutSuivi || null,
      dateFinSuivi: snapshot.periodeParcoursSnapshot?.dateFinSuivi || null,
      scorePhase1Sur1: snapshot.carreMagiqueSnapshot.scorePhase1Sur1 ?? null,
      scorePhase2Sur1: snapshot.carreMagiqueSnapshot.scorePhase2Sur1 ?? null,
      scorePhase3Sur1: snapshot.carreMagiqueSnapshot.scorePhase3Sur1 ?? null,
      scorePhase1Pourcent: snapshot.carreMagiqueSnapshot.scorePhase1Pourcent ?? null,
      scorePhase2Pourcent: snapshot.carreMagiqueSnapshot.scorePhase2Pourcent ?? null,
      scorePhase3Pourcent: snapshot.carreMagiqueSnapshot.scorePhase3Pourcent ?? null,
      scoreGlobalPourcent: snapshot.carreMagiqueSnapshot.scoreGlobalPourcent,
      completudePourcent: snapshot.carreMagiqueSnapshot.completudePourcent,
      criteresEvaluesCount: snapshot.carreMagiqueSnapshot.criteresEvaluesCount ?? null,
      criteresTotalCount: snapshot.carreMagiqueSnapshot.criteresTotalCount ?? null,
      criteresNonEvaluesCount: snapshot.carreMagiqueSnapshot.criteresNonEvaluesCount ?? null,
      niveauMinBloquantRequis: snapshot.carreMagiqueSnapshot.niveauMinBloquantRequis ?? null,
      criteresBloquantsConformes: snapshot.carreMagiqueSnapshot.criteresBloquantsConformes,
      criteresBloquantsNOK: snapshot.carreMagiqueSnapshot.criteresBloquantsNOK,
      tauxAQLObserve: snapshot.carreMagiqueSnapshot.tauxAQLObserve,
      totalDefautsEnregistres: snapshot.carreMagiqueSnapshot.totalDefautsEnregistres ?? null,
      joursAvecAlerteDefautsCount:
        snapshot.carreMagiqueSnapshot.joursAvecAlerteDefautsCount ?? null,
      prolongationEnregistree: snapshot.carreMagiqueSnapshot.prolongationEnregistree || null,
      learningCurve
    },

    sectionF_Decision: {
      propositionCalculee: {
        ...snapshot.propositionCalculee
      },
      decisionHumaine: {
        decision: snapshot.decisionHumaine.decision,
        commentaire: snapshot.decisionHumaine.commentaire,
        decideParNom: snapshot.decisionHumaine.decideParNom,
        decideParMatricule: snapshot.decisionHumaine.decideParMatricule,
        decideParRole: snapshot.decisionHumaine.decideParRole,
        dateDecision: snapshot.decisionHumaine.dateDecision,
        roleSimuleNonAuthentifie: true
      },
      planActionSiNonQualifiee: snapshot.planActionSiNonQualifiee
        ? { ...snapshot.planActionSiNonQualifiee }
        : null,
      derogation: snapshot.derogation ? { ...snapshot.derogation } : null,
      differencePropositionVsDecision: buildProposalVsDecisionDiff(snapshot)
    },

    sectionG_Visas: {
      mentionDemonstrationFr: PASSPORT_DEMO_VISAS_NOTICE.fr,
      mentionDemonstrationEn: PASSPORT_DEMO_VISAS_NOTICE.en,
      mentionDemonstrationAr: PASSPORT_DEMO_VISAS_NOTICE.ar,
      items: snapshot.visasEtCoValidations.map((v) => ({
        validationId: v.validationId,
        typeValidation: v.typeValidation,
        objetType: v.objetType,
        objetId: v.objetId,
        objetVersion: v.objetVersion,
        decision: v.decision,
        statut: v.statutAuMomentDecision,
        roleSimuleUtilise: v.roleSimuleUtilise,
        utilisateurSimuleNom: v.utilisateurSimuleNom,
        matriculeSimule: v.matriculeSimule,
        dateValidation: v.dateValidation,
        commentaire: v.commentaire,
        empreinteDonneesValidees: v.empreinteDonneesValidees,
        mentionDemonstration: v.mentionDemonstration || DEMO_VISA_NOTICE.fr
      }))
    },

    sectionH_Tracabilite: {
      versionsGrillesPratiques: [...snapshot.versionsGrillesPratiques],
      matriceDroitsVersion: snapshot.matriceDroitsVersion,
      decisionId: snapshot.id,
      versionDecision: snapshot.versionDecision,
      empreinteDonneesDossier: snapshot.empreinteDonneesDossier,
      empreinteIntegriteTechnique: snapshot.empreinteIntegriteTechnique,
      mentionIntegriteTechniqueFr: PASSPORT_TECHNICAL_HASH_NOTICE.fr,
      mentionIntegriteTechniqueEn: PASSPORT_TECHNICAL_HASH_NOTICE.en,
      mentionIntegriteTechniqueAr: PASSPORT_TECHNICAL_HASH_NOTICE.ar,
      reouvertureEvents: [...snapshot.reouvertureEvents]
    }
  };
}

export interface DraftPassportPreviewInput {
  recruit: Recruit;
  siteCode?: string;
  siteNom?: string;
  workstation: Workstation | null;
  carreMagiqueSheet: CarreMagiqueSheet | null;
  carreMagiqueEval: DecisionValidationResult | null;
  eligibility: QualificationEligibilityResult | null;
  practicalAttempts: PracticalExerciseAttempt[];
  roleValidations: RoleValidationRecord[];
  joursEcoleRequis: number;
}

/**
 * Construit un aperçu de préparation clairement filigrané « BROUILLON – NON VALIDÉ »
 * UNIQUEMENT lorsqu'aucune décision finalisée (`QualificationDecisionSnapshot`) n'existe.
 * Ne fabrique JAMAIS de passeport qualifié ni de visas inventés, et masque strictement le CIN.
 */
export function buildDraftPassportPreviewModel(
  input: DraftPassportPreviewInput
): QualificationPassportViewModel {
  const {
    recruit,
    siteCode,
    siteNom,
    workstation,
    carreMagiqueSheet,
    carreMagiqueEval,
    eligibility,
    practicalAttempts,
    roleValidations,
    joursEcoleRequis
  } = input;

  const lifecycle = resolveRecruitLifecycleAndQualification(recruit);
  // Même si le dossier hérité était marqué historique, un aperçu brouillon sans snapshot
  // ne doit JAMAIS fabriquer un passeport qualifié production.
  const draftQualifStatus: ProductionQualificationStatus =
    lifecycle.qualificationProductionStatut === 'QUALIFIEE_PRODUCTION'
      ? 'INCOMPLETE'
      : lifecycle.qualificationProductionStatut;

  const closedAttempts = practicalAttempts.filter(
    (a) => a.recrueId === recruit.id && a.statut === 'COMPLETE'
  );
  const realObservations = extractRealChronologicalObservationsForSnapshot({
    sheet: carreMagiqueSheet,
    practicalAttempts: closedAttempts
  });

  const mappedPractices = closedAttempts.map((a) => ({
    exerciseFamily: a.definitionSnapshot.famille,
    exerciseCode: a.definitionSnapshot.code,
    exerciseTitreFr: a.definitionSnapshot.titre.fr,
    exerciseTitreEn: a.definitionSnapshot.titre.en,
    exerciseTitreAr: a.definitionSnapshot.titre.ar,
    attemptId: a.id,
    versionTentative: a.versionTentative,
    versionGrille: a.definitionSnapshot.versionGrille,
    statutGrille: a.definitionSnapshot.statut,
    dateCloture: a.dateCloture || null,
    decisionFormateur: a.decisionHumaine.decision,
    scoreMoyenIndicatifPourcent: a.resumeCalcul.scoreMoyenIndicatifPourcent,
    criteresEvaluesCount: a.resumeCalcul.criteresEvaluesCount,
    criteresTotalCount: a.resumeCalcul.totalCriteres,
    criteresNonEvaluesCount: a.resumeCalcul.criteresNonEvaluesCount,
    criteresCritiquesNonConformes: a.resumeCalcul.criteresCritiquesSousSeuil.map((c) => ({
      code: c.code,
      libelleFr: c.libelle.fr,
      niveau: c.niveauActuel
    })),
    coValidationQualiteRequise: Boolean(
      workstation?.exigencesPratiques?.some(
        (req) =>
          req.exerciseFamily === a.definitionSnapshot.famille && req.exigeCoValidationQualite
      )
    ),
    coValidationQualiteStatut: 'NON_APPLICABLE',
    coValidationQualiteRecordId: null,
    coValidationQualiteParNom: null,
    coValidationQualiteDate: null,
    coValidationQualiteCommentaire: null
  }));

  const learningCurve = buildLearningCurveModel(
    realObservations,
    mappedPractices.map((p) => ({
      exerciseFamily: p.exerciseFamily,
      attemptId: p.attemptId,
      versionTentative: p.versionTentative,
      versionGrille: p.versionGrille,
      statutGrille: p.statutGrille,
      dateCloture: p.dateCloture || undefined,
      scoreMoyenIndicatifPourcent: p.scoreMoyenIndicatifPourcent,
      decisionFormateur: p.decisionFormateur,
      coValidationQualiteRequise: p.coValidationQualiteRequise,
      coValidationQualiteStatut: p.coValidationQualiteStatut
    }))
  );

  const realVisas = roleValidations.filter((rv) => rv.recrueId === recruit.id);
  const gridVersions = Array.from(
    new Set(closedAttempts.map((a) => a.definitionSnapshot.versionGrille))
  );

  const recordedDays = (carreMagiqueSheet?.suiviJours || []).filter(
    (d) =>
      d.date &&
      (Boolean(d.horodatage) ||
        Boolean(d.pointeParMatricule) ||
        d.nombreDefauts > 0 ||
        d.alertePokaYokeDeclenchee)
  );
  const totalDefauts =
    recordedDays.length > 0
      ? recordedDays.reduce((acc, d) => acc + (d.nombreDefauts || 0), 0)
      : null;
  const alertDays =
    recordedDays.length > 0
      ? recordedDays.filter((d) => d.alertePokaYokeDeclenchee).length
      : null;
  const lastRecordedDayDate =
    recordedDays.length > 0 ? recordedDays[recordedDays.length - 1].date : null;

  return {
    mode: 'BROUILLON_APERCU',
    watermarkLabel: { ...PASSPORT_DRAFT_WATERMARK },
    snapshotId: null,
    versionDecision: null,
    statutVersion: 'BROUILLON',
    dossierHasNewerVersion: false,
    dossierHasEvolvedSinceSnapshot: false,
    integrity: null,

    sectionA_Identification: {
      nom: recruit.nom,
      prenom: recruit.prenom,
      matricule: recruit.matricule || null,
      cinMasquee: maskCinForSnapshot(recruit.cin),
      siteId: recruit.siteId,
      siteCode: siteCode || null,
      siteNom: siteNom || null,
      segment: workstation?.segment || recruit.segmentAffectation || null,
      ligne: workstation?.ligne || recruit.ligneAffectation || null,
      workstationCode: workstation?.code || recruit.ligneAffectation || 'NON_AFFECTE',
      workstationIntitule: workstation?.intituleFr || recruit.typologiePoste || 'Poste non affecté',
      workstationNature: workstation?.typologie || recruit.workstationNature || 'INITIAL',
      periodeParcours: {
        dateEntree: recruit.dateEntree || null,
        dateAffectation: recruit.dateAffectation || null,
        dateDebutSuivi: carreMagiqueSheet?.dateDebutSuivi || null,
        dateFinSuivi: lastRecordedDayDate,
        dateDecision: null
      },
      decisionId: null,
      versionDecision: null
    },

    sectionB_Statuts: {
      statutParcours: lifecycle.parcoursStatut,
      statutQualificationProduction: draftQualifStatus,
      estParcoursValide: lifecycle.parcoursStatut === 'PARCOURS_VALIDE',
      estQualifieProduction: false,
      estQualificationHistoriqueSansSnapshot: lifecycle.estQualificationHistorique,
      contientGrillesEnBrouillon:
        mappedPractices.length === 0 || mappedPractices.some((p) => p.statutGrille === 'BROUILLON'),
      echelleEvaluationProvisoire: true,
      dateCibleRequalification90J: null,
      mentionPrototype:
        'Aperçu de préparation BROUILLON – NON VALIDÉ (aucune décision finale de qualification production enregistrée).'
    },

    sectionC_Ecole: {
      joursValides: recruit.ecoleJoursValides || 0,
      joursRequis: joursEcoleRequis,
      ecoleValidee: Boolean(recruit.ecoleValidee),
      dateValidationEcole: recruit.dateValidationEcole || null,
      noteTheorieSur20:
        typeof recruit.ecoleScoreTheorie === 'number' ? recruit.ecoleScoreTheorie : null,
      notePratiqueLegacySur20:
        typeof recruit.ecoleScorePratique === 'number' ? recruit.ecoleScorePratique : null
    },

    sectionD_ExercicesPratiques: mappedPractices,

    sectionE_SuiviCarreMagique: {
      sheetId: carreMagiqueSheet?.id || null,
      versionEvaluation: carreMagiqueSheet?.versionEvaluation ?? null,
      evaluationScaleVersion: carreMagiqueSheet?.evaluationScaleVersion || null,
      joursSuiviCompletes: recruit.joursSuiviCompletes || 0,
      joursSuiviRequis: eligibility?.joursSuiviRequis ?? 28,
      dateDebutSuivi: carreMagiqueSheet?.dateDebutSuivi || null,
      dateFinSuivi: lastRecordedDayDate,
      scorePhase1Sur1: carreMagiqueEval ? carreMagiqueEval.scorePhase1 : null,
      scorePhase2Sur1: carreMagiqueEval ? carreMagiqueEval.scorePhase2 : null,
      scorePhase3Sur1: carreMagiqueEval ? carreMagiqueEval.scorePhase3 : null,
      scorePhase1Pourcent: carreMagiqueEval
        ? Math.round((carreMagiqueEval.scorePhase1 / 0.24) * 100)
        : null,
      scorePhase2Pourcent: carreMagiqueEval
        ? Math.round((carreMagiqueEval.scorePhase2 / 0.5) * 100)
        : null,
      scorePhase3Pourcent: carreMagiqueEval
        ? Math.round((carreMagiqueEval.scorePhase3 / 0.26) * 100)
        : null,
      scoreGlobalPourcent: eligibility?.scoreCarreMagiquePourcent ?? null,
      completudePourcent: eligibility?.completudeCarreMagiquePourcent ?? null,
      criteresEvaluesCount: carreMagiqueEval?.criteresEvaluesCount ?? null,
      criteresTotalCount: carreMagiqueEval?.totalCriteresPhases123 ?? null,
      criteresNonEvaluesCount: carreMagiqueEval?.criteresNonEvaluesCount ?? null,
      niveauMinBloquantRequis: carreMagiqueEval?.niveauMinBloquantRequis ?? null,
      criteresBloquantsConformes: carreMagiqueEval ? carreMagiqueEval.tousBloquantsOK : null,
      criteresBloquantsNOK: eligibility?.criteresBloquantsNOK || [],
      tauxAQLObserve: eligibility?.tauxAQLObserve ?? null,
      totalDefautsEnregistres: totalDefauts,
      joursAvecAlerteDefautsCount: alertDays,
      prolongationEnregistree: recruit.estEnProlongation
        ? {
            estEnProlongation: true,
            joursProlongation: recruit.joursProlongationAccordee,
            motif: recruit.motifProlongation
          }
        : null,
      learningCurve
    },

    sectionF_Decision: {
      propositionCalculee: {
        parcoursPropose: eligibility?.parcoursPropose || lifecycle.parcoursStatut,
        qualificationProposee: eligibility?.qualificationProposee || draftQualifStatus,
        canQualifyWithoutDerogation: Boolean(eligibility?.canQualifyProduction),
        pointsBloquantsFr: eligibility?.pointsBloquants.map((b) => b.detailsFr) || [],
        donneesManquantesFr: eligibility?.donneesManquantes.map((d) => d.detailsFr) || []
      },
      decisionHumaine: {
        decision: null,
        commentaire: '',
        decideParNom: null,
        decideParMatricule: null,
        decideParRole: null,
        dateDecision: null,
        roleSimuleNonAuthentifie: true
      },
      planActionSiNonQualifiee: null,
      derogation: null,
      differencePropositionVsDecision: {
        hasDifference: false,
        summaryFr: 'Aucune décision humaine finale enregistrée (document BROUILLON – NON VALIDÉ).',
        summaryEn: 'No final human decision recorded (DRAFT – NOT VALIDATED document).',
        summaryAr: 'لم يتم تسجيل قرار بشري نهائي بعد (مسودة غير مصادق عليها).'
      }
    },

    sectionG_Visas: {
      mentionDemonstrationFr: PASSPORT_DEMO_VISAS_NOTICE.fr,
      mentionDemonstrationEn: PASSPORT_DEMO_VISAS_NOTICE.en,
      mentionDemonstrationAr: PASSPORT_DEMO_VISAS_NOTICE.ar,
      items: realVisas.map((v) => ({
        validationId: v.id,
        typeValidation: v.typeValidation,
        objetType: v.objetType,
        objetId: v.objetId,
        objetVersion: v.objetVersion,
        decision: v.decision,
        statut: v.statutCourant,
        roleSimuleUtilise: v.roleSimuleUtilise,
        utilisateurSimuleNom: v.utilisateurSimuleNom,
        matriculeSimule: v.matriculeSimule,
        dateValidation: v.dateValidation,
        commentaire: v.commentaire,
        empreinteDonneesValidees: v.empreinteDonneesValidees,
        mentionDemonstration: v.mentionDemonstration || DEMO_VISA_NOTICE.fr
      }))
    },

    sectionH_Tracabilite: {
      versionsGrillesPratiques: gridVersions,
      matriceDroitsVersion: eligibility?.matriceDroitsVersion ?? null,
      decisionId: null,
      versionDecision: null,
      empreinteDonneesDossier: eligibility?.dataFingerprint || null,
      empreinteIntegriteTechnique: null,
      mentionIntegriteTechniqueFr: TECHNICAL_INTEGRITY_HASH_NOTICE.fr,
      mentionIntegriteTechniqueEn: TECHNICAL_INTEGRITY_HASH_NOTICE.en,
      mentionIntegriteTechniqueAr: TECHNICAL_INTEGRITY_HASH_NOTICE.ar,
      reouvertureEvents: []
    }
  };
}
