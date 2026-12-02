/**
 * LEONI QualiTrack - Tests Phase 0 (Sécurité, Confidentialité, Migrations v1->v2, Snapshots & Honnêteté IA/OCR)
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import type { Request, Response } from 'express';
import { StorageRepository } from '../repositories/storageRepository';
import {
  PERSISTED_COLLECTIONS,
  STORAGE_MIGRATION_BACKUP_KEY,
  STORAGE_SCHEMA_META_KEY,
  STORAGE_SCHEMA_VERSION,
  StorageLike,
  computeLegacyV18Checksum
} from '../repositories/storageMigration';
import { OCRUnavailableError, scanBase64WithOCR } from '../services/ocrService';
import { handleAnalyzeGesture, handleOcrScanDocument } from '../../server';
import { DatabaseSnapshot, Recruit, UserProfile } from '../types';

class MemoryStorage implements StorageLike {
  public store = new Map<string, string>();
  public throwQuotaOnSet = false;

  getItem(key: string): string | null {
    return this.store.has(key) ? this.store.get(key)! : null;
  }

  setItem(key: string, value: string): void {
    if (this.throwQuotaOnSet) {
      const err = new Error('QuotaExceededError: storage quota exceeded');
      err.name = 'QuotaExceededError';
      throw err;
    }
    this.store.set(key, value);
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }
}

const ADMIN_USER: UserProfile = {
  id: 'usr-adm-test-01',
  matricule: 'ADM-TEST-01',
  nom: 'Benali',
  prenom: 'Khadija',
  email: 'khadija.benali@example.invalid',
  role: 'ADMINISTRATION',
  siteId: 'site-bsk'
};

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

describe('Phase 0 — Migrations localStorage v1 -> v2, Isolation & Quota', () => {
  it('1. migre v1 -> v2 de façon idempotente sans altérer les notes ni les décisions historiques et sauvegarde le brut v1', async () => {
    const storage = new MemoryStorage();
    const legacyRecruit: Recruit = {
      id: 'rec-legacy-1',
      cin: 'BK554433',
      matricule: 'LEO-26-5544',
      statutLiaisonSAP: 'RECONCILIE',
      nom: 'EL AMRANI',
      prenom: 'Sami',
      dateNaissance: '1999-04-12',
      telephone: '+212 6 11 22 33 44',
      siteId: 'site-bsk',
      dateEntree: '2026-01-10',
      statut: 'QUALIFIE_AUTONOME',
      ecoleJoursValides: 5,
      ecoleValidee: true,
      ecoleScoreTheorie: 15.5,
      ecoleScorePratique: 16,
      joursSuiviCompletes: 28,
      carreMagiquePointsConformes: 15,
      testPratiqueValide: true,
      qualifiee: true,
      dateQualification: '2026-02-20',
      visaQualite: true,
      visaProduction: true
    };
    const rawRecruitsV1 = JSON.stringify([legacyRecruit]);
    storage.setItem('leoni_qualitrack_recruits_v1', rawRecruitsV1);

    // 1ère exécution : migration v1 -> v2
    const repo1 = new StorageRepository(storage);
    expect(repo1.getSchemaVersion()).toBe(STORAGE_SCHEMA_VERSION);

    const recruits1 = (await repo1.getAllRecruits({ page: 1, pageSize: 100 })).data;
    expect(recruits1).toHaveLength(1);
    expect(recruits1[0].ecoleScoreTheorie).toBe(15.5);
    expect(recruits1[0].ecoleScorePratique).toBe(16);
    expect(recruits1[0].carreMagiquePointsConformes).toBe(15);
    expect(recruits1[0].qualifiee).toBe(true);
    expect(recruits1[0].statut).toBe('QUALIFIE_AUTONOME');

    // Sauvegarde brute v1 conservée
    const backupRaw = storage.getItem(STORAGE_MIGRATION_BACKUP_KEY);
    expect(backupRaw).not.toBeNull();
    const backupObj = JSON.parse(backupRaw!) as Record<string, string>;
    expect(backupObj['leoni_qualitrack_recruits_v1']).toBe(rawRecruitsV1);

    // Métadonnées schéma courant présentes
    const metaRaw = storage.getItem(STORAGE_SCHEMA_META_KEY);
    expect(metaRaw).not.toBeNull();
    const meta = JSON.parse(metaRaw!) as { schemaVersion: number; collectionsCount: number };
    expect(meta.schemaVersion).toBe(STORAGE_SCHEMA_VERSION);
    expect(meta.collectionsCount).toBe(PERSISTED_COLLECTIONS.length);

    const snapshotV5BeforeSecondRun = storage.getItem('leoni_qualitrack_recruits_v5');

    // 2ème exécution : strictement idempotente
    const repo2 = new StorageRepository(storage);
    const recruits2 = (await repo2.getAllRecruits({ page: 1, pageSize: 100 })).data;
    expect(recruits2).toEqual(recruits1);
    expect(storage.getItem('leoni_qualitrack_recruits_v5')).toBe(snapshotV5BeforeSecondRun);
    expect(repo2.getStorageWarnings()).toHaveLength(0);
  });

  it('2. isole une clé JSON corrompue sans réinitialiser silencieusement les autres collections et conserve la valeur brute', async () => {
    const storage = new MemoryStorage();
    const validRecruit: Recruit = {
      id: 'rec-keep-me',
      cin: 'CD778899',
      nom: 'MANSOURI',
      prenom: 'Hiba',
      dateNaissance: '2001-03-10',
      telephone: '+212 6 00 00 00 01',
      siteId: 'site-bsk',
      dateEntree: '2026-02-01',
      statut: 'EN_ECOLE',
      ecoleJoursValides: 2,
      ecoleValidee: false,
      joursSuiviCompletes: 0,
      carreMagiquePointsConformes: 0,
      testPratiqueValide: false,
      qualifiee: false,
      visaQualite: false,
      visaProduction: false
    };

    storage.setItem('leoni_qualitrack_recruits_v1', JSON.stringify([validRecruit]));
    storage.setItem('leoni_qualitrack_groups_v1', '{INVALID_JSON_CORRUPTED');

    const repo = new StorageRepository(storage);

    // La collection valide est bien préservée et migrée
    const recruits = (await repo.getAllRecruits({ page: 1, pageSize: 100 })).data;
    expect(recruits).toHaveLength(1);
    expect(recruits[0].id).toBe('rec-keep-me');

    // La clé corrompue n'a PAS été écrasée
    expect(storage.getItem('leoni_qualitrack_groups_v1')).toBe('{INVALID_JSON_CORRUPTED');
    expect(storage.getItem('leoni_qualitrack_groups_v5')).toBeNull();

    // Un avertissement explicite est remonté uniquement pour groups
    const warnings = repo.getStorageWarnings();
    expect(warnings.some((w) => w.code === 'MIGRATION_FAILED' && w.collection === 'groups')).toBe(true);
  });

  it('3. initialise proprement les clés absentes avec les données initiales appropriées', async () => {
    const storage = new MemoryStorage();
    const repo = new StorageRepository(storage);

    expect(repo.getStorageWarnings()).toHaveLength(0);
    expect((await repo.getAllRecruits({ page: 1, pageSize: 100 })).total).toBeGreaterThan(0);
    expect((await repo.getAllParameters()).length).toBeGreaterThan(0);
    expect((await repo.getAllWorkstations()).length).toBeGreaterThan(0);
    expect(await repo.getValidationRightsMatrix()).toBeDefined();
    expect(storage.getItem(STORAGE_SCHEMA_META_KEY)).not.toBeNull();

    // Les collections tableau initialisées par défaut sont persistées en v10 ; les dictionnaires paresseux démarrent propres en mémoire
    for (const col of PERSISTED_COLLECTIONS.filter((c) => c.kind === 'array')) {
      expect(storage.getItem(col.v10Key)).not.toBeNull();
    }
  });

  it('4. gère explicitement QuotaExceededError sans prétendre au succès et sans perdre l’état en mémoire', async () => {
    const storage = new MemoryStorage();
    const repo = new StorageRepository(storage);

    storage.throwQuotaOnSet = true;

    const created = await repo.createRecruit(
      {
        cin: 'EE112233',
        nom: 'TAZI',
        prenom: 'Nabil',
        dateNaissance: '2000-08-15',
        telephone: '+212 6 55 44 33 22',
        siteId: 'site-bsk',
        dateEntree: '2026-03-01',
        statut: 'EN_ECOLE',
        ecoleJoursValides: 0,
        ecoleValidee: false,
        joursSuiviCompletes: 0,
        carreMagiquePointsConformes: 0,
        testPratiqueValide: false,
        qualifiee: false,
        visaQualite: false,
        visaProduction: false
      },
      ADMIN_USER
    );

    // L'état en mémoire n'est pas perdu
    const inMemory = await repo.getRecruitById(created.id);
    expect(inMemory).not.toBeNull();
    expect(inMemory?.nom).toBe('TAZI');

    // L'échec d'écriture est explicitement signalé
    expect(repo.getLastWriteSucceeded()).toBe(false);
    const warnings = repo.getStorageWarnings();
    expect(warnings.some((w) => w.code === 'QUOTA_EXCEEDED')).toBe(true);
  });
});

describe('Phase 0 — Snapshots Complets (20 Collections) & Restauration Sécurisée', () => {
  it('5. exporte et restaure en aller-retour l’ensemble des 20 collections persistées (y compris les 5 précédemment omises)', async () => {
    const storage1 = new MemoryStorage();
    const repo1 = new StorageRepository(storage1);
    const firstRecruit = (await repo1.getAllRecruits({ page: 1, pageSize: 10 })).data[0];
    const firstContent = (await repo1.getTrainingContents())[0];
    const firstWorkstation = (await repo1.getAllWorkstations())[0];

    // Enrichir les 5 collections précédemment absentes des snapshots v1.8
    await repo1.markContentConsulted(firstContent.id, firstRecruit.id);

    const createdQuestion = await repo1.createQuestion(
      {
        theme: 'SECURITE_5S',
        type: 'QCM_UNIQUE',
        intituleFr: 'Question test snapshot Phase 0 ?',
        intituleAr: 'سؤال اختبار المرحلة 0؟',
        optionsFr: ['Oui', 'Non'],
        optionsAr: ['نعم', 'لا'],
        bonneReponseIndex: 0,
        points: 2
      },
      ADMIN_USER
    );

    const createdAttempt = await repo1.submitTestAttempt(
      {
        recrueId: firstRecruit.id,
        testId: 'test-theo-1',
        mode: 'TABLETTE',
        reponses: { [createdQuestion.id]: 0 },
        scoreTotalObtenu: 18,
        totalPointsPossibles: 20,
        noteSur20: 18,
        estReussi: true,
        evalueParMatricule: ADMIN_USER.matricule
      },
      ADMIN_USER
    );

    const createdRejection = await repo1.recordAssignmentRejection(
      firstRecruit.id,
      firstWorkstation.id,
      'Test snapshot rejet Phase 0',
      ADMIN_USER
    );

    const createdGesture = await repo1.saveGestureEvaluation(
      {
        recrueId: firstRecruit.id,
        workstationId: firstWorkstation.id,
        dateEvaluation: '2026-03-02T11:00:00.000Z',
        formateurMatricule: ADMIN_USER.matricule,
        formateurNom: 'Khadija Benali',
        modeleIAUtilise: 'evaluation-manuelle-formateur',
        suggestionIAValideeParFormateur: false,
        resultatFinal: 'VALIDE',
        noteSur20: 17,
        commentaireGlobalFormateur: 'Évaluation manuelle test',
        criteres: []
      },
      ADMIN_USER
    );

    const snapshot = await repo1.createDatabaseSnapshot(ADMIN_USER);
    expect(snapshot.schemaVersion).toBe(STORAGE_SCHEMA_VERSION);
    expect(snapshot.integrityChecksum).toMatch(/^CHK-V10-/);

    const parsedPayload = JSON.parse(snapshot.payloadJson) as Record<string, unknown>;
    for (const col of PERSISTED_COLLECTIONS) {
      expect(parsedPayload[col.name]).toBeDefined();
    }

    // Restauration dans une nouvelle instance propre
    const storage2 = new MemoryStorage();
    const repo2 = new StorageRepository(storage2);
    const result = await repo2.restoreDatabaseSnapshot(snapshot, ADMIN_USER);

    expect(result.success).toBe(true);
    expect(result.restoredCollections).toHaveLength(PERSISTED_COLLECTIONS.length);
    expect(result.missingCollections).toHaveLength(0);

    const restoredContents = await repo2.getTrainingContents();
    expect(
      restoredContents.find((c) => c.id === firstContent.id)?.consulteParRecrues?.includes(firstRecruit.id)
    ).toBe(true);
    expect((await repo2.getAllQuestions()).some((q) => q.id === createdQuestion.id)).toBe(true);
    expect((await repo2.getTestAttempts(firstRecruit.id)).some((a) => a.id === createdAttempt.id)).toBe(true);
    expect((await repo2.getRejectionsByRecruit(firstRecruit.id)).some((r) => r.id === createdRejection.id)).toBe(true);
    expect((await repo2.getGestureEvaluations(firstRecruit.id)).some((g) => g.id === createdGesture.id)).toBe(true);
  });

  it('6. restaure un ancien snapshot v1.8 partiel en signalant explicitement les collections manquantes', async () => {
    const storage = new MemoryStorage();
    const repo = new StorageRepository(storage);

    const recruits = (await repo.getAllRecruits({ page: 1, pageSize: 100 })).data;
    const auditLogs = await repo.getAllAuditLogs();
    const parameters = await repo.getAllParameters();
    const groups = await repo.getAllGroups();

    const legacyPayloadObj = {
      recruits,
      auditLogs,
      parameters,
      groups,
      documentRequirements: await repo.getDocumentRequirements('site-bsk'),
      attendanceRecords: [],
      schoolTests: await repo.getAllTests(),
      workstations: await repo.getAllWorkstations(),
      productionNeeds: await repo.getAllProductionNeeds(),
      carreMagiqueSheets: {},
      qualifDecisions: {},
      requalifications90J: {},
      validationRights: {},
      departures: [],
      surveys: []
    };
    const payloadJson = JSON.stringify(legacyPayloadObj);
    const legacySnapshot: DatabaseSnapshot = {
      schemaVersion: 1,
      version: 'LEONI-DB-v1.8',
      timestamp: '2026-01-01T00:00:00.000Z',
      auteurNom: `${ADMIN_USER.prenom} ${ADMIN_USER.nom}`,
      auteurMatricule: ADMIN_USER.matricule,
      checksumSha256: computeLegacyV18Checksum(payloadJson),
      counts: {
        recruits: recruits.length,
        auditLogs: auditLogs.length,
        parameters: parameters.length,
        groups: groups.length,
        carreMagiqueSheets: 0,
        qualifDecisions: 0,
        requalifications90J: 0,
        departures: 0,
        surveys: 0
      },
      payloadJson
    };

    const result = await repo.restoreDatabaseSnapshot(legacySnapshot, ADMIN_USER);
    expect(result.success).toBe(true);
    expect(result.missingCollections).toEqual(
      expect.arrayContaining(['trainingContents', 'questions', 'testAttempts', 'rejections', 'gestureReports'])
    );
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  it('7. rejette un snapshot altéré ou invalide avant toute modification de l’état existant', async () => {
    const storage = new MemoryStorage();
    const repo = new StorageRepository(storage);
    const initialCount = (await repo.getAllRecruits({ page: 1, pageSize: 100 })).total;

    const validSnap = await repo.createDatabaseSnapshot(ADMIN_USER);
    const tamperedSnap: DatabaseSnapshot = {
      ...validSnap,
      payloadJson: validSnap.payloadJson.replace('"recruits":[', '"recruits":[ ') // checksum mismatch
    };

    const res = await repo.restoreDatabaseSnapshot(tamperedSnap, ADMIN_USER);
    expect(res.success).toBe(false);
    expect((await repo.getAllRecruits({ page: 1, pageSize: 100 })).total).toBe(initialCount);
  });
});

describe('Phase 0 — Confidentialité AuditLog, OCR sans secret & IA honnête', () => {
  const originalOcrKey = process.env.OCR_SPACE_API_KEY;
  const originalGeminiKey = process.env.GEMINI_API_KEY;

  afterEach(() => {
    if (originalOcrKey === undefined) delete process.env.OCR_SPACE_API_KEY;
    else process.env.OCR_SPACE_API_KEY = originalOcrKey;

    if (originalGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalGeminiKey;

    vi.restoreAllMocks();
  });

  it('8. n’expose aucun CIN complet en clair dans les nouveaux messages AuditLog.details', async () => {
    const storage = new MemoryStorage();
    const repo = new StorageRepository(storage);
    const sensitiveCin = 'ZH987654';
    const beforeLogIds = new Set((await repo.getAllAuditLogs()).map((l) => l.id));

    const rec = await repo.createRecruit(
      {
        cin: sensitiveCin,
        nom: 'BOUKHARI',
        prenom: 'Rania',
        dateNaissance: '2001-05-10',
        telephone: '+212 6 99 88 77 66',
        siteId: 'site-bsk',
        dateEntree: '2026-03-01',
        statut: 'EN_ECOLE',
        ecoleJoursValides: 0,
        ecoleValidee: false,
        joursSuiviCompletes: 0,
        carreMagiquePointsConformes: 0,
        testPratiqueValide: false,
        qualifiee: false,
        visaQualite: false,
        visaProduction: false
      },
      ADMIN_USER
    );

    await repo.reconcileRecruitWithSAP(sensitiveCin, 'LEO-26-9876', ADMIN_USER);
    await repo.logSensitiveDataConsultation(rec.id, 'DOC_CNI', ADMIN_USER);
    await repo.recordDeparture(
      {
        recrueId: rec.id,
        cin: sensitiveCin,
        nom: rec.nom,
        prenom: rec.prenom,
        siteId: 'site-bsk',
        dateDepart: '2026-03-10',
        etapeDepart: 'ECOLE_FORMATION',
        motifDepart: 'Raisons personnelles et familiales',
        joursPassesDansEtape: 3,
        commentaire: 'Test audit'
      },
      ADMIN_USER
    );
    await repo.archiveRecruit(rec.id, 'Test archivage confidentialité', ADMIN_USER);
    await repo.restoreRecruit(rec.id, 'Test restauration confidentialité', ADMIN_USER);

    const logs = await repo.getAllAuditLogs();
    const newLogs = logs.filter((l) => !beforeLogIds.has(l.id));
    expect(newLogs.length).toBeGreaterThanOrEqual(6);

    for (const log of newLogs) {
      expect(log.details).not.toContain(sensitiveCin);
      expect(log.details).not.toContain('99 88 77 66');
    }
  });

  it('9. OCR sans clé renvoie "OCR non configuré" sans aucun appel externe vers api.ocr.space', async () => {
    delete process.env.OCR_SPACE_API_KEY;
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const mockReq = {
      body: {
        base64Image: 'data:image/png;base64,iVBORw0KGgo=',
        fileName: 'cni_test.png',
        language: 'fre',
        documentType: 'CNI'
      }
    } as unknown as Request;
    const mockRes = createMockExpressRes();

    await handleOcrScanDocument(mockReq, mockRes.res);

    expect(mockRes.getStatus()).toBe(503);
    expect(mockRes.getBody().configured).toBe(false);
    expect(mockRes.getBody().code).toBe('OCR_NOT_CONFIGURED');
    expect(mockRes.getBody().error).toBe('OCR non configuré');
    expect(fetchSpy).not.toHaveBeenCalled();

    // Vérifier aussi le client ocrService : aucun fallback vers api.ocr.space
    fetchSpy.mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      expect(url).toBe('/api/ocr/scan-document');
      expect(url).not.toContain('api.ocr.space');
      return new Response(
        JSON.stringify({ success: false, configured: false, code: 'OCR_NOT_CONFIGURED', error: 'OCR non configuré' }),
        { status: 503, headers: { 'Content-Type': 'application/json' } }
      );
    });

    await expect(scanBase64WithOCR('data:image/png;base64,AAAA', 'test.png')).rejects.toThrow(OCRUnavailableError);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('10. Analyse IA indisponible ne fabrique aucune note estimée et la saisie manuelle reste pleinement utilisable sans OCR', async () => {
    delete process.env.GEMINI_API_KEY;

    const mockReq = {
      body: {
        imageBase64: 'data:image/png;base64,iVBORw0KGgo=',
        exerciceType: 'ENCLIQUETAGE_CONNECTEUR'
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

    // Saisie manuelle toujours pleinement fonctionnelle sans OCR
    delete process.env.OCR_SPACE_API_KEY;
    const storage = new MemoryStorage();
    const repo = new StorageRepository(storage);
    const manualRecruit = await repo.createRecruit(
      {
        cin: 'MM445566',
        nom: 'SAISIE',
        prenom: 'Manuelle',
        dateNaissance: '2000-02-20',
        telephone: '+212 6 12 34 56 78',
        siteId: 'site-bsk',
        dateEntree: '2026-03-15',
        statut: 'EN_ECOLE',
        ecoleJoursValides: 0,
        ecoleValidee: false,
        joursSuiviCompletes: 0,
        carreMagiquePointsConformes: 0,
        testPratiqueValide: false,
        qualifiee: false,
        visaQualite: false,
        visaProduction: false
      },
      ADMIN_USER
    );
    expect(manualRecruit.id).toBeTruthy();
    expect((await repo.getRecruitById(manualRecruit.id))?.nom).toBe('SAISIE');
  });
});
