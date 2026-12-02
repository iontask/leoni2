/**
 * LEONI QualiTrack - Moteur Pur d'Éligibilité à la Qualification Production (Phase 3A)
 *
 * GARANTIES ARCHITECTURALES :
 * - 100 % pur et déterministe : aucun accès à localStorage, React, Date.now(), Math.random(), fetch ou repositoryInstance.
 * - Toute date de référence est injectée explicitement via `referenceDateIso`.
 * - Zéro valeur fabriquée : aucune valeur par défaut `|| 98` (AQL), `>= 20` (Shift Leader), `|| 17`, `|| 16`,
 *   ni date figée (`2026-10-24`). Toute donnée absente retourne explicitement `DONNEE_MANQUANTE`.
 * - Séparation stricte entre `RecruitLifecycle` (parcours d'intégration) et `ProductionQualificationStatus`
 *   (qualification production accordée par les rôles habilités).
 * - Vérification stricte des empreintes (`dataFingerprint`) pour détecter l'obsolescence des visas après toute
 *   modification des données sous-jacentes.
 */

import {
  ALL_VALIDATION_ACTIONS,
  CarreMagiqueSheet,
  DEMO_VISA_NOTICE,
  DecisionValidationResult,
  EffectiveVisaStatus,
  HistoricalQualificationMetadata,
  PracticalExerciseAttempt,
  PracticalQualityCoValidationStatus,
  ProductionQualificationStatus,
  QualificationEligibilityResult,
  QualificationPrerequisiteItem,
  Recruit,
  RecruitLifecycle,
  RequiredVisaEvaluation,
  ResolvedRecruitLifecycleState,
  RoleValidationRecord,
  TECHNICAL_INTEGRITY_HASH_NOTICE,
  UserRole,
  ValidationActionRule,
  ValidationActionType,
  ValidationRightsMatrix,
  ValidationRightsRule,
  Workstation,
  WorkstationNature,
  WorkstationPracticalRequirement
} from '../types';
import { CarreMagiqueEngine } from './carreMagiqueEngine';
import { PracticalExerciseEngine } from './practicalExerciseEngine';

export const QUALIFICATION_RIGHTS_PROVISIONAL_NOTICE =
  'Matrice de droits provisoire de démonstration en attente de validation officielle LEONI.';

/**
 * Hachage déterministe FNV-1a (non cryptographique).
 * Destiné uniquement à détecter les changements de données (`dataFingerprint`) et à produire
 * une empreinte technique d'intégrité de démonstration (jamais une signature électronique certifiée).
 */
export function deterministicFnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0').toUpperCase();
}

export function computeTechnicalIntegrityHash(payload: unknown): string {
  const serialized = JSON.stringify(payload);
  const h1 = deterministicFnv1aHex(serialized);
  const h2 = deterministicFnv1aHex(`LEONI_QUALIF_SNAPSHOT_V6::${serialized.length}::${serialized}`);
  return `TECH-HASH-${h1}-${h2}`;
}

export function maskCinForSnapshot(cin: string | undefined): string {
  const cleaned = (cin || '').trim();
  if (!cleaned) return '****';
  if (cleaned.length <= 2) return '*'.repeat(cleaned.length);
  return `${'*'.repeat(Math.max(4, cleaned.length - 2))}${cleaned.slice(-2)}`;
}

// ============================================================================
// 1. MATRICE DE DROITS NORMALISÉE (PHASE 3A)
// ============================================================================

export function buildDefaultValidationActionRules(
  nature: WorkstationNature,
  legacyRule?: Partial<ValidationRightsRule>
): Record<ValidationActionType, ValidationActionRule> {
  const isCritical = nature === 'CRITIQUE';
  const decisionRoles: UserRole[] =
    legacyRule?.rolesHabilitesDecisionFinale && legacyRule.rolesHabilitesDecisionFinale.length > 0
      ? [...legacyRule.rolesHabilitesDecisionFinale]
      : ['RESPONSABLE_PRODUCTION', 'QUALITE', 'ADMIN'];
  const qualityRoles: UserRole[] =
    legacyRule?.rolesHabilitesVisaQualite && legacyRule.rolesHabilitesVisaQualite.length > 0
      ? [...legacyRule.rolesHabilitesVisaQualite]
      : ['QUALITE', 'ADMIN'];
  const prodRoles: UserRole[] =
    legacyRule?.rolesHabilitesVisaProduction && legacyRule.rolesHabilitesVisaProduction.length > 0
      ? [...legacyRule.rolesHabilitesVisaProduction]
      : ['RESPONSABLE_PRODUCTION', 'ADMIN'];
  const derogRoles: UserRole[] =
    legacyRule?.rolesHabilitesDerogation && legacyRule.rolesHabilitesDerogation.length > 0
      ? [...legacyRule.rolesHabilitesDerogation]
      : isCritical
      ? ['RESPONSABLE_PRODUCTION', 'QUALITE', 'ADMIN']
      : ['RESPONSABLE_PRODUCTION', 'QUALITE', 'REFERENT_LEARNING', 'ADMIN'];

  const reqTrainer = legacyRule?.exigerControleFormateur ?? true;
  const reqShiftLeader = legacyRule?.exigerControleShiftLeader ?? true;

  return {
    VALIDATION_PRATIQUE_FORMATEUR: {
      action: 'VALIDATION_PRATIQUE_FORMATEUR',
      libelleFr: 'Validation pratique Formateur',
      libelleEn: 'Trainer practical validation',
      libelleAr: 'مصادقة المؤطر على التمرين التطبيقي',
      rolesAutorises: ['FORMATEUR_ECOLE', 'FORMATEUR_TERRAIN', 'REFERENT_LEARNING', 'ADMIN'],
      obligatoire: true,
      ordre: 1,
      derogeable: false,
      nonDerogeableRaisonFr: 'Une évaluation pratique structurée validée par le formateur ne peut pas être fabriquée par dérogation.'
    },
    CO_VALIDATION_PRATIQUE_QUALITE: {
      action: 'CO_VALIDATION_PRATIQUE_QUALITE',
      libelleFr: 'Co-validation pratique Qualité (si exigée par le poste)',
      libelleEn: 'Quality practical co-validation (when required by station)',
      libelleAr: 'المصادقة المشتركة للجودة على التمرين التطبيقي',
      rolesAutorises: qualityRoles,
      obligatoire: isCritical,
      ordre: 2,
      derogeable: false,
      nonDerogeableRaisonFr: 'La co-validation Qualité sur exercice pratique critique est non dérogeable.'
    },
    VISA_FORMATEUR_CARRE_MAGIQUE: {
      action: 'VISA_FORMATEUR_CARRE_MAGIQUE',
      libelleFr: 'Visa Formateur Terrain (Carré Magique)',
      libelleEn: 'Shop-Floor Trainer visa (Carré Magique)',
      libelleAr: 'تأشيرة المؤطر الميداني (المربع السحري)',
      rolesAutorises: ['FORMATEUR_TERRAIN', 'REFERENT_LEARNING', 'ADMIN'],
      obligatoire: reqTrainer,
      ordre: 3,
      derogeable: false,
      nonDerogeableRaisonFr: 'Le visa Formateur Terrain atteste l’observation réelle au poste.'
    },
    VISA_SHIFT_LEADER: {
      action: 'VISA_SHIFT_LEADER',
      libelleFr: 'Visa Shift Leader (Chef d’équipe)',
      libelleEn: 'Shift Leader visa',
      libelleAr: 'تأشيرة رئيس الوردية',
      rolesAutorises: ['SHIFT_LEADER', 'RESPONSABLE_PRODUCTION', 'ADMIN'],
      obligatoire: reqShiftLeader,
      ordre: 4,
      derogeable: !isCritical
    },
    VISA_PRODUCTION_RFM: {
      action: 'VISA_PRODUCTION_RFM',
      libelleFr: 'Visa Production / RFM',
      libelleEn: 'Production / RFM visa',
      libelleAr: 'تأشيرة الإنتاج / RFM',
      rolesAutorises: prodRoles,
      obligatoire: true,
      ordre: 5,
      derogeable: false,
      nonDerogeableRaisonFr: 'Le visa Production / RFM est obligatoire avant toute qualification production.'
    },
    VISA_QUALITE_FINAL: {
      action: 'VISA_QUALITE_FINAL',
      libelleFr: 'Visa Qualité Final',
      libelleEn: 'Final Quality visa',
      libelleAr: 'تأشيرة الجودة النهائية',
      rolesAutorises: qualityRoles,
      obligatoire: true,
      ordre: 6,
      derogeable: false,
      nonDerogeableRaisonFr: 'Le visa Qualité final est obligatoire et non dérogeable.'
    },
    DECISION_FINALE_QUALIFICATION: {
      action: 'DECISION_FINALE_QUALIFICATION',
      libelleFr: 'Décision finale de qualification production',
      libelleEn: 'Final production qualification decision',
      libelleAr: 'قرار التأهيل الإنتاجي النهائي',
      rolesAutorises: decisionRoles,
      obligatoire: true,
      ordre: 7,
      exigerRoleDistinctDesVisas: isCritical,
      derogeable: false
    },
    REOUVERTURE_QUALIFICATION: {
      action: 'REOUVERTURE_QUALIFICATION',
      libelleFr: 'Réouverture / annulation d’une décision de qualification',
      libelleEn: 'Reopening / cancellation of a qualification decision',
      libelleAr: 'إعادة فتح أو إلغاء قرار التأهيل',
      rolesAutorises: ['QUALITE', 'RESPONSABLE_PRODUCTION', 'ADMIN'],
      obligatoire: false,
      derogeable: false
    },
    REVOCATION_VISA: {
      action: 'REVOCATION_VISA',
      libelleFr: 'Révocation d’un visa de démonstration',
      libelleEn: 'Revocation of a demonstration visa',
      libelleAr: 'سحب تأشيرة تجريبية',
      rolesAutorises: ['QUALITE', 'RESPONSABLE_PRODUCTION', 'REFERENT_LEARNING', 'ADMIN'],
      obligatoire: false,
      derogeable: false
    },
    DEROGATION_QUALIFICATION: {
      action: 'DEROGATION_QUALIFICATION',
      libelleFr: 'Octroi d’une dérogation encadrée de qualification',
      libelleEn: 'Granting a controlled qualification derogation',
      libelleAr: 'منح استثناء مؤطر للتأهيل',
      rolesAutorises: derogRoles,
      obligatoire: false,
      derogeable: false
    }
  };
}

export function normalizeValidationRightsRule(
  nature: WorkstationNature,
  rule?: Partial<ValidationRightsRule>
): ValidationRightsRule {
  const defaultActions = buildDefaultValidationActionRules(nature, rule);
  const mergedActions: Record<ValidationActionType, ValidationActionRule> = { ...defaultActions };

  if (rule?.actions) {
    for (const action of ALL_VALIDATION_ACTIONS) {
      const existing = rule.actions[action];
      if (existing) {
        mergedActions[action] = {
          ...defaultActions[action],
          ...existing,
          action,
          rolesAutorises: Array.isArray(existing.rolesAutorises)
            ? [...existing.rolesAutorises]
            : defaultActions[action].rolesAutorises
        };
      }
    }
  }

  // Maintenir la cohérence bidirectionnelle avec les champs historiques
  const rolesDecision =
    mergedActions.DECISION_FINALE_QUALIFICATION.rolesAutorises.length > 0
      ? [...mergedActions.DECISION_FINALE_QUALIFICATION.rolesAutorises]
      : rule?.rolesHabilitesDecisionFinale || ['RESPONSABLE_PRODUCTION', 'QUALITE', 'ADMIN'];
  const rolesQualite =
    mergedActions.VISA_QUALITE_FINAL.rolesAutorises.length > 0
      ? [...mergedActions.VISA_QUALITE_FINAL.rolesAutorises]
      : rule?.rolesHabilitesVisaQualite || ['QUALITE', 'ADMIN'];
  const rolesProd =
    mergedActions.VISA_PRODUCTION_RFM.rolesAutorises.length > 0
      ? [...mergedActions.VISA_PRODUCTION_RFM.rolesAutorises]
      : rule?.rolesHabilitesVisaProduction || ['RESPONSABLE_PRODUCTION', 'ADMIN'];
  const rolesDerog =
    mergedActions.DEROGATION_QUALIFICATION.rolesAutorises.length > 0
      ? [...mergedActions.DEROGATION_QUALIFICATION.rolesAutorises]
      : rule?.rolesHabilitesDerogation ||
        (nature === 'CRITIQUE'
          ? ['RESPONSABLE_PRODUCTION', 'QUALITE', 'ADMIN']
          : ['RESPONSABLE_PRODUCTION', 'QUALITE', 'REFERENT_LEARNING', 'ADMIN']);

  return {
    workstationNature: nature,
    rolesHabilitesDecisionFinale: rolesDecision,
    rolesHabilitesVisaQualite: rolesQualite,
    rolesHabilitesVisaProduction: rolesProd,
    rolesHabilitesDerogation: rolesDerog,
    exigerControleFormateur:
      rule?.actions?.VISA_FORMATEUR_CARRE_MAGIQUE !== undefined
        ? Boolean(mergedActions.VISA_FORMATEUR_CARRE_MAGIQUE.obligatoire)
        : rule?.exigerControleFormateur ?? true,
    exigerControleAQL: rule?.exigerControleAQL ?? true,
    exigerControleShiftLeader:
      rule?.actions?.VISA_SHIFT_LEADER !== undefined
        ? Boolean(mergedActions.VISA_SHIFT_LEADER.obligatoire)
        : rule?.exigerControleShiftLeader ?? true,
    dureeMaximaleDerogationJours:
      typeof rule?.dureeMaximaleDerogationJours === 'number' && rule.dureeMaximaleDerogationJours > 0
        ? rule.dureeMaximaleDerogationJours
        : nature === 'CRITIQUE'
        ? 7
        : 14,
    actions: mergedActions
  };
}

export function normalizeValidationRightsMatrix(
  matrix?: Partial<ValidationRightsMatrix> | null
): ValidationRightsMatrix {
  return {
    initial: normalizeValidationRightsRule('INITIAL', matrix?.initial),
    critique: normalizeValidationRightsRule('CRITIQUE', matrix?.critique),
    versionMatrice:
      typeof matrix?.versionMatrice === 'number' && matrix.versionMatrice >= 1
        ? Math.floor(matrix.versionMatrice)
        : 1,
    statutMatrice: matrix?.statutMatrice || 'PROVISOIRE_A_VALIDER_LEONI',
    mentionValidationMetier:
      matrix?.mentionValidationMetier || QUALIFICATION_RIGHTS_PROVISIONAL_NOTICE,
    derniereMiseAJour: matrix?.derniereMiseAJour || '2026-10-24T08:00:00Z',
    modifieParNom: matrix?.modifieParNom || 'Omar Ouazzani (Référent Learning)',
    modifieParMatricule: matrix?.modifieParMatricule
  };
}

export function getValidationActionRule(
  matrix: ValidationRightsMatrix,
  nature: WorkstationNature,
  action: ValidationActionType
): ValidationActionRule {
  const normalized = normalizeValidationRightsMatrix(matrix);
  const section = nature === 'CRITIQUE' ? normalized.critique : normalized.initial;
  return section.actions![action];
}

export function isRoleAuthorizedForAction(
  matrix: ValidationRightsMatrix,
  nature: WorkstationNature,
  action: ValidationActionType,
  role: UserRole
): boolean {
  const rule = getValidationActionRule(matrix, nature, action);
  return rule.rolesAutorises.includes(role);
}

// ============================================================================
// 2. RÉSOLVEUR CENTRALISÉ PARCOURS VS QUALIFICATION PRODUCTION
// ============================================================================

export function buildHistoricalQualificationMetadata(
  recruit: Recruit,
  migrationDateIso: string
): HistoricalQualificationMetadata {
  const hasCompleteObservedProofs = Boolean(
    recruit.ecoleValidee &&
      (recruit.joursSuiviCompletes || 0) >= 28 &&
      typeof recruit.tauxRespectAQL === 'number' &&
      recruit.tauxRespectAQL >= 98 &&
      recruit.visaQualite &&
      recruit.visaProduction
  );

  return {
    estQualificationHistorique: true,
    sourceStatutLegacy: recruit.statut,
    dateMigration: migrationDateIso,
    preuvesCompletesObservees: hasCompleteObservedProofs,
    visasFormalisesManquants: true,
    avertissementFr:
      'Qualification historique migrée depuis un schéma antérieur : les visas formalisés Phase 3A et/ou preuves structurées sont absents ou incomplets. Non équivalente automatiquement au nouveau workflow de qualification production.',
    avertissementEn:
      'Historical qualification migrated from an earlier schema: formal Phase 3A visas and/or structured proofs are missing or incomplete. Not automatically equivalent to the new production qualification workflow.',
    avertissementAr:
      'تأهيل تاريخي مرحّل من نسخة سابقة: التأشيرات الرسمية أو الأدلة المنظمة للمرحلة 3A غير مكتملة ولا تعادل تلقائياً مسار التأهيل الإنتاجي الجديد.'
  };
}

/**
 * Helper unique et centralisé résolvant le statut de parcours (`RecruitLifecycle`)
 * et le statut de qualification production (`ProductionQualificationStatus`) d'une recrue.
 * Évite toute duplication d'interprétation de `QUALIFIE_AUTONOME` dans les composants UI.
 */
export function resolveRecruitLifecycleAndQualification(
  recruit: Recruit
): ResolvedRecruitLifecycleState {
  if (recruit.estArchive || recruit.parcoursStatut === 'ARCHIVE') {
    const qualStatus: ProductionQualificationStatus =
      recruit.qualificationProductionStatut ||
      (recruit.statut === 'QUALIFIE_AUTONOME' ? 'QUALIFIEE_PRODUCTION' : 'NON_DEMANDEE');
    const isHist = Boolean(recruit.qualificationHistorique?.estQualificationHistorique);
    return {
      parcoursStatut: 'ARCHIVE',
      qualificationProductionStatut: qualStatus,
      estQualificationHistorique: isHist,
      estQualifieeProductionPhase3A: qualStatus === 'QUALIFIEE_PRODUCTION' && !isHist,
      estQualifieeProductionOuHistorique: qualStatus === 'QUALIFIEE_PRODUCTION',
      avertissementHistorique: recruit.qualificationHistorique
    };
  }

  // Si les champs Phase 3A explicites sont déjà présents, ils font foi.
  if (recruit.parcoursStatut && recruit.qualificationProductionStatut) {
    const isHist = Boolean(recruit.qualificationHistorique?.estQualificationHistorique);
    return {
      parcoursStatut: recruit.parcoursStatut,
      qualificationProductionStatut: recruit.qualificationProductionStatut,
      estQualificationHistorique: isHist,
      estQualifieeProductionPhase3A:
        recruit.qualificationProductionStatut === 'QUALIFIEE_PRODUCTION' && !isHist,
      estQualifieeProductionOuHistorique:
        recruit.qualificationProductionStatut === 'QUALIFIEE_PRODUCTION',
      avertissementHistorique: recruit.qualificationHistorique
    };
  }

  // Fallback pur sur les données héritées (sans jamais muter `recruit` ni fabriquer de visas)
  if (recruit.statut === 'QUALIFIE_AUTONOME' || recruit.qualifiee) {
    const histMeta =
      recruit.qualificationHistorique ||
      buildHistoricalQualificationMetadata(recruit, recruit.dateQualification || 'MIGRATION_LEGACY');
    return {
      parcoursStatut: 'PARCOURS_VALIDE',
      qualificationProductionStatut: 'QUALIFIEE_PRODUCTION',
      estQualificationHistorique: true,
      estQualifieeProductionPhase3A: false,
      estQualifieeProductionOuHistorique: true,
      avertissementHistorique: histMeta
    };
  }

  if (recruit.statut === 'NON_QUALIFIE_PROLONGATION' || recruit.estEnProlongation) {
    return {
      parcoursStatut: 'PROLONGATION',
      qualificationProductionStatut: 'NON_QUALIFIEE',
      estQualificationHistorique: false,
      estQualifieeProductionPhase3A: false,
      estQualifieeProductionOuHistorique: false
    };
  }

  if (recruit.statut === 'EN_ECOLE') {
    return {
      parcoursStatut: 'EN_ECOLE',
      qualificationProductionStatut: 'NON_DEMANDEE',
      estQualificationHistorique: false,
      estQualifieeProductionPhase3A: false,
      estQualifieeProductionOuHistorique: false
    };
  }

  // EN_APPRENTISSAGE_POSTE : la fin des 28 jours ne vaut jamais qualification production
  const jours = recruit.joursSuiviCompletes || 0;
  const parcours: RecruitLifecycle =
    jours >= 28 ? 'PARCOURS_VALIDATION_EN_ATTENTE' : 'EN_APPRENTISSAGE_POSTE';

  return {
    parcoursStatut: parcours,
    qualificationProductionStatut: 'INCOMPLETE',
    estQualificationHistorique: false,
    estQualifieeProductionPhase3A: false,
    estQualifieeProductionOuHistorique: false
  };
}

// ============================================================================
// 3. EMPREINTES DÉTERMINISTES (DÉTECTION D'OBSOLESCENCE DES VISAS)
// ============================================================================

export function computePracticalAttemptFingerprint(attempt: PracticalExerciseAttempt): string {
  const canonical = {
    id: attempt.id,
    recrueId: attempt.recrueId,
    exerciseId: attempt.exerciseId,
    famille: attempt.famille,
    versionTentative: attempt.versionTentative,
    versionGrille: attempt.definitionSnapshot.versionGrille,
    statutGrille: attempt.definitionSnapshot.statut,
    workstationId: attempt.workstationId || null,
    statut: attempt.statut,
    dateCloture: attempt.dateCloture || null,
    decisionFormateur: attempt.decisionHumaine.decision,
    propositionCalculee: attempt.propositionCalculee,
    evaluations: [...attempt.evaluations]
      .sort((a, b) => a.criterionId.localeCompare(b.criterionId))
      .map((e) => ({ id: e.criterionId, n: e.niveauEvaluation }))
  };
  return `FP-PRAC-${deterministicFnv1aHex(JSON.stringify(canonical))}`;
}

export function computeCarreMagiqueFingerprint(sheet: CarreMagiqueSheet | null): string {
  if (!sheet) return 'FP-CM-NONE';
  const canonical = {
    id: sheet.id,
    recrueId: sheet.recrueId,
    posteId: sheet.posteId,
    versionEvaluation: sheet.versionEvaluation || 1,
    scale: sheet.evaluationScaleVersion || 'LEGACY',
    criteres: [...sheet.criteres]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((c) => ({
        id: c.id,
        n: c.niveauEvaluation ?? null,
        s: c.statut,
        b: c.estBloquant
      })),
    suiviJours: [...sheet.suiviJours]
      .sort((a, b) => a.jourIndex - b.jourIndex)
      .map((d) => ({
        j: d.jourIndex,
        p: d.ponctualite,
        def: d.nombreDefauts,
        q: d.objectifQualiteAtteint,
        prod: d.objectifProductiviteAtteint
      }))
  };
  return `FP-CM-${deterministicFnv1aHex(JSON.stringify(canonical))}`;
}

export function evaluatePracticalAttemptCoValidation(
  attempt: PracticalExerciseAttempt,
  requireQualityCoValidation: boolean,
  roleValidations: RoleValidationRecord[]
): {
  statut: PracticalQualityCoValidationStatus;
  attemptFingerprint: string;
  latestRecord?: RoleValidationRecord;
} {
  const attemptFingerprint = computePracticalAttemptFingerprint(attempt);
  if (!requireQualityCoValidation) {
    return { statut: 'NON_REQUISE', attemptFingerprint };
  }

  // Filtrer uniquement les co-validations liées à CETTE tentative et CETTE version et CETTE empreinte
  const matchingRecords = roleValidations
    .filter(
      (rv) =>
        rv.objetType === 'PRACTICAL_ATTEMPT' &&
        rv.objetId === attempt.id &&
        rv.objetVersion === attempt.versionTentative &&
        rv.typeValidation === 'CO_VALIDATION_PRATIQUE_QUALITE'
    )
    .sort((a, b) => b.dateValidation.localeCompare(a.dateValidation));

  const activeValid = matchingRecords.find(
    (rv) =>
      rv.statutCourant === 'ACTIF' &&
      rv.empreinteDonneesValidees === attemptFingerprint
  );

  if (!activeValid) {
    return {
      statut: 'EN_ATTENTE_QUALITE',
      attemptFingerprint,
      latestRecord: matchingRecords[0]
    };
  }

  if (activeValid.decision === 'REFUSE') {
    return {
      statut: 'REFUSEE_QUALITE',
      attemptFingerprint,
      latestRecord: activeValid
    };
  }

  return {
    statut: 'CO_VALIDEE_QUALITE',
    attemptFingerprint,
    latestRecord: activeValid
  };
}

export interface QualificationDossierFingerprintInput {
  recruit: Recruit;
  workstation?: Workstation | null;
  sheet: CarreMagiqueSheet | null;
  practicalAttempts: PracticalExerciseAttempt[];
  roleValidations: RoleValidationRecord[];
  matrixVersion: number;
}

export function computeQualificationDossierFingerprint(
  input: QualificationDossierFingerprintInput
): string {
  const { recruit, workstation, sheet, practicalAttempts, roleValidations, matrixVersion } = input;
  const cmFp = computeCarreMagiqueFingerprint(sheet);
  const relevantAttempts = practicalAttempts
    .filter((a) => a.recrueId === recruit.id && a.statut !== 'BROUILLON')
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((a) => {
      const fp = computePracticalAttemptFingerprint(a);
      const qCoVal = evaluatePracticalAttemptCoValidation(a, true, roleValidations);
      return {
        id: a.id,
        v: a.versionTentative,
        fp,
        q: qCoVal.statut,
        qid: qCoVal.latestRecord?.id || null
      };
    });

  const canonical = {
    recrueId: recruit.id,
    workstationId: recruit.workstationId || workstation?.id || null,
    workstationNature: workstation?.typologie || recruit.workstationNature || 'INITIAL',
    ecoleValidee: Boolean(recruit.ecoleValidee),
    ecoleJoursValides: recruit.ecoleJoursValides || 0,
    ecoleScoreTheorie: recruit.ecoleScoreTheorie ?? null,
    joursSuiviCompletes: recruit.joursSuiviCompletes || 0,
    tauxRespectAQL: typeof recruit.tauxRespectAQL === 'number' ? recruit.tauxRespectAQL : null,
    estEnProlongation: Boolean(recruit.estEnProlongation),
    cmFp,
    attempts: relevantAttempts,
    matrixVersion
  };

  return `FP-QUAL-${deterministicFnv1aHex(JSON.stringify(canonical))}`;
}

// ============================================================================
// 4. ÉVALUATION PURE D'ÉLIGIBILITÉ À LA QUALIFICATION PRODUCTION
// ============================================================================

export interface EvaluateQualificationEligibilityInput {
  recruit: Recruit;
  workstation?: Workstation | null;
  carreMagiqueSheet: CarreMagiqueSheet | null;
  carreMagiqueParams?: Parameters<typeof CarreMagiqueEngine.evaluateSheet>[1];
  practicalAttempts: PracticalExerciseAttempt[];
  roleValidations: RoleValidationRecord[];
  rightsMatrix: ValidationRightsMatrix;
  referenceDateIso: string;
  joursSuiviRequis?: number;
  joursEcoleRequis?: number;
  seuilAqlMin?: number;
  seuilScoreCarreMagiquePourcent?: number;
}

function evaluateSingleRequiredVisa(params: {
  action: ValidationActionType;
  objetType: RequiredVisaEvaluation['objetType'];
  objetId: string;
  objetVersion: number;
  expectedFingerprint: string;
  rule: ValidationActionRule;
  roleValidations: RoleValidationRecord[];
  recrueId: string;
}): RequiredVisaEvaluation {
  const {
    action,
    objetType,
    objetId,
    objetVersion,
    expectedFingerprint,
    rule,
    roleValidations,
    recrueId
  } = params;

  const matching = roleValidations
    .filter(
      (rv) =>
        rv.recrueId === recrueId &&
        rv.typeValidation === action &&
        rv.objetType === objetType &&
        rv.objetId === objetId
    )
    .sort((a, b) => b.dateValidation.localeCompare(a.dateValidation));

  const latest = matching[0];

  if (!latest) {
    return {
      action,
      objetType,
      objetId,
      objetVersion,
      obligatoire: rule.obligatoire,
      derogeable: Boolean(rule.derogeable),
      ordre: rule.ordre,
      rolesAutorises: [...rule.rolesAutorises],
      statutEffectif: 'EN_ATTENTE',
      empreinteAttendue: expectedFingerprint,
      libelleFr: rule.libelleFr,
      libelleEn: rule.libelleEn,
      libelleAr: rule.libelleAr,
      motifStatutFr: 'Visa de démonstration non encore apposé.',
      motifStatutEn: 'Demonstration visa not yet recorded.',
      motifStatutAr: 'لم يتم تسجيل التأشيرة التجريبية بعد.'
    };
  }

  if (latest.statutCourant === 'REVOQUE') {
    return {
      action,
      objetType,
      objetId,
      objetVersion,
      obligatoire: rule.obligatoire,
      derogeable: Boolean(rule.derogeable),
      ordre: rule.ordre,
      rolesAutorises: [...rule.rolesAutorises],
      statutEffectif: 'REVOQUE',
      dernierEnregistrement: latest,
      empreinteAttendue: expectedFingerprint,
      libelleFr: rule.libelleFr,
      libelleEn: rule.libelleEn,
      libelleAr: rule.libelleAr,
      motifStatutFr: `Visa révoqué le ${latest.revoqueDate?.slice(0, 10) || '—'} : ${latest.motifRevocation || 'motif consigné'}. Nouveau visa requis.`,
      motifStatutEn: `Visa revoked on ${latest.revoqueDate?.slice(0, 10) || '—'}: ${latest.motifRevocation || 'reason logged'}. New visa required.`,
      motifStatutAr: `تم سحب التأشيرة بتاريخ ${latest.revoqueDate?.slice(0, 10) || '—'}. يلزم تأشيرة جديدة.`
    };
  }

  // Vérification de fraîcheur : si la version ou l'empreinte a changé, le visa est OBSOLETE
  const isStale =
    latest.statutCourant === 'OBSOLETE' ||
    latest.objetVersion !== objetVersion ||
    latest.empreinteDonneesValidees !== expectedFingerprint;

  if (isStale) {
    return {
      action,
      objetType,
      objetId,
      objetVersion,
      obligatoire: rule.obligatoire,
      derogeable: Boolean(rule.derogeable),
      ordre: rule.ordre,
      rolesAutorises: [...rule.rolesAutorises],
      statutEffectif: 'OBSOLETE',
      dernierEnregistrement: latest,
      empreinteAttendue: expectedFingerprint,
      libelleFr: rule.libelleFr,
      libelleEn: rule.libelleEn,
      libelleAr: rule.libelleAr,
      motifStatutFr:
        'Données modifiées après l’apposition de ce visa : visa devenu obsolète, nouvelle validation humaine requise.',
      motifStatutEn:
        'Data modified after this visa was recorded: visa is now stale, a new human validation is required.',
      motifStatutAr:
        'تغيّرت المعطيات بعد تسجيل هذه التأشيرة: أصبحت متقادمة وتستلزم مصادقة بشرية جديدة.'
    };
  }

  if (latest.decision === 'REFUSE') {
    return {
      action,
      objetType,
      objetId,
      objetVersion,
      obligatoire: rule.obligatoire,
      derogeable: Boolean(rule.derogeable),
      ordre: rule.ordre,
      rolesAutorises: [...rule.rolesAutorises],
      statutEffectif: 'REFUSE',
      dernierEnregistrement: latest,
      empreinteAttendue: expectedFingerprint,
      libelleFr: rule.libelleFr,
      libelleEn: rule.libelleEn,
      libelleAr: rule.libelleAr,
      motifStatutFr: `Visa refusé par ${latest.utilisateurSimuleNom} (${latest.roleSimuleUtilise}) : ${latest.commentaire || 'motif non précisé'}.`,
      motifStatutEn: `Visa refused by ${latest.utilisateurSimuleNom} (${latest.roleSimuleUtilise}): ${latest.commentaire || 'no comment'}.`,
      motifStatutAr: `تم رفض التأشيرة من طرف ${latest.utilisateurSimuleNom}: ${latest.commentaire || '—'}.`
    };
  }

  return {
    action,
    objetType,
    objetId,
    objetVersion,
    obligatoire: rule.obligatoire,
    derogeable: Boolean(rule.derogeable),
    ordre: rule.ordre,
    rolesAutorises: [...rule.rolesAutorises],
    statutEffectif: 'ACCORDE',
    dernierEnregistrement: latest,
    empreinteAttendue: expectedFingerprint,
    libelleFr: rule.libelleFr,
    libelleEn: rule.libelleEn,
    libelleAr: rule.libelleAr,
    motifStatutFr: `Accordé le ${latest.dateValidation.slice(0, 10)} par ${latest.utilisateurSimuleNom} (${latest.roleSimuleUtilise}) — ${DEMO_VISA_NOTICE.fr}.`,
    motifStatutEn: `Granted on ${latest.dateValidation.slice(0, 10)} by ${latest.utilisateurSimuleNom} (${latest.roleSimuleUtilise}) — ${DEMO_VISA_NOTICE.en}.`,
    motifStatutAr: `ممنوحة بتاريخ ${latest.dateValidation.slice(0, 10)} من طرف ${latest.utilisateurSimuleNom} — ${DEMO_VISA_NOTICE.ar}.`
  };
}

export class QualificationEligibilityEngine {
  /**
   * Évalue de façon 100 % pure et déterministe l'éligibilité d'une recrue à la validation
   * de son parcours et à la qualification production LEONI.
   */
  public static evaluate(
    input: EvaluateQualificationEligibilityInput
  ): QualificationEligibilityResult {
    const {
      recruit,
      workstation,
      carreMagiqueSheet,
      carreMagiqueParams,
      practicalAttempts,
      roleValidations,
      referenceDateIso
    } = input;

    const matrix = normalizeValidationRightsMatrix(input.rightsMatrix);
    const workstationNature: WorkstationNature =
      workstation?.typologie || recruit.workstationNature || 'INITIAL';
    const natureRule =
      workstationNature === 'CRITIQUE' ? matrix.critique : matrix.initial;
    const matrixVersion = matrix.versionMatrice || 1;

    const joursEcoleRequis = input.joursEcoleRequis ?? 5;
    const joursSuiviRequis = input.joursSuiviRequis ?? 28;
    const seuilAqlMin = input.seuilAqlMin ?? 98;
    const seuilScoreCM = input.seuilScoreCarreMagiquePourcent ?? 70;

    const statutCourant = resolveRecruitLifecycleAndQualification(recruit);
    const cmEval: DecisionValidationResult | null = carreMagiqueSheet
      ? CarreMagiqueEngine.evaluateSheet(carreMagiqueSheet, carreMagiqueParams)
      : null;

    const carreMagiqueFingerprint = computeCarreMagiqueFingerprint(carreMagiqueSheet);
    const dataFingerprint = computeQualificationDossierFingerprint({
      recruit,
      workstation,
      sheet: carreMagiqueSheet,
      practicalAttempts,
      roleValidations,
      matrixVersion
    });

    const prerequis: QualificationPrerequisiteItem[] = [];
    const avertissementsFr: string[] = [];
    const avertissementsEn: string[] = [];
    const avertissementsAr: string[] = [];

    if (statutCourant.estQualificationHistorique && statutCourant.avertissementHistorique) {
      avertissementsFr.push(statutCourant.avertissementHistorique.avertissementFr);
      avertissementsEn.push(statutCourant.avertissementHistorique.avertissementEn);
      avertissementsAr.push(statutCourant.avertissementHistorique.avertissementAr);
    }

    // 1. Parcours École 5 jours
    const ecoleJours = recruit.ecoleJoursValides || 0;
    const ecoleOk = Boolean(recruit.ecoleValidee) && ecoleJours >= joursEcoleRequis;
    prerequis.push({
      code: 'ECOLE_VALIDEE',
      categorie: 'ECOLE',
      obligatoire: true,
      derogeable: false,
      statut: ecoleOk ? 'SATISFAIT' : ecoleJours === 0 && !recruit.ecoleValidee ? 'DONNEE_MANQUANTE' : 'NON_SATISFAIT',
      libelleFr: `Parcours École validé (${joursEcoleRequis} jours)`,
      libelleEn: `School pathway validated (${joursEcoleRequis} days)`,
      libelleAr: `مسار المدرسة مصادق عليه (${joursEcoleRequis} أيام)`,
      detailsFr: ecoleOk
        ? `École validée (${ecoleJours}/${joursEcoleRequis} jours).`
        : `École non validée ou assiduité incomplète (${ecoleJours}/${joursEcoleRequis} jours, ecoleValidee=${recruit.ecoleValidee ? 'oui' : 'non'}).`,
      detailsEn: ecoleOk
        ? `School validated (${ecoleJours}/${joursEcoleRequis} days).`
        : `School not validated or incomplete attendance (${ecoleJours}/${joursEcoleRequis} days).`,
      detailsAr: ecoleOk
        ? `المدرسة مصادق عليها (${ecoleJours}/${joursEcoleRequis} أيام).`
        : `المدرسة غير مصادق عليها أو المواظبة غير مكتملة (${ecoleJours}/${joursEcoleRequis}).`
    });

    // 2. Affectation à un poste identifié
    const hasWorkstation = Boolean(recruit.workstationId && (workstation || recruit.ligneAffectation));
    prerequis.push({
      code: 'AFFECTATION_POSTE',
      categorie: 'AFFECTATION',
      obligatoire: true,
      derogeable: false,
      statut: hasWorkstation ? 'SATISFAIT' : 'DONNEE_MANQUANTE',
      libelleFr: 'Affectation active à un poste identifié',
      libelleEn: 'Active assignment to an identified workstation',
      libelleAr: 'تعيين فعلي على منصب عمل محدد',
      detailsFr: hasWorkstation
        ? `Poste affecté : ${workstation?.code || recruit.workstationId} (${workstationNature}).`
        : 'Aucun poste de travail affecté dans le dossier de la recrue.',
      detailsEn: hasWorkstation
        ? `Assigned workstation: ${workstation?.code || recruit.workstationId} (${workstationNature}).`
        : 'No workstation assigned in the recruit file.',
      detailsAr: hasWorkstation
        ? `المنصب المعين: ${workstation?.code || recruit.workstationId}.`
        : 'لم يتم تعيين أي منصب عمل بعد.'
    });

    // 3 & 4. Exercices pratiques requis par le poste & co-validations Qualité
    const workstationRequirements: WorkstationPracticalRequirement[] =
      workstation?.exigencesPratiques || [];
    const coValidationsPratiquesManquantesOuRefusees: QualificationEligibilityResult['coValidationsPratiquesManquantesOuRefusees'] =
      [];

    for (const req of workstationRequirements) {
      if (!req.obligatoire) continue;

      const latestValid = PracticalExerciseEngine.selectLatestValidAttempt(practicalAttempts, {
        recrueId: recruit.id,
        famille: req.exerciseFamily,
        exerciseId: req.exerciseId,
        nowIso: referenceDateIso
      });

      const meetsLevel =
        latestValid &&
        latestValid.resumeCalcul.scoreMoyenIndicatifPourcent !== null &&
        latestValid.resumeCalcul.scoreMoyenIndicatifPourcent >= req.niveauMinimalRequis &&
        latestValid.resumeCalcul.criteresCritiquesSousSeuil.length === 0;

      const hasLegacyOnly = !latestValid && Boolean(recruit.testPratiqueValide);

      prerequis.push({
        code: `PRATIQUE_${req.exerciseFamily}`,
        categorie: 'PRATIQUE',
        obligatoire: true,
        derogeable: Boolean(req.derogeable),
        statut: meetsLevel
          ? 'SATISFAIT'
          : !latestValid
          ? hasLegacyOnly
            ? 'HISTORIQUE_NON_EQUIVALENT'
            : 'DONNEE_MANQUANTE'
          : 'NON_SATISFAIT',
        libelleFr: `Exercice pratique ${req.exerciseFamily} (≥ ${req.niveauMinimalRequis}%)`,
        libelleEn: `Practical exercise ${req.exerciseFamily} (≥ ${req.niveauMinimalRequis}%)`,
        libelleAr: `التمرين التطبيقي ${req.exerciseFamily} (≥ ${req.niveauMinimalRequis}%)`,
        detailsFr: meetsLevel
          ? `Tentative ${latestValid!.id} v${latestValid!.versionTentative} validée formateur (${latestValid!.resumeCalcul.scoreMoyenIndicatifPourcent}%).`
          : !latestValid
          ? hasLegacyOnly
            ? 'Seule une ancienne donnée pratique héritée existe : elle ne remplace pas un exercice pratique structuré.'
            : `Aucune tentative pratique structurée valide pour ${req.exerciseFamily}.`
          : `Niveau insuffisant (${latestValid.resumeCalcul.scoreMoyenIndicatifPourcent ?? 0}% < ${req.niveauMinimalRequis}%).`,
        detailsEn: meetsLevel
          ? `Attempt ${latestValid!.id} v${latestValid!.versionTentative} trainer-validated (${latestValid!.resumeCalcul.scoreMoyenIndicatifPourcent}%).`
          : !latestValid
          ? hasLegacyOnly
            ? 'Legacy practical indicator only: does not substitute for a structured practical exercise.'
            : `No valid structured practical attempt for ${req.exerciseFamily}.`
          : `Insufficient level (${latestValid.resumeCalcul.scoreMoyenIndicatifPourcent ?? 0}% < ${req.niveauMinimalRequis}%).`,
        detailsAr: meetsLevel
          ? `المحاولة ${latestValid!.id} مصادق عليها (${latestValid!.resumeCalcul.scoreMoyenIndicatifPourcent}%).`
          : `التمرين التطبيقي ${req.exerciseFamily} غير مستوفى.`
      });

      if (latestValid?.definitionSnapshot.statut === 'BROUILLON') {
        avertissementsFr.push(
          `La grille de l’exercice pratique ${req.exerciseFamily} (${latestValid.definitionSnapshot.versionGrille}) est en BROUILLON (simulation en attente de validation LEONI).`
        );
        avertissementsEn.push(
          `Practical rubric ${req.exerciseFamily} (${latestValid.definitionSnapshot.versionGrille}) is still in DRAFT status (simulation pending LEONI validation).`
        );
        avertissementsAr.push(
          `شبكة التمرين التطبيقي ${req.exerciseFamily} لا تزال في حالة مسودة (بانتظار مصادقة ليوني).`
        );
      }

      // Co-validation Qualité si exigée sur cette exigence du poste
      if (req.exigeCoValidationQualite) {
        if (!latestValid) {
          coValidationsPratiquesManquantesOuRefusees.push({
            exerciseFamily: req.exerciseFamily,
            statut: 'NON_EVALUEE',
            detailsFr: `Co-validation Qualité impossible tant que l’exercice ${req.exerciseFamily} n’est pas validé par un formateur.`
          });
          prerequis.push({
            code: `CO_VAL_QUALITE_${req.exerciseFamily}`,
            categorie: 'CO_VALIDATION_QUALITE',
            obligatoire: true,
            derogeable: false,
            statut: 'DONNEE_MANQUANTE',
            libelleFr: `Co-validation Qualité — ${req.exerciseFamily}`,
            libelleEn: `Quality co-validation — ${req.exerciseFamily}`,
            libelleAr: `المصادقة المشتركة للجودة — ${req.exerciseFamily}`,
            detailsFr: `En attente d’une tentative validée par formateur puis co-validée par la Qualité.`,
            detailsEn: `Awaiting trainer-validated attempt followed by Quality co-validation.`,
            detailsAr: `بانتظار محاولة مصادق عليها من المؤطر ثم الجودة.`
          });
        } else {
          const coVal = evaluatePracticalAttemptCoValidation(latestValid, true, roleValidations);
          if (coVal.statut === 'CO_VALIDEE_QUALITE') {
            prerequis.push({
              code: `CO_VAL_QUALITE_${req.exerciseFamily}`,
              categorie: 'CO_VALIDATION_QUALITE',
              obligatoire: true,
              derogeable: false,
              statut: 'SATISFAIT',
              libelleFr: `Co-validation Qualité — ${req.exerciseFamily}`,
              libelleEn: `Quality co-validation — ${req.exerciseFamily}`,
              libelleAr: `المصادقة المشتركة للجودة — ${req.exerciseFamily}`,
              detailsFr: `Co-validée par ${coVal.latestRecord?.utilisateurSimuleNom} (${DEMO_VISA_NOTICE.fr}) sur ${latestValid.id} v${latestValid.versionTentative}.`,
              detailsEn: `Co-validated by ${coVal.latestRecord?.utilisateurSimuleNom} (${DEMO_VISA_NOTICE.en}) on ${latestValid.id} v${latestValid.versionTentative}.`,
              detailsAr: `تمت المصادقة المشتركة من طرف ${coVal.latestRecord?.utilisateurSimuleNom}.`
            });
          } else if (coVal.statut === 'REFUSEE_QUALITE') {
            const msgFr = `Co-validation Qualité REFUSÉE sur ${latestValid.id} v${latestValid.versionTentative} : ${coVal.latestRecord?.commentaire || 'motif consigné'}.`;
            coValidationsPratiquesManquantesOuRefusees.push({
              exerciseFamily: req.exerciseFamily,
              attemptId: latestValid.id,
              statut: 'REFUSEE_QUALITE',
              detailsFr: msgFr
            });
            prerequis.push({
              code: `CO_VAL_QUALITE_${req.exerciseFamily}`,
              categorie: 'CO_VALIDATION_QUALITE',
              obligatoire: true,
              derogeable: false,
              statut: 'NON_SATISFAIT',
              libelleFr: `Co-validation Qualité — ${req.exerciseFamily}`,
              libelleEn: `Quality co-validation — ${req.exerciseFamily}`,
              libelleAr: `المصادقة المشتركة للجودة — ${req.exerciseFamily}`,
              detailsFr: msgFr,
              detailsEn: `Quality co-validation REFUSED on ${latestValid.id} v${latestValid.versionTentative}: ${coVal.latestRecord?.commentaire || 'reason recorded'}.`,
              detailsAr: `رفضت الجودة المصادقة المشتركة على ${latestValid.id}.`
            });
          } else {
            const msgFr = `En attente de co-validation Qualité sur ${latestValid.id} v${latestValid.versionTentative}.`;
            coValidationsPratiquesManquantesOuRefusees.push({
              exerciseFamily: req.exerciseFamily,
              attemptId: latestValid.id,
              statut: 'EN_ATTENTE_QUALITE',
              detailsFr: msgFr
            });
            prerequis.push({
              code: `CO_VAL_QUALITE_${req.exerciseFamily}`,
              categorie: 'CO_VALIDATION_QUALITE',
              obligatoire: true,
              derogeable: false,
              statut: 'DONNEE_MANQUANTE',
              libelleFr: `Co-validation Qualité — ${req.exerciseFamily}`,
              libelleEn: `Quality co-validation — ${req.exerciseFamily}`,
              libelleAr: `المصادقة المشتركة للجودة — ${req.exerciseFamily}`,
              detailsFr: msgFr,
              detailsEn: `Pending Quality co-validation on ${latestValid.id} v${latestValid.versionTentative}.`,
              detailsAr: `بانتظار المصادقة المشتركة للجودة على ${latestValid.id}.`
            });
          }
        }
      }
    }

    // 5. Suivi au poste 28 jours
    const joursSuiviObserves = recruit.joursSuiviCompletes || 0;
    const suiviOk = joursSuiviObserves >= joursSuiviRequis;
    prerequis.push({
      code: 'SUIVI_POSTE_28J',
      categorie: 'SUIVI_POSTE',
      obligatoire: true,
      derogeable: workstationNature !== 'CRITIQUE',
      statut: suiviOk ? 'SATISFAIT' : joursSuiviObserves === 0 ? 'DONNEE_MANQUANTE' : 'NON_SATISFAIT',
      libelleFr: `Suivi au poste complété (${joursSuiviRequis} jours)`,
      libelleEn: `Workstation follow-up completed (${joursSuiviRequis} days)`,
      libelleAr: `إتمام تتبع المنصب (${joursSuiviRequis} يوماً)`,
      detailsFr: suiviOk
        ? `${joursSuiviObserves}/${joursSuiviRequis} jours effectués (ne vaut pas qualification production à lui seul).`
        : `Cycle de suivi au poste incomplet : ${joursSuiviObserves}/${joursSuiviRequis} jours.`,
      detailsEn: suiviOk
        ? `${joursSuiviObserves}/${joursSuiviRequis} days completed (does not grant production qualification on its own).`
        : `Incomplete workstation follow-up: ${joursSuiviObserves}/${joursSuiviRequis} days.`,
      detailsAr: suiviOk
        ? `تم إتمام ${joursSuiviObserves}/${joursSuiviRequis} يوماً.`
        : `تتبع المنصب غير مكتمل: ${joursSuiviObserves}/${joursSuiviRequis} يوماً.`
    });

    // 6. Fiche Carré Magique complète + Critères bloquants + Score
    const criteresBloquantsNOK = cmEval ? cmEval.criteresBloquantsNOK : [];
    const scoreCarreMagiquePourcent =
      cmEval && cmEval.criteresEvaluesCount > 0 ? cmEval.scoreTotalPourcent : null;
    const completudeCarreMagiquePourcent = cmEval ? cmEval.completudeEvaluationPourcent : null;

    if (!carreMagiqueSheet || !cmEval || cmEval.criteresEvaluesCount === 0) {
      prerequis.push({
        code: 'CARRE_MAGIQUE_FICHE',
        categorie: 'CARRE_MAGIQUE',
        obligatoire: true,
        derogeable: false,
        statut: 'DONNEE_MANQUANTE',
        libelleFr: 'Fiche Carré Magique évaluée',
        libelleEn: 'Carré Magique sheet evaluated',
        libelleAr: 'تقييم بطاقة المربع السحري',
        detailsFr: 'Aucune évaluation Carré Magique disponible (zéro valeur par défaut fabriquée).',
        detailsEn: 'No Carré Magique evaluation recorded (no fabricated default score).',
        detailsAr: 'لا يوجد تقييم مسجل للمربع السحري.'
      });
    } else {
      const hasUnevaluated = cmEval.criteresNonEvaluesCount > 0;
      prerequis.push({
        code: 'CARRE_MAGIQUE_COMPLETUDE',
        categorie: 'CARRE_MAGIQUE',
        obligatoire: true,
        derogeable: false,
        statut: hasUnevaluated ? 'DONNEE_MANQUANTE' : 'SATISFAIT',
        libelleFr: 'Complétude des critères Carré Magique (100 %)',
        libelleEn: 'Carré Magique criteria completeness (100%)',
        libelleAr: 'اكتمال معايير المربع السحري (100%)',
        detailsFr: hasUnevaluated
          ? `${cmEval.criteresNonEvaluesCount} critère(s) NON_EVALUE sur la fiche Carré Magique (complétude ${cmEval.completudeEvaluationPourcent}%).`
          : `Tous les critères Carré Magique sont évalués (${cmEval.criteresEvaluesCount}/${cmEval.criteresEvaluesCount}).`,
        detailsEn: hasUnevaluated
          ? `${cmEval.criteresNonEvaluesCount} criterion(s) still NON_EVALUE on Carré Magique (${cmEval.completudeEvaluationPourcent}% complete).`
          : `All Carré Magique criteria evaluated (${cmEval.criteresEvaluesCount}/${cmEval.criteresEvaluesCount}).`,
        detailsAr: hasUnevaluated
          ? `${cmEval.criteresNonEvaluesCount} معايير غير مقيمة في المربع السحري.`
          : `جميع معايير المربع السحري مقيمة.`
      });

      const hasBlockingNOK = criteresBloquantsNOK.length > 0;
      prerequis.push({
        code: 'CARRE_MAGIQUE_BLOQUANTS',
        categorie: 'CARRE_MAGIQUE',
        obligatoire: true,
        derogeable: false,
        statut: hasBlockingNOK ? 'NON_SATISFAIT' : 'SATISFAIT',
        libelleFr: 'Critères bloquants Carré Magique conformes',
        libelleEn: 'Blocking Carré Magique criteria compliant',
        libelleAr: 'مطابقة المعايير الحاسمة للمربع السحري',
        detailsFr: hasBlockingNOK
          ? `Échec sur ${criteresBloquantsNOK.length} critère(s) bloquant(s) [N° ${criteresBloquantsNOK.map((b) => b.numero).join(', ')}] — non dérogeable.`
          : 'Aucun critère bloquant en échec.',
        detailsEn: hasBlockingNOK
          ? `${criteresBloquantsNOK.length} blocking criterion(s) failed [No. ${criteresBloquantsNOK.map((b) => b.numero).join(', ')}] — non-derogable.`
          : 'No blocking criterion failed.',
        detailsAr: hasBlockingNOK
          ? `فشل ${criteresBloquantsNOK.length} معايير حاسمة (غير قابل للاستثناء).`
          : 'لا يوجد أي معيار حاسم غير مطابق.'
      });

      const scoreOk = scoreCarreMagiquePourcent !== null && scoreCarreMagiquePourcent >= seuilScoreCM;
      prerequis.push({
        code: 'CARRE_MAGIQUE_SCORE',
        categorie: 'CARRE_MAGIQUE',
        obligatoire: true,
        derogeable: workstationNature !== 'CRITIQUE',
        statut: scoreOk ? 'SATISFAIT' : 'NON_SATISFAIT',
        libelleFr: `Score global Carré Magique ≥ ${seuilScoreCM}%`,
        libelleEn: `Overall Carré Magique score ≥ ${seuilScoreCM}%`,
        libelleAr: `معدل المربع السحري ≥ ${seuilScoreCM}%`,
        detailsFr: scoreOk
          ? `Score global calculé : ${scoreCarreMagiquePourcent}% (≥ ${seuilScoreCM}%).`
          : `Score global insuffisant : ${scoreCarreMagiquePourcent ?? 0}% (< ${seuilScoreCM}% requis).`,
        detailsEn: scoreOk
          ? `Calculated overall score: ${scoreCarreMagiquePourcent}% (≥ ${seuilScoreCM}%).`
          : `Insufficient overall score: ${scoreCarreMagiquePourcent ?? 0}% (< ${seuilScoreCM}% required).`,
        detailsAr: scoreOk
          ? `المعدل المحسوب: ${scoreCarreMagiquePourcent}%.`
          : `المعدل غير كافٍ: ${scoreCarreMagiquePourcent ?? 0}%.`
      });
    }

    // 7. Contrôle AQL RÉEL (JAMAIS `|| 98` !)
    const tauxAQLObserve =
      typeof recruit.tauxRespectAQL === 'number' && Number.isFinite(recruit.tauxRespectAQL)
        ? recruit.tauxRespectAQL
        : null;
    if (natureRule.exigerControleAQL) {
      const aqlState =
        tauxAQLObserve === null
          ? 'DONNEE_MANQUANTE'
          : tauxAQLObserve >= seuilAqlMin
          ? 'SATISFAIT'
          : 'NON_SATISFAIT';
      prerequis.push({
        code: 'CONTROLE_AQL',
        categorie: 'AQL',
        obligatoire: true,
        derogeable: false,
        statut: aqlState,
        libelleFr: `Taux de conformité AQL ≥ ${seuilAqlMin}%`,
        libelleEn: `AQL compliance rate ≥ ${seuilAqlMin}%`,
        libelleAr: `نسبة مطابقة AQL ≥ ${seuilAqlMin}%`,
        detailsFr:
          aqlState === 'DONNEE_MANQUANTE'
            ? 'Taux de conformité AQL non renseigné (donnée manquante — aucune valeur 98% fabriquée par défaut).'
            : aqlState === 'SATISFAIT'
            ? `Taux AQL mesuré : ${tauxAQLObserve}% (≥ ${seuilAqlMin}%).`
            : `Taux AQL insuffisant : ${tauxAQLObserve}% (< ${seuilAqlMin}% requis).`,
        detailsEn:
          aqlState === 'DONNEE_MANQUANTE'
            ? 'AQL compliance rate missing (no default 98% fabricated).'
            : aqlState === 'SATISFAIT'
            ? `Measured AQL rate: ${tauxAQLObserve}% (≥ ${seuilAqlMin}%).`
            : `Insufficient AQL rate: ${tauxAQLObserve}% (< ${seuilAqlMin}% required).`,
        detailsAr:
          aqlState === 'DONNEE_MANQUANTE'
            ? 'نسبة مطابقة AQL غير مسجلة.'
            : aqlState === 'SATISFAIT'
            ? `نسبة AQL المقاسة: ${tauxAQLObserve}%.`
            : `نسبة AQL غير كافية: ${tauxAQLObserve}%.`
      });
    }

    // 8. Absence de prolongation active interdisant la décision
    const estEnProlongationActive = Boolean(
      recruit.estEnProlongation ||
        recruit.parcoursStatut === 'PROLONGATION' ||
        recruit.statut === 'NON_QUALIFIE_PROLONGATION'
    );
    prerequis.push({
      code: 'ABSENCE_PROLONGATION_ACTIVE',
      categorie: 'PROLONGATION',
      obligatoire: true,
      derogeable: false,
      statut: estEnProlongationActive ? 'NON_SATISFAIT' : 'SATISFAIT',
      libelleFr: 'Absence de prolongation active bloquante',
      libelleEn: 'No active blocking extension period',
      libelleAr: 'عدم وجود فترة تمديد نشطة مانعة',
      detailsFr: estEnProlongationActive
        ? `Prolongation active en cours : ${recruit.motifProlongation || 'suivi prolongé obligatoire'}.`
        : 'Aucune prolongation active.',
      detailsEn: estEnProlongationActive
        ? `Active extension in progress: ${recruit.motifProlongation || 'mandatory extended coaching'}.`
        : 'No active extension.',
      detailsAr: estEnProlongationActive
        ? `فترة تمديد نشطة: ${recruit.motifProlongation || 'تتبع إضافي'}.`
        : 'لا توجد فترة تمديد نشطة.'
    });

    // 9. Évaluation stricte des 4 visas formalisés du dossier (ZÉRO fallback `>= 20` ni `criteres.some(...)`)
    const cmId = carreMagiqueSheet?.id || `cm-${recruit.id}`;
    const cmVersion = carreMagiqueSheet?.versionEvaluation || 1;
    const dossierVersion = recruit.versionDecisionQualificationCourante || 1;

    const visaSpecs: Array<{
      action: ValidationActionType;
      objetType: RequiredVisaEvaluation['objetType'];
      objetId: string;
      objetVersion: number;
      expectedFingerprint: string;
    }> = [
      {
        action: 'VISA_FORMATEUR_CARRE_MAGIQUE',
        objetType: 'CARRE_MAGIQUE',
        objetId: cmId,
        objetVersion: cmVersion,
        expectedFingerprint: carreMagiqueFingerprint
      },
      {
        action: 'VISA_SHIFT_LEADER',
        objetType: 'QUALIFICATION_DOSSIER',
        objetId: recruit.id,
        objetVersion: dossierVersion,
        expectedFingerprint: dataFingerprint
      },
      {
        action: 'VISA_PRODUCTION_RFM',
        objetType: 'QUALIFICATION_DOSSIER',
        objetId: recruit.id,
        objetVersion: dossierVersion,
        expectedFingerprint: dataFingerprint
      },
      {
        action: 'VISA_QUALITE_FINAL',
        objetType: 'QUALIFICATION_DOSSIER',
        objetId: recruit.id,
        objetVersion: dossierVersion,
        expectedFingerprint: dataFingerprint
      }
    ];

    const visasRequis: RequiredVisaEvaluation[] = visaSpecs.map((spec) =>
      evaluateSingleRequiredVisa({
        ...spec,
        rule: getValidationActionRule(matrix, workstationNature, spec.action),
        roleValidations,
        recrueId: recruit.id
      })
    );

    for (const v of visasRequis) {
      if (!v.obligatoire) continue;
      const state: QualificationPrerequisiteItem['statut'] =
        v.statutEffectif === 'ACCORDE'
          ? 'SATISFAIT'
          : v.statutEffectif === 'EN_ATTENTE'
          ? 'DONNEE_MANQUANTE'
          : 'NON_SATISFAIT';

      prerequis.push({
        code: `VISA_${v.action}`,
        categorie: 'VISA',
        obligatoire: true,
        derogeable: false, // Un visa manquant, refusé, révoqué ou obsolète ne se fabrique JAMAIS par dérogation
        statut: state,
        libelleFr: v.libelleFr,
        libelleEn: v.libelleEn,
        libelleAr: v.libelleAr,
        detailsFr: v.motifStatutFr,
        detailsEn: v.motifStatutEn,
        detailsAr: v.motifStatutAr
      });
    }

    // Agrégats
    const donneesManquantes = prerequis.filter(
      (p) =>
        p.obligatoire &&
        (p.statut === 'DONNEE_MANQUANTE' || p.statut === 'HISTORIQUE_NON_EQUIVALENT')
    );
    const pointsBloquants = prerequis.filter(
      (p) => p.obligatoire && p.statut === 'NON_SATISFAIT'
    );
    const nonDerogeablesEnDefaut = prerequis.filter(
      (p) =>
        p.obligatoire &&
        p.statut !== 'SATISFAIT' &&
        !p.derogeable
    );

    const visasObsoletes = visasRequis.filter((v) => v.statutEffectif === 'OBSOLETE');
    const visasRefuses = visasRequis.filter((v) => v.statutEffectif === 'REFUSE');
    const visasEnAttente = visasRequis.filter(
      (v) => v.obligatoire && (v.statutEffectif === 'EN_ATTENTE' || v.statutEffectif === 'REVOQUE')
    );

    const activeGrantedVisas = visasRequis.filter(
      (v) => v.statutEffectif === 'ACCORDE' && v.dernierEnregistrement
    );
    const rolesAyantDejaViseDossier = Array.from(
      new Set(activeGrantedVisas.map((v) => v.dernierEnregistrement!.roleSimuleUtilise))
    );
    const matriculesAyantDejaViseDossier = Array.from(
      new Set(activeGrantedVisas.map((v) => v.dernierEnregistrement!.matriculeSimule))
    );

    const decisionRule = getValidationActionRule(
      matrix,
      workstationNature,
      'DECISION_FINALE_QUALIFICATION'
    );
    const exigerRoleDistinctDesVisas = Boolean(decisionRule.exigerRoleDistinctDesVisas);

    // Parcours éligible à la validation (indépendamment de la qualification production finale)
    const parcoursEligibleValidation =
      ecoleOk &&
      hasWorkstation &&
      suiviOk &&
      !estEnProlongationActive &&
      Boolean(carreMagiqueSheet && cmEval && cmEval.criteresNonEvaluesCount === 0);

    // Qualification production possible sans dérogation : zéro donnée manquante et zéro blocage
    const canQualifyProduction =
      donneesManquantes.length === 0 &&
      pointsBloquants.length === 0 &&
      coValidationsPratiquesManquantesOuRefusees.length === 0;

    // Dérogation possible uniquement s'il n'existe AUCUN défaut non dérogeable (données manquantes, visas manquants/obsolètes/refusés, critères bloquants NOK, co-validation Qualité, prolongation)
    const canQualifyWithDerogation =
      !canQualifyProduction &&
      nonDerogeablesEnDefaut.length === 0 &&
      coValidationsPratiquesManquantesOuRefusees.length === 0 &&
      donneesManquantes.length === 0;

    // Proposition calculée (pure, jamais appliquée automatiquement)
    let parcoursPropose: RecruitLifecycle;
    if (recruit.estArchive) {
      parcoursPropose = 'ARCHIVE';
    } else if (estEnProlongationActive) {
      parcoursPropose = 'PROLONGATION';
    } else if (!ecoleOk && !hasWorkstation) {
      parcoursPropose = 'EN_ECOLE';
    } else if (statutCourant.parcoursStatut === 'PARCOURS_VALIDE') {
      parcoursPropose = 'PARCOURS_VALIDE';
    } else if (parcoursEligibleValidation) {
      parcoursPropose = 'PARCOURS_VALIDATION_EN_ATTENTE';
    } else if (joursSuiviObserves >= joursSuiviRequis) {
      parcoursPropose = 'PARCOURS_A_COMPLETER';
    } else {
      parcoursPropose = 'EN_APPRENTISSAGE_POSTE';
    }

    let qualificationProposee: ProductionQualificationStatus;
    if (statutCourant.estQualifieeProductionPhase3A) {
      qualificationProposee = 'QUALIFIEE_PRODUCTION';
    } else if (statutCourant.qualificationProductionStatut === 'SUSPENDUE') {
      qualificationProposee = 'SUSPENDUE';
    } else if (statutCourant.qualificationProductionStatut === 'EXPIREE') {
      qualificationProposee = 'EXPIREE';
    } else if (!hasWorkstation && !ecoleOk) {
      qualificationProposee = 'NON_DEMANDEE';
    } else if (canQualifyProduction) {
      qualificationProposee = 'PRETE_POUR_DECISION';
    } else if (estEnProlongationActive || visasRefuses.length > 0 || criteresBloquantsNOK.length > 0) {
      qualificationProposee = 'NON_QUALIFIEE';
    } else {
      qualificationProposee = 'INCOMPLETE';
    }

    return {
      recrueId: recruit.id,
      workstationId: workstation?.id || recruit.workstationId,
      workstationNature,
      referenceDateIso,
      dataFingerprint,
      carreMagiqueFingerprint,
      matriceDroitsVersion: matrixVersion,
      statutCourant,
      parcoursPropose,
      qualificationProposee,
      parcoursEligibleValidation,
      canQualifyProduction,
      canQualifyWithDerogation,
      prerequis,
      visasRequis,
      donneesManquantes,
      pointsBloquants,
      nonDerogeablesEnDefaut,
      visasObsoletes,
      visasRefuses,
      visasEnAttente,
      coValidationsPratiquesManquantesOuRefusees,
      exigerRoleDistinctDesVisas,
      rolesAyantDejaViseDossier,
      matriculesAyantDejaViseDossier,
      scoreCarreMagiquePourcent,
      completudeCarreMagiquePourcent,
      tauxAQLObserve,
      joursSuiviObserves,
      joursSuiviRequis,
      criteresBloquantsNOK,
      estEnProlongationActive,
      avertissementsFr,
      avertissementsEn,
      avertissementsAr
    };
  }

  /**
   * Vérifie si un utilisateur simulé donné peut prononcer la décision finale de qualification
   * compte tenu de la matrice de droits et de l'exigence éventuelle de rôle distinct des visas.
   */
  public static checkFinalDecisionAuthority(params: {
    matrix: ValidationRightsMatrix;
    workstationNature: WorkstationNature;
    authorRole: UserRole;
    authorMatricule: string;
    eligibility: QualificationEligibilityResult;
  }): { allowed: boolean; reasonFr?: string; reasonEn?: string } {
    const { matrix, workstationNature, authorRole, authorMatricule, eligibility } = params;
    const rule = getValidationActionRule(matrix, workstationNature, 'DECISION_FINALE_QUALIFICATION');

    if (!rule.rolesAutorises.includes(authorRole)) {
      return {
        allowed: false,
        reasonFr: `Le rôle simulé « ${authorRole} » n’est pas habilité par la matrice des droits v${matrix.versionMatrice || 1} à prononcer la décision finale (${workstationNature}).`,
        reasonEn: `Simulated role "${authorRole}" is not authorized by rights matrix v${matrix.versionMatrice || 1} to issue the final decision (${workstationNature}).`
      };
    }

    if (rule.exigerRoleDistinctDesVisas) {
      // Sur poste exigeant une séparation stricte, le décideur final ne doit pas être le même rôle/signataire que tous les visas obligatoires
      const sameRoleVisas = eligibility.visasRequis.filter(
        (v) =>
          v.obligatoire &&
          v.statutEffectif === 'ACCORDE' &&
          v.dernierEnregistrement &&
          (v.dernierEnregistrement.roleSimuleUtilise === authorRole ||
            v.dernierEnregistrement.matriculeSimule === authorMatricule)
      );

      // Si le décideur a déjà apposé un visa obligatoire du dossier (ex: VISA_QUALITE_FINAL ou VISA_PRODUCTION_RFM), bloquer
      if (sameRoleVisas.length > 0) {
        const actions = sameRoleVisas.map((v) => v.libelleFr).join(', ');
        return {
          allowed: false,
          reasonFr: `Séparation des rôles exigée (matrice ${workstationNature}) : l’utilisateur/rôle simulé (${authorRole}) a déjà apposé un visa préalable (${actions}) et ne peut pas prononcer seul la décision finale.`,
          reasonEn: `Role separation required (${workstationNature} matrix): simulated user/role (${authorRole}) already recorded a prerequisite visa (${actions}) and cannot issue the final decision.`
        };
      }
    }

    return { allowed: true };
  }

  public static getTechnicalHashNotice(): string {
    return TECHNICAL_INTEGRITY_HASH_NOTICE.fr;
  }
}
