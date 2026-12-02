/**
 * LEONI QualiTrack - Module 5 : Validation de la Qualification (Étape 5 Métier)
 * 
 * 1. Fiche de décision de qualification par recrue (4 résultats officiels)
 * 2. Droits de validation paramétrables par rôle et typologie de poste
 * 3. Conservation des preuves d'audit (< 2 minutes pour un auditeur)
 * 4. Effets de la décision : statuts, verrous, prolongation
 * 5. Dérogation formelle : motif obligatoire, durée limitée, traçabilité
 * 6. Requalification à 90 jours : planification auto J+90, rappels, rétrogradation Niveau L
 * 7. Fiche de parcours & Passeport de qualification exportable en PDF
 */

import React, { useState, Suspense, lazy } from 'react';
import {
  Award,
  ShieldCheck,
  FolderLock,
  RotateCcw,
  Sliders,
  CheckCircle2,
  Clock,
  Printer,
  AlertTriangle,
  Users
} from 'lucide-react';
import { Recruit, UserProfile, Language, SystemParameter } from '../../types';
import { TRANSLATIONS, L } from '../../i18n/translations';
import { QualificationDecisionTab } from './qualification/QualificationDecisionTab';
import { AuditVaultTab } from './qualification/AuditVaultTab';
import { Requalification90JTab } from './qualification/Requalification90JTab';
import { ValidationRightsTab } from './qualification/ValidationRightsTab';
import { useDemoFeatureListener } from '../../utils/demoBridge';
import { resolveRecruitLifecycleAndQualification } from '../../engine/qualificationEligibilityEngine';

const PassportQualificationPrintModal = lazy(() =>
  import('./qualification/PassportQualificationPrintModal').then((m) => ({
    default: m.PassportQualificationPrintModal
  }))
);

interface QualificationModuleProps {
  recruits: Recruit[];
  currentUser: UserProfile;
  parameters: SystemParameter[];
  lang: Language;
  onTriggerPokaYoke?: (action: string, recruit: Recruit) => void;
  onSelectRecruit: (recruit: Recruit) => void;
  onRefreshParent?: () => Promise<void>;
}

type QualifTab = 'DECISIONS' | 'AUDIT_VAULT' | 'REQUALIF_90J' | 'RIGHTS';

export const QualificationModule: React.FC<QualificationModuleProps> = ({
  recruits,
  currentUser,
  parameters,
  lang,
  onSelectRecruit,
  onRefreshParent
}) => {
  const t = TRANSLATIONS[lang];
  const [activeTab, setActiveTab] = useState<QualifTab>('DECISIONS');

  // Modal Passeport Print (Phase 3B — source unique QualificationDecisionSnapshot)
  const [passportTarget, setPassportTarget] = useState<{
    recruit: Recruit;
    snapshotId?: string | null;
  } | null>(null);

  const openPassportFor = (recruit: Recruit, snapshotId?: string | null) => {
    setPassportTarget({ recruit, snapshotId: snapshotId ?? null });
  };

  useDemoFeatureListener((evt) => {
    if (!evt.isDemoMode) {
      setPassportTarget(null);
      return;
    }
    if (evt.action === 'CLOSE_PREVIEW') {
      setPassportTarget(null);
      return;
    }
    if (evt.featureId === 'qua-1') {
      setPassportTarget(null);
      setActiveTab('DECISIONS');
    } else if (evt.featureId === 'qua-2') {
      setActiveTab('AUDIT_VAULT');
      if (evt.action === 'OPEN_PREVIEW' || evt.action === 'RUN_ACTION') {
        const auto = recruits.find((r) => r.statut === 'QUALIFIE_AUTONOME') || recruits[0];
        if (auto) openPassportFor(auto);
      } else {
        setPassportTarget(null);
      }
    } else if (evt.featureId === 'qua-3') {
      setPassportTarget(null);
      setActiveTab('REQUALIF_90J');
    } else if (evt.featureId === 'qua-4') {
      setPassportTarget(null);
      setActiveTab('RIGHTS');
    } else {
      setPassportTarget(null);
    }
  });

  const handleRefresh = async () => {
    if (onRefreshParent) {
      await onRefreshParent();
    }
  };

  // KPIs Phase 3A : séparation stricte Parcours validé vs Qualification production vs Dossiers incomplets
  const resolvedList = recruits.map((r) => ({
    recruit: r,
    state: resolveRecruitLifecycleAndQualification(r)
  }));

  const countParcoursValides = resolvedList.filter(
    ({ state }) => state.parcoursStatut === 'PARCOURS_VALIDE'
  ).length;

  const countQualifiesProductionPhase3A = resolvedList.filter(
    ({ state }) => state.estQualifieeProductionPhase3A
  ).length;

  const countQualifiesHistoriques = resolvedList.filter(
    ({ state }) => state.estQualificationHistorique && state.estQualifieeProductionOuHistorique
  ).length;

  const countDossiersIncomplets = resolvedList.filter(
    ({ state }) =>
      state.qualificationProductionStatut === 'INCOMPLETE' ||
      state.qualificationProductionStatut === 'PRETE_POUR_DECISION' ||
      state.parcoursStatut === 'PARCOURS_VALIDATION_EN_ATTENTE' ||
      state.parcoursStatut === 'PARCOURS_A_COMPLETER'
  ).length;

  const countProlongation = resolvedList.filter(
    ({ state }) =>
      state.parcoursStatut === 'PROLONGATION' ||
      state.qualificationProductionStatut === 'NON_QUALIFIEE'
  ).length;

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-emerald-700 font-bold text-xs uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4" />
            <span>{L(lang, 'Étape 5 Métier LEONI QualiTrack — Phases 3A & 3B', 'Process Stage 5 — LEONI QualiTrack (Phases 3A & 3B)', 'المرحلة 5 — ليوني كواليتراك (المرحلتان 3A و 3B)')}</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5 mt-0.5">
            <Award className="w-6 h-6 text-emerald-600" />
            {t.navQualification}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {L(
              lang,
              'Séparation stricte entre parcours d’intégration validé et qualification production LEONI, visas de démonstration non authentifiés, instantanés de décision immuables et passeport A4 imprimable.',
              'Strict separation between validated integration pathway and LEONI production qualification, unauthenticated demo visas, immutable decision snapshots, and printable A4 passport.',
              'فصل صارم بين مسار الإدماج المصادق عليه وتأهيل الإنتاج، تأشيرات تجريبية غير مصادق عليها، لقطات قرار ثابتة وجواز A4 قابل للطباعة.'
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {passportTarget ? (
            <button
              type="button"
              onClick={() => openPassportFor(passportTarget.recruit, passportTarget.snapshotId)}
              className="min-h-[44px] px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>{L(lang, 'Consulter / Imprimer Passeport', 'View / Print Passport', 'معاينة / طباعة الجواز')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                const auto = recruits.find((r) => r.statut === 'QUALIFIE_AUTONOME') || recruits[0];
                if (auto) openPassportFor(auto);
              }}
              className="min-h-[44px] px-3.5 py-2 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4 text-blue-600" />
              <span>{L(lang, 'Passeport de Qualification', 'Qualification Passport', 'جواز التأهيل')}</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards (séparation stricte Parcours vs Qualification production) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* KPI 1: Parcours d'intégration validés */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <span className="text-slate-400 text-xs block font-semibold">
              {L(lang, 'Parcours Validés', 'Validated Pathways', 'المسارات المصادق عليها')}
            </span>
            <span className="text-lg font-black font-mono text-sky-800">{countParcoursValides}</span>
            <span className="text-[10px] text-slate-400 block">
              {L(lang, '≠ Qualification prod.', '≠ Prod. qualification', '≠ تأهيل الإنتاج')}
            </span>
          </div>
        </div>

        {/* KPI 2: Qualifiés Production LEONI */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <span className="text-slate-400 text-xs block font-semibold">
              {L(lang, 'Qualifiés Production', 'Production Qualified', 'المؤهلون للإنتاج')}
            </span>
            <span className="text-lg font-black font-mono text-emerald-800">
              {countQualifiesProductionPhase3A}
              {countQualifiesHistoriques > 0 && (
                <span className="text-xs font-semibold text-amber-700 ml-1.5">
                  (+{countQualifiesHistoriques} {L(lang, 'hist.', 'legacy', 'تاريخي')})
                </span>
              )}
            </span>
          </div>
        </div>

        {/* KPI 3: Dossiers incomplets / en attente */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <span className="text-slate-400 text-xs block font-semibold">
              {L(lang, 'Dossiers Incomplets / En Attente', 'Incomplete / Pending', 'ملفات غير مكتملة / قيد الانتظار')}
            </span>
            <span className="text-lg font-black font-mono text-amber-900">{countDossiersIncomplets}</span>
          </div>
        </div>

        {/* KPI 4: Prolongation / Non qualifiés */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <span className="text-slate-400 text-xs block font-semibold">
              {L(lang, 'Non Qualifiés / Prolongation', 'Not Qualified / Extension', 'غير مؤهلين / تمديد')}
            </span>
            <span className="text-lg font-black font-mono text-rose-800">{countProlongation}</span>
          </div>
        </div>
      </div>

      {/* Navigation entre les 4 onglets */}
      <div className="bg-white p-1.5 rounded-2xl border border-slate-200 shadow-2xs flex flex-wrap gap-1">
        <button
          type="button"
          onClick={() => setActiveTab('DECISIONS')}
          className={`min-h-[44px] flex-1 min-w-[200px] px-4 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activeTab === 'DECISIONS'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Award className="w-4 h-4" />
          <span>{t.qualifTabDecisions}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('AUDIT_VAULT')}
          className={`min-h-[44px] flex-1 min-w-[200px] px-4 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activeTab === 'AUDIT_VAULT'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <FolderLock className="w-4 h-4" />
          <span>{t.qualifTabAuditVault}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('REQUALIF_90J')}
          className={`min-h-[44px] flex-1 min-w-[200px] px-4 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activeTab === 'REQUALIF_90J'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <RotateCcw className="w-4 h-4" />
          <span>{t.qualifTabRequalif90J}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('RIGHTS')}
          className={`min-h-[44px] flex-1 min-w-[200px] px-4 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activeTab === 'RIGHTS'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Sliders className="w-4 h-4" />
          <span>{t.qualifTabRights}</span>
        </button>
      </div>

      {/* Contenu de l'onglet actif */}
      <div data-demo-target="qualif-content">
        {activeTab === 'DECISIONS' && (
          <QualificationDecisionTab
            recruits={recruits}
            currentUser={currentUser}
            parameters={parameters}
            lang={lang}
            onRefreshParent={handleRefresh}
            onOpenPassport={(rec, snapId) => openPassportFor(rec, snapId)}
            onSelectRecruit={onSelectRecruit}
          />
        )}

        {activeTab === 'AUDIT_VAULT' && (
          <AuditVaultTab
            recruits={recruits}
            currentUser={currentUser}
            lang={lang}
            onOpenPassport={(rec, snapId) => openPassportFor(rec, snapId)}
            onSelectRecruit={onSelectRecruit}
          />
        )}

        {activeTab === 'REQUALIF_90J' && (
          <Requalification90JTab
            recruits={recruits}
            currentUser={currentUser}
            lang={lang}
            onRefreshParent={handleRefresh}
            onSelectRecruit={onSelectRecruit}
          />
        )}

        {activeTab === 'RIGHTS' && (
          <ValidationRightsTab
            currentUser={currentUser}
            lang={lang}
            onRefreshParent={handleRefresh}
          />
        )}
      </div>

      {/* Modal Passeport Imprimable (Phase 3B) */}
      {passportTarget && (
        <Suspense
          fallback={
            <div role="status" className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center text-white text-sm font-semibold">
              {L(lang, 'Chargement du passeport de qualification...', 'Loading qualification passport...', 'جارٍ تحميل جواز التأهيل...')}
            </div>
          }
        >
          <PassportQualificationPrintModal
            isOpen={Boolean(passportTarget)}
            onClose={() => setPassportTarget(null)}
            recruit={passportTarget.recruit}
            initialSnapshotId={passportTarget.snapshotId}
            currentUser={currentUser}
            lang={lang}
          />
        </Suspense>
      )}
    </div>
  );
};
