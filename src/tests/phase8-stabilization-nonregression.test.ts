/**
 * LEONI QualiTrack — Suite de Tests de Stabilisation & Non-Régression (Revue Finale)
 *
 * Couvre :
 * - Scénario A : Parcours bout en bout recrue -> école -> exercice pratique -> affectation -> Carré Magique -> visas -> qualification -> passeport -> passerelle employé -> alertes J+90 (zéro donnée fabriquée)
 * - Scénario B : Atomicité de restoreDatabaseSnapshot lors d'un rejet base64 (zéro corruption mémoire partielle)
 * - Scénario C : Pièces recrues binaires IndexedDB (non-écrasement, ID opaque, RBAC simulé avant lecture, zéro base64 en localStorage)
 * - Scénario D : Dégradations maîtrisées (IndexedDB indisponible, QuotaExceededError, JSON corrompu, faux PDF)
 * - Scénario E : Snapshot JSON v10 -> restauration sur navigateur sans binaires (BINAIRE_ABSENT_APRES_RESTAURATION, invariance passeport, 0 doublon alertes, idempotence SAP)
 * - Scénario F : Non-régression des correctifs UI/confidentialité (note explicite 0/20 préservée, masquage CIN dans MetricDrilldownModal & SchoolDecisionTab)
 * - Scénario G : Invariants schéma v10 (35 collections), override ws@8.23.1 et absence d'appel OCR direct navigateur
 */

import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { StorageRepository } from '../repositories/storageRepository';
import {
  PERSISTED_COLLECTIONS,
  STORAGE_SCHEMA_VERSION,
  StorageLike,
  computeIntegrityChecksum
} from '../repositories/storageMigration';
import {
  BinaryStorageUnavailableError,
  InMemoryBinaryDocumentStore
} from '../repositories/indexedDbBinaryStore';
import type { IBinaryDocumentStore } from '../repositories/types';
import type { Recruit, UserProfile, Workstation } from '../types';
import { maskCIN } from '../i18n/translations';
import { maskCinForSnapshot } from '../engine/qualificationEligibilityEngine';
import { validateUploadedFile } from '../services/documentValidationService';
import { buildPassportViewModelFromSnapshot } from '../engine/qualificationPassportEngine';
import { MetricDrilldownModal } from '../components/modules/metrics/MetricDrilldownModal';
import { SchoolDecisionTab } from '../components/modules/school/SchoolDecisionTab';

class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  public failQuotaOnKeys = new Set<string>();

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
    if (this.failQuotaOnKeys.has(key)) {
      const err = new Error('QuotaExceededError: storage full');
      err.name = 'QuotaExceededError';
      throw err;
    }
    this.map.set(key, String(value));
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  dumpAllValues(): string {
    return Array.from(this.map.values()).join('\n');
  }
}

class FailingBinaryStore implements IBinaryDocumentStore {
  async putDocument(): Promise<void> {
    throw new BinaryStorageUnavailableError('IndexedDB volontairement indisponible en test');
  }
  async getDocument(): Promise<{
    blob: Blob;
    mimeType: string;
    fileName: string;
    sizeBytes?: number;
    technicalFingerprint?: string;
    storedAt?: string;
  } | null> {
    throw new BinaryStorageUnavailableError('IndexedDB volontairement indisponible en test');
  }
  async deleteDocument(): Promise<void> {
    throw new BinaryStorageUnavailableError('IndexedDB volontairement indisponible en test');
  }
  async hasDocument(): Promise<boolean> {
    return false;
  }
}

const ADMIN_USER: UserProfile = {
  id: 'usr-p8-admin',
  matricule: 'L-ADM-801',
  nom: 'Alami',
  prenom: 'Samira',
  email: 'samira.alami@leoni.demo',
  role: 'ADMIN',
  siteId: 'site-bsk'
};

const TRAINER_USER: UserProfile = {
  id: 'usr-p8-trn',
  matricule: 'L-TRN-802',
  nom: 'Idrissi',
  prenom: 'Karim',
  email: 'karim.idrissi@leoni.demo',
  role: 'FORMATEUR_TERRAIN',
  siteId: 'site-bsk'
};

const SHIFT_LEADER_USER: UserProfile = {
  id: 'usr-p8-sl',
  matricule: 'L-SL-803',
  nom: 'Mansouri',
  prenom: 'Youssef',
  email: 'youssef.mansouri@leoni.demo',
  role: 'SHIFT_LEADER',
  siteId: 'site-bsk'
};

const RFM_USER: UserProfile = {
  id: 'usr-p8-rfm',
  matricule: 'L-RFM-804',
  nom: 'Bennani',
  prenom: 'Nadia',
  email: 'nadia.bennani@leoni.demo',
  role: 'RESPONSABLE_PRODUCTION',
  siteId: 'site-bsk'
};

const QUALITY_USER: UserProfile = {
  id: 'usr-p8-qlt',
  matricule: 'L-QLT-805',
  nom: 'Chraibi',
  prenom: 'Salma',
  email: 'salma.chraibi@leoni.demo',
  role: 'QUALITE',
  siteId: 'site-bsk'
};

const MINIMAL_VALID_PDF_BYTES = new TextEncoder().encode(
  '%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [] /Count 0 >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n'
);

describe('Phase 8 — Stabilisation, Non-Régression & Parcours Bout en Bout', () => {
  it('Scénario A : Parcours complet recrue -> qualification -> passeport figé -> employé -> alertes J+90 (sans fabrication)', async () => {
    const storage = new MemoryStorage();
    const binStore = new InMemoryBinaryDocumentStore();
    const repo = new StorageRepository(storage, binStore);

    const ws: Workstation = await repo.createWorkstation(
      {
        code: 'WS-E2E-01',
        intituleFr: 'Poste Enrubannage E2E',
        intituleAr: 'منصب اللف',
        familleMetier: 'ASSEMBLAGE',
        typologie: 'INITIAL',
        siteId: 'site-bsk',
        segment: 'Faisceau Habitacle',
        ligne: 'L-E2E',
        aptitudesRequisesFr: ['Dextérité'],
        aptitudesRequisesAr: ['مهارة'],
        formateurReferentMatricule: TRAINER_USER.matricule,
        formateurReferentNom: `${TRAINER_USER.prenom} ${TRAINER_USER.nom}`,
        prerequis: {
          assiduiteMinJours: 5,
          noteEcoleMin: 12,
          diplomeExige: false,
          testGesteReussiExige: true
        },
        exigencesPratiques: [
          {
            id: 'req-e2e-taping',
            exerciseFamily: 'TAPING',
            obligatoire: true,
            niveauMinimalRequis: 75,
            criticite: 'CRITIQUE',
            derogeable: false,
            exigeCoValidationQualite: false
          }
        ],
        exigencesPratiquesStatut: 'BROUILLON'
      },
      ADMIN_USER
    );

    // 1. Création dossier recrue (sans matricule SAP fabriqué)
    const recruit = await repo.createRecruit(
      {
        cin: 'BK884422',
        nom: 'TAZI',
        prenom: 'Meriem',
        dateNaissance: '2000-02-14',
        telephone: '+212612345678',
        siteId: 'site-bsk',
        dateEntree: '2026-06-01',
        statut: 'EN_ECOLE',
        ecoleJoursValides: 5,
        ecoleValidee: false,
        testPratiqueValide: false,
        joursSuiviCompletes: 0,
        carreMagiquePointsConformes: 0,
        qualifiee: false,
        visaQualite: false,
        visaProduction: false
      },
      ADMIN_USER
    );
    expect(recruit.matricule).toBeUndefined();

    // 2. Décision école explicite (Admis)
    await repo.finalizeSchoolDecision(recruit.id, 'ADMIS', 16, 15, ADMIN_USER, 'Admise école');

    // 3. Exercice pratique structuré (validation formateur ≠ qualification production)
    const defs = await repo.getPracticalExerciseDefinitions({ famille: 'TAPING' });
    const def = defs[0];
    const draft = await repo.createPracticalExerciseDraft(
      { recrueId: recruit.id, exerciseId: def.id, workstationId: ws.id },
      TRAINER_USER
    );
    await repo.savePracticalExerciseCriteria(
      draft.id,
      {
        evaluations: def.criteres.map((c) => ({
          criterionId: c.id,
          criterionCode: c.code,
          niveauEvaluation: 100 as const
        }))
      },
      TRAINER_USER
    );
    await repo.completePracticalExerciseAttempt(
      draft.id,
      { decision: 'VALIDE_FORMATEUR', commentaire: 'Geste conforme' },
      TRAINER_USER
    );
    const afterPractice = await repo.getRecruitById(recruit.id);
    expect(afterPractice?.qualifiee).toBe(false);

    // 4. Affectation au poste (instantané de recommandation immuable)
    await repo.assignRecruitToWorkstation(recruit.id, ws.id, ADMIN_USER, {
      estDerogation: false
    });
    const recSnaps = await repo.getAssignmentRecommendationSnapshots(recruit.id);
    expect(recSnaps.length).toBeGreaterThanOrEqual(1);

    // 5. Suivi 28j + Carré Magique complet (100 %) + AQL réel
    await repo.update(
      recruit.id,
      { joursSuiviCompletes: 28, tauxRespectAQL: 99 },
      TRAINER_USER,
      'Fin suivi 28j'
    );
    const sheet = await repo.getCarreMagiqueSheet(recruit.id);
    for (const c of sheet.criteres) {
      if (c.phase === 'PHASE_1' || c.phase === 'PHASE_2' || c.phase === 'PHASE_3') {
        c.niveauEvaluation = 100;
        c.statut = 'OK';
      }
    }
    await repo.saveCarreMagiqueSheet(sheet, TRAINER_USER);

    // 6. Les 4 visas de démonstration non authentifiés
    const decisionIso = '2026-07-01T10:00:00.000Z';
    await repo.recordRoleValidation(
      {
        recrueId: recruit.id,
        objetType: 'CARRE_MAGIQUE',
        objetId: sheet.id,
        typeValidation: 'VISA_FORMATEUR_CARRE_MAGIQUE',
        decision: 'ACCORDE',
        commentaire: 'OK Formateur',
        referenceDateIso: decisionIso
      },
      TRAINER_USER
    );
    await repo.recordRoleValidation(
      {
        recrueId: recruit.id,
        objetType: 'QUALIFICATION_DOSSIER',
        objetId: recruit.id,
        typeValidation: 'VISA_SHIFT_LEADER',
        decision: 'ACCORDE',
        commentaire: 'OK Shift Leader',
        referenceDateIso: decisionIso
      },
      SHIFT_LEADER_USER
    );
    await repo.recordRoleValidation(
      {
        recrueId: recruit.id,
        objetType: 'QUALIFICATION_DOSSIER',
        objetId: recruit.id,
        typeValidation: 'VISA_PRODUCTION_RFM',
        decision: 'ACCORDE',
        commentaire: 'OK RFM',
        referenceDateIso: decisionIso
      },
      RFM_USER
    );
    await repo.recordRoleValidation(
      {
        recrueId: recruit.id,
        objetType: 'QUALIFICATION_DOSSIER',
        objetId: recruit.id,
        typeValidation: 'VISA_QUALITE_FINAL',
        decision: 'ACCORDE',
        commentaire: 'OK Qualité',
        referenceDateIso: decisionIso
      },
      QUALITY_USER
    );

    // 7. Décision finale Qualification Production -> Snapshot immuable
    const snapshot = await repo.finalizeProductionQualificationDecision(
      {
        recrueId: recruit.id,
        decisionProduction: 'QUALIFIEE_PRODUCTION',
        commentaire: 'Validation production E2E',
        referenceDateIso: decisionIso
      },
      RFM_USER
    );
    expect(snapshot.decisionProduction).toBe('QUALIFIEE_PRODUCTION');
    expect(snapshot.operateurResume.cinMasquee).toBe('******22');
    expect(JSON.stringify(snapshot)).not.toContain('BK884422');

    // 8. Passeport produit exclusivement depuis l'instantané (invariant si recrue modifiée ensuite)
    const passportBefore = buildPassportViewModelFromSnapshot({
      snapshot,
      allSnapshotsForRecruit: [snapshot]
    });
    await repo.update(recruit.id, { tauxRespectAQL: 42 }, ADMIN_USER, 'Modification post-décision');
    const storedSnaps = await repo.getQualificationDecisionSnapshots(recruit.id);
    const passportAfter = buildPassportViewModelFromSnapshot({
      snapshot: storedSnaps[0],
      allSnapshotsForRecruit: storedSnaps
    });
    expect(passportAfter.sectionE_SuiviCarreMagique.scoreGlobalPourcent).toBe(
      passportBefore.sectionE_SuiviCarreMagique.scoreGlobalPourcent
    );
    expect(passportAfter.sectionE_SuiviCarreMagique.tauxAQLObserve).toBe(99);

    // 9. Passerelle contrôlée vers Employé en poste (identité minimale uniquement)
    const bridged = await repo.convertQualifiedRecruitToEmployee(
      {
        recruitId: recruit.id,
        matricule: 'EMP-E2E-8844',
        equipe: 'Équipe Matin A',
        dateDebutPoste: '2026-07-02',
        referenceDateYmd: '2026-07-02'
      },
      ADMIN_USER
    );
    expect(bridged.employee.matricule).toBe('EMP-E2E-8844');
    expect(bridged.employee.recrueOrigineId).toBe(recruit.id);
    expect('telephone' in bridged.employee).toBe(false);
    expect('dateNaissance' in bridged.employee).toBe(false);

    // 10. Alertes internes J+90 (2026-07-01 + 90j = 2026-09-29 -> alerte active à J-15 = 2026-09-14)
    const sync = await repo.synchronizeCompetencyAlerts({
      referenceDateYmd: '2026-09-14',
      author: ADMIN_USER
    });
    const recruitAlerts = await repo.getCompetencyAlerts({
      targetType: 'RECRUE_REQUALIFICATION_90J',
      siteId: 'site-bsk'
    });
    const myAlert = recruitAlerts.find((a) => a.recrueId === recruit.id);
    expect(sync.referenceDateYmd).toBe('2026-09-14');
    expect(myAlert).toBeDefined();
    expect(myAlert?.dueDate).toBe('2026-09-29');
  });

  it('Scénario B : restoreDatabaseSnapshot rejette atomiquement un snapshot contenant du base64 sans corrompre la mémoire', async () => {
    const storage = new MemoryStorage();
    const binStore = new InMemoryBinaryDocumentStore();
    const repo = new StorageRepository(storage, binStore);

    const beforeRecruits = (await repo.getAll({ page: 1, pageSize: 1000 })).data;
    const beforeAuditCount = (await repo.getAllAuditLogs()).length;

    const validSnapshot = await repo.createDatabaseSnapshot(ADMIN_USER);
    // Injecter une data URI base64 interdite dans un document recrue d'un snapshot v10 avec checksum valide
    const parsedPayload = JSON.parse(validSnapshot.payloadJson);
    parsedPayload.recruits = [
      {
        ...parsedPayload.recruits[0],
        id: 'rec-poisoned-only',
        documents: {
          CNI: {
            id: 'doc-b64',
            codeRequirement: 'CNI',
            nomFichier: 'cni.pdf',
            typeMime: 'application/pdf',
            tailleKo: 10,
            dateDepot: '2026-07-01T10:00:00.000Z',
            deposeParMatricule: ADMIN_USER.matricule,
            apercuUrl: 'data:application/pdf;base64,JVBERi0xLjQ='
          }
        }
      }
    ];
    const poisonedPayloadJson = JSON.stringify(parsedPayload);
    const poisonedChecksum = computeIntegrityChecksum(poisonedPayloadJson);
    const poisoned = {
      ...validSnapshot,
      payloadJson: poisonedPayloadJson,
      integrityChecksum: poisonedChecksum,
      checksumSha256: poisonedChecksum
    };

    const restoreResult = await repo.restoreDatabaseSnapshot(poisoned, ADMIN_USER);
    expect(restoreResult.success).toBe(false);
    expect(restoreResult.message).toContain('base64');

    // Vérifier qu'AUCUNE mutation partielle n'a eu lieu en mémoire
    const afterRecruits = (await repo.getAll({ page: 1, pageSize: 1000 })).data;
    expect(afterRecruits.length).toBe(beforeRecruits.length);
    expect(afterRecruits.some((r) => r.id === 'rec-poisoned-only')).toBe(false);
    expect((await repo.getAllAuditLogs()).length).toBeGreaterThanOrEqual(beforeAuditCount);
  });

  it('Scénario C : Pièces recrues stockées dans IndexedDB avec ID opaque, RBAC simulé avant lecture et zéro base64 en localStorage', async () => {
    const storage = new MemoryStorage();
    const binStore = new InMemoryBinaryDocumentStore();
    const repo = new StorageRepository(storage, binStore);

    const target = (await repo.getAll({ page: 1, pageSize: 5 })).data[0];
    const pdfBlob = new Blob([MINIMAL_VALID_PDF_BYTES], { type: 'application/pdf' });

    const { document } = await repo.attachBinaryDocumentToRecruit(
      target.id,
      {
        codeRequirement: 'ATTESTATION_TRAVAIL',
        file: pdfBlob,
        fileName: 'attestation_demo.pdf',
        mimeType: 'application/pdf'
      },
      ADMIN_USER
    );

    expect(document.binaryDocumentId).toBeDefined();
    expect(document.binaryDocumentId?.startsWith('bin-')).toBe(true);
    expect(document.binaryDocumentId).not.toContain(target.cin);
    expect(document.stockageBinaireStatut).toBe('DISPONIBLE_INDEXEDDB');
    expect(document.tailleOctets).toBe(MINIMAL_VALID_PDF_BYTES.byteLength);
    expect(storage.dumpAllValues()).not.toContain('data:application/pdf;base64');

    // Ouverture autorisée pour ADMIN (clé = codeRequirement)
    const opened = await repo.openRecruitDocumentBinary(
      target.id,
      'ATTESTATION_TRAVAIL',
      ADMIN_USER
    );
    expect(opened.blob).not.toBeNull();
    expect(opened.status).toBe('DISPONIBLE_INDEXEDDB');

    // Ouverture refusée pour un formateur terrain sur document RH sensible (CNI)
    await repo.attachBinaryDocumentToRecruit(
      target.id,
      {
        codeRequirement: 'CNI',
        file: pdfBlob,
        fileName: 'cni_demo.pdf',
        mimeType: 'application/pdf'
      },
      ADMIN_USER
    );
    await expect(
      repo.openRecruitDocumentBinary(target.id, 'CNI', TRAINER_USER)
    ).rejects.toThrow();
  });

  it('Scénario D : Dégradations maîtrisées (IndexedDB KO, QuotaExceededError, JSON corrompu, faux PDF)', async () => {
    // 1. IndexedDB indisponible -> erreur explicite sans repli base64
    const storage1 = new MemoryStorage();
    const repoFailBin = new StorageRepository(storage1, new FailingBinaryStore());
    const rec1 = (await repoFailBin.getAll({ page: 1, pageSize: 1 })).data[0];
    const pdfBlob = new Blob([MINIMAL_VALID_PDF_BYTES], { type: 'application/pdf' });
    await expect(
      repoFailBin.attachBinaryDocumentToRecruit(
        rec1.id,
        { codeRequirement: 'DIPLOME', file: pdfBlob, fileName: 'diplome.pdf' },
        ADMIN_USER
      )
    ).rejects.toThrow(BinaryStorageUnavailableError);
    expect(storage1.dumpAllValues()).not.toContain('data:application/pdf;base64');

    // 2. QuotaExceededError -> avertissement QUOTA_EXCEEDED sans crash
    const storage2 = new MemoryStorage();
    const repoQuota = new StorageRepository(storage2, new InMemoryBinaryDocumentStore());
    storage2.failQuotaOnKeys.add('leoni_qualitrack_audit_v10');
    const warnings: string[] = [];
    const unsub = repoQuota.subscribeStorageWarnings((w) => {
      warnings.push(...w.map((item) => item.code));
    });
    const rec2 = (await repoQuota.getAll({ page: 1, pageSize: 1 })).data[0];
    await repoQuota.update(rec2.id, { segmentPrevisionnel: 'Test Quota' }, ADMIN_USER, 'Test quota');
    unsub();
    expect(warnings).toContain('QUOTA_EXCEEDED');

    // 3. JSON corrompu sur une collection -> isolation sans perte des autres collections
    const storage3 = new MemoryStorage();
    // Bootstrap propre puis corruption d'une seule clé v10
    new StorageRepository(storage3, new InMemoryBinaryDocumentStore());
    storage3.setItem('leoni_qualitrack_surveys_v10', '{INVALID_JSON');
    const repoCorrupt = new StorageRepository(storage3, new InMemoryBinaryDocumentStore());
    const corruptWarnings = repoCorrupt.getStorageWarnings();
    expect(corruptWarnings.some((w) => w.code === 'INVALID_COLLECTION_JSON')).toBe(true);
    expect((await repoCorrupt.getAll({ page: 1, pageSize: 5 })).total).toBeGreaterThan(0);

    // 4. Faux PDF (octets texte) rejeté par magic bytes
    const fakePdf = new Blob([new TextEncoder().encode('NOT_A_REAL_PDF_FILE')], {
      type: 'application/pdf'
    });
    const validation = await validateUploadedFile(
      { file: fakePdf, fileName: 'fake.pdf', declaredMimeType: 'application/pdf' },
      { context: 'RECRUIT_DOCUMENT', maxSizeBytes: 5 * 1024 * 1024 }
    );
    expect(validation.valid).toBe(false);
  });

  it('Scénario E : Export JSON v10 -> restauration sans binaires (BINAIRE_ABSENT_APRES_RESTAURATION, 0 doublon alertes, idempotence SAP)', async () => {
    const storageA = new MemoryStorage();
    const binStoreA = new InMemoryBinaryDocumentStore();
    const repoA = new StorageRepository(storageA, binStoreA);

    const rec = (await repoA.getAll({ page: 1, pageSize: 5 })).data[0];
    const pdfBlob = new Blob([MINIMAL_VALID_PDF_BYTES], { type: 'application/pdf' });
    await repoA.attachBinaryDocumentToRecruit(
      rec.id,
      { codeRequirement: 'DIPLOME', file: pdfBlob, fileName: 'diplome_e2e.pdf' },
      ADMIN_USER
    );

    // Synchroniser les alertes une première fois
    await repoA.synchronizeCompetencyAlerts({ referenceDateYmd: '2026-10-15', author: ADMIN_USER });
    const alertsCountBefore = (await repoA.getCompetencyAlerts()).length;

    // Exporter snapshot v10
    const snap = await repoA.createDatabaseSnapshot(ADMIN_USER);
    expect(snap.schemaVersion).toBe(STORAGE_SCHEMA_VERSION);
    expect(snap.contientBinaires).toBe(false);
    expect(snap.integrityChecksum?.startsWith('CHK-V10-')).toBe(true);

    // Restaurer sur un navigateur vierge (IndexedDB vide)
    const storageB = new MemoryStorage();
    const binStoreB = new InMemoryBinaryDocumentStore();
    const repoB = new StorageRepository(storageB, binStoreB);
    const restoreRes = await repoB.restoreDatabaseSnapshot(snap, ADMIN_USER);
    expect(restoreRes.success).toBe(true);
    expect(restoreRes.restoredCollections.length).toBe(35);
    expect(restoreRes.missingBinaryDocumentsCount).toBeGreaterThanOrEqual(1);

    const restoredRec = await repoB.getRecruitById(rec.id);
    const restoredDoc = Object.values(restoredRec?.documents || {}).find(
      (d) => d.nomFichier === 'diplome_e2e.pdf'
    );
    expect(restoredDoc?.stockageBinaireStatut).toBe('BINAIRE_ABSENT_APRES_RESTAURATION');

    // Recalculer les alertes après restauration -> 0 doublon créé
    const resync = await repoB.synchronizeCompetencyAlerts({ referenceDateYmd: '2026-10-15' });
    expect(resync.createdCount).toBe(0);
    expect((await repoB.getCompetencyAlerts()).length).toBe(alertsCountBefore);

    // Rejeu idempotent SAP CSV après restauration
    const pendingRec = await repoB.createRecruit(
      {
        cin: 'EE775533',
        nom: 'KHALIL',
        prenom: 'Othmane',
        dateNaissance: '1999-09-10',
        telephone: '+212655443322',
        siteId: 'site-bsk',
        dateEntree: '2026-09-01',
        statut: 'EN_ECOLE',
        statutLiaisonSAP: 'NON_TRANSMIS',
        ecoleJoursValides: 0,
        ecoleValidee: false,
        testPratiqueValide: false,
        joursSuiviCompletes: 0,
        carreMagiquePointsConformes: 0,
        qualifiee: false,
        visaQualite: false,
        visaProduction: false
      },
      ADMIN_USER
    );
    const csvSap = `CIN;MATRICULE_SAP\nEE775533;SAP-889900\n`;
    const preview1 = await repoB.previewSapReconciliationBatch({
      csvContent: csvSap,
      fileName: 'sap_return.csv'
    });
    expect(preview1.lignesValidesNouvelles).toBe(1);
    const batch1 = await repoB.applySapReconciliationBatch({
      csvContent: csvSap,
      fileName: 'sap_return.csv',
      author: ADMIN_USER
    });
    expect(batch1.batch.lignesAcceptees).toBe(1);
    const batch2 = await repoB.applySapReconciliationBatch({
      csvContent: csvSap,
      fileName: 'sap_return.csv',
      author: ADMIN_USER
    });
    expect(batch2.batch.estRejeu).toBe(true);
    expect(batch2.batch.lignesAcceptees).toBe(0);
    expect((await repoB.getRecruitById(pendingRec.id))?.matricule).toBe('SAP-889900');
  });

  it('Scénario F : Non-régression confidentialité CIN et préservation stricte de la note 0/20', async () => {
    // 1. Masquage CIN par rôle
    expect(maskCIN('BK884422', 'FORMATEUR_TERRAIN')).toBe('BK••••22');
    expect(maskCIN('BK884422', 'SHIFT_LEADER')).toBe('BK••••22');
    expect(maskCIN('BK884422', 'ADMINISTRATION')).toBe('BK884422');
    expect(maskCinForSnapshot('BK884422')).toBe('******22');

    // 2. Préservation stricte de 0/20 lors d'une décision école (ne bascule jamais vers 15 ou 16)
    const storage = new MemoryStorage();
    const repo = new StorageRepository(storage, new InMemoryBinaryDocumentStore());
    const rec = (await repo.getAll({ page: 1, pageSize: 1 })).data[0];
    await repo.finalizeSchoolDecision(rec.id, 'NON_ADMIS', 0, 0, ADMIN_USER, 'Absence épreuve');
    const updated = await repo.getRecruitById(rec.id);
    expect(updated?.ecoleScoreTheorie).toBe(0);
    expect(updated?.ecoleScorePratique).toBe(0);

    // 3. Vérification SSR : aucun CIN complet affiché pour FORMATEUR_TERRAIN dans MetricDrilldownModal et SchoolDecisionTab
    const sampleRecruit: Recruit = {
      ...rec,
      cin: 'ZK918273',
      nom: 'BENCHEKROUN',
      prenom: 'Lina'
    };

    const drilldownHtml = renderToStaticMarkup(
      React.createElement(MetricDrilldownModal, {
        isOpen: true,
        onClose: () => {},
        target: {
          titre: 'Test',
          description: 'Test',
          recrues: [sampleRecruit]
        },
        onSelectRecruit: () => {},
        currentUserRole: 'FORMATEUR_TERRAIN',
        lang: 'fr'
      })
    );
    expect(drilldownHtml).not.toContain('ZK918273');
    expect(drilldownHtml).toContain('ZK••••73');

    const schoolDecisionHtml = renderToStaticMarkup(
      React.createElement(SchoolDecisionTab, {
        currentGroup: {
          id: 'grp-test',
          code: 'GRP-TEST',
          siteId: 'site-bsk',
          dateDebut: '2026-09-01',
          dateFinPrevue: '2026-09-05',
          dureeJoursEcole: 5,
          formateurId: TRAINER_USER.id,
          statut: 'EN_COURS'
        },
        recruits: [sampleRecruit],
        currentUser: TRAINER_USER,
        lang: 'fr',
        onFinalizeDecision: async () => {},
        onSelectRecruit: () => {}
      })
    );
    expect(schoolDecisionHtml).not.toContain('ZK918273');
    expect(schoolDecisionHtml).toContain('ZK••••73');
  });

  it('Scénario G : Invariants schéma v10 (35 collections), override ws@8.23.1 et zéro appel OCR direct navigateur', () => {
    expect(STORAGE_SCHEMA_VERSION).toBe(10);
    expect(PERSISTED_COLLECTIONS.length).toBe(35);

    const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'));
    expect(pkg.overrides?.ws).toBe('^8.23.1');

    // Aucun appel URL direct vers api.ocr.space dans le code client src/
    const ocrServiceCode = fs.readFileSync(
      path.resolve(process.cwd(), 'src/services/ocrService.ts'),
      'utf8'
    );
    expect(ocrServiceCode).not.toMatch(/https?:\/\/api\.ocr\.space/i);
    expect(ocrServiceCode).toContain('/api/ocr/');
  });
});
