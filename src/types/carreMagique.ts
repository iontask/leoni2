/**
 * LEONI QualiTrack - Types Carré Magique & Suivi au Poste 28 Jours
 * Supporte l'échelle graduée provisoire à valider par LEONI (0 / 25 / 50 / 75 / 100 % + NON_EVALUE)
 * tout en préservant l'auditabilité des statuts historiques d'origine.
 */

import { JobFamily, UserRole } from './index';
import {
  CompetencyLevel,
  EvaluationValue,
  EVALUATION_SCALE_VERSION
} from './evaluationScale';

export type { CompetencyLevel, EvaluationValue };
export { EVALUATION_SCALE_VERSION };

export type CarreMagiquePhase = 'PHASE_1' | 'PHASE_2' | 'PHASE_3' | 'REQUALIFICATION_90J';

export type CarreMagiqueNiveau = 'I' | 'L' | 'U' | 'CARRE_FERME';

export interface CarreMagiqueCriterion {
  id: string;
  numero: number | string; // 1..18, 20, 21..24, 26, 28, 29 ou 'R1'..'R7'
  phase: CarreMagiquePhase;
  niveau: CarreMagiqueNiveau;
  libelleFr: string;
  libelleAr: string;
  descriptionDetailleeFr: string;
  descriptionDetailleeAr: string;
  coefficient: number; // Ex: 0.03
  estBloquant: boolean; // Critères 15, 16, 17, 18, 20, 26, 29
  /**
   * Niveau d'évaluation graduée (source de vérité Phase 1 : 0 | 25 | 50 | 75 | 100 | 'NON_EVALUE').
   * Optionnel dans le type uniquement pour compatibilité avec les fixtures héritées ;
   * systématiquement résolu/peuplé par CarreMagiqueEngine et la migration v2 -> v3.
   */
  niveauEvaluation?: EvaluationValue;
  /**
   * Statut binaire de conformité conservé pour rétrocompatibilité (OK / NOK / NON_EVALUE).
   * Ne pas confondre avec le niveau gradué : un critère à 75 % reste non conforme si le requis est 100 %.
   */
  statut: 'OK' | 'NOK' | 'NON_EVALUE';
  /** Statut binaire d'origine conservé lors de la migration pour piste d'audit. */
  statutHistoriqueOrigine?: 'OK' | 'NOK' | 'NON_EVALUE';
  /** Seuil minimal spécifique à ce critère (sinon paramètre global NIVEAU_MIN_CRITERE_BLOQUANT_CM). */
  niveauRequis?: CompetencyLevel;
  evaluationScaleVersion?: string;
  evaluatedAt?: string; // ISO
  evaluatedBy?: string;
  observation?: string;
  dateValidation?: string; // ISO
  valideParMatricule?: string;
  valideParNom?: string;
  valideParRole?: UserRole;
}

export interface DefectTypeDefinition {
  code: string;
  numero: number;
  libelleFr: string;
  libelleAr: string;
  gravite: 'MINEUR' | 'MAJEUR' | 'CRITIQUE';
  descriptionFr: string;
  descriptionAr: string;
}

export interface DayDefectRecord {
  id: string;
  defectCode: string;
  typeNumero: number;
  typeLibelleFr: string;
  typeLibelleAr: string;
  quantite: number;
  remarque?: string;
}

export type PunctualityStatus = 'A_L_HEURE' | 'RETARD' | 'ABSENT';

export interface WorkstationDailyRecord {
  jourIndex: number; // 1..28
  date: string; // ISO YYYY-MM-DD
  ponctualite: PunctualityStatus;
  retardMinutes?: number;
  motifAbsence?: string;
  objectifQualiteAtteint: boolean; // Q (Oui/Non)
  objectifProductiviteAtteint: boolean; // P (Oui/Non)
  nombreDefauts: number;
  defauts: DayDefectRecord[];
  alertePokaYokeDeclenchee: boolean; // Si > seuil (défaut > 4 défauts/jour)
  pointeParMatricule?: string;
  pointeParNom?: string;
  horodatage?: string;
  commentaire?: string;
}

export type CarreMagiqueVisaRole =
  | 'FORMATEUR_TERRAIN'
  | 'SHIFT_LEADER'
  | 'RESPONSABLE_PRODUCTION'
  | 'QUALITE';

export interface CarreMagiqueVisa {
  role: CarreMagiqueVisaRole;
  titreFr: string;
  titreAr: string;
  ordre: number; // 1: Formateur, 2: Shift Leader, 3: RFM, 4: Qualité
  estObligatoire: boolean;
  estSigne: boolean;
  signeParMatricule?: string;
  signeParNom?: string;
  dateSignature?: string; // ISO
  codePersonnelSaisi?: string;
}

export type DecisionValidationType =
  | 'AUTONOME'
  | 'VALIDE_SUIVI_RENFORCE'
  | 'FORMATION_CIBLEE'
  | 'NON_VALIDE_PROLONGATION';

export interface CoefficientControlSummary {
  valide: boolean;
  sommePhase1: number;
  sommePhase2: number;
  sommePhase3: number;
  sommeTotalPhases123: number;
  sommeRequalification: number;
  anomalies: string[];
}

export interface HistoricalCarreMagiqueSnapshot {
  dateCloture: string;
  auteurCloture?: string;
  scoreTotalPhases123: number;
  scoreTotalPourcent: number;
  decision: DecisionValidationType;
  decisionLabelFr: string;
  evaluationScaleVersionOrigine: string;
  verrouilleContreReecriture: true;
}

export interface HumanFinalEvaluationDecision {
  decision: DecisionValidationType;
  decideParMatricule: string;
  decideParNom: string;
  decideLe: string;
  commentaire?: string;
  estDerogation?: boolean;
}

export interface DecisionValidationResult {
  evaluationScaleVersion: string;
  niveauMinBloquantRequis: CompetencyLevel;
  scorePhase1: number; // 0..0.24
  scorePhase2: number; // 0..0.50
  scorePhase3: number; // 0..0.26
  scoreTotalPhases123: number; // 0..1.00 (somme exacte des sous-totaux)
  scoreTotalPourcent: number; // 0..100 %
  scoreRequalification: number; // 0..1.00
  scoreRequalificationPourcent: number;
  totalCriteresPhases123: number;
  criteresEvaluesCount: number;
  criteresNonEvaluesCount: number;
  criteresAZeroCount: number;
  completudeEvaluationPourcent: number; // 0..100 %
  evaluationComplete: boolean;
  decisionProposeeIncomplete: boolean;
  criteresNonEvalues: Array<{
    id: string;
    numero: number | string;
    libelleFr: string;
    libelleAr: string;
    phase: CarreMagiquePhase;
    estBloquant: boolean;
  }>;
  criteresBloquantsTotal: number; // 7 critères
  criteresBloquantsOK: number;
  criteresBloquantsNOK: Array<{
    numero: number | string;
    libelleFr: string;
    libelleAr: string;
    phase: CarreMagiquePhase;
    niveauActuel: EvaluationValue;
    niveauRequis: CompetencyLevel;
  }>;
  tousBloquantsOK: boolean;
  controlesCoefficients: CoefficientControlSummary;
  decision: DecisionValidationType;
  decisionLabelFr: string;
  decisionLabelAr: string;
  explicationFr: string;
  explicationAr: string;
  niveauIValide: boolean; // Phase 1 (J1..4)
  niveauLValide: boolean; // Phase 2 (J5..10)
  niveauUValide: boolean; // Phase 3 (J11..28)
  niveauUAcquisParSerie: boolean; // 28 jours consécutifs Q & P
  serieQPConsecutive: number;
  estVerrouillePokaYoke: boolean;
  messageVerrouillageFr?: string;
  messageVerrouillageAr?: string;
  joursCompletes: number;
  joursRequis: number; // 28
  /** Indique que la fiche historique est clôturée et que ce recalcul est informatif (simulation). */
  estSimulationSurHistoriqueCloture?: boolean;
  instantaneeHistoriquePreserve?: HistoricalCarreMagiqueSnapshot;
}

export interface CarreMagiqueSheet {
  id: string;
  recrueId: string;
  matricule: string;
  nom: string;
  prenom: string;
  raisonSuivi: string; // Ex: 'Intégration nouvelle recrue (Parcours 33 jours)'
  equipe: string; // Ex: 'Équipe A (Matin)'
  posteId: string;
  posteCode: string;
  posteIntitule: string;
  famillePoste: JobFamily;
  dateDebutSuivi: string; // YYYY-MM-DD
  objectifQualite: string; // Ex: '100% Zéro défaut client, autocontrôle systématique'
  objectifProductivite: string; // Ex: 'Temps de cycle standard 120s (100% cadence)'
  evaluationScaleVersion?: string;
  versionEvaluation?: number;
  estCloturee?: boolean;
  instantaneeHistorique?: HistoricalCarreMagiqueSnapshot;
  decisionHumaineFinale?: HumanFinalEvaluationDecision;
  suiviJours: WorkstationDailyRecord[];
  criteres: CarreMagiqueCriterion[];
  visas: Record<CarreMagiqueVisaRole, CarreMagiqueVisa>;
  derniereMiseAJour: string;
}

export interface ExcelBenchmarkTestCase {
  id: string;
  titreFr: string;
  titreAr: string;
  description: string;
  scoreAttendu: number; // ex: 1.00, 0.95, 0.75
  decisionAttendue: DecisionValidationType;
  bloquantsNOKAttendus: (number | string)[];
  statutTest: 'PASSE' | 'ECHOUE' | 'NON_EXECUTE';
  scoreCalcule?: number;
  decisionCalculee?: DecisionValidationType;
  bloquantsNOKCalcules?: (number | string)[];
  assertions: Array<{ nom: string; attendu: any; obtenu: any; reussi: boolean }>;
}
