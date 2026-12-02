import React, { useState } from 'react';
import {
  Award,
  CheckCircle2,
  AlertCircle,
  XCircle,
  Phone,
  MessageSquare,
  Copy,
  ChevronRight,
  Send,
  Users,
  ShieldCheck,
  Check
} from 'lucide-react';
import {
  Language,
  Recruit,
  SchoolFinalDecision,
  SchoolGroup,
  UserProfile
} from '../../../types';
import { TRANSLATIONS, L, maskCIN } from '../../../i18n/translations';
import { RecruitStatusBadge } from '../../common/RecruitStatusBadge';

interface SchoolDecisionTabProps {
  currentGroup: SchoolGroup;
  recruits: Recruit[];
  currentUser: UserProfile;
  lang: Language;
  onFinalizeDecision: (
    recrueId: string,
    decision: SchoolFinalDecision,
    noteTheorie: number,
    notePratique: number,
    observations?: string
  ) => Promise<void>;
  onSelectRecruit: (recruit: Recruit) => void;
}

export const SchoolDecisionTab: React.FC<SchoolDecisionTabProps> = ({
  currentGroup,
  recruits,
  currentUser,
  lang,
  onFinalizeDecision,
  onSelectRecruit
}) => {
  const t = TRANSLATIONS[lang];
  const [activeModalRecruit, setActiveModalRecruit] = useState<Recruit | null>(null);
  const [decision, setDecision] = useState<SchoolFinalDecision>('A_REVOIR');
  const [noteTheorieInput, setNoteTheorieInput] = useState<string>('');
  const [notePratiqueInput, setNotePratiqueInput] = useState<string>('');
  const [observations, setObservations] = useState<string>('');
  const [scoreError, setScoreError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [copiedPhones, setCopiedPhones] = useState<boolean>(false);
  const [copiedTemplate, setCopiedTemplate] = useState<boolean>(false);

  const canValidate = ['FORMATEUR_ECOLE', 'REFERENT_LEARNING', 'ADMIN'].includes(currentUser.role);

  const handleOpenDecisionModal = (recruit: Recruit) => {
    setActiveModalRecruit(recruit);
    setScoreError(null);
    setObservations('');
    const existingTh = typeof recruit.ecoleScoreTheorie === 'number' ? recruit.ecoleScoreTheorie : null;
    const existingPr = typeof recruit.ecoleScorePratique === 'number' ? recruit.ecoleScorePratique : null;
    setNoteTheorieInput(existingTh !== null ? String(existingTh) : '');
    setNotePratiqueInput(existingPr !== null ? String(existingPr) : '');
    setDecision(
      existingTh !== null && existingPr !== null && existingTh >= 14 && existingPr >= 14
        ? 'ADMIS'
        : 'A_REVOIR'
    );
  };

  const parsedTheorie = noteTheorieInput.trim() === '' ? NaN : Number(noteTheorieInput);
  const parsedPratique = notePratiqueInput.trim() === '' ? NaN : Number(notePratiqueInput);
  const areScoresValid =
    Number.isFinite(parsedTheorie) &&
    parsedTheorie >= 0 &&
    parsedTheorie <= 20 &&
    Number.isFinite(parsedPratique) &&
    parsedPratique >= 0 &&
    parsedPratique <= 20;

  const handleConfirmDecision = async () => {
    if (!activeModalRecruit || !canValidate) return;
    if (!areScoresValid) {
      setScoreError(
        L(
          lang,
          'Veuillez saisir explicitement les notes théorique et pratique entre 0 et 20 (aucune note n’est pré-remplie par défaut).',
          'Please explicitly enter both theory and practical scores between 0 and 20 (no passing score is fabricated by default).',
          'يرجى إدخال نقطتي النظري والتطبيقي بين 0 و20 صراحةً.'
        )
      );
      return;
    }
    setScoreError(null);
    setIsSubmitting(true);
    try {
      await onFinalizeDecision(
        activeModalRecruit.id,
        decision,
        parsedTheorie,
        parsedPratique,
        observations.trim()
      );
      setActiveModalRecruit(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Liste des numéros de téléphone du groupe
  const phoneNumbersList = recruits
    .map((r) => r.telephone)
    .filter(Boolean)
    .join('\n');

  const convocationMessageTemplate = L(
    lang,
    `Bonjour, rappel officiel de l’École de Formation LEONI Maroc (Session ${currentGroup.code}) : Convocation demain à 07h30 précises avec chaussures de sécurité ESD et blouse atelier. Bon courage.`,
    `Hello, official reminder from LEONI Morocco Training School (Session ${currentGroup.code}): Please report tomorrow at 07:30 sharp with ESD safety shoes and shopfloor coat. Best regards.`,
    `السلام عليكم، تذكير رسمي من مدرسة التكوين LEONI المغرب (فوج ${currentGroup.code}) : يرجى الحضور يوم غد على الساعة 07:30 صباحاً بورشة التكوين مع ارتداء حذاء السلامة والبدلة. بالتوفيق.`
  );

  const handleCopyPhones = () => {
    navigator.clipboard.writeText(phoneNumbersList);
    setCopiedPhones(true);
    setTimeout(() => setCopiedPhones(false), 2000);
  };

  const handleCopyTemplate = () => {
    navigator.clipboard.writeText(convocationMessageTemplate);
    setCopiedTemplate(true);
    setTimeout(() => setCopiedTemplate(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Information sur le transfert automatique vers l'affectation */}
      <div className="bg-sky-50 border border-sky-200 rounded-2xl p-4 sm:p-5 flex items-start gap-3 text-xs sm:text-sm text-sky-950">
        <ShieldCheck className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
        <div>
          <strong className="font-extrabold text-blue-900">
            {L(lang, 'Validation collective & Règle de transfert automatique :', 'Batch Validation & Automatic Transfer Rule:', 'المصادقة الجماعية وقاعدة التحويل التلقائي:')}
          </strong>
          <p className="text-xs text-sky-800 mt-0.5 leading-relaxed">
            {t.autoTransferNotice}{' '}
            {L(
              lang,
              'Les recrues admises deviennent immédiatement éligibles au test pratique d’affectation sur planche ou banc TNC en production.',
              'Passed recruits immediately become eligible for the practical assignment test on assembly boards or TNC electrical benches.',
              'يصبح المستفيدون الناجحون مؤهلين فوراً للاختبار التطبيقي للتوجيه نحو لوحات التجميع أو الفحص الكهربائي.'
            )}
          </p>
        </div>
      </div>

      {/* Tableau de bord de fin d'école pour le groupe */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-sm text-slate-900">
              {L(lang, 'Résultats & Décisions de passage au poste', 'Results & Workstation Clearance Decisions', 'قرارات التخرج ومعدلات الدورة')}
            </h3>
            <p className="text-xs text-slate-500">
              {L(
                lang,
                'Seuil standard : Assiduité 5j + Note théorique ≥ 14/20 + Note pratique ≥ 14/20',
                'Standard threshold: 5-day attendance + Theory ≥ 14/20 + Practical ≥ 14/20',
                'المعيار القياسي: حضور 5 أيام + نظري ≥ 14/20 + تطبيقي ≥ 14/20'
              )}
            </p>
          </div>
          <span className="text-xs font-mono font-bold text-slate-600 bg-white px-3 py-1.5 rounded-lg border border-slate-200">
            {L(lang, 'Effectif :', 'Headcount:', 'العدد:')} {recruits.length} {L(lang, 'recrue(s)', 'recruit(s)', 'مستفيد')}
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {recruits.map((recruit) => {
            const has5Days = (recruit.ecoleJoursValides || 0) >= 5;
            const theorie = recruit.ecoleScoreTheorie ?? '-';
            const pratique = recruit.ecoleScorePratique ?? '-';
            const isAdmitted = recruit.ecoleValidee;

            return (
              <div
                key={recruit.id}
                className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50 transition-colors"
              >
                {/* Informations recrue */}
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 text-sm">
                      {recruit.nom} {recruit.prenom}
                    </span>
                    <RecruitStatusBadge status={recruit.statut} size="sm" lang={lang} />
                  </div>
                  <div className="flex items-center gap-3 text-xs text-slate-500 font-mono">
                    <span>CIN: {maskCIN(recruit.cin, currentUser.role)}</span>
                    <span>•</span>
                    <span>{L(lang, 'Jours:', 'Days:', 'الأيام:')} {recruit.ecoleJoursValides || 0}/5</span>
                    <span>•</span>
                    <span>{L(lang, 'Tél:', 'Tel:', 'الهاتف:')} {recruit.telephone}</span>
                  </div>
                </div>

                {/* Notes & Statut École */}
                <div className="flex items-center gap-3 sm:gap-6">
                  <div className="text-right text-xs font-mono">
                    <div className="text-slate-400">{L(lang, 'Théorie / Pratique', 'Theory / Practical', 'نظري / تطبيقي')}</div>
                    <div className="font-bold text-slate-800 text-sm">
                      {theorie}/20 • {pratique}/20
                    </div>
                  </div>

                  {isAdmitted ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-900 font-bold text-xs">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>{t.decisionAdmis}</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={!canValidate}
                      onClick={() => handleOpenDecisionModal(recruit)}
                      className="min-h-[48px] px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-95 disabled:bg-slate-200"
                    >
                      <Award className="w-4 h-4" />
                      <span>{L(lang, 'Évaluer & Valider', 'Grade & Decide', 'تقييم ومصادقة')}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onSelectRecruit(recruit)}
                    className="min-h-[48px] min-w-[48px] rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
                    title={t.viewDetails}
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Fiche de Contact du groupe & Modèles SMS / WhatsApp */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
            <Phone className="w-4 h-4 text-blue-700" />
            {t.groupContacts} ({L(lang, 'Session', 'Session', 'فوج')} {currentGroup.code})
          </h3>
          <button
            type="button"
            onClick={handleCopyPhones}
            className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer"
          >
            {copiedPhones ? (
              <Check className="w-4 h-4 text-emerald-600" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
            <span>{copiedPhones ? L(lang, 'Numéros copiés !', 'Numbers copied!', 'تم النسخ!') : t.copyPhoneList}</span>
          </button>
        </div>

        {/* Modèle de message WhatsApp / SMS */}
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <MessageSquare className="w-4 h-4 text-emerald-600" />
              {t.whatsappMessageTemplate}
            </span>
            <button
              type="button"
              onClick={handleCopyTemplate}
              className="text-xs font-bold text-blue-700 hover:underline flex items-center gap-1"
            >
              {copiedTemplate ? L(lang, 'Texte copié !', 'Copied!', 'تم النسخ!') : L(lang, 'Copier le message', 'Copy Message', 'نسخ الرسالة')}
            </button>
          </div>
          <p className="text-xs text-slate-600 font-mono bg-white p-3 rounded-lg border border-slate-200">
            {convocationMessageTemplate}
          </p>
        </div>
      </div>

      {/* Modal de décision officielle de fin d'école */}
      {activeModalRecruit && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={L(lang, 'Décision finale de fin d’école', 'Final School Graduation Decision', 'قرار التخرج النهائي')}
        >
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-slate-900">
                  {L(lang, 'Décision finale de fin d’école :', 'Final School Graduation Decision:', 'قرار التخرج النهائي:')} {activeModalRecruit.nom} {activeModalRecruit.prenom}
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  CIN : {maskCIN(activeModalRecruit.cin, currentUser.role)} • {L(lang, 'Session :', 'Session:', 'الفوج:')} {currentGroup.code}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveModalRecruit(null)}
                aria-label={t.close}
                className="w-8 h-8 rounded-lg bg-slate-200 text-slate-600 hover:bg-slate-300 flex items-center justify-center text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {/* Choix décision */}
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">
                  {L(lang, 'Décision du formateur', 'Trainer Decision', 'قرار المدرب')}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setDecision('ADMIS')}
                    className={`min-h-[48px] p-2.5 rounded-xl border text-xs font-bold flex flex-col items-center justify-center gap-1 ${
                      decision === 'ADMIS'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-950 shadow-2xs'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>{L(lang, 'ADMIS', 'PASSED', 'ناجح')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDecision('A_REVOIR')}
                    className={`min-h-[48px] p-2.5 rounded-xl border text-xs font-bold flex flex-col items-center justify-center gap-1 ${
                      decision === 'A_REVOIR'
                        ? 'border-amber-500 bg-amber-50 text-amber-950 shadow-2xs'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <AlertCircle className="w-4 h-4 text-amber-500" />
                    <span>{L(lang, 'À REVOIR', 'RETAKE', 'استدراك')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDecision('NON_ADMIS')}
                    className={`min-h-[48px] p-2.5 rounded-xl border text-xs font-bold flex flex-col items-center justify-center gap-1 ${
                      decision === 'NON_ADMIS'
                        ? 'border-rose-600 bg-rose-50 text-rose-950 shadow-2xs'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <XCircle className="w-4 h-4 text-rose-600" />
                    <span>{L(lang, 'NON ADMIS', 'FAILED', 'راسب')}</span>
                  </button>
                </div>
              </div>

              {/* Notes Théorique et Pratique */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                    {L(lang, 'Note Théorique (/20) *', 'Theory Score (/20) *', 'نقطة النظري (/20) *')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    step={0.5}
                    value={noteTheorieInput}
                    placeholder="0 – 20"
                    onChange={(e) => setNoteTheorieInput(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono font-bold text-sm text-blue-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                    {L(lang, 'Note Pratique École (héritée /20) *', 'School Practical Score (legacy /20) *', 'نقطة التطبيقي (/20) *')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    step={0.5}
                    value={notePratiqueInput}
                    placeholder="0 – 20"
                    onChange={(e) => setNotePratiqueInput(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono font-bold text-sm text-blue-900"
                  />
                </div>
              </div>

              {scoreError && (
                <div role="alert" className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                  {scoreError}
                </div>
              )}

              {/* Observations */}
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  {L(lang, 'Observations et avis formateur (journal local)', 'Trainer observations & feedback (local log)', 'ملاحظات المدرب (مسجلة محلياً)')}
                </label>
                <textarea
                  rows={3}
                  value={observations}
                  placeholder={L(lang, 'Saisissez vos observations factuelles...', 'Enter factual trainer observations...', 'أدخل ملاحظات المدرب الفعلية...')}
                  onChange={(e) => setObservations(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 text-xs"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveModalRecruit(null)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                disabled={isSubmitting || !areScoresValid}
                onClick={handleConfirmDecision}
                className="min-h-[44px] px-5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer shadow-xs"
              >
                {L(lang, 'Enregistrer la décision école (démo)', 'Record School Decision (demo)', 'تسجيل قرار المدرسة (تجريبي)')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
