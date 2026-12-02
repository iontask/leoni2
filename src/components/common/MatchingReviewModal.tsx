/**
 * LEONI QualiTrack - Modal de Rapprochement Multisite (Matching)
 * Clé d'identification CIN. Détection des passages sur autres sites LEONI.
 * Propose le rapprochement avec règles paramétrables et validation utilisateur explicite.
 */

import React, { useState } from 'react';
import {
  X,
  AlertTriangle,
  GitMerge,
  Building2,
  CheckCircle2,
  UserCheck,
  ShieldAlert,
  Clock
} from 'lucide-react';
import { MatchingResult, Recruit, UserProfile, Language } from '../../types';
import { TRANSLATIONS, L, formatDateDisplay, getStatusLabel, maskCIN } from '../../i18n/translations';

interface MatchingReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  matchingResult: MatchingResult | null;
  tentativeData: Partial<Recruit>;
  currentUser: UserProfile;
  currentSiteName?: string;
  lang: Language;
  onConfirmRapprochement: (
    rule: 'CONSERVER_HISTORIQUE_ET_NOUVEAU_MATRICULE' | 'REPRISE_MATRICULE_EXISTANT',
    previousRecruit: Recruit
  ) => Promise<void>;
}

export const MatchingReviewModal: React.FC<MatchingReviewModalProps> = ({
  isOpen,
  onClose,
  matchingResult,
  tentativeData,
  currentUser,
  currentSiteName,
  lang,
  onConfirmRapprochement
}) => {
  const [selectedRule, setSelectedRule] = useState<
    'CONSERVER_HISTORIQUE_ET_NOUVEAU_MATRICULE' | 'REPRISE_MATRICULE_EXISTANT'
  >(matchingResult?.regleRapprochementRecommandee || 'CONSERVER_HISTORIQUE_ET_NOUVEAU_MATRICULE');
  const [loading, setLoading] = useState(false);

  if (!isOpen || !matchingResult || !matchingResult.recrueAutreSite) return null;

  const prev = matchingResult.recrueAutreSite;
  const t = TRANSLATIONS[lang];

  const handleConfirm = async () => {
    try {
      setLoading(true);
      await onConfirmRapprochement(selectedRule, prev);
      onClose();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-60 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden text-slate-800">
        <div className="px-6 py-4 bg-amber-50 border-b border-amber-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0">
              <GitMerge className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-amber-950">
                {L(lang, 'Rapprochement Multisite (Matching CIN)', 'Multi-Plant Record Matching (National ID)', 'المطابقة متعددة المواقع (البطاقة الوطنية)')}
              </h2>
              <p className="text-xs text-amber-800">
                {L(lang, 'Opérateur identifié avec antécédent sur un autre site LEONI.', 'Operator identified with prior history at another LEONI plant.', 'تم رصد سجل سابق للمشغل في موقع ليوني آخر.')}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="w-10 h-10 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer" aria-label={t.close}>
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-xs sm:text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
                <span>{L(lang, 'Historique Antérieur', 'Prior History', 'السجل السابق')}</span>
                <span className="font-mono text-amber-700 font-bold">{maskCIN(prev.cin, currentUser.role)}</span>
              </div>
              <div className="text-sm font-bold text-slate-900">
                {prev.nom} {prev.prenom}
              </div>
              <div className="space-y-1 text-xs text-slate-600">
                <div>{L(lang, 'Site d’origine :', 'Origin plant:', 'الموقع الأصلي:')} <strong className="text-slate-800">{matchingResult.siteAutreNom}</strong></div>
                <div>{L(lang, 'Ancien matricule :', 'Previous ID:', 'الرقم المهني السابق:')} <span className="font-mono font-bold">{prev.matricule || 'N/A'}</span></div>
                <div>{L(lang, 'Statut atteint :', 'Status reached:', 'الحالة المحققة:')} <strong className="text-blue-700">{getStatusLabel(prev.statut, lang)}</strong></div>
                <div>{L(lang, 'Date d’entrée antérieure :', 'Prior entry date:', 'تاريخ الدخول السابق:')} {formatDateDisplay(prev.dateEntree)}</div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-blue-50/50 border border-blue-200 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-blue-700 uppercase tracking-wider">
                <span>{L(lang, 'Nouveau Dossier d’Entrée', 'New Onboarding File', 'ملف الإدماج الجديد')}</span>
                <span className="font-mono text-blue-900 font-bold">{maskCIN(tentativeData.cin || prev.cin, currentUser.role)}</span>
              </div>
              <div className="text-sm font-bold text-slate-900">
                {tentativeData.nom || prev.nom} {tentativeData.prenom || prev.prenom}
              </div>
              <div className="space-y-1 text-xs text-slate-600">
                <div>{L(lang, 'Site cible :', 'Target plant:', 'الموقع المستهدف:')} <strong className="text-slate-800">{currentSiteName || L(lang, 'Site actif', 'Active plant', 'الموقع النشط')}</strong></div>
                <div>{t.entryDate} : {formatDateDisplay(tentativeData.dateEntree)}</div>
                <div>{L(lang, 'Liaison proposée :', 'Proposed link:', 'الربط المقترح:')} <span className="font-semibold text-emerald-700">{L(lang, 'Rapprochement validé', 'Match validated', 'مطابقة مصادق عليها')}</span></div>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700 block">
              {L(lang, 'Sélectionnez la règle de rapprochement (Paramétrable) :', 'Select record matching rule (Configurable):', 'اختر قاعدة المطابقة:')}
            </span>

            <label className="flex items-start gap-3 p-3 bg-white rounded-lg border border-slate-200 cursor-pointer hover:border-blue-500 transition-colors">
              <input type="radio" name="regle" checked={selectedRule === 'CONSERVER_HISTORIQUE_ET_NOUVEAU_MATRICULE'} onChange={() => setSelectedRule('CONSERVER_HISTORIQUE_ET_NOUVEAU_MATRICULE')} className="mt-0.5 text-blue-700" />
              <div className="text-xs">
                <strong className="text-slate-900 block font-bold">
                  {L(lang, '(Recommandé) Conserver l’historique antérieur & Attendre un nouveau matricule SAP', '(Recommended) Keep prior history & Await new SAP Employee ID', '(موصى به) الاحتفاظ بالسجل السابق وانتظار رقم مهني جديد من SAP')}
                </strong>
                <p className="text-slate-500 mt-0.5">
                  {L(lang, 'Le dossier est créé sans matricule fictif (statut NON_TRANSMIS), jusqu’à réconciliation CSV SAP.', 'The file is created without fabricating a fake Employee ID (status NON_TRANSMIS) until SAP CSV reconciliation.', 'يُنشأ الملف دون اختلاق رقم مهني وهمي حتى تتم المطابقة عبر CSV الخاص بـ SAP.')}
                </p>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3 bg-white rounded-lg border border-slate-200 cursor-pointer hover:border-blue-500 transition-colors">
              <input type="radio" name="regle" checked={selectedRule === 'REPRISE_MATRICULE_EXISTANT'} onChange={() => setSelectedRule('REPRISE_MATRICULE_EXISTANT')} className="mt-0.5 text-blue-700" />
              <div className="text-xs">
                <strong className="text-slate-900 block font-bold">
                  {L(lang, `Reprendre l’ancien matricule (${prev.matricule || 'N/A'})`, `Reuse existing Employee ID (${prev.matricule || 'N/A'})`, `إعادة استخدام الرقم المهني السابق (${prev.matricule || 'N/A'})`)}
                </strong>
                <p className="text-slate-500 mt-0.5">
                  {L(lang, 'Réutilise l’identifiant RH précédent s’il s’agit d’une mutation directe inter-sites LEONI.', 'Reuses the prior HR identifier for direct inter-plant LEONI transfers.', 'يعيد استخدام المعرف السابق في حالة انتقال مباشر بين مواقع ليوني.')}
                </p>
              </div>
            </label>
          </div>

          <div className="p-3 rounded-lg bg-amber-100/70 text-amber-950 text-xs">
            {L(lang, 'Cette validation sera consignée dans le journal d’audit local sous le rôle simulé de', 'This validation will be logged in the local audit trail under the simulated role of', 'سيتم تسجيل هذه المصادقة في سجل التدقيق المحلي تحت الدور المحاكى لـ')}{' '}
            <strong>{currentUser.prenom} {currentUser.nom}</strong> ({currentUser.matricule}).
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button type="button" onClick={onClose} className="min-h-[48px] px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-medium hover:bg-slate-50 cursor-pointer">
              {t.cancel}
            </button>
            <button type="button" disabled={loading} onClick={handleConfirm} className="min-h-[48px] px-6 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold flex items-center gap-2 cursor-pointer shadow-xs disabled:opacity-50">
              <CheckCircle2 className="w-5 h-5" />
              <span>{loading ? L(lang, 'Validation...', 'Validating...', 'جاري التأكيد...') : L(lang, 'Valider le rapprochement', 'Confirm Record Match', 'تأكيد المطابقة')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
