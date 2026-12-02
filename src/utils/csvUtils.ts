/**
 * LEONI QualiTrack - Phase 7 : Moteur CSV Réutilisable (Parseur RFC 4180 strict + Export CSV Sûr)
 *
 * Fonctionnalités garanties (100% pur, sans effet de bord ni dépendance navigateur/réseau) :
 * - Lecture UTF-8 avec ou sans BOM (\uFEFF) ;
 * - Détection déterministe du séparateur `;` ou `,` avec signalement explicite en cas d'ambiguïté ;
 * - Fins de ligne CRLF (\r\n), LF (\n) et CR (\r) ;
 * - Guillemets doubles, échappement par doublement (""), séparateurs et retours à la ligne entre guillemets ;
 * - Préservation des espaces significatifs dans les champs entre guillemets, trim externe sur champs non quotés ;
 * - Ignorance des lignes vides avec traçabilité du compteur ;
 * - Détection explicite des erreurs : fichier vide, taille max dépassée, guillemets non fermés,
 *   nombre de colonnes incohérent, format ambigu ;
 * - Résolution d'en-têtes avec alias documentés ;
 * - Export CSV sûr : échappement systématique, BOM UTF-8 optionnel pour Excel, protection documentée
 *   contre l'injection de formules Excel (=, +, -, @) sans altérer les identifiants légitimes ni les dates ISO,
 *   blocage des payloads base64 / pièces jointes.
 */

export type CsvDelimiter = ';' | ',';

export type CsvColumnRole = 'identifier' | 'date_iso' | 'number' | 'text';

export const DEFAULT_CSV_MAX_BYTES = 5 * 1024 * 1024; // 5 Mo

/**
 * Stratégie documentée anti-injection de formules tableur (Excel / LibreOffice Calc) :
 *
 * 1. Les identifiants légitimes (`identifier` : CIN, matricule, ID technique) et dates ISO (`date_iso` : YYYY-MM-DD)
 *    ne sont JAMAIS modifiés silencieusement lorsqu'ils respectent leur format métier sûr
 *    (alphanumérique / tiret / point / slash ne débutant pas par un opérateur de formule).
 * 2. Les nombres purs (`number`, ex. `-5` jours d'écart ou `95.5`) sont préservés tels quels lorsqu'ils correspondent
 *    strictement à `/^-?\d+(\.\d+)?$/` (aucun opérateur d'expression type `-2+3` ou `=1+1`).
 * 3. Toute cellule texte (ou valeur inattendue) commençant par `=`, `+`, `-`, `@` — y compris après des espaces ou
 *    caractères de contrôle (`\t`, `\r`, `\n`) — est neutralisée par préfixage d'une apostrophe simple `'`.
 *    Dans Excel et LibreOffice, l'apostrophe force l'interprétation en texte littéral sans altérer la lisibilité
 *    visuelle et empêche l'exécution de commandes DDE / formules (`=CMD|...`, `+1+1`, `-2+3`, `@SUM(...)`).
 * 4. Toute donnée binaire / Data URL `base64` (`data:...;base64,...`) est rejetée et remplacée par un marqueur sûr
 *    afin qu'aucune pièce jointe encodée ne puisse être exportée en CSV.
 */
export const CSV_FORMULA_INJECTION_STRATEGY = {
  neutralizerPrefix: "'",
  dangerousLeadingChars: ['=', '+', '-', '@'] as const,
  descriptionFr:
    "Neutralisation par préfixe apostrophe (') des valeurs commençant par =, +, - ou @ (hors identifiants/dates ISO légitimes et nombres purs), afin de prévenir l'injection de formules Excel sans altérer les matricules, CIN ou dates ISO.",
  descriptionEn:
    "Leading apostrophe (') neutralization for values starting with =, +, - or @ (excluding valid identifiers, ISO dates, and plain numbers) to prevent spreadsheet formula injection while keeping IDs and ISO dates intact."
} as const;

export type CsvParseErrorCode =
  | 'EMPTY_FILE'
  | 'FILE_TOO_LARGE'
  | 'AMBIGUOUS_DELIMITER'
  | 'UNCLOSED_QUOTE'
  | 'MALFORMED_QUOTE'
  | 'INCONSISTENT_COLUMN_COUNT';

export interface CsvParseIssue {
  code: CsvParseErrorCode;
  line: number;
  severity: 'ERROR' | 'WARNING';
  message: string;
  expectedColumns?: number;
  actualColumns?: number;
}

export interface ParsedCsvRow {
  /** Numéro de ligne physique (1-based) du début de l'enregistrement dans le fichier source */
  lineNumber: number;
  /** Valeurs des colonnes */
  cells: string[];
  /** True si le nombre de colonnes diffère de l'en-tête */
  columnCountMismatch: boolean;
}

export interface CsvParseOptions {
  /** Séparateur forcé ; si omis, détection déterministe entre `;` et `,` */
  delimiter?: CsvDelimiter;
  /** Taille maximale autorisée en octets UTF-8 (défaut 5 Mo) */
  maxBytes?: number;
  /** Si true, exige un en-tête multi-colonnes (> 1 colonne) pour la détection de séparateur */
  expectMultipleColumns?: boolean;
  /** Si true, échoue en erreur bloquante si une ligne a un nombre de colonnes différent de l'en-tête */
  strictColumnCount?: boolean;
}

export interface CsvParseResult {
  ok: boolean;
  delimiter: CsvDelimiter;
  delimiterAmbiguous: boolean;
  hasBom: boolean;
  byteLength: number;
  skippedEmptyLines: number;
  /** Première ligne logique (en-tête) */
  headers: string[];
  /** Toutes les lignes logiques non vides (incluant l'en-tête à l'index 0) */
  rows: ParsedCsvRow[];
  /** Uniquement les lignes de données (après l'en-tête) */
  dataRows: ParsedCsvRow[];
  errors: CsvParseIssue[];
  warnings: CsvParseIssue[];
}

export interface CsvSerializeOptions {
  delimiter?: CsvDelimiter;
  includeBom?: boolean;
  lineEnding?: '\r\n' | '\n';
  /** Rôles par colonne (alignés sur headers) pour préserver identifiants/dates ISO/nombres purs */
  columnRoles?: CsvColumnRole[];
}

/**
 * Calcule la taille UTF-8 exacte d'une chaîne (compatible navigateur et Node sans Buffer obligatoire).
 */
export function getUtf8ByteLength(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).length;
  }
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i += 1;
    } else bytes += 3;
  }
  return bytes;
}

/**
 * Empreinte déterministe FNV-1a 64 bits (hex 16 caractères, non cryptographique) pour détecter
 * l'identité exacte d'un contenu ou d'un lot CSV.
 */
export function computeDeterministicCsvFingerprint(input: string): string {
  const normalized = input.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((i & 0xff) << 1);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * Normalise un nom d'en-tête CSV pour comparaison insensible à la casse, aux accents et aux séparateurs.
 */
export function normalizeCsvHeader(rawHeader: string): string {
  return rawHeader
    .replace(/^\uFEFF/, '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Résout une liste d'en-têtes CSV à partir d'une table d'alias canoniques documentée.
 */
export function resolveCsvHeaderAliases<TCanonical extends string>(
  rawHeaders: string[],
  aliasMap: Record<TCanonical, readonly string[]>
): {
  indexByCanonical: Partial<Record<TCanonical, number>>;
  rawHeaderByCanonical: Partial<Record<TCanonical, string>>;
  unknownHeaders: Array<{ index: number; raw: string; normalized: string }>;
  duplicateCanonicals: Array<{ canonical: TCanonical; headers: string[] }>;
} {
  const lookup = new Map<string, TCanonical>();
  (Object.keys(aliasMap) as TCanonical[]).forEach((canonical) => {
    lookup.set(normalizeCsvHeader(canonical), canonical);
    for (const alias of aliasMap[canonical]) {
      lookup.set(normalizeCsvHeader(alias), canonical);
    }
  });

  const indexByCanonical: Partial<Record<TCanonical, number>> = {};
  const rawHeaderByCanonical: Partial<Record<TCanonical, string>> = {};
  const seenCanonicals = new Map<TCanonical, string[]>();
  const unknownHeaders: Array<{ index: number; raw: string; normalized: string }> = [];

  rawHeaders.forEach((raw, index) => {
    const normalized = normalizeCsvHeader(raw);
    const canonical = lookup.get(normalized);
    if (!canonical) {
      if (raw.trim().length > 0) {
        unknownHeaders.push({ index, raw: raw.trim(), normalized });
      }
      return;
    }

    const list = seenCanonicals.get(canonical) || [];
    list.push(raw.trim());
    seenCanonicals.set(canonical, list);

    if (indexByCanonical[canonical] === undefined) {
      indexByCanonical[canonical] = index;
      rawHeaderByCanonical[canonical] = raw.trim();
    }
  });

  const duplicateCanonicals: Array<{ canonical: TCanonical; headers: string[] }> = [];
  seenCanonicals.forEach((headers, canonical) => {
    if (headers.length > 1) {
      duplicateCanonicals.push({ canonical, headers });
    }
  });

  return {
    indexByCanonical,
    rawHeaderByCanonical,
    unknownHeaders,
    duplicateCanonicals
  };
}

/**
 * Compte les occurrences hors guillemets d'un caractère séparateur sur les N premiers enregistrements logiques.
 */
function countUnquotedDelimitersPerSampleRow(
  cleanText: string,
  delimiter: CsvDelimiter,
  maxSampleRows = 6
): number[] {
  const counts: number[] = [];
  let inQuotes = false;
  let currentCount = 0;
  let hasNonSpaceOnRow = false;

  for (let i = 0; i < cleanText.length && counts.length < maxSampleRows; i++) {
    const ch = cleanText[i];
    const next = cleanText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
      hasNonSpaceOnRow = true;
    } else if (ch === delimiter) {
      currentCount += 1;
      hasNonSpaceOnRow = true;
    } else if (ch === '\r' && next === '\n') {
      if (hasNonSpaceOnRow) counts.push(currentCount);
      currentCount = 0;
      hasNonSpaceOnRow = false;
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      if (hasNonSpaceOnRow) counts.push(currentCount);
      currentCount = 0;
      hasNonSpaceOnRow = false;
    } else if (ch !== ' ' && ch !== '\t') {
      hasNonSpaceOnRow = true;
    }
  }

  if (hasNonSpaceOnRow && counts.length < maxSampleRows) {
    counts.push(currentCount);
  }

  return counts;
}

/**
 * Détection déterministe du séparateur `;` ou `,` avec détection explicite d'ambiguïté.
 */
export function detectCsvDelimiterDeterministic(
  rawText: string,
  expectMultipleColumns = true
): {
  delimiter: CsvDelimiter;
  ambiguous: boolean;
  reason?: string;
} {
  const clean = rawText.replace(/^\uFEFF/, '');
  const semiCounts = countUnquotedDelimitersPerSampleRow(clean, ';');
  const commaCounts = countUnquotedDelimitersPerSampleRow(clean, ',');

  if (semiCounts.length === 0) {
    return { delimiter: ';', ambiguous: false };
  }

  const headerSemi = semiCounts[0] || 0;
  const headerComma = commaCounts[0] || 0;

  if (headerSemi > 0 && headerComma === 0) {
    return { delimiter: ';', ambiguous: false };
  }
  if (headerComma > 0 && headerSemi === 0) {
    return { delimiter: ',', ambiguous: false };
  }

  // Aucun séparateur détecté sur l'en-tête
  if (headerSemi === 0 && headerComma === 0) {
    if (expectMultipleColumns) {
      return {
        delimiter: ';',
        ambiguous: true,
        reason:
          'Aucun séparateur CSV reconnu (« ; » ou « , ») détecté sur la ligne d’en-tête. Vérifiez le format du fichier.'
      };
    }
    return { delimiter: ';', ambiguous: false };
  }

  // Cas délicat : l'en-tête contient à la fois `;` et `,` hors guillemets
  const isConsistent = (counts: number[]) =>
    counts.length >= 2 && counts[0] > 0 && counts.every((c) => c === counts[0]);

  const semiConsistent = isConsistent(semiCounts);
  const commaConsistent = isConsistent(commaCounts);

  if (semiConsistent && !commaConsistent) {
    return { delimiter: ';', ambiguous: false };
  }
  if (commaConsistent && !semiConsistent) {
    return { delimiter: ',', ambiguous: false };
  }

  return {
    delimiter: headerSemi >= headerComma ? ';' : ',',
    ambiguous: true,
    reason: `Format CSV ambigu : la ligne d’en-tête contient à la fois « ; » (${headerSemi}) et « , » (${headerComma}) hors guillemets. Veuillez choisir un séparateur unique ou encadrer les textes par des guillemets doubles.`
  };
}

/**
 * Parseur CSV RFC 4180 complet, pur et déterministe.
 * Ne découpe jamais par simple `line.split(';')` ou `line.split(',')`.
 */
export function parseCsvText(rawText: string, options: CsvParseOptions = {}): CsvParseResult {
  const maxBytes = options.maxBytes ?? DEFAULT_CSV_MAX_BYTES;
  const byteLength = getUtf8ByteLength(rawText || '');
  const hasBom = typeof rawText === 'string' && rawText.startsWith('\uFEFF');

  if (byteLength > maxBytes) {
    return {
      ok: false,
      delimiter: options.delimiter || ';',
      delimiterAmbiguous: false,
      hasBom,
      byteLength,
      skippedEmptyLines: 0,
      headers: [],
      rows: [],
      dataRows: [],
      errors: [
        {
          code: 'FILE_TOO_LARGE',
          line: 1,
          severity: 'ERROR',
          message: `Fichier CSV trop volumineux (${Math.ceil(byteLength / 1024)} Ko > limite maximale configurée de ${Math.ceil(maxBytes / 1024)} Ko).`
        }
      ],
      warnings: []
    };
  }

  const clean = (rawText || '').replace(/^\uFEFF/, '');
  if (clean.trim().length === 0) {
    return {
      ok: false,
      delimiter: options.delimiter || ';',
      delimiterAmbiguous: false,
      hasBom,
      byteLength,
      skippedEmptyLines: 0,
      headers: [],
      rows: [],
      dataRows: [],
      errors: [
        {
          code: 'EMPTY_FILE',
          line: 1,
          severity: 'ERROR',
          message: 'Fichier CSV vide : aucune donnée ni en-tête détecté.'
        }
      ],
      warnings: []
    };
  }

  const errors: CsvParseIssue[] = [];
  const warnings: CsvParseIssue[] = [];

  let delimiter: CsvDelimiter;
  let delimiterAmbiguous = false;

  if (options.delimiter) {
    delimiter = options.delimiter;
  } else {
    const detected = detectCsvDelimiterDeterministic(
      clean,
      options.expectMultipleColumns ?? true
    );
    delimiter = detected.delimiter;
    delimiterAmbiguous = detected.ambiguous;
    if (detected.ambiguous && detected.reason) {
      errors.push({
        code: 'AMBIGUOUS_DELIMITER',
        line: 1,
        severity: 'ERROR',
        message: detected.reason
      });
    }
  }

  // Machine à états RFC 4180 :
  // - Préserve les espaces significatifs DANS les champs entre guillemets
  // - Trim externe uniquement sur les champs NON quotés
  // - Autorise les espaces entre séparateur et guillemet ouvrant/fermant
  // - Traque la ligne physique de début de chaque enregistrement et de chaque guillemet ouvert
  const logicalRows: Array<{ lineNumber: number; cells: string[] }> = [];
  let skippedEmptyLines = 0;

  let currentRow: string[] = [];
  let currentField = '';
  let fieldState: 'START' | 'UNQUOTED' | 'QUOTED' | 'AFTER_QUOTED' = 'START';
  let leadingSpacesBuffer = '';
  let rowStartLine = 1;
  let currentLine = 1;
  let quoteOpenedAtLine = 1;
  let rowHasAnyContent = false;

  const finalizeField = () => {
    if (fieldState === 'QUOTED' || fieldState === 'AFTER_QUOTED') {
      currentRow.push(currentField);
    } else if (fieldState === 'START') {
      currentRow.push('');
    } else {
      currentRow.push(currentField.trim());
    }
    currentField = '';
    leadingSpacesBuffer = '';
    fieldState = 'START';
  };

  const finalizeRow = () => {
    finalizeField();
    const isRowEmpty =
      !rowHasAnyContent && currentRow.length === 1 && currentRow[0].trim() === '';
    if (isRowEmpty) {
      skippedEmptyLines += 1;
    } else if (currentRow.every((c) => c.trim() === '')) {
      skippedEmptyLines += 1;
    } else {
      logicalRows.push({
        lineNumber: rowStartLine,
        cells: currentRow
      });
    }
    currentRow = [];
    rowHasAnyContent = false;
  };

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (fieldState === 'QUOTED') {
      if (ch === '"') {
        if (next === '"') {
          currentField += '"';
          i += 1;
        } else {
          fieldState = 'AFTER_QUOTED';
        }
      } else {
        if (ch === '\r' && next === '\n') {
          currentField += '\n';
          currentLine += 1;
          i += 1;
        } else if (ch === '\n' || ch === '\r') {
          currentField += '\n';
          currentLine += 1;
        } else {
          currentField += ch;
        }
      }
      continue;
    }

    if (fieldState === 'AFTER_QUOTED') {
      if (ch === delimiter) {
        finalizeField();
      } else if (ch === '\r' && next === '\n') {
        finalizeRow();
        currentLine += 1;
        rowStartLine = currentLine;
        i += 1;
      } else if (ch === '\n' || ch === '\r') {
        finalizeRow();
        currentLine += 1;
        rowStartLine = currentLine;
      } else if (ch === ' ' || ch === '\t') {
        // Espaces tolérés après le guillemet fermant
      } else {
        errors.push({
          code: 'MALFORMED_QUOTE',
          line: currentLine,
          severity: 'ERROR',
          message: `Guillemet mal formé ligne ${currentLine} : caractère inattendu « ${ch} » après un guillemet fermant.`
        });
        currentField += ch;
        fieldState = 'UNQUOTED';
      }
      continue;
    }

    if (fieldState === 'START') {
      if (currentRow.length === 0 && !rowHasAnyContent) {
        rowStartLine = currentLine;
      }
      if (ch === ' ' || ch === '\t') {
        leadingSpacesBuffer += ch;
        continue;
      }
      if (ch === '"') {
        leadingSpacesBuffer = '';
        fieldState = 'QUOTED';
        quoteOpenedAtLine = currentLine;
        rowHasAnyContent = true;
        continue;
      }
      if (ch === delimiter) {
        rowHasAnyContent = true;
        finalizeField();
        continue;
      }
      if (ch === '\r' && next === '\n') {
        finalizeRow();
        currentLine += 1;
        rowStartLine = currentLine;
        i += 1;
        continue;
      }
      if (ch === '\n' || ch === '\r') {
        finalizeRow();
        currentLine += 1;
        rowStartLine = currentLine;
        continue;
      }
      currentField = leadingSpacesBuffer + ch;
      leadingSpacesBuffer = '';
      fieldState = 'UNQUOTED';
      rowHasAnyContent = true;
      continue;
    }

    // fieldState === 'UNQUOTED'
    if (ch === delimiter) {
      finalizeField();
    } else if (ch === '\r' && next === '\n') {
      finalizeRow();
      currentLine += 1;
      rowStartLine = currentLine;
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      finalizeRow();
      currentLine += 1;
      rowStartLine = currentLine;
    } else if (ch === '"') {
      errors.push({
        code: 'MALFORMED_QUOTE',
        line: currentLine,
        severity: 'ERROR',
        message: `Guillemet double non échappé au milieu d’un champ non quoté ligne ${currentLine}.`
      });
      currentField += ch;
    } else {
      currentField += ch;
    }
  }

  if (fieldState === 'QUOTED') {
    errors.push({
      code: 'UNCLOSED_QUOTE',
      line: quoteOpenedAtLine,
      severity: 'ERROR',
      message: `Guillemet non fermé ouvert à la ligne ${quoteOpenedAtLine}.`
    });
  } else if (rowHasAnyContent || currentRow.length > 0 || currentField.length > 0) {
    finalizeRow();
  }

  if (logicalRows.length === 0) {
    if (errors.length === 0) {
      errors.push({
        code: 'EMPTY_FILE',
        line: 1,
        severity: 'ERROR',
        message: 'Fichier CSV vide : aucune ligne exploitable.'
      });
    }
    return {
      ok: false,
      delimiter,
      delimiterAmbiguous,
      hasBom,
      byteLength,
      skippedEmptyLines,
      headers: [],
      rows: [],
      dataRows: [],
      errors,
      warnings
    };
  }

  const headerColumnCount = logicalRows[0].cells.length;
  const parsedRows: ParsedCsvRow[] = logicalRows.map((row, idx) => {
    const mismatch = idx > 0 && row.cells.length !== headerColumnCount;
    if (mismatch) {
      const issue: CsvParseIssue = {
        code: 'INCONSISTENT_COLUMN_COUNT',
        line: row.lineNumber,
        severity: options.strictColumnCount ? 'ERROR' : 'WARNING',
        expectedColumns: headerColumnCount,
        actualColumns: row.cells.length,
        message: `Nombre de colonnes incohérent ligne ${row.lineNumber} : ${row.cells.length} colonne(s) trouvée(s) au lieu de ${headerColumnCount} attendue(s).`
      };
      if (options.strictColumnCount) {
        errors.push(issue);
      } else {
        warnings.push(issue);
      }
    }
    return {
      lineNumber: row.lineNumber,
      cells: row.cells,
      columnCountMismatch: mismatch
    };
  });

  const hasBlockingErrors = errors.length > 0;

  return {
    ok: !hasBlockingErrors,
    delimiter,
    delimiterAmbiguous,
    hasBom,
    byteLength,
    skippedEmptyLines,
    headers: parsedRows[0].cells,
    rows: parsedRows,
    dataRows: parsedRows.slice(1),
    errors,
    warnings
  };
}

const SAFE_IDENTIFIER_REGEX = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;
const SAFE_ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)?$/;
const SAFE_PURE_NUMBER_REGEX = /^-?\d+(?:\.\d+)?$/;
const BASE64_DATA_URL_REGEX = /^data:[^;]+;base64,/i;

/**
 * Neutralise les payloads d'injection de formules tableur selon `CSV_FORMULA_INJECTION_STRATEGY`,
 * tout en préservant les identifiants légitimes, dates ISO et nombres purs.
 */
export function sanitizeCsvCellValue(
  rawValue: string | number | boolean | null | undefined,
  role: CsvColumnRole = 'text'
): string {
  if (rawValue === null || rawValue === undefined) {
    return '';
  }

  let str = String(rawValue);

  // Blocage explicite des pièces jointes / payloads base64 dans les exports CSV
  if (BASE64_DATA_URL_REGEX.test(str.trim())) {
    return '[CONTENU_BINAIRE_EXCLU_CSV]';
  }

  if (str.length === 0) {
    return '';
  }

  // Préserver intacts les identifiants légitimes (CIN, matricules, IDs techniques)
  if (role === 'identifier' && SAFE_IDENTIFIER_REGEX.test(str)) {
    return str;
  }

  // Préserver intactes les dates ISO exactes
  if (role === 'date_iso' && SAFE_ISO_DATE_REGEX.test(str)) {
    return str;
  }

  // Préserver intacts les nombres purs dans les colonnes numériques (ex: -5 jours, 92.5)
  if (role === 'number' && SAFE_PURE_NUMBER_REGEX.test(str.trim())) {
    return str.trim();
  }

  // Détection d'une amorce de formule Excel (=, +, -, @) même précédée d'espaces ou tabulations/contrôles
  const trimmedLeading = str.replace(/^[\s\u0000-\u001f]+/, '');
  const firstMeaningfulChar = trimmedLeading.charAt(0);
  if (
    firstMeaningfulChar === '=' ||
    firstMeaningfulChar === '+' ||
    firstMeaningfulChar === '-' ||
    firstMeaningfulChar === '@'
  ) {
    return `${CSV_FORMULA_INJECTION_STRATEGY.neutralizerPrefix}${str}`;
  }

  return str;
}

/**
 * Échappe une cellule CSV selon RFC 4180 + protection anti-injection de formules.
 */
export function escapeCsvField(
  rawValue: string | number | boolean | null | undefined,
  options: { delimiter?: CsvDelimiter; role?: CsvColumnRole } = {}
): string {
  const delimiter = options.delimiter ?? ';';
  const safe = sanitizeCsvCellValue(rawValue, options.role ?? 'text');

  const needsQuoting =
    safe.includes(delimiter) ||
    safe.includes('"') ||
    safe.includes('\n') ||
    safe.includes('\r') ||
    /^\s|\s$/.test(safe);

  if (!needsQuoting) {
    return safe;
  }

  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * Sérialise des en-têtes et lignes en texte CSV sûr (RFC 4180 + BOM UTF-8 optionnel + anti-injection).
 */
export function serializeCsv(
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<string | number | boolean | null | undefined>>,
  options: CsvSerializeOptions = {}
): string {
  const delimiter = options.delimiter ?? ';';
  const includeBom = options.includeBom ?? true;
  const lineEnding = options.lineEnding ?? '\r\n';
  const columnRoles = options.columnRoles ?? [];

  const headerLine = headers
    .map((h) => escapeCsvField(h, { delimiter, role: 'text' }))
    .join(delimiter);

  const dataLines = rows.map((row) =>
    headers
      .map((_, colIdx) =>
        escapeCsvField(row[colIdx], {
          delimiter,
          role: columnRoles[colIdx] ?? 'text'
        })
      )
      .join(delimiter)
  );

  const body = [headerLine, ...dataLines].join(lineEnding);
  return includeBom ? `\uFEFF${body}` : body;
}

/**
 * Normalise un nom de fichier pour les lots et exports CSV (caractères sûrs uniquement).
 */
export function normalizeCsvFileName(rawName: string | undefined, fallback: string): string {
  const cleaned = (rawName || '')
    .replace(/[\\/]/g, '_')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 120);
  if (!cleaned) return fallback;
  return cleaned.toLowerCase().endsWith('.csv') ? cleaned : `${cleaned}.csv`;
}
