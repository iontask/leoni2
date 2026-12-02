/**
 * LEONI QualiTrack — Générateur Reproductible du Scénario de Démonstration (Phase Finale)
 *
 * Exécute exclusivement les règles et workflows réels de `StorageRepository`
 * sur des identités strictement fictives (CIN de préfixe `ZZ`, aucun vrai salarié,
 * aucune donnée LEONI confidentielle, aucun binaire base64).
 *
 * Produit :
 *  - docs/demo/demo_scenario_snapshot_v10.json  (snapshot JSON v10 restaurable en 1 clic)
 *  - docs/demo/demo_sap_reconciliation.csv      (fichier CSV SAP : 2 valides, 1 conflit, 2 erreurs)
 *  - docs/demo/demo_recruits_import.csv         (fichier CSV d'import recrues : 3 valides, 1 invalide)
 *
 * Usage : npx tsx scripts/generate-demo-scenario.ts
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { StorageRepository } from '../src/repositories/storageRepository';
import { InMemoryBinaryDocumentStore } from '../src/repositories/indexedDbBinaryStore';
import type { StorageLike } from '../src/repositories/storageMigration';
import { INITIAL_USERS } from '../src/repositories/mockData';
import type { UserProfile } from '../src/types';

class InMemoryStorage implements StorageLike {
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

function findUserByRole(role: UserProfile['role']): UserProfile {
  const user = INITIAL_USERS.find((u) => u.role === role);
  if (!user) throw new Error(`Utilisateur de démonstration introuvable pour le rôle ${role}`);
  return user;
}

export const DEMO_REFERENCE_DATE_YMD = '2026-12-02';
export const DEMO_REFERENCE_DATE_ISO = '2026-12-02T10:00:00.000Z';

export async function buildReproducibleDemoScenario() {
  const storage = new InMemoryStorage();
  const binStore = new InMemoryBinaryDocumentStore();
  const repo = new StorageRepository(storage, binStore);

  const admin = findUserByRole('ADMIN');
  const administration = findUserByRole('ADMINISTRATION');
  const trainerField = findUserByRole('FORMATEUR_TERRAIN');
  const shiftLeader = findUserByRole('SHIFT_LEADER');
  const rfm = findUserByRole('RESPONSABLE_PRODUCTION');
  const quality = findUserByRole('QUALITE');

  const defsInsertion = await repo.getPracticalExerciseDefinitions({ famille: 'TERMINAL_INSERTION' });
  const defsTaping = await repo.getPracticalExerciseDefinitions({ famille: 'TAPING' });
  const defIns = defsInsertion[0];
  const defTap = defsTaping[0];

  if (!defIns || !defTap) {
    throw new Error('Définitions d’exercices pratiques introuvables.');
  }

  // ============================================================================
  // CAS 1 — Recrue en école (en cours de parcours 5j, sans matricule SAP)
  // ============================================================================
  const recEcole = await repo.createRecruit(
    {
      cin: 'ZZ100101',
      nom: 'FIKRI-DEMO',
      prenom: 'Nadia',
      dateNaissance: '2001-03-18',
      telephone: '+212600100101',
      siteId: 'site-bsk',
      dateEntree: '2026-11-30',
      statut: 'EN_ECOLE',
      statutLiaisonSAP: 'NON_TRANSMIS',
      groupeEcoleId: 'grp-02',
      segmentPrevisionnel: 'Faisceau Habitacle',
      ecoleJoursValides: 3,
      ecoleValidee: false,
      testPratiqueValide: false,
      joursSuiviCompletes: 0,
      carreMagiquePointsConformes: 0,
      qualifiee: false,
      visaQualite: false,
      visaProduction: false
    },
    administration
  );

  // ============================================================================
  // CAS 2 — Recrue avec exercices pratiques à compléter (1 validé + 1 brouillon partiel)
  // ============================================================================
  const recPratique = await repo.createRecruit(
    {
      cin: 'ZZ100202',
      nom: 'HADDAD-DEMO',
      prenom: 'Karim',
      dateNaissance: '2000-07-11',
      telephone: '+212600100202',
      siteId: 'site-bsk',
      dateEntree: '2026-11-20',
      statut: 'EN_ECOLE',
      statutLiaisonSAP: 'NON_TRANSMIS',
      groupeEcoleId: 'grp-02',
      segmentPrevisionnel: 'Faisceau Habitacle',
      ecoleJoursValides: 5,
      ecoleValidee: false,
      testPratiqueValide: false,
      joursSuiviCompletes: 0,
      carreMagiquePointsConformes: 0,
      qualifiee: false,
      visaQualite: false,
      visaProduction: false
    },
    administration
  );
  await repo.finalizeSchoolDecision(
    recPratique.id,
    'ADMIS',
    16,
    15,
    admin,
    'Scénario démo : école validée, exercices pratiques en cours.'
  );
  // 1er exercice clôturé (TERMINAL_INSERTION)
  const draftIns2 = await repo.createPracticalExerciseDraft(
    { recrueId: recPratique.id, exerciseId: defIns.id, workstationId: 'ws-01' },
    trainerField
  );
  await repo.savePracticalExerciseCriteria(
    draftIns2.id,
    {
      evaluations: defIns.criteres.map((c) => ({
        criterionId: c.id,
        criterionCode: c.code,
        niveauEvaluation: (c.critique ? 100 : 75) as 75 | 100
      }))
    },
    trainerField
  );
  await repo.completePracticalExerciseAttempt(
    draftIns2.id,
    { decision: 'VALIDE_FORMATEUR', commentaire: 'Démonstration : geste insertion validé formateur (grille brouillon).' },
    trainerField
  );
  // 2e exercice laissé en BROUILLON partiel (TAPING : 2 premiers critères évalués, le reste NON_EVALUE)
  const draftTap2 = await repo.createPracticalExerciseDraft(
    { recrueId: recPratique.id, exerciseId: defTap.id, workstationId: 'ws-02' },
    trainerField
  );
  await repo.savePracticalExerciseCriteria(
    draftTap2.id,
    {
      evaluations: defTap.criteres.slice(0, 2).map((c) => ({
        criterionId: c.id,
        criterionCode: c.code,
        niveauEvaluation: 75 as const
      }))
    },
    trainerField
  );

  // ============================================================================
  // CAS 3 — Recrue avec recommandation incomplète (école validée, 0 exercice pratique)
  // ============================================================================
  const recRecoIncomplete = await repo.createRecruit(
    {
      cin: 'ZZ100303',
      nom: 'RAMI-DEMO',
      prenom: 'Salma',
      dateNaissance: '2002-01-25',
      telephone: '+212600100303',
      siteId: 'site-bsk',
      dateEntree: '2026-11-18',
      statut: 'EN_ECOLE',
      statutLiaisonSAP: 'NON_TRANSMIS',
      groupeEcoleId: 'grp-01',
      segmentPrevisionnel: 'Faisceau Moteur',
      ecoleJoursValides: 5,
      ecoleValidee: false,
      testPratiqueValide: false,
      joursSuiviCompletes: 0,
      carreMagiquePointsConformes: 0,
      qualifiee: false,
      visaQualite: false,
      visaProduction: false
    },
    administration
  );
  await repo.finalizeSchoolDecision(
    recRecoIncomplete.id,
    'ADMIS',
    15,
    14,
    admin,
    'Scénario démo : école validée sans exercice pratique (recommandation incomplète).'
  );

  // ============================================================================
  // CAS 4 — Recrue prête pour décision (parcours complet + 4 visas accordés, en attente décision finale)
  // ============================================================================
  const recPrete = await repo.createRecruit(
    {
      cin: 'ZZ100404',
      matricule: 'SAP-DEMO-4004',
      statutLiaisonSAP: 'RECONCILIE',
      nom: 'MANSOUR-DEMO',
      prenom: 'Youssef',
      dateNaissance: '1999-11-08',
      telephone: '+212600100404',
      siteId: 'site-bsk',
      dateEntree: '2026-10-15',
      statut: 'EN_ECOLE',
      groupeEcoleId: 'grp-01',
      segmentPrevisionnel: 'Faisceau Habitacle',
      ecoleJoursValides: 5,
      ecoleValidee: false,
      testPratiqueValide: false,
      joursSuiviCompletes: 0,
      carreMagiquePointsConformes: 0,
      qualifiee: false,
      visaQualite: false,
      visaProduction: false
    },
    administration
  );
  await repo.finalizeSchoolDecision(
    recPrete.id,
    'ADMIS',
    17,
    16,
    admin,
    'Scénario démo : école validée.'
  );
  const draftIns4 = await repo.createPracticalExerciseDraft(
    { recrueId: recPrete.id, exerciseId: defIns.id, workstationId: 'ws-01' },
    trainerField
  );
  await repo.savePracticalExerciseCriteria(
    draftIns4.id,
    {
      evaluations: defIns.criteres.map((c) => ({
        criterionId: c.id,
        criterionCode: c.code,
        niveauEvaluation: 100 as const
      }))
    },
    trainerField
  );
  await repo.completePracticalExerciseAttempt(
    draftIns4.id,
    { decision: 'VALIDE_FORMATEUR', commentaire: 'Insertion bornes & pull-test conforme (démo).' },
    trainerField
  );
  await repo.assignRecruitToWorkstation(recPrete.id, 'ws-01', admin, { estDerogation: false });
  await repo.update(
    recPrete.id,
    { joursSuiviCompletes: 28, tauxRespectAQL: 99 },
    trainerField,
    'Fin suivi 28 jours (démo)'
  );
  const sheet4 = await repo.getCarreMagiqueSheet(recPrete.id);
  for (const c of sheet4.criteres) {
    if (c.phase === 'PHASE_1' || c.phase === 'PHASE_2' || c.phase === 'PHASE_3') {
      c.niveauEvaluation = 100;
      c.statut = 'OK';
    }
  }
  await repo.saveCarreMagiqueSheet(sheet4, trainerField);
  await repo.recordRoleValidation(
    {
      recrueId: recPrete.id,
      objetType: 'CARRE_MAGIQUE',
      objetId: sheet4.id,
      typeValidation: 'VISA_FORMATEUR_CARRE_MAGIQUE',
      decision: 'ACCORDE',
      commentaire: 'Observation 28j complète (visa démo non authentifié).',
      referenceDateIso: DEMO_REFERENCE_DATE_ISO
    },
    trainerField
  );
  await repo.recordRoleValidation(
    {
      recrueId: recPrete.id,
      objetType: 'QUALIFICATION_DOSSIER',
      objetId: recPrete.id,
      typeValidation: 'VISA_SHIFT_LEADER',
      decision: 'ACCORDE',
      commentaire: 'Intégration équipe et cadence validées (visa démo).',
      referenceDateIso: DEMO_REFERENCE_DATE_ISO
    },
    shiftLeader
  );
  await repo.recordRoleValidation(
    {
      recrueId: recPrete.id,
      objetType: 'QUALIFICATION_DOSSIER',
      objetId: recPrete.id,
      typeValidation: 'VISA_PRODUCTION_RFM',
      decision: 'ACCORDE',
      commentaire: 'Accord production RFM (visa démo).',
      referenceDateIso: DEMO_REFERENCE_DATE_ISO
    },
    rfm
  );
  await repo.recordRoleValidation(
    {
      recrueId: recPrete.id,
      objetType: 'QUALIFICATION_DOSSIER',
      objetId: recPrete.id,
      typeValidation: 'VISA_QUALITE_FINAL',
      decision: 'ACCORDE',
      commentaire: 'Contrôle qualité final conforme (visa démo).',
      referenceDateIso: DEMO_REFERENCE_DATE_ISO
    },
    quality
  );

  // ============================================================================
  // CAS 5 — Recrue qualifiée production avec passeport imprimable (Snapshot v1)
  // ============================================================================
  const recQualifiee = await repo.createRecruit(
    {
      cin: 'ZZ100505',
      matricule: 'SAP-DEMO-5005',
      statutLiaisonSAP: 'RECONCILIE',
      nom: 'TAZI-DEMO',
      prenom: 'Meriem',
      dateNaissance: '2000-05-14',
      telephone: '+212600100505',
      siteId: 'site-bsk',
      dateEntree: '2026-08-01',
      statut: 'EN_ECOLE',
      groupeEcoleId: 'grp-01',
      segmentPrevisionnel: 'Faisceau Habitacle',
      ecoleJoursValides: 5,
      ecoleValidee: false,
      testPratiqueValide: false,
      joursSuiviCompletes: 0,
      carreMagiquePointsConformes: 0,
      qualifiee: false,
      visaQualite: false,
      visaProduction: false
    },
    administration
  );
  await repo.finalizeSchoolDecision(
    recQualifiee.id,
    'ADMIS',
    18,
    17,
    admin,
    'Scénario démo : école validée.'
  );
  const draftIns5 = await repo.createPracticalExerciseDraft(
    { recrueId: recQualifiee.id, exerciseId: defIns.id, workstationId: 'ws-01' },
    trainerField
  );
  await repo.savePracticalExerciseCriteria(
    draftIns5.id,
    {
      evaluations: defIns.criteres.map((c) => ({
        criterionId: c.id,
        criterionCode: c.code,
        niveauEvaluation: 100 as const
      }))
    },
    trainerField
  );
  await repo.completePracticalExerciseAttempt(
    draftIns5.id,
    { decision: 'VALIDE_FORMATEUR', commentaire: 'Geste insertion conforme 100 % (démo).' },
    trainerField
  );
  await repo.assignRecruitToWorkstation(recQualifiee.id, 'ws-01', admin, { estDerogation: false });
  await repo.update(
    recQualifiee.id,
    { joursSuiviCompletes: 28, tauxRespectAQL: 99 },
    trainerField,
    'Fin suivi 28j (démo)'
  );
  const sheet5 = await repo.getCarreMagiqueSheet(recQualifiee.id);
  for (const c of sheet5.criteres) {
    if (c.phase === 'PHASE_1' || c.phase === 'PHASE_2' || c.phase === 'PHASE_3') {
      c.niveauEvaluation = 100;
      c.statut = 'OK';
    }
  }
  await repo.saveCarreMagiqueSheet(sheet5, trainerField);
  // Décision datée au 2026-09-10 -> requalification J+90 au 2026-12-09 (dans 7 jours au 2026-12-02 -> alerte J-7 active !)
  const decisionDate5 = '2026-09-10T10:00:00.000Z';
  await repo.recordRoleValidation(
    {
      recrueId: recQualifiee.id,
      objetType: 'CARRE_MAGIQUE',
      objetId: sheet5.id,
      typeValidation: 'VISA_FORMATEUR_CARRE_MAGIQUE',
      decision: 'ACCORDE',
      commentaire: 'Carré Magique 100 % validé (visa démo).',
      referenceDateIso: decisionDate5
    },
    trainerField
  );
  await repo.recordRoleValidation(
    {
      recrueId: recQualifiee.id,
      objetType: 'QUALIFICATION_DOSSIER',
      objetId: recQualifiee.id,
      typeValidation: 'VISA_SHIFT_LEADER',
      decision: 'ACCORDE',
      commentaire: 'Suivi terrain conforme (visa démo).',
      referenceDateIso: decisionDate5
    },
    shiftLeader
  );
  await repo.recordRoleValidation(
    {
      recrueId: recQualifiee.id,
      objetType: 'QUALIFICATION_DOSSIER',
      objetId: recQualifiee.id,
      typeValidation: 'VISA_PRODUCTION_RFM',
      decision: 'ACCORDE',
      commentaire: 'Accord Production RFM (visa démo).',
      referenceDateIso: decisionDate5
    },
    rfm
  );
  await repo.recordRoleValidation(
    {
      recrueId: recQualifiee.id,
      objetType: 'QUALIFICATION_DOSSIER',
      objetId: recQualifiee.id,
      typeValidation: 'VISA_QUALITE_FINAL',
      decision: 'ACCORDE',
      commentaire: 'Accord Qualité final (visa démo).',
      referenceDateIso: decisionDate5
    },
    quality
  );
  await repo.finalizeProductionQualificationDecision(
    {
      recrueId: recQualifiee.id,
      decisionProduction: 'QUALIFIEE_PRODUCTION',
      commentaire: 'Qualification production accordée sur PST-INS-01 (scénario de démonstration).',
      referenceDateIso: decisionDate5
    },
    rfm
  );

  // ============================================================================
  // CAS 6 — Décision NON_QUALIFIEE avec plan d'action explicite (Snapshot v1)
  // ============================================================================
  const recNonQual = await repo.createRecruit(
    {
      cin: 'ZZ100606',
      matricule: 'SAP-DEMO-6006',
      statutLiaisonSAP: 'RECONCILIE',
      nom: 'BENNIS-DEMO',
      prenom: 'Rachid',
      dateNaissance: '1998-09-22',
      telephone: '+212600100606',
      siteId: 'site-bsk',
      dateEntree: '2026-10-10',
      statut: 'EN_ECOLE',
      groupeEcoleId: 'grp-01',
      segmentPrevisionnel: 'Faisceau Moteur',
      ecoleJoursValides: 5,
      ecoleValidee: false,
      testPratiqueValide: false,
      joursSuiviCompletes: 0,
      carreMagiquePointsConformes: 0,
      qualifiee: false,
      visaQualite: false,
      visaProduction: false
    },
    administration
  );
  await repo.finalizeSchoolDecision(
    recNonQual.id,
    'ADMIS',
    14,
    14,
    admin,
    'Scénario démo : école validée.'
  );
  const draftTap6 = await repo.createPracticalExerciseDraft(
    { recrueId: recNonQual.id, exerciseId: defTap.id, workstationId: 'ws-02' },
    trainerField
  );
  await repo.savePracticalExerciseCriteria(
    draftTap6.id,
    {
      evaluations: defTap.criteres.map((c) => ({
        criterionId: c.id,
        criterionCode: c.code,
        niveauEvaluation: (c.critique ? 100 : 75) as 75 | 100
      }))
    },
    trainerField
  );
  await repo.completePracticalExerciseAttempt(
    draftTap6.id,
    { decision: 'VALIDE_FORMATEUR', commentaire: 'Enrubannage de base validé formateur.' },
    trainerField
  );
  await repo.assignRecruitToWorkstation(recNonQual.id, 'ws-02', admin, { estDerogation: false });
  await repo.update(
    recNonQual.id,
    { joursSuiviCompletes: 28, tauxRespectAQL: 96 },
    trainerField,
    'Fin suivi 28j avec défauts observés (démo)'
  );
  const sheet6 = await repo.getCarreMagiqueSheet(recNonQual.id);
  let blockingMarked = false;
  for (const c of sheet6.criteres) {
    if (c.phase === 'PHASE_1' || c.phase === 'PHASE_2' || c.phase === 'PHASE_3') {
      if (c.estBloquant && !blockingMarked) {
        c.niveauEvaluation = 50;
        c.statut = 'NOK';
        blockingMarked = true;
      } else {
        c.niveauEvaluation = 75;
        c.statut = 'OK';
      }
    }
  }
  await repo.saveCarreMagiqueSheet(sheet6, trainerField);
  await repo.finalizeProductionQualificationDecision(
    {
      recrueId: recNonQual.id,
      decisionProduction: 'NON_QUALIFIEE',
      commentaire: 'Critère bloquant Carré Magique à 50 % et taux AQL 96 % insuffisant.',
      motifRefus: 'Écart sur critère bloquant qualité et taux AQL inférieur au seuil.',
      planAction: 'Reprise accompagnée 7 jours sur pas de recouvrement et autocontrôle avec le formateur terrain.',
      prolongationJours: 7,
      referenceDateIso: '2026-11-28T14:00:00.000Z'
    },
    rfm
  );

  // ============================================================================
  // CAS 7 — Dérogation clairement tracée (Snapshot v1 avec bloc derogation)
  // ============================================================================
  const recDerog = await repo.createRecruit(
    {
      cin: 'ZZ100707',
      matricule: 'SAP-DEMO-7007',
      statutLiaisonSAP: 'RECONCILIE',
      nom: 'SABRI-DEMO',
      prenom: 'Imane',
      dateNaissance: '2001-06-30',
      telephone: '+212600100707',
      siteId: 'site-bsk',
      dateEntree: '2026-10-18',
      statut: 'EN_ECOLE',
      groupeEcoleId: 'grp-01',
      segmentPrevisionnel: 'Faisceau Moteur',
      ecoleJoursValides: 5,
      ecoleValidee: false,
      testPratiqueValide: false,
      joursSuiviCompletes: 0,
      carreMagiquePointsConformes: 0,
      qualifiee: false,
      visaQualite: false,
      visaProduction: false
    },
    administration
  );
  await repo.finalizeSchoolDecision(
    recDerog.id,
    'ADMIS',
    17,
    16,
    admin,
    'Scénario démo : école validée.'
  );
  const draftTap7 = await repo.createPracticalExerciseDraft(
    { recrueId: recDerog.id, exerciseId: defTap.id, workstationId: 'ws-02' },
    trainerField
  );
  await repo.savePracticalExerciseCriteria(
    draftTap7.id,
    {
      evaluations: defTap.criteres.map((c) => ({
        criterionId: c.id,
        criterionCode: c.code,
        niveauEvaluation: 100 as const
      }))
    },
    trainerField
  );
  await repo.completePracticalExerciseAttempt(
    draftTap7.id,
    { decision: 'VALIDE_FORMATEUR', commentaire: 'Enrubannage 100 % conforme (démo).' },
    trainerField
  );
  await repo.assignRecruitToWorkstation(recDerog.id, 'ws-02', admin, { estDerogation: false });
  const sheet7 = await repo.getCarreMagiqueSheet(recDerog.id);
  for (const c of sheet7.criteres) {
    if (c.phase === 'PHASE_1' || c.phase === 'PHASE_2' || c.phase === 'PHASE_3') {
      c.niveauEvaluation = 100;
      c.statut = 'OK';
    }
  }
  await repo.saveCarreMagiqueSheet(sheet7, trainerField);
  // 24j/28j suivis -> prérequis dérogeable sur poste INITIAL (tous les critères bloquants, AQL et 4 visas sont conformes)
  await repo.update(
    recDerog.id,
    { joursSuiviCompletes: 24, tauxRespectAQL: 99 },
    trainerField,
    'Suivi 24j/28j avant demande de dérogation encadrée (démo)'
  );
  const decisionDate7 = '2026-11-29T15:00:00.000Z';
  await repo.recordRoleValidation(
    {
      recrueId: recDerog.id,
      objetType: 'CARRE_MAGIQUE',
      objetId: sheet7.id,
      typeValidation: 'VISA_FORMATEUR_CARRE_MAGIQUE',
      decision: 'ACCORDE',
      commentaire: 'Maîtrise constatée à J24, avis favorable dérogation encadrée (visa démo).',
      referenceDateIso: decisionDate7
    },
    trainerField
  );
  await repo.recordRoleValidation(
    {
      recrueId: recDerog.id,
      objetType: 'QUALIFICATION_DOSSIER',
      objetId: recDerog.id,
      typeValidation: 'VISA_SHIFT_LEADER',
      decision: 'ACCORDE',
      commentaire: 'Encadrement renforcé prévu sur les 4 jours restants (visa démo).',
      referenceDateIso: decisionDate7
    },
    shiftLeader
  );
  await repo.recordRoleValidation(
    {
      recrueId: recDerog.id,
      objetType: 'QUALIFICATION_DOSSIER',
      objetId: recDerog.id,
      typeValidation: 'VISA_PRODUCTION_RFM',
      decision: 'ACCORDE',
      commentaire: 'Accord production sous réserve de contrôle journalier (visa démo).',
      referenceDateIso: decisionDate7
    },
    rfm
  );
  await repo.recordRoleValidation(
    {
      recrueId: recDerog.id,
      objetType: 'QUALIFICATION_DOSSIER',
      objetId: recDerog.id,
      typeValidation: 'VISA_QUALITE_FINAL',
      decision: 'ACCORDE',
      commentaire: 'Accord Qualité avec suivi renforcé 15 jours (visa démo).',
      referenceDateIso: decisionDate7
    },
    quality
  );
  await repo.finalizeProductionQualificationDecision(
    {
      recrueId: recDerog.id,
      decisionProduction: 'QUALIFIEE_PRODUCTION',
      commentaire: 'Dérogation temporaire 14j accordée pour pic de charge sur poste initial (démo).',
      estDerogation: true,
      motifDerogation: 'Montée en cadence Ligne 2 : 24/28j suivis avec 100 % Carré Magique et AQL 99 %, contrôle renforcé 14j.',
      dureeDerogationJours: 14,
      referenceDateIso: decisionDate7
    },
    admin
  );

  // ============================================================================
  // CAS 8 — 2e recrue fictive en attente SAP (pour la 2e ligne valide du CSV SAP)
  // ============================================================================
  const recAttenteSap = await repo.createRecruit(
    {
      cin: 'ZZ100808',
      nom: 'ZAKI-DEMO',
      prenom: 'Omar',
      dateNaissance: '2001-12-04',
      telephone: '+212600100808',
      siteId: 'site-bsk',
      dateEntree: '2026-12-01',
      statut: 'EN_ECOLE',
      statutLiaisonSAP: 'NON_TRANSMIS',
      groupeEcoleId: 'grp-02',
      segmentPrevisionnel: 'Faisceau Habitacle',
      ecoleJoursValides: 1,
      ecoleValidee: false,
      testPratiqueValide: false,
      joursSuiviCompletes: 0,
      carreMagiquePointsConformes: 0,
      qualifiee: false,
      visaQualite: false,
      visaProduction: false
    },
    administration
  );

  // ============================================================================
  // CAS 9 — Employés en poste : échéance DUE aujourd'hui (2026-12-02) en complément
  //         d'emp-demo-02 (à venir 2026-12-15/16) et emp-demo-03 (en retard 2026-09-30)
  // ============================================================================
  const empDueToday = await repo.createEmployee(
    {
      matricule: 'L-EMP-1006',
      identifiantNationalMasque: 'ZZ••••06',
      nom: 'FARAH-DEMO',
      prenom: 'Soukaina',
      siteId: 'site-bsk',
      equipe: 'Équipe Matin',
      segment: 'Faisceau Habitacle',
      ligne: 'Ligne 3',
      postePrincipalId: 'ws-05',
      dateEntree: '2025-02-10',
      dateDebutPoste: '2025-03-15',
      sourceDonnee: 'MANUEL',
      estDonneeDemonstration: true,
      motifInitial: 'Employée fictive de démonstration avec échéance due au 2026-12-02.'
    },
    administration
  );
  const assDue = await repo.createEmployeeCompetencyAssessment(
    {
      employeeId: empDueToday.id,
      competencyId: 'comp-elec-test',
      workstationId: 'ws-05',
      niveau: 100,
      dateEvaluation: '2026-06-02',
      periodiciteMois: 6,
      commentaire: 'Démonstration : évaluation test électrique arrivant exactement à échéance le 2026-12-02.'
    },
    trainerField
  );
  await repo.recordEmployeeAssessmentQualityCoValidation(
    assDue.id,
    {
      decision: 'CO_VALIDEE',
      commentaire: 'Co-validation Qualité de démonstration (échéance 6 mois).'
    },
    quality
  );
  await repo.recordEmployeeQualificationVisa(
    {
      employeeId: empDueToday.id,
      workstationId: 'ws-05',
      typeVisa: 'VALIDATION_FORMATEUR',
      decision: 'ACCORDE',
      commentaire: 'Visa formateur de démonstration.'
    },
    trainerField
  );
  await repo.recordEmployeeQualificationVisa(
    {
      employeeId: empDueToday.id,
      workstationId: 'ws-05',
      typeVisa: 'CO_VALIDATION_QUALITE',
      decision: 'ACCORDE',
      commentaire: 'Co-validation Qualité de démonstration.'
    },
    quality
  );
  await repo.recordEmployeeQualificationVisa(
    {
      employeeId: empDueToday.id,
      workstationId: 'ws-05',
      typeVisa: 'VALIDATION_PRODUCTION',
      decision: 'ACCORDE',
      commentaire: 'Visa production de démonstration.'
    },
    rfm
  );
  await repo.updateEmployeePosteQualificationDecision(
    {
      employeeId: empDueToday.id,
      workstationId: 'ws-05',
      action: 'ACTIVER',
      motif: 'Activation démonstration avec échéance exacte au 2026-12-02.',
      dateObtention: '2026-06-02',
      periodiciteReevaluationMois: 6,
      referenceDateYmd: '2026-06-02'
    },
    rfm
  );

  // Synchroniser les alertes internes au 2026-12-02
  await repo.synchronizeCompetencyAlerts({
    referenceDateYmd: DEMO_REFERENCE_DATE_YMD,
    author: admin
  });

  // Exporter le snapshot JSON v10 officiel (sans binaire base64)
  const snapshot = await repo.createDatabaseSnapshot(admin);

  // CSV SAP de démonstration (2 valides, 1 conflit, 2 erreurs)
  const sapCsv = [
    'CIN;MATRICULE_SAP;NOM;PRENOM;SITE_CODE;STATUT_SAP',
    'ZZ100101;SAP-DEMO-9001;FIKRI-DEMO;Nadia;LEONI-BSK;VALIDE',
    'ZZ100808;SAP-DEMO-9002;ZAKI-DEMO;Omar;LEONI-BSK;VALIDE',
    'ZZ100505;SAP-DEMO-9999;TAZI-DEMO;Meriem;LEONI-BSK;VALIDE',
    'ZZ999999;SAP-DEMO-9004;INCONNU-DEMO;Test;LEONI-BSK;VALIDE',
    'ZZ100202;;HADDAD-DEMO;Karim;LEONI-BSK;VALIDE'
  ].join('\n') + '\n';

  // CSV d'import recrues fictives (3 valides + 1 date invalide pour démonstration de la simulation)
  const recruitsImportCsv = [
    'cin;matricule;nom;prenom;dateNaissance;telephone;dateEntree;groupeEcoleId;segmentPrevisionnel',
    'ZZ200101;;BENCHEKROUN-DEMO;Lina;2002-04-12;+212600200101;2026-12-02;grp-02;Faisceau Habitacle',
    'ZZ200102;;ELGHAZI-DEMO;Amine;2001-08-19;+212600200102;2026-12-02;grp-02;Faisceau Moteur',
    'ZZ200103;;MORABET-DEMO;Hajar;2003-01-09;+212600200103;2026-12-02;grp-03;Planche de Bord',
    'ZZ200104;;INVALIDE-DATE;Test;19/99/2001;+212600200104;2026-12-02;grp-03;Faisceau Habitacle'
  ].join('\n') + '\n';

  return {
    snapshot,
    sapCsv,
    recruitsImportCsv,
    ids: {
      recEcoleId: recEcole.id,
      recPratiqueId: recPratique.id,
      recRecoIncompleteId: recRecoIncomplete.id,
      recPreteId: recPrete.id,
      recQualifieeId: recQualifiee.id,
      recNonQualId: recNonQual.id,
      recDerogId: recDerog.id,
      recAttenteSapId: recAttenteSap.id,
      empDueTodayId: empDueToday.id
    }
  };
}

// Exécution directe en CLI uniquement (sans effet de bord à l'import dans les tests)
const isDirectRun =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.endsWith('generate-demo-scenario.ts');

if (isDirectRun) {
  buildReproducibleDemoScenario()
    .then(({ snapshot, sapCsv, recruitsImportCsv, ids }) => {
      const outDir = path.resolve(process.cwd(), 'docs/demo');
      fs.mkdirSync(outDir, { recursive: true });

      const snapPath = path.join(outDir, 'demo_scenario_snapshot_v10.json');
      const sapPath = path.join(outDir, 'demo_sap_reconciliation.csv');
      const impPath = path.join(outDir, 'demo_recruits_import.csv');

      fs.writeFileSync(snapPath, JSON.stringify(snapshot, null, 2) + '\n', 'utf8');
      fs.writeFileSync(sapPath, sapCsv, 'utf8');
      fs.writeFileSync(impPath, recruitsImportCsv, 'utf8');

      console.log('Scénario de démonstration généré avec succès :');
      console.log(' - Snapshot v10 :', snapPath, `(checksum ${snapshot.integrityChecksum})`);
      console.log(' - CSV SAP      :', sapPath);
      console.log(' - CSV Recrues  :', impPath);
      console.log(' - Identifiants :', JSON.stringify(ids));
    })
    .catch((err) => {
      console.error('Échec génération scénario démo :', err);
      process.exit(1);
    });
}
