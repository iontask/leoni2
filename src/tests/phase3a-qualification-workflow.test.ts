/**
 * LEONI QualiTrack - Suite de Tests Phase 3A
 * Séparation parcours validé / qualification production, visas de démonstration non authentifiés,
 * co-validation Qualité des exercices pratiques, matrice de droits versionnée,
 * instantané immuable de décision prêt passeport, et migration schéma localStorage v6 (26 collections).
 */

import { describe, it, expect } from 'vitest';
import {
  DatabaseSnapshot,
  Recruit,
  UserProfile,
  Workstation
} from '../types';
import {
  DEMO_VISA_NOTICE,
  TECHNICAL_INTEGRITY_HASH_NOTICE,
  ValidationRightsMatrix
} from '../types/qualification';
import {
  CarreMagiqueEngine
} from '../engine/carreMagiqueEngine';
import {
  DEFAULT_VALIDATION_RIGHTS,
  QualificationEngine
} from '../engine/qualificationEngine';
import {
  QualificationEligibilityEngine,
  resolveRecruitLifecycleAndQualification
} from '../engine/qualificationEligibilityEngine';
import {
  AssignmentRecommendationEngine
} from '../engine/assignmentRecommendationEngine';
import { MetricsEngine } from '../engine/metrics';
import {
  PERSISTED_COLLECTIONS,
  STORAGE_MIGRATION_BACKUP_V5_KEY,
  STORAGE_SCHEMA_META_KEY,
  STORAGE_SCHEMA_VERSION,
  computeIntegrityChecksum,
  computeV5IntegrityChecksum
} from '../repositories/storageMigration';
import {
  StorageRepository
} from '../repositories/storageRepository';

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }
  get length(): number {
    return this.map.size;
  }
}

const ADMIN_USER: UserProfile = {
  id: 'usr-admin',
  matricule: 'ADM-001',
  nom: 'Admin',
  prenom: 'Super',
  email: 'admin@leoni.demo',
  role: 'ADMIN',
  siteId: 'site-bsk'
};

const TRAINER_USER: UserProfile = {
  id: 'usr-trainer',
  matricule: 'FRM-101',
  nom: 'Idrissi',
  prenom: 'Karim',
  email: 'karim.idrissi@leoni.demo',
  role: 'FORMATEUR_TERRAIN',
  siteId: 'site-bsk'
};

const SHIFT_LEADER_USER: UserProfile = {
  id: 'usr-sl',
  matricule: 'SL-201',
  nom: 'Mansouri',
  prenom: 'Youssef',
  email: 'youssef.mansouri@leoni.demo',
  role: 'SHIFT_LEADER',
  siteId: 'site-bsk'
};

const RFM_USER: UserProfile = {
  id: 'usr-rfm',
  matricule: 'RFM-301',
  nom: 'Bennani',
  prenom: 'Nadia',
  email: 'nadia.bennani@leoni.demo',
  role: 'RESPONSABLE_PRODUCTION',
  siteId: 'site-bsk'
};

const QUALITY_USER: UserProfile = {
  id: 'usr-qual',
  matricule: 'QUA-401',
  nom: 'Chraibi',
  prenom: 'Salma',
  email: 'salma.chraibi@leoni.demo',
  role: 'QUALITE',
  siteId: 'site-bsk'
};

const LEARNING_USER: UserProfile = {
  id: 'usr-learn',
  matricule: 'LRN-501',
  nom: 'Tazi',
  prenom: 'Omar',
  email: 'omar.tazi@leoni.demo',
  role: 'REFERENT_LEARNING',
  siteId: 'site-bsk'
};

const REF_DATE = '2026-12-01T10:00:00.000Z';

async function setupQualifiedCandidateFixture(options?: {
  workstationNature?: 'INITIAL' | 'CRITIQUE';
  requireQualityCoValidation?: boolean;
  aql?: number | undefined;
  cmLevel?: 0 | 25 | 50 | 75 | 100 | 'NON_EVALUE';
  joursSuivi?: number;
}) {
  const storage = new MemoryStorage();
  const repo = new StorageRepository(storage);
  const nature = options?.workstationNature ?? 'INITIAL';
  const reqQualityCoVal = options?.requireQualityCoValidation ?? (nature === 'CRITIQUE');

  const ws: Workstation = await repo.createWorkstation(
    {
      code: nature === 'CRITIQUE' ? 'WS-CRIT-99' : 'WS-INIT-99',
      intituleFr: nature === 'CRITIQUE' ? 'Poste Test Électrique Critique' : 'Poste Assemblage Initial',
      intituleAr: 'منصب اختبار',
      familleMetier: nature === 'CRITIQUE' ? 'CONTROLE_ELECTRIQUE' : 'ASSEMBLAGE',
      typologie: nature,
      siteId: 'site-bsk',
      segment: 'PSA',
      ligne: 'L1',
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
          id: `req-${nature.toLowerCase()}-1`,
          exerciseFamily: nature === 'CRITIQUE' ? 'ELECTRICAL_TEST' : 'TAPING',
          obligatoire: true,
          niveauMinimalRequis: 75,
          criticite: 'CRITIQUE',
          derogeable: false,
          exigeCoValidationQualite: reqQualityCoVal
        }
      ],
      exigencesPratiquesStatut: 'BROUILLON'
    },
    ADMIN_USER
  );

  const recruit = await repo.createRecruit(
    {
      cin: 'BK998877',
      telephone: '+212600112233',
      dateNaissance: '2000-05-12',
      nom: 'EL FASSI',
      prenom: 'Amine',
      siteId: 'site-bsk',
      dateEntree: '2026-10-01',
      statut: 'EN_APPRENTISSAGE_POSTE',
      parcoursStatut: 'EN_APPRENTISSAGE_POSTE',
      qualificationProductionStatut: 'INCOMPLETE',
      ecoleJoursValides: 5,
      ecoleValidee: true,
      ecoleScoreTheorie: 17,
      testPratiqueValide: false,
      workstationId: ws.id,
      workstationNature: nature,
      ligneAffectation: ws.ligne,
      joursSuiviCompletes: options?.joursSuivi ?? 28,
      carreMagiquePointsConformes: 0,
      tauxRespectAQL: 'aql' in (options || {}) ? options?.aql : 99,
      qualifiee: false,
      visaQualite: false,
      visaProduction: false
    },
    ADMIN_USER
  );

  // Remplir le Carré Magique
  const sheet = await repo.getCarreMagiqueSheet(recruit.id);
  const cmLevel = options?.cmLevel ?? 100;
  for (const crit of sheet.criteres) {
    if (crit.phase === 'PHASE_1' || crit.phase === 'PHASE_2' || crit.phase === 'PHASE_3') {
      crit.niveauEvaluation = cmLevel;
      crit.statut = cmLevel === 'NON_EVALUE' ? 'NON_EVALUE' : cmLevel >= 100 ? 'OK' : 'NOK';
    }
  }
  await repo.saveCarreMagiqueSheet(sheet, TRAINER_USER);

  // Compléter et valider l'exercice pratique requis par le poste
  const fam = nature === 'CRITIQUE' ? 'ELECTRICAL_TEST' : 'TAPING';
  const defs = await repo.getPracticalExerciseDefinitions({ famille: fam });
  const def = defs[0];
  const draft = await repo.createPracticalExerciseDraft(
    {
      recrueId: recruit.id,
      exerciseId: def.id,
      workstationId: ws.id
    },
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
  const attempt = await repo.completePracticalExerciseAttempt(
    draft.id,
    {
      decision: 'VALIDE_FORMATEUR',
      commentaire: 'Exercice pratique maîtrisé'
    },
    TRAINER_USER
  );

  return { storage, repo, ws, recruit, sheet, def, attempt };
}

async function grantAllFourStandardVisas(
  repo: StorageRepository,
  recruitId: string,
  sheetId: string
) {
  await repo.recordRoleValidation(
    {
      recrueId: recruitId,
      objetType: 'CARRE_MAGIQUE',
      objetId: sheetId,
      typeValidation: 'VISA_FORMATEUR_CARRE_MAGIQUE',
      decision: 'ACCORDE',
      commentaire: 'Carré Magique vérifié',
      referenceDateIso: REF_DATE
    },
    TRAINER_USER
  );
  await repo.recordRoleValidation(
    {
      recrueId: recruitId,
      objetType: 'QUALIFICATION_DOSSIER',
      objetId: recruitId,
      typeValidation: 'VISA_SHIFT_LEADER',
      decision: 'ACCORDE',
      commentaire: 'Accord Shift Leader',
      referenceDateIso: REF_DATE
    },
    SHIFT_LEADER_USER
  );
  await repo.recordRoleValidation(
    {
      recrueId: recruitId,
      objetType: 'QUALIFICATION_DOSSIER',
      objetId: recruitId,
      typeValidation: 'VISA_PRODUCTION_RFM',
      decision: 'ACCORDE',
      commentaire: 'Visa RFM',
      referenceDateIso: REF_DATE
    },
    RFM_USER
  );
  await repo.recordRoleValidation(
    {
      recrueId: recruitId,
      objetType: 'QUALIFICATION_DOSSIER',
      objetId: recruitId,
      typeValidation: 'VISA_QUALITE_FINAL',
      decision: 'ACCORDE',
      commentaire: 'Visa Qualité final',
      referenceDateIso: REF_DATE
    },
    QUALITY_USER
  );
}

describe('Phase 3A — Qualification Production, Visas Formalisés & Schéma v6', () => {
  it('1. Fin de l’école (5 jours) ne qualifie jamais en production', async () => {
    const storage = new MemoryStorage();
    const repo = new StorageRepository(storage);
    const r = await repo.createRecruit(
      {
        cin: 'AA100001',
        dateNaissance: '2001-03-10',
        telephone: '+212611111111',
        nom: 'SALA',
        prenom: 'Hiba',
        siteId: 'site-bsk',
        dateEntree: '2026-11-01',
        statut: 'EN_ECOLE',
        ecoleJoursValides: 5,
        ecoleValidee: true,
        ecoleScoreTheorie: 18,
        testPratiqueValide: false,
        joursSuiviCompletes: 0,
        carreMagiquePointsConformes: 0,
        qualifiee: false,
        visaQualite: false,
        visaProduction: false
      },
      ADMIN_USER
    );

    const state = resolveRecruitLifecycleAndQualification(r);
    expect(state.parcoursStatut).toBe('EN_ECOLE');
    expect(state.qualificationProductionStatut).toBe('NON_DEMANDEE');
    expect(state.estQualifieeProductionOuHistorique).toBe(false);

    const elig = await repo.evaluateQualificationEligibility(r.id, { referenceDateIso: REF_DATE });
    expect(elig.canQualifyProduction).toBe(false);
    expect(elig.parcoursEligibleValidation).toBe(false);
  });

  it('2. Fin des 28 jours de suivi au poste ne qualifie jamais en production à elle seule', async () => {
    const { repo, recruit } = await setupQualifiedCandidateFixture({ joursSuivi: 28 });

    const elig = await repo.evaluateQualificationEligibility(recruit.id, {
      referenceDateIso: REF_DATE
    });
    expect(elig.canQualifyProduction).toBe(false);
    expect(elig.visasEnAttente.length).toBeGreaterThanOrEqual(4);
    expect(elig.statutCourant.qualificationProductionStatut).not.toBe('QUALIFIEE_PRODUCTION');
  });

  it('3. Valider le parcours d’intégration (PARCOURS_VALIDE) ne confère jamais QUALIFIEE_PRODUCTION', async () => {
    const { repo, recruit } = await setupQualifiedCandidateFixture({ joursSuivi: 28 });

    const updated = await repo.markIntegrationPathwayValidated(
      recruit.id,
      'Cycle 5j + 28j + Carré Magique complet',
      LEARNING_USER,
      REF_DATE
    );

    expect(updated.parcoursStatut).toBe('PARCOURS_VALIDE');
    expect(updated.qualificationProductionStatut).not.toBe('QUALIFIEE_PRODUCTION');
    expect(updated.qualifiee).toBe(false);
    expect(updated.statut).not.toBe('QUALIFIE_AUTONOME');
  });

  it('4. Aucune valeur fabriquée : AQL absent -> DONNEE_MANQUANTE (jamais 98%), 28 jours != Shift Leader, critère OK != Formateur', async () => {
    const { repo, recruit } = await setupQualifiedCandidateFixture({ aql: undefined, joursSuivi: 28 });

    const elig = await repo.evaluateQualificationEligibility(recruit.id, {
      referenceDateIso: REF_DATE
    });
    const aqlItem = elig.prerequis.find((p) => p.code === 'CONTROLE_AQL');
    expect(aqlItem?.statut).toBe('DONNEE_MANQUANTE');
    expect(elig.tauxAQLObserve).toBeNull();

    const slVisa = elig.visasRequis.find((v) => v.action === 'VISA_SHIFT_LEADER');
    const trainerVisa = elig.visasRequis.find((v) => v.action === 'VISA_FORMATEUR_CARRE_MAGIQUE');
    expect(slVisa?.statutEffectif).toBe('EN_ATTENTE');
    expect(trainerVisa?.statutEffectif).toBe('EN_ATTENTE');
    expect(elig.canQualifyProduction).toBe(false);
  });

  it('5. Carré Magique incomplet (NON_EVALUE) ou critère bloquant NOK bloque la qualification et est non dérogeable', async () => {
    const { repo, recruit, sheet } = await setupQualifiedCandidateFixture({ cmLevel: 'NON_EVALUE' });
    await grantAllFourStandardVisas(repo, recruit.id, sheet.id);

    const eligIncomplete = await repo.evaluateQualificationEligibility(recruit.id, {
      referenceDateIso: REF_DATE
    });
    expect(eligIncomplete.canQualifyProduction).toBe(false);
    expect(eligIncomplete.canQualifyWithDerogation).toBe(false);

    // Passer tous les critères à 100 % sauf 1 critère bloquant à 50 %
    const s2 = await repo.getCarreMagiqueSheet(recruit.id);
    for (const c of s2.criteres) {
      if (c.phase === 'PHASE_1' || c.phase === 'PHASE_2' || c.phase === 'PHASE_3') {
        c.niveauEvaluation = c.numero === 15 ? 50 : 100;
        c.statut = c.numero === 15 ? 'NOK' : 'OK';
      }
    }
    await repo.saveCarreMagiqueSheet(s2, TRAINER_USER);
    await grantAllFourStandardVisas(repo, recruit.id, s2.id);

    const eligBlocking = await repo.evaluateQualificationEligibility(recruit.id, {
      referenceDateIso: REF_DATE
    });
    expect(eligBlocking.criteresBloquantsNOK.length).toBeGreaterThan(0);
    expect(eligBlocking.canQualifyProduction).toBe(false);
    expect(eligBlocking.canQualifyWithDerogation).toBe(false);
  });

  it('6. Co-validation Qualité pratique : EN_ATTENTE -> REFUSEE -> CO_VALIDEE et impact sur AssignmentRecommendationEngine (BROUILLON conservé)', async () => {
    const { repo, ws, recruit, attempt } = await setupQualifiedCandidateFixture({
      workstationNature: 'CRITIQUE',
      requireQualityCoValidation: true
    });

    const recParams = {
      modelVersion: 'LEONI_ASSIGNMENT_REC_DRAFT_V1',
      dureeEcoleJoursRequis: 5,
      seuilNoteCritiqueDefaut: 16,
      poidsPratique: 0.6,
      poidsTheorie: 0.25,
      poidsAssiduite: 0.15
    };

    // Avant co-validation Qualité -> EN_ATTENTE_CO_VALIDATION_QUALITE -> DONNEES_INSUFFISANTES
    const recPending = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit,
      workstation: ws,
      productionNeeds: [],
      practicalAttempts: [attempt],
      roleValidations: await repo.getRoleValidations({ recrueId: recruit.id }),
      parameters: recParams,
      referenceDateIso: REF_DATE
    });
    expect(recPending.exigencesPratiquesEvaluees[0].statut).toBe('EN_ATTENTE_CO_VALIDATION_QUALITE');
    expect(recPending.statutRecommandation).toBe('DONNEES_INSUFFISANTES');
    expect(recPending.estAideDecisionDemonstration).toBe(true);
    expect(recPending.mentionLimitationMetierFr).toMatch(/BROUILLON/i);

    // Refus Qualité -> REFUSEE_QUALITE -> NON_RECOMMANDE
    await repo.recordPracticalAttemptQualityCoValidation(
      attempt.id,
      {
        decision: 'REFUSE',
        commentaire: 'Détection anomalie continuité à reprendre',
        referenceDateIso: '2026-12-01T10:05:00.000Z'
      },
      QUALITY_USER
    );
    const recRefused = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit,
      workstation: ws,
      productionNeeds: [],
      practicalAttempts: await repo.getPracticalExerciseAttempts({ recrueId: recruit.id }),
      roleValidations: await repo.getRoleValidations({ recrueId: recruit.id }),
      parameters: recParams,
      referenceDateIso: REF_DATE
    });
    expect(recRefused.exigencesPratiquesEvaluees[0].statut).toBe('REFUSEE_QUALITE');
    expect(recRefused.statutRecommandation).toBe('NON_RECOMMANDE');

    // Co-validation Qualité accordée -> VALIDEE -> COMPATIBLE
    await repo.recordPracticalAttemptQualityCoValidation(
      attempt.id,
      {
        decision: 'ACCORDE',
        commentaire: 'Vérifié sur banc électrique',
        referenceDateIso: '2026-12-01T10:10:00.000Z'
      },
      QUALITY_USER
    );
    const recValidated = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
      recruit,
      workstation: ws,
      productionNeeds: [],
      practicalAttempts: await repo.getPracticalExerciseAttempts({ recrueId: recruit.id }),
      roleValidations: await repo.getRoleValidations({ recrueId: recruit.id }),
      parameters: recParams,
      referenceDateIso: REF_DATE
    });
    expect(recValidated.exigencesPratiquesEvaluees[0].statut).toBe('VALIDEE');
    expect(recValidated.statutRecommandation).toBe('COMPATIBLE');
  });

  it('7. Nouvelle version d’une tentative pratique réinitialise la co-validation Qualité sur v2 sans supprimer celle de v1', async () => {
    const { repo, ws, recruit, def, attempt } = await setupQualifiedCandidateFixture({
      workstationNature: 'CRITIQUE',
      requireQualityCoValidation: true
    });

    const { validation: v1CoVal } = await repo.recordPracticalAttemptQualityCoValidation(
      attempt.id,
      { decision: 'ACCORDE', commentaire: 'OK v1', referenceDateIso: '2026-12-01T10:00:00.000Z' },
      QUALITY_USER
    );

    const v2Draft = await repo.createNewPracticalExerciseAttemptVersion(
      attempt.id,
      'Reprise suite à révision',
      TRAINER_USER
    );
    await repo.savePracticalExerciseCriteria(
      v2Draft.id,
      {
        evaluations: def.criteres.map((c) => ({
          criterionId: c.id,
          criterionCode: c.code,
          niveauEvaluation: 100 as const
        }))
      },
      TRAINER_USER
    );
    const v2Closed = await repo.completePracticalExerciseAttempt(
      v2Draft.id,
      { decision: 'VALIDE_FORMATEUR', commentaire: 'v2 validée formateur' },
      TRAINER_USER
    );
    expect(v2Closed.versionTentative).toBe(2);

    // La co-validation v1 reste intacte en historique, mais v2 attend sa propre co-validation Qualité
    const allVals = await repo.getRoleValidations({ recrueId: recruit.id });
    expect(allVals.find((v) => v.id === v1CoVal.id)?.decision).toBe('ACCORDE');

    const elig = await repo.evaluateQualificationEligibility(recruit.id, {
      referenceDateIso: REF_DATE
    });
    const coValReq = elig.prerequis.find((p) => p.categorie === 'CO_VALIDATION_QUALITE');
    expect(coValReq?.statut).toBe('DONNEE_MANQUANTE');
    expect(ws.typologie).toBe('CRITIQUE');
  });

  it('8. Rôle non autorisé bloqué pour apposer un visa ou une co-validation Qualité', async () => {
    const { repo, recruit, attempt } = await setupQualifiedCandidateFixture({
      workstationNature: 'CRITIQUE',
      requireQualityCoValidation: true
    });

    await expect(
      repo.recordPracticalAttemptQualityCoValidation(
        attempt.id,
        { decision: 'ACCORDE', commentaire: 'Tentative formateur' },
        TRAINER_USER
      )
    ).rejects.toThrow(/pas habilité/i);

    await expect(
      repo.recordRoleValidation(
        {
          recrueId: recruit.id,
          objetType: 'QUALIFICATION_DOSSIER',
          objetId: recruit.id,
          typeValidation: 'VISA_QUALITE_FINAL',
          decision: 'ACCORDE',
          commentaire: 'Tentative Shift Leader'
        },
        SHIFT_LEADER_USER
      )
    ).rejects.toThrow(/pas habilité/i);
  });

  it('9. Refus de visa exige un motif obligatoire et bloque la qualification', async () => {
    const { repo, recruit } = await setupQualifiedCandidateFixture();

    await expect(
      repo.recordRoleValidation(
        {
          recrueId: recruit.id,
          objetType: 'QUALIFICATION_DOSSIER',
          objetId: recruit.id,
          typeValidation: 'VISA_QUALITE_FINAL',
          decision: 'REFUSE',
          commentaire: '   '
        },
        QUALITY_USER
      )
    ).rejects.toThrow(/motif explicite/i);

    await repo.recordRoleValidation(
      {
        recrueId: recruit.id,
        objetType: 'QUALIFICATION_DOSSIER',
        objetId: recruit.id,
        typeValidation: 'VISA_QUALITE_FINAL',
        decision: 'REFUSE',
        commentaire: 'Non-conformité audit poste',
        referenceDateIso: REF_DATE
      },
      QUALITY_USER
    );

    const elig = await repo.evaluateQualificationEligibility(recruit.id, {
      referenceDateIso: REF_DATE
    });
    expect(elig.visasRefuses).toHaveLength(1);
    expect(elig.canQualifyProduction).toBe(false);
    expect(elig.canQualifyWithDerogation).toBe(false);
  });

  it('10. Modification des données après visa marque les visas précédents OBSOLETE et empêche la qualification', async () => {
    const { repo, recruit, sheet } = await setupQualifiedCandidateFixture();
    await grantAllFourStandardVisas(repo, recruit.id, sheet.id);

    const eligBefore = await repo.evaluateQualificationEligibility(recruit.id, {
      referenceDateIso: REF_DATE
    });
    expect(eligBefore.canQualifyProduction).toBe(true);

    // Modification du taux AQL après les visas
    await repo.updateRecruit(recruit.id, { tauxRespectAQL: 98.5 }, ADMIN_USER);

    const eligAfter = await repo.evaluateQualificationEligibility(recruit.id, {
      referenceDateIso: REF_DATE
    });
    expect(eligAfter.visasObsoletes.length).toBeGreaterThanOrEqual(3);
    expect(eligAfter.canQualifyProduction).toBe(false);
  });

  it('11. Révocation d’un visa exige un motif, préserve l’historique et bloque la qualification', async () => {
    const { repo, recruit, sheet } = await setupQualifiedCandidateFixture();
    await grantAllFourStandardVisas(repo, recruit.id, sheet.id);

    const visas = await repo.getRoleValidations({
      recrueId: recruit.id,
      typeValidation: 'VISA_QUALITE_FINAL'
    });
    expect(visas).toHaveLength(1);

    await expect(
      repo.revokeRoleValidation(visas[0].id, '', QUALITY_USER)
    ).rejects.toThrow(/motif explicite.*révoquer/i);

    const revoked = await repo.revokeRoleValidation(
      visas[0].id,
      'Incident qualité détecté avant mise en ligne',
      QUALITY_USER,
      '2026-12-01T11:00:00.000Z'
    );
    expect(revoked.statutCourant).toBe('REVOQUE');
    expect(revoked.motifRevocation).toContain('Incident qualité');

    const elig = await repo.evaluateQualificationEligibility(recruit.id, {
      referenceDateIso: REF_DATE
    });
    expect(elig.canQualifyProduction).toBe(false);
    expect(elig.visasRequis.find((v) => v.action === 'VISA_QUALITE_FINAL')?.statutEffectif).toBe('REVOQUE');
  });

  it('12. Zéro PIN requis, roleSimuleNonAuthentifie=true et mention explicite de démonstration sur chaque visa', async () => {
    const { repo, recruit } = await setupQualifiedCandidateFixture();
    const record = await repo.recordRoleValidation(
      {
        recrueId: recruit.id,
        objetType: 'QUALIFICATION_DOSSIER',
        objetId: recruit.id,
        typeValidation: 'VISA_PRODUCTION_RFM',
        decision: 'ACCORDE',
        commentaire: 'Validation démo',
        referenceDateIso: REF_DATE
      },
      RFM_USER
    );

    expect(record.roleSimuleNonAuthentifie).toBe(true);
    expect(record.mentionDemonstration).toBe(DEMO_VISA_NOTICE.fr);
    expect(JSON.stringify(record)).not.toMatch(/pin|1234|codePersonnel/i);
  });

  it('13. Séparation des rôles sur poste CRITIQUE : un rôle ayant déjà visé ne peut pas prononcer la décision finale', async () => {
    const { repo, recruit, sheet, attempt } = await setupQualifiedCandidateFixture({
      workstationNature: 'CRITIQUE',
      requireQualityCoValidation: true
    });

    await repo.recordPracticalAttemptQualityCoValidation(
      attempt.id,
      { decision: 'ACCORDE', commentaire: 'OK Qualité', referenceDateIso: REF_DATE },
      QUALITY_USER
    );
    await grantAllFourStandardVisas(repo, recruit.id, sheet.id);

    // QUALITY_USER et RFM_USER ont déjà posé un visa sur le dossier -> bloqués par exigerRoleDistinctDesVisas
    await expect(
      repo.finalizeProductionQualificationDecision(
        {
          recrueId: recruit.id,
          decisionProduction: 'QUALIFIEE_PRODUCTION',
          commentaire: 'Tentative par RFM déjà signataire',
          referenceDateIso: REF_DATE
        },
        RFM_USER
      )
    ).rejects.toThrow(/séparation des rôles/i);

    // ADMIN_USER est habilité et n'a posé aucun visa préalable -> autorisé
    const snapshot = await repo.finalizeProductionQualificationDecision(
      {
        recrueId: recruit.id,
        decisionProduction: 'QUALIFIEE_PRODUCTION',
        commentaire: 'Décision finale poste critique',
        referenceDateIso: REF_DATE
      },
      ADMIN_USER
    );
    expect(snapshot.decisionProduction).toBe('QUALIFIEE_PRODUCTION');
    expect(snapshot.versionDecision).toBe(1);
  });

  it('14. Workflow complet de qualification production sur poste INITIAL -> instantané immuable v1 et statut QUALIFIEE_PRODUCTION', async () => {
    const { repo, recruit, sheet } = await setupQualifiedCandidateFixture({
      workstationNature: 'INITIAL',
      requireQualityCoValidation: false
    });
    await grantAllFourStandardVisas(repo, recruit.id, sheet.id);

    const snapshot = await repo.finalizeProductionQualificationDecision(
      {
        recrueId: recruit.id,
        decisionProduction: 'QUALIFIEE_PRODUCTION',
        commentaire: 'Tous prérequis et visas conformes',
        referenceDateIso: REF_DATE
      },
      RFM_USER
    );

    expect(snapshot.decisionProduction).toBe('QUALIFIEE_PRODUCTION');
    expect(snapshot.versionDecision).toBe(1);
    expect(snapshot.visasEtCoValidations.length).toBeGreaterThanOrEqual(4);
    expect(snapshot.passportReadySummary.estPretPourPasseport3B).toBe(true);

    const updatedRecruit = (await repo.getRecruitById(recruit.id))!;
    expect(updatedRecruit.qualificationProductionStatut).toBe('QUALIFIEE_PRODUCTION');
    expect(updatedRecruit.parcoursStatut).toBe('PARCOURS_VALIDE');
    expect(updatedRecruit.derniereDecisionSnapshotId).toBe(snapshot.id);
  });

  it('15. Dérogation honnête : interdite sur données/visas manquants ou bloquants NOK, autorisée sur score dérogeable sans fabriquer de preuves', async () => {
    // Score Carré Magique à 50 % sur un poste INITIAL avec bloquants à 100 % -> seul CARRE_MAGIQUE_SCORE (dérogeable) est en échec
    const { repo, recruit, sheet } = await setupQualifiedCandidateFixture({
      workstationNature: 'INITIAL',
      requireQualityCoValidation: false,
      cmLevel: 100
    });

    // Mettre tous les critères NON bloquants à 50 % et tous les critères bloquants à 100 % -> score global < 70 % mais 0 bloquant NOK
    const s = await repo.getCarreMagiqueSheet(recruit.id);
    for (const c of s.criteres) {
      if (c.phase === 'PHASE_1' || c.phase === 'PHASE_2' || c.phase === 'PHASE_3') {
        if (c.estBloquant) {
          c.niveauEvaluation = 100;
          c.statut = 'OK';
        } else {
          c.niveauEvaluation = 25;
          c.statut = 'NOK';
        }
      }
    }
    await repo.saveCarreMagiqueSheet(s, TRAINER_USER);

    // Sans les visas, même avec dérogation, impossible de qualifier (un visa manquant n'est jamais dérogeable)
    const eligNoVisas = await repo.evaluateQualificationEligibility(recruit.id, {
      referenceDateIso: REF_DATE
    });
    expect(eligNoVisas.canQualifyWithDerogation).toBe(false);

    // Avec les 4 visas accordés, canQualifyProduction est false mais canQualifyWithDerogation est true
    await grantAllFourStandardVisas(repo, recruit.id, sheet.id);
    const eligWithVisas = await repo.evaluateQualificationEligibility(recruit.id, {
      referenceDateIso: REF_DATE
    });
    expect(eligWithVisas.canQualifyProduction).toBe(false);
    expect(eligWithVisas.canQualifyWithDerogation).toBe(true);

    const snapDerog = await repo.finalizeProductionQualificationDecision(
      {
        recrueId: recruit.id,
        decisionProduction: 'QUALIFIEE_PRODUCTION',
        commentaire: 'Qualification avec suivi rapproché',
        estDerogation: true,
        motifDerogation: 'Critères bloquants 100 % conformes, coaching productivité planifié',
        dureeDerogationJours: 7,
        referenceDateIso: REF_DATE
      },
      RFM_USER
    );
    expect(snapDerog.derogation?.estDerogation).toBe(true);
    expect(snapDerog.carreMagiqueSnapshot.scoreGlobalPourcent).toBeLessThan(70); // score réel conservé, jamais gonflé
  });

  it('16. Décision NON_QUALIFIEE exige motifRefus et planAction, et passe en PROLONGATION', async () => {
    const { repo, recruit } = await setupQualifiedCandidateFixture();

    await expect(
      repo.finalizeProductionQualificationDecision(
        {
          recrueId: recruit.id,
          decisionProduction: 'NON_QUALIFIEE',
          commentaire: 'Refus sans plan',
          motifRefus: 'Lacunes',
          planAction: ''
        },
        RFM_USER
      )
    ).rejects.toThrow(/plan d’action/i);

    const snap = await repo.finalizeProductionQualificationDecision(
      {
        recrueId: recruit.id,
        decisionProduction: 'NON_QUALIFIEE',
        commentaire: 'Décision commission',
        motifRefus: 'Score insuffisant et défauts répétitifs',
        planAction: 'Reprise accompagnée 14 jours + réévaluation complète',
        prolongationJours: 14,
        referenceDateIso: REF_DATE
      },
      RFM_USER
    );

    expect(snap.decisionProduction).toBe('NON_QUALIFIEE');
    expect(snap.planActionSiNonQualifiee?.motifRefus).toContain('Score insuffisant');
    expect(snap.planActionSiNonQualifiee?.planAction).toContain('Reprise accompagnée');

    const updated = (await repo.getRecruitById(recruit.id))!;
    expect(updated.qualificationProductionStatut).toBe('NON_QUALIFIEE');
    expect(updated.parcoursStatut).toBe('PROLONGATION');
  });

  it('17. Instantané immuable : zéro CIN complet/téléphone, disclaimer hash technique, insensible aux modifications ultérieures', async () => {
    const { repo, recruit, sheet } = await setupQualifiedCandidateFixture();
    await grantAllFourStandardVisas(repo, recruit.id, sheet.id);

    const snapV1 = await repo.finalizeProductionQualificationDecision(
      {
        recrueId: recruit.id,
        decisionProduction: 'QUALIFIEE_PRODUCTION',
        commentaire: 'Qualification v1',
        referenceDateIso: REF_DATE
      },
      RFM_USER
    );

    const serialized = JSON.stringify(snapV1);
    expect(serialized).not.toContain('BK998877');
    expect(serialized).not.toContain('+212600112233');
    expect(snapV1.operateurResume.cinMasquee).toBe('******77');
    expect(snapV1.mentionIntegriteTechnique).toBe(TECHNICAL_INTEGRITY_HASH_NOTICE.fr);

    // Modifier la recrue et le Carré Magique après coup : le snapshot v1 ne doit pas changer
    await repo.updateRecruit(recruit.id, { tauxRespectAQL: 72 }, ADMIN_USER);
    const reloadedSnaps = await repo.getQualificationDecisionSnapshots(recruit.id);
    expect(reloadedSnaps).toHaveLength(1);
    expect(reloadedSnaps[0].carreMagiqueSnapshot.tauxAQLObserve).toBe(99);
    expect(reloadedSnaps[0].empreinteIntegriteTechnique).toBe(snapV1.empreinteIntegriteTechnique);
  });

  it('18. Réouverture autorisée préserve l’instantané v1 intact et ouvre la version v2', async () => {
    const { repo, recruit, sheet } = await setupQualifiedCandidateFixture();
    await grantAllFourStandardVisas(repo, recruit.id, sheet.id);

    const snapV1 = await repo.finalizeProductionQualificationDecision(
      {
        recrueId: recruit.id,
        decisionProduction: 'QUALIFIEE_PRODUCTION',
        commentaire: 'Décision v1',
        referenceDateIso: REF_DATE
      },
      RFM_USER
    );

    const reopenedV1 = await repo.reopenQualificationDecision(
      snapV1.id,
      'Changement de ligne / réévaluation complète demandée',
      QUALITY_USER,
      '2026-12-02T09:00:00.000Z'
    );
    expect(reopenedV1.decisionProduction).toBe('QUALIFIEE_PRODUCTION'); // décision d'origine préservée
    expect(reopenedV1.reouvertureEvents).toHaveLength(1);

    const recAfterReopen = (await repo.getRecruitById(recruit.id))!;
    expect(recAfterReopen.versionDecisionQualificationCourante).toBe(2);
    expect(recAfterReopen.qualificationProductionStatut).toBe('SUSPENDUE');

    // Re-viser sur v2 puis clôturer v2
    await grantAllFourStandardVisas(repo, recruit.id, sheet.id);
    const snapV2 = await repo.finalizeProductionQualificationDecision(
      {
        recrueId: recruit.id,
        decisionProduction: 'QUALIFIEE_PRODUCTION',
        commentaire: 'Décision v2 après réévaluation',
        referenceDateIso: '2026-12-02T10:00:00.000Z'
      },
      RFM_USER
    );
    expect(snapV2.versionDecision).toBe(2);

    const allSnaps = await repo.getQualificationDecisionSnapshots(recruit.id);
    expect(allSnaps).toHaveLength(2);
  });

  it('19. Matrice de droits versionnée : bloque la suppression silencieuse d’un visa obligatoire déjà utilisé et journalise l’historique', async () => {
    const { repo, recruit, sheet } = await setupQualifiedCandidateFixture();
    await grantAllFourStandardVisas(repo, recruit.id, sheet.id);

    const currentMatrix = await repo.getValidationRightsMatrix();
    expect(currentMatrix.versionMatrice).toBeGreaterThanOrEqual(1);
    expect(currentMatrix.statutMatrice).toBe('PROVISOIRE_A_VALIDER_LEONI');

    const modified: ValidationRightsMatrix = JSON.parse(JSON.stringify(currentMatrix));
    modified.initial.actions!.VISA_QUALITE_FINAL.obligatoire = false;

    // Sans confirmation explicite -> rejeté
    await expect(
      repo.updateValidationRightsMatrix(modified, ADMIN_USER, {
        motifModification: 'Tentative silencieuse'
      })
    ).rejects.toThrow(/déjà utilisé/i);

    // Avec confirmation explicite -> accepté, version incrémentée et historisée
    const saved = await repo.updateValidationRightsMatrix(modified, ADMIN_USER, {
      motifModification: 'Test confirmation gouvernance',
      confirmMandatoryChange: true
    });
    expect(saved.versionMatrice).toBe((currentMatrix.versionMatrice || 1) + 1);

    const history = await repo.getValidationRightsHistory();
    expect(history.length).toBeGreaterThanOrEqual(1);
    expect(history[0].versionMatrice).toBe(saved.versionMatrice);
  });

  it('20. Migration v5 -> v6 : additive, idempotente, backup v5, 26 collections, et qualification historique marquée sans visas rétroactifs', async () => {
    const storage = new MemoryStorage();
    const recV5Key = PERSISTED_COLLECTIONS.find((c) => c.name === 'recruits')!.v5Key!;

    const legacyAutonomous: Recruit = {
      id: 'rec-legacy-v5',
      cin: 'HH554433',
      dateNaissance: '1999-07-20',
      telephone: '+212622222222',
      nom: 'BENCHEKROUN',
      prenom: 'Tariq',
      siteId: 'site-bsk',
      dateEntree: '2026-08-01',
      statut: 'QUALIFIE_AUTONOME',
      ecoleJoursValides: 5,
      ecoleValidee: true,
      testPratiqueValide: true,
      joursSuiviCompletes: 28,
      carreMagiquePointsConformes: 25,
      qualifiee: true,
      visaQualite: true,
      visaProduction: true,
      dateQualification: '2026-09-10'
    };

    storage.setItem(recV5Key, JSON.stringify([legacyAutonomous]));
    storage.setItem(
      STORAGE_SCHEMA_META_KEY,
      JSON.stringify({ schemaVersion: 5, collectionsCount: 23, lastMigratedAt: '2026-11-30T00:00:00.000Z' })
    );

    const repo1 = new StorageRepository(storage);
    expect(STORAGE_SCHEMA_VERSION).toBe(10);
    expect(PERSISTED_COLLECTIONS).toHaveLength(35);
    expect(repo1.getSchemaVersion()).toBe(10);

    // Backup brut v5 créé
    expect(storage.getItem(STORAGE_MIGRATION_BACKUP_V5_KEY)).not.toBeNull();

    // La recrue héritée QUALIFIE_AUTONOME est marquée qualificationHistorique sans aucun visa rétroactif fabriqué
    const migrated = (await repo1.getRecruitById('rec-legacy-v5'))!;
    expect(migrated.qualificationHistorique?.estQualificationHistorique).toBe(true);
    expect(migrated.qualificationHistorique?.visasFormalisesManquants).toBe(true);
    expect(await repo1.getRoleValidations({ recrueId: 'rec-legacy-v5' })).toHaveLength(0);

    // Idempotence au 2ème démarrage
    const repo2 = new StorageRepository(storage);
    const migrated2 = (await repo2.getRecruitById('rec-legacy-v5'))!;
    expect(migrated2.qualificationHistorique?.estQualificationHistorique).toBe(true);
    expect(repo2.getStorageWarnings()).toHaveLength(0);
  });

  it('21. Export/restauration snapshot v6 (CHK-V6-, 26 collections), rétrocompatibilité v5 et rejet d’un snapshot corrompu', async () => {
    const { repo, recruit, sheet } = await setupQualifiedCandidateFixture();
    await grantAllFourStandardVisas(repo, recruit.id, sheet.id);
    const snapDecision = await repo.finalizeProductionQualificationDecision(
      {
        recrueId: recruit.id,
        decisionProduction: 'QUALIFIEE_PRODUCTION',
        commentaire: 'Snapshot DB test',
        referenceDateIso: REF_DATE
      },
      RFM_USER
    );

    const dbSnapV6 = await repo.createDatabaseSnapshot(ADMIN_USER);
    expect(dbSnapV6.schemaVersion).toBe(10);
    expect(dbSnapV6.version).toBe('LEONI-DB-v10.0');
    expect(dbSnapV6.integrityChecksum).toMatch(/^CHK-V10-/);
    expect(dbSnapV6.integrityChecksum).toBe(computeIntegrityChecksum(dbSnapV6.payloadJson));
    expect(dbSnapV6.counts.qualificationDecisionSnapshots).toBe(1);

    const storage2 = new MemoryStorage();
    const repo2 = new StorageRepository(storage2);
    const resV6 = await repo2.restoreDatabaseSnapshot(dbSnapV6, ADMIN_USER);
    expect(resV6.success).toBe(true);
    expect(resV6.restoredCollections).toHaveLength(35);
    expect((await repo2.getQualificationDecisionSnapshots(recruit.id))[0].id).toBe(snapDecision.id);

    // Snapshot v5 rétrocompatible (23 collections, CHK-V5-)
    const v5PayloadObj: Record<string, unknown> = {};
    for (const col of PERSISTED_COLLECTIONS) {
      if (
        col.name === 'roleValidations' ||
        col.name === 'qualificationDecisionSnapshots' ||
        col.name === 'validationRightsHistory'
      ) {
        continue;
      }
      v5PayloadObj[col.name] = col.kind === 'array' ? [] : {};
    }
    v5PayloadObj.recruits = [recruit];
    const v5PayloadJson = JSON.stringify(v5PayloadObj);
    const v5Checksum = computeV5IntegrityChecksum(v5PayloadJson);
    const snapV5: DatabaseSnapshot = {
      schemaVersion: 5,
      version: 'LEONI-DB-v5.0',
      timestamp: REF_DATE,
      auteurNom: 'Admin V5',
      auteurMatricule: 'ADM-V5',
      checksumSha256: v5Checksum,
      integrityChecksum: v5Checksum,
      counts: {
        recruits: 1,
        auditLogs: 0,
        parameters: 0,
        groups: 0,
        carreMagiqueSheets: 0,
        qualifDecisions: 0,
        requalifications90J: 0,
        departures: 0,
        surveys: 0
      },
      payloadJson: v5PayloadJson
    };
    const repo3 = new StorageRepository(new MemoryStorage());
    const resV5 = await repo3.restoreDatabaseSnapshot(snapV5, ADMIN_USER);
    expect(resV5.success).toBe(true);
    expect(resV5.missingCollections).toContain('roleValidations');

    // Rejet d'un snapshot corrompu (checksum falsifié)
    const corrupted: DatabaseSnapshot = {
      ...dbSnapV6,
      payloadJson: dbSnapV6.payloadJson.replace('QUALIFIEE_PRODUCTION', 'ALTERED')
    };
    const resCorrupted = await repo3.restoreDatabaseSnapshot(corrupted, ADMIN_USER);
    expect(resCorrupted.success).toBe(false);
    expect(resCorrupted.message).toMatch(/rejeté|intégrité/i);
  });

  it('22. MetricsEngine distingue parcours validé, qualification production et dossiers incomplets ; Requalification 90J déterministe avec referenceDateIso', () => {
    const recruits: Recruit[] = [
      {
        id: 'm1',
        cin: 'MM000001',
        dateNaissance: '2000-01-01',
        telephone: '+212633333331',
        nom: 'A',
        prenom: '1',
        siteId: 'site-bsk',
        dateEntree: '2026-10-01',
        statut: 'EN_APPRENTISSAGE_POSTE',
        parcoursStatut: 'PARCOURS_VALIDE',
        qualificationProductionStatut: 'INCOMPLETE',
        ecoleJoursValides: 5,
        ecoleValidee: true,
        testPratiqueValide: false,
        joursSuiviCompletes: 28,
        carreMagiquePointsConformes: 25,
        qualifiee: false,
        visaQualite: false,
        visaProduction: false
      },
      {
        id: 'm2',
        cin: 'MM000002',
        dateNaissance: '2000-01-02',
        telephone: '+212633333332',
        nom: 'B',
        prenom: '2',
        siteId: 'site-bsk',
        dateEntree: '2026-10-01',
        statut: 'QUALIFIE_AUTONOME',
        parcoursStatut: 'PARCOURS_VALIDE',
        qualificationProductionStatut: 'QUALIFIEE_PRODUCTION',
        ecoleJoursValides: 5,
        ecoleValidee: true,
        testPratiqueValide: true,
        joursSuiviCompletes: 28,
        carreMagiquePointsConformes: 25,
        qualifiee: true,
        visaQualite: true,
        visaProduction: true
      },
      {
        id: 'm3',
        cin: 'MM000003',
        dateNaissance: '2000-01-03',
        telephone: '+212633333333',
        nom: 'C',
        prenom: '3',
        siteId: 'site-bsk',
        dateEntree: '2026-11-01',
        statut: 'EN_APPRENTISSAGE_POSTE',
        parcoursStatut: 'EN_APPRENTISSAGE_POSTE',
        qualificationProductionStatut: 'INCOMPLETE',
        ecoleJoursValides: 5,
        ecoleValidee: true,
        testPratiqueValide: false,
        joursSuiviCompletes: 10,
        carreMagiquePointsConformes: 5,
        qualifiee: false,
        visaQualite: false,
        visaProduction: false
      }
    ];

    const kpis = MetricsEngine.calculatePhase3AQualificationIndicators(recruits);
    expect(kpis.parcoursValidesCount).toBe(2);
    expect(kpis.qualifiesProductionPhase3ACount).toBe(1);
    expect(kpis.dossiersIncompletsCount).toBe(2);
    expect(kpis.tauxParcoursValidePourcent).toBe(67);
    expect(kpis.tauxQualificationProductionPourcent).toBe(33);

    // Requalification 90J strictement déterministe avec date injectée (zéro '2026-10-24')
    const requal = QualificationEngine.calculateRequalification90J(
      {
        ...recruits[1],
        dateQualification: '2026-09-01T00:00:00.000Z'
      },
      undefined,
      undefined,
      '2026-11-25T00:00:00.000Z'
    );
    expect(requal.dateDebut90J).toBe('2026-09-01');
    expect(requal.dateEcheance90J).toBe('2026-11-30');
    expect(requal.joursRestants).toBe(5);
    expect(requal.statut).toBe('RAPPEL_15J');
    expect(DEFAULT_VALIDATION_RIGHTS.versionMatrice).toBe(1);
  });
});
