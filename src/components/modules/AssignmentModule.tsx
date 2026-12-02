/**
 * LEONI QualiTrack - Module 3 / Étape 4 : Affectation aux Postes selon Typologie & Exercices Pratiques
 * Orchestre :
 * 1. Recommandation explicable des postes (Phase 2B : moteur pur, aide à la décision de démonstration)
 * 2. Catalogue des Postes, Exigences Pratiques & Besoins de Production
 * 3. Suivi structuré des Exercices Pratiques (3 familles : Enrubannage, Insertion de bornes, Tests électriques)
 * 4. Matrice des Règles & Verrous Poka-Yoke
 */

import React, { useState, useEffect } from 'react';
import {
  Wrench,
  Sparkles,
  ShieldAlert,
  Printer,
  Camera
} from 'lucide-react';
import {
  AssignmentRecommendationResult,
  Language,
  PracticalExerciseDefinition,
  PracticalExerciseFamily,
  ProductionNeed,
  Recruit,
  StationTypology,
  SystemParameter,
  UserProfile,
  Workstation,
  WorkstationPracticalRequirement
} from '../../types';
import { TRANSLATIONS, L } from '../../i18n/translations';
import { repositoryInstance } from '../../repositories/storageRepository';
import { WorkstationCatalogTab } from './assignment/WorkstationCatalogTab';
import { SmartAssignmentTab } from './assignment/SmartAssignmentTab';
import { AIPracticalTestTab, PracticalTestInitialSelection } from './assignment/AIPracticalTestTab';
import { WorkstationRulesTab } from './assignment/WorkstationRulesTab';
import { useDemoFeatureListener } from '../../utils/demoBridge';

interface AssignmentModuleProps {
  recruits: Recruit[];
  currentUser: UserProfile;
  parameters: SystemParameter[];
  lang: Language;
  onAssignStation?: (
    recruitId: string,
    typology: StationTypology,
    ligne: string,
    segment: string
  ) => Promise<void>;
  onTriggerPokaYoke: (
    action: string,
    recruit: Recruit,
    ws?: Workstation,
    options?: {
      recommendation?: AssignmentRecommendationResult;
      expectedDataFingerprint?: string;
      onSuccess?: () => Promise<void> | void;
    }
  ) => void;
  onSelectRecruit: (recruit: Recruit) => void;
  onRefreshParent?: () => Promise<void>;
}

type AssignmentTab = 'CATALOGUE' | 'SMART_ASSIGNMENT' | 'AI_TEST' | 'RULES';

export const AssignmentModule: React.FC<AssignmentModuleProps> = ({
  recruits,
  currentUser,
  parameters,
  lang,
  onTriggerPokaYoke,
  onSelectRecruit,
  onRefreshParent
}) => {
  const t = TRANSLATIONS[lang];
  const [activeTab, setActiveTab] = useState<AssignmentTab>('SMART_ASSIGNMENT');
  const [practicalSelection, setPracticalSelection] = useState<PracticalTestInitialSelection | null>(null);

  useDemoFeatureListener((evt) => {
    if (!evt.isDemoMode) return;
    if (evt.featureId === 'aff-1') setActiveTab('SMART_ASSIGNMENT');
    else if (evt.featureId === 'aff-2') setActiveTab('CATALOGUE');
    else if (evt.featureId === 'aff-3') setActiveTab('AI_TEST');
    else if (evt.featureId === 'aff-4') setActiveTab('RULES');
  });

  const [workstations, setWorkstations] = useState<Workstation[]>([]);
  const [productionNeeds, setProductionNeeds] = useState<ProductionNeed[]>([]);
  const [practicalDefinitions, setPracticalDefinitions] = useState<PracticalExerciseDefinition[]>([]);
  const [, setIsLoading] = useState(false);

  useEffect(() => {
    loadData();
  }, [currentUser.siteId]);

  const loadData = async () => {
    try {
      setIsLoading(true);
      const [wsList, needsList, defsList] = await Promise.all([
        repositoryInstance.getAllWorkstations(currentUser.siteId),
        repositoryInstance.getAllProductionNeeds(currentUser.siteId),
        repositoryInstance.getPracticalExerciseDefinitions({
          includeDrafts: true,
          includeArchived: false
        })
      ]);
      setWorkstations(wsList);
      setProductionNeeds(needsList);
      setPracticalDefinitions(defsList);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRefreshAll = async () => {
    await loadData();
    if (onRefreshParent) {
      await onRefreshParent();
    }
  };

  const handleCreateProductionNeed = async (
    need: Omit<ProductionNeed, 'id' | 'quantitePourvue' | 'statut'>
  ) => {
    await repositoryInstance.createProductionNeed(need, currentUser);
    await handleRefreshAll();
  };

  const handleUpdateWorkstationRequirements = async (
    workstationId: string,
    exigencesPratiques: WorkstationPracticalRequirement[]
  ) => {
    await repositoryInstance.updateWorkstation(
      workstationId,
      {
        exigencesPratiques,
        exigencesPratiquesStatut: 'BROUILLON'
      },
      currentUser
    );
    await handleRefreshAll();
  };

  const handleOpenPracticalExercise = (
    recruitId: string,
    family: PracticalExerciseFamily,
    workstationId?: string,
    exerciseId?: string
  ) => {
    setPracticalSelection({
      recruitId,
      family,
      workstationId,
      exerciseId,
      nonce: Date.now()
    });
    setActiveTab('AI_TEST');
  };

  const handleSmartAssign = async (
    recruitId: string,
    workstationId: string,
    options?: {
      scoreSuggestion?: number | null;
      justificationSuggestion?: string;
      expectedDataFingerprint?: string;
    }
  ) => {
    const ws = workstations.find((w) => w.id === workstationId);
    if (!ws) return;

    // Phase 2B : source unique de vérité (recalcul pur, contrôle fingerprint, instantané immuable, aucune valeur fabriquée)
    await repositoryInstance.assignRecruitToWorkstation(recruitId, workstationId, currentUser, {
      scoreSuggestion: options?.scoreSuggestion,
      justificationSuggestion: options?.justificationSuggestion,
      expectedDataFingerprint: options?.expectedDataFingerprint,
      estDerogation: false
    });

    await handleRefreshAll();
  };

  const openNeedsCount = productionNeeds.filter(
    (n) => n.statut !== 'POURVU' && n.statut !== 'CLOTURE'
  ).length;

  const initialCount = workstations.filter((w) => w.typologie === 'INITIAL').length;
  const criticalCount = workstations.filter((w) => w.typologie === 'CRITIQUE').length;
  const configuredReqCount = workstations.reduce(
    (sum, w) => sum + (w.exigencesPratiques?.length ?? 0),
    0
  );

  return (
    <div className="space-y-6">
      {/* En-tête principal LEONI Étape 4 */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-800 flex items-center justify-center font-bold">
              <Wrench className="w-5 h-5 text-blue-700" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
                <span>{t.navAffectation}</span>
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800">
                  {L(lang, 'Étape 4 usine', 'Plant Stage 4', 'المرحلة 4 بالمصنع')}
                </span>
              </h1>
              <p className="text-xs text-slate-500">
                {L(
                  lang,
                  'Recommandation explicable des postes (aide à la décision de démonstration), exigences pratiques configurables et exercices structurés.',
                  'Explainable workstation recommendation (demo decision aid), configurable practical requirements, and structured practical exercises.',
                  'توصية قابلة للتفسير لمراكز العمل (مساعدة قرار تجريبية)، متطلبات تطبيقية قابلة للضبط وتمارين مهيكلة.'
                )}
              </p>
            </div>
          </div>
        </div>

        {/* Bouton d'impression version papier du test pratique / grille */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold text-xs sm:text-sm flex items-center gap-2 cursor-pointer shadow-2xs"
          >
            <Printer className="w-4 h-4 text-slate-500" />
            <span>{t.printPaperTest}</span>
          </button>
        </div>
      </div>

      {/* Cartes d'indicateurs rapides */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            {L(lang, 'Postes Initiaux', 'Entry Stations', 'مناصب أولية')}
          </span>
          <div className="text-xl font-extrabold text-emerald-700 font-mono">
            {initialCount}{' '}
            <span className="text-xs font-normal text-slate-500">
              {L(lang, 'postes', 'stations', 'مراكز')}
            </span>
          </div>
          <span className="text-[11px] text-slate-500">
            {L(lang, 'Insertion, Enrubannage (Débutants)', 'Insertion, Taping (Beginners)', 'الإدخال، اللف (مبتدئون)')}
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            {L(lang, 'Postes Critiques', 'Critical Stations', 'مناصب حرجة')}
          </span>
          <div className="text-xl font-extrabold text-rose-700 font-mono">
            {criticalCount}{' '}
            <span className="text-xs font-normal text-slate-500">
              {L(lang, 'postes', 'stations', 'مراكز')}
            </span>
          </div>
          <span className="text-[11px] text-slate-500">
            {L(lang, 'AGRF, Bol, Géométrie, Banc Élec. (Poka-Yoke)', 'AGRF, Bowl, Geometry, Elec. Bench (Poka-Yoke)', 'AGRF، البول، الهندسة، الاختبار الكهربائي')}
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            {L(lang, 'Besoins Ouverts', 'Open Needs', 'احتياجات مفتوحة')}
          </span>
          <div className="text-xl font-extrabold text-blue-700 font-mono">
            {openNeedsCount}{' '}
            <span className="text-xs font-normal text-slate-500">
              {L(lang, 'demandes', 'requests', 'طلبات')}
            </span>
          </div>
          <span className="text-[11px] text-slate-500">
            {L(lang, 'Distincts de la compatibilité', 'Separate from compatibility', 'منفصلة عن التوافق')}
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            {L(lang, 'Exigences Pratiques', 'Practical Requirements', 'المتطلبات التطبيقية')}
          </span>
          <div className="text-xl font-extrabold text-indigo-700 font-mono">
            {configuredReqCount}{' '}
            <span className="text-xs font-normal text-slate-500">
              {L(lang, 'règles démo', 'demo rules', 'قواعد تجريبية')}
            </span>
          </div>
          <span className="text-[11px] text-slate-500">
            {L(lang, '3 familles • Grilles BROUILLON', '3 families • DRAFT rubrics', '3 عائلات • شبكات مسودة')}
          </span>
        </div>
      </div>

      {/* Barre d'onglets ergonomique tactile (≥ 48px) */}
      <div className="bg-white p-1.5 rounded-2xl border border-slate-200 shadow-2xs flex flex-wrap gap-1">
        <button
          type="button"
          onClick={() => setActiveTab('SMART_ASSIGNMENT')}
          className={`min-h-[48px] flex-1 min-w-[150px] px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors ${
            activeTab === 'SMART_ASSIGNMENT'
              ? 'bg-blue-700 text-white shadow-2xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>{t.tabSmartAssignment}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('CATALOGUE')}
          className={`min-h-[48px] flex-1 min-w-[150px] px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors ${
            activeTab === 'CATALOGUE'
              ? 'bg-blue-700 text-white shadow-2xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Wrench className="w-4 h-4" />
          <span>{t.tabCatalogue}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('AI_TEST')}
          className={`min-h-[48px] flex-1 min-w-[150px] px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors ${
            activeTab === 'AI_TEST'
              ? 'bg-indigo-700 text-white shadow-2xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Camera className="w-4 h-4" />
          <span>{t.tabAIPracticalTest}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('RULES')}
          className={`min-h-[48px] flex-1 min-w-[150px] px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors ${
            activeTab === 'RULES'
              ? 'bg-blue-700 text-white shadow-2xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <ShieldAlert className="w-4 h-4" />
          <span>{t.tabWorkstationRules}</span>
        </button>
      </div>

      {/* Contenu de l'onglet actif */}
      <div data-demo-target="assignment-content">
        {activeTab === 'SMART_ASSIGNMENT' && (
          <SmartAssignmentTab
            recruits={recruits}
            workstations={workstations}
            currentUser={currentUser}
            parameters={parameters}
            lang={lang}
            onAssignStation={handleSmartAssign}
            onTriggerPokaYoke={(act, r, ws, opts) => onTriggerPokaYoke(act, r, ws, opts)}
            onSelectRecruit={onSelectRecruit}
            onRefreshParent={handleRefreshAll}
            onOpenPracticalExercise={handleOpenPracticalExercise}
          />
        )}

        {activeTab === 'CATALOGUE' && (
          <WorkstationCatalogTab
            workstations={workstations}
            productionNeeds={productionNeeds}
            recruits={recruits}
            practicalDefinitions={practicalDefinitions}
            currentUser={currentUser}
            lang={lang}
            onCreateProductionNeed={handleCreateProductionNeed}
            onUpdateWorkstationRequirements={handleUpdateWorkstationRequirements}
            onSelectWorkstationForAssignment={() => {
              setActiveTab('SMART_ASSIGNMENT');
            }}
          />
        )}

        {activeTab === 'AI_TEST' && (
          <AIPracticalTestTab
            recruits={recruits}
            workstations={workstations}
            currentUser={currentUser}
            parameters={parameters}
            lang={lang}
            onRefreshParent={handleRefreshAll}
            initialSelection={practicalSelection}
          />
        )}

        {activeTab === 'RULES' && (
          <WorkstationRulesTab
            workstations={workstations}
            parameters={parameters}
            currentUser={currentUser}
            lang={lang}
          />
        )}
      </div>
    </div>
  );
};
