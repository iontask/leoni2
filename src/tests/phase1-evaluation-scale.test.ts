/**
 * LEONI QualiTrack - Tests Phase 1 :
 * Échelle d'évaluation graduée provisoire (0 / 25 / 50 / 75 / 100 % + NON_EVALUE),
 * migration v2 -> v3 idempotente, préservation des fiches clôturées,
 * contrôles de coefficients, critères bloquants paramétrables et KPIs sans valeurs fictives.
 */

import { describe, it, expect } from 'vitest';
import { CarreMagiqueEngine } from '../engine/carreMagiqueEngine';
import { MetricsEngine } from '../engine/metrics';
import { StorageRepository } from '../repositories/storageRepository';
import {
  PERSISTED_COLLECTIONS,
  STORAGE_MIGRATION_BACKUP_V2_KEY,
  STORAGE_SCHEMA_META_KEY,
  STORAGE_SCHEMA_VERSION,
  StorageLike,
  computeV2IntegrityChecksum,
  migrateCarreMagiqueSheetToGradedScale
} from '../repositories/storageMigration';
import {
  COMPETENCY_LEVELS,
  DEFAULT_BLOCKING_CRITERION_MIN_LEVEL,
  EVALUATION_SCALE_VERSION,
  PROVISIONAL_EVALUATION_SCALE_LABELS,
  deriveComplianceStatusFromEvaluationValue,
  mapLegacyStatusToEvaluationValue,
  meetsRequiredCompetencyLevel
} from '../types/evaluationScale';
import { CarreMagiqueSheet, CompetencyLevel } from '../types/carreMagique';
import { DatabaseSnapshot, Recruit, UserProfile, Workstation } from '../types';
import { QualificationDecisionRecord } from '../types/qualification';

const TEST_WORKSTATION: Workstation = {
  id: 'ws-p1-01',
  code: 'PST-INS-01',
  intituleFr: 'Insertion connecteurs',
  intituleAr: 'تركيب الموصلات',
  familleMetier: 'ASSEMBLAGE',
  typologie: 'INITIAL',
  siteId: 'site-bsk',
  segment: 'PSA',
  ligne: 'L01',
  aptitudesRequisesFr: ['Dextérité fine'],
  aptitudesRequisesAr: ['دقة يدوية'],
  formateurReferentMatricule: 'TRN-P1-01',
  formateurReferentNom: 'Hassan Idrissi',
  prerequis: {
    assiduiteMinJours: 5,
    noteEcoleMin: 14,
    diplomeExige: false,
    testGesteReussiExige: true
  }
};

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

const TEST_TRAINER: UserProfile = {
  id: 'usr-trn-phase1',
  matricule: 'TRN-P1-01',
  nom: 'Idrissi',
  prenom: 'Hassan',
  email: 'hassan.idrissi@example.invalid',
  role: 'FORMATEUR_TERRAIN',
  siteId: 'site-bsk'
};

const TEST_RECRUIT: Recruit = {
  id: 'rec-p1-001',
  cin: 'BK901122',
  matricule: 'LEO-26-9011',
  statutLiaisonSAP: 'RECONCILIE',
  nom: 'AMRANI',
  prenom: 'Youssef',
  dateNaissance: '2000-01-15',
  telephone: '+212 6 00 00 00 00',
  siteId: 'site-bsk',
  dateEntree: '2026-09-01',
  statut: 'EN_APPRENTISSAGE_POSTE',
  ecoleJoursValides: 5,
  ecoleValidee: true,
  ecoleScoreTheorie: 16,
  ecoleScorePratique: 17.5,
  joursSuiviCompletes: 28,
  carreMagiquePointsConformes: 14,
  testPratiqueValide: true,
  testPratiqueScore: 16.5,
  qualifiee: false,
  visaQualite: false,
  visaProduction: false
};

function makeSheetWithAllPhase123At(level: CompetencyLevel | 'NON_EVALUE'): CarreMagiqueSheet {
  const sheet = CarreMagiqueEngine.createInitialSheet(TEST_RECRUIT, TEST_WORKSTATION);
  sheet.criteres = sheet.criteres.map((c) => {
    if (c.phase === 'REQUALIFICATION_90J') return c;
    return {
      ...c,
      niveauEvaluation: level,
      statut: deriveComplianceStatusFromEvaluationValue(level, DEFAULT_BLOCKING_CRITERION_MIN_LEVEL)
    };
  });
  return sheet;
}

describe('Phase 1 — Échelle 0 / 25 / 50 / 75 / 100 % & Calculs Carré Magique', () => {
  it('1. calcule exactement la contribution pour chaque niveau 0, 25, 50, 75 et 100 %', () => {
    expect(COMPETENCY_LEVELS).toEqual([0, 25, 50, 75, 100]);
    expect(CarreMagiqueEngine.computeCriterionContribution(0.08, 0)).toBeCloseTo(0, 10);
    expect(CarreMagiqueEngine.computeCriterionContribution(0.08, 25)).toBeCloseTo(0.02, 10);
    expect(CarreMagiqueEngine.computeCriterionContribution(0.08, 50)).toBeCloseTo(0.04, 10);
    expect(CarreMagiqueEngine.computeCriterionContribution(0.08, 75)).toBeCloseTo(0.06, 10);
    expect(CarreMagiqueEngine.computeCriterionContribution(0.08, 100)).toBeCloseTo(0.08, 10);

    // Vérifier les libellés centralisés FR/EN/AR
    for (const lvl of ['NON_EVALUE', 0, 25, 50, 75, 100] as const) {
      const cfg = PROVISIONAL_EVALUATION_SCALE_LABELS[lvl];
      expect(cfg.descriptionFr.length).toBeGreaterThan(0);
      expect(cfg.descriptionEn.length).toBeGreaterThan(0);
      expect(cfg.descriptionAr.length).toBeGreaterThan(0);
    }
  });

  it('2. distingue strictement NON_EVALUE de 0 % (score, compteurs et complétude)', () => {
    const sheetAllZero = makeSheetWithAllPhase123At(0);
    const sheetAllUnassessed = makeSheetWithAllPhase123At('NON_EVALUE');

    const evalZero = CarreMagiqueEngine.evaluateSheet(sheetAllZero);
    const evalUnassessed = CarreMagiqueEngine.evaluateSheet(sheetAllUnassessed);

    // Les deux ont un score de 0, mais leur complétude et compteurs diffèrent strictement
    expect(evalZero.scoreTotalPhases123).toBe(0);
    expect(evalUnassessed.scoreTotalPhases123).toBe(0);

    expect(evalZero.criteresEvaluesCount).toBe(evalZero.totalCriteresPhases123);
    expect(evalZero.criteresAZeroCount).toBe(evalZero.totalCriteresPhases123);
    expect(evalZero.criteresNonEvaluesCount).toBe(0);
    expect(evalZero.completudeEvaluationPourcent).toBe(100);
    expect(evalZero.evaluationComplete).toBe(true);

    expect(evalUnassessed.criteresEvaluesCount).toBe(0);
    expect(evalUnassessed.criteresAZeroCount).toBe(0);
    expect(evalUnassessed.criteresNonEvaluesCount).toBe(evalUnassessed.totalCriteresPhases123);
    expect(evalUnassessed.completudeEvaluationPourcent).toBe(0);
    expect(evalUnassessed.evaluationComplete).toBe(false);
    expect(evalUnassessed.criteresNonEvalues).toHaveLength(evalUnassessed.totalCriteresPhases123);
  });

  it('3. un critère de coefficient 0,08 évalué à 75 % contribue exactement à 0,06', () => {
    const sheet = makeSheetWithAllPhase123At(0);
    const crit08 = sheet.criteres.find((c) => c.phase === 'PHASE_2' && c.coefficient === 0.08 && !c.estBloquant)
      || sheet.criteres.find((c) => c.coefficient === 0.08)!;
    crit08.niveauEvaluation = 75;
    crit08.statut = 'NOK';

    const res = CarreMagiqueEngine.evaluateSheet(sheet);
    expect(res.scoreTotalPhases123).toBe(0.06);
    expect(res.scoreTotalPourcent).toBe(6);
  });

  it('4. respecte les totaux de phases (0,24 / 0,50 / 0,26), le total global (1,00) et la requalification 90J (1,00)', () => {
    const sheet = makeSheetWithAllPhase123At(100);
    // Mettre aussi R1..R7 à 100 %
    sheet.criteres = sheet.criteres.map((c) =>
      c.phase === 'REQUALIFICATION_90J' ? { ...c, niveauEvaluation: 100, statut: 'OK' } : c
    );

    const res = CarreMagiqueEngine.evaluateSheet(sheet);
    expect(res.controlesCoefficients.valide).toBe(true);
    expect(res.controlesCoefficients.sommePhase1).toBe(0.24);
    expect(res.controlesCoefficients.sommePhase2).toBe(0.5);
    expect(res.controlesCoefficients.sommePhase3).toBe(0.26);
    expect(res.controlesCoefficients.sommeTotalPhases123).toBe(1);
    expect(res.controlesCoefficients.sommeRequalification).toBe(1);

    expect(res.scorePhase1).toBe(0.24);
    expect(res.scorePhase2).toBe(0.5);
    expect(res.scorePhase3).toBe(0.26);
    expect(res.scoreTotalPhases123).toBe(1);
    expect(res.scoreTotalPourcent).toBe(100);
    expect(res.scoreRequalification).toBe(1);
    expect(res.scoreRequalificationPourcent).toBe(100);
  });

  it('5. détecte et signale toute anomalie de somme de coefficients ou coefficient invalide', () => {
    const sheet = makeSheetWithAllPhase123At(100);
    sheet.criteres[0] = { ...sheet.criteres[0], coefficient: 0.99 };
    sheet.criteres[1] = { ...sheet.criteres[1], coefficient: 0 };

    const check = CarreMagiqueEngine.validateCoefficients(sheet.criteres);
    expect(check.valide).toBe(false);
    expect(check.anomalies.some((a) => a.includes(String(sheet.criteres[1].numero)))).toBe(true);
    expect(check.anomalies.length).toBeGreaterThanOrEqual(2);

    const res = CarreMagiqueEngine.evaluateSheet(sheet);
    expect(res.controlesCoefficients.valide).toBe(false);
    expect(res.estVerrouillePokaYoke).toBe(true);
    expect(res.decision).toBe('NON_VALIDE_PROLONGATION');
  });

  it('6. évite toute dérive d’arrondi cumulée sur des niveaux intermédiaires (25 % / 75 %)', () => {
    const sheet25 = makeSheetWithAllPhase123At(25);
    const res25 = CarreMagiqueEngine.evaluateSheet(sheet25);
    expect(res25.scorePhase1).toBe(0.06);
    expect(res25.scorePhase2).toBe(0.125);
    expect(res25.scorePhase3).toBe(0.065);
    expect(res25.scoreTotalPhases123).toBe(0.25);
    expect(res25.scoreTotalPourcent).toBe(25);

    const sheet75 = makeSheetWithAllPhase123At(75);
    const res75 = CarreMagiqueEngine.evaluateSheet(sheet75);
    expect(res75.scorePhase1).toBe(0.18);
    expect(res75.scorePhase2).toBe(0.375);
    expect(res75.scorePhase3).toBe(0.195);
    expect(res75.scoreTotalPhases123).toBe(0.75);
    expect(res75.scoreTotalPourcent).toBe(75);
  });

  it('7. un critère bloquant à 75 % reste non conforme si le seuil requis est 100 %, et devient conforme si paramétré à 75 %', () => {
    const sheet = makeSheetWithAllPhase123At(100);
    const bloquant18 = sheet.criteres.find((c) => c.numero === 18)!; // coeff 0.10
    bloquant18.niveauEvaluation = 75;
    bloquant18.statut = 'NOK';

    // Seuil par défaut = 100 % -> score = 0.975 (97.5%), mais BLOQUÉ
    const evalDefault = CarreMagiqueEngine.evaluateSheet(sheet);
    expect(evalDefault.scoreTotalPhases123).toBe(0.975);
    expect(evalDefault.scoreTotalPourcent).toBe(97.5);
    expect(evalDefault.criteresBloquantsNOK).toHaveLength(1);
    expect(evalDefault.criteresBloquantsNOK[0].numero).toBe(18);
    expect(evalDefault.criteresBloquantsNOK[0].niveauActuel).toBe(75);
    expect(evalDefault.criteresBloquantsNOK[0].niveauRequis).toBe(100);
    expect(evalDefault.estVerrouillePokaYoke).toBe(true);
    expect(evalDefault.decision).toBe('FORMATION_CIBLEE');

    // Seuil paramétré à 75 % -> le bloquant N°18 est désormais conforme
    const evalParam75 = CarreMagiqueEngine.evaluateSheet(sheet, { niveauMinCritereBloquant: 75 });
    expect(evalParam75.criteresBloquantsNOK).toHaveLength(0);
    expect(evalParam75.estVerrouillePokaYoke).toBe(false);
    expect(evalParam75.decision).toBe('AUTONOME');
    expect(meetsRequiredCompetencyLevel(75, 100)).toBe(false);
    expect(meetsRequiredCompetencyLevel(75, 75)).toBe(true);
    expect(meetsRequiredCompetencyLevel('NON_EVALUE', 0)).toBe(false);
  });

  it('8. un critère obligatoire NON_EVALUE bloque la proposition automatique et marque l’évaluation incomplète', () => {
    const sheet = makeSheetWithAllPhase123At(100);
    // Critère non bloquant N°1 laissé NON_EVALUE
    const crit1 = sheet.criteres.find((c) => c.numero === 1)!;
    crit1.niveauEvaluation = 'NON_EVALUE';
    crit1.statut = 'NON_EVALUE';

    const res = CarreMagiqueEngine.evaluateSheet(sheet);
    expect(res.criteresBloquantsNOK).toHaveLength(0);
    expect(res.evaluationComplete).toBe(false);
    expect(res.decisionProposeeIncomplete).toBe(true);
    expect(res.criteresNonEvaluesCount).toBe(1);
    expect(res.criteresNonEvalues[0].numero).toBe(1);
    expect(res.estVerrouillePokaYoke).toBe(true);
    expect(res.decision).not.toBe('AUTONOME');
  });

  it('9. une fiche entièrement évaluée à 100 % obtient un score 1,00 (100 %), complétude 100 % et proposition AUTONOME', () => {
    const sheet = makeSheetWithAllPhase123At(100);
    const res = CarreMagiqueEngine.evaluateSheet(sheet);

    expect(res.scoreTotalPhases123).toBe(1);
    expect(res.scoreTotalPourcent).toBe(100);
    expect(res.completudeEvaluationPourcent).toBe(100);
    expect(res.evaluationComplete).toBe(true);
    expect(res.decisionProposeeIncomplete).toBe(false);
    expect(res.criteresBloquantsNOK).toHaveLength(0);
    expect(res.estVerrouillePokaYoke).toBe(false);
    expect(res.decision).toBe('AUTONOME');

    // Les 4 cas du banc de test intégré passent également
    const benchmarks = CarreMagiqueEngine.runExcelBenchmarkTests();
    expect(benchmarks).toHaveLength(4);
    expect(benchmarks.every((b) => b.statutTest === 'PASSE')).toBe(true);
  });
});

describe('Phase 1 — Migration v2 -> v3, Idempotence & Protection de l’Historique Clôturé', () => {
  it('10. migre OK -> 100, NOK -> 0, NON_EVALUE -> NON_EVALUE sans jamais créer rétroactivement 25, 50 ou 75', () => {
    expect(mapLegacyStatusToEvaluationValue('OK')).toBe(100);
    expect(mapLegacyStatusToEvaluationValue('NOK')).toBe(0);
    expect(mapLegacyStatusToEvaluationValue('NON_EVALUE')).toBe('NON_EVALUE');

    const legacySheet = CarreMagiqueEngine.createInitialSheet(TEST_RECRUIT, TEST_WORKSTATION);
    // Simuler une ancienne fiche v2 sans niveauEvaluation
    legacySheet.evaluationScaleVersion = undefined;
    legacySheet.criteres = legacySheet.criteres.map((c, idx) => {
      const { niveauEvaluation: _omit, ...rest } = c;
      return {
        ...rest,
        statut: idx % 3 === 0 ? 'OK' : idx % 3 === 1 ? 'NOK' : 'NON_EVALUE',
        observation: `Observation historique #${c.numero}`,
        dateValidation: '2026-06-15T10:00:00.000Z',
        valideParNom: 'Hassan Idrissi',
        valideParMatricule: 'TRN-01'
      };
    });

    const { sheet: migrated } = migrateCarreMagiqueSheetToGradedScale(legacySheet);
    expect(migrated.evaluationScaleVersion).toBe(EVALUATION_SCALE_VERSION);

    for (const c of migrated.criteres) {
      expect([0, 100, 'NON_EVALUE']).toContain(c.niveauEvaluation);
      expect(c.niveauEvaluation).not.toBe(25);
      expect(c.niveauEvaluation).not.toBe(50);
      expect(c.niveauEvaluation).not.toBe(75);
      if (c.statutHistoriqueOrigine === 'OK') expect(c.niveauEvaluation).toBe(100);
      if (c.statutHistoriqueOrigine === 'NOK') expect(c.niveauEvaluation).toBe(0);
      if (c.statutHistoriqueOrigine === 'NON_EVALUE') expect(c.niveauEvaluation).toBe('NON_EVALUE');
    }
  });

  it('11. exécute la migration v2 -> v3 de manière idempotente et conserve le backup brut v2', async () => {
    const storage = new MemoryStorage();
    const legacySheet = CarreMagiqueEngine.createInitialSheet(TEST_RECRUIT, TEST_WORKSTATION);
    legacySheet.criteres = legacySheet.criteres.map((c) => {
      const { niveauEvaluation: _omit, ...rest } = c;
      return {
        ...rest,
        statut: c.phase === 'PHASE_1' ? 'OK' : c.phase === 'PHASE_2' ? 'NOK' : 'NON_EVALUE',
        observation: `Obs ${c.numero}`
      };
    });

    const rawV2Sheets = JSON.stringify({ [TEST_RECRUIT.id]: legacySheet });
    storage.setItem('leoni_qualitrack_recruits_v2', JSON.stringify([TEST_RECRUIT]));
    storage.setItem('leoni_qualitrack_carre_magique_v2', rawV2Sheets);

    // 1er démarrage : migration v2 -> v5 (via normalisation échelle Phase 1)
    const repo1 = new StorageRepository(storage);
    expect(repo1.getSchemaVersion()).toBe(STORAGE_SCHEMA_VERSION);
    expect(STORAGE_SCHEMA_VERSION).toBe(10);

    const backupV2Raw = storage.getItem(STORAGE_MIGRATION_BACKUP_V2_KEY);
    expect(backupV2Raw).not.toBeNull();
    expect(JSON.parse(backupV2Raw!)['leoni_qualitrack_carre_magique_v2']).toBe(rawV2Sheets);

    const meta = JSON.parse(storage.getItem(STORAGE_SCHEMA_META_KEY)!) as { schemaVersion: number };
    expect(meta.schemaVersion).toBe(STORAGE_SCHEMA_VERSION);

    const sheetAfterFirstRun = await repo1.getCarreMagiqueSheet(TEST_RECRUIT.id);
    const v5RawAfterFirst = storage.getItem('leoni_qualitrack_carre_magique_v5');

    // 2ème démarrage : strictement idempotent
    const repo2 = new StorageRepository(storage);
    const sheetAfterSecondRun = await repo2.getCarreMagiqueSheet(TEST_RECRUIT.id);
    expect(sheetAfterSecondRun).toEqual(sheetAfterFirstRun);
    expect(storage.getItem('leoni_qualitrack_carre_magique_v5')).toBe(v5RawAfterFirst);
    expect(repo2.getStorageWarnings()).toHaveLength(0);
  });

  it('12. préserve observations, dates, auteurs, coefficients, numéros, phases, caractère bloquant et statut d’origine', () => {
    const legacySheet = CarreMagiqueEngine.createInitialSheet(TEST_RECRUIT, TEST_WORKSTATION);
    const target = legacySheet.criteres.find((c) => c.numero === 18)!;
    const {
      niveauEvaluation: _omitLevel,
      evaluatedAt: _omitEvalAt,
      evaluatedBy: _omitEvalBy,
      evaluationScaleVersion: _omitScale,
      ...legacyCrit18
    } = target;
    legacySheet.criteres = legacySheet.criteres.map((c) =>
      c.numero === 18
        ? {
            ...legacyCrit18,
            statut: 'NOK',
            observation: '1 défaut mineur constaté au jour 9 sur connecteur TPA',
            dateValidation: '2026-08-19T14:30:00.000Z',
            valideParNom: 'Leila Benali',
            valideParMatricule: 'QUA-02'
          }
        : c
    );

    const { sheet: migrated } = migrateCarreMagiqueSheetToGradedScale(legacySheet);
    const mig18 = migrated.criteres.find((c) => c.numero === 18)!;

    expect(mig18.numero).toBe(18);
    expect(mig18.phase).toBe('PHASE_2');
    expect(mig18.coefficient).toBe(0.1);
    expect(mig18.estBloquant).toBe(true);
    expect(mig18.niveauEvaluation).toBe(0);
    expect(mig18.statutHistoriqueOrigine).toBe('NOK');
    expect(mig18.observation).toBe('1 défaut mineur constaté au jour 9 sur connecteur TPA');
    expect(mig18.dateValidation).toBe('2026-08-19T14:30:00.000Z');
    expect(mig18.evaluatedAt).toBe('2026-08-19T14:30:00.000Z');
    expect(mig18.valideParNom).toBe('Leila Benali');
    expect(mig18.evaluatedBy).toBe('Leila Benali');
    expect(mig18.valideParMatricule).toBe('QUA-02');
  });

  it('13. protège une fiche clôturée et son instantané historique contre toute réécriture silencieuse', async () => {
    const storage = new MemoryStorage();
    const repo = new StorageRepository(storage);
    const firstRecruit = (await repo.getAllRecruits({ page: 1, pageSize: 10 })).data[0];
    const sheet = await repo.getCarreMagiqueSheet(firstRecruit.id);
    const firstCrit = sheet.criteres[0];

    // Clôturer via saveQualificationDecision
    const decisionRecord: QualificationDecisionRecord = {
      id: `DEC-HIST-${firstRecruit.id}`,
      recrueId: firstRecruit.id,
      matricule: firstRecruit.matricule || 'LEO-HIST-01',
      nom: firstRecruit.nom,
      prenom: firstRecruit.prenom,
      siteId: firstRecruit.siteId,
      workstationId: 'ws-1',
      workstationCode: 'PST-01',
      workstationIntitule: 'Insertion',
      typologiePoste: 'INITIAL',
      decision: 'AUTONOME',
      scoreTotalPourcent: 96,
      scoreTotalSur1: 0.96,
      criteresBloquantsConformes: true,
      criteresBloquantsNOK: [],
      prerequisFormateurTerrainOk: true,
      prerequisAqlOk: true,
      prerequisShiftLeaderOk: true,
      dateDecision: '2026-10-20T12:00:00.000Z',
      validateurMatricule: TEST_TRAINER.matricule,
      validateurNom: `${TEST_TRAINER.prenom} ${TEST_TRAINER.nom}`,
      validateurRole: TEST_TRAINER.role,
      visaQualiteSigne: true,
      visaProductionSigne: true,
      estDerogation: false,
      estEnProlongation: false,
      requalification90JPlanifiee: true,
      commentaires: 'Décision historique clôturée'
    };

    await repo.saveQualificationDecision(decisionRecord, TEST_TRAINER);
    const closedSheet = await repo.getCarreMagiqueSheet(firstRecruit.id);
    expect(closedSheet.estCloturee).toBe(true);
    expect(closedSheet.instantaneeHistorique?.scoreTotalPourcent).toBe(96);
    expect(closedSheet.instantaneeHistorique?.decision).toBe('AUTONOME');

    // Toute modification directe sur fiche clôturée doit être refusée
    await expect(
      repo.updateCriterionEvaluation(firstRecruit.id, firstCrit.id, 50, TEST_TRAINER)
    ).rejects.toThrow(/clôturée/i);

    // Ouverture explicite d'une nouvelle version : préserve instantaneeHistorique intact
    const v2Sheet = await repo.createNewEvaluationVersion(
      firstRecruit.id,
      TEST_TRAINER,
      'Réévaluation périodique demandée par Qualité'
    );
    expect(v2Sheet.estCloturee).toBe(false);
    expect(v2Sheet.versionEvaluation).toBe(2);
    expect(v2Sheet.instantaneeHistorique?.scoreTotalPourcent).toBe(96);
    expect(v2Sheet.instantaneeHistorique?.decision).toBe('AUTONOME');

    // Modification autorisée sur v2, sans altérer instantaneeHistorique
    const updatedV2 = await repo.updateCriterionEvaluation(firstRecruit.id, firstCrit.id, 75, TEST_TRAINER);
    expect(updatedV2.instantaneeHistorique?.scoreTotalPourcent).toBe(96);
    expect(updatedV2.criteres.find((c) => c.id === firstCrit.id)?.niveauEvaluation).toBe(75);
  });

  it('14. ne convertit pas arbitrairement les notes école /20 ni carreMagiquePointsConformes lors de la migration ou évaluation', async () => {
    const storage = new MemoryStorage();
    storage.setItem('leoni_qualitrack_recruits_v2', JSON.stringify([TEST_RECRUIT]));

    const repo = new StorageRepository(storage);
    const rec = await repo.getRecruitById(TEST_RECRUIT.id);
    expect(rec?.ecoleScoreTheorie).toBe(16);
    expect(rec?.ecoleScorePratique).toBe(17.5);
    expect(rec?.testPratiqueScore).toBe(16.5);
    expect(rec?.carreMagiquePointsConformes).toBe(14);

    // Même après mise à jour d'un critère gradué, les notes /20 et carreMagiquePointsConformes ne sont pas converties
    const sheet = await repo.getCarreMagiqueSheet(TEST_RECRUIT.id);
    await repo.updateCriterionEvaluation(TEST_RECRUIT.id, sheet.criteres[0].id, 75, TEST_TRAINER);

    const recAfter = await repo.getRecruitById(TEST_RECRUIT.id);
    expect(recAfter?.ecoleScoreTheorie).toBe(16);
    expect(recAfter?.ecoleScorePratique).toBe(17.5);
    expect(recAfter?.testPratiqueScore).toBe(16.5);
    expect(recAfter?.carreMagiquePointsConformes).toBe(14);
    expect(recAfter?.carreMagiqueEvaluationScaleVersion).toBe(EVALUATION_SCALE_VERSION);
  });
});

describe('Phase 1 — MetricsEngine sans valeurs fictives & Compatibilité Snapshots v2 -> v3', () => {
  it('15. retourne null / 0 défauts sur données vides sans jamais inventer 98%, 16.4, 16.8, 92%, 84 défauts ou 4.7/5', () => {
    const emptyScores = MetricsEngine.calculateAttendanceAndTestScores([], [], {});
    expect(emptyScores.tauxPresenceGlobalPourcent).toBeNull();
    expect(emptyScores.moyenneNoteTheorieSur20).toBeNull();
    expect(emptyScores.moyenneNotePratiqueSur20).toBeNull();
    expect(emptyScores.moyenneScoreCarreMagiquePourcent).toBeNull();

    const emptyDefects = MetricsEngine.calculateRecurrentDefects({}, []);
    expect(emptyDefects.totalDefautsObserves).toBe(0);
    expect(emptyDefects.defautsRecurrents).toEqual([]);

    const emptyOpDefects = MetricsEngine.calculateDefectsByOperator({}, []);
    expect(emptyOpDefects.defautsParOperateur).toEqual([]);

    const emptySat = MetricsEngine.calculateSatisfactionMetrics([]);
    expect(emptySat.satisfactionGlobaleSur5).toBeNull();
    expect(emptySat.satisfactionGlobalePourcent).toBeNull();
    expect(emptySat.recommandationNPSMoyen).toBeNull();
    expect(emptySat.clarteFormationMoyenne).toBeNull();
    expect(emptySat.accompagnementFormateurMoyen).toBeNull();
    expect(emptySat.dernierCommentaire).toBeNull();

    const emptyLine = MetricsEngine.calculateLineQualityAndProductivity({}, []);
    expect(emptyLine.tauxObjectifCadencePourcent).toBeNull();
    expect(emptyLine.tauxQualiteLignePourcent).toBeNull();

    // Un vrai 0/20 ou un vrai 0% évalué reste bien 0 (et non null)
    const zeroRecruit: Recruit = {
      ...TEST_RECRUIT,
      ecoleScoreTheorie: 0,
      ecoleScorePratique: 0
    };
    const zeroSheet = makeSheetWithAllPhase123At(0);
    const zeroScores = MetricsEngine.calculateAttendanceAndTestScores([zeroRecruit], [], {
      [zeroRecruit.id]: zeroSheet
    });
    expect(zeroScores.moyenneNoteTheorieSur20).toBe(0);
    expect(zeroScores.moyenneNotePratiqueSur20).toBe(0);
    expect(zeroScores.moyenneScoreCarreMagiquePourcent).toBe(0);
  });

  it('16. restaure un snapshot v2 dans le schéma v3 en migrant les fiches Carré Magique avec avertissement explicite', async () => {
    const storage = new MemoryStorage();
    const repo = new StorageRepository(storage);

    const legacyV2Sheet = CarreMagiqueEngine.createInitialSheet(TEST_RECRUIT, TEST_WORKSTATION);
    legacyV2Sheet.evaluationScaleVersion = undefined;
    legacyV2Sheet.criteres = legacyV2Sheet.criteres.map((c) => {
      const { niveauEvaluation: _omit, ...rest } = c;
      return {
        ...rest,
        statut: c.phase === 'PHASE_1' ? 'OK' : 'NOK',
        observation: `Obs snapshot v2 #${c.numero}`
      };
    });

    const payloadV2: Record<string, unknown> = {};
    for (const col of PERSISTED_COLLECTIONS) {
      payloadV2[col.name] = col.kind === 'array' ? [] : {};
    }
    payloadV2.recruits = [TEST_RECRUIT];
    payloadV2.parameters = await repo.getAllParameters();
    payloadV2.carreMagiqueSheets = { [TEST_RECRUIT.id]: legacyV2Sheet };

    const payloadJson = JSON.stringify(payloadV2);
    const v2Checksum = computeV2IntegrityChecksum(payloadJson);
    const v2Snapshot: DatabaseSnapshot = {
      schemaVersion: 2,
      version: 'LEONI-DB-v2.0',
      timestamp: '2026-09-15T08:00:00.000Z',
      auteurNom: 'Admin V2',
      auteurMatricule: 'ADM-V2',
      checksumSha256: v2Checksum,
      integrityChecksum: v2Checksum,
      counts: {
        recruits: 1,
        auditLogs: 0,
        parameters: (payloadV2.parameters as unknown[]).length,
        groups: 0,
        carreMagiqueSheets: 1,
        qualifDecisions: 0,
        requalifications90J: 0,
        departures: 0,
        surveys: 0
      },
      payloadJson
    };

    const restoreRes = await repo.restoreDatabaseSnapshot(v2Snapshot, TEST_TRAINER);
    expect(restoreRes.success).toBe(true);
    expect(restoreRes.warnings.some((w) => /v2|migr/i.test(w))).toBe(true);

    const restoredSheet = await repo.getCarreMagiqueSheet(TEST_RECRUIT.id);
    expect(restoredSheet.evaluationScaleVersion).toBe(EVALUATION_SCALE_VERSION);
    expect(restoredSheet.criteres.find((c) => c.phase === 'PHASE_1')?.niveauEvaluation).toBe(100);
    expect(restoredSheet.criteres.find((c) => c.phase === 'PHASE_2')?.niveauEvaluation).toBe(0);
    expect(restoredSheet.criteres[0].observation).toBe(`Obs snapshot v2 #${restoredSheet.criteres[0].numero}`);
  });
});
