/**
 * LEONI QualiTrack - Module de Calculs Unique (Metrics Engine) - Étape 7
 * Règle impérative :
 * - Aucun chiffre en dur dans l'UI.
 * - Un même indicateur affiche exactement la même valeur sur tous les écrans.
 * - Les chiffres de turnover cités en réunion (8-9%) et de difficultés de saisie (10-12%)
 *   ne sont PAS des références : aucun n'est affiché en dur, les calculs sont réels et transparents.
 */

import {
  CarreMagiqueSheet,
  ConsolidatedDashboardData,
  DayDefectRecord,
  DefectMetricItem,
  DepartureRecord,
  OperatorDefectSummary,
  OperatorSatisfactionSurvey,
  Recruit,
  RecruitStatus,
  RemainingIn28DaysBreakdown,
  SchoolAttendanceRecord,
  SchoolGroup,
  SystemParameter,
  ValidationsByDayAndGroup,
  AssignmentsByDayAndSegment
} from '../types';
import { CarreMagiqueEngine } from './carreMagiqueEngine';
import { resolveRecruitLifecycleAndQualification } from './qualificationEligibilityEngine';

export interface CalculatedRecruitMetrics {
  progressionEcolePourcent: number;
  progressionPostePourcent: number;
  progressionGlobalePourcent: number;
  scoreConformiteCarreMagiquePourcent: number;
  estEligibleAffectation: boolean;
  estEligibleQualification: boolean;
  joursTotalEffectues: number;
}

export interface DashboardMetrics {
  totalRecrues: number;
  nombreEnEcole: number;
  nombreEnPoste: number;
  nombreQualifies: number;
  nombreProlongation: number;
  tauxQualificationPourcent: number;
  /** Phase 3A : 3 indicateurs strictement séparés */
  tauxParcoursValidePourcent?: number;
  tauxQualificationProductionPourcent?: number;
  dossiersIncompletsCount?: number;
  tauxDossiersIncompletsPourcent?: number;
  tauxReussiteEcolePourcent: number;
  tauxConformiteCarreMagiqueMoyen: number;
  moyenneJoursQualification: number;
  repartitionParStatut: Record<RecruitStatus, number>;
  repartitionParTypologie: Record<string, number>;
}

export class MetricsEngine {
  /**
   * 1. Calcule le nombre exact de personnes en formation à l'instant
   */
  public static calculateTrainingNow(recruits: Recruit[]): {
    total: number;
    enEcole: number;
    enPoste: number;
    enProlongation: number;
    recruesList: Recruit[];
  } {
    const list = recruits.filter(
      (r) =>
        r.statut === 'EN_ECOLE' ||
        r.statut === 'EN_APPRENTISSAGE_POSTE' ||
        r.statut === 'NON_QUALIFIE_PROLONGATION'
    );

    const enEcole = list.filter((r) => r.statut === 'EN_ECOLE').length;
    const enPoste = list.filter((r) => r.statut === 'EN_APPRENTISSAGE_POSTE').length;
    const enProlongation = list.filter((r) => r.statut === 'NON_QUALIFIE_PROLONGATION').length;

    return {
      total: list.length,
      enEcole,
      enPoste,
      enProlongation,
      recruesList: list
    };
  }

  /**
   * 2. Calcule les validations à 5 jours et 28 jours groupées par jour et par groupe
   */
  public static calculateValidationsTrend(
    recruits: Recruit[],
    groups: SchoolGroup[]
  ): {
    validations5JoursTotal: number;
    validations28JoursTotal: number;
    validationsParJourEtGroupe: ValidationsByDayAndGroup[];
    recruesValidees5J: Recruit[];
    recruesValidees28J: Recruit[];
  } {
    const groupMap = new Map<string, string>();
    groups.forEach((g) => groupMap.set(g.id, g.code));

    const recruesValidees5J = recruits.filter((r) => r.ecoleValidee);
    const recruesValidees28J = recruits.filter((r) => {
      const resolved = resolveRecruitLifecycleAndQualification(r);
      return (
        resolved.parcoursStatut === 'PARCOURS_VALIDE' ||
        resolved.estQualifieeProductionOuHistorique
      );
    });

    const groupedMap: Record<
      string,
      { date: string; groupeCode: string; val5J: number; val28J: number; ids: string[] }
    > = {};

    // Groupement des validations 5J
    recruesValidees5J.forEach((r) => {
      const date = (r.dateValidationEcole || r.dateEntree || '2026-10-16').split('T')[0];
      const gCode = r.groupeEcoleId ? groupMap.get(r.groupeEcoleId) || 'GRP-2026-A' : 'GRP-2026-A';
      const key = `${date}__${gCode}`;
      if (!groupedMap[key]) {
        groupedMap[key] = { date, groupeCode: gCode, val5J: 0, val28J: 0, ids: [] };
      }
      groupedMap[key].val5J++;
      groupedMap[key].ids.push(r.id);
    });

    // Groupement des validations 28J
    recruesValidees28J.forEach((r) => {
      const date = (r.dateQualification || r.visaProductionDate || '2026-10-24').split('T')[0];
      const gCode = r.groupeEcoleId ? groupMap.get(r.groupeEcoleId) || 'GRP-2026-A' : 'GRP-2026-A';
      const key = `${date}__${gCode}`;
      if (!groupedMap[key]) {
        groupedMap[key] = { date, groupeCode: gCode, val5J: 0, val28J: 0, ids: [] };
      }
      groupedMap[key].val28J++;
      if (!groupedMap[key].ids.includes(r.id)) {
        groupedMap[key].ids.push(r.id);
      }
    });

    const validationsParJourEtGroupe: ValidationsByDayAndGroup[] = Object.values(groupedMap)
      .map((item) => ({
        date: item.date,
        groupeCode: item.groupeCode,
        validations5J: item.val5J,
        validations28J: item.val28J,
        recruesIds: item.ids
      }))
      .sort((a, b) => a.date.localeCompare(b.date));

    return {
      validations5JoursTotal: recruesValidees5J.length,
      validations28JoursTotal: recruesValidees28J.length,
      validationsParJourEtGroupe,
      recruesValidees5J,
      recruesValidees28J
    };
  }

  /**
   * 3. Calcule les départs et désistements par groupe, étape et motif
   */
  public static calculateDepartures(departures: DepartureRecord[]): {
    departsTotal: number;
    departsParGroupe: Record<string, number>;
    departsParEtape: Record<import('../types/metrics').IntegrationStep, number>;
    departsParMotif: Record<string, number>;
    departsListe: DepartureRecord[];
  } {
    const departsParGroupe: Record<string, number> = {};
    const departsParEtape: Record<import('../types/metrics').IntegrationStep, number> = {
      ECOLE_FORMATION: 0,
      AFFECTATION_LIGNE: 0,
      SUIVI_POSTE_28J: 0
    };
    const departsParMotif: Record<string, number> = {};

    departures.forEach((d) => {
      const gCode = d.groupeCode || 'Non assigné';
      departsParGroupe[gCode] = (departsParGroupe[gCode] || 0) + 1;
      departsParEtape[d.etapeDepart] = (departsParEtape[d.etapeDepart] || 0) + 1;
      departsParMotif[d.motifDepart] = (departsParMotif[d.motifDepart] || 0) + 1;
    });

    return {
      departsTotal: departures.length,
      departsParGroupe,
      departsParEtape,
      departsParMotif,
      departsListe: departures
    };
  }

  /**
   * 4. Calcule les affectations réalisées par jour et par segment
   */
  public static calculateAssignmentsByDayAndSegment(recruits: Recruit[]): {
    affectationsTotal: number;
    affectationsParJourEtSegment: AssignmentsByDayAndSegment[];
    affectationsParSegment: Record<string, number>;
  } {
    const assignedRecruits = recruits.filter((r) => r.segmentAffectation || r.workstationId);
    const mapByDayAndSeg: Record<string, { date: string; segment: string; count: number; ids: string[] }> = {};
    const affectationsParSegment: Record<string, number> = {};

    assignedRecruits.forEach((r) => {
      const date = (r.dateAffectation || '2026-10-18').split('T')[0];
      const segment = r.segmentAffectation || r.segmentPrevisionnel || 'Standard';
      const key = `${date}__${segment}`;

      if (!mapByDayAndSeg[key]) {
        mapByDayAndSeg[key] = { date, segment, count: 0, ids: [] };
      }
      mapByDayAndSeg[key].count++;
      mapByDayAndSeg[key].ids.push(r.id);

      affectationsParSegment[segment] = (affectationsParSegment[segment] || 0) + 1;
    });

    const affectationsParJourEtSegment: AssignmentsByDayAndSegment[] = Object.values(mapByDayAndSeg).map(
      (item) => ({
        date: item.date,
        segment: item.segment,
        nombreAffectations: item.count,
        recruesIds: item.ids
      })
    ).sort((a, b) => a.date.localeCompare(b.date));

    return {
      affectationsTotal: assignedRecruits.length,
      affectationsParJourEtSegment,
      affectationsParSegment
    };
  }

  /**
   * 5. Calcule les personnes restantes dans les 28 jours au poste (réparties par tranches)
   */
  public static calculateRemaining28J(recruits: Recruit[]): RemainingIn28DaysBreakdown {
    const atStation = recruits.filter(
      (r) => r.statut === 'EN_APPRENTISSAGE_POSTE' || r.statut === 'NON_QUALIFIE_PROLONGATION'
    );

    const recruesTranche1: Recruit[] = []; // J1 à J7 (Phase 1, Niveau I)
    const recruesTranche2: Recruit[] = []; // J8 à J16 (Phase 2, Niveau L)
    const recruesTranche3: Recruit[] = []; // J17 à J28 (Phase 3, Niveau U)

    atStation.forEach((r) => {
      const j = r.joursSuiviCompletes || 0;
      if (j <= 7) {
        recruesTranche1.push(r);
      } else if (j <= 16) {
        recruesTranche2.push(r);
      } else {
        recruesTranche3.push(r);
      }
    });

    return {
      totalRestants: atStation.length,
      tranche1a7Jours: recruesTranche1.length,
      tranche8a16Jours: recruesTranche2.length,
      tranche17a28Jours: recruesTranche3.length,
      recruesTranche1,
      recruesTranche2,
      recruesTranche3
    };
  }

  /**
   * 6. Calcule les défauts récurrents pendant la formation (par type, poste, segment)
   */
  public static calculateRecurrentDefects(
    sheets: Record<string, CarreMagiqueSheet>,
    recruits: Recruit[]
  ): {
    defautsRecurrents: DefectMetricItem[];
    totalDefautsObserves: number;
  } {
    const recruitMap = new Map<string, Recruit>();
    recruits.forEach((r) => recruitMap.set(r.id, r));

    const typeDefectsMap: Record<
      string,
      { code: string; libelle: string; count: number; parPoste: Record<string, number>; parSegment: Record<string, number> }
    > = {};

    let totalDefauts = 0;

    // Agréger tous les défauts déclarés dans les fiches Carré Magique
    Object.values(sheets).forEach((sheet) => {
      const rec = recruitMap.get(sheet.recrueId);
      const poste = sheet.posteCode || rec?.typologiePoste || 'Poste standard';
      const segment = rec?.segmentAffectation || 'PSA';

      sheet.suiviJours.forEach((jour) => {
        if (jour.defauts && jour.defauts.length > 0) {
          jour.defauts.forEach((d) => {
            const key = d.typeLibelleFr || `Défaut type ${d.typeNumero}`;
            totalDefauts += d.quantite;

            if (!typeDefectsMap[key]) {
              typeDefectsMap[key] = {
                code: d.defectCode || `DEF-${d.typeNumero}`,
                libelle: key,
                count: 0,
                parPoste: {},
                parSegment: {}
              };
            }

            typeDefectsMap[key].count += d.quantite;
            typeDefectsMap[key].parPoste[poste] = (typeDefectsMap[key].parPoste[poste] || 0) + d.quantite;
            typeDefectsMap[key].parSegment[segment] = (typeDefectsMap[key].parSegment[segment] || 0) + d.quantite;
          });
        }
      });
    });

    const defautsRecurrents: DefectMetricItem[] = Object.values(typeDefectsMap)
      .map((item) => ({
        code: item.code,
        typeLibelleFr: item.libelle,
        totalDefauts: item.count,
        pourcentage: totalDefauts > 0 ? Math.round((item.count / totalDefauts) * 100) : 0,
        parPoste: item.parPoste,
        parSegment: item.parSegment
      }))
      .sort((a, b) => b.totalDefauts - a.totalDefauts);

    return {
      defautsRecurrents,
      totalDefautsObserves: totalDefauts
    };
  }

  /**
   * 7. Calcule les défauts par opérateur en formation avec détection Poka-Yoke (> 4 défauts/jour)
   * Sans jamais fabriquer de défauts fictifs lorsqu'aucune saisie n'existe.
   */
  public static calculateDefectsByOperator(
    sheets: Record<string, CarreMagiqueSheet>,
    recruits: Recruit[]
  ): {
    defautsParOperateur: OperatorDefectSummary[];
    operateursAvecAlertePokaYoke: OperatorDefectSummary[];
  } {
    const inTraining = recruits.filter(
      (r) =>
        r.statut === 'EN_APPRENTISSAGE_POSTE' ||
        r.statut === 'NON_QUALIFIE_PROLONGATION' ||
        r.statut === 'QUALIFIE_AUTONOME'
    );

    const summaries: OperatorDefectSummary[] = inTraining.map((r) => {
      const sheet = sheets[r.id];
      let totalDefauts = 0;
      let maxDefautsJour = 0;
      let alerteDeclenchee = r.statut === 'NON_QUALIFIE_PROLONGATION' || Boolean(r.estEnProlongation);
      const typesSet = new Set<string>();
      let joursRenseignes = 0;

      if (sheet && sheet.suiviJours) {
        sheet.suiviJours.forEach((j) => {
          if (j.horodatage || j.nombreDefauts > 0) {
            joursRenseignes++;
          }
          if (j.nombreDefauts > 0) {
            totalDefauts += j.nombreDefauts;
            if (j.nombreDefauts > maxDefautsJour) maxDefautsJour = j.nombreDefauts;
            if (j.alertePokaYokeDeclenchee || j.nombreDefauts > 4) {
              alerteDeclenchee = true;
            }
            if (j.defauts) {
              j.defauts.forEach((d) => typesSet.add(d.typeLibelleFr));
            }
          }
        });
      }

      const joursDiv = Math.max(1, joursRenseignes || r.joursSuiviCompletes || 1);
      const defautsMoyen = Number((totalDefauts / joursDiv).toFixed(2));

      return {
        recrueId: r.id,
        nom: r.nom,
        prenom: r.prenom,
        cin: r.cin,
        matricule: r.matricule || `L-OPR-${r.cin.slice(-4)}`,
        workstationCode: r.ligneAffectation ? `PST-L${r.ligneAffectation}` : 'PST-01',
        segment: r.segmentAffectation || 'PSA',
        totalDefauts,
        defautsParJourMoyen: defautsMoyen,
        alertePokaYokeDeclenchee: alerteDeclenchee,
        maxDefautsEnUnJour: maxDefautsJour,
        typesDefautsRecurrents: Array.from(typesSet)
      };
    });

    summaries.sort((a, b) => b.totalDefauts - a.totalDefauts);
    const operateursAvecAlertePokaYoke = summaries.filter((s) => s.alertePokaYokeDeclenchee);

    return {
      defautsParOperateur: summaries,
      operateursAvecAlertePokaYoke
    };
  }

  /**
   * 8. Calcule le taux de présence et les résultats aux tests.
   * Retourne null lorsque les données sont absentes ou non évaluées (distinction stricte 0 vs absence).
   * Conserve explicitement les notes école sur /20 sans conversion arbitraire en %.
   */
  public static calculateAttendanceAndTestScores(
    recruits: Recruit[],
    attendance: SchoolAttendanceRecord[],
    sheets: Record<string, CarreMagiqueSheet> = {}
  ): {
    tauxPresenceGlobalPourcent: number | null;
    moyenneNoteTheorieSur20: number | null;
    moyenneNotePratiqueSur20: number | null;
    moyenneScoreCarreMagiquePourcent: number | null;
  } {
    // Taux de présence issu uniquement des pointages enregistrés
    const totalPointages = attendance.length;
    const presents = attendance.filter((a) => a.statut === 'PRESENT' || a.statut === 'RETARD').length;
    const tauxPresence = totalPointages > 0 ? Math.round((presents / totalPointages) * 100) : null;

    // Notes théoriques (/20) — une note réelle de 0/20 est prise en compte, undefined est absent
    const withTheorie = recruits.filter(
      (r) => typeof r.ecoleScoreTheorie === 'number' && Number.isFinite(r.ecoleScoreTheorie)
    );
    const sommeTheorie = withTheorie.reduce((s, r) => s + (r.ecoleScoreTheorie as number), 0);
    const moyenneTheorie =
      withTheorie.length > 0 ? Number((sommeTheorie / withTheorie.length).toFixed(1)) : null;

    // Notes pratiques (/20) — une note réelle de 0/20 est prise en compte, undefined est absent
    const withPratique = recruits.filter(
      (r) => typeof r.ecoleScorePratique === 'number' && Number.isFinite(r.ecoleScorePratique)
    );
    const sommePratique = withPratique.reduce((s, r) => s + (r.ecoleScorePratique as number), 0);
    const moyennePratique =
      withPratique.length > 0 ? Number((sommePratique / withPratique.length).toFixed(1)) : null;

    // Score Carré Magique (%) — dérivé prioritairement de CarreMagiqueEngine sur les fiches réellement évaluées
    const evaluatedSheetScores: number[] = [];
    const seenRecruitIds = new Set<string>();

    Object.values(sheets).forEach((sheet) => {
      if (!sheet || !Array.isArray(sheet.criteres)) return;
      const evalRes = CarreMagiqueEngine.evaluateSheet(sheet);
      if (evalRes.criteresEvaluesCount > 0) {
        evaluatedSheetScores.push(evalRes.scoreTotalPourcent);
        seenRecruitIds.add(sheet.recrueId);
      }
    });

    // Compléter avec les recrues possédant un score gradué explicite sans fiche chargée
    recruits.forEach((r) => {
      if (seenRecruitIds.has(r.id)) return;
      if (typeof r.carreMagiqueScorePourcent === 'number' && Number.isFinite(r.carreMagiqueScorePourcent)) {
        evaluatedSheetScores.push(r.carreMagiqueScorePourcent);
      }
    });

    const moyenneCM =
      evaluatedSheetScores.length > 0
        ? Math.round(evaluatedSheetScores.reduce((sum, v) => sum + v, 0) / evaluatedSheetScores.length)
        : null;

    return {
      tauxPresenceGlobalPourcent: tauxPresence,
      moyenneNoteTheorieSur20: moyenneTheorie,
      moyenneNotePratiqueSur20: moyennePratique,
      moyenneScoreCarreMagiquePourcent: moyenneCM
    };
  }

  /**
   * 9. Calcule les métriques de satisfaction des opérateurs (Enquête courte)
   * Retourne null lorsque aucune enquête n'est enregistrée (aucune valeur fabriquée).
   */
  public static calculateSatisfactionMetrics(surveys: OperatorSatisfactionSurvey[]): {
    satisfactionGlobaleSur5: number | null;
    satisfactionGlobalePourcent: number | null;
    recommandationNPSMoyen: number | null;
    clarteFormationMoyenne: number | null;
    accompagnementFormateurMoyen: number | null;
    accueilEquipePosteMoyen: number | null;
    confianceAutonomieMoyenne: number | null;
    dernierCommentaire: string | null;
    enquetes: OperatorSatisfactionSurvey[];
  } {
    if (surveys.length === 0) {
      return {
        satisfactionGlobaleSur5: null,
        satisfactionGlobalePourcent: null,
        recommandationNPSMoyen: null,
        clarteFormationMoyenne: null,
        accompagnementFormateurMoyen: null,
        accueilEquipePosteMoyen: null,
        confianceAutonomieMoyenne: null,
        dernierCommentaire: null,
        enquetes: []
      };
    }

    const somme = surveys.reduce((s, item) => s + item.scoreGlobalSur5, 0);
    const moySur5 = Number((somme / surveys.length).toFixed(2));
    const moyPct = Math.round((moySur5 / 5) * 100);

    const sommeNPS = surveys.reduce((s, item) => s + item.recommandeLeoniNPS, 0);
    const moyNPS = Number((sommeNPS / surveys.length).toFixed(1));

    const avg = (fn: (item: OperatorSatisfactionSurvey) => number) => {
      const sum = surveys.reduce((s, it) => s + fn(it), 0);
      return Number((sum / surveys.length).toFixed(1));
    };

    const withComment = [...surveys]
      .filter((s) => typeof s.commentaire === 'string' && s.commentaire.trim().length > 0)
      .sort((a, b) => (b.dateEnquete || '').localeCompare(a.dateEnquete || ''));

    return {
      satisfactionGlobaleSur5: moySur5,
      satisfactionGlobalePourcent: moyPct,
      recommandationNPSMoyen: moyNPS,
      clarteFormationMoyenne: avg((i) => i.clarteFormationSur5),
      accompagnementFormateurMoyen: avg((i) => i.accompagnementFormateurSur5),
      accueilEquipePosteMoyen: avg((i) => i.accueilEquipePosteSur5),
      confianceAutonomieMoyenne: avg((i) => i.confianceAutonomieSur5),
      dernierCommentaire: withComment[0]?.commentaire?.trim() || null,
      enquetes: surveys
    };
  }

  /**
   * 10. Calcule les indicateurs réels d'atteinte cadence (P) et qualité ligne (Q)
   * Retourne null si aucune donnée terrain n'est disponible.
   */
  public static calculateLineQualityAndProductivity(
    sheets: Record<string, CarreMagiqueSheet>,
    recruits: Recruit[]
  ): {
    tauxObjectifCadencePourcent: number | null;
    tauxQualiteLignePourcent: number | null;
  } {
    let trackedDays = 0;
    let pMetDays = 0;
    let qMetDays = 0;

    Object.values(sheets).forEach((sheet) => {
      (sheet.suiviJours || []).forEach((row) => {
        if (row.horodatage) {
          trackedDays++;
          if (row.objectifProductiviteAtteint) pMetDays++;
          if (row.objectifQualiteAtteint) qMetDays++;
        }
      });
    });

    const tauxObjectifCadencePourcent =
      trackedDays > 0 ? Math.round((pMetDays / trackedDays) * 100) : null;

    const withAql = recruits.filter(
      (r) => typeof r.tauxRespectAQL === 'number' && Number.isFinite(r.tauxRespectAQL)
    );
    const tauxQualiteLignePourcent =
      withAql.length > 0
        ? Number((withAql.reduce((sum, r) => sum + (r.tauxRespectAQL as number), 0) / withAql.length).toFixed(1))
        : trackedDays > 0
        ? Number(((qMetDays / trackedDays) * 100).toFixed(1))
        : null;

    return { tauxObjectifCadencePourcent, tauxQualiteLignePourcent };
  }

  /**
   * Synthèse consolidée globale (source unique pour toutes les vues)
   */
  public static getConsolidatedData(
    recruits: Recruit[],
    sheets: Record<string, CarreMagiqueSheet>,
    departures: DepartureRecord[],
    surveys: OperatorSatisfactionSurvey[],
    groups: SchoolGroup[],
    attendance: SchoolAttendanceRecord[]
  ): ConsolidatedDashboardData {
    const trainingNow = this.calculateTrainingNow(recruits);
    const valTrend = this.calculateValidationsTrend(recruits, groups);
    const depData = this.calculateDepartures(departures);
    const assignData = this.calculateAssignmentsByDayAndSegment(recruits);
    const remaining28J = this.calculateRemaining28J(recruits);
    const defectsData = this.calculateRecurrentDefects(sheets, recruits);
    const opDefects = this.calculateDefectsByOperator(sheets, recruits);
    const testsData = this.calculateAttendanceAndTestScores(recruits, attendance, sheets);
    const satisfData = this.calculateSatisfactionMetrics(surveys);
    const linePerf = this.calculateLineQualityAndProductivity(sheets, recruits);
    const qualifPhase3A = this.calculatePhase3AQualificationIndicators(recruits);

    return {
      enFormationALInstant: trainingNow,
      validations5JoursTotal: valTrend.validations5JoursTotal,
      validations28JoursTotal: valTrend.validations28JoursTotal,
      validationsParJourEtGroupe: valTrend.validationsParJourEtGroupe,
      recruesValidees5J: valTrend.recruesValidees5J,
      recruesValidees28J: valTrend.recruesValidees28J,
      departsTotal: depData.departsTotal,
      departsParGroupe: depData.departsParGroupe,
      departsParEtape: depData.departsParEtape,
      departsParMotif: depData.departsParMotif,
      departsListe: depData.departsListe,
      affectationsTotal: assignData.affectationsTotal,
      affectationsParJourEtSegment: assignData.affectationsParJourEtSegment,
      affectationsParSegment: assignData.affectationsParSegment,
      personnesRestantes28J: remaining28J,
      defautsRecurrents: defectsData.defautsRecurrents,
      totalDefautsObserves: defectsData.totalDefautsObserves,
      defautsParOperateur: opDefects.defautsParOperateur,
      operateursAvecAlertePokaYoke: opDefects.operateursAvecAlertePokaYoke,
      tauxPresenceGlobalPourcent: testsData.tauxPresenceGlobalPourcent,
      moyenneNoteTheorieSur20: testsData.moyenneNoteTheorieSur20,
      moyenneNotePratiqueSur20: testsData.moyenneNotePratiqueSur20,
      moyenneScoreCarreMagiquePourcent: testsData.moyenneScoreCarreMagiquePourcent,
      satisfactionGlobaleSur5: satisfData.satisfactionGlobaleSur5,
      satisfactionGlobalePourcent: satisfData.satisfactionGlobalePourcent,
      recommandationNPSMoyen: satisfData.recommandationNPSMoyen,
      moyenneClarteSur5: satisfData.clarteFormationMoyenne,
      moyenneAccompagnementSur5: satisfData.accompagnementFormateurMoyen,
      dernierCommentaireSatisfaction: satisfData.dernierCommentaire,
      tauxObjectifCadencePourcent: linePerf.tauxObjectifCadencePourcent,
      tauxQualiteLignePourcent: linePerf.tauxQualiteLignePourcent,
      enquetesSatisfaction: surveys,
      indicateursQualificationPhase3A: qualifPhase3A
    };
  }

  /**
   * Phase 3A : Calcule de manière strictement distincte :
   * 1. Taux de parcours validé (`PARCOURS_VALIDE`)
   * 2. Taux de qualification production (`QUALIFIEE_PRODUCTION` Phase 3A vs historique)
   * 3. Nombre et taux de dossiers incomplets (`INCOMPLETE` / `PARCOURS_A_COMPLETER`)
   */
  public static calculatePhase3AQualificationIndicators(
    recruits: Recruit[]
  ): NonNullable<ConsolidatedDashboardData['indicateursQualificationPhase3A']> {
    const active = recruits.filter((r) => !r.estArchive);
    const total = active.length;
    if (total === 0) {
      return {
        totalRecruesActives: 0,
        parcoursValidesCount: 0,
        tauxParcoursValidePourcent: 0,
        qualifiesProductionPhase3ACount: 0,
        qualifiesHistoriquesCount: 0,
        qualifiesProductionTotalCount: 0,
        tauxQualificationProductionPourcent: 0,
        tauxQualificationProductionStrictPhase3APourcent: 0,
        dossiersIncompletsCount: 0,
        tauxDossiersIncompletsPourcent: 0,
        nonQualifieesCount: 0
      };
    }

    let parcoursValidesCount = 0;
    let qualifiesProductionPhase3ACount = 0;
    let qualifiesHistoriquesCount = 0;
    let dossiersIncompletsCount = 0;
    let nonQualifieesCount = 0;

    for (const r of active) {
      const resolved = resolveRecruitLifecycleAndQualification(r);
      if (resolved.parcoursStatut === 'PARCOURS_VALIDE') {
        parcoursValidesCount += 1;
      }
      if (resolved.estQualifieeProductionPhase3A) {
        qualifiesProductionPhase3ACount += 1;
      } else if (resolved.estQualifieeProductionOuHistorique && resolved.estQualificationHistorique) {
        qualifiesHistoriquesCount += 1;
      }
      if (
        resolved.qualificationProductionStatut === 'INCOMPLETE' ||
        resolved.parcoursStatut === 'PARCOURS_A_COMPLETER'
      ) {
        dossiersIncompletsCount += 1;
      }
      if (resolved.qualificationProductionStatut === 'NON_QUALIFIEE') {
        nonQualifieesCount += 1;
      }
    }

    const qualifiesProductionTotalCount =
      qualifiesProductionPhase3ACount + qualifiesHistoriquesCount;

    return {
      totalRecruesActives: total,
      parcoursValidesCount,
      tauxParcoursValidePourcent: Math.round((parcoursValidesCount / total) * 100),
      qualifiesProductionPhase3ACount,
      qualifiesHistoriquesCount,
      qualifiesProductionTotalCount,
      tauxQualificationProductionPourcent: Math.round(
        (qualifiesProductionTotalCount / total) * 100
      ),
      tauxQualificationProductionStrictPhase3APourcent: Math.round(
        (qualifiesProductionPhase3ACount / total) * 100
      ),
      dossiersIncompletsCount,
      tauxDossiersIncompletsPourcent: Math.round((dossiersIncompletsCount / total) * 100),
      nonQualifieesCount
    };
  }

  /**
   * Helper pour extraire les valeurs clés à partir de la liste des paramètres système
   */
  public static extractParametersMap(parameters?: SystemParameter[]): {
    dureeEcoleJours: number;
    dureePosteJours: number;
    seuilReussiteEcole: number;
    seuilCarreMagique: number;
    pointsTotalCarreMagique: number;
    seuilAQLPourcent: number;
  } {
    const list = Array.isArray(parameters) ? parameters : [];
    const findVal = (cle: string, defVal: number) => {
      const p = list.find((x) => x.cle === cle);
      return p ? Number(p.valeur) : defVal;
    };

    return {
      dureeEcoleJours: findVal('DUREE_ECOLE_JOURS', 5),
      dureePosteJours: findVal('DUREE_POSTE_JOURS', 28),
      seuilReussiteEcole: findVal('SEUIL_REUSSITE_ECOLE_NOTE', 14),
      seuilCarreMagique: findVal('SEUIL_CARRE_MAGIQUE_POINTS', 14),
      pointsTotalCarreMagique: findVal('POINTS_TOTAL_CARRE_MAGIQUE', 16),
      seuilAQLPourcent: findVal('SEUIL_AQL_MINIMUM_POURCENT', 98)
    };
  }

  /**
   * Calcul des métriques individuelles d'une recrue
   */
  public static calculateRecruitMetrics(
    recruit: Recruit,
    params: {
      dureeEcoleJours: number;
      dureePosteJours: number;
      seuilReussiteEcole: number;
      seuilCarreMagique: number;
      pointsTotalCarreMagique: number;
    },
    sheet?: CarreMagiqueSheet | null
  ): CalculatedRecruitMetrics {
    const dEcole = params.dureeEcoleJours || 5;
    const dPoste = params.dureePosteJours || 28;
    const dureeTotale = dEcole + dPoste;
    const joursEcoleClamped = Math.min(dEcole, Math.max(0, recruit.ecoleJoursValides || 0));
    const progressionEcole = dEcole > 0 ? Math.round((joursEcoleClamped / dEcole) * 100) : 0;

    const joursPosteClamped = Math.min(dPoste, Math.max(0, recruit.joursSuiviCompletes || 0));
    const progressionPoste = dPoste > 0 ? Math.round((joursPosteClamped / dPoste) * 100) : 0;

    const totalJours = joursEcoleClamped + joursPosteClamped;
    const progressionGlobale = dureeTotale > 0 ? Math.min(100, Math.round((totalJours / dureeTotale) * 100)) : 0;

    let conformiteCM = 0;
    const ptsCM = recruit.carreMagiquePointsConformes || 0;
    const totalPtsCM = params.pointsTotalCarreMagique || 16;

    if (sheet) {
      const evalRes = CarreMagiqueEngine.evaluateSheet(sheet);
      conformiteCM = evalRes.criteresEvaluesCount > 0 ? Math.round(evalRes.scoreTotalPourcent) : 0;
    } else if (typeof recruit.carreMagiqueScorePourcent === 'number' && Number.isFinite(recruit.carreMagiqueScorePourcent)) {
      conformiteCM = Math.round(recruit.carreMagiqueScorePourcent);
    } else {
      conformiteCM = totalPtsCM > 0 ? Math.round((ptsCM / totalPtsCM) * 100) : 0;
    }

    const estEligibleAffectation = recruit.ecoleValidee === true && joursEcoleClamped >= dEcole;
    const estEligibleQualification =
      estEligibleAffectation &&
      joursPosteClamped >= dPoste &&
      (sheet
        ? CarreMagiqueEngine.evaluateSheet(sheet).tousBloquantsOK &&
          CarreMagiqueEngine.evaluateSheet(sheet).evaluationComplete
        : ptsCM >= (params.seuilCarreMagique || 14));

    return {
      progressionEcolePourcent: progressionEcole,
      progressionPostePourcent: progressionPoste,
      progressionGlobalePourcent: progressionGlobale,
      scoreConformiteCarreMagiquePourcent: conformiteCM,
      estEligibleAffectation,
      estEligibleQualification,
      joursTotalEffectues: totalJours
    };
  }

  /**
   * Calcul dashboard standard
   */
  public static calculateDashboardMetrics(
    recruits: Recruit[],
    params: {
      dureeEcoleJours: number;
      dureePosteJours: number;
      seuilReussiteEcole: number;
      seuilCarreMagique: number;
      pointsTotalCarreMagique: number;
    }
  ): DashboardMetrics {
    const total = recruits.length;
    if (total === 0) {
      return {
        totalRecrues: 0,
        nombreEnEcole: 0,
        nombreEnPoste: 0,
        nombreQualifies: 0,
        nombreProlongation: 0,
        tauxQualificationPourcent: 0,
        tauxReussiteEcolePourcent: 0,
        tauxConformiteCarreMagiqueMoyen: 0,
        moyenneJoursQualification: 0,
        repartitionParStatut: {
          EN_ECOLE: 0,
          EN_APPRENTISSAGE_POSTE: 0,
          QUALIFIE_AUTONOME: 0,
          NON_QUALIFIE_PROLONGATION: 0
        },
        repartitionParTypologie: {}
      };
    }

    const repartitionParStatut: Record<RecruitStatus, number> = {
      EN_ECOLE: 0,
      EN_APPRENTISSAGE_POSTE: 0,
      QUALIFIE_AUTONOME: 0,
      NON_QUALIFIE_PROLONGATION: 0
    };

    const repartitionParTypologie: Record<string, number> = {};
    let sommeConformiteCM = 0;
    let nbPosteOuQualifies = 0;
    let nbEcoleTerminee = 0;
    let nbEcoleReussie = 0;

    for (const r of recruits) {
      repartitionParStatut[r.statut] = (repartitionParStatut[r.statut] || 0) + 1;

      if (r.typologiePoste) {
        repartitionParTypologie[r.typologiePoste] = (repartitionParTypologie[r.typologiePoste] || 0) + 1;
      }

      if (r.ecoleJoursValides >= params.dureeEcoleJours) {
        nbEcoleTerminee++;
        if (r.ecoleValidee) nbEcoleReussie++;
      }

      if (r.joursSuiviCompletes > 0 || r.statut === 'QUALIFIE_AUTONOME') {
        nbPosteOuQualifies++;
        const pctCM = (r.carreMagiquePointsConformes / params.pointsTotalCarreMagique) * 100;
        sommeConformiteCM += pctCM;
      }
    }

    const phase3A = this.calculatePhase3AQualificationIndicators(recruits);
    const nbQualifies = phase3A.qualifiesProductionTotalCount;
    const tauxQualification = phase3A.tauxQualificationProductionPourcent;
    const tauxReussiteEcole = nbEcoleTerminee > 0 ? Math.round((nbEcoleReussie / nbEcoleTerminee) * 100) : 100;
    const tauxCMMoyen = nbPosteOuQualifies > 0 ? Math.round(sommeConformiteCM / nbPosteOuQualifies) : 0;

    return {
      totalRecrues: total,
      nombreEnEcole: repartitionParStatut['EN_ECOLE'],
      nombreEnPoste: repartitionParStatut['EN_APPRENTISSAGE_POSTE'],
      nombreQualifies: nbQualifies,
      nombreProlongation: repartitionParStatut['NON_QUALIFIE_PROLONGATION'],
      tauxQualificationPourcent: tauxQualification,
      tauxParcoursValidePourcent: phase3A.tauxParcoursValidePourcent,
      tauxQualificationProductionPourcent: phase3A.tauxQualificationProductionPourcent,
      dossiersIncompletsCount: phase3A.dossiersIncompletsCount,
      tauxDossiersIncompletsPourcent: phase3A.tauxDossiersIncompletsPourcent,
      tauxReussiteEcolePourcent: tauxReussiteEcole,
      tauxConformiteCarreMagiqueMoyen: tauxCMMoyen,
      moyenneJoursQualification: params.dureeEcoleJours + params.dureePosteJours,
      repartitionParStatut,
      repartitionParTypologie
    };
  }

  /**
   * Complétude administrative
   */
  public static calculateAdministrativeCompleteness(
    recruit: Recruit,
    requirements: import('../types').DocumentRequirement[]
  ): {
    tauxCompletudePourcent: number;
    totalPiecesRequises: number;
    totalPiecesFournies: number;
    totalObligatoiresRequises: number;
    totalObligatoiresFournies: number;
    estDossierComplet: boolean;
    piecesManquantesObligatoires: import('../types').DocumentRequirement[];
  } {
    const siteReqs = requirements.filter((req) => req.siteId === recruit.siteId);
    const totalPiecesRequises = siteReqs.length;
    if (totalPiecesRequises === 0) {
      return {
        tauxCompletudePourcent: 100,
        totalPiecesRequises: 0,
        totalPiecesFournies: 0,
        totalObligatoiresRequises: 0,
        totalObligatoiresFournies: 0,
        estDossierComplet: true,
        piecesManquantesObligatoires: []
      };
    }

    const docs = recruit.documents || {};
    let totalPiecesFournies = 0;
    let totalObligatoiresRequises = 0;
    let totalObligatoiresFournies = 0;
    const piecesManquantesObligatoires: import('../types').DocumentRequirement[] = [];

    for (const req of siteReqs) {
      const isProvided = !!docs[req.code];
      if (isProvided) totalPiecesFournies++;
      if (req.estObligatoire) {
        totalObligatoiresRequises++;
        if (isProvided) totalObligatoiresFournies++;
        else piecesManquantesObligatoires.push(req);
      }
    }

    const tauxCompletudePourcent = Math.round((totalPiecesFournies / totalPiecesRequises) * 100);
    const estDossierComplet = piecesManquantesObligatoires.length === 0;

    return {
      tauxCompletudePourcent,
      totalPiecesRequises,
      totalPiecesFournies,
      totalObligatoiresRequises,
      totalObligatoiresFournies,
      estDossierComplet,
      piecesManquantesObligatoires
    };
  }
}
