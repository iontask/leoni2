/**
 * LEONI QualiTrack - Moteur Métier de Validation de la Qualification (Phase 3A)
 *
 * - Supprime toute donnée fabriquée (`tauxRespectAQL || 98`, `joursSuiviCompletes >= 20`,
 *   dates figées `'2026-10-24'` / `'2026-10-18'`).
 * - Expose `DEFAULT_VALIDATION_RIGHTS` normalisée avec règles par action (v1 provisoire LEONI).
 * - Fournit la planification pure de la requalification 90J (date de référence injectable).
 * - Consolide le coffre-fort d'audit en incluant les `RoleValidationRecord` et `QualificationDecisionSnapshot`.
 */

import {
  AuditEvidenceBundle,
  AuditLog,
  CarreMagiqueSheet,
  DEMO_VISA_NOTICE,
  DecisionValidationResult,
  DocumentRequirement,
  GestureEvaluationReport,
  PracticalExerciseAttempt,
  QualificationDecisionSnapshot,
  Recruit,
  Requalification90JRecord,
  RoleValidationRecord,
  ValidationRightsMatrix,
  ValidationRightsRule,
  Workstation
} from '../types';
import { AssignmentRecommendationEngine } from './assignmentRecommendationEngine';
import {
  QualificationEligibilityEngine,
  normalizeValidationRightsMatrix
} from './qualificationEligibilityEngine';

export const DEFAULT_VALIDATION_RIGHTS: ValidationRightsMatrix = normalizeValidationRightsMatrix({
  initial: {
    workstationNature: 'INITIAL',
    rolesHabilitesDecisionFinale: ['RESPONSABLE_PRODUCTION', 'QUALITE', 'ADMIN'],
    rolesHabilitesVisaQualite: ['QUALITE', 'ADMIN'],
    rolesHabilitesVisaProduction: ['RESPONSABLE_PRODUCTION', 'ADMIN'],
    rolesHabilitesDerogation: ['RESPONSABLE_PRODUCTION', 'QUALITE', 'REFERENT_LEARNING', 'ADMIN'],
    exigerControleFormateur: true,
    exigerControleAQL: true,
    exigerControleShiftLeader: true,
    dureeMaximaleDerogationJours: 14
  },
  critique: {
    workstationNature: 'CRITIQUE',
    rolesHabilitesDecisionFinale: ['RESPONSABLE_PRODUCTION', 'QUALITE', 'ADMIN'],
    rolesHabilitesVisaQualite: ['QUALITE', 'ADMIN'],
    rolesHabilitesVisaProduction: ['RESPONSABLE_PRODUCTION', 'ADMIN'],
    rolesHabilitesDerogation: ['RESPONSABLE_PRODUCTION', 'QUALITE', 'ADMIN'],
    exigerControleFormateur: true,
    exigerControleAQL: true,
    exigerControleShiftLeader: true,
    dureeMaximaleDerogationJours: 7
  },
  versionMatrice: 1,
  statutMatrice: 'PROVISOIRE_A_VALIDER_LEONI',
  derniereMiseAJour: '2026-10-24T08:00:00Z',
  modifieParNom: 'Omar Ouazzani (Référent Learning)'
});

export class QualificationEngine {
  /**
   * Vérifie les prérequis opérationnels de façon stricte (zéro fallback fabriqué).
   * Pour l'évaluation complète Phase 3A (empreintes, co-validations, visas formalisés),
   * utiliser `QualificationEligibilityEngine.evaluate(...)`.
   */
  public static evaluatePrerequisites(
    recruit: Recruit,
    sheet: CarreMagiqueSheet | null,
    evaluation: DecisionValidationResult | null,
    rule: ValidationRightsRule,
    workstation?: Workstation,
    roleValidations: RoleValidationRecord[] = [],
    practicalAttempts: PracticalExerciseAttempt[] = [],
    referenceDateIso?: string
  ): {
    canQualify: boolean;
    blockersFr: string[];
    blockersAr: string[];
    formateurOk: boolean;
    aqlOk: boolean;
    shiftLeaderOk: boolean;
    scoresOk: boolean;
    missingDataFr: string[];
  } {
    const syntheticMatrix = normalizeValidationRightsMatrix({
      initial: rule.workstationNature === 'INITIAL' ? rule : DEFAULT_VALIDATION_RIGHTS.initial,
      critique: rule.workstationNature === 'CRITIQUE' ? rule : DEFAULT_VALIDATION_RIGHTS.critique
    });

    const eligibility = QualificationEligibilityEngine.evaluate({
      recruit,
      workstation: workstation || null,
      carreMagiqueSheet: sheet,
      practicalAttempts,
      roleValidations,
      rightsMatrix: syntheticMatrix,
      referenceDateIso: referenceDateIso || new Date().toISOString()
    });

    const formateurVisa = eligibility.visasRequis.find(
      (v) => v.action === 'VISA_FORMATEUR_CARRE_MAGIQUE'
    );
    const shiftVisa = eligibility.visasRequis.find((v) => v.action === 'VISA_SHIFT_LEADER');
    const aqlItem = eligibility.prerequis.find((p) => p.code === 'CONTROLE_AQL');

    const formateurOk = !rule.exigerControleFormateur || formateurVisa?.statutEffectif === 'ACCORDE';
    const aqlOk = !rule.exigerControleAQL || aqlItem?.statut === 'SATISFAIT';
    const shiftLeaderOk = !rule.exigerControleShiftLeader || shiftVisa?.statutEffectif === 'ACCORDE';

    const scoresOk = Boolean(
      evaluation &&
        evaluation.criteresNonEvaluesCount === 0 &&
        evaluation.criteresBloquantsNOK.length === 0 &&
        evaluation.scoreTotalPourcent >= 70
    );

    const blockersFr = [
      ...eligibility.donneesManquantes.map((d) => d.detailsFr),
      ...eligibility.pointsBloquants.map((b) => b.detailsFr)
    ];
    const blockersAr = [
      ...eligibility.donneesManquantes.map((d) => d.detailsAr),
      ...eligibility.pointsBloquants.map((b) => b.detailsAr)
    ];

    return {
      canQualify: eligibility.canQualifyProduction,
      blockersFr,
      blockersAr,
      formateurOk,
      aqlOk,
      shiftLeaderOk,
      scoresOk,
      missingDataFr: eligibility.donneesManquantes.map((d) => d.detailsFr)
    };
  }

  /**
   * Calcule les échéances et le statut de la requalification à 90 jours.
   * Date de référence injectable (`referenceDateIso`) : aucune date en dur.
   */
  public static calculateRequalification90J(
    recruit: Recruit,
    qualificationDateIso?: string,
    existingRecord?: Requalification90JRecord,
    referenceDateIso?: string
  ): Requalification90JRecord {
    const refIso = referenceDateIso || new Date().toISOString();
    const today = refIso.slice(0, 10);
    const rawQualifDate =
      qualificationDateIso ||
      recruit.dateQualification ||
      recruit.visaProductionDate ||
      today;
    const qualifDay = rawQualifDate.slice(0, 10);

    const qualifMs = Date.parse(`${qualifDay}T00:00:00Z`);
    const safeQualifMs = Number.isFinite(qualifMs) ? qualifMs : Date.parse(`${today}T00:00:00Z`);
    const targetMs = safeQualifMs + 90 * 24 * 60 * 60 * 1000;
    const targetDate = new Date(targetMs).toISOString().split('T')[0];

    const currentMs = Date.parse(`${today}T00:00:00Z`);
    const joursRestants = Math.round((targetMs - currentMs) / (24 * 60 * 60 * 1000));

    let statut: Requalification90JRecord['statut'] = 'A_VENIR';
    if (existingRecord?.statut === 'VALIDE' || existingRecord?.statut === 'RETROGRADE') {
      statut = existingRecord.statut;
    } else if (joursRestants <= 0) {
      statut = 'A_EVALUER';
    } else if (joursRestants <= 15) {
      statut = 'RAPPEL_15J';
    } else {
      statut = 'A_VENIR';
    }

    return {
      id: existingRecord?.id || `req90-${recruit.id}`,
      recrueId: recruit.id,
      matricule: recruit.matricule || 'EN_ATTENTE_SAP',
      nom: recruit.nom,
      prenom: recruit.prenom,
      workstationCode: recruit.ligneAffectation ? `PST-${recruit.ligneAffectation}` : 'NON_AFFECTE',
      workstationIntitule: recruit.typologiePoste || 'Poste non précisé',
      dateDebut90J: qualifDay,
      dateEcheance90J: targetDate,
      joursRestants,
      statut,
      scoreRequalification: existingRecord?.scoreRequalification || 0,
      criteresR1aR7Statuts: existingRecord?.criteresR1aR7Statuts || {
        R1: 'NON_EVALUE',
        R2: 'NON_EVALUE',
        R3: 'NON_EVALUE',
        R4: 'NON_EVALUE',
        R5: 'NON_EVALUE',
        R6: 'NON_EVALUE',
        R7: 'NON_EVALUE'
      },
      decisionRequalification: existingRecord?.decisionRequalification,
      evalueParMatricule: existingRecord?.evalueParMatricule,
      evalueParNom: existingRecord?.evalueParNom,
      dateEvaluation: existingRecord?.dateEvaluation,
      observations: existingRecord?.observations
    };
  }

  /**
   * Consolide en un coffre-fort d'audit unifié toutes les preuves pour l'auditeur.
   * Zéro date fabriquée, zéro visa inventé.
   */
  public static bundleAuditEvidence(
    recruit: Recruit,
    sheet: CarreMagiqueSheet | null,
    evaluation: DecisionValidationResult | null,
    gestureReport: GestureEvaluationReport | null,
    requirements: DocumentRequirement[],
    logs: AuditLog[],
    practicalAttempts: PracticalExerciseAttempt[] = [],
    referenceDateIso?: string,
    roleValidations: RoleValidationRecord[] = [],
    decisionSnapshots: QualificationDecisionSnapshot[] = []
  ): AuditEvidenceBundle {
    const documentsDossier = requirements.map((req) => {
      const doc = recruit.documents ? recruit.documents[req.code] : undefined;
      return {
        code: req.code,
        libelleFr: req.libelleFr,
        depose: Boolean(doc),
        nomFichier: doc?.nomFichier,
        tailleKo: doc?.tailleKo,
        dateDepot: doc?.dateDepot
      };
    });

    const historiqueVisas: AuditEvidenceBundle['historiqueVisas'] = [];

    // 1. Priorité aux enregistrements formalisés Phase 3A (`RoleValidationRecord`)
    const recruitValidations = roleValidations
      .filter((rv) => rv.recrueId === recruit.id)
      .sort((a, b) => b.dateValidation.localeCompare(a.dateValidation));

    for (const rv of recruitValidations) {
      historiqueVisas.push({
        titre: `${rv.typeValidation} (${rv.decision} — ${rv.statutCourant})`,
        role: rv.roleSimuleUtilise,
        signataire: `${rv.utilisateurSimuleNom} (${rv.matriculeSimule})`,
        horodatage: rv.dateValidation,
        codePersonnel: rv.mentionDemonstration || DEMO_VISA_NOTICE.fr,
        statutCourant: rv.statutCourant,
        decision: rv.decision
      });
    }

    // 2. Fallback historique en lecture seule (uniquement si aucun enregistrement formalisé n'existe)
    if (recruitValidations.length === 0) {
      if (sheet?.visas) {
        Object.values(sheet.visas).forEach((v) => {
          if (v.estSigne && v.signeParNom) {
            historiqueVisas.push({
              titre: `${v.titreFr} (Historique)`,
              role: v.role,
              signataire: v.signeParNom,
              horodatage: v.dateSignature || 'Date non renseignée',
              codePersonnel: DEMO_VISA_NOTICE.fr
            });
          }
        });
      }

      if (recruit.visaQualite && recruit.visaQualitePar) {
        historiqueVisas.push({
          titre: 'Visa Direction Qualité (Historique — Démonstration)',
          role: 'QUALITE',
          signataire: recruit.visaQualitePar,
          horodatage: recruit.visaQualiteDate || 'Date non renseignée',
          codePersonnel: DEMO_VISA_NOTICE.fr
        });
      }

      if (recruit.visaProduction && recruit.visaProductionPar) {
        historiqueVisas.push({
          titre: 'Visa Responsable Fabrication (Historique — Démonstration)',
          role: 'RESPONSABLE_PRODUCTION',
          signataire: recruit.visaProductionPar,
          horodatage: recruit.visaProductionDate || 'Date non renseignée',
          codePersonnel: DEMO_VISA_NOTICE.fr
        });
      }
    }

    const auditLogsRecrue = logs.filter(
      (l) =>
        l.entiteId === recruit.id ||
        (sheet && l.entiteId === sheet.id) ||
        l.details.includes(recruit.cin)
    );

    const refIso = referenceDateIso || new Date().toISOString();
    const validatedStructured = AssignmentRecommendationEngine.getRecruitValidatedFamilies(
      recruit.id,
      practicalAttempts,
      refIso
    );
    const derniereDateValidation = validatedStructured
      .map((item) => item.attempt.dateCloture || item.attempt.horodatageDerniereModification)
      .filter(Boolean)
      .sort()
      .reverse()[0];

    const legacyGestureIsPositive = Boolean(
      gestureReport && gestureReport.resultatFinal === 'VALIDE'
    );
    const hasLegacyPositiveProof = Boolean(
      recruit.testPratiqueValide || legacyGestureIsPositive
    );

    let pointsPreuves = 0;
    const maxPoints = 5;

    const mandatoryDocs = requirements.filter((r) => r.estObligatoire);
    const mandatoryDeposits = mandatoryDocs.filter(
      (r) => recruit.documents && recruit.documents[r.code]
    );
    if (mandatoryDocs.length > 0 && mandatoryDeposits.length === mandatoryDocs.length) {
      pointsPreuves += 1;
    }

    if (recruit.ecoleValidee && (recruit.ecoleJoursValides || 0) >= 5) {
      pointsPreuves += 1;
    }

    if (
      sheet &&
      (recruit.joursSuiviCompletes || 0) >= 28 &&
      evaluation &&
      evaluation.criteresNonEvaluesCount === 0
    ) {
      pointsPreuves += 1;
    }

    if (validatedStructured.length > 0) {
      pointsPreuves += 1;
    }

    const activeFormalizedVisasCount = recruitValidations.filter(
      (rv) => rv.statutCourant === 'ACTIF' && rv.decision === 'ACCORDE'
    ).length;
    if (activeFormalizedVisasCount >= 3) {
      pointsPreuves += 1;
    }

    const indiceCompletude = Math.round((pointsPreuves / maxPoints) * 100);

    return {
      recrue: recruit,
      decisionSnapshots: decisionSnapshots.filter((s) => s.recrueId === recruit.id),
      roleValidations: recruitValidations,
      ficheCarreMagique: sheet || undefined,
      evaluationCarreMagique: evaluation || undefined,
      rapportGesteIA: gestureReport || undefined,
      preuvesPratiquesStructurees: {
        tentativesValidesCount: validatedStructured.length,
        famillesValidees: validatedStructured.map((v) => v.family),
        derniereDateValidation,
        statutGrilles: 'BROUILLON_A_VALIDER_LEONI'
      },
      preuvesPratiquesHistoriques: {
        hasLegacyBooleanValide: Boolean(recruit.testPratiqueValide),
        hasLegacyGestureReport: Boolean(gestureReport),
        legacyGestureResultat: gestureReport?.resultatFinal,
        estPreuvePositiveHistorique: hasLegacyPositiveProof,
        noteCompatibiliteTemporaire:
          'Traces historiques en lecture seule : elles ne se substituent jamais aux exercices pratiques structurés ni aux visas formalisés Phase 3A.'
      },
      documentsDossier,
      parcoursEcole: {
        joursValides: recruit.ecoleJoursValides || 0,
        dureeRequise: 5,
        noteTheorie: recruit.ecoleScoreTheorie,
        notePratique: recruit.ecoleScorePratique,
        validee: recruit.ecoleValidee || false,
        dateValidation: recruit.dateValidationEcole
      },
      historiqueVisas,
      journalAuditAssocie: auditLogsRecrue,
      indiceCompletudePreuves: indiceCompletude,
      tempsRechercheEstimeSecondes: 8
    };
  }
}
