import React, { useState } from 'react';
import {
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CopyPlus,
  FileText,
  History,
  Play
} from 'lucide-react';
import {
  GestureEvaluationReport,
  Language,
  PRACTICAL_EXERCISE_FAMILIES,
  PracticalExerciseAttempt,
  getLocalizedText
} from '../../../../types';
import { L } from '../../../../i18n/translations';

interface PracticalExerciseHistoryPanelProps {
  attempts: PracticalExerciseAttempt[];
  legacyReports: GestureEvaluationReport[];
  activeAttemptId: string | null;
  latestValidByExercise: Record<string, string>;
  lang: Language;
  onSelectAttempt: (attempt: PracticalExerciseAttempt) => void;
  onCreateNewVersion: (attemptId: string, motif: string) => Promise<void>;
  onCancelAttempt: (attemptId: string, motif: string) => Promise<void>;
}

export const PracticalExerciseHistoryPanel: React.FC<PracticalExerciseHistoryPanelProps> = ({
  attempts,
  legacyReports,
  activeAttemptId,
  latestValidByExercise,
  lang,
  onSelectAttempt,
  onCreateNewVersion,
  onCancelAttempt
}) => {
  const [actionMode, setActionMode] = useState<{
    attemptId: string;
    type: 'NEW_VERSION' | 'CANCEL';
  } | null>(null);
  const [reasonInput, setReasonInput] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showLegacyReports, setShowLegacyReports] = useState(false);

  // Carte des tentatives de remplacement (attemptId -> remplaçante)
  const replacedByMap = new Map<string, PracticalExerciseAttempt>();
  for (const a of attempts) {
    if (a.tentativePrecedenteId) {
      replacedByMap.set(a.tentativePrecedenteId, a);
    }
  }

  const handleConfirmAction = async () => {
    if (!actionMode) return;
    const trimmed = reasonInput.trim();
    if (!trimmed) {
      setActionError(
        L(
          lang,
          'Un motif explicite est obligatoire pour cette action.',
          'An explicit reason is mandatory for this action.',
          'السبب الصريح إجباري لتنفيذ هذا الإجراء.'
        )
      );
      return;
    }

    try {
      setIsSubmitting(true);
      setActionError(null);
      if (actionMode.type === 'NEW_VERSION') {
        await onCreateNewVersion(actionMode.attemptId, trimmed);
      } else {
        await onCancelAttempt(actionMode.attemptId, trimmed);
      }
      setActionMode(null);
      setReasonInput('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderStatusBadge = (statut: PracticalExerciseAttempt['statut']) => {
    if (statut === 'COMPLETE') {
      return (
        <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
          COMPLETE
        </span>
      );
    }
    if (statut === 'ANNULEE') {
      return (
        <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
          ANNULEE
        </span>
      );
    }
    return (
      <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
        BROUILLON
      </span>
    );
  };

  const renderDecisionLabel = (attempt: PracticalExerciseAttempt) => {
    if (attempt.statut === 'BROUILLON') {
      return L(lang, 'Brouillon (non valide)', 'Draft (not valid)', 'مسودة (غير صالحة)');
    }
    if (attempt.statut === 'ANNULEE') {
      return L(lang, 'Annulée (exclue)', 'Cancelled (excluded)', 'ملغاة (مستبعدة)');
    }
    if (attempt.decisionHumaine.decision === 'VALIDE_FORMATEUR') {
      return L(lang, 'Validée formateur', 'Trainer validated', 'مصادق عليها من المؤطر');
    }
    if (attempt.decisionHumaine.decision === 'REPRISE_DEMANDEE') {
      return L(lang, 'Reprise demandée', 'Rework requested', 'إعادة مطلوبة');
    }
    return L(lang, 'En attente', 'Pending', 'قيد الانتظار');
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-slate-700" />
            <h3 className="font-bold text-sm text-slate-900">
              {L(
                lang,
                'Historique structuré des tentatives (recrue sélectionnée)',
                'Structured Attempt History (selected trainee)',
                'السجل المنظم للمحاولات (للمتدرب المحدد)'
              )}
            </h3>
          </div>
          <span className="text-xs font-mono font-bold text-slate-600">
            {attempts.length} {L(lang, 'tentative(s)', 'attempt(s)', 'محاولة')}
          </span>
        </div>

        {attempts.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            {L(
              lang,
              'Aucune tentative d’exercice pratique structurée enregistrée pour cette recrue.',
              'No structured practical exercise attempt recorded for this trainee yet.',
              'لم يتم تسجيل أي محاولة تمرين تطبيقي منظمة لهذا المتدرب بعد.'
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {attempts.map((attempt) => {
              const isSelected = attempt.id === activeAttemptId;
              const replacement = replacedByMap.get(attempt.id);
              const isLatestValid = latestValidByExercise[attempt.exerciseId] === attempt.id;
              const familyMeta = PRACTICAL_EXERCISE_FAMILIES[attempt.famille];
              const isActionOpen = actionMode?.attemptId === attempt.id;

              return (
                <div
                  key={attempt.id}
                  className={`p-4 space-y-2.5 transition-colors ${
                    isSelected ? 'bg-blue-50/50' : 'hover:bg-slate-50/50'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-extrabold text-slate-900">
                          {attempt.definitionSnapshot.code}
                        </span>
                        <span className="text-[11px] font-semibold text-indigo-800 bg-indigo-50 px-2 py-0.5 rounded">
                          {getLocalizedText(familyMeta.shortLabel, lang)}
                        </span>
                        <span className="font-mono text-[11px] text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                          {L(lang, 'Grille', 'Rubric', 'شبكة')} v{attempt.definitionSnapshot.versionGrille} • v{attempt.versionTentative}
                        </span>
                        {renderStatusBadge(attempt.statut)}
                        {isLatestValid && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                            <CheckCircle2 className="w-3 h-3" />
                            {L(lang, 'Dernière valide', 'Latest valid', 'آخر محاولة صالحة')}
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-slate-700 font-semibold">
                        {getLocalizedText(attempt.definitionSnapshot.titre, lang)}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {new Date(attempt.dateCloture || attempt.dateDebut).toLocaleString()}
                        </span>
                        <span>
                          {L(lang, 'Formateur :', 'Trainer:', 'المؤطر:')} <strong className="text-slate-700">{attempt.formateurNom}</strong>
                        </span>
                        <span>
                          {L(lang, 'Résultat :', 'Outcome:', 'النتيجة:')}{' '}
                          <strong className="text-slate-800">{renderDecisionLabel(attempt)}</strong>
                        </span>
                        <span>
                          {L(lang, 'Complétude :', 'Completeness:', 'الاكتمال:')}{' '}
                          <strong className="font-mono">{attempt.resumeCalcul.completudePourcent}%</strong>
                          {attempt.resumeCalcul.scoreMoyenIndicatifPourcent !== null && (
                            <>
                              {' '}• {L(lang, 'Moy. ind.', 'Ind. avg', 'معدل استرشادي')}:{' '}
                              <strong className="font-mono">{attempt.resumeCalcul.scoreMoyenIndicatifPourcent}%</strong>
                            </>
                          )}
                        </span>
                      </div>

                      {attempt.decisionHumaine.commentaire && (
                        <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 whitespace-pre-wrap break-words">
                          <span className="font-bold text-slate-600">
                            {L(lang, 'Commentaire décision :', 'Decision comment:', 'تعليق القرار:')}{' '}
                          </span>
                          {attempt.decisionHumaine.commentaire}
                        </p>
                      )}

                      {attempt.tentativePrecedenteId && (
                        <div className="text-[11px] text-sky-800 bg-sky-50 border border-sky-200 rounded-lg px-2.5 py-1">
                          {L(lang, 'Nouvelle version issue de', 'New version derived from', 'نسخة جديدة من')}{' '}
                          <span className="font-mono font-bold">{attempt.tentativePrecedenteId}</span>
                          {attempt.motifCorrection ? ` — ${attempt.motifCorrection}` : ''}
                        </div>
                      )}

                      {replacement && (
                        <div className="text-[11px] text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-lg px-2.5 py-1">
                          {L(lang, 'Tentative de remplacement :', 'Replacement attempt:', 'محاولة بديلة:')}{' '}
                          <span className="font-mono font-bold">
                            {replacement.id} (v{replacement.versionTentative} — {replacement.statut})
                          </span>
                        </div>
                      )}

                      {attempt.statut === 'ANNULEE' && attempt.motifAnnulation && (
                        <div className="text-[11px] text-rose-900 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1">
                          <strong>{L(lang, 'Motif d’annulation :', 'Cancellation reason:', 'سبب الإلغاء:')}</strong>{' '}
                          {attempt.motifAnnulation} ({attempt.annuleeParNom})
                        </div>
                      )}
                    </div>

                    {/* Boutons d'action sur la tentative */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onSelectAttempt(attempt)}
                        className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 text-blue-700" />
                        <span>
                          {attempt.statut === 'BROUILLON'
                            ? L(lang, 'Reprendre brouillon', 'Resume draft', 'استئناف المسودة')
                            : L(lang, 'Consulter', 'Inspect', 'عرض')}
                        </span>
                      </button>

                      {attempt.statut === 'COMPLETE' && (
                        <button
                          type="button"
                          onClick={() => {
                            setActionMode({ attemptId: attempt.id, type: 'NEW_VERSION' });
                            setReasonInput('');
                            setActionError(null);
                          }}
                          className="min-h-[44px] px-3 py-2 rounded-xl border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <CopyPlus className="w-3.5 h-3.5" />
                          <span>{L(lang, 'Nouvelle version', 'New version', 'نسخة جديدة')}</span>
                        </button>
                      )}

                      {attempt.statut !== 'ANNULEE' && (
                        <button
                          type="button"
                          onClick={() => {
                            setActionMode({ attemptId: attempt.id, type: 'CANCEL' });
                            setReasonInput('');
                            setActionError(null);
                          }}
                          className="min-h-[44px] px-3 py-2 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-900 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>{L(lang, 'Annuler', 'Cancel', 'إلغاء')}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Formulaire inline motivé (nouvelle version ou annulation) */}
                  {isActionOpen && (
                    <div className="bg-slate-50 border border-slate-300 rounded-xl p-3 space-y-2.5">
                      <div className="text-xs font-bold text-slate-900">
                        {actionMode.type === 'NEW_VERSION'
                          ? L(
                              lang,
                              'Créer une nouvelle version (la tentative originale reste intacte)',
                              'Create a new version (original attempt remains untouched)',
                              'إنشاء نسخة جديدة (تبقى المحاولة الأصلية محفوظة دون تغيير)'
                            )
                          : L(
                              lang,
                              'Annuler cette tentative (conservée en historique, motif obligatoire)',
                              'Cancel this attempt (preserved in history, reason mandatory)',
                              'إلغاء هذه المحاولة (تُحفظ في السجل، السبب إجباري)'
                            )}
                      </div>
                      <input
                        type="text"
                        value={reasonInput}
                        onChange={(e) => setReasonInput(e.target.value)}
                        placeholder={L(
                          lang,
                          'Indiquer le motif précis...',
                          'Enter exact reason...',
                          'أدخل السبب الدقيق...'
                        )}
                        className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-xs text-slate-800"
                      />
                      {actionError && <p className="text-xs font-semibold text-rose-700">{actionError}</p>}
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setActionMode(null);
                            setReasonInput('');
                            setActionError(null);
                          }}
                          className="min-h-[44px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
                        >
                          {L(lang, 'Fermer', 'Close', 'إغلاق')}
                        </button>
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={handleConfirmAction}
                          className={`min-h-[44px] px-4 py-1.5 rounded-xl text-white text-xs font-bold cursor-pointer disabled:opacity-50 ${
                            actionMode.type === 'NEW_VERSION'
                              ? 'bg-indigo-700 hover:bg-indigo-800'
                              : 'bg-rose-700 hover:bg-rose-800'
                          }`}
                        >
                          {actionMode.type === 'NEW_VERSION'
                            ? L(lang, 'Confirmer nouvelle version', 'Confirm new version', 'تأكيد النسخة الجديدة')
                            : L(lang, 'Confirmer l’annulation', 'Confirm cancellation', 'تأكيد الإلغاء')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Historique hérité en lecture seule (GestureEvaluationReport /20 — jamais converti artificiellement) */}
      {legacyReports.length > 0 && (
        <div className="bg-slate-50 rounded-2xl border border-slate-200 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowLegacyReports((prev) => !prev)}
            className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-slate-500" />
              <span>
                {L(
                  lang,
                  `Historique hérité de démonstration (/20, lecture seule) — ${legacyReports.length} rapport(s)`,
                  `Legacy demonstration history (/20, read-only) — ${legacyReports.length} report(s)`,
                  `السجل التجريبي القديم (/20، للقراءة فقط) — ${legacyReports.length} تقرير`
                )}
              </span>
            </span>
            {showLegacyReports ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showLegacyReports && (
            <div className="border-t border-slate-200 divide-y divide-slate-200 bg-white">
              {legacyReports.map((rep) => (
                <div key={rep.id} className="p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="font-bold text-slate-800">
                      {L(lang, 'Rapport geste hérité', 'Legacy gesture report', 'تقرير حركات قديم')} ({rep.id}) —{' '}
                      <span className="font-mono">{rep.noteSur20}/20</span> ({rep.resultatFinal})
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {new Date(rep.dateEvaluation).toLocaleString()} • {rep.formateurNom}
                    </div>
                  </div>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                    {L(lang, 'Archive héritée non convertie', 'Unconverted legacy archive', 'أرشيف قديم غير محوّل')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
