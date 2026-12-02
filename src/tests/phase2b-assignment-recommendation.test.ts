/**
 * LEONI QualiTrack — Suite de tests Phase 2B :
 * - Moteur pur et déterministe de recommandation des postes (assignmentRecommendationEngine.ts)
 * - Exigences pratiques configurables par poste (WorkstationPracticalRequirement)
 * - Sélection stricte des tentatives pratiques (BROUILLON, REPRISE_DEMANDEE, ANNULEE, EXPIREE,
 *   VERSION_GRILLE_INCOMPATIBLE, cohérence poste, données historiques uniquement)
 * - Séparation compatibilité métier / score indicatif / besoin de production / dérogation
 * - Suppression intégrale des validations pratiques automatiques et fabriquées
 * - Cohérence limitée des preuves d'audit (QualificationEngine.bundleAuditEvidence)
 * - Migration v4 -> v5 (additive, idempotente, backup v4) & snapshots v5 / rétrocompatibilité v4
 */

import { describe, it, expect } from 'vitest';
import {
  AssignmentRecommendationEngine,
  evaluateSinglePracticalRequirement
} from '../engine/assignmentRecommendationEngine';
import {
  INITIAL_PRACTICAL_EXERCISE_DEFINITIONS,
  PracticalExerciseEngine
} from '../engine/practicalExerciseEngine';
import { PokaYokeEngine } from '../engine/pokaYoke';
import { QualificationEngine } from '../engine/qualificationEngine';
import { StorageRepository } from '../repositories/storageRepository';
import {
  PERSISTED_COLLECTIONS,
  STORAGE_MIGRATION_BACKUP_V4_KEY,
  STORAGE_SCHEMA_META_KEY,
  STORAGE_SCHEMA_VERSION,
  StorageLike,
  computeIntegrityChecksum,
  computeV4IntegrityChecksum
} from '../repositories/storageMigration';
import {
  ASSIGNMENT_RECOMMENDATION_MODEL_VERSION,
  AssignmentRecommendationParameters,
  DEFAULT_RECOMMENDATION_WEIGHTS,
  WorkstationPracticalRequirement
} from '../types/assignmentRecommendation';
import {
  PracticalExerciseAttempt,
  PracticalExerciseCriterionEvaluation,
  PracticalExerciseDefinition,
  PracticalExerciseFamily
} from '../types/practicalExercises';
import { EVALUATION_SCALE_VERSION } from '../types/evaluationScale';
import {
  DatabaseSnapshot,
  GestureEvaluationReport,
  ProductionNeed,
  Recruit,
  UserProfile,
  Workstation
} from '../types';

class MemoryStorage implements StorageLike {
  public store = new Map<string, string>();
  getItem(key: string): string | null {
    return this.store.has(key) ? this.store.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
}

const REF_DATE = '2026-06-15T10:00:00.000Z';

const PROD_MANAGER: UserProfile = {
  id: 'usr-prod-2b',
  matricule: 'PROD-2B-01',
  nom: 'Tazi',
  prenom: 'Youssef',
  email: 'youssef.tazi@example.invalid',
  role: 'RESPONSABLE_PRODUCTION',
  siteId: 'site-bsk'
};

const TRAINER_USER: UserProfile = {
  id: 'usr-trn-2b',
  matricule: 'TRN-2B-01',
  nom: 'Chraibi',
  prenom: 'Karim',
  email: 'karim.chraibi@example.invalid',
  role: 'FORMATEUR_ECOLE',
  siteId: 'site-bsk'
};

const DEFAULT_PARAMS: AssignmentRecommendationParameters = {
  modelVersion: ASSIGNMENT_RECOMMENDATION_MODEL_VERSION,
  dureeEcoleJoursRequis: 5,
  seuilNoteCritiqueDefaut: 16,
  poidsPratique: DEFAULT_RECOMMENDATION_WEIGHTS.pratique,
  poidsTheorie: DEFAULT_RECOMMENDATION_WEIGHTS.theorie,
  poidsAssiduite: DEFAULT_RECOMMENDATION_WEIGHTS.assiduite,
  validiteExercicePratiqueDefautMois: 6,
  exigerValidationEcolePourAffectation: true
};

function getDefByFamily(family: PracticalExerciseFamily): PracticalExerciseDefinition {
  const found = INITIAL_PRACTICAL_EXERCISE_DEFINITIONS.find((d) => d.famille === family);
  if (!found) throw new Error(`Definition introuvable pour ${family}`);
  return found;
}

function makeRecruit(overrides: Partial<Recruit> = {}): Recruit {
  return {
    id: 'rec-2b-test',
    cin: 'BK999111',
    statutLiaisonSAP: 'NON_TRANSMIS',
    nom: 'El Amrani',
    prenom: 'Nadia',
    dateNaissance: '1999-04-12',
    telephone: '0600000001',
    siteId: 'site-bsk',
    dateEntree: '2026-05-01',
    statut: 'EN_ECOLE',
    ecoleJoursValides: 5,
    ecoleValidee: true,
    ecoleScoreTheorie: 17,
    testPratiqueValide: false,
    joursSuiviCompletes: 0,
    carreMagiquePointsConformes: 0,
    qualifiee: false,
    visaQualite: false,
    visaProduction: false,
    estArchive: false,
    ...overrides
  };
}

function makeWorkstation(overrides: Partial<Workstation> = {}): Workstation {
  return {
    id: 'ws-test-1',
    code: 'WS-TST-01',
    intituleFr: 'Poste Test Assemblage',
    intituleAr: 'منصب اختبار التجميع',
    familleMetier: 'ASSEMBLAGE',
    typologie: 'INITIAL',
    siteId: 'site-bsk',
    segment: 'Engine Harness',
    ligne: 'Ligne A1',
    aptitudesRequisesFr: ['Dextérité'],
    aptitudesRequisesAr: ['مهارة يدوية'],
    formateurReferentMatricule: 'TRN-2B-01',
    formateurReferentNom: 'Karim Chraibi',
    prerequis: {
      assiduiteMinJours: 5,
      noteEcoleMin: 14,
      diplomeExige: false,
      testGesteReussiExige: false
    },
    exigencesPratiques: [],
    ...overrides
  };
}

function makeRequirement(
  family: PracticalExerciseFamily,
  overrides: Partial<WorkstationPracticalRequirement> = {}
): WorkstationPracticalRequirement {
  return {
    id: `req-${family.toLowerCase()}`,
    exerciseFamily: family,
    obligatoire: true,
    niveauMinimalRequis: 75,
    dureeValiditeMois: 6,
    criticite: 'CRITIQUE',
    derogeable: true,
    ...overrides
  };
}

function makeAttempt(
  family: PracticalExerciseFamily,
  options: {
    id?: string;
    recrueId?: string;
    statut?: 'BROUILLON' | 'COMPLETE' | 'ANNULEE';
    decision?: 'VALIDE_FORMATEUR' | 'REPRISE_DEMANDEE' | 'EN_ATTENTE';
    levelForAll?: 0 | 25 | 50 | 75 | 100 | 'NON_EVALUE';
    criterionOverrides?: Record<string, 0 | 25 | 50 | 75 | 100 | 'NON_EVALUE'>;
    dateCloture?: string;
    dateModification?: string;
    dateExpiration?: string;
    versionGrille?: string;
    workstationId?: string;
    exerciseId?: string;
  } = {}
): PracticalExerciseAttempt {
  const baseDef = getDefByFamily(family);
  const defSnapshot: PracticalExerciseDefinition = {
    ...baseDef,
    id: options.exerciseId || baseDef.id,
    versionGrille: options.versionGrille || baseDef.versionGrille
  };

  const level = options.levelForAll ?? 100;
  const evaluations: PracticalExerciseCriterionEvaluation[] = defSnapshot.criteres.map((c) => ({
    criterionId: c.id,
    criterionCode: c.code,
    niveauEvaluation:
      options.criterionOverrides && c.id in options.criterionOverrides
        ? options.criterionOverrides[c.id]
        : level,
    observationFormateur: `Obs ${c.code}`
  }));

  const resumeCalcul = PracticalExerciseEngine.evaluateAttempt(defSnapshot, evaluations);
  const statut = options.statut ?? 'COMPLETE';
  const decision =
    options.decision ?? (statut === 'COMPLETE' ? 'VALIDE_FORMATEUR' : 'EN_ATTENTE');
  const modDate = options.dateModification || options.dateCloture || '2026-06-01T10:00:00.000Z';

  return {
    id: options.id || `att-${family.toLowerCase()}-1`,
    recrueId: options.recrueId || 'rec-2b-test',
    exerciseId: defSnapshot.id,
    famille: family,
    versionTentative: 1,
    statut,
    definitionSnapshot: defSnapshot,
    workstationId: options.workstationId,
    dateDebut: '2026-06-01T09:00:00.000Z',
    dateCloture: statut === 'COMPLETE' ? options.dateCloture || modDate : undefined,
    dateExpiration: options.dateExpiration,
    evaluationScaleVersion: EVALUATION_SCALE_VERSION,
    evaluations,
    observationGlobaleFormateur: 'Observation test',
    formateurMatricule: 'TRN-2B-01',
    formateurNom: 'Karim Chraibi',
    formateurRole: 'FORMATEUR_ECOLE',
    horodatageCreation: '2026-06-01T09:00:00.000Z',
    horodatageDerniereModification: modDate,
    propositionCalculee: resumeCalcul.propositionCalculee,
    resumeCalcul,
    decisionHumaine: {
      decision,
      decideParMatricule: decision === 'EN_ATTENTE' ? undefined : 'TRN-2B-01',
      decideParNom: decision === 'EN_ATTENTE' ? undefined : 'Karim Chraibi',
      decideParRole: decision === 'EN_ATTENTE' ? undefined : 'FORMATEUR_ECOLE',
      dateDecision: decision === 'EN_ATTENTE' ? undefined : modDate,
      commentaire: decision === 'REPRISE_DEMANDEE' ? 'Reprise requise sur contrôle.' : 'OK démo',
      neConstituePasQualificationProduction: true,
      neRemplacePasCoValidationQualite: true
    },
    preuvesMetadata: [],
    ...(statut === 'ANNULEE'
      ? {
          motifAnnulation: 'Erreur de sélection de poste',
          annuleeParMatricule: 'TRN-2B-01',
          annuleeParNom: 'Karim Chraibi',
          dateAnnulation: modDate
        }
      : {})
  };
}

function makeLegacyGestureReport(
  overrides: Partial<GestureEvaluationReport> = {}
): GestureEvaluationReport {
  return {
    id: 'gest-legacy-1',
    recrueId: 'rec-2b-test',
    workstationId: 'ws-test-1',
    dateEvaluation: '2026-05-10',
    formateurMatricule: 'TRN-2B-01',
    formateurNom: 'Karim Chraibi',
    criteres: [],
    noteSur20: 18,
    resultatFinal: 'VALIDE',
    suggestionIAValideeParFormateur: false,
    commentaireGlobalFormateur: 'Ancien rapport /20',
    ...overrides
  };
}

describe('Phase 2B — Moteur pur de recommandation & suppression des validations automatiques', () => {
  it('1. Moteur pur : résultat strictement déterministe pour des entrées et une date de référence identiques', () => {
    const recruit = makeRecruit();
    const ws = makeWorkstation({
      exigencesPratiques: [makeRequirement('TAPING', { niveauMinimalRequis: 75 })]
    });
    const attempts = [makeAttempt('TAPING', { levelForAll: 100 })];

    const r1 = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit,
      workstation: ws,
      productionNeeds: [],
      practicalAttempts: attempts,
      parameters: DEFAULT_PARAMS,
      referenceDateIso: REF_DATE
    });
    const r2 = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit,
      workstation: ws,
      productionNeeds: [],
      practicalAttempts: attempts,
      parameters: DEFAULT_PARAMS,
      referenceDateIso: REF_DATE
    });

    expect(r1).toEqual(r2);
    expect(r1.estAideDecisionDemonstration).toBe(true);
    expect(r1.modelVersion).toBe(ASSIGNMENT_RECOMMENDATION_MODEL_VERSION);
    expect(r1.referenceDateIso).toBe(REF_DATE);
  });

  it('2. Poste sans exigence pratique configurée (0 exigence) : COMPATIBLE si prérequis école respectés', () => {
    const recruit = makeRecruit({ ecoleValidee: true, ecoleJoursValides: 5, ecoleScoreTheorie: 15 });
    const ws = makeWorkstation({
      id: 'ws-06',
      code: 'WS-LOG-06',
      exigencesPratiques: []
    });

    const res = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit,
      workstation: ws,
      productionNeeds: [],
      practicalAttempts: [],
      parameters: DEFAULT_PARAMS,
      referenceDateIso: REF_DATE
    });

    expect(res.statutRecommandation).toBe('COMPATIBLE');
    expect(res.exigencesPratiquesEvaluees).toHaveLength(0);
    expect(res.pointsBloquantsFr).toHaveLength(0);
    expect(res.donneesManquantesFr).toHaveLength(0);
  });

  it('3. Poste avec 1 exigence pratique obligatoire : COMPATIBLE quand tentative valide et conforme au niveau minimal', () => {
    const recruit = makeRecruit();
    const ws = makeWorkstation({
      exigencesPratiques: [makeRequirement('TAPING', { niveauMinimalRequis: 75 })]
    });
    const attempts = [makeAttempt('TAPING', { levelForAll: 100 })];

    const res = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit,
      workstation: ws,
      productionNeeds: [],
      practicalAttempts: attempts,
      parameters: DEFAULT_PARAMS,
      referenceDateIso: REF_DATE
    });

    expect(res.statutRecommandation).toBe('COMPATIBLE');
    expect(res.exigencesPratiquesEvaluees[0].statut).toBe('VALIDEE');
    expect(res.exigencesPratiquesEvaluees[0].conforme).toBe(true);
    expect(res.scoreIndicatif).not.toBeNull();
  });

  it('4. Poste avec plusieurs exigences obligatoires : COMPATIBLE uniquement quand TOUTES les exigences sont satisfaites', () => {
    const recruit = makeRecruit();
    const ws = makeWorkstation({
      exigencesPratiques: [
        makeRequirement('TAPING', { niveauMinimalRequis: 75 }),
        makeRequirement('TERMINAL_INSERTION', { niveauMinimalRequis: 75 })
      ]
    });

    const partialRes = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit,
      workstation: ws,
      productionNeeds: [],
      practicalAttempts: [makeAttempt('TAPING', { levelForAll: 100 })],
      parameters: DEFAULT_PARAMS,
      referenceDateIso: REF_DATE
    });
    expect(partialRes.statutRecommandation).toBe('DONNEES_INSUFFISANTES');
    expect(partialRes.exigencesPratiquesEvaluees.map((e) => e.statut)).toEqual([
      'VALIDEE',
      'NON_EVALUEE'
    ]);

    const fullRes = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit,
      workstation: ws,
      productionNeeds: [],
      practicalAttempts: [
        makeAttempt('TAPING', { levelForAll: 100 }),
        makeAttempt('TERMINAL_INSERTION', { levelForAll: 100 })
      ],
      parameters: DEFAULT_PARAMS,
      referenceDateIso: REF_DATE
    });
    expect(fullRes.statutRecommandation).toBe('COMPATIBLE');
    expect(fullRes.exigencesPratiquesEvaluees.every((e) => e.statut === 'VALIDEE')).toBe(true);
  });

  it('5. Exigence obligatoire NON_EVALUEE : DONNEES_INSUFFISANTES (distinct d’un échec, scoreIndicatif null)', () => {
    const recruit = makeRecruit();
    const ws = makeWorkstation({
      exigencesPratiques: [makeRequirement('TERMINAL_INSERTION')]
    });

    const res = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit,
      workstation: ws,
      productionNeeds: [],
      practicalAttempts: [],
      parameters: DEFAULT_PARAMS,
      referenceDateIso: REF_DATE
    });

    expect(res.statutRecommandation).toBe('DONNEES_INSUFFISANTES');
    expect(res.exigencesPratiquesEvaluees[0].statut).toBe('NON_EVALUEE');
    expect(res.scoreIndicatif).toBeNull();
    expect(res.donneesManquantesFr.length).toBeGreaterThan(0);
    expect(res.pointsBloquantsFr).toHaveLength(0);
  });

  it('6. Données historiques héritées uniquement (testPratiqueValide / ecoleScorePratique / GestureEvaluationReport VALIDE) : DONNEES_HISTORIQUES_UNIQUEMENT -> DONNEES_INSUFFISANTES', () => {
    const recruit = makeRecruit({
      testPratiqueValide: true,
      testPratiqueScore: 19,
      ecoleScorePratique: 18
    });
    const legacyReport = makeLegacyGestureReport({ recrueId: recruit.id, resultatFinal: 'VALIDE' });
    const ws = makeWorkstation({
      exigencesPratiques: [makeRequirement('TAPING')]
    });

    const res = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit,
      workstation: ws,
      productionNeeds: [],
      practicalAttempts: [],
      legacyGestureReports: [legacyReport],
      parameters: DEFAULT_PARAMS,
      referenceDateIso: REF_DATE
    });

    expect(res.exigencesPratiquesEvaluees[0].statut).toBe('DONNEES_HISTORIQUES_UNIQUEMENT');
    expect(res.contientDonneesHistoriquesUniquement).toBe(true);
    expect(res.statutRecommandation).toBe('DONNEES_INSUFFISANTES');
    expect(res.scoreIndicatif).toBeNull();
  });

  it('7. Tentative BROUILLON seule : ne satisfait jamais une exigence (NON_EVALUEE + avertissement brouillon)', () => {
    const recruit = makeRecruit();
    const ws = makeWorkstation({
      exigencesPratiques: [makeRequirement('TAPING')]
    });
    const draftAttempt = makeAttempt('TAPING', {
      id: 'att-draft-1',
      statut: 'BROUILLON',
      decision: 'EN_ATTENTE',
      levelForAll: 100
    });

    const res = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit,
      workstation: ws,
      productionNeeds: [],
      practicalAttempts: [draftAttempt],
      parameters: DEFAULT_PARAMS,
      referenceDateIso: REF_DATE
    });

    expect(res.exigencesPratiquesEvaluees[0].statut).toBe('NON_EVALUEE');
    expect(res.exigencesPratiquesEvaluees[0].brouillonEnCoursId).toBe('att-draft-1');
    expect(res.statutRecommandation).toBe('DONNEES_INSUFFISANTES');
    expect(res.avertissementsFr.some((a) => a.toLowerCase().includes('brouillon'))).toBe(true);
  });

  it('8. Tentative valide + BROUILLON plus récent : REVISION_EN_COURS -> COMPATIBLE_AVEC_ACCOMPAGNEMENT avec avertissement explicite', () => {
    const recruit = makeRecruit();
    const ws = makeWorkstation({
      exigencesPratiques: [makeRequirement('TAPING')]
    });
    const validAttempt = makeAttempt('TAPING', {
      id: 'att-valid-1',
      statut: 'COMPLETE',
      decision: 'VALIDE_FORMATEUR',
      levelForAll: 100,
      dateCloture: '2026-06-01T10:00:00.000Z'
    });
    const newerDraft = makeAttempt('TAPING', {
      id: 'att-draft-newer',
      statut: 'BROUILLON',
      decision: 'EN_ATTENTE',
      levelForAll: 75,
      dateModification: '2026-06-10T10:00:00.000Z'
    });

    const res = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit,
      workstation: ws,
      productionNeeds: [],
      practicalAttempts: [validAttempt, newerDraft],
      parameters: DEFAULT_PARAMS,
      referenceDateIso: REF_DATE
    });

    expect(res.exigencesPratiquesEvaluees[0].statut).toBe('REVISION_EN_COURS');
    expect(res.exigencesPratiquesEvaluees[0].tentativeRetenueId).toBe('att-valid-1');
    expect(res.exigencesPratiquesEvaluees[0].brouillonEnCoursId).toBe('att-draft-newer');
    expect(res.statutRecommandation).toBe('COMPATIBLE_AVEC_ACCOMPAGNEMENT');
    expect(res.avertissementsFr.length).toBeGreaterThan(0);
  });

  it('9. Tentative valide suivie d’une tentative clôturée REPRISE_DEMANDEE : INSUFFISANTE -> NON_RECOMMANDE (ne réutilise pas silencieusement l’ancienne valide)', () => {
    const recruit = makeRecruit();
    const ws = makeWorkstation({
      exigencesPratiques: [makeRequirement('TAPING')]
    });
    const olderValid = makeAttempt('TAPING', {
      id: 'att-old-valid',
      statut: 'COMPLETE',
      decision: 'VALIDE_FORMATEUR',
      levelForAll: 100,
      dateCloture: '2026-05-15T10:00:00.000Z'
    });
    const newerRework = makeAttempt('TAPING', {
      id: 'att-new-rework',
      statut: 'COMPLETE',
      decision: 'REPRISE_DEMANDEE',
      levelForAll: 50,
      dateCloture: '2026-06-10T10:00:00.000Z'
    });

    const res = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit,
      workstation: ws,
      productionNeeds: [],
      practicalAttempts: [olderValid, newerRework],
      parameters: DEFAULT_PARAMS,
      referenceDateIso: REF_DATE
    });

    expect(res.exigencesPratiquesEvaluees[0].statut).toBe('INSUFFISANTE');
    expect(res.exigencesPratiquesEvaluees[0].tentativeRepriseRecenteId).toBe('att-new-rework');
    expect(res.statutRecommandation).toBe('NON_RECOMMANDE');
    expect(
      res.exigencesPratiquesEvaluees[0].avertissementsFr.some((a) =>
        a.includes('att-old-valid')
      )
    ).toBe(true);
  });

  it('10. Tentative ANNULEE : seule -> NON_EVALUEE ; après une tentative clôturée valide -> conserve la précédente avec avertissement traçable', () => {
    const recruit = makeRecruit();
    const req = makeRequirement('TAPING');
    const ws = makeWorkstation({ exigencesPratiques: [req] });

    const cancelledAlone = makeAttempt('TAPING', {
      id: 'att-cancelled-only',
      statut: 'ANNULEE',
      decision: 'EN_ATTENTE',
      dateModification: '2026-06-08T10:00:00.000Z'
    });
    const evalAlone = evaluateSinglePracticalRequirement(
      recruit,
      ws,
      req,
      [cancelledAlone],
      [],
      DEFAULT_PARAMS,
      REF_DATE
    );
    expect(evalAlone.statut).toBe('NON_EVALUEE');
    expect(evalAlone.avertissementsFr.some((a) => a.toLowerCase().includes('annulée'))).toBe(true);

    const priorValid = makeAttempt('TAPING', {
      id: 'att-prior-valid',
      statut: 'COMPLETE',
      decision: 'VALIDE_FORMATEUR',
      levelForAll: 100,
      dateCloture: '2026-06-01T10:00:00.000Z'
    });
    const evalWithPrior = evaluateSinglePracticalRequirement(
      recruit,
      ws,
      req,
      [priorValid, cancelledAlone],
      [],
      DEFAULT_PARAMS,
      REF_DATE
    );
    expect(evalWithPrior.statut).toBe('VALIDEE');
    expect(evalWithPrior.tentativeRetenueId).toBe('att-prior-valid');
    expect(
      evalWithPrior.avertissementsFr.some(
        (a) => a.includes('att-cancelled-only') && a.includes('att-prior-valid')
      )
    ).toBe(true);
  });

  it('11. Tentative expirée (dateExpiration ou dureeValiditeMois par rapport à referenceDateIso) : EXPIREE -> NON_RECOMMANDE', () => {
    const recruit = makeRecruit();
    const ws = makeWorkstation({
      exigencesPratiques: [makeRequirement('TAPING', { dureeValiditeMois: 3 })]
    });

    // Cas A : expiration explicite dépassée
    const expiredExplicit = makeAttempt('TAPING', {
      id: 'att-exp-1',
      levelForAll: 100,
      dateCloture: '2026-05-01T10:00:00.000Z',
      dateExpiration: '2026-06-01T00:00:00.000Z'
    });
    const resExplicit = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit,
      workstation: ws,
      productionNeeds: [],
      practicalAttempts: [expiredExplicit],
      parameters: DEFAULT_PARAMS,
      referenceDateIso: REF_DATE
    });
    expect(resExplicit.exigencesPratiquesEvaluees[0].statut).toBe('EXPIREE');
    expect(resExplicit.statutRecommandation).toBe('NON_RECOMMANDE');

    // Cas B : expiration calculée par dureeValiditeMois (3 mois avant 2026-06-15 -> 2026-01-10 expiré)
    const expiredByDuration = makeAttempt('TAPING', {
      id: 'att-exp-2',
      levelForAll: 100,
      dateCloture: '2026-01-10T10:00:00.000Z'
    });
    const resDuration = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit,
      workstation: ws,
      productionNeeds: [],
      practicalAttempts: [expiredByDuration],
      parameters: DEFAULT_PARAMS,
      referenceDateIso: REF_DATE
    });
    expect(resDuration.exigencesPratiquesEvaluees[0].statut).toBe('EXPIREE');
    expect(resDuration.statutRecommandation).toBe('NON_RECOMMANDE');
  });

  it('12. Version de grille incompatible (versionGrille != versionGrilleAttendue) : VERSION_GRILLE_INCOMPATIBLE -> NON_RECOMMANDE', () => {
    const recruit = makeRecruit();
    const ws = makeWorkstation({
      exigencesPratiques: [
        makeRequirement('ELECTRICAL_TEST', { versionGrilleAttendue: '2.0-VALIDE' })
      ]
    });
    const oldGridAttempt = makeAttempt('ELECTRICAL_TEST', {
      levelForAll: 100,
      versionGrille: '1.0-BROUILLON'
    });

    const res = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit,
      workstation: ws,
      productionNeeds: [],
      practicalAttempts: [oldGridAttempt],
      parameters: DEFAULT_PARAMS,
      referenceDateIso: REF_DATE
    });

    expect(res.exigencesPratiquesEvaluees[0].statut).toBe('VERSION_GRILLE_INCOMPATIBLE');
    expect(res.exigencesPratiquesEvaluees[0].versionGrilleObservee).toBe('1.0-BROUILLON');
    expect(res.exigencesPratiquesEvaluees[0].versionGrilleAttendue).toBe('2.0-VALIDE');
    expect(res.statutRecommandation).toBe('NON_RECOMMANDE');
  });

  it('13. exigerCoherencePoste = true : ignore une tentative réalisée sur un autre poste et accepte le poste cible', () => {
    const recruit = makeRecruit();
    const ws = makeWorkstation({
      id: 'ws-target',
      code: 'WS-TARGET',
      exigencesPratiques: [
        makeRequirement('ELECTRICAL_TEST', { exigerCoherencePoste: true })
      ]
    });

    const otherStationAttempt = makeAttempt('ELECTRICAL_TEST', {
      id: 'att-other-ws',
      levelForAll: 100,
      workstationId: 'ws-other'
    });
    const resOther = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit,
      workstation: ws,
      productionNeeds: [],
      practicalAttempts: [otherStationAttempt],
      parameters: DEFAULT_PARAMS,
      referenceDateIso: REF_DATE
    });
    expect(resOther.exigencesPratiquesEvaluees[0].statut).toBe('NON_EVALUEE');
    expect(resOther.statutRecommandation).toBe('DONNEES_INSUFFISANTES');
    expect(resOther.avertissementsFr.some((a) => a.includes('WS-TARGET'))).toBe(true);

    const matchingAttempt = makeAttempt('ELECTRICAL_TEST', {
      id: 'att-matching-ws',
      levelForAll: 100,
      workstationId: 'ws-target'
    });
    const resMatch = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit,
      workstation: ws,
      productionNeeds: [],
      practicalAttempts: [otherStationAttempt, matchingAttempt],
      parameters: DEFAULT_PARAMS,
      referenceDateIso: REF_DATE
    });
    expect(resMatch.exigencesPratiquesEvaluees[0].statut).toBe('VALIDEE');
    expect(resMatch.exigencesPratiquesEvaluees[0].tentativeRetenueId).toBe('att-matching-ws');
    expect(resMatch.statutRecommandation).toBe('COMPATIBLE');
  });

  it('14. Critère critique sous seuil ou moyenne inférieure au niveauMinimalRequis : INSUFFISANTE -> NON_RECOMMANDE', () => {
    const recruit = makeRecruit();
    const def = getDefByFamily('TERMINAL_INSERTION');
    const firstCritical = def.criteres.find((c) => c.critique)!;
    const ws = makeWorkstation({
      exigencesPratiques: [makeRequirement('TERMINAL_INSERTION', { niveauMinimalRequis: 100 })]
    });

    // Cas A : critère critique à 75% (< 100%)
    const attCritFail = makeAttempt('TERMINAL_INSERTION', {
      levelForAll: 100,
      criterionOverrides: { [firstCritical.id]: 75 }
    });
    const resCritFail = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit,
      workstation: ws,
      productionNeeds: [],
      practicalAttempts: [attCritFail],
      parameters: DEFAULT_PARAMS,
      referenceDateIso: REF_DATE
    });
    expect(resCritFail.exigencesPratiquesEvaluees[0].statut).toBe('INSUFFISANTE');
    expect(resCritFail.exigencesPratiquesEvaluees[0].criteresCritiquesSousSeuilCount).toBeGreaterThan(0);
    expect(resCritFail.statutRecommandation).toBe('NON_RECOMMANDE');

    // Cas B : tous critères critiques à 100%, mais critère non-critique à 25% faisant tomber la moyenne sous 100%
    const nonCritical = def.criteres.find((c) => !c.critique)!;
    const attBelowMean = makeAttempt('TERMINAL_INSERTION', {
      levelForAll: 100,
      criterionOverrides: { [nonCritical.id]: 25 }
    });
    const resBelowMean = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit,
      workstation: ws,
      productionNeeds: [],
      practicalAttempts: [attBelowMean],
      parameters: DEFAULT_PARAMS,
      referenceDateIso: REF_DATE
    });
    expect(resBelowMean.exigencesPratiquesEvaluees[0].statut).toBe('INSUFFISANTE');
    expect(resBelowMean.statutRecommandation).toBe('NON_RECOMMANDE');
  });

  it('15. Une excellente note théorique (20/20) ne compense JAMAIS une exigence pratique manquante ou insuffisante', () => {
    const recruit = makeRecruit({
      ecoleValidee: true,
      ecoleJoursValides: 5,
      ecoleScoreTheorie: 20
    });
    const ws = makeWorkstation({
      exigencesPratiques: [makeRequirement('TAPING', { niveauMinimalRequis: 75 })]
    });

    // Pratique manquante
    const resMissing = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit,
      workstation: ws,
      productionNeeds: [],
      practicalAttempts: [],
      parameters: DEFAULT_PARAMS,
      referenceDateIso: REF_DATE
    });
    expect(resMissing.statutRecommandation).toBe('DONNEES_INSUFFISANTES');
    expect(resMissing.scoreIndicatif).toBeNull();

    // Pratique insuffisante
    const resInsuff = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit,
      workstation: ws,
      productionNeeds: [],
      practicalAttempts: [makeAttempt('TAPING', { decision: 'REPRISE_DEMANDEE', levelForAll: 25 })],
      parameters: DEFAULT_PARAMS,
      referenceDateIso: REF_DATE
    });
    expect(resInsuff.statutRecommandation).toBe('NON_RECOMMANDE');
  });

  it('16. Un besoin de production urgent/critique ne contourne JAMAIS une exigence critique et reste strictement distinct de la compatibilité', () => {
    const recruit = makeRecruit({ ecoleScoreTheorie: 19 });
    const ws = makeWorkstation({
      id: 'ws-elec-crit',
      code: 'WS-ELEC-CRIT',
      typologie: 'CRITIQUE',
      exigencesPratiques: [
        makeRequirement('ELECTRICAL_TEST', {
          obligatoire: true,
          criticite: 'CRITIQUE',
          derogeable: false
        })
      ]
    });
    const urgentNeed: ProductionNeed = {
      id: 'need-urgent-1',
      siteId: 'site-bsk',
      workstationId: 'ws-elec-crit',
      workstationCode: 'WS-ELEC-CRIT',
      workstationIntituleFr: 'Contrôle électrique',
      workstationIntituleAr: 'اختبار كهربائي',
      typologie: 'CRITIQUE',
      segment: 'Engine Harness',
      ligne: 'Ligne A1',
      quantiteDemandee: 10,
      quantitePourvue: 0,
      priorite: 'CRITIQUE',
      dateCible: '2026-06-16',
      statut: 'OUVERT'
    };

    const resMissing = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit,
      workstation: ws,
      productionNeeds: [urgentNeed],
      practicalAttempts: [],
      parameters: DEFAULT_PARAMS,
      referenceDateIso: REF_DATE
    });
    expect(resMissing.statutRecommandation).toBe('DONNEES_INSUFFISANTES');
    expect(resMissing.besoinProduction?.estDistinctDeCompatibilite).toBe(true);
    expect(resMissing.besoinProduction?.priorite).toBe('CRITIQUE');
    expect(resMissing.derogationPossible).toBe(false);

    const resFailed = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit,
      workstation: ws,
      productionNeeds: [urgentNeed],
      practicalAttempts: [
        makeAttempt('ELECTRICAL_TEST', { decision: 'REPRISE_DEMANDEE', levelForAll: 50 })
      ],
      parameters: DEFAULT_PARAMS,
      referenceDateIso: REF_DATE
    });
    expect(resFailed.statutRecommandation).toBe('NON_RECOMMANDE');
    expect(resFailed.besoinProduction?.estDistinctDeCompatibilite).toBe(true);
    expect(resFailed.derogationPossible).toBe(false);
  });

  it('17. Écart sur une exigence optionnelle (obligatoire = false) : COMPATIBLE_AVEC_ACCOMPAGNEMENT avec plan d’accompagnement', () => {
    const recruit = makeRecruit();
    const ws = makeWorkstation({
      exigencesPratiques: [
        makeRequirement('TAPING', { obligatoire: true, niveauMinimalRequis: 75 }),
        makeRequirement('TERMINAL_INSERTION', {
          obligatoire: false,
          criticite: 'STANDARD',
          niveauMinimalRequis: 75,
          commentaireAccompagnement: 'Double contrôle tuteur sur les 5 premiers faisceaux.'
        })
      ]
    });

    const res = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit,
      workstation: ws,
      productionNeeds: [],
      practicalAttempts: [makeAttempt('TAPING', { levelForAll: 100 })],
      parameters: DEFAULT_PARAMS,
      referenceDateIso: REF_DATE
    });

    expect(res.statutRecommandation).toBe('COMPATIBLE_AVEC_ACCOMPAGNEMENT');
    expect(res.estCompatibleOuAccompagne).toBe(true);
    expect(
      res.accompagnementRequisFr.some((t) =>
        t.includes('Double contrôle tuteur sur les 5 premiers faisceaux.')
      )
    ).toBe(true);
  });

  it('18. La modification dynamique des exigences pratiques d’un poste met à jour la recommandation SANS muter aucune tentative clôturée', async () => {
    const storage = new MemoryStorage();
    const repo = new StorageRepository(storage);
    const recruitsPage = await repo.getAllRecruits({ page: 1, pageSize: 50 });
    const recruit = recruitsPage.data.find((r) => r.ecoleValidee && r.statut === 'EN_ECOLE')!;
    const workstations = await repo.getAllWorkstations();
    const ws = workstations.find((w) => w.id === 'ws-06')!;

    // Créer et clôturer une tentative TAPING valide
    const defs = await repo.getPracticalExerciseDefinitions({ includeDrafts: true });
    const defTaping = defs.find((d) => d.famille === 'TAPING')!;
    const draft = await repo.createPracticalExerciseDraft(
      { recrueId: recruit.id, exerciseId: defTaping.id },
      TRAINER_USER
    );
    await repo.savePracticalExerciseCriteria(
      draft.id,
      {
        evaluations: defTaping.criteres.map((c) => ({
          criterionId: c.id,
          criterionCode: c.code,
          niveauEvaluation: 100,
          observationFormateur: 'Conforme'
        }))
      },
      TRAINER_USER
    );
    const closedAttempt = await repo.completePracticalExerciseAttempt(
      draft.id,
      { decision: 'VALIDE_FORMATEUR', commentaire: 'Validation démo' },
      TRAINER_USER
    );
    const snapshotBefore = JSON.stringify(closedAttempt);

    // ws-06 n'a initialement aucune exigence -> COMPATIBLE
    const beforeSug = (
      await repo.calculateAssignmentSuggestions(recruit.id, { referenceDateIso: REF_DATE })
    ).find((s) => s.workstation.id === 'ws-06')!;
    expect(beforeSug.recommendation.statutRecommandation).toBe('COMPATIBLE');

    // Ajout dynamique d'une exigence obligatoire ELECTRICAL_TEST sur ws-06
    await repo.updateWorkstation(
      ws.id,
      {
        exigencesPratiques: [
          makeRequirement('ELECTRICAL_TEST', { id: 'req-dyn-elec', obligatoire: true })
        ]
      },
      PROD_MANAGER
    );

    const afterSug = (
      await repo.calculateAssignmentSuggestions(recruit.id, { referenceDateIso: REF_DATE })
    ).find((s) => s.workstation.id === 'ws-06')!;
    expect(afterSug.recommendation.statutRecommandation).toBe('DONNEES_INSUFFISANTES');

    // Vérifier que la tentative clôturée n'a subi aucune mutation
    const attemptsAfter = await repo.getPracticalExerciseAttempts({ recrueId: recruit.id });
    const attemptAfter = attemptsAfter.find((a) => a.id === closedAttempt.id)!;
    expect(JSON.stringify(attemptAfter)).toBe(snapshotBefore);
  });

  it('19. assignRecruitToWorkstation ne fabrique aucune validation pratique/score/qualification, persiste un snapshot immuable et détecte un fingerprint obsolète', async () => {
    const storage = new MemoryStorage();
    const repo = new StorageRepository(storage);
    const recruit = (await repo.getAllRecruits({ page: 1, pageSize: 50 })).data.find(
      (r) => r.ecoleValidee && r.statut === 'EN_ECOLE'
    )!;
    const ws = (await repo.getAllWorkstations()).find((w) => w.id === 'ws-06')!;

    // Vérifier détection de données obsolètes (STALE_RECOMMENDATION)
    await expect(
      repo.assignRecruitToWorkstation(recruit.id, ws.id, PROD_MANAGER, {
        expectedDataFingerprint: 'fp-stale-invalid',
        referenceDateIso: REF_DATE
      })
    ).rejects.toThrow(/STALE_RECOMMENDATION:/);

    const suggestion = (
      await repo.calculateAssignmentSuggestions(recruit.id, { referenceDateIso: REF_DATE })
    ).find((s) => s.workstation.id === ws.id)!;

    const updated = await repo.assignRecruitToWorkstation(recruit.id, ws.id, PROD_MANAGER, {
      expectedDataFingerprint: suggestion.recommendation.dataFingerprint,
      referenceDateIso: REF_DATE
    });

    // Zéro validation pratique fabriquée, zéro score 17/15, zéro qualification/visa
    expect(updated.testPratiqueValide).not.toBe(true);
    expect(updated.testPratiqueScore).toBeUndefined();
    expect(updated.carreMagiquePointsConformes).toBe(0);
    expect(updated.qualifiee).toBe(false);
    expect(updated.visaQualite).toBe(false);
    expect(updated.visaProduction).toBe(false);

    // Snapshot de recommandation immuable persisté
    const snapshots = await repo.getAssignmentRecommendationSnapshots(recruit.id);
    expect(snapshots).toHaveLength(1);
    expect(snapshots[0].workstationId).toBe(ws.id);
    expect(snapshots[0].statutRecommandationInitial).toBe('COMPATIBLE');
    expect(snapshots[0].estDerogation).toBe(false);
    expect(snapshots[0].roleSimuleNonAuthentifie).toBe(true);
    expect(updated.traceAffectation?.recommendationSnapshotId).toBe(snapshots[0].id);
  });

  it('20. Dérogation d’affectation : conserve le poste cible, préserve le statut initial défavorable, bloque les exigences non dérogeables (ws-05) et journalise le rôle simulé', async () => {
    const storage = new MemoryStorage();
    const repo = new StorageRepository(storage);
    const recruit = (await repo.getAllRecruits({ page: 1, pageSize: 50 })).data.find(
      (r) => r.ecoleValidee && r.statut === 'EN_ECOLE'
    )!;

    // ws-05 a une exigence ELECTRICAL_TEST non dérogeable -> refus même avec motif de dérogation
    await expect(
      repo.assignRecruitToWorkstation(recruit.id, 'ws-05', PROD_MANAGER, {
        estDerogation: true,
        motifDerogation: 'Urgence ligne client',
        referenceDateIso: REF_DATE
      })
    ).rejects.toThrow(/non dérogeable/i);

    // ws-01 a une exigence TAPING obligatoire dérogeable, non évaluée pour cette recrue -> dérogation tracée
    const ws01 = (await repo.getAllWorkstations()).find((w) => w.id === 'ws-01')!;
    const assigned = await repo.assignRecruitToWorkstation(recruit.id, 'ws-01', PROD_MANAGER, {
      estDerogation: true,
      motifDerogation: 'Besoin temporaire avec tuteur dédié',
      referenceDateIso: REF_DATE
    });

    expect(assigned.ligneAffectation).toBe(ws01.ligne);
    expect(assigned.testPratiqueValide).not.toBe(true);
    expect(assigned.testPratiqueScore).toBeUndefined();
    expect(assigned.traceAffectation?.estDerogation).toBe(true);
    expect(assigned.traceAffectation?.statutRecommandationInitial).toBe('DONNEES_INSUFFISANTES');

    const snapshots = await repo.getAssignmentRecommendationSnapshots(recruit.id);
    expect(snapshots).toHaveLength(1);
    expect(snapshots[0].estDerogation).toBe(true);
    expect(snapshots[0].statutRecommandationInitial).toBe('DONNEES_INSUFFISANTES');
    expect(snapshots[0].roleSimuleNonAuthentifie).toBe(true);
    expect(snapshots[0].motifDerogation).toBe('Besoin temporaire avec tuteur dédié');

    const logs = await repo.getAllAuditLogs();
    const audit = logs.find(
      (l) =>
        l.estDerogation &&
        l.entiteId === recruit.id &&
        l.details.includes('AFFECTATION DÉROGATOIRE')
    );
    expect(audit).toBeDefined();
    expect(audit?.estDerogation).toBe(true);
    expect(audit?.details.toLowerCase()).toContain('rôle simulé non authentifié');
  });

  it('21. PokaYokeEngine : refuse les anciens champs ecoleScorePratique/testPratiqueValide, distingue les types de blocage et respecte derogeable = false', () => {
    const legacyRecruit = makeRecruit({
      ecoleValidee: true,
      ecoleJoursValides: 5,
      ecoleScoreTheorie: 18,
      ecoleScorePratique: 19,
      testPratiqueValide: true
    });

    // Cas A : Données pratiques structurées manquantes malgré champs legacy positifs
    const wsMissing = makeWorkstation({
      exigencesPratiques: [makeRequirement('TAPING', { derogeable: true })]
    });
    const recMissing = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit: legacyRecruit,
      workstation: wsMissing,
      productionNeeds: [],
      practicalAttempts: [],
      parameters: DEFAULT_PARAMS,
      referenceDateIso: REF_DATE
    });
    const pyMissing = PokaYokeEngine.evaluate('AFFECTATION_POSTE', {
      recruit: legacyRecruit,
      currentUser: PROD_MANAGER,
      workstation: wsMissing,
      parameters: [],
      recommendation: recMissing
    });
    expect(pyMissing.autorise).toBe(false);
    expect(pyMissing.motifBlocageType).toBe('DONNEES_MANQUANTES');
    expect(pyMissing.derogationPossible).toBe(true);

    // Cas B : Compétence insuffisante
    const recInsuff = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit: legacyRecruit,
      workstation: wsMissing,
      productionNeeds: [],
      practicalAttempts: [makeAttempt('TAPING', { decision: 'REPRISE_DEMANDEE', levelForAll: 50 })],
      parameters: DEFAULT_PARAMS,
      referenceDateIso: REF_DATE
    });
    const pyInsuff = PokaYokeEngine.evaluate('AFFECTATION_POSTE', {
      recruit: legacyRecruit,
      currentUser: PROD_MANAGER,
      workstation: wsMissing,
      parameters: [],
      recommendation: recInsuff
    });
    expect(pyInsuff.autorise).toBe(false);
    expect(pyInsuff.motifBlocageType).toBe('COMPETENCE_INSUFFISANTE');

    // Cas C : Exigence expirée ou version incompatible
    const recExpired = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit: legacyRecruit,
      workstation: wsMissing,
      productionNeeds: [],
      practicalAttempts: [
        makeAttempt('TAPING', {
          levelForAll: 100,
          dateCloture: '2025-01-01T10:00:00.000Z',
          dateExpiration: '2025-07-01T00:00:00.000Z'
        })
      ],
      parameters: DEFAULT_PARAMS,
      referenceDateIso: REF_DATE
    });
    const pyExpired = PokaYokeEngine.evaluate('AFFECTATION_POSTE', {
      recruit: legacyRecruit,
      currentUser: PROD_MANAGER,
      workstation: wsMissing,
      parameters: [],
      recommendation: recExpired
    });
    expect(pyExpired.autorise).toBe(false);
    expect(pyExpired.motifBlocageType).toBe('EXIGENCE_EXPIREE_OU_VERSION');

    // Cas D : Exigence non dérogeable -> derogationPossible = false
    const wsNonDerog = makeWorkstation({
      exigencesPratiques: [makeRequirement('ELECTRICAL_TEST', { derogeable: false })]
    });
    const recNonDerog = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit: legacyRecruit,
      workstation: wsNonDerog,
      productionNeeds: [],
      practicalAttempts: [],
      parameters: DEFAULT_PARAMS,
      referenceDateIso: REF_DATE
    });
    const pyNonDerog = PokaYokeEngine.evaluate('AFFECTATION_POSTE', {
      recruit: legacyRecruit,
      currentUser: PROD_MANAGER,
      workstation: wsNonDerog,
      parameters: [],
      recommendation: recNonDerog
    });
    expect(pyNonDerog.autorise).toBe(false);
    expect(pyNonDerog.derogationPossible).toBe(false);
  });

  it('22. saveGestureEvaluation ne mute pas Recruit.testPratiqueValide/Score et run20kBenchmark ne fabrique aucun visa/validation ni ne pollue les collections métier', async () => {
    const storage = new MemoryStorage();
    const repo = new StorageRepository(storage);
    const recruitsBefore = (await repo.getAllRecruits({ page: 1, pageSize: 50 })).data;
    const recruit = recruitsBefore.find((r) => r.statut === 'EN_ECOLE')!;
    const initialValide = recruit.testPratiqueValide;
    const initialScore = recruit.testPratiqueScore;

    await repo.saveGestureEvaluation(
      {
        recrueId: recruit.id,
        workstationId: 'ws-01',
        dateEvaluation: '2026-06-10',
        formateurMatricule: 'TRN-2B-01',
        formateurNom: 'Karim Chraibi',
        criteres: [],
        noteSur20: 19,
        resultatFinal: 'VALIDE',
        suggestionIAValideeParFormateur: false,
        commentaireGlobalFormateur: 'Historique lecture seule'
      },
      TRAINER_USER
    );

    const afterSave = (await repo.getRecruitById(recruit.id))!;
    expect(afterSave.testPratiqueValide).toBe(initialValide);
    expect(afterSave.testPratiqueScore).toBe(initialScore);

    const bench = await repo.run20kBenchmark();
    expect(bench.totalRecruesTest).toBe(20000);
    const recruitsAfter = (await repo.getAllRecruits({ page: 1, pageSize: 50 })).data;
    expect(recruitsAfter.length).toBe(recruitsBefore.length);
  });

  it('23. QualificationEngine.bundleAuditEvidence : un GestureEvaluationReport A_REVOIR/ECHEC ne compte jamais comme preuve positive ; preuves structurées et historiques séparées', () => {
    const recruit = makeRecruit({
      testPratiqueValide: false,
      statut: 'EN_APPRENTISSAGE_POSTE'
    });

    const failedGesture = makeLegacyGestureReport({
      id: 'gest-fail-1',
      recrueId: recruit.id,
      noteSur20: 9,
      resultatFinal: 'ECHEC'
    });
    const reviewGesture = makeLegacyGestureReport({
      id: 'gest-review-1',
      recrueId: recruit.id,
      noteSur20: 12,
      resultatFinal: 'A_REVOIR'
    });

    const bundleFail = QualificationEngine.bundleAuditEvidence(
      recruit,
      null,
      null,
      failedGesture,
      [],
      [],
      [],
      REF_DATE
    );
    expect(bundleFail.preuvesPratiquesHistoriques?.estPreuvePositiveHistorique).toBe(false);
    expect(bundleFail.preuvesPratiquesHistoriques?.legacyGestureResultat).toBe('ECHEC');
    expect(bundleFail.preuvesPratiquesStructurees?.tentativesValidesCount).toBe(0);
    // Seulement école validée (1/5 = 20%), pas le point de preuve pratique
    expect(bundleFail.indiceCompletudePreuves).toBe(20);

    const bundleReview = QualificationEngine.bundleAuditEvidence(
      recruit,
      null,
      null,
      reviewGesture,
      [],
      [],
      [],
      REF_DATE
    );
    expect(bundleReview.preuvesPratiquesHistoriques?.estPreuvePositiveHistorique).toBe(false);
    expect(bundleReview.indiceCompletudePreuves).toBe(20);

    // Avec une tentative structurée valide Phase 2A/2B : séparée et reflétée dans preuvesPratiquesStructurees
    const validAttempt = makeAttempt('TAPING', {
      recrueId: recruit.id,
      levelForAll: 100
    });
    const bundleStructured = QualificationEngine.bundleAuditEvidence(
      recruit,
      null,
      null,
      failedGesture,
      [],
      [],
      [validAttempt],
      REF_DATE
    );
    expect(bundleStructured.preuvesPratiquesStructurees?.tentativesValidesCount).toBe(1);
    expect(bundleStructured.preuvesPratiquesStructurees?.famillesValidees).toEqual(['TAPING']);
    expect(bundleStructured.preuvesPratiquesHistoriques?.estPreuvePositiveHistorique).toBe(false);
    // École validée + preuve pratique structurée (2/5 = 40%)
    expect(bundleStructured.indiceCompletudePreuves).toBe(40);
  });

  it('24. Migration v4 -> v5 (additive, idempotente, backup v4, préservation exigencesPerso & tentatives) + snapshots v5 (23 collections, CHK-V5-) & rétrocompatibilité v4', async () => {
    const storage = new MemoryStorage();

    const wsV4Key = PERSISTED_COLLECTIONS.find((c) => c.name === 'workstations')!.v4Key!;
    const attV4Key = PERSISTED_COLLECTIONS.find((c) => c.name === 'practicalExerciseAttempts')!.v4Key!;
    const recV4Key = PERSISTED_COLLECTIONS.find((c) => c.name === 'recruits')!.v4Key!;

    // Construire un stockage v4 simulé avec un poste personnalisé (exigencesPratiques: []) et une tentative v4
    const customWorkstations: Workstation[] = [
      makeWorkstation({
        id: 'ws-custom-empty',
        code: 'WS-CUST-00',
        exigencesPratiques: [] // volontairement vide : ne doit PAS être écrasé
      }),
      makeWorkstation({
        id: 'ws-01',
        code: 'WS-ASS-01',
        exigencesPratiques: undefined // absent en v4 -> doit recevoir les exigences de démo
      })
    ];
    const v4Attempt = makeAttempt('TAPING', { id: 'att-v4-preserved', levelForAll: 100 });

    storage.setItem(wsV4Key, JSON.stringify(customWorkstations));
    storage.setItem(attV4Key, JSON.stringify([v4Attempt]));
    storage.setItem(recV4Key, JSON.stringify([makeRecruit()]));

    // 1er chargement : migration v4 -> v10
    const repo1 = new StorageRepository(storage);
    expect(STORAGE_SCHEMA_VERSION).toBe(10);
    expect(PERSISTED_COLLECTIONS).toHaveLength(35);

    const metaAfter = JSON.parse(storage.getItem(STORAGE_SCHEMA_META_KEY)!);
    expect(metaAfter.schemaVersion).toBe(10);
    expect(metaAfter.collectionsCount).toBe(35);

    // Sauvegarde brute v4 présente
    const backupV4Raw = storage.getItem(STORAGE_MIGRATION_BACKUP_V4_KEY);
    expect(backupV4Raw).toBeTruthy();

    // Poste avec [] préservé intact ; poste ws-01 sans champ reçoit ses exigences de démo
    const migratedWs = await repo1.getAllWorkstations();
    const wsCustom = migratedWs.find((w) => w.id === 'ws-custom-empty')!;
    const ws01 = migratedWs.find((w) => w.id === 'ws-01')!;
    expect(wsCustom.exigencesPratiques).toEqual([]);
    expect((ws01.exigencesPratiques || []).length).toBeGreaterThan(0);

    // Tentative v4 préservée intégralement
    const attempts1 = await repo1.getPracticalExerciseAttempts();
    expect(attempts1.find((a) => a.id === 'att-v4-preserved')).toBeDefined();

    // Idempotence au 2e chargement
    const repo2 = new StorageRepository(storage);
    const migratedWs2 = await repo2.getAllWorkstations();
    expect(migratedWs2.find((w) => w.id === 'ws-custom-empty')?.exigencesPratiques).toEqual([]);
    expect(
      (await repo2.getPracticalExerciseAttempts()).find((a) => a.id === 'att-v4-preserved')
    ).toBeDefined();

    // Export snapshot v10 (35 collections, CHK-V10-) & restauration
    const snapV6 = await repo2.createDatabaseSnapshot(PROD_MANAGER);
    expect(snapV6.version).toBe('LEONI-DB-v10.0');
    expect(snapV6.schemaVersion).toBe(10);
    expect(snapV6.integrityChecksum).toMatch(/^CHK-V10-/);
    expect(snapV6.integrityChecksum).toBe(computeIntegrityChecksum(snapV6.payloadJson));
    expect(typeof snapV6.counts.assignmentRecommendationSnapshots).toBe('number');

    const storageRestored = new MemoryStorage();
    const repoRestored = new StorageRepository(storageRestored);
    await repoRestored.restoreDatabaseSnapshot(snapV6, PROD_MANAGER);
    expect(
      (await repoRestored.getPracticalExerciseAttempts()).find((a) => a.id === 'att-v4-preserved')
    ).toBeDefined();

    // Rétrocompatibilité restauration snapshot v4
    const v4Payload = JSON.stringify({
      recruits: [makeRecruit()],
      parameters: [],
      workstations: customWorkstations,
      practicalExerciseAttempts: [v4Attempt]
    });
    const v4Checksum = computeV4IntegrityChecksum(v4Payload);
    const snapV4: DatabaseSnapshot = {
      version: 'LEONI-DB-v4.0',
      schemaVersion: 4,
      timestamp: '2026-05-01T00:00:00.000Z',
      auteurNom: 'Youssef Tazi',
      auteurMatricule: 'PROD-2B-01',
      checksumSha256: v4Checksum,
      integrityChecksum: v4Checksum,
      counts: {
        recruits: 1,
        auditLogs: 0,
        parameters: 0,
        groups: 0,
        carreMagiqueSheets: 0,
        practicalExerciseDefinitions: 0,
        practicalExerciseAttempts: 1
      },
      payloadJson: v4Payload
    };
    const storageFromV4 = new MemoryStorage();
    const repoFromV4 = new StorageRepository(storageFromV4);
    await repoFromV4.restoreDatabaseSnapshot(snapV4, PROD_MANAGER);
    expect(
      (await repoFromV4.getPracticalExerciseAttempts()).find((a) => a.id === 'att-v4-preserved')
    ).toBeDefined();
    const wsFromV4 = await repoFromV4.getAllWorkstations();
    expect(wsFromV4.find((w) => w.id === 'ws-custom-empty')?.exigencesPratiques).toEqual([]);
    expect((wsFromV4.find((w) => w.id === 'ws-01')?.exigencesPratiques || []).length).toBeGreaterThan(0);
  });

  it('25. Récupération automatique de quota : un localStorage saturé par les anciennes clés/backups v1..v4 migre vers v5 sans perte de données ni saturation persistante', async () => {
    class CappedMemoryStorage implements StorageLike {
      public store = new Map<string, string>();
      constructor(public maxChars: number) {}
      private totalChars(): number {
        let sum = 0;
        for (const [k, v] of this.store.entries()) sum += k.length + v.length;
        return sum;
      }
      getItem(key: string): string | null {
        return this.store.has(key) ? this.store.get(key)! : null;
      }
      setItem(key: string, value: string): void {
        const prev = this.store.get(key);
        const nextTotal =
          this.totalChars() - (prev ? key.length + prev.length : 0) + key.length + value.length;
        if (nextTotal > this.maxChars) {
          const err = new Error('QuotaExceededError: capped storage full');
          err.name = 'QuotaExceededError';
          throw err;
        }
        this.store.set(key, value);
      }
      removeItem(key: string): void {
        this.store.delete(key);
      }
    }

    // Mesure la taille exacte d'un stockage v5 propre pour calibrer le plafond à ~1.4x v5
    const baselineStorage = new MemoryStorage();
    new StorageRepository(baselineStorage);
    let baselineChars = 0;
    for (const [k, v] of baselineStorage.store.entries()) {
      baselineChars += k.length + v.length;
    }

    // Stockage plafonné : suffisamment grand pour v5, mais saturé si v1+v2+v3+v4+backups cohabitent
    const capped = new CappedMemoryStorage(Math.ceil(baselineChars * 1.45));
    const recCol = PERSISTED_COLLECTIONS.find((c) => c.name === 'recruits')!;
    const attCol = PERSISTED_COLLECTIONS.find((c) => c.name === 'practicalExerciseAttempts')!;
    const v4Attempt = makeAttempt('TAPING', { id: 'att-v4-quota-safe', levelForAll: 100 });
    const v4Recruit = makeRecruit({ id: 'rec-v4-quota-safe', nom: 'BenaliQuota' });

    // Simuler un navigateur déjà plein d'anciens caches v1, v2, v3 et backups obsolètes + données v4 actives
    capped.store.set('leoni_qualitrack_migration_backup_v1', 'X'.repeat(Math.floor(baselineChars * 0.35)));
    capped.store.set('leoni_qualitrack_migration_backup_v2', 'Y'.repeat(Math.floor(baselineChars * 0.35)));
    capped.store.set('leoni_qualitrack_migration_backup_v3', 'Z'.repeat(Math.floor(baselineChars * 0.35)));
    capped.store.set(recCol.v1Key!, JSON.stringify([makeRecruit({ id: 'old-v1' })]));
    capped.store.set(recCol.v3Key!, JSON.stringify([makeRecruit({ id: 'old-v3' })]));
    capped.store.set(recCol.v4Key!, JSON.stringify([v4Recruit]));
    capped.store.set(attCol.v4Key!, JSON.stringify([v4Attempt]));

    const repo = new StorageRepository(capped);

    // Aucune alerte QUOTA_EXCEEDED ne doit subsister après purge automatique des caches obsolètes
    expect(repo.getStorageWarnings().filter((w) => w.code === 'QUOTA_EXCEEDED')).toHaveLength(0);
    expect(repo.getLastWriteSucceeded()).toBe(true);

    // Les données v4 actives sont intégralement migrées et persistées en v5
    expect((await repo.getRecruitById('rec-v4-quota-safe'))?.nom).toBe('BenaliQuota');
    expect(
      (await repo.getPracticalExerciseAttempts()).find((a) => a.id === 'att-v4-quota-safe')
    ).toBeDefined();

    // Les anciens backups v1/v2/v3 ont bien été purgés pour libérer le quota
    expect(capped.getItem('leoni_qualitrack_migration_backup_v1')).toBeNull();
    expect(capped.getItem('leoni_qualitrack_migration_backup_v2')).toBeNull();
    expect(capped.getItem('leoni_qualitrack_migration_backup_v3')).toBeNull();
  });
});
