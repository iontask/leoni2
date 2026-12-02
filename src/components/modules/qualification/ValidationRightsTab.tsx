/**
 * LEONI QualiTrack - Phase 3A : Matrice des Droits de Validation Versionnée
 *
 * - Présente les règles détaillées par action de validation (10 actions) pour INITIAL et CRITIQUE.
 * - Affiche explicitement le statut PROVISOIRE_A_VALIDER_LEONI et le numéro de version.
 * - Empêche la suppression silencieuse d'un visa obligatoire déjà utilisé (confirmation explicite requise).
 * - Journalise l'historique des versions de la matrice.
 */

import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  Save,
  Sliders,
  AlertTriangle,
  History,
  ShieldAlert
} from 'lucide-react';
import { UserProfile, UserRole, Language } from '../../../types';
import {
  ALL_VALIDATION_ACTIONS,
  ValidationActionType,
  ValidationRightsMatrix,
  ValidationRightsMatrixVersionRecord
} from '../../../types/qualification';
import { L, getRoleLabel, formatDateDisplay } from '../../../i18n/translations';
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
  const [matrix, setMatrix] = useState<ValidationRightsMatrix | null>(null);
  const [history, setHistory] = useState<ValidationRightsMatrixVersionRecord[]>([]);
  const [selectedNature, setSelectedNature] = useState<'initial' | 'critique'>('initial');
  const [motifModification, setMotifModification] = useState('');
  const [confirmMandatoryChange, setConfirmMandatoryChange] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadData = async () => {
    try {
      const [m, h] = await Promise.all([
        repositoryInstance.getValidationRightsMatrix(),
        repositoryInstance.getValidationRightsHistory()
      ]);
      setMatrix(m);
      setHistory(h);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  if (!matrix) {
    return (
      <div className="p-8 text-center text-slate-400">
        {L(lang, 'Chargement de la matrice des droits...', 'Loading validation rights matrix...')}
      </div>
    );
  }

  const activeRule = matrix[selectedNature];

  const handleToggleActionRole = (action: ValidationActionType, role: UserRole) => {
    setMatrix((prev) => {
      if (!prev) return prev;
      const rule = prev[selectedNature];
      const actionRule = rule.actions?.[action];
      if (!actionRule) return prev;
      const nextRoles = actionRule.rolesAutorises.includes(role)
        ? actionRule.rolesAutorises.filter((r) => r !== role)
        : [...actionRule.rolesAutorises, role];

      const nextActions = {
        ...rule.actions,
        [action]: {
          ...actionRule,
          rolesAutorises: nextRoles
        }
      };

      return {
        ...prev,
        [selectedNature]: {
          ...rule,
          actions: nextActions,
          ...(action === 'DECISION_FINALE_QUALIFICATION'
            ? { rolesHabilitesDecisionFinale: nextRoles }
            : action === 'VISA_QUALITE_FINAL'
            ? { rolesHabilitesVisaQualite: nextRoles }
            : action === 'VISA_PRODUCTION_RFM'
            ? { rolesHabilitesVisaProduction: nextRoles }
            : action === 'DEROGATION_QUALIFICATION'
            ? { rolesHabilitesDerogation: nextRoles }
            : {})
        }
      };
    });
  };

  const handleToggleActionMandatory = (action: ValidationActionType) => {
    setMatrix((prev) => {
      if (!prev) return prev;
      const rule = prev[selectedNature];
      const actionRule = rule.actions?.[action];
      if (!actionRule) return prev;
      const nextMandatory = !actionRule.obligatoire;

      return {
        ...prev,
        [selectedNature]: {
          ...rule,
          actions: {
            ...rule.actions,
            [action]: {
              ...actionRule,
              obligatoire: nextMandatory
            }
          },
          ...(action === 'VISA_FORMATEUR_CARRE_MAGIQUE'
            ? { exigerControleFormateur: nextMandatory }
            : action === 'VISA_SHIFT_LEADER'
            ? { exigerControleShiftLeader: nextMandatory }
            : {})
        }
      };
    });
  };

  const handleToggleDistinctRole = () => {
    setMatrix((prev) => {
      if (!prev) return prev;
      const rule = prev[selectedNature];
      const decRule = rule.actions?.DECISION_FINALE_QUALIFICATION;
      if (!decRule) return prev;
      return {
        ...prev,
        [selectedNature]: {
          ...rule,
          actions: {
            ...rule.actions,
            DECISION_FINALE_QUALIFICATION: {
              ...decRule,
              exigerRoleDistinctDesVisas: !decRule.exigerRoleDistinctDesVisas
            }
          }
        }
      };
    });
  };

  const handleToggleAql = () => {
    setMatrix((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        [selectedNature]: {
          ...prev[selectedNature],
          exigerControleAQL: !prev[selectedNature].exigerControleAQL
        }
      };
    });
  };

  const handleChangeMaxDays = (days: number) => {
    setMatrix((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        [selectedNature]: {
          ...prev[selectedNature],
          dureeMaximaleDerogationJours: days
        }
      };
    });
  };

  const handleSave = async () => {
    if (!matrix) return;
    setIsSaving(true);
    setSaveNotice(null);
    try {
      const saved = await repositoryInstance.updateValidationRightsMatrix(matrix, currentUser, {
        motifModification: motifModification.trim() || undefined,
        confirmMandatoryChange
      });
      setMatrix(saved);
      setMotifModification('');
      setConfirmMandatoryChange(false);
      setSaveNotice({
        type: 'success',
        text: L(
          lang,
          `Matrice des droits enregistrée en version v${saved.versionMatrice} et consignée dans l’historique d’audit.`,
          `Validation rights matrix saved as v${saved.versionMatrice} and logged in audit history.`
        )
      });
      await loadData();
      await onRefreshParent();
    } catch (e: unknown) {
      setSaveNotice({
        type: 'error',
        text: e instanceof Error ? e.message : String(e)
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Bandeau provisoire à valider par LEONI */}
      <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 text-xs text-amber-950 flex items-start gap-2.5">
        <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <div className="font-bold">
            {L(
              lang,
              `Matrice de droits v${matrix.versionMatrice || 1} — Statut : ${matrix.statutMatrice || 'PROVISOIRE_A_VALIDER_LEONI'}`,
              `Rights Matrix v${matrix.versionMatrice || 1} — Status: ${matrix.statutMatrice || 'PROVISOIRE_A_VALIDER_LEONI'}`
            )}
          </div>
          <p className="text-[11px] text-amber-900">
            {L(
              lang,
              'Les droits de validation sont contrôlés sur des rôles simulés de démonstration et devront être validés par la gouvernance Qualité / Production LEONI avant tout déploiement réel.',
              'Validation rights are enforced on simulated demo roles and must be validated by LEONI Quality/Production governance before real deployment.'
            )}
          </p>
        </div>
      </div>

      {/* Header + Sauvegarde */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Sliders className="w-5 h-5 text-blue-600" />
              <span>
                {L(
                  lang,
                  'Matrice Versionnée des Droits de Validation & Co-validations',
                  'Versioned Validation & Co-validation Rights Matrix'
                )}
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {L(
                lang,
                'Définit les rôles autorisés, le caractère obligatoire et la séparation des rôles pour les 10 actions métier.',
                'Defines authorized roles, mandatory status, and role separation across all 10 workflow actions.'
              )}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedNature('initial')}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                selectedNature === 'initial'
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-slate-50 text-slate-700 border-slate-200'
              }`}
            >
              {L(lang, 'Postes Initiaux', 'Initial Workstations')}
            </button>
            <button
              type="button"
              onClick={() => setSelectedNature('critique')}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                selectedNature === 'critique'
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-slate-50 text-slate-700 border-slate-200'
              }`}
            >
              {L(lang, 'Postes Critiques', 'Critical Workstations')}
            </button>
          </div>
        </div>

        {/* Barre motif + confirmation suppression visa obligatoire + Enregistrer */}
        <div className="flex flex-col lg:flex-row lg:items-center gap-3 pt-3 border-t border-slate-100">
          <input
            type="text"
            value={motifModification}
            onChange={(e) => setMotifModification(e.target.value)}
            placeholder={L(lang, 'Motif de la nouvelle version de matrice (recommandé)...', 'Reason for new matrix version (recommended)...')}
            className="flex-1 text-xs px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl"
          />

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={confirmMandatoryChange}
              onChange={(e) => setConfirmMandatoryChange(e.target.checked)}
              className="rounded border-slate-300 text-amber-600"
            />
            <span>
              {L(
                lang,
                'Confirmer modification d’un visa obligatoire déjà utilisé',
                'Confirm change to an already-used mandatory visa'
              )}
            </span>
          </label>

          <button
            type="button"
            disabled={isSaving}
            onClick={handleSave}
            className="min-h-[42px] px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs cursor-pointer shrink-0"
          >
            <Save className="w-4 h-4" />
            <span>
              {isSaving
                ? L(lang, 'Enregistrement...', 'Saving...')
                : L(lang, `Enregistrer v${(matrix.versionMatrice || 1) + 1}`, `Save v${(matrix.versionMatrice || 1) + 1}`)}
            </span>
          </button>
        </div>
      </div>

      {saveNotice && (
        <div
          role="alert"
          className={`p-3 rounded-xl text-xs flex items-center justify-between border ${
            saveNotice.type === 'error'
              ? 'bg-rose-50 border-rose-300 text-rose-900'
              : 'bg-emerald-50 border-emerald-300 text-emerald-900'
          }`}
        >
          <span className="flex items-center gap-2">
            {saveNotice.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            )}
            <span>{saveNotice.text}</span>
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

      {/* Paramètres transverses de la typologie sélectionnée */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-4 text-xs">
        <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800">
          <input
            type="checkbox"
            checked={activeRule.exigerControleAQL}
            onChange={handleToggleAql}
            className="rounded border-slate-300 text-blue-600"
          />
          <span>{L(lang, 'Exiger un contrôle AQL réel (sans valeur par défaut)', 'Require real AQL rate (no fabricated default)')}</span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800">
          <input
            type="checkbox"
            checked={Boolean(activeRule.actions?.DECISION_FINALE_QUALIFICATION?.exigerRoleDistinctDesVisas)}
            onChange={handleToggleDistinctRole}
            className="rounded border-slate-300 text-rose-600"
          />
          <span>
            {L(
              lang,
              'Exiger un rôle décideur final distinct des visas préalables',
              'Require final decision role distinct from prerequisite visas'
            )}
          </span>
        </label>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-700">
            {L(lang, 'Durée max dérogation :', 'Max waiver duration:')}
          </span>
          <select
            value={activeRule.dureeMaximaleDerogationJours}
            onChange={(e) => handleChangeMaxDays(Number(e.target.value))}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-bold"
          >
            <option value={5}>5 {L(lang, 'jours', 'days')}</option>
            <option value={7}>7 {L(lang, 'jours', 'days')}</option>
            <option value={14}>14 {L(lang, 'jours', 'days')}</option>
            <option value={21}>21 {L(lang, 'jours', 'days')}</option>
          </select>
        </div>
      </div>

      {/* Tableau des 10 actions métier */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px]">
            <tr>
              <th className="p-3 font-bold">{L(lang, 'Action de validation', 'Validation action')}</th>
              <th className="p-3 font-bold text-center">{L(lang, 'Obligatoire', 'Mandatory')}</th>
              {ALL_ROLE_KEYS.map((role) => (
                <th key={role} className="p-2.5 font-bold text-center">
                  {getRoleLabel(role, lang)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {ALL_VALIDATION_ACTIONS.map((action) => {
              const rule = activeRule.actions?.[action];
              if (!rule) return null;
              return (
                <tr key={action} className="hover:bg-slate-50/70">
                  <td className="p-3">
                    <div className="font-bold text-slate-900">
                      {lang === 'ar' ? rule.libelleAr : lang === 'en' ? rule.libelleEn : rule.libelleFr}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400">{action}</div>
                  </td>
                  <td className="p-3 text-center">
                    <input
                      type="checkbox"
                      checked={rule.obligatoire}
                      onChange={() => handleToggleActionMandatory(action)}
                      className="rounded border-slate-300 text-blue-600 cursor-pointer"
                    />
                  </td>
                  {ALL_ROLE_KEYS.map((role) => (
                    <td key={role} className="p-2.5 text-center">
                      <input
                        type="checkbox"
                        checked={rule.rolesAutorises.includes(role)}
                        onChange={() => handleToggleActionRole(action, role)}
                        className="rounded border-slate-300 text-emerald-600 cursor-pointer"
                      />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Historique des versions de la matrice */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <History className="w-4 h-4 text-slate-600" />
            <span>{L(lang, 'Historique des versions de la matrice', 'Matrix version history')}</span>
          </h3>
          <span className="text-[10px] font-mono text-slate-500">
            {history.length} {L(lang, 'entrée(s)', 'entry(ies)')}
          </span>
        </div>

        {history.length === 0 ? (
          <p className="text-xs text-slate-400">
            {L(lang, 'Aucune modification antérieure enregistrée (version initiale active).', 'No previous modifications logged (initial version active).')}
          </p>
        ) : (
          <div className="space-y-1.5 text-xs">
            {history.map((h) => (
              <div
                key={h.id}
                className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <span className="font-mono font-bold text-slate-900">v{h.versionMatrice}</span>
                  <span className="text-slate-600 ml-2">
                    {h.motifModification || L(lang, 'Mise à jour matrice', 'Matrix update')}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 font-mono">
                  {h.auteurNom} ({h.auteurRole}) • {formatDateDisplay(h.dateVersion)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
