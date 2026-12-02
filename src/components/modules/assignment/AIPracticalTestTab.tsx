/**
 * LEONI QualiTrack - Phase 2A : Suivi structuré des Exercices Pratiques
 * (Enrubannage, Insertion de bornes & verrouillage, Tests électriques)
 *
 * - Utilise exclusivement l'échelle provisoire NON_EVALUE / 0 / 25 / 50 / 75 / 100 %.
 * - N'utilise aucune note globale sur 20 comme source de vérité.
 * - Distingue proposition calculée (INCOMPLETE / A_REVOIR / PRETE_POUR_VALIDATION) et décision humaine.
 * - La validation formateur ne vaut ni qualification production ni visa Qualité et ne modifie pas RecruitStatus.
 * - L'IA reste strictement facultative, sans score/observation simulés, et ne valide ni ne clôture jamais une tentative.
 * - Aucun binaire (image/PDF base64) n'est persisté dans localStorage (métadonnées uniquement).
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  Layers,
  PlusCircle,
  Sparkles,
  Upload,
  Wrench
} from 'lucide-react';
import {
  ALL_PRACTICAL_EXERCISE_FAMILIES,
  DEMO_VISA_NOTICE,
  EvaluationValue,
  GestureEvaluationReport,
  Language,
  PRACTICAL_EXERCISE_FAMILIES,
  PracticalExerciseAttempt,
  PracticalExerciseCriterionEvaluation,
  PracticalExerciseDefinition,
  PracticalExerciseEvidenceMetadata,
  PracticalExerciseFamily,
  Recruit,
  RoleValidationRecord,
  SystemParameter,
  UserProfile,
  Workstation,
  getLocalizedText,
  normalizeBlockingMinLevel
} from '../../../types';
import { TRANSLATIONS, L } from '../../../i18n/translations';
import { PracticalExerciseEngine } from '../../../engine/practicalExerciseEngine';
import { evaluatePracticalAttemptCoValidation } from '../../../engine/qualificationEligibilityEngine';
import { repositoryInstance } from '../../../repositories/storageRepository';
import { PracticalExerciseCriteriaGrid } from './practical/PracticalExerciseCriteriaGrid';
import { PracticalExerciseSummaryPanel } from './practical/PracticalExerciseSummaryPanel';
import { PracticalExerciseHistoryPanel } from './practical/PracticalExerciseHistoryPanel';

export interface PracticalTestInitialSelection {
  recruitId: string;
  family: PracticalExerciseFamily;
  workstationId?: string;
  exerciseId?: string;
  nonce: number;
}

interface AIPracticalTestTabProps {
  recruits: Recruit[];
  workstations: Workstation[];
  currentUser: UserProfile;
  parameters: SystemParameter[];
  lang: Language;
  onRefreshParent: () => Promise<void>;
  initialSelection?: PracticalTestInitialSelection | null;
}

// Illustrations SVG de démonstration (jamais stockées en base64 dans localStorage)
const DEMO_SVG_ILLUSTRATIONS: Record<
  PracticalExerciseFamily,
  { id: string; nomFichier: string; titreFr: string; titreEn: string; titreAr: string; svgMarkup: string }
> = {
  TAPING: {
    id: 'demo-illus-taping',
    nomFichier: 'illustration-demo-enrubannage.svg',
    titreFr: 'Schéma illustratif — Enrubannage branche',
    titreEn: 'Illustrative diagram — Branch taping',
    titreAr: 'رسم توضيحي — لف شريط فرع الحزمة',
    svgMarkup:
      'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="560" height="220" viewBox="0 0 560 220"><rect width="560" height="220" fill="%230f172a"/><text x="50%25" y="42%25" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="18" fill="%2334d399">ENRUBANNAGE — ILLUSTRATION DE DEMONSTRATION</text><text x="50%25" y="60%25" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-size="13" fill="%23cbd5e1">Ne constitue ni une instruction operatoire officielle ni une preuve d evaluation</text></svg>'
  },
  TERMINAL_INSERTION: {
    id: 'demo-illus-insertion',
    nomFichier: 'illustration-demo-insertion-bornes.svg',
    titreFr: 'Schéma illustratif — Insertion de bornes & verrouillage',
    titreEn: 'Illustrative diagram — Terminal insertion & locking',
    titreAr: 'رسم توضيحي — إدخال المرابط والتقفيل',
    svgMarkup:
      'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="560" height="220" viewBox="0 0 560 220"><rect width="560" height="220" fill="%231e293b"/><text x="50%25" y="42%25" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="18" fill="%2338bdf8">INSERTION DE BORNES — ILLUSTRATION DE DEMONSTRATION</text><text x="50%25" y="60%25" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-size="13" fill="%23cbd5e1">Ne constitue ni une instruction operatoire officielle ni une preuve d evaluation</text></svg>'
  },
  ELECTRICAL_TEST: {
    id: 'demo-illus-electrical',
    nomFichier: 'illustration-demo-tests-electriques.svg',
    titreFr: 'Schéma illustratif — Banc de test électrique',
    titreEn: 'Illustrative diagram — Electrical test bench',
    titreAr: 'رسم توضيحي — منصة الاختبار الكهربائي',
    svgMarkup:
      'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="560" height="220" viewBox="0 0 560 220"><rect width="560" height="220" fill="%23172554"/><text x="50%25" y="42%25" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="18" fill="%23fbbf24">TESTS ELECTRIQUES — ILLUSTRATION DE DEMONSTRATION</text><text x="50%25" y="60%25" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-size="13" fill="%23cbd5e1">Ne remplace pas un document LEONI valide — ne constitue pas une preuve d evaluation</text></svg>'
  }
};

export const AIPracticalTestTab: React.FC<AIPracticalTestTabProps> = ({
  recruits,
  workstations,
  currentUser,
  parameters,
  lang,
  onRefreshParent,
  initialSelection
}) => {
  const t = TRANSLATIONS[lang];

  const isAIActive = Boolean(
    parameters.find((p) => p.cle === 'ACTIVE_TEST_PRATIQUE_IA')?.valeur ?? true
  );
  const criticalMinOverride = normalizeBlockingMinLevel(
    parameters.find((p) => p.cle === 'SEUIL_MIN_CRITERE_CRITIQUE_EX_PRATIQUE')?.valeur
  );

  const [selectedRecruitId, setSelectedRecruitId] = useState<string>(recruits[0]?.id || '');
  const [selectedFamily, setSelectedFamily] = useState<PracticalExerciseFamily>('TAPING');
  const [definitions, setDefinitions] = useState<PracticalExerciseDefinition[]>([]);
  const [selectedExerciseId, setSelectedExerciseId] = useState<string>('');
  const [selectedWorkstationId, setSelectedWorkstationId] = useState<string>('');

  // Tentatives de la recrue sélectionnée, co-validations Qualité & historique hérité en lecture seule
  const [recruitAttempts, setRecruitAttempts] = useState<PracticalExerciseAttempt[]>([]);
  const [recruitRoleValidations, setRecruitRoleValidations] = useState<RoleValidationRecord[]>([]);
  const [legacyReports, setLegacyReports] = useState<GestureEvaluationReport[]>([]);
  const [latestValidByExercise, setLatestValidByExercise] = useState<Record<string, string>>({});

  // État co-validation Qualité sur tentative clôturée
  const [qualityComment, setQualityComment] = useState<string>('');
  const [isSavingQualityCoVal, setIsSavingQualityCoVal] = useState<boolean>(false);

  // État d'édition courant
  const [activeAttempt, setActiveAttempt] = useState<PracticalExerciseAttempt | null>(null);
  const [evaluations, setEvaluations] = useState<PracticalExerciseCriterionEvaluation[]>([]);
  const [globalObservation, setGlobalObservation] = useState<string>('');
  const [decisionComment, setDecisionComment] = useState<string>('');
  const [evidenceMetadata, setEvidenceMetadata] = useState<PracticalExerciseEvidenceMetadata[]>([]);

  // Assistant IA facultatif (jamais obligatoire, jamais de score simulé)
  const [showOptionalAI, setShowOptionalAI] = useState<boolean>(false);
  const [ephemeralPreviewUrl, setEphemeralPreviewUrl] = useState<string | null>(null);
  const [isAnalyzingAI, setIsAnalyzingAI] = useState<boolean>(false);
  const [aiUnavailableNotice, setAiUnavailableNotice] = useState<string | null>(null);
  const [aiSummaryText, setAiSummaryText] = useState<string | null>(null);

  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Nettoyage de l'URL d'aperçu éphémère (jamais persistée en localStorage)
  useEffect(() => {
    return () => {
      if (ephemeralPreviewUrl) {
        URL.revokeObjectURL(ephemeralPreviewUrl);
      }
    };
  }, [ephemeralPreviewUrl]);

  // Synchronisation initiale de la recrue sélectionnée si la liste arrive après coup
  useEffect(() => {
    if (!selectedRecruitId && recruits.length > 0) {
      setSelectedRecruitId(recruits[0].id);
    }
  }, [recruits, selectedRecruitId]);

  // Raccourci de navigation depuis la recommandation de poste (ne valide ni ne crée jamais de tentative)
  useEffect(() => {
    if (!initialSelection) return;
    setSelectedRecruitId(initialSelection.recruitId);
    setSelectedFamily(initialSelection.family);
    if (initialSelection.workstationId !== undefined) {
      setSelectedWorkstationId(initialSelection.workstationId);
    }
    if (initialSelection.exerciseId) {
      setSelectedExerciseId(initialSelection.exerciseId);
    }
    setActiveAttempt(null);
    setBannerMessage(
      L(
        lang,
        'Navigation depuis la recommandation de poste : lancez ou complétez une évaluation réelle ci-dessous (aucune validation automatique).',
        'Navigated from workstation recommendation: start or complete a real assessment below (no automatic validation).',
        'تم الانتقال من توصية المنصب: ابدأ أو أكمل تقييمًا فعليًا أدناه (بدون أي مصادقة تلقائية).'
      )
    );
  }, [initialSelection?.nonce]);

  // Chargement des définitions de grilles (administrables via repository)
  const loadDefinitions = async () => {
    const defs = await repositoryInstance.getPracticalExerciseDefinitions({
      includeDrafts: true,
      includeArchived: false
    });
    setDefinitions(defs);
    return defs;
  };

  useEffect(() => {
    loadDefinitions();
  }, []);

  const familyDefinitions = useMemo(
    () => definitions.filter((d) => d.famille === selectedFamily),
    [definitions, selectedFamily]
  );

  useEffect(() => {
    if (familyDefinitions.length > 0) {
      const stillExists = familyDefinitions.some((d) => d.id === selectedExerciseId);
      if (!stillExists) {
        setSelectedExerciseId(familyDefinitions[0].id);
      }
    } else {
      setSelectedExerciseId('');
    }
  }, [familyDefinitions, selectedExerciseId]);

  // Chargement des tentatives, co-validations Qualité et rapports hérités de la recrue sélectionnée
  const loadRecruitHistory = async (recruitId: string, defsList?: PracticalExerciseDefinition[]) => {
    if (!recruitId) return;
    const [attempts, legacy, roleVals] = await Promise.all([
      repositoryInstance.getPracticalExerciseAttempts({ recrueId: recruitId }),
      repositoryInstance.getGestureEvaluations(recruitId),
      repositoryInstance.getRoleValidations({ recrueId: recruitId, objetType: 'PRACTICAL_ATTEMPT' })
    ]);
    setRecruitAttempts(attempts);
    setLegacyReports(legacy);
    setRecruitRoleValidations(roleVals);

    const activeDefs = defsList || definitions;
    const latestMap: Record<string, string> = {};
    for (const def of activeDefs) {
      const latest = await repositoryInstance.getLatestValidPracticalAttempt(recruitId, {
        exerciseId: def.id
      });
      if (latest) latestMap[def.id] = latest.id;
    }
    setLatestValidByExercise(latestMap);
  };

  useEffect(() => {
    if (selectedRecruitId) {
      setActiveAttempt(null);
      setBannerMessage(null);
      setErrorMessage(null);
      setAiUnavailableNotice(null);
      setAiSummaryText(null);
      loadRecruitHistory(selectedRecruitId);
    }
  }, [selectedRecruitId, definitions]);

  const currentDefinition: PracticalExerciseDefinition | null = useMemo(() => {
    if (activeAttempt) {
      return activeAttempt.definitionSnapshot;
    }
    return familyDefinitions.find((d) => d.id === selectedExerciseId) || familyDefinitions[0] || null;
  }, [activeAttempt, familyDefinitions, selectedExerciseId]);

  // Initialisation de la grille vierge lorsqu'on change d'exercice sans tentative active
  useEffect(() => {
    if (!activeAttempt && currentDefinition) {
      setEvaluations(PracticalExerciseEngine.createInitialEvaluations(currentDefinition));
      setGlobalObservation('');
      setDecisionComment('');
      setEvidenceMetadata([]);
    }
  }, [activeAttempt, currentDefinition]);

  const currentRecruit = recruits.find((r) => r.id === selectedRecruitId) || null;
  const readOnly = Boolean(activeAttempt && activeAttempt.statut !== 'BROUILLON');

  const liveSummary = useMemo(() => {
    if (!currentDefinition) return null;
    return PracticalExerciseEngine.evaluateAttempt(currentDefinition, evaluations, {
      niveauMinCritereCritiqueOverride: criticalMinOverride
    });
  }, [currentDefinition, evaluations, criticalMinOverride]);

  const handleSelectFamily = (fam: PracticalExerciseFamily) => {
    setSelectedFamily(fam);
    setActiveAttempt(null);
    setErrorMessage(null);
    setBannerMessage(null);
    setAiUnavailableNotice(null);
    setAiSummaryText(null);
  };

  const handleStartFreshDraft = () => {
    setActiveAttempt(null);
    setErrorMessage(null);
    setBannerMessage(null);
    setAiUnavailableNotice(null);
    setAiSummaryText(null);
    if (currentDefinition) {
      setEvaluations(PracticalExerciseEngine.createInitialEvaluations(currentDefinition));
      setGlobalObservation('');
      setDecisionComment('');
      setEvidenceMetadata([]);
    }
  };

  const handleSelectAttemptFromHistory = (attempt: PracticalExerciseAttempt) => {
    setSelectedFamily(attempt.famille);
    setSelectedExerciseId(attempt.exerciseId);
    setSelectedWorkstationId(attempt.workstationId || '');
    setActiveAttempt(attempt);
    setEvaluations(attempt.evaluations.map((e) => ({ ...e })));
    setGlobalObservation(attempt.observationGlobaleFormateur || '');
    setDecisionComment(attempt.decisionHumaine.commentaire || '');
    setEvidenceMetadata(attempt.preuvesMetadata ? [...attempt.preuvesMetadata] : []);
    setErrorMessage(null);
    setBannerMessage(null);
  };

  const handleChangeLevel = (criterionId: string, level: EvaluationValue) => {
    if (readOnly) return;
    setEvaluations((prev) =>
      prev.map((e) => (e.criterionId === criterionId ? { ...e, niveauEvaluation: level } : e))
    );
  };

  const handleChangeObservation = (criterionId: string, observation: string) => {
    if (readOnly) return;
    setEvaluations((prev) =>
      prev.map((e) =>
        e.criterionId === criterionId ? { ...e, observationFormateur: observation } : e
      )
    );
  };

  const ensureDraftPersisted = async (): Promise<PracticalExerciseAttempt> => {
    if (!currentRecruit || !currentDefinition) {
      throw new Error(
        L(
          lang,
          'Sélectionnez une recrue et une grille d’exercice pratique.',
          'Select a trainee and a practical exercise rubric.',
          'يرجى تحديد متدرب وشبكة تمرين تطبيقي.'
        )
      );
    }

    let draft = activeAttempt;
    if (!draft) {
      draft = await repositoryInstance.createPracticalExerciseDraft(
        {
          recrueId: currentRecruit.id,
          exerciseId: currentDefinition.id,
          versionGrille: currentDefinition.versionGrille,
          workstationId: selectedWorkstationId || undefined,
          observationGlobaleFormateur: globalObservation,
          preuvesMetadata: evidenceMetadata
        },
        currentUser
      );
    }

    const saved = await repositoryInstance.savePracticalExerciseCriteria(
      draft.id,
      {
        evaluations,
        observationGlobaleFormateur: globalObservation,
        preuvesMetadata: evidenceMetadata,
        workstationId: selectedWorkstationId || undefined
      },
      currentUser
    );
    return saved;
  };

  const handleSaveDraft = async () => {
    try {
      setIsSaving(true);
      setErrorMessage(null);
      const saved = await ensureDraftPersisted();
      setActiveAttempt(saved);
      await loadRecruitHistory(saved.recrueId);
      setBannerMessage(
        L(
          lang,
          `Brouillon enregistré (${saved.definitionSnapshot.code} — v${saved.versionTentative}). Un brouillon n’est pas considéré comme une tentative valide.`,
          `Draft saved (${saved.definitionSnapshot.code} — v${saved.versionTentative}). A draft is not counted as a valid attempt.`,
          `تم حفظ المسودة (${saved.definitionSnapshot.code} — v${saved.versionTentative}). لا تُعد المسودة محاولة صالحة.`
        )
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSaving(false);
    }
  };

  const handleCompleteDecision = async (decision: 'VALIDE_FORMATEUR' | 'REPRISE_DEMANDEE') => {
    try {
      setIsSaving(true);
      setErrorMessage(null);
      const savedDraft = await ensureDraftPersisted();
      const completed = await repositoryInstance.completePracticalExerciseAttempt(
        savedDraft.id,
        {
          decision,
          commentaire: decisionComment
        },
        currentUser
      );
      setActiveAttempt(completed);
      await loadRecruitHistory(completed.recrueId);
      await onRefreshParent();
      setBannerMessage(
        decision === 'VALIDE_FORMATEUR'
          ? L(
              lang,
              `Tentative clôturée et validée par le formateur (${completed.definitionSnapshot.code} v${completed.versionTentative}). Cette validation ne constitue pas une qualification production et ne modifie pas le statut recrue.`,
              `Attempt closed and trainer-validated (${completed.definitionSnapshot.code} v${completed.versionTentative}). This validation is not a production qualification and does not modify RecruitStatus.`,
              `تم إغلاق المحاولة والمصادقة عليها من المؤطر (${completed.definitionSnapshot.code} v${completed.versionTentative}). لا تُعد تأهيلاً للإنتاج ولا تغير وضعية المستفيد.`
            )
          : L(
              lang,
              `Tentative clôturée avec demande de reprise (${completed.definitionSnapshot.code} v${completed.versionTentative}).`,
              `Attempt closed with rework requested (${completed.definitionSnapshot.code} v${completed.versionTentative}).`,
              `تم إغلاق المحاولة بطلب إعادة التمرين (${completed.definitionSnapshot.code} v${completed.versionTentative}).`
            )
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateNewVersion = async (previousAttemptId: string, motif: string) => {
    const newDraft = await repositoryInstance.createNewPracticalExerciseAttemptVersion(
      previousAttemptId,
      motif,
      currentUser
    );
    await loadRecruitHistory(newDraft.recrueId);
    handleSelectAttemptFromHistory(newDraft);
    setBannerMessage(
      L(
        lang,
        `Nouvelle version v${newDraft.versionTentative} ouverte en brouillon. La tentative précédente (${previousAttemptId}) reste conservée et intacte dans l’historique.`,
        `New version v${newDraft.versionTentative} opened as draft. Previous attempt (${previousAttemptId}) remains preserved and unaltered in history.`,
        `تم فتح نسخة جديدة v${newDraft.versionTentative} كمسودة. تبقى المحاولة السابقة (${previousAttemptId}) محفوظة دون تغيير في السجل.`
      )
    );
  };

  const handleCancelAttempt = async (attemptId: string, motif: string) => {
    const cancelled = await repositoryInstance.cancelPracticalExerciseAttempt(
      attemptId,
      motif,
      currentUser
    );
    await loadRecruitHistory(cancelled.recrueId);
    if (activeAttempt?.id === cancelled.id) {
      setActiveAttempt(cancelled);
    }
    setBannerMessage(
      L(
        lang,
        `Tentative ${cancelled.id} marquée ANNULEE avec motif consigné. Elle reste visible en historique et n’est plus considérée comme valide.`,
        `Attempt ${cancelled.id} marked CANCELLED with recorded reason. It stays visible in history and is excluded from valid attempts.`,
        `تم وضع حالة ملغاة للمحاولة ${cancelled.id} مع حفظ السبب. تبقى ظاهرة في السجل ومستبعدة من المحاولات الصالحة.`
      )
    );
  };

  const handleQualityCoValidation = async (decision: 'ACCORDE' | 'REFUSE') => {
    if (!activeAttempt) return;
    if (decision === 'REFUSE' && !qualityComment.trim()) {
      setErrorMessage(
        L(
          lang,
          'Un motif explicite est obligatoire pour un refus de co-validation Qualité.',
          'An explicit reason is mandatory for refusing Quality co-validation.'
        )
      );
      return;
    }
    try {
      setIsSavingQualityCoVal(true);
      setErrorMessage(null);
      const { attempt } = await repositoryInstance.recordPracticalAttemptQualityCoValidation(
        activeAttempt.id,
        {
          decision,
          commentaire: qualityComment.trim()
        },
        currentUser
      );
      setActiveAttempt(attempt);
      setQualityComment('');
      await loadRecruitHistory(attempt.recrueId);
      await onRefreshParent();
      setBannerMessage(
        decision === 'ACCORDE'
          ? L(
              lang,
              `Co-validation Qualité enregistrée sur ${attempt.id} v${attempt.versionTentative} (${DEMO_VISA_NOTICE.fr}). Ne vaut pas qualification production finale.`,
              `Quality co-validation recorded on ${attempt.id} v${attempt.versionTentative} (${DEMO_VISA_NOTICE.en}). Does not grant final production qualification.`
            )
          : L(
              lang,
              `Refus motivé de co-validation Qualité consigné sur ${attempt.id} v${attempt.versionTentative}.`,
              `Motivated Quality co-validation refusal recorded on ${attempt.id} v${attempt.versionTentative}.`
            )
      );
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSavingQualityCoVal(false);
    }
  };

  const handleRevokeQualityCoValidation = async (validationId: string) => {
    if (!activeAttempt) return;
    if (!qualityComment.trim()) {
      setErrorMessage(
        L(
          lang,
          'Veuillez saisir un motif de révocation dans le champ commentaire Qualité.',
          'Please enter a revocation reason in the Quality comment field.'
        )
      );
      return;
    }
    try {
      setIsSavingQualityCoVal(true);
      setErrorMessage(null);
      await repositoryInstance.revokeRoleValidation(
        validationId,
        qualityComment.trim(),
        currentUser
      );
      setQualityComment('');
      await loadRecruitHistory(activeAttempt.recrueId);
      await onRefreshParent();
      setBannerMessage(
        L(
          lang,
          'Co-validation Qualité révoquée (historique conservé). Une nouvelle co-validation Qualité est requise.',
          'Quality co-validation revoked (history preserved). A new Quality co-validation is required.'
        )
      );
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSavingQualityCoVal(false);
    }
  };

  // Téléversement local : aperçu éphémère en mémoire navigateur, UNIQUEMENT métadonnées dans localStorage
  const handleFileMetadataAttach = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (ephemeralPreviewUrl) {
      URL.revokeObjectURL(ephemeralPreviewUrl);
    }
    if (file.type.startsWith('image/')) {
      setEphemeralPreviewUrl(URL.createObjectURL(file));
    } else {
      setEphemeralPreviewUrl(null);
    }

    const meta: PracticalExerciseEvidenceMetadata = {
      id: `meta-${Date.now()}`,
      type: 'REFERENCE_MEDIA_LOCAL',
      nomFichier: file.name,
      typeMime: file.type || 'application/octet-stream',
      tailleOctets: file.size,
      horodatage: new Date().toISOString(),
      estIllustrationDemo: false,
      description: L(
        lang,
        'Métadonnées de référence uniquement (fichier binaire non stocké dans localStorage)',
        'Reference metadata only (binary file not stored in localStorage)',
        'بيانات وصفية مرجعية فقط (الملف غير مخزن في المتصفح)'
      )
    };
    setEvidenceMetadata((prev) => [meta, ...prev.slice(0, 4)]);
  };

  // Assistant IA facultatif : aucune note/observation simulée si indisponible, ne clôture ni ne valide jamais
  const handleOptionalAIAnalysis = async () => {
    if (!currentDefinition || !currentRecruit) return;
    try {
      setIsAnalyzingAI(true);
      setAiUnavailableNotice(null);
      setAiSummaryText(null);

      const demoIllustration = DEMO_SVG_ILLUSTRATIONS[currentDefinition.famille];
      const response = await fetch('/api/gemini/analyze-gesture', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          photoBase64: demoIllustration.svgMarkup,
          mimeType: 'image/svg+xml',
          workstationTitle: getLocalizedText(currentDefinition.titre, 'fr'),
          workstationCode: currentDefinition.code,
          criteria: currentDefinition.criteres.map((c) => ({
            id: c.id,
            code: c.code,
            libelleFr: c.libelle.fr,
            descriptionAttenduFr: c.consigneObservable.fr,
            estCritique: c.critique
          })),
          recruitName: `${currentRecruit.nom} ${currentRecruit.prenom}`,
          context: `Exercice pratique ${currentDefinition.famille} (grille de démonstration ${currentDefinition.versionGrille})`
        })
      });

      const contentType = response.headers.get('content-type') || '';
      const data = contentType.includes('application/json') ? await response.json() : null;

      if (!response.ok || !data || data.success === false || data.available === false) {
        setAiUnavailableNotice(
          L(
            lang,
            'Analyse IA indisponible : aucune note ni observation estimée n’a été générée. Poursuivez l’évaluation manuelle sur la grille.',
            'AI analysis unavailable: no estimated score or observation was generated. Continue manual evaluation on the rubric.',
            'التحليل بالذكاء الاصطناعي غير متاح: لم يتم إنشاء أي نقطة أو ملاحظة تقديرية. واصل التقييم اليدوي على الشبكة.'
          )
        );
        return;
      }

      if (typeof data.syntheseObservation === 'string' && data.syntheseObservation.trim()) {
        setAiSummaryText(data.syntheseObservation);
      }

      // Les suggestions IA renseignent uniquement suggestionIA.observation (ne modifient jamais niveauEvaluation ni le statut)
      if (Array.isArray(data.criteres) && data.criteres.length > 0 && !readOnly) {
        const nowIso = new Date().toISOString();
        setEvaluations((prev) =>
          prev.map((ev) => {
            const match = data.criteres.find(
              (ac: { id?: string; code?: string; observationIA?: string }) =>
                ac.id === ev.criterionId || ac.code === ev.criterionCode
            );
            if (match && typeof match.observationIA === 'string' && match.observationIA.trim()) {
              return {
                ...ev,
                suggestionIA: {
                  observation: match.observationIA,
                  horodatage: nowIso,
                  modele: typeof data.modeleUtilise === 'string' ? data.modeleUtilise : 'gemini',
                  estSuggestionUniquement: true
                }
              };
            }
            return ev;
          })
        );
      }
    } catch {
      setAiUnavailableNotice(
        L(
          lang,
          'Analyse IA indisponible : aucune note ni observation estimée n’a été générée. Poursuivez l’évaluation manuelle sur la grille.',
          'AI analysis unavailable: no estimated score or observation was generated. Continue manual evaluation on the rubric.',
          'التحليل بالذكاء الاصطناعي غير متاح: لم يتم إنشاء أي نقطة أو ملاحظة تقديرية. واصل التقييم اليدوي على الشبكة.'
        )
      );
    } finally {
      setIsAnalyzingAI(false);
    }
  };

  const activeIllustration = DEMO_SVG_ILLUSTRATIONS[selectedFamily];

  return (
    <div className="space-y-6">
      {/* En-tête du suivi structuré des exercices pratiques */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Layers className="w-5 h-5 text-indigo-600" />
              <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                {L(
                  lang,
                  'Exercices Pratiques Structurés (3 Familles)',
                  'Structured Practical Exercises (3 Families)',
                  'التمارين التطبيقية المنظمة (3 عائلات)'
                )}
              </h2>
              <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                {L(lang, 'Grilles provisoires BROUILLON', 'Provisional DRAFT rubrics', 'شبكات مؤقتة (مسودة)')}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              {L(
                lang,
                'Évaluation observable graduée (NON_EVALUE / 0 / 25 / 50 / 75 / 100 %) pour Enrubannage, Insertion de bornes et Tests électriques. Aucune qualification production automatique.',
                'Graded observable evaluation (NOT EVALUATED / 0 / 25 / 50 / 75 / 100%) for Taping, Terminal Insertion, and Electrical Testing. No automatic production qualification.',
                'تقييم ميداني متدرج (غير مقيّم / 0 / 25 / 50 / 75 / 100%) للف الأشرطة وإدخال المرابط والاختبارات الكهربائية. دون أي تأهيل تلقائي للإنتاج.'
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={handleStartFreshDraft}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 font-bold text-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>{L(lang, 'Nouvelle tentative vierge', 'New blank attempt', 'محاولة جديدة فارغة')}</span>
          </button>
        </div>

        {bannerMessage && (
          <div className="bg-emerald-50 border border-emerald-200 p-3.5 rounded-xl text-xs text-emerald-950 flex items-center justify-between gap-2">
            <span className="font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{bannerMessage}</span>
            </span>
            <button
              type="button"
              onClick={() => setBannerMessage(null)}
              className="font-bold text-emerald-700 hover:text-emerald-900 min-h-[40px] px-2 cursor-pointer"
            >
              {t.close}
            </button>
          </div>
        )}
      </div>

      {/* Sélecteur de recrue, famille d'exercice, grille & poste optionnel */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">
              {L(lang, '1. Recrue à évaluer', '1. Trainee to evaluate', '1. المتدرب المراد تقييمه')}
            </label>
            <select
              value={selectedRecruitId}
              onChange={(e) => setSelectedRecruitId(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-xs sm:text-sm font-semibold bg-white text-slate-800"
            >
              {recruits.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.nom} {r.prenom} ({r.matricule || r.id}) — {r.statut}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">
              {L(
                lang,
                'Poste associé (optionnel, contexte d’observation)',
                'Associated workstation (optional observation context)',
                'مركز العمل المرتبط (اختياري لسياق الملاحظة)'
              )}
            </label>
            <select
              disabled={readOnly}
              value={selectedWorkstationId}
              onChange={(e) => setSelectedWorkstationId(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-xs sm:text-sm font-semibold bg-white text-slate-800 disabled:bg-slate-100"
            >
              <option value="">
                {L(lang, '— Atelier école / Sans poste spécifique —', '— School workshop / No specific station —', '— ورشة المدرسة / دون مركز محدد —')}
              </option>
              {workstations.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.code} — {lang === 'ar' ? w.intituleAr : w.intituleFr}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 2. Choix de la famille d'exercice (3 boutons tactiles) */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700 block">
            {L(lang, '2. Famille d’exercice pratique', '2. Practical exercise family', '2. عائلة التمرين التطبيقي')}
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {ALL_PRACTICAL_EXERCISE_FAMILIES.map((fam) => {
              const meta = PRACTICAL_EXERCISE_FAMILIES[fam];
              const isSelected = selectedFamily === fam;
              return (
                <button
                  key={fam}
                  type="button"
                  onClick={() => handleSelectFamily(fam)}
                  className={`min-h-[56px] p-3 rounded-xl border text-start transition-all cursor-pointer ${
                    isSelected
                      ? 'border-indigo-600 bg-indigo-50 ring-2 ring-indigo-200 text-indigo-950'
                      : 'border-slate-200 bg-white hover:border-slate-300 text-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs sm:text-sm flex items-center gap-1.5">
                      <Wrench className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      <span>{getLocalizedText(meta.label, lang)}</span>
                    </span>
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                      {fam}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                    {getLocalizedText(meta.description, lang)}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Choix de l'exercice / version dans la famille */}
        {familyDefinitions.length > 0 && (
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">
              {L(lang, '3. Grille d’exercice & version', '3. Exercise rubric & version', '3. شبكة التمرين والنسخة')}
            </label>
            <select
              disabled={Boolean(activeAttempt)}
              value={currentDefinition?.id || selectedExerciseId}
              onChange={(e) => setSelectedExerciseId(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-xs sm:text-sm font-semibold bg-white text-slate-800 disabled:bg-slate-100"
            >
              {familyDefinitions.map((def) => (
                <option key={`${def.id}@${def.versionGrille}`} value={def.id}>
                  {def.code} (v{def.versionGrille} — {def.statut}) — {getLocalizedText(def.titre, lang)}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Bloc facultatif : Métadonnées de preuve, illustration SVG de démonstration & aide IA optionnelle */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <button
          type="button"
          onClick={() => setShowOptionalAI((prev) => !prev)}
          className="w-full min-h-[48px] px-5 py-3.5 flex items-center justify-between text-xs sm:text-sm font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-indigo-600" />
            <span>
              {L(
                lang,
                'Aide facultative (Métadonnées média, Illustration démo & Observation IA)',
                'Optional helper (Media metadata, Demo illustration & AI observation)',
                'مساعدة اختيارية (بيانات الوسائط، رسم توضيحي وملاحظة الذكاء الاصطناعي)'
              )}
            </span>
          </span>
          {showOptionalAI ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showOptionalAI && (
          <div className="border-t border-slate-200 p-4 sm:p-5 space-y-4">
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-950 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                {L(
                  lang,
                  'Illustration de démonstration – ne constitue pas une preuve d’évaluation. Aucun fichier image ou PDF en base64 n’est enregistré dans localStorage : seules les métadonnées (nom, type, taille, horodatage) sont conservées.',
                  'Demonstration illustration – does not constitute evaluation evidence. No base64 image or PDF binary is stored in localStorage: only metadata (filename, MIME type, size, timestamp) is persisted.',
                  'رسم توضيحي للعرض فقط – لا يُعد دليلاً على التقييم. لا يتم تخزين أي صورة أو ملف PDF في المتصفح: تُحفظ البيانات الوصفية فقط.'
                )}
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
              <div className="bg-slate-900 rounded-xl p-3 flex flex-col items-center justify-center gap-2 min-h-[170px]">
                <img
                  src={ephemeralPreviewUrl || activeIllustration.svgMarkup}
                  alt={L(lang, activeIllustration.titreFr, activeIllustration.titreEn, activeIllustration.titreAr)}
                  className="max-h-48 rounded-lg object-contain"
                />
                <span className="text-[11px] font-semibold text-amber-300 text-center">
                  {ephemeralPreviewUrl
                    ? L(
                        lang,
                        'Aperçu local éphémère (non stocké dans localStorage)',
                        'Ephemeral local preview (not stored in localStorage)',
                        'معاينة محلية مؤقتة (غير مخزنة في المتصفح)'
                      )
                    : L(
                        lang,
                        'Illustration de démonstration – ne constitue pas une preuve d’évaluation',
                        'Demonstration illustration – does not constitute evaluation evidence',
                        'رسم توضيحي للعرض فقط – لا يُعد دليلاً على التقييم'
                      )}
                </span>
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center gap-2 cursor-pointer">
                    <Upload className="w-4 h-4 text-slate-500" />
                    <span>
                      {L(
                        lang,
                        'Référencer média (métadonnées uniquement)',
                        'Attach media reference (metadata only)',
                        'إرفاق مرجع وسائط (بيانات وصفية فقط)'
                      )}
                    </span>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      disabled={readOnly}
                      onChange={handleFileMetadataAttach}
                      className="hidden"
                    />
                  </label>

                  <button
                    type="button"
                    disabled={isAnalyzingAI || !isAIActive || readOnly}
                    onClick={handleOptionalAIAnalysis}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-2 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>
                      {isAnalyzingAI
                        ? L(lang, 'Consultation IA...', 'Querying AI...', 'جاري الاستشارة...')
                        : L(lang, 'Observation IA facultative', 'Optional AI observation', 'ملاحظة ذكاء اصطناعي اختيارية')}
                    </span>
                  </button>
                </div>

                <p className="text-[11px] text-slate-500 flex items-start gap-1.5">
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-indigo-600" />
                  <span>
                    {L(
                      lang,
                      'Une suggestion IA ne modifie aucun niveau de critère et ne peut jamais clôturer ni valider une tentative.',
                      'An AI suggestion never changes any criterion level and can never close or validate an attempt.',
                      'لا يغير اقتراح الذكاء الاصطناعي أي مستوى معيار ولا يمكنه أبداً إغلاق أو مصادقة أي محاولة.'
                    )}
                  </span>
                </p>

                {evidenceMetadata.length > 0 && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-1">
                    <div className="text-[10px] font-bold uppercase text-slate-500">
                      {L(lang, 'Métadonnées de preuves rattachées', 'Attached evidence metadata', 'البيانات الوصفية المرفقة')}
                    </div>
                    {evidenceMetadata.map((m) => (
                      <div key={m.id} className="text-[11px] text-slate-700 flex items-center justify-between gap-2">
                        <span className="font-mono truncate">{m.nomFichier}</span>
                        <span className="text-slate-500 shrink-0">
                          {m.tailleOctets !== undefined ? `${Math.round(m.tailleOctets / 1024)} Ko` : m.type}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {aiUnavailableNotice && (
                  <div role="alert" className="bg-amber-50 border border-amber-300 rounded-xl p-3 text-xs text-amber-950">
                    <div className="font-bold">
                      {L(lang, 'Analyse IA indisponible', 'AI Analysis Unavailable', 'التحليل بالذكاء الاصطناعي غير متاح')}
                    </div>
                    <p className="mt-0.5">{aiUnavailableNotice}</p>
                  </div>
                )}

                {aiSummaryText && (
                  <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-3 text-xs text-indigo-950">
                    <div className="font-bold text-[11px] uppercase text-indigo-700">
                      {L(lang, 'Observation IA (à vérifier)', 'AI Observation (unverified)', 'ملاحظة الذكاء الاصطناعي (للمراجعة)')}
                    </div>
                    <p className="mt-1 whitespace-pre-wrap break-words">{aiSummaryText}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Grille des critères observables */}
      {currentDefinition && (
        <PracticalExerciseCriteriaGrid
          definition={currentDefinition}
          evaluations={evaluations}
          criticalMinOverride={criticalMinOverride}
          readOnly={readOnly}
          lang={lang}
          onChangeLevel={handleChangeLevel}
          onChangeObservation={handleChangeObservation}
        />
      )}

      {/* Synthèse & Décision humaine du formateur */}
      {currentDefinition && liveSummary && (
        <PracticalExerciseSummaryPanel
          summary={liveSummary}
          attemptStatus={activeAttempt?.statut || 'BROUILLON'}
          globalObservation={globalObservation}
          decisionComment={decisionComment}
          readOnly={readOnly}
          isSaving={isSaving}
          errorMessage={errorMessage}
          lang={lang}
          onChangeGlobalObservation={setGlobalObservation}
          onChangeDecisionComment={setDecisionComment}
          onSaveDraft={handleSaveDraft}
          onValidateTrainer={() => handleCompleteDecision('VALIDE_FORMATEUR')}
          onRequestRework={() => handleCompleteDecision('REPRISE_DEMANDEE')}
        />
      )}

      {/* Phase 3A : Co-validation Qualité sur tentative clôturée et validée formateur */}
      {activeAttempt &&
        activeAttempt.statut === 'COMPLETE' &&
        activeAttempt.decisionHumaine.decision === 'VALIDE_FORMATEUR' && (() => {
          const coValEval = evaluatePracticalAttemptCoValidation(
            activeAttempt,
            true,
            recruitRoleValidations
          );
          const canActAsQuality =
            currentUser.role === 'QUALITE' || currentUser.role === 'ADMIN';
          return (
            <div className="bg-white p-5 rounded-2xl border border-indigo-200 shadow-2xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {L(
                      lang,
                      `Co-validation Qualité — Tentative ${activeAttempt.id} (v${activeAttempt.versionTentative})`,
                      `Quality Co-validation — Attempt ${activeAttempt.id} (v${activeAttempt.versionTentative})`,
                      `المصادقة المشتركة للجودة — المحاولة ${activeAttempt.id}`
                    )}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {DEMO_VISA_NOTICE[lang]} •{' '}
                    {L(
                      lang,
                      'Grille en BROUILLON (simulation) — requise sur les postes exigeant une co-validation Qualité.',
                      'DRAFT rubric (simulation) — required on workstations enforcing Quality co-validation.'
                    )}
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold border ${
                    coValEval.statut === 'CO_VALIDEE_QUALITE'
                      ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                      : coValEval.statut === 'REFUSEE_QUALITE'
                      ? 'bg-rose-100 text-rose-900 border-rose-300'
                      : 'bg-amber-100 text-amber-950 border-amber-300'
                  }`}
                >
                  {coValEval.statut}
                </span>
              </div>

              {coValEval.latestRecord && (
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                  <div>
                    <strong>{coValEval.latestRecord.decision}</strong> ({coValEval.latestRecord.statutCourant}) —{' '}
                    {coValEval.latestRecord.utilisateurSimuleNom} ({coValEval.latestRecord.roleSimuleUtilise}) •{' '}
                    {coValEval.latestRecord.dateValidation.slice(0, 10)}
                  </div>
                  {coValEval.latestRecord.commentaire && (
                    <div className="text-[11px] text-slate-600 mt-0.5 italic">
                      « {coValEval.latestRecord.commentaire} »
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <input
                  type="text"
                  value={qualityComment}
                  onChange={(e) => setQualityComment(e.target.value)}
                  placeholder={L(
                    lang,
                    'Observation Qualité (motif obligatoire en cas de refus ou révocation)...',
                    'Quality observation (reason mandatory for refusal or revocation)...'
                  )}
                  className="w-full text-xs px-3 py-2 rounded-xl border border-slate-300 bg-slate-50"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!canActAsQuality || isSavingQualityCoVal || coValEval.statut === 'CO_VALIDEE_QUALITE'}
                    onClick={() => handleQualityCoValidation('ACCORDE')}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-bold cursor-pointer disabled:cursor-not-allowed"
                  >
                    {L(lang, 'Co-valider Qualité (démo)', 'Quality Co-validate (demo)')}
                  </button>
                  <button
                    type="button"
                    disabled={!canActAsQuality || isSavingQualityCoVal}
                    onClick={() => handleQualityCoValidation('REFUSE')}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-rose-100 hover:bg-rose-200 disabled:bg-slate-100 disabled:text-slate-400 text-rose-900 border border-rose-300 text-xs font-bold cursor-pointer disabled:cursor-not-allowed"
                  >
                    {L(lang, 'Refuser Qualité (motif)', 'Quality Refuse (reason)')}
                  </button>
                  {coValEval.statut === 'CO_VALIDEE_QUALITE' && coValEval.latestRecord && canActAsQuality && (
                    <button
                      type="button"
                      disabled={isSavingQualityCoVal}
                      onClick={() => handleRevokeQualityCoValidation(coValEval.latestRecord!.id)}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold cursor-pointer"
                    >
                      {L(lang, 'Révoquer co-validation', 'Revoke co-validation')}
                    </button>
                  )}
                  {!canActAsQuality && (
                    <span className="text-[11px] text-slate-500">
                      {L(
                        lang,
                        `Rôle actuel (${currentUser.role}) non autorisé — basculez sur QUALITE pour co-valider.`,
                        `Current role (${currentUser.role}) not authorized — switch to QUALITE to co-validate.`
                      )}
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

      {/* Historique structuré des tentatives + Archive héritée /20 en lecture seule */}
      <PracticalExerciseHistoryPanel
        attempts={recruitAttempts}
        legacyReports={legacyReports}
        activeAttemptId={activeAttempt?.id || null}
        latestValidByExercise={latestValidByExercise}
        lang={lang}
        onSelectAttempt={handleSelectAttemptFromHistory}
        onCreateNewVersion={handleCreateNewVersion}
        onCancelAttempt={handleCancelAttempt}
      />
    </div>
  );
};
