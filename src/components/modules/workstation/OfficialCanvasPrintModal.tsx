/**
 * LEONI QualiTrack - Modal d'Impression Haute Fidélité / Export PDF
 * Reproduction scrupuleuse du canevas officiel LEONI « Suivi au Poste 28J & Carré Magique »
 */

import React from 'react';
import {
  Printer,
  X,
  FileCheck2,
  Award,
  CheckCircle2,
  XCircle,
  Building2,
  Calendar,
  Layers,
  UserCheck
} from 'lucide-react';
import { CarreMagiqueSheet, DecisionValidationResult } from '../../../types/carreMagique';
import {
  ALL_EVALUATION_VALUES,
  EVALUATION_SCALE_VERSION,
  PROVISIONAL_SCALE_BANNER_TEXT,
  getEvaluationDescription,
  getEvaluationShortLabel
} from '../../../types/evaluationScale';
import { CarreMagiqueEngine } from '../../../engine/carreMagiqueEngine';
import { formatDateDisplay, L } from '../../../i18n/translations';
import { Language } from '../../../types';

interface OfficialCanvasPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  sheet: CarreMagiqueSheet;
  evaluation: DecisionValidationResult;
  lang: Language;
}

export const OfficialCanvasPrintModal: React.FC<OfficialCanvasPrintModalProps> = ({
  isOpen,
  onClose,
  sheet,
  evaluation,
  lang
}) => {
  if (!isOpen) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto">
      <div data-demo-target="modal-official-canvas" className="bg-white rounded-3xl max-w-5xl w-full shadow-2xl border border-slate-200 overflow-hidden my-6 max-h-[92vh] flex flex-col">
        {/* Modal Controls (Hidden in print) */}
        <div className="p-4 bg-slate-900 text-white flex items-center justify-between print:hidden">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-amber-400">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm">{L(lang, 'Canevas Officiel LEONI — Export PDF / Impression', 'Official LEONI Canvas — PDF Export / Print')}</h3>
              <p className="text-[11px] text-slate-300">
                {L(lang, "Format d'impression officiel conforme aux standards usine LEONI Maroc", 'Official print format compliant with LEONI Morocco plant standards')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="min-h-[42px] px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer shadow-md transition-colors"
            >
              <Printer className="w-4 h-4" />
              <span>{L(lang, 'Imprimer la fiche (A4)', 'Print Sheet (A4)')}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Canvas Sheet Body */}
        <div className="p-6 sm:p-8 overflow-y-auto print:overflow-visible print:p-0 bg-slate-100/50 print:bg-white text-slate-900 text-xs font-sans">
          <div className="max-w-[210mm] mx-auto bg-white p-6 sm:p-8 rounded-2xl print:rounded-none shadow-sm print:shadow-none border border-slate-200 print:border-none space-y-5">
            
            {/* 1. CARTUCHE INDUSTRIEL LEONI */}
            <div className="border-2 border-slate-900 rounded-lg overflow-hidden">
              <div className="grid grid-cols-12 divide-x-2 divide-slate-900">
                <div className="col-span-3 p-3 bg-slate-900 text-white flex flex-col justify-center items-center text-center">
                  <span className="font-extrabold tracking-widest text-lg font-mono">LEONI</span>
                  <span className="text-[10px] tracking-wide text-slate-300 uppercase">Qualitrack System</span>
                </div>
                <div className="col-span-6 p-2 text-center flex flex-col justify-center">
                  <span className="text-[10px] uppercase font-bold text-slate-500">{L(lang, 'Document Qualité Usine', 'Plant Quality Document')}</span>
                  <h1 className="text-sm font-black uppercase text-slate-900 tracking-tight">
                    {L(lang, 'Fiche Individuelle de Suivi 28 Jours & Carré Magique', 'Individual 28-Day Follow-up & Magic Square Sheet')}
                  </h1>
                  <span className="text-[10px] text-slate-500">{L(lang, 'Site Pilote : LEONI Bouskoura (Casablanca)', 'Pilot Plant: LEONI Bouskoura (Casablanca)')}</span>
                </div>
                <div className="col-span-3 p-2 text-right flex flex-col justify-center font-mono text-[10px] space-y-0.5">
                  <div><strong>{L(lang, 'Réf', 'Ref')} :</strong> FT-QUA-CM-28J</div>
                  <div><strong>{L(lang, 'Version éval.', 'Eval. rev.')} :</strong> v{sheet.versionEvaluation || 1}</div>
                  <div><strong>{L(lang, 'Statut', 'Status')} :</strong> {L(lang, 'Prototype', 'Prototype')}</div>
                </div>
              </div>
            </div>

            {/* Mention échelle provisoire */}
            <div className="border border-amber-300 bg-amber-50/70 rounded-lg p-2.5 text-[10px] text-amber-950 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                <span>{PROVISIONAL_SCALE_BANNER_TEXT[lang]}</span>
                <span className="font-mono text-[9px] text-amber-800">
                  {sheet.evaluationScaleVersion || EVALUATION_SCALE_VERSION}
                </span>
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[9px] text-amber-900">
                {ALL_EVALUATION_VALUES.map((val) => (
                  <span key={String(val)}>
                    <strong>{getEvaluationShortLabel(val, lang)}</strong> : {getEvaluationDescription(val, lang)}
                  </span>
                ))}
              </div>
            </div>

            {/* 2. EN-TÊTE DE LA FICHE INDIVIDUELLE */}
            <div className="border border-slate-300 rounded-lg p-3 bg-slate-50/70">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px]">
                <div>
                  <span className="text-slate-500 block text-[10px]">{L(lang, 'Opérateur (Nom & Prénom) :', 'Operator (Full Name):')}</span>
                  <strong className="text-slate-900 text-xs">{sheet.nom} {sheet.prenom}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">{L(lang, 'Matricule officiel :', 'Official Employee ID:')}</span>
                  <strong className="text-blue-900 font-mono text-xs">{sheet.matricule}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">{L(lang, 'Raison du suivi :', 'Follow-up reason:')}</span>
                  <strong className="text-slate-900">{sheet.raisonSuivi}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">{L(lang, 'Équipe de production :', 'Production shift:')}</span>
                  <strong className="text-slate-900">{sheet.equipe}</strong>
                </div>

                <div>
                  <span className="text-slate-500 block text-[10px]">{L(lang, 'Poste de travail :', 'Workstation:')}</span>
                  <strong className="text-slate-900 text-xs font-mono">{sheet.posteCode} — {sheet.posteIntitule}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">{L(lang, 'Famille de poste :', 'Workstation family:')}</span>
                  <strong className="text-slate-900">{sheet.famillePoste}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">{L(lang, 'Date début de suivi :', 'Follow-up start date:')}</span>
                  <strong className="text-slate-900">{formatDateDisplay(sheet.dateDebutSuivi)}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">{L(lang, 'Série Q&P consécutive :', 'Consecutive Q&P streak:')}</span>
                  <strong className="text-emerald-700 font-mono">{evaluation.serieQPConsecutive} / 28 {L(lang, 'jours', 'days')}</strong>
                </div>

                <div className="col-span-2">
                  <span className="text-slate-500 block text-[10px]">{L(lang, 'Objectif Qualité (Q) :', 'Quality Target (Q):')}</span>
                  <span className="font-semibold text-slate-800">{sheet.objectifQualite}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-500 block text-[10px]">{L(lang, 'Objectif Productivité (P) :', 'Productivity Target (P):')}</span>
                  <span className="font-semibold text-slate-800">{sheet.objectifProductivite}</span>
                </div>
              </div>
            </div>

            {/* 3. SUIVI QUOTIDIEN SUR 28 JOURS (TABLEAU CONDENSÉ) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <h2 className="font-bold text-xs uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                  <span>{L(lang, '1. Suivi Quotidien sur 28 Jours (Pointage, Qualité Q & Productivité P, Défauts)', '1. 28-Day Daily Follow-up (Attendance, Quality Q & Productivity P, Defects)')}</span>
                </h2>
                <span className="text-[10px] text-slate-500 font-mono">
                  {L(lang, 'Seuil Poka-Yoke : > 4 défauts/jour = Refaire formation', 'Poka-Yoke Threshold: > 4 defects/day = Mandatory Retraining')}
                </span>
              </div>

              <div className="border border-slate-300 rounded-lg overflow-hidden">
                <table className="w-full text-[10px] text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 font-bold">
                      <th className="p-1 text-center w-8">{L(lang, 'Jour', 'Day')}</th>
                      <th className="p-1 w-20">{L(lang, 'Date', 'Date')}</th>
                      <th className="p-1 text-center w-16">{L(lang, 'Ponctualité', 'Punctuality')}</th>
                      <th className="p-1 text-center w-12">{L(lang, 'Obj Q', 'Q Goal')}</th>
                      <th className="p-1 text-center w-12">{L(lang, 'Obj P', 'P Goal')}</th>
                      <th className="p-1 text-center w-14">{L(lang, 'Défauts', 'Defects')}</th>
                      <th className="p-1">{L(lang, 'Détail des défauts enregistrés', 'Recorded defects detail')}</th>
                      <th className="p-1 text-right w-24">{L(lang, 'Pointé par', 'Logged by')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {sheet.suiviJours.map((day) => {
                      const isAlert = day.alertePokaYokeDeclenchee || day.nombreDefauts > 4;

                      return (
                        <tr
                          key={day.jourIndex}
                          className={`${isAlert ? 'bg-rose-50/70 font-semibold text-rose-900' : 'hover:bg-slate-50'}`}
                        >
                          <td className="p-1 text-center font-mono font-bold">{L(lang, 'J', 'D')}{day.jourIndex}</td>
                          <td className="p-1 font-mono text-[9px] text-slate-600">{formatDateDisplay(day.date)}</td>
                          <td className="p-1 text-center">
                            <span
                              className={`px-1 py-0.5 rounded-xs text-[9px] ${
                                day.ponctualite === 'A_L_HEURE'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : day.ponctualite === 'RETARD'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {day.ponctualite === 'A_L_HEURE'
                                ? L(lang, 'À l’heure', 'On time')
                                : day.ponctualite === 'RETARD'
                                ? `${L(lang, 'Retard', 'Late')} (${day.retardMinutes || 10}m)`
                                : L(lang, 'Absent', 'Absent')}
                            </span>
                          </td>
                          <td className="p-1 text-center font-bold">
                            {day.objectifQualiteAtteint ? (
                              <span className="text-emerald-700">OK</span>
                            ) : (
                              <span className="text-rose-700">NOK</span>
                            )}
                          </td>
                          <td className="p-1 text-center font-bold">
                            {day.objectifProductiviteAtteint ? (
                              <span className="text-emerald-700">OK</span>
                            ) : (
                              <span className="text-rose-700">NOK</span>
                            )}
                          </td>
                          <td className="p-1 text-center font-mono font-bold">
                            {day.nombreDefauts > 0 ? (
                              <span className={isAlert ? 'text-rose-700' : 'text-slate-900'}>
                                {day.nombreDefauts}
                              </span>
                            ) : (
                              <span className="text-slate-400">0</span>
                            )}
                          </td>
                          <td className="p-1 text-[9px] text-slate-600 truncate max-w-[200px]">
                            {day.defauts && day.defauts.length > 0
                              ? day.defauts.map((d) => `${d.typeLibelleFr} (${d.quantite})`).join(', ')
                              : '-'}
                          </td>
                          <td className="p-1 text-right text-[9px] text-slate-500 font-mono">
                            {day.pointeParMatricule || '-'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 4. GRILLE DU CARRÉ MAGIQUE (ÉCHELLE GRADUÉE PROVISOIRE) */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 pb-1">
                <h2 className="font-bold text-xs uppercase tracking-wider text-slate-800">
                  {L(lang, '2. Évaluation Carré Magique par Phases (Échelle graduée 0 / 25 / 50 / 75 / 100 %)', '2. Magic Square Phased Evaluation (0 / 25 / 50 / 75 / 100% Graded Scale)')}
                </h2>
                <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono">
                  <span>P1: <strong>{evaluation.scorePhase1}/0,24</strong></span>
                  <span>•</span>
                  <span>P2: <strong>{evaluation.scorePhase2}/0,50</strong></span>
                  <span>•</span>
                  <span>P3: <strong>{evaluation.scorePhase3}/0,26</strong></span>
                  <span>•</span>
                  <span>
                    {L(lang, 'Complétude', 'Completeness')}: <strong>{evaluation.criteresEvaluesCount}/{evaluation.totalCriteresPhases123} ({evaluation.completudeEvaluationPourcent}%)</strong>
                  </span>
                  <span>•</span>
                  <span className="bg-slate-900 text-white px-2 py-0.5 rounded-sm font-bold">
                    {L(lang, 'Total', 'Total')}: {evaluation.scoreTotalPhases123}/1,00 ({evaluation.scoreTotalPourcent}%)
                  </span>
                </div>
              </div>

              {/* Table des critères */}
              <div className="border border-slate-300 rounded-lg overflow-hidden">
                <table className="w-full text-[10px] text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 font-bold">
                      <th className="p-1.5 w-10 text-center">{L(lang, 'N°', 'No.')}</th>
                      <th className="p-1.5">{L(lang, 'Intitulé du critère', 'Criterion label')}</th>
                      <th className="p-1.5 text-center w-12">{L(lang, 'Coeff', 'Weight')}</th>
                      <th className="p-1.5 text-center w-20">{L(lang, 'Niveau', 'Level')}</th>
                      <th className="p-1.5 text-center w-16">{L(lang, 'Contrib.', 'Contrib.')}</th>
                      <th className="p-1.5">{L(lang, 'Observation formateur (complète)', 'Trainer observation (full)')}</th>
                      <th className="p-1.5 text-right w-24">{L(lang, 'Évalué par', 'Evaluated by')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {sheet.criteres.map((c) => {
                      const level = CarreMagiqueEngine.resolveCriterionEvaluationValue(c);
                      const contribution = CarreMagiqueEngine.computeCriterionContribution(c.coefficient, level);
                      const requiredLevel = c.niveauRequis ?? evaluation.niveauMinBloquantRequis;
                      const isBlockingNonCompliant =
                        c.estBloquant && (level === 'NON_EVALUE' || level < requiredLevel);

                      return (
                        <tr
                          key={c.id}
                          className={`${
                            isBlockingNonCompliant
                              ? 'bg-rose-100/70 font-semibold'
                              : level === 0
                              ? 'bg-rose-50/50'
                              : level === 'NON_EVALUE'
                              ? 'bg-slate-50/70'
                              : ''
                          }`}
                        >
                          <td className="p-1.5 text-center font-mono font-bold align-top">
                            {c.numero}
                          </td>
                          <td className="p-1.5 align-top">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-slate-900">{lang === 'ar' ? c.libelleAr : c.libelleFr}</span>
                              {c.estBloquant && (
                                <span className="bg-rose-100 text-rose-800 border border-rose-300 text-[8px] font-black px-1 rounded-xs">
                                  {L(lang, `BLOQUANT ≥${requiredLevel}%`, `BLOCKING ≥${requiredLevel}%`)}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-1.5 text-center font-mono align-top">{c.coefficient.toFixed(2)}</td>
                          <td className="p-1.5 text-center font-mono font-bold align-top">
                            {level === 'NON_EVALUE' ? (
                              <span className="text-slate-500 italic">{getEvaluationShortLabel(level, lang)}</span>
                            ) : level === 100 ? (
                              <span className="text-emerald-700">100 %</span>
                            ) : level === 75 ? (
                              <span className="text-blue-700">75 %</span>
                            ) : level === 50 ? (
                              <span className="text-amber-700">50 %</span>
                            ) : level === 25 ? (
                              <span className="text-orange-700">25 %</span>
                            ) : (
                              <span className="text-rose-700">0 %</span>
                            )}
                          </td>
                          <td className="p-1.5 text-center font-mono align-top text-slate-700">
                            {level === 'NON_EVALUE' ? '—' : `+${contribution.toFixed(4)}`}
                          </td>
                          <td className="p-1.5 text-[9px] text-slate-700 whitespace-pre-wrap break-words align-top">
                            {c.observation || '—'}
                          </td>
                          <td className="p-1.5 text-right text-[9px] font-mono text-slate-500 align-top">
                            <div>{c.valideParMatricule || c.evaluatedBy || '—'}</div>
                            {(c.evaluatedAt || c.dateValidation) && (
                              <div className="text-[8px] text-slate-400">
                                {formatDateDisplay(c.evaluatedAt || c.dateValidation)}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 5. SYNTHÈSE : SCORE, COMPLÉTUDE, CONFORMITÉ & DÉCISION */}
            <div className="border-2 border-slate-900 rounded-lg p-4 bg-slate-50 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-b border-slate-300 pb-3">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">
                    {L(lang, 'Décision automatique proposée (indicative)', 'Automated Proposed Decision (Indicative)')}
                  </span>
                  <h3 className="text-xs font-black text-slate-900 uppercase mt-0.5">
                    {evaluation.decisionLabelFr}
                  </h3>
                  <span className="text-[9px] text-slate-500 block mt-0.5">
                    {L(lang, 'Ne remplace jamais la décision humaine finale.', 'Never replaces the final human decision.')}
                  </span>
                </div>

                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">
                    {L(lang, 'Complétude de l’évaluation', 'Evaluation Completeness')}
                  </span>
                  <div className="text-xs font-mono font-bold text-slate-900 mt-0.5">
                    {evaluation.criteresEvaluesCount} / {evaluation.totalCriteresPhases123} ({evaluation.completudeEvaluationPourcent}%)
                  </div>
                  <div className="text-[9px] text-slate-500">
                    {L(
                      lang,
                      `Non évalués : ${evaluation.criteresNonEvaluesCount} • Évalués à 0 % : ${evaluation.criteresAZeroCount}`,
                      `Not evaluated: ${evaluation.criteresNonEvaluesCount} • Evaluated at 0%: ${evaluation.criteresAZeroCount}`
                    )}
                  </div>
                </div>

                <div className="sm:text-right">
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">
                    {L(lang, 'Score pondéré obtenu', 'Weighted Score Obtained')}
                  </span>
                  <span className="text-base font-black font-mono text-blue-900">
                    {evaluation.scoreTotalPhases123} / 1,00 ({evaluation.scoreTotalPourcent}%)
                  </span>
                </div>
              </div>

              {sheet.instantaneeHistorique && (
                <div className="p-2 rounded-md bg-blue-50 border border-blue-200 text-blue-950 text-[10px]">
                  <strong>{L(lang, 'Instantané historique clôturé conservé :', 'Preserved Finalized Historical Snapshot:')}</strong>{' '}
                  {sheet.instantaneeHistorique.decision} — {sheet.instantaneeHistorique.scoreTotalPourcent}% ({sheet.instantaneeHistorique.scoreTotalPhases123}/1,00),{' '}
                  {L(lang, 'clôturé le', 'closed on')} {formatDateDisplay(sheet.instantaneeHistorique.dateCloture)} ({sheet.instantaneeHistorique.auteurCloture}).
                </div>
              )}

              {sheet.decisionHumaineFinale && (
                <div className="p-2 rounded-md bg-slate-100 border border-slate-300 text-slate-900 text-[10px]">
                  <strong>{L(lang, 'Décision humaine finale enregistrée :', 'Recorded Final Human Decision:')}</strong>{' '}
                  {sheet.decisionHumaineFinale.decision} — {sheet.decisionHumaineFinale.decideParNom} ({formatDateDisplay(sheet.decisionHumaineFinale.decideLe)})
                  {sheet.decisionHumaineFinale.commentaire ? ` • ${sheet.decisionHumaineFinale.commentaire}` : ''}
                </div>
              )}

              {evaluation.criteresBloquantsNOK.length > 0 ? (
                <div className="p-2.5 rounded-md bg-rose-100 border border-rose-300 text-rose-900 text-[11px] font-medium">
                  <strong>{L(lang, 'Critères bloquants non conformes :', 'Non-compliant Blocking Criteria:')}</strong>{' '}
                  {evaluation.criteresBloquantsNOK
                    .map(
                      (b) =>
                        `N°${b.numero} (${b.niveauActuel === 'NON_EVALUE' ? L(lang, 'Non évalué', 'Not evaluated') : `${b.niveauActuel}%`} / ≥${b.niveauRequis}% requis)`
                    )
                    .join(', ')}
                  .
                </div>
              ) : (
                <div className="p-2 rounded-md bg-emerald-100 border border-emerald-300 text-emerald-900 text-[11px] font-medium">
                  <strong>{L(lang, 'Conformité Critères Bloquants :', 'Blocking Criteria Compliance:')}</strong>{' '}
                  {L(
                    lang,
                    `Tous les critères bloquants obligatoires atteignent le niveau minimal requis (≥ ${evaluation.niveauMinBloquantRequis} %).`,
                    `All mandatory blocking criteria meet the minimum required level (≥ ${evaluation.niveauMinBloquantRequis}%).`
                  )}
                </div>
              )}

              <p className="text-[11px] text-slate-600">
                {lang === 'ar' ? evaluation.explicationAr : evaluation.explicationFr}
              </p>
            </div>

            {/* 6. CARTOUCHE DES 4 VISAS DE DÉMONSTRATION NON AUTHENTIFIÉS */}
            <div>
              <h3 className="font-bold text-xs uppercase tracking-wider text-slate-800 mb-2">
                {L(lang, '3. Visas de Démonstration Non Authentifiés (Prototype)', '3. Unauthenticated Demo Sign-offs (Prototype)')}
              </h3>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(['FORMATEUR_TERRAIN', 'SHIFT_LEADER', 'RESPONSABLE_PRODUCTION', 'QUALITE'] as const).map((role) => {
                  const visa = sheet.visas[role];

                  return (
                    <div
                      key={role}
                      className="border border-slate-300 rounded-lg p-2.5 bg-white flex flex-col justify-between min-h-[95px]"
                    >
                      <div>
                        <span className="text-[9px] font-bold uppercase text-slate-400 block">
                          {visa.ordre}. {lang === 'ar' ? visa.titreAr : visa.titreFr}
                        </span>
                        <div className="font-bold text-[11px] text-slate-900 mt-1">
                          {visa.estSigne ? visa.signeParNom : <span className="text-slate-400 italic">{L(lang, 'En attente', 'Pending')}</span>}
                        </div>
                      </div>

                      {visa.estSigne ? (
                        <div className="mt-2 pt-1 border-t border-slate-100 text-[9px] font-mono text-emerald-700">
                          <div>{L(lang, 'Visé', 'Logged')} : {formatDateDisplay(visa.dateSignature)}</div>
                          <div className="text-[8px] text-amber-700 font-sans">
                            {L(lang, 'Visa de démonstration non authentifié', 'Unauthenticated demo sign-off')}
                          </div>
                        </div>
                      ) : (
                        <div className="mt-2 pt-1 border-t border-slate-100 text-[9px] text-slate-400 italic">
                          {L(lang, 'Non visé', 'Unsigned')}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Pied de page prototype */}
            <div className="pt-3 border-t border-slate-200 text-center text-[9px] text-slate-400 font-mono">
              {L(lang, 'Document généré depuis le prototype LEONI QualiTrack (données navigateur • ne constitue pas une validation de production officielle)', 'Generated from LEONI QualiTrack prototype (browser data • not an official production validation)')} : {new Date().toISOString()}
            </div>

          </div>
        </div>
      </div>
    </div>
  );
};
