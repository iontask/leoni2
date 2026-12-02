/**
 * LEONI QualiTrack - Suite de Tests Phase 3B
 * Consultation et impression A4 du Passeport de Qualification à partir
 * de la source unique `QualificationDecisionSnapshot` (et son `passportReadySummary`).
 *
 * Couvre les 19 exigences impératives de la Phase 3B :
 * 1. Source unique snapshot + passportReadySummary.
 * 2. Aucun recalcul silencieux de décision/scores/visas.
 * 3. Invariance absolue du passeport historique après modification du dossier (+ détection évolution hors impression).
 * 4. Consultation d'une version antérieure après réouverture / nouvelle décision (v1 vs v2).
 * 5. Absence de passeport final lorsqu'aucun instantané n'existe (jamais de passeport qualifié fabriqué).
 * 6. Aperçu brouillon filigrané « BROUILLON – NON VALIDÉ » sans visas inventés.
 * 7. CIN strictement masquée et absence totale de données sensibles (téléphone, date de naissance, CNI, casier, etc.).
 * 8. Distinction explicite « Parcours validé » vs « Qualifié production ».
 * 9. Notes école `/20` conservées dans leur unité d'origine sans conversion arbitraire en %.
 * 10. Séparation trace pratique héritée `/20` vs exercices pratiques structurés.
 * 11. Affichage co-validation Qualité et mention `BROUILLON` des grilles pratiques.
 * 12. Affichage des dérogations formelles (motif, durée, expiration, écart proposition vs décision).
 * 13. Affichage `NON_QUALIFIEE` avec motif, plan d'action et prolongation.
 * 14. Affichage visas `ACTIF`, `OBSOLETE`, `REVOQUE` + « Visas de démonstration non authentifiés » + zéro signature manuscrite/cachet.
 * 15. Courbe d'apprentissage honnête : zéro point inventé, zéro date du jour, message « Historique insuffisant pour tracer la courbe ».
 * 16. Courbe d'apprentissage : conservation des vrais 0% et trous (`null`) sans remplacement par 0.
 * 17. Observations longues intactes sans troncature et restituées verbatim.
 * 18. FR / EN / AR avec `dir="rtl"` en arabe (libellés structurels traduits, commentaires libres non traduits).
 * 19. Zone imprimable sans contrôles interactifs (`<button>/<select>/<input>`), détection incohérence technique,
 *     audit de consultation sans CIN complète, export/restauration snapshot v6 (26 collections inchangées).
 */

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import {
  PassportLearningObservation,
  QualificationDecisionSnapshot,
  Recruit,
  UserProfile,
  Workstation
} from '../types';
import {
  PASSPORT_DEMO_VISAS_NOTICE,
  PASSPORT_DRAFT_WATERMARK,
  PASSPORT_INSUFFICIENT_CURVE_NOTICE,
  PASSPORT_INTEGRITY_WARNING_TITLE,
  PASSPORT_TECHNICAL_HASH_NOTICE,
  buildDraftPassportPreviewModel,
  buildLearningCurveModel,
  buildPassportViewModelFromSnapshot,
  classifySnapshotVersions,
  selectDefaultPassportSnapshot,
  verifyQualificationSnapshotIntegrity
} from '../engine/qualificationPassportEngine';
import {
  PERSISTED_COLLECTIONS,
  STORAGE_SCHEMA_VERSION
} from '../repositories/storageMigration';
import { StorageRepository } from '../repositories/storageRepository';
import { QualificationPassportDocument } from '../components/modules/qualification/QualificationPassportDocument';
import { PassportLearningCurve } from '../components/modules/qualification/PassportLearningCurve';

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
  id: 'usr-admin-3b',
  matricule: 'ADM-3B',
  nom: 'Admin',
  prenom: 'Super',
  email: 'admin@leoni.demo',
  role: 'ADMIN',
  siteId: 'site-bsk'
};

const TRAINER_USER: UserProfile = {
  id: 'usr-trainer-3b',
  matricule: 'FRM-3B',
  nom: 'Idrissi',
  prenom: 'Karim',
  email: 'karim.idrissi@leoni.demo',
  role: 'FORMATEUR_TERRAIN',
  siteId: 'site-bsk'
};

const SHIFT_LEADER_USER: UserProfile = {
  id: 'usr-sl-3b',
  matricule: 'SL-3B',
  nom: 'Mansouri',
  prenom: 'Youssef',
  email: 'youssef.mansouri@leoni.demo',
  role: 'SHIFT_LEADER',
  siteId: 'site-bsk'
};

const RFM_USER: UserProfile = {
  id: 'usr-rfm-3b',
  matricule: 'RFM-3B',
  nom: 'Bennani',
  prenom: 'Nadia',
  email: 'nadia.bennani@leoni.demo',
  role: 'RESPONSABLE_PRODUCTION',
  siteId: 'site-bsk'
};

const QUALITY_USER: UserProfile = {
  id: 'usr-qual-3b',
  matricule: 'QUA-3B',
  nom: 'Chraibi',
  prenom: 'Salma',
  email: 'salma.chraibi@leoni.demo',
  role: 'QUALITE',
  siteId: 'site-bsk'
};

async function createFullFixture(options?: {
  workstationNature?: 'INITIAL' | 'CRITIQUE';
  requireQualityCoValidation?: boolean;
  aql?: number;
  cmLevel?: 0 | 25 | 50 | 75 | 100 | 'NON_EVALUE';
  withDatedCriteria?: boolean;
  withLegacyPracticeScore?: number;
}) {
  const storage = new MemoryStorage();
  const repo = new StorageRepository(storage);
  const nature = options?.workstationNature ?? 'INITIAL';
  const reqQualityCoVal = options?.requireQualityCoValidation ?? (nature === 'CRITIQUE');

  const ws: Workstation = await repo.createWorkstation(
    {
      code: nature === 'CRITIQUE' ? 'WS-CRIT-3B' : 'WS-INIT-3B',
      intituleFr:
        nature === 'CRITIQUE' ? 'Poste Test Électrique Critique' : 'Poste Enrubannage Initial',
      intituleAr: 'منصب اختبار كهربائي',
      familleMetier: nature === 'CRITIQUE' ? 'CONTROLE_ELECTRIQUE' : 'ASSEMBLAGE',
      typologie: nature,
      siteId: 'site-bsk',
      segment: 'PSA',
      ligne: 'L4',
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
          id: `req-3b-${nature.toLowerCase()}`,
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

  const recruit: Recruit = await repo.createRecruit(
    {
      cin: 'BK998877',
      telephone: '+212699887766',
      dateNaissance: '1999-03-14',
      nom: 'EL FASSI',
      prenom: 'Amine',
      matricule: 'OP-3B-77',
      siteId: 'site-bsk',
      dateEntree: '2026-10-01',
      dateAffectation: '2026-10-06',
      statut: 'EN_APPRENTISSAGE_POSTE',
      parcoursStatut: 'EN_APPRENTISSAGE_POSTE',
      qualificationProductionStatut: 'INCOMPLETE',
      ecoleJoursValides: 5,
      ecoleValidee: true,
      dateValidationEcole: '2026-10-05',
      ecoleScoreTheorie: 16.5,
      ecoleScorePratique: options?.withLegacyPracticeScore ?? 15,
      testPratiqueValide: false,
      workstationId: ws.id,
      workstationNature: nature,
      segmentAffectation: ws.segment,
      ligneAffectation: ws.ligne,
      joursSuiviCompletes: 28,
      carreMagiquePointsConformes: 0,
      tauxRespectAQL: options?.aql ?? 99.2,
      qualifiee: false,
      visaQualite: false,
      visaProduction: false
    },
    ADMIN_USER
  );

  const sheet = await repo.getCarreMagiqueSheet(recruit.id);
  const cmLevel = options?.cmLevel ?? 100;
  let idx = 0;
  for (const crit of sheet.criteres) {
    if (crit.phase === 'PHASE_1' || crit.phase === 'PHASE_2' || crit.phase === 'PHASE_3') {
      crit.niveauEvaluation = cmLevel;
      crit.statut = cmLevel === 'NON_EVALUE' ? 'NON_EVALUE' : cmLevel >= 100 ? 'OK' : 'NOK';
      if (options?.withDatedCriteria) {
        crit.evaluatedAt =
          idx < 6
            ? '2026-10-12T09:00:00.000Z'
            : idx < 12
            ? '2026-10-20T09:00:00.000Z'
            : '2026-10-28T09:00:00.000Z';
      }
      idx++;
    }
  }
  await repo.saveCarreMagiqueSheet(sheet, TRAINER_USER);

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
      commentaire: 'Geste technique vérifié sur banc'
    },
    TRAINER_USER
  );

  if (reqQualityCoVal) {
    await repo.recordRoleValidation(
      {
        recrueId: recruit.id,
        objetType: 'PRACTICAL_ATTEMPT',
        objetId: attempt.id,
        objetVersion: attempt.versionTentative,
        typeValidation: 'CO_VALIDATION_PRATIQUE_QUALITE',
        decision: 'ACCORDE',
        commentaire: 'Co-validation Qualité conforme sur poste critique'
      },
      QUALITY_USER
    );
  }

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
      commentaire: 'Suivi terrain complet'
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
      commentaire: 'Autonomie cadences OK'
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
      commentaire: 'Accord production RFM'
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
      commentaire: 'Conformité qualité validée'
    },
    QUALITY_USER
  );
}

describe('Phase 3B — Passeport de Qualification A4 (Source unique QualificationDecisionSnapshot)', () => {
  it('1 & 2. Produit le passeport exclusivement depuis QualificationDecisionSnapshot + passportReadySummary sans recalcul silencieux', async () => {
    const { repo, recruit, sheet } = await createFullFixture({
      workstationNature: 'CRITIQUE',
      withDatedCriteria: true
    });
    await grantAllFourStandardVisas(repo, recruit.id, sheet.id);

    const snapshot = await repo.finalizeProductionQualificationDecision(
      {
        recrueId: recruit.id,
        decisionProduction: 'QUALIFIEE_PRODUCTION',
        commentaire: 'Qualification finale validée après suivi 28j.'
      },
      ADMIN_USER
    );

    const integrity = verifyQualificationSnapshotIntegrity(snapshot);
    expect(integrity.isTechnicallyCoherent).toBe(true);
    expect(integrity.hashMatches).toBe(true);
    expect(integrity.structuralChecksOk).toBe(true);

    const model = buildPassportViewModelFromSnapshot({
      snapshot,
      allSnapshotsForRecruit: [snapshot]
    });

    expect(model.mode).toBe('SNAPSHOT_FINAL');
    expect(model.snapshotId).toBe(snapshot.id);
    expect(model.versionDecision).toBe(1);
    expect(model.statutVersion).toBe('ACTIVE');
    expect(model.sectionA_Identification.workstationCode).toBe(snapshot.passportReadySummary.posteCode);
    expect(model.sectionB_Statuts.statutQualificationProduction).toBe('QUALIFIEE_PRODUCTION');
    expect(model.sectionB_Statuts.estQualifieProduction).toBe(true);
    expect(model.sectionE_SuiviCarreMagique.scoreGlobalPourcent).toBe(
      snapshot.carreMagiqueSnapshot.scoreGlobalPourcent
    );
    expect(model.sectionE_SuiviCarreMagique.completudePourcent).toBe(
      snapshot.carreMagiqueSnapshot.completudePourcent
    );
    expect(model.sectionH_Tracabilite.empreinteIntegriteTechnique).toBe(
      snapshot.empreinteIntegriteTechnique
    );
  });

  it('3. Maintient un passeport historique strictement invariant après modification du dossier actuel et signale l’évolution hors impression', async () => {
    const { repo, recruit, sheet } = await createFullFixture({
      workstationNature: 'INITIAL',
      withDatedCriteria: true
    });
    await grantAllFourStandardVisas(repo, recruit.id, sheet.id);

    const snapV1 = await repo.finalizeProductionQualificationDecision(
      {
        recrueId: recruit.id,
        decisionProduction: 'QUALIFIEE_PRODUCTION',
        commentaire: 'Décision v1 figée'
      },
      RFM_USER
    );

    const modelBeforeMutation = buildPassportViewModelFromSnapshot({
      snapshot: snapV1,
      allSnapshotsForRecruit: [snapV1]
    });

    // Modifier ultérieurement le dossier courant (nom, score école, Carré Magique, AQL)
    await repo.updateRecruit(
      recruit.id,
      {
        nom: 'NOM_MODIFIE_APRES_DECISION',
        ecoleScoreTheorie: 11,
        tauxRespectAQL: 72
      },
      ADMIN_USER
    );
    const liveSheet = await repo.getCarreMagiqueSheet(recruit.id);
    liveSheet.criteres[0].niveauEvaluation = 0;
    liveSheet.criteres[0].statut = 'NOK';
    await repo.saveCarreMagiqueSheet(liveSheet, TRAINER_USER);

    const snapshotsAfter = await repo.getQualificationDecisionSnapshots(recruit.id);
    const liveEligibility = await repo.evaluateQualificationEligibility(recruit.id);

    const modelAfterMutation = buildPassportViewModelFromSnapshot({
      snapshot: snapshotsAfter[0],
      allSnapshotsForRecruit: snapshotsAfter,
      currentDossierFingerprint: liveEligibility.dataFingerprint
    });

    // Toutes les sections métier A-H doivent être strictement identiques à l'instant T de v1
    expect(modelAfterMutation.sectionA_Identification).toEqual(
      modelBeforeMutation.sectionA_Identification
    );
    expect(modelAfterMutation.sectionC_Ecole).toEqual(modelBeforeMutation.sectionC_Ecole);
    expect(modelAfterMutation.sectionE_SuiviCarreMagique).toEqual(
      modelBeforeMutation.sectionE_SuiviCarreMagique
    );
    expect(modelAfterMutation.sectionF_Decision).toEqual(modelBeforeMutation.sectionF_Decision);
    expect(modelAfterMutation.sectionA_Identification.nom).toBe('EL FASSI');
    expect(modelAfterMutation.sectionC_Ecole.noteTheorieSur20).toBe(16.5);
    expect(modelAfterMutation.sectionE_SuiviCarreMagique.tauxAQLObserve).toBe(99.2);

    // Mais le drapeau hors-impression informe l'utilisateur que le dossier a évolué
    expect(modelAfterMutation.dossierHasEvolvedSinceSnapshot).toBe(true);
  });

  it('4. Gère plusieurs versions (v1 réouverte -> v2 active) et permet de consulter v1 à l’identique', async () => {
    const { repo, recruit, sheet } = await createFullFixture({
      workstationNature: 'INITIAL'
    });
    await grantAllFourStandardVisas(repo, recruit.id, sheet.id);

    const v1 = await repo.finalizeProductionQualificationDecision(
      {
        recrueId: recruit.id,
        decisionProduction: 'QUALIFIEE_PRODUCTION',
        commentaire: 'Décision v1 initiale'
      },
      RFM_USER
    );

    await repo.reopenQualificationDecision(
      v1.id,
      'Nouvelle vérification qualité demandée suite audit',
      QUALITY_USER
    );

    // Enregistrer une nouvelle décision v2 (NON_QUALIFIEE)
    const v2 = await repo.finalizeProductionQualificationDecision(
      {
        recrueId: recruit.id,
        decisionProduction: 'NON_QUALIFIEE',
        motifRefus: 'Contrôle non conforme lors de la contre-vérification',
        planAction: 'Reprendre 7 jours de tutorat enrubannage',
        prolongationJours: 7,
        commentaire: 'Décision v2 après réouverture'
      },
      QUALITY_USER
    );

    const allSnaps = await repo.getQualificationDecisionSnapshots(recruit.id);
    expect(allSnaps).toHaveLength(2);

    // Par défaut, c'est la dernière décision applicable (v2 ACTIVE) qui est sélectionnée
    const defaultSnap = selectDefaultPassportSnapshot(allSnaps);
    expect(defaultSnap?.id).toBe(v2.id);
    expect(defaultSnap?.versionDecision).toBe(2);

    const versions = classifySnapshotVersions(allSnaps);
    expect(versions[0].versionDecision).toBe(2);
    expect(versions[0].statutVersion).toBe('ACTIVE');
    expect(versions[1].versionDecision).toBe(1);
    expect(versions[1].statutVersion).toBe('ROUVERTE');
    expect(versions[1].reouverturesCount).toBe(1);

    // Consulter l'ancienne version v1 reste intègre et signale l'existence de v2
    const storedV1 = allSnaps.find((s) => s.id === v1.id)!;
    const integrityV1 = verifyQualificationSnapshotIntegrity(storedV1);
    expect(integrityV1.isTechnicallyCoherent).toBe(true);

    const modelV1 = buildPassportViewModelFromSnapshot({
      snapshot: storedV1,
      allSnapshotsForRecruit: allSnaps
    });
    expect(modelV1.versionDecision).toBe(1);
    expect(modelV1.statutVersion).toBe('ROUVERTE');
    expect(modelV1.dossierHasNewerVersion).toBe(true);
    expect(modelV1.newerVersionNumber).toBe(2);
    expect(modelV1.sectionF_Decision.decisionHumaine.commentaire).toBe('Décision v1 initiale');
    expect(modelV1.sectionH_Tracabilite.reouvertureEvents).toHaveLength(1);
  });

  it('5 & 6. N’invente aucun passeport qualifié sans instantané final et filigrane clairement l’aperçu BROUILLON – NON VALIDÉ sans visas fabriqués', async () => {
    const { repo, recruit, ws, sheet } = await createFullFixture();

    // Même pour une recrue historique legacy marquée QUALIFIE_AUTONOME sans QualificationDecisionSnapshot
    await repo.updateRecruit(
      recruit.id,
      {
        statut: 'QUALIFIE_AUTONOME',
        qualifiee: true
      },
      ADMIN_USER
    );

    const snapshots = await repo.getQualificationDecisionSnapshots(recruit.id);
    expect(snapshots).toHaveLength(0);
    expect(selectDefaultPassportSnapshot(snapshots)).toBeNull();

    const updatedRecruit = (await repo.getRecruitById(recruit.id))!;
    const eligibility = await repo.evaluateQualificationEligibility(recruit.id);
    const attempts = await repo.getPracticalExerciseAttempts({ recrueId: recruit.id });
    const validations = await repo.getRoleValidations({ recrueId: recruit.id });

    const draftModel = buildDraftPassportPreviewModel({
      recruit: updatedRecruit,
      workstation: ws,
      carreMagiqueSheet: sheet,
      carreMagiqueEval: null,
      eligibility,
      practicalAttempts: attempts,
      roleValidations: validations,
      joursEcoleRequis: 5
    });

    expect(draftModel.mode).toBe('BROUILLON_APERCU');
    expect(draftModel.watermarkLabel?.fr).toBe(PASSPORT_DRAFT_WATERMARK.fr);
    expect(draftModel.sectionB_Statuts.estQualifieProduction).toBe(false);
    expect(draftModel.sectionB_Statuts.statutQualificationProduction).not.toBe(
      'QUALIFIEE_PRODUCTION'
    );
    // Zéro visa inventé (aucun visa n'avait été enregistré pour cette recrue)
    expect(draftModel.sectionG_Visas.items).toHaveLength(0);

    const html = renderToStaticMarkup(
      React.createElement(QualificationPassportDocument, { model: draftModel, lang: 'fr' })
    );
    expect(html).toContain('BROUILLON – NON VALIDÉ');
    expect(html).not.toContain('QUALIFIEE_PRODUCTION');
  });

  it('7. Masque strictement le CIN et n’expose aucune donnée sensible (téléphone, date de naissance, CNI, casier)', async () => {
    const { repo, recruit, sheet } = await createFullFixture();
    await grantAllFourStandardVisas(repo, recruit.id, sheet.id);

    const snapshot = await repo.finalizeProductionQualificationDecision(
      {
        recrueId: recruit.id,
        decisionProduction: 'QUALIFIEE_PRODUCTION',
        commentaire: 'Validation standard'
      },
      RFM_USER
    );

    const model = buildPassportViewModelFromSnapshot({
      snapshot,
      allSnapshotsForRecruit: [snapshot]
    });

    const html = renderToStaticMarkup(
      React.createElement(QualificationPassportDocument, { model, lang: 'fr' })
    );

    // CIN masquée présente, CIN complète absente
    expect(html).toContain('******77');
    expect(html).not.toContain('BK998877');
    // Aucune donnée sensible
    expect(html).not.toContain('+212699887766');
    expect(html).not.toContain('1999-03-14');
    expect(html).not.toContain('14/03/1999');

    // Journal de consultation locale ne contient jamais la CIN complète
    await repo.logPassportConsultation(
      {
        recrueId: recruit.id,
        snapshotId: snapshot.id,
        versionDecision: snapshot.versionDecision,
        mode: 'SNAPSHOT_FINAL'
      },
      ADMIN_USER
    );
    const logs = await repo.getAllAuditLogs({ entite: 'QualificationPassport' });
    const consultLog = logs.find((l) => l.action === 'CONSULTATION_PASSEPORT_QUALIFICATION');
    expect(consultLog).toBeDefined();
    expect(consultLog!.entiteId).toBe(snapshot.id);
    expect(consultLog!.details).not.toContain('BK998877');
  });

  it('8. Distingue explicitement « Parcours validé » de « Qualifié production » (y compris parcours validé sans qualification production)', async () => {
    const { repo, recruit } = await createFullFixture();

    // Valider le parcours d'intégration sans qualifier en production
    await repo.markIntegrationPathwayValidated(
      recruit.id,
      'Parcours école + 28 jours terminé',
      TRAINER_USER
    );

    // Décision finale NON_QUALIFIEE (parcours validé mais non qualifié production)
    const snapshot = await repo.finalizeProductionQualificationDecision(
      {
        recrueId: recruit.id,
        decisionProduction: 'NON_QUALIFIEE',
        commentaire: 'Parcours terminé mais qualification refusée',
        motifRefus: 'Cadence insuffisante en fin de suivi',
        planAction: 'Atelier cadence 10 jours',
        prolongationJours: 0
      },
      RFM_USER
    );

    const model = buildPassportViewModelFromSnapshot({
      snapshot,
      allSnapshotsForRecruit: [snapshot]
    });

    expect(model.sectionB_Statuts.estParcoursValide).toBe(true);
    expect(model.sectionB_Statuts.estQualifieProduction).toBe(false);

    const html = renderToStaticMarkup(
      React.createElement(QualificationPassportDocument, { model, lang: 'fr' })
    );
    expect(html).toContain('[OUI] Parcours validé');
    expect(html).toContain('[NON] Non qualifié production');
    expect(html).toContain('ne vaut jamais « Qualifié production »');
  });

  it('9 & 10. Conserve les notes école /20 sans conversion arbitraire et sépare la trace pratique héritée /20 des exercices structurés', async () => {
    const { repo, recruit, sheet } = await createFullFixture({
      withLegacyPracticeScore: 15
    });
    await grantAllFourStandardVisas(repo, recruit.id, sheet.id);

    const snapshot = await repo.finalizeProductionQualificationDecision(
      {
        recrueId: recruit.id,
        decisionProduction: 'QUALIFIEE_PRODUCTION',
        commentaire: 'Test séparation école / pratiques structurées'
      },
      RFM_USER
    );

    const model = buildPassportViewModelFromSnapshot({
      snapshot,
      allSnapshotsForRecruit: [snapshot]
    });

    expect(model.sectionC_Ecole.noteTheorieSur20).toBe(16.5);
    expect(model.sectionC_Ecole.notePratiqueLegacySur20).toBe(15);
    expect(model.sectionD_ExercicesPratiques).toHaveLength(1);
    expect(model.sectionD_ExercicesPratiques[0].exerciseFamily).toBe('TAPING');

    const html = renderToStaticMarkup(
      React.createElement(QualificationPassportDocument, { model, lang: 'fr' })
    );
    expect(html).toContain('16.5 / 20');
    expect(html).toContain('15 / 20');
    expect(html).toContain('Trace historique uniquement');
    expect(html).toContain('ne remplace pas les exercices pratiques structurés');
  });

  it('11. Affiche la co-validation Qualité et la mention BROUILLON des grilles pratiques', async () => {
    const { repo, recruit, sheet } = await createFullFixture({
      workstationNature: 'CRITIQUE',
      requireQualityCoValidation: true
    });
    await grantAllFourStandardVisas(repo, recruit.id, sheet.id);

    const snapshot = await repo.finalizeProductionQualificationDecision(
      {
        recrueId: recruit.id,
        decisionProduction: 'QUALIFIEE_PRODUCTION',
        commentaire: 'Poste critique co-validé Qualité'
      },
      ADMIN_USER
    );

    const model = buildPassportViewModelFromSnapshot({
      snapshot,
      allSnapshotsForRecruit: [snapshot]
    });

    expect(model.sectionB_Statuts.contientGrillesEnBrouillon).toBe(true);
    expect(model.sectionD_ExercicesPratiques[0].coValidationQualiteRequise).toBe(true);
    expect(model.sectionD_ExercicesPratiques[0].coValidationQualiteStatut).toBe(
      'CO_VALIDEE_QUALITE'
    );
    expect(model.sectionD_ExercicesPratiques[0].coValidationQualiteParNom).toContain('Chraibi');

    const html = renderToStaticMarkup(
      React.createElement(QualificationPassportDocument, { model, lang: 'fr' })
    );
    expect(html).toContain('CO-VALIDÉE QUALITÉ');
    expect(html).toContain('BROUILLON');
    expect(html).toContain('Salma Chraibi');
  });

  it('12. Affiche une dérogation formelle complète (motif, durée, expiration, écart proposition vs décision)', async () => {
    // Critères bloquants à 100%, critères non bloquants à 25% -> score global < 70%, 0 bloquant NOK, dérogation autorisée
    const { repo, recruit, sheet } = await createFullFixture({
      workstationNature: 'INITIAL',
      aql: 99,
      cmLevel: 100
    });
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
    await grantAllFourStandardVisas(repo, recruit.id, sheet.id);

    const snapshot = await repo.finalizeProductionQualificationDecision(
      {
        recrueId: recruit.id,
        decisionProduction: 'QUALIFIEE_PRODUCTION',
        commentaire: 'Qualification accordée sous suivi renforcé',
        estDerogation: true,
        motifDerogation: 'Critères bloquants 100 % conformes, coaching productivité planifié',
        dureeDerogationJours: 7
      },
      RFM_USER
    );

    const model = buildPassportViewModelFromSnapshot({
      snapshot,
      allSnapshotsForRecruit: [snapshot]
    });

    expect(model.sectionF_Decision.derogation?.estDerogation).toBe(true);
    expect(model.sectionF_Decision.derogation?.dureeJours).toBe(7);
    expect(model.sectionF_Decision.differencePropositionVsDecision.hasDifference).toBe(true);

    const html = renderToStaticMarkup(
      React.createElement(QualificationPassportDocument, { model, lang: 'fr' })
    );
    expect(html).toContain('Dérogation formelle enregistrée');
    expect(html).toContain('Critères bloquants 100 % conformes, coaching productivité planifié');
    expect(html).toContain('7 j');
    expect(html).toContain('Écart tracé');
  });

  it('13. Affiche NON_QUALIFIEE avec motif obligatoire, plan d’action et prolongation', async () => {
    const { repo, recruit } = await createFullFixture({ cmLevel: 50 });

    const snapshot = await repo.finalizeProductionQualificationDecision(
      {
        recrueId: recruit.id,
        decisionProduction: 'NON_QUALIFIEE',
        motifRefus: 'Critères bloquants sécurité non atteints (50%)',
        planAction: 'Reprendre atelier insertion bornes et contrôle visuel pendant 14 jours',
        prolongationJours: 14,
        commentaire: 'Reprise accompagnée obligatoire avant nouvelle présentation.'
      },
      RFM_USER
    );

    const model = buildPassportViewModelFromSnapshot({
      snapshot,
      allSnapshotsForRecruit: [snapshot]
    });

    expect(model.sectionF_Decision.decisionHumaine.decision).toBe('NON_QUALIFIEE');
    expect(model.sectionF_Decision.planActionSiNonQualifiee?.prolongationJours).toBe(14);

    const html = renderToStaticMarkup(
      React.createElement(QualificationPassportDocument, { model, lang: 'fr' })
    );
    expect(html).toContain('Critères bloquants sécurité non atteints (50%)');
    expect(html).toContain('Reprendre atelier insertion bornes et contrôle visuel pendant 14 jours');
    expect(html).toContain('+14 j');
  });

  it('14. Affiche les visas OBSOLETE et REVOQUE avec la mention « Visas de démonstration non authentifiés » et sans signature manuscrite ni cachet', async () => {
    const { repo, recruit, sheet } = await createFullFixture();

    // 1. Apposer un visa formateur puis le révoquer
    const vForm1 = await repo.recordRoleValidation(
      {
        recrueId: recruit.id,
        objetType: 'CARRE_MAGIQUE',
        objetId: sheet.id,
        typeValidation: 'VISA_FORMATEUR_CARRE_MAGIQUE',
        decision: 'ACCORDE',
        commentaire: 'Premier visa'
      },
      TRAINER_USER
    );
    await repo.revokeRoleValidation(vForm1.id, 'Erreur de saisie corrigée', QUALITY_USER);

    // 2. Apposer un visa Shift Leader puis modifier la feuille pour le rendre OBSOLETE
    await repo.recordRoleValidation(
      {
        recrueId: recruit.id,
        objetType: 'QUALIFICATION_DOSSIER',
        objetId: recruit.id,
        typeValidation: 'VISA_SHIFT_LEADER',
        decision: 'ACCORDE',
        commentaire: 'Visa avant mise à jour'
      },
      SHIFT_LEADER_USER
    );
    const liveSheet = await repo.getCarreMagiqueSheet(recruit.id);
    liveSheet.suiviJours[0].nombreDefauts = 1;
    await repo.saveCarreMagiqueSheet(liveSheet, TRAINER_USER);

    // 3. Re-signer tous les visas valides
    await grantAllFourStandardVisas(repo, recruit.id, sheet.id);

    const snapshot = await repo.finalizeProductionQualificationDecision(
      {
        recrueId: recruit.id,
        decisionProduction: 'QUALIFIEE_PRODUCTION',
        commentaire: 'Visas complets avec historique révoqué et obsolète'
      },
      RFM_USER
    );

    const model = buildPassportViewModelFromSnapshot({
      snapshot,
      allSnapshotsForRecruit: [snapshot]
    });

    const statuses = model.sectionG_Visas.items.map((v) => v.statut);
    expect(statuses).toContain('ACTIF');
    expect(statuses).toContain('REVOQUE');
    expect(statuses).toContain('OBSOLETE');

    const html = renderToStaticMarkup(
      React.createElement(QualificationPassportDocument, { model, lang: 'fr' })
    );
    expect(html).toContain(PASSPORT_DEMO_VISAS_NOTICE.fr);
    expect(html).toContain('RÉVOQUÉ');
    expect(html).toContain('OBSOLÈTE');
    expect(html).toContain('ACTIF');
    expect(html.toLowerCase()).not.toContain('signature manuscrite');
    expect(html.toLowerCase()).not.toContain('cachet officiel');
  });

  it('15. Courbe d’apprentissage : aucun point inventé, aucune date du jour, message honnête si historique insuffisant', () => {
    const emptyCurve = buildLearningCurveModel([], []);
    expect(emptyCurve.hasEnoughData).toBe(false);
    expect(emptyCurve.rows).toHaveLength(0);
    expect(emptyCurve.insufficientHistoryMessageFr).toBe(PASSPORT_INSUFFICIENT_CURVE_NOTICE.fr);

    const singlePointCurve = buildLearningCurveModel(
      [
        {
          date: '2026-10-12',
          source: 'CARRE_MAGIQUE',
          libelleFr: 'Point unique',
          libelleEn: 'Single point',
          libelleAr: 'نقطة وحيدة',
          scoreCarreMagiquePourcent: 75,
          scorePratiquePourcent: null,
          completudePourcent: 50,
          nombreDefautsJour: 0
        }
      ],
      []
    );
    expect(singlePointCurve.hasEnoughData).toBe(false);
    expect(singlePointCurve.rows).toHaveLength(1);

    const todayIso = new Date().toISOString().slice(0, 10);
    expect(singlePointCurve.rows.some((r) => r.date === todayIso)).toBe(false);

    const html = renderToStaticMarkup(
      React.createElement(PassportLearningCurve, { curve: singlePointCurve, lang: 'fr' })
    );
    expect(html).toContain(PASSPORT_INSUFFICIENT_CURVE_NOTICE.fr);
    expect(html).not.toContain('<svg');
  });

  it('16. Courbe d’apprentissage : conserve les vraies valeurs 0% et représente les absences d’évaluation par des trous (null) jamais convertis en 0', () => {
    const observations: PassportLearningObservation[] = [
      {
        date: '2026-10-10',
        source: 'CARRE_MAGIQUE',
        libelleFr: 'J+5',
        libelleEn: 'D+5',
        libelleAr: 'ي+5',
        scoreCarreMagiquePourcent: 0, // Vrai zéro !
        scorePratiquePourcent: null, // Non évalué -> trou
        completudePourcent: 25,
        nombreDefautsJour: 2
      },
      {
        date: '2026-10-18',
        source: 'EXERCICE_PRATIQUE',
        libelleFr: 'Exercice pratique',
        libelleEn: 'Practical',
        libelleAr: 'عملي',
        scoreCarreMagiquePourcent: null, // Trou sur série Carré Magique
        scorePratiquePourcent: 75,
        completudePourcent: null,
        nombreDefautsJour: null
      },
      {
        date: '2026-10-28',
        source: 'CARRE_MAGIQUE',
        libelleFr: 'J+28',
        libelleEn: 'D+28',
        libelleAr: 'ي+28',
        scoreCarreMagiquePourcent: 100,
        scorePratiquePourcent: 100,
        completudePourcent: 100,
        nombreDefautsJour: 0
      }
    ];

    const curve = buildLearningCurveModel(observations, []);
    expect(curve.hasEnoughData).toBe(true);
    expect(curve.rows).toHaveLength(3);
    expect(curve.rows[0].scoreCarreMagiquePourcent).toBe(0);
    expect(curve.rows[0].scorePratiquePourcent).toBeNull();
    expect(curve.rows[1].scoreCarreMagiquePourcent).toBeNull();
    expect(curve.rows[1].scorePratiquePourcent).toBe(75);
    expect(curve.series.carreMagique.validPointsCount).toBe(2);

    const html = renderToStaticMarkup(
      React.createElement(PassportLearningCurve, { curve, lang: 'fr' })
    );
    expect(html).toContain('<svg');
    expect(html).toContain('0%');
    expect(html).toContain('75%');
    expect(html).toContain('100%');
    expect(html).toContain('<table');
    expect(html).toContain('<th scope="col"');
    expect(html).toContain('—');
  });

  it('17 & 18. Gère les observations longues sans troncature et la cohérence FR / EN / AR (RTL en arabe, commentaires libres restitués tels quels)', async () => {
    const { repo, recruit, sheet } = await createFullFixture();
    await grantAllFourStandardVisas(repo, recruit.id, sheet.id);

    const longVerbatimComment =
      'Observation détaillée terrain : l’opérateur maîtrise le pas d’enrubannage sur faisceau PSA L4, respecte le contrôle visuel des clips et l’ergonomie du poste sans aucun défaut sur la deuxième quinzaine de suivi prolongé.';

    const snapshot = await repo.finalizeProductionQualificationDecision(
      {
        recrueId: recruit.id,
        decisionProduction: 'QUALIFIEE_PRODUCTION',
        commentaire: longVerbatimComment
      },
      RFM_USER
    );

    const model = buildPassportViewModelFromSnapshot({
      snapshot,
      allSnapshotsForRecruit: [snapshot]
    });

    const htmlFr = renderToStaticMarkup(
      React.createElement(QualificationPassportDocument, { model, lang: 'fr' })
    );
    const htmlEn = renderToStaticMarkup(
      React.createElement(QualificationPassportDocument, { model, lang: 'en' })
    );
    const htmlAr = renderToStaticMarkup(
      React.createElement(QualificationPassportDocument, { model, lang: 'ar' })
    );

    expect(htmlFr).toContain('Passeport Individuel de Qualification Opérateur');
    expect(htmlEn).toContain('Individual Operator Qualification Passport');
    expect(htmlAr).toContain('جواز التأهيل الفردي للعامل');
    expect(htmlAr).toContain('dir="rtl"');
    expect(htmlFr).toContain('dir="ltr"');

    // Commentaire long libre restitué intégralement et sans traduction automatique dans les 3 langues
    expect(htmlFr).toContain(longVerbatimComment);
    expect(htmlEn).toContain(longVerbatimComment);
    expect(htmlAr).toContain(longVerbatimComment);
    expect(htmlFr).toContain('passport-wrap-text');
  });

  it('19. Zone imprimable sans contrôles interactifs, détection incohérence technique, export/restauration v6 (26 collections) inchangés', async () => {
    const { repo, recruit, sheet } = await createFullFixture({ withDatedCriteria: true });
    await grantAllFourStandardVisas(repo, recruit.id, sheet.id);

    const snapshot = await repo.finalizeProductionQualificationDecision(
      {
        recrueId: recruit.id,
        decisionProduction: 'QUALIFIEE_PRODUCTION',
        commentaire: 'Instantané intègre pour test export/restore'
      },
      RFM_USER
    );

    // 1. Schéma v10 / 35 collections
    expect(STORAGE_SCHEMA_VERSION).toBe(10);
    expect(PERSISTED_COLLECTIONS).toHaveLength(35);

    // 2. Zone imprimable strictement dépourvue de boutons, selects, inputs ou textareas
    const model = buildPassportViewModelFromSnapshot({
      snapshot,
      allSnapshotsForRecruit: [snapshot]
    });
    const html = renderToStaticMarkup(
      React.createElement(QualificationPassportDocument, { model, lang: 'fr' })
    );
    expect(html).toContain('id="qualification-passport-printable"');
    expect(html).not.toMatch(/<button[\s>]/i);
    expect(html).not.toMatch(/<select[\s>]/i);
    expect(html).not.toMatch(/<input[\s>]/i);
    expect(html).not.toMatch(/<textarea[\s>]/i);
    expect(html).toContain(PASSPORT_TECHNICAL_HASH_NOTICE.fr);

    // 3. Détection d'incohérence technique sans altération de l'instantané
    const tampered: QualificationDecisionSnapshot = {
      ...snapshot,
      carreMagiqueSnapshot: {
        ...snapshot.carreMagiqueSnapshot,
        scoreGlobalPourcent: 12
      }
    };
    const tamperedBeforeStr = JSON.stringify(tampered);
    const tamperedCheck = verifyQualificationSnapshotIntegrity(tampered);
    expect(tamperedCheck.isTechnicallyCoherent).toBe(false);
    expect(tamperedCheck.hashMatches).toBe(false);
    expect(tamperedCheck.warningTitleFr).toBe(PASSPORT_INTEGRITY_WARNING_TITLE.fr);
    expect(JSON.stringify(tampered)).toBe(tamperedBeforeStr);

    const tamperedModel = buildPassportViewModelFromSnapshot({
      snapshot: tampered,
      allSnapshotsForRecruit: [tampered]
    });
    const tamperedHtml = renderToStaticMarkup(
      React.createElement(QualificationPassportDocument, { model: tamperedModel, lang: 'fr' })
    );
    expect(tamperedHtml).toContain(PASSPORT_INTEGRITY_WARNING_TITLE.fr);

    // 4. Export et restauration de snapshot v10 : le passeport produit reste identique
    const dbSnapshot = await repo.createDatabaseSnapshot(ADMIN_USER);
    expect(dbSnapshot.schemaVersion).toBe(10);

    const freshStorage = new MemoryStorage();
    const restoredRepo = new StorageRepository(freshStorage);
    await restoredRepo.restoreDatabaseSnapshot(dbSnapshot, ADMIN_USER);

    const restoredSnaps = await restoredRepo.getQualificationDecisionSnapshots(recruit.id);
    expect(restoredSnaps).toHaveLength(1);
    const restoredModel = buildPassportViewModelFromSnapshot({
      snapshot: restoredSnaps[0],
      allSnapshotsForRecruit: restoredSnaps
    });
    expect(restoredModel).toEqual(model);
  });

  it('20. Rétrocompatibilité des instantanés Phase 3A sans champs optionnels Phase 3B et variante A4 Paysage', async () => {
    const { repo, recruit, sheet } = await createFullFixture();
    await grantAllFourStandardVisas(repo, recruit.id, sheet.id);

    const snapshot = await repo.finalizeProductionQualificationDecision(
      {
        recrueId: recruit.id,
        decisionProduction: 'QUALIFIEE_PRODUCTION',
        commentaire: 'Compatibilité v6 ascendante'
      },
      RFM_USER
    );

    // Simuler un instantané v6 créé avant Phase 3B (sans champs optionnels additifs)
    const legacyV6Snap: QualificationDecisionSnapshot = {
      ...snapshot,
      siteNom: undefined,
      periodeParcoursSnapshot: undefined,
      carreMagiqueSnapshot: {
        ...snapshot.carreMagiqueSnapshot,
        scorePhase1Sur1: undefined,
        scorePhase2Sur1: undefined,
        scorePhase3Sur1: undefined,
        observationsChronologiques: undefined
      }
    };

    const legacyModel = buildPassportViewModelFromSnapshot({
      snapshot: legacyV6Snap,
      allSnapshotsForRecruit: [legacyV6Snap]
    });
    expect(legacyModel.mode).toBe('SNAPSHOT_FINAL');
    expect(legacyModel.sectionE_SuiviCarreMagique.learningCurve.hasEnoughData).toBe(false);

    const htmlLandscape = renderToStaticMarkup(
      React.createElement(QualificationPassportDocument, {
        model: legacyModel,
        lang: 'fr',
        orientation: 'LANDSCAPE'
      })
    );
    expect(htmlLandscape).toContain('passport-sheet-landscape');
    expect(htmlLandscape).toContain(PASSPORT_INSUFFICIENT_CURVE_NOTICE.fr);
    expect(htmlLandscape).not.toMatch(/<button[\s>]/i);
  });
});
