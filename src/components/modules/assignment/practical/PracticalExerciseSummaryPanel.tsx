import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Info,
  RotateCcw,
  Save,
  ShieldAlert
} from 'lucide-react';
import {
  Language,
  PracticalExerciseAttemptStatus,
  PracticalExerciseEvaluationSummary,
  getLocalizedText
} from '../../../../types';
import { L } from '../../../../i18n/translations';

interface PracticalExerciseSummaryPanelProps {
  summary: PracticalExerciseEvaluationSummary;
  attemptStatus: PracticalExerciseAttemptStatus;
  globalObservation: string;
  decisionComment: string;
  readOnly: boolean;
  isSaving: boolean;
  errorMessage: string | null;
  lang: Language;
  onChangeGlobalObservation: (value: string) => void;
  onChangeDecisionComment: (value: string) => void;
  onSaveDraft: () => Promise<void>;
  onValidateTrainer: () => Promise<void>;
  onRequestRework: () => Promise<void>;
}

export const PracticalExerciseSummaryPanel: React.FC<PracticalExerciseSummaryPanelProps> = ({
  summary,
  attemptStatus,
  globalObservation,
  decisionComment,
  readOnly,
  isSaving,
  errorMessage,
  lang,
  onChangeGlobalObservation,
  onChangeDecisionComment,
  onSaveDraft,
  onValidateTrainer,
  onRequestRework
}) => {
  const proposalStyle =
    summary.propositionCalculee === 'PRETE_POUR_VALIDATION'
      ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
      : summary.propositionCalculee === 'A_REVOIR'
      ? 'bg-rose-50 border-rose-300 text-rose-950'
      : 'bg-amber-50 border-amber-300 text-amber-950';

  const proposalLabel =
    summary.propositionCalculee === 'PRETE_POUR_VALIDATION'
      ? L(lang, 'Prête pour validation formateur', 'Ready for trainer validation', 'جاهزة لمصادقة المؤطر')
      : summary.propositionCalculee === 'A_REVOIR'
      ? L(lang, 'À revoir (critère critique sous seuil)', 'Needs rework (critical criterion below threshold)', 'للمراجعة (معيار حرج دون العتبة)')
      : L(lang, 'Incomplète (critère obligatoire non évalué)', 'Incomplete (mandatory criterion not evaluated)', 'غير مكتملة (معيار إجباري غير مقيّم)');

  const canTrainerValidate =
    !readOnly && summary.propositionCalculee === 'PRETE_POUR_VALIDATION' && !isSaving;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
          <ClipboardCheck className="w-4 h-4 text-blue-700" />
          <span>
            {L(
              lang,
              'Synthèse d’évaluation & Décision humaine du formateur',
              'Evaluation Summary & Human Trainer Decision',
              'ملخص التقييم والقرار البشري للمؤطر'
            )}
          </span>
        </h3>
        <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
          {L(lang, 'Statut tentative :', 'Attempt status:', 'حالة المحاولة:')} {attemptStatus}
        </span>
      </div>

      {/* 4 indicateurs synthétiques */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-0.5">
          <span className="text-[10px] font-bold uppercase text-slate-500 block">
            {L(lang, 'Critères évalués', 'Evaluated criteria', 'المعايير المقيّمة')}
          </span>
          <div className="text-lg font-extrabold font-mono text-slate-900">
            {summary.criteresEvaluesCount}/{summary.totalCriteres}
          </div>
          <span className="text-[11px] text-slate-500">
            {L(
              lang,
              `Complétude : ${summary.completudePourcent}% (${summary.criteresNonEvaluesCount} non évalué, ${summary.criteresAZeroCount} à 0%)`,
              `Completeness: ${summary.completudePourcent}% (${summary.criteresNonEvaluesCount} not eval, ${summary.criteresAZeroCount} at 0%)`,
              `الاكتمال: ${summary.completudePourcent}% (${summary.criteresNonEvaluesCount} غير مقيّم، ${summary.criteresAZeroCount} عند 0%)`
            )}
          </span>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-0.5">
          <span className="text-[10px] font-bold uppercase text-slate-500 block">
            {L(
              lang,
              'Moyenne indicative (non pondérée)',
              'Indicative mean (unweighted)',
              'معدل استرشادي (غير مرجّح)'
            )}
          </span>
          <div className="text-lg font-extrabold font-mono text-blue-800">
            {summary.scoreMoyenIndicatifPourcent !== null
              ? `${summary.scoreMoyenIndicatifPourcent}%`
              : L(lang, 'N/A', 'N/A', 'غير متوفر')}
          </div>
          <span className="text-[11px] text-slate-500">
            {L(
              lang,
              'Calculée uniquement sur les critères évalués (indicatif)',
              'Computed on evaluated criteria only (indicative)',
              'محسوب على المعايير المقيّمة فقط (استرشادي)'
            )}
          </span>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-0.5">
          <span className="text-[10px] font-bold uppercase text-slate-500 block">
            {L(lang, 'Obligatoires non évalués', 'Unevaluated mandatory', 'إجبارية غير مقيّمة')}
          </span>
          <div
            className={`text-lg font-extrabold font-mono ${
              summary.criteresObligatoiresNonEvalues.length > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {summary.criteresObligatoiresNonEvalues.length}
          </div>
          <span className="text-[11px] text-slate-500">
            {summary.criteresObligatoiresNonEvalues.length > 0
              ? summary.criteresObligatoiresNonEvalues.map((c) => c.code).join(', ')
              : L(lang, 'Tous renseignés', 'All completed', 'الكل مكتمل')}
          </span>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-0.5">
          <span className="text-[10px] font-bold uppercase text-slate-500 block">
            {L(lang, 'Critiques sous seuil', 'Critical below threshold', 'حرجة دون العتبة')}
          </span>
          <div
            className={`text-lg font-extrabold font-mono ${
              summary.criteresCritiquesSousSeuil.length > 0 ? 'text-rose-700' : 'text-emerald-700'
            }`}
          >
            {summary.criteresCritiquesSousSeuil.length}
          </div>
          <span className="text-[11px] text-slate-500">
            {summary.criteresCritiquesSousSeuil.length > 0
              ? summary.criteresCritiquesSousSeuil.map((c) => c.code).join(', ')
              : L(lang, 'Exigences respectées', 'Requirements met', 'المتطلبات مستوفاة')}
          </span>
        </div>
      </div>

      {/* Proposition calculée distincte de la décision humaine */}
      <div className={`rounded-xl border p-3.5 space-y-1 text-xs ${proposalStyle}`}>
        <div className="font-bold flex items-center gap-2">
          {summary.propositionCalculee === 'PRETE_POUR_VALIDATION' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          ) : summary.propositionCalculee === 'A_REVOIR' ? (
            <ShieldAlert className="w-4 h-4 text-rose-700 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
          )}
          <span>
            {L(lang, 'Proposition calculée :', 'Calculated proposal:', 'الاقتراح المحسوب:')} {proposalLabel}
          </span>
        </div>
        <p className="leading-relaxed">{getLocalizedText(summary.explicationProposition, lang)}</p>
      </div>

      {/* Avertissement explicite portée Phase 2A */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-[11px] text-slate-700 flex items-start gap-2">
        <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
        <span>
          {L(
            lang,
            'Portée de cette validation : la validation formateur enregistre un résultat d’exercice pratique. Elle ne constitue PAS une qualification production LEONI, ne remplace PAS la co-validation Qualité, ne modifie PAS le statut du parcours recrue et ne débloque PAS automatiquement une affectation.',
            'Scope notice: trainer validation records a practical exercise outcome. It does NOT constitute LEONI production qualification, does NOT replace Quality co-validation, does NOT change RecruitStatus, and does NOT automatically unlock workstation assignment.',
            'نطاق المصادقة: تسجل مصادقة المؤطر نتيجة التمرين التطبيقي فقط. لا تُعد تأهيلاً للإنتاج، ولا تعوض مصادقة الجودة، ولا تغير وضعية المستفيد تلقائياً.'
          )}
        </span>
      </div>

      {/* Observations globales & commentaire de décision humaine */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="space-y-1">
          <label className="text-xs font-bold text-slate-700">
            {L(lang, 'Observation globale du formateur', 'Global trainer observation', 'الملاحظة العامة للمؤطر')}
          </label>
          <textarea
            rows={3}
            disabled={readOnly}
            value={globalObservation}
            onChange={(e) => onChangeGlobalObservation(e.target.value)}
            placeholder={L(
              lang,
              'Contexte de séance, gestes à renforcer, conditions observées...',
              'Session context, gestures to strengthen, observed conditions...',
              'سياق الحصة، الحركات الواجب تعزيزها، الظروف الملاحظة...'
            )}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-800 bg-white disabled:bg-slate-100"
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-bold text-slate-700">
            {L(
              lang,
              'Commentaire de décision humaine (obligatoire pour clôturer)',
              'Human decision comment (mandatory to close)',
              'تعليق القرار البشري (إجباري للإغلاق)'
            )}
          </label>
          <textarea
            rows={3}
            disabled={readOnly}
            value={decisionComment}
            onChange={(e) => onChangeDecisionComment(e.target.value)}
            placeholder={L(
              lang,
              'Justification du formateur pour la validation ou la demande de reprise...',
              'Trainer justification for validation or rework request...',
              'تبرير المؤطر للمصادقة أو لطلب إعادة التمرين...'
            )}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-800 bg-white disabled:bg-slate-100"
          />
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="bg-rose-50 border border-rose-300 text-rose-900 rounded-xl p-3 text-xs font-semibold flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Actions tactiles (>= 48px) */}
      {!readOnly && (
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
          <button
            type="button"
            disabled={isSaving}
            onClick={onSaveDraft}
            className="min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs sm:text-sm flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4 text-slate-600" />
            <span>{L(lang, 'Enregistrer brouillon', 'Save draft', 'حفظ كمسودة')}</span>
          </button>

          <button
            type="button"
            disabled={isSaving}
            onClick={onRequestRework}
            className="min-h-[48px] px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs sm:text-sm flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{L(lang, 'Clôturer : Reprise demandée', 'Close: Rework requested', 'إغلاق: طلب إعادة')}</span>
          </button>

          <button
            type="button"
            disabled={!canTrainerValidate}
            onClick={onValidateTrainer}
            className="min-h-[48px] px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:text-slate-600 text-white font-bold text-xs sm:text-sm flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{L(lang, 'Valider (Formateur)', 'Validate (Trainer)', 'مصادقة (المؤطر)')}</span>
          </button>
        </div>
      )}
    </div>
  );
};
