/**
 * LEONI QualiTrack - Tests Phase 2A :
 * Exercices Pratiques Structurés (Enrubannage, Insertion de bornes, Tests électriques),
 * Échelle graduée NON_EVALUE / 0 / 25 / 50 / 75 / 100 %,
 * Immutabilité / Versionnage / Annulation motivée,
 * Migrations additives v3 -> v4, Snapshots v4 & rétrocompatibilité v3/v2/v1.8,
 * Zéro binaire base64 en localStorage & IA honnête.
 */

import { describe, it, expect, afterEach } from 'vitest';
import type { Request, Response } from 'express';
import { StorageRepository } from '../repositories/storageRepository';
import {
  PERSISTED_COLLECTIONS,
  STORAGE_MIGRATION_BACKUP_V3_KEY,
  STORAGE_SCHEMA_META_KEY,
  STORAGE_SCHEMA_VERSION,
  StorageLike,
  computeV3IntegrityChecksum
} from '../repositories/storageMigration';
import {
  INITIAL_PRACTICAL_EXERCISE_DEFINITIONS,
  PracticalExerciseEngine
} from '../engine/practicalExerciseEngine';
import {
  PRACTICAL_EXERCISE_FAMILIES,
  PracticalExerciseCriterionEvaluation,
  PracticalExerciseDefinition,
  getLocalizedText
} from '../types/practicalExercises';
import { CarreMagiqueEngine } from '../engine/carreMagiqueEngine';
import { handleAnalyzeGesture } from '../../server';
import { DatabaseSnapshot, GestureEvaluationReport, Recruit, UserProfile } from '../types';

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

const TRAINER_USER: UserProfile = {
  id: 'usr-trn-2a',
  matricule: 'TRN-2A-01',
  nom: 'Chraibi',
  prenom: 'Karim',
  email: 'karim.chraibi@example.invalid',
  role: 'FORMATEUR_ECOLE',
  siteId: 'site-bsk'
};

const ADMIN_USER: UserProfile = {
  id: 'usr-adm-2a',
  matricule: 'ADM-2A-01',
  nom: 'Berrada',
  prenom: 'Salma',
  email: 'salma.berrada@example.invalid',
  role: 'ADMINISTRATION',
  siteId: 'site-bsk'
};

function makeEvaluationsForDefinition(
  def: PracticalExerciseDefinition,
  levelForAll: 0 | 25 | 50 | 75 | 100 | 'NON_EVALUE',
  overrides?: Record<string, 0 | 25 | 50 | 75 | 100 | 'NON_EVALUE'>
): PracticalExerciseCriterionEvaluation[] {
  return def.criteres.map((c) => ({
    criterionId: c.id,
    criterionCode: c.code,
    niveauEvaluation: overrides && c.id in overrides ? overrides[c.id] : levelForAll,
    observationFormateur: `Obs ${c.code}`
  }));
}

function createMockExpressRes() {
  let statusCode = 200;
  let body: unknown = undefined;
  const res = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      body = payload;
      return res;
    }
  } as unknown as Response;

  return {
    res,
    getStatus: () => statusCode,
    getBody: () => body as Record<string, unknown>
  };
}

describe('Phase 2A — Modèle & Grilles initiales des 3 familles d’exercices pratiques', () => {
  it('1. expose exactement les 3 familles attendues (TAPING, TERMINAL_INSERTION, ELECTRICAL_TEST) avec traductions FR/EN/AR', () => {
    expect(Object.keys(PRACTICAL_EXERCISE_FAMILIES).sort()).toEqual([
      'ELECTRICAL_TEST',
      'TAPING',
      'TERMINAL_INSERTION'
    ]);

    for (const family of ['TAPING', 'TERMINAL_INSERTION', 'ELECTRICAL_TEST'] as const) {
      const meta = PRACTICAL_EXERCISE_FAMILIES[family];
      expect(getLocalizedText(meta.label, 'fr').length).toBeGreaterThan(3);
      expect(getLocalizedText(meta.label, 'en').length).toBeGreaterThan(3);
      expect(getLocalizedText(meta.label, 'ar').length).toBeGreaterThan(3);
      expect(getLocalizedText(meta.description, 'fr').length).toBeGreaterThan(10);
    }
  });

  it('2. fournit 3 grilles distinctes versionnées en BROUILLON, avec mention LEONI et sans valeurs techniques inventées', () => {
    expect(INITIAL_PRACTICAL_EXERCISE_DEFINITIONS).toHaveLength(3);

    const byFamily = new Map(INITIAL_PRACTICAL_EXERCISE_DEFINITIONS.map((d) => [d.famille, d]));
    const taping = byFamily.get('TAPING')!;
    const insertion = byFamily.get('TERMINAL_INSERTION')!;
    const elec = byFamily.get('ELECTRICAL_TEST')!;

    expect(taping.criteres.length).toBe(6);
    expect(insertion.criteres.length).toBe(7);
    expect(elec.criteres.length).toBe(7);

    // Tous les critères et grilles ont des codes uniques
    const allCriterionIds = INITIAL_PRACTICAL_EXERCISE_DEFINITIONS.flatMap((d) => d.criteres.map((c) => c.id));
    expect(new Set(allCriterionIds).size).toBe(allCriterionIds.length);

    for (const def of INITIAL_PRACTICAL_EXERCISE_DEFINITIONS) {
      expect(def.statut).toBe('BROUILLON');
      expect(def.versionGrille).toBe('1.0.0-draft');
      expect(def.mentionValidationMetier.fr).toMatch(/Grille de démonstration à valider par LEONI/i);
      expect(def.consignesSecurite.length).toBeGreaterThan(0);
      expect(def.prerequisSecurite.length).toBeGreaterThan(0);

      // Vérifier qu'aucune tension/courant/résistance/tolérance fictive n'a été inventée
      const serialized = JSON.stringify(def);
      expect(serialized).not.toMatch(/\b\d+\s?(?:V|kV|mV|mA|A|Ω|kΩ|MΩ|mm|N|daN)\b/);
    }

    // L'exercice de test électrique rappelle explicitement qu'il ne remplace pas une instruction opératoire LEONI
    expect(elec.consignesSecurite[0].fr).toMatch(/instruction|document opératoire LEONI/i);
  });
});

describe('Phase 2A — Moteur d’évaluation (NON_EVALUE vs 0 %, INCOMPLETE, A_REVOIR, PRETE_POUR_VALIDATION)', () => {
  const tapingDef = INITIAL_PRACTICAL_EXERCISE_DEFINITIONS.find((d) => d.famille === 'TAPING')!;
  const insertionDef = INITIAL_PRACTICAL_EXERCISE_DEFINITIONS.find((d) => d.famille === 'TERMINAL_INSERTION')!;

  it('3. distingue strictement NON_EVALUE de 0 % (complétude, compteurs, moyenne indicative)', () => {
    const allUnassessed = PracticalExerciseEngine.evaluateAttempt(
      tapingDef,
      makeEvaluationsForDefinition(tapingDef, 'NON_EVALUE')
    );
    const allZero = PracticalExerciseEngine.evaluateAttempt(
      tapingDef,
      makeEvaluationsForDefinition(tapingDef, 0)
    );

    expect(allUnassessed.criteresEvaluesCount).toBe(0);
    expect(allUnassessed.criteresNonEvaluesCount).toBe(tapingDef.criteres.length);
    expect(allUnassessed.criteresAZeroCount).toBe(0);
    expect(allUnassessed.completudePourcent).toBe(0);
    expect(allUnassessed.scoreMoyenIndicatifPourcent).toBeNull();
    expect(allUnassessed.propositionCalculee).toBe('INCOMPLETE');

    expect(allZero.criteresEvaluesCount).toBe(tapingDef.criteres.length);
    expect(allZero.criteresNonEvaluesCount).toBe(0);
    expect(allZero.criteresAZeroCount).toBe(tapingDef.criteres.length);
    expect(allZero.completudePourcent).toBe(100);
    expect(allZero.scoreMoyenIndicatifPourcent).toBe(0);
    expect(allZero.estMoyenneIndicativeNonPonderee).toBe(true);
    expect(allZero.propositionCalculee).toBe('A_REVOIR');
  });

  it('4. renvoie INCOMPLETE si un critère obligatoire reste NON_EVALUE même si tous les autres sont à 100 %', () => {
    const nonCriticalMandatory = tapingDef.criteres.find((c) => c.obligatoire && !c.critique)!;
    const summary = PracticalExerciseEngine.evaluateAttempt(
      tapingDef,
      makeEvaluationsForDefinition(tapingDef, 100, { [nonCriticalMandatory.id]: 'NON_EVALUE' })
    );

    expect(summary.propositionCalculee).toBe('INCOMPLETE');
    expect(summary.criteresObligatoiresNonEvalues.map((c) => c.criterionId)).toEqual([nonCriticalMandatory.id]);
    expect(summary.criteresEvaluesCount).toBe(tapingDef.criteres.length - 1);
    expect(summary.scoreMoyenIndicatifPourcent).toBe(100); // Moyenne indicative calculée uniquement sur les critères évalués
  });

  it('5. renvoie A_REVOIR si un critère critique est à 75 % (sous le seuil 100 %), malgré une moyenne indicative élevée', () => {
    const criticalCrit = insertionDef.criteres.find((c) => c.critique && c.niveauMinimalRequis === 100)!;
    const summary = PracticalExerciseEngine.evaluateAttempt(
      insertionDef,
      makeEvaluationsForDefinition(insertionDef, 100, { [criticalCrit.id]: 75 })
    );

    expect(summary.propositionCalculee).toBe('A_REVOIR');
    expect(summary.criteresObligatoiresNonEvalues).toHaveLength(0);
    expect(summary.criteresCritiquesSousSeuil).toHaveLength(1);
    expect(summary.criteresCritiquesSousSeuil[0].criterionId).toBe(criticalCrit.id);
    expect(summary.criteresCritiquesSousSeuil[0].niveauActuel).toBe(75);
    expect(summary.criteresCritiquesSousSeuil[0].niveauRequis).toBe(100);
    expect(summary.scoreMoyenIndicatifPourcent).toBeGreaterThan(95);
  });

  it('6. renvoie PRETE_POUR_VALIDATION quand tous les critères obligatoires sont évalués et les critères critiques atteignent leur seuil', () => {
    const evals = insertionDef.criteres.map((c) => ({
      criterionId: c.id,
      criterionCode: c.code,
      niveauEvaluation: c.critique ? c.niveauMinimalRequis : (75 as const),
      observationFormateur: ''
    }));
    const summary = PracticalExerciseEngine.evaluateAttempt(insertionDef, evals);

    expect(summary.propositionCalculee).toBe('PRETE_POUR_VALIDATION');
    expect(summary.criteresObligatoiresNonEvalues).toHaveLength(0);
    expect(summary.criteresCritiquesSousSeuil).toHaveLength(0);
    expect(summary.completudePourcent).toBe(100);
  });
});

describe('Phase 2A — Cycle de vie Repository (Brouillon, Clôture humaine, Immutabilité, Versions, Annulation)', () => {
  it('7. bloque VALIDE_FORMATEUR sur tentative INCOMPLETE ou A_REVOIR, impose un commentaire et autorise REPRISE_DEMANDEE', async () => {
    const storage = new MemoryStorage();
    const repo = new StorageRepository(storage);
    const recruit = (await repo.getAllRecruits({ page: 1, pageSize: 10 })).data[0];
    const def = (await repo.getPracticalExerciseDefinitions({ famille: 'TAPING' }))[0];

    const draft = await repo.createPracticalExerciseDraft(
      { recrueId: recruit.id, exerciseId: def.id },
      TRAINER_USER
    );
    expect(draft.statut).toBe('BROUILLON');
    expect(draft.propositionCalculee).toBe('INCOMPLETE');

    // Refus de VALIDE_FORMATEUR sur tentative incomplète
    await expect(
      repo.completePracticalExerciseAttempt(
        draft.id,
        { decision: 'VALIDE_FORMATEUR', commentaire: 'Tentative incomplète' },
        TRAINER_USER
      )
    ).rejects.toThrow(/incomplète|non évalué/i);

    // Critère critique à 75 % -> A_REVOIR -> VALIDE_FORMATEUR toujours bloqué
    const critical = def.criteres.find((c) => c.critique)!;
    await repo.savePracticalExerciseCriteria(
      draft.id,
      { evaluations: makeEvaluationsForDefinition(def, 100, { [critical.id]: 75 }) },
      TRAINER_USER
    );
    await expect(
      repo.completePracticalExerciseAttempt(
        draft.id,
        { decision: 'VALIDE_FORMATEUR', commentaire: 'Critère critique sous seuil' },
        TRAINER_USER
      )
    ).rejects.toThrow(/critique/i);

    // Commentaire obligatoire même pour REPRISE_DEMANDEE
    await expect(
      repo.completePracticalExerciseAttempt(
        draft.id,
        { decision: 'REPRISE_DEMANDEE', commentaire: '   ' },
        TRAINER_USER
      )
    ).rejects.toThrow(/commentaire/i);

    // REPRISE_DEMANDEE autorisée avec commentaire motivé
    const rework = await repo.completePracticalExerciseAttempt(
      draft.id,
      { decision: 'REPRISE_DEMANDEE', commentaire: 'Revoir tension et recouvrement sur dérivation' },
      TRAINER_USER
    );
    expect(rework.statut).toBe('COMPLETE');
    expect(rework.decisionHumaine.decision).toBe('REPRISE_DEMANDEE');
    expect(rework.decisionHumaine.neConstituePasQualificationProduction).toBe(true);
    expect(rework.decisionHumaine.neRemplacePasCoValidationQualite).toBe(true);
  });

  it('8. valide humainement (VALIDE_FORMATEUR) SANS jamais qualifier automatiquement ni modifier statut / testPratiqueValide / testPratiqueScore', async () => {
    const storage = new MemoryStorage();
    const repo = new StorageRepository(storage);

    const newRecruit = await repo.createRecruit(
      {
        cin: 'PA223344',
        nom: 'EL FASSI',
        prenom: 'Nadia',
        dateNaissance: '2001-06-12',
        telephone: '+212 6 00 11 22 33',
        siteId: 'site-bsk',
        dateEntree: '2026-11-20',
        statut: 'EN_ECOLE',
        ecoleJoursValides: 3,
        ecoleValidee: false,
        ecoleScoreTheorie: 15,
        ecoleScorePratique: 14.5,
        joursSuiviCompletes: 0,
        carreMagiquePointsConformes: 0,
        testPratiqueValide: false,
        testPratiqueScore: undefined,
        qualifiee: false,
        visaQualite: false,
        visaProduction: false
      },
      ADMIN_USER
    );

    const def = (await repo.getPracticalExerciseDefinitions({ famille: 'ELECTRICAL_TEST' }))[0];
    const draft = await repo.createPracticalExerciseDraft(
      { recrueId: newRecruit.id, exerciseId: def.id },
      TRAINER_USER
    );
    await repo.savePracticalExerciseCriteria(
      draft.id,
      { evaluations: makeEvaluationsForDefinition(def, 100) },
      TRAINER_USER
    );

    const validated = await repo.completePracticalExerciseAttempt(
      draft.id,
      { decision: 'VALIDE_FORMATEUR', commentaire: 'Observation atelier conforme sur grille brouillon' },
      TRAINER_USER
    );

    expect(validated.statut).toBe('COMPLETE');
    expect(validated.decisionHumaine.decision).toBe('VALIDE_FORMATEUR');
    expect(validated.decisionHumaine.neConstituePasQualificationProduction).toBe(true);
    expect(validated.decisionHumaine.neRemplacePasCoValidationQualite).toBe(true);

    // Vérification stricte : aucune mutation automatique sur la recrue
    const afterRecruit = (await repo.getRecruitById(newRecruit.id))!;
    expect(afterRecruit.statut).toBe('EN_ECOLE');
    expect(afterRecruit.qualifiee).toBe(false);
    expect(afterRecruit.testPratiqueValide).toBe(false);
    expect(afterRecruit.testPratiqueScore).toBeUndefined();
    expect(afterRecruit.ecoleScorePratique).toBe(14.5);
    expect(afterRecruit.visaQualite).toBe(false);
    expect(afterRecruit.visaProduction).toBe(false);

    // Vérifier aussi qu'aucun CIN complet n'apparaît dans les nouveaux logs d'audit
    const logs = await repo.getAllAuditLogs();
    for (const log of logs) {
      expect(log.details).not.toContain('PA223344');
    }
  });

  it('9. conserve un instantané immuable de la grille (definitionSnapshot) même si la définition est modifiée ultérieurement', async () => {
    const storage = new MemoryStorage();
    const repo = new StorageRepository(storage);
    const recruit = (await repo.getAllRecruits({ page: 1, pageSize: 10 })).data[0];
    const originalDef = (await repo.getPracticalExerciseDefinitions({ famille: 'TAPING' }))[0];

    const draft = await repo.createPracticalExerciseDraft(
      { recrueId: recruit.id, exerciseId: originalDef.id },
      TRAINER_USER
    );
    await repo.savePracticalExerciseCriteria(
      draft.id,
      { evaluations: makeEvaluationsForDefinition(originalDef, 100) },
      TRAINER_USER
    );
    const completed = await repo.completePracticalExerciseAttempt(
      draft.id,
      { decision: 'VALIDE_FORMATEUR', commentaire: 'Validé sur v1.0.0-draft' },
      TRAINER_USER
    );

    // Modifier la définition en repository (ex. ajout/changement de titre et libellé)
    const modifiedDef: PracticalExerciseDefinition = {
      ...originalDef,
      titre: { ...originalDef.titre, fr: 'Titre modifié ultérieurement' },
      criteres: originalDef.criteres.map((c, i) =>
        i === 0 ? { ...c, libelle: { ...c.libelle, fr: 'Critère 1 renommé' } } : c
      )
    };
    await repo.savePracticalExerciseDefinition(modifiedDef, ADMIN_USER);

    // La tentative clôturée garde son snapshot original intact
    const stored = (await repo.getPracticalExerciseAttempts({ recrueId: recruit.id })).find(
      (a) => a.id === completed.id
    )!;
    expect(stored.definitionSnapshot.titre.fr).toBe(originalDef.titre.fr);
    expect(stored.definitionSnapshot.criteres[0].libelle.fr).toBe(originalDef.criteres[0].libelle.fr);
  });

  it('10. protège une tentative clôturée contre toute réécriture et crée une nouvelle version liée sans altérer l’ancienne', async () => {
    const storage = new MemoryStorage();
    const repo = new StorageRepository(storage);
    const recruit = (await repo.getAllRecruits({ page: 1, pageSize: 10 })).data[0];
    const def = (await repo.getPracticalExerciseDefinitions({ famille: 'TERMINAL_INSERTION' }))[0];

    const v1Draft = await repo.createPracticalExerciseDraft(
      { recrueId: recruit.id, exerciseId: def.id },
      TRAINER_USER
    );
    await repo.savePracticalExerciseCriteria(
      v1Draft.id,
      { evaluations: makeEvaluationsForDefinition(def, 100) },
      TRAINER_USER
    );
    const v1 = await repo.completePracticalExerciseAttempt(
      v1Draft.id,
      { decision: 'VALIDE_FORMATEUR', commentaire: 'V1 initiale' },
      TRAINER_USER
    );
    const v1FrozenJson = JSON.stringify(v1);

    // Toute tentative de modifier les critères d'une tentative COMPLETE échoue
    await expect(
      repo.savePracticalExerciseCriteria(
        v1.id,
        { evaluations: makeEvaluationsForDefinition(def, 50) },
        TRAINER_USER
      )
    ).rejects.toThrow(/Impossible de modifier|COMPLETE/i);

    // Motif obligatoire pour nouvelle version
    await expect(
      repo.createNewPracticalExerciseAttemptVersion(v1.id, '   ', TRAINER_USER)
    ).rejects.toThrow(/motif/i);

    // Création de la v2 : l'ancienne v1 reste 100 % inchangée
    const v2Draft = await repo.createNewPracticalExerciseAttemptVersion(
      v1.id,
      'Contre-vérification gestuelle après feedback atelier',
      TRAINER_USER
    );
    expect(v2Draft.statut).toBe('BROUILLON');
    expect(v2Draft.versionTentative).toBe(2);
    expect(v2Draft.tentativePrecedenteId).toBe(v1.id);
    expect(v2Draft.motifCorrection).toBe('Contre-vérification gestuelle après feedback atelier');

    const v1After = (await repo.getPracticalExerciseAttempts({ recrueId: recruit.id })).find(
      (a) => a.id === v1.id
    )!;
    expect(JSON.stringify(v1After)).toBe(v1FrozenJson);
  });

  it('11. annule une tentative de façon motivée en la conservant dans l’historique (aucune suppression)', async () => {
    const storage = new MemoryStorage();
    const repo = new StorageRepository(storage);
    const recruit = (await repo.getAllRecruits({ page: 1, pageSize: 10 })).data[0];
    const def = (await repo.getPracticalExerciseDefinitions({ famille: 'TAPING' }))[0];

    const draft = await repo.createPracticalExerciseDraft(
      { recrueId: recruit.id, exerciseId: def.id },
      TRAINER_USER
    );
    await repo.savePracticalExerciseCriteria(
      draft.id,
      { evaluations: makeEvaluationsForDefinition(def, 100) },
      TRAINER_USER
    );
    const completed = await repo.completePracticalExerciseAttempt(
      draft.id,
      { decision: 'VALIDE_FORMATEUR', commentaire: 'Validation erronée de recrue' },
      TRAINER_USER
    );

    await expect(
      repo.cancelPracticalExerciseAttempt(completed.id, '', TRAINER_USER)
    ).rejects.toThrow(/motif/i);

    const cancelled = await repo.cancelPracticalExerciseAttempt(
      completed.id,
      'Erreur de sélection de recrue lors de la saisie',
      TRAINER_USER
    );
    expect(cancelled.statut).toBe('ANNULEE');
    expect(cancelled.motifAnnulation).toBe('Erreur de sélection de recrue lors de la saisie');
    expect(cancelled.dateAnnulation).toBeTruthy();

    // Toujours présente dans l'historique
    const all = await repo.getPracticalExerciseAttempts({ recrueId: recruit.id });
    expect(all.some((a) => a.id === completed.id && a.statut === 'ANNULEE')).toBe(true);
  });

  it('12. sélectionne la dernière tentative valide et exclut brouillons, annulations, reprises, expirées et versions remplacées', async () => {
    const storage = new MemoryStorage();
    const repo = new StorageRepository(storage);
    const recruit = (await repo.getAllRecruits({ page: 1, pageSize: 10 })).data[0];
    const def = (await repo.getPracticalExerciseDefinitions({ famille: 'TAPING' }))[0];

    // 1. Brouillon seul -> aucune tentative valide
    const draftOnly = await repo.createPracticalExerciseDraft(
      { recrueId: recruit.id, exerciseId: def.id },
      TRAINER_USER
    );
    await repo.savePracticalExerciseCriteria(
      draftOnly.id,
      { evaluations: makeEvaluationsForDefinition(def, 100) },
      TRAINER_USER
    );
    expect(await repo.getLatestValidPracticalAttempt(recruit.id, { famille: 'TAPING' })).toBeNull();

    // 2. Tentative expirée -> exclue
    const expiredCompleted = await repo.completePracticalExerciseAttempt(
      draftOnly.id,
      {
        decision: 'VALIDE_FORMATEUR',
        commentaire: 'Validée mais expirée',
        dateExpiration: '2025-01-01T00:00:00.000Z'
      },
      TRAINER_USER
    );
    expect(
      await repo.getLatestValidPracticalAttempt(recruit.id, {
        famille: 'TAPING',
        nowIso: '2026-11-30T10:00:00.000Z'
      })
    ).toBeNull();

    // 3. Tentative valide v1 (non expirée)
    const d1 = await repo.createPracticalExerciseDraft(
      { recrueId: recruit.id, exerciseId: def.id },
      TRAINER_USER
    );
    await repo.savePracticalExerciseCriteria(
      d1.id,
      { evaluations: makeEvaluationsForDefinition(def, 100) },
      TRAINER_USER
    );
    const validV1 = await repo.completePracticalExerciseAttempt(
      d1.id,
      {
        decision: 'VALIDE_FORMATEUR',
        commentaire: 'Valide V1',
        dateExpiration: '2027-12-31T00:00:00.000Z'
      },
      TRAINER_USER
    );
    expect(
      (await repo.getLatestValidPracticalAttempt(recruit.id, {
        famille: 'TAPING',
        nowIso: '2026-11-30T10:00:00.000Z'
      }))?.id
    ).toBe(validV1.id);

    // 4. Nouvelle version v2 en REPRISE_DEMANDEE remplace v1 -> plus aucune tentative valide pour cette chaîne
    const d2 = await repo.createNewPracticalExerciseAttemptVersion(
      validV1.id,
      'Reprise suite contrôle qualité',
      TRAINER_USER
    );
    const crit = def.criteres.find((c) => c.critique)!;
    await repo.savePracticalExerciseCriteria(
      d2.id,
      { evaluations: makeEvaluationsForDefinition(def, 100, { [crit.id]: 50 }) },
      TRAINER_USER
    );
    await repo.completePracticalExerciseAttempt(
      d2.id,
      { decision: 'REPRISE_DEMANDEE', commentaire: 'À refaire après coaching' },
      TRAINER_USER
    );
    expect(
      await repo.getLatestValidPracticalAttempt(recruit.id, {
        famille: 'TAPING',
        nowIso: '2026-11-30T10:00:00.000Z'
      })
    ).toBeNull();

    // 5. v3 validée -> devient la dernière tentative valide
    const d3 = await repo.createNewPracticalExerciseAttemptVersion(
      d2.id,
      'Réévaluation après coaching',
      TRAINER_USER
    );
    await repo.savePracticalExerciseCriteria(
      d3.id,
      { evaluations: makeEvaluationsForDefinition(def, 100) },
      TRAINER_USER
    );
    const validV3 = await repo.completePracticalExerciseAttempt(
      d3.id,
      { decision: 'VALIDE_FORMATEUR', commentaire: 'Conforme en v3' },
      TRAINER_USER
    );
    expect(
      (await repo.getLatestValidPracticalAttempt(recruit.id, {
        famille: 'TAPING',
        nowIso: '2026-11-30T10:00:00.000Z'
      }))?.id
    ).toBe(validV3.id);

    // 6. Annulation de v3 -> exclue également (aucune tentative valide active restante)
    await repo.cancelPracticalExerciseAttempt(validV3.id, 'Annulation test', TRAINER_USER);
    expect(
      await repo.getLatestValidPracticalAttempt(recruit.id, {
        famille: 'TAPING',
        nowIso: '2026-11-30T10:00:00.000Z'
      })
    ).toBeNull();
    expect(expiredCompleted.statut).toBe('COMPLETE');
  });
});

describe('Phase 2A — Migration v3 -> v4, Snapshots v4/v3, Zéro base64 & Honnêteté IA', () => {
  const originalGeminiKey = process.env.GEMINI_API_KEY;

  afterEach(() => {
    if (originalGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalGeminiKey;
  });

  it('13. migre v3 -> v4 de façon additive et idempotente, sauvegarde le brut v3 et préserve les anciens GestureEvaluationReport (/20)', async () => {
    const storage = new MemoryStorage();

    const legacyRecruit: Recruit = {
      id: 'rec-v3-keep',
      cin: 'BK443322',
      matricule: 'LEO-26-4433',
      statutLiaisonSAP: 'RECONCILIE',
      nom: 'BENJELLOUN',
      prenom: 'Omar',
      dateNaissance: '1999-05-05',
      telephone: '+212 6 00 00 00 02',
      siteId: 'site-bsk',
      dateEntree: '2026-09-01',
      statut: 'EN_APPRENTISSAGE_POSTE',
      ecoleJoursValides: 5,
      ecoleValidee: true,
      ecoleScoreTheorie: 16,
      ecoleScorePratique: 17,
      joursSuiviCompletes: 12,
      carreMagiquePointsConformes: 11,
      testPratiqueValide: true,
      testPratiqueScore: 17.5,
      qualifiee: false,
      visaQualite: false,
      visaProduction: false
    };

    const legacyGesture: GestureEvaluationReport = {
      id: 'gest-legacy-v3',
      recrueId: legacyRecruit.id,
      workstationId: 'ws-1',
      dateEvaluation: '2026-09-10T10:00:00.000Z',
      formateurMatricule: 'TRN-01',
      formateurNom: 'Formateur Historique',
      modeleIAUtilise: 'evaluation-manuelle-formateur',
      suggestionIAValideeParFormateur: false,
      resultatFinal: 'VALIDE',
      noteSur20: 17.5,
      commentaireGlobalFormateur: 'Ancien rapport /20 conservé intact',
      criteres: []
    };

    const rawV3Recruits = JSON.stringify([legacyRecruit]);
    const rawV3Gestures = JSON.stringify([legacyGesture]);
    storage.setItem('leoni_qualitrack_recruits_v3', rawV3Recruits);
    storage.setItem('leoni_qualitrack_gesture_reports_v3', rawV3Gestures);

    // 1er chargement : migration v3 -> v10
    const repo1 = new StorageRepository(storage);
    expect(repo1.getSchemaVersion()).toBe(10);
    expect(STORAGE_SCHEMA_VERSION).toBe(10);

    // Backup brut v3 présent
    const backupV3Raw = storage.getItem(STORAGE_MIGRATION_BACKUP_V3_KEY);
    expect(backupV3Raw).not.toBeNull();
    const backupV3 = JSON.parse(backupV3Raw!) as Record<string, string>;
    expect(backupV3['leoni_qualitrack_recruits_v3']).toBe(rawV3Recruits);
    expect(backupV3['leoni_qualitrack_gesture_reports_v3']).toBe(rawV3Gestures);

    // Métadonnées schéma v10 (35 collections)
    const meta = JSON.parse(storage.getItem(STORAGE_SCHEMA_META_KEY)!) as {
      schemaVersion: number;
      collectionsCount: number;
    };
    expect(meta.schemaVersion).toBe(10);
    expect(meta.collectionsCount).toBe(35);

    // Données v3 préservées sans altération ni conversion artificielle
    const migratedRecruit = (await repo1.getRecruitById(legacyRecruit.id))!;
    expect(migratedRecruit.ecoleScoreTheorie).toBe(16);
    expect(migratedRecruit.ecoleScorePratique).toBe(17);
    expect(migratedRecruit.testPratiqueValide).toBe(true);
    expect(migratedRecruit.testPratiqueScore).toBe(17.5);

    const legacyReports = await repo1.getGestureEvaluations(legacyRecruit.id);
    expect(legacyReports).toHaveLength(1);
    expect(legacyReports[0].noteSur20).toBe(17.5);

    // Les nouvelles collections sont initialisées proprement (3 grilles brouillons, 0 tentative convertie)
    const defs = await repo1.getPracticalExerciseDefinitions();
    expect(defs).toHaveLength(3);
    const attempts = await repo1.getPracticalExerciseAttempts();
    expect(attempts).toHaveLength(0);

    // 2ème chargement : strictement idempotent
    const rawDefsV10 = storage.getItem('leoni_qualitrack_practical_defs_v10');
    const repo2 = new StorageRepository(storage);
    expect(storage.getItem('leoni_qualitrack_practical_defs_v10')).toBe(rawDefsV10);
    expect(repo2.getStorageWarnings()).toHaveLength(0);
  });

  it('14. exporte/restaure un snapshot v4 complet (22 collections) et restaure un snapshot v3 avec avertissement explicite sur les 2 nouvelles collections', async () => {
    const storage1 = new MemoryStorage();
    const repo1 = new StorageRepository(storage1);
    const recruit = (await repo1.getAllRecruits({ page: 1, pageSize: 10 })).data[0];
    const def = (await repo1.getPracticalExerciseDefinitions({ famille: 'TAPING' }))[0];

    const draft = await repo1.createPracticalExerciseDraft(
      {
        recrueId: recruit.id,
        exerciseId: def.id,
        preuvesMetadata: [
          {
            id: 'ev-meta-1',
            type: 'REFERENCE_MEDIA_LOCAL',
            nomFichier: 'exercice_enrubannage_demo.jpg',
            typeMime: 'image/jpeg',
            tailleOctets: 42000,
            horodatage: '2026-11-30T09:00:00.000Z',
            estIllustrationDemo: false,
            description: 'Référence métadonnées uniquement'
          }
        ]
      },
      TRAINER_USER
    );
    await repo1.savePracticalExerciseCriteria(
      draft.id,
      { evaluations: makeEvaluationsForDefinition(def, 100) },
      TRAINER_USER
    );
    const completed = await repo1.completePracticalExerciseAttempt(
      draft.id,
      { decision: 'VALIDE_FORMATEUR', commentaire: 'Test snapshot v4' },
      TRAINER_USER
    );

    // Aller-retour v10
    const snapV6 = await repo1.createDatabaseSnapshot(ADMIN_USER);
    expect(snapV6.schemaVersion).toBe(10);
    expect(snapV6.version).toBe('LEONI-DB-v10.0');
    expect(snapV6.integrityChecksum).toMatch(/^CHK-V10-/);
    expect(snapV6.counts.practicalExerciseDefinitions).toBe(3);
    expect(snapV6.counts.practicalExerciseAttempts).toBe(1);

    const storage2 = new MemoryStorage();
    const repo2 = new StorageRepository(storage2);
    const restoreV6 = await repo2.restoreDatabaseSnapshot(snapV6, ADMIN_USER);
    expect(restoreV6.success).toBe(true);
    expect(restoreV6.restoredCollections).toHaveLength(35);
    expect(restoreV6.missingCollections).toHaveLength(0);

    const restoredAttempts = await repo2.getPracticalExerciseAttempts({ recrueId: recruit.id });
    expect(restoredAttempts.some((a) => a.id === completed.id)).toBe(true);

    // Restauration d'un ancien snapshot v3 (20 collections, sans collections v4/v5/v6)
    const v3PayloadObj: Record<string, unknown> = {};
    for (const col of PERSISTED_COLLECTIONS) {
      if (
        col.name === 'practicalExerciseDefinitions' ||
        col.name === 'practicalExerciseAttempts' ||
        col.name === 'assignmentRecommendationSnapshots' ||
        col.name === 'roleValidations' ||
        col.name === 'qualificationDecisionSnapshots' ||
        col.name === 'validationRightsHistory'
      ) {
        continue;
      }
      v3PayloadObj[col.name] = col.kind === 'array' ? [] : {};
    }
    v3PayloadObj.recruits = [recruit];
    v3PayloadObj.parameters = await repo1.getAllParameters();
    const firstWorkstation = (await repo1.getAllWorkstations())[0];
    v3PayloadObj.carreMagiqueSheets = {
      [recruit.id]: CarreMagiqueEngine.createInitialSheet(recruit, firstWorkstation)
    };
    const v3PayloadJson = JSON.stringify(v3PayloadObj);
    const v3Checksum = computeV3IntegrityChecksum(v3PayloadJson);

    const snapV3: DatabaseSnapshot = {
      schemaVersion: 3,
      version: 'LEONI-DB-v3.0',
      timestamp: '2026-11-01T10:00:00.000Z',
      auteurNom: 'Admin V3',
      auteurMatricule: 'ADM-V3',
      checksumSha256: v3Checksum,
      integrityChecksum: v3Checksum,
      counts: {
        recruits: 1,
        auditLogs: 0,
        parameters: (v3PayloadObj.parameters as unknown[]).length,
        groups: 0,
        carreMagiqueSheets: 1,
        qualifDecisions: 0,
        requalifications90J: 0,
        departures: 0,
        surveys: 0
      },
      payloadJson: v3PayloadJson
    };

    const storage3 = new MemoryStorage();
    const repo3 = new StorageRepository(storage3);
    const restoreV3 = await repo3.restoreDatabaseSnapshot(snapV3, ADMIN_USER);
    expect(restoreV3.success).toBe(true);
    expect(restoreV3.missingCollections).toEqual(
      expect.arrayContaining(['practicalExerciseDefinitions', 'practicalExerciseAttempts'])
    );
    expect(restoreV3.warnings.length).toBeGreaterThan(0);
    // Les grilles par défaut restent disponibles même après restauration v3
    expect((await repo3.getPracticalExerciseDefinitions()).length).toBe(3);
  });

  it('15. rejette strictement tout binaire base64 (image ou PDF) dans les métadonnées, observations ou snapshots d’exercices pratiques', async () => {
    const storage = new MemoryStorage();
    const repo = new StorageRepository(storage);
    const recruit = (await repo.getAllRecruits({ page: 1, pageSize: 10 })).data[0];
    const def = (await repo.getPracticalExerciseDefinitions({ famille: 'TAPING' }))[0];

    const fakeBase64Image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB';
    const fakeBase64Pdf = 'data:application/pdf;base64,JVBERi0xLjQK';

    await expect(
      repo.createPracticalExerciseDraft(
        {
          recrueId: recruit.id,
          exerciseId: def.id,
          preuvesMetadata: [
            {
              id: 'ev-bad',
              type: 'REFERENCE_MEDIA_LOCAL',
              nomFichier: 'photo.png',
              horodatage: '2026-11-30T09:00:00.000Z',
              estIllustrationDemo: false,
              description: fakeBase64Image
            }
          ]
        },
        TRAINER_USER
      )
    ).rejects.toThrow(/binaire|base64/i);

    const cleanDraft = await repo.createPracticalExerciseDraft(
      { recrueId: recruit.id, exerciseId: def.id },
      TRAINER_USER
    );

    await expect(
      repo.savePracticalExerciseCriteria(
        cleanDraft.id,
        {
          evaluations: makeEvaluationsForDefinition(def, 75),
          observationGlobaleFormateur: `Piece jointe: ${fakeBase64Pdf}`
        },
        TRAINER_USER
      )
    ).rejects.toThrow(/binaire|base64/i);

    // Vérifier qu'aucune clé v4 ne contient de data:image/...;base64,
    for (const [, raw] of storage.store.entries()) {
      expect(raw).not.toContain('data:image/png;base64,');
      expect(raw).not.toContain('data:application/pdf;base64,');
    }
  });

  it('16. n’invente aucune note ni observation IA lorsque Gemini est indisponible et laisse la saisie manuelle seule maîtresse', async () => {
    delete process.env.GEMINI_API_KEY;

    const mockReq = {
      body: {
        imageBase64: 'data:image/png;base64,iVBORw0KGgo=',
        exerciceType: 'EX-TAPING-01'
      }
    } as unknown as Request;
    const mockRes = createMockExpressRes();

    await handleAnalyzeGesture(mockReq, mockRes.res);

    expect(mockRes.getStatus()).toBe(503);
    const body = mockRes.getBody();
    expect(body.available).toBe(false);
    expect(body.isSimulated).toBe(false);
    expect(body.error).toBe('Analyse IA indisponible');
    expect(body.noteEstimeeSur20).toBeNull();
    expect(body.criteres).toEqual([]);

    // L'évaluation manuelle reste entièrement opérationnelle sans IA
    const storage = new MemoryStorage();
    const repo = new StorageRepository(storage);
    const recruit = (await repo.getAllRecruits({ page: 1, pageSize: 10 })).data[0];
    const def = (await repo.getPracticalExerciseDefinitions({ famille: 'TAPING' }))[0];
    const draft = await repo.createPracticalExerciseDraft(
      { recrueId: recruit.id, exerciseId: def.id },
      TRAINER_USER
    );
    await repo.savePracticalExerciseCriteria(
      draft.id,
      { evaluations: makeEvaluationsForDefinition(def, 100) },
      TRAINER_USER
    );
    const completed = await repo.completePracticalExerciseAttempt(
      draft.id,
      { decision: 'VALIDE_FORMATEUR', commentaire: 'Saisie 100 % manuelle sans IA' },
      TRAINER_USER
    );
    expect(completed.decisionHumaine.decision).toBe('VALIDE_FORMATEUR');
  });

  it('17. scénario bout-en-bout complet : 3 familles, brouillon non retenu, validation, persistance après rechargement et nouvelle version', async () => {
    const storage = new MemoryStorage();
    const repo1 = new StorageRepository(storage);
    const recruit = (await repo1.getAllRecruits({ page: 1, pageSize: 10 })).data[0];

    // 1. Brouillon sur TAPING -> non compté comme valide
    const tapingDef = (await repo1.getPracticalExerciseDefinitions({ famille: 'TAPING' }))[0];
    const tapingDraft = await repo1.createPracticalExerciseDraft(
      { recrueId: recruit.id, exerciseId: tapingDef.id },
      TRAINER_USER
    );
    expect(await repo1.getLatestValidPracticalAttempt(recruit.id, { famille: 'TAPING' })).toBeNull();

    // 2. Finalisation TAPING + TERMINAL_INSERTION + ELECTRICAL_TEST
    await repo1.savePracticalExerciseCriteria(
      tapingDraft.id,
      { evaluations: makeEvaluationsForDefinition(tapingDef, 100) },
      TRAINER_USER
    );
    const tapingValid = await repo1.completePracticalExerciseAttempt(
      tapingDraft.id,
      { decision: 'VALIDE_FORMATEUR', commentaire: 'Enrubannage conforme' },
      TRAINER_USER
    );

    const insDef = (await repo1.getPracticalExerciseDefinitions({ famille: 'TERMINAL_INSERTION' }))[0];
    const insDraft = await repo1.createPracticalExerciseDraft(
      { recrueId: recruit.id, exerciseId: insDef.id },
      TRAINER_USER
    );
    await repo1.savePracticalExerciseCriteria(
      insDraft.id,
      { evaluations: makeEvaluationsForDefinition(insDef, 100) },
      TRAINER_USER
    );
    await repo1.completePracticalExerciseAttempt(
      insDraft.id,
      { decision: 'VALIDE_FORMATEUR', commentaire: 'Insertion + pull-test conformes' },
      TRAINER_USER
    );

    const elecDef = (await repo1.getPracticalExerciseDefinitions({ famille: 'ELECTRICAL_TEST' }))[0];
    const elecDraft = await repo1.createPracticalExerciseDraft(
      { recrueId: recruit.id, exerciseId: elecDef.id },
      TRAINER_USER
    );
    await repo1.savePracticalExerciseCriteria(
      elecDraft.id,
      { evaluations: makeEvaluationsForDefinition(elecDef, 100) },
      TRAINER_USER
    );
    await repo1.completePracticalExerciseAttempt(
      elecDraft.id,
      { decision: 'VALIDE_FORMATEUR', commentaire: 'Séquence banc conforme sous supervision' },
      TRAINER_USER
    );

    // 3. Rechargement simulé sur le même storage
    const repoReloaded = new StorageRepository(storage);
    expect((await repoReloaded.getLatestValidPracticalAttempt(recruit.id, { famille: 'TAPING' }))?.id).toBe(
      tapingValid.id
    );
    expect(await repoReloaded.getLatestValidPracticalAttempt(recruit.id, { famille: 'TERMINAL_INSERTION' })).not.toBeNull();
    expect(await repoReloaded.getLatestValidPracticalAttempt(recruit.id, { famille: 'ELECTRICAL_TEST' })).not.toBeNull();

    // 4. Nouvelle version sur TAPING sans altérer v1
    const tapingV2 = await repoReloaded.createNewPracticalExerciseAttemptVersion(
      tapingValid.id,
      'Vérification complémentaire sur nouveau faisceau',
      TRAINER_USER
    );
    expect(tapingV2.tentativePrecedenteId).toBe(tapingValid.id);
    const allTaping = await repoReloaded.getPracticalExerciseAttempts({
      recrueId: recruit.id,
      famille: 'TAPING'
    });
    expect(allTaping).toHaveLength(2);
    expect(allTaping.find((a) => a.id === tapingValid.id)?.statut).toBe('COMPLETE');
  });
});
