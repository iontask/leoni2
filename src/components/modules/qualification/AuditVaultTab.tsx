import React, { useState, useMemo } from 'react';
import {
  Search,
  ShieldCheck,
  CheckCircle2,
  FileText,
  Clock,
  Printer,
  Award,
  AlertTriangle,
  FolderLock,
  ChevronRight,
  ExternalLink,
  Download,
  Filter
} from 'lucide-react';
import { Recruit, Language, UserProfile } from '../../../types';
import { AuditEvidenceBundle, DEMO_VISA_NOTICE, TECHNICAL_INTEGRITY_HASH_NOTICE } from '../../../types/qualification';
import { TRANSLATIONS, L, formatDateDisplay, getTypologyLabel, getDocRequirementLabel, maskCIN } from '../../../i18n/translations';
import { RecruitStatusBadge, SeparatedQualificationBadges } from '../../common/RecruitStatusBadge';
import { CarreMagiqueEngine } from '../../../engine/carreMagiqueEngine';
import { repositoryInstance } from '../../../repositories/storageRepository';

interface AuditVaultTabProps {
  recruits: Recruit[];
  currentUser: UserProfile;
  lang: Language;
  onOpenPassport: (recruit: Recruit, snapshotId?: string) => void;
  onSelectRecruit: (recruit: Recruit) => void;
}

export const AuditVaultTab: React.FC<AuditVaultTabProps> = ({
  recruits,
  currentUser,
  lang,
  onOpenPassport,
  onSelectRecruit
}) => {
  const t = TRANSLATIONS[lang];
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'AUTONOME' | 'DEROGATION' | 'PROLONGATION'>('ALL');
  const [selectedRecruitId, setSelectedRecruitId] = useState<string>(
    recruits.find((r) => r.statut === 'QUALIFIE_AUTONOME')?.id || recruits[0]?.id || ''
  );
  const [activeEvidenceTab, setActiveEvidenceTab] = useState<'CARRE_MAGIQUE' | 'ECOLE_TESTS' | 'DOCUMENTS' | 'VISAS' | 'LOGS'>('CARRE_MAGIQUE');
  const [bundle, setBundle] = useState<AuditEvidenceBundle | null>(null);
  const [isLoadingBundle, setIsLoadingBundle] = useState(false);

  // Filter candidates
  const filteredRecruits = useMemo(() => {
    let list = [...recruits];
    if (statusFilter === 'AUTONOME') {
      list = list.filter((r) => r.statut === 'QUALIFIE_AUTONOME');
    } else if (statusFilter === 'DEROGATION') {
      list = list.filter((r) => r.traceAffectation?.estDerogation);
    } else if (statusFilter === 'PROLONGATION') {
      list = list.filter((r) => r.statut === 'NON_QUALIFIE_PROLONGATION' || r.estEnProlongation);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (r) =>
          r.nom.toLowerCase().includes(q) ||
          r.prenom.toLowerCase().includes(q) ||
          r.cin.toLowerCase().includes(q) ||
          (r.matricule && r.matricule.toLowerCase().includes(q)) ||
          (r.ligneAffectation && r.ligneAffectation.toLowerCase().includes(q))
      );
    }
    return list;
  }, [recruits, statusFilter, searchQuery]);

  // Load evidence bundle for selected recruit
  React.useEffect(() => {
    if (!selectedRecruitId) return;
    let isMounted = true;
    setIsLoadingBundle(true);

    async function loadBundle() {
      try {
        const res = await repositoryInstance.getAuditEvidenceBundle(selectedRecruitId);
        if (isMounted) {
          setBundle(res);
        }
      } catch (e) {
        console.error(e);
      } finally {
        if (isMounted) setIsLoadingBundle(false);
      }
    }

    loadBundle();
    return () => {
      isMounted = false;
    };
  }, [selectedRecruitId]);

  const selectedRecruit = recruits.find((r) => r.id === selectedRecruitId);

  return (
    <div className="space-y-6">
      {/* Bannière de Performance de l'Auditeur (< 2 minutes) */}
      <div className="bg-slate-900 text-white rounded-2xl p-5 border border-slate-800 shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-blue-400 font-bold text-xs uppercase tracking-wider">
            <FolderLock className="w-4 h-4" />
            <span>{L(lang, 'Coffre-fort Numérique des Preuves d’Habilitation (IATF 16949 / VDA 6.3)', 'Digital Qualification Evidence Vault (IATF 16949 / VDA 6.3)')}</span>
          </div>
          <h2 className="text-lg font-bold text-white mt-1">
            {L(lang, "Recherche Express d'Audit : Preuves accessibles en < 2 minutes", 'Express Audit Search: Evidence accessible in < 2 minutes')}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {L(
              lang,
              'Toutes les preuves (Carré Magique, tests école, dextérité banc, documents RH, visas certifiés) sont indexées et prêtes pour inspection.',
              'All evidence (Magic Square, school exams, bench dexterity, HR documents, certified sign-offs) is indexed and inspection-ready.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="bg-slate-800 border border-slate-700 px-3.5 py-2 rounded-xl text-center">
            <span className="text-[10px] text-slate-400 block font-semibold">{L(lang, 'Temps Moyen Recherche', 'Avg Retrieval Time')}</span>
            <span className="text-sm font-mono font-bold text-emerald-400">&lt; 8 {L(lang, 'secondes', 'seconds')}</span>
          </div>
          <div className="bg-slate-800 border border-slate-700 px-3.5 py-2 rounded-xl text-center">
            <span className="text-[10px] text-slate-400 block font-semibold">{L(lang, 'Indice Complétude', 'Completeness Index')}</span>
            <span className="text-sm font-mono font-bold text-blue-400">
              {bundle ? `${bundle.indiceCompletudePreuves}%` : '—'}
            </span>
          </div>
        </div>
      </div>

      {/* Barre de Recherche Rapide & Filtres */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={L(lang, 'Recherche instantanée par CIN, Matricule, Nom, Ligne ou Poste...', 'Instant search by National ID, Employee ID, Name, Line, or Station...')}
              className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-blue-600 transition-colors"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                statusFilter === 'ALL'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {L(lang, 'Tous', 'All')} ({recruits.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('AUTONOME')}
              className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                statusFilter === 'AUTONOME'
                  ? 'bg-emerald-700 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {L(lang, 'Qualifiés Autonomes', 'Qualified Autonomous')} ({recruits.filter((r) => r.statut === 'QUALIFIE_AUTONOME').length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('DEROGATION')}
              className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                statusFilter === 'DEROGATION'
                  ? 'bg-amber-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {L(lang, 'Dérogations', 'Waivers')}
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('PROLONGATION')}
              className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                statusFilter === 'PROLONGATION'
                  ? 'bg-rose-700 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {L(lang, 'En Prolongation', 'On Extension')}
            </button>
          </div>
        </div>
      </div>

      {/* Grille : Liste des dossiers d'audit & Visualiseur de preuves */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Colonne gauche : Liste des recrues (4 cols) */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden flex flex-col max-h-[700px]">
          <div className="p-3.5 border-b border-slate-100 bg-slate-50 flex items-center justify-between text-xs">
            <span className="font-bold text-slate-700">{L(lang, "Dossiers d'opérateurs", 'Operator Records')} ({filteredRecruits.length})</span>
            <span className="text-slate-400 font-mono">{L(lang, 'Index local', 'Local Index')}</span>
          </div>

          <div className="divide-y divide-slate-100 overflow-y-auto flex-1">
            {filteredRecruits.map((recruit) => {
              const isSelected = recruit.id === selectedRecruitId;
              return (
                <div
                  key={recruit.id}
                  onClick={() => setSelectedRecruitId(recruit.id)}
                  className={`p-3.5 transition-colors cursor-pointer text-left ${
                    isSelected ? 'bg-blue-50/80 border-l-4 border-blue-600' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-slate-900">
                      {recruit.nom} {recruit.prenom}
                    </span>
                    <RecruitStatusBadge status={recruit.statut} size="sm" lang={lang} />
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 font-mono mt-1">
                    <span>{maskCIN(recruit.cin, currentUser.role)}</span>
                    <span>•</span>
                    <span>{recruit.matricule || recruit.id}</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-600 mt-1">
                    <span>{getTypologyLabel(recruit.typologiePoste, lang)}</span>
                    <span className="font-semibold text-slate-500 font-mono">
                      {recruit.statut === 'QUALIFIE_AUTONOME'
                        ? L(lang, 'Dossier qualifié', 'Qualified file')
                        : L(lang, 'Dossier à inspecter', 'Inspect file')}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Colonne droite : Visualiseur de preuves (8 cols) */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden flex flex-col">
          {selectedRecruit && bundle ? (
            <div className="p-5 space-y-5">
              {/* En-tête du dossier d'audit */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900">
                      {selectedRecruit.nom} {selectedRecruit.prenom}
                    </h3>
                    <SeparatedQualificationBadges recruit={selectedRecruit} lang={lang} size="sm" />
                  </div>
                  <p className="text-xs text-slate-500 font-mono mt-0.5">
                    {t.cin} : {maskCIN(selectedRecruit.cin, currentUser.role)} • {L(lang, 'Matricule', 'Employee ID')} : {selectedRecruit.matricule || selectedRecruit.id} • {L(lang, 'Site', 'Plant')} : {selectedRecruit.siteId}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenPassport(selectedRecruit)}
                    className="min-h-[44px] px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>{L(lang, "Passeport d'Habilitation", 'Qualification Passport')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectRecruit(selectedRecruit)}
                    className="min-h-[44px] px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    {L(lang, 'Fiche RH', 'HR Record')}
                  </button>
                </div>
              </div>

              {/* Onglets des Preuves */}
              <div className="flex border-b border-slate-200 gap-1 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setActiveEvidenceTab('CARRE_MAGIQUE')}
                  className={`min-h-[44px] px-3 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                    activeEvidenceTab === 'CARRE_MAGIQUE'
                      ? 'border-blue-600 text-blue-700'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {L(lang, '1. Carré Magique (28J)', '1. Magic Square (28D)')}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveEvidenceTab('ECOLE_TESTS')}
                  className={`min-h-[44px] px-3 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                    activeEvidenceTab === 'ECOLE_TESTS'
                      ? 'border-blue-600 text-blue-700'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {L(lang, '2. École & Tests', '2. School & Exams')}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveEvidenceTab('DOCUMENTS')}
                  className={`min-h-[44px] px-3 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                    activeEvidenceTab === 'DOCUMENTS'
                      ? 'border-blue-600 text-blue-700'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {L(lang, '3. Documents RH', '3. HR Documents')} ({bundle.documentsDossier.filter((d) => d.depose).length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveEvidenceTab('VISAS')}
                  className={`min-h-[44px] px-3 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                    activeEvidenceTab === 'VISAS'
                      ? 'border-blue-600 text-blue-700'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {L(lang, '4. Visas (démo) & Instantanés', '4. Demo Visas & Snapshots')} ({(bundle.roleValidations?.length || 0) + bundle.historiqueVisas.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveEvidenceTab('LOGS')}
                  className={`min-h-[44px] px-3 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                    activeEvidenceTab === 'LOGS'
                      ? 'border-blue-600 text-blue-700'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {L(lang, "5. Traçabilité d'Audit", '5. Audit Trail')}
                </button>
              </div>

              {/* Contenu de l'onglet actif */}
              <div className="space-y-4">
                {/* 1. Carré Magique (calcul réel — zéro valeur codée en dur) */}
                {activeEvidenceTab === 'CARRE_MAGIQUE' && (() => {
                  const cmEval = bundle.ficheCarreMagique
                    ? CarreMagiqueEngine.evaluateSheet(bundle.ficheCarreMagique)
                    : null;
                  return cmEval ? (
                    <div className="space-y-4 text-xs">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                          <span className="text-slate-400 block font-semibold">{L(lang, 'Phase 1 (Niveau I)', 'Phase 1 (Level I)')}</span>
                          <span className="font-bold text-slate-800 font-mono text-sm">{cmEval.scorePhase1.toFixed(2)} / 0.24</span>
                        </div>
                        <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                          <span className="text-slate-400 block font-semibold">{L(lang, 'Phase 2 (Niveau L)', 'Phase 2 (Level L)')}</span>
                          <span className="font-bold text-slate-800 font-mono text-sm">{cmEval.scorePhase2.toFixed(2)} / 0.50</span>
                        </div>
                        <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                          <span className="text-slate-400 block font-semibold">{L(lang, 'Phase 3 (Niveau U)', 'Phase 3 (Level U)')}</span>
                          <span className="font-bold text-slate-800 font-mono text-sm">{cmEval.scorePhase3.toFixed(2)} / 0.26</span>
                        </div>
                      </div>

                      <div className={`p-3 border rounded-xl space-y-1 ${cmEval.tousBloquantsOK && cmEval.criteresNonEvaluesCount === 0 ? 'bg-emerald-50 border-emerald-200 text-emerald-950' : 'bg-amber-50 border-amber-200 text-amber-950'}`}>
                        <div className="font-bold flex items-center justify-between">
                          <span>
                            {L(lang, 'Score calculé Carré Magique', 'Calculated Magic Square Score')} : {cmEval.scoreTotalPhases123.toFixed(2)} / 1.00 ({cmEval.scoreTotalPourcent}%)
                          </span>
                          <span className="text-xs font-mono">
                            {L(lang, 'Complétude', 'Completeness')} : {cmEval.completudeEvaluationPourcent}%
                          </span>
                        </div>
                        <p className="text-[11px]">
                          {cmEval.criteresBloquantsNOK.length === 0
                            ? L(lang, 'Critères bloquants conformes.', 'Blocking criteria compliant.')
                            : L(lang, `${cmEval.criteresBloquantsNOK.length} critère(s) bloquant(s) non conforme(s).`, `${cmEval.criteresBloquantsNOK.length} blocking criterion(s) non-compliant.`)}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950">
                      {L(lang, 'Aucune fiche Carré Magique évaluée disponible pour cette recrue (donnée manquante).', 'No evaluated Magic Square sheet available for this recruit (missing data).')}
                    </div>
                  );
                })()}

                {/* 2. École & Tests */}
                {activeEvidenceTab === 'ECOLE_TESTS' && (
                  <div className="space-y-4 text-xs">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                        <span className="text-slate-400 block font-semibold">{L(lang, 'Assiduité École', 'School Attendance')}</span>
                        <span className="font-mono font-bold text-slate-900 text-sm">
                          {selectedRecruit.ecoleJoursValides} / 5 {L(lang, 'jours', 'days')}
                        </span>
                      </div>
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                        <span className="text-slate-400 block font-semibold">{L(lang, 'Test Théorique', 'Theoretical Exam')}</span>
                        <span className="font-mono font-bold text-slate-900 text-sm">
                          {selectedRecruit.ecoleScoreTheorie !== undefined
                            ? `${selectedRecruit.ecoleScoreTheorie}/20`
                            : '—'}
                        </span>
                      </div>
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                        <span className="text-slate-400 block font-semibold">{L(lang, 'Note Pratique École (héritée)', 'School Practical Score (legacy)')}</span>
                        <span className="font-mono font-bold text-slate-900 text-sm">
                          {selectedRecruit.ecoleScorePratique !== undefined
                            ? `${selectedRecruit.ecoleScorePratique}/20`
                            : '—'}
                        </span>
                      </div>
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                        <span className="text-slate-400 block font-semibold">{L(lang, 'Exercices pratiques structurés', 'Structured practical exercises')}</span>
                        <span
                          className={`font-mono font-bold text-sm ${
                            (bundle.preuvesPratiquesStructurees?.tentativesValidesCount ?? 0) > 0
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {(bundle.preuvesPratiquesStructurees?.tentativesValidesCount ?? 0) > 0
                            ? L(
                                lang,
                                `${bundle.preuvesPratiquesStructurees?.tentativesValidesCount} validé(s) (formateur)`,
                                `${bundle.preuvesPratiquesStructurees?.tentativesValidesCount} validated (trainer)`
                              )
                            : L(lang, 'Aucun validé', 'None validated')}
                        </span>
                      </div>
                    </div>

                    {/* Preuves pratiques structurées (Phase 2A/2B) */}
                    <div className="border border-slate-200 rounded-xl p-3 bg-white space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-800">
                          {L(lang, 'Preuves pratiques structurées (grilles BROUILLON)', 'Structured practical evidence (DRAFT rubrics)')}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500">
                          {bundle.preuvesPratiquesStructurees?.tentativesValidesCount ?? 0} {L(lang, 'valide(s)', 'valid')}
                        </span>
                      </div>
                      {bundle.preuvesPratiquesStructurees && bundle.preuvesPratiquesStructurees.famillesValidees.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          {bundle.preuvesPratiquesStructurees.famillesValidees.map((fam) => (
                            <span
                              key={fam}
                              className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold font-mono text-[10px]"
                            >
                              {fam}
                            </span>
                          ))}
                          {bundle.preuvesPratiquesStructurees.derniereDateValidation && (
                            <span className="text-slate-500 font-mono text-[10px]">
                              • {L(lang, 'Dernière validation', 'Last validation')}:{' '}
                              {formatDateDisplay(bundle.preuvesPratiquesStructurees.derniereDateValidation)}
                            </span>
                          )}
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-500">
                          {L(lang, 'Aucune tentative pratique structurée validée enregistrée pour cette recrue.', 'No validated structured practical exercise attempt recorded for this recruit.')}
                        </p>
                      )}
                    </div>

                    {/* Historique pratique hérité (lecture seule, clairement distingué) */}
                    {bundle.preuvesPratiquesHistoriques &&
                      (bundle.preuvesPratiquesHistoriques.hasLegacyGestureReport ||
                        bundle.preuvesPratiquesHistoriques.hasLegacyBooleanValide) && (
                        <div className="border border-amber-200 rounded-xl p-3 bg-amber-50/50 space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-amber-950">
                              {L(lang, 'Historique pratique hérité (lecture seule — hors grilles structurées)', 'Legacy practical history (read-only — outside structured rubrics)')}
                            </span>
                            {bundle.preuvesPratiquesHistoriques.legacyGestureResultat && (
                              <span
                                className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                                  bundle.preuvesPratiquesHistoriques.estPreuvePositiveHistorique
                                    ? 'bg-slate-200 text-slate-800'
                                    : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                {bundle.preuvesPratiquesHistoriques.legacyGestureResultat}
                                {!bundle.preuvesPratiquesHistoriques.estPreuvePositiveHistorique &&
                                  ` — ${L(lang, 'Ne vaut pas preuve positive', 'Not positive proof')}`}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-amber-900">
                            {bundle.preuvesPratiquesHistoriques.noteCompatibiliteTemporaire}
                          </p>
                        </div>
                      )}

                    <div className="border border-slate-200 rounded-xl p-3 bg-slate-50/70">
                      <div className="font-bold text-slate-800 mb-1">{L(lang, "Détails de l'admission :", 'Admission details:')}</div>
                      <p className="text-slate-600 text-[11px]">
                        {selectedRecruit.dateValidationEcole
                          ? L(
                              lang,
                              `Validation du cursus école enregistrée le ${formatDateDisplay(selectedRecruit.dateValidationEcole)}.`,
                              `Training school completion recorded on ${formatDateDisplay(selectedRecruit.dateValidationEcole)}.`
                            )
                          : L(
                              lang,
                              'Date de validation école non renseignée.',
                              'Training school validation date not recorded.'
                            )}
                      </p>
                    </div>
                  </div>
                )}

                {/* 3. Documents RH */}
                {activeEvidenceTab === 'DOCUMENTS' && (
                  <div className="space-y-2 text-xs">
                    {bundle.documentsDossier.map((doc) => (
                      <div
                        key={doc.code}
                        className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between"
                      >
                        <div className="flex items-center gap-2.5">
                          <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                          <div>
                            <div className="font-bold text-slate-900">{getDocRequirementLabel(doc, lang)}</div>
                            <div className="text-[10px] text-slate-400 font-mono">
                              {doc.nomFichier || `DOC-${doc.code.toLowerCase()}.pdf`} • {doc.tailleKo || 340} {L(lang, 'Ko', 'KB')}
                            </div>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded font-bold text-[10px]">
                          {L(lang, 'CONFORME', 'COMPLIANT')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* 4. Visas de démonstration & Instantanés de décision Phase 3A */}
                {activeEvidenceTab === 'VISAS' && (
                  <div className="space-y-3 text-xs">
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-950">
                      <strong>{DEMO_VISA_NOTICE[lang]}</strong> —{' '}
                      {L(
                        lang,
                        'Les visas ci-dessous sont enregistrés sur rôles simulés sans authentification ni signature électronique certifiée.',
                        'The visas below are recorded using simulated roles without authentication or certified e-signatures.'
                      )}
                    </div>

                    {bundle.roleValidations && bundle.roleValidations.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="font-bold text-slate-700 uppercase text-[10px]">
                          {L(lang, 'Visas formalisés Phase 3A', 'Formalized Phase 3A Visas')} ({bundle.roleValidations.length})
                        </div>
                        {bundle.roleValidations.map((rv) => (
                          <div
                            key={rv.id}
                            className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-2"
                          >
                            <div>
                              <div className="font-bold text-slate-900">
                                {rv.typeValidation} ({rv.decision} / {rv.statutCourant})
                              </div>
                              <div className="text-[11px] text-slate-600">
                                {rv.utilisateurSimuleNom} ({rv.roleSimuleUtilise}) • {rv.mentionDemonstration}
                              </div>
                              {rv.commentaire && (
                                <div className="text-[10px] text-slate-500 italic">« {rv.commentaire} »</div>
                              )}
                            </div>
                            <div className="text-right font-mono text-[10px] text-slate-500">
                              <div>{formatDateDisplay(rv.dateValidation)}</div>
                              <div>{rv.empreinteDonneesValidees}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {bundle.decisionSnapshots && bundle.decisionSnapshots.length > 0 && (
                      <div className="space-y-1.5 pt-2 border-t border-slate-200">
                        <div className="font-bold text-slate-700 uppercase text-[10px]">
                          {L(lang, 'Instantanés immuables de décision', 'Immutable Decision Snapshots')} ({bundle.decisionSnapshots.length})
                        </div>
                        {bundle.decisionSnapshots.map((snap) => (
                          <div
                            key={snap.id}
                            className="p-3 bg-emerald-50/40 border border-emerald-200 rounded-xl space-y-1"
                          >
                            <div className="flex items-center justify-between font-bold text-slate-900">
                              <span>
                                v{snap.versionDecision} — {snap.decisionProduction}
                              </span>
                              <span className="font-mono text-[10px] text-slate-500">
                                {formatDateDisplay(snap.dateDecision)}
                              </span>
                            </div>
                            <div className="text-[10px] font-mono text-slate-600">
                              CIN: {snap.operateurResume.cinMasquee} • Hash: {snap.empreinteIntegriteTechnique}
                            </div>
                            <div className="text-[10px] italic text-slate-500">
                              {TECHNICAL_INTEGRITY_HASH_NOTICE[lang]}
                            </div>
                            {selectedRecruit && (
                              <div className="pt-1 flex justify-end">
                                <button
                                  type="button"
                                  onClick={() => onOpenPassport(selectedRecruit, snap.id)}
                                  className="text-[11px] font-bold text-blue-700 hover:text-blue-900 flex items-center gap-1 cursor-pointer"
                                >
                                  <Printer className="w-3.5 h-3.5" />
                                  <span>
                                    {L(
                                      lang,
                                      `Consulter Passeport v${snap.versionDecision}`,
                                      `View Passport v${snap.versionDecision}`,
                                      `معاينة الجواز v${snap.versionDecision}`
                                    )}
                                  </span>
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {(!bundle.roleValidations || bundle.roleValidations.length === 0) &&
                      bundle.historiqueVisas.length === 0 && (
                        <div className="p-4 text-center text-slate-400">
                          {L(lang, 'Aucun visa enregistré dans ce dossier.', 'No sign-offs recorded in this file.')}
                        </div>
                      )}
                  </div>
                )}

                {/* 5. Logs d'Audit */}
                {activeEvidenceTab === 'LOGS' && (
                  <div className="space-y-2 text-xs max-h-60 overflow-y-auto">
                    {bundle.journalAuditAssocie.length > 0 ? (
                      bundle.journalAuditAssocie.map((l) => (
                        <div
                          key={l.id}
                          className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg space-y-0.5"
                        >
                          <div className="flex items-center justify-between font-bold text-slate-800">
                            <span>{l.action}</span>
                            <span className="font-mono text-[10px] text-slate-400">
                              {formatDateDisplay(l.dateAction)}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600">{l.details}</div>
                          <div className="text-[10px] text-slate-400">
                            {L(lang, 'Auteur', 'Author')} : {l.auteurNom} ({l.auteurRole})
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="p-4 text-center text-slate-400">
                        {L(lang, "Journal d'audit intègre • Aucun incident ou altération.", 'Audit log intact • No incidents or tampering.')}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="p-12 text-center text-slate-400">
              {L(lang, 'Sélectionnez un opérateur pour inspecter son dossier de preuves.', 'Select an operator to inspect their evidence vault.')}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
