import React, { useState } from 'react';
import {
  Tablet,
  Printer,
  Edit3,
  CheckCircle2,
  XCircle,
  Clock,
  Award,
  ChevronLeft,
  ChevronRight,
  FileText,
  RotateCcw,
  Sparkles,
  Save,
  HelpCircle
} from 'lucide-react';
import {
  Language,
  Question,
  Recruit,
  SchoolTest,
  TestAttempt,
  UserProfile
} from '../../../types';
import { TRANSLATIONS, L, maskCIN } from '../../../i18n/translations';

interface SchoolPassationTabProps {
  tests: SchoolTest[];
  questions: Question[];
  recruits: Recruit[];
  attempts: TestAttempt[];
  currentUser: UserProfile;
  lang: Language;
  onSubmitAttempt: (attempt: Omit<TestAttempt, 'id' | 'datePassage'>) => Promise<TestAttempt>;
}

type PassationMode = 'TABLETTE' | 'VERSION_PAPIER' | 'SAISIE_RAPIDE_FORMATEUR';

export const SchoolPassationTab: React.FC<SchoolPassationTabProps> = ({
  tests,
  questions,
  recruits,
  attempts,
  currentUser,
  lang,
  onSubmitAttempt
}) => {
  const t = TRANSLATIONS[lang];
  const [selectedTestId, setSelectedTestId] = useState<string>(tests[0]?.id || '');
  const [selectedRecruitId, setSelectedRecruitId] = useState<string>(recruits[0]?.id || '');
  const [mode, setMode] = useState<PassationMode>('TABLETTE');

  // État Mode Tablette (1 question par écran)
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState<number>(0);
  const [userAnswers, setUserAnswers] = useState<Record<string, any>>({});
  const [isTestCompleted, setIsTestCompleted] = useState<boolean>(false);
  const [lastSubmissionResult, setLastSubmissionResult] = useState<TestAttempt | null>(null);

  // État Mode Saisie Rapide Formateur (matrice express)
  const [quickAnswers, setQuickAnswers] = useState<Record<string, any>>({});
  const [quickShortScores, setQuickShortScores] = useState<Record<string, number>>({});
  const [quickDirectScore, setQuickDirectScore] = useState<string>('');

  const activeTest = tests.find((t) => t.id === selectedTestId) || tests[0];
  const activeRecruit = recruits.find((r) => r.id === selectedRecruitId) || recruits[0];

  // Collecter les questions du test actif
  const allQuestionIds = activeTest
    ? activeTest.sections.flatMap((s) => s.questionIds)
    : [];
  const testQuestions = allQuestionIds
    .map((qId) => questions.find((q) => q.id === qId))
    .filter(Boolean) as Question[];

  const currentQ = testQuestions[currentQuestionIndex];

  // Calcul du score et correction automatique
  const calculateResult = (
    answersMap: Record<string, any>,
    passationMode: PassationMode
  ): Omit<TestAttempt, 'id' | 'datePassage'> => {
    let scoreObtenu = 0;
    let totalPoints = 0;

    testQuestions.forEach((q) => {
      totalPoints += q.points;
      const userAns = answersMap[q.id];

      if (q.type === 'QCM_UNIQUE' || q.type === 'ETIQUETAGE_IMAGE' || q.type === 'GRILLE_PRATIQUE_OK_NOK') {
        if (userAns === q.bonneReponseIndex) {
          scoreObtenu += q.points;
        }
      } else if (q.type === 'QCM_MULTIPLE') {
        if (Array.isArray(userAns) && Array.isArray(q.bonneReponseIndex)) {
          const sortedUser = [...userAns].sort();
          const sortedCorrect = [...q.bonneReponseIndex].sort();
          if (JSON.stringify(sortedUser) === JSON.stringify(sortedCorrect)) {
            scoreObtenu += q.points;
          }
        }
      } else if (q.type === 'REPONSE_COURTE') {
        const manualScore = quickShortScores[q.id];
        if (manualScore !== undefined) {
          scoreObtenu += manualScore;
        } else if (
          typeof userAns === 'string' &&
          q.reponseTexteAttendue &&
          userAns.trim().toUpperCase() === q.reponseTexteAttendue.trim().toUpperCase()
        ) {
          scoreObtenu += q.points;
        }
      } else if (q.type === 'REMISE_EN_ORDRE') {
        // Validation simplifiée
        if (userAns === 0 || userAns === true) {
          scoreObtenu += q.points;
        }
      }
    });

    const noteSur20 = totalPoints > 0 ? Number(((scoreObtenu / totalPoints) * 20).toFixed(1)) : 0;
    const estReussi = noteSur20 >= activeTest.notePassageSur20;

    return {
      testId: activeTest.id,
      recrueId: activeRecruit.id,
      mode: passationMode,
      reponses: answersMap,
      scoreTotalObtenu: scoreObtenu,
      totalPointsPossibles: totalPoints,
      noteSur20,
      estReussi,
      dureeSecondes: 420,
      evalueParMatricule: currentUser.matricule
    };
  };

  const handleTabletAnswerSelect = (optionIndex: number) => {
    if (!currentQ) return;
    if (currentQ.type === 'QCM_MULTIPLE') {
      const existing: number[] = Array.isArray(userAnswers[currentQ.id]) ? userAnswers[currentQ.id] : [];
      let updated: number[];
      if (existing.includes(optionIndex)) {
        updated = existing.filter((idx) => idx !== optionIndex);
      } else {
        updated = [...existing, optionIndex];
      }
      setUserAnswers({ ...userAnswers, [currentQ.id]: updated });
    } else {
      setUserAnswers({ ...userAnswers, [currentQ.id]: optionIndex });
    }
  };

  const handleFinalizeTabletTest = async () => {
    const attemptData = calculateResult(userAnswers, 'TABLETTE');
    const result = await onSubmitAttempt(attemptData);
    setLastSubmissionResult(result);
    setIsTestCompleted(true);
  };

  const handleQuickGradingSubmit = async () => {
    const attemptData = calculateResult(quickAnswers, 'SAISIE_RAPIDE_FORMATEUR');
    // Possibilité d'overrider avec note directe uniquement si explicitement saisie entre 0 et 20
    if (quickDirectScore.trim() !== '') {
      const parsed = Number(quickDirectScore);
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 20) {
        attemptData.noteSur20 = parsed;
        attemptData.estReussi = attemptData.noteSur20 >= activeTest.notePassageSur20;
      }
    }
    const result = await onSubmitAttempt(attemptData);
    setLastSubmissionResult(result);
    setIsTestCompleted(true);
  };

  const handlePrintPaper = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Sélecteurs de Test, Recrue et Choix du Mode */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
              {L(lang, 'Évaluation active', 'Active Assessment', 'الاختبار النشط')}
            </label>
            <select
              value={selectedTestId}
              onChange={(e) => {
                setSelectedTestId(e.target.value);
                setCurrentQuestionIndex(0);
                setIsTestCompleted(false);
                setUserAnswers({});
              }}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 bg-white"
            >
              {tests.map((tst) => (
                <option key={tst.id} value={tst.id}>
                  {lang === 'ar' ? tst.titreAr : tst.titreFr} ({L(lang, 'Seuil:', 'Pass:', 'العتبة:')} {tst.notePassageSur20}/20)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
              {L(lang, 'Recrue examinée', 'Examined Recruit', 'المستفيد الممتحن')}
            </label>
            <select
              value={selectedRecruitId}
              onChange={(e) => {
                setSelectedRecruitId(e.target.value);
                setIsTestCompleted(false);
              }}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-xs font-semibold text-slate-900 bg-white"
            >
              {recruits.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.nom} {r.prenom} (CIN: {maskCIN(r.cin, currentUser.role)})
                </option>
              ))}
            </select>
          </div>

          {/* Sélecteur des 3 modes de passation */}
          <div className="sm:col-span-2 lg:col-span-1">
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
              {L(lang, 'Mode de passation', 'Delivery Mode', 'طريقة الإجراء')}
            </label>
            <div className="flex bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setMode('TABLETTE');
                  setIsTestCompleted(false);
                }}
                className={`flex-1 min-h-[40px] px-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  mode === 'TABLETTE'
                    ? 'bg-blue-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Tablet className="w-4 h-4" />
                <span>{L(lang, 'Tablette', 'Tablet', 'لوحة')}</span>
              </button>

              <button
                type="button"
                onClick={() => setMode('VERSION_PAPIER')}
                className={`flex-1 min-h-[40px] px-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  mode === 'VERSION_PAPIER'
                    ? 'bg-blue-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Printer className="w-4 h-4" />
                <span>{L(lang, 'Papier PDF', 'Paper PDF', 'نسخة ورقية')}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode('SAISIE_RAPIDE_FORMATEUR');
                  setIsTestCompleted(false);
                }}
                className={`flex-1 min-h-[40px] px-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  mode === 'SAISIE_RAPIDE_FORMATEUR'
                    ? 'bg-blue-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Edit3 className="w-4 h-4" />
                <span>{L(lang, 'Saisie Formateur', 'Trainer Entry', 'تنقيط سريع')}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ============================================================== */}
      {/* MODE 1 : PASSATION SUR TABLETTE (1 QUESTION PAR ÉCRAN)          */}
      {/* ============================================================== */}
      {mode === 'TABLETTE' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {!isTestCompleted && currentQ ? (
            <div>
              {/* Entête de l'épreuve : Progression et Minuteur */}
              <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold uppercase px-2.5 py-1 rounded-lg bg-blue-100 text-blue-900 font-mono">
                    Question {currentQuestionIndex + 1} / {testQuestions.length}
                  </span>
                  <span className="text-xs font-mono text-slate-500">
                    ({currentQ.points} point{currentQ.points > 1 ? 's' : ''})
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-slate-700 bg-white px-3 py-1.5 rounded-lg border border-slate-200">
                  <Clock className="w-4 h-4 text-blue-700" />
                  <span>30:00 {L(lang, 'restant', 'remaining', 'متبقي')}</span>
                </div>
              </div>

              {/* Barre de progression visuelle */}
              <div className="w-full bg-slate-100 h-1.5">
                <div
                  className="bg-blue-600 h-1.5 transition-all duration-300"
                  style={{
                    width: `${((currentQuestionIndex + 1) / testQuestions.length) * 100}%`
                  }}
                />
              </div>

              {/* Corps de la question */}
              <div className="p-6 sm:p-8 space-y-6">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                    {lang === 'ar' ? currentQ.intituleAr : currentQ.intituleFr}
                  </h2>
                  <p className="text-xs text-slate-500 mt-1 font-mono">
                    {L(lang, 'Type d’épreuve :', 'Question type:', 'نوع السؤال:')} {currentQ.type}
                  </p>
                </div>

                {/* Si illustration image */}
                {currentQ.imageIllustrationUrl && (
                  <div className="rounded-xl overflow-hidden border border-slate-200 max-w-md bg-slate-50">
                    <img
                      src={currentQ.imageIllustrationUrl}
                      alt={L(lang, 'Illustration pédagogique de démonstration', 'Demonstration pedagogical illustration', 'رسم توضيحي تجريبي')}
                      className="w-full h-48 object-contain bg-white"
                      onError={(e) => {
                        const img = e.currentTarget;
                        img.style.display = 'none';
                        const fallback = img.nextElementSibling as HTMLElement | null;
                        if (fallback) fallback.style.display = 'block';
                      }}
                    />
                    <div className="hidden p-4 text-xs text-slate-500 text-center">
                      {L(
                        lang,
                        'Illustration locale indisponible (le texte de la question reste pleinement exploitable).',
                        'Local illustration unavailable (question text remains fully usable).',
                        'الصورة التوضيحية غير متوفرة حالياً.'
                      )}
                    </div>
                    <div className="px-3 py-1.5 bg-amber-50 border-t border-amber-200 text-[10px] font-semibold text-amber-900">
                      {L(lang, 'Illustration schématique de démonstration – non validée par LEONI', 'Demonstration schematic illustration – not validated by LEONI', 'رسم توضيحي تجريبي – غير مصادق عليه من ليوني')}
                    </div>
                  </div>
                )}

                {/* Options tactiles géantes >= 48px */}
                {currentQ.optionsFr && (
                  <div className="space-y-3">
                    {currentQ.optionsFr.map((opt, oIdx) => {
                      const isSelected =
                        currentQ.type === 'QCM_MULTIPLE'
                          ? Array.isArray(userAnswers[currentQ.id]) &&
                            userAnswers[currentQ.id].includes(oIdx)
                          : userAnswers[currentQ.id] === oIdx;

                      return (
                        <button
                          key={oIdx}
                          type="button"
                          onClick={() => handleTabletAnswerSelect(oIdx)}
                          className={`w-full min-h-[56px] p-4 rounded-xl border text-left text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 transition-all cursor-pointer ${
                            isSelected
                              ? 'border-blue-600 bg-blue-50 text-blue-950 shadow-2xs'
                              : 'border-slate-200 text-slate-800 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className={`w-7 h-7 rounded-lg flex items-center justify-center font-mono font-bold text-xs ${
                                isSelected
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {String.fromCharCode(65 + oIdx)}
                            </span>
                            <span>{lang === 'ar' && currentQ.optionsAr ? currentQ.optionsAr[oIdx] : opt}</span>
                          </div>
                          {isSelected && (
                            <CheckCircle2 className="w-5 h-5 text-blue-600 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Réponse courte saisie libre */}
                {currentQ.type === 'REPONSE_COURTE' && (
                  <div className="space-y-2">
                    <label className="block text-xs font-bold uppercase text-slate-500">
                      {L(lang, 'Votre réponse écrite :', 'Your written answer:', 'إجابتك المكتوبة:')}
                    </label>
                    <input
                      type="text"
                      value={userAnswers[currentQ.id] || ''}
                      onChange={(e) =>
                        setUserAnswers({ ...userAnswers, [currentQ.id]: e.target.value })
                      }
                      placeholder={L(lang, 'Tapez le sigle ou la réponse exacte...', 'Enter exact acronym or answer...', 'أدخل الإجابة الدقيقة...')}
                      className="w-full min-h-[52px] px-4 rounded-xl border border-slate-300 text-sm font-semibold uppercase font-mono"
                    />
                  </div>
                )}
              </div>

              {/* Navigation tactile Suivant / Précédent / Valider */}
              <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
                <button
                  type="button"
                  disabled={currentQuestionIndex === 0}
                  onClick={() => setCurrentQuestionIndex((prev) => prev - 1)}
                  className="min-h-[48px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-50 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>{t.previous}</span>
                </button>

                {currentQuestionIndex < testQuestions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setCurrentQuestionIndex((prev) => prev + 1)}
                    className="min-h-[48px] px-6 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <span>{t.next}</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleFinalizeTabletTest}
                    className="min-h-[48px] px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-95"
                  >
                    <Award className="w-5 h-5" />
                    <span>{t.submitExam}</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            /* Écran de résultat après passation */
            <div className="p-8 text-center space-y-5">
              <div
                className={`w-16 h-16 rounded-2xl mx-auto flex items-center justify-center text-white ${
                  lastSubmissionResult?.estReussi ? 'bg-emerald-600' : 'bg-rose-600'
                }`}
              >
                {lastSubmissionResult?.estReussi ? (
                  <CheckCircle2 className="w-8 h-8" />
                ) : (
                  <XCircle className="w-8 h-8" />
                )}
              </div>

              <div>
                <h3 className="text-xl font-bold text-slate-900">
                  {lastSubmissionResult?.estReussi
                    ? L(lang, 'Épreuve validée avec succès !', 'Assessment passed successfully!', 'تم اجتياز الاختبار بنجاح!')
                    : L(lang, 'Note insuffisante au test initial', 'Score below passing threshold', 'النقطة غير كافية للنجاح')}
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  {L(lang, 'Recrue :', 'Recruit:', 'المستفيد:')} {activeRecruit.nom} {activeRecruit.prenom} (CIN: {maskCIN(activeRecruit.cin, currentUser.role)})
                </p>
              </div>

              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 max-w-sm mx-auto space-y-2">
                <div className="text-xs text-slate-500">{L(lang, 'Note obtenue à l’épreuve :', 'Score achieved:', 'النقطة المحصل عليها:')}</div>
                <div className="text-3xl font-black font-mono text-blue-700">
                  {lastSubmissionResult?.noteSur20} / 20
                </div>
                <div className="text-xs text-slate-400">
                  {L(lang, 'Seuil de passage requis :', 'Required passing score:', 'عتبة النجاح المطلوبة:')} {activeTest.notePassageSur20}/20
                </div>
              </div>

              <div className="flex justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setIsTestCompleted(false);
                    setCurrentQuestionIndex(0);
                    setUserAnswers({});
                  }}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  {L(lang, 'Recommencer le test', 'Retake Assessment', 'إعادة الاختبار')}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* MODE 2 : VERSION PAPIER IMPRIMABLE AVEC GRILLE RÉPONSES        */}
      {/* ============================================================== */}
      {mode === 'VERSION_PAPIER' && (
        <div className="space-y-4">
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={handlePrintPaper}
              className="min-h-[44px] px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold flex items-center gap-2 cursor-pointer shadow-xs"
            >
              <Printer className="w-4 h-4" />
              <span>{L(lang, 'Imprimer le test & grille de réponses', 'Print Exam & Answer Sheet', 'طباعة الاختبار وشبكة الإجابات')}</span>
            </button>
          </div>

          <div className="bg-white p-8 rounded-2xl border border-slate-300 shadow-sm font-sans printable-area space-y-6">
            {/* En-tête industriel LEONI Maroc */}
            <div className="border-b-2 border-slate-800 pb-4 flex items-center justify-between">
              <div>
                <div className="text-2xl font-black tracking-tight text-blue-900">
                  LEONI MOROCCO
                </div>
                <div className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                  {L(lang, 'École de Formation Initiale Câblerie Automobile', 'Initial Automotive Wire Harness Training School', 'مدرسة التكوين الأولي لصناعة الكابلات')}
                </div>
              </div>
              <div className="text-right text-xs font-mono">
                <div>{L(lang, 'Document :', 'Document:', 'الوثيقة:')} <strong>LEO-ECL-TST-01</strong></div>
                <div>{L(lang, 'Durée :', 'Duration:', 'المدة:')} <strong>{activeTest.dureeGlobaleMinutes} min</strong></div>
                <div>{L(lang, 'Seuil requis :', 'Passing score:', 'العتبة:')} <strong>{activeTest.notePassageSur20}/20</strong></div>
              </div>
            </div>

            {/* Cartouche candidat */}
            <div className="p-3 bg-slate-50 border border-slate-300 rounded-xl grid grid-cols-3 gap-3 text-xs font-mono">
              <div>{t.fullName} : <strong>__________________________</strong></div>
              <div>{t.cin} : <strong>__________________________</strong></div>
              <div>{L(lang, 'Date :', 'Date:', 'التاريخ:')} <strong>____ / ____ / 2026</strong></div>
            </div>

            {/* Questions imprimées */}
            <div className="space-y-6 text-xs">
              {testQuestions.map((q, idx) => (
                <div key={q.id} className="border-b border-slate-200 pb-4 space-y-2">
                  <div className="flex items-center justify-between font-bold text-slate-900">
                    <span>
                      Question {idx + 1} ({q.points} pt{q.points > 1 ? 's' : ''})
                    </span>
                    <span className="font-mono text-slate-400">[{q.theme}]</span>
                  </div>
                  <p className="text-slate-800">{q.intituleFr}</p>
                  <p className="text-slate-500 font-arabic text-[11px] text-right" dir="rtl">
                    {q.intituleAr}
                  </p>

                  {q.optionsFr && (
                    <div className="grid grid-cols-2 gap-2 pt-1 font-mono">
                      {q.optionsFr.map((opt, oIdx) => (
                        <div key={oIdx} className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded border border-slate-400 flex items-center justify-center font-bold text-[10px]">
                            {String.fromCharCode(65 + oIdx)}
                          </span>
                          <span>{opt}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Grille de réponses détachable (Feuille OMR) */}
            <div className="border-t-2 border-dashed border-slate-400 pt-6 space-y-3">
              <div className="text-center font-bold uppercase text-xs tracking-wider text-slate-800">
                ✂ {L(lang, 'GRILLE DE RÉPONSES DÉTACHABLE - À REMETTRE AU FORMATEUR ÉCOLE', 'DETACHABLE ANSWER SHEET — HAND IN TO SCHOOL TRAINER', 'شبكة الإجابات القابلة للفصل — تُسلم لمدرب المدرسة')}
              </div>
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 font-mono text-xs text-center">
                {testQuestions.map((_, idx) => (
                  <div key={idx} className="p-2 border border-slate-300 rounded-lg bg-slate-50">
                    <div className="font-bold text-slate-700">Q{idx + 1}</div>
                    <div className="mt-1 h-6 border-b border-slate-400 font-bold text-blue-800">
                      [ &nbsp; ]
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODE 3 : SAISIE RAPIDE FORMATEUR DES RÉPONSES PAPIER           */}
      {/* ============================================================== */}
      {mode === 'SAISIE_RAPIDE_FORMATEUR' && (
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-blue-700" />
                {L(lang, 'Saisie express formateur pour test papier', 'Trainer Express Grading for Paper Exam', 'الإدخال السريع لنتائج الاختبار الورقي')}
              </h3>
              <p className="text-xs text-slate-500">
                {L(lang, 'Pointez les réponses ou entrez directement la note globale (/20).', 'Mark individual answers or enter the overall score directly (/20).', 'حدد الإجابات أو أدخل النقطة الإجمالية مباشرة (/20).')}
              </p>
            </div>

            {/* Entrée directe note globale */}
            <div className="flex items-center gap-2 bg-blue-50 p-2 rounded-xl border border-blue-200">
              <span className="text-xs font-bold text-blue-900 whitespace-nowrap">
                {L(lang, 'Note globale directe :', 'Direct overall score:', 'النقطة الإجمالية:')}
              </span>
              <input
                type="number"
                min={0}
                max={20}
                step={0.5}
                value={quickDirectScore}
                placeholder="—"
                onChange={(e) => setQuickDirectScore(e.target.value)}
                className="w-16 min-h-[38px] px-2 rounded-lg bg-white border border-blue-300 text-center font-bold font-mono text-blue-900 text-sm"
              />
              <span className="text-xs font-bold text-blue-800">/20</span>
            </div>
          </div>

          {/* Grille matrice de saisie des réponses */}
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-y border-slate-200 font-mono uppercase text-slate-500">
                <tr>
                  <th className="p-3">#</th>
                  <th className="p-3">{L(lang, 'Question', 'Question', 'السؤال')}</th>
                  <th className="p-3">{L(lang, 'Saisie rapide réponse', 'Quick Answer Entry', 'إدخال الإجابة')}</th>
                  <th className="p-3 text-right">{L(lang, 'Points', 'Points', 'النقاط')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {testQuestions.map((q, idx) => (
                  <tr key={q.id} className="hover:bg-slate-50">
                    <td className="p-3 font-bold text-slate-700">Q{idx + 1}</td>
                    <td className="p-3 font-sans max-w-xs truncate">{lang === 'ar' ? q.intituleAr : q.intituleFr}</td>
                    <td className="p-3">
                      {q.optionsFr ? (
                        <div className="flex gap-1.5">
                          {q.optionsFr.map((_, oIdx) => (
                            <button
                              key={oIdx}
                              type="button"
                              onClick={() => setQuickAnswers({ ...quickAnswers, [q.id]: oIdx })}
                              className={`w-8 h-8 rounded-lg font-bold border transition-all cursor-pointer ${
                                quickAnswers[q.id] === oIdx
                                  ? 'bg-blue-700 text-white border-blue-800'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border-slate-200'
                              }`}
                            >
                              {String.fromCharCode(65 + oIdx)}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <input
                          type="text"
                          placeholder={L(lang, 'Note pt', 'Score', 'النقطة')}
                          value={quickShortScores[q.id] ?? ''}
                          onChange={(e) =>
                            setQuickShortScores({
                              ...quickShortScores,
                              [q.id]: Number(e.target.value)
                            })
                          }
                          className="w-20 px-2 py-1 rounded border border-slate-300 font-mono"
                        />
                      )}
                    </td>
                    <td className="p-3 text-right font-bold text-slate-700">{q.points} pt(s)</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="pt-3 border-t border-slate-200 flex justify-end">
            <button
              type="button"
              onClick={handleQuickGradingSubmit}
              className="min-h-[48px] px-6 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold flex items-center gap-2 cursor-pointer shadow-xs active:scale-95"
            >
              <Save className="w-4 h-4" />
              <span>{L(lang, 'Enregistrer la notation formateur', 'Save Trainer Grading', 'حفظ تنقيط المدرب')}</span>
            </button>
          </div>
        </div>
      )}

      {/* Historique des passages de tests */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <span className="text-xs font-bold text-slate-800">
            {L(lang, 'Historique des tentatives & résultats enregistrés', 'Attempt History & Recorded Scores', 'سجل المحاولات والنتائج المسجلة')}
          </span>
          <span className="text-xs text-slate-500 font-mono">
            {attempts.length} {L(lang, 'passage(s) enregistré(s)', 'attempt(s) recorded', 'محاولة مسجلة')}
          </span>
        </div>

        <div className="divide-y divide-slate-100 text-xs">
          {attempts.map((att) => {
            const recruit = recruits.find((r) => r.id === att.recrueId);
            return (
              <div key={att.id} className="p-3.5 sm:p-4 flex items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <div className="font-bold text-slate-900">
                    {recruit ? `${recruit.nom} ${recruit.prenom}` : att.recrueId}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono">
                    {L(lang, 'Date :', 'Date:', 'التاريخ:')} {att.datePassage.slice(0, 10)} • {L(lang, 'Mode :', 'Mode:', 'الطريقة:')} {att.mode}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-base font-black font-mono text-slate-900">
                    {att.noteSur20} / 20
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                      att.estReussi
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {att.estReussi ? L(lang, 'Admis', 'Passed', 'ناجح') : L(lang, 'Échec', 'Failed', 'راسب')}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
