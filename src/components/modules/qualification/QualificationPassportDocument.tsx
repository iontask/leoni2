/**
 * LEONI QualiTrack - Document Imprimable A4 du Passeport de Qualification (Phase 3B)
 *
 * GARANTIES ARCHITECTURALES :
 * - Rend EXCLUSIVEMENT un `QualificationPassportViewModel` figé (issu d'un `QualificationDecisionSnapshot`
 *   ou d'un aperçu explicitement marqué `BROUILLON – NON VALIDÉ`).
 * - ZÉRO élément interactif (<button>, <select>, <input>, <textarea>) dans la zone imprimable.
 * - ZÉRO signature manuscrite, ZÉRO cachet officiel, ZÉRO illustration SVG présentée comme preuve.
 * - ZÉRO donnée sensible hors instantané (CIN strictement masquée, aucun téléphone/adresse/date de naissance/CNI).
 * - Lisible en noir et blanc (bordures contrastées, statuts textuels explicites ne dépendant jamais uniquement de la couleur).
 * - Cohérence FR / EN / AR avec direction RTL native (`dir="rtl"` en arabe) ; libellés structurels traduits,
 *   observations libres restituées telles qu'enregistrées sans réinvention.
 */

import React from 'react';
import {
  Language,
  PRACTICAL_EXERCISE_FAMILIES,
  PassportVersionStatus,
  QualificationPassportViewModel,
  RoleValidationCurrentStatus,
  ValidationActionType
} from '../../../types';
import {
  L,
  formatDateDisplay,
  getProductionQualificationLabel,
  getRecruitLifecycleLabel,
  getRoleLabel
} from '../../../i18n/translations';
import { PassportLearningCurve } from './PassportLearningCurve';

export interface QualificationPassportDocumentProps {
  model: QualificationPassportViewModel;
  lang: Language;
  orientation?: 'PORTRAIT' | 'LANDSCAPE';
}

function getVersionStatusLabel(
  status: PassportVersionStatus | 'BROUILLON',
  lang: Language
): string {
  switch (status) {
    case 'ACTIVE':
      return L(lang, 'DÉCISION ACTIVE', 'ACTIVE DECISION', 'قرار نشط');
    case 'REMPLACEE':
      return L(lang, 'REMPLACÉE PAR UNE VERSION PLUS RÉCENTE', 'SUPERSEDED BY NEWER VERSION', 'مُستبدلة بنسخة أحدث');
    case 'ROUVERTE':
      return L(lang, 'ROUVERTE / ANNULÉE', 'REOPENED / CANCELLED', 'مُعاد فتحها / ملغاة');
    case 'REVOQUEE':
      return L(lang, 'RÉVOQUÉE', 'REVOKED', 'مُلغاة');
    case 'BROUILLON':
      return L(lang, 'BROUILLON – NON VALIDÉ', 'DRAFT – NOT VALIDATED', 'مسودة – غير مصادق عليها');
  }
}

function getValidationActionLabel(action: ValidationActionType, lang: Language): string {
  switch (action) {
    case 'VALIDATION_PRATIQUE_FORMATEUR':
      return L(lang, 'Validation pratique Formateur', 'Trainer practical validation', 'مصادقة المكون العملية');
    case 'CO_VALIDATION_PRATIQUE_QUALITE':
      return L(lang, 'Co-validation pratique Qualité', 'Quality practical co-validation', 'المصادقة المشتركة للجودة');
    case 'VISA_FORMATEUR_CARRE_MAGIQUE':
      return L(lang, 'Visa Formateur (Carré Magique)', 'Trainer Visa (Magic Square)', 'تأشيرة المكون (المربع السحري)');
    case 'VISA_SHIFT_LEADER':
      return L(lang, 'Visa Chef d’Équipe (Shift Leader)', 'Shift Leader Visa', 'تأشيرة رئيس الفريق');
    case 'VISA_PRODUCTION_RFM':
      return L(lang, 'Visa Production (RFM)', 'Production Visa (RFM)', 'تأشيرة مسؤول الإنتاج');
    case 'VISA_QUALITE_FINAL':
      return L(lang, 'Visa Qualité final', 'Final Quality Visa', 'تأشيرة الجودة النهائية');
    case 'DECISION_FINALE_QUALIFICATION':
      return L(lang, 'Décision finale de qualification', 'Final qualification decision', 'قرار التأهيل النهائي');
    case 'REOUVERTURE_QUALIFICATION':
      return L(lang, 'Réouverture de décision', 'Decision reopening', 'إعادة فتح القرار');
    case 'REVOCATION_VISA':
      return L(lang, 'Révocation de visa', 'Visa revocation', 'إلغاء التأشيرة');
    case 'DEROGATION_QUALIFICATION':
      return L(lang, 'Dérogation formelle', 'Formal waiver', 'استثناء رسمي');
  }
}

function getVisaStatusLabel(status: RoleValidationCurrentStatus, lang: Language): string {
  switch (status) {
    case 'ACTIF':
      return L(lang, 'ACTIF', 'ACTIVE', 'نشط');
    case 'OBSOLETE':
      return L(lang, 'OBSOLÈTE', 'OBSOLETE', 'متقادم');
    case 'REVOQUE':
      return L(lang, 'RÉVOQUÉ', 'REVOKED', 'ملغى');
  }
}

function getCoValidationLabel(statut: string, required: boolean, lang: Language): string {
  if (!required && statut === 'NON_APPLICABLE') {
    return L(lang, 'Non requise sur ce poste', 'Not required for workstation', 'غير مطلوبة لهذا المنصب');
  }
  switch (statut) {
    case 'CO_VALIDEE_QUALITE':
      return L(lang, 'CO-VALIDÉE QUALITÉ', 'QUALITY CO-VALIDATED', 'مصادقة مشتركة من الجودة');
    case 'REFUSEE_QUALITE':
      return L(lang, 'REFUSÉE QUALITÉ', 'QUALITY REFUSED', 'مرفوضة من الجودة');
    case 'EN_ATTENTE_QUALITE':
      return L(lang, 'EN ATTENTE QUALITÉ', 'PENDING QUALITY', 'بانتظار الجودة');
    default:
      return statut;
  }
}

function getPracticeFamilyLabel(family: keyof typeof PRACTICAL_EXERCISE_FAMILIES, lang: Language): string {
  const meta = PRACTICAL_EXERCISE_FAMILIES[family];
  if (!meta) return family;
  return lang === 'ar' ? meta.label.ar : lang === 'en' ? meta.label.en : meta.label.fr;
}

export const QualificationPassportDocument: React.FC<QualificationPassportDocumentProps> = ({
  model,
  lang,
  orientation = 'PORTRAIT'
}) => {
  const isRtl = lang === 'ar';
  const {
    sectionA_Identification: idSec,
    sectionB_Statuts: statusSec,
    sectionC_Ecole: schoolSec,
    sectionD_ExercicesPratiques: practiceSec,
    sectionE_SuiviCarreMagique: cmSec,
    sectionF_Decision: decisionSec,
    sectionG_Visas: visasSec,
    sectionH_Tracabilite: traceSec
  } = model;

  const isDraft = model.mode === 'BROUILLON_APERCU';
  const hasIntegrityIssue = Boolean(model.integrity && !model.integrity.isTechnicallyCoherent);
  const versionLabel = getVersionStatusLabel(model.statutVersion, lang);

  const decisionBadgeText =
    decisionSec.decisionHumaine.decision === 'QUALIFIEE_PRODUCTION'
      ? L(lang, 'QUALIFIÉ PRODUCTION LEONI', 'LEONI PRODUCTION QUALIFIED', 'مؤهل للإنتاج لدى ليوني')
      : decisionSec.decisionHumaine.decision === 'NON_QUALIFIEE'
      ? L(lang, 'NON QUALIFIÉ PRODUCTION', 'NOT PRODUCTION QUALIFIED', 'غير مؤهل للإنتاج')
      : L(lang, 'BROUILLON – NON VALIDÉ', 'DRAFT – NOT VALIDATED', 'مسودة – غير مصادق عليها');

  return (
    <article
      id="qualification-passport-printable"
      dir={isRtl ? 'rtl' : 'ltr'}
      lang={lang}
      data-passport-mode={model.mode}
      data-passport-version={model.versionDecision ?? 'DRAFT'}
      className={`passport-print-root bg-white text-slate-900 p-6 sm:p-8 space-y-5 text-xs leading-relaxed ${
        orientation === 'LANDSCAPE' ? 'passport-sheet-landscape' : ''
      }`}
    >
      {/* En-tête de document structuré avec identifiant & version */}
      <header className="border-b-2 border-slate-900 pb-4 space-y-3 passport-avoid-break">
        {/* Bandeau filigrane explicite UNIQUEMENT en mode aperçu brouillon */}
        {isDraft && model.watermarkLabel && (
          <div
            data-testid="passport-draft-watermark"
            className="border-2 border-dashed border-slate-900 bg-amber-50 px-4 py-2.5 text-center space-y-1"
          >
            <div className="text-sm font-black tracking-wider text-slate-900">
              {lang === 'ar'
                ? model.watermarkLabel.ar
                : lang === 'en'
                ? model.watermarkLabel.en
                : model.watermarkLabel.fr}
            </div>
            <p className="text-[11px] text-slate-800">
              {L(
                lang,
                'Aperçu de préparation uniquement — aucune décision finale de qualification production enregistrée. Ce document ne vaut pas passeport de qualification.',
                'Preparation preview only — no final production qualification decision recorded. This document is not a qualification passport.',
                'معاينة تحضيرية فقط — لم يتم تسجيل أي قرار نهائي للتأهيل الإنتاجي. هذه الوثيقة لا تُعد جواز تأهيل.'
              )}
            </p>
          </div>
        )}

        {/* Avertissement de cohérence technique (si anomalie détectée sur l'instantané) */}
        {hasIntegrityIssue && model.integrity && (
          <div
            data-testid="passport-integrity-warning"
            role="alert"
            className="border-2 border-rose-800 bg-rose-50 px-4 py-3 space-y-1.5 text-rose-950"
          >
            <div className="font-black text-xs uppercase tracking-wide">
              [!] {lang === 'ar'
                ? model.integrity.warningTitleAr
                : lang === 'en'
                ? model.integrity.warningTitleEn
                : model.integrity.warningTitleFr}
            </div>
            <p className="text-[11px]">
              {L(
                lang,
                'Une incohérence technique a été détectée dans cet instantané. L’instantané n’a pas été modifié ; ne pas utiliser ce document comme décision valide sans vérification.',
                'A technical inconsistency was detected in this snapshot. The snapshot has not been altered; do not treat this document as a valid decision without verification.',
                'تم اكتشاف عدم تناسق تقني في هذه اللقطة. لم يتم تعديل اللقطة؛ لا تعتمد هذه الوثيقة كقرار صالح دون تحقق.'
              )}
            </p>
            <ul className="list-disc ps-5 text-[11px] space-y-0.5">
              {(lang === 'ar'
                ? model.integrity.anomaliesAr
                : lang === 'en'
                ? model.integrity.anomaliesEn
                : model.integrity.anomaliesFr
              ).map((anom, idx) => (
                <li key={idx} className="passport-wrap-text">
                  {anom}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold tracking-wide text-slate-700">
              <span className="text-xl font-black text-slate-950 tracking-tight">LEONI</span>
              <span aria-hidden="true">·</span>
              <span>WIRING SYSTEMS</span>
              <span aria-hidden="true">·</span>
              <span>QualiTrack (Prototype)</span>
            </div>
            <h1 className="text-base sm:text-lg font-extrabold text-slate-950 tracking-tight">
              {L(
                lang,
                'Passeport Individuel de Qualification Opérateur',
                'Individual Operator Qualification Passport',
                'جواز التأهيل الفردي للعامل'
              )}
            </h1>
            <p className="text-[11px] font-mono tabular-nums text-slate-700 passport-wrap-text">
              {L(lang, 'Décision', 'Decision', 'القرار')}:{' '}
              <strong>{idSec.decisionId || L(lang, 'Aucune (Brouillon)', 'None (Draft)', 'لا يوجد (مسودة)')}</strong>
              {' · '}
              {L(lang, 'Version', 'Version', 'النسخة')}:{' '}
              <strong>{idSec.versionDecision !== null ? `v${idSec.versionDecision}` : '—'}</strong>
              {' · '}
              <span>{versionLabel}</span>
            </p>
          </div>

          <div className="border border-slate-900 passport-border-bw px-3.5 py-2 text-start sm:text-end space-y-1 shrink-0 bg-slate-50">
            <div className="text-xs font-black text-slate-950 tracking-wide">
              {decisionBadgeText}
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-700">
              {L(lang, 'Date décision', 'Decision date', 'تاريخ القرار')}:{' '}
              {idSec.periodeParcours.dateDecision
                ? formatDateDisplay(idSec.periodeParcours.dateDecision)
                : '—'}
            </div>
            {decisionSec.derogation?.estDerogation && (
              <div className="text-[10px] font-bold text-slate-900 border-t border-slate-300 pt-1">
                {L(lang, 'AVEC DÉROGATION FORMELLE', 'WITH FORMAL WAIVER', 'باستثناء رسمي')}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* SECTION A — Identification minimale (JAMAIS téléphone, adresse, DOB, CNI, casier) */}
      <section aria-labelledby="passport-sec-a" className="space-y-2 passport-avoid-break">
        <h2
          id="passport-sec-a"
          className="text-xs font-extrabold text-slate-950 border-b border-slate-900 pb-1"
        >
          {L(lang, 'A. Identification minimale', 'A. Minimal Identification', 'أ. التعريف المختصر')}
        </h2>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2.5 border border-slate-300 passport-border-bw rounded-lg p-3 bg-slate-50/50">
          <div>
            <div className="text-[10px] font-semibold text-slate-600">
              {L(lang, 'Nom & Prénom', 'Full Name', 'الاسم والنسب')}
            </div>
            <div className="font-bold text-slate-950 passport-wrap-text">
              {idSec.nom} {idSec.prenom}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-semibold text-slate-600">
              {L(lang, 'Matricule', 'Employee ID', 'الرقم التسجيلي')}
            </div>
            <div className="font-mono tabular-nums font-bold text-slate-950">
              {idSec.matricule || L(lang, 'Non attribué', 'Not assigned', 'غير مسجل')}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-semibold text-slate-600">
              {L(lang, 'CIN (masqué)', 'National ID (masked)', 'البطاقة الوطنية (مخفية)')}
            </div>
            <div className="font-mono tabular-nums font-bold text-slate-950" data-testid="passport-cin-masked">
              {idSec.cinMasquee}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-semibold text-slate-600">
              {L(lang, 'Site', 'Plant / Site', 'الموقع')}
            </div>
            <div className="font-semibold text-slate-950">
              {idSec.siteNom
                ? `${idSec.siteNom}${idSec.siteCode ? ` (${idSec.siteCode})` : ''}`
                : idSec.siteCode || idSec.siteId}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-semibold text-slate-600">
              {L(lang, 'Segment / Ligne', 'Segment / Line', 'القطاع / الخط')}
            </div>
            <div className="font-semibold text-slate-950">
              {idSec.segment || '—'} / {idSec.ligne || '—'}
            </div>
          </div>

          <div className="col-span-2">
            <div className="text-[10px] font-semibold text-slate-600">
              {L(lang, 'Poste & Typologie', 'Workstation & Nature', 'المنصب والتصنيف')}
            </div>
            <div className="font-bold text-slate-950 passport-wrap-text">
              <span className="font-mono">{idSec.workstationCode}</span> — {idSec.workstationIntitule} ·{' '}
              <span className="font-mono">
                [{idSec.workstationNature === 'CRITIQUE'
                  ? L(lang, 'CRITIQUE', 'CRITICAL', 'حرج')
                  : L(lang, 'INITIAL', 'INITIAL', 'أولي')}]
              </span>
            </div>
          </div>

          <div>
            <div className="text-[10px] font-semibold text-slate-600">
              {L(lang, 'Période du parcours', 'Pathway period', 'فترة المسار')}
            </div>
            <div className="font-mono tabular-nums text-[11px] text-slate-900">
              {idSec.periodeParcours.dateEntree
                ? formatDateDisplay(idSec.periodeParcours.dateEntree)
                : idSec.periodeParcours.dateAffectation
                ? formatDateDisplay(idSec.periodeParcours.dateAffectation)
                : '—'}{' '}
              →{' '}
              {idSec.periodeParcours.dateDecision
                ? formatDateDisplay(idSec.periodeParcours.dateDecision)
                : L(lang, 'En cours', 'In progress', 'جاري')}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION B — Statuts séparés (Parcours d'intégration vs Qualification production) */}
      <section aria-labelledby="passport-sec-b" className="space-y-2 passport-avoid-break">
        <h2
          id="passport-sec-b"
          className="text-xs font-extrabold text-slate-950 border-b border-slate-900 pb-1"
        >
          {L(
            lang,
            'B. Statuts — Distinction Parcours d’intégration / Qualification production',
            'B. Statuses — Integration Pathway vs. Production Qualification',
            'ب. الحالات — التمييز بين مسار الإدماج وتأهيل الإنتاج'
          )}
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="border border-slate-400 passport-border-bw rounded-lg p-3 space-y-1">
            <div className="text-[10px] font-bold text-slate-600">
              {L(lang, '1. Statut du parcours d’intégration', '1. Integration Pathway Status', '1. حالة مسار الإدماج')}
            </div>
            <div className="text-sm font-black text-slate-950" data-testid="passport-lifecycle-status">
              {getRecruitLifecycleLabel(statusSec.statutParcours, lang)}
            </div>
            <div className="text-[11px] text-slate-700 font-mono">
              {statusSec.estParcoursValide
                ? L(lang, '[OUI] Parcours validé', '[YES] Pathway validated', '[نعم] المسار مصادق عليه')
                : L(lang, '[NON] Parcours non validé', '[NO] Pathway not validated', '[لا] المسار غير مصادق عليه')}
              {' · '}({statusSec.statutParcours})
            </div>
          </div>

          <div className="border border-slate-900 passport-border-bw rounded-lg p-3 space-y-1 bg-slate-50/70">
            <div className="text-[10px] font-bold text-slate-600">
              {L(
                lang,
                '2. Statut de qualification production LEONI',
                '2. LEONI Production Qualification Status',
                '2. حالة تأهيل الإنتاج لدى ليوني'
              )}
            </div>
            <div className="text-sm font-black text-slate-950" data-testid="passport-qualification-status">
              {getProductionQualificationLabel(statusSec.statutQualificationProduction, lang)}
            </div>
            <div className="text-[11px] text-slate-700 font-mono">
              {statusSec.estQualifieProduction
                ? L(lang, '[OUI] Qualifié production', '[YES] Production qualified', '[نعم] مؤهل للإنتاج')
                : L(lang, '[NON] Non qualifié production', '[NO] Not production qualified', '[لا] غير مؤهل للإنتاج')}
              {' · '}({statusSec.statutQualificationProduction})
            </div>
          </div>
        </div>

        <div className="border border-slate-300 passport-border-bw rounded-lg p-2.5 bg-slate-50 text-[11px] text-slate-800 space-y-1">
          <div>
            <strong>{L(lang, 'Règle de séparation :', 'Separation rule:', 'قاعدة الفصل:')}</strong>{' '}
            {L(
              lang,
              '« Parcours validé » atteste l’achèvement du cursus (école + suivi au poste) mais ne vaut jamais « Qualifié production » sans décision formelle et visas requis.',
              '"Validated pathway" certifies curriculum completion (school + workstation follow-up) and never equals "Production qualified" without formal decision and required visas.',
              '«المسار المصادق عليه» يثبت إتمام التدريب ولا يساوي أبداً «مؤهل للإنتاج» دون قرار رسمي والتأشيرات المطلوبة.'
            )}
          </div>
          {(statusSec.contientGrillesEnBrouillon || statusSec.echelleEvaluationProvisoire) && (
            <div>
              <strong>{L(lang, 'Mention grilles provisoires :', 'Provisional grids notice:', 'تنبيه الشبكات المؤقتة:')}</strong>{' '}
              {L(
                lang,
                'Certaines grilles d’exercices pratiques sont en statut BROUILLON et l’échelle 0 / 25 / 50 / 75 / 100 % demeure provisoire en attente de validation officielle LEONI.',
                'Some practical exercise rubrics are in DRAFT status and the 0 / 25 / 50 / 75 / 100% scale remains provisional pending official LEONI validation.',
                'بعض شبكات التمارين العملية في حالة مسودة ومقياس 0/25/50/75/100% مؤقت بانتظار المصادقة الرسمية من ليوني.'
              )}
            </div>
          )}
          {statusSec.dateCibleRequalification90J && (
            <div className="font-mono tabular-nums">
              <strong>{L(lang, 'Échéance requalification 90J :', '90-Day requalification due:', 'موعد إعادة التأهيل 90 يوماً:')}</strong>{' '}
              {formatDateDisplay(statusSec.dateCibleRequalification90J)}
            </div>
          )}
        </div>
      </section>

      {/* SECTION C — École (notes /20 conservées dans leur unité d'origine sans conversion) */}
      <section aria-labelledby="passport-sec-c" className="space-y-2 passport-avoid-break">
        <h2
          id="passport-sec-c"
          className="text-xs font-extrabold text-slate-950 border-b border-slate-900 pb-1"
        >
          {L(lang, 'C. École de formation', 'C. Training School', 'ج. مدرسة التكوين')}
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border border-slate-300 passport-border-bw rounded-lg p-3">
          <div>
            <div className="text-[10px] font-semibold text-slate-600">
              {L(lang, 'Assiduité enregistrée', 'Recorded attendance', 'الحضور المسجل')}
            </div>
            <div className="font-mono tabular-nums font-bold text-slate-950">
              {schoolSec.joursValides} / {schoolSec.joursRequis}{' '}
              {L(lang, 'jours', 'days', 'أيام')} ·{' '}
              {schoolSec.ecoleValidee
                ? L(lang, 'École validée', 'School validated', 'مصادق عليها')
                : L(lang, 'Non validée', 'Not validated', 'غير مصادق عليها')}
            </div>
            {schoolSec.dateValidationEcole && (
              <div className="text-[10px] font-mono text-slate-600">
                {L(lang, 'Validée le', 'Validated on', 'بتاريخ')}:{' '}
                {formatDateDisplay(schoolSec.dateValidationEcole)}
              </div>
            )}
          </div>

          <div>
            <div className="text-[10px] font-semibold text-slate-600">
              {L(lang, 'Résultat théorique (unité d’origine /20)', 'Theoretical score (original /20 unit)', 'النقطة النظرية (الوحدة الأصلية /20)')}
            </div>
            <div className="font-mono tabular-nums font-bold text-slate-950" data-testid="passport-theory-score">
              {schoolSec.noteTheorieSur20 !== null
                ? `${schoolSec.noteTheorieSur20} / 20`
                : L(lang, 'Non renseigné', 'Not recorded', 'غير مسجل')}
            </div>
            <div className="text-[10px] text-slate-600">
              {L(lang, 'Conservé sur 20 sans conversion arbitraire.', 'Preserved on /20 with no arbitrary conversion.', 'محفوظ على 20 دون تحويل.')}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-semibold text-slate-600">
              {L(
                lang,
                'Résultat pratique historique hérité (séparé des preuves structurées)',
                'Legacy practical score (separate from structured evidence)',
                'النتيجة العملية التاريخية (منفصلة عن الإثباتات المهيكلة)'
              )}
            </div>
            <div className="font-mono tabular-nums font-bold text-slate-950" data-testid="passport-legacy-practical-score">
              {schoolSec.notePratiqueLegacySur20 !== null
                ? `${schoolSec.notePratiqueLegacySur20} / 20`
                : L(lang, 'Aucun score historique /20', 'No legacy /20 score', 'لا توجد نقطة تاريخية /20')}
            </div>
            <div className="text-[10px] text-slate-600">
              {L(
                lang,
                'Trace historique uniquement — ne remplace pas les exercices pratiques structurés (Section D).',
                'Historical trace only — does not replace structured practical exercises (Section D).',
                'أثر تاريخي فقط — لا يعوض التمارين العملية المهيكلة (القسم د).'
              )}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION D — Exercices pratiques structurés (aucune illustration SVG présentée comme preuve) */}
      <section aria-labelledby="passport-sec-d" className="space-y-2">
        <h2
          id="passport-sec-d"
          className="text-xs font-extrabold text-slate-950 border-b border-slate-900 pb-1"
        >
          {L(
            lang,
            'D. Exercices pratiques structurés (preuves retenues dans l’instantané)',
            'D. Structured Practical Exercises (snapshot-frozen evidence)',
            'د. التمارين العملية المهيكلة (الإثباتات المحفوظة في اللقطة)'
          )}
        </h2>

        {practiceSec.length === 0 ? (
          <div className="border border-slate-300 passport-border-bw rounded-lg p-3 text-slate-700">
            {L(
              lang,
              'Aucun exercice pratique structuré retenu dans cet instantané.',
              'No structured practical exercise recorded in this snapshot.',
              'لا يوجد أي تمرين عملي مهيكل محفوظ في هذه اللقطة.'
            )}
          </div>
        ) : (
          <div className="passport-table-wrapper overflow-x-auto">
            <table className="w-full text-[11px] border-collapse border border-slate-400 passport-border-bw">
              <thead>
                <tr className="bg-slate-100 text-slate-950 border-b border-slate-400 passport-border-bw">
                  <th scope="col" className="p-2 text-start font-bold border-e border-slate-300">
                    {L(lang, 'Famille & Code', 'Family & Code', 'الفئة والرمز')}
                  </th>
                  <th scope="col" className="p-2 text-start font-bold border-e border-slate-300">
                    {L(lang, 'Grille & Date', 'Rubric & Date', 'الشبكة والتاريخ')}
                  </th>
                  <th scope="col" className="p-2 text-start font-bold border-e border-slate-300">
                    {L(lang, 'Résultat Formateur', 'Trainer Result', 'نتيجة المكون')}
                  </th>
                  <th scope="col" className="p-2 text-start font-bold border-e border-slate-300">
                    {L(lang, 'Co-validation Qualité', 'Quality Co-validation', 'مصادقة الجودة المشتركة')}
                  </th>
                  <th scope="col" className="p-2 text-start font-bold">
                    {L(lang, 'Synthèse critères & Critiques NOK', 'Criteria Summary & Critical NOK', 'ملخص المعايير والحاسمة غير المطابقة')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {practiceSec.map((ex) => (
                  <tr
                    key={`${ex.attemptId}-${ex.exerciseFamily}`}
                    className="border-b border-slate-300 align-top"
                  >
                    <td className="p-2 border-e border-slate-300 passport-wrap-text">
                      <div className="font-bold text-slate-950">
                        {getPracticeFamilyLabel(ex.exerciseFamily, lang)}
                      </div>
                      <div className="font-mono text-[10px] text-slate-700">
                        {ex.exerciseCode || ex.exerciseFamily} · #{ex.attemptId} (v{ex.versionTentative})
                      </div>
                    </td>
                    <td className="p-2 border-e border-slate-300 font-mono tabular-nums text-[10px]">
                      <div className="font-bold text-slate-900">
                        {ex.versionGrille} [{ex.statutGrille}]
                      </div>
                      <div className="text-slate-700">
                        {ex.dateCloture ? formatDateDisplay(ex.dateCloture) : '—'}
                      </div>
                    </td>
                    <td className="p-2 border-e border-slate-300">
                      <div className="font-bold text-slate-950">{ex.decisionFormateur}</div>
                      <div className="font-mono tabular-nums text-[10px] text-slate-700">
                        {L(lang, 'Score indicatif :', 'Indicative score:', 'المعدل التوجيهي:')}{' '}
                        {typeof ex.scoreMoyenIndicatifPourcent === 'number'
                          ? `${ex.scoreMoyenIndicatifPourcent}%`
                          : '—'}
                      </div>
                    </td>
                    <td className="p-2 border-e border-slate-300 passport-wrap-text">
                      <div className="font-bold text-slate-950">
                        {getCoValidationLabel(
                          ex.coValidationQualiteStatut,
                          ex.coValidationQualiteRequise,
                          lang
                        )}
                      </div>
                      {ex.coValidationQualiteParNom && (
                        <div className="text-[10px] text-slate-700">
                          {ex.coValidationQualiteParNom}
                          {ex.coValidationQualiteDate
                            ? ` · ${formatDateDisplay(ex.coValidationQualiteDate)}`
                            : ''}
                        </div>
                      )}
                      {ex.coValidationQualiteCommentaire && (
                        <div className="text-[10px] italic text-slate-700 mt-0.5 passport-wrap-text">
                          {ex.coValidationQualiteCommentaire}
                        </div>
                      )}
                    </td>
                    <td className="p-2 passport-wrap-text">
                      {ex.criteresTotalCount !== null ? (
                        <div className="font-mono tabular-nums text-[10px] text-slate-800">
                          {L(lang, 'Évalués :', 'Evaluated:', 'المقيّمة:')}{' '}
                          {ex.criteresEvaluesCount ?? '—'}/{ex.criteresTotalCount}
                          {typeof ex.criteresNonEvaluesCount === 'number' &&
                            ex.criteresNonEvaluesCount > 0 &&
                            ` (${ex.criteresNonEvaluesCount} NON_EVALUE)`}
                        </div>
                      ) : (
                        <div className="text-[10px] text-slate-600">
                          {L(lang, 'Synthèse détaillée non archivée sur cette version.', 'Detailed breakdown not archived on this version.', 'التفصيل غير مؤرشف في هذه النسخة.')}
                        </div>
                      )}
                      {ex.criteresCritiquesNonConformes.length > 0 ? (
                        <ul className="list-disc ps-4 mt-1 text-[10px] font-semibold text-rose-900">
                          {ex.criteresCritiquesNonConformes.map((c) => (
                            <li key={c.code}>
                              [{c.code}] {c.libelleFr} ({c.niveau}
                              {typeof c.niveau === 'number' ? '%' : ''})
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <div className="text-[10px] text-slate-700 mt-0.5">
                          {L(lang, 'Aucun critère critique NOK signalé.', 'No critical NOK criterion reported.', 'لا يوجد معيار حرج غير مطابق.')}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* SECTION E — Suivi au poste et Carré Magique */}
      <section aria-labelledby="passport-sec-e" className="space-y-3">
        <h2
          id="passport-sec-e"
          className="text-xs font-extrabold text-slate-950 border-b border-slate-900 pb-1"
        >
          {L(
            lang,
            'E. Suivi au poste et Carré Magique',
            'E. Workstation Follow-up and Magic Square',
            'هـ. التتبع بالمنصب والمربع السحري'
          )}
        </h2>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 border border-slate-300 passport-border-bw rounded-lg p-3 passport-avoid-break">
          <div>
            <div className="text-[10px] font-semibold text-slate-600">
              {L(lang, 'Durée de suivi enregistrée', 'Recorded follow-up duration', 'مدة التتبع المسجلة')}
            </div>
            <div className="font-mono tabular-nums font-bold text-slate-950">
              {cmSec.joursSuiviCompletes}
              {cmSec.joursSuiviRequis !== null ? ` / ${cmSec.joursSuiviRequis}` : ''}{' '}
              {L(lang, 'jours', 'days', 'أيام')}
            </div>
            {(cmSec.dateDebutSuivi || cmSec.dateFinSuivi) && (
              <div className="text-[10px] font-mono text-slate-600">
                {cmSec.dateDebutSuivi ? formatDateDisplay(cmSec.dateDebutSuivi) : '—'} →{' '}
                {cmSec.dateFinSuivi ? formatDateDisplay(cmSec.dateFinSuivi) : '—'}
              </div>
            )}
          </div>

          <div>
            <div className="text-[10px] font-semibold text-slate-600">
              {L(lang, 'Score global Carré Magique', 'Magic Square Overall Score', 'المعدل العام للمربع السحري')}
            </div>
            <div className="font-mono tabular-nums font-black text-slate-950 text-sm">
              {cmSec.scoreGlobalPourcent !== null
                ? `${cmSec.scoreGlobalPourcent}%`
                : L(lang, 'Non évalué', 'Not evaluated', 'غير مقيّم')}
            </div>
            {cmSec.tauxAQLObserve !== null && (
              <div className="text-[10px] font-mono tabular-nums text-slate-700">
                AQL : {cmSec.tauxAQLObserve}%
              </div>
            )}
          </div>

          <div>
            <div className="text-[10px] font-semibold text-slate-600">
              {L(lang, 'Complétude & NON_EVALUE', 'Completeness & NON_EVALUE', 'الاكتمال وغير المقيمة')}
            </div>
            <div className="font-mono tabular-nums font-bold text-slate-950">
              {cmSec.completudePourcent !== null ? `${cmSec.completudePourcent}%` : '—'}
            </div>
            <div className="text-[10px] font-mono tabular-nums text-slate-700">
              NON_EVALUE :{' '}
              {cmSec.criteresNonEvaluesCount !== null ? cmSec.criteresNonEvaluesCount : '—'}
              {cmSec.criteresTotalCount !== null ? ` / ${cmSec.criteresTotalCount}` : ''}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-semibold text-slate-600">
              {L(lang, 'Critères bloquants', 'Blocking criteria', 'المعايير الحاسمة')}
            </div>
            <div className="font-bold text-slate-950">
              {cmSec.criteresBloquantsConformes === null
                ? '—'
                : cmSec.criteresBloquantsConformes
                ? L(lang, '[CONFORMES] 0 bloquant NOK', '[COMPLIANT] 0 blocking NOK', '[مطابقة] 0 حرج غير مطابق')
                : L(
                    lang,
                    `[NON CONFORMES] ${cmSec.criteresBloquantsNOK.length} bloquant(s) NOK`,
                    `[NON-COMPLIANT] ${cmSec.criteresBloquantsNOK.length} blocking NOK`,
                    `[غير مطابقة] ${cmSec.criteresBloquantsNOK.length} معايير حاسمة`
                  )}
            </div>
            {cmSec.niveauMinBloquantRequis !== null && (
              <div className="text-[10px] font-mono tabular-nums text-slate-700">
                {L(lang, 'Niveau requis :', 'Required level:', 'المستوى المطلوب:')}{' '}
                ≥ {cmSec.niveauMinBloquantRequis}%
              </div>
            )}
          </div>
        </div>

        {/* Scores par phase */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 passport-avoid-break">
          <div className="border border-slate-300 passport-border-bw rounded-lg p-2.5">
            <div className="text-[10px] font-semibold text-slate-600">
              {L(lang, 'Phase 1 (Niveau I — coeff. 0,24)', 'Phase 1 (Level I — coeff. 0.24)', 'المرحلة 1 (المستوى I)')}
            </div>
            <div className="font-mono tabular-nums font-bold text-slate-950">
              {cmSec.scorePhase1Sur1 !== null
                ? `${cmSec.scorePhase1Sur1.toFixed(2)} / 0.24 (${cmSec.scorePhase1Pourcent ?? '—'}%)`
                : L(lang, 'Non détaillé dans cet instantané', 'Not broken down in snapshot', 'غير مفصل في اللقطة')}
            </div>
          </div>

          <div className="border border-slate-300 passport-border-bw rounded-lg p-2.5">
            <div className="text-[10px] font-semibold text-slate-600">
              {L(lang, 'Phase 2 (Niveau L — coeff. 0,50)', 'Phase 2 (Level L — coeff. 0.50)', 'المرحلة 2 (المستوى L)')}
            </div>
            <div className="font-mono tabular-nums font-bold text-slate-950">
              {cmSec.scorePhase2Sur1 !== null
                ? `${cmSec.scorePhase2Sur1.toFixed(2)} / 0.50 (${cmSec.scorePhase2Pourcent ?? '—'}%)`
                : L(lang, 'Non détaillé dans cet instantané', 'Not broken down in snapshot', 'غير مفصل في اللقطة')}
            </div>
          </div>

          <div className="border border-slate-300 passport-border-bw rounded-lg p-2.5">
            <div className="text-[10px] font-semibold text-slate-600">
              {L(lang, 'Phase 3 (Niveau U — coeff. 0,26)', 'Phase 3 (Level U — coeff. 0.26)', 'المرحلة 3 (المستوى U)')}
            </div>
            <div className="font-mono tabular-nums font-bold text-slate-950">
              {cmSec.scorePhase3Sur1 !== null
                ? `${cmSec.scorePhase3Sur1.toFixed(2)} / 0.26 (${cmSec.scorePhase3Pourcent ?? '—'}%)`
                : L(lang, 'Non détaillé dans cet instantané', 'Not broken down in snapshot', 'غير مفصل في اللقطة')}
            </div>
          </div>
        </div>

        {/* Critères bloquants NOK / Défauts / Prolongation enregistrés dans l'instantané */}
        {(cmSec.criteresBloquantsNOK.length > 0 ||
          cmSec.totalDefautsEnregistres !== null ||
          cmSec.prolongationEnregistree) && (
          <div className="border border-slate-300 passport-border-bw rounded-lg p-3 space-y-1.5 bg-slate-50/60 passport-avoid-break">
            {cmSec.criteresBloquantsNOK.length > 0 && (
              <div>
                <div className="font-bold text-rose-950 text-[11px]">
                  {L(lang, 'Critères bloquants non conformes :', 'Non-compliant blocking criteria:', 'المعايير الحاسمة غير المطابقة:')}
                </div>
                <ul className="list-disc ps-5 text-[11px] text-slate-900">
                  {cmSec.criteresBloquantsNOK.map((c) => (
                    <li key={String(c.numero)}>
                      #{c.numero} — {c.libelleFr}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {cmSec.totalDefautsEnregistres !== null && (
              <div className="text-[11px] font-mono tabular-nums text-slate-900">
                <strong>{L(lang, 'Défauts enregistrés au poste :', 'Recorded workstation defects:', 'العيوب المسجلة بالمنصب:')}</strong>{' '}
                {cmSec.totalDefautsEnregistres}
                {cmSec.joursAvecAlerteDefautsCount !== null &&
                  ` · ${L(lang, 'Jours en alerte Poka-Yoke', 'Poka-Yoke alert days', 'أيام تنبيه بوكا-يوكي')}: ${cmSec.joursAvecAlerteDefautsCount}`}
              </div>
            )}

            {cmSec.prolongationEnregistree && (
              <div className="text-[11px] text-slate-900 passport-wrap-text">
                <strong>{L(lang, 'Prolongation enregistrée :', 'Recorded extension:', 'التمديد المسجل:')}</strong>{' '}
                {cmSec.prolongationEnregistree.joursProlongation
                  ? `+${cmSec.prolongationEnregistree.joursProlongation} ${L(lang, 'jours', 'days', 'أيام')}`
                  : L(lang, 'Active', 'Active', 'نشط')}
                {cmSec.prolongationEnregistree.motif ? ` — ${cmSec.prolongationEnregistree.motif}` : ''}
              </div>
            )}
          </div>
        )}

        {/* Courbe d'apprentissage (strictement à partir d'observations datées réelles de l'instantané) */}
        <PassportLearningCurve curve={cmSec.learningCurve} lang={lang} />
      </section>

      {/* SECTION F — Décision (proposition calculée vs décision humaine, plan d'action, dérogations) */}
      <section aria-labelledby="passport-sec-f" className="space-y-2.5 passport-avoid-break">
        <h2
          id="passport-sec-f"
          className="text-xs font-extrabold text-slate-950 border-b border-slate-900 pb-1"
        >
          {L(lang, 'F. Décision de qualification', 'F. Qualification Decision', 'و. قرار التأهيل')}
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="border border-slate-300 passport-border-bw rounded-lg p-3 space-y-1">
            <div className="text-[10px] font-bold text-slate-600">
              {L(lang, 'Proposition calculée (moteur pur)', 'Calculated proposal (pure engine)', 'المقترح المحسوب')}
            </div>
            <div className="font-bold text-slate-950">
              {getProductionQualificationLabel(
                decisionSec.propositionCalculee.qualificationProposee,
                lang
              )}
            </div>
            <div className="text-[10px] text-slate-700 font-mono">
              {L(lang, 'Parcours proposé :', 'Proposed pathway:', 'المسار المقترح:')}{' '}
              {getRecruitLifecycleLabel(decisionSec.propositionCalculee.parcoursPropose, lang)}
            </div>
            {decisionSec.propositionCalculee.pointsBloquantsFr.length > 0 && (
              <div className="text-[10px] text-slate-800 pt-1">
                <strong>{L(lang, 'Points bloquants au moment de la décision :', 'Blocking points at decision time:', 'نقاط التعثر المسجلة:')}</strong>
                <ul className="list-disc ps-4 mt-0.5 space-y-0.5">
                  {decisionSec.propositionCalculee.pointsBloquantsFr.map((p, idx) => (
                    <li key={idx} className="passport-wrap-text">
                      {p}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="border border-slate-900 passport-border-bw rounded-lg p-3 space-y-1 bg-slate-50/60">
            <div className="text-[10px] font-bold text-slate-600">
              {L(lang, 'Décision humaine finale', 'Final human decision', 'القرار البشري النهائي')}
            </div>
            <div className="font-black text-sm text-slate-950" data-testid="passport-human-decision">
              {decisionSec.decisionHumaine.decision || L(lang, 'En attente (Brouillon)', 'Pending (Draft)', 'قيد الانتظار (مسودة)')}
            </div>
            {decisionSec.decisionHumaine.decideParNom && (
              <div className="text-[11px] text-slate-800">
                {L(lang, 'Décideur (rôle simulé) :', 'Decider (simulated role):', 'صاحب القرار (دور محاكى):')}{' '}
                <strong>{decisionSec.decisionHumaine.decideParNom}</strong> (
                {decisionSec.decisionHumaine.decideParRole
                  ? getRoleLabel(decisionSec.decisionHumaine.decideParRole, lang)
                  : '—'}
                )
              </div>
            )}
            {decisionSec.decisionHumaine.dateDecision && (
              <div className="text-[10px] font-mono tabular-nums text-slate-700">
                {formatDateDisplay(decisionSec.decisionHumaine.dateDecision)}
              </div>
            )}
          </div>
        </div>

        {/* Différence entre proposition et décision */}
        <div
          className={`border rounded-lg p-2.5 text-[11px] passport-wrap-text ${
            decisionSec.differencePropositionVsDecision.hasDifference
              ? 'border-slate-900 bg-amber-50 font-semibold text-slate-950'
              : 'border-slate-300 bg-slate-50 text-slate-800'
          }`}
        >
          <strong>
            {L(lang, 'Comparaison proposition / décision :', 'Proposal vs. decision comparison:', 'مقارنة المقترح بالقرار:')}
          </strong>{' '}
          {lang === 'ar'
            ? decisionSec.differencePropositionVsDecision.summaryAr
            : lang === 'en'
            ? decisionSec.differencePropositionVsDecision.summaryEn
            : decisionSec.differencePropositionVsDecision.summaryFr}
        </div>

        {/* Commentaire libre restitué verbatim sans réinvention */}
        {decisionSec.decisionHumaine.commentaire && (
          <div className="border border-slate-300 passport-border-bw rounded-lg p-3 space-y-1">
            <div className="text-[10px] font-bold text-slate-600">
              {L(lang, 'Commentaire de décision (texte enregistré)', 'Decision comment (recorded verbatim)', 'ملاحظة القرار (كما سُجلت)')}
            </div>
            <p className="text-xs text-slate-950 whitespace-pre-wrap passport-wrap-text">
              {decisionSec.decisionHumaine.commentaire}
            </p>
          </div>
        )}

        {/* Plan d'action si NON_QUALIFIEE */}
        {decisionSec.planActionSiNonQualifiee && (
          <div
            data-testid="passport-action-plan"
            className="border-2 border-slate-900 passport-border-bw rounded-lg p-3 bg-rose-50/50 space-y-1.5"
          >
            <div className="text-xs font-black text-slate-950">
              {L(
                lang,
                'Motif de non-qualification & Plan d’action obligatoire',
                'Non-qualification reason & Mandatory action plan',
                'سبب عدم التأهيل وخطة العمل الإلزامية'
              )}
            </div>
            <div className="text-xs text-slate-900 passport-wrap-text">
              <strong>{L(lang, 'Motif :', 'Reason:', 'السبب:')}</strong>{' '}
              {decisionSec.planActionSiNonQualifiee.motifRefus}
            </div>
            <div className="text-xs text-slate-900 whitespace-pre-wrap passport-wrap-text">
              <strong>{L(lang, 'Plan d’action :', 'Action plan:', 'خطة العمل:')}</strong>{' '}
              {decisionSec.planActionSiNonQualifiee.planAction}
            </div>
            {typeof decisionSec.planActionSiNonQualifiee.prolongationJours === 'number' && (
              <div className="text-[11px] font-mono tabular-nums text-slate-900">
                <strong>{L(lang, 'Prolongation associée :', 'Associated extension:', 'التمديد المرتبط:')}</strong>{' '}
                +{decisionSec.planActionSiNonQualifiee.prolongationJours}{' '}
                {L(lang, 'jours', 'days', 'أيام')}
              </div>
            )}
          </div>
        )}

        {/* Dérogation formelle si présente */}
        {decisionSec.derogation && (
          <div
            data-testid="passport-derogation-box"
            className="border-2 border-slate-900 passport-border-bw rounded-lg p-3 bg-amber-50/70 space-y-1.5"
          >
            <div className="text-xs font-black text-slate-950">
              {L(
                lang,
                'Dérogation formelle enregistrée (aucune donnée ni visa fabriqué)',
                'Recorded formal waiver (no fabricated data or visas)',
                'استثناء رسمي مسجل (دون تلفيق بيانات أو تأشيرات)'
              )}
            </div>
            <div className="text-xs text-slate-900 passport-wrap-text">
              <strong>{L(lang, 'Motif :', 'Reason:', 'السبب:')}</strong> {decisionSec.derogation.motif}
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-900">
              {L(lang, 'Durée :', 'Duration:', 'المدة:')} {decisionSec.derogation.dureeJours}{' '}
              {L(lang, 'jours', 'days', 'أيام')} · {L(lang, 'Expire le :', 'Expires on:', 'تنتهي في:')}{' '}
              {formatDateDisplay(decisionSec.derogation.expireLe)} ·{' '}
              {L(lang, 'Accordée par :', 'Granted by:', 'مُمنوحة من:')}{' '}
              {decisionSec.derogation.accordeeParNom} (
              {getRoleLabel(decisionSec.derogation.accordeeParRole, lang)})
            </div>
            {decisionSec.derogation.elementsDeroges.length > 0 && (
              <div className="text-[11px] text-slate-900 passport-wrap-text">
                <strong>{L(lang, 'Éléments dérogés :', 'Waived items:', 'العناصر المستثناة:')}</strong>{' '}
                {decisionSec.derogation.elementsDeroges.join(' · ')}
              </div>
            )}
          </div>
        )}
      </section>

      {/* SECTION G — Visas et validations (zéro signature manuscrite, zéro cachet officiel) */}
      <section aria-labelledby="passport-sec-g" className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-900 pb-1">
          <h2 id="passport-sec-g" className="text-xs font-extrabold text-slate-950">
            {L(lang, 'G. Visas et validations', 'G. Visas and Validations', 'ز. التأشيرات والمصادقات')}
          </h2>
          <span className="text-[11px] font-bold text-slate-900" data-testid="passport-demo-visas-notice">
            {lang === 'ar'
              ? visasSec.mentionDemonstrationAr
              : lang === 'en'
              ? visasSec.mentionDemonstrationEn
              : visasSec.mentionDemonstrationFr}
          </span>
        </div>

        {visasSec.items.length === 0 ? (
          <div className="border border-slate-300 passport-border-bw rounded-lg p-3 text-slate-700">
            {L(
              lang,
              'Aucun visa enregistré dans cet instantané (aucun visa n’est fabriqué par défaut).',
              'No visa recorded in this snapshot (no visa is fabricated by default).',
              'لا توجد أي تأشيرة مسجلة في هذه اللقطة (لا يتم تلفيق أي تأشيرة).'
            )}
          </div>
        ) : (
          <div className="passport-table-wrapper overflow-x-auto">
            <table className="w-full text-[11px] border-collapse border border-slate-400 passport-border-bw">
              <thead>
                <tr className="bg-slate-100 text-slate-950 border-b border-slate-400 passport-border-bw">
                  <th scope="col" className="p-2 text-start font-bold border-e border-slate-300">
                    {L(lang, 'Action & Rôle simulé', 'Action & Simulated Role', 'الإجراء والدور المحاكى')}
                  </th>
                  <th scope="col" className="p-2 text-start font-bold border-e border-slate-300">
                    {L(lang, 'Utilisateur simulé', 'Simulated User', 'المستخدم المحاكى')}
                  </th>
                  <th scope="col" className="p-2 text-start font-bold border-e border-slate-300">
                    {L(lang, 'Date & Version visée', 'Date & Target Version', 'التاريخ والنسخة')}
                  </th>
                  <th scope="col" className="p-2 text-start font-bold border-e border-slate-300">
                    {L(lang, 'Décision & Statut', 'Decision & Status', 'القرار والحالة')}
                  </th>
                  <th scope="col" className="p-2 text-start font-bold">
                    {L(lang, 'Commentaire & Mention', 'Comment & Notice', 'الملاحظة والتنبيه')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {visasSec.items.map((v) => (
                  <tr
                    key={v.validationId}
                    className={`border-b border-slate-300 align-top ${
                      v.statut === 'REVOQUE' || v.statut === 'OBSOLETE' || v.decision === 'REFUSE'
                        ? 'bg-slate-100/80'
                        : 'bg-white'
                    }`}
                  >
                    <td className="p-2 border-e border-slate-300 passport-wrap-text">
                      <div className="font-bold text-slate-950">
                        {getValidationActionLabel(v.typeValidation, lang)}
                      </div>
                      <div className="text-[10px] text-slate-700">
                        {getRoleLabel(v.roleSimuleUtilise, lang)}
                      </div>
                    </td>
                    <td className="p-2 border-e border-slate-300 passport-wrap-text">
                      <div className="font-semibold text-slate-950">{v.utilisateurSimuleNom}</div>
                      <div className="font-mono text-[10px] text-slate-600">{v.matriculeSimule}</div>
                    </td>
                    <td className="p-2 border-e border-slate-300 font-mono tabular-nums text-[10px]">
                      <div>{formatDateDisplay(v.dateValidation)}</div>
                      <div className="text-slate-700">
                        {v.objetType} v{v.objetVersion}
                      </div>
                    </td>
                    <td className="p-2 border-e border-slate-300 font-mono text-[10px]">
                      <div className="font-black text-slate-950">
                        [{v.decision === 'ACCORDE'
                          ? L(lang, 'ACCORDÉ', 'GRANTED', 'ممنوح')
                          : L(lang, 'REFUSÉ', 'REFUSED', 'مرفوض')}]
                      </div>
                      <div className="font-bold text-slate-800">
                        {L(lang, 'Statut :', 'Status:', 'الحالة:')} {getVisaStatusLabel(v.statut, lang)}
                      </div>
                    </td>
                    <td className="p-2 passport-wrap-text text-[10px]">
                      {v.commentaire && <div className="text-slate-900 mb-0.5">{v.commentaire}</div>}
                      <div className="text-slate-600 italic">{v.mentionDemonstration}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* SECTION H — Traçabilité & Empreinte d'intégrité technique */}
      <section aria-labelledby="passport-sec-h" className="space-y-2 passport-avoid-break">
        <h2
          id="passport-sec-h"
          className="text-xs font-extrabold text-slate-950 border-b border-slate-900 pb-1"
        >
          {L(lang, 'H. Traçabilité et intégrité technique', 'H. Traceability and Technical Integrity', 'ح. التتبع والسلامة التقنية')}
        </h2>

        <div className="border border-slate-300 passport-border-bw rounded-lg p-3 space-y-2 text-[11px]">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono tabular-nums">
            <div>
              <span className="text-slate-600 block font-sans text-[10px] font-semibold">
                {L(lang, 'Identifiant & version de décision', 'Decision ID & version', 'معرف ونسخة القرار')}
              </span>
              <strong className="text-slate-950 passport-wrap-text">
                {traceSec.decisionId || '—'} {traceSec.versionDecision !== null ? `(v${traceSec.versionDecision})` : ''}
              </strong>
            </div>

            <div>
              <span className="text-slate-600 block font-sans text-[10px] font-semibold">
                {L(lang, 'Version matrice de droits', 'Rights matrix version', 'نسخة مصفوفة الصلاحيات')}
              </span>
              <strong className="text-slate-950">
                {traceSec.matriceDroitsVersion !== null ? `v${traceSec.matriceDroitsVersion}` : '—'}
              </strong>
            </div>

            <div>
              <span className="text-slate-600 block font-sans text-[10px] font-semibold">
                {L(lang, 'Versions des grilles pratiques', 'Practical rubric versions', 'نسخ شبكات التمارين')}
              </span>
              <strong className="text-slate-950 passport-wrap-text">
                {traceSec.versionsGrillesPratiques.length > 0
                  ? traceSec.versionsGrillesPratiques.join(', ')
                  : '—'}
              </strong>
            </div>
          </div>

          {traceSec.reouvertureEvents.length > 0 && (
            <div className="border-t border-slate-200 pt-2 space-y-1">
              <div className="font-bold text-slate-950 text-[11px]">
                {L(
                  lang,
                  `Historique des réouvertures (${traceSec.reouvertureEvents.length}) :`,
                  `Reopening history (${traceSec.reouvertureEvents.length}):`,
                  `سجل عمليات إعادة الفتح (${traceSec.reouvertureEvents.length}):`
                )}
              </div>
              <ul className="list-disc ps-5 space-y-0.5 text-[10px] text-slate-800">
                {traceSec.reouvertureEvents.map((ev) => (
                  <li key={ev.id} className="passport-wrap-text">
                    <span className="font-mono">{formatDateDisplay(ev.dateReouverture)}</span> —{' '}
                    <strong>{ev.auteurNom}</strong> ({getRoleLabel(ev.auteurRole, lang)}) : {ev.motif}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="border-t border-slate-200 pt-2 space-y-1">
            <div className="font-mono text-[10px] text-slate-900 passport-wrap-text">
              <strong>{L(lang, 'Empreinte technique :', 'Technical hash:', 'البصمة التقنية:')}</strong>{' '}
              {traceSec.empreinteIntegriteTechnique || L(lang, 'Non générée (Brouillon)', 'Not generated (Draft)', 'غير مولّدة (مسودة)')}
            </div>
            <p className="text-[10px] text-slate-700 italic" data-testid="passport-hash-disclaimer">
              {lang === 'ar'
                ? traceSec.mentionIntegriteTechniqueAr
                : lang === 'en'
                ? traceSec.mentionIntegriteTechniqueEn
                : traceSec.mentionIntegriteTechniqueFr}
            </p>
          </div>
        </div>
      </section>

      {/* Pied de page documentaire */}
      <footer className="border-t-2 border-slate-900 pt-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[10px] font-mono text-slate-700 passport-avoid-break">
        <div>
          LEONI QualiTrack · {idSec.decisionId || 'BROUILLON'} ·{' '}
          {idSec.versionDecision !== null ? `v${idSec.versionDecision}` : 'NON VALIDÉ'} ·{' '}
          {idSec.cinMasquee}
        </div>
        <div className="passport-wrap-text">
          {L(
            lang,
            'Document prototype (données navigateur) — ne constitue ni une signature électronique certifiée ni une habilitation officielle.',
            'Prototype document (browser data) — not a certified electronic signature or official authorization.',
            'وثيقة تجريبية (بيانات المتصفح) — لا تُعد توقيعاً إلكترونياً معتمداً ولا تأهيلاً رسمياً.'
          )}
        </div>
      </footer>
    </article>
  );
};
