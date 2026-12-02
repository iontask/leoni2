/**
 * LEONI QualiTrack - Application Principale (Socle Industriel Étape 1)
 * Câblage automobile - LEONI Maroc
 */

import React, { useState, useEffect, Suspense, lazy } from 'react';
import {
  AuditLog,
  Language,
  Recruit,
  RecruitStatus,
  SchoolGroup,
  Site,
  SystemParameter,
  UserProfile,
  Workstation,
  PokaYokeRuleResult,
  DocumentRequirement,
  MatchingResult,
  StorageWarning,
  AssignmentRecommendationResult
} from './types';
import { maskCinForSnapshot } from './engine/qualificationEligibilityEngine';
import { repositoryInstance } from './repositories/storageRepository';
import { PaginatedResult } from './repositories/types';
import { Navbar } from './components/layout/Navbar';
import { Sidebar, AppModule } from './components/layout/Sidebar';
import { RecruitsModule } from './components/modules/RecruitsModule';
import { PokaYokeModal } from './components/common/PokaYokeModal';
import { PokaYokeEngine } from './engine/pokaYoke';
import { TRANSLATIONS, getSiteDisplayName, L } from './i18n/translations';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { DEMO_TOUR_STEPS } from './data/demoTourSteps';
import { useDemoFeatureListener } from './utils/demoBridge';

// Code-splitting des modules secondaires et modales lourdes (réduction réelle du bundle initial)
const SchoolModule = lazy(() =>
  import('./components/modules/SchoolModule').then((m) => ({ default: m.SchoolModule }))
);
const AssignmentModule = lazy(() =>
  import('./components/modules/AssignmentModule').then((m) => ({ default: m.AssignmentModule }))
);
const WorkstationFollowupModule = lazy(() =>
  import('./components/modules/WorkstationFollowupModule').then((m) => ({
    default: m.WorkstationFollowupModule
  }))
);
const QualificationModule = lazy(() =>
  import('./components/modules/QualificationModule').then((m) => ({
    default: m.QualificationModule
  }))
);
const EmployeesCompetencyModule = lazy(() =>
  import('./components/modules/EmployeesCompetencyModule').then((m) => ({
    default: m.EmployeesCompetencyModule
  }))
);
const AlertsModule = lazy(() =>
  import('./components/modules/AlertsModule').then((m) => ({ default: m.AlertsModule }))
);
const MetricsModule = lazy(() =>
  import('./components/modules/MetricsModule').then((m) => ({ default: m.MetricsModule }))
);
const SettingsModule = lazy(() =>
  import('./components/modules/SettingsModule').then((m) => ({ default: m.SettingsModule }))
);
const AuditModule = lazy(() =>
  import('./components/modules/AuditModule').then((m) => ({ default: m.AuditModule }))
);

const RecruitDetailModal = lazy(() =>
  import('./components/common/RecruitDetailModal').then((m) => ({ default: m.RecruitDetailModal }))
);
const MassImportModal = lazy(() =>
  import('./components/common/MassImportModal').then((m) => ({ default: m.MassImportModal }))
);
const TabletRecruitForm = lazy(() =>
  import('./components/common/TabletRecruitForm').then((m) => ({ default: m.TabletRecruitForm }))
);
const MatchingReviewModal = lazy(() =>
  import('./components/common/MatchingReviewModal').then((m) => ({
    default: m.MatchingReviewModal
  }))
);
const SAPLiaisonModal = lazy(() =>
  import('./components/common/SAPLiaisonModal').then((m) => ({ default: m.SAPLiaisonModal }))
);
const DemoModeOverlay = lazy(() =>
  import('./components/common/DemoModeOverlay').then((m) => ({ default: m.DemoModeOverlay }))
);

export default function App() {
  const [lang, setLang] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('leoni_lang');
      if (saved === 'fr' || saved === 'en' || saved === 'ar') return saved;
    } catch {
      // ignore
    }
    return 'fr';
  });
  const [activeModule, setActiveModule] = useState<AppModule>('DOSSIERS');
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);
  const [demoStepIndex, setDemoStepIndex] = useState<number>(0);

  // Sites & Utilisateurs
  const [sites, setSites] = useState<Site[]>([]);
  const [currentSiteId, setCurrentSiteId] = useState<string>('site-bsk');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);

  // Groupes & Paramètres & Checklist administrative
  const [groups, setGroups] = useState<SchoolGroup[]>([]);
  const [parameters, setParameters] = useState<SystemParameter[]>([]);
  const [requirements, setRequirements] = useState<DocumentRequirement[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  // Données recrues & Pagination
  const [paginatedRecruits, setPaginatedRecruits] = useState<PaginatedResult<Recruit>>({
    data: [],
    total: 0,
    page: 1,
    pageSize: 10,
    totalPages: 1
  });
  const [allRecruits, setAllRecruits] = useState<Recruit[]>([]);
  const [employeesCount, setEmployeesCount] = useState<number>(0);
  const [openAlertsCount, setOpenAlertsCount] = useState<number>(0);
  const [overdueAlertsCount, setOverdueAlertsCount] = useState<number>(0);
  const [deepLinkEmployeeId, setDeepLinkEmployeeId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<RecruitStatus | undefined>(undefined);

  // Modales
  const [selectedRecruit, setSelectedRecruit] = useState<Recruit | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isMassImportOpen, setIsMassImportOpen] = useState(false);
  const [isNewRecruitOpen, setIsNewRecruitOpen] = useState(false);
  const [isSAPLiaisonOpen, setIsSAPLiaisonOpen] = useState(false);
  const [matchingModalState, setMatchingModalState] = useState<{
    isOpen: boolean;
    result: MatchingResult | null;
    tentativeData: Partial<Recruit>;
  }>({
    isOpen: false,
    result: null,
    tentativeData: {}
  });

  // Poka-Yoke Modal State
  const [pokaYokeState, setPokaYokeState] = useState<{
    isOpen: boolean;
    result: PokaYokeRuleResult;
    action: string;
    targetRecruit?: Recruit;
    targetWorkstation?: Workstation;
    expectedDataFingerprint?: string;
    onSuccess?: () => Promise<void> | void;
  }>({
    isOpen: false,
    result: { autorise: true, derogationPossible: false, rolesHabilitesDerogation: [] },
    action: ''
  });

  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [storageWarnings, setStorageWarnings] = useState<StorageWarning[]>([]);

  // Fermeture Escape pour la modale de confirmation de réinitialisation
  useEffect(() => {
    if (!isResetConfirmOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsResetConfirmOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isResetConfirmOpen]);

  // Initialisation et chargement des repositories + abonnement aux alertes stockage local
  useEffect(() => {
    loadInitialData();
    void repositoryInstance.migrateLegacyBase64DocumentsToIndexedDb().catch(() => {
      // Migration contrôlée : en cas d'indisponibilité IndexedDB, les métadonnées restent intactes
    });
    const unsubscribe = repositoryInstance.subscribeStorageWarnings((warnings) => {
      setStorageWarnings(warnings);
    });
    return unsubscribe;
  }, []);

  // Synchronisation de la direction RTL/LTR et persistance de la langue
  useEffect(() => {
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
    try {
      localStorage.setItem('leoni_lang', lang);
    } catch {
      // ignore
    }
  }, [lang]);

  // Rechargement des recrues lorsque la pagination, la recherche, le site ou le statut change
  useEffect(() => {
    loadRecruits();
  }, [currentPage, pageSize, searchQuery, selectedStatus, currentSiteId]);

  const loadInitialData = async () => {
    const allSites = await repositoryInstance.getAllSites();
    setSites(allSites);

    const allUsers = await repositoryInstance.getAllUsers();
    setUsers(allUsers);
    if (allUsers.length > 0 && !currentUser) {
      setCurrentUser(allUsers[0]); // Par défaut : Samira Alami (ADMINISTRATION)
    }

    const allGroups = await repositoryInstance.getAllGroups();
    setGroups(allGroups);

    const allParams = await repositoryInstance.getAllParameters();
    setParameters(allParams);

    const allReqs = await repositoryInstance.getDocumentRequirements(currentSiteId);
    setRequirements(allReqs);

    const allLogs = await repositoryInstance.getAllAuditLogs();
    setAuditLogs(allLogs);
  };

  const loadRecruits = async () => {
    try {
      const [paginated, allForSite, activeEmployees, openSiteAlerts] = await Promise.all([
        repositoryInstance.getAll({
          page: currentPage,
          pageSize,
          search: searchQuery,
          siteId: currentSiteId,
          statut: selectedStatus
        }),
        repositoryInstance.getAll({
          page: 1,
          pageSize: 50000,
          siteId: currentSiteId
        }),
        repositoryInstance.getAllEmployees({
          page: 1,
          pageSize: 1,
          siteId: currentSiteId,
          statut: 'ACTIF'
        }),
        repositoryInstance.getCompetencyAlerts({
          siteId: currentSiteId,
          status: 'OPEN'
        })
      ]);
      setPaginatedRecruits(paginated);
      setAllRecruits(allForSite.data);
      setEmployeesCount(activeEmployees.total);
      setOpenAlertsCount(openSiteAlerts.length);
      setOverdueAlertsCount(openSiteAlerts.filter((a) => a.severity === 'OVERDUE').length);
    } catch (err) {
      console.error('[LEONI-UI] Erreur lors du chargement des recrues:', err);
    }
  };

  const refreshAll = async () => {
    try {
      const [updatedParams, updatedLogs, updatedGroups, updatedReqs] = await Promise.all([
        repositoryInstance.getAllParameters(),
        repositoryInstance.getAllAuditLogs(),
        repositoryInstance.getAllGroups(),
        repositoryInstance.getDocumentRequirements(currentSiteId)
      ]);
      setParameters(updatedParams);
      setAuditLogs(updatedLogs);
      setGroups(updatedGroups);
      setRequirements(updatedReqs);
      await loadRecruits();
    } catch (err) {
      console.error('[LEONI-UI] Erreur lors de l\'actualisation des données:', err);
    }
  };

  // Handlers Étape 2 : Réconciliation SAP (CIN masqué dans les retours d'erreur)
  const handleReconcileSAPBatch = async (items: Array<{ cin: string; matricule: string }>) => {
    if (!currentUser) throw new Error('Utilisateur non connecté');
    let successCount = 0;
    const errors: string[] = [];
    for (const item of items) {
      try {
        await repositoryInstance.reconcileRecruitWithSAP(item.cin, item.matricule, currentUser);
        successCount++;
      } catch (e: unknown) {
        errors.push(`CIN ${maskCinForSnapshot(item.cin)}: ${e instanceof Error ? e.message : 'Erreur'}`);
      }
    }
    await refreshAll();
    return { successCount, errors };
  };

  // Handlers Étape 2 : Validation Rapprochement Matching (aucune fabrication de matricule SAP ni de test pratique)
  const handleConfirmMatchingRapprochement = async (
    rule: 'CONSERVER_HISTORIQUE_ET_NOUVEAU_MATRICULE' | 'REPRISE_MATRICULE_EXISTANT',
    previousRecruit: Recruit
  ) => {
    if (!currentUser) return;
    const reusedMatricule =
      rule === 'REPRISE_MATRICULE_EXISTANT' && previousRecruit.matricule
        ? previousRecruit.matricule
        : undefined;

    await repositoryInstance.createRecruit(
      {
        cin: previousRecruit.cin,
        matricule: reusedMatricule,
        statutLiaisonSAP: reusedMatricule ? 'RECONCILIE' : 'NON_TRANSMIS',
        nom: previousRecruit.nom,
        prenom: previousRecruit.prenom,
        dateNaissance: previousRecruit.dateNaissance,
        telephone: previousRecruit.telephone,
        siteId: currentSiteId,
        dateEntree: new Date().toISOString().split('T')[0],
        statut: 'EN_ECOLE',
        groupeEcoleId: groups[0]?.id,
        segmentPrevisionnel: 'Faisceau Habitacle',
        ecoleJoursValides: previousRecruit.ecoleJoursValides || 0,
        ecoleValidee: previousRecruit.ecoleValidee || false,
        testPratiqueValide: false,
        joursSuiviCompletes: 0,
        carreMagiquePointsConformes: 0,
        qualifiee: false,
        visaQualite: false,
        visaProduction: false,
        aHistoriqueAutreSite: true,
        siteOriginePrecedent: previousRecruit.siteId,
        matriculeOriginePrecedent: previousRecruit.matricule,
        rapprochementValideParUtilisateur: true,
        dateRapprochement: new Date().toISOString()
      },
      currentUser
    );

    setMatchingModalState({ isOpen: false, result: null, tentativeData: {} });
    setIsNewRecruitOpen(false);
    await refreshAll();
  };

  const handleSelectLang = (newLang: Language) => {
    setLang(newLang);
  };

  const handleToggleDemoMode = () => {
    setIsDemoMode((prev) => {
      const next = !prev;
      if (next) {
        setLang('en');
        setDemoStepIndex(0);
        setActiveModule(DEMO_TOUR_STEPS[0].module);
      }
      return next;
    });
  };

  const handleSelectModule = (m: AppModule) => {
    setActiveModule(m);
    if (isDemoMode) {
      const matchIdx = DEMO_TOUR_STEPS.findIndex(
        (s) => s.module === m && s.id !== 'opening' && s.id !== 'closing'
      );
      if (matchIdx !== -1) {
        setDemoStepIndex(matchIdx);
      }
    }
  };

  // Interactive Demo Mode synchronization for top-level Dossiers modals
  useDemoFeatureListener((evt) => {
    if (!evt.isDemoMode || evt.action === 'CLOSE_PREVIEW') {
      setIsNewRecruitOpen(false);
      setIsMassImportOpen(false);
      setIsSAPLiaisonOpen(false);
      return;
    }

    if (evt.featureId === 'dos-2') {
      setIsMassImportOpen(false);
      setIsSAPLiaisonOpen(false);
      setIsDetailOpen(false);
      setIsNewRecruitOpen(true);
    } else if (evt.featureId === 'dos-3') {
      setIsNewRecruitOpen(false);
      setIsSAPLiaisonOpen(false);
      setIsDetailOpen(false);
      setIsMassImportOpen(true);
    } else if (evt.featureId === 'dos-4') {
      setIsNewRecruitOpen(false);
      setIsMassImportOpen(false);
      setIsDetailOpen(false);
      setIsSAPLiaisonOpen(true);
    } else {
      setIsNewRecruitOpen(false);
      setIsMassImportOpen(false);
      setIsSAPLiaisonOpen(false);
    }
  });

  const handleResetDemo = () => {
    setIsResetConfirmOpen(true);
  };

  const handleConfirmResetDemo = async () => {
    setIsResetConfirmOpen(false);
    repositoryInstance.resetToDemoData();
    await refreshAll();
  };

  // Traitement Poka-Yoke & Dérogation
  const triggerPokaYoke = (
    action: string,
    recruit: Recruit,
    ws?: Workstation,
    options?: {
      recommendation?: AssignmentRecommendationResult;
      expectedDataFingerprint?: string;
      onSuccess?: () => Promise<void> | void;
    }
  ) => {
    if (!currentUser) return;
    const check = PokaYokeEngine.evaluate(action as any, {
      recruit,
      currentUser,
      parameters,
      workstation: ws,
      recommendation: options?.recommendation
    });

    setPokaYokeState({
      isOpen: true,
      result: check,
      action,
      targetRecruit: recruit,
      targetWorkstation: ws,
      expectedDataFingerprint: options?.expectedDataFingerprint,
      onSuccess: options?.onSuccess
    });
  };

  const handleConfirmDerogation = async (reason: string) => {
    if (!currentUser || !pokaYokeState.targetRecruit) return;
    const rec = pokaYokeState.targetRecruit;

    if (
      pokaYokeState.action === 'AFFECTATION_POSTE' ||
      pokaYokeState.action === 'AFFECTATION_POSTE_CRITIQUE'
    ) {
      if (!pokaYokeState.targetWorkstation) {
        throw new Error(
          'Aucun poste cible sélectionné. Veuillez initier la dérogation d’affectation depuis le module Affectation en choisissant un poste précis.'
        );
      }

      // Phase 2B : aucune valeur fabriquée (ni testPratiqueValide, ni poste/ligne codé en dur, ni statut converti en COMPATIBLE)
      await repositoryInstance.assignRecruitToWorkstation(
        rec.id,
        pokaYokeState.targetWorkstation.id,
        currentUser,
        {
          estDerogation: true,
          motifDerogation: reason,
          expectedDataFingerprint: pokaYokeState.expectedDataFingerprint
        }
      );
    } else {
      throw new Error(
        'Les décisions et dérogations de qualification doivent être enregistrées depuis le module Qualification (Phase 3A) afin de produire un instantané immuable.'
      );
    }

    const onSuccessCallback = pokaYokeState.onSuccess;
    setPokaYokeState((prev) => ({ ...prev, isOpen: false }));
    await refreshAll();
    if (onSuccessCallback) {
      await onSuccessCallback();
    }
  };

  // Action Paramétrage
  const handleUpdateParameter = async (
    cle: string,
    valeur: number | string | boolean,
    motif: string
  ) => {
    if (!currentUser) return;
    await repositoryInstance.updateParameter(cle, valeur, currentUser, motif);
    await refreshAll();
  };

  // Action Import en masse
  const handleMassImport = async (data: Array<Omit<Recruit, 'id'>>) => {
    if (!currentUser) throw new Error('Utilisateur non connecté.');
    const result = await repositoryInstance.massImport(data, currentUser);
    await refreshAll();
    return result;
  };

  // Action Création d'une nouvelle recrue
  const handleCreateRecruit = async (recruitData: Omit<Recruit, 'id'>) => {
    if (!currentUser) return;
    await repositoryInstance.create(recruitData, currentUser);
    await refreshAll();
  };

  const currentSite = sites.find((s) => s.id === currentSiteId) || sites[0] || null;

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col font-sans text-slate-800 antialiased selection:bg-blue-600 selection:text-white">
      {/* Barre supérieure LEONI */}
      {currentUser && (
        <Navbar
          currentSite={currentSite}
          allSites={sites}
          onSelectSite={(id) => setCurrentSiteId(id)}
          currentUser={currentUser}
          allUsers={users}
          onSelectUser={(u) => setCurrentUser(u)}
          lang={lang}
          onSelectLang={handleSelectLang}
          onResetDemo={handleResetDemo}
          isDemoMode={isDemoMode}
          onToggleDemoMode={handleToggleDemoMode}
        />
      )}

      {/* Bandeau discret et permanent de transparence prototype */}
      <div
        role="status"
        className="bg-amber-50 border-b border-amber-200/90 text-amber-950 text-[11px] sm:text-xs font-medium px-3 sm:px-6 py-1.5"
      >
        <div className="max-w-[1680px] mx-auto flex flex-wrap items-center justify-between gap-2">
          <span>
            {L(
              lang,
              'Prototype – données fictives stockées localement – ne pas importer de documents personnels réels.',
              'Prototype – fictional data stored locally – do not upload real personal documents.',
              'نموذج تجريبي – بيانات افتراضية مخزنة محلياً – يُرجى عدم استيراد وثائق شخصية حقيقية.'
            )}
          </span>
          <span className="text-[10px] font-mono text-amber-800/90">
            Schema v{repositoryInstance.getSchemaVersion()} • localStorage
          </span>
        </div>
      </div>

      {/* Alertes stockage local (QuotaExceededError consolidé, clé JSON isolée ou échec de migration) */}
      {storageWarnings.length > 0 && (() => {
        const quotaWarnings = storageWarnings.filter((w) => w.code === 'QUOTA_EXCEEDED');
        const otherWarnings = storageWarnings.filter((w) => w.code !== 'QUOTA_EXCEEDED');
        return (
          <div role="alert" className="bg-rose-50 border-b border-rose-200 text-rose-950 px-3 sm:px-6 py-2">
            <div className="max-w-[1680px] mx-auto space-y-1.5">
              {quotaWarnings.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span className="font-medium">
                    <strong className="font-bold">[QUOTA_EXCEEDED]</strong>{' '}
                    {L(
                      lang,
                      `Espace localStorage saturé (${quotaWarnings.length} collection(s) non persistée(s) dans le navigateur). Vos données restent en mémoire pour cette session.`,
                      `Browser localStorage quota exceeded (${quotaWarnings.length} collection(s) not saved). Your data remains in memory for this session.`,
                      `امتلأت مساحة التخزين المحلي للمتصفح (${quotaWarnings.length} مجموعات لم تُحفظ). تبقى بياناتك محفوظة في الذاكرة لهذه الجلسة.`
                    )}
                  </span>
                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => repositoryInstance.reclaimLocalStorageSpace()}
                      className="px-2.5 py-1 rounded-md bg-rose-700 hover:bg-rose-800 text-white font-bold cursor-pointer"
                    >
                      {L(
                        lang,
                        'Libérer l’espace (purger caches v1–v9)',
                        'Free space (purge v1–v9 cache)',
                        'تحرير المساحة (حذف ذاكرة v1–v9)'
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => repositoryInstance.clearStorageWarnings()}
                      className="text-rose-800 hover:text-rose-950 font-bold underline cursor-pointer"
                    >
                      {L(lang, 'Tout fermer', 'Dismiss all', 'إغلاق الكل')}
                    </button>
                  </div>
                </div>
              )}
              {otherWarnings.map((warning) => (
                <div key={warning.id} className="flex items-start justify-between gap-3 text-xs">
                  <span className="font-medium">
                    <strong className="font-bold">[{warning.code}]</strong> {warning.message}
                  </span>
                  <button
                    type="button"
                    onClick={() => repositoryInstance.dismissStorageWarning(warning.id)}
                    className="text-rose-800 hover:text-rose-950 font-bold underline shrink-0 cursor-pointer"
                  >
                    {L(lang, 'Fermer', 'Dismiss', 'إغلاق')}
                  </button>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* Corps principal : Sidebar Dynamique + Module actif */}
      <div className="flex-1 max-w-[1680px] w-full mx-auto flex flex-col lg:flex-row">
        {currentUser && (
          <Sidebar
            currentModule={activeModule}
            onSelectModule={handleSelectModule}
            userRole={currentUser.role}
            lang={lang}
            recruits={allRecruits}
            auditLogs={auditLogs}
            employeesCount={employeesCount}
            openAlertsCount={openAlertsCount}
            overdueAlertsCount={overdueAlertsCount}
            currentSiteName={currentSite ? getSiteDisplayName(currentSite.nom, lang) : undefined}
          />
        )}

        <main data-demo-target="main-workspace" className="flex-1 p-3 sm:p-5 lg:p-6 overflow-x-hidden">
          <ErrorBoundary moduleName={`Module ${activeModule}`} lang={lang}>
            {currentUser && activeModule === 'DOSSIERS' && (
              <RecruitsModule
                paginatedRecruits={paginatedRecruits}
                currentPage={currentPage}
                pageSize={pageSize}
                searchQuery={searchQuery}
                selectedStatus={selectedStatus}
                onPageChange={(p) => setCurrentPage(p)}
                onPageSizeChange={(s) => {
                  setPageSize(s);
                  setCurrentPage(1);
                }}
                onSearchChange={(q) => {
                  setSearchQuery(q);
                  setCurrentPage(1);
                }}
                onStatusFilterChange={(st) => {
                  setSelectedStatus(st);
                  setCurrentPage(1);
                }}
                onSelectRecruit={(r) => {
                  setSelectedRecruit(r);
                  setIsDetailOpen(true);
                }}
                onOpenMassImport={() => setIsMassImportOpen(true)}
                onOpenNewRecruit={() => setIsNewRecruitOpen(true)}
                onOpenSAPLiaison={() => setIsSAPLiaisonOpen(true)}
                currentUser={currentUser}
                parameters={parameters}
                lang={lang}
              />
            )}

            <Suspense
              fallback={
                <div
                  role="status"
                  className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500 font-medium"
                >
                  {L(lang, 'Chargement du module...', 'Loading module...', 'جارٍ تحميل الوحدة...')}
                </div>
              }
            >
              {currentUser && activeModule === 'ECOLE' && (
                <SchoolModule
                  recruits={allRecruits}
                  groups={groups}
                  trainers={users}
                  currentUser={currentUser}
                  parameters={parameters}
                  lang={lang}
                  onSelectRecruit={(r) => {
                    setSelectedRecruit(r);
                    setIsDetailOpen(true);
                  }}
                  onRefreshParent={refreshAll}
                />
              )}

              {currentUser && activeModule === 'AFFECTATION' && (
                <AssignmentModule
                  recruits={allRecruits}
                  currentUser={currentUser}
                  parameters={parameters}
                  lang={lang}
                  onTriggerPokaYoke={(act, r, ws, opts) => triggerPokaYoke(act, r, ws, opts)}
                  onSelectRecruit={(r) => {
                    setSelectedRecruit(r);
                    setIsDetailOpen(true);
                  }}
                  onRefreshParent={refreshAll}
                />
              )}

              {currentUser && activeModule === 'SUIVI_POSTE' && (
                <WorkstationFollowupModule
                  recruits={allRecruits}
                  currentUser={currentUser}
                  parameters={parameters}
                  lang={lang}
                  onSelectRecruit={(r) => {
                    setSelectedRecruit(r);
                    setIsDetailOpen(true);
                  }}
                  onRefreshParent={refreshAll}
                />
              )}

              {currentUser && activeModule === 'QUALIFICATION' && (
                <QualificationModule
                  recruits={allRecruits}
                  currentUser={currentUser}
                  parameters={parameters}
                  lang={lang}
                  onSelectRecruit={(r) => {
                    setSelectedRecruit(r);
                    setIsDetailOpen(true);
                  }}
                  onRefreshParent={refreshAll}
                />
              )}

              {currentUser && activeModule === 'EMPLOYES' && (
                <EmployeesCompetencyModule
                  currentSiteId={currentSiteId}
                  sites={sites}
                  currentUser={currentUser}
                  parameters={parameters}
                  lang={lang}
                  initialEmployeeId={deepLinkEmployeeId}
                  onClearInitialEmployee={() => setDeepLinkEmployeeId(null)}
                  onRefreshParent={refreshAll}
                />
              )}

              {currentUser && activeModule === 'ALERTES' && (
                <AlertsModule
                  currentSiteId={currentSiteId}
                  sites={sites}
                  currentUser={currentUser}
                  lang={lang}
                  onOpenEmployeeDossier={(empId) => {
                    setDeepLinkEmployeeId(empId);
                    setActiveModule('EMPLOYES');
                  }}
                  onOpenRecruitDossier={async (recId) => {
                    const found = await repositoryInstance.getRecruitById(recId);
                    if (found) {
                      setSelectedRecruit(found);
                      setIsDetailOpen(true);
                    }
                  }}
                  onRefreshParent={refreshAll}
                />
              )}

              {currentUser && activeModule === 'INDICATEURS' && (
                <MetricsModule
                  recruits={allRecruits}
                  parameters={parameters}
                  currentUser={currentUser}
                  siteName={currentSite ? getSiteDisplayName(currentSite.nom, lang) : 'LEONI Bouskoura'}
                  lang={lang}
                  onSelectRecruit={(r) => {
                    setSelectedRecruit(r);
                    setIsDetailOpen(true);
                  }}
                />
              )}

              {currentUser && activeModule === 'PARAMETRAGE' && (
                <SettingsModule
                  parameters={parameters}
                  currentUser={currentUser}
                  lang={lang}
                  onUpdateParameter={handleUpdateParameter}
                />
              )}

              {currentUser && activeModule === 'AUDIT' && (
                <AuditModule
                  logs={auditLogs}
                  recruits={allRecruits}
                  currentUser={currentUser}
                  lang={lang}
                  onRefreshParent={refreshAll}
                />
              )}
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>

      {/* Fiche détaillée de la recrue (chargée à la demande) */}
      {currentUser && isDetailOpen && (
        <Suspense
          fallback={
            <div role="status" className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center text-white text-sm font-semibold">
              {L(lang, 'Ouverture du dossier...', 'Opening record...', 'جارٍ فتح الملف...')}
            </div>
          }
        >
          <RecruitDetailModal
            recruit={selectedRecruit}
            isOpen={isDetailOpen}
            onClose={() => {
              setIsDetailOpen(false);
              setSelectedRecruit(null);
            }}
            currentUser={currentUser}
            parameters={parameters}
            requirements={requirements}
            lang={lang}
            onNavigateToModule={(mod) => {
              setIsDetailOpen(false);
              setSelectedRecruit(null);
              handleSelectModule(mod);
            }}
            onRefreshParent={refreshAll}
          />
        </Suspense>
      )}

      {/* Modal Poka-Yoke & Dérogation */}
      {currentUser && (
        <PokaYokeModal
          isOpen={pokaYokeState.isOpen}
          onClose={() => setPokaYokeState((prev) => ({ ...prev, isOpen: false }))}
          result={pokaYokeState.result}
          action={pokaYokeState.action}
          currentUser={currentUser}
          lang={lang}
          onConfirmDerogation={handleConfirmDerogation}
        />
      )}

      {/* Modal Import en masse (chargée à la demande) */}
      {currentUser && isMassImportOpen && (
        <Suspense fallback={null}>
          <MassImportModal
            isOpen={isMassImportOpen}
            onClose={() => setIsMassImportOpen(false)}
            currentUser={currentUser}
            currentSiteId={currentSiteId}
            lang={lang}
            onImportComplete={handleMassImport}
          />
        </Suspense>
      )}

      {/* Saisie Tablette Rapide (< 3 min) avec checklist et OCR (chargée à la demande) */}
      {currentUser && isNewRecruitOpen && (
        <Suspense fallback={null}>
          <TabletRecruitForm
            isOpen={isNewRecruitOpen}
            onClose={() => setIsNewRecruitOpen(false)}
            currentSite={currentSite}
            groups={groups}
            requirements={requirements}
            currentUser={currentUser}
            parameters={parameters}
            lang={lang}
            onCreated={handleCreateRecruit}
            onTriggerMatchingModal={(result, tentativeData) => {
              setMatchingModalState({
                isOpen: true,
                result,
                tentativeData
              });
            }}
          />
        </Suspense>
      )}

      {/* Modal de Rapprochement Multisite (chargée à la demande) */}
      {currentUser && matchingModalState.isOpen && (
        <Suspense fallback={null}>
          <MatchingReviewModal
            isOpen={matchingModalState.isOpen}
            onClose={() => setMatchingModalState({ isOpen: false, result: null, tentativeData: {} })}
            matchingResult={matchingModalState.result}
            tentativeData={matchingModalState.tentativeData}
            currentUser={currentUser}
            currentSiteName={currentSite ? getSiteDisplayName(currentSite.nom, lang) : undefined}
            lang={lang}
            onConfirmRapprochement={handleConfirmMatchingRapprochement}
          />
        </Suspense>
      )}

      {/* Modal Adaptateur Isolé SAP RH CSV de démonstration (chargée à la demande) */}
      {currentUser && isSAPLiaisonOpen && (
        <Suspense fallback={null}>
          <SAPLiaisonModal
            isOpen={isSAPLiaisonOpen}
            onClose={() => setIsSAPLiaisonOpen(false)}
            recruits={allRecruits}
            currentSite={currentSite}
            currentUser={currentUser}
            lang={lang}
            onRefreshAll={refreshAll}
            onReconcileBatch={handleReconcileSAPBatch}
          />
        </Suspense>
      )}

      {/* Mode Présentation Board LEONI International (chargé à la demande) */}
      {isDemoMode && (
        <Suspense fallback={null}>
          <DemoModeOverlay
            isOpen={isDemoMode}
            currentStepIndex={demoStepIndex}
            onChangeStep={setDemoStepIndex}
            onSelectModule={setActiveModule}
            onClose={() => setIsDemoMode(false)}
          />
        </Suspense>
      )}

      {/* Modale accessible de confirmation de réinitialisation démo (remplace window.confirm) */}
      {isResetConfirmOpen && (
        <div
          className="fixed inset-0 z-70 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-demo-dialog-title"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4">
            <h2 id="reset-demo-dialog-title" className="text-base font-bold text-slate-900">
              {L(lang, 'Réinitialiser les données de démonstration', 'Reset demonstration data', 'إعادة ضبط البيانات التجريبية')}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {TRANSLATIONS[lang].resetDemoConfirm}
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsResetConfirmOpen(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                {TRANSLATIONS[lang].cancel}
              </button>
              <button
                type="button"
                onClick={handleConfirmResetDemo}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                {L(lang, 'Réinitialiser', 'Reset', 'إعادة الضبط')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
