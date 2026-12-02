/**
 * LEONI QualiTrack - Saisie Tablette Rapide (< 3 minutes)
 * Formulaire court, tactile (≥ 48px), préremplissage OCR simulé avec relecture obligatoire,
 * contrôle strict des dates (âge ≥ 18 ans), matching temps réel et checklist administrative.
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Camera,
  Upload,
  CheckCircle2,
  AlertTriangle,
  FileText,
  UserCheck,
  Building2,
  Calendar,
  Sparkles,
  Eye,
  FileCheck2,
  ChevronRight,
  ChevronLeft,
  Loader2,
  RefreshCw,
  FileSearch,
  Check,
  ShieldCheck,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import {
  scanDocumentWithOCR,
  scanBase64WithOCR,
  generateSampleMoroccanCNI,
  cleanseAndValidateWithAI,
  normalizeDateToISO,
  getOCRServiceStatus,
  OCRServiceStatus
} from '../../services/ocrService';
import {
  DocumentRequirement,
  Language,
  MatchingResult,
  OCRSimulationResult,
  Recruit,
  RecruitDocument,
  SchoolGroup,
  Site,
  SystemParameter,
  UserProfile
} from '../../types';
import { TRANSLATIONS, L, formatDateDisplay, getDocRequirementLabel, getSiteDisplayName } from '../../i18n/translations';
import { repositoryInstance } from '../../repositories/storageRepository';
import { MetricsEngine } from '../../engine/metrics';
import { ANTIVIRUS_PRODUCTION_NOTICE, getDocumentNotice } from '../../types/documents';
import { validateUploadedFile } from '../../services/documentValidationService';
import { generateOpaqueBinaryId } from '../../repositories/indexedDbBinaryStore';

interface TabletRecruitFormProps {
  isOpen: boolean;
  onClose: () => void;
  currentSite: Site | null;
  groups: SchoolGroup[];
  requirements: DocumentRequirement[];
  currentUser: UserProfile;
  parameters: SystemParameter[];
  lang: Language;
  onCreated: (recruit: Omit<Recruit, 'id'>) => Promise<void>;
  onTriggerMatchingModal: (result: MatchingResult, tentativeData: Partial<Recruit>) => void;
}

export const TabletRecruitForm: React.FC<TabletRecruitFormProps> = ({
  isOpen,
  onClose,
  currentSite,
  groups,
  requirements,
  currentUser,
  parameters,
  lang,
  onCreated,
  onTriggerMatchingModal
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Étape 1 : Identité & Contrôle CIN
  const [cin, setCin] = useState('');
  const [nom, setNom] = useState('');
  const [prenom, setPrenom] = useState('');
  const [dateNaissance, setDateNaissance] = useState('2002-06-15');
  const [telephone, setTelephone] = useState('+212 6');
  const [dateEntree, setDateEntree] = useState(new Date().toISOString().split('T')[0]);

  // Étape 2 : Pièces jointes & OCR (Intégration Réelle OCR.space + Nettoyage IA Gemini)
  const [uploadedDocs, setUploadedDocs] = useState<Record<string, RecruitDocument>>({});
  const [ocrReviewModal, setOcrReviewModal] = useState<OCRSimulationResult | null>(null);
  const [isScanningOCR, setIsScanningOCR] = useState(false);
  const [isAIPostProcessing, setIsAIPostProcessing] = useState(false);
  const [isRawTextModalOpen, setIsRawTextModalOpen] = useState(false);
  const [rawTextToAnalyze, setRawTextToAnalyze] = useState('');
  const [lastAiPopulatedFields, setLastAiPopulatedFields] = useState<string[] | null>(null);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [activeScanFileName, setActiveScanFileName] = useState<string>('');
  const [showRawOcrText, setShowRawOcrText] = useState(false);
  const [docUploadError, setDocUploadError] = useState<string | null>(null);
  const [uploadingReqCode, setUploadingReqCode] = useState<string | null>(null);
  const [activeChecklistReqCode, setActiveChecklistReqCode] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const checklistFileInputRef = useRef<HTMLInputElement | null>(null);
  const contentScrollRef = useRef<HTMLDivElement | null>(null);

  // Étape 3 : Affectation prévisionnelle & SAP
  const [groupeEcoleId, setGroupeEcoleId] = useState(groups[0]?.id || '');
  const [segmentPrevisionnel, setSegmentPrevisionnel] = useState('Faisceau Habitacle Principal');
  const [matriculeImmediat, setMatriculeImmediat] = useState(false);
  const [matriculeManuel, setMatriculeManuel] = useState('');

  // Erreurs & États
  const [errors, setErrors] = useState<{ [key: string]: string }>({});
  const [matchingWarning, setMatchingWarning] = useState<MatchingResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [ocrStatus, setOcrStatus] = useState<OCRServiceStatus>({
    available: false,
    code: 'OCR_NOT_CONFIGURED',
    message: 'Vérification de la disponibilité OCR...'
  });
  const [ocrStatusLoaded, setOcrStatusLoaded] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    getOCRServiceStatus().then((status) => {
      if (active) {
        setOcrStatus(status);
        setOcrStatusLoaded(true);
      }
    });
    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const t = TRANSLATIONS[lang];

  // Paramètres système actifs
  const isOcrActive = parameters.find((p) => p.cle === 'EXTRACTION_AUTO_CNI_ACTIVE')?.valeur !== false;
  const minAgeYears = Number(parameters.find((p) => p.cle === 'CONTROLE_AGE_LEGAL_MINIMUM')?.valeur ?? 18);

  // Validation en temps réel de l'âge légal (≥ 18 ans)
  const validateAge = (birthDateStr: string, entryDateStr: string): boolean => {
    if (!birthDateStr || !entryDateStr) return false;
    const b = new Date(birthDateStr);
    const e = new Date(entryDateStr);
    const ageDiffMs = e.getTime() - b.getTime();
    const ageYears = ageDiffMs / (1000 * 60 * 60 * 24 * 365.25);
    return ageYears >= minAgeYears;
  };

  // Validation CIN format marocain
  const validateCINFormat = (cinValue: string): boolean => {
    const cinRegex = /^[A-Z]{1,2}\d{5,7}$/i;
    return cinRegex.test(cinValue.trim());
  };

  // Vérification instantanée du CIN lors de la frappe ou perte de focus
  const handleCinCheck = async (cinVal: string) => {
    const clean = cinVal.trim().toUpperCase();
    if (clean.length >= 4 && currentSite) {
      try {
        const matchRes = await repositoryInstance.checkMatchingCandidate(clean, currentSite.id);
        if (matchRes.doublonLocal) {
          setErrors((prev) => ({
            ...prev,
            cin: L(
              lang,
              `Doublon bloquant : Ce CIN est déjà enregistré sur ce site (${matchRes.recrueLocaleExistante?.nom} ${matchRes.recrueLocaleExistante?.prenom}).`,
              `Blocking duplicate: This National ID is already registered at this plant (${matchRes.recrueLocaleExistante?.nom} ${matchRes.recrueLocaleExistante?.prenom}).`,
              `تنبيه : هذا المعرف مسجل بالفعل في هذا الموقع (${matchRes.recrueLocaleExistante?.nom} ${matchRes.recrueLocaleExistante?.prenom}).`
            )
          }));
          setMatchingWarning(matchRes);
        } else if (matchRes.antécédentAutreSite) {
          setMatchingWarning(matchRes);
          setErrors((prev) => {
            const next = { ...prev };
            delete next.cin;
            return next;
          });
        } else {
          setMatchingWarning(null);
          setErrors((prev) => {
            const next = { ...prev };
            delete next.cin;
            return next;
          });
        }
      } catch {
        // Ignorer
      }
    }
  };

  // Numérisation d'un document réel (Photo caméra, PNG, JPG, PDF) via l'API réelle OCR.space + Analyse IA
  const handleFileSelectedForOCR = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsScanningOCR(true);
    setOcrError(null);
    setActiveScanFileName(file.name);

    try {
      const ocrResult = await scanDocumentWithOCR(file, { documentType: 'CNI', language: 'fre' });

      // Peuplement automatique immédiat des champs du formulaire par l'IA
      const populated: string[] = [];
      if (ocrResult.cinExtraite) {
        const cleanCin = ocrResult.cinExtraite.trim().toUpperCase();
        setCin(cleanCin);
        handleCinCheck(cleanCin);
        populated.push(`CIN: ${cleanCin}`);
      }
      if (ocrResult.nomExtrait && ocrResult.nomExtrait !== 'Nom non détecté') {
        const cleanNom = ocrResult.nomExtrait.trim().toUpperCase();
        setNom(cleanNom);
        populated.push(`Nom: ${cleanNom}`);
      }
      if (ocrResult.prenomExtrait && ocrResult.prenomExtrait !== 'Prénom non détecté') {
        const cleanPrenom = ocrResult.prenomExtrait.trim();
        setPrenom(cleanPrenom);
        populated.push(`Prénom: ${cleanPrenom}`);
      }
      if (ocrResult.dateNaissanceExtraite) {
        const isoDate = normalizeDateToISO(ocrResult.dateNaissanceExtraite);
        if (isoDate) {
          setDateNaissance(isoDate);
          populated.push(`Date de Naissance: ${isoDate}`);
        }
      }

      if (populated.length > 0) {
        setLastAiPopulatedFields(populated);
      }

      // Validation & stockage du binaire CNI dans IndexedDB (jamais de base64 dans localStorage)
      const validation = await validateUploadedFile(file, {
        context: 'RECRUIT_DOCUMENT',
        maxSizeBytes: 10 * 1024 * 1024
      });

      if (validation.valid && validation.detectedMimeType) {
        const opaqueId = generateOpaqueBinaryId();
        await repositoryInstance.getBinaryDocumentStore().putDocument(opaqueId, file, {
          mimeType: validation.detectedMimeType,
          fileName: validation.sanitizedFileName,
          sizeBytes: validation.sizeBytes,
          technicalFingerprint: validation.technicalFingerprint
        });
        setUploadedDocs((prev) => ({
          ...prev,
          DOC_CNI: {
            id: `doc-cni-${Date.now()}`,
            codeRequirement: 'DOC_CNI',
            nomFichier: validation.sanitizedFileName,
            typeMime: validation.detectedMimeType!,
            tailleKo: Math.max(1, Math.round(validation.sizeBytes / 1024)),
            tailleOctets: validation.sizeBytes,
            dateDepot: new Date().toISOString(),
            deposeParMatricule: currentUser.matricule,
            binaryDocumentId: opaqueId,
            stockageBinaireStatut: 'DISPONIBLE_INDEXEDDB',
            empreinteTechnique: validation.technicalFingerprint,
            confianceScore: ocrResult.confianceScore
          }
        }));
      }

      setOcrReviewModal(ocrResult);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'OCR non configuré ou indisponible.';
      setOcrError(message);
    } finally {
      setIsScanningOCR(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Numérisation d'un échantillon CNI officiel marocain pour test immédiat d'OCR.space + Nettoyage IA
  const handleScanSampleCNI = async () => {
    setIsScanningOCR(true);
    setOcrError(null);
    setActiveScanFileName('Echantillon_CNI_Maroc_Test.svg');

    try {
      const sampleCin = 'BK' + Math.floor(100000 + Math.random() * 900000);
      const sampleB64 = generateSampleMoroccanCNI(sampleCin, 'EL FASSI', 'Yassine', '14.05.2001');
      const ocrResult = await scanBase64WithOCR(sampleB64, 'Echantillon_CNI_Maroc_Test.svg', {
        documentType: 'CNI',
        language: 'fre'
      });

      // Peuplement automatique immédiat des champs du formulaire par l'IA
      const populated: string[] = [];
      if (ocrResult.cinExtraite) {
        const cleanCin = ocrResult.cinExtraite.trim().toUpperCase();
        setCin(cleanCin);
        handleCinCheck(cleanCin);
        populated.push(`CIN: ${cleanCin}`);
      }
      if (ocrResult.nomExtrait && ocrResult.nomExtrait !== 'Nom non détecté') {
        const cleanNom = ocrResult.nomExtrait.trim().toUpperCase();
        setNom(cleanNom);
        populated.push(`Nom: ${cleanNom}`);
      }
      if (ocrResult.prenomExtrait && ocrResult.prenomExtrait !== 'Prénom non détecté') {
        const cleanPrenom = ocrResult.prenomExtrait.trim();
        setPrenom(cleanPrenom);
        populated.push(`Prénom: ${cleanPrenom}`);
      }
      if (ocrResult.dateNaissanceExtraite) {
        const isoDate = normalizeDateToISO(ocrResult.dateNaissanceExtraite);
        if (isoDate) {
          setDateNaissance(isoDate);
          populated.push(`Date de Naissance: ${isoDate}`);
        }
      }

      if (populated.length > 0) {
        setLastAiPopulatedFields(populated);
      }

      // Échantillon fictif : type MIME honnête (image/svg+xml), aucun base64 persisté dans localStorage
      setUploadedDocs((prev) => ({
        ...prev,
        DOC_CNI: {
          id: `doc-cni-${Date.now()}`,
          codeRequirement: 'DOC_CNI',
          nomFichier: 'Echantillon_CNI_Maroc_Test.svg',
          typeMime: 'image/svg+xml',
          tailleKo: Math.max(1, Math.round(sampleB64.length / 1024)),
          dateDepot: new Date().toISOString(),
          deposeParMatricule: currentUser.matricule,
          stockageBinaireStatut: 'SANS_BINAIRE',
          estSimule: true
        }
      }));

      setOcrReviewModal(ocrResult);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'OCR non configuré ou indisponible.';
      setOcrError(message);
    } finally {
      setIsScanningOCR(false);
    }
  };

  // Analyse directe d'un texte brut par l'IA Gemini et peuplement automatique des champs
  const handleAnalyzeRawTextDirectly = async (text: string) => {
    if (!text.trim()) return;
    setIsAIPostProcessing(true);
    setOcrError(null);

    try {
      const aiCleanse = await cleanseAndValidateWithAI(
        text,
        'Saisie_Texte_Brut_OCR.txt',
        'CNI',
        { cin, nom, prenom, dateNaissance }
      );

      const populated: string[] = [];
      if (aiCleanse.cin) {
        const cleanCin = aiCleanse.cin.trim().toUpperCase();
        setCin(cleanCin);
        handleCinCheck(cleanCin);
        populated.push(`CIN: ${cleanCin}`);
      }
      if (aiCleanse.nom) {
        const cleanNom = aiCleanse.nom.trim().toUpperCase();
        setNom(cleanNom);
        populated.push(`Nom: ${cleanNom}`);
      }
      if (aiCleanse.prenom) {
        const cleanPrenom = aiCleanse.prenom.trim();
        setPrenom(cleanPrenom);
        populated.push(`Prénom: ${cleanPrenom}`);
      }
      if (aiCleanse.dateNaissance) {
        const isoDate = normalizeDateToISO(aiCleanse.dateNaissance);
        if (isoDate) {
          setDateNaissance(isoDate);
          populated.push(`Date de Naissance: ${isoDate}`);
        }
      }

      setLastAiPopulatedFields(populated);

      // Préparer un résultat d'audit pour la modale
      const reviewData: OCRSimulationResult = {
        cinExtraite: aiCleanse.cin,
        nomExtrait: aiCleanse.nom,
        prenomExtrait: aiCleanse.prenom,
        dateNaissanceExtraite: aiCleanse.dateNaissance,
        dateExpirationExtraite: aiCleanse.dateExpiration,
        adresseExtraite: aiCleanse.adresse,
        confianceScore: aiCleanse.confianceGlobale,
        sourceDocument: 'CNI',
        estSimule: false,
        rawText: text,
        nomFichier: 'Texte_Brut_OCR.txt',
        aiValidation: {
          analyseEffectuee: true,
          estConformeAgeLegal: aiCleanse.estConformeAgeLegal,
          correctionsApportees: aiCleanse.correctionsApportees,
          remarqueSynthese: aiCleanse.remarqueSynthese,
          modeleUtilise: aiCleanse.modeleUtilise,
          confianceIA: aiCleanse.confianceGlobale
        }
      };

      setIsRawTextModalOpen(false);
      setOcrReviewModal(reviewData);
    } catch (err: any) {
      setOcrError(err.message || "Échec de l'analyse IA du texte brut.");
    } finally {
      setIsAIPostProcessing(false);
    }
  };

  // Ré-analyse à la demande par l'IA Gemini pour affiner ou corriger les champs
  const handleReanalyzeWithAI = async () => {
    if (!ocrReviewModal) return;
    setIsAIPostProcessing(true);
    try {
      const aiCleanse = await cleanseAndValidateWithAI(
        ocrReviewModal.rawText || '',
        ocrReviewModal.nomFichier || activeScanFileName || 'document.jpg',
        ocrReviewModal.sourceDocument || 'CNI',
        {
          cin: ocrReviewModal.cinExtraite,
          nom: ocrReviewModal.nomExtrait,
          prenom: ocrReviewModal.prenomExtrait,
          dateNaissance: ocrReviewModal.dateNaissanceExtraite
        }
      );

      const isoBirth = normalizeDateToISO(aiCleanse.dateNaissance);
      const isoExp = normalizeDateToISO(aiCleanse.dateExpiration);

      // Met à jour immédiatement les champs du formulaire avec les corrections apportées par l'IA
      const rePopulated: string[] = [];
      if (aiCleanse.cin) {
        const cleanCin = aiCleanse.cin.trim().toUpperCase();
        setCin(cleanCin);
        handleCinCheck(cleanCin);
        rePopulated.push(`CIN: ${cleanCin}`);
      }
      if (aiCleanse.nom) {
        const cleanNom = aiCleanse.nom.trim().toUpperCase();
        setNom(cleanNom);
        rePopulated.push(`Nom: ${cleanNom}`);
      }
      if (aiCleanse.prenom) {
        const cleanPrenom = aiCleanse.prenom.trim();
        setPrenom(cleanPrenom);
        rePopulated.push(`Prénom: ${cleanPrenom}`);
      }
      if (isoBirth) {
        setDateNaissance(isoBirth);
        rePopulated.push(`Date de Naissance: ${isoBirth}`);
      }

      if (rePopulated.length > 0) {
        setLastAiPopulatedFields(rePopulated);
      }

      setOcrReviewModal((prev) =>
        prev
          ? {
              ...prev,
              cinExtraite: aiCleanse.cin || prev.cinExtraite,
              nomExtrait: aiCleanse.nom || prev.nomExtrait,
              prenomExtrait: aiCleanse.prenom || prev.prenomExtrait,
              dateNaissanceExtraite: isoBirth || prev.dateNaissanceExtraite,
              dateExpirationExtraite: isoExp || prev.dateExpirationExtraite,
              adresseExtraite: aiCleanse.adresse || prev.adresseExtraite,
              confianceScore: Math.max(prev.confianceScore, aiCleanse.confianceGlobale),
              aiValidation: {
                analyseEffectuee: true,
                estConformeAgeLegal: aiCleanse.estConformeAgeLegal,
                correctionsApportees: aiCleanse.correctionsApportees,
                remarqueSynthese: aiCleanse.remarqueSynthese,
                modeleUtilise: aiCleanse.modeleUtilise,
                confianceIA: aiCleanse.confianceGlobale
              }
            }
          : null
      );
    } catch (err: any) {
      console.warn('[LEONI-OCR-AI] Erreur ré-analyse manuelle:', err);
    } finally {
      setIsAIPostProcessing(false);
    }
  };

  // Validation de l'écran de relecture OCR obligatoire et remplissage automatique des champs
  const handleApplyOCR = (ocr: OCRSimulationResult) => {
    const appliedFields: string[] = [];
    if (ocr.cinExtraite) {
      const cleanCin = ocr.cinExtraite.trim().toUpperCase();
      setCin(cleanCin);
      handleCinCheck(cleanCin);
      appliedFields.push(`CIN: ${cleanCin}`);
    }
    if (ocr.nomExtrait && ocr.nomExtrait !== 'Nom non détecté') {
      const cleanNom = ocr.nomExtrait.trim().toUpperCase();
      setNom(cleanNom);
      appliedFields.push(`Nom: ${cleanNom}`);
    }
    if (ocr.prenomExtrait && ocr.prenomExtrait !== 'Prénom non détecté') {
      const cleanPrenom = ocr.prenomExtrait.trim();
      setPrenom(cleanPrenom);
      appliedFields.push(`Prénom: ${cleanPrenom}`);
    }
    if (ocr.dateNaissanceExtraite) {
      const isoDate = normalizeDateToISO(ocr.dateNaissanceExtraite);
      if (isoDate) {
        setDateNaissance(isoDate);
        appliedFields.push(`Date de Naissance: ${isoDate}`);
      }
    }

    if (appliedFields.length > 0) {
      setLastAiPopulatedFields(appliedFields);
    }

    // Ne pas écraser une pièce CNI déjà stockée dans IndexedDB ; jamais d'URL Unsplash ni de base64 dans localStorage
    setUploadedDocs((prev) => {
      if (prev.DOC_CNI?.binaryDocumentId) {
        return prev;
      }
      return {
        ...prev,
        DOC_CNI: {
          id: `doc-cni-${Date.now()}`,
          codeRequirement: 'DOC_CNI',
          nomFichier: ocr.nomFichier || 'CNI_Piece_Metadonnees.pdf',
          typeMime: ocr.nomFichier?.toLowerCase().endsWith('.svg') ? 'image/svg+xml' : 'application/pdf',
          tailleKo: 1,
          dateDepot: new Date().toISOString(),
          deposeParMatricule: currentUser.matricule,
          stockageBinaireStatut: 'SANS_BINAIRE',
          confianceScore: ocr.confianceScore
        }
      };
    });

    setOcrReviewModal(null);
  };

  // Import réel d'une pièce administrative dans IndexedDB (PDF / PNG / JPG / WebP) sans perte des champs saisis
  const handleTriggerChecklistFileUpload = (reqCode: string) => {
    setDocUploadError(null);
    setActiveChecklistReqCode(reqCode);
    if (checklistFileInputRef.current) {
      checklistFileInputRef.current.value = '';
      checklistFileInputRef.current.click();
    }
  };

  const handleChecklistFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const reqCode = activeChecklistReqCode;
    if (!file || !reqCode) return;

    setUploadingReqCode(reqCode);
    setDocUploadError(null);
    try {
      const validation = await validateUploadedFile(file, {
        context: 'RECRUIT_DOCUMENT',
        maxSizeBytes: 10 * 1024 * 1024
      });
      if (!validation.valid || !validation.detectedMimeType) {
        const msg =
          lang === 'ar'
            ? validation.errorMessageAr || validation.errorMessageFr
            : lang === 'en'
            ? validation.errorMessageEn || validation.errorMessageFr
            : validation.errorMessageFr;
        setDocUploadError(msg || 'Fichier non valide.');
        return;
      }

      const opaqueId = generateOpaqueBinaryId();
      await repositoryInstance.getBinaryDocumentStore().putDocument(opaqueId, file, {
        mimeType: validation.detectedMimeType,
        fileName: validation.sanitizedFileName,
        sizeBytes: validation.sizeBytes,
        technicalFingerprint: validation.technicalFingerprint
      });

      setUploadedDocs((prev) => ({
        ...prev,
        [reqCode]: {
          id: `doc-${reqCode}-${Date.now()}`,
          codeRequirement: reqCode,
          nomFichier: validation.sanitizedFileName,
          typeMime: validation.detectedMimeType!,
          tailleKo: Math.max(1, Math.round(validation.sizeBytes / 1024)),
          tailleOctets: validation.sizeBytes,
          dateDepot: new Date().toISOString(),
          deposeParMatricule: currentUser.matricule,
          binaryDocumentId: opaqueId,
          stockageBinaireStatut: 'DISPONIBLE_INDEXEDDB',
          empreinteTechnique: validation.technicalFingerprint
        }
      }));
    } catch (err: unknown) {
      setDocUploadError(
        err instanceof Error
          ? err.message
          : L(
              lang,
              'Stockage binaire IndexedDB indisponible : le fichier n’a pas été enregistré (vos champs saisis sont conservés).',
              'IndexedDB binary storage unavailable: file was not saved (your form entries are preserved).',
              'تخزين IndexedDB غير متاح: لم يتم حفظ الملف (تم الاحتفاظ ببياناتك المدخلة).'
            )
      );
    } finally {
      setUploadingReqCode(null);
      setActiveChecklistReqCode(null);
      if (checklistFileInputRef.current) checklistFileInputRef.current.value = '';
    }
  };

  // Marqueur métadonnées de démonstration (sans fichier binaire, honnêtement libellé SANS_BINAIRE)
  const handleSimulateUpload = (reqCode: string, fileName: string) => {
    setUploadedDocs((prev) => ({
      ...prev,
      [reqCode]: {
        id: `doc-${reqCode}-${Date.now()}`,
        codeRequirement: reqCode,
        nomFichier: fileName,
        typeMime: fileName.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg',
        tailleKo: 1,
        dateDepot: new Date().toISOString(),
        deposeParMatricule: currentUser.matricule,
        stockageBinaireStatut: 'SANS_BINAIRE',
        estSimule: true
      }
    }));
  };

  // Calcul du taux de complétude en direct
  const totalObligatoires = requirements.filter((r) => r.estObligatoire).length;
  const obligatoiresFournies = requirements.filter((r) => r.estObligatoire && uploadedDocs[r.code]).length;
  const completudePourcent = Math.round((Object.keys(uploadedDocs).length / requirements.length) * 100);

  // Validation rigoureuse de l'Étape 1 (Identité & CIN)
  const validateStep1 = (): boolean => {
    const errs: { [key: string]: string } = {};
    const cleanCin = cin.trim().toUpperCase().replace(/\s+/g, '');

    if (!cleanCin) {
      errs.cin = L(lang, 'Le CIN marocain est obligatoire (clé d’identification pivot).', 'National ID (CIN) is required (primary identification key).', 'رقم البطاقة الوطنية إلزامي.');
    } else if (!validateCINFormat(cleanCin)) {
      errs.cin = L(lang, 'Format CIN marocain invalide (ex: BK123456, A123456).', 'Invalid Moroccan National ID format (e.g., BK123456).', 'صيغة البطاقة الوطنية غير صالحة.');
    }

    if (!nom.trim()) errs.nom = L(lang, 'Le nom de famille est obligatoire.', 'Last name is required.', 'الاسم العائلي إلزامي.');
    if (!prenom.trim()) errs.prenom = L(lang, 'Le prénom est obligatoire.', 'First name is required.', 'الاسم الشخصي إلزامي.');

    if (!dateNaissance) errs.dateNaissance = L(lang, 'La date de naissance est obligatoire.', 'Date of birth is required.', 'تاريخ الازدياد إلزامي.');
    if (!dateEntree) errs.dateEntree = L(lang, 'La date d’entrée en usine est obligatoire.', 'Plant entry date is required.', 'تاريخ الدخول للمصنع إلزامي.');

    if (dateNaissance && dateEntree && !validateAge(dateNaissance, dateEntree)) {
      errs.dateNaissance = L(
        lang,
        `L’opérateur doit être majeur (au moins ${minAgeYears} ans révolus à la date d’entrée).`,
        `Operator must meet legal age (at least ${minAgeYears} years old on entry date).`,
        `يجب أن يبلغ المشغل السن القانوني (${minAgeYears} سنة على الأقل).`
      );
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  // Navigation séquentielle (Étape 1 -> Étape 2 -> Étape 3)
  const handleGoNext = () => {
    if (step === 1) {
      if (!validateStep1()) {
        contentScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      setErrors({});
      setStep(2);
      contentScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (step === 2) {
      // Débloque l'accès à l'étape 3
      setStep(3);
      contentScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Retour à l'étape précédente
  const handleGoBack = () => {
    if (step === 3) {
      setStep(2);
      contentScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (step === 2) {
      setStep(1);
      contentScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      onClose();
    }
  };

  // Sélection directe d'un onglet du stepper
  const handleSelectStep = (targetStep: 1 | 2 | 3) => {
    if (targetStep === 1) {
      setStep(1);
      contentScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    // Pour aller aux étapes 2 ou 3, l'étape 1 doit être valide
    if (!validateStep1()) {
      contentScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setErrors({});
    setStep(targetStep);
    contentScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Préremplissage instantané d'un profil démo complet
  const handleFillDemoCandidate = () => {
    const demoCin = 'BK' + Math.floor(100000 + Math.random() * 900000);
    setCin(demoCin);
    setNom('EL FASSI');
    setPrenom('Yassine');
    setDateNaissance('2001-05-14');
    setTelephone('+212 661-234567');
    setDateEntree(new Date().toISOString().split('T')[0]);
    handleCinCheck(demoCin);
    setErrors({});
  };

  // Compléter toutes les pièces de la checklist en 1 clic (Métadonnées démo uniquement — sans binaire, sans CIN dans le nom)
  const handleCompleteAllDocsDemo = () => {
    const newDocs: Record<string, RecruitDocument> = { ...uploadedDocs };
    requirements.forEach((req) => {
      if (!newDocs[req.code]) {
        newDocs[req.code] = {
          id: `doc-${req.code}-${Date.now()}`,
          codeRequirement: req.code,
          nomFichier: `${req.code}_demo_metadata.pdf`,
          typeMime: 'application/pdf',
          tailleKo: 1,
          dateDepot: new Date().toISOString(),
          deposeParMatricule: currentUser.matricule,
          stockageBinaireStatut: 'SANS_BINAIRE',
          estSimule: true
        };
      }
    });
    setUploadedDocs(newDocs);
  };

  // Soumission finale du dossier
  const handleFinalSubmit = async () => {
    if (matchingWarning?.doublonLocal) {
      setErrors({
        global: L(
          lang,
          'Impossible d’enregistrer : un dossier avec ce CIN existe déjà sur ce site.',
          'Unable to save: a record with this National ID already exists at this plant.',
          'تعذر الحفظ: يوجد ملف بهذا الرقم في هذا الموقع.'
        )
      });
      return;
    }

    setLoading(true);
    try {
      await onCreated({
        cin: cin.trim().toUpperCase(),
        matricule: matriculeImmediat ? matriculeManuel : undefined,
        statutLiaisonSAP: matriculeImmediat ? 'RECONCILIE' : 'TRANSMIS_EN_ATTENTE_MATRICULE',
        nom: nom.trim(),
        prenom: prenom.trim(),
        dateNaissance,
        telephone: telephone.trim(),
        siteId: currentSite?.id || 'site-bsk',
        dateEntree,
        statut: 'EN_ECOLE',
        documents: uploadedDocs,
        tauxCompletudeDossier: completudePourcent,
        dossierComplet: obligatoiresFournies >= totalObligatoires,
        groupeEcoleId,
        segmentPrevisionnel,
        ecoleJoursValides: 0,
        ecoleValidee: false,
        testPratiqueValide: false,
        joursSuiviCompletes: 0,
        carreMagiquePointsConformes: 0,
        qualifiee: false,
        visaQualite: false,
        visaProduction: false,
        aHistoriqueAutreSite: !!matchingWarning?.antécédentAutreSite,
        siteOriginePrecedent: matchingWarning?.antécédentAutreSite ? matchingWarning.siteAutreNom : undefined
      });
      onClose();
    } catch (err: unknown) {
      setErrors({ global: err instanceof Error ? err.message : 'Erreur de création.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-2 sm:p-4 md:p-6 overflow-hidden"
      role="dialog"
      aria-modal="true"
    >
      <div data-demo-target="modal-tablet-recruit" className="w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden text-slate-800 flex flex-col max-h-[92vh]">
        {/* En-tête tablette */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-3.5 sm:py-4 bg-slate-50 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-blue-700 text-white flex items-center justify-center shrink-0 shadow-xs">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  {L(lang, 'Saisie Rapide Recrue (Tablette Atelier)', 'Quick Recruit Entry (Shop-Floor Tablet)', 'إدخال سريع للمجند (لوحة الورشة)')}
                </h2>
                <span className="text-[11px] font-bold text-blue-800 bg-blue-100 px-2 py-0.5 rounded-sm font-mono">
                  {L(lang, '< 3 minutes', '< 3 mins', '< 3 دقائق')}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                {L(lang, 'Site :', 'Plant:', 'الموقع:')} <strong className="text-slate-700">{currentSite ? getSiteDisplayName(currentSite.nom, lang) : ''}</strong> • {L(lang, 'Formulaire en 3 étapes tactiles', '3-step touch-friendly workflow', 'نموذج لمسي في 3 مراحل')}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-10 h-10 sm:w-12 sm:h-12 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 focus:outline-hidden cursor-pointer"
            aria-label={t.close}
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Indicateur d'étapes (Stepper interactif) */}
        <div className="px-3 sm:px-6 py-2.5 bg-slate-100/80 border-b border-slate-200 grid grid-cols-3 gap-1.5 sm:gap-2 text-xs font-bold shrink-0">
          <button
            type="button"
            onClick={() => handleSelectStep(1)}
            className={`py-2 px-2 sm:px-3 rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer text-left ${
              step === 1
                ? 'bg-blue-700 text-white shadow-xs'
                : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200'
            }`}
          >
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] shrink-0 font-extrabold ${step === 1 ? 'bg-white text-blue-700' : 'bg-slate-100 text-slate-600 border border-slate-200'}`}>1</span>
            <span className="truncate">{L(lang, '1. Identité', '1. Identity', '1. الهوية')}</span>
          </button>
          <button
            type="button"
            onClick={() => handleSelectStep(2)}
            className={`py-2 px-2 sm:px-3 rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer text-left ${
              step === 2
                ? 'bg-blue-700 text-white shadow-xs'
                : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200'
            }`}
          >
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] shrink-0 font-extrabold ${step === 2 ? 'bg-white text-blue-700' : 'bg-slate-100 text-slate-600 border border-slate-200'}`}>2</span>
            <span className="truncate">{L(lang, `2. Pièces (${obligatoiresFournies}/${totalObligatoires})`, `2. Docs (${obligatoiresFournies}/${totalObligatoires})`, `2. الوثائق (${obligatoiresFournies}/${totalObligatoires})`)}</span>
          </button>
          <button
            type="button"
            onClick={() => handleSelectStep(3)}
            className={`py-2 px-2 sm:px-3 rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer text-left ${
              step === 3
                ? 'bg-blue-700 text-white shadow-xs'
                : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200'
            }`}
          >
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] shrink-0 font-extrabold ${step === 3 ? 'bg-white text-blue-700' : 'bg-slate-100 text-slate-600 border border-slate-200'}`}>3</span>
            <span className="truncate">{L(lang, '3. Affectation & SAP', '3. Assignment & SAP', '3. التوجيه و SAP')}</span>
          </button>
        </div>

        {/* Corps du formulaire avec overflow-x-hidden strict */}
        <div ref={contentScrollRef} className="p-4 sm:p-6 overflow-y-auto overflow-x-hidden space-y-5 text-sm flex-1">
          {/* Alerte doublon ou antécédent multisite en temps réel */}
          {matchingWarning && (
            <div
              className={`p-4 rounded-xl border flex items-start gap-3 ${
                matchingWarning.doublonLocal
                  ? 'bg-rose-50 border-rose-300 text-rose-950'
                  : 'bg-amber-50 border-amber-300 text-amber-950'
              }`}
            >
              <AlertTriangle
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  matchingWarning.doublonLocal ? 'text-rose-600' : 'text-amber-600'
                }`}
              />
              <div className="flex-1 text-xs">
                {matchingWarning.doublonLocal ? (
                  <div>
                    <strong className="font-bold text-rose-900 block text-sm">
                      {L(lang, 'Doublon détecté sur ce site !', 'Duplicate detected at this plant!', 'تم اكتشاف ملف مكرر!')}
                    </strong>
                    <p className="mt-0.5">
                      {L(lang, 'Ce numéro de CIN est déjà attribué à', 'This National ID is already assigned to', 'هذا الرقم مسند بالفعل لـ')}{' '}
                      <strong>
                        {matchingWarning.recrueLocaleExistante?.nom} {matchingWarning.recrueLocaleExistante?.prenom}
                      </strong>{' '}
                      ({t.matricule}: {matchingWarning.recrueLocaleExistante?.matricule}).{' '}
                      {L(lang, 'L’enregistrement d’un doublon strict est interdit.', 'Registering a duplicate is prohibited.', 'يُمنع تسجيل ملف مكرر.')}
                    </p>
                  </div>
                ) : (
                  <div>
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <strong className="font-bold text-amber-900 text-sm">
                        {L(lang, `Antécédent multisite détecté (${matchingWarning.siteAutreNom})`, `Multi-plant history detected (${matchingWarning.siteAutreNom})`, `سجل سابق في موقع آخر (${matchingWarning.siteAutreNom})`)}
                      </strong>
                      <button
                        type="button"
                        onClick={() =>
                          onTriggerMatchingModal(matchingWarning, {
                            cin,
                            nom,
                            prenom,
                            dateNaissance,
                            dateEntree
                          })
                        }
                        className="bg-amber-700 text-white px-3 py-1 rounded-lg font-bold text-xs hover:bg-amber-800 cursor-pointer"
                      >
                        {L(lang, 'Consulter et Rapprocher', 'Review & Merge', 'معاينة ومطابقة')}
                      </button>
                    </div>
                    <p className="mt-0.5">
                      {L(
                        lang,
                        `L’opérateur a déjà effectué un parcours sur le site de ${matchingWarning.siteAutreNom}. Les données et antécédents peuvent être consolidés automatiquement.`,
                        `This operator previously trained at ${matchingWarning.siteAutreNom}. Prior history can be consolidated automatically.`,
                        `سبق للمشغل إجراء مسار في موقع ${matchingWarning.siteAutreNom}. يمكن دمج السجل تلقائياً.`
                      )}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ÉTAPE 1 : Identité & Contrôle de cohérence */}
          {step === 1 && (
            <div className="space-y-4">
              {Object.keys(errors).length > 0 && (
                <div className="p-3.5 bg-rose-50 border border-rose-300 rounded-xl text-rose-900 text-xs flex items-start gap-2.5 animate-in fade-in">
                  <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <strong className="font-bold text-rose-950 block text-xs">
                      {L(lang, 'Veuillez renseigner les champs obligatoires avant de continuer :', 'Please fill in the required fields before continuing:', 'يرجى ملء الحقول الإلزامية قبل المتابعة:')}
                    </strong>
                    <ul className="mt-1 list-disc list-inside space-y-0.5 text-rose-800 font-medium">
                      {errors.cin && <li>{errors.cin}</li>}
                      {errors.nom && <li>{errors.nom}</li>}
                      {errors.prenom && <li>{errors.prenom}</li>}
                      {errors.dateNaissance && <li>{errors.dateNaissance}</li>}
                      {errors.dateEntree && <li>{errors.dateEntree}</li>}
                      {errors.global && <li>{errors.global}</li>}
                    </ul>
                  </div>
                </div>
              )}

              {isOcrActive && (
                <div className="p-4 sm:p-5 bg-gradient-to-r from-blue-50/80 via-sky-50 to-indigo-50/60 border border-blue-200 rounded-2xl shadow-2xs space-y-3.5">
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileSelectedForOCR}
                    accept="image/*,application/pdf"
                    capture="environment"
                    className="hidden"
                  />

                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-700 text-white flex items-center justify-center shrink-0 shadow-xs">
                      <Camera className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <strong className="text-slate-900 text-sm font-bold">
                          {L(lang, 'Numérisation CNI & Documents (OCR serveur)', 'ID Card & Document Scanning (Server OCR)', 'مسح البطاقة الوطنية والوثائق (OCR)')}
                        </strong>
                        {!ocrStatusLoaded ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full border border-slate-300">
                            {L(lang, 'Vérification...', 'Checking...', 'جاري التحقق...')}
                          </span>
                        ) : ocrStatus.available ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full border border-emerald-300">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 inline-block"></span>
                            {L(lang, 'OCR configuré', 'OCR Configured', 'OCR مهيأ')}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full border border-amber-300">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-600 inline-block"></span>
                            {L(lang, 'OCR non configuré', 'OCR Unavailable', 'OCR غير مهيأ')}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {ocrStatus.available
                          ? L(
                              lang,
                              'Extrait automatiquement le CIN marocain, nom, prénom et date de naissance via le proxy serveur sécurisé.',
                              'Automatically extracts Moroccan National ID, last name, first name, and date of birth via the server proxy.',
                              'يستخرج تلقائياً رقم البطاقة والاسم وتاريخ الازدياد عبر الخادم.'
                            )
                          : L(
                              lang,
                              `${ocrStatus.message} La saisie manuelle ci-dessous reste entièrement utilisable.`,
                              `${ocrStatus.message} Manual entry below remains fully usable.`,
                              `${ocrStatus.message} يظل الإدخال اليدوي أدناه متاحاً بالكامل.`
                            )}
                      </p>
                    </div>
                  </div>

                  {ocrStatusLoaded && !ocrStatus.available && (
                    <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2 text-xs text-amber-950">
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <span>
                        {L(
                          lang,
                          'Service OCR désactivé dans cet environnement (aucun appel externe). Saisissez les informations manuellement dans le formulaire ci-dessous.',
                          'OCR service disabled in this environment (no external calls). Enter operator details manually below.',
                          'خدمة المسح الضوئي غير مفعلة في هذه البيئة. يرجى إدخال البيانات يدوياً أدناه.'
                        )}
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isScanningOCR || !ocrStatus.available}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      title={
                        ocrStatus.available
                          ? L(lang, 'Prendre en photo ou importer un fichier CNI', 'Take a photo or upload an ID card file', 'التقاط صورة أو استيراد البطاقة')
                          : ocrStatus.message
                      }
                    >
                      {isScanningOCR ? <Loader2 className="w-4 h-4 animate-spin shrink-0" /> : <Camera className="w-4 h-4 shrink-0" />}
                      <span className="truncate">{isScanningOCR ? L(lang, 'Numérisation...', 'Scanning...', 'جاري المسح...') : L(lang, 'Photo / Importer CNI', 'Photo / Upload ID', 'صورة / استيراد')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleScanSampleCNI}
                      disabled={isScanningOCR || !ocrStatus.available}
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 font-semibold text-xs border border-slate-300 flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      title={
                        ocrStatus.available
                          ? L(lang, "Tester l'OCR serveur avec un échantillon CNI fictif", 'Test server OCR with a fictional sample ID', 'تجربة OCR بنموذج افتراضي')
                          : ocrStatus.message
                      }
                    >
                      <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                      <span className="truncate">{L(lang, 'Échantillon Test', 'Sample Test ID', 'نموذج تجريبي')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setRawTextToAnalyze('');
                        setIsRawTextModalOpen(true);
                      }}
                      disabled={isScanningOCR || isAIPostProcessing}
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-900 font-semibold text-xs border border-indigo-300 flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer transition-colors disabled:opacity-50"
                      title={L(lang, 'Coller du texte brut pour pré-remplissage assisté', 'Paste raw text for assisted field extraction', 'لصق نص خام لاستخراج الحقول')}
                    >
                      <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
                      <span className="truncate">{L(lang, 'Analyser Texte Brut', 'Parse Raw Text', 'تحليل نص خام')}</span>
                    </button>
                  </div>

                  {isScanningOCR && (
                    <div className="p-3 bg-gradient-to-r from-blue-100 to-indigo-100 border border-blue-300 rounded-xl flex items-center gap-3 text-xs text-blue-950 animate-pulse">
                      <Loader2 className="w-4 h-4 animate-spin text-blue-700 shrink-0" />
                      <div>
                        <span className="font-bold">{L(lang, 'Numérisation & Phase IA en cours : ', 'OCR & AI Extraction in progress: ', 'جاري المسح والمعالجة: ')}</span>
                        <span>{L(lang, `Reconnaissance optique sur ${activeScanFileName || 'le document'}...`, `Running optical recognition on ${activeScanFileName || 'document'}...`, `التعرف الضوئي على ${activeScanFileName || 'الوثيقة'}...`)}</span>
                      </div>
                    </div>
                  )}

                  {ocrError && (
                    <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between gap-2 text-xs text-rose-800">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                        <span>{ocrError}</span>
                      </div>
                      <button type="button" onClick={() => setOcrError(null)} className="text-xs font-bold text-rose-700 hover:underline cursor-pointer">
                        {t.close}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {lastAiPopulatedFields && lastAiPopulatedFields.length > 0 && (
                <div className="p-3 bg-gradient-to-r from-emerald-50 via-teal-50 to-indigo-50 border border-emerald-300 rounded-xl flex items-center justify-between text-xs text-slate-800 shadow-2xs animate-in fade-in slide-in-from-top-1">
                  <div className="flex items-center gap-2.5">
                    <div className="w-6 h-6 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <Sparkles className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <span className="font-extrabold text-emerald-950">{L(lang, "Champs peuplés automatiquement par l'IA : ", 'Fields auto-populated by AI: ', 'حقول مملوءة بالذكاء الاصطناعي: ')}</span>
                      <span className="font-semibold text-emerald-900">{lastAiPopulatedFields.join(' • ')}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLastAiPopulatedFields(null)}
                    className="text-xs font-bold text-slate-500 hover:text-slate-800 px-2 py-1 rounded-md hover:bg-white/60 cursor-pointer"
                  >
                    {t.close}
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  {L(lang, "Informations administratives de l'opérateur", 'Operator Administrative Information', 'المعلومات الإدارية للمشغل')}
                </span>
                <button
                  type="button"
                  onClick={handleFillDemoCandidate}
                  className="text-xs text-blue-700 hover:text-blue-900 font-bold hover:underline flex items-center gap-1.5 cursor-pointer py-1 px-2 rounded-md hover:bg-blue-50 transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                  <span>{L(lang, 'Préremplir profil démo', 'Auto-fill demo profile', 'ملء نموذج تجريبي')}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    {t.cin} ({L(lang, 'Clé Pivot LEONI', 'LEONI Primary Key', 'المفتاح الرئيسي')}) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={cin}
                    onChange={(e) => {
                      setCin(e.target.value.toUpperCase());
                      handleCinCheck(e.target.value);
                    }}
                    placeholder={L(lang, 'Ex: BK789012', 'e.g., BK789012', 'مثال: BK789012')}
                    className={`w-full min-h-[48px] px-3.5 rounded-xl border text-sm font-mono font-extrabold tracking-wider bg-white ${
                      errors.cin ? 'border-rose-500 bg-rose-50/50' : 'border-slate-300'
                    }`}
                  />
                  {errors.cin && <p className="text-xs font-bold text-rose-600 mt-1">{errors.cin}</p>}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    {t.phone} <span className="text-slate-400 font-normal">({L(lang, 'Optionnel', 'Optional', 'اختياري')})</span>
                  </label>
                  <input
                    type="text"
                    value={telephone}
                    onChange={(e) => setTelephone(e.target.value)}
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-sm bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    {L(lang, 'Nom de famille', 'Last Name', 'الاسم العائلي')} <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={nom}
                    onChange={(e) => setNom(e.target.value)}
                    placeholder={L(lang, 'Ex: El Amrani', 'e.g., El Amrani', 'مثال: العمراني')}
                    className={`w-full min-h-[48px] px-3.5 rounded-xl border text-sm font-semibold bg-white ${
                      errors.nom ? 'border-rose-500 bg-rose-50/50' : 'border-slate-300'
                    }`}
                  />
                  {errors.nom && <p className="text-xs font-bold text-rose-600 mt-1">{errors.nom}</p>}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    {L(lang, 'Prénom', 'First Name', 'الاسم الشخصي')} <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={prenom}
                    onChange={(e) => setPrenom(e.target.value)}
                    placeholder={L(lang, 'Ex: Youssef', 'e.g., Youssef', 'مثال: يوسف')}
                    className={`w-full min-h-[48px] px-3.5 rounded-xl border text-sm font-semibold bg-white ${
                      errors.prenom ? 'border-rose-500 bg-rose-50/50' : 'border-slate-300'
                    }`}
                  />
                  {errors.prenom && <p className="text-xs font-bold text-rose-600 mt-1">{errors.prenom}</p>}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    {t.birthDate} ({L(lang, `Âge légal ≥ ${minAgeYears} ans`, `Legal age ≥ ${minAgeYears} yrs`, `السن القانوني ≥ ${minAgeYears}`)}) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="date"
                    value={dateNaissance}
                    onChange={(e) => setDateNaissance(e.target.value)}
                    className={`w-full min-h-[48px] px-3.5 rounded-xl border text-sm font-medium bg-white ${
                      errors.dateNaissance ? 'border-rose-500 bg-rose-50/50' : 'border-slate-300'
                    }`}
                  />
                  {errors.dateNaissance && (
                    <p className="text-xs font-bold text-rose-600 mt-1">{errors.dateNaissance}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    {L(lang, `${t.entryDate} en usine`, 'Plant Entry Date', 'تاريخ الدخول للمصنع')} <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="date"
                    value={dateEntree}
                    onChange={(e) => setDateEntree(e.target.value)}
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-sm font-medium bg-white"
                  />
                </div>
              </div>
            </div>
          )}

          {/* ÉTAPE 2 : Checklist Administrative & Dépôt des pièces */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
                    {L(lang, 'Complétude administrative du dossier', 'Administrative File Completeness', 'اكتمال الملف الإداري')}
                  </span>
                  <div className="text-sm font-extrabold text-slate-900 mt-0.5">
                    {L(
                      lang,
                      `${obligatoiresFournies} / ${totalObligatoires} pièces obligatoires fournies (${completudePourcent}%)`,
                      `${obligatoiresFournies} / ${totalObligatoires} required documents provided (${completudePourcent}%)`,
                      `${obligatoiresFournies} / ${totalObligatoires} وثائق إلزامية متوفرة (${completudePourcent}%)`
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="w-36 sm:w-44 bg-slate-200 rounded-full h-3 overflow-hidden">
                    <div
                      className={`h-3 rounded-full transition-all ${obligatoiresFournies >= totalObligatoires ? 'bg-emerald-600' : 'bg-amber-500'}`}
                      style={{ width: `${completudePourcent}%` }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleCompleteAllDocsDemo}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
                    title={L(lang, 'Simule le dépôt de toutes les pièces requises', 'Simulate uploading all required documents', 'محاكاة إيداع جميع الوثائق')}
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{L(lang, 'Tout compléter (Démo)', 'Complete All (Demo)', 'إكمال الكل (تجريبي)')}</span>
                  </button>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                {getDocumentNotice(ANTIVIRUS_PRODUCTION_NOTICE, lang)}
              </div>

              {docUploadError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-xs text-rose-900 flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{docUploadError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDocUploadError(null)}
                    className="font-bold underline shrink-0 cursor-pointer"
                  >
                    {t.close}
                  </button>
                </div>
              )}

              <input
                ref={checklistFileInputRef}
                type="file"
                accept="application/pdf,image/png,image/jpeg,image/webp,.pdf,.png,.jpg,.jpeg,.webp"
                className="hidden"
                onChange={handleChecklistFileSelected}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {requirements.map((req) => {
                  const uploaded = uploadedDocs[req.code];
                  const reqLabel = getDocRequirementLabel(req, lang);

                  return (
                    <div
                      key={req.id}
                      className={`p-3.5 rounded-xl border transition-all ${
                        uploaded
                          ? 'bg-emerald-50/60 border-emerald-300 text-slate-900'
                          : req.estObligatoire
                          ? 'bg-white border-amber-300 text-slate-800'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-xs">{reqLabel}</span>
                            {req.estObligatoire && (
                              <span className="text-[10px] font-extrabold text-rose-700 bg-rose-100 px-1.5 py-0.2 rounded-xs">
                                {L(lang, 'Requis', 'Required', 'إلزامي')}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                            {lang === 'ar' ? req.libelleAr : lang === 'en' ? reqLabel : req.descriptionFr || req.libelleAr}
                          </p>
                        </div>

                        {uploaded ? (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={uploadingReqCode === req.code}
                              onClick={() => handleTriggerChecklistFileUpload(req.code)}
                              className="min-h-[34px] px-2 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-bold cursor-pointer"
                              title={L(lang, 'Remplacer par un fichier réel (IndexedDB)', 'Replace with real file (IndexedDB)', 'استبدال بملف حقيقي')}
                            >
                              <Upload className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                              <CheckCircle2 className="w-4 h-4" />
                            </span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={uploadingReqCode === req.code}
                              onClick={() => handleTriggerChecklistFileUpload(req.code)}
                              className="min-h-[44px] px-2.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 flex items-center justify-center gap-1 cursor-pointer border border-blue-200 text-[11px] font-bold"
                              title={L(lang, 'Importer un fichier PDF/Image dans IndexedDB', 'Upload a PDF/Image into IndexedDB', 'رفع ملف PDF أو صورة')}
                            >
                              {uploadingReqCode === req.code ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Upload className="w-4 h-4" />
                              )}
                              <span>{L(lang, 'PDF/Img', 'PDF/Img', 'ملف')}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSimulateUpload(req.code, `${req.code}_demo_metadata.pdf`)}
                              className="min-h-[44px] px-2 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 flex items-center justify-center cursor-pointer border border-slate-200 text-[10px] font-semibold"
                              title={L(lang, 'Marquer comme fourni en métadonnées démo uniquement (sans binaire)', 'Mark metadata only for demo (no binary)', 'تسجيل وصفي تجريبي فقط')}
                            >
                              {L(lang, 'Démo', 'Demo', 'تجريبي')}
                            </button>
                          </div>
                        )}
                      </div>

                      {uploaded && (
                        <div className="mt-2 pt-2 border-t border-emerald-200 flex items-center justify-between text-[11px] text-emerald-900 font-mono">
                          <span className="truncate max-w-[180px]">{uploaded.nomFichier}</span>
                          <span>
                            {uploaded.stockageBinaireStatut === 'DISPONIBLE_INDEXEDDB'
                              ? `IndexedDB • ${uploaded.tailleKo} ${L(lang, 'Ko', 'KB', 'ك.ب')}`
                              : L(lang, 'Métadonnées démo', 'Demo metadata', 'بيانات تجريبية')}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="p-3 bg-blue-50/80 border border-blue-200 rounded-xl text-xs text-blue-950 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                <p>
                  <strong>{L(lang, 'Note de conformité LEONI :', 'LEONI Compliance Note:', 'ملاحظة مطابقة ليوني:')}</strong>{' '}
                  {L(
                    lang,
                    `Vous pouvez cliquer sur Continuer (2/3) même si des pièces administratives restent à compléter. Le dossier sera créé avec le suivi de complétude à ${completudePourcent}%.`,
                    `You can click Continue (2/3) even if some administrative documents are still pending. The file will be created at ${completudePourcent}% completeness.`,
                    `يمكنك المتابعة حتى وإن كانت بعض الوثائق ناقصة (${completudePourcent}%).`
                  )}
                </p>
              </div>
            </div>
          )}

          {/* ÉTAPE 3 : Affectation École, Segment & SAP */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    {L(lang, 'Groupe École de Câblage (5j)', 'Wire-Harness School Group (5d)', 'مجموعة مدرسة التكوين (5 أيام)')} <span className="text-rose-600">*</span>
                  </label>
                  <select value={groupeEcoleId} onChange={(e) => setGroupeEcoleId(e.target.value)} className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-sm font-semibold bg-white">
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.code} ({L(lang, 'Début', 'Start', 'البداية')}: {formatDateDisplay(g.dateDebut)} — {L(lang, 'Statut', 'Status', 'الحالة')}: {g.statut})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    {L(lang, 'Segment Prévisionnel d’affectation', 'Planned Target Segment', 'القطاع المرتقب')} <span className="text-rose-600">*</span>
                  </label>
                  <select value={segmentPrevisionnel} onChange={(e) => setSegmentPrevisionnel(e.target.value)} className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-sm font-semibold bg-white">
                    <option value="Faisceau Habitacle Principal">{L(lang, 'Faisceau Habitacle Principal', 'Main Cabin Wire Harness', 'ضفيرة المقصورة الرئيسية')}</option>
                    <option value="Faisceau Moteur & Compartiment">{L(lang, 'Faisceau Moteur & Compartiment', 'Engine & Bay Harness', 'ضفيرة المحرك')}</option>
                    <option value="Faisceau Portières & Hayon">{L(lang, 'Faisceau Portières & Hayon', 'Doors & Tailgate Harness', 'ضفيرة الأبواب')}</option>
                    <option value="Haute Tension & Batterie (VE)">{L(lang, 'Haute Tension & Batterie (VE)', 'High Voltage & EV Battery', 'الجهد العالي والبطارية (VE)')}</option>
                    <option value="Planche d’Assemblage Ligne 1">{L(lang, 'Planche d’Assemblage Ligne 1', 'Assembly Board Line 1', 'لوحة التجميع الخط 1')}</option>
                  </select>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <strong className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
                      {L(lang, 'Attribution du Matricule LEONI & Liaison SAP RH', 'LEONI Employee ID & SAP HR Liaison', 'إسناد الرقم المهني وربط SAP')}
                    </strong>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {L(lang, 'Une recrue peut être intégrée immédiatement sans matricule, puis réconciliée via l’adaptateur SAP par lot.', 'A recruit can be onboarded immediately without an ID and reconciled later via the SAP batch adapter.', 'يمكن إدماج المجند فوراً ثم مطابقته لاحقاً عبر SAP.')}
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold">
                    <input type="checkbox" checked={matriculeImmediat} onChange={(e) => setMatriculeImmediat(e.target.checked)} className="w-5 h-5 rounded-md text-blue-700" />
                    <span>{L(lang, 'Saisir un matricule manuel', 'Enter manual Employee ID', 'إدخال رقم مهني يدوياً')}</span>
                  </label>
                </div>

                {matriculeImmediat ? (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {L(lang, 'Matricule officiel immédiat :', 'Immediate official Employee ID:', 'الرقم المهني الرسمي الفوري:')}
                    </label>
                    <input type="text" value={matriculeManuel} onChange={(e) => setMatriculeManuel(e.target.value)} placeholder={L(lang, 'Ex: LEO-26-9045', 'e.g., LEO-26-9045', 'مثال: LEO-26-9045')} className="w-full sm:w-64 min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-sm font-mono font-bold bg-white" />
                  </div>
                ) : (
                  <div className="text-xs text-blue-800 bg-blue-50 border border-blue-200 p-2.5 rounded-lg flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-blue-700 shrink-0" />
                    <span>
                      {L(lang, 'Dossier créé avec statut', 'File created with status', 'إنشاء الملف بحالة')}{' '}
                      <strong className="font-mono">EN_ATTENTE_MATRICULE_SAP</strong>.{' '}
                      {L(lang, 'Le matricule officiel sera synchronisé sans rupture d’historique.', 'The official ID will be synced without losing history.', 'ستتم المزامنة دون فقدان السجل.')}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Pied de modal */}
        <div className="px-5 sm:px-6 py-3.5 sm:py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
          {step > 1 ? (
            <button type="button" onClick={handleGoBack} className="min-h-[48px] px-4 sm:px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs sm:text-sm flex items-center gap-2 cursor-pointer transition-colors">
              <ChevronLeft className="w-4 h-4" />
              <span>{L(lang, 'Précédent', 'Previous', 'السابق')}</span>
            </button>
          ) : (
            <button type="button" onClick={onClose} className="min-h-[48px] px-4 sm:px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs sm:text-sm cursor-pointer transition-colors">
              {t.cancel}
            </button>
          )}

          <div className="flex items-center gap-2">
            {step < 3 ? (
              <button type="button" onClick={handleGoNext} className="min-h-[48px] px-5 sm:px-6 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs sm:text-sm flex items-center gap-2 shadow-xs cursor-pointer transition-colors">
                <span>{L(lang, `Continuer (${step}/3)`, `Continue (${step}/3)`, `متابعة (${step}/3)`)}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button type="button" disabled={loading || Boolean(matchingWarning?.doublonLocal)} onClick={handleFinalSubmit} className="min-h-[48px] px-6 sm:px-7 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-extrabold text-xs sm:text-sm flex items-center gap-2 shadow-xs cursor-pointer transition-colors">
                <CheckCircle2 className="w-5 h-5" />
                <span>{loading ? L(lang, 'Création en cours...', 'Creating...', 'جاري الإنشاء...') : L(lang, 'Finaliser et intégrer la recrue', 'Finalize & Onboard Recruit', 'إنهاء وإدماج المجند')}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Écran de Relecture Obligatoire OCR */}
      {ocrReviewModal && (() => {
        const isPdf = Boolean(ocrReviewModal.nomFichier?.toLowerCase().endsWith('.pdf')) || Boolean(ocrReviewModal.apercuUrl?.startsWith('data:application/pdf'));
        const aDetecteTexte = ocrReviewModal.confianceScore > 0 || (ocrReviewModal.rawText && ocrReviewModal.rawText.trim().length > 5);

        return (
          <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-900/70 p-4" role="dialog" aria-modal="true">
            <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden text-slate-800 animate-in fade-in zoom-in-95 duration-150">
              <div className={`px-6 py-4 border-b flex items-center justify-between ${aDetecteTexte ? (ocrReviewModal.confianceScore >= 60 ? 'bg-emerald-50 border-emerald-200' : 'bg-amber-50 border-amber-200') : 'bg-slate-100 border-slate-200'}`}>
                <div className="flex items-center gap-2.5">
                  {aDetecteTexte && ocrReviewModal.confianceScore >= 60 ? <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" /> : <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0" />}
                  <div>
                    <h3 className={`font-bold text-sm ${aDetecteTexte && ocrReviewModal.confianceScore >= 60 ? 'text-emerald-950' : 'text-amber-950'}`}>
                      {L(lang, 'Relecture & Validation des Données', 'Data Review & Validation', 'مراجعة والتحقق من البيانات')}
                    </h3>
                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                      <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full ${aDetecteTexte ? (ocrReviewModal.confianceScore >= 60 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800') : 'bg-slate-200 text-slate-700'}`}>
                        {aDetecteTexte ? `OCR.space : ${ocrReviewModal.confianceScore}%` : L(lang, 'Texte non détecté', 'No text detected', 'لم يكتشف نص')}
                      </span>
                      {ocrReviewModal.aiValidation?.analyseEffectuee && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-200">
                          <Sparkles className="w-3 h-3 text-indigo-600" />
                          <span>{L(lang, 'Nettoyé & Validé IA', 'AI Cleansed & Verified', 'مدقق بالذكاء الاصطناعي')}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <button onClick={() => setOcrReviewModal(null)} className="w-10 h-10 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer" aria-label={t.close}>
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-3.5 text-xs max-h-[75vh] overflow-y-auto">
                {ocrReviewModal.apercuUrl && (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-3">
                    {isPdf ? (
                      <div className="w-14 h-14 rounded-lg bg-rose-50 border border-rose-200 flex flex-col items-center justify-center text-rose-600 shrink-0 shadow-2xs">
                        <FileText className="w-6 h-6" />
                        <span className="text-[9px] font-bold mt-0.5 uppercase tracking-wide">PDF</span>
                      </div>
                    ) : (
                      <img src={ocrReviewModal.apercuUrl} alt={L(lang, 'Aperçu document scanné', 'Scanned document preview', 'معاينة')} className="w-20 h-14 object-cover rounded-lg border border-slate-300 shadow-2xs shrink-0 bg-white" />
                    )}
                    <div className="overflow-hidden">
                      <span className="text-[11px] text-slate-500 font-medium block">{L(lang, 'Document source', 'Source document', 'الوثيقة المصدر')}</span>
                      <span className="text-xs font-semibold text-slate-800 truncate block">{ocrReviewModal.nomFichier || (isPdf ? 'Document.pdf' : 'CIN-Maroc.jpg')}</span>
                      <span className="text-[10px] text-emerald-600 font-medium flex items-center gap-1 mt-0.5">
                        <CheckCircle2 className="w-3 h-3" />
                        {L(lang, 'Fichier attaché à la checklist du dossier', 'File attached to recruit checklist', 'مرفق بملف المجند')}
                      </span>
                    </div>
                  </div>
                )}

                <div className="p-3.5 bg-gradient-to-br from-indigo-50/80 to-blue-50/50 rounded-xl border border-indigo-200 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-bold text-xs text-indigo-950">
                      <Sparkles className="w-4 h-4 text-indigo-600" />
                      <span>{L(lang, 'Phase IA (Gemini) — Nettoyage & Validation', 'AI Phase (Gemini) — Cleansing & Validation', 'مرحلة الذكاء الاصطناعي')}</span>
                    </div>
                    <button type="button" onClick={handleReanalyzeWithAI} disabled={isAIPostProcessing} className="px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-300 font-semibold text-[11px] flex items-center gap-1 shadow-2xs cursor-pointer transition-colors disabled:opacity-50">
                      <RefreshCw className={`w-3 h-3 ${isAIPostProcessing ? 'animate-spin' : ''}`} />
                      <span>{isAIPostProcessing ? L(lang, 'Nettoyage...', 'Cleaning...', 'جاري...') : L(lang, 'Ré-analyser IA', 'Re-run AI', 'إعادة التحليل')}</span>
                    </button>
                  </div>

                  {ocrReviewModal.aiValidation?.estConformeAgeLegal !== undefined && (
                    <div className={`px-2.5 py-1.5 rounded-lg border flex items-center gap-2 text-xs font-semibold ${ocrReviewModal.aiValidation.estConformeAgeLegal ? 'bg-emerald-50 border-emerald-300 text-emerald-900' : 'bg-rose-50 border-rose-300 text-rose-900'}`}>
                      {ocrReviewModal.aiValidation.estConformeAgeLegal ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> : <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />}
                      <span>
                        {ocrReviewModal.aiValidation.estConformeAgeLegal
                          ? L(lang, 'Conformité légale : Opérateur majeur (âge ≥ 18 ans validé)', 'Legal compliance: Adult operator (age ≥ 18 verified)', 'مطابقة قانونية: ≥ 18 سنة')
                          : L(lang, 'Alerte RH : Opérateur mineur ou date incompatible (âge < 18 ans)', 'HR Alert: Underage operator or invalid date (age < 18)', 'تنبيه: السن أقل من 18 سنة')}
                      </span>
                    </div>
                  )}

                  {ocrReviewModal.aiValidation?.remarqueSynthese && (
                    <p className="text-[11px] text-slate-700 bg-white/80 p-2 rounded-lg border border-indigo-100 leading-relaxed">
                      <span className="font-semibold text-indigo-950">{L(lang, 'Synthèse : ', 'Summary: ', 'ملخص: ')}</span>
                      {ocrReviewModal.aiValidation.remarqueSynthese}
                    </p>
                  )}

                  {ocrReviewModal.aiValidation?.correctionsApportees && ocrReviewModal.aiValidation.correctionsApportees.length > 0 && (
                    <div className="pt-1 border-t border-indigo-100">
                      <span className="text-[10px] uppercase font-bold tracking-wider text-indigo-800 block mb-1">
                        {L(lang, `Corrections automatiques (${ocrReviewModal.aiValidation.correctionsApportees.length}) :`, `Automatic corrections (${ocrReviewModal.aiValidation.correctionsApportees.length}):`, `تصحيحات تلقائية (${ocrReviewModal.aiValidation.correctionsApportees.length}):`)}
                      </span>
                      <ul className="space-y-0.5 text-[11px] text-indigo-900">
                        {ocrReviewModal.aiValidation.correctionsApportees.map((corr, idx) => (
                          <li key={idx} className="flex items-center gap-1.5">
                            <span className="w-1 h-1 rounded-full bg-indigo-500 shrink-0" />
                            <span>{corr}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {!aDetecteTexte && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-xs flex items-start gap-2.5 leading-relaxed">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">{L(lang, 'Aucun texte lisible détecté sur le document.', 'No readable text detected on the document.', 'لم يتم اكتشاف نص مقروء.')}</p>
                      <p className="text-[11px] text-amber-800 mt-0.5">
                        {L(lang, 'Vous pouvez renseigner directement les champs ci-dessous.', 'You can edit the fields below directly.', 'يمكنك ملء الحقول أدناه مباشرة.')}
                      </p>
                    </div>
                  </div>
                )}

                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label className="text-slate-700 font-bold text-xs">{L(lang, 'N° CIN Marocain :', 'Moroccan National ID (CIN):', 'رقم البطاقة الوطنية:')}</label>
                      {ocrReviewModal.cinExtraite ? (
                        <span className="text-[10px] text-emerald-700 font-bold flex items-center gap-1"><Check className="w-3 h-3" /> {L(lang, 'Détecté', 'Detected', 'مكتشف')}</span>
                      ) : (
                        <span className="text-[10px] text-amber-700 font-bold">{L(lang, 'À renseigner', 'Required', 'مطلوب')}</span>
                      )}
                    </div>
                    <input type="text" value={ocrReviewModal.cinExtraite} onChange={(e) => setOcrReviewModal((prev) => (prev ? { ...prev, cinExtraite: e.target.value.toUpperCase() } : null))} placeholder="BK789012" className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono font-bold text-blue-700 text-sm bg-white uppercase focus:ring-2 focus:ring-blue-500 focus:outline-hidden" />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-slate-700 font-medium text-[11px] block mb-1">{L(lang, 'Nom de famille :', 'Last Name:', 'الاسم العائلي:')}</label>
                      <input type="text" value={ocrReviewModal.nomExtrait} onChange={(e) => setOcrReviewModal((prev) => (prev ? { ...prev, nomExtrait: e.target.value.toUpperCase() } : null))} className="w-full px-3 py-1.5 rounded-lg border border-slate-300 font-bold text-slate-800 text-xs bg-white uppercase focus:ring-2 focus:ring-blue-500 focus:outline-hidden" />
                    </div>
                    <div>
                      <label className="text-slate-700 font-medium text-[11px] block mb-1">{L(lang, 'Prénom :', 'First Name:', 'الاسم الشخصي:')}</label>
                      <input type="text" value={ocrReviewModal.prenomExtrait} onChange={(e) => setOcrReviewModal((prev) => (prev ? { ...prev, prenomExtrait: e.target.value } : null))} className="w-full px-3 py-1.5 rounded-lg border border-slate-300 font-bold text-slate-800 text-xs bg-white focus:ring-2 focus:ring-blue-500 focus:outline-hidden" />
                    </div>
                  </div>

                  <div>
                    <label className="text-slate-700 font-medium text-[11px] block mb-1">{t.birthDate} :</label>
                    <input type="date" value={ocrReviewModal.dateNaissanceExtraite || ''} onChange={(e) => setOcrReviewModal((prev) => (prev ? { ...prev, dateNaissanceExtraite: e.target.value } : null))} className="w-full px-3 py-1.5 rounded-lg border border-slate-300 font-bold text-slate-800 text-xs bg-white font-mono focus:ring-2 focus:ring-blue-500 focus:outline-hidden" />
                  </div>
                </div>

                {ocrReviewModal.rawText && ocrReviewModal.rawText.trim().length > 0 && (
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <button type="button" onClick={() => setShowRawOcrText((prev) => !prev)} className="w-full px-3 py-2 bg-slate-100 hover:bg-slate-200 flex items-center justify-between text-slate-700 font-medium text-[11px] cursor-pointer">
                      <span className="flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-slate-500" />
                        {L(lang, `Texte brut détecté par l'OCR (${ocrReviewModal.rawText.length} caractères)`, `Raw OCR text (${ocrReviewModal.rawText.length} chars)`, `النص الخام (${ocrReviewModal.rawText.length} حرفاً)`)}
                      </span>
                      {showRawOcrText ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                    {showRawOcrText && (
                      <div className="p-3 bg-slate-900 text-slate-100 font-mono text-[11px] whitespace-pre-wrap max-h-36 overflow-y-auto leading-relaxed">{ocrReviewModal.rawText}</div>
                    )}
                  </div>
                )}

                <div className="p-3 rounded-xl border border-blue-200 bg-blue-50 text-blue-950 text-[11px] leading-relaxed flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-blue-700 mt-0.5" />
                  <span>
                    <strong>{L(lang, 'Contrôle IATF 16949 :', 'IATF 16949 Control:', 'مراقبة IATF 16949:')}</strong>{' '}
                    {L(lang, 'Les informations confirmées ci-dessous seront reportées dans le dossier recrue.', 'Confirmed data below will populate the recruit file.', 'سيتم نقل البيانات المؤكدة إلى ملف المجند.')}
                  </span>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button type="button" onClick={() => setOcrReviewModal(null)} className="min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 font-bold cursor-pointer text-xs">
                    {t.cancel}
                  </button>
                  <button type="button" onClick={() => handleApplyOCR(ocrReviewModal)} className="min-h-[48px] px-6 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold flex items-center gap-2 shadow-xs cursor-pointer text-xs">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{L(lang, 'Confirmer & Préremplir le formulaire', 'Confirm & Populate Form', 'تأكيد وملء النموذج')}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modale Texte Brut OCR */}
      {isRawTextModalOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-900/70 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden text-slate-800 animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 border-b border-indigo-200 bg-indigo-50 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-indigo-700" />
                <h3 className="font-bold text-sm text-indigo-950">
                  {L(lang, 'Analyse IA du Texte Brut OCR & Peuplement Direct', 'AI Raw OCR Text Parsing & Direct Fill', 'تحليل النص الخام بالذكاء الاصطناعي')}
                </h3>
              </div>
              <button onClick={() => setIsRawTextModalOpen(false)} className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer" aria-label={t.close}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <p className="text-slate-600 leading-relaxed">
                {L(
                  lang,
                  "Collez ci-dessous le texte brut issu d'un scan ou d'un flux OCR. L'IA (Gemini) va extraire automatiquement le CIN, le Nom, le Prénom et la Date de naissance, et peupler directement les champs.",
                  'Paste raw OCR text below. Gemini AI will extract the National ID (CIN), Last Name, First Name, and Date of Birth to auto-fill the form.',
                  'الصق النص الخام أدناه ليقوم الذكاء الاصطناعي باستخراج البيانات وملء النموذج تلقائياً.'
                )}
              </p>

              <textarea
                value={rawTextToAnalyze}
                onChange={(e) => setRawTextToAnalyze(e.target.value)}
                placeholder={`ROYAUME DU MAROC\nCARTE NATIONALE D'IDENTITE\nNom : BENJELLOUN\nPrénom : Amine\nNé le : 22.08.1999\nN° BK789456\nIDMARBK789456<<<<<<<<<<<<<<<`}
                rows={7}
                className="w-full p-3 rounded-xl border border-slate-300 font-mono text-xs bg-slate-50 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-hidden leading-relaxed"
              />

              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setRawTextToAnalyze(`ROYAUME DU MAROC\nCARTE NATIONALE D'IDENTITE\nNom : CHRAIBI\nPrénom : Youssra\nNée le : 14.05.2001\nN° BK654021\nValable jusqu'au : 20.08.2031\nIDMARBK654021<<<<<<<<<<<<<<<\n0105140F3108204MAR<<<<<<<<<<<4\nCHRAIBI<<YOUSSRA<<<<<<<<<<<<<<`);
                  }}
                  className="text-[11px] text-indigo-600 hover:underline font-bold cursor-pointer"
                >
                  {L(lang, 'Insérer exemple de texte brut CNI', 'Insert sample ID raw text', 'إدراج مثال نص خام')}
                </button>

                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setIsRawTextModalOpen(false)} className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 font-bold cursor-pointer">
                    {t.cancel}
                  </button>
                  <button type="button" disabled={!rawTextToAnalyze.trim() || isAIPostProcessing} onClick={() => handleAnalyzeRawTextDirectly(rawTextToAnalyze)} className="min-h-[44px] px-5 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white font-bold flex items-center gap-1.5 shadow-xs cursor-pointer">
                    {isAIPostProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    <span>{isAIPostProcessing ? L(lang, 'Analyse...', 'Parsing...', 'جاري...') : L(lang, "Analyser & Peupler avec l'IA", 'Parse & Auto-fill with AI', 'تحليل وملء بالذكاء الاصطناعي')}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
