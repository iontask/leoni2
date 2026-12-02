/**
 * LEONI QualiTrack - Fiche Officielle 28 Jours & Carré Magique
 * Reproduction fidèle du canevas officiel d'évaluation LEONI (Feuilles Suivi 28J & Décision validation).
 */

import React, { useState } from 'react';
import {
  FileText,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  Printer,
  ShieldCheck,
  ShieldAlert,
  Award,
  Layers,
  Flame,
  ChevronDown,
  UserCheck,
  Calendar,
  Lock,
  Unlock,
  KeyRound,
  FileSpreadsheet
} from 'lucide-react';
import { Recruit, UserProfile, Language } from '../../../types';
import {
  CarreMagiqueCriterion,
  CarreMagiquePhase,
  CarreMagiqueSheet,
  CarreMagiqueVisaRole,
  CompetencyLevel,
  EvaluationValue,
  WorkstationDailyRecord
} from '../../../types/carreMagique';
import {
  ALL_EVALUATION_VALUES,
  EVALUATION_SCALE_VERSION,
  PROVISIONAL_SCALE_BANNER_TEXT,
  getEvaluationDescription,
  getEvaluationShortLabel
} from '../../../types/evaluationScale';
import { CarreMagiqueEngine, LEONI_DEFECT_TYPES } from '../../../engine/carreMagiqueEngine';
import { TRANSLATIONS, L, formatDateDisplay, maskCIN } from '../../../i18n/translations';

interface CarreMagiqueSheetTabProps {
  sheet: CarreMagiqueSheet;
  recruit: Recruit;
  currentUser: UserProfile;
  lang: Language;
  evalParams?: {
    seuilDefautsMax?: number;
    joursRequisNiveauU?: number;
    niveauMinCritereBloquant?: CompetencyLevel;
  };
  onUpdateDailyRow: (row: WorkstationDailyRecord) => Promise<void>;
  onUpdateCriterionEvaluation: (
    criterionId: string,
    niveauEvaluation: EvaluationValue,
    observation?: string
  ) => Promise<void>;
  onCreateNewEvaluationVersion: (reason: string) => Promise<void>;
  onSignVisa: (role: CarreMagiqueVisaRole, codePersonnel: string) => Promise<void>;
  onOpenPrintModal: () => void;
  onOpenBenchmarkModal: () => void;
}

export const CarreMagiqueSheetTab: React.FC<CarreMagiqueSheetTabProps> = ({
  sheet,
  recruit,
  currentUser,
  lang,
  evalParams,
  onUpdateDailyRow,
  onUpdateCriterionEvaluation,
  onCreateNewEvaluationVersion,
  onSignVisa,
  onOpenPrintModal,
  onOpenBenchmarkModal
}) => {
  const t = TRANSLATIONS[lang];
  const [activeSection, setActiveSection] = useState<'SUIVI_28J' | 'CARRE_MAGIQUE' | 'VISAS'>('SUIVI_28J');
  const [selectedPhase, setSelectedPhase] = useState<CarreMagiquePhase>('PHASE_1');

  // État édition ligne du jour
  const [editingDay, setEditingDay] = useState<WorkstationDailyRecord | null>(null);
  const [selectedDefectCode, setSelectedDefectCode] = useState<string>(LEONI_DEFECT_TYPES[0].code);
  const [defectQuantity, setDefectQuantity] = useState<number>(1);

  // État édition observation d'un critère
  const [editingObsCriterionId, setEditingObsCriterionId] = useState<string | null>(null);
  const [observationDraft, setObservationDraft] = useState<string>('');

  // État création d'une nouvelle version d'évaluation (fiche historique clôturée)
  const [showNewVersionModal, setShowNewVersionModal] = useState(false);
  const [newVersionReason, setNewVersionReason] = useState('');
  const [evaluationError, setEvaluationError] = useState<string | null>(null);

  // État signature Visa
  const [signingRole, setSigningRole] = useState<CarreMagiqueVisaRole | null>(null);

  // Évaluation automatique du Carré Magique (échelle graduée 0 / 25 / 50 / 75 / 100 % + NON_EVALUE)
  const evaluation = CarreMagiqueEngine.evaluateSheet(sheet, evalParams);

  const handleSelectCriterionLevel = async (criterion: CarreMagiqueCriterion, value: EvaluationValue) => {
    setEvaluationError(null);
    try {
      await onUpdateCriterionEvaluation(criterion.id, value, criterion.observation);
    } catch (err: unknown) {
      setEvaluationError(
        err instanceof Error
          ? err.message
          : L(lang, 'Impossible de modifier ce critère.', 'Unable to update this criterion.')
      );
    }
  };

  const handleSaveCriterionObservation = async (criterion: CarreMagiqueCriterion) => {
    setEvaluationError(null);
    const currentLevel = CarreMagiqueEngine.resolveCriterionEvaluationValue(criterion);
    try {
      await onUpdateCriterionEvaluation(criterion.id, currentLevel, observationDraft.trim());
      setEditingObsCriterionId(null);
    } catch (err: unknown) {
      setEvaluationError(
        err instanceof Error
          ? err.message
          : L(lang, 'Impossible de sauvegarder l’observation.', 'Unable to save observation.')
      );
    }
  };

  const handleConfirmNewVersion = async () => {
    if (!newVersionReason.trim()) return;
    setEvaluationError(null);
    await onCreateNewEvaluationVersion(newVersionReason.trim());
    setNewVersionReason('');
    setShowNewVersionModal(false);
  };

  // Sauvegarde d'une ligne de jour
  const handleSaveDayEdit = async () => {
    if (!editingDay) return;
    await onUpdateDailyRow(editingDay);
    setEditingDay(null);
  };

  const handleAddDefectToEditingDay = () => {
    if (!editingDay) return;
    const defDef = LEONI_DEFECT_TYPES.find((d) => d.code === selectedDefectCode);
    if (!defDef) return;

    const newDef = {
      id: `def-${Date.now()}`,
      defectCode: defDef.code,
      typeNumero: defDef.numero,
      typeLibelleFr: defDef.libelleFr,
      typeLibelleAr: defDef.libelleAr,
      quantite: defectQuantity
    };

    const updatedDefauts = [...(editingDay.defauts || []), newDef];
    const totalDefauts = updatedDefauts.reduce((acc, d) => acc + d.quantite, 0);

    setEditingDay({
      ...editingDay,
      defauts: updatedDefauts,
      nombreDefauts: totalDefauts,
      alertePokaYokeDeclenchee: totalDefauts > 4
    });
  };

  const handleRemoveDefect = (defectId: string) => {
    if (!editingDay) return;
    const updatedDefauts = editingDay.defauts.filter((d) => d.id !== defectId);
    const totalDefauts = updatedDefauts.reduce((acc, d) => acc + d.quantite, 0);

    setEditingDay({
      ...editingDay,
      defauts: updatedDefauts,
      nombreDefauts: totalDefauts,
      alertePokaYokeDeclenchee: totalDefauts > 4
    });
  };

  const handleConfirmVisaSignature = async () => {
    if (!signingRole) return;
    await onSignVisa(signingRole, 'DEMO_UNAUTHENTICATED_VISA');
    setSigningRole(null);
  };

  // Filtrage des critères selon la phase choisie
  const filteredCriteria = sheet.criteres.filter((c) => c.phase === selectedPhase);

  // Poka-Yoke de progression
  const canAccessPhase2 = evaluation.niveauIValide;
  const canAccessPhase3 = evaluation.niveauLValide;

  return (
    <div className="space-y-6">
      {/* 1. EN-TÊTE DE LA FICHE INDIVIDUELLE (Cartouche Industriel LEONI) */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="bg-slate-900 text-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-amber-400 shrink-0">
              <Layers className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono tracking-widest uppercase bg-slate-800 text-slate-300 px-2 py-0.5 rounded-sm">
                  {L(lang, 'Canevas Officiel LEONI', 'Official LEONI Canvas')}
                </span>
                <span className="text-xs text-amber-300 font-semibold font-mono">
                  {sheet.posteCode}
                </span>
              </div>
              <h1 className="text-lg font-bold tracking-tight text-white mt-0.5">
                {sheet.nom} {sheet.prenom} — {sheet.posteIntitule}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenBenchmarkModal}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
              <span>{L(lang, 'Banc Barème Excel', 'Excel Scoring Bench')}</span>
            </button>

            <button
              type="button"
              onClick={onOpenPrintModal}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-2 cursor-pointer shadow-sm transition-colors"
            >
              <Printer className="w-4 h-4" />
              <span>{L(lang, 'Imprimer / PDF', 'Print / PDF')}</span>
            </button>
          </div>
        </div>

        {/* Détails Cartouche */}
        <div className="p-5 bg-slate-50/70 border-b border-slate-200">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div>
              <span className="text-slate-400 block text-[11px] font-medium">{L(lang, 'Matricule SAP :', 'SAP Employee ID:')}</span>
              <strong className="text-blue-900 font-mono text-sm">{sheet.matricule || maskCIN(recruit.cin, currentUser.role)}</strong>
            </div>
            <div>
              <span className="text-slate-400 block text-[11px] font-medium">{L(lang, 'Équipe de faction :', 'Production shift:')}</span>
              <strong className="text-slate-800">{sheet.equipe}</strong>
            </div>
            <div>
              <span className="text-slate-400 block text-[11px] font-medium">{L(lang, 'Famille métier :', 'Workstation family:')}</span>
              <strong className="text-slate-800">{sheet.famillePoste}</strong>
            </div>
            <div>
              <span className="text-slate-400 block text-[11px] font-medium">{L(lang, 'Date début suivi :', 'Follow-up start date:')}</span>
              <strong className="text-slate-800 font-mono">{formatDateDisplay(sheet.dateDebutSuivi)}</strong>
            </div>

            <div>
              <span className="text-slate-400 block text-[11px] font-medium">{L(lang, 'Raison du suivi :', 'Follow-up reason:')}</span>
              <span className="text-slate-700 font-medium">{sheet.raisonSuivi}</span>
            </div>
            <div className="col-span-1 sm:col-span-3">
              <span className="text-slate-400 block text-[11px] font-medium">{L(lang, 'Objectifs de référence :', 'Baseline targets:')}</span>
              <span className="text-slate-700 font-medium">
                Q: <strong className="text-slate-900">{sheet.objectifQualite}</strong> • P: <strong className="text-slate-900">{sheet.objectifProductivite}</strong>
              </span>
            </div>
          </div>
        </div>

        {/* Série consécutive Q & P et Alerte Poka-Yoke */}
        <div className="p-4 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 bg-amber-50 text-amber-900 px-3.5 py-1.5 rounded-xl border border-amber-200 text-xs font-bold">
              <Flame className="w-4 h-4 text-amber-600" />
              <span>{L(lang, 'Série Q&P consécutive', 'Consecutive Q&P streak')} : {evaluation.serieQPConsecutive} / 28 {L(lang, 'jours', 'days')}</span>
            </div>

            {evaluation.niveauUAcquisParSerie && (
              <span className="bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-extrabold px-3 py-1 rounded-xl flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{L(lang, 'Niveau U acquis (28 jours consécutifs Q & P tenus)', 'Level U achieved (28 consecutive Q & P days met)')}</span>
              </span>
            )}
          </div>

          <div className="text-right">
            <span className="text-xs text-slate-500">{L(lang, 'Avancement cycle atelier :', 'Shop-floor cycle progress:')}</span>{' '}
            <strong className="text-xs font-mono text-slate-900">
              {evaluation.joursCompletes} / 28 {L(lang, 'jours', 'days')}
            </strong>
          </div>
        </div>

        {/* Alerte Poka-Yoke (> 4 défauts) si active */}
        {evaluation.estVerrouillePokaYoke && (
          <div className="p-4 bg-rose-50 border-b border-rose-200 text-rose-900 flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <strong className="font-bold block text-rose-950">
                {L(
                  lang,
                  'Verrou Poka-Yoke Actif : Mise en autonomie strictement bloquée',
                  'Poka-Yoke Lock Active: Autonomy sign-off strictly blocked',
                  'إنذار وقائي حاسم (Poka-Yoke) : إقفال فوري للمسار'
                )}
              </strong>
              <p>{lang === 'ar' ? evaluation.messageVerrouillageAr : evaluation.messageVerrouillageFr}</p>
            </div>
          </div>
        )}
      </div>

      {/* 2. SYNTHÈSE D'ÉVALUATION : SCORE, COMPLÉTUDE, CONFORMITÉ & DÉCISION */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-2xs space-y-4">
        {/* Bandeau Échelle Provisoire */}
        <div className="p-3 rounded-2xl bg-amber-50/80 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-amber-950 font-semibold">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{PROVISIONAL_SCALE_BANNER_TEXT[lang]}</span>
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px] text-amber-800">
            <span className="bg-white/80 border border-amber-200 px-2 py-0.5 rounded-md">
              {evaluation.evaluationScaleVersion || EVALUATION_SCALE_VERSION}
            </span>
            <span className="bg-white/80 border border-amber-200 px-2 py-0.5 rounded-md">
              v{sheet.versionEvaluation || 1}
            </span>
          </div>
        </div>

        {/* Bandeau fiche clôturée / instantané historique protégé */}
        {sheet.estCloturee && sheet.instantaneeHistorique && (
          <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200 text-blue-950 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-blue-700 shrink-0" />
                <span>
                  {L(
                    lang,
                    'Fiche historique clôturée — Instantané protégé contre toute réécriture silencieuse',
                    'Finalized Historical Sheet — Snapshot Locked Against Silent Overwrite',
                    'بطاقة تاريخية مغلقة — اللقطة التاريخية محمية ضد التعديل الصامت'
                  )}
                </span>
              </div>
              <p className="text-blue-900">
                {L(lang, 'Instantané enregistré :', 'Recorded snapshot:')}{' '}
                <strong>{sheet.instantaneeHistorique.decision}</strong> •{' '}
                <strong className="font-mono">
                  {sheet.instantaneeHistorique.scoreTotalPhases123}/1,00 ({sheet.instantaneeHistorique.scoreTotalPourcent}%)
                </strong>{' '}
                ({L(lang, 'clôturé le', 'closed on')} {formatDateDisplay(sheet.instantaneeHistorique.dateCloture)} — {sheet.instantaneeHistorique.auteurCloture}).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNewVersionModal(true)}
              className="min-h-[44px] px-4 py-2 bg-blue-900 hover:bg-blue-800 text-white rounded-xl text-xs font-bold shrink-0 cursor-pointer transition-colors"
            >
              {L(
                lang,
                `Ouvrir nouvelle version (v${(sheet.versionEvaluation || 1) + 1})`,
                `Open new version (v${(sheet.versionEvaluation || 1) + 1})`,
                `فتح نسخة تقييم جديدة (v${(sheet.versionEvaluation || 1) + 1})`
              )}
            </button>
          </div>
        )}

        {!sheet.estCloturee && sheet.instantaneeHistorique && (
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-slate-700 text-xs flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
            <span>
              {L(lang, 'Instantané historique conservé :', 'Preserved historical snapshot:')}{' '}
              <strong>{sheet.instantaneeHistorique.decision}</strong> ({sheet.instantaneeHistorique.scoreTotalPourcent}%) •{' '}
              {L(lang, 'Édition en cours sur la version', 'Currently editing version')}{' '}
              <strong className="font-mono">v{sheet.versionEvaluation || 1}</strong>.
            </span>
          </div>
        )}

        {/* 4 Blocs séparés : Score, Complétude, Conformité bloquants, Décision proposée vs Décision humaine */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {/* 1. Score obtenu */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              {L(lang, '1. Score pondéré obtenu', '1. Weighted Score Obtained', '1. النتيجة الموزونة المحصلة')}
            </span>
            <div className="font-mono font-black text-xl text-blue-900">
              {evaluation.scoreTotalPhases123} / 1,00{' '}
              <span className="text-sm font-bold text-blue-700">({evaluation.scoreTotalPourcent}%)</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-600 pt-1">
              <span>P1: <strong>{evaluation.scorePhase1}</strong>/0,24</span>
              <span>•</span>
              <span>P2: <strong>{evaluation.scorePhase2}</strong>/0,50</span>
              <span>•</span>
              <span>P3: <strong>{evaluation.scorePhase3}</strong>/0,26</span>
            </div>
          </div>

          {/* 2. Complétude d'évaluation */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              {L(lang, '2. Complétude de l’évaluation', '2. Evaluation Completeness', '2. اكتمال التقييم')}
            </span>
            <div className="font-mono font-black text-xl text-slate-900">
              {evaluation.criteresEvaluesCount} / {evaluation.totalCriteresPhases123}{' '}
              <span className="text-sm font-bold text-slate-600">({evaluation.completudeEvaluationPourcent}%)</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] pt-1">
              <span className="px-2 py-0.5 rounded-md bg-white border border-dashed border-slate-400 text-slate-700 font-semibold">
                {L(lang, 'Non évalué', 'Not evaluated', 'غير مقيّم')} : {evaluation.criteresNonEvaluesCount}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-rose-100 border border-rose-200 text-rose-800 font-semibold">
                {L(lang, 'Évalué 0 %', 'Evaluated 0%', 'مقيّم 0%')} : {evaluation.criteresAZeroCount}
              </span>
            </div>
          </div>

          {/* 3. Conformité critères bloquants */}
          <div
            className={`p-4 rounded-2xl border space-y-1.5 ${
              evaluation.criteresBloquantsNOK.length > 0
                ? 'bg-rose-50/70 border-rose-200'
                : 'bg-emerald-50/70 border-emerald-200'
            }`}
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block">
              {L(lang, '3. Critères bloquants', '3. Blocking Criteria', '3. المعايير الحاسمة')}
            </span>
            <div className="font-mono font-black text-xl text-slate-900">
              {evaluation.criteresBloquantsOK} / {evaluation.criteresBloquantsTotal}{' '}
              <span className="text-xs font-bold text-slate-600">
                (≥ {evaluation.niveauMinBloquantRequis}%)
              </span>
            </div>
            <div className="text-[11px] font-semibold">
              {evaluation.criteresBloquantsNOK.length > 0 ? (
                <span className="text-rose-800">
                  {evaluation.criteresBloquantsNOK.length}{' '}
                  {L(lang, 'bloquant(s) non conforme(s)', 'blocking non-compliant', 'معيار حاسم غير مطابق')}
                </span>
              ) : (
                <span className="text-emerald-800">
                  {L(lang, 'Tous les bloquants conformes', 'All blocking compliant', 'جميع المعايير الحاسمة مطابقة')}
                </span>
              )}
            </div>
          </div>

          {/* 4. Décision automatique proposée vs décision humaine finale */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              {L(lang, '4. Décision proposée (indicative)', '4. Proposed Decision (Indicative)', '4. القرار المقترح تلقائياً')}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-lg border ${
                  evaluation.decision === 'AUTONOME' && !evaluation.decisionProposeeIncomplete
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    : evaluation.decision === 'VALIDE_SUIVI_RENFORCE'
                    ? 'bg-blue-100 text-blue-800 border-blue-300'
                    : evaluation.decision === 'FORMATION_CIBLEE'
                    ? 'bg-amber-100 text-amber-800 border-amber-300'
                    : 'bg-rose-100 text-rose-800 border-rose-300'
                }`}
              >
                {evaluation.decision}
              </span>
              {evaluation.decisionProposeeIncomplete && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-slate-200 text-slate-800">
                  {L(lang, 'Incomplète', 'Incomplete', 'غير مكتمل')}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-600 leading-snug">
              {sheet.decisionHumaineFinale ? (
                <>
                  <strong>{L(lang, 'Décision humaine :', 'Human decision:')}</strong>{' '}
                  {sheet.decisionHumaineFinale.decision} ({sheet.decisionHumaineFinale.decideParNom})
                </>
              ) : (
                L(
                  lang,
                  'Ne remplace pas la décision humaine finale (Module Qualification).',
                  'Does not replace the final human decision (Qualification Module).',
                  'لا يعوض القرار البشري النهائي.'
                )
              )}
            </p>
          </div>
        </div>

        {/* Anomalie coefficients si détectée */}
        {!evaluation.controlesCoefficients.valide && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-300 text-xs text-rose-950 space-y-1">
            <strong className="font-bold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-rose-600" />
              <span>{L(lang, 'Anomalie de cohérence des coefficients détectée :', 'Coefficient consistency issue detected:')}</span>
            </strong>
            <ul className="list-disc list-inside pl-2 space-y-0.5">
              {evaluation.controlesCoefficients.anomalies.map((anom, idx) => (
                <li key={idx}>{anom}</li>
              ))}
            </ul>
          </div>
        )}

        {/* AFFICHAGE DES CRITÈRES BLOQUANTS NON CONFORMES AVEC NIVEAU ACTUEL VS REQUIS */}
        {evaluation.criteresBloquantsNOK.length > 0 ? (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-2">
            <div className="flex items-center gap-2 font-bold text-rose-950">
              <AlertTriangle className="w-4 h-4 text-rose-600" />
              <span>
                {evaluation.criteresBloquantsNOK.length}{' '}
                {L(
                  lang,
                  'critère(s) bloquant(s) non conforme(s) :',
                  'non-compliant blocking criterion(s):',
                  'معيار حاسم غير مطابق:'
                )}
              </span>
            </div>
            <ul className="list-disc list-inside space-y-1 pl-2 font-medium">
              {evaluation.criteresBloquantsNOK.map((b) => (
                <li key={String(b.numero)}>
                  {L(lang, 'Critère N°', 'Criterion No.')}<strong>{b.numero}</strong> :{' '}
                  {lang === 'ar' ? b.libelleAr : b.libelleFr} —{' '}
                  <span className="font-mono font-bold text-rose-800">
                    {b.niveauActuel === 'NON_EVALUE'
                      ? L(lang, 'Non évalué', 'Not evaluated', 'غير مقيّم')
                      : `${b.niveauActuel} %`}
                  </span>{' '}
                  ({L(lang, `≥ ${b.niveauRequis} % requis`, `≥ ${b.niveauRequis}% required`, `≥ ${b.niveauRequis}% مطلوب`)})
                </li>
              ))}
            </ul>
            <p className="text-[11px] text-rose-700 font-sans">
              {L(
                lang,
                `Règle configurable (hypothèse démo) : un critère bloquant évalué à 75 % reste non conforme tant que le niveau minimal requis est fixé à ${evaluation.niveauMinBloquantRequis} %.`,
                `Configurable rule (demo hypothesis): a blocking criterion evaluated at 75% remains non-compliant while the minimum required level is set to ${evaluation.niveauMinBloquantRequis}%.`,
                `قاعدة قابلة للإعداد (فرضية تجريبية): يبقى المعيار الحاسم عند 75% غير مطابق ما دام الحد الأدنى المطلوب محدداً في ${evaluation.niveauMinBloquantRequis}%.`
              )}
            </p>
          </div>
        ) : (
          <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              {L(
                lang,
                `Tous les critères bloquants obligatoires (15, 16, 17, 18, 20, 26, 29) atteignent le niveau minimal requis (≥ ${evaluation.niveauMinBloquantRequis} %).`,
                `All mandatory blocking criteria (15, 16, 17, 18, 20, 26, 29) meet the minimum required level (≥ ${evaluation.niveauMinBloquantRequis}%).`,
                `جميع المعايير الحاسمة الإجبارية (15، 16، 17، 18، 20، 26، 29) تستوفي المستوى الأدنى المطلوب (≥ ${evaluation.niveauMinBloquantRequis}%).`
              )}
            </span>
          </div>
        )}

        <p className="text-xs text-slate-600">
          {lang === 'ar' ? evaluation.explicationAr : evaluation.explicationFr}
        </p>
      </div>

      {/* 3. SOUS-ONGLETS DE NAVIGATION (Suivi 28J / Carré Magique / Visas) */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveSection('SUIVI_28J')}
          className={`min-h-[48px] px-5 py-2.5 font-bold text-xs border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
            activeSection === 'SUIVI_28J'
              ? 'border-amber-500 text-amber-700 bg-amber-50/50'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Calendar className="w-4 h-4" />
          <span>{L(lang, 'Suivi Quotidien sur 28 Jours', '28-Day Daily Follow-up')} ({sheet.suiviJours.length} {L(lang, 'j', 'd')})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('CARRE_MAGIQUE')}
          className={`min-h-[48px] px-5 py-2.5 font-bold text-xs border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
            activeSection === 'CARRE_MAGIQUE'
              ? 'border-amber-500 text-amber-700 bg-amber-50/50'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>{L(lang, 'Grille Carré Magique (Phases & Requalification)', 'Magic Square Grid (Phases & Requalification)')}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('VISAS')}
          className={`min-h-[48px] px-5 py-2.5 font-bold text-xs border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
            activeSection === 'VISAS'
              ? 'border-amber-500 text-amber-700 bg-amber-50/50'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <KeyRound className="w-4 h-4" />
          <span>{L(lang, 'Cartouche des 4 Visas Officiels', '4 Official Sign-offs Block')}</span>
        </button>
      </div>

      {/* SECTION A : TABLEAU DE SUIVI SUR 28 JOURS */}
      {activeSection === 'SUIVI_28J' && (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800">
              {L(
                lang,
                'Relevé journalier : Ponctualité, Objectif Qualité (Q), Objectif Productivité (P), Défauts',
                'Daily log: Punctuality, Quality Target (Q), Productivity Target (P), Defects'
              )}
            </span>
            <span className="text-[11px] text-slate-500">
              {L(lang, "Suivi à 100% des défauts de l'opérateur en formation", '100% defect tracking for operator in training')}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-slate-100/70 border-b border-slate-200 text-slate-600 font-bold text-[11px]">
                  <th className="p-3 text-center w-12">{L(lang, 'Jour', 'Day')}</th>
                  <th className="p-3 w-28">{L(lang, 'Date', 'Date')}</th>
                  <th className="p-3 text-center w-24">{L(lang, 'Ponctualité', 'Punctuality')}</th>
                  <th className="p-3 text-center w-20">{L(lang, 'Obj Q', 'Q Goal')}</th>
                  <th className="p-3 text-center w-20">{L(lang, 'Obj P', 'P Goal')}</th>
                  <th className="p-3 text-center w-24">{L(lang, 'Défauts', 'Defects')}</th>
                  <th className="p-3">{L(lang, 'Détail des types de défauts', 'Defect types breakdown')}</th>
                  <th className="p-3 text-center w-28">{L(lang, 'Pointé par', 'Logged by')}</th>
                  <th className="p-3 text-right w-24">{L(lang, 'Action', 'Action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sheet.suiviJours.map((day) => {
                  const isAlert = day.alertePokaYokeDeclenchee || day.nombreDefauts > 4;

                  return (
                    <tr
                      key={day.jourIndex}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        isAlert ? 'bg-rose-50/60 font-semibold' : ''
                      }`}
                    >
                      <td className="p-3 text-center font-mono font-bold text-slate-900">
                        {L(lang, 'J', 'D')}{day.jourIndex}
                      </td>
                      <td className="p-3 font-mono text-[11px] text-slate-600">
                        {formatDateDisplay(day.date)}
                      </td>
                      <td className="p-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            day.ponctualite === 'A_L_HEURE'
                              ? 'bg-emerald-100 text-emerald-800'
                              : day.ponctualite === 'RETARD'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {day.ponctualite === 'A_L_HEURE' ? L(lang, 'À l’heure', 'On time') : day.ponctualite === 'RETARD' ? L(lang, 'Retard', 'Late') : L(lang, 'Absent', 'Absent')}
                        </span>
                      </td>
                      <td className="p-3 text-center font-bold">
                        {day.objectifQualiteAtteint ? (
                          <span className="text-emerald-700 flex items-center justify-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> OK
                          </span>
                        ) : (
                          <span className="text-rose-700 flex items-center justify-center gap-1">
                            <XCircle className="w-3.5 h-3.5" /> NOK
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-center font-bold">
                        {day.objectifProductiviteAtteint ? (
                          <span className="text-emerald-700 flex items-center justify-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> OK
                          </span>
                        ) : (
                          <span className="text-rose-700 flex items-center justify-center gap-1">
                            <XCircle className="w-3.5 h-3.5" /> NOK
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-center font-mono font-bold">
                        {day.nombreDefauts > 0 ? (
                          <span className={`px-2 py-0.5 rounded-md ${isAlert ? 'bg-rose-200 text-rose-900' : 'bg-slate-100 text-slate-800'}`}>
                            {day.nombreDefauts}
                          </span>
                        ) : (
                          <span className="text-slate-400">0</span>
                        )}
                      </td>
                      <td className="p-3 text-xs text-slate-600">
                        {day.defauts && day.defauts.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {day.defauts.map((d) => (
                              <span
                                key={d.id}
                                className="bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded-sm text-[10px]"
                              >
                                {d.typeLibelleFr} (<strong>{d.quantite}</strong>)
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-slate-400 italic">{L(lang, 'Aucun défaut', 'No defects')}</span>
                        )}
                      </td>
                      <td className="p-3 text-center font-mono text-[11px] text-slate-500">
                        {day.pointeParMatricule || '-'}
                      </td>
                      <td className="p-3 text-right">
                        <button
                          type="button"
                          onClick={() => setEditingDay({ ...day })}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold text-xs cursor-pointer"
                        >
                          {L(lang, 'Modifier', 'Edit')}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION B : CHECKLIST CARRÉ MAGIQUE PAR PHASES */}
      {activeSection === 'CARRE_MAGIQUE' && (
        <div className="space-y-4">
          {/* Phase Switcher Tabs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => setSelectedPhase('PHASE_1')}
              className={`min-h-[50px] p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                selectedPhase === 'PHASE_1'
                  ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs">{L(lang, 'Phase 1 : Niveau I', 'Phase 1: Level I')}</span>
                <span className="font-mono text-[11px]">{evaluation.scorePhase1}/0,24</span>
              </div>
              <span className="text-[10px] text-slate-400 block mt-0.5">{L(lang, '4 premiers jours', 'First 4 days')}</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedPhase('PHASE_2')}
              className={`min-h-[50px] p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                selectedPhase === 'PHASE_2'
                  ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs flex items-center gap-1">
                  {!canAccessPhase2 && <Lock className="w-3 h-3 text-amber-500" />}
                  <span>{L(lang, 'Phase 2 : Niveau L', 'Phase 2: Level L')}</span>
                </span>
                <span className="font-mono text-[11px]">{evaluation.scorePhase2}/0,50</span>
              </div>
              <span className="text-[10px] text-slate-400 block mt-0.5">{L(lang, '10 premiers jours (5 bloquants)', 'First 10 days (5 blocking)')}</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedPhase('PHASE_3')}
              className={`min-h-[50px] p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                selectedPhase === 'PHASE_3'
                  ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs flex items-center gap-1">
                  {!canAccessPhase3 && <Lock className="w-3 h-3 text-amber-500" />}
                  <span>{L(lang, 'Phase 3 : Niveau U', 'Phase 3: Level U')}</span>
                </span>
                <span className="font-mono text-[11px]">{evaluation.scorePhase3}/0,26</span>
              </div>
              <span className="text-[10px] text-slate-400 block mt-0.5">{L(lang, "Jusqu'au J28 (2 bloquants)", 'Up to Day 28 (2 blocking)')}</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedPhase('REQUALIFICATION_90J')}
              className={`min-h-[50px] p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                selectedPhase === 'REQUALIFICATION_90J'
                  ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs">{L(lang, 'Requalification', 'Requalification')}</span>
                <span className="font-mono text-[11px]">{evaluation.scoreRequalification}/1,00</span>
              </div>
              <span className="text-[10px] text-slate-400 block mt-0.5">{L(lang, 'À 90 jours (Carré fermé)', 'At 90 days (Closed square)')}</span>
            </button>
          </div>

          {/* Alertes de verrouillage si la phase précédente n'est pas acquise */}
          {selectedPhase === 'PHASE_2' && !canAccessPhase2 && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2 font-medium">
              <Lock className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                {L(
                  lang,
                  "Règle Poka-Yoke de progression : La Phase 1 (Niveau I) doit être validée à 100% avant d'ouvrir la validation officielle du Niveau L.",
                  'Poka-Yoke progression rule: Phase 1 (Level I) must be 100% validated before unlocking official Level L validation.'
                )}
              </span>
            </div>
          )}

          {selectedPhase === 'PHASE_3' && !canAccessPhase3 && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2 font-medium">
              <Lock className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                {L(
                  lang,
                  "Règle Poka-Yoke de progression : La Phase 2 (Niveau L) doit être validée à 100% avant d'ouvrir la validation officielle du Niveau U.",
                  'Poka-Yoke progression rule: Phase 2 (Level L) must be 100% validated before unlocking official Level U validation.'
                )}
              </span>
            </div>
          )}

          {/* Légende contextuelle de l'échelle graduée provisoire */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-800">
                {L(
                  lang,
                  'Barème gradué provisoire (0 / 25 / 50 / 75 / 100 % — à valider par LEONI) :',
                  'Provisional graded scale (0 / 25 / 50 / 75 / 100% — pending LEONI validation):',
                  'السلم المتدرج المؤقت (0 / 25 / 50 / 75 / 100% — بانتظار مصادقة ليوني):'
                )}
              </span>
              <span className="text-[11px] text-slate-500">
                {L(
                  lang,
                  '« Non évalué » (bordure pointillée) est distinct de « 0 % » (évalué non maîtrisé).',
                  '"Not evaluated" (dashed border) is distinct from "0%" (evaluated not mastered).',
                  '« غير مقيّم » (إطار متقطع) مختلف عن « 0% » (مقيّم غير متقن).'
                )}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-[11px]">
              {ALL_EVALUATION_VALUES.map((val) => (
                <div
                  key={String(val)}
                  className={`px-2.5 py-1.5 rounded-xl border ${
                    val === 'NON_EVALUE'
                      ? 'border-dashed border-slate-400 bg-white text-slate-700'
                      : val === 0
                      ? 'border-rose-200 bg-rose-50 text-rose-900'
                      : val === 25
                      ? 'border-orange-200 bg-orange-50 text-orange-900'
                      : val === 50
                      ? 'border-amber-200 bg-amber-50 text-amber-900'
                      : val === 75
                      ? 'border-blue-200 bg-blue-50 text-blue-900'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  }`}
                >
                  <div className="font-mono font-bold">{getEvaluationShortLabel(val, lang)}</div>
                  <div className="text-[10px] leading-tight opacity-85">
                    {getEvaluationDescription(val, lang)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {evaluationError && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-300 text-rose-900 text-xs flex items-center justify-between gap-2">
              <span className="font-semibold">{evaluationError}</span>
              <button
                type="button"
                onClick={() => setEvaluationError(null)}
                className="text-rose-700 font-bold px-2 cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}

          {/* Criteria Cards List */}
          <div className="space-y-3">
            {filteredCriteria.map((c) => {
              const currentLevel = CarreMagiqueEngine.resolveCriterionEvaluationValue(c);
              const contribution = CarreMagiqueEngine.computeCriterionContribution(c.coefficient, currentLevel);
              const requiredLevel = c.niveauRequis ?? evaluation.niveauMinBloquantRequis;
              const isBlockingNonCompliant =
                c.estBloquant && (currentLevel === 'NON_EVALUE' || currentLevel < requiredLevel);
              const isEditingObs = editingObsCriterionId === c.id;

              return (
                <div
                  key={c.id}
                  className={`bg-white rounded-2xl border p-4 shadow-2xs hover:shadow-sm transition-all space-y-3 ${
                    isBlockingNonCompliant
                      ? 'border-rose-300 bg-rose-50/30'
                      : currentLevel === 'NON_EVALUE'
                      ? 'border-dashed border-slate-300 bg-slate-50/30'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                    <div className="space-y-1 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-black text-sm text-slate-800 bg-slate-100 px-2 py-0.5 rounded-md">
                          {L(lang, 'N°', 'No.')} {c.numero}
                        </span>
                        <h4 className="font-bold text-sm text-slate-900">
                          {lang === 'ar' ? c.libelleAr : c.libelleFr}
                        </h4>
                        {c.estBloquant && (
                          <span className="bg-rose-100 text-rose-800 border border-rose-300 text-[10px] font-black px-2 py-0.5 rounded-md flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" />
                            <span>
                              {L(
                                lang,
                                `BLOQUANT — ≥ ${requiredLevel}% requis`,
                                `BLOCKING — ≥ ${requiredLevel}% required`,
                                `حاسم — ≥ ${requiredLevel}% مطلوب`
                              )}
                            </span>
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-500">
                        {lang === 'ar' ? c.descriptionDetailleeAr : c.descriptionDetailleeFr}
                      </p>
                    </div>

                    {/* Coefficient & Contribution */}
                    <div className="flex items-center gap-3 shrink-0 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs">
                      <div>
                        <span className="text-[10px] text-slate-400 block uppercase font-bold">
                          {L(lang, 'Coeff.', 'Weight')}
                        </span>
                        <span className="font-mono font-bold text-slate-700">
                          × {c.coefficient.toFixed(2)}
                        </span>
                      </div>
                      <div className="border-l border-slate-200 pl-3">
                        <span className="text-[10px] text-slate-400 block uppercase font-bold">
                          {L(lang, 'Contrib.', 'Contrib.')}
                        </span>
                        <span className="font-mono font-bold text-blue-900">
                          {currentLevel === 'NON_EVALUE' ? '—' : `+${contribution.toFixed(4)}`}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Sélecteur 6 options tactile (>= 44px) : Non évalué | 0% | 25% | 50% | 75% | 100% */}
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                      {ALL_EVALUATION_VALUES.map((val) => {
                        const isActive = currentLevel === val;
                        let activeClasses = '';
                        let inactiveClasses = '';

                        if (val === 'NON_EVALUE') {
                          activeClasses =
                            'bg-slate-200 text-slate-900 border-2 border-dashed border-slate-600 shadow-2xs';
                          inactiveClasses =
                            'bg-white text-slate-600 border border-dashed border-slate-300 hover:bg-slate-50';
                        } else if (val === 0) {
                          activeClasses = 'bg-rose-600 text-white border border-rose-700 shadow-xs';
                          inactiveClasses =
                            'bg-rose-50/60 text-rose-800 border border-rose-200 hover:bg-rose-100';
                        } else if (val === 25) {
                          activeClasses = 'bg-orange-500 text-white border border-orange-600 shadow-xs';
                          inactiveClasses =
                            'bg-white text-slate-700 border border-slate-200 hover:bg-orange-50';
                        } else if (val === 50) {
                          activeClasses = 'bg-amber-500 text-white border border-amber-600 shadow-xs';
                          inactiveClasses =
                            'bg-white text-slate-700 border border-slate-200 hover:bg-amber-50';
                        } else if (val === 75) {
                          activeClasses = 'bg-blue-600 text-white border border-blue-700 shadow-xs';
                          inactiveClasses =
                            'bg-white text-slate-700 border border-slate-200 hover:bg-blue-50';
                        } else {
                          activeClasses = 'bg-emerald-600 text-white border border-emerald-700 shadow-xs';
                          inactiveClasses =
                            'bg-white text-slate-700 border border-slate-200 hover:bg-emerald-50';
                        }

                        return (
                          <button
                            key={String(val)}
                            type="button"
                            disabled={Boolean(sheet.estCloturee)}
                            onClick={() => handleSelectCriterionLevel(c, val)}
                            title={getEvaluationDescription(val, lang)}
                            className={`min-h-[44px] px-2 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center ${
                              sheet.estCloturee ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                            } ${isActive ? activeClasses : inactiveClasses}`}
                          >
                            <span>{getEvaluationShortLabel(val, lang)}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                      <span>
                        <strong>{getEvaluationShortLabel(currentLevel, lang)}</strong> —{' '}
                        {getEvaluationDescription(currentLevel, lang)}
                      </span>
                      {(c.evaluatedBy || c.valideParNom) && (
                        <span className="font-mono text-[10px] text-slate-400">
                          {c.evaluatedBy || c.valideParNom}
                          {(c.evaluatedAt || c.dateValidation)
                            ? ` • ${formatDateDisplay(c.evaluatedAt || c.dateValidation)}`
                            : ''}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Observation formateur (complète, jamais tronquée, éditable si fiche ouverte) */}
                  <div className="pt-2 border-t border-slate-100">
                    {isEditingObs ? (
                      <div className="space-y-2">
                        <textarea
                          rows={2}
                          value={observationDraft}
                          onChange={(e) => setObservationDraft(e.target.value)}
                          placeholder={L(
                            lang,
                            'Saisir une observation précise sur le geste ou le contrôle...',
                            'Enter a detailed observation on the operation or check...',
                            'أدخل ملاحظة دقيقة حول العملية أو المراقبة...'
                          )}
                          className="w-full p-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-amber-500 outline-hidden"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingObsCriterionId(null)}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
                          >
                            {t.cancel}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveCriterionObservation(c)}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                          >
                            {L(lang, 'Enregistrer observation', 'Save observation', 'حفظ الملاحظة')}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-xs">
                        {c.observation ? (
                          <div className="text-[11px] text-slate-700 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200 whitespace-pre-wrap break-words flex-1">
                            <span className="font-semibold text-slate-500">
                              {L(lang, 'Observation', 'Observation', 'ملاحظة')} :
                            </span>{' '}
                            {c.observation}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">
                            {L(lang, 'Aucune observation enregistrée.', 'No observation recorded.', 'لا توجد ملاحظة مسجلة.')}
                          </span>
                        )}

                        {!sheet.estCloturee && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingObsCriterionId(c.id);
                              setObservationDraft(c.observation || '');
                            }}
                            className="min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 text-[11px] font-semibold shrink-0 cursor-pointer"
                          >
                            {c.observation
                              ? L(lang, 'Modifier observation', 'Edit observation', 'تعديل الملاحظة')
                              : L(lang, '+ Observation', '+ Observation', '+ ملاحظة')}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION C : VISAS & SIGNATURES OFFICIELLES */}
      {activeSection === 'VISAS' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-2xs space-y-6">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-900">
              {L(lang, 'Cartouche des Visas — Visa de démonstration non authentifié', 'Sign-offs Block — Unauthenticated Demo Sign-off')}
            </h3>
            <p className="text-xs text-slate-500">
              {L(
                lang,
                "Dans ce prototype sans authentification serveur, les visas sont enregistrés comme « Visa de démonstration non authentifié » (ne constitue pas une signature électronique sécurisée).",
                'In this prototype without server authentication, sign-offs are recorded as “Unauthenticated Demo Sign-off” (not a secure electronic signature).'
              )}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {(['FORMATEUR_TERRAIN', 'SHIFT_LEADER', 'RESPONSABLE_PRODUCTION', 'QUALITE'] as const).map((roleKey) => {
              const visa = sheet.visas[roleKey];

              return (
                <div
                  key={roleKey}
                  className={`p-5 rounded-2xl border flex flex-col justify-between min-h-[170px] transition-all ${
                    visa.estSigne
                      ? 'bg-emerald-50/50 border-emerald-200'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div>
                    <span className="text-[10px] font-mono font-bold uppercase text-slate-400 block mb-1">
                      {L(lang, 'Ordre', 'Step')} {visa.ordre} • {lang === 'ar' ? visa.titreAr : visa.titreFr}
                    </span>
                    <h4 className="font-bold text-sm text-slate-900">
                      {visa.estSigne ? visa.signeParNom : <span className="text-slate-400 italic">{L(lang, 'Visa en attente', 'Sign-off pending')}</span>}
                    </h4>
                  </div>

                  {visa.estSigne ? (
                    <div className="mt-4 pt-3 border-t border-emerald-200/80 text-xs text-emerald-800 space-y-1">
                      <div className="flex items-center gap-1 font-bold">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <span>{L(lang, 'Visa de démonstration non authentifié', 'Unauthenticated demo sign-off')}</span>
                      </div>
                      <div className="font-mono text-[10px] text-slate-500">
                        {formatDateDisplay(visa.dateSignature)}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 pt-3 border-t border-slate-200">
                      <button
                        type="button"
                        onClick={() => setSigningRole(roleKey)}
                        className="w-full min-h-[44px] px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
                      >
                        <KeyRound className="w-4 h-4 text-amber-400" />
                        <span>{L(lang, 'Visa de démonstration', 'Demo sign-off')}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MODAL : MODIFIER / ENREGISTRER UNE JOURNÉE DE SUIVI */}
      {editingDay && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 space-y-5 animate-in fade-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-base text-slate-900">
                  {L(lang, 'Détail du Suivi — Jour', 'Follow-up Detail — Day')} {editingDay.jourIndex} / 28
                </h3>
                <span className="text-xs font-mono text-slate-500">
                  {L(lang, 'Date', 'Date')} : {editingDay.date}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setEditingDay(null)}
                className="p-2 text-slate-400 hover:text-slate-600 rounded-xl cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Form */}
            <div className="space-y-4 text-xs">
              {/* Ponctualité */}
              <div>
                <label className="font-bold text-slate-700 block mb-1.5">
                  {L(lang, '1. Ponctualité de l’opérateur au poste :', '1. Operator punctuality at workstation:')}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['A_L_HEURE', 'RETARD', 'ABSENT'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setEditingDay({ ...editingDay, ponctualite: st })}
                      className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        editingDay.ponctualite === st
                          ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {st === 'A_L_HEURE' ? L(lang, 'À l’heure', 'On time') : st === 'RETARD' ? L(lang, 'Retard', 'Late') : L(lang, 'Absent', 'Absent')}
                    </button>
                  ))}
                </div>
              </div>

              {/* Objectifs Q & P */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/60">
                  <span className="font-bold text-slate-800 block mb-1.5">{L(lang, 'Objectif Qualité (Q) :', 'Quality Target (Q):')}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingDay({
                        ...editingDay,
                        objectifQualiteAtteint: !editingDay.objectifQualiteAtteint
                      })
                    }
                    className={`w-full min-h-[44px] rounded-xl font-bold text-xs flex items-center justify-center gap-2 border transition-all cursor-pointer ${
                      editingDay.objectifQualiteAtteint
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : 'bg-rose-100 text-rose-800 border-rose-300'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{editingDay.objectifQualiteAtteint ? L(lang, 'Atteint (OK)', 'Met (OK)') : L(lang, 'Non atteint (NOK)', 'Not met (NOK)')}</span>
                  </button>
                </div>

                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/60">
                  <span className="font-bold text-slate-800 block mb-1.5">{L(lang, 'Objectif Productivité (P) :', 'Productivity Target (P):')}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingDay({
                        ...editingDay,
                        objectifProductiviteAtteint: !editingDay.objectifProductiviteAtteint
                      })
                    }
                    className={`w-full min-h-[44px] rounded-xl font-bold text-xs flex items-center justify-center gap-2 border transition-all cursor-pointer ${
                      editingDay.objectifProductiviteAtteint
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : 'bg-rose-100 text-rose-800 border-rose-300'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{editingDay.objectifProductiviteAtteint ? L(lang, 'Atteint (OK)', 'Met (OK)') : L(lang, 'Non atteint (NOK)', 'Not met (NOK)')}</span>
                  </button>
                </div>
              </div>

              {/* Saisie des Défauts du Jour */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">
                    {L(lang, '2. Défauts constatés', '2. Recorded defects')} ({editingDay.nombreDefauts} {L(lang, 'au total', 'total')}) :
                  </span>
                  {editingDay.nombreDefauts > 4 && (
                    <span className="text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300 px-2 py-0.5 rounded-sm">
                      Poka-Yoke &gt; 4 !
                    </span>
                  )}
                </div>

                {/* Liste des défauts déjà ajoutés */}
                {editingDay.defauts && editingDay.defauts.length > 0 ? (
                  <div className="space-y-1.5">
                    {editingDay.defauts.map((d) => (
                      <div
                        key={d.id}
                        className="flex items-center justify-between p-2 rounded-xl bg-white border border-slate-200 text-xs"
                      >
                        <span className="font-medium text-slate-800">{d.typeLibelleFr}</span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold bg-slate-100 px-2 py-0.5 rounded-md">
                            {L(lang, 'qté', 'qty')} : {d.quantite}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveDefect(d.id)}
                            className="text-rose-600 hover:text-rose-800 font-bold px-1.5 cursor-pointer"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <span className="text-slate-400 italic block">{L(lang, 'Aucun défaut ajouté pour cette journée.', 'No defects recorded for this day.')}</span>
                )}

                {/* Ajouter un défaut */}
                <div className="pt-2 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center gap-2">
                  <select
                    value={selectedDefectCode}
                    onChange={(e) => setSelectedDefectCode(e.target.value)}
                    className="flex-1 min-h-[40px] px-2.5 rounded-xl border border-slate-300 text-xs bg-white focus:ring-2 focus:ring-amber-500 outline-hidden"
                  >
                    {LEONI_DEFECT_TYPES.map((d) => (
                      <option key={d.code} value={d.code}>
                        {lang === 'ar' ? d.libelleAr : d.libelleFr}
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="1"
                      max="10"
                      value={defectQuantity}
                      onChange={(e) => setDefectQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                      className="w-16 min-h-[40px] px-2 font-mono text-center font-bold rounded-xl border border-slate-300 outline-hidden"
                    />
                    <button
                      type="button"
                      onClick={handleAddDefectToEditingDay}
                      className="min-h-[40px] px-3.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold text-xs cursor-pointer"
                    >
                      {L(lang, 'Ajouter', 'Add')}
                    </button>
                  </div>
                </div>

                {editingDay.nombreDefauts > 4 && (
                  <div className="p-2 rounded-xl bg-rose-100 border border-rose-300 text-rose-900 text-xs flex items-center gap-2 font-medium">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>
                      {L(
                        lang,
                        "Règle Poka-Yoke : Au-delà de 4 défauts/jour, l'opérateur doit impérativement refaire la formation.",
                        'Poka-Yoke rule: Above 4 defects/day, the operator must undergo mandatory retraining.'
                      )}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Actions */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingDay(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={handleSaveDayEdit}
                className="min-h-[44px] px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors shadow-sm"
              >
                {L(lang, 'Enregistrer les modifications', 'Save changes')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL : VISA DE DÉMONSTRATION NON AUTHENTIFIÉ (sans PIN ni fausse signature électronique) */}
      {signingRole && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">
                    {L(lang, 'Visa de démonstration non authentifié', 'Unauthenticated Demo Sign-off')} — {lang === 'ar' ? sheet.visas[signingRole].titreAr : sheet.visas[signingRole].titreFr}
                  </h3>
                  <span className="text-[11px] text-amber-700 font-semibold">
                    {L(lang, 'Ne constitue pas une signature électronique sécurisée', 'Not a secure electronic signature')}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSigningRole(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <p className="text-slate-600">
                {L(lang, 'Vous vous apprêtez à enregistrer un visa de démonstration pour le dossier', 'You are about to record a demonstration sign-off for record')}{' '}
                <strong>{sheet.nom} {sheet.prenom}</strong> ({sheet.matricule}).
              </p>

              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs">
                {L(
                  lang,
                  'Aucune authentification réelle n’est active dans ce prototype. Aucun code PIN n’est demandé ni vérifié.',
                  'No real authentication is active in this prototype. No PIN code is requested or verified.'
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setSigningRole(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={handleConfirmVisaSignature}
                className="min-h-[44px] px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors shadow-sm"
              >
                {L(lang, 'Confirmer le visa de démonstration', 'Confirm demo sign-off')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL : OUVERTURE EXPLICITE D'UNE NOUVELLE VERSION D'ÉVALUATION */}
      {showNewVersionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-sm text-slate-900">
                {L(
                  lang,
                  `Ouvrir une nouvelle version d’évaluation (v${(sheet.versionEvaluation || 1) + 1})`,
                  `Open a new evaluation version (v${(sheet.versionEvaluation || 1) + 1})`
                )}
              </h3>
              <button
                type="button"
                onClick={() => setShowNewVersionModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl cursor-pointer"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-slate-600">
              {L(
                lang,
                'L’instantané historique clôturé (score et décision d’origine) reste conservé sans modification. Indiquez le motif de cette nouvelle version d’évaluation.',
                'The finalized historical snapshot (original score and decision) remains preserved unmodified. Provide a reason for opening this new evaluation version.'
              )}
            </p>
            <textarea
              rows={3}
              value={newVersionReason}
              onChange={(e) => setNewVersionReason(e.target.value)}
              placeholder={L(
                lang,
                'Ex : Réévaluation suite à formation complémentaire ciblée...',
                'e.g. Re-evaluation following targeted retraining...'
              )}
              className="w-full p-3 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-blue-500 outline-hidden"
            />
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowNewVersionModal(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                disabled={!newVersionReason.trim()}
                onClick={handleConfirmNewVersion}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {L(lang, 'Créer la nouvelle version', 'Create new version')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
