/**
 * LEONI QualiTrack - Étape 4 : Catalogue des Postes, Exigences Pratiques & Besoins de Production
 * Phase 2B : Configuration explicite des exigences pratiques par poste (BROUILLON à valider par LEONI)
 * avec aperçu dynamique de l'impact sur la recommandation sans jamais altérer les tentatives clôturées.
 */

import React, { useState, useEffect } from 'react';
import {
  Wrench,
  AlertTriangle,
  CheckCircle2,
  Plus,
  Target,
  Clock,
  Search,
  ChevronRight,
  UserCheck,
  Sliders,
  Trash2,
  ShieldAlert
} from 'lucide-react';
import {
  ALL_PRACTICAL_EXERCISE_FAMILIES,
  ASSIGNMENT_RECOMMENDATION_MODEL_VERSION,
  AssignmentRecommendationResult,
  COMPETENCY_LEVELS,
  CompetencyLevel,
  DEFAULT_RECOMMENDATION_WEIGHTS,
  Language,
  PRACTICAL_EXERCISE_FAMILIES,
  PracticalExerciseDefinition,
  PracticalExerciseFamily,
  ProductionNeed,
  Recruit,
  UserProfile,
  WORKSTATION_REQUIREMENTS_DEMO_NOTICE,
  Workstation,
  WorkstationNature,
  WorkstationPracticalRequirement,
  getLocalizedText
} from '../../../types';
import { TRANSLATIONS, L } from '../../../i18n/translations';
import { AssignmentRecommendationEngine } from '../../../engine/assignmentRecommendationEngine';
import { repositoryInstance } from '../../../repositories/storageRepository';

interface WorkstationCatalogTabProps {
  workstations: Workstation[];
  productionNeeds: ProductionNeed[];
  recruits?: Recruit[];
  practicalDefinitions?: PracticalExerciseDefinition[];
  currentUser: UserProfile;
  lang: Language;
  onCreateProductionNeed: (
    need: Omit<ProductionNeed, 'id' | 'quantitePourvue' | 'statut'>
  ) => Promise<void>;
  onUpdateWorkstationRequirements?: (
    workstationId: string,
    exigencesPratiques: WorkstationPracticalRequirement[]
  ) => Promise<void>;
  onSelectWorkstationForAssignment?: (ws: Workstation) => void;
}

export const WorkstationCatalogTab: React.FC<WorkstationCatalogTabProps> = ({
  workstations,
  productionNeeds,
  recruits = [],
  practicalDefinitions = [],
  currentUser,
  lang,
  onCreateProductionNeed,
  onUpdateWorkstationRequirements,
  onSelectWorkstationForAssignment
}) => {
  const t = TRANSLATIONS[lang];
  const [filterNature, setFilterNature] = useState<WorkstationNature | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSegment, setSelectedSegment] = useState<string>('ALL');
  const [isNewNeedModalOpen, setIsNewNeedModalOpen] = useState(false);

  // Formulaire nouveau besoin
  const [needWsId, setNeedWsId] = useState(workstations[0]?.id || '');
  const [needQty, setNeedQty] = useState(2);
  const [needDate, setNeedDate] = useState('2026-10-30');
  const [needPriority, setNeedPriority] = useState<'NORMALE' | 'URGENTE' | 'CRITIQUE'>('URGENTE');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Éditeur des exigences pratiques d'un poste (Phase 2B)
  const [editingWs, setEditingWs] = useState<Workstation | null>(null);
  const [draftRequirements, setDraftRequirements] = useState<WorkstationPracticalRequirement[]>([]);
  const [previewRecruitId, setPreviewRecruitId] = useState<string>(recruits[0]?.id || '');
  const [previewResult, setPreviewResult] = useState<AssignmentRecommendationResult | null>(null);
  const [isSavingReq, setIsSavingReq] = useState(false);

  const canEditRequirements =
    Boolean(onUpdateWorkstationRequirements) &&
    [
      'ADMINISTRATION',
      'REFERENT_LEARNING',
      'QUALITE',
      'RESPONSABLE_FABRICATION',
      'FORMATEUR_ECOLE'
    ].includes(currentUser.role);

  useEffect(() => {
    if (!needWsId && workstations[0]?.id) {
      setNeedWsId(workstations[0].id);
    }
  }, [workstations, needWsId]);

  useEffect(() => {
    if (!editingWs || !previewRecruitId) {
      setPreviewResult(null);
      return;
    }
    const rec = recruits.find((r) => r.id === previewRecruitId);
    if (!rec) {
      setPreviewResult(null);
      return;
    }

    let active = true;
    async function computePreview() {
      const [attempts, legacy] = await Promise.all([
        repositoryInstance.getPracticalExerciseAttempts({ recrueId: rec!.id }),
        repositoryInstance.getGestureEvaluations(rec!.id)
      ]);
      if (!active || !editingWs) return;
      const simulatedWs: Workstation = {
        ...editingWs,
        exigencesPratiques: draftRequirements
      };
      const res = AssignmentRecommendationEngine.evaluateWorkstationRecommendation({
        recruit: rec!,
        workstation: simulatedWs,
        productionNeeds,
        practicalAttempts: attempts,
        legacyGestureReports: legacy,
        parameters: {
          modelVersion: ASSIGNMENT_RECOMMENDATION_MODEL_VERSION,
          dureeEcoleJoursRequis: 5,
          seuilNoteCritiqueDefaut: 16,
          poidsPratique: DEFAULT_RECOMMENDATION_WEIGHTS.pratique,
          poidsTheorie: DEFAULT_RECOMMENDATION_WEIGHTS.theorie,
          poidsAssiduite: DEFAULT_RECOMMENDATION_WEIGHTS.assiduite,
          validiteExercicePratiqueDefautMois: 12,
          exigerValidationEcolePourAffectation: false
        },
        referenceDateIso: new Date().toISOString()
      });
      setPreviewResult(res);
    }
    computePreview();
    return () => {
      active = false;
    };
  }, [editingWs, draftRequirements, previewRecruitId, recruits, productionNeeds]);

  const segments = Array.from(new Set(workstations.map((w) => w.segment)));

  const filteredWorkstations = workstations.filter((ws) => {
    if (filterNature !== 'ALL' && ws.typologie !== filterNature) return false;
    if (selectedSegment !== 'ALL' && ws.segment !== selectedSegment) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchFr = ws.intituleFr.toLowerCase().includes(q) || ws.code.toLowerCase().includes(q);
      const matchAr = ws.intituleAr.includes(q);
      const matchAptitudes = ws.aptitudesRequisesFr.some((a) => a.toLowerCase().includes(q));
      if (!matchFr && !matchAr && !matchAptitudes) return false;
    }
    return true;
  });

  const getFamilyLabel = (family: PracticalExerciseFamily) =>
    getLocalizedText(PRACTICAL_EXERCISE_FAMILIES[family].label, lang);

  const handleOpenRequirementsEditor = (ws: Workstation) => {
    setEditingWs(ws);
    setDraftRequirements(
      (ws.exigencesPratiques || []).map((req) => ({ ...req }))
    );
    if (!previewRecruitId && recruits[0]?.id) {
      setPreviewRecruitId(recruits[0].id);
    }
  };

  const handleAddRequirement = () => {
    if (!editingWs) return;
    const usedFamilies = new Set(draftRequirements.map((r) => r.exerciseFamily));
    const nextFamily =
      ALL_PRACTICAL_EXERCISE_FAMILIES.find((f) => !usedFamilies.has(f)) || 'TAPING';
    const matchingDef = practicalDefinitions.find((d) => d.famille === nextFamily);

    const newReq: WorkstationPracticalRequirement = {
      id: `req-${editingWs.id}-${Date.now()}`,
      exerciseFamily: nextFamily,
      exerciseId: matchingDef?.id,
      versionGrilleAttendue: matchingDef?.versionGrille,
      obligatoire: true,
      niveauMinimalRequis: 75,
      dureeValiditeMois: 12,
      criticite: editingWs.typologie === 'CRITIQUE' ? 'CRITIQUE' : 'STANDARD',
      derogeable: editingWs.typologie !== 'CRITIQUE',
      exigerCoherencePoste: false
    };
    setDraftRequirements((prev) => [...prev, newReq]);
  };

  const handleUpdateDraftReq = (
    idx: number,
    patch: Partial<WorkstationPracticalRequirement>
  ) => {
    setDraftRequirements((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const updated = { ...item, ...patch };
        if (patch.exerciseFamily && patch.exerciseFamily !== item.exerciseFamily) {
          const matchingDef = practicalDefinitions.find(
            (d) => d.famille === patch.exerciseFamily
          );
          updated.exerciseId = matchingDef?.id;
          updated.versionGrilleAttendue = matchingDef?.versionGrille;
        }
        return updated;
      })
    );
  };

  const handleRemoveDraftReq = (idx: number) => {
    setDraftRequirements((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveRequirements = async () => {
    if (!editingWs || !onUpdateWorkstationRequirements) return;
    try {
      setIsSavingReq(true);
      await onUpdateWorkstationRequirements(editingWs.id, draftRequirements);
      setEditingWs(null);
    } finally {
      setIsSavingReq(false);
    }
  };

  const handleCreateNeedSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ws = workstations.find((w) => w.id === needWsId);
    if (!ws) return;

    try {
      setIsSubmitting(true);
      await onCreateProductionNeed({
        siteId: currentUser.siteId,
        workstationId: ws.id,
        workstationCode: ws.code,
        workstationIntituleFr: ws.intituleFr,
        workstationIntituleAr: ws.intituleAr,
        typologie: ws.typologie,
        segment: ws.segment,
        ligne: ws.ligne,
        quantiteDemandee: Number(needQty),
        dateCible: needDate,
        priorite: needPriority
      });
      setIsNewNeedModalOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Barre de contrôle et filtres */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
              <Wrench className="w-5 h-5 text-blue-700" />
              <span>{t.tabCatalogue}</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {L(
                lang,
                'Postes Initiaux vs Postes Critiques et exigences pratiques structurées configurables par poste (configuration de démonstration BROUILLON à valider par LEONI).',
                'Initial vs Critical Workstations and configurable structured practical requirements per workstation (DRAFT demo configuration pending LEONI validation).'
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsNewNeedModalOpen(true)}
            className="min-h-[48px] px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer shadow-2xs transition-colors shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{t.addProductionNeed}</span>
          </button>
        </div>

        {/* Filtres & Recherche */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={L(
                lang,
                'Rechercher par poste, code, aptitude...',
                'Search by workstation, code, or skill...'
              )}
              className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-slate-300 text-xs sm:text-sm focus:border-blue-600 focus:outline-hidden"
            />
          </div>

          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setFilterNature('ALL')}
              className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                filterNature === 'ALL'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {L(lang, 'Tous', 'All')} ({workstations.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterNature('INITIAL')}
              className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
                filterNature === 'INITIAL'
                  ? 'bg-white text-emerald-800 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>
                {L(lang, 'Initiaux', 'Initial')} (
                {workstations.filter((w) => w.typologie === 'INITIAL').length})
              </span>
            </button>
            <button
              type="button"
              onClick={() => setFilterNature('CRITIQUE')}
              className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
                filterNature === 'CRITIQUE'
                  ? 'bg-white text-rose-800 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
              <span>
                {L(lang, 'Critiques', 'Critical')} (
                {workstations.filter((w) => w.typologie === 'CRITIQUE').length})
              </span>
            </button>
          </div>

          <select
            value={selectedSegment}
            onChange={(e) => setSelectedSegment(e.target.value)}
            className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium bg-white text-slate-700 focus:border-blue-600 focus:outline-hidden"
          >
            <option value="ALL">
              {L(lang, 'Tous les segments atelier', 'All shop-floor segments')}
            </option>
            {segments.map((seg) => (
              <option key={seg} value={seg}>
                {L(lang, 'Segment', 'Segment')} {seg}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Cartouche des besoins de production ouverts */}
      <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 p-5 rounded-2xl text-white shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Target className="w-5 h-5 text-amber-400" />
            <h3 className="font-bold text-sm sm:text-base tracking-tight">
              {t.productionNeedsTitle} (
              {productionNeeds.filter((n) => n.statut !== 'POURVU' && n.statut !== 'CLOTURE').length}{' '}
              {L(lang, 'ouverts', 'open')})
            </h3>
          </div>
          <span className="text-xs text-blue-200">
            {L(
              lang,
              'Priorité opérationnelle distincte des exigences pratiques (l’urgence ne contourne jamais un prérequis critique)',
              'Operational priority separate from practical requirements (urgency never overrides critical prerequisites)'
            )}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {productionNeeds.map((need) => {
            const isFilled = need.statut === 'POURVU';
            return (
              <div
                key={need.id}
                className="bg-white/10 backdrop-blur-xs p-3.5 rounded-xl border border-white/15 space-y-2 hover:bg-white/15 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono font-bold text-blue-200">
                    {need.workstationCode}
                  </span>
                  <span
                    className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                      need.priorite === 'CRITIQUE'
                        ? 'bg-rose-500/30 text-rose-200 border border-rose-400/30'
                        : need.priorite === 'URGENTE'
                        ? 'bg-amber-500/30 text-amber-200 border border-amber-400/30'
                        : 'bg-emerald-500/30 text-emerald-200 border border-emerald-400/30'
                    }`}
                  >
                    {need.priorite === 'CRITIQUE'
                      ? L(lang, 'CRITIQUE', 'CRITICAL')
                      : need.priorite === 'URGENTE'
                      ? L(lang, 'URGENTE', 'URGENT')
                      : L(lang, 'NORMALE', 'NORMAL')}
                  </span>
                </div>

                <div className="font-bold text-xs text-white line-clamp-1">
                  {lang === 'ar' ? need.workstationIntituleAr : need.workstationIntituleFr}
                </div>

                <div className="text-[11px] text-blue-200 flex items-center justify-between">
                  <span>
                    {need.segment} • {need.ligne}
                  </span>
                  <span className="font-mono text-white font-bold">
                    {need.quantitePourvue}/{need.quantiteDemandee} {L(lang, 'pourvu(s)', 'filled')}
                  </span>
                </div>

                <div className="w-full bg-white/20 h-2 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      isFilled ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                    style={{
                      width: `${Math.min(100, (need.quantitePourvue / need.quantiteDemandee) * 100)}%`
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Grille du catalogue des postes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredWorkstations.map((ws) => {
          const isCritical = ws.typologie === 'CRITIQUE';
          const activeNeed = productionNeeds.find(
            (n) => n.workstationId === ws.id && n.statut !== 'POURVU' && n.statut !== 'CLOTURE'
          );
          const reqs = ws.exigencesPratiques || [];

          return (
            <div
              key={ws.id}
              className={`bg-white rounded-2xl border p-5 space-y-4 shadow-2xs hover:shadow-xs transition-shadow ${
                isCritical
                  ? 'border-rose-200/90 bg-gradient-to-br from-white to-rose-50/20'
                  : 'border-slate-200'
              }`}
            >
              {/* Header carte poste */}
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-extrabold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                      {ws.code}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1 ${
                        isCritical
                          ? 'bg-rose-100 text-rose-800 border border-rose-200'
                          : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                      }`}
                    >
                      {isCritical ? (
                        <>
                          <AlertTriangle className="w-3 h-3 text-rose-600" />
                          <span>{t.workstationCritical}</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>{t.workstationInitial}</span>
                        </>
                      )}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900">
                    {lang === 'ar' ? ws.intituleAr : ws.intituleFr}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {lang === 'ar' ? ws.descriptionAr : ws.descriptionFr}
                  </p>
                </div>

                {activeNeed && (
                  <div className="text-right shrink-0">
                    <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-1 rounded-md border border-amber-200 block">
                      {L(lang, 'Besoin ouvert', 'Open need')} (
                      {activeNeed.quantiteDemandee - activeNeed.quantitePourvue})
                    </span>
                  </div>
                )}
              </div>

              {/* Localisation & Formateur référent */}
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    {L(lang, 'Segment & Ligne', 'Segment & Line')}
                  </span>
                  <span className="font-bold text-slate-800">
                    {ws.segment} - {ws.ligne}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    {L(lang, 'Formateur production', 'Production trainer')}
                  </span>
                  <span className="font-semibold text-slate-700 flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5 text-blue-600" />
                    <span className="truncate">{ws.formateurReferentNom}</span>
                  </span>
                </div>
              </div>

              {/* Exigences pratiques structurées configurées (Phase 2B) */}
              <div className="space-y-2 bg-indigo-50/40 p-3 rounded-xl border border-indigo-100">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-indigo-900 uppercase tracking-wider">
                    {L(lang, 'Exigences pratiques structurées (démo)', 'Structured practical requirements (demo)')}
                  </span>
                  {canEditRequirements && (
                    <button
                      type="button"
                      onClick={() => handleOpenRequirementsEditor(ws)}
                      className="text-[11px] font-bold text-indigo-700 hover:text-indigo-900 bg-white px-2.5 py-1 rounded-lg border border-indigo-200 flex items-center gap-1 cursor-pointer"
                    >
                      <Sliders className="w-3 h-3" />
                      <span>{L(lang, 'Configurer', 'Configure')}</span>
                    </button>
                  )}
                </div>

                {reqs.length > 0 ? (
                  <div className="space-y-1.5">
                    {reqs.map((req) => (
                      <div
                        key={req.id}
                        className="bg-white px-2.5 py-1.5 rounded-lg border border-indigo-100 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                      >
                        <span className="font-bold text-slate-800">
                          {getFamilyLabel(req.exerciseFamily)}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                          <span
                            className={`px-1.5 py-0.5 rounded font-bold ${
                              req.obligatoire
                                ? 'bg-slate-200 text-slate-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {req.obligatoire
                              ? L(lang, 'Obligatoire', 'Mandatory')
                              : L(lang, 'Optionnelle', 'Optional')}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 font-bold">
                            ≥ {req.niveauMinimalRequis}%
                          </span>
                          {req.dureeValiditeMois && (
                            <span className="text-slate-500">{req.dureeValiditeMois}m</span>
                          )}
                          {!req.derogeable && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-bold">
                              {L(lang, 'Non dérogeable', 'Non-derogable')}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    {L(
                      lang,
                      '0 exigence pratique configurée (poste éligible selon prérequis école uniquement).',
                      '0 practical requirements configured (eligibility based on school prerequisites only).'
                    )}
                  </p>
                )}
              </div>

              {/* Prérequis école & accès */}
              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-3 text-slate-600">
                  <span className="flex items-center gap-1 font-mono">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>
                      {L(lang, 'Assiduité', 'Attendance')}: {ws.prerequis.assiduiteMinJours}
                      {L(lang, 'j', 'd')}
                    </span>
                  </span>
                  <span className="font-mono font-bold text-blue-700">
                    {L(lang, 'Théorie min', 'Min theory')}: {ws.prerequis.noteEcoleMin}/20
                  </span>
                  {ws.prerequis.diplomeExige && (
                    <span className="text-amber-800 font-semibold bg-amber-50 px-1.5 py-0.5 rounded text-[10px]">
                      {L(lang, 'Diplôme exigé', 'Diploma required')}
                    </span>
                  )}
                </div>

                {onSelectWorkstationForAssignment && (
                  <button
                    type="button"
                    onClick={() => onSelectWorkstationForAssignment(ws)}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <span>{L(lang, 'Voir candidats', 'View candidates')}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal Configuration des exigences pratiques d'un poste (Phase 2B) */}
      {editingWs && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                  <Sliders className="w-5 h-5 text-indigo-600" />
                  <span>
                    {L(lang, 'Exigences pratiques du poste', 'Workstation practical requirements')} —{' '}
                    {editingWs.code}
                  </span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{editingWs.intituleFr}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingWs(null)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-[11px] text-amber-950 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">{getLocalizedText(WORKSTATION_REQUIREMENTS_DEMO_NOTICE, lang)}</p>
                <p className="mt-0.5">
                  {L(
                    lang,
                    'La modification des exigences actualise dynamiquement les recommandations futures sans jamais altérer les tentatives pratiques déjà clôturées.',
                    'Updating requirements dynamically recalculates future recommendations without ever modifying already closed practical attempts.'
                  )}
                </p>
              </div>
            </div>

            <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
              {draftRequirements.length === 0 ? (
                <div className="p-4 rounded-xl border border-dashed border-slate-300 text-center text-xs text-slate-500">
                  {L(
                    lang,
                    'Aucune exigence pratique structurée configurée pour ce poste.',
                    'No structured practical requirement configured for this workstation.'
                  )}
                </div>
              ) : (
                draftRequirements.map((req, idx) => {
                  const defsForFamily = practicalDefinitions.filter(
                    (d) => d.famille === req.exerciseFamily
                  );
                  return (
                    <div
                      key={req.id}
                      className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-slate-800">
                          {L(lang, 'Exigence', 'Requirement')} #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveDraftReq(idx)}
                          className="text-rose-600 hover:text-rose-800 flex items-center gap-1 text-[11px] font-bold cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{L(lang, 'Supprimer', 'Remove')}</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="text-[11px] font-bold text-slate-600 block mb-1">
                            {L(lang, 'Famille pratique', 'Practical family')}
                          </label>
                          <select
                            value={req.exerciseFamily}
                            onChange={(e) =>
                              handleUpdateDraftReq(idx, {
                                exerciseFamily: e.target.value as PracticalExerciseFamily
                              })
                            }
                            className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                          >
                            {ALL_PRACTICAL_EXERCISE_FAMILIES.map((f) => (
                              <option key={f} value={f}>
                                {getFamilyLabel(f)}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="text-[11px] font-bold text-slate-600 block mb-1">
                            {L(lang, 'Niveau minimal requis', 'Minimum required level')}
                          </label>
                          <select
                            value={req.niveauMinimalRequis}
                            onChange={(e) =>
                              handleUpdateDraftReq(idx, {
                                niveauMinimalRequis: Number(e.target.value) as CompetencyLevel
                              })
                            }
                            className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-mono"
                          >
                            {COMPETENCY_LEVELS.map((lvl) => (
                              <option key={lvl} value={lvl}>
                                {lvl}%
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="text-[11px] font-bold text-slate-600 block mb-1">
                            {L(lang, 'Validité (mois)', 'Validity (months)')}
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={60}
                            value={req.dureeValiditeMois ?? ''}
                            onChange={(e) =>
                              handleUpdateDraftReq(idx, {
                                dureeValiditeMois:
                                  e.target.value === '' ? undefined : Number(e.target.value)
                              })
                            }
                            placeholder="12"
                            className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-mono"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-[11px] font-bold text-slate-600 block mb-1">
                            {L(lang, 'Exercice spécifique (optionnel)', 'Specific exercise (optional)')}
                          </label>
                          <select
                            value={req.exerciseId || ''}
                            onChange={(e) => {
                              const def = defsForFamily.find((d) => d.id === e.target.value);
                              handleUpdateDraftReq(idx, {
                                exerciseId: e.target.value || undefined,
                                versionGrilleAttendue: def?.versionGrille
                              });
                            }}
                            className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                          >
                            <option value="">
                              {L(lang, 'Tout exercice de la famille', 'Any exercise in family')}
                            </option>
                            {defsForFamily.map((def) => (
                              <option key={def.id} value={def.id}>
                                {def.code} ({def.versionGrille})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="text-[11px] font-bold text-slate-600 block mb-1">
                            {L(lang, 'Version de grille attendue', 'Expected rubric version')}
                          </label>
                          <input
                            type="text"
                            value={req.versionGrilleAttendue || ''}
                            onChange={(e) =>
                              handleUpdateDraftReq(idx, {
                                versionGrilleAttendue: e.target.value.trim() || undefined
                              })
                            }
                            placeholder="Ex: PRAC_TAPING_DRAFT_V1"
                            className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-mono"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-4 pt-1">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={req.obligatoire}
                            onChange={(e) =>
                              handleUpdateDraftReq(idx, { obligatoire: e.target.checked })
                            }
                          />
                          <span className="font-semibold text-slate-700">
                            {L(lang, 'Obligatoire', 'Mandatory')}
                          </span>
                        </label>

                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={req.derogeable}
                            onChange={(e) =>
                              handleUpdateDraftReq(idx, { derogeable: e.target.checked })
                            }
                          />
                          <span className="font-semibold text-slate-700">
                            {L(lang, 'Dérogeable', 'Derogable')}
                          </span>
                        </label>

                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(req.exigerCoherencePoste)}
                            onChange={(e) =>
                              handleUpdateDraftReq(idx, {
                                exigerCoherencePoste: e.target.checked
                              })
                            }
                          />
                          <span className="font-semibold text-slate-700">
                            {L(lang, 'Exiger cohérence poste', 'Require workstation match')}
                          </span>
                        </label>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={handleAddRequirement}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{L(lang, 'Ajouter une exigence pratique', 'Add practical requirement')}</span>
              </button>

              {/* Aperçu d'impact en direct sur une recrue */}
              {recruits.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-xs bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
                  <span className="font-semibold text-slate-600">
                    {L(lang, 'Aperçu recrue :', 'Preview recruit:')}
                  </span>
                  <select
                    value={previewRecruitId}
                    onChange={(e) => setPreviewRecruitId(e.target.value)}
                    className="px-2 py-1 rounded border border-slate-300 bg-white text-xs"
                  >
                    {recruits.slice(0, 15).map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.nom} {r.prenom}
                      </option>
                    ))}
                  </select>
                  {previewResult && (
                    <span className="font-mono font-bold text-indigo-800">
                      → {previewResult.statutRecommandation}
                      {previewResult.scoreIndicatif !== null
                        ? ` (${previewResult.scoreIndicatif}%)`
                        : ''}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditingWs(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={handleSaveRequirements}
                disabled={isSavingReq}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white font-bold text-xs sm:text-sm cursor-pointer shadow-2xs disabled:opacity-50"
              >
                {isSavingReq
                  ? L(lang, 'Enregistrement...', 'Saving...')
                  : L(lang, 'Enregistrer les exigences (démo)', 'Save requirements (demo)')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Saisie d'un nouveau besoin de production */}
      {isNewNeedModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                <Plus className="w-5 h-5 text-blue-700" />
                <span>{t.addProductionNeed}</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsNewNeedModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateNeedSubmit} className="space-y-4 text-xs sm:text-sm">
              <div className="space-y-1">
                <label className="font-bold text-slate-700">
                  {L(lang, 'Poste ciblé du catalogue', 'Target catalog workstation')}
                </label>
                <select
                  value={needWsId}
                  onChange={(e) => setNeedWsId(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white font-medium"
                >
                  {workstations.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} - {lang === 'ar' ? w.intituleAr : w.intituleFr} (
                      {w.typologie === 'CRITIQUE'
                        ? L(lang, 'Critique', 'Critical')
                        : L(lang, 'Initial', 'Initial')}
                      ) - {w.segment}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700">
                    {L(lang, 'Quantité demandée', 'Requested headcount')}
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    value={needQty}
                    onChange={(e) => setNeedQty(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700">
                    {L(lang, 'Date cible atelier', 'Shop-floor target date')}
                  </label>
                  <input
                    type="date"
                    value={needDate}
                    onChange={(e) => setNeedDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700">
                  {L(lang, 'Niveau de priorité production', 'Production priority level')}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['NORMALE', 'URGENTE', 'CRITIQUE'] as const).map((prio) => (
                    <button
                      key={prio}
                      type="button"
                      onClick={() => setNeedPriority(prio)}
                      className={`min-h-[44px] rounded-xl font-bold text-xs cursor-pointer border ${
                        needPriority === prio
                          ? prio === 'CRITIQUE'
                            ? 'bg-rose-50 border-rose-400 text-rose-800'
                            : prio === 'URGENTE'
                            ? 'bg-amber-50 border-amber-400 text-amber-800'
                            : 'bg-blue-50 border-blue-400 text-blue-800'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {prio === 'CRITIQUE'
                        ? L(lang, 'CRITIQUE', 'CRITICAL')
                        : prio === 'URGENTE'
                        ? L(lang, 'URGENTE', 'URGENT')
                        : L(lang, 'NORMALE', 'NORMAL')}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsNewNeedModalOpen(false)}
                  className="min-h-[48px] px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="min-h-[48px] px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs sm:text-sm cursor-pointer shadow-2xs"
                >
                  {isSubmitting
                    ? L(lang, 'Enregistrement...', 'Saving...')
                    : L(lang, 'Créer le besoin', 'Create need')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
