/**
 * LEONI QualiTrack - Phase 7 : Adaptateur Isolé de Liaison SAP RH (CSV local)
 *
 * POSITIONNEMENT IMPÉRATIF :
 * « Adaptateur CSV de démonstration – aucune connexion directe à SAP configurée. »
 *
 * Garanties :
 * - Aucun appel réseau, aucun endpoint SAP fictif, aucun statut de connexion directe.
 * - Parseur CSV RFC 4180 strict via `parseCsvText` (aucun `line.split(';')` ni `line.split(',')`).
 * - Export CSV sûr via `serializeCsv` : BOM UTF-8 Excel, échappement RFC 4180, protection
 *   documentée contre l'injection de formules (=, +, -, @) sans altérer les matricules, CIN ou dates ISO,
 *   masquage automatique des CIN lorsque le rôle simulé n'y est pas autorisé, zéro base64/pièces jointes.
 * - Prévisualisation complète avant application, détection des rejeux, conflits de matricule,
 *   doublons CIN/matricule, divergences nom/site/date et rapport d'erreurs CSV sans CIN complet.
 */

import {
  ISAPStagingArea,
  Recruit,
  SAPImportRow,
  Site,
  UserRole
} from '../types';
import {
  DEFAULT_SAP_VALIDATION_FORMAT_CONFIG,
  SAP_DEMO_ADAPTER_NOTICE,
  SapBatchLineError,
  SapCsvBatch,
  SapDivergenceWarning,
  SapReconciliationPreviewResult,
  SapReconciliationPreviewRow,
  SapValidationFormatConfig,
  canRoleViewFullCinInCsv
} from '../types/sap';
import {
  CsvColumnRole,
  CsvDelimiter,
  computeDeterministicCsvFingerprint,
  normalizeCsvFileName,
  parseCsvText,
  resolveCsvHeaderAliases,
  serializeCsv
} from '../utils/csvUtils';
import { maskCinForSnapshot } from '../engine/qualificationEligibilityEngine';

/**
 * En-têtes canoniques d'export CSV des recrues (format d'échange local vers SAP PA).
 */
export const SAP_EXPORT_HEADERS = [
  'CIN',
  'Nom',
  'Prenom',
  'DateNaissance_ISO',
  'Telephone',
  'Site_Code',
  'DateEntree_ISO',
  'SegmentPrevisionnel',
  'Statut_Integration'
] as const;

const SAP_EXPORT_COLUMN_ROLES: CsvColumnRole[] = [
  'identifier', // CIN (ou CIN masqué)
  'text', // Nom
  'text', // Prenom
  'date_iso', // DateNaissance_ISO
  'text', // Telephone (peut commencer par +212 -> neutralisé pour Excel)
  'identifier', // Site_Code
  'date_iso', // DateEntree_ISO
  'text', // SegmentPrevisionnel
  'identifier' // Statut_Integration
];

/**
 * Alias d'en-têtes documentés acceptés lors de l'import CSV de réconciliation des matricules.
 */
export const SAP_RECONCILIATION_HEADER_ALIASES = {
  cin: ['cin', 'numero_cin', 'n_cin', 'national_id', 'cni', 'id_national'],
  matricule: [
    'matricule',
    'matricule_sap',
    'matricule_attribue',
    'employee_id',
    'pernr',
    'id_employe'
  ],
  statut: ['statut', 'statut_sap', 'status', 'etat', 'decision'],
  remarques: ['remarques', 'remarque', 'commentaire', 'commentaires', 'motif', 'notes', 'note'],
  nom: ['nom', 'last_name', 'nom_famille'],
  prenom: ['prenom', 'first_name'],
  siteCode: ['site_code', 'site', 'code_site', 'plant', 'usine'],
  dateEntree: [
    'date_entree_iso',
    'dateentree_iso',
    'date_entree',
    'dateentree',
    'entry_date',
    'date_embauche'
  ]
} as const;

export interface SAPExportOptions {
  userRole?: UserRole;
  delimiter?: CsvDelimiter;
  includeBom?: boolean;
  /** Permet de masquer explicitement les CIN indépendamment du rôle */
  forceMaskCin?: boolean;
}

export interface SAPParseReconciliationResult {
  rows: Array<
    SAPImportRow & {
      ligne: number;
      nom?: string;
      prenom?: string;
      siteCode?: string;
      dateEntree?: string;
      rawStatut: string;
    }
  >;
  errors: Array<{ ligne: number; cin: string; cinMasque: string; code: string; erreur: string }>;
  warnings: string[];
  delimiter: CsvDelimiter;
  hasBom: boolean;
  delimiterAmbiguous: boolean;
  parseOk: boolean;
}

export interface ISAPAdapter {
  readonly demoNotice: string;
  exportRecruitsToCSV(recruits: Recruit[], siteCode: string, options?: SAPExportOptions): string;
  parseReconciliationCSV(
    csvContent: string,
    options?: { delimiter?: CsvDelimiter; maxBytes?: number }
  ): SAPParseReconciliationResult;
  previewReconciliation(params: {
    csvContent: string;
    fileName?: string;
    recruits: Recruit[];
    existingBatches: SapCsvBatch[];
    sites?: Site[];
    formatConfig?: Partial<SapValidationFormatConfig>;
    delimiter?: CsvDelimiter;
  }): SapReconciliationPreviewResult;
  generateErrorReportCSV(
    source: SapReconciliationPreviewResult | SapCsvBatch,
    options?: { delimiter?: CsvDelimiter; includeBom?: boolean }
  ): string;
  getStagingAreaInfo(batches?: SapCsvBatch[]): ISAPStagingArea;
}

function normalizeComparableText(value: string | undefined): string {
  return (value || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ');
}

function maskCinSafe(cin: string | undefined): string {
  const clean = (cin || '').trim().toUpperCase();
  if (!clean) return 'INCONNU';
  return maskCinForSnapshot(clean);
}

export class SAPConnectorService implements ISAPAdapter {
  public readonly demoNotice = SAP_DEMO_ADAPTER_NOTICE.fr;

  /**
   * Génère le fichier CSV d'export local des recrues (format d'échange SAP PA).
   * - Échappement RFC 4180 + protection anti-injection de formules Excel.
   * - BOM UTF-8 par défaut pour ouverture propre dans Excel / LibreOffice.
   * - Masquage automatique du CIN si le rôle simulé ne permet pas son affichage en clair.
   * - Aucune pièce jointe ni payload base64 exporté.
   */
  public exportRecruitsToCSV(
    recruits: Recruit[],
    siteCode: string,
    options: SAPExportOptions = {}
  ): string {
    const delimiter = options.delimiter ?? ';';
    const includeBom = options.includeBom ?? true;
    const allowFullCin =
      options.forceMaskCin === true
        ? false
        : options.userRole !== undefined
        ? canRoleViewFullCinInCsv(options.userRole)
        : false;

    const rows = recruits.map((r) => {
      const cinValue = allowFullCin ? (r.cin || '').trim() : maskCinSafe(r.cin);
      const statut = r.matricule ? 'DEJA_MATRICULE' : 'EN_ATTENTE_MATRICULE';
      return [
        cinValue,
        r.nom || '',
        r.prenom || '',
        r.dateNaissance || '',
        r.telephone || '',
        siteCode || r.siteId || '',
        r.dateEntree || '',
        r.segmentPrevisionnel || r.segmentAffectation || 'Standard Câblage',
        statut
      ];
    });

    return serializeCsv(SAP_EXPORT_HEADERS, rows, {
      delimiter,
      includeBom,
      lineEnding: '\r\n',
      columnRoles: SAP_EXPORT_COLUMN_ROLES
    });
  }

  /**
   * Analyse syntaxique RFC 4180 du fichier CSV retour de matricules (aucun `line.split`).
   * Reconnaît les en-têtes avec alias documentés et signale explicitement toute ambiguïté ou corruption.
   */
  public parseReconciliationCSV(
    csvContent: string,
    options: { delimiter?: CsvDelimiter; maxBytes?: number } = {}
  ): SAPParseReconciliationResult {
    const parsed = parseCsvText(csvContent, {
      delimiter: options.delimiter,
      maxBytes: options.maxBytes ?? DEFAULT_SAP_VALIDATION_FORMAT_CONFIG.maxBytes,
      expectMultipleColumns: true,
      strictColumnCount: false
    });

    const rows: SAPParseReconciliationResult['rows'] = [];
    const errors: SAPParseReconciliationResult['errors'] = [];
    const warnings: string[] = [];

    if (!parsed.ok) {
      for (const issue of parsed.errors) {
        errors.push({
          ligne: issue.line,
          cin: 'FICHIER',
          cinMasque: 'FICHIER',
          code: issue.code,
          erreur: issue.message
        });
      }
      return {
        rows,
        errors,
        warnings,
        delimiter: parsed.delimiter,
        hasBom: parsed.hasBom,
        delimiterAmbiguous: parsed.delimiterAmbiguous,
        parseOk: false
      };
    }

    const aliasResolution = resolveCsvHeaderAliases(
      parsed.headers,
      SAP_RECONCILIATION_HEADER_ALIASES
    );

    if (aliasResolution.duplicateCanonicals.length > 0) {
      for (const dup of aliasResolution.duplicateCanonicals) {
        errors.push({
          ligne: parsed.rows[0]?.lineNumber || 1,
          cin: 'EN_TETE',
          cinMasque: 'EN_TETE',
          code: 'DUPLICATE_HEADER',
          erreur: `Colonne « ${dup.canonical} » dupliquée dans l’en-tête (${dup.headers.join(', ')}).`
        });
      }
      return {
        rows,
        errors,
        warnings,
        delimiter: parsed.delimiter,
        hasBom: parsed.hasBom,
        delimiterAmbiguous: parsed.delimiterAmbiguous,
        parseOk: false
      };
    }

    const cinIdx = aliasResolution.indexByCanonical.cin;
    const matIdx = aliasResolution.indexByCanonical.matricule;
    const statutIdx = aliasResolution.indexByCanonical.statut;
    const remIdx = aliasResolution.indexByCanonical.remarques;
    const nomIdx = aliasResolution.indexByCanonical.nom;
    const prenomIdx = aliasResolution.indexByCanonical.prenom;
    const siteIdx = aliasResolution.indexByCanonical.siteCode;
    const dateEntreeIdx = aliasResolution.indexByCanonical.dateEntree;

    if (cinIdx === undefined || matIdx === undefined) {
      const missing: string[] = [];
      if (cinIdx === undefined) missing.push('CIN');
      if (matIdx === undefined) missing.push('Matricule');
      errors.push({
        ligne: parsed.rows[0]?.lineNumber || 1,
        cin: 'EN_TETE',
        cinMasque: 'EN_TETE',
        code: 'MISSING_REQUIRED_HEADER',
        erreur: `En-tête obligatoire manquant : ${missing.join(', ')}. Colonnes attendues : CIN;Matricule;Statut;Remarques (alias acceptés).`
      });
      return {
        rows,
        errors,
        warnings,
        delimiter: parsed.delimiter,
        hasBom: parsed.hasBom,
        delimiterAmbiguous: parsed.delimiterAmbiguous,
        parseOk: false
      };
    }

    if (aliasResolution.unknownHeaders.length > 0) {
      warnings.push(
        `Colonne(s) supplémentaire(s) ignorée(s) : ${aliasResolution.unknownHeaders
          .map((h) => h.raw)
          .join(', ')}.`
      );
    }

    if (parsed.dataRows.length === 0) {
      errors.push({
        ligne: parsed.rows[0]?.lineNumber || 1,
        cin: 'FICHIER',
        cinMasque: 'FICHIER',
        code: 'NO_DATA_ROWS',
        erreur: 'Le fichier contient uniquement une ligne d’en-tête et aucune ligne de données.'
      });
      return {
        rows,
        errors,
        warnings,
        delimiter: parsed.delimiter,
        hasBom: parsed.hasBom,
        delimiterAmbiguous: parsed.delimiterAmbiguous,
        parseOk: false
      };
    }

    const headerCount = parsed.headers.length;

    for (const dataRow of parsed.dataRows) {
      const lineNum = dataRow.lineNumber;
      const cells = dataRow.cells;

      if (dataRow.columnCountMismatch) {
        const rawCinCandidate = (cells[cinIdx] || '').trim().toUpperCase();
        errors.push({
          ligne: lineNum,
          cin: rawCinCandidate || 'INCONNU',
          cinMasque: maskCinSafe(rawCinCandidate),
          code: 'INCONSISTENT_COLUMN_COUNT',
          erreur: `Nombre de colonnes incohérent (${cells.length} au lieu de ${headerCount} attendues). Ligne rejetée sans interprétation hasardeuse.`
        });
        continue;
      }

      const cin = (cells[cinIdx] || '').trim().toUpperCase();
      const matriculeAttribue = (cells[matIdx] || '').trim().toUpperCase();
      const rawStatut = (statutIdx !== undefined ? cells[statutIdx] || '' : 'VALIDE')
        .trim()
        .toUpperCase();
      const remarque =
        remIdx !== undefined && cells[remIdx] !== undefined && cells[remIdx].length > 0
          ? cells[remIdx]
          : undefined;
      const nom = nomIdx !== undefined ? (cells[nomIdx] || '').trim() || undefined : undefined;
      const prenom =
        prenomIdx !== undefined ? (cells[prenomIdx] || '').trim() || undefined : undefined;
      const siteCode =
        siteIdx !== undefined ? (cells[siteIdx] || '').trim() || undefined : undefined;
      const dateEntree =
        dateEntreeIdx !== undefined ? (cells[dateEntreeIdx] || '').trim() || undefined : undefined;

      if (!cin) {
        errors.push({
          ligne: lineNum,
          cin: 'INCONNU',
          cinMasque: 'INCONNU',
          code: 'MISSING_CIN',
          erreur: 'Numéro CIN manquant sur la ligne.'
        });
        continue;
      }

      const effectiveStatut: 'VALIDE' | 'REJETE' =
        rawStatut === 'REJETE' || rawStatut === 'REJECTED' ? 'REJETE' : 'VALIDE';

      if (effectiveStatut !== 'REJETE' && !matriculeAttribue) {
        errors.push({
          ligne: lineNum,
          cin,
          cinMasque: maskCinSafe(cin),
          code: 'MISSING_MATRICULE',
          erreur: 'Matricule manquant sur une ligne marquée valide (aucun matricule fabriqué automatiquement).'
        });
        continue;
      }

      rows.push({
        ligne: lineNum,
        cin,
        matriculeAttribue,
        statutSAP: effectiveStatut,
        rawStatut: rawStatut || 'VALIDE',
        remarque,
        nom,
        prenom,
        siteCode,
        dateEntree
      });
    }

    return {
      rows,
      errors,
      warnings,
      delimiter: parsed.delimiter,
      hasBom: parsed.hasBom,
      delimiterAmbiguous: parsed.delimiterAmbiguous,
      parseOk: true
    };
  }

  /**
   * Construit un aperçu complet et déterministe de réconciliation des matricules SANS modifier la base.
   */
  public previewReconciliation(params: {
    csvContent: string;
    fileName?: string;
    recruits: Recruit[];
    existingBatches: SapCsvBatch[];
    sites?: Site[];
    formatConfig?: Partial<SapValidationFormatConfig>;
    delimiter?: CsvDelimiter;
  }): SapReconciliationPreviewResult {
    const config: SapValidationFormatConfig = {
      ...DEFAULT_SAP_VALIDATION_FORMAT_CONFIG,
      ...(params.formatConfig || {})
    };
    const nomFichier = normalizeCsvFileName(params.fileName, 'import_matricules_local.csv');
    const empreinteContenu = `sap-csv-${computeDeterministicCsvFingerprint(params.csvContent || '')}`;

    // Détection déterministe d'un rejeu exact du même fichier
    const previousSameImport = params.existingBatches
      .filter((b) => b.type === 'IMPORT_MATRICULES' && b.empreinteContenu === empreinteContenu)
      .sort((a, b) => a.dateTraitement.localeCompare(b.dateTraitement))[0];

    const parsed = this.parseReconciliationCSV(params.csvContent || '', {
      delimiter: params.delimiter,
      maxBytes: config.maxBytes
    });

    const avertissements: string[] = [...parsed.warnings];
    if (previousSameImport) {
      avertissements.push(
        `Fichier déjà importé précédemment (lot ${previousSameImport.id} du ${previousSameImport.dateTraitement.slice(0, 10)}). Le rejeu est détecté : aucune duplication ni réattribution silencieuse ne sera effectuée.`
      );
    }

    const erreursGlobales: SapBatchLineError[] = [];
    const previewRows: SapReconciliationPreviewRow[] = [];

    if (!parsed.parseOk) {
      for (const err of parsed.errors) {
        erreursGlobales.push({
          ligne: err.ligne,
          cinMasque: err.cinMasque,
          code: err.code,
          severite: 'ERROR',
          message: err.erreur
        });
      }
      return {
        nomFichier,
        empreinteContenu,
        delimiter: parsed.delimiter,
        hasBom: parsed.hasBom,
        delimiterAmbiguous: parsed.delimiterAmbiguous,
        parseOk: false,
        estRejeu: Boolean(previousSameImport),
        lotOriginalId: previousSameImport?.id,
        lotOriginalDate: previousSameImport?.dateTraitement,
        totalLignes: 0,
        lignesValidesNouvelles: 0,
        lignesInchangees: 0,
        lignesConflits: 0,
        lignesRejeteesSource: 0,
        lignesInvalides: erreursGlobales.length,
        lignesAvecDivergences: 0,
        rows: [],
        erreursGlobales,
        avertissements,
        mentionDemonstration: SAP_DEMO_ADAPTER_NOTICE.fr
      };
    }

    // Index déterministes des recrues et des sites
    const recruitByCin = new Map<string, Recruit>();
    const recruitByMatricule = new Map<string, Recruit>();
    for (const rec of params.recruits) {
      const c = (rec.cin || '').trim().toUpperCase();
      if (c && !recruitByCin.has(c)) {
        recruitByCin.set(c, rec);
      }
      const m = (rec.matricule || '').trim().toUpperCase();
      if (m && !recruitByMatricule.has(m)) {
        recruitByMatricule.set(m, rec);
      }
    }

    const siteCodeById = new Map<string, string>();
    for (const s of params.sites || []) {
      siteCodeById.set(s.id, s.code.trim().toUpperCase());
    }

    // Ajouter d'abord les lignes rejetées dès le parsing (ex: colonnes incohérentes, CIN/matricule manquant)
    for (const err of parsed.errors) {
      const lineErr: SapBatchLineError = {
        ligne: err.ligne,
        cinMasque: err.cinMasque,
        code: err.code,
        severite: 'ERROR',
        message: err.erreur
      };
      previewRows.push({
        ligne: err.ligne,
        cinMasque: err.cinMasque,
        cinNormalized: err.cin === 'INCONNU' ? '' : err.cin,
        statutSource: 'INVALIDE',
        classification: 'INVALIDE',
        erreurs: [lineErr],
        divergences: []
      });
    }

    // Détection des doublons CIN et doublons Matricule à l'intérieur du même fichier
    const cinOccurrences = new Map<string, number[]>();
    const matriculeOccurrences = new Map<string, number[]>();
    for (const row of parsed.rows) {
      const cinList = cinOccurrences.get(row.cin) || [];
      cinList.push(row.ligne);
      cinOccurrences.set(row.cin, cinList);

      if (row.statutSAP === 'VALIDE' && row.matriculeAttribue) {
        const matList = matriculeOccurrences.get(row.matriculeAttribue) || [];
        matList.push(row.ligne);
        matriculeOccurrences.set(row.matriculeAttribue, matList);
      }
    }

    const seenCinFirstPass = new Set<string>();
    const seenMatFirstPass = new Set<string>();

    for (const row of parsed.rows) {
      const cinMasque = maskCinSafe(row.cin);
      const rowErrors: SapBatchLineError[] = [];
      const divergences: SapDivergenceWarning[] = [];

      // 1. Validation format CIN (règle configurable non officielle SAP)
      if (!config.cinPattern.test(row.cin)) {
        rowErrors.push({
          ligne: row.ligne,
          cinMasque,
          matricule: row.matriculeAttribue || undefined,
          code: 'INVALID_CIN_FORMAT',
          severite: 'ERROR',
          message: `Format CIN non conforme (${config.cinFormatHelp}).`
        });
      }

      // 2. Doublon CIN dans le fichier
      const cinLines = cinOccurrences.get(row.cin) || [];
      if (cinLines.length > 1) {
        if (seenCinFirstPass.has(row.cin)) {
          rowErrors.push({
            ligne: row.ligne,
            cinMasque,
            matricule: row.matriculeAttribue || undefined,
            code: 'DUPLICATE_CIN_IN_FILE',
            severite: 'ERROR',
            message: `Doublon de CIN dans le fichier (déjà présent aux lignes ${cinLines.join(', ')}).`
          });
        } else {
          // Même la première occurrence est signalée si les valeurs divergent ou en avertissement bloquant sur doublon
          seenCinFirstPass.add(row.cin);
          rowErrors.push({
            ligne: row.ligne,
            cinMasque,
            matricule: row.matriculeAttribue || undefined,
            code: 'DUPLICATE_CIN_IN_FILE',
            severite: 'ERROR',
            message: `CIN présent plusieurs fois dans le fichier (lignes ${cinLines.join(', ')}). Corrigez le doublon avant application.`
          });
        }
      } else {
        seenCinFirstPass.add(row.cin);
      }

      // 3. Ligne explicitement rejetée par la source
      if (row.statutSAP === 'REJETE') {
        const matchedRec = recruitByCin.get(row.cin);
        rowErrors.push({
          ligne: row.ligne,
          cinMasque,
          recrueId: matchedRec?.id,
          matricule: row.matriculeAttribue || undefined,
          code: 'SOURCE_REJECTED',
          severite: 'WARNING',
          message: row.remarque
            ? `Ligne rejetée par le fichier source : ${row.remarque}`
            : 'Ligne marquée REJETE dans le fichier source (aucun matricule appliqué).'
        });
        previewRows.push({
          ligne: row.ligne,
          cinMasque,
          cinNormalized: row.cin,
          recrueId: matchedRec?.id,
          recrueNomComplet: matchedRec ? `${matchedRec.prenom} ${matchedRec.nom}` : undefined,
          ancienMatricule: matchedRec?.matricule,
          nouveauMatricule: row.matriculeAttribue || undefined,
          statutSource: 'REJETE',
          remarque: row.remarque,
          classification: 'REJET_SOURCE',
          erreurs: rowErrors,
          divergences: []
        });
        continue;
      }

      // 4. Statut source non reconnu (ni VALIDE ni REJETE)
      if (
        row.rawStatut !== 'VALIDE' &&
        row.rawStatut !== 'VALID' &&
        row.rawStatut !== 'OK' &&
        row.rawStatut !== ''
      ) {
        rowErrors.push({
          ligne: row.ligne,
          cinMasque,
          matricule: row.matriculeAttribue || undefined,
          code: 'INVALID_SOURCE_STATUS',
          severite: 'ERROR',
          message: `Statut source non reconnu « ${row.rawStatut} » (valeurs attendues : VALIDE ou REJETE).`
        });
      }

      // 5. Validation format matricule (règle configurable non officielle SAP)
      if (!config.matriculePattern.test(row.matriculeAttribue)) {
        rowErrors.push({
          ligne: row.ligne,
          cinMasque,
          matricule: row.matriculeAttribue || undefined,
          code: 'INVALID_MATRICULE_FORMAT',
          severite: 'ERROR',
          message: `Format de matricule « ${row.matriculeAttribue} » non conforme (${config.matriculeFormatHelp}).`
        });
      }

      // 6. Doublon de matricule dans le même fichier
      const matLines = matriculeOccurrences.get(row.matriculeAttribue) || [];
      if (matLines.length > 1) {
        seenMatFirstPass.add(row.matriculeAttribue);
        rowErrors.push({
          ligne: row.ligne,
          cinMasque,
          matricule: row.matriculeAttribue,
          code: 'DUPLICATE_MATRICULE_IN_FILE',
          severite: 'ERROR',
          message: `Doublon de matricule « ${row.matriculeAttribue} » dans le fichier (lignes ${matLines.join(', ')}).`
        });
      } else {
        seenMatFirstPass.add(row.matriculeAttribue);
      }

      // 7. Recherche déterministe de la recrue par CIN
      const matchedRecruit = recruitByCin.get(row.cin);
      if (!matchedRecruit) {
        rowErrors.push({
          ligne: row.ligne,
          cinMasque,
          matricule: row.matriculeAttribue,
          code: 'UNKNOWN_CIN',
          severite: 'ERROR',
          message: `CIN inconnu (${cinMasque}) : aucun dossier recrue correspondant trouvé.`
        });
        previewRows.push({
          ligne: row.ligne,
          cinMasque,
          cinNormalized: row.cin,
          nouveauMatricule: row.matriculeAttribue,
          statutSource: 'VALIDE',
          remarque: row.remarque,
          classification: 'INVALIDE',
          erreurs: rowErrors,
          divergences: []
        });
        continue;
      }

      // 8. Vérification si le matricule est déjà attribué à une AUTRE recrue
      const ownerOfMatricule = recruitByMatricule.get(row.matriculeAttribue);
      if (ownerOfMatricule && ownerOfMatricule.id !== matchedRecruit.id) {
        rowErrors.push({
          ligne: row.ligne,
          cinMasque,
          recrueId: matchedRecruit.id,
          matricule: row.matriculeAttribue,
          code: 'MATRICULE_ALREADY_USED',
          severite: 'ERROR',
          message: `Le matricule « ${row.matriculeAttribue} » est déjà utilisé par un autre dossier (${ownerOfMatricule.id} — ${ownerOfMatricule.prenom} ${ownerOfMatricule.nom}).`
        });
        previewRows.push({
          ligne: row.ligne,
          cinMasque,
          cinNormalized: row.cin,
          recrueId: matchedRecruit.id,
          recrueNomComplet: `${matchedRecruit.prenom} ${matchedRecruit.nom}`,
          ancienMatricule: matchedRecruit.matricule,
          nouveauMatricule: row.matriculeAttribue,
          statutSource: 'VALIDE',
          remarque: row.remarque,
          classification: 'INVALIDE',
          erreurs: rowErrors,
          divergences: [],
          conflitAutreRecrueId: ownerOfMatricule.id
        });
        continue;
      }

      // 9. Contrôle des divergences optionnelles (nom, prénom, site, date d'entrée) lorsque fournis
      if (row.nom && normalizeComparableText(row.nom) !== normalizeComparableText(matchedRecruit.nom)) {
        divergences.push({
          champ: 'nom',
          valeurFichier: row.nom,
          valeurDossier: matchedRecruit.nom,
          message: `Divergence de nom : fichier « ${row.nom} » vs dossier « ${matchedRecruit.nom} ».`
        });
      }
      if (
        row.prenom &&
        normalizeComparableText(row.prenom) !== normalizeComparableText(matchedRecruit.prenom)
      ) {
        divergences.push({
          champ: 'prenom',
          valeurFichier: row.prenom,
          valeurDossier: matchedRecruit.prenom,
          message: `Divergence de prénom : fichier « ${row.prenom} » vs dossier « ${matchedRecruit.prenom} ».`
        });
      }
      if (row.siteCode) {
        const expectedSiteCode = (siteCodeById.get(matchedRecruit.siteId) || matchedRecruit.siteId)
          .trim()
          .toUpperCase();
        const fileSiteNorm = row.siteCode.trim().toUpperCase();
        if (
          fileSiteNorm !== expectedSiteCode &&
          fileSiteNorm !== matchedRecruit.siteId.trim().toUpperCase()
        ) {
          divergences.push({
            champ: 'siteCode',
            valeurFichier: row.siteCode,
            valeurDossier: expectedSiteCode,
            message: `Divergence de site : fichier « ${row.siteCode} » vs dossier « ${expectedSiteCode} ».`
          });
        }
      }
      if (row.dateEntree && row.dateEntree.trim() !== (matchedRecruit.dateEntree || '').trim()) {
        divergences.push({
          champ: 'dateEntree',
          valeurFichier: row.dateEntree,
          valeurDossier: matchedRecruit.dateEntree || '(non renseignée)',
          message: `Divergence de date d’entrée : fichier « ${row.dateEntree} » vs dossier « ${matchedRecruit.dateEntree || '(vide)'} ».`
        });
      }

      if (rowErrors.length > 0) {
        previewRows.push({
          ligne: row.ligne,
          cinMasque,
          cinNormalized: row.cin,
          recrueId: matchedRecruit.id,
          recrueNomComplet: `${matchedRecruit.prenom} ${matchedRecruit.nom}`,
          ancienMatricule: matchedRecruit.matricule,
          nouveauMatricule: row.matriculeAttribue,
          statutSource: 'VALIDE',
          remarque: row.remarque,
          classification: 'INVALIDE',
          erreurs: rowErrors,
          divergences
        });
        continue;
      }

      // 10. Matricule existant identique -> Rejouement idempotent sans changement
      const existingMat = (matchedRecruit.matricule || '').trim().toUpperCase();
      if (existingMat && existingMat === row.matriculeAttribue) {
        previewRows.push({
          ligne: row.ligne,
          cinMasque,
          cinNormalized: row.cin,
          recrueId: matchedRecruit.id,
          recrueNomComplet: `${matchedRecruit.prenom} ${matchedRecruit.nom}`,
          ancienMatricule: matchedRecruit.matricule,
          nouveauMatricule: row.matriculeAttribue,
          statutSource: 'VALIDE',
          remarque: row.remarque,
          classification: 'INCHANGE_IDEMPOTENT',
          erreurs: [],
          divergences
        });
        continue;
      }

      // 11. Matricule existant DIFFÉRENT -> CONFLIT exigeant résolution humaine explicite
      if (existingMat && existingMat !== row.matriculeAttribue) {
        const conflictErr: SapBatchLineError = {
          ligne: row.ligne,
          cinMasque,
          recrueId: matchedRecruit.id,
          matricule: row.matriculeAttribue,
          code: 'MATRICULE_CONFLICT',
          severite: 'CONFLICT',
          message: `Conflit de matricule pour ${matchedRecruit.id} (${cinMasque}) : matricule actuel « ${matchedRecruit.matricule} » différent du fichier « ${row.matriculeAttribue} ». Résolution humaine explicite requise (jamais d’écrasement silencieux).`
        };
        previewRows.push({
          ligne: row.ligne,
          cinMasque,
          cinNormalized: row.cin,
          recrueId: matchedRecruit.id,
          recrueNomComplet: `${matchedRecruit.prenom} ${matchedRecruit.nom}`,
          ancienMatricule: matchedRecruit.matricule,
          nouveauMatricule: row.matriculeAttribue,
          statutSource: 'VALIDE',
          remarque: row.remarque,
          classification: 'CONFLIT_MATRICULE',
          erreurs: [conflictErr],
          divergences
        });
        continue;
      }

      // 12. Cas nominal : nouvelle attribution de matricule sur recrue sans matricule
      previewRows.push({
        ligne: row.ligne,
        cinMasque,
        cinNormalized: row.cin,
        recrueId: matchedRecruit.id,
        recrueNomComplet: `${matchedRecruit.prenom} ${matchedRecruit.nom}`,
        ancienMatricule: undefined,
        nouveauMatricule: row.matriculeAttribue,
        statutSource: 'VALIDE',
        remarque: row.remarque,
        classification: 'VALIDE_NOUVEAU',
        erreurs: [],
        divergences
      });
    }

    previewRows.sort((a, b) => a.ligne - b.ligne);

    const lignesValidesNouvelles = previewRows.filter(
      (r) => r.classification === 'VALIDE_NOUVEAU'
    ).length;
    const lignesInchangees = previewRows.filter(
      (r) => r.classification === 'INCHANGE_IDEMPOTENT'
    ).length;
    const lignesConflits = previewRows.filter(
      (r) => r.classification === 'CONFLIT_MATRICULE'
    ).length;
    const lignesRejeteesSource = previewRows.filter(
      (r) => r.classification === 'REJET_SOURCE'
    ).length;
    const lignesInvalides = previewRows.filter((r) => r.classification === 'INVALIDE').length;
    const lignesAvecDivergences = previewRows.filter((r) => r.divergences.length > 0).length;

    if (lignesAvecDivergences > 0) {
      avertissements.push(
        `${lignesAvecDivergences} ligne(s) présente(nt) une divergence de nom, prénom, site ou date d’entrée par rapport au dossier local (données à vérifier).`
      );
    }

    return {
      nomFichier,
      empreinteContenu,
      delimiter: parsed.delimiter,
      hasBom: parsed.hasBom,
      delimiterAmbiguous: parsed.delimiterAmbiguous,
      parseOk: true,
      estRejeu: Boolean(previousSameImport),
      lotOriginalId: previousSameImport?.id,
      lotOriginalDate: previousSameImport?.dateTraitement,
      totalLignes: previewRows.length,
      lignesValidesNouvelles,
      lignesInchangees,
      lignesConflits,
      lignesRejeteesSource,
      lignesInvalides,
      lignesAvecDivergences,
      rows: previewRows,
      erreursGlobales,
      avertissements,
      mentionDemonstration: SAP_DEMO_ADAPTER_NOTICE.fr
    };
  }

  /**
   * Génère un rapport CSV sûr des erreurs, conflits et divergences (JAMAIS de CIN complet).
   */
  public generateErrorReportCSV(
    source: SapReconciliationPreviewResult | SapCsvBatch,
    options: { delimiter?: CsvDelimiter; includeBom?: boolean } = {}
  ): string {
    const delimiter = options.delimiter ?? ';';
    const includeBom = options.includeBom ?? true;
    const headers = [
      'Ligne',
      'CIN_Masque',
      'Recrue_ID',
      'Matricule',
      'Severite',
      'Code',
      'Message',
      'Mention'
    ];

    const entries: SapBatchLineError[] = [];

    if ('rows' in source) {
      entries.push(...source.erreursGlobales);
      for (const row of source.rows) {
        entries.push(...row.erreurs);
        for (const div of row.divergences) {
          entries.push({
            ligne: row.ligne,
            cinMasque: row.cinMasque,
            recrueId: row.recrueId,
            matricule: row.nouveauMatricule,
            code: `DIVERGENCE_${div.champ.toUpperCase()}`,
            severite: 'WARNING',
            message: div.message
          });
        }
      }
    } else {
      entries.push(...source.erreursParLigne);
    }

    const csvRows = entries.map((e) => [
      e.ligne,
      e.cinMasque || '',
      e.recrueId || '',
      e.matricule || '',
      e.severite,
      e.code,
      e.message,
      SAP_DEMO_ADAPTER_NOTICE.fr
    ]);

    return serializeCsv(headers, csvRows, {
      delimiter,
      includeBom,
      lineEnding: '\r\n',
      columnRoles: ['number', 'identifier', 'identifier', 'identifier', 'identifier', 'identifier', 'text', 'text']
    });
  }

  /**
   * Spécification de l'interface pour la future zone temporaire SAP (staged area).
   * Ne reporte que les compteurs de lots locaux, jamais une synchronisation directe SAP.
   */
  public getStagingAreaInfo(batches: SapCsvBatch[] = []): ISAPStagingArea {
    const latest = [...batches].sort((a, b) => b.dateTraitement.localeCompare(a.dateTraitement))[0];
    return {
      stagedBatchesCount: batches.length,
      lastSyncTimestamp: latest?.dateTraitement
    };
  }
}

export const sapConnector = new SAPConnectorService();
