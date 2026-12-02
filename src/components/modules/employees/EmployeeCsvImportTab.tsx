/**
 * LEONI QualiTrack - Phase 5 : Import CSV de démonstration (Employés en poste)
 *
 * Règles impératives :
 * - Toujours libellé « Import CSV de démonstration – aucune connexion SAP configurée ».
 * - Prévisualisation complète avant import, gestion des lignes invalides sans écraser la base.
 * - Détection de doublons et rejeu idempotent.
 * - Ignore et signale toute colonne sensible éventuelle (CIN complet, téléphone, adresse, date naissance).
 */

import React, { useMemo, useState } from 'react';
import {
  Upload,
  Download,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  FileSpreadsheet,
  Info
} from 'lucide-react';
import { Language, Site, UserProfile, Workstation } from '../../../types';
import {
  EMPLOYEE_CSV_DEMO_NOTICE,
  Employee,
  EmployeeImportBatch
} from '../../../types/employees';
import {
  generateEmployeeCsvTemplate,
  previewEmployeeCsvImport
} from '../../../services/employeeCsvImportService';
import { repositoryInstance } from '../../../repositories/storageRepository';
import { L } from '../../../i18n/translations';

interface EmployeeCsvImportTabProps {
  sites: Site[];
  workstations: Workstation[];
  employees: Employee[];
  importBatches: EmployeeImportBatch[];
  currentUser: UserProfile;
  lang: Language;
  onImportCompleted: () => Promise<void>;
}

export const EmployeeCsvImportTab: React.FC<EmployeeCsvImportTabProps> = ({
  sites,
  workstations,
  employees,
  importBatches,
  currentUser,
  lang,
  onImportCompleted
}) => {
  const [csvText, setCsvText] = useState<string>('');
  const [fileName, setFileName] = useState<string>('employes_demo_leoni.csv');
  const [busy, setBusy] = useState(false);
  const [resultMsg, setResultMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const preview = useMemo(() => {
    if (!csvText.trim()) return null;
    return previewEmployeeCsvImport({
      csvText,
      fileName,
      sites,
      workstations
    });
  }, [csvText, fileName, sites, workstations]);

  const previewSummary = useMemo(() => {
    if (!preview) return null;
    const empByMatricule = new Map(employees.map((e) => [e.matricule.toUpperCase(), e]));
    let toCreateCount = 0;
    let toUpdateCount = 0;
    let unchangedCount = 0;

    const validDisplayRows = preview.validRows.map((row) => {
      const prev = empByMatricule.get(row.matricule.toUpperCase());
      let action: 'CREATE' | 'UPDATE' | 'UNCHANGED' = 'CREATE';
      if (prev) {
        const samePayload =
          prev.nom === row.nom &&
          prev.prenom === row.prenom &&
          prev.siteId === row.siteId &&
          prev.equipe === row.equipe &&
          prev.segment === row.segment &&
          (prev.ligne || '') === (row.ligneProduction || '') &&
          prev.postePrincipalId === row.postePrincipalId &&
          prev.statut === row.statut &&
          prev.dateEntree === row.dateEntree &&
          (prev.dateDebutPoste || prev.dateEntree) === row.dateDebutPoste;
        if (samePayload) {
          action = 'UNCHANGED';
          unchangedCount += 1;
        } else {
          action = 'UPDATE';
          toUpdateCount += 1;
        }
      } else {
        toCreateCount += 1;
      }
      return {
        rowNumber: row.ligne,
        isValid: true as const,
        matricule: row.matricule,
        fullName: `${row.nom} ${row.prenom}`,
        sitePoste: `${row.siteCode} / ${row.posteCode}`,
        action,
        diagnostic: ''
      };
    });

    const rejectedDisplayRows = preview.rejectedRows.map((err) => ({
      rowNumber: err.ligne,
      isValid: false as const,
      matricule: err.matricule || '—',
      fullName: '—',
      sitePoste: err.champ || '—',
      action: 'REJECT' as const,
      diagnostic: err.message
    }));

    const rows = [...validDisplayRows, ...rejectedDisplayRows].sort(
      (a, b) => a.rowNumber - b.rowNumber
    );

    return {
      toCreateCount,
      toUpdateCount,
      unchangedCount,
      alreadyImportedSameBatch: importBatches.some((b) => b.batchKey === preview.batchKey),
      rows
    };
  }, [preview, employees, importBatches]);

  const handleDownloadTemplate = () => {
    const content = generateEmployeeCsvTemplate();
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'LEONI_Modele_Import_Employes_Demo.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleLoadSampleInEditor = () => {
    setCsvText(generateEmployeeCsvTemplate());
    setFileName('LEONI_Modele_Import_Employes_Demo.csv');
    setResultMsg(null);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    setFileName(file.name);
    setResultMsg(null);
    e.target.value = '';
  };

  const handleExecuteImport = async () => {
    if (!csvText.trim()) return;
    setBusy(true);
    setResultMsg(null);
    try {
      const { batch } = await repositoryInstance.importEmployeesFromCsv(
        { csvText, fileName },
        currentUser
      );
      setResultMsg({
        type: 'success',
        text: L(
          lang,
          `Import CSV de démonstration terminé (${batch.fileName}) : ${batch.creationsCount} créé(s), ${batch.misesAJourCount} mis à jour, ${batch.ignoresIdempotentsCount} inchangé(s), ${batch.rejetsCount} rejeté(s).`,
          `Demo CSV import completed (${batch.fileName}): ${batch.creationsCount} created, ${batch.misesAJourCount} updated, ${batch.ignoresIdempotentsCount} unchanged, ${batch.rejetsCount} rejected.`,
          `اكتمل استيراد CSV التجريبي: ${batch.creationsCount} جديد، ${batch.misesAJourCount} محدث، ${batch.ignoresIdempotentsCount} دون تغيير، ${batch.rejetsCount} مرفوض.`
        )
      });
      await onImportCompleted();
    } catch (err) {
      setResultMsg({ type: 'error', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Bandeau explicite zéro SAP */}
      <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex items-start gap-2.5">
        <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <div className="font-bold">{EMPLOYEE_CSV_DEMO_NOTICE[lang]}</div>
          <p className="text-[11px] text-amber-900">
            {L(
              lang,
              'Format UTF-8 (séparateur « ; » ou « , »). Colonnes : matricule, nom, prenom, site_code, equipe, segment, poste_code, statut, date_entree, date_debut_poste, periodicite_reevaluation_mois (optionnelle : 3, 6 ou 12). Les colonnes sensibles (CIN, téléphone, adresse, date de naissance) sont ignorées automatiquement.',
              'UTF-8 format (";" or "," separator). Columns: matricule, nom, prenom, site_code, equipe, segment, poste_code, statut, date_entree, date_debut_poste, periodicite_reevaluation_mois (optional: 3, 6, or 12). Sensitive columns (CIN, phone, address, birth date) are automatically ignored.',
              'ملف UTF-8. الأعمدة الحساسة (البطاقة الوطنية، الهاتف، العنوان، تاريخ الميلاد) يتم تجاهلها تلقائياً.'
            )}
          </p>
        </div>
      </div>

      {/* Zone de chargement / modèle */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-blue-700" />
            <span>
              {L(
                lang,
                'Import CSV de démonstration – aucune connexion SAP configurée',
                'Demonstration CSV Import – No SAP connection configured',
                'استيراد CSV تجريبي – لا يوجد اتصال SAP'
              )}
            </span>
          </h3>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="min-h-[44px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{L(lang, 'Télécharger modèle CSV', 'Download CSV template', 'تحميل نموذج CSV')}</span>
            </button>
            <button
              type="button"
              onClick={handleLoadSampleInEditor}
              className="min-h-[44px] px-3.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 text-xs font-bold cursor-pointer"
            >
              {L(lang, 'Charger l’exemple dans l’aperçu', 'Load sample into preview', 'تحميل المثال للمعاينة')}
            </button>
            <label className="min-h-[44px] px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-2 cursor-pointer">
              <Upload className="w-4 h-4" />
              <span>{L(lang, 'Choisir un fichier .csv', 'Choose .csv file', 'اختيار ملف .csv')}</span>
              <input type="file" accept=".csv,text/csv" onChange={handleFileChange} className="hidden" />
            </label>
          </div>
        </div>

        <textarea
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          rows={6}
          placeholder="matricule;nom;prenom;site_code;equipe;segment;poste_code;statut;date_entree;date_debut_poste;periodicite_reevaluation_mois"
          className="w-full p-3 rounded-lg border border-slate-300 font-mono text-xs text-slate-800 bg-slate-50 focus:bg-white"
        />

        {resultMsg && (
          <div
            role="alert"
            className={`p-3 rounded-lg border text-xs font-medium ${
              resultMsg.type === 'error'
                ? 'bg-rose-50 border-rose-300 text-rose-900'
                : 'bg-emerald-50 border-emerald-300 text-emerald-900'
            }`}
          >
            {resultMsg.text}
          </div>
        )}

        {/* Prévisualisation */}
        {preview && previewSummary && (
          <div className="space-y-3 pt-2 border-t border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 text-xs font-bold tabular-nums">
                <span className="text-slate-700">
                  {L(lang, 'Lignes', 'Rows', 'الأسطر')} : {preview.totalDataRows}
                </span>
                <span className="text-emerald-700 flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" />
                  {L(lang, 'Valides', 'Valid', 'صالحة')} : {preview.validRows.length} (
                  {previewSummary.toCreateCount} {L(lang, 'créations', 'new', 'جديد')},{' '}
                  {previewSummary.toUpdateCount} {L(lang, 'mises à jour', 'updates', 'تحديثات')},{' '}
                  {previewSummary.unchangedCount} {L(lang, 'inchangées', 'unchanged', 'دون تغيير')})
                </span>
                <span className="text-rose-700 flex items-center gap-1">
                  <XCircle className="w-4 h-4" />
                  {L(lang, 'Invalides', 'Invalid', 'غير صالحة')} : {preview.rejectedRows.length}
                </span>
              </div>

              <button
                type="button"
                disabled={busy || preview.validRows.length === 0}
                onClick={handleExecuteImport}
                className="min-h-[44px] px-4 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:bg-slate-200 disabled:text-slate-500 text-white text-xs font-bold cursor-pointer"
              >
                {L(
                  lang,
                  `Importer ${preview.validRows.length} ligne(s) valide(s)`,
                  `Import ${preview.validRows.length} valid row(s)`,
                  `استيراد ${preview.validRows.length} سطر صالح`
                )}
              </button>
            </div>

            {previewSummary.alreadyImportedSameBatch && (
              <div className="p-2.5 rounded-lg bg-sky-50 border border-sky-200 text-sky-900 text-xs flex items-center gap-2">
                <Info className="w-4 h-4 shrink-0" />
                <span>
                  {L(
                    lang,
                    'Ce lot exact a déjà été importé précédemment : le rejeu restera idempotent (aucun doublon créé).',
                    'This exact batch was already imported earlier: replaying remains idempotent (no duplicates created).',
                    'تم استيراد هذه الدفعة سابقاً: إعادة التشغيل لن تنشئ تكرارات.'
                  )}
                </span>
              </div>
            )}

            {preview.ignoredSensitiveColumns.length > 0 && (
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700" />
                <span>
                  {L(
                    lang,
                    `Colonne(s) sensible(s) ignorée(s) et non importée(s) : ${preview.ignoredSensitiveColumns.join(', ')}.`,
                    `Sensitive column(s) ignored and not imported: ${preview.ignoredSensitiveColumns.join(', ')}.`,
                    `تم تجاهل الأعمدة الحساسة: ${preview.ignoredSensitiveColumns.join(', ')}.`
                  )}
                </span>
              </div>
            )}

            {!preview.headersValid && preview.missingHeaders.length > 0 && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 text-xs">
                {L(
                  lang,
                  `En-têtes obligatoires manquants : ${preview.missingHeaders.join(', ')}`,
                  `Missing required headers: ${preview.missingHeaders.join(', ')}`,
                  `العناوين المطلوبة مفقودة: ${preview.missingHeaders.join(', ')}`
                )}
              </div>
            )}

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs text-start border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600 uppercase">
                  <tr>
                    <th className="p-2.5 text-start">#</th>
                    <th className="p-2.5 text-start">{L(lang, 'Matricule', 'ID', 'الرقم')}</th>
                    <th className="p-2.5 text-start">{L(lang, 'Employé', 'Employee', 'الموظف')}</th>
                    <th className="p-2.5 text-start">{L(lang, 'Site / Poste', 'Site / Station', 'الموقع / المنصب')}</th>
                    <th className="p-2.5 text-start">{L(lang, 'Action', 'Action', 'الإجراء')}</th>
                    <th className="p-2.5 text-start">{L(lang, 'Diagnostic', 'Status', 'التشخيص')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {previewSummary.rows.map((r, idx) => (
                    <tr key={`${r.rowNumber}-${idx}`} className={r.isValid ? 'bg-white' : 'bg-rose-50/50'}>
                      <td className="p-2.5 font-mono tabular-nums">{r.rowNumber}</td>
                      <td className="p-2.5 font-mono font-bold">{r.matricule}</td>
                      <td className="p-2.5">{r.fullName}</td>
                      <td className="p-2.5 font-mono">{r.sitePoste}</td>
                      <td className="p-2.5 font-mono font-bold">{r.action}</td>
                      <td className="p-2.5">
                        {r.isValid ? (
                          <span className="text-emerald-700 font-semibold flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            OK
                          </span>
                        ) : (
                          <span className="text-rose-700 font-medium">{r.diagnostic}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Historique des lots d'import */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
          {L(lang, `Historique des imports CSV (${importBatches.length})`, `CSV import history (${importBatches.length})`, `سجل استيراد CSV (${importBatches.length})`)}
        </h4>
        {importBatches.length === 0 ? (
          <p className="text-xs text-slate-500">
            {L(lang, 'Aucun lot importé pour le moment.', 'No import batch recorded yet.', 'لم يتم تسجيل أي دفعة استيراد بعد.')}
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {importBatches.map((b) => (
              <div key={b.id} className="py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-slate-900">{b.fileName}</span>{' '}
                  <span className="text-slate-500 font-mono">({b.dateImport.slice(0, 16).replace('T', ' ')})</span>{' '}
                  <span className="text-slate-500">— {b.auteurNom}</span>
                </div>
                <div className="font-mono tabular-nums text-[11px] flex items-center gap-2">
                  <span className="text-emerald-700 font-bold">+{b.creationsCount}</span>
                  <span className="text-blue-700 font-bold">~{b.misesAJourCount}</span>
                  <span className="text-slate-500">={b.ignoresIdempotentsCount}</span>
                  <span className="text-rose-700 font-bold">×{b.rejetsCount}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
