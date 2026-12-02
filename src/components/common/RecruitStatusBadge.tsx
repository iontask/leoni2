/**
 * LEONI QualiTrack - Composant Badge Unique de Statut de Qualification
 * Règle impérative : Jamais la couleur seule -> Icône + texte obligatoires.
 * Phase 3A : Permet d'afficher distinctement le statut de parcours (`RecruitLifecycle`)
 * et le statut de qualification production (`ProductionQualificationStatus`) via
 * `SeparatedQualificationBadges`, tout en conservant `RecruitStatusBadge` rétrocompatible.
 */

import React from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Award,
  ShieldAlert,
  FileClock,
  History
} from 'lucide-react';
import { Recruit, RecruitStatus, Language } from '../../types';
import {
  getStatusLabel,
  getRecruitLifecycleLabel,
  getProductionQualificationLabel,
  L
} from '../../i18n/translations';
import { resolveRecruitLifecycleAndQualification } from '../../engine/qualificationEligibilityEngine';

interface RecruitStatusBadgeProps {
  status: RecruitStatus;
  size?: 'sm' | 'md' | 'lg';
  lang?: Language;
  className?: string;
}

export const RecruitStatusBadge: React.FC<RecruitStatusBadgeProps> = ({
  status,
  size = 'md',
  lang = 'fr',
  className = ''
}) => {
  const label = getStatusLabel(status, lang);

  const sizeClasses = {
    sm: 'text-xs px-2 py-0.5 gap-1 min-h-[26px]',
    md: 'text-xs md:text-sm px-2.5 py-1 gap-1.5 min-h-[32px]',
    lg: 'text-sm font-medium px-3.5 py-1.5 gap-2 min-h-[40px]'
  };

  const iconSizeClasses = {
    sm: 'w-3.5 h-3.5 shrink-0',
    md: 'w-4 h-4 shrink-0',
    lg: 'w-5 h-5 shrink-0'
  };

  switch (status) {
    case 'EN_ECOLE':
      return (
        <span
          className={`inline-flex items-center font-medium rounded-md border border-sky-300 bg-sky-50 text-sky-800 shadow-xs ${sizeClasses[size]} ${className}`}
          title={`Statut qualité : ${label}`}
        >
          <BookOpen className={`${iconSizeClasses[size]} text-sky-600`} aria-hidden="true" />
          <span>{label}</span>
        </span>
      );

    case 'EN_APPRENTISSAGE_POSTE':
      return (
        <span
          className={`inline-flex items-center font-medium rounded-md border border-amber-300 bg-amber-50 text-amber-900 shadow-xs ${sizeClasses[size]} ${className}`}
          title={`Statut qualité : ${label}`}
        >
          <Clock className={`${iconSizeClasses[size]} text-amber-600`} aria-hidden="true" />
          <span>{label}</span>
        </span>
      );

    case 'QUALIFIE_AUTONOME':
      return (
        <span
          className={`inline-flex items-center font-semibold rounded-md border border-emerald-300 bg-emerald-50 text-emerald-900 shadow-xs ${sizeClasses[size]} ${className}`}
          title={`Statut qualité : ${label}`}
        >
          <CheckCircle2 className={`${iconSizeClasses[size]} text-emerald-600`} aria-hidden="true" />
          <span>{label}</span>
        </span>
      );

    case 'NON_QUALIFIE_PROLONGATION':
      return (
        <span
          className={`inline-flex items-center font-semibold rounded-md border border-rose-300 bg-rose-50 text-rose-900 shadow-xs ${sizeClasses[size]} ${className}`}
          title={`Statut qualité : ${label}`}
        >
          <AlertTriangle className={`${iconSizeClasses[size]} text-rose-600`} aria-hidden="true" />
          <span>{label}</span>
        </span>
      );

    default:
      return (
        <span className={`inline-flex items-center font-medium rounded-md border border-slate-300 bg-slate-50 text-slate-700 ${sizeClasses[size]} ${className}`}>
          <span>{status}</span>
        </span>
      );
  }
};

interface SeparatedQualificationBadgesProps {
  recruit: Recruit;
  lang?: Language;
  size?: 'sm' | 'md';
  className?: string;
}

export const SeparatedQualificationBadges: React.FC<SeparatedQualificationBadgesProps> = ({
  recruit,
  lang = 'fr',
  size = 'sm',
  className = ''
}) => {
  const resolved = resolveRecruitLifecycleAndQualification(recruit);
  const parcoursLabel = getRecruitLifecycleLabel(resolved.parcoursStatut, lang);
  const qualifLabel = getProductionQualificationLabel(
    resolved.qualificationProductionStatut,
    lang,
    resolved.estQualificationHistorique
  );

  const badgeBase =
    size === 'sm'
      ? 'inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md border'
      : 'inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-md border';

  const parcoursStyle =
    resolved.parcoursStatut === 'PARCOURS_VALIDE'
      ? 'bg-sky-50 border-sky-300 text-sky-900'
      : resolved.parcoursStatut === 'PROLONGATION'
      ? 'bg-rose-50 border-rose-300 text-rose-900'
      : resolved.parcoursStatut === 'PARCOURS_VALIDATION_EN_ATTENTE'
      ? 'bg-indigo-50 border-indigo-300 text-indigo-900'
      : 'bg-slate-50 border-slate-300 text-slate-800';

  const qualifStyle =
    resolved.qualificationProductionStatut === 'QUALIFIEE_PRODUCTION'
      ? resolved.estQualificationHistorique
        ? 'bg-amber-50 border-amber-300 text-amber-950'
        : 'bg-emerald-50 border-emerald-300 text-emerald-950'
      : resolved.qualificationProductionStatut === 'PRETE_POUR_DECISION'
      ? 'bg-teal-50 border-teal-300 text-teal-900'
      : resolved.qualificationProductionStatut === 'NON_QUALIFIEE' ||
        resolved.qualificationProductionStatut === 'SUSPENDUE' ||
        resolved.qualificationProductionStatut === 'EXPIREE'
      ? 'bg-rose-50 border-rose-300 text-rose-900'
      : 'bg-amber-50/70 border-amber-200 text-amber-900';

  return (
    <span className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}>
      <span className={`${badgeBase} ${parcoursStyle}`}>
        {resolved.parcoursStatut === 'PARCOURS_VALIDE' ? (
          <CheckCircle2 className="w-3.5 h-3.5 text-sky-600 shrink-0" aria-hidden="true" />
        ) : (
          <FileClock className="w-3.5 h-3.5 text-slate-600 shrink-0" aria-hidden="true" />
        )}
        <span>{parcoursLabel}</span>
      </span>

      <span className={`${badgeBase} ${qualifStyle}`}>
        {resolved.qualificationProductionStatut === 'QUALIFIEE_PRODUCTION' ? (
          resolved.estQualificationHistorique ? (
            <History className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
          ) : (
            <Award className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
          )
        ) : (
          <ShieldAlert className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
        )}
        <span>{qualifLabel}</span>
      </span>

      {resolved.estQualificationHistorique && (
        <span
          className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded border border-amber-300 bg-amber-100 text-amber-950"
          title={
            lang === 'ar'
              ? resolved.avertissementHistorique?.avertissementAr
              : lang === 'en'
              ? resolved.avertissementHistorique?.avertissementEn
              : resolved.avertissementHistorique?.avertissementFr
          }
        >
          <AlertTriangle className="w-3 h-3 text-amber-700 shrink-0" aria-hidden="true" />
          <span>{L(lang, 'Historique migré', 'Migrated legacy', 'تاريخي مرحّل')}</span>
        </span>
      )}
    </span>
  );
};
