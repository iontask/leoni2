/**
 * LEONI QualiTrack - Phase 2B : Matrice des Règles, Exigences Pratiques & Verrous Poka-Yoke
 * - Affiche les exigences pratiques structurées par poste (configuration BROUILLON à valider par LEONI).
 * - Rappelle que la théorie et l'urgence production ne compensent jamais une exigence pratique critique.
 * - Distingue clairement les exigences non dérogeables et les dérogations tracées en prototype.
 */

import React from 'react';
import {
  ShieldAlert,
  Lock,
  CheckCircle2,
  FileCheck,
  Clock,
  Layers,
  GraduationCap,
  Sliders
} from 'lucide-react';
import {
  Language,
  PRACTICAL_EXERCISE_FAMILIES,
  PracticalExerciseFamily,
  SystemParameter,
  UserProfile,
  WORKSTATION_REQUIREMENTS_DEMO_NOTICE,
  Workstation,
  getLocalizedText
} from '../../../types';
import { TRANSLATIONS, L } from '../../../i18n/translations';

interface WorkstationRulesTabProps {
  workstations: Workstation[];
  parameters: SystemParameter[];
  currentUser: UserProfile;
  lang: Language;
}

export const WorkstationRulesTab: React.FC<WorkstationRulesTabProps> = ({
  workstations,
  parameters,
  lang
}) => {
  const t = TRANSLATIONS[lang];

  const assiduiteMin = Number(
    parameters.find((p) => p.cle === 'SEUIL_ASSIDUITE_POSTE_CRITIQUE')?.valeur ?? 100
  );
  const noteCritiqueMin = Number(
    parameters.find((p) => p.cle === 'NOTE_MIN_POSTE_CRITIQUE')?.valeur ?? 16
  );
  const dureeEcole = Number(
    parameters.find((p) => p.cle === 'DUREE_ECOLE_JOURS')?.valeur ?? 5
  );
  const poidsPratique = Number(
    parameters.find((p) => p.cle === 'POIDS_RECOMMANDATION_PRATIQUE')?.valeur ?? 55
  );
  const poidsTheorie = Number(
    parameters.find((p) => p.cle === 'POIDS_RECOMMANDATION_THEORIE')?.valeur ?? 25
  );
  const poidsAssiduite = Number(
    parameters.find((p) => p.cle === 'POIDS_RECOMMANDATION_ASSIDUITE')?.valeur ?? 20
  );
  const validiteDefautMois = Number(
    parameters.find((p) => p.cle === 'VALIDITE_EXERCICE_PRATIQUE_DEFAUT_MOIS')?.valeur ?? 12
  );

  const getFamilyLabel = (family: PracticalExerciseFamily) =>
    getLocalizedText(PRACTICAL_EXERCISE_FAMILIES[family].label, lang);

  return (
    <div className="space-y-6">
      {/* En-tête de la matrice */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-2">
        <div className="flex items-center gap-2.5">
          <ShieldAlert className="w-6 h-6 text-rose-600" />
          <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
            {t.tabWorkstationRules}
          </h2>
        </div>
        <p className="text-xs text-slate-500">
          {L(
            lang,
            'Principe Phase 2B : la note théorique ne compense jamais une compétence pratique manquante ou insuffisante, et l’urgence production ne contourne jamais une exigence critique. Les grilles et seuils ci-dessous sont des paramètres provisoires de démonstration à valider par LEONI.',
            'Phase 2B principle: theory scores never compensate missing or insufficient practical skills, and production urgency never overrides critical requirements. Rubrics and thresholds below are provisional demo parameters pending LEONI validation.'
          )}
        </p>
      </div>

      {/* Cartes des 4 règles directrices */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-2">
          <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center font-bold">
            <Clock className="w-4 h-4" />
          </div>
          <span className="text-[10px] uppercase font-bold text-slate-400 block">
            {L(lang, 'Assiduité École', 'School Attendance')}
          </span>
          <div className="text-xl font-extrabold text-slate-900 font-mono">
            {assiduiteMin}% ({dureeEcole}/{dureeEcole} {L(lang, 'jours', 'days')})
          </div>
          <p className="text-[11px] text-slate-500">
            {L(
              lang,
              'Présence requise sur le cycle école initial avant affectation.',
              'Attendance required across the initial training cycle before assignment.'
            )}
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-2">
          <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold">
            <GraduationCap className="w-4 h-4" />
          </div>
          <span className="text-[10px] uppercase font-bold text-slate-400 block">
            {L(lang, 'Seuil Théorie Critique', 'Critical Theory Threshold')}
          </span>
          <div className="text-xl font-extrabold text-emerald-700 font-mono">
            {noteCritiqueMin} / 20
          </div>
          <p className="text-[11px] text-slate-500">
            {L(
              lang,
              'Condition nécessaire mais jamais suffisante sans exercices pratiques validés.',
              'Necessary condition, never sufficient without validated practical exercises.'
            )}
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-2">
          <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold">
            <FileCheck className="w-4 h-4" />
          </div>
          <span className="text-[10px] uppercase font-bold text-slate-400 block">
            {L(lang, 'Exercices Pratiques (3 familles)', 'Practical Exercises (3 families)')}
          </span>
          <div className="text-xl font-extrabold text-indigo-700 font-mono">
            {validiteDefautMois} {L(lang, 'mois', 'mo')}
          </div>
          <p className="text-[11px] text-slate-500">
            {L(
              lang,
              'Validité par défaut des tentatives complètes validées formateur (grilles BROUILLON).',
              'Default validity of trainer-validated complete attempts (DRAFT rubrics).'
            )}
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-2">
          <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center font-bold">
            <Sliders className="w-4 h-4" />
          </div>
          <span className="text-[10px] uppercase font-bold text-slate-400 block">
            {L(lang, 'Pondération Score Secondaire', 'Secondary Score Weights')}
          </span>
          <div className="text-lg font-extrabold text-amber-800 font-mono">
            {poidsPratique}% / {poidsTheorie}% / {poidsAssiduite}%
          </div>
          <p className="text-[11px] text-slate-500">
            {L(
              lang,
              'Pratique / Théorie / Assiduité — provisoire à valider par LEONI (subordonné au statut).',
              'Practical / Theory / Attendance — provisional pending LEONI validation (subordinate to status).'
            )}
          </p>
        </div>
      </div>

      {/* Tableau comparatif : Postes & Exigences pratiques configurées */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-sm text-slate-900">
            {L(
              lang,
              'Matrice des exigences pratiques & verrous Poka-Yoke par poste',
              'Workstation Practical Requirements & Poka-Yoke Matrix'
            )}
          </h3>
          <span className="text-[11px] text-amber-800 font-semibold">
            {getLocalizedText(WORKSTATION_REQUIREMENTS_DEMO_NOTICE, lang)}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100/70 text-slate-600 font-bold uppercase text-[10px] tracking-wider border-b border-slate-200">
              <tr>
                <th className="p-3.5">{L(lang, 'Poste & Code', 'Workstation & Code')}</th>
                <th className="p-3.5">{L(lang, 'Typologie', 'Typology')}</th>
                <th className="p-3.5">{L(lang, 'Seuil Théorie', 'Theory Threshold')}</th>
                <th className="p-3.5">{L(lang, 'Exigences Pratiques Configurées', 'Configured Practical Requirements')}</th>
                <th className="p-3.5">{L(lang, 'Dérogation', 'Waiver')}</th>
                <th className="p-3.5">{L(lang, 'Verrou Poka-Yoke', 'Poka-Yoke Lock')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
              {workstations.map((ws) => {
                const isCritique = ws.typologie === 'CRITIQUE';
                const reqs = ws.exigencesPratiques || [];
                const hasNonDerogable = reqs.some((r) => r.obligatoire && !r.derogeable);

                return (
                  <tr key={ws.id} className="hover:bg-slate-50 transition-colors">
                    <td className="p-3.5 font-bold text-slate-900">
                      <div className="font-mono text-xs text-blue-700">{ws.code}</div>
                      <div>{lang === 'ar' ? ws.intituleAr : ws.intituleFr}</div>
                      <div className="text-[11px] text-slate-400 font-normal">
                        {ws.segment} - {ws.ligne}
                      </div>
                    </td>

                    <td className="p-3.5">
                      <span
                        className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                          isCritique
                            ? 'bg-rose-100 text-rose-800 border border-rose-200'
                            : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        }`}
                      >
                        {isCritique ? t.workstationCritical : t.workstationInitial}
                      </span>
                    </td>

                    <td className="p-3.5 font-mono">
                      <span className={isCritique ? 'font-bold text-rose-700' : 'text-slate-600'}>
                        ≥ {ws.prerequis.noteEcoleMin}/20
                      </span>
                    </td>

                    <td className="p-3.5">
                      {reqs.length > 0 ? (
                        <div className="space-y-1">
                          {reqs.map((r) => (
                            <div key={r.id} className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span className="font-bold text-slate-800">
                                {getFamilyLabel(r.exerciseFamily)}
                              </span>
                              <span className="font-mono text-blue-700">≥ {r.niveauMinimalRequis}%</span>
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded ${
                                  r.obligatoire
                                    ? 'bg-slate-200 text-slate-800'
                                    : 'bg-slate-100 text-slate-500'
                                }`}
                              >
                                {r.obligatoire
                                  ? L(lang, 'Oblig.', 'Mand.')
                                  : L(lang, 'Opt.', 'Opt.')}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="text-slate-400 text-[11px]">
                          {L(lang, 'Aucune (prérequis école seuls)', 'None (school prerequisites only)')}
                        </span>
                      )}
                    </td>

                    <td className="p-3.5">
                      {hasNonDerogable ? (
                        <span className="text-rose-800 font-bold bg-rose-50 px-2 py-0.5 rounded border border-rose-200 text-[11px]">
                          {L(lang, 'Interdite (non dérogeable)', 'Forbidden (non-derogable)')}
                        </span>
                      ) : (
                        <span className="text-amber-800 font-semibold bg-amber-50 px-2 py-0.5 rounded border border-amber-200 text-[11px]">
                          {L(lang, 'Encadrée & tracée', 'Controlled & traced')}
                        </span>
                      )}
                    </td>

                    <td className="p-3.5">
                      {isCritique || reqs.some((r) => r.obligatoire) ? (
                        <div className="flex items-center gap-1 text-rose-700 font-bold">
                          <Lock className="w-3.5 h-3.5" />
                          <span>
                            {L(lang, 'Bloquant sans validation pratique', 'Blocking without practical pass')}
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 text-emerald-700 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{L(lang, 'Prérequis école', 'School prerequisites')}</span>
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

      {/* Protocole de dérogation honnête (Phase 2B) */}
      <div className="bg-slate-900 text-white p-5 rounded-2xl shadow-sm space-y-3">
        <div className="flex items-center gap-2">
          <Layers className="w-5 h-5 text-amber-400" />
          <h3 className="font-bold text-sm sm:text-base">
            {L(
              lang,
              'Protocole de dérogation exceptionnelle (sans fabrication de compétence)',
              'Exceptional Waiver Protocol (zero fabricated skills)'
            )}
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1 text-xs">
          <div className="bg-white/10 p-3 rounded-xl border border-white/10 space-y-1">
            <span className="font-bold text-amber-300 block">
              {L(lang, '1. Distinction des blocages', '1. Distinct Blocking Reasons')}
            </span>
            <span className="text-slate-300">
              {L(
                lang,
                'Le moteur distingue clairement données pratiques manquantes, compétence insuffisante et évaluation expirée ou de version incompatible. Une exigence non dérogeable reste strictement bloquée.',
                'The engine distinguishes missing practical data, insufficient skill, and expired or incompatible rubric version. A non-derogable requirement stays strictly blocked.'
              )}
            </span>
          </div>

          <div className="bg-white/10 p-3 rounded-xl border border-white/10 space-y-1">
            <span className="font-bold text-amber-300 block">
              {L(lang, '2. Aucune validation automatique', '2. Zero Automatic Validation')}
            </span>
            <span className="text-slate-300">
              {L(
                lang,
                'Une affectation dérogatoire conserve le statut initial (NON_RECOMMANDE ou DONNEES_INSUFFISANTES) et n’écrit jamais testPratiqueValide = true ni aucun score artificiel.',
                'A waiver assignment preserves the initial status (NON_RECOMMANDE or DONNEES_INSUFFISANTES) and never writes testPratiqueValide = true or any fabricated score.'
              )}
            </span>
          </div>

          <div className="bg-white/10 p-3 rounded-xl border border-white/10 space-y-1">
            <span className="font-bold text-amber-300 block">
              {L(lang, '3. Instantané & Audit local', '3. Snapshot & Local Audit')}
            </span>
            <span className="text-slate-300">
              {L(
                lang,
                'Un instantané immuable de la recommandation est conservé localement avec le rôle simulé (non authentifié en prototype) et le motif obligatoire.',
                'An immutable recommendation snapshot is stored locally with the simulated role (unauthenticated in prototype) and mandatory justification.'
              )}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
