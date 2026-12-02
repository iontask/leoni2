/**
 * LEONI QualiTrack - Suite de Tests Automatisés Phase 6
 * Centre d'Alertes Internes avant Échéance (Nouvelles Recrues 90J & Employés en Poste)
 *
 * Couvre les 24 scénarios obligatoires de la Phase 6 :
 * - Sources d'échéances (recrues qualifiées, exclues, historiques/anomalies, employés poste & compétences)
 * - Jalons J-30/J-15/J-7, J0 (DUE), retard (OVERDUE), NON_PLANIFIEE
 * - Fins de mois, années bissextiles, date de référence injectée (zéro décalage UTC)
 * - Idempotence de synchronisation, changement de date d'échéance, auto-résolution, hors périmètre
 * - Cycle de vie : acquittement (sans arrêter sévérité), réouverture, résolution manuelle motivée, annulation avec contrôle rôle
 * - Règles provisoires versionnées : désactivation, ajout/retrait de jalons sans reset des acquittements
 * - Filtres multi-critères, visibilité par rôle simulée, export CSV sans CIN ni formule dangereuse
 * - Zéro mutation des sources, zéro appel réseau, zéro e-mail
 * - Migration v8 -> v9 idempotente sans génération rétroactive massive, snapshots v9 (34 collections, CHK-V9-) & rétrocompatibilité v8
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { StorageRepository } from '../repositories/storageRepository';
import {
  PERSISTED_COLLECTIONS,
  STORAGE_MIGRATION_BACKUP_V8_KEY,
  STORAGE_SCHEMA_META_KEY,
  STORAGE_SCHEMA_VERSION,
  StorageLike,
  computeIntegrityChecksum,
  computeV8IntegrityChecksum
} from '../repositories/storageMigration';
import {
  addBusinessDays,
  buildAlertFunctionalKey,
  buildRecruitRequalificationAlertCandidates,
  computeAlertSeverity,
  computeAlertsKpis,
  createDefaultProvisionalAlertRules,
  exportAlertsToCsv,
  filterCompetencyAlerts
} from '../engine/competencyAlertsEngine';
import { LocalInAppNotificationService } from '../services/notificationDeliveryService';
import { ALERTS_DEMO_NOTICE } from '../types/alerts';
import { DatabaseSnapshot, Recruit, UserProfile } from '../types';
import { QualificationDecisionSnapshot } from '../types/qualification';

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

const ADMIN_USER: UserProfile = {
  id: 'u-admin-p6',
  matricule: 'ADM-P6-01',
  nom: 'BENALI',
  prenom: 'Khadija',
  role: 'ADMIN',
  siteId: 'site-bsk',
  email: 'admin.p6@demo.leoni.local'
};

const QUALITY_USER: UserProfile = {
  id: 'u-qual-p6',
  matricule: 'QLT-P6-01',
  nom: 'AMRANI',
  prenom: 'Nadia',
  role: 'QUALITE',
  siteId: 'site-bsk',
  email: 'qualite.p6@demo.leoni.local'
};

const LEARNING_USER: UserProfile = {
  id: 'u-lrn-p6',
  matricule: 'LRN-P6-01',
  nom: 'BERRADA',
  prenom: 'Salma',
  role: 'REFERENT_LEARNING',
  siteId: 'site-bsk',
  email: 'learning.p6@demo.leoni.local'
};

const SHIFT_LEADER_USER: UserProfile = {
  id: 'u-sl-p6',
  matricule: 'SL-P6-01',
  nom: 'CHRAIBI',
  prenom: 'Karim',
  role: 'SHIFT_LEADER',
  siteId: 'site-bsk',
  email: 'sl.p6@demo.leoni.local'
};

const TRAINER_TERRAIN_USER: UserProfile = {
  id: 'u-ft-p6',
  matricule: 'FT-P6-01',
  nom: 'EL IDRISSI',
  prenom: 'Hassan',
  role: 'FORMATEUR_TERRAIN',
  siteId: 'site-bsk',
  email: 'ft.p6@demo.leoni.local'
};

const SCHOOL_TRAINER_USER: UserProfile = {
  id: 'u-fe-p6',
  matricule: 'FE-P6-01',
  nom: 'TAZI',
  prenom: 'Amine',
  role: 'FORMATEUR_ECOLE',
  siteId: 'site-bsk',
  email: 'fe.p6@demo.leoni.local'
};

const RFM_USER: UserProfile = {
  id: 'u-rfm-p6',
  matricule: 'RFM-P6-01',
  nom: 'MANSOURI',
  prenom: 'Youssef',
  role: 'RESPONSABLE_PRODUCTION',
  siteId: 'site-bsk',
  email: 'rfm.p6@demo.leoni.local'
};

function makeCleanRecruit(overrides: Partial<Recruit> = {}): Recruit {
  return {
    id: overrides.id || 'rec-p6-01',
    cin: overrides.cin || 'BK998877',
    matricule: overrides.matricule || 'LEO-P6-001',
    nom: overrides.nom || 'ALAOUI',
    prenom: overrides.prenom || 'Sanaa',
    dateNaissance: '1999-04-12',
    telephone: '+212 6 11 22 33 44',
    siteId: overrides.siteId || 'site-bsk',
    dateEntree: '2026-01-05',
    statut: 'QUALIFIE_AUTONOME',
    parcoursStatut: 'PARCOURS_VALIDE',
    qualificationProductionStatut: 'QUALIFIEE_PRODUCTION',
    ecoleJoursValides: 5,
    ecoleValidee: true,
    joursSuiviCompletes: 28,
    carreMagiquePointsConformes: 16,
    testPratiqueValide: true,
    qualifiee: true,
    visaQualite: true,
    visaProduction: true,
    workstationId: 'ws-01',
    segmentAffectation: 'Faisceau Habitacle',
    dateQualification: '2026-03-01T10:00:00.000Z',
    ...overrides
  };
}

/**
 * Crée un StorageRepository propre contenant uniquement les données de test maîtrisées
 * afin de tester chaque scénario Phase 6 sans interférence des données démo.
 */
function createControlledRepo(seed?: {
  recruits?: Recruit[];
  qualificationDecisionSnapshots?: QualificationDecisionSnapshot[];
  employees?: unknown[];
  employeeCompetencyAssessments?: unknown[];
  employeePosteQualifications?: unknown[];
}): { storage: MemoryStorage; repo: StorageRepository } {
  const storage = new MemoryStorage();
  const byName = new Map(PERSISTED_COLLECTIONS.map((c) => [c.name, c]));
  storage.setItem(byName.get('recruits')!.v10Key, JSON.stringify(seed?.recruits ?? []));
  storage.setItem(
    byName.get('qualificationDecisionSnapshots')!.v10Key,
    JSON.stringify(seed?.qualificationDecisionSnapshots ?? [])
  );
  storage.setItem(byName.get('employees')!.v10Key, JSON.stringify(seed?.employees ?? []));
  storage.setItem(
    byName.get('employeeCompetencyAssessments')!.v10Key,
    JSON.stringify(seed?.employeeCompetencyAssessments ?? [])
  );
  storage.setItem(
    byName.get('employeePosteQualifications')!.v10Key,
    JSON.stringify(seed?.employeePosteQualifications ?? [])
  );
  const repo = new StorageRepository(storage);
  return { storage, repo };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Phase 6 — Centre d’Alertes Internes avant Échéance (Moteur Pur & Repository v9)', () => {
  it('1. Génère les alertes J+90 (J-30 / J-15 / J-7) pour une recrue qualifiée production avec date fiable', async () => {
    const recruit = makeCleanRecruit({
      id: 'rec-qual-reliable',
      dateQualification: '2026-03-01T09:00:00.000Z'
    });
    // 2026-03-01 + 90 jours = 2026-05-30
    const expectedDue = addBusinessDays('2026-03-01', 90);
    expect(expectedDue).toBe('2026-05-30');

    const { repo } = createControlledRepo({ recruits: [recruit] });

    // 40 jours avant l'échéance (2026-04-20) -> trop tôt pour J-30 (déclenché à 2026-04-30)
    const syncEarly = await repo.synchronizeCompetencyAlerts({
      referenceDateYmd: '2026-04-20',
      technicalTimestampIso: '2026-04-20T08:00:00.000Z'
    });
    expect(syncEarly.createdCount).toBe(0);

    // Exactement à J-30 (2026-04-30) -> seule l'alerte J-30 est créée (INFO)
    const sync30 = await repo.synchronizeCompetencyAlerts({
      referenceDateYmd: '2026-04-30',
      technicalTimestampIso: '2026-04-30T08:00:00.000Z'
    });
    expect(sync30.createdCount).toBe(1);
    const alerts30 = await repo.getCompetencyAlerts();
    expect(alerts30).toHaveLength(1);
    expect(alerts30[0].targetType).toBe('RECRUE_REQUALIFICATION_90J');
    expect(alerts30[0].dueDate).toBe('2026-05-30');
    expect(alerts30[0].offsetDays).toBe(30);
    expect(alerts30[0].severity).toBe('INFO');
    expect(alerts30[0].daysUntilDue).toBe(30);

    // Exactement à J-15 (2026-05-15) -> alerte J-15 créée + J-30 passe à WARNING
    const sync15 = await repo.synchronizeCompetencyAlerts({
      referenceDateYmd: '2026-05-15',
      technicalTimestampIso: '2026-05-15T08:00:00.000Z'
    });
    expect(sync15.createdCount).toBe(1);
    const alerts15 = await repo.getCompetencyAlerts();
    expect(alerts15).toHaveLength(2);
    expect(alerts15.every((a) => a.severity === 'WARNING')).toBe(true);

    // Exactement à J-7 (2026-05-23) -> alerte J-7 créée
    const sync7 = await repo.synchronizeCompetencyAlerts({
      referenceDateYmd: '2026-05-23',
      technicalTimestampIso: '2026-05-23T08:00:00.000Z'
    });
    expect(sync7.createdCount).toBe(1);
    const alerts7 = await repo.getCompetencyAlerts();
    expect(alerts7).toHaveLength(3);
    expect(alerts7.map((a) => a.offsetDays).sort((a, b) => b - a)).toEqual([30, 15, 7]);
  });

  it('2. Exclut les recrues en école, PARCOURS_VALIDE sans qualification production et recrues archivées', async () => {
    const schoolOnly = makeCleanRecruit({
      id: 'rec-school',
      statut: 'EN_ECOLE',
      parcoursStatut: 'EN_ECOLE',
      qualificationProductionStatut: 'NON_DEMANDEE',
      qualifiee: false,
      dateQualification: undefined
    });
    const pathwayOnly = makeCleanRecruit({
      id: 'rec-pathway-only',
      statut: 'EN_APPRENTISSAGE_POSTE',
      parcoursStatut: 'PARCOURS_VALIDE',
      qualificationProductionStatut: 'PRETE_POUR_DECISION',
      qualifiee: false,
      dateQualification: undefined
    });
    const archivedQualified = makeCleanRecruit({
      id: 'rec-archived',
      estArchive: true,
      motifArchivage: 'Départ volontaire',
      dateQualification: '2026-01-01T10:00:00.000Z'
    });

    const { repo } = createControlledRepo({
      recruits: [schoolOnly, pathwayOnly, archivedQualified]
    });

    const syncRes = await repo.synchronizeCompetencyAlerts({
      referenceDateYmd: '2026-06-01',
      technicalTimestampIso: '2026-06-01T08:00:00.000Z'
    });
    expect(syncRes.createdCount).toBe(0);
    expect(syncRes.anomaliesCount).toBe(0);
    expect(await repo.getCompetencyAlerts()).toHaveLength(0);
  });

  it('3. Ne fabrique JAMAIS de date J+90 pour une recrue sans date fiable ou qualification historique migrée : émet une anomalie', async () => {
    const missingDateRecruit = makeCleanRecruit({
      id: 'rec-no-date',
      dateQualification: undefined
    });
    const historicalNoDate = makeCleanRecruit({
      id: 'rec-hist-nodate',
      qualificationProductionStatut: 'QUALIFIEE_PRODUCTION',
      dateQualification: undefined,
      qualificationHistorique: {
        estQualificationHistorique: true,
        sourceStatutLegacy: 'QUALIFIE_AUTONOME',
        preuvesCompletesObservees: false,
        visasFormalisesManquants: true,
        dateMigration: '2026-02-01T00:00:00.000Z',
        avertissementFr: 'Qualification historique migrée sans visas Phase 3A',
        avertissementEn: 'Migrated historical qualification without Phase 3A visas',
        avertissementAr: 'تأهيل تاريخي مرحّل دون تأشيرات المرحلة 3A'
      }
    });

    const result = buildRecruitRequalificationAlertCandidates({
      recruits: [missingDateRecruit, historicalNoDate],
      workstations: [],
      qualificationSnapshots: [],
      requalifications90J: {},
      referenceDateYmd: '2026-06-01'
    });

    expect(result.candidates).toHaveLength(0);
    expect(result.anomalies).toHaveLength(2);
    expect(result.anomalies.some((a) => a.code === 'RECRUIT_MISSING_RELIABLE_QUALIFICATION_DATE')).toBe(true);
    expect(result.anomalies.some((a) => a.code === 'RECRUIT_HISTORICAL_QUALIFICATION_UNRELIABLE_DATE')).toBe(true);

    const { repo } = createControlledRepo({ recruits: [missingDateRecruit, historicalNoDate] });
    const syncRes = await repo.synchronizeCompetencyAlerts({ referenceDateYmd: '2026-06-01' });
    expect(syncRes.createdCount).toBe(0);
    expect(syncRes.anomaliesCount).toBe(2);
    expect(await repo.getCompetencyAlerts()).toHaveLength(0);
  });

  it('4. Génère les alertes employés en poste pour qualification poste et compétence évaluée (réutilisation Phase 5)', async () => {
    const { repo } = createControlledRepo();
    const emp = await repo.createEmployee(
      {
        matricule: 'EMP-P6-01',
        nom: 'BERRADA',
        prenom: 'Nadia',
        siteId: 'site-bsk',
        equipe: 'Matin A',
        segment: 'Faisceau Habitacle',
        postePrincipalId: 'ws-01',
        dateEntree: '2025-01-10'
      },
      ADMIN_USER
    );

    const ws = (await repo.getWorkstationById('ws-01'))!;
    const reqComps = ws.competencesRequisesEmployes || [];
    expect(reqComps.length).toBeGreaterThan(0);

    // Enregistrer les compétences requises évaluées au 2026-01-15 avec périodicité 3 mois -> échéance 2026-04-15
    for (const req of reqComps) {
      const asm = await repo.createEmployeeCompetencyAssessment(
        {
          employeeId: emp.id,
          competencyId: req.competencyId,
          workstationId: ws.id,
          niveau: 100,
          dateEvaluation: '2026-01-15',
          commentaire: 'Évaluation initiale Phase 6',
          periodiciteMois: 3
        },
        TRAINER_TERRAIN_USER
      );
      if (asm.coValidationQualiteRequise) {
        await repo.recordEmployeeAssessmentQualityCoValidation(
          asm.id,
          { decision: 'CO_VALIDEE', commentaire: 'Co-validation Qualité démo' },
          QUALITY_USER
        );
      }
    }

    // Accorder les visas poste et activer la qualification poste (périodicité 3 mois -> échéance 2026-04-15)
    await repo.recordEmployeeQualificationVisa(
      {
        employeeId: emp.id,
        workstationId: ws.id,
        typeVisa: 'VALIDATION_FORMATEUR',
        decision: 'ACCORDE',
        commentaire: 'Visa formateur'
      },
      TRAINER_TERRAIN_USER
    );
    await repo.recordEmployeeQualificationVisa(
      {
        employeeId: emp.id,
        workstationId: ws.id,
        typeVisa: 'CO_VALIDATION_QUALITE',
        decision: 'ACCORDE',
        commentaire: 'Visa qualité'
      },
      QUALITY_USER
    );
    await repo.recordEmployeeQualificationVisa(
      {
        employeeId: emp.id,
        workstationId: ws.id,
        typeVisa: 'VALIDATION_PRODUCTION',
        decision: 'ACCORDE',
        commentaire: 'Visa production'
      },
      RFM_USER
    );
    await repo.updateEmployeePosteQualificationDecision(
      {
        employeeId: emp.id,
        workstationId: ws.id,
        action: 'ACTIVER',
        motif: 'Activation poste test Phase 6',
        dateObtention: '2026-01-15',
        periodiciteReevaluationMois: 3,
        referenceDateYmd: '2026-01-15'
      },
      RFM_USER
    );

    // À 2026-03-20 (26 jours avant 2026-04-15) -> alertes J-30 créées pour poste + compétences
    await repo.synchronizeCompetencyAlerts({
      referenceDateYmd: '2026-03-20',
      technicalTimestampIso: '2026-03-20T09:00:00.000Z'
    });

    const alerts = await repo.getCompetencyAlerts();
    const posteAlerts = alerts.filter((a) => a.targetType === 'EMPLOYE_QUALIFICATION_POSTE');
    const compAlerts = alerts.filter((a) => a.targetType === 'EMPLOYE_COMPETENCE');
    expect(posteAlerts.length).toBeGreaterThanOrEqual(1);
    expect(compAlerts.length).toBeGreaterThanOrEqual(1);
    expect(posteAlerts[0].dueDate).toBe('2026-04-15');
    expect(compAlerts[0].dueDate).toBe('2026-04-15');
  });

  it('5. Calcule exactement les sévérités INFO, WARNING, DUE (J0) et OVERDUE (retard)', () => {
    expect(
      computeAlertSeverity({
        dueDateYmd: '2026-06-30',
        referenceDateYmd: '2026-06-05'
      })
    ).toEqual({ severity: 'INFO', daysUntilDue: 25 });

    expect(
      computeAlertSeverity({
        dueDateYmd: '2026-06-30',
        referenceDateYmd: '2026-06-15'
      })
    ).toEqual({ severity: 'WARNING', daysUntilDue: 15 });

    expect(
      computeAlertSeverity({
        dueDateYmd: '2026-06-30',
        referenceDateYmd: '2026-06-30'
      })
    ).toEqual({ severity: 'DUE', daysUntilDue: 0 });

    expect(
      computeAlertSeverity({
        dueDateYmd: '2026-06-30',
        referenceDateYmd: '2026-07-01',
        seuilRetardJours: 1
      })
    ).toEqual({ severity: 'OVERDUE', daysUntilDue: -1 });
  });

  it('6. Signale les échéances employé NON_PLANIFIEE en anomalie sans générer de fausse alerte', async () => {
    const { repo } = createControlledRepo({
      employees: [
        {
          id: 'emp-unplanned',
          matricule: 'EMP-UNPL-01',
          nom: 'CHERKAOUI',
          prenom: 'Samir',
          siteId: 'site-bsk',
          equipe: 'Matin A',
          segment: 'Faisceau Habitacle',
          postePrincipalId: 'ws-01',
          postesSecondairesIds: [],
          statut: 'ACTIF',
          dateEntree: '2025-01-01',
          sourceDonnee: 'MANUELLE',
          createdAt: '2025-01-01T00:00:00.000Z',
          updatedAt: '2025-01-01T00:00:00.000Z',
          version: 1
        }
      ],
      employeePosteQualifications: [
        {
          id: 'eq-unplanned',
          employeeId: 'emp-unplanned',
          workstationId: 'ws-01',
          workstationCode: 'POSTE-AS-01',
          workstationIntitule: 'Assemblage Planche',
          statut: 'ACTIVE',
          dateObtention: undefined,
          prochaineEvaluationDue: undefined,
          periodiciteEffectiveMois: 12,
          sourcePeriodicite: 'GLOBALE',
          visas: [],
          historiqueDecisions: [],
          updatedAt: '2025-01-01T00:00:00.000Z'
        }
      ]
    });

    const syncRes = await repo.synchronizeCompetencyAlerts({ referenceDateYmd: '2026-06-01' });
    expect(syncRes.createdCount).toBe(0);
    expect(syncRes.anomalies.some((a) => a.code === 'EMPLOYEE_QUALIFICATION_UNPLANNED')).toBe(true);
    expect(await repo.getCompetencyAlerts()).toHaveLength(0);
  });

  it('7. Gère proprement les fins de mois, années bissextiles et dates métier injectées sans décalage UTC', () => {
    // Année bissextile 2024 : 2024-02-29 - 30 jours = 2024-01-30 ; + 1 jour = 2024-03-01
    expect(addBusinessDays('2024-02-29', -30)).toBe('2024-01-30');
    expect(addBusinessDays('2024-02-29', 1)).toBe('2024-03-01');
    // Fin de mois janvier 2026 + 90 jours = 2026-05-01 (février = 28 jours)
    expect(addBusinessDays('2026-01-31', 90)).toBe('2026-05-01');
    // Année bissextile 2024 : 2024-01-31 + 90 jours = 2024-04-30 (février = 29 jours)
    expect(addBusinessDays('2024-01-31', 90)).toBe('2024-04-30');

    // Clé fonctionnelle déterministe
    const key1 = buildAlertFunctionalKey({
      targetType: 'RECRUE_REQUALIFICATION_90J',
      targetId: 'rec-1',
      dueDate: '2024-04-30',
      offsetDays: 30,
      cycleVersion: 'v1'
    });
    const key2 = buildAlertFunctionalKey({
      targetType: 'RECRUE_REQUALIFICATION_90J',
      targetId: 'rec-1',
      dueDate: '2024-04-30',
      offsetDays: 30,
      cycleVersion: 'v1'
    });
    expect(key1).toBe(key2);
  });

  it('8. Garantit une idempotence stricte sur 3 synchronisations répétées (zéro doublon) même après modification de libellé', async () => {
    const recruit = makeCleanRecruit({
      id: 'rec-idem',
      dateQualification: '2026-03-01T09:00:00.000Z'
    });
    const { repo } = createControlledRepo({ recruits: [recruit] });

    const r1 = await repo.synchronizeCompetencyAlerts({
      referenceDateYmd: '2026-05-25',
      technicalTimestampIso: '2026-05-25T08:00:00.000Z'
    });
    expect(r1.createdCount).toBe(3);

    const r2 = await repo.synchronizeCompetencyAlerts({
      referenceDateYmd: '2026-05-25',
      technicalTimestampIso: '2026-05-25T09:00:00.000Z'
    });
    expect(r2.createdCount).toBe(0);
    expect(r2.updatedCount).toBe(0);
    expect(r2.autoResolvedCount).toBe(0);
    expect(r2.autoCancelledCount).toBe(0);

    // Modification d'un champ non planifiant (ex: commentaire/téléphone) ne crée aucun doublon
    await repo.updateRecruit(
      recruit.id,
      { telephone: '+212 6 99 88 77 66' },
      ADMIN_USER,
      'Mise à jour coordonnées'
    );

    const r3 = await repo.synchronizeCompetencyAlerts({
      referenceDateYmd: '2026-05-25',
      technicalTimestampIso: '2026-05-25T10:00:00.000Z'
    });
    expect(r3.createdCount).toBe(0);
    expect(await repo.getCompetencyAlerts()).toHaveLength(3);
  });

  it('9. Annule les anciennes alertes (historique conservé) et crée les nouvelles quand une date d’échéance est modifiée', async () => {
    const { repo } = createControlledRepo();
    const emp = await repo.createEmployee(
      {
        matricule: 'EMP-DUE-CHG',
        nom: 'TAZI',
        prenom: 'Omar',
        siteId: 'site-bsk',
        equipe: 'Matin A',
        segment: 'Faisceau Habitacle',
        postePrincipalId: 'ws-01',
        dateEntree: '2025-01-01'
      },
      ADMIN_USER
    );
    const ws = (await repo.getWorkstationById('ws-01'))!;
    for (const req of ws.competencesRequisesEmployes || []) {
      const asm = await repo.createEmployeeCompetencyAssessment(
        {
          employeeId: emp.id,
          competencyId: req.competencyId,
          workstationId: ws.id,
          niveau: 100,
          dateEvaluation: '2026-01-10',
          commentaire: 'OK',
          periodiciteMois: 12
        },
        TRAINER_TERRAIN_USER
      );
      if (asm.coValidationQualiteRequise) {
        await repo.recordEmployeeAssessmentQualityCoValidation(
          asm.id,
          { decision: 'CO_VALIDEE', commentaire: 'OK' },
          QUALITY_USER
        );
      }
    }
    await repo.recordEmployeeQualificationVisa(
      { employeeId: emp.id, workstationId: ws.id, typeVisa: 'VALIDATION_FORMATEUR', decision: 'ACCORDE', commentaire: 'OK' },
      TRAINER_TERRAIN_USER
    );
    await repo.recordEmployeeQualificationVisa(
      { employeeId: emp.id, workstationId: ws.id, typeVisa: 'CO_VALIDATION_QUALITE', decision: 'ACCORDE', commentaire: 'OK' },
      QUALITY_USER
    );
    await repo.recordEmployeeQualificationVisa(
      { employeeId: emp.id, workstationId: ws.id, typeVisa: 'VALIDATION_PRODUCTION', decision: 'ACCORDE', commentaire: 'OK' },
      RFM_USER
    );
    await repo.updateEmployeePosteQualificationDecision(
      {
        employeeId: emp.id,
        workstationId: ws.id,
        action: 'ACTIVER',
        motif: 'Activation initiale 6 mois',
        dateObtention: '2026-01-10',
        periodiciteReevaluationMois: 6, // -> échéance 2026-07-10
        referenceDateYmd: '2026-01-10'
      },
      RFM_USER
    );

    // À 2026-06-15 -> alerte poste J-30 créée pour échéance 2026-07-10
    await repo.synchronizeCompetencyAlerts({ referenceDateYmd: '2026-06-15' });
    const before = (await repo.getCompetencyAlerts({ targetType: 'EMPLOYE_QUALIFICATION_POSTE' }));
    expect(before).toHaveLength(1);
    expect(before[0].dueDate).toBe('2026-07-10');

    // Changement de périodicité 6 mois -> 3 mois => échéance passe à 2026-04-10 (en retard au 2026-06-15)
    await repo.updateEmployeePosteQualificationDecision(
      {
        employeeId: emp.id,
        workstationId: ws.id,
        action: 'CONFIGURER_PERIODICITE',
        motif: 'Passage à 3 mois suite audit interne',
        periodiciteReevaluationMois: 3,
        referenceDateYmd: '2026-06-15'
      },
      QUALITY_USER
    );

    const after = await repo.getCompetencyAlerts({ targetType: 'EMPLOYE_QUALIFICATION_POSTE' });
    const oldAlert = after.find((a) => a.dueDate === '2026-07-10')!;
    expect(oldAlert).toBeDefined();
    expect(oldAlert.status).toBe('CANCELLED');
    expect(oldAlert.history.some((h) => h.eventType === 'CANCELLED_DUE_DATE_CHANGED')).toBe(true);

    const newAlerts = after.filter((a) => a.dueDate === '2026-04-10' && a.status === 'ACTIVE');
    expect(newAlerts.length).toBe(3); // J-30, J-15, J-7 tous dépassés au 2026-06-15
    expect(newAlerts.every((a) => a.severity === 'OVERDUE')).toBe(true);
  });

  it('10. Auto-résout les anciennes alertes (sans les supprimer) dès qu’une nouvelle évaluation ou requalification 90J valide est enregistrée', async () => {
    const recruit = makeCleanRecruit({
      id: 'rec-autoresolve',
      dateQualification: '2026-03-01T09:00:00.000Z'
    });
    const { repo } = createControlledRepo({ recruits: [recruit] });

    await repo.synchronizeCompetencyAlerts({ referenceDateYmd: '2026-05-25' });
    const openBefore = await repo.getCompetencyAlerts({ status: 'OPEN' });
    expect(openBefore).toHaveLength(3);

    // Enregistrement de la requalification 90J réalisée
    const req90 = await repo.getRequalification90J(recruit.id);
    await repo.saveRequalification90J(
      {
        ...req90,
        statut: 'VALIDE',
        decisionRequalification: 'MAINTIEN_AUTONOME',
        dateEvaluation: '2026-05-26T10:00:00.000Z',
        scoreRequalification: 1.0
      },
      QUALITY_USER
    );

    const allAfter = await repo.getCompetencyAlerts();
    expect(allAfter).toHaveLength(3); // Historique préservé, rien supprimé
    expect(allAfter.every((a) => a.status === 'RESOLVED')).toBe(true);
    expect(allAfter.every((a) => a.history.some((h) => h.eventType === 'RESOLVED_AUTO'))).toBe(true);
  });

  it('11. Annule automatiquement les alertes (hors périmètre) si un employé passe SORTI', async () => {
    const { repo } = createControlledRepo();
    const emp = await repo.createEmployee(
      {
        matricule: 'EMP-EXIT-01',
        nom: 'KARIMI',
        prenom: 'Meryem',
        siteId: 'site-bsk',
        equipe: 'Soir B',
        segment: 'Faisceau Moteur',
        postePrincipalId: 'ws-01',
        dateEntree: '2025-02-01'
      },
      ADMIN_USER
    );
    const comp = (await repo.getCompetencyDefinitions())[0];
    await repo.createEmployeeCompetencyAssessment(
      {
        employeeId: emp.id,
        competencyId: comp.id,
        niveau: 100,
        dateEvaluation: '2026-01-01',
        commentaire: 'Init',
        periodiciteMois: 3 // échéance 2026-04-01
      },
      TRAINER_TERRAIN_USER
    );

    await repo.synchronizeCompetencyAlerts({ referenceDateYmd: '2026-03-20' });
    expect((await repo.getCompetencyAlerts({ status: 'OPEN' })).length).toBeGreaterThanOrEqual(1);

    // Passage employé SORTI
    await repo.updateEmployeeAdminInfo(emp.id, { statut: 'SORTI' }, ADMIN_USER, 'Fin de contrat');
    const afterExit = await repo.getCompetencyAlerts();
    expect(afterExit.length).toBeGreaterThanOrEqual(1);
    expect(afterExit.every((a) => a.status === 'CANCELLED')).toBe(true);
    expect(afterExit.every((a) => a.history.some((h) => h.eventType === 'CANCELLED_OUT_OF_SCOPE'))).toBe(true);
  });

  it('12. L’acquittement laisse l’alerte visible en ACKNOWLEDGED, ne la résout pas et n’arrête PAS la montée de sévérité (WARNING -> DUE -> OVERDUE)', async () => {
    const recruit = makeCleanRecruit({
      id: 'rec-ack',
      dateQualification: '2026-03-01T09:00:00.000Z' // due 2026-05-30
    });
    const { repo } = createControlledRepo({ recruits: [recruit] });

    await repo.synchronizeCompetencyAlerts({ referenceDateYmd: '2026-05-20' }); // 10j -> WARNING
    const alerts = await repo.getCompetencyAlerts();
    const target = alerts.find((a) => a.offsetDays === 30)!;
    expect(target.severity).toBe('WARNING');

    const acked = await repo.acknowledgeCompetencyAlert(
      target.id,
      'Créneau planifié avec formateur terrain',
      SHIFT_LEADER_USER,
      { referenceDateYmd: '2026-05-20' }
    );
    expect(acked.status).toBe('ACKNOWLEDGED');
    expect(acked.acknowledgedByMatricule).toBe(SHIFT_LEADER_USER.matricule);

    // Toujours visible dans le filtre OPEN
    const openList = await repo.getCompetencyAlerts({ status: 'OPEN' });
    expect(openList.some((a) => a.id === target.id)).toBe(true);

    // Le jour J0 (2026-05-30) : sévérité escalade vers DUE même si ACKNOWLEDGED !
    await repo.synchronizeCompetencyAlerts({ referenceDateYmd: '2026-05-30' });
    const atDue = (await repo.getCompetencyAlerts()).find((a) => a.id === target.id)!;
    expect(atDue.status).toBe('ACKNOWLEDGED');
    expect(atDue.severity).toBe('DUE');

    // En retard (2026-06-02) : sévérité escalade vers OVERDUE même si ACKNOWLEDGED !
    await repo.synchronizeCompetencyAlerts({ referenceDateYmd: '2026-06-02' });
    const atOverdue = (await repo.getCompetencyAlerts()).find((a) => a.id === target.id)!;
    expect(atOverdue.status).toBe('ACKNOWLEDGED');
    expect(atOverdue.severity).toBe('OVERDUE');
    expect(atOverdue.history.some((h) => h.eventType === 'SEVERITY_CHANGED' && h.newSeverity === 'OVERDUE')).toBe(
      true
    );
  });

  it('13. Permet la réouverture d’un acquittement avec historique et bloque les rôles non autorisés', async () => {
    const recruit = makeCleanRecruit({
      id: 'rec-reopen',
      dateQualification: '2026-03-01T09:00:00.000Z'
    });
    const { repo } = createControlledRepo({ recruits: [recruit] });
    await repo.synchronizeCompetencyAlerts({ referenceDateYmd: '2026-05-10' });
    const alert = (await repo.getCompetencyAlerts())[0];

    await repo.acknowledgeCompetencyAlert(alert.id, 'Prise en charge initiale', SHIFT_LEADER_USER);

    // Un rôle non autorisé et non acquitteur initial (FORMATEUR_ECOLE) est rejeté
    await expect(
      repo.reopenCompetencyAlert(alert.id, 'Tentative non autorisée', SCHOOL_TRAINER_USER)
    ).rejects.toThrow(/non autorisée/i);

    const reopened = await repo.reopenCompetencyAlert(
      alert.id,
      'Report suite absence opérateur',
      QUALITY_USER
    );
    expect(reopened.status).toBe('ACTIVE');
    expect(reopened.acknowledgedAt).toBeUndefined();
    expect(reopened.history.some((h) => h.eventType === 'REOPENED')).toBe(true);
  });

  it('14. Exige un motif pour la résolution manuelle et ne modifie JAMAIS la qualification ou compétence source', async () => {
    const recruit = makeCleanRecruit({
      id: 'rec-manual-res',
      dateQualification: '2026-03-01T09:00:00.000Z'
    });
    const { repo } = createControlledRepo({ recruits: [recruit] });
    await repo.synchronizeCompetencyAlerts({ referenceDateYmd: '2026-05-10' });
    const alert = (await repo.getCompetencyAlerts())[0];

    const recruitBefore = JSON.stringify(await repo.getRecruitById(recruit.id));

    await expect(
      repo.resolveCompetencyAlert(alert.id, { motif: 'ok' }, QUALITY_USER)
    ).rejects.toThrow(/motif/i);

    const resolved = await repo.resolveCompetencyAlert(
      alert.id,
      { motif: 'Clôture administrative validée hors périmètre ligne', commentaire: 'Suivi reporté' },
      QUALITY_USER
    );
    expect(resolved.status).toBe('RESOLVED');
    expect(resolved.history.some((h) => h.eventType === 'RESOLVED_MANUAL')).toBe(true);

    // Aucune altération sur la recrue ni sur requalifications90J
    expect(JSON.stringify(await repo.getRecruitById(recruit.id))).toBe(recruitBefore);
  });

  it('15. Contrôle le rôle et le motif obligatoire lors de l’annulation manuelle d’une alerte', async () => {
    const recruit = makeCleanRecruit({
      id: 'rec-cancel',
      dateQualification: '2026-03-01T09:00:00.000Z'
    });
    const { repo } = createControlledRepo({ recruits: [recruit] });
    await repo.synchronizeCompetencyAlerts({ referenceDateYmd: '2026-05-10' });
    const alert = (await repo.getCompetencyAlerts())[0];

    // FORMATEUR_ECOLE ne peut pas annuler une alerte
    await expect(
      repo.cancelCompetencyAlert(alert.id, { motif: 'Motif administratif complet' }, SCHOOL_TRAINER_USER)
    ).rejects.toThrow(/non autorisée/i);

    // Motif trop court refusé
    await expect(
      repo.cancelCompetencyAlert(alert.id, { motif: 'non' }, LEARNING_USER)
    ).rejects.toThrow(/motif/i);

    const cancelled = await repo.cancelCompetencyAlert(
      alert.id,
      { motif: 'Erreur de planification confirmée par RH Learning' },
      LEARNING_USER
    );
    expect(cancelled.status).toBe('CANCELLED');
    expect(cancelled.cancelledByRole).toBe('REFERENT_LEARNING');
    expect(cancelled.history.some((h) => h.eventType === 'CANCELLED_MANUAL')).toBe(true);
  });

  it('16. La désactivation d’une règle incrémente sa version, annule les alertes ouvertes et préserve l’historique & ruleVersion', async () => {
    const recruit = makeCleanRecruit({
      id: 'rec-disable-rule',
      dateQualification: '2026-03-01T09:00:00.000Z'
    });
    const { repo } = createControlledRepo({ recruits: [recruit] });
    await repo.synchronizeCompetencyAlerts({ referenceDateYmd: '2026-05-25' });
    expect(await repo.getCompetencyAlerts({ status: 'OPEN' })).toHaveLength(3);

    const rulesBefore = await repo.getAlertRules();
    const reqRule = rulesBefore.find((r) => r.cible === 'RECRUE_REQUALIFICATION_90J')!;
    expect(reqRule.version).toBe(1);

    const updatedRule = await repo.updateAlertRule(
      reqRule.id,
      { active: false },
      LEARNING_USER,
      { referenceDateYmd: '2026-05-25' }
    );
    expect(updatedRule.active).toBe(false);
    expect(updatedRule.version).toBe(2);
    expect(updatedRule.statut).toBe('PROVISOIRE_A_VALIDER_LEONI');

    const alertsAfter = await repo.getCompetencyAlerts();
    expect(alertsAfter).toHaveLength(3);
    expect(alertsAfter.every((a) => a.status === 'CANCELLED')).toBe(true);
    expect(alertsAfter.every((a) => a.ruleVersion === 1)).toBe(true);
    expect(alertsAfter.every((a) => a.history.some((h) => h.eventType === 'CANCELLED_RULE_DISABLED'))).toBe(
      true
    );
  });

  it('17. Ajouter ou retirer un jalon sur une règle ne réinitialise PAS les acquittements des autres alertes conservées', async () => {
    const recruit = makeCleanRecruit({
      id: 'rec-offset-edit',
      dateQualification: '2026-03-01T09:00:00.000Z' // due 2026-05-30
    });
    const { repo } = createControlledRepo({ recruits: [recruit] });
    await repo.synchronizeCompetencyAlerts({ referenceDateYmd: '2026-05-25' }); // J-30, J-15, J-7

    const alertsBefore = await repo.getCompetencyAlerts();
    const alertJ15 = alertsBefore.find((a) => a.offsetDays === 15)!;
    await repo.acknowledgeCompetencyAlert(alertJ15.id, 'Suivi engagé sur J-15', SHIFT_LEADER_USER);

    const reqRule = (await repo.getAlertRules()).find((r) => r.cible === 'RECRUE_REQUALIFICATION_90J')!;
    // Retirer J-30 et ajouter J-3 -> [15, 7, 3]
    await repo.updateAlertRule(
      reqRule.id,
      { offsetsDays: [15, 7, 3] },
      ADMIN_USER,
      { referenceDateYmd: '2026-05-28' } // 2 jours avant échéance -> J-3 déclenché aussi
    );

    const after = await repo.getCompetencyAlerts();
    const j30 = after.find((a) => a.offsetDays === 30)!;
    const j15After = after.find((a) => a.id === alertJ15.id)!;
    const j3 = after.find((a) => a.offsetDays === 3)!;

    expect(j30.status).toBe('CANCELLED');
    expect(j30.history.some((h) => h.eventType === 'CANCELLED_OFFSET_REMOVED')).toBe(true);
    // Acquittement sur J-15 STRICTEMENT préservé !
    expect(j15After.status).toBe('ACKNOWLEDGED');
    expect(j15After.acknowledgedByMatricule).toBe(SHIFT_LEADER_USER.matricule);
    expect(j3).toBeDefined();
    expect(j3.status).toBe('ACTIVE');
  });

  it('18. Applique les filtres multi-critères, les KPI et la simulation de visibilité par rôle', async () => {
    const recBsk = makeCleanRecruit({
      id: 'rec-bsk-f',
      siteId: 'site-bsk',
      segmentAffectation: 'Faisceau Habitacle',
      dateQualification: '2026-03-01T09:00:00.000Z' // due 2026-05-30
    });
    const recBrc = makeCleanRecruit({
      id: 'rec-brc-f',
      cin: 'BR445566',
      matricule: 'LEO-BRC-99',
      nom: 'FASSI',
      prenom: 'Leila',
      siteId: 'site-brc',
      segmentAffectation: 'Faisceau Moteur',
      dateQualification: '2026-02-01T09:00:00.000Z' // due 2026-05-02 -> OVERDUE au 2026-05-25
    });

    const { repo } = createControlledRepo({ recruits: [recBsk, recBrc] });
    await repo.synchronizeCompetencyAlerts({ referenceDateYmd: '2026-05-25' });
    const all = await repo.getCompetencyAlerts();

    const onlyBrc = filterCompetencyAlerts(all, { siteId: 'site-brc' });
    expect(onlyBrc.every((a) => a.siteId === 'site-brc')).toBe(true);
    expect(onlyBrc.every((a) => a.severity === 'OVERDUE')).toBe(true);

    const onlyOverdue = filterCompetencyAlerts(all, { period: 'OVERDUE' });
    expect(onlyOverdue.length).toBe(onlyBrc.length);

    // Simulation de visibilité par rôle : FORMATEUR_ECOLE n'est pas destinataire de RULE-REQ-90J
    const forSchoolTrainer = filterCompetencyAlerts(all, {
      restrictToSimulatedRole: 'FORMATEUR_ECOLE'
    });
    expect(forSchoolTrainer).toHaveLength(0);

    // QUALITE est destinataire
    const forQuality = filterCompetencyAlerts(all, { restrictToSimulatedRole: 'QUALITE' });
    expect(forQuality.length).toBe(all.length);

    // ADMIN voit tout même en mode filtré
    const forAdmin = filterCompetencyAlerts(all, { restrictToSimulatedRole: 'ADMIN' });
    expect(forAdmin.length).toBe(all.length);

    const kpis = computeAlertsKpis(all, 2);
    expect(kpis.totalActive).toBe(all.length);
    expect(kpis.overdue).toBe(onlyBrc.length);
    expect(kpis.anomaliesCount).toBe(2);
  });

  it('19. Exporte les alertes en CSV sans CIN, téléphone ni date de naissance et protège contre l’injection de formules', async () => {
    const recruit = makeCleanRecruit({
      id: 'rec-csv',
      cin: 'SECRET_CIN_998877',
      telephone: '+212600112233',
      dateNaissance: '1995-11-23',
      nom: '=HYPERLINK("http://evil")',
      prenom: 'Test',
      dateQualification: '2026-03-01T09:00:00.000Z'
    });
    const { repo } = createControlledRepo({ recruits: [recruit] });
    await repo.synchronizeCompetencyAlerts({ referenceDateYmd: '2026-05-25' });
    const alerts = await repo.getCompetencyAlerts();

    const csv = exportAlertsToCsv(alerts);
    expect(csv).not.toContain('SECRET_CIN_998877');
    expect(csv).not.toContain('212600112233');
    expect(csv).not.toContain('1995-11-23');
    // Injection neutralisée par préfixe apostrophe
    expect(csv).toContain("'=HYPERLINK");
  });

  it('20. Ne modifie JAMAIS les qualifications, compétences, recrues ou dates d’échéance lors de la synchronisation', async () => {
    const storage = new MemoryStorage();
    const repo = new StorageRepository(storage);

    const recruitsBefore = JSON.stringify(await repo.getAllRecruits({ page: 1, pageSize: 1000 }));
    const employeesBefore = JSON.stringify(await repo.getAllEmployees({ page: 1, pageSize: 1000 }));
    const assessmentsBefore = JSON.stringify(await repo.getEmployeeCompetencyAssessments());
    const qualsBefore = JSON.stringify(await repo.getEmployeePosteQualifications());
    const snapshotsBefore = JSON.stringify(await repo.getQualificationDecisionSnapshots());

    await repo.synchronizeCompetencyAlerts({ referenceDateYmd: '2026-12-01', author: ADMIN_USER });

    expect(JSON.stringify(await repo.getAllRecruits({ page: 1, pageSize: 1000 }))).toBe(recruitsBefore);
    expect(JSON.stringify(await repo.getAllEmployees({ page: 1, pageSize: 1000 }))).toBe(employeesBefore);
    expect(JSON.stringify(await repo.getEmployeeCompetencyAssessments())).toBe(assessmentsBefore);
    expect(JSON.stringify(await repo.getEmployeePosteQualifications())).toBe(qualsBefore);
    expect(JSON.stringify(await repo.getQualificationDecisionSnapshots())).toBe(snapshotsBefore);
  });

  it('21. N’effectue AUCUN appel réseau ni aucun envoi d’e-mail (LocalInAppNotificationService uniquement)', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
      throw new Error('Aucun appel réseau ne doit être déclenché en Phase 6 !');
    });

    const recruit = makeCleanRecruit({
      id: 'rec-no-email',
      dateQualification: '2026-03-01T09:00:00.000Z'
    });
    const { repo } = createControlledRepo({ recruits: [recruit] });
    await repo.synchronizeCompetencyAlerts({ referenceDateYmd: '2026-05-25', author: ADMIN_USER });

    const service = new LocalInAppNotificationService();
    const alerts = await repo.getCompetencyAlerts();
    const delivery = service.deliverInAppNotifications(alerts, '2026-05-25T08:00:00.000Z');

    expect(service.mode).toBe('IN_APP_ONLY');
    expect(service.supportsEmailDelivery).toBe(false);
    expect(delivery.emailSent).toBe(false);
    expect(delivery.networkCallPerformed).toBe(false);
    expect(delivery.deliveredCount).toBe(alerts.length);
    expect(delivery.noticeFr).toBe(ALERTS_DEMO_NOTICE.fr);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('22. Migre v8 -> v9 de façon additive et idempotente avec sauvegarde v8, SANS génération rétroactive massive d’alertes', async () => {
    const storage = new MemoryStorage();
    const colRecruits = PERSISTED_COLLECTIONS.find((c) => c.name === 'recruits')!;
    const colEmployees = PERSISTED_COLLECTIONS.find((c) => c.name === 'employees')!;
    const colQSnaps = PERSISTED_COLLECTIONS.find((c) => c.name === 'qualificationDecisionSnapshots')!;

    const v8Recruit = makeCleanRecruit({
      id: 'rec-v8-mig',
      dateQualification: '2025-01-01T09:00:00.000Z' // très ancien -> ne doit PAS créer d'alertes à la migration !
    });
    const v8Emp = {
      id: 'emp-v8-mig',
      matricule: 'EMP-V8-01',
      nom: 'IDRISSI',
      prenom: 'Yassine',
      siteId: 'site-bsk',
      equipe: 'Matin A',
      segment: 'Faisceau Habitacle',
      postePrincipalId: 'ws-01',
      postesSecondairesIds: [],
      statut: 'ACTIF',
      dateEntree: '2025-01-01',
      sourceDonnee: 'MANUELLE',
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2025-01-01T00:00:00.000Z',
      version: 1
    };

    storage.setItem(colRecruits.v8Key!, JSON.stringify([v8Recruit]));
    storage.setItem(colEmployees.v8Key!, JSON.stringify([v8Emp]));
    storage.setItem(colQSnaps.v8Key!, JSON.stringify([]));
    storage.setItem(
      'leoni_qualitrack_schema_meta_v8',
      JSON.stringify({ schemaVersion: 8, collectionsCount: 32, lastMigratedAt: '2026-06-01T00:00:00.000Z' })
    );

    // 1er démarrage : migration v8 -> v10
    const repo1 = new StorageRepository(storage);
    expect(STORAGE_SCHEMA_VERSION).toBe(10);
    expect(PERSISTED_COLLECTIONS).toHaveLength(35);
    expect(repo1.getSchemaVersion()).toBe(10);
    expect(storage.getItem(STORAGE_MIGRATION_BACKUP_V8_KEY)).not.toBeNull();

    const meta = JSON.parse(storage.getItem(STORAGE_SCHEMA_META_KEY)!);
    expect(meta.schemaVersion).toBe(10);
    expect(meta.collectionsCount).toBe(35);

    // Données v8 préservées intactes
    expect((await repo1.getRecruitById('rec-v8-mig'))?.matricule).toBe('LEO-P6-001');
    expect((await repo1.getEmployeeById('emp-v8-mig'))?.matricule).toBe('EMP-V8-01');

    // Règles provisoires initialisées, MAIS 0 alerte rétroactive créée à la migration !
    expect(await repo1.getAlertRules()).toHaveLength(3);
    expect(await repo1.getCompetencyAlerts()).toHaveLength(0);

    // 2e démarrage strictement idempotent
    const rawRulesV10 = storage.getItem(PERSISTED_COLLECTIONS.find((c) => c.name === 'alertRules')!.v10Key);
    const repo2 = new StorageRepository(storage);
    expect(storage.getItem(PERSISTED_COLLECTIONS.find((c) => c.name === 'alertRules')!.v10Key)).toBe(rawRulesV10);
    expect(repo2.getStorageWarnings()).toHaveLength(0);
  });

  it('23. Exporte et restaure un snapshot v9 (34 collections, CHK-V9-) et reste rétrocompatible avec un snapshot v8 sans alertes', async () => {
    const recruit = makeCleanRecruit({
      id: 'rec-snap-v9',
      dateQualification: '2026-03-01T09:00:00.000Z'
    });
    const { repo: repo1 } = createControlledRepo({ recruits: [recruit] });
    await repo1.synchronizeCompetencyAlerts({ referenceDateYmd: '2026-05-25' });
    const alert = (await repo1.getCompetencyAlerts())[0];
    await repo1.acknowledgeCompetencyAlert(alert.id, 'Acquittement avant snapshot', SHIFT_LEADER_USER);

    const snapV9 = await repo1.createDatabaseSnapshot(ADMIN_USER);
    expect(snapV9.schemaVersion).toBe(10);
    expect(snapV9.version).toBe('LEONI-DB-v10.0');
    expect(snapV9.integrityChecksum).toMatch(/^CHK-V10-/);
    expect(snapV9.integrityChecksum).toBe(computeIntegrityChecksum(snapV9.payloadJson));
    expect(snapV9.counts.alertRules).toBe(3);
    expect(snapV9.counts.competencyAlerts).toBe(3);

    const repo2 = new StorageRepository(new MemoryStorage());
    const restoreV9 = await repo2.restoreDatabaseSnapshot(snapV9, ADMIN_USER);
    expect(restoreV9.success).toBe(true);
    expect(restoreV9.restoredCollections).toHaveLength(35);
    expect(restoreV9.missingCollections).toHaveLength(0);
    const restoredAlerts = await repo2.getCompetencyAlerts();
    expect(restoredAlerts).toHaveLength(3);
    expect(restoredAlerts.find((a) => a.id === alert.id)?.status).toBe('ACKNOWLEDGED');

    // Rétrocompatibilité snapshot v8 (32 collections, sans alertRules ni competencyAlerts)
    const v8PayloadObj: Record<string, unknown> = {};
    for (const col of PERSISTED_COLLECTIONS) {
      if (col.name === 'alertRules' || col.name === 'competencyAlerts') continue;
      v8PayloadObj[col.name] = col.kind === 'array' ? [] : {};
    }
    v8PayloadObj.recruits = [recruit];
    const v8PayloadJson = JSON.stringify(v8PayloadObj);
    const v8Checksum = computeV8IntegrityChecksum(v8PayloadJson);
    const snapV8: DatabaseSnapshot = {
      schemaVersion: 8,
      version: 'LEONI-DB-v8.0',
      timestamp: '2026-05-20T00:00:00.000Z',
      auteurNom: 'Admin V8',
      auteurMatricule: 'ADM-V8',
      checksumSha256: v8Checksum,
      integrityChecksum: v8Checksum,
      contientBinaires: false,
      counts: { recruits: 1, auditLogs: 0, parameters: 0, groups: 0, carreMagiqueSheets: 0 },
      payloadJson: v8PayloadJson
    };

    const repo3 = new StorageRepository(new MemoryStorage());
    const restoreV8 = await repo3.restoreDatabaseSnapshot(snapV8, ADMIN_USER);
    expect(restoreV8.success).toBe(true);
    expect(restoreV8.missingCollections).toEqual(expect.arrayContaining(['alertRules', 'competencyAlerts']));
    expect(restoreV8.warnings.some((w) => w.includes('Recalculer les alertes'))).toBe(true);
    expect(await repo3.getAlertRules()).toHaveLength(3);
    expect(await repo3.getCompetencyAlerts()).toHaveLength(0);

    // Recalcul propre après restauration d'un snapshot v8
    const syncAfterV8 = await repo3.synchronizeCompetencyAlerts({ referenceDateYmd: '2026-05-25' });
    expect(syncAfterV8.createdCount).toBe(3);
  });

  it('24. Vérifie que toutes les règles par défaut portent le statut PROVISOIRE_A_VALIDER_LEONI et offsets [30, 15, 7]', () => {
    const defaults = createDefaultProvisionalAlertRules('2026-05-01T00:00:00.000Z');
    expect(defaults).toHaveLength(3);
    expect(defaults.every((r) => r.statut === 'PROVISOIRE_A_VALIDER_LEONI')).toBe(true);
    expect(defaults.every((r) => r.offsetsDays.join(',') === '30,15,7')).toBe(true);
    expect(defaults.every((r) => r.seuilRetardJours === 1)).toBe(true);
  });
});
