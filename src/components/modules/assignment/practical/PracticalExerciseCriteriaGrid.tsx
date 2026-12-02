import React from 'react';
import { AlertTriangle, CheckCircle2, Info, ShieldAlert, Sparkles } from 'lucide-react';
import {
  ALL_EVALUATION_VALUES,
  CompetencyLevel,
  EvaluationValue,
  Language,
  PROVISIONAL_SCALE_BANNER_TEXT,
  PracticalExerciseCriterionEvaluation,
  PracticalExerciseDefinition,
  getEvaluationDescription,
  getEvaluationShortLabel,
  getLocalizedText,
  meetsRequiredCompetencyLevel
} from '../../../../types';
import { L } from '../../../../i18n/translations';

interface PracticalExerciseCriteriaGridProps {
  definition: PracticalExerciseDefinition;
  evaluations: PracticalExerciseCriterionEvaluation[];
  criticalMinOverride?: CompetencyLevel;
  readOnly: boolean;
  lang: Language;
  onChangeLevel: (criterionId: string, level: EvaluationValue) => void;
  onChangeObservation: (criterionId: string, observation: string) => void;
}

export const PracticalExerciseCriteriaGrid: React.FC<PracticalExerciseCriteriaGridProps> = ({
  definition,
  evaluations,
  criticalMinOverride,
  readOnly,
  lang,
  onChangeLevel,
  onChangeObservation
}) => {
  const orderedCriteria = [...definition.criteres].sort((a, b) => a.ordre - b.ordre);
  const evalMap = new Map(evaluations.map((e) => [e.criterionId, e]));

  const getLevelButtonClass = (val: EvaluationValue, isSelected: boolean): string => {
    if (val === 'NON_EVALUE') {
      return isSelected
        ? 'border-2 border-dashed border-slate-600 bg-slate-200 text-slate-900 font-extrabold'
        : 'border border-dashed border-slate-300 bg-white text-slate-600 hover:bg-slate-50';
    }
    if (!isSelected) {
      return 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50';
    }
    if (val === 0) return 'border border-rose-700 bg-rose-600 text-white font-extrabold shadow-2xs';
    if (val === 25) return 'border border-orange-700 bg-orange-600 text-white font-extrabold shadow-2xs';
    if (val === 50) return 'border border-amber-700 bg-amber-600 text-white font-extrabold shadow-2xs';
    if (val === 75) return 'border border-sky-700 bg-sky-600 text-white font-extrabold shadow-2xs';
    return 'border border-emerald-700 bg-emerald-600 text-white font-extrabold shadow-2xs';
  };

  return (
    <div className="space-y-4">
      {/* Consignes pédagogiques & prérequis sécurité de la grille sélectionnée */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-extrabold px-2 py-0.5 rounded bg-slate-900 text-white">
                {definition.code}
              </span>
              <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                v{definition.versionGrille}
              </span>
              <span
                className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                  definition.statut === 'ACTIF'
                    ? 'bg-emerald-100 text-emerald-800'
                    : definition.statut === 'ARCHIVE'
                    ? 'bg-slate-200 text-slate-600'
                    : 'bg-amber-100 text-amber-900'
                }`}
              >
                {definition.statut}
              </span>
            </div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900">
              {getLocalizedText(definition.titre, lang)}
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {getLocalizedText(definition.objectifPedagogique, lang)}
            </p>
          </div>
        </div>

        {/* Mention explicite grille de démonstration à valider par LEONI */}
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2.5 text-xs text-amber-950">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold">{getLocalizedText(definition.mentionValidationMetier, lang)}</p>
            <p className="text-[11px] text-amber-900">
              {PROVISIONAL_SCALE_BANNER_TEXT[lang]}
            </p>
          </div>
        </div>

        {/* Consignes & prérequis de sécurité */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="bg-rose-50/70 border border-rose-200 rounded-xl p-3 space-y-1.5">
            <div className="font-bold text-rose-900 flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-rose-700 shrink-0" />
              <span>{L(lang, 'Consignes de sécurité', 'Safety instructions', 'تعليمات السلامة')}</span>
            </div>
            <ul className="list-disc ps-4 space-y-1 text-rose-950/90">
              {definition.consignesSecurite.map((item, idx) => (
                <li key={idx}>{getLocalizedText(item, lang)}</li>
              ))}
            </ul>
          </div>

          <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-3 space-y-1.5">
            <div className="font-bold text-sky-900 flex items-center gap-1.5">
              <Info className="w-4 h-4 text-sky-700 shrink-0" />
              <span>{L(lang, 'Prérequis avant démarrage', 'Pre-start prerequisites', 'المتطلبات القبلية للانطلاق')}</span>
            </div>
            <ul className="list-disc ps-4 space-y-1 text-sky-950/90">
              {definition.prerequisSecurite.map((item, idx) => (
                <li key={idx}>{getLocalizedText(item, lang)}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Grille des critères observables */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden divide-y divide-slate-100">
        <div className="p-4 sm:p-5 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <h4 className="font-bold text-sm text-slate-900">
              {L(
                lang,
                'Critères observables (Échelle provisoire NON_EVALUE / 0 / 25 / 50 / 75 / 100 %)',
                'Observable criteria (Provisional scale NOT EVALUATED / 0 / 25 / 50 / 75 / 100%)',
                'المعايير القابلة للملاحظة (السلم المؤقت: غير مقيّم / 0 / 25 / 50 / 75 / 100%)'
              )}
            </h4>
            <p className="text-xs text-slate-500">
              {L(
                lang,
                '« Non évalué » est strictement distinct de « 0 % ». Aucune note sur 20 n’est utilisée comme source de vérité.',
                '"Not evaluated" is strictly distinct from "0%". No /20 score is used as source of truth.',
                'حالة «غير مقيّم» منفصلة تماماً عن «0%». لا تُستخدم أي نقطة على 20 كمرجع.'
              )}
            </p>
          </div>
          {readOnly && (
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-slate-200 text-slate-700">
              {L(lang, 'Lecture seule (tentative clôturée ou annulée)', 'Read-only (closed or cancelled attempt)', 'للقراءة فقط (محاولة مغلقة أو ملغاة)')}
            </span>
          )}
        </div>

        {orderedCriteria.map((crit) => {
          const ev = evalMap.get(crit.id);
          const currentLevel: EvaluationValue = ev ? ev.niveauEvaluation : 'NON_EVALUE';
          const requiredLevel: CompetencyLevel =
            crit.critique && criticalMinOverride !== undefined
              ? criticalMinOverride
              : crit.niveauMinimalRequis;
          const isCriticalFail =
            crit.critique && currentLevel !== 'NON_EVALUE' && !meetsRequiredCompetencyLevel(currentLevel, requiredLevel);
          const isCompliant =
            currentLevel !== 'NON_EVALUE' && meetsRequiredCompetencyLevel(currentLevel, requiredLevel);

          return (
            <div
              key={crit.id}
              className={`p-4 sm:p-5 space-y-3 transition-colors ${
                isCriticalFail ? 'bg-rose-50/40' : 'hover:bg-slate-50/50'
              }`}
            >
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-extrabold px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                    {crit.code}
                  </span>
                  <span className="font-bold text-sm text-slate-900">
                    {getLocalizedText(crit.libelle, lang)}
                  </span>
                  {crit.obligatoire && (
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                      {L(lang, 'Obligatoire', 'Mandatory', 'إجباري')}
                    </span>
                  )}
                  {crit.critique && (
                    <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
                      {L(
                        lang,
                        `Critique (≥ ${requiredLevel}%)`,
                        `Critical (≥ ${requiredLevel}%)`,
                        `حرج (≥ ${requiredLevel}%)`
                      )}
                    </span>
                  )}
                  {isCompliant && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                      <CheckCircle2 className="w-3 h-3" />
                      {L(lang, 'Conforme au seuil', 'Meets threshold', 'مطابق للعتبة')}
                    </span>
                  )}
                  {isCriticalFail && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 bg-rose-100 border border-rose-300 px-2 py-0.5 rounded-full">
                      <AlertTriangle className="w-3 h-3" />
                      {L(
                        lang,
                        `Sous le seuil critique (${currentLevel}% < ${requiredLevel}%)`,
                        `Below critical threshold (${currentLevel}% < ${requiredLevel}%)`,
                        `دون العتبة الحرجة (${currentLevel}% < ${requiredLevel}%)`
                      )}
                    </span>
                  )}
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">
                  {getLocalizedText(crit.consigneObservable, lang)}
                </p>
              </div>

              {/* Sélecteur tactile 6 niveaux (>= 44px) */}
              <div className="space-y-1.5">
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {ALL_EVALUATION_VALUES.map((val) => {
                    const isSelected = currentLevel === val;
                    return (
                      <button
                        key={String(val)}
                        type="button"
                        disabled={readOnly}
                        onClick={() => onChangeLevel(crit.id, val)}
                        title={getEvaluationDescription(val, lang)}
                        className={`min-h-[44px] px-2 py-1.5 rounded-xl text-xs transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-75 ${getLevelButtonClass(
                          val,
                          isSelected
                        )}`}
                      >
                        {getEvaluationShortLabel(val, lang)}
                      </button>
                    );
                  })}
                </div>
                <div className="text-[11px] text-slate-500">
                  {L(lang, 'Niveau sélectionné :', 'Selected level:', 'المستوى المحدد:')}{' '}
                  <span className="font-semibold text-slate-700">
                    {getEvaluationShortLabel(currentLevel, lang)} — {getEvaluationDescription(currentLevel, lang)}
                  </span>
                </div>
              </div>

              {/* Suggestion IA éventuelle (strictement informative, jamais décisionnaire) */}
              {ev?.suggestionIA?.observation && (
                <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-2.5 text-xs text-indigo-950">
                  <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase text-indigo-700 mb-0.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {L(
                        lang,
                        'Suggestion IA facultative (à vérifier par le formateur)',
                        'Optional AI suggestion (trainer verification required)',
                        'اقتراح ذكاء اصطناعي اختياري (يخضع لتحقق المؤطر)'
                      )}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap break-words">{ev.suggestionIA.observation}</p>
                </div>
              )}

              {/* Observation terrain du formateur (non tronquée) */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  {L(lang, 'Observation du formateur', 'Trainer observation', 'ملاحظة المؤطر')}
                </label>
                {readOnly ? (
                  <p className="text-xs text-slate-800 whitespace-pre-wrap break-words">
                    {ev?.observationFormateur?.trim()
                      ? ev.observationFormateur
                      : L(lang, 'Aucune observation consignée.', 'No observation recorded.', 'لا توجد ملاحظة مسجلة.')}
                  </p>
                ) : (
                  <textarea
                    rows={2}
                    value={ev?.observationFormateur || ''}
                    onChange={(e) => onChangeObservation(crit.id, e.target.value)}
                    placeholder={L(
                      lang,
                      'Saisir l’observation factuelle observée sur le geste...',
                      'Enter factual observation on the gesture...',
                      'أدخل الملاحظة الميدانية حول تنفيذ الحركة...'
                    )}
                    className="w-full bg-white px-2.5 py-2 rounded-lg border border-slate-300 text-xs text-slate-800 resize-y"
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
