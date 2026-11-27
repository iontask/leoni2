import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  Lock,
  Unlock,
  Save,
  RotateCcw,
  Sliders,
  AlertTriangle
} from 'lucide-react';
import { UserProfile, UserRole, Language } from '../../../types';
import { ValidationRightsMatrix, ValidationRightsRule } from '../../../types/qualification';
import { TRANSLATIONS, L, getRoleLabel } from '../../../i18n/translations';
import { repositoryInstance } from '../../../repositories/storageRepository';

interface ValidationRightsTabProps {
  currentUser: UserProfile;
  lang: Language;
  onRefreshParent: () => Promise<void>;
}

const ALL_ROLE_KEYS: UserRole[] = [
  'RESPONSABLE_PRODUCTION',
  'QUALITE',
  'SHIFT_LEADER',
  'FORMATEUR_TERRAIN',
  'REFERENT_LEARNING',
  'ADMIN'
];

export const ValidationRightsTab: React.FC<ValidationRightsTabProps> = ({
  currentUser,
  lang,
  onRefreshParent
}) => {
  const t = TRANSLATIONS[lang];
  const [matrix, setMatrix] = useState<ValidationRightsMatrix | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    async function loadMatrix() {
      try {
        const m = await repositoryInstance.getValidationRightsMatrix();
        setMatrix(m);
      } catch (e) {
        console.error(e);
      }
    }
    loadMatrix();
  }, []);

  if (!matrix) {
    return (
      <div className="p-8 text-center text-slate-400">
        {L(lang, 'Chargement de la matrice des droits...', 'Loading validation rights matrix...')}
      </div>
    );
  }

  const handleToggleRole = (
    nature: 'initial' | 'critique',
    field:
      | 'rolesHabilitesDecisionFinale'
      | 'rolesHabilitesVisaQualite'
      | 'rolesHabilitesVisaProduction'
      | 'rolesHabilitesDerogation',
    role: UserRole
  ) => {
    setMatrix((prev) => {
      if (!prev) return prev;
      const currentList = prev[nature][field];
      const nextList = currentList.includes(role)
        ? currentList.filter((r) => r !== role)
        : [...currentList, role];

      return {
        ...prev,
        [nature]: {
          ...prev[nature],
          [field]: nextList
        }
      };
    });
  };

  const handleTogglePrereq = (
    nature: 'initial' | 'critique',
    field: 'exigerControleFormateur' | 'exigerControleAQL' | 'exigerControleShiftLeader'
  ) => {
    setMatrix((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        [nature]: {
          ...prev[nature],
          [field]: !prev[nature][field]
        }
      };
    });
  };

  const handleChangeMaxDays = (nature: 'initial' | 'critique', days: number) => {
    setMatrix((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        [nature]: {
          ...prev[nature],
          dureeMaximaleDerogationJours: days
        }
      };
    });
  };

  const handleSave = async () => {
    if (!matrix) return;
    setIsSaving(true);
    try {
      await repositoryInstance.updateValidationRightsMatrix(matrix, currentUser);
      setSaveNotice({
        type: 'success',
        text: L(
          lang,
          'Matrice des droits de validation mise à jour et consignée dans le journal d’audit.',
          'Validation rights matrix updated and recorded in the audit log.'
        )
      });
      await onRefreshParent();
    } catch (e: any) {
      setSaveNotice({
        type: 'error',
        text: e.message || L(lang, 'Erreur lors de la sauvegarde', 'Error while saving')
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Sliders className="w-5 h-5 text-blue-600" />
            {L(
              lang,
              'Matrice des Droits de Validation & Dérogations Paramétrable',
              'Configurable Validation & Derogation Rights Matrix'
            )}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {L(
              lang,
              'Définit les habilitations requises par nature de poste (Poste Initial vs Poste Critique) pour la signature finale et les dérogations.',
              'Defines required authorizations by workstation type (Initial vs Critical Workstation) for final sign-off and derogations.'
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isSaving}
            onClick={handleSave}
            className="min-h-[44px] px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs cursor-pointer transition-colors"
          >
            <Save className="w-4 h-4" />
            <span>
              {isSaving
                ? L(lang, 'Enregistrement...', 'Saving...')
                : L(lang, 'Enregistrer la Matrice', 'Save Matrix')}
            </span>
          </button>
        </div>
      </div>

      {saveNotice && (
        <div
          className={`p-3 rounded-xl text-xs flex items-center justify-between animate-fadeIn border ${
            saveNotice.type === 'error'
              ? 'bg-rose-50 border-rose-300 text-rose-900'
              : 'bg-emerald-50 border-emerald-300 text-emerald-900'
          }`}
        >
          <span className="flex items-center gap-2">
            {saveNotice.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-rose-600" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            )}
            {saveNotice.text}
          </span>
          <button
            type="button"
            onClick={() => setSaveNotice(null)}
            className="font-bold ml-4 cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

      {/* Colonnes comparatives : Postes Initiaux vs Postes Critiques */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Colonne 1 : Postes Initiaux */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 bg-blue-100 text-blue-900 rounded-lg text-xs font-bold uppercase tracking-wider">
                {L(lang, 'Postes Initiaux', 'Initial Workstations')}
              </span>
              <span className="text-xs text-slate-500">
                {L(lang, "Standards d'assemblage", 'Standard assembly')}
              </span>
            </div>
            <span className="text-xs font-mono font-bold text-slate-700">
              {L(lang, 'Max dérogation', 'Max derogation')}: {matrix.initial.dureeMaximaleDerogationJours}{L(lang, 'j', 'd')}
            </span>
          </div>

          {/* Prérequis obligatoires */}
          <div className="space-y-2 text-xs">
            <span className="font-bold text-slate-700 block">
              {L(lang, 'Prérequis opérationnels obligatoires :', 'Mandatory operational prerequisites:')}
            </span>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={matrix.initial.exigerControleFormateur}
                onChange={() => handleTogglePrereq('initial', 'exigerControleFormateur')}
                className="rounded border-slate-300 text-blue-600"
              />
              <span>{L(lang, 'Visa Formateur Terrain obligatoire', 'Shop-Floor Trainer sign-off required')}</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={matrix.initial.exigerControleAQL}
                onChange={() => handleTogglePrereq('initial', 'exigerControleAQL')}
                className="rounded border-slate-300 text-blue-600"
              />
              <span>{L(lang, 'Taux conformité AQL ≥ 98% obligatoire', 'AQL compliance rate ≥ 98% required')}</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={matrix.initial.exigerControleShiftLeader}
                onChange={() => handleTogglePrereq('initial', 'exigerControleShiftLeader')}
                className="rounded border-slate-300 text-blue-600"
              />
              <span>{L(lang, "Accord Chef d'Équipe (Shift Leader) obligatoire", 'Shift Leader approval required')}</span>
            </label>
          </div>

          {/* Rôles habilités pour la décision finale */}
          <div className="space-y-2 text-xs border-t border-slate-100 pt-3">
            <span className="font-bold text-slate-700 block">
              {L(lang, 'Rôles habilités pour prononcer la décision finale :', 'Roles authorized to issue the final decision:')}
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {ALL_ROLE_KEYS.map((role) => {
                const checked = matrix.initial.rolesHabilitesDecisionFinale.includes(role);
                return (
                  <label key={role} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        handleToggleRole('initial', 'rolesHabilitesDecisionFinale', role)
                      }
                      className="rounded border-slate-300 text-blue-600"
                    />
                    <span className="truncate">{getRoleLabel(role, lang)}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Rôles habilités pour les dérogations */}
          <div className="space-y-2 text-xs border-t border-slate-100 pt-3">
            <span className="font-bold text-slate-700 block">
              {L(lang, 'Rôles habilités pour accorder une dérogation :', 'Roles authorized to grant a derogation:')}
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {ALL_ROLE_KEYS.map((role) => {
                const checked = matrix.initial.rolesHabilitesDerogation.includes(role);
                return (
                  <label key={role} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleToggleRole('initial', 'rolesHabilitesDerogation', role)}
                      className="rounded border-slate-300 text-amber-600"
                    />
                    <span className="truncate">{getRoleLabel(role, lang)}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs border-t border-slate-100 pt-3">
            <span className="font-semibold text-slate-700">
              {L(lang, 'Durée max dérogation :', 'Max derogation duration:')}
            </span>
            <select
              value={matrix.initial.dureeMaximaleDerogationJours}
              onChange={(e) => handleChangeMaxDays('initial', Number(e.target.value))}
              className="min-h-[40px] px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-bold"
            >
              <option value={7}>{L(lang, '7 jours', '7 days')}</option>
              <option value={14}>{L(lang, '14 jours (Recommandé)', '14 days (Recommended)')}</option>
              <option value={21}>{L(lang, '21 jours', '21 days')}</option>
            </select>
          </div>
        </div>

        {/* Colonne 2 : Postes Critiques */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 bg-rose-100 text-rose-900 rounded-lg text-xs font-bold uppercase tracking-wider">
                {L(lang, 'Postes Critiques', 'Critical Workstations')}
              </span>
              <span className="text-xs text-slate-500">
                {L(lang, 'TNC, Sertissage, Haute tension', 'Test Bench, Crimping, High Voltage')}
              </span>
            </div>
            <span className="text-xs font-mono font-bold text-rose-700">
              {L(lang, 'Max dérogation', 'Max derogation')}: {matrix.critique.dureeMaximaleDerogationJours}{L(lang, 'j', 'd')}
            </span>
          </div>

          {/* Prérequis obligatoires */}
          <div className="space-y-2 text-xs">
            <span className="font-bold text-slate-700 block">
              {L(lang, 'Prérequis opérationnels obligatoires :', 'Mandatory operational prerequisites:')}
            </span>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={matrix.critique.exigerControleFormateur}
                onChange={() => handleTogglePrereq('critique', 'exigerControleFormateur')}
                className="rounded border-slate-300 text-rose-600"
              />
              <span>{L(lang, 'Visa Formateur Terrain obligatoire', 'Shop-Floor Trainer sign-off required')}</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={matrix.critique.exigerControleAQL}
                onChange={() => handleTogglePrereq('critique', 'exigerControleAQL')}
                className="rounded border-slate-300 text-rose-600"
              />
              <span>{L(lang, 'Taux conformité AQL ≥ 98% obligatoire', 'AQL compliance rate ≥ 98% required')}</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={matrix.critique.exigerControleShiftLeader}
                onChange={() => handleTogglePrereq('critique', 'exigerControleShiftLeader')}
                className="rounded border-slate-300 text-rose-600"
              />
              <span>{L(lang, "Accord Chef d'Équipe (Shift Leader) obligatoire", 'Shift Leader approval required')}</span>
            </label>
          </div>

          {/* Rôles habilités pour la décision finale */}
          <div className="space-y-2 text-xs border-t border-slate-100 pt-3">
            <span className="font-bold text-slate-700 block">
              {L(lang, 'Rôles habilités pour prononcer la décision finale :', 'Roles authorized to issue the final decision:')}
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {ALL_ROLE_KEYS.map((role) => {
                const checked = matrix.critique.rolesHabilitesDecisionFinale.includes(role);
                return (
                  <label key={role} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        handleToggleRole('critique', 'rolesHabilitesDecisionFinale', role)
                      }
                      className="rounded border-slate-300 text-rose-600"
                    />
                    <span className="truncate">{getRoleLabel(role, lang)}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Rôles habilités pour les dérogations */}
          <div className="space-y-2 text-xs border-t border-slate-100 pt-3">
            <span className="font-bold text-slate-700 block">
              {L(lang, 'Rôles habilités pour accorder une dérogation (Strict) :', 'Roles authorized to grant a derogation (Strict):')}
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {ALL_ROLE_KEYS.map((role) => {
                const checked = matrix.critique.rolesHabilitesDerogation.includes(role);
                return (
                  <label key={role} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        handleToggleRole('critique', 'rolesHabilitesDerogation', role)
                      }
                      className="rounded border-slate-300 text-amber-600"
                    />
                    <span className="truncate">{getRoleLabel(role, lang)}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs border-t border-slate-100 pt-3">
            <span className="font-semibold text-slate-700">
              {L(lang, 'Durée max dérogation :', 'Max derogation duration:')}
            </span>
            <select
              value={matrix.critique.dureeMaximaleDerogationJours}
              onChange={(e) => handleChangeMaxDays('critique', Number(e.target.value))}
              className="min-h-[40px] px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-bold"
            >
              <option value={5}>{L(lang, '5 jours', '5 days')}</option>
              <option value={7}>{L(lang, '7 jours (Recommandé)', '7 days (Recommended)')}</option>
              <option value={10}>{L(lang, '10 jours', '10 days')}</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  );
};
