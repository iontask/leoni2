/**
 * LEONI QualiTrack — Suite de Tests Unitaires & Intégration Phase 5
 * Module « Employés en poste », Matrice de compétences & Cycles de réévaluation (3 / 6 / 12 mois).
 *
 * Couvre les 24 scénarios exigés :
 * 1. Création d'un employé distinct d'une recrue (identité minimale uniquement)
 * 2. Matrice avec NON_EVALUE strictement distinct de 0 %
 * 3. Évaluation de compétence v1 puis v2 sans écrasement de v1
 * 4. Compétence expirée non considérée valide
 * 5. Qualification poste valide uniquement si compétences + visas + décision humaine (100 % seul ≠ ACTIVE)
 * 6. Qualification bloquée si compétence manquante
 * 7. Qualification bloquée si version de grille incompatible
 * 8. Qualification bloquée si co-validation Qualité requise et absente
 * 9. Changement de poste sans transfert automatique de qualification active
 * 10. Calcul d'échéance 3 mois, 6 mois, 12 mois
 * 11. Priorité périodicité individuelle > poste > globale
 * 12. Règle de fin de mois (2026-01-31 + 3 mois -> 2026-04-30, etc.)
 * 13. Année bissextile (2024-02-29 + 12 mois -> 2025-02-28 ; 2023-11-30 + 3 mois -> 2024-02-29)
 * 14. Injection de date de référence déterministe
 * 15. Transitions A_VENIR -> BIENTOT_DUE -> EN_RETARD -> EXPIREE
 * 16. Import CSV valide et invalide (colonnes sensibles ignorées, sans écrasement)
 * 17. Gestion doublons et rejeu idempotent CSV
 * 18. Passerelle contrôlée recrue qualifiée production -> employé (identité minimale + preuves structurées compatibles)
 * 19. Refus de passerelle si recrue non qualifiée production
 * 20. Refus de doublon lors d'une 2e création depuis la même recrue (et doublon matricule)
 * 21. Migration localStorage v7 -> v8 sans perte des recrues, passeports et métadonnées documents
 * 22. Export/import snapshot v8 et rétrocompatibilité snapshot v7
 * 23. Robustesse des filtres et agrégations sur base vide
 * 24. Absence de déclenchement d'alertes ou d'e-mails simulés en Phase 5 (données préparées Phase 6)
 */

import { describe, it, expect } from 'vitest';
import { StorageRepository } from '../repositories/storageRepository';
import {
  PERSISTED_COLLECTIONS,
  STORAGE_MIGRATION_BACKUP_V7_KEY,
  STORAGE_SCHEMA_META_KEY,
  STORAGE_SCHEMA_VERSION,
  computeIntegrityChecksum,
  computeV7IntegrityChecksum
} from '../repositories/storageMigration';
import {
  addCalendarMonths,
  buildPhase6DueDateCandidates,
  evaluateDueDateStatus,
  evaluateEmployeeWorkstationQualification,
  evaluateWorkstationCoverage,
  getAssessmentHistory,
  getLatestClosedAssessment,
  resolveEffectivePeriodicity
} from '../engine/employeeCompetencyEngine';
import {
  generateEmployeeCsvTemplate,
  previewEmployeeCsvImport
} from '../services/employeeCsvImportService';
import {
  DatabaseSnapshot,
  PracticalExerciseCriterionEvaluation,
  PracticalExerciseDefinition,
  Recruit,
  UserProfile
} from '../types';
import {
  EMPLOYEE_CSV_DEMO_NOTICE,
  Employee,
  EmployeeCompetencyAssessment
} from '../types/employees';
import { QualificationDecisionSnapshot } from '../types/qualification';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
}

const ADMIN_USER: UserProfile = {
  id: 'usr-admin-p5',
  nom: 'Alami',
  prenom: 'Samira',
  role: 'ADMIN',
  siteId: 'site-bsk',
  matricule: 'ADM-P5-01',
  email: 'samira.alami@demo.local'
};

const TRAINER_USER: UserProfile = {
  id: 'usr-form-p5',
  nom: 'Benali',
  prenom: 'Khadija',
  role: 'FORMATEUR_TERRAIN',
  siteId: 'site-bsk',
  matricule: 'FOR-P5-01',
  email: 'khadija.benali@demo.local'
};

const QUALITY_USER: UserProfile = {
  id: 'usr-qual-p5',
  nom: 'Fassi',
  prenom: 'Salma',
  role: 'QUALITE',
  siteId: 'site-bsk',
  matricule: 'QUA-P5-01',
  email: 'salma.fassi@demo.local'
};

const PROD_USER: UserProfile = {
  id: 'usr-prod-p5',
  nom: 'Tazi',
  prenom: 'Youssef',
  role: 'RESPONSABLE_PRODUCTION',
  siteId: 'site-bsk',
  matricule: 'PRD-P5-01',
  email: 'youssef.tazi@demo.local'
};

const RFM_USER: UserProfile = {
  id: 'usr-rfm-p5',
  nom: 'Chraibi',
  prenom: 'Karim',
  role: 'REFERENT_LEARNING',
  siteId: 'site-bsk',
  matricule: 'RFM-P5-01',
  email: 'karim.chraibi@demo.local'
};

const SHIFT_LEADER_USER: UserProfile = {
  id: 'usr-sl-p5',
  nom: 'El Amrani',
  prenom: 'Rachid',
  role: 'SHIFT_LEADER',
  siteId: 'site-bsk',
  matricule: 'SL-P5-01',
  email: 'rachid.elamrani@demo.local'
};

const REF_DATE = '2026-06-15';

function makeAll100Evaluations(def: PracticalExerciseDefinition): PracticalExerciseCriterionEvaluation[] {
  return def.criteres.map((c) => ({
    criterionId: c.id,
    criterionCode: c.code,
    niveauEvaluation: 100 as const,
    evaluatedAt: '2026-05-05T10:00:00.000Z',
    evaluatedBy: TRAINER_USER.matricule
  }));
}

async function createFullyQualifiedRecruitFixture(repo: StorageRepository) {
  const ws = await repo.createWorkstation(
    {
      code: 'WS-P5-BRIDGE',
      intituleFr: 'Poste Assemblage Initial Passerelle',
      intituleAr: 'منصب تجميع',
      familleMetier: 'ASSEMBLAGE',
      typologie: 'INITIAL',
      siteId: 'site-bsk',
      segment: 'Faisceau Habitacle',
      ligne: 'Ligne 1',
      aptitudesRequisesFr: ['Rigueur câblerie'],
      aptitudesRequisesAr: ['الدقة'],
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
          id: 'req-bridge-ins',
          exerciseFamily: 'TERMINAL_INSERTION',
          obligatoire: true,
          niveauMinimalRequis: 75,
          criticite: 'CRITIQUE',
          derogeable: false
        }
      ],
      exigencesPratiquesStatut: 'BROUILLON',
      competencesRequisesEmployes: [
        {
          competencyId: 'comp-insertion',
          competencyVersionRequise: '1.0',
          niveauMinimalRequis: 75,
          obligatoire: true,
          coValidationQualiteRequise: false
        }
      ],
      periodiciteReevaluationMois: 6
    },
    ADMIN_USER
  );

  const recruit = await repo.createRecruit(
    {
      cin: 'BK998877',
      matricule: 'LEO-26-7788',
      statutLiaisonSAP: 'RECONCILIE',
      nom: 'EL MANSOURI',
      prenom: 'Yassine',
      dateNaissance: '1999-04-12',
      telephone: '+212655443322',
      siteId: 'site-bsk',
      dateEntree: '2026-04-01',
      statut: 'EN_APPRENTISSAGE_POSTE',
      parcoursStatut: 'EN_APPRENTISSAGE_POSTE',
      qualificationProductionStatut: 'INCOMPLETE',
      ecoleJoursValides: 5,
      ecoleValidee: true,
      ecoleScoreTheorie: 18,
      ecoleScorePratique: 17,
      testPratiqueValide: true,
      testPratiqueScore: 17,
      workstationId: ws.id,
      typologiePoste: 'PLANCHE_ASSEMBLAGE',
      workstationNature: 'INITIAL',
      ligneAffectation: 'Ligne 1',
      segmentAffectation: 'Faisceau Habitacle',
      joursSuiviCompletes: 28,
      carreMagiquePointsConformes: 16,
      tauxRespectAQL: 99,
      qualifiee: false,
      visaQualite: false,
      visaProduction: false
    },
    ADMIN_USER
  );

  // Exercice pratique structuré complet & validé formateur (compatible avec TERMINAL_INSERTION)
  const defs = await repo.getPracticalExerciseDefinitions({ famille: 'TERMINAL_INSERTION' });
  const insDef = defs[0];
  const draft = await repo.createPracticalExerciseDraft(
    { recrueId: recruit.id, exerciseId: insDef.id, workstationId: ws.id },
    TRAINER_USER
  );
  await repo.savePracticalExerciseCriteria(
    draft.id,
    { evaluations: makeAll100Evaluations(insDef) },
    TRAINER_USER
  );
  const completedAttempt = await repo.completePracticalExerciseAttempt(
    draft.id,
    { decision: 'VALIDE_FORMATEUR', commentaire: 'Exercice pratique insertion validé' },
    TRAINER_USER
  );

  // Carré magique évalué à 100 %
  const sheet = await repo.getCarreMagiqueSheet(recruit.id);
  for (const crit of sheet.criteres) {
    if (crit.phase === 'PHASE_1' || crit.phase === 'PHASE_2' || crit.phase === 'PHASE_3') {
      crit.niveauEvaluation = 100;
      crit.statut = 'OK';
    }
  }
  await repo.saveCarreMagiqueSheet(sheet, TRAINER_USER);

  // Visas requis (4 visas standard)
  const refIso = '2026-05-20T10:00:00.000Z';
  await repo.recordRoleValidation(
    {
      recrueId: recruit.id,
      objetType: 'CARRE_MAGIQUE',
      objetId: sheet.id,
      typeValidation: 'VISA_FORMATEUR_CARRE_MAGIQUE',
      decision: 'ACCORDE',
      commentaire: 'Formateur OK',
      referenceDateIso: refIso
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
      commentaire: 'Shift Leader OK',
      referenceDateIso: refIso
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
      commentaire: 'Production RFM OK',
      referenceDateIso: refIso
    },
    PROD_USER
  );
  await repo.recordRoleValidation(
    {
      recrueId: recruit.id,
      objetType: 'QUALIFICATION_DOSSIER',
      objetId: recruit.id,
      typeValidation: 'VISA_QUALITE_FINAL',
      decision: 'ACCORDE',
      commentaire: 'Qualité OK',
      referenceDateIso: refIso
    },
    QUALITY_USER
  );

  // Décision finale QUALIFIEE_PRODUCTION
  const decisionSnapshot = await repo.finalizeProductionQualificationDecision(
    {
      recrueId: recruit.id,
      decisionProduction: 'QUALIFIEE_PRODUCTION',
      commentaire: 'Opérateur qualifié en production',
      referenceDateIso: '2026-05-21T10:00:00.000Z'
    },
    PROD_USER
  );

  return { recruitId: recruit.id, completedAttempt, decisionSnapshot };
}

describe('Phase 5 — Employés en poste, Matrice de compétences & Cycles 3/6/12 mois', () => {
  it('1. Crée un employé distinct d’une recrue avec identité minimale (sans téléphone, adresse, dateNaissance, CIN complet ni documents)', async () => {
    const repo = new StorageRepository(new MemoryStorage());
    const recruitsBefore = (await repo.getAllRecruits({ page: 1, pageSize: 500 })).total;

    const created = await repo.createEmployee(
      {
        matricule: 'EMP-BSK-3001',
        identifiantNationalMasque: 'BK****91',
        nom: 'IDRISSI',
        prenom: 'Nadia',
        siteId: 'site-bsk',
        equipe: 'Matin A',
        segment: 'Faisceau Habitacle',
        ligne: 'Ligne 1',
        postePrincipalId: 'ws-01',
        dateEntree: '2025-02-10',
        dateDebutPoste: '2025-02-15',
        sourceDonnee: 'MANUEL'
      },
      ADMIN_USER
    );

    expect(created.id).toMatch(/^emp-/);
    expect(created.matricule).toBe('EMP-BSK-3001');
    expect(created.identifiantNationalMasque).toBe('BK****91');
    expect(created.statut).toBe('ACTIF');

    // Aucun champ sensible de Recruit n'existe sur Employee
    const raw = created as unknown as Record<string, unknown>;
    expect(raw.telephone).toBeUndefined();
    expect(raw.adresse).toBeUndefined();
    expect(raw.dateNaissance).toBeUndefined();
    expect(raw.cin).toBeUndefined();
    expect(raw.documents).toBeUndefined();

    // Les recrues ne sont pas modifiées
    const recruitsAfter = (await repo.getAllRecruits({ page: 1, pageSize: 500 })).total;
    expect(recruitsAfter).toBe(recruitsBefore);

    // Un événement d'affectation initial est tracé
    const events = await repo.getEmploymentAssignments(created.id);
    expect(events).toHaveLength(1);
    expect(events[0].typeMouvement).toBe('AFFECTATION_INITIALE');
  });

  it('2. Distingue strictement NON_EVALUE de 0 % dans la matrice et l’évaluation des compétences', async () => {
    const repo = new StorageRepository(new MemoryStorage());
    const emp = await repo.createEmployee(
      {
        matricule: 'EMP-MAT-01',
        nom: 'KADIRI',
        prenom: 'Omar',
        siteId: 'site-bsk',
        equipe: 'Matin A',
        segment: 'Faisceau Habitacle',
        postePrincipalId: 'ws-01',
        dateEntree: '2025-01-10'
      },
      ADMIN_USER
    );

    const ws03 = (await repo.getWorkstationById('ws-03'))!;
    const compDefs = await repo.getCompetencyDefinitions();
    const reqs = ws03.competencesRequisesEmployes || [];
    expect(reqs.length).toBeGreaterThanOrEqual(2);

    // 1re compétence évaluée à 0 %, 2e jamais évaluée (NON_EVALUE)
    await repo.createEmployeeCompetencyAssessment(
      {
        employeeId: emp.id,
        competencyId: reqs[0].competencyId,
        workstationId: ws03.id,
        niveau: 0,
        dateEvaluation: '2026-06-01',
        commentaire: 'Non maîtrisé lors du contrôle initial',
        periodiciteMois: 12
      },
      TRAINER_USER
    );

    const assessments = await repo.getEmployeeCompetencyAssessments({ employeeId: emp.id });
    const latestFirst = getLatestClosedAssessment(assessments, emp.id, reqs[0].competencyId);
    const latestSecond = getLatestClosedAssessment(assessments, emp.id, reqs[1].competencyId);

    expect(latestFirst?.niveau).toBe(0);
    expect(latestSecond).toBeUndefined();

    const evalRes = evaluateEmployeeWorkstationQualification({
      employee: emp,
      workstation: ws03,
      competencyDefinitions: compDefs,
      assessments,
      referenceDateYmd: REF_DATE
    });

    const item0 = evalRes.competencyItems.find((i) => i.competencyId === reqs[0].competencyId)!;
    const item1 = evalRes.competencyItems.find((i) => i.competencyId === reqs[1].competencyId)!;

    expect(item0.niveauActuel).toBe(0);
    expect(item0.checkState).toBe('NIVEAU_INSUFFISANT');
    expect(item1.niveauActuel).toBe('NON_EVALUE');
    expect(item1.checkState).toBe('MANQUANTE');
  });

  it('3. Versionne les évaluations de compétences (v1 puis v2) sans jamais écraser v1', async () => {
    const repo = new StorageRepository(new MemoryStorage());
    const emp = await repo.createEmployee(
      {
        matricule: 'EMP-VER-01',
        nom: 'BERKANE',
        prenom: 'Hajar',
        siteId: 'site-bsk',
        equipe: 'Matin A',
        segment: 'Faisceau Habitacle',
        postePrincipalId: 'ws-01',
        dateEntree: '2025-01-10'
      },
      ADMIN_USER
    );
    const compDefs = await repo.getCompetencyDefinitions();
    const compId = compDefs[0].id;

    const v1 = await repo.createEmployeeCompetencyAssessment(
      {
        employeeId: emp.id,
        competencyId: compId,
        niveau: 50,
        dateEvaluation: '2026-01-15',
        commentaire: 'Évaluation v1 initiale',
        periodiciteMois: 6
      },
      TRAINER_USER
    );

    const v2 = await repo.createEmployeeCompetencyAssessment(
      {
        employeeId: emp.id,
        competencyId: compId,
        niveau: 100,
        dateEvaluation: '2026-05-15',
        commentaire: 'Réévaluation v2 autonome',
        periodiciteMois: 6
      },
      TRAINER_USER
    );

    expect(v1.versionEvaluation).toBe(1);
    expect(v2.versionEvaluation).toBe(2);
    expect(v2.remplaceAssessmentId).toBe(v1.id);

    const all = await repo.getEmployeeCompetencyAssessments({
      employeeId: emp.id,
      competencyId: compId
    });
    const history = getAssessmentHistory(all, emp.id, compId);
    expect(history).toHaveLength(2);
    expect(history.find((h) => h.id === v1.id)?.niveau).toBe(50);
    expect(history.find((h) => h.id === v2.id)?.niveau).toBe(100);

    const latest = getLatestClosedAssessment(all, emp.id, compId);
    expect(latest?.id).toBe(v2.id);
    expect(latest?.niveau).toBe(100);
  });

  it('4. Une compétence expirée à la date de référence n’est plus considérée valide', async () => {
    const repo = new StorageRepository(new MemoryStorage());
    const emp = await repo.createEmployee(
      {
        matricule: 'EMP-EXP-01',
        nom: 'SBAI',
        prenom: 'Driss',
        siteId: 'site-bsk',
        equipe: 'Matin A',
        segment: 'Faisceau Habitacle',
        postePrincipalId: 'ws-01',
        dateEntree: '2024-01-01'
      },
      ADMIN_USER
    );
    const ws01 = (await repo.getWorkstationById('ws-01'))!;
    const compDefs = await repo.getCompetencyDefinitions();
    const reqs = ws01.competencesRequisesEmployes || [];

    for (const req of reqs) {
      await repo.createEmployeeCompetencyAssessment(
        {
          employeeId: emp.id,
          competencyId: req.competencyId,
          niveau: 100,
          dateEvaluation: '2025-01-10',
          commentaire: 'Évaluation 2025',
          periodiciteMois: 6 // expire le 2025-07-10
        },
        TRAINER_USER
      );
    }

    const assessments = await repo.getEmployeeCompetencyAssessments({ employeeId: emp.id });
    const evalValid = evaluateEmployeeWorkstationQualification({
      employee: emp,
      workstation: ws01,
      competencyDefinitions: compDefs,
      assessments,
      referenceDateYmd: '2025-06-01'
    });
    expect(evalValid.allRequiredCompetenciesCompliant).toBe(true);

    const evalExpired = evaluateEmployeeWorkstationQualification({
      employee: emp,
      workstation: ws01,
      competencyDefinitions: compDefs,
      assessments,
      referenceDateYmd: '2025-07-11'
    });
    expect(evalExpired.allRequiredCompetenciesCompliant).toBe(false);
    expect(evalExpired.expiredCompetencies.length).toBeGreaterThan(0);
    expect(evalExpired.canActivateQualification).toBe(false);
  });

  it('5. Qualification poste valide uniquement si compétences + visas + décision humaine (100 % seul ≠ ACTIVE)', async () => {
    const repo = new StorageRepository(new MemoryStorage());
    const emp = await repo.createEmployee(
      {
        matricule: 'EMP-QUAL-01',
        nom: 'CHAKIR',
        prenom: 'Ilham',
        siteId: 'site-bsk',
        equipe: 'Matin A',
        segment: 'Faisceau Habitacle',
        postePrincipalId: 'ws-01',
        dateEntree: '2025-01-10'
      },
      ADMIN_USER
    );
    const ws01 = (await repo.getWorkstationById('ws-01'))!;
    const compDefs = await repo.getCompetencyDefinitions();
    const reqs = ws01.competencesRequisesEmployes || [];

    for (const req of reqs) {
      const asm = await repo.createEmployeeCompetencyAssessment(
        {
          employeeId: emp.id,
          competencyId: req.competencyId,
          niveau: 100,
          dateEvaluation: '2026-06-01',
          commentaire: 'Maîtrise 100 %',
          coValidationQualiteRequise: req.coValidationQualiteRequise,
          periodiciteMois: 12
        },
        TRAINER_USER
      );
      if (req.coValidationQualiteRequise) {
        await repo.recordEmployeeAssessmentQualityCoValidation(
          asm.id,
          { decision: 'CO_VALIDEE', commentaire: 'Qualité OK' },
          QUALITY_USER
        );
      }
    }

    // 100 % sur toutes les compétences ≠ ACTIVE sans visas ni décision humaine
    const asms = await repo.getEmployeeCompetencyAssessments({ employeeId: emp.id });
    const beforeVisas = evaluateEmployeeWorkstationQualification({
      employee: emp,
      workstation: ws01,
      competencyDefinitions: compDefs,
      assessments: asms,
      referenceDateYmd: REF_DATE
    });
    expect(beforeVisas.allRequiredCompetenciesCompliant).toBe(true);
    expect(beforeVisas.allRequiredValidationsPresent).toBe(false);
    expect(beforeVisas.effectiveStatus).not.toBe('ACTIVE');

    // Tentative d'activation sans visas -> refusée
    await expect(
      repo.updateEmployeePosteQualificationDecision(
        {
          employeeId: emp.id,
          workstationId: ws01.id,
          action: 'ACTIVER',
          motif: 'Activation prématurée',
          referenceDateYmd: REF_DATE
        },
        PROD_USER
      )
    ).rejects.toThrow();

    // Ajout des visas requis
    await repo.recordEmployeeQualificationVisa(
      {
        employeeId: emp.id,
        workstationId: ws01.id,
        typeVisa: 'VALIDATION_FORMATEUR',
        decision: 'ACCORDE',
        commentaire: 'Visa formateur démo'
      },
      TRAINER_USER
    );
    await repo.recordEmployeeQualificationVisa(
      {
        employeeId: emp.id,
        workstationId: ws01.id,
        typeVisa: 'VALIDATION_PRODUCTION',
        decision: 'ACCORDE',
        commentaire: 'Visa production démo'
      },
      PROD_USER
    );
    if (ws01.typologie === 'CRITIQUE') {
      await repo.recordEmployeeQualificationVisa(
        {
          employeeId: emp.id,
          workstationId: ws01.id,
          typeVisa: 'CO_VALIDATION_QUALITE',
          decision: 'ACCORDE',
          commentaire: 'Visa qualité démo'
        },
        QUALITY_USER
      );
    }

    // Toujours PAS ACTIVE tant que la décision humaine d'activation n'est pas prise
    const storedBeforeDecision = (
      await repo.getEmployeePosteQualifications({ employeeId: emp.id, workstationId: ws01.id })
    )[0];
    const evalBeforeDecision = evaluateEmployeeWorkstationQualification({
      employee: emp,
      workstation: ws01,
      competencyDefinitions: compDefs,
      assessments: asms,
      storedQualification: storedBeforeDecision,
      referenceDateYmd: REF_DATE
    });
    expect(evalBeforeDecision.canActivateQualification).toBe(true);
    expect(evalBeforeDecision.effectiveStatus).toBe('EN_ATTENTE_VALIDATION');

    // Décision humaine explicite d'activation -> ACTIVE
    const activated = await repo.updateEmployeePosteQualificationDecision(
      {
        employeeId: emp.id,
        workstationId: ws01.id,
        action: 'ACTIVER',
        motif: 'Activation humaine après contrôle complet',
        dateObtention: REF_DATE,
        referenceDateYmd: REF_DATE
      },
      PROD_USER
    );
    expect(activated.statut).toBe('ACTIVE');

    const evalAfter = evaluateEmployeeWorkstationQualification({
      employee: emp,
      workstation: ws01,
      competencyDefinitions: compDefs,
      assessments: asms,
      storedQualification: activated,
      referenceDateYmd: REF_DATE
    });
    expect(evalAfter.effectiveStatus).toBe('ACTIVE');
  });

  it('6. Bloque la qualification si une compétence requise manque', async () => {
    const repo = new StorageRepository(new MemoryStorage());
    const emp = await repo.createEmployee(
      {
        matricule: 'EMP-MISS-01',
        nom: 'DAOUDI',
        prenom: 'Anas',
        siteId: 'site-bsk',
        equipe: 'Matin A',
        segment: 'Faisceau Habitacle',
        postePrincipalId: 'ws-01',
        dateEntree: '2025-01-10'
      },
      ADMIN_USER
    );
    const ws03 = (await repo.getWorkstationById('ws-03'))!;
    const compDefs = await repo.getCompetencyDefinitions();
    const firstReq = ws03.competencesRequisesEmployes![0];

    await repo.createEmployeeCompetencyAssessment(
      {
        employeeId: emp.id,
        competencyId: firstReq.competencyId,
        niveau: 100,
        dateEvaluation: '2026-06-01',
        commentaire: 'Seule 1 compétence évaluée',
        periodiciteMois: 12
      },
      TRAINER_USER
    );

    const evalRes = evaluateEmployeeWorkstationQualification({
      employee: emp,
      workstation: ws03,
      competencyDefinitions: compDefs,
      assessments: await repo.getEmployeeCompetencyAssessments({ employeeId: emp.id }),
      referenceDateYmd: REF_DATE
    });

    expect(evalRes.missingCompetencies.length).toBeGreaterThan(0);
    expect(evalRes.allRequiredCompetenciesCompliant).toBe(false);
    expect(evalRes.canActivateQualification).toBe(false);
  });

  it('7. Bloque la qualification si la version de grille de compétence est incompatible', async () => {
    const repo = new StorageRepository(new MemoryStorage());
    const emp = await repo.createEmployee(
      {
        matricule: 'EMP-VERMIS-01',
        nom: 'ZAHRAOUI',
        prenom: 'Meryem',
        siteId: 'site-bsk',
        equipe: 'Matin A',
        segment: 'Faisceau Habitacle',
        postePrincipalId: 'ws-01',
        dateEntree: '2025-01-10'
      },
      ADMIN_USER
    );
    const ws01 = (await repo.getWorkstationById('ws-01'))!;
    const compDefs = await repo.getCompetencyDefinitions();

    // Enregistrer des évaluations sur une ancienne version 0.9 incompatible avec la version requise
    for (const req of ws01.competencesRequisesEmployes || []) {
      await repo.createEmployeeCompetencyAssessment(
        {
          employeeId: emp.id,
          competencyId: req.competencyId,
          competencyVersion: '0.9',
          niveau: 100,
          dateEvaluation: '2026-06-01',
          commentaire: 'Évalué sur ancienne grille v0.9',
          periodiciteMois: 12
        },
        TRAINER_USER
      );
    }

    const evalRes = evaluateEmployeeWorkstationQualification({
      employee: emp,
      workstation: ws01,
      competencyDefinitions: compDefs,
      assessments: await repo.getEmployeeCompetencyAssessments({ employeeId: emp.id }),
      referenceDateYmd: REF_DATE
    });

    expect(evalRes.incompatibleVersionCompetencies.length).toBeGreaterThan(0);
    expect(evalRes.allRequiredCompetenciesCompliant).toBe(false);
    expect(evalRes.canActivateQualification).toBe(false);
  });

  it('8. Bloque la qualification si une co-validation Qualité est requise et absente', async () => {
    const repo = new StorageRepository(new MemoryStorage());
    const emp = await repo.createEmployee(
      {
        matricule: 'EMP-COVAL-01',
        nom: 'RAHMOUNI',
        prenom: 'Said',
        siteId: 'site-bsk',
        equipe: 'Matin A',
        segment: 'Faisceau Habitacle',
        postePrincipalId: 'ws-03', // poste critique avec coValidationQualiteRequise
        dateEntree: '2025-01-10'
      },
      ADMIN_USER
    );
    const ws03 = (await repo.getWorkstationById('ws-03'))!;
    const compDefs = await repo.getCompetencyDefinitions();
    const reqs = ws03.competencesRequisesEmployes || [];
    expect(reqs.some((r) => r.coValidationQualiteRequise)).toBe(true);

    for (const req of reqs) {
      await repo.createEmployeeCompetencyAssessment(
        {
          employeeId: emp.id,
          competencyId: req.competencyId,
          niveau: 100,
          dateEvaluation: '2026-06-01',
          commentaire: 'Sans co-validation Qualité',
          coValidationQualiteRequise: req.coValidationQualiteRequise,
          periodiciteMois: 12
        },
        TRAINER_USER
      );
    }

    const evalRes = evaluateEmployeeWorkstationQualification({
      employee: emp,
      workstation: ws03,
      competencyDefinitions: compDefs,
      assessments: await repo.getEmployeeCompetencyAssessments({ employeeId: emp.id }),
      referenceDateYmd: REF_DATE
    });

    expect(evalRes.pendingCoValidations.length).toBeGreaterThan(0);
    expect(evalRes.allRequiredCompetenciesCompliant).toBe(false);
    expect(evalRes.canActivateQualification).toBe(false);
  });

  it('9. Changement de poste sans transfert automatique de qualification active de l’ancien poste', async () => {
    const repo = new StorageRepository(new MemoryStorage());
    const emp = await repo.createEmployee(
      {
        matricule: 'EMP-MOB-01',
        nom: 'NACIRI',
        prenom: 'Amina',
        siteId: 'site-bsk',
        equipe: 'Matin A',
        segment: 'Faisceau Habitacle',
        postePrincipalId: 'ws-01',
        dateEntree: '2025-01-10'
      },
      ADMIN_USER
    );
    const ws01 = (await repo.getWorkstationById('ws-01'))!;
    const ws03 = (await repo.getWorkstationById('ws-03'))!;
    const compDefs = await repo.getCompetencyDefinitions();

    // Qualifier l'employé sur ws-01
    for (const req of ws01.competencesRequisesEmployes || []) {
      const asm = await repo.createEmployeeCompetencyAssessment(
        {
          employeeId: emp.id,
          competencyId: req.competencyId,
          niveau: 100,
          dateEvaluation: '2026-06-01',
          commentaire: 'OK ws-01',
          coValidationQualiteRequise: req.coValidationQualiteRequise,
          periodiciteMois: 12
        },
        TRAINER_USER
      );
      if (req.coValidationQualiteRequise) {
        await repo.recordEmployeeAssessmentQualityCoValidation(
          asm.id,
          { decision: 'CO_VALIDEE', commentaire: 'OK' },
          QUALITY_USER
        );
      }
    }
    await repo.recordEmployeeQualificationVisa(
      { employeeId: emp.id, workstationId: ws01.id, typeVisa: 'VALIDATION_FORMATEUR', decision: 'ACCORDE', commentaire: 'OK' },
      TRAINER_USER
    );
    await repo.recordEmployeeQualificationVisa(
      { employeeId: emp.id, workstationId: ws01.id, typeVisa: 'VALIDATION_PRODUCTION', decision: 'ACCORDE', commentaire: 'OK' },
      PROD_USER
    );
    if (ws01.typologie === 'CRITIQUE') {
      await repo.recordEmployeeQualificationVisa(
        { employeeId: emp.id, workstationId: ws01.id, typeVisa: 'CO_VALIDATION_QUALITE', decision: 'ACCORDE', commentaire: 'OK' },
        QUALITY_USER
      );
    }
    await repo.updateEmployeePosteQualificationDecision(
      {
        employeeId: emp.id,
        workstationId: ws01.id,
        action: 'ACTIVER',
        motif: 'Qualification ws-01',
        dateObtention: REF_DATE,
        referenceDateYmd: REF_DATE
      },
      PROD_USER
    );

    // Changement vers ws-03
    const { employee: moved, assignmentEvent } = await repo.changeEmployeeWorkstation(
      emp.id,
      {
        nouveauPosteId: ws03.id,
        dateEffet: '2026-06-20',
        motif: 'Mobilité inter-postes planifiée'
      },
      PROD_USER
    );

    expect(moved.postePrincipalId).toBe(ws03.id);
    expect(assignmentEvent.typeMouvement).toBe('CHANGEMENT_POSTE');
    expect(assignmentEvent.ancienPosteId).toBe(ws01.id);
    expect(assignmentEvent.nouveauPosteId).toBe(ws03.id);

    // Compétences déjà acquises conservées
    const assessmentsAfter = await repo.getEmployeeCompetencyAssessments({ employeeId: emp.id });
    expect(assessmentsAfter.length).toBeGreaterThan(0);

    // Aucune qualification ACTIVE transférée automatiquement sur ws-03
    const qualWs03 = (
      await repo.getEmployeePosteQualifications({ employeeId: emp.id, workstationId: ws03.id })
    )[0];
    expect(qualWs03).toBeUndefined();

    const evalWs03 = evaluateEmployeeWorkstationQualification({
      employee: moved,
      workstation: ws03,
      competencyDefinitions: compDefs,
      assessments: assessmentsAfter,
      storedQualification: qualWs03,
      referenceDateYmd: '2026-06-20'
    });
    expect(evalWs03.effectiveStatus).not.toBe('ACTIVE');
  });

  it('10. Calcule exactement les échéances à 3 mois, 6 mois et 12 mois', () => {
    expect(addCalendarMonths('2026-03-15', 3)).toBe('2026-06-15');
    expect(addCalendarMonths('2026-03-15', 6)).toBe('2026-09-15');
    expect(addCalendarMonths('2026-03-15', 12)).toBe('2027-03-15');
    expect(addCalendarMonths('2026-11-10', 3)).toBe('2027-02-10');
  });

  it('11. Applique strictement la priorité périodicité individuelle > poste > globale', () => {
    const pIndiv = resolveEffectivePeriodicity({
      qualificationPeriodicity: 3,
      workstationPeriodicity: 6,
      globalPeriodicity: 12
    });
    expect(pIndiv).toEqual({ periodicityMonths: 3, source: 'QUALIFICATION_INDIVIDUELLE' });

    const pPoste = resolveEffectivePeriodicity({
      qualificationPeriodicity: undefined,
      workstationPeriodicity: 6,
      globalPeriodicity: 12
    });
    expect(pPoste).toEqual({ periodicityMonths: 6, source: 'POSTE' });

    const pGlobal = resolveEffectivePeriodicity({
      qualificationPeriodicity: undefined,
      workstationPeriodicity: undefined,
      globalPeriodicity: 12
    });
    expect(pGlobal).toEqual({ periodicityMonths: 12, source: 'GLOBAL_PROVISOIRE' });
  });

  it('12. Applique la règle de fin de mois (2026-01-31 + 3 mois -> 2026-04-30, 2026-08-31 + 6 mois -> 2027-02-28)', () => {
    expect(addCalendarMonths('2026-01-31', 3)).toBe('2026-04-30');
    expect(addCalendarMonths('2026-05-31', 6)).toBe('2026-11-30');
    expect(addCalendarMonths('2026-08-31', 6)).toBe('2027-02-28');
  });

  it('13. Gère exactement les années bissextiles (2024-02-29 + 12 mois -> 2025-02-28 ; 2023-11-30 + 3 mois -> 2024-02-29)', () => {
    expect(addCalendarMonths('2024-02-29', 12)).toBe('2025-02-28');
    expect(addCalendarMonths('2023-11-30', 3)).toBe('2024-02-29');
    expect(addCalendarMonths('2023-08-31', 6)).toBe('2024-02-29');
  });

  it('14. Utilise la date de référence injectée de manière purement déterministe', () => {
    const r1 = evaluateDueDateStatus({
      dueDateYmd: '2026-09-01',
      expirationDateYmd: '2026-09-15',
      referenceDateYmd: '2026-07-01',
      soonThresholdDays: 30
    });
    const r2 = evaluateDueDateStatus({
      dueDateYmd: '2026-09-01',
      expirationDateYmd: '2026-09-15',
      referenceDateYmd: '2026-08-20',
      soonThresholdDays: 30
    });
    expect(r1.status).toBe('A_VENIR');
    expect(r1.daysUntilDue).toBe(62);
    expect(r2.status).toBe('BIENTOT_DUE');
    expect(r2.daysUntilDue).toBe(12);
  });

  it('15. Valide les transitions A_VENIR -> BIENTOT_DUE -> EN_RETARD -> EXPIREE', () => {
    const due = '2026-06-15';
    const exp = '2026-06-30';

    expect(
      evaluateDueDateStatus({
        dueDateYmd: due,
        expirationDateYmd: exp,
        referenceDateYmd: '2026-05-01',
        soonThresholdDays: 30
      }).status
    ).toBe('A_VENIR');

    expect(
      evaluateDueDateStatus({
        dueDateYmd: due,
        expirationDateYmd: exp,
        referenceDateYmd: '2026-06-01',
        soonThresholdDays: 30
      }).status
    ).toBe('BIENTOT_DUE');

    expect(
      evaluateDueDateStatus({
        dueDateYmd: due,
        expirationDateYmd: exp,
        referenceDateYmd: '2026-06-20',
        soonThresholdDays: 30
      }).status
    ).toBe('EN_RETARD');

    expect(
      evaluateDueDateStatus({
        dueDateYmd: due,
        expirationDateYmd: exp,
        referenceDateYmd: '2026-07-01',
        soonThresholdDays: 30
      }).status
    ).toBe('EXPIREE');
  });

  it('16. Import CSV valide et invalide : signale et ignore les colonnes sensibles sans écraser les données existantes', async () => {
    const repo = new StorageRepository(new MemoryStorage());
    const sites = await repo.getAllSites();
    const workstations = await repo.getAllWorkstations();
    const countBefore = (await repo.getAllEmployees({ page: 1, pageSize: 500 })).total;

    const csvText = [
      'matricule;nom;prenom;siteCode;equipe;segment;ligne;posteCode;statut;dateEntree;dateDebutPoste;periodiciteReevaluationMois;cin;telephone',
      `EMP-CSV-01;BENJELLOUN;Tariq;${sites[0].code};Matin A;Faisceau Habitacle;Ligne 1;${workstations[0].code};ACTIF;2025-05-01;2025-05-01;6;BK123456;+212600000000`,
      `EMP-CSV-BAD;INVALIDE;Test;SITE_INCONNU;Matin A;Seg;L1;${workstations[0].code};ACTIF;2025-05-01;2025-05-01;9;BK999999;+212611111111`
    ].join('\n');

    const preview = previewEmployeeCsvImport({
      csvText,
      fileName: 'demo_employees.csv',
      sites,
      workstations
    });
    expect(preview.mentionDemonstration).toBe(EMPLOYEE_CSV_DEMO_NOTICE.fr);
    expect(preview.ignoredSensitiveColumns).toEqual(expect.arrayContaining(['cin', 'telephone']));
    expect(preview.validRows).toHaveLength(1);
    // La ligne 3 cumule 2 anomalies distinctes (site inconnu + périodicité 9 mois non autorisée)
    expect(preview.rejectedRows).toHaveLength(2);
    expect(preview.rejectedRows.map((e) => e.champ)).toEqual(
      expect.arrayContaining(['siteCode', 'periodiciteReevaluationMois'])
    );

    const { batch } = await repo.importEmployeesFromCsv(
      { csvText, fileName: 'demo_employees.csv', referenceDateYmd: REF_DATE },
      ADMIN_USER
    );
    expect(batch.creationsCount).toBe(1);
    expect(batch.rejetsCount).toBe(2);

    const allAfter = (await repo.getAllEmployees({ page: 1, pageSize: 500 })).data;
    expect(allAfter.length).toBe(countBefore + 1);
    const imported = allAfter.find((e) => e.matricule === 'EMP-CSV-01')!;
    expect(imported).toBeDefined();
    expect((imported as unknown as Record<string, unknown>).cin).toBeUndefined();
    expect((imported as unknown as Record<string, unknown>).telephone).toBeUndefined();
  });

  it('17. Import CSV : détecte les doublons dans le fichier et assure le rejeu idempotent', async () => {
    const repo = new StorageRepository(new MemoryStorage());
    const sites = await repo.getAllSites();
    const workstations = await repo.getAllWorkstations();

    const csvWithDuplicate = [
      'matricule;nom;prenom;siteCode;equipe;segment;ligne;posteCode;statut;dateEntree;dateDebutPoste;periodiciteReevaluationMois',
      `EMP-IDEM-01;ALAOUI;Hind;${sites[0].code};Matin A;Faisceau Habitacle;Ligne 1;${workstations[0].code};ACTIF;2025-06-01;2025-06-01;12`,
      `EMP-IDEM-01;ALAOUI;Hind;${sites[0].code};Matin A;Faisceau Habitacle;Ligne 1;${workstations[0].code};ACTIF;2025-06-01;2025-06-01;12`
    ].join('\n');

    const firstImport = await repo.importEmployeesFromCsv(
      { csvText: csvWithDuplicate, fileName: 'idem.csv', referenceDateYmd: REF_DATE },
      ADMIN_USER
    );
    expect(firstImport.batch.creationsCount).toBe(1);
    expect(firstImport.batch.rejetsCount).toBe(1);

    // Rejeu strictement identique -> 0 création, 1 ignoré idempotent
    const secondImport = await repo.importEmployeesFromCsv(
      { csvText: csvWithDuplicate, fileName: 'idem.csv', referenceDateYmd: REF_DATE },
      ADMIN_USER
    );
    expect(secondImport.batch.creationsCount).toBe(0);
    expect(secondImport.batch.misesAJourCount).toBe(0);
    expect(secondImport.batch.ignoresIdempotentsCount).toBe(1);

    // Vérifier aussi que le modèle téléchargeable est valide
    const templateCsv = generateEmployeeCsvTemplate();
    expect(templateCsv).toContain('matricule;nom;prenom');
  });

  it('18. Passerelle contrôlée recrue qualifiée production -> employé (identité minimale + preuves structurées, passeport intact)', async () => {
    const repo = new StorageRepository(new MemoryStorage());
    const { recruitId, completedAttempt, decisionSnapshot } = await createFullyQualifiedRecruitFixture(repo);
    const snapBeforeJson = JSON.stringify(decisionSnapshot);

    const bridged = await repo.convertQualifiedRecruitToEmployee(
      {
        recruitId,
        equipe: 'Matin B',
        dateDebutPoste: '2026-06-01',
        selectedPracticalAttemptIds: [completedAttempt.id],
        referenceDateYmd: '2026-06-01'
      },
      RFM_USER
    );

    expect(bridged.employee.recrueOrigineId).toBe(recruitId);
    expect(bridged.employee.sourceDonnee).toBe('RECRUE_CONVERTIE');
    expect(bridged.employee.matricule).toBe('LEO-26-7788');
    expect(bridged.employee.identifiantNationalMasque).not.toBe('BK998877');
    expect((bridged.employee as unknown as Record<string, unknown>).telephone).toBeUndefined();
    expect((bridged.employee as unknown as Record<string, unknown>).dateNaissance).toBeUndefined();

    // Preuve structurée reprise sans conversion de note /20
    expect(bridged.importedAssessments).toHaveLength(1);
    expect(bridged.importedAssessments[0].exerciseAttemptId).toBe(completedAttempt.id);
    expect(bridged.importedAssessments[0].niveau).toBe(100);

    // Le passeport / instantané de décision recrue reste STRICTEMENT intact
    const snapsAfter = await repo.getQualificationDecisionSnapshots(recruitId);
    expect(JSON.stringify(snapsAfter[0])).toBe(snapBeforeJson);
  });

  it('19. Refuse la passerelle si la recrue n’est pas QUALIFIEE_PRODUCTION', async () => {
    const repo = new StorageRepository(new MemoryStorage());
    const nonQualified = await repo.createRecruit(
      {
        cin: 'BK445566',
        matricule: 'LEO-26-4455',
        nom: 'KHALIL',
        prenom: 'Mehdi',
        dateNaissance: '2001-02-02',
        telephone: '+212622334455',
        siteId: 'site-bsk',
        dateEntree: '2026-05-01',
        statut: 'EN_ECOLE',
        ecoleJoursValides: 2,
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

    await expect(
      repo.convertQualifiedRecruitToEmployee(
        {
          recruitId: nonQualified.id,
          equipe: 'Matin A',
          dateDebutPoste: REF_DATE,
          referenceDateYmd: REF_DATE
        },
        RFM_USER
      )
    ).rejects.toThrow();
  });

  it('20. Refuse un doublon lors d’une deuxième création depuis la même recrue ou avec un matricule existant', async () => {
    const repo = new StorageRepository(new MemoryStorage());
    const { recruitId } = await createFullyQualifiedRecruitFixture(repo);

    await repo.convertQualifiedRecruitToEmployee(
      {
        recruitId,
        equipe: 'Matin A',
        dateDebutPoste: '2026-06-01',
        referenceDateYmd: '2026-06-01'
      },
      RFM_USER
    );

    // 2e tentative depuis la même recrue -> refus
    await expect(
      repo.convertQualifiedRecruitToEmployee(
        {
          recruitId,
          matricule: 'LEO-26-AUTRE',
          equipe: 'Matin A',
          dateDebutPoste: '2026-06-02',
          referenceDateYmd: '2026-06-02'
        },
        RFM_USER
      )
    ).rejects.toThrow();

    // Création manuelle avec matricule déjà pris -> refus
    await expect(
      repo.createEmployee(
        {
          matricule: 'LEO-26-7788',
          nom: 'AUTRE',
          prenom: 'Personne',
          siteId: 'site-bsk',
          equipe: 'Matin A',
          segment: 'Faisceau Habitacle',
          postePrincipalId: 'ws-01',
          dateEntree: '2026-06-01'
        },
        ADMIN_USER
      )
    ).rejects.toThrow();
  });

  it('21. Migration localStorage v7 -> v8 additive et idempotente sans perte des recrues, passeports et documents', async () => {
    const storage = new MemoryStorage();
    const colRecruits = PERSISTED_COLLECTIONS.find((c) => c.name === 'recruits')!;
    const colQSnaps = PERSISTED_COLLECTIONS.find((c) => c.name === 'qualificationDecisionSnapshots')!;

    const v7Recruit: Recruit = {
      id: 'rec-v7-keep',
      cin: 'BK771122',
      nom: 'BENCHEKROUN',
      prenom: 'Laila',
      dateNaissance: '2000-01-01',
      telephone: '+212600001111',
      siteId: 'site-bsk',
      dateEntree: '2026-02-01',
      statut: 'EN_ECOLE',
      ecoleJoursValides: 3,
      ecoleValidee: false,
      joursSuiviCompletes: 0,
      carreMagiquePointsConformes: 0,
      testPratiqueValide: false,
      qualifiee: false,
      visaQualite: false,
      visaProduction: false,
      documents: {
        DOC_CNI: {
          id: 'doc-v7-cni',
          codeRequirement: 'DOC_CNI',
          nomFichier: 'cni_demo.pdf',
          typeMime: 'application/pdf',
          tailleKo: 2,
          dateDepot: '2026-02-01T10:00:00.000Z',
          deposeParMatricule: 'ADM-01',
          binaryDocumentId: 'bin-v7-preserved',
          stockageBinaireStatut: 'DISPONIBLE_INDEXEDDB',
          tailleOctets: 1234
        }
      }
    };

    const frozenSnap: QualificationDecisionSnapshot = {
      id: 'qsnap-v7-frozen',
      recrueId: v7Recruit.id,
      versionDecision: 1,
      dateDecision: '2026-04-01T10:00:00.000Z',
      statutSnapshot: 'ACTIF',
      statutParcours: 'PARCOURS_VALIDE',
      statutQualificationProduction: 'QUALIFIEE_PRODUCTION',
      decisionProduction: 'QUALIFIEE_PRODUCTION',
      estQualificationHistorique: false,
      operateurResume: {
        recrueId: v7Recruit.id,
        nom: v7Recruit.nom,
        prenom: v7Recruit.prenom,
        cinMasquee: 'BK••••22'
      },
      siteId: v7Recruit.siteId,
      workstationId: 'ws-01',
      workstationCode: 'PST-01',
      workstationIntitule: 'Insertion',
      workstationNature: 'INITIAL',
      affectationSnapshot: {
        dateAffectation: '2026-02-10',
        estDerogationAffectation: false
      },
      ecoleSnapshot: {
        joursValides: 5,
        joursRequis: 5,
        noteTheorieSur20: 17,
        notePratiqueLegacySur20: null,
        ecoleValidee: true
      },
      pratiquesRetenuesSnapshot: [],
      carreMagiqueSnapshot: {
        sheetId: 'cm-v7',
        versionEvaluation: 1,
        joursSuiviCompletes: 28,
        scoreGlobalPourcent: 100,
        completudePourcent: 100,
        criteresBloquantsConformes: true,
        criteresBloquantsNOK: [],
        tauxAQLObserve: 99
      },
      visasEtCoValidations: [],
      matriceDroitsVersion: 1,
      versionsGrillesPratiques: [],
      propositionCalculee: {
        parcoursPropose: 'PARCOURS_VALIDE',
        qualificationProposee: 'QUALIFIEE_PRODUCTION',
        canQualifyWithoutDerogation: true,
        pointsBloquantsFr: [],
        donneesManquantesFr: []
      },
      decisionHumaine: {
        decision: 'QUALIFIEE_PRODUCTION',
        commentaire: 'Instantané v7 figé',
        decideParMatricule: 'RFM-01',
        decideParNom: 'Karim Chraibi',
        decideParRole: 'REFERENT_LEARNING',
        dateDecision: '2026-04-01T10:00:00.000Z',
        roleSimuleNonAuthentifie: true
      },
      empreinteDonneesDossier: 'FP-V7-FROZEN',
      empreinteIntegriteTechnique: 'TECH-V7-FROZEN',
      estHashTechniqueNonCryptographique: true,
      mentionIntegriteTechnique: 'Empreinte technique',
      reouvertureEvents: [],
      passportReadySummary: {
        estPretPourPasseport3B: true,
        statutAffichageParcours: 'PARCOURS_VALIDE',
        statutAffichageQualification: 'QUALIFIEE_PRODUCTION',
        posteCode: 'PST-01',
        posteIntitule: 'Insertion',
        posteNature: 'INITIAL',
        dateDecision: '2026-04-01T10:00:00.000Z',
        versionDecision: 1,
        avecDerogation: false,
        mentionPrototype: 'Prototype non authentifié'
      }
    };

    storage.setItem(colRecruits.v7Key!, JSON.stringify([v7Recruit]));
    storage.setItem(colQSnaps.v7Key!, JSON.stringify([frozenSnap]));
    storage.setItem(
      STORAGE_SCHEMA_META_KEY,
      JSON.stringify({ schemaVersion: 7, collectionsCount: 26, lastMigratedAt: '2026-05-01T00:00:00.000Z' })
    );

    const repo1 = new StorageRepository(storage);
    expect(STORAGE_SCHEMA_VERSION).toBe(10);
    expect(PERSISTED_COLLECTIONS).toHaveLength(35);
    expect(repo1.getSchemaVersion()).toBe(10);
    expect(storage.getItem(STORAGE_MIGRATION_BACKUP_V7_KEY)).not.toBeNull();

    const migratedRec = (await repo1.getRecruitById(v7Recruit.id))!;
    expect(migratedRec.documents?.DOC_CNI.binaryDocumentId).toBe('bin-v7-preserved');
    expect((await repo1.getQualificationDecisionSnapshots(v7Recruit.id))[0]).toEqual(frozenSnap);

    // 2e démarrage strictement idempotent
    const rawV10Emp = storage.getItem(PERSISTED_COLLECTIONS.find((c) => c.name === 'employees')!.v10Key);
    const repo2 = new StorageRepository(storage);
    expect(storage.getItem(PERSISTED_COLLECTIONS.find((c) => c.name === 'employees')!.v10Key)).toBe(rawV10Emp);
    expect(repo2.getStorageWarnings()).toHaveLength(0);
  });

  it('22. Exporte/importe un snapshot v8 (32 collections, CHK-V8-) et reste rétrocompatible avec un snapshot v7', async () => {
    const repo1 = new StorageRepository(new MemoryStorage());
    const emp = await repo1.createEmployee(
      {
        matricule: 'EMP-SNAP-08',
        nom: 'HASNAOUI',
        prenom: 'Youssef',
        siteId: 'site-bsk',
        equipe: 'Matin A',
        segment: 'Faisceau Habitacle',
        postePrincipalId: 'ws-01',
        dateEntree: '2025-04-01'
      },
      ADMIN_USER
    );

    const snapV8 = await repo1.createDatabaseSnapshot(ADMIN_USER);
    expect(snapV8.schemaVersion).toBe(10);
    expect(snapV8.version).toBe('LEONI-DB-v10.0');
    expect(snapV8.integrityChecksum).toMatch(/^CHK-V10-/);
    expect(snapV8.integrityChecksum).toBe(computeIntegrityChecksum(snapV8.payloadJson));
    expect(snapV8.counts.employees).toBeGreaterThanOrEqual(1);

    const repo2 = new StorageRepository(new MemoryStorage());
    const resV8 = await repo2.restoreDatabaseSnapshot(snapV8, ADMIN_USER);
    expect(resV8.success).toBe(true);
    expect(resV8.restoredCollections).toHaveLength(35);
    expect((await repo2.getEmployeeById(emp.id))?.matricule).toBe('EMP-SNAP-08');

    // Rétrocompatibilité snapshot v7 (sans les 6 collections Phase 5)
    const v7PayloadObj: Record<string, unknown> = {};
    const phase5Cols = new Set([
      'employees',
      'competencyDefinitions',
      'employeeCompetencyAssessments',
      'employeePosteQualifications',
      'employmentAssignments',
      'employeeImportBatches'
    ]);
    for (const col of PERSISTED_COLLECTIONS) {
      if (phase5Cols.has(col.name)) continue;
      v7PayloadObj[col.name] = col.kind === 'array' ? [] : {};
    }
    const v7PayloadJson = JSON.stringify(v7PayloadObj);
    const v7Checksum = computeV7IntegrityChecksum(v7PayloadJson);
    const snapV7: DatabaseSnapshot = {
      schemaVersion: 7,
      version: 'LEONI-DB-v7.0',
      timestamp: '2026-05-01T00:00:00.000Z',
      auteurNom: 'Admin V7',
      auteurMatricule: 'ADM-V7',
      checksumSha256: v7Checksum,
      integrityChecksum: v7Checksum,
      contientBinaires: false,
      counts: { recruits: 0, auditLogs: 0, parameters: 0, groups: 0, carreMagiqueSheets: 0 },
      payloadJson: v7PayloadJson
    };

    const repo3 = new StorageRepository(new MemoryStorage());
    const resV7 = await repo3.restoreDatabaseSnapshot(snapV7, ADMIN_USER);
    expect(resV7.success).toBe(true);
    expect(resV7.missingCollections).toContain('employees');
    expect(resV7.missingCollections).toHaveLength(6);
  });

  it('23. Garantit la robustesse des filtres et agrégations sur une base employé vide', async () => {
    const repo = new StorageRepository(new MemoryStorage());
    const ws = (await repo.getAllWorkstations())[0];
    const compDefs = await repo.getCompetencyDefinitions();

    // Couverture poste sur 0 employé / 0 évaluation / 0 qualification
    const coverage = evaluateWorkstationCoverage({
      workstation: ws,
      employees: [],
      competencyDefinitions: compDefs,
      assessments: [],
      qualifications: [],
      referenceDateYmd: REF_DATE
    });
    expect(coverage.effectifPresentCount).toBe(0);
    expect(coverage.effectifQualifieActifCount).toBe(0);
    expect(coverage.totalEmployesQualifiesCount).toBe(0);
    expect(coverage.qualificationsExpireesOuAReevaluerCount).toBe(0);

    // Recherche filtrée sans correspondance
    const page = await repo.getAllEmployees({
      page: 1,
      pageSize: 10,
      search: 'MATRICULE_INEXISTANT_XYZ',
      dueStatus: 'EXPIREE',
      referenceDateYmd: REF_DATE
    });
    expect(page.data).toEqual([]);
    expect(page.total).toBe(0);
    expect(page.totalPages).toBe(1);
  });

  it('24. Ne déclenche aucune alerte globale ni aucun e-mail simulé en Phase 5 tout en exposant les échéances propres pour Phase 6', async () => {
    const repo = new StorageRepository(new MemoryStorage());
    const logsBefore = await repo.getAllAuditLogs();

    const candidates = await repo.getPhase6DueDateCandidates(REF_DATE);
    expect(Array.isArray(candidates)).toBe(true);
    expect(candidates.length).toBeGreaterThan(0);

    // Vérifie la structure normalisée Phase 6
    for (const c of candidates) {
      expect(['QUALIFICATION_POSTE', 'COMPETENCE']).toContain(c.targetType);
      expect(c.referenceDateYmd).toBe(REF_DATE);
      expect([3, 6, 12]).toContain(c.periodicityMonths);
    }

    // Aucun log d'envoi d'e-mail ou d'alerte globale créé lors du calcul
    const logsAfter = await repo.getAllAuditLogs();
    expect(logsAfter.length).toBe(logsBefore.length);
    expect(
      logsAfter.some((l) => /EMAIL|MAIL|ALERTE_GLOBALE|NOTIFICATION_ENVOYEE/i.test(l.action))
    ).toBe(false);

    // Fonction pure buildPhase6DueDateCandidates sur tableau vide
    const emptyCandidates = buildPhase6DueDateCandidates({
      employees: [] as Employee[],
      workstations: [],
      competencyDefinitions: [],
      assessments: [] as EmployeeCompetencyAssessment[],
      qualifications: [],
      referenceDateYmd: REF_DATE
    });
    expect(emptyCandidates).toEqual([]);
  });
});
