/**
 * LEONI QualiTrack - Service d'Import CSV Employés (Phase 5 + Durcissement Phase 7)
 *
 * IMPORTANT :
 * « Import CSV de démonstration – aucune connexion SAP configurée »
 *
 * - Réutilise le parseur RFC 4180 strict (`parseCsvText`) et l'export sûr (`serializeCsv`) de `src/utils/csvUtils.ts`.
 * - Encodage UTF-8 (avec ou sans BOM), fins de ligne CRLF/LF, guillemets doublés, retours à la ligne entre guillemets.
 * - Détection déterministe du séparateur `;` ou `,` avec signalement d'ambiguïté, guillemets non fermés,
 *   nombre de colonnes incohérent et taille maximale configurable.
 * - Validation stricte des en-têtes (avec alias documentés), doublons matricule, site/poste connus, dates YYYY-MM-DD,
 *   statut ACTIF/INACTIF/SORTI et périodicité exclusivement 3, 6 ou 12.
 * - N'importe JAMAIS de compétences depuis du texte libre ambigu.
 * - Ignore et signale toute colonne sensible (CIN complet, téléphone, adresse, date de naissance).
 * - Empreinte déterministe par lot (`batchKey`) et par ligne (`rowFingerprint`) pour un import idempotent.
 */

import { Site, Workstation } from '../types';
import {
  EMPLOYEE_CSV_DEMO_NOTICE,
  EmployeeCsvParsedRow,
  EmployeeCsvPreviewResult,
  EmployeeCsvRowError,
  EmployeeStatus,
  ReevaluationPeriodicityMonths
} from '../types/employees';
import { isValidBusinessDate, isValidPeriodicityMonths } from '../engine/employeeCompetencyEngine';
import {
  CsvDelimiter,
  DEFAULT_CSV_MAX_BYTES,
  computeDeterministicCsvFingerprint,
  detectCsvDelimiterDeterministic,
  normalizeCsvHeader,
  parseCsvText,
  resolveCsvHeaderAliases,
  serializeCsv
} from '../utils/csvUtils';

export const EMPLOYEE_CSV_HEADERS = [
  'matricule',
  'nom',
  'prenom',
  'siteCode',
  'equipe',
  'segment',
  'ligne',
  'posteCode',
  'statut',
  'dateEntree',
  'dateDebutPoste',
  'periodiciteReevaluationMois'
] as const;

export const REQUIRED_EMPLOYEE_CSV_HEADERS = [
  'matricule',
  'nom',
  'prenom',
  'siteCode',
  'equipe',
  'segment',
  'posteCode',
  'dateEntree'
] as const;

export const EMPLOYEE_CSV_HEADER_ALIASES = {
  matricule: ['matricule', 'employee_id', 'matricule_employe', 'id_employe'],
  nom: ['nom', 'last_name', 'nom_famille'],
  prenom: ['prenom', 'first_name'],
  siteCode: ['sitecode', 'site_code', 'code_site', 'site'],
  equipe: ['equipe', 'team', 'shift'],
  segment: ['segment', 'atelier', 'unite'],
  ligne: ['ligne', 'line', 'ligne_production'],
  posteCode: ['postecode', 'poste_code', 'code_poste', 'workstation_code', 'poste'],
  statut: ['statut', 'status', 'etat'],
  dateEntree: ['dateentree', 'date_entree', 'date_entree_iso', 'entry_date'],
  dateDebutPoste: ['datedebutposte', 'date_debut_poste', 'station_start_date'],
  periodiciteReevaluationMois: [
    'periodicitereevaluationmois',
    'periodicite_reevaluation_mois',
    'periodicite_mois',
    'periodicite'
  ]
} as const;

const SENSITIVE_FORBIDDEN_COLUMN_PATTERNS = [
  'cin',
  'telephone',
  'tel',
  'phone',
  'adresse',
  'address',
  'datenaissance',
  'date_naissance',
  'birthdate',
  'dob'
];

export function generateEmployeeCsvTemplate(): string {
  const sampleRows = [
    [
      'L-EMP-9001',
      'BENALI',
      'Karima',
      'LEONI-BSK',
      'Équipe Matin',
      'Faisceau Habitacle',
      'Ligne 1',
      'PST-INS-01',
      'ACTIF',
      '2025-03-10',
      '2025-04-01',
      6
    ],
    [
      'L-EMP-9002',
      'TAHIRI',
      'Rachid',
      'LEONI-BSK',
      'Équipe Après-midi',
      'Faisceau Moteur',
      'Ligne 2',
      'PST-BAN-01',
      'ACTIF',
      '2024-11-15',
      '2025-01-31',
      12
    ],
    [
      'L-EMP-9003',
      'MANSOURI',
      'Salma',
      'LEONI-BSK',
      'Équipe Matin',
      'Faisceau Habitacle',
      'Ligne 3',
      'PST-BOL-01',
      'ACTIF',
      '2025-06-01',
      '2025-07-01',
      3
    ]
  ];

  return (
    serializeCsv(EMPLOYEE_CSV_HEADERS, sampleRows, {
      delimiter: ';',
      includeBom: true,
      lineEnding: '\n',
      columnRoles: [
        'identifier',
        'text',
        'text',
        'identifier',
        'text',
        'text',
        'text',
        'identifier',
        'identifier',
        'date_iso',
        'date_iso',
        'number'
      ]
    }) + '\n'
  );
}

/**
 * Compatibilité Phase 5 : parseur matriciel appuyé sur `parseCsvText` (RFC 4180 strict).
 */
export function parseCsvMatrix(rawText: string, delimiter: CsvDelimiter): string[][] {
  const parsed = parseCsvText(rawText, {
    delimiter,
    expectMultipleColumns: false,
    strictColumnCount: false
  });
  return parsed.rows.map((r) => r.cells);
}

/**
 * Compatibilité Phase 5 : détection déterministe du séparateur `;` ou `,`.
 */
export function detectCsvDelimiter(rawText: string): CsvDelimiter {
  return detectCsvDelimiterDeterministic(rawText, false).delimiter;
}

export function previewEmployeeCsvImport(params: {
  csvText: string;
  fileName: string;
  sites: Site[];
  workstations: Workstation[];
  maxBytes?: number;
}): EmployeeCsvPreviewResult {
  const { csvText, fileName, sites, workstations, maxBytes } = params;

  const parsed = parseCsvText(csvText, {
    maxBytes: maxBytes ?? DEFAULT_CSV_MAX_BYTES,
    expectMultipleColumns: true,
    strictColumnCount: false
  });

  if (!parsed.ok || parsed.rows.length === 0) {
    const rejected: EmployeeCsvRowError[] =
      parsed.errors.length > 0
        ? parsed.errors.map((e) => ({ ligne: e.line, message: e.message }))
        : [{ ligne: 1, message: 'Fichier CSV vide : aucun en-tête détecté.' }];

    return {
      fileName,
      batchKey: `csv-invalid-${computeDeterministicCsvFingerprint(csvText || fileName)}`,
      delimiter: parsed.delimiter,
      headersValid: false,
      missingHeaders:
        parsed.errors.some((e) => e.code === 'EMPTY_FILE')
          ? [...REQUIRED_EMPLOYEE_CSV_HEADERS]
          : [],
      ignoredSensitiveColumns: [],
      totalDataRows: 0,
      validRows: [],
      rejectedRows: rejected,
      mentionDemonstration: EMPLOYEE_CSV_DEMO_NOTICE.fr
    };
  }

  const rawHeaders = parsed.headers;
  const ignoredSensitiveColumns: string[] = [];
  rawHeaders.forEach((h) => {
    const norm = normalizeCsvHeader(h);
    const compact = norm.replace(/_/g, '');
    if (
      SENSITIVE_FORBIDDEN_COLUMN_PATTERNS.some(
        (p) => norm === p || norm.includes(p) || compact === p || compact.includes(p)
      )
    ) {
      ignoredSensitiveColumns.push(h.trim());
    }
  });

  const resolvedHeaders = resolveCsvHeaderAliases(rawHeaders, EMPLOYEE_CSV_HEADER_ALIASES);
  const missingHeaders = REQUIRED_EMPLOYEE_CSV_HEADERS.filter(
    (req) => resolvedHeaders.indexByCanonical[req] === undefined
  );

  if (missingHeaders.length > 0) {
    return {
      fileName,
      batchKey: `csv-invalid-${computeDeterministicCsvFingerprint(csvText)}`,
      delimiter: parsed.delimiter,
      headersValid: false,
      missingHeaders,
      ignoredSensitiveColumns,
      totalDataRows: parsed.dataRows.length,
      validRows: [],
      rejectedRows: [
        {
          ligne: parsed.rows[0]?.lineNumber || 1,
          message: `En-tête(s) obligatoire(s) manquant(s) : ${missingHeaders.join(', ')}.`
        }
      ],
      mentionDemonstration: EMPLOYEE_CSV_DEMO_NOTICE.fr
    };
  }

  const siteByCodeOrId = new Map<string, Site>();
  for (const s of sites) {
    siteByCodeOrId.set(s.code.trim().toUpperCase(), s);
    siteByCodeOrId.set(s.id.trim().toUpperCase(), s);
  }

  const wsByCodeOrId = new Map<string, Workstation>();
  for (const ws of workstations) {
    wsByCodeOrId.set(ws.code.trim().toUpperCase(), ws);
    wsByCodeOrId.set(ws.id.trim().toUpperCase(), ws);
  }

  const getCell = (
    row: string[],
    canonical: keyof typeof EMPLOYEE_CSV_HEADER_ALIASES
  ): string => {
    const idx = resolvedHeaders.indexByCanonical[canonical];
    if (idx === undefined) return '';
    return (row[idx] || '').trim();
  };

  const validRows: EmployeeCsvParsedRow[] = [];
  const rejectedRows: EmployeeCsvRowError[] = [];
  const seenMatricules = new Map<string, number>();

  for (const dataRow of parsed.dataRows) {
    const lineNum = dataRow.lineNumber;
    const row = dataRow.cells;
    const rowErrors: EmployeeCsvRowError[] = [];

    if (dataRow.columnCountMismatch) {
      rejectedRows.push({
        ligne: lineNum,
        matricule: getCell(row, 'matricule').toUpperCase() || undefined,
        message: `Nombre de colonnes incohérent (${row.length} au lieu de ${rawHeaders.length} attendues).`
      });
      continue;
    }

    const matricule = getCell(row, 'matricule').toUpperCase();
    const nom = getCell(row, 'nom');
    const prenom = getCell(row, 'prenom');
    const siteCodeRaw = getCell(row, 'siteCode');
    const equipe = getCell(row, 'equipe');
    const segment = getCell(row, 'segment');
    const ligneProduction = getCell(row, 'ligne') || undefined;
    const posteCodeRaw = getCell(row, 'posteCode');
    const statutRaw = (getCell(row, 'statut') || 'ACTIF').toUpperCase();
    const dateEntree = getCell(row, 'dateEntree');
    const dateDebutPosteRaw = getCell(row, 'dateDebutPoste') || dateEntree;
    const periodiciteRaw = getCell(row, 'periodiciteReevaluationMois');

    if (!matricule) {
      rowErrors.push({ ligne: lineNum, champ: 'matricule', message: 'Matricule manquant.' });
    } else if (seenMatricules.has(matricule)) {
      rowErrors.push({
        ligne: lineNum,
        matricule,
        champ: 'matricule',
        message: `Doublon de matricule « ${matricule} » dans le fichier (déjà présent ligne ${seenMatricules.get(matricule)}).`
      });
    } else {
      seenMatricules.set(matricule, lineNum);
    }

    if (!nom) {
      rowErrors.push({ ligne: lineNum, matricule, champ: 'nom', message: 'Nom manquant.' });
    }
    if (!prenom) {
      rowErrors.push({ ligne: lineNum, matricule, champ: 'prenom', message: 'Prénom manquant.' });
    }
    if (!equipe) {
      rowErrors.push({ ligne: lineNum, matricule, champ: 'equipe', message: 'Équipe manquante.' });
    }
    if (!segment) {
      rowErrors.push({ ligne: lineNum, matricule, champ: 'segment', message: 'Segment manquant.' });
    }

    const site = siteByCodeOrId.get(siteCodeRaw.toUpperCase());
    if (!site) {
      rowErrors.push({
        ligne: lineNum,
        matricule,
        champ: 'siteCode',
        message: `Site inconnu : « ${siteCodeRaw || '(vide)'} ».`
      });
    }

    const ws = wsByCodeOrId.get(posteCodeRaw.toUpperCase());
    if (!ws) {
      rowErrors.push({
        ligne: lineNum,
        matricule,
        champ: 'posteCode',
        message: `Poste inconnu : « ${posteCodeRaw || '(vide)'} ».`
      });
    }

    let statut: EmployeeStatus = 'ACTIF';
    if (statutRaw === 'ACTIF' || statutRaw === 'INACTIF' || statutRaw === 'SORTI') {
      statut = statutRaw;
    } else {
      rowErrors.push({
        ligne: lineNum,
        matricule,
        champ: 'statut',
        message: `Statut invalide « ${statutRaw} » (valeurs autorisées : ACTIF, INACTIF, SORTI).`
      });
    }

    if (!isValidBusinessDate(dateEntree)) {
      rowErrors.push({
        ligne: lineNum,
        matricule,
        champ: 'dateEntree',
        message: `Date d’entrée invalide « ${dateEntree} » (format strict YYYY-MM-DD requis).`
      });
    }

    if (!isValidBusinessDate(dateDebutPosteRaw)) {
      rowErrors.push({
        ligne: lineNum,
        matricule,
        champ: 'dateDebutPoste',
        message: `Date de début poste invalide « ${dateDebutPosteRaw} » (format strict YYYY-MM-DD requis).`
      });
    }

    let periodiciteReevaluationMois: ReevaluationPeriodicityMonths | undefined;
    if (periodiciteRaw !== '') {
      const parsedPer = Number(periodiciteRaw);
      if (isValidPeriodicityMonths(parsedPer)) {
        periodiciteReevaluationMois = parsedPer;
      } else {
        rowErrors.push({
          ligne: lineNum,
          matricule,
          champ: 'periodiciteReevaluationMois',
          message: `Périodicité invalide « ${periodiciteRaw} » (uniquement 3, 6 ou 12 mois autorisés).`
        });
      }
    }

    if (rowErrors.length > 0) {
      rejectedRows.push(...rowErrors);
      continue;
    }

    const canonicalPayload = [
      matricule,
      nom.toUpperCase(),
      prenom,
      site!.id,
      equipe,
      segment,
      ligneProduction || '',
      ws!.id,
      statut,
      dateEntree,
      dateDebutPosteRaw,
      periodiciteReevaluationMois ?? ''
    ].join('|');

    validRows.push({
      ligne: lineNum,
      matricule,
      nom: nom.toUpperCase(),
      prenom,
      siteId: site!.id,
      siteCode: site!.code,
      equipe,
      segment,
      ligneProduction,
      postePrincipalId: ws!.id,
      posteCode: ws!.code,
      statut,
      dateEntree,
      dateDebutPoste: dateDebutPosteRaw,
      periodiciteReevaluationMois,
      rowFingerprint: `row-${computeDeterministicCsvFingerprint(canonicalPayload)}`
    });
  }

  const batchCanonical = validRows
    .map((r) => r.rowFingerprint)
    .sort()
    .join(',');
  const batchKey = `batch-${computeDeterministicCsvFingerprint(batchCanonical || csvText.trim())}`;

  return {
    fileName,
    batchKey,
    delimiter: parsed.delimiter,
    headersValid: true,
    missingHeaders: [],
    ignoredSensitiveColumns,
    totalDataRows: parsed.dataRows.length,
    validRows,
    rejectedRows,
    mentionDemonstration: EMPLOYEE_CSV_DEMO_NOTICE.fr
  };
}
