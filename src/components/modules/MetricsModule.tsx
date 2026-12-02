/**
 * LEONI QualiTrack - Module 7 : Indicateurs et Tableaux de Bord
 * Moteur de calculs unique : Un même indicateur affiche la même valeur sur tous les écrans.
 * 
 * Vues :
 * - Formateur (« Ma journée »)
 * - Responsable de Production (« Mes recrues, niveaux, écarts »)
 * - Direction et DRH (« Vue consolidée par site, groupe et période »)
 * 
 * Règles strictes :
 * - Cinq indicateurs maximum en haut de page, détails dessous.
 * - Un clic sur un chiffre ouvre la liste des personnes concernées.
 * - Export PDF et CSV.
 * - Aucun chiffre fictif de turnover (8-9%) ou difficultés en dur.
 */

import React, { useState, useEffect } from 'react';
import {
  BarChart3,
  Printer,
  Download,
  Calendar,
  Building2,
  Users,
  Factory,
  ShieldCheck,
  Award,
  Layers,
  Smile
} from 'lucide-react';
import { Recruit, SystemParameter, Language, UserProfile, SchoolGroup, SchoolAttendanceRecord } from '../../types';
import { CarreMagiqueSheet } from '../../types/carreMagique';
import {
  ConsolidatedDashboardData,
  DepartureRecord,
  DrilldownTarget,
  MetricsDashboardView,
  OperatorSatisfactionSurvey
} from '../../types/metrics';
import { TRANSLATIONS, L } from '../../i18n/translations';
import { serializeCsv } from '../../utils/csvUtils';
import { MetricsEngine } from '../../engine/metrics';
import { repositoryInstance } from '../../repositories/storageRepository';
import { TrainerViewTab } from './metrics/TrainerViewTab';
import { ProductionViewTab } from './metrics/ProductionViewTab';
import { DirectionViewTab } from './metrics/DirectionViewTab';
import { MetricDrilldownModal } from './metrics/MetricDrilldownModal';
import { useDemoFeatureListener } from '../../utils/demoBridge';

interface MetricsModuleProps {
  recruits: Recruit[];
  parameters: SystemParameter[];
  currentUser: UserProfile;
  siteName: string;
  lang: Language;
  onSelectRecruit: (recruit: Recruit) => void;
}

export const MetricsModule: React.FC<MetricsModuleProps> = ({
  recruits,
  parameters,
  currentUser,
  siteName,
  lang,
  onSelectRecruit
}) => {
  const t = TRANSLATIONS[lang];

  // Déterminer la vue par défaut selon le rôle connecté
  const getDefaultView = (): MetricsDashboardView => {
    if (currentUser.role === 'FORMATEUR_TERRAIN' || currentUser.role === 'FORMATEUR_ECOLE') {
      return 'FORMATEUR';
    }
    if (currentUser.role === 'RESPONSABLE_PRODUCTION' || currentUser.role === 'SHIFT_LEADER' || currentUser.role === 'QUALITE') {
      return 'PRODUCTION';
    }
    return 'DIRECTION';
  };

  const [activeView, setActiveView] = useState<MetricsDashboardView>(getDefaultView());
  const [selectedPeriod, setSelectedPeriod] = useState<string>('MOIS');
  const [groups, setGroups] = useState<SchoolGroup[]>([]);
  const [attendance, setAttendance] = useState<SchoolAttendanceRecord[]>([]);
  const [departures, setDepartures] = useState<DepartureRecord[]>([]);
  const [surveys, setSurveys] = useState<OperatorSatisfactionSurvey[]>([]);
  const [sheets, setSheets] = useState<Record<string, CarreMagiqueSheet>>({});
  const [isLoading, setIsLoading] = useState(true);

  // Drilldown modal state
  const [drilldownTarget, setDrilldownTarget] = useState<DrilldownTarget | null>(null);

  useDemoFeatureListener((evt) => {
    if (!evt.isDemoMode) {
      setDrilldownTarget(null);
      return;
    }
    if (evt.action === 'CLOSE_PREVIEW') {
      setDrilldownTarget(null);
      return;
    }
    if (evt.featureId === 'ind-1') {
      setDrilldownTarget(null);
      setActiveView('PRODUCTION');
    } else if (evt.featureId === 'ind-2' || evt.featureId === 'cls-2') {
      setDrilldownTarget(null);
      setActiveView('DIRECTION');
    } else if (evt.featureId === 'ind-3') {
      setActiveView('DIRECTION');
      const activeList = recruits.filter((r) => !r.estArchive);
      setDrilldownTarget({
        titre: L(
          lang,
          'Drilldown KPI — Opérateurs Actifs du Site',
          'KPI Drilldown — Active Plant Operators',
          'تفاصيل المؤشر — العاملون النشطون بالموقع'
        ),
        description: L(
          lang,
          'Liste nominative instantanée liée au moteur unique de calcul KPI (exportable CSV).',
          'Instant named operator roster linked to the single-source KPI engine (CSV exportable).',
          'قائمة اسمية فورية مرتبطة بمحرك المؤشرات الموحد.'
        ),
        recrues: activeList
      });
    } else {
      setDrilldownTarget(null);
    }
  });

  // Charger les données périphériques pour le moteur unique
  useEffect(() => {
    let isMounted = true;
    async function loadData() {
      try {
        const [grps, att, deps, survs] = await Promise.all([
          repositoryInstance.getAllGroups(),
          repositoryInstance.getAttendance('grp-01'),
          repositoryInstance.getAllDepartures(),
          repositoryInstance.getAllSatisfactionSurveys()
        ]);
        const cmSheets = repositoryInstance.getAllCarreMagiqueSheets();

        if (isMounted) {
          setGroups(grps);
          setAttendance(att);
          setDepartures(deps);
          setSurveys(survs);
          setSheets(cmSheets);
          setIsLoading(false);
        }
      } catch (e) {
        console.error(e);
        if (isMounted) setIsLoading(false);
      }
    }
    loadData();
    return () => {
      isMounted = false;
    };
  }, []);

  // Calcul unique et certifié via MetricsEngine
  const consolidatedData: ConsolidatedDashboardData = MetricsEngine.getConsolidatedData(
    recruits,
    sheets,
    departures,
    surveys,
    groups,
    attendance
  );

  // Export PDF (Print)
  const handleExportPDF = () => {
    window.print();
  };

  // Export CSV Global du Tableau de Bord
  const handleExportCSV = () => {
    const insuffLabel = L(lang, 'Données insuffisantes', 'Insufficient data', 'بيانات غير كافية');
    const fmtVal = (v: number | null, suffix: string, prefix = '') =>
      v !== null ? `${prefix}${v}${suffix}` : insuffLabel;

    const rows = [
      [
        L(lang, 'INDICATEUR', 'INDICATOR'),
        L(lang, 'VALEUR', 'VALUE'),
        L(lang, 'UNITE_PERIMETRE', 'UNIT_SCOPE'),
        L(lang, 'DATE_EXPORT', 'EXPORT_DATE')
      ],
      [L(lang, 'Personnes en formation à l’instant (Total)', 'People currently in training (Total)'), consolidatedData.enFormationALInstant.total, L(lang, 'personnes', 'people'), new Date().toISOString()],
      [L(lang, 'En école de formation (5j)', 'In training school (5d)'), consolidatedData.enFormationALInstant.enEcole, L(lang, 'personnes', 'people'), new Date().toISOString()],
      [L(lang, 'En apprentissage au poste (28j)', 'On-the-job training (28d)'), consolidatedData.enFormationALInstant.enPoste, L(lang, 'personnes', 'people'), new Date().toISOString()],
      [L(lang, 'En prolongation', 'Under extension'), consolidatedData.enFormationALInstant.enProlongation, L(lang, 'personnes', 'people'), new Date().toISOString()],
      [L(lang, 'Validations à 5 jours (École)', '5-Day School Validations'), consolidatedData.validations5JoursTotal, L(lang, 'opérateurs admis', 'passed operators'), new Date().toISOString()],
      [L(lang, 'Validations à 28 jours (Autonomes)', '28-Day Validations (Autonomous)'), consolidatedData.validations28JoursTotal, L(lang, 'opérateurs autonomes', 'autonomous operators'), new Date().toISOString()],
      [L(lang, 'Désistements et départs réels', 'Actual dropouts & departures'), consolidatedData.departsTotal, L(lang, 'personnes', 'people'), new Date().toISOString()],
      [L(lang, 'Affectations en ligne réalisées', 'Completed line assignments'), consolidatedData.affectationsTotal, L(lang, 'opérateurs affectés', 'assigned operators'), new Date().toISOString()],
      [L(lang, 'Personnes restantes dans les 28 jours', 'Operators remaining in 28-day window'), consolidatedData.personnesRestantes28J.totalRestants, L(lang, 'opérateurs au poste', 'operators at station'), new Date().toISOString()],
      [L(lang, 'Total défauts déclarés en formation', 'Total defects logged in training'), consolidatedData.totalDefautsObserves, L(lang, 'défauts suivis 100%', '100%-tracked defects'), new Date().toISOString()],
      [L(lang, 'Taux de présence global', 'Overall attendance rate'), fmtVal(consolidatedData.tauxPresenceGlobalPourcent, '%'), L(lang, 'assiduité', 'attendance'), new Date().toISOString()],
      [L(lang, 'Moyenne note théorique école', 'Average school theory score'), fmtVal(consolidatedData.moyenneNoteTheorieSur20, '/20'), L(lang, 'note théorique (/20)', 'theory score (/20)'), new Date().toISOString()],
      [L(lang, 'Moyenne note pratique école', 'Average school practical score'), fmtVal(consolidatedData.moyenneNotePratiqueSur20, '/20'), L(lang, 'note pratique (/20)', 'practical score (/20)'), new Date().toISOString()],
      [L(lang, 'Moyenne score Carré Magique (échelle graduée)', 'Average Magic Square score (graded scale)'), fmtVal(consolidatedData.moyenneScoreCarreMagiquePourcent, '%'), L(lang, 'échelle provisoire %', 'provisional scale %'), new Date().toISOString()],
      [L(lang, 'Satisfaction globale opérateurs', 'Overall operator satisfaction'), fmtVal(consolidatedData.satisfactionGlobaleSur5, '/5'), L(lang, 'enquête apprenants', 'trainee survey'), new Date().toISOString()],
      [L(lang, 'NPS recommandation', 'Recommendation NPS'), consolidatedData.recommandationNPSMoyen !== null ? `+${Math.round(consolidatedData.recommandationNPSMoyen * 10)}` : insuffLabel, L(lang, 'score NPS', 'NPS score'), new Date().toISOString()]
    ];

    const csvContent = serializeCsv(
      rows[0].map((c) => String(c)),
      rows.slice(1),
      {
        delimiter: ';',
        includeBom: true,
        columnRoles: ['text', 'text', 'text', 'date_iso']
      }
    );

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `leoni_kpis_${siteName.replace(/[^a-zA-Z0-9]/g, '_')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Barre Supérieure du Module 7 */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-blue-700 font-bold text-xs uppercase tracking-wider">
            <BarChart3 className="w-4 h-4" />
            <span>
              {L(
                lang,
                'Étape 7 Métier LEONI QualiTrack • Module de Calculs Unique',
                'Process Stage 7 — LEONI QualiTrack • Single Metrics Engine',
                'المرحلة 7 — محرك المؤشرات الموحد'
              )}
            </span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5 mt-0.5">
            {t.navIndicateurs}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {L(
              lang,
              'Tableau de bord consolidé (source unique) pour :',
              'Single-source consolidated KPI dashboard for:',
              'لوحة قيادة موحدة (مصدر وحيد) للموقع:'
            )}{' '}
            <strong className="text-slate-800">{siteName}</strong>.
          </p>
        </div>

        {/* Contrôles : Période, Export PDF & Export CSV */}
        <div data-demo-target="metrics-export-bar" className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-xs">
            <Calendar className="w-3.5 h-3.5 text-slate-500" />
            <select
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value)}
              className="bg-transparent font-bold text-slate-800 focus:outline-hidden cursor-pointer"
            >
              <option value="SEMAINE">{L(lang, 'Cette semaine (S43)', 'This week (W43)', 'هذا الأسبوع (S43)')}</option>
              <option value="MOIS">{L(lang, 'Ce mois-ci (Octobre 2026)', 'This month (October 2026)', 'هذا الشهر (أكتوبر 2026)')}</option>
              <option value="TRIMESTRE">{L(lang, 'Ce trimestre (T4 2026)', 'This quarter (Q4 2026)', 'هذا الربع (T4 2026)')}</option>
              <option value="ANNEE">{L(lang, 'Année 2026', 'Year 2026', 'سنة 2026')}</option>
            </select>
          </div>

          <button
            type="button"
            onClick={handleExportPDF}
            className="min-h-[44px] px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4 text-slate-600" />
            <span>{L(lang, 'Export PDF', 'Export PDF', 'تصدير PDF')}</span>
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            className="min-h-[44px] px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{L(lang, 'Export CSV', 'Export CSV', 'تصدير CSV')}</span>
          </button>
        </div>
      </div>

      {/* Sélecteur des 3 Vues Métier par Rôle */}
      <div data-demo-target="metrics-role-views" className="bg-white p-1.5 rounded-2xl border border-slate-200 shadow-2xs flex flex-wrap gap-1">
        {/* Vue 1: Formateur */}
        <button
          type="button"
          onClick={() => setActiveView('FORMATEUR')}
          className={`min-h-[44px] flex-1 min-w-[200px] px-4 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activeView === 'FORMATEUR'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>{L(lang, 'Vue Formateur (« Ma journée »)', 'Trainer View (“My Day”)', 'عرض المدرب (« يومي »)')}</span>
        </button>

        {/* Vue 2: Responsable Production */}
        <button
          type="button"
          onClick={() => setActiveView('PRODUCTION')}
          className={`min-h-[44px] flex-1 min-w-[200px] px-4 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activeView === 'PRODUCTION'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Factory className="w-4 h-4" />
          <span>{L(lang, 'Vue Resp. Production (« Mes recrues, niveaux, écarts »)', 'Production Manager (“Recruits, Levels & Gaps”)', 'عرض مسؤول الإنتاج (« المستفيدون والمستويات »)')}</span>
        </button>

        {/* Vue 3: Direction & DRH */}
        <button
          type="button"
          onClick={() => setActiveView('DIRECTION')}
          className={`min-h-[44px] flex-1 min-w-[200px] px-4 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activeView === 'DIRECTION'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>{L(lang, 'Vue Direction & DRH (« Vue consolidée site & groupe »)', 'Management & HRD (“Plant & Group Overview”)', 'عرض الإدارة والموارد البشرية (« النظرة الشاملة »)')}</span>
        </button>
      </div>

      {/* Contenu de la Vue Active */}
      <div data-demo-target="metrics-content">
        {activeView === 'FORMATEUR' && (
          <TrainerViewTab
            data={consolidatedData}
            recruits={recruits}
            currentUser={currentUser}
            lang={lang}
            onOpenDrilldown={(target) => setDrilldownTarget(target)}
            onSelectRecruit={onSelectRecruit}
          />
        )}

        {activeView === 'PRODUCTION' && (
          <ProductionViewTab
            data={consolidatedData}
            recruits={recruits}
            currentUser={currentUser}
            lang={lang}
            onOpenDrilldown={(target) => setDrilldownTarget(target)}
            onSelectRecruit={onSelectRecruit}
          />
        )}

        {activeView === 'DIRECTION' && (
          <DirectionViewTab
            data={consolidatedData}
            recruits={recruits}
            groups={groups}
            currentUser={currentUser}
            siteName={siteName}
            lang={lang}
            onOpenDrilldown={(target) => setDrilldownTarget(target)}
            onSelectRecruit={onSelectRecruit}
          />
        )}
      </div>

      {/* Modal Drilldown Nominatif (« Un clic sur un chiffre ouvre la liste des personnes concernées ») */}
      <MetricDrilldownModal
        isOpen={Boolean(drilldownTarget)}
        onClose={() => setDrilldownTarget(null)}
        target={drilldownTarget}
        onSelectRecruit={onSelectRecruit}
        currentUserRole={currentUser.role}
        lang={lang}
      />
    </div>
  );
};
