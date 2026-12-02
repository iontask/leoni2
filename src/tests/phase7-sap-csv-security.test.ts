/**
 * LEONI QualiTrack — Suite de Tests Phase 7
 * Sécurité dépendance `ws`, parseur/exportateur CSV RFC 4180, protection injection de formules,
 * adaptateur SAP CSV local, idempotence, conflits de matricule, traçabilité des lots et schéma v10.
 */

import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  DatabaseSnapshot,
  Recruit,
  SAP_DEMO_ADAPTER_NOTICE,
  UserProfile
} from '../types';
import {
  parseCsvText,
  sanitizeCsvCellValue,
  detectCsvDelimiterDeterministic,
  computeDeterministicCsvFingerprint
} from '../utils/csvUtils';
import { sapConnector } from '../services/sapConnector';
import { exportAlertsToCsv } from '../engine/competencyAlertsEngine';
import { StorageRepository } from '../repositories/storageRepository';
import {
  PERSISTED_COLLECTIONS,
  STORAGE_MIGRATION_BACKUP_V9_KEY,
  STORAGE_SCHEMA_META_KEY,
  STORAGE_SCHEMA_VERSION,
  StorageLike,
  computeIntegrityChecksum,
  computeV9IntegrityChecksum
} from '../repositories/storageMigration';
import { SAPLiaisonModal } from '../components/common/SAPLiaisonModal';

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
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  clear(): void {
    this.map.clear();
  }
}

const ADMIN_USER: UserProfile = {
  id: 'usr-admin-p7',
  matricule: 'ADM-P7-001',
  nom: 'BENALI',
  prenom: 'Khadija',
  role: 'ADMIN',
  siteId: 'site-bsk',
  email: 'admin.p7@leoni.demo'
};

const TRAINER_USER: UserProfile = {
  id: 'usr-form-p7',
  matricule: 'FRM-P7-001',
  nom: 'AMRANI',
  prenom: 'Youssef',
  role: 'FORMATEUR_TERRAIN',
  siteId: 'site-bsk',
  email: 'trainer.p7@leoni.demo'
};

function makeRecruit(overrides: Partial<Recruit> = {}): Recruit {
  return {
    id: overrides.id || `rec-p7-${Math.random().toString(36).slice(2, 7)}`,
    cin: overrides.cin || 'BK654321',
    matricule: overrides.matricule,
    statutLiaisonSAP: overrides.statutLiaisonSAP || 'NON_TRANSMIS',
    nom: overrides.nom || 'EL ALAMI',
    prenom: overrides.prenom || 'Sara',
    dateNaissance: overrides.dateNaissance || '1999-04-12',
    telephone: overrides.telephone || '+212611223344',
    siteId: overrides.siteId || 'site-bsk',
    dateEntree: overrides.dateEntree || '2026-05-01',
    segmentPrevisionnel: overrides.segmentPrevisionnel || 'Faisceau Habitacle',
    statut: overrides.statut || 'EN_ECOLE',
    ecoleJoursValides: 5,
    ecoleValidee: true,
    joursSuiviCompletes: 0,
    carreMagiquePointsConformes: 0,
    testPratiqueValide: false,
    qualifiee: false,
    visaQualite: false,
    visaProduction: false,
    ...overrides
  };
}

function createSeededRepo(recruits: Recruit[]): { storage: MemoryStorage; repo: StorageRepository } {
  const storage = new MemoryStorage();
  const recruitsCol = PERSISTED_COLLECTIONS.find((c) => c.name === 'recruits')!;
  storage.setItem(recruitsCol.v10Key, JSON.stringify(recruits));
  const repo = new StorageRepository(storage);
  return { storage, repo };
}

describe('Phase 7 — Partie A : Sécurité dépendance transitive ws sans mise à niveau majeure', () => {
  it('1. Vérifie l’override ciblé ws >= 8.23.1 dans package.json et la version résolue installée', () => {
    const pkgRaw = readFileSync(resolve(process.cwd(), 'package.json'), 'utf8');
    const pkg = JSON.parse(pkgRaw) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
      overrides?: Record<string, string>;
    };

    expect(pkg.overrides?.ws).toBeDefined();
    expect(pkg.overrides?.ws).toMatch(/^\^?8\.23\./);

    // Aucune mise à niveau majeure incontrôlée des dépendances principales (versions d'origine conservées)
    expect(pkg.dependencies.react).toMatch(/^\^?19\./);
    expect(pkg.dependencies['@google/genai']).toMatch(/^\^?2\./);
    expect(pkg.dependencies.vite).toMatch(/^\^?8\./);
    expect(pkg.devDependencies.typescript).toMatch(/^\^?7\./);
    expect(pkg.devDependencies.vitest).toMatch(/^\^?5\./);

    // Vérifier la version effectivement installée dans node_modules/ws/package.json
    const wsPkgRaw = readFileSync(resolve(process.cwd(), 'node_modules/ws/package.json'), 'utf8');
    const wsPkg = JSON.parse(wsPkgRaw) as { version: string };
    const [major, minor, patch] = wsPkg.version.split('.').map(Number);
    expect(major).toBe(8);
    expect(minor > 22 || (minor === 22 && patch >= 3)).toBe(true);
  });
});

describe('Phase 7 — Partie C : Parseur CSV RFC 4180 robuste et déterministe', () => {
  it('2. Gère BOM UTF-8, CRLF et LF, virgules/points-virgules dans guillemets, "" échappés et sauts de ligne internes', () => {
    const csv =
      '\uFEFFCIN;Nom;Prenom;Remarques\r\n' +
      'BK654321; "EL ALAMI, Jr." ;"Sara ""S.""";"Ligne 1\nLigne 2; avec point-virgule, et virgule"\r\n' +
      '\r\n' +
      '  BL765432  ;BENJELLOUN;"  Espaces conservés  ";Simple\n';

    const res = parseCsvText(csv);
    expect(res.ok).toBe(true);
    expect(res.hasBom).toBe(true);
    expect(res.delimiter).toBe(';');
    expect(res.headers).toEqual(['CIN', 'Nom', 'Prenom', 'Remarques']);
    expect(res.dataRows).toHaveLength(2);

    expect(res.dataRows[0].cells).toEqual([
      'BK654321',
      'EL ALAMI, Jr.',
      'Sara "S."',
      'Ligne 1\nLigne 2; avec point-virgule, et virgule'
    ]);
    // Trim hors guillemets, espaces préservés dans guillemets
    expect(res.dataRows[1].cells).toEqual([
      'BL765432',
      'BENJELLOUN',
      '  Espaces conservés  ',
      'Simple'
    ]);
  });

  it('3. Détecte proprement les guillemets non fermés, colonnes manquantes/en trop, fichier vide, taille max et séparateur ambigu', () => {
    // Guillemet non fermé
    const unclosed = parseCsvText('CIN;Matricule\nBK654321;"LEO-26-0001');
    expect(unclosed.ok).toBe(false);
    expect(unclosed.errors.some((e) => e.code === 'UNCLOSED_QUOTE')).toBe(true);

    // Nombre de colonnes incohérent (en mode strict)
    const mismatch = parseCsvText(
      'CIN;Matricule;Statut\nBK654321;LEO-26-0001\nBL765432;LEO-26-0002;VALIDE;EXTRA',
      { strictColumnCount: true }
    );
    expect(mismatch.ok).toBe(false);
    expect(mismatch.errors.filter((e) => e.code === 'INCONSISTENT_COLUMN_COUNT')).toHaveLength(2);

    // Fichier vide
    const empty = parseCsvText('   \r\n  ');
    expect(empty.ok).toBe(false);
    expect(empty.errors[0].code).toBe('EMPTY_FILE');

    // Taille max dépassée
    const tooLarge = parseCsvText('CIN;Matricule\nBK654321;LEO-26-0001', { maxBytes: 10 });
    expect(tooLarge.ok).toBe(false);
    expect(tooLarge.errors[0].code).toBe('FILE_TOO_LARGE');

    // Séparateur ambigu (autant de ; que de ,)
    const amb = detectCsvDelimiterDeterministic('CIN;Matricule,Statut\nA;B,C');
    expect(amb.ambiguous).toBe(true);
    expect(amb.reason).toBeTruthy();
  });
});

describe('Phase 7 — Partie D : Export CSV sûr, aller-retour fidèle, injection de formules et confidentialité CIN', () => {
  it('4. Neutralise les injections de formules (=, +, -, @) sans altérer les CIN, matricules ni dates ISO', () => {
    expect(sanitizeCsvCellValue("=CMD|' /C calc'!A0", 'text')).toBe("'=CMD|' /C calc'!A0");
    expect(sanitizeCsvCellValue('+SUM(A1:A5)', 'text')).toBe("'+SUM(A1:A5)");
    expect(sanitizeCsvCellValue('-1+1', 'text')).toBe("'-1+1");
    expect(sanitizeCsvCellValue('@HYPERLINK("http://x")', 'text')).toBe(
      '\'@HYPERLINK("http://x")'
    );

    // Ne modifie pas les dates ISO, identifiants ni nombres purs
    expect(sanitizeCsvCellValue('2026-05-01', 'date_iso')).toBe('2026-05-01');
    expect(sanitizeCsvCellValue('LEO-26-8801', 'identifier')).toBe('LEO-26-8801');
    expect(sanitizeCsvCellValue('BK654321', 'identifier')).toBe('BK654321');
    expect(sanitizeCsvCellValue('-42.5', 'number')).toBe('-42.5');
  });

  it('5. Garantit un aller-retour CSV export -> réimport sans perte et masque le CIN selon le rôle', () => {
    const specialRecruit = makeRecruit({
      id: 'rec-roundtrip-1',
      cin: 'BK654321',
      nom: 'EL ALAMI; "Chef"',
      prenom: '=Sara, Test',
      dateNaissance: '1999-04-12',
      telephone: '+212611223344',
      dateEntree: '2026-05-01',
      segmentPrevisionnel: 'Faisceau, Habitacle\nLigne 2',
      documents: {
        DOC_CNI: {
          id: 'doc-cni-1',
          codeRequirement: 'DOC_CNI',
          nomFichier: 'cni.pdf',
          dateDepot: '2026-05-01T10:00:00.000Z',
          deposeParMatricule: 'ADM-P7-001',
          tailleKo: 12,
          tailleOctets: 12000,
          typeMime: 'application/pdf',
          apercuUrl: 'data:application/pdf;base64,JVBERi0xLjQK'
        }
      }
    });

    // 1. Export autorisé (ADMIN) : CIN complet, BOM UTF-8, zéro base64, formule neutralisée
    const adminCsv = sapConnector.exportRecruitsToCSV([specialRecruit], 'LEONI-BSK', {
      userRole: 'ADMIN',
      delimiter: ';',
      includeBom: true
    });
    expect(adminCsv.startsWith('\uFEFF')).toBe(true);
    expect(adminCsv).not.toContain('base64');
    expect(adminCsv).not.toContain('JVBERi0xLjQK');

    const reparsed = parseCsvText(adminCsv, { delimiter: ';' });
    expect(reparsed.ok).toBe(true);
    expect(reparsed.dataRows).toHaveLength(1);
    expect(reparsed.dataRows[0].cells[0]).toBe('BK654321');
    expect(reparsed.dataRows[0].cells[1]).toBe('EL ALAMI; "Chef"');
    expect(reparsed.dataRows[0].cells[2]).toBe("'=Sara, Test");
    expect(reparsed.dataRows[0].cells[3]).toBe('1999-04-12');
    expect(reparsed.dataRows[0].cells[4]).toBe("'+212611223344");
    expect(reparsed.dataRows[0].cells[6]).toBe('2026-05-01');
    expect(reparsed.dataRows[0].cells[7]).toBe('Faisceau, Habitacle\nLigne 2');

    // 2. Export rôle non autorisé (FORMATEUR_TERRAIN) : CIN automatiquement masqué
    const trainerCsv = sapConnector.exportRecruitsToCSV([specialRecruit], 'LEONI-BSK', {
      userRole: 'FORMATEUR_TERRAIN'
    });
    expect(trainerCsv).not.toContain('BK654321');
    expect(trainerCsv).toContain('******21');

    // 3. Vérifier également l'export CSV d'alertes via serializeCsv (protection formules)
    const alertCsv = exportAlertsToCsv([
      {
        id: 'al-1',
        functionalKey: 'EMPLOYE_COMPETENCE::emp-1::comp-1::2026-07-01::J-30::cv-1',
        ruleId: 'r-1',
        ruleCode: 'RULE-EMP-COMPETENCE',
        ruleVersion: 1,
        targetType: 'EMPLOYE_COMPETENCE',
        targetId: 'emp-1::comp-1',
        population: 'EMPLOYE',
        employeeId: 'emp-1',
        personDisplayName: '=INJECTED_NAME',
        personMatricule: 'EMP-001',
        siteId: 'site-bsk',
        cycleVersion: '1',
        sourceFingerprint: 'fp-1',
        dueDate: '2026-07-01',
        offsetDays: 30,
        scheduledNotificationDate: '2026-06-01',
        detectedAt: '2026-06-01T00:00:00.000Z',
        lastEvaluatedReferenceDateYmd: '2026-06-01',
        daysUntilDue: 30,
        severity: 'WARNING',
        status: 'ACTIVE',
        assignedRoles: ['REFERENT_LEARNING'],
        visibilityScope: 'SITE',
        mentionDemonstration: 'Alertes internes de démonstration uniquement. Aucun e-mail n’est envoyé.',
        updatedAt: '2026-06-01T00:00:00.000Z',
        history: []
      }
    ]);
    expect(alertCsv).toContain("'=INJECTED_NAME");
    expect(parseCsvText(alertCsv, { delimiter: ';' }).ok).toBe(true);
  });
});

describe('Phase 7 — Parties E & F : Réconciliation matricules, conflits, idempotence, rejeux et traçabilité', () => {
  it('6. Détecte doublon CIN, doublon matricule, CIN inconnu, matricule utilisé ailleurs, rejet source et divergences sans mutation à la prévisualisation', async () => {
    const r0 = makeRecruit({
      id: 'rec-0',
      cin: 'AA101010',
      nom: 'ALAMI',
      prenom: 'Sara',
      siteId: 'site-bsk',
      dateEntree: '2026-05-01'
    });
    const r1 = makeRecruit({ id: 'rec-1', cin: 'BK111111', nom: 'MANSOURI', prenom: 'Karim' });
    const r2 = makeRecruit({
      id: 'rec-2',
      cin: 'BL222222',
      nom: 'TAZI',
      prenom: 'Omar',
      matricule: 'LEO-26-5000',
      statutLiaisonSAP: 'RECONCILIE'
    });
    const r3 = makeRecruit({ id: 'rec-3', cin: 'BE333333', nom: 'IDRISSI', prenom: 'Nadia' });
    const r4 = makeRecruit({ id: 'rec-4', cin: 'CD444444', nom: 'BERRADA', prenom: 'Ali' });

    const { repo } = createSeededRepo([r0, r1, r2, r3, r4]);

    const csv = [
      'Numero_CIN;Matricule_SAP;Status;Nom;Site_Code;DateEntree_ISO;Commentaire',
      'AA101010;LEO-26-8800;VALIDE;AUTRE_NOM;LEONI-TNG;2026-06-15;Valide avec 3 divergences attendues',
      'BK111111;LEO-26-8801;VALIDE;MANSOURI;LEONI-BSK;2026-05-01;Doublon CIN occurrence 1',
      'BK111111;LEO-26-8802;VALIDE;MANSOURI;LEONI-BSK;2026-05-01;Doublon CIN occurrence 2',
      'ZZ999999;LEO-26-8803;VALIDE;INCONNU;LEONI-BSK;2026-05-01;CIN inconnu',
      'BE333333;LEO-26-5000;VALIDE;IDRISSI;LEONI-BSK;2026-05-01;Matricule deja utilise par r2',
      'CD444444;;REJETE;BERRADA;LEONI-BSK;2026-05-01;Rejet source dossier incomplet'
    ].join('\r\n');

    const preview = await repo.previewSapReconciliationBatch({
      csvContent: csv,
      fileName: 'retour_test.csv'
    });

    expect(preview.parseOk).toBe(true);
    expect(preview.totalLignes).toBe(6);
    // Prévisualisation = ZÉRO mutation
    expect((await repo.getRecruitById('rec-0'))?.matricule).toBeUndefined();
    expect(await repo.getSapCsvBatches()).toHaveLength(0);

    // Ligne 2 (AA101010): valide nouvelle mais avec 3 divergences (nom, site, dateEntree)
    const row0 = preview.rows[0];
    expect(row0.classification).toBe('VALIDE_NOUVEAU');
    expect(row0.divergences.map((d) => d.champ).sort()).toEqual(['dateEntree', 'nom', 'siteCode']);

    // Lignes 3 et 4 : doublon CIN — les DEUX occurrences sont bloquées (zéro choix arbitraire)
    expect(preview.rows[1].classification).toBe('INVALIDE');
    expect(preview.rows[1].erreurs.some((e) => e.code === 'DUPLICATE_CIN_IN_FILE')).toBe(true);
    expect(preview.rows[2].classification).toBe('INVALIDE');
    expect(preview.rows[2].erreurs.some((e) => e.code === 'DUPLICATE_CIN_IN_FILE')).toBe(true);

    // Ligne 5 : CIN inconnu
    expect(preview.rows[3].classification).toBe('INVALIDE');
    expect(preview.rows[3].erreurs.some((e) => e.code === 'UNKNOWN_CIN')).toBe(true);

    // Ligne 6 : matricule déjà utilisé par une autre recrue
    expect(preview.rows[4].classification).toBe('INVALIDE');
    expect(preview.rows[4].erreurs.some((e) => e.code === 'MATRICULE_ALREADY_USED')).toBe(true);

    // Ligne 7 : rejet source -> jamais de fabrication de matricule
    expect(preview.rows[5].classification).toBe('REJET_SOURCE');

    // Import partiel : seule la ligne valide non dupliquée (r0) est appliquée
    const applied = await repo.applySapReconciliationBatch({
      csvContent: csv,
      fileName: 'retour_test.csv',
      author: ADMIN_USER
    });

    expect(applied.appliedCount).toBe(1);
    expect(applied.rejectedCount).toBe(5);
    expect(applied.batch.statut).toBe('PARTIELLEMENT_TRAITE');
    expect((await repo.getRecruitById('rec-0'))?.matricule).toBe('LEO-26-8800');
    expect((await repo.getRecruitById('rec-1'))?.matricule).toBeUndefined();
    expect((await repo.getRecruitById('rec-3'))?.matricule).toBeUndefined();
    expect((await repo.getRecruitById('rec-4'))?.matricule).toBeUndefined();

    // Rapport d'erreurs CSV sans AUCUN CIN complet
    const errReport = sapConnector.generateErrorReportCSV(applied.batch);
    expect(errReport).not.toContain('AA101010');
    expect(errReport).not.toContain('BK111111');
    expect(errReport).not.toContain('ZZ999999');
    expect(errReport).not.toContain('BE333333');
    expect(errReport).not.toContain('CD444444');
    expect(errReport).toContain('******10');
    expect(errReport).toContain('******99');
  });

  it('7. Détecte un doublon de matricule dans le même fichier CSV et bloque les deux lignes conflictuelles', async () => {
    const r1 = makeRecruit({ id: 'rec-d1', cin: 'BK100001' });
    const r2 = makeRecruit({ id: 'rec-d2', cin: 'BL200002' });
    const { repo } = createSeededRepo([r1, r2]);

    const csv = [
      'CIN;Matricule;Statut',
      'BK100001;LEO-26-9901;VALIDE',
      'BL200002;LEO-26-9901;VALIDE'
    ].join('\n');

    const preview = await repo.previewSapReconciliationBatch({ csvContent: csv });
    expect(preview.rows[0].classification).toBe('INVALIDE');
    expect(preview.rows[0].erreurs.some((e) => e.code === 'DUPLICATE_MATRICULE_IN_FILE')).toBe(true);
    expect(preview.rows[1].classification).toBe('INVALIDE');
    expect(preview.rows[1].erreurs.some((e) => e.code === 'DUPLICATE_MATRICULE_IN_FILE')).toBe(true);
  });

  it('8. Ne jamais écraser silencieusement un matricule différent ; autorise le remplacement uniquement sur décision explicite motivée avec historique', async () => {
    const r1 = makeRecruit({
      id: 'rec-conf-1',
      cin: 'BK777777',
      matricule: 'LEO-26-1001',
      statutLiaisonSAP: 'RECONCILIE'
    });
    const { repo } = createSeededRepo([r1]);

    // 1. Appel direct reconcileRecruitWithSAP doit refuser d'écraser un matricule différent
    await expect(
      repo.reconcileRecruitWithSAP('BK777777', 'LEO-26-2002', ADMIN_USER)
    ).rejects.toThrow(/Conflit de matricule/);
    expect((await repo.getRecruitById('rec-conf-1'))?.matricule).toBe('LEO-26-1001');

    // 2. Appel batch SANS décision explicite motivée => conflit conservé, matricule intact
    const csv = 'CIN;Matricule;Statut\nBK777777;LEO-26-2002;VALIDE';
    const preview = await repo.previewSapReconciliationBatch({ csvContent: csv });
    expect(preview.lignesConflits).toBe(1);
    expect(preview.rows[0].classification).toBe('CONFLIT_MATRICULE');

    const applyWithoutDecision = await repo.applySapReconciliationBatch({
      csvContent: csv,
      fileName: 'conflit.csv',
      author: ADMIN_USER
    });
    expect(applyWithoutDecision.appliedCount).toBe(0);
    expect(applyWithoutDecision.skippedConflictsCount).toBe(1);
    expect((await repo.getRecruitById('rec-conf-1'))?.matricule).toBe('LEO-26-1001');

    // 3. Appel batch AVEC action REMPLACER_MATRICULE mais motif vide => refusé
    const applyEmptyMotif = await repo.applySapReconciliationBatch({
      csvContent: csv,
      fileName: 'conflit.csv',
      author: ADMIN_USER,
      conflictResolutions: {
        2: { action: 'REMPLACER_MATRICULE', motif: '   ' }
      }
    });
    expect(applyEmptyMotif.appliedCount).toBe(0);
    expect((await repo.getRecruitById('rec-conf-1'))?.matricule).toBe('LEO-26-1001');

    // 4. Appel batch AVEC décision explicite + motif => remplacé + ancien matricule conservé dans l'historique
    const applyResolved = await repo.applySapReconciliationBatch({
      csvContent: csv,
      fileName: 'conflit.csv',
      author: ADMIN_USER,
      conflictResolutions: {
        2: {
          action: 'REMPLACER_MATRICULE',
          motif: 'Correction matricule PA confirmée par la DRH'
        }
      }
    });
    expect(applyResolved.appliedCount).toBe(1);
    expect(applyResolved.resolvedConflictsCount).toBe(1);

    const updated = (await repo.getRecruitById('rec-conf-1'))!;
    expect(updated.matricule).toBe('LEO-26-2002');
    expect(updated.historiqueMatriculesSAP).toHaveLength(1);
    expect(updated.historiqueMatriculesSAP![0].ancienMatricule).toBe('LEO-26-1001');
    expect(updated.historiqueMatriculesSAP![0].nouveauMatricule).toBe('LEO-26-2002');
    expect(updated.historiqueMatriculesSAP![0].motif).toBe(
      'Correction matricule PA confirmée par la DRH'
    );
  });

  it('9. Rejeu exact du même lot CSV : détecté par empreinte, 100 % idempotent, zéro duplication d’événements d’audit ni de recrues', async () => {
    const r1 = makeRecruit({ id: 'rec-idemp-1', cin: 'BK555555' });
    const { repo } = createSeededRepo([r1]);

    const csv = 'CIN;Matricule;Statut\nBK555555;LEO-26-7777;VALIDE\nZZ000000;LEO-26-7778;VALIDE';

    // 1er import
    const first = await repo.applySapReconciliationBatch({
      csvContent: csv,
      fileName: 'lot_idemp.csv',
      author: ADMIN_USER
    });
    expect(first.appliedCount).toBe(1);
    expect(first.rejectedCount).toBe(1);
    expect(first.batch.estRejeu).toBe(false);

    const auditCountAfterFirst = (await repo.getAllAuditLogs()).length;
    const recruitCountAfterFirst = (await repo.getAllRecruits({ page: 1, pageSize: 100 })).total;

    // 2e import strictement identique (rejeu)
    const replayPreview = await repo.previewSapReconciliationBatch({
      csvContent: csv,
      fileName: 'lot_idemp.csv'
    });
    expect(replayPreview.estRejeu).toBe(true);
    expect(replayPreview.lotOriginalId).toBe(first.batch.id);
    expect(replayPreview.lignesInchangees).toBe(1);
    expect(replayPreview.lignesInvalides).toBe(1); // L'erreur précédente NE devient PAS un succès !

    const replay = await repo.applySapReconciliationBatch({
      csvContent: csv,
      fileName: 'lot_idemp.csv',
      author: ADMIN_USER
    });
    expect(replay.appliedCount).toBe(0);
    expect(replay.unchangedCount).toBe(1);
    expect(replay.rejectedCount).toBe(1);
    expect(replay.batch.estRejeu).toBe(true);
    expect(replay.batch.lotOriginalId).toBe(first.batch.id);
    expect(replay.batch.lotsLiesIds).toContain(first.batch.id);

    // Zéro duplication d'événements d'audit et zéro duplication de recrues
    expect((await repo.getAllAuditLogs()).length).toBe(auditCountAfterFirst);
    expect((await repo.getAllRecruits({ page: 1, pageSize: 100 })).total).toBe(recruitCountAfterFirst);

    // Zéro CIN complet stocké dans les lots ni dans les journaux d'audit
    const batchesJson = JSON.stringify(await repo.getSapCsvBatches());
    const auditsJson = JSON.stringify(await repo.getAllAuditLogs());
    expect(batchesJson).not.toContain('BK555555');
    expect(batchesJson).not.toContain('ZZ000000');
    expect(auditsJson).not.toContain('BK555555');
    expect(auditsJson).not.toContain('ZZ000000');
  });
});

describe('Phase 7 — Parties B & G : Positionnement SAP honnête, zéro appel réseau et rendu modal', () => {
  it('10. N’effectue aucun appel réseau (fetch) lors des opérations CSV et affiche la mention de démonstration exacte', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const r1 = makeRecruit({ id: 'rec-net-1', cin: 'BK321321' });
    const { repo } = createSeededRepo([r1]);

    const csvOut = sapConnector.exportRecruitsToCSV([r1], 'LEONI-BSK', { userRole: 'ADMIN' });
    await repo.recordSapExportBatch({
      recruitsCount: 1,
      siteCode: 'LEONI-BSK',
      fileName: 'export.csv',
      csvContent: csvOut,
      author: ADMIN_USER
    });

    const csvIn = 'CIN;Matricule;Statut\nBK321321;LEO-26-3210;VALIDE';
    await repo.previewSapReconciliationBatch({ csvContent: csvIn });
    const applied = await repo.applySapReconciliationBatch({
      csvContent: csvIn,
      author: ADMIN_USER
    });
    sapConnector.generateErrorReportCSV(applied.batch);

    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();

    // Vérification du rendu statique de SAPLiaisonModal (FR + AR RTL)
    const htmlFr = renderToStaticMarkup(
      React.createElement(SAPLiaisonModal, {
        isOpen: true,
        onClose: () => {},
        recruits: [r1],
        currentSite: {
          id: 'site-bsk',
          code: 'LEONI-BSK',
          nom: 'Bouskoura',
          ville: 'Casablanca',
          pays: 'Maroc',
          estPilote: true
        },
        currentUser: TRAINER_USER,
        lang: 'fr'
      })
    );
    expect(htmlFr).toContain('data-demo-target="modal-sap-liaison"');
    expect(htmlFr).toContain(SAP_DEMO_ADAPTER_NOTICE.fr);
    expect(htmlFr.toLowerCase()).not.toContain('synchronisation sap réussie');
    expect(htmlFr).toContain('FORMATEUR_TERRAIN');

    const htmlAr = renderToStaticMarkup(
      React.createElement(SAPLiaisonModal, {
        isOpen: true,
        onClose: () => {},
        recruits: [r1],
        currentSite: null,
        currentUser: ADMIN_USER,
        lang: 'ar'
      })
    );
    expect(htmlAr).toContain('dir="rtl"');
    expect(htmlAr).toContain(SAP_DEMO_ADAPTER_NOTICE.ar);
  });
});

describe('Phase 7 — Partie H : Migration schéma v9 -> v10 (35 collections) & Snapshots rétrocompatibles', () => {
  it('11. Migre v9 -> v10 de façon additive et idempotente avec backup v9 sans altérer les recrues ni leurs matricules', async () => {
    const storage = new MemoryStorage();
    const recCol = PERSISTED_COLLECTIONS.find((c) => c.name === 'recruits')!;
    const legacyRecruit = makeRecruit({
      id: 'rec-v9-mig',
      cin: 'BK909090',
      matricule: 'LEO-V9-001',
      statutLiaisonSAP: 'RECONCILIE'
    });
    storage.setItem(recCol.v9Key!, JSON.stringify([legacyRecruit]));
    storage.setItem(
      'leoni_qualitrack_schema_meta_v9',
      JSON.stringify({ schemaVersion: 9, collectionsCount: 34, lastMigratedAt: '2026-06-15T00:00:00.000Z' })
    );

    // 1er démarrage : v9 -> v10
    const repo1 = new StorageRepository(storage);
    expect(STORAGE_SCHEMA_VERSION).toBe(10);
    expect(PERSISTED_COLLECTIONS).toHaveLength(35);
    expect(repo1.getSchemaVersion()).toBe(10);
    expect(storage.getItem(STORAGE_MIGRATION_BACKUP_V9_KEY)).not.toBeNull();

    const meta = JSON.parse(storage.getItem(STORAGE_SCHEMA_META_KEY)!);
    expect(meta.schemaVersion).toBe(10);
    expect(meta.collectionsCount).toBe(35);

    // Recrue et matricule v9 strictement intacts ; sapCsvBatches initialisé vide
    const migrated = (await repo1.getRecruitById('rec-v9-mig'))!;
    expect(migrated.matricule).toBe('LEO-V9-001');
    expect(migrated.statutLiaisonSAP).toBe('RECONCILIE');
    expect(await repo1.getSapCsvBatches()).toHaveLength(0);

    // 2e démarrage strictement idempotent
    const rawV10Batches = storage.getItem(
      PERSISTED_COLLECTIONS.find((c) => c.name === 'sapCsvBatches')!.v10Key
    );
    const repo2 = new StorageRepository(storage);
    expect(
      storage.getItem(PERSISTED_COLLECTIONS.find((c) => c.name === 'sapCsvBatches')!.v10Key)
    ).toBe(rawV10Batches);
    expect(repo2.getStorageWarnings()).toHaveLength(0);
  });

  it('12. Exporte/restaure un snapshot v10 (35 collections, CHK-V10-) et reste rétrocompatible avec un snapshot v9 sans sapCsvBatches', async () => {
    const r1 = makeRecruit({ id: 'rec-snap-v10', cin: 'BK121212' });
    const { repo: repo1 } = createSeededRepo([r1]);

    await repo1.applySapReconciliationBatch({
      csvContent: 'CIN;Matricule;Statut\nBK121212;LEO-26-1212;VALIDE',
      fileName: 'snap_test.csv',
      author: ADMIN_USER
    });

    const snapV10 = await repo1.createDatabaseSnapshot(ADMIN_USER);
    expect(snapV10.schemaVersion).toBe(10);
    expect(snapV10.version).toBe('LEONI-DB-v10.0');
    expect(snapV10.integrityChecksum).toMatch(/^CHK-V10-/);
    expect(snapV10.integrityChecksum).toBe(computeIntegrityChecksum(snapV10.payloadJson));
    expect(snapV10.contientBinaires).toBe(false);
    expect(snapV10.counts.sapCsvBatches).toBe(1);

    // Restauration dans une base vierge
    const repo2 = new StorageRepository(new MemoryStorage());
    const restoreV10 = await repo2.restoreDatabaseSnapshot(snapV10, ADMIN_USER);
    expect(restoreV10.success).toBe(true);
    expect(restoreV10.restoredCollections).toHaveLength(35);
    expect(restoreV10.missingCollections).toHaveLength(0);
    expect(await repo2.getSapCsvBatches()).toHaveLength(1);
    expect((await repo2.getRecruitById('rec-snap-v10'))?.matricule).toBe('LEO-26-1212');

    // Rétrocompatibilité snapshot v9 (34 collections, sans sapCsvBatches)
    const v9PayloadObj: Record<string, unknown> = {};
    for (const col of PERSISTED_COLLECTIONS) {
      if (col.name === 'sapCsvBatches') continue;
      v9PayloadObj[col.name] = col.kind === 'array' ? [] : {};
    }
    v9PayloadObj.recruits = [
      makeRecruit({
        id: 'rec-from-v9',
        cin: 'BK343434',
        matricule: 'LEO-V9-3434',
        statutLiaisonSAP: 'RECONCILIE'
      })
    ];
    const v9PayloadJson = JSON.stringify(v9PayloadObj);
    const v9Checksum = computeV9IntegrityChecksum(v9PayloadJson);
    const snapV9: DatabaseSnapshot = {
      schemaVersion: 9,
      version: 'LEONI-DB-v9.0',
      timestamp: '2026-06-20T00:00:00.000Z',
      auteurNom: 'Admin V9',
      auteurMatricule: 'ADM-V9',
      checksumSha256: v9Checksum,
      integrityChecksum: v9Checksum,
      contientBinaires: false,
      counts: { recruits: 1, auditLogs: 0, parameters: 0, groups: 0, carreMagiqueSheets: 0 },
      payloadJson: v9PayloadJson
    };

    const repo3 = new StorageRepository(new MemoryStorage());
    const restoreV9 = await repo3.restoreDatabaseSnapshot(snapV9, ADMIN_USER);
    expect(restoreV9.success).toBe(true);
    expect(restoreV9.missingCollections).toEqual(['sapCsvBatches']);
    expect(restoreV9.warnings.some((w) => w.includes('sapCsvBatches'))).toBe(true);
    expect(await repo3.getSapCsvBatches()).toHaveLength(0);
    expect((await repo3.getRecruitById('rec-from-v9'))?.matricule).toBe('LEO-V9-3434');

    // Empreinte déterministe insensible au BOM et aux fins de ligne CRLF/LF
    expect(computeDeterministicCsvFingerprint('\uFEFFCIN;Matricule\r\nA;1\r\n')).toBe(
      computeDeterministicCsvFingerprint('CIN;Matricule\nA;1\n')
    );
  });
});
