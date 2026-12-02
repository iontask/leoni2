/**
 * LEONI QualiTrack - Phase 7 : Modèle de Lots CSV SAP & Réconciliation des Matricules
 *
 * POSITIONNEMENT STRICT :
 * « Adaptateur CSV de démonstration – aucune connexion directe à SAP configurée. »
 *
 * - Aucune connexion réseau SAP, aucun endpoint fictif, aucun statut de synchronisation directe.
 * - Traçabilité locale par lot (`SapCsvBatch`) avec détection déterministe des rejeux.
 * - Zéro CIN complet stocké dans les journaux de lots ou d'audit (CIN masqué uniquement).
 * - Aucune réécriture silencieuse d'un matricule existant différent : résolution humaine explicite exigée.
 */

import { UserRole } from './index';
import { LocalizedText } from './practicalExercises';
import { CsvDelimiter } from '../utils/csvUtils';

export const SAP_DEMO_ADAPTER_NOTICE: LocalizedText = {
  fr: 'Adaptateur CSV de démonstration – aucune connexion directe à SAP configurée.',
  en: 'Demonstration CSV adapter – no direct SAP connection configured.',
  ar: 'محول CSV تجريبي – لا يوجد أي اتصال مباشر مُعد مع نظام SAP.'
};

export type SapBatchType = 'EXPORT_RECRUES' | 'IMPORT_MATRICULES';

export type SapBatchStatus =
  | 'PREVIEW'
  | 'PARTIELLEMENT_TRAITE'
  | 'TRAITE'
  | 'REJETE'
  | 'RECONCILIE';

export type SapReconciliationRowClassification =
  | 'VALIDE_NOUVEAU'
  | 'INCHANGE_IDEMPOTENT'
  | 'CONFLIT_MATRICULE'
  | 'REJET_SOURCE'
  | 'INVALIDE';

export type SapConflictAction = 'CONSERVER_ANCIEN' | 'REMPLACER_MATRICULE';

export interface SapConflictResolutionChoice {
  action: SapConflictAction;
  motif?: string;
}

export interface SapValidationFormatConfig {
  /** Regex de format CIN (hypothèse provisoire configurable, non officielle SAP) */
  cinPattern: RegExp;
  cinFormatHelp: string;
  /** Regex de format matricule (hypothèse provisoire configurable, non officielle SAP) */
  matriculePattern: RegExp;
  matriculeFormatHelp: string;
  /** Taille maximale du fichier CSV en octets */
  maxBytes: number;
}

export const DEFAULT_SAP_VALIDATION_FORMAT_CONFIG: SapValidationFormatConfig = {
  cinPattern: /^[A-Z0-9]{4,16}$/,
  cinFormatHelp: '4 à 16 caractères alphanumériques sans espace (format provisoire configurable)',
  matriculePattern: /^[A-Z0-9][A-Z0-9._-]{2,23}$/,
  matriculeFormatHelp: '3 à 24 caractères alphanumériques / tirets / points (format provisoire configurable)',
  maxBytes: 5 * 1024 * 1024
};

export interface RecruitMatriculeHistoryEntry {
  date: string;
  ancienMatricule?: string;
  nouveauMatricule: string;
  motif: string;
  lotId?: string;
  auteurMatricule: string;
  auteurNom: string;
  auteurRole: UserRole;
  actionType: 'ATTRIBUTION_INITIALE' | 'RESOLUTION_CONFLIT_HUMAINE';
}

export interface SapBatchLineError {
  ligne: number;
  /** Jamais de CIN complet : toujours masqué (ex: BK****21) */
  cinMasque?: string;
  recrueId?: string;
  matricule?: string;
  code: string;
  severite: 'ERROR' | 'CONFLICT' | 'WARNING';
  message: string;
}

export interface SapDivergenceWarning {
  champ: 'nom' | 'prenom' | 'siteCode' | 'dateEntree';
  valeurFichier: string;
  valeurDossier: string;
  message: string;
}

export interface SapReconciliationPreviewRow {
  ligne: number;
  /** CIN masqué pour affichage sécurisé et journalisation */
  cinMasque: string;
  /** CIN brut conservé uniquement en mémoire le temps de la prévisualisation/application (jamais persisté dans le lot ni l'audit) */
  cinNormalized: string;
  recrueId?: string;
  recrueNomComplet?: string;
  ancienMatricule?: string;
  nouveauMatricule?: string;
  statutSource: 'VALIDE' | 'REJETE' | 'INVALIDE';
  remarque?: string;
  classification: SapReconciliationRowClassification;
  erreurs: SapBatchLineError[];
  divergences: SapDivergenceWarning[];
  /** Identifiant de l'autre recrue si le matricule est déjà pris */
  conflitAutreRecrueId?: string;
}

export interface SapReconciliationPreviewResult {
  nomFichier: string;
  empreinteContenu: string;
  delimiter: CsvDelimiter;
  hasBom: boolean;
  delimiterAmbiguous: boolean;
  parseOk: boolean;
  estRejeu: boolean;
  lotOriginalId?: string;
  lotOriginalDate?: string;
  totalLignes: number;
  lignesValidesNouvelles: number;
  lignesInchangees: number;
  lignesConflits: number;
  lignesRejeteesSource: number;
  lignesInvalides: number;
  lignesAvecDivergences: number;
  rows: SapReconciliationPreviewRow[];
  erreursGlobales: SapBatchLineError[];
  avertissements: string[];
  mentionDemonstration: string;
}

export interface SapCsvBatch {
  id: string;
  type: SapBatchType;
  nomFichier: string;
  empreinteContenu: string;
  auteurNom: string;
  auteurMatricule: string;
  auteurRole: UserRole;
  dateTraitement: string; // ISO
  siteCode?: string;
  nombreLignesTotal: number;
  lignesAcceptees: number;
  lignesInchangees: number;
  lignesConflits: number;
  lignesRejetees: number;
  statut: SapBatchStatus;
  estRejeu: boolean;
  lotOriginalId?: string;
  lotsLiesIds: string[];
  /** Erreurs/conflits/avertissements par ligne — JAMAIS de CIN complet */
  erreursParLigne: SapBatchLineError[];
  avertissements: string[];
  /** Libellé local explicite (ex: "Export CSV généré", "Rapprochement local effectué") */
  statutTraitementLocal: string;
  mentionDemonstration: string;
}

export interface SapReconciliationApplyResult {
  batch: SapCsvBatch;
  preview: SapReconciliationPreviewResult;
  appliedCount: number;
  resolvedConflictsCount: number;
  unchangedCount: number;
  skippedConflictsCount: number;
  rejectedCount: number;
  statutTraitementLocal: string;
}

/**
 * Rôles simulés autorisés à exporter le CIN en clair dans l'adaptateur administratif CSV.
 * Tous les autres rôles reçoivent automatiquement le CIN masqué (`BK****21`).
 */
export const ROLES_AUTORISES_CIN_COMPLET_CSV: readonly UserRole[] = [
  'ADMIN',
  'ADMINISTRATION',
  'DRH_DIRECTION',
  'REFERENT_LEARNING'
] as const;

export function canRoleViewFullCinInCsv(role?: UserRole): boolean {
  if (!role) return false;
  return ROLES_AUTORISES_CIN_COMPLET_CSV.includes(role);
}
