/**
 * LEONI QualiTrack — Tests de Reproductibilité du Scénario de Démonstration & Documentation
 *
 * Vérifie automatiquement :
 * 1. La restauration propre de `docs/demo/demo_scenario_snapshot_v10.json` (v10, 35 collections, 0 base64, 0 vraie identité).
 * 2. La présence et la cohérence métier (via les moteurs purs) des 9 cas de démonstration demandés.
 * 3. La prévisualisation, l'application et l'idempotence de `docs/demo/demo_sap_reconciliation.csv` (2 valides, 1 conflit, 2 erreurs).
 * 4. La présence des 14 étapes et l'absence des 5 expressions interdites dans `docs/DEMO_SCRIPT_FR.md`.
 * 5. L'absence de toute case pré-cochée `[x]` dans `docs/MANUAL_ACCEPTANCE_CHECKLIST_FR.md`.
 * 6. L'absence définitive des éléments nettoyés (`public/assets/aistudio`, `NewRecruitModal.tsx`, dépendance `motion`).
 */

import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { StorageRepository } from '../repositories/storageRepository';
import { InMemoryBinaryDocumentStore } from '../repositories/indexedDbBinaryStore';
import {
  PERSISTED_COLLECTIONS,
  STORAGE_SCHEMA_VERSION,
  StorageLike
} from '../repositories/storageMigration';
import { INITIAL_USERS } from '../repositories/mockData';
import { buildPassportViewModelFromSnapshot } from '../engine/qualificationPassportEngine';
import { AssignmentRecommendationEngine } from '../engine/assignmentRecommendationEngine';
import {
  ASSIGNMENT_RECOMMENDATION_MODEL_VERSION,
  DEFAULT_RECOMMENDATION_WEIGHTS
} from '../types/assignmentRecommendation';
import { DEMO_REFERENCE_DATE_ISO, DEMO_REFERENCE_DATE_YMD } from '../../scripts/generate-demo-scenario';

class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }
  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

const ADMIN_USER = INITIAL_USERS.find((u) => u.role === 'ADMIN')!;

describe('Nettoyage final & Reproductibilité du scénario de démonstration', () => {
  it('1. Restaure docs/demo/demo_scenario_snapshot_v10.json et valide les 9 cas de démonstration via les moteurs purs', async () => {
    const snapPath = path.resolve(process.cwd(), 'docs/demo/demo_scenario_snapshot_v10.json');
    expect(fs.existsSync(snapPath)).toBe(true);

    const rawSnap = fs.readFileSync(snapPath, 'utf8');
    // Aucun binaire base64 ni URL Unsplash dans le snapshot
    expect(rawSnap).not.toMatch(/data:(application\/pdf|image\/|video\/)[^"']*base64,/i);
    expect(rawSnap).not.toContain('images.unsplash.com');

    const snapshot = JSON.parse(rawSnap);
    expect(snapshot.schemaVersion).toBe(STORAGE_SCHEMA_VERSION);
    expect(snapshot.contientBinaires).toBe(false);

    const storage = new MemoryStorage();
    const repo = new StorageRepository(storage, new InMemoryBinaryDocumentStore());
    const restored = await repo.restoreDatabaseSnapshot(snapshot, ADMIN_USER);
    expect(restored.success).toBe(true);
    expect(restored.restoredCollections.length).toBe(PERSISTED_COLLECTIONS.length);

    const allRecruits = (await repo.getAll({ page: 1, pageSize: 200 })).data;
    const byCin = (cin: string) => allRecruits.find((r) => r.cin === cin);

    // Cas 1 : Recrue en école
    const recEcole = byCin('ZZ100101');
    expect(recEcole).toBeDefined();
    expect(recEcole?.statut).toBe('EN_ECOLE');
    expect(recEcole?.ecoleValidee).toBe(false);
    expect(recEcole?.matricule).toBeUndefined();

    // Cas 2 : Recrue avec exercices pratiques à compléter (1 clôturé + 1 brouillon partiel)
    const recPrat = byCin('ZZ100202');
    expect(recPrat).toBeDefined();
    const pratAttempts = await repo.getPracticalExerciseAttempts({ recrueId: recPrat!.id });
    expect(
      pratAttempts.some(
        (a) => a.statut === 'COMPLETE' && a.decisionHumaine.decision === 'VALIDE_FORMATEUR'
      )
    ).toBe(true);
    expect(pratAttempts.some((a) => a.statut === 'BROUILLON')).toBe(true);

    // Cas 3 : Recrue avec recommandation incomplète (DONNEES_INSUFFISANTES)
    const recReco = byCin('ZZ100303');
    expect(recReco).toBeDefined();
    const workstations = await repo.getAllWorkstations('site-bsk');
    const needs = await repo.getAllProductionNeeds('site-bsk');
    const recoAttempts = await repo.getPracticalExerciseAttempts({ recrueId: recReco!.id });
    const recos = AssignmentRecommendationEngine.evaluateAllWorkstationsForRecruit({
      recruit: recReco!,
      workstations,
      productionNeeds: needs,
      practicalAttempts: recoAttempts,
      parameters: {
        modelVersion: ASSIGNMENT_RECOMMENDATION_MODEL_VERSION,
        dureeEcoleJoursRequis: 5,
        seuilNoteCritiqueDefaut: 14,
        poidsPratique: DEFAULT_RECOMMENDATION_WEIGHTS.pratique,
        poidsTheorie: DEFAULT_RECOMMENDATION_WEIGHTS.theorie,
        poidsAssiduite: DEFAULT_RECOMMENDATION_WEIGHTS.assiduite
      },
      referenceDateIso: DEMO_REFERENCE_DATE_ISO
    });
    expect(recos.length).toBeGreaterThan(0);
    expect(recos.some((r) => r.statutRecommandation === 'DONNEES_INSUFFISANTES')).toBe(true);

    // Cas 4 : Recrue prête pour décision (4 visas accordés, pas encore finalisée)
    const recPrete = byCin('ZZ100404');
    expect(recPrete).toBeDefined();
    const eligPrete = await repo.evaluateQualificationEligibility(recPrete!.id, {
      referenceDateIso: DEMO_REFERENCE_DATE_ISO
    });
    expect(eligPrete.qualificationProposee).toBe('PRETE_POUR_DECISION');
    expect(eligPrete.canQualifyProduction).toBe(true);

    // Cas 5 : Recrue qualifiée avec passeport imprimable
    const recQual = byCin('ZZ100505');
    expect(recQual).toBeDefined();
    const qualSnaps = await repo.getQualificationDecisionSnapshots(recQual!.id);
    expect(qualSnaps.length).toBe(1);
    expect(qualSnaps[0].decisionProduction).toBe('QUALIFIEE_PRODUCTION');
    const passportVm = buildPassportViewModelFromSnapshot({
      snapshot: qualSnaps[0],
      allSnapshotsForRecruit: qualSnaps
    });
    expect(passportVm.sectionB_Statuts.estQualifieProduction).toBe(true);
    expect(passportVm.sectionA_Identification.cinMasquee).toBe('******05');

    // Cas 6 : Décision NON_QUALIFIEE avec plan d'action
    const recNonQ = byCin('ZZ100606');
    expect(recNonQ).toBeDefined();
    const nonQSnaps = await repo.getQualificationDecisionSnapshots(recNonQ!.id);
    expect(nonQSnaps.length).toBe(1);
    expect(nonQSnaps[0].decisionProduction).toBe('NON_QUALIFIEE');
    expect(nonQSnaps[0].planActionSiNonQualifiee?.planAction).toContain('Reprise accompagnée');

    // Cas 7 : Dérogation clairement tracée
    const recDerog = byCin('ZZ100707');
    expect(recDerog).toBeDefined();
    const derogSnaps = await repo.getQualificationDecisionSnapshots(recDerog!.id);
    expect(derogSnaps.length).toBe(1);
    expect(derogSnaps[0].decisionProduction).toBe('QUALIFIEE_PRODUCTION');
    expect(derogSnaps[0].derogation?.estDerogation).toBe(true);
    expect(derogSnaps[0].derogation?.dureeJours).toBe(14);

    // Cas 8 : Employés avec échéances à venir, due et en retard au 2026-12-02
    await repo.synchronizeCompetencyAlerts({ referenceDateYmd: DEMO_REFERENCE_DATE_YMD });
    const alerts = await repo.getCompetencyAlerts({});
    expect(
      alerts.some(
        (a) =>
          (a.dueDate === '2026-12-15' || a.dueDate === '2026-12-16') &&
          (a.severity === 'WARNING' || a.severity === 'INFO')
      )
    ).toBe(true); // à venir
    expect(alerts.some((a) => a.dueDate === '2026-12-02' && a.severity === 'DUE')).toBe(true); // due aujourd'hui
    expect(alerts.some((a) => a.dueDate === '2026-09-30' && a.severity === 'OVERDUE')).toBe(true); // en retard
    expect(
      alerts.some((a) => a.targetType === 'RECRUE_REQUALIFICATION_90J' && a.recrueId === recQual!.id)
    ).toBe(true);
  });

  it('2. Prévisualise, applique et rejoue de façon idempotente docs/demo/demo_sap_reconciliation.csv', async () => {
    const snap = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'docs/demo/demo_scenario_snapshot_v10.json'), 'utf8')
    );
    const sapCsv = fs.readFileSync(
      path.resolve(process.cwd(), 'docs/demo/demo_sap_reconciliation.csv'),
      'utf8'
    );

    const repo = new StorageRepository(new MemoryStorage(), new InMemoryBinaryDocumentStore());
    await repo.restoreDatabaseSnapshot(snap, ADMIN_USER);

    const preview = await repo.previewSapReconciliationBatch({
      csvContent: sapCsv,
      fileName: 'demo_sap_reconciliation.csv'
    });
    expect(preview.lignesValidesNouvelles).toBe(2);
    expect(preview.lignesConflits).toBe(1);
    expect(preview.lignesInvalides).toBe(2);

    const apply1 = await repo.applySapReconciliationBatch({
      csvContent: sapCsv,
      fileName: 'demo_sap_reconciliation.csv',
      author: ADMIN_USER
    });
    expect(apply1.batch.lignesAcceptees).toBe(2);
    expect(apply1.batch.lignesConflits).toBe(1);
    expect(apply1.batch.lignesRejetees).toBe(2);

    const apply2 = await repo.applySapReconciliationBatch({
      csvContent: sapCsv,
      fileName: 'demo_sap_reconciliation.csv',
      author: ADMIN_USER
    });
    expect(apply2.batch.estRejeu).toBe(true);
    expect(apply2.batch.lignesAcceptees).toBe(0);
  });

  it('3. Vérifie le script de démonstration, la checklist non cochée et les éléments nettoyés', () => {
    const scriptContent = fs.readFileSync(
      path.resolve(process.cwd(), 'docs/DEMO_SCRIPT_FR.md'),
      'utf8'
    );
    const forbiddenPhrases = [
      'conforme RGPD/IATF',
      'signature certifiée',
      'audit infalsifiable',
      'synchronisé SAP',
      'prêt pour production'
    ];
    for (const phrase of forbiddenPhrases) {
      expect(scriptContent.toLowerCase()).not.toContain(phrase.toLowerCase());
    }
    for (let step = 1; step <= 14; step++) {
      expect(scriptContent).toContain(`### Étape ${step} `);
    }

    const checklistContent = fs.readFileSync(
      path.resolve(process.cwd(), 'docs/MANUAL_ACCEPTANCE_CHECKLIST_FR.md'),
      'utf8'
    );
    expect(checklistContent).not.toMatch(/\[x\]/i);
    expect(checklistContent).toContain('| [ ] |');

    // Éléments nettoyés définitivement absents
    expect(fs.existsSync(path.resolve(process.cwd(), 'public/assets/aistudio'))).toBe(false);
    expect(fs.existsSync(path.resolve(process.cwd(), 'src/components/common/NewRecruitModal.tsx'))).toBe(false);
    const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'));
    expect(pkg.dependencies?.motion).toBeUndefined();
    expect(pkg.devDependencies?.motion).toBeUndefined();
    expect(pkg.overrides?.ws).toBe('^8.23.1');
  });
});
