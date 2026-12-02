/**
 * LEONI QualiTrack - Serveur Express Full-Stack
 * Fournit les endpoints proxy côté serveur pour l'API Gemini (@google/genai)
 * et monte les middlewares Vite pour le développement sur le port 3000.
 */

import express, { Request, Response } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '25mb' }));

function resolveServerPort(): number {
  const portFlagIndex = process.argv.indexOf('--port');
  if (portFlagIndex !== -1 && process.argv[portFlagIndex + 1]) {
    const cliPort = Number(process.argv[portFlagIndex + 1]);
    if (Number.isFinite(cliPort) && cliPort > 0) return cliPort;
  }
  if (process.env.NODE_ENV === 'production' && process.env.PORT) {
    const envPort = Number(process.env.PORT);
    if (Number.isFinite(envPort) && envPort > 0) return envPort;
  }
  return 3000;
}

const port = resolveServerPort();

// Initialisation sécurisée du SDK Gemini côté serveur (lecture dynamique depuis process.env)
function getGeminiApiKey(): string {
  const raw = (process.env.GEMINI_API_KEY || '').trim();
  if (!raw || raw === 'MY_GEMINI_API_KEY') return '';
  return raw;
}

function getGeminiClient(): GoogleGenAI | null {
  const key = getGeminiApiKey();
  if (!key) return null;
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build'
      }
    }
  });
}

// Clé API OCR.space lue exclusivement côté serveur depuis process.env (aucune valeur codée en dur)
function getOcrSpaceApiKey(): string {
  return (process.env.OCR_SPACE_API_KEY || '').trim();
}

// Middleware de sanitisation des journaux techniques serveur (masquage automatique CIN / téléphones)
function sanitizeLogDetails(message: string): string {
  return message
    .replace(/[A-Z]{1,2}\d{5,8}/gi, '[CIN_PROTECTED]')
    .replace(/(\+?\d{2,3}[\s-]?)?0?[67]\d{8}/g, '[TEL_PROTECTED]');
}

function logTechnicalEvent(level: 'INFO' | 'WARN' | 'ERROR', action: string, message: string) {
  const timestamp = new Date().toISOString();
  const sanitized = sanitizeLogDetails(message);
  console.log(`[${timestamp}] [LEONI-PROTOTYPE] [${level}] [${action}] ${sanitized}`);
}

/**
 * LIMITATION PROTOTYPE UNIQUEMENT :
 * Ce middleware vérifie uniquement le header déclaratif `x-user-role` envoyé par le client.
 * Il NE constitue PAS une authentification réelle ni un contrôle d'accès RBAC serveur sécurisé.
 * En production, il devra être remplacé par une authentification SSO/JWT vérifiée côté serveur.
 */
function requireAdminRole(req: Request, res: Response, next: () => void) {
  const userRole = (req.headers['x-user-role'] as string) || '';
  if (userRole !== 'ADMINISTRATION' && userRole !== 'ADMIN') {
    logTechnicalEvent('WARN', 'PROTOTYPE_ROLE_HEADER_REJECTED', `Accès refusé sur ${req.path} (header déclaratif x-user-role absent ou non autorisé)`);
    return res.status(403).json({
      error: 'Accès refusé dans le prototype (rôle simulé ADMINISTRATION ou ADMIN requis).',
      code: 'ERR_FORBIDDEN_ROLE',
      prototypeNotice: 'Limitation prototype : le header x-user-role ne constitue pas une authentification serveur.'
    });
  }
  next();
}

/**
 * Endpoint GET /api/security/sensitive-data/policy
 * Décrit honnêtement les limites du prototype (sans prétendre à une conformité réglementaire en l'état)
 */
app.get('/api/security/sensitive-data/policy', (_req: Request, res: Response) => {
  res.json({
    mode: 'prototype',
    avertissement: 'Prototype de démonstration : données fictives stockées localement dans localStorage. Ne pas importer de documents personnels réels.',
    protectionCIN: 'Masquage d’affichage UI (ex: BK••••21) pour les rôles simulés non-administration (ne remplace pas un chiffrement ni un contrôle serveur authentifié).',
    piecesSensibles: ['DOC_CNI', 'DOC_CASIER'],
    authentificationServeur: false,
    rbacServeurSecurise: false,
    stockageLocalSecurise: false,
    journalAuditInfalsifiable: false,
    conformiteReglementaireValidee: false,
    remarqueArchitecture: 'Le header x-user-role est une simulation de rôle de prototype et localStorage n’est ni chiffré ni infalsifiable.'
  });
});

/**
 * Normalise toute date issue d'un document ou de l'OCR vers le format standard ISO strict AAAA-MM-JJ (ex: 2001-05-14)
 * Indispensable pour la compatibilité avec les balises HTML <input type="date">
 */
function normalizeDateToISO(rawDate?: string): string {
  if (!rawDate) return '';
  const s = rawDate.trim();
  if (!s) return '';

  // 1. Déjà au format ISO strict AAAA-MM-JJ
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;

  // 2. Format JJ.MM.AAAA, JJ/MM/AAAA ou JJ-MM-AAAA
  const dmyMatch = s.match(/(?:^|[^\d])([0-3]?[0-9])[\.\/\-]([0-1]?[0-9])[\.\/\-]([12][90][0-9]{2})(?:[^\d]|$)/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, '0');
    const month = dmyMatch[2].padStart(2, '0');
    const year = dmyMatch[3];
    return `${year}-${month}-${day}`;
  }

  // 3. Format AAAA.MM.JJ ou AAAA/MM/JJ
  const ymdMatch = s.match(/(?:^|[^\d])([12][90][0-9]{2})[\.\/\-]([0-1]?[0-9])[\.\/\-]([0-3]?[0-9])(?:[^\d]|$)/);
  if (ymdMatch) {
    const year = ymdMatch[1];
    const month = ymdMatch[2].padStart(2, '0');
    const day = ymdMatch[3].padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  // 4. Format MRZ ICAO 6 chiffres AAMMJJ (ex: 010514 -> 2001-05-14, 310820 -> 2031-08-20)
  const mrzDateMatch = s.match(/^(\d{2})(\d{2})(\d{2})$/);
  if (mrzDateMatch) {
    const yy = parseInt(mrzDateMatch[1], 10);
    const month = mrzDateMatch[2];
    const day = mrzDateMatch[3];
    const currentYearShort = new Date().getFullYear() % 100;
    // Les CNI marocaines et passeports ont une date d'expiration allant jusqu'à +15 ans dans le futur
    const century = yy <= (currentYearShort + 15) ? '20' : '19';
    return `${century}${mrzDateMatch[1]}-${month}-${day}`;
  }

  return s;
}

/**
 * Analyseur intelligent pour extraire les informations clés d'une CNI marocaine ou document
 */
function parseOCRDocument(rawText: string, docType: string = 'CNI') {
  const cleanText = (rawText || '').trim();

  let cin = '';
  let nom = '';
  let prenom = '';
  let dateNaissance = '';
  let dateExpiration: string | undefined = undefined;
  let adresse: string | undefined = undefined;

  // 1. PRIORITÉ ZONE MRZ ICAO (Vérité terrain 100% fiable sur les CNI marocaines)
  // Ligne 1 MRZ: IDMARBK6540217<<<<<<<<<<<<<<< (CIN 1-2 lettres + 4-6 chiffres + 1 chiffre de contrôle)
  const mrzCinMatch = cleanText.match(/IDMAR([A-Z]{1,2}[0-9]{4,6})[0-9<]/i) || cleanText.match(/IDMAR([A-Z]{1,2}[0-9]{4,8})/i);
  if (mrzCinMatch) {
    cin = mrzCinMatch[1].toUpperCase();
  }

  // Concordance directe avec le numéro en zone visuelle (ex: N° BK654021)
  const visualCinMatch = cleanText.match(/(?:N°|N\s*°|CIN)\s*[:\.\s-]*([A-Z]{1,2}\s*[0-9]{4,8})\b/i);
  if (visualCinMatch) {
    const vCin = visualCinMatch[1].replace(/[\s-]+/g, '').toUpperCase();
    if (!cin || cin.startsWith(vCin) || vCin.startsWith(cin)) {
      cin = vCin;
    }
  }

  // Ligne 2 MRZ: 0105140F3108204MAR<<<<<<<<<<<4 (Date Naiss 010514, Date Exp 310820)
  const mrzDatesMatch = cleanText.match(/(\d{6})\d[MF](\d{6})/);
  if (mrzDatesMatch) {
    dateNaissance = normalizeDateToISO(mrzDatesMatch[1]);
    dateExpiration = normalizeDateToISO(mrzDatesMatch[2]);
  }

  // Ligne 3 MRZ: CHRAIBI<<YOUSSRA<<<<<<<<<<<<<<
  const mrzNameMatch = cleanText.match(/(?:^|\n)\s*([A-Z]{2,25})<<([A-Z]{2,25})/);
  if (mrzNameMatch) {
    nom = mrzNameMatch[1].toUpperCase();
    prenom = mrzNameMatch[2].charAt(0).toUpperCase() + mrzNameMatch[2].slice(1).toLowerCase();
  }

  // 2. ANALYSE ZONE VISUELLE CNI MAROCAINE (Gestion de l'inversion des étiquettes arabes)
  const lines = cleanText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Détection de l'étiquette النسب (Nom) : le nom français est sur la ligne précédente (i-1)
    if (!nom && /^(النسب|Nom\s*النسب|النسب\s*Nom)$/i.test(line) && i > 0) {
      const prevLine = lines[i - 1];
      if (/^[A-Za-zÀ-ÖØ-öø-ÿ '-]{2,30}$/.test(prevLine) && !prevLine.includes('ROYAUME') && !prevLine.includes('MAROC')) {
        nom = prevLine.toUpperCase();
      }
    }

    // Détection de l'étiquette الاسم / الإسم (Prénom) : le prénom français est sur la ligne précédente (i-1)
    if (!prenom && /^(الاسم|الإسم|Prénom\s*الاسم|الاسم\s*Prénom)$/i.test(line) && i > 0) {
      const prevLine = lines[i - 1];
      if (/^[A-Za-zÀ-ÖØ-öø-ÿ '-]{2,30}$/.test(prevLine) && !prevLine.includes('CARTE') && !prevLine.includes('NATIONALE')) {
        prenom = prevLine.charAt(0).toUpperCase() + prevLine.slice(1).toLowerCase();
      }
    }
  }

  // 3. Extraction CIN en zone visuelle si non trouvé en MRZ
  if (!cin) {
    const cinMatches = [
      cleanText.match(/(?:N°|CIN|CARTE|ID|IDENTITE)?\s*([A-Z]{1,2}\s*[0-9]{4,8})\b/i),
      cleanText.match(/\b([A-Z]{1,2}[0-9]{4,8})\b/),
      cleanText.match(/\b([A-Z]{1,2}\s*-\s*[0-9]{4,8})\b/)
    ];
    for (const m of cinMatches) {
      if (m && m[1]) {
        const candidate = m[1].replace(/[\s-]+/g, '').toUpperCase();
        if (/^[A-Z]{1,2}[0-9]{4,8}$/.test(candidate)) {
          cin = candidate;
          break;
        }
      }
    }
  }

  // 4. Extraction classique Nom & Prénom avec préfixes
  if (!nom) {
    const nomMatch = cleanText.match(/(?:Nom\s*:|NOM\s*:)\s*([A-Za-zÀ-ÖØ-öø-ÿ '-]+)/i);
    if (nomMatch && nomMatch[1].trim()) {
      nom = nomMatch[1].trim().toUpperCase();
    }
  }

  if (!prenom) {
    const prenomMatch = cleanText.match(/(?:Pr[eé]nom\s*:|PRENOM\s*:)\s*([A-Za-zÀ-ÖØ-öø-ÿ '-]+)/i);
    if (prenomMatch && prenomMatch[1].trim()) {
      prenom = prenomMatch[1].trim();
    }
  }

  // 5. Fallback si absence d'étiquettes explicites : analyse des lignes majuscules
  if (!nom || !prenom) {
    const candidateLines = lines.filter(
      (l) => l.length > 2 && !l.includes('ROYAUME') && !l.includes('NATIONALE') && !l.includes('MAROC') && !l.includes('IDENTITE')
    );
    for (const line of candidateLines) {
      if (/^[A-ZÀ-ÖØ-öø-ÿ\s'-]{3,35}$/.test(line)) {
        const parts = line.split(/\s+/).filter((p) => p.length >= 2);
        if (!nom && parts[0]) nom = parts[0].toUpperCase();
        if (!prenom && parts[1]) prenom = parts.slice(1).join(' ');
      }
    }
  }

  // 6. Extraction Date de Naissance
  if (!dateNaissance) {
    const dateMatch =
      cleanText.match(
        /(?:N[eé]\s*(?:\(e\))?\s*le|Date\s*de\s*naissance|تاريخ الازدياد)\s*[:\-\.]?\s*([0-3]?[0-9][\.\/\-][0-1]?[0-9][\.\/\-][12][90][0-9]{2})/i
      ) ||
      cleanText.match(/\b([0-3]?[0-9][\.\/\-][0-1]?[0-9][\.\/\-](?:19[5-9][0-9]|20[0-2][0-9]))\b/);

    if (dateMatch) {
      dateNaissance = normalizeDateToISO(dateMatch[1]);
    }
  }

  // 7. Extraction Date d'expiration
  if (!dateExpiration) {
    const expMatch = cleanText.match(
      /(?:Valable\s*jusqu['’]?au|Expire|Validité|Validite)\s*[:\-\.]?\s*([0-3]?[0-9][\.\/\-][0-1]?[0-9][\.\/\-][12][0-9]{3})/i
    );
    if (expMatch) {
      dateExpiration = normalizeDateToISO(expMatch[1]);
    }
  }

  // 8. Extraction Adresse
  const adrMatch = cleanText.match(/(?:Adresse|Demeurant\s*[aà]|العنوان)\s*[:\-\.]?\s*([^\r\n]+)/i);
  if (adrMatch && adrMatch[1]) {
    adresse = adrMatch[1].trim();
  }

  // Calcul du score de confiance réel
  let confianceScore = 0;
  if (cin) confianceScore += 45;
  if (nom) confianceScore += 25;
  if (prenom) confianceScore += 20;
  if (dateNaissance) confianceScore += 10;
  confianceScore = Math.min(100, confianceScore);

  return {
    cinExtraite: cin,
    nomExtrait: nom,
    prenomExtrait: prenom,
    dateNaissanceExtraite: dateNaissance,
    dateExpirationExtraite: dateExpiration,
    adresseExtraite: adresse,
    confianceScore,
    sourceDocument: docType as any,
    estSimule: false,
    rawText: cleanText,
    apiProvider: 'ocr.space' as const
  };
}

/**
 * /**
 * Nettoyeur heuristique local en secours si Gemini n'est pas configuré ou temporairement indisponible
 */
function heuristicCleanse(rawText: string = '', fileName: string = '', currentFields: any = {}) {
  const clean = parseOCRDocument(rawText, 'CNI');
  let cin = clean.cinExtraite || currentFields.cin || '';
  let nom = clean.nomExtrait || currentFields.nom || '';
  let prenom = clean.prenomExtrait || currentFields.prenom || '';
  let dateNaissance = normalizeDateToISO(clean.dateNaissanceExtraite || currentFields.dateNaissance || '');
  let dateExpiration = normalizeDateToISO(clean.dateExpirationExtraite || currentFields.dateExpiration || '');
  const correctionsApportees: string[] = [];

  // Correction des confusions OCR courantes sur les CNI marocaines (ex: O pour 0, espaces dans le CIN)
  if (!cin && rawText) {
    const rawCinMatches = [
      rawText.match(/(?:N°|N\s*°|CIN|CARTE|ID|IDENTITE)\s*[:\.\s-]*([A-Z]{1,2}\s*[0-9OISB\s-]{4,10})/i),
      rawText.match(/IDMAR\s*[:\.\s-]*([A-Z]{1,2}[0-9OISB\s-]{4,10})/i),
      rawText.match(/\b([A-Z]{1,2}\s*[0-9][0-9OISB\s-]{3,9})\b/i),
      rawText.match(/\b([A-Z]{1,2}\s*-[0-9OISB\s-]{4,10})\b/i)
    ];
    for (const m of rawCinMatches) {
      if (m && m[1]) {
        const candidateRaw = m[1].trim();
        const lettersMatch = candidateRaw.match(/^[A-Z]{1,2}/i);
        if (lettersMatch) {
          const letters = lettersMatch[0].toUpperCase();
          const digitsPart = candidateRaw
            .slice(letters.length)
            .replace(/O/gi, '0')
            .replace(/I/gi, '1')
            .replace(/S/gi, '5')
            .replace(/B/gi, '8')
            .replace(/[^0-9]/g, '');
          const candidateCin = (letters + digitsPart).toUpperCase();
          if (/^[A-Z]{1,2}[0-9]{4,8}$/.test(candidateCin)) {
            cin = candidateCin;
            correctionsApportees.push(`Extraction & correction OCR CIN : "${candidateRaw}" ➔ "${cin}"`);
            break;
          }
        }
      }
    }
  } else if (cin) {
    const originalCin = cin;
    const letters = cin.slice(0, 2).replace(/[^A-Z]/gi, '').toUpperCase();
    const digits = cin.slice(letters.length).replace(/O/gi, '0').replace(/I/gi, '1').replace(/S/gi, '5').replace(/\s+/g, '');
    const candidateCin = (letters + digits).toUpperCase();
    if (/^[A-Z]{1,2}[0-9]{4,8}$/.test(candidateCin)) {
      cin = candidateCin;
      if (cin !== originalCin) {
        correctionsApportees.push(`Normalisation CIN : ${originalCin} ➔ ${cin}`);
      }
    }
  }

  // Indice par le nom de fichier si nom ou prénom est manquant
  if (fileName && (!nom || !prenom)) {
    const cleanFn = fileName.replace(/\.[a-z0-9]+$/i, '').replace(/^(CIN|CNI|DOC)[_\s-]*/i, '');
    if (cleanFn.length > 2 && /^[A-Za-z_-]+$/.test(cleanFn)) {
      if (!prenom) {
        prenom = cleanFn.charAt(0).toUpperCase() + cleanFn.slice(1).toLowerCase();
        correctionsApportees.push(`Prénom suggéré depuis le fichier "${fileName}"`);
      }
    }
  }

  // Contrôle de l'âge légal (≥ 18 ans)
  let estConformeAgeLegal = true;
  if (dateNaissance) {
    const birthYear = parseInt(dateNaissance.split('-')[0], 10);
    const currentYear = new Date().getFullYear();
    if (!isNaN(birthYear) && currentYear - birthYear < 18) {
      estConformeAgeLegal = false;
    }
  }

  const confianceGlobale = clean.confianceScore;

  return {
    cin,
    nom,
    prenom,
    dateNaissance,
    dateExpiration: dateExpiration || undefined,
    adresse: clean.adresseExtraite,
    confianceGlobale,
    estConformeAgeLegal,
    correctionsApportees,
    remarqueSynthese: cin || nom
      ? `Validation heuristique effectuée : CIN ${cin || 'à vérifier'}, ${nom} ${prenom}.`
      : 'Aucune donnée textuelle lisible détectée sur ce document.'
  };
}

/**
 * Analyse le texte brut extrait par l'OCR avec Gemini (chaine de modèles résiliente : gemini-2.5-flash -> gemini-3.1-flash-lite -> gemini-3.8-flash)
 * et extrait / peuple automatiquement tous les champs CNI avec conformité IATF 16949 et format ISO strict.
 */
async function runGeminiFieldAnalysis(
  rawText: string,
  fileName: string = '',
  documentType: string = 'CNI',
  currentFields: any = {}
): Promise<{
  cin: string;
  nom: string;
  prenom: string;
  dateNaissance: string;
  dateExpiration?: string;
  adresse?: string;
  confianceGlobale: number;
  estConformeAgeLegal: boolean;
  correctionsApportees: string[];
  remarqueSynthese: string;
  modeleUtilise: string;
}> {
  const ai = getGeminiClient();
  if (!ai) {
    const fallbackClean = heuristicCleanse(rawText, fileName, currentFields);
    return {
      modeleUtilise: 'heuristic-cleanser',
      ...fallbackClean
    };
  }

  const systemPrompt = `Tu es un assistant IA expert en vérification de documents d'identité marocains (Carte Nationale d'Identité - CNI / CNIE) pour l'usine automobile LEONI Maroc.
L'utilisateur te fournit le texte brut extrait par OCR (pouvant contenir du bruit, des lettres coupées, du texte arabe et français, ou une zone MRZ au bas du document).
Ton rôle fondamental est d'analyser ce texte brut, nettoyer les coquilles OCR, et peupler rigoureusement les champs de saisie pour l'opérateur RH :

STRUCTURE FONDAMENTALE D'UNE CNI MAROCAINE :
1. "cin" : Numéro officiel de la CNI marocaine (1 ou 2 lettres majuscules suivies de 4 à 8 chiffres, ex: BK654021, BJ123456, A123456). Corrige les confusions OCR courantes (ex: chiffre 0 pris pour lettre O, espaces superflus).
2. "nom" : Nom de famille officiel en MAJUSCULES (ex: CHRAIBI, BENANI).
   ATTENTION MISE EN PAGE MAROCAINE : Sur les CNI marocaines, l'étiquette arabe "النسب" est imprimée EN DESSOUS du nom français. Le nom français se trouve donc juste avant ou au-dessus de "النسب".
3. "prenom" : Prénom en Titlecase (ex: Youssra, Amine).
   ATTENTION MISE EN PAGE MAROCAINE : L'étiquette arabe "الاسم" ou "الإسم" est imprimée EN DESSOUS du prénom français. Le prénom français se trouve donc juste avant ou au-dessus de "الاسم".
4. "dateNaissance" : Date de naissance au format ISO STRICT AAAA-MM-JJ (ex: 2001-05-14). Souvent précédée de "Née le" ou "Né le" ou "14/05/2001". Convertis IMPÉRATIVEMENT en format standard AAAA-MM-JJ (avec tirets).
5. "dateExpiration" : Date d'expiration au format ISO STRICT AAAA-MM-JJ (ex: 2031-08-20).
6. "adresse" : Adresse ou commune de résidence si présente.
7. ZONE MRZ ICAO AU BAS DE LA CARTE (VÉRITÉ TERRAIN ABSOLUE SI PRÉSENTE) :
   - Ligne 1 : "IDMARBK6540217<<<<<<<<<<<<<<<" -> CIN est BK654021.
   - Ligne 2 : "0105140F3108204MAR<<<<<<<<<<<4" -> Date de naissance est 010514 (2001-05-14), expiration est 310820 (2031-08-20).
   - Ligne 3 : "CHRAIBI<<YOUSSRA<<<<<<<<<<<<<<" -> Nom est CHRAIBI, prénom est YOUSSRA.
8. "estConformeAgeLegal" : Booléen vrai si l'âge calculé par rapport à 2026 est ≥ 18 ans.
9. "confianceGlobale" : Score de confiance global de 0 à 100.
10. "correctionsApportees" : Liste de phrases courtes décrivant les corrections (ex: "Extraction certifiée depuis la zone MRZ", "Formatage ISO de la date de naissance", "Association correcte nom/prénom").
11. "remarqueSynthese" : 1 à 2 phrases de synthèse en français pour l'opérateur RH.

RÈGLE FONDAMENTALE : Si le document est totalement vide ou illisible, laisse les champs correspondants vides ("") sans inventer de fausses données. Tu peux aussi t'appuyer sur les indices du nom de fichier "${fileName}".`;

  const userPrompt = `Données du document :
Nom du fichier : ${fileName}
Type : ${documentType}
Champs provisoires : ${JSON.stringify(currentFields)}

Texte brut extrait par l'OCR :
"""
${rawText || '(Aucun texte extrait)'}
"""`;

  // Chaîne de modèles avec bascule automatique en cas de pic de charge (503 ou 429)
  const candidateModels = ['gemini-2.5-flash', 'gemini-3.1-flash-lite', 'gemini-3.8-flash'];

  for (const modelName of candidateModels) {
    try {
      const response = await ai.models.generateContent({
        model: modelName,
        contents: userPrompt,
        config: {
          systemInstruction: systemPrompt,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              cin: { type: Type.STRING, description: 'Numéro CIN marocain validé. Chaîne vide si non trouvé.' },
              nom: { type: Type.STRING, description: 'Nom de famille en majuscules. Chaîne vide si non trouvé.' },
              prenom: { type: Type.STRING, description: 'Prénom. Chaîne vide si non trouvé.' },
              dateNaissance: { type: Type.STRING, description: 'Date de naissance au format ISO AAAA-MM-JJ. Chaîne vide si non trouvé.' },
              dateExpiration: { type: Type.STRING, description: 'Date expiration au format ISO AAAA-MM-JJ.' },
              adresse: { type: Type.STRING, description: 'Adresse ou commune.' },
              confianceGlobale: { type: Type.INTEGER, description: 'Score de confiance global estimé de 0 à 100.' },
              estConformeAgeLegal: { type: Type.BOOLEAN, description: 'Vrai si âge ≥ 18 ans.' },
              correctionsApportees: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Liste des corrections effectuées.'
              },
              remarqueSynthese: {
                type: Type.STRING,
                description: 'Synthèse pour l\'opérateur.'
              }
            },
            required: [
              'cin',
              'nom',
              'prenom',
              'dateNaissance',
              'confianceGlobale',
              'estConformeAgeLegal',
              'correctionsApportees',
              'remarqueSynthese'
            ]
          }
        }
      });

      const parsed = JSON.parse(response.text || '{}');
      const normalizedBirthDate = normalizeDateToISO(parsed.dateNaissance);
      const normalizedExpDate = normalizeDateToISO(parsed.dateExpiration);

      logTechnicalEvent('INFO', 'AI_CLEANSE_SUCCESS', `Normalisation de champs terminée via ${modelName} (champs détectés: cin=${Boolean(parsed.cin)}, nom=${Boolean(parsed.nom)}, date=${Boolean(normalizedBirthDate)})`);

      return {
        modeleUtilise: modelName,
        cin: (parsed.cin || '').trim().toUpperCase(),
        nom: (parsed.nom || '').trim().toUpperCase(),
        prenom: (parsed.prenom || '').trim(),
        dateNaissance: normalizedBirthDate || '',
        dateExpiration: normalizedExpDate || undefined,
        adresse: parsed.adresse || undefined,
        confianceGlobale: typeof parsed.confianceGlobale === 'number' ? parsed.confianceGlobale : 85,
        estConformeAgeLegal: parsed.estConformeAgeLegal ?? true,
        correctionsApportees: Array.isArray(parsed.correctionsApportees) ? parsed.correctionsApportees : [],
        remarqueSynthese: parsed.remarqueSynthese || 'Analyse et peuplement IA effectués.'
      };
    } catch (err: any) {
      logTechnicalEvent('WARN', 'AI_MODEL_FALLBACK', `Modèle ${modelName} indisponible (${err.message}). Tentative sur modèle suivant...`);
    }
  }

  // Si tous les modèles Gemini échouent (ex: indisponibilité réseau complète), fallback heuristique certifié
  logTechnicalEvent('WARN', 'AI_CLEANSE_FALLBACK', 'Tous les modèles Gemini occupés. Utilisation du nettoyeur heuristique CNI.');
  const fallbackClean = heuristicCleanse(rawText, fileName, currentFields);
  return {
    modeleUtilise: 'heuristic-cleanser',
    ...fallbackClean
  };
}

/**
 * Endpoint POST /api/ocr/scan-document
 * Proxy côté serveur vers OCR.space (clé lue exclusivement depuis process.env.OCR_SPACE_API_KEY).
 * Aucun appel externe n'est effectué si la clé n'est pas configurée.
 */
export async function handleOcrScanDocument(req: Request, res: Response) {
  try {
    const ocrApiKey = getOcrSpaceApiKey();
    if (!ocrApiKey) {
      logTechnicalEvent('INFO', 'OCR_NOT_CONFIGURED', 'Requête OCR refusée : variable serveur OCR_SPACE_API_KEY non configurée.');
      return res.status(503).json({
        success: false,
        configured: false,
        code: 'OCR_NOT_CONFIGURED',
        error: 'OCR non configuré'
      });
    }

    const { imageBase64, documentType = 'CNI', language = 'fre', fileName = 'document.jpg' } = req.body || {};

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Aucun document ou image fourni en base64.',
        code: 'ERR_MISSING_IMAGE'
      });
    }

    logTechnicalEvent('INFO', 'OCR_SCAN_REQUEST', `Requête OCR côté serveur pour type ${String(documentType)}`);

    const isPdf = String(fileName).toLowerCase().endsWith('.pdf') || imageBase64.includes('application/pdf');
    const primaryEngine = isPdf ? '1' : '2';

    const formData = new FormData();
    formData.append('apikey', ocrApiKey);
    formData.append('base64Image', imageBase64);
    formData.append('language', String(language));
    formData.append('isOverlayRequired', 'false');
    formData.append('detectOrientation', 'true');
    formData.append('scale', 'true');
    formData.append('OCREngine', primaryEngine);
    if (isPdf) {
      formData.append('filetype', 'PDF');
      formData.append('isSearchablePdfHideTextLayer', 'false');
    }

    const ocrResponse = await fetch('https://api.ocr.space/parse/image', {
      method: 'POST',
      body: formData
    });

    if (!ocrResponse.ok) {
      throw new Error(`OCR_UPSTREAM_HTTP_${ocrResponse.status}`);
    }

    const ocrData = (await ocrResponse.json()) as { ParsedResults?: Array<{ ParsedText?: string }> };
    let rawText = (ocrData.ParsedResults || []).map((r) => r.ParsedText || '').join('\n');

    if (rawText.trim().length < 5 && primaryEngine === '2') {
      logTechnicalEvent('INFO', 'OCR_ENGINE_RETRY', 'Nouvelle tentative OCR avec moteur secondaire.');
      const retryFormData = new FormData();
      retryFormData.append('apikey', ocrApiKey);
      retryFormData.append('base64Image', imageBase64);
      retryFormData.append('language', String(language));
      retryFormData.append('detectOrientation', 'true');
      retryFormData.append('scale', 'true');
      retryFormData.append('OCREngine', '1');
      if (isPdf) retryFormData.append('filetype', 'PDF');

      const retryRes = await fetch('https://api.ocr.space/parse/image', {
        method: 'POST',
        body: retryFormData
      });
      if (retryRes.ok) {
        const retryData = (await retryRes.json()) as { ParsedResults?: Array<{ ParsedText?: string }> };
        const retryText = (retryData.ParsedResults || []).map((r) => r.ParsedText || '').join('\n');
        if (retryText.trim().length > rawText.trim().length) {
          rawText = retryText;
        }
      }
    }

    const initialParsed = parseOCRDocument(rawText, String(documentType));
    const parsedResult: Record<string, unknown> = {
      ...initialParsed,
      nomFichier: String(fileName),
      rawText
    };

    if (rawText && rawText.trim().length > 0) {
      const aiAnalysis = await runGeminiFieldAnalysis(rawText, String(fileName), String(documentType), {
        cin: initialParsed.cinExtraite,
        nom: initialParsed.nomExtrait,
        prenom: initialParsed.prenomExtrait,
        dateNaissance: initialParsed.dateNaissanceExtraite
      });

      if (aiAnalysis.cin) parsedResult.cinExtraite = aiAnalysis.cin;
      if (aiAnalysis.nom) parsedResult.nomExtrait = aiAnalysis.nom;
      if (aiAnalysis.prenom) parsedResult.prenomExtrait = aiAnalysis.prenom;
      if (aiAnalysis.dateNaissance) parsedResult.dateNaissanceExtraite = aiAnalysis.dateNaissance;
      if (aiAnalysis.dateExpiration) parsedResult.dateExpirationExtraite = aiAnalysis.dateExpiration;
      if (aiAnalysis.adresse) parsedResult.adresseExtraite = aiAnalysis.adresse;

      parsedResult.confianceScore = Math.max(initialParsed.confianceScore, aiAnalysis.confianceGlobale);
      parsedResult.aiValidation = {
        analyseEffectuee: true,
        estConformeAgeLegal: aiAnalysis.estConformeAgeLegal,
        correctionsApportees: aiAnalysis.correctionsApportees,
        remarqueSynthese: aiAnalysis.remarqueSynthese,
        modeleUtilise: aiAnalysis.modeleUtilise,
        confianceIA: aiAnalysis.confianceGlobale
      };
    }

    logTechnicalEvent(
      'INFO',
      'OCR_SCAN_SUCCESS',
      `Extraction OCR terminée (type=${String(documentType)}, confiance=${String(parsedResult.confianceScore)}%, texteDetecte=${rawText.trim().length > 0})`
    );

    return res.json({
      success: true,
      provider: 'ocr.space',
      rawText,
      data: parsedResult
    });
  } catch {
    logTechnicalEvent('WARN', 'OCR_SCAN_ERROR', 'Échec technique lors de l’appel OCR côté serveur.');
    return res.status(502).json({
      success: false,
      code: 'OCR_SERVICE_UNAVAILABLE',
      error: 'Service OCR indisponible. Veuillez utiliser la saisie manuelle.'
    });
  }
}

app.post('/api/ocr/scan-document', handleOcrScanDocument);

/**
 * Endpoint GET /api/ocr/status
 * Vérification de la disponibilité OCR côté serveur sans exposer aucune clé (même masquée)
 */
app.get('/api/ocr/status', (_req: Request, res: Response) => {
  const configured = Boolean(getOcrSpaceApiKey());
  res.json({
    status: 'ok',
    service: 'OCR.space Document Scanner',
    apiKeyConfigured: configured,
    available: configured,
    message: configured ? 'Service OCR configuré côté serveur.' : 'OCR non configuré',
    supportedDocumentTypes: ['CNI', 'DIPLOME', 'CASIER', 'MEDICAL', 'AUTRE'],
    supportedLanguages: ['fre', 'ara', 'eng']
  });
});

/**
 * Route POST /api/ocr/cleanse-fields
 * Normalisation heuristique / IA des champs extraits sans journalisation de contenu personnel
 */
app.post('/api/ocr/cleanse-fields', async (req: Request, res: Response) => {
  try {
    const { rawText = '', fileName = '', documentType = 'CNI', currentFields = {} } = req.body || {};
    logTechnicalEvent('INFO', 'AI_CLEANSE_REQUEST', `Nettoyage de champs demandé pour type ${String(documentType)}`);
    const aiAnalysis = await runGeminiFieldAnalysis(String(rawText), String(fileName), String(documentType), currentFields);
    return res.json({
      success: true,
      isSimulated: aiAnalysis.modeleUtilise === 'heuristic-cleanser',
      ...aiAnalysis
    });
  } catch {
    logTechnicalEvent('ERROR', 'AI_CLEANSE_ERROR', 'Erreur lors de la normalisation des champs.');
    const fallbackClean = heuristicCleanse(req.body?.rawText, req.body?.fileName, req.body?.currentFields);
    return res.json({
      success: true,
      isSimulated: true,
      modeleUtilise: 'heuristic-cleanser',
      ...fallbackClean
    });
  }
});

/**
 * Route POST /api/gemini/analyze-gesture
 * Analyse multimodale assistée par IA d'un geste opératoire sur poste de câblage.
 * Ne fabrique JAMAIS de note estimée ni d'observation simulée lorsque Gemini est absent ou en erreur.
 */
export async function handleAnalyzeGesture(req: Request, res: Response) {
  try {
    const {
      photoBase64,
      mimeType = 'image/jpeg',
      workstationTitle = 'Poste de câblage automobile',
      workstationCode = 'PST-INS-01',
      criteria = [],
      recruitName = 'Opérateur',
      context = ''
    } = req.body || {};

    logTechnicalEvent('INFO', 'AI_ANALYSIS_REQUEST', `Requête d'évaluation gestuelle pour poste ${String(workstationCode)}`);

    const ai = getGeminiClient();
    if (!ai) {
      logTechnicalEvent('INFO', 'AI_UNAVAILABLE', 'Clé GEMINI_API_KEY non configurée : analyse IA indisponible (aucune note simulée).');
      return res.status(503).json({
        success: false,
        available: false,
        isSimulated: false,
        code: 'AI_UNAVAILABLE',
        error: 'Analyse IA indisponible',
        modeleUtilise: null,
        noteEstimeeSur20: null,
        syntheseObservation: null,
        criteres: [],
        avertissement: 'Analyse IA indisponible : aucune note estimée n’a été attribuée. Utilisez la grille et la décision manuelle du formateur.'
      });
    }

    const promptText = `Tu es un assistant expert en assurance qualité et gestes opératoires pour les usines de câblage automobile LEONI Maroc.
L'utilisateur te fournit une image ou une situation d'atelier pour l'opérateur "${recruitName}" sur le poste "${workstationCode} - ${workstationTitle}".
Contexte additionnel : ${context || 'Évaluation en école de câblage / banc de formation'}.

Voici la grille de critères qualité LEONI à évaluer :
${JSON.stringify(criteria, null, 2)}

Pour CHAQUE critère de la liste :
1. Indique id et code exactement comme fournis.
2. Détermine statutIA : "OK" (conforme aux exigences zéro défaut) ou "NOK" (écart repéré ou geste non sécurisé).
3. Rédige observationIA : 1 à 2 phrases courtes et factuelles en français technique d'atelier (ex: insertion franche, déclic sonore, rayon de courbure, tirage pull-test, absence de brins coupés).
4. Fournis confianceIA : pourcentage estimé de 0 à 100.

Fournis également syntheseObservation (2-3 phrases résumant les points forts et points d'attention) et noteEstimeeSur20.
RAPPEL IMPÉRATIF : Ton analyse est une suggestion d'assistance au formateur. Le formateur valide ou corrige chaque point.`;

    const contentsParts: Array<{ inlineData?: { mimeType: string; data: string }; text?: string }> = [];

    if (photoBase64 && typeof photoBase64 === 'string') {
      const cleanedData = photoBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
      contentsParts.push({
        inlineData: {
          mimeType: String(mimeType),
          data: cleanedData
        }
      });
    }

    contentsParts.push({ text: promptText });

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: { parts: contentsParts },
      config: {
        systemInstruction:
          'Tu es un inspecteur qualité industriel spécialisé dans le câblage automobile LEONI. Tu réponds strictement en JSON structuré conforme au schéma.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            syntheseObservation: { type: Type.STRING },
            noteEstimeeSur20: { type: Type.NUMBER },
            criteres: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  code: { type: Type.STRING },
                  statutIA: { type: Type.STRING, description: 'OK ou NOK' },
                  observationIA: { type: Type.STRING },
                  confianceIA: { type: Type.NUMBER }
                },
                required: ['id', 'code', 'statutIA', 'observationIA']
              }
            }
          },
          required: ['syntheseObservation', 'noteEstimeeSur20', 'criteres']
        }
      }
    });

    const parsed = JSON.parse(response.text || '{}');

    return res.json({
      success: true,
      available: true,
      isSimulated: false,
      modeleUtilise: 'gemini-3.8-flash',
      ...parsed,
      avertissement: 'Suggestion IA générée pour assistance au formateur. Validation humaine obligatoire avant décision.'
    });
  } catch {
    logTechnicalEvent('ERROR', 'AI_ANALYSIS_ERROR', 'Échec technique lors de l’appel Gemini : analyse IA indisponible.');
    return res.status(503).json({
      success: false,
      available: false,
      isSimulated: false,
      code: 'AI_UNAVAILABLE',
      error: 'Analyse IA indisponible',
      modeleUtilise: null,
      noteEstimeeSur20: null,
      syntheseObservation: null,
      criteres: [],
      avertissement: 'Analyse IA indisponible : aucune note estimée n’a été attribuée. Utilisez la grille et la décision manuelle du formateur.'
    });
  }
}

app.post('/api/gemini/analyze-gesture', handleAnalyzeGesture);

// Endpoint de santé et vérification système (honnête sur les limites du prototype)
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    mode: 'prototype',
    service: 'LEONI QualiTrack Prototype Backend',
    ocrConfigured: Boolean(getOcrSpaceApiKey()),
    geminiAvailable: Boolean(getGeminiClient()),
    timestamp: new Date().toISOString(),
    prototypeLimitations: {
      authenticationConfigured: false,
      headerRoleCheckIsPrototypeOnly: true,
      rbacServerEnforcement: false,
      appendOnlyAuditLog: false,
      storageType: 'browser_localStorage_unsecured',
      complianceCertified: false,
      notice:
        'Prototype de démonstration : x-user-role n’est pas une authentification ni un RBAC serveur sécurisé ; localStorage n’est ni sécurisé ni un journal infalsifiable.'
    }
  });
});

export { app };

// Démarrage serveur et montage Vite (désactivé lors des tests unitaires Vitest)
async function start() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    logTechnicalEvent('INFO', 'SERVER_STARTUP', `Serveur prototype LEONI QualiTrack prêt sur port ${port}`);
  });
}

if (process.env.VITEST !== 'true') {
  start();
}
