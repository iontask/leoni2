/**
 * LEONI QualiTrack - Modale de Consultation & Impression A4 du Passeport (Phase 3B)
 *
 * - Source unique : charge exclusivement les `QualificationDecisionSnapshot` persistés pour la recrue.
 * - Sélecteur de versions complet (numéro, date, statut, poste, auteur, active/remplacée/rouverte/révoquée).
 * - Si le dossier a évolué après la décision : conserve le passeport historique inchangé et affiche
 *   HORS ZONE D'IMPRESSION « Une version plus récente du dossier existe ».
 * - Si aucune décision finalisée n'existe : affiche « Aucun passeport final disponible » (ne fabrique jamais
 *   de passeport qualifié) et propose un aperçu de préparation clairement filigrané « BROUILLON – NON VALIDÉ ».
 * - Impression A4 via `window.print()` avec libellé honnête « Imprimer ou enregistrer en PDF »,
 *   isolation propre via React Portal (`document.body`) et séparation stricte écran / `@media print`.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Printer,
  Award,
  AlertTriangle,
  History,
  FileWarning,
  ArrowUpRight,
  FileText
} from 'lucide-react';
import {
  Language,
  PassportVersionStatus,
  QualificationDecisionSnapshot,
  QualificationPassportViewModel,
  Recruit,
  UserProfile
} from '../../../types';
import { L, formatDateDisplay, getRoleLabel } from '../../../i18n/translations';
import { repositoryInstance } from '../../../repositories/storageRepository';
import { CarreMagiqueEngine } from '../../../engine/carreMagiqueEngine';
import { MetricsEngine } from '../../../engine/metrics';
import {
  buildDraftPassportPreviewModel,
  buildPassportViewModelFromSnapshot,
  classifySnapshotVersions,
  selectDefaultPassportSnapshot
} from '../../../engine/qualificationPassportEngine';
import { QualificationPassportDocument } from './QualificationPassportDocument';

interface PassportQualificationPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  recruit: Recruit;
  /** Optionnel : ouvrir directement sur un instantané précis (ex. version historique v1) */
  initialSnapshotId?: string | null;
  currentUser: UserProfile;
  lang: Language;
}

function getVersionChipText(status: PassportVersionStatus, lang: Language): string {
  switch (status) {
    case 'ACTIVE':
      return L(lang, 'Active', 'Active', 'نشطة');
    case 'REMPLACEE':
      return L(lang, 'Remplacée', 'Superseded', 'مُستبدلة');
    case 'ROUVERTE':
      return L(lang, 'Rouverte', 'Reopened', 'مُعاد فتحها');
    case 'REVOQUEE':
      return L(lang, 'Révoquée', 'Revoked', 'مُلغاة');
  }
}

export const PassportQualificationPrintModal: React.FC<PassportQualificationPrintModalProps> = ({
  isOpen,
  onClose,
  recruit,
  initialSnapshotId,
  currentUser,
  lang
}) => {
  const [loading, setLoading] = useState(true);
  const [snapshots, setSnapshots] = useState<QualificationDecisionSnapshot[]>([]);
  const [selectedSnapshotId, setSelectedSnapshotId] = useState<string | null>(null);
  const [currentDossierFingerprint, setCurrentDossierFingerprint] = useState<string | null>(null);
  const [showDraftPreview, setShowDraftPreview] = useState(false);
  const [draftModel, setDraftModel] = useState<QualificationPassportViewModel | null>(null);
  const [orientation, setOrientation] = useState<'PORTRAIT' | 'LANDSCAPE'>('PORTRAIT');

  // Isolation propre du mode impression sur document.body + fermeture clavier Escape
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    document.body.classList.add('passport-print-active');

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.classList.remove('passport-print-active');
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  // Charger les instantanés de décision de la recrue (source unique du passeport)
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setShowDraftPreview(false);
      setDraftModel(null);

      try {
        const list = await repositoryInstance.getQualificationDecisionSnapshots(recruit.id);
        if (cancelled) return;
        setSnapshots(list);

        // Empreinte courante du dossier UNIQUEMENT pour afficher l'alerte hors impression si le dossier a évolué
        try {
          const elig = await repositoryInstance.evaluateQualificationEligibility(recruit.id);
          if (!cancelled) {
            setCurrentDossierFingerprint(elig.dataFingerprint);
          }
        } catch {
          if (!cancelled) setCurrentDossierFingerprint(null);
        }

        if (list.length > 0) {
          const explicit = initialSnapshotId
            ? list.find((s) => s.id === initialSnapshotId) || null
            : null;
          const chosen = explicit || selectDefaultPassportSnapshot(list);
          if (!cancelled && chosen) {
            setSelectedSnapshotId(chosen.id);
            await repositoryInstance.logPassportConsultation(
              {
                recrueId: recruit.id,
                snapshotId: chosen.id,
                versionDecision: chosen.versionDecision,
                mode: 'SNAPSHOT_FINAL'
              },
              currentUser
            );
          }
        } else {
          setSelectedSnapshotId(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [isOpen, recruit.id, initialSnapshotId, currentUser]);

  const versionOptions = useMemo(() => classifySnapshotVersions(snapshots), [snapshots]);

  const selectedSnapshot = useMemo(
    () => snapshots.find((s) => s.id === selectedSnapshotId) || null,
    [snapshots, selectedSnapshotId]
  );

  const finalPassportModel = useMemo(() => {
    if (!selectedSnapshot) return null;
    return buildPassportViewModelFromSnapshot({
      snapshot: selectedSnapshot,
      allSnapshotsForRecruit: snapshots,
      currentDossierFingerprint
    });
  }, [selectedSnapshot, snapshots, currentDossierFingerprint]);

  const handleSelectVersion = async (snapshotId: string) => {
    setSelectedSnapshotId(snapshotId);
    const target = snapshots.find((s) => s.id === snapshotId);
    if (target) {
      await repositoryInstance.logPassportConsultation(
        {
          recrueId: recruit.id,
          snapshotId: target.id,
          versionDecision: target.versionDecision,
          mode: 'SNAPSHOT_FINAL'
        },
        currentUser
      );
    }
  };

  const handleOpenDraftPreview = async () => {
    setLoading(true);
    try {
      const [sites, workstations, sheet, attempts, validations, params, eligibility] =
        await Promise.all([
          repositoryInstance.getAllSites(),
          repositoryInstance.getAllWorkstations(),
          repositoryInstance.getCarreMagiqueSheet(recruit.id).catch(() => null),
          repositoryInstance.getPracticalExerciseAttempts({ recrueId: recruit.id }),
          repositoryInstance.getRoleValidations({ recrueId: recruit.id }),
          repositoryInstance.getAllParameters(),
          repositoryInstance.evaluateQualificationEligibility(recruit.id).catch(() => null)
        ]);

      const site = sites.find((s) => s.id === recruit.siteId);
      const ws = workstations.find((w) => w.id === recruit.workstationId) || null;
      const cmEval = sheet ? CarreMagiqueEngine.evaluateSheet(sheet) : null;
      const pMap = MetricsEngine.extractParametersMap(params);

      const preview = buildDraftPassportPreviewModel({
        recruit,
        siteCode: site?.code,
        siteNom: site?.nom,
        workstation: ws,
        carreMagiqueSheet: sheet,
        carreMagiqueEval: cmEval,
        eligibility,
        practicalAttempts: attempts,
        roleValidations: validations,
        joursEcoleRequis: pMap.dureeEcoleJours
      });

      setDraftModel(preview);
      setShowDraftPreview(true);
      await repositoryInstance.logPassportConsultation(
        {
          recrueId: recruit.id,
          mode: 'BROUILLON_APERCU'
        },
        currentUser
      );
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  if (!isOpen) return null;

  const activeModel = finalPassportModel || (showDraftPreview ? draftModel : null);

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={L(
        lang,
        'Consultation et impression du passeport de qualification',
        'Qualification Passport Viewer and Print',
        'معاينة وطباعة جواز التأهيل'
      )}
      className="passport-print-portal fixed inset-0 z-50 overflow-y-auto bg-slate-900/75 backdrop-blur-xs flex items-start justify-center p-3 sm:p-6"
    >
      <div
        data-demo-target="modal-passport"
        className="bg-white rounded-2xl shadow-2xl max-w-5xl w-full border border-slate-200 overflow-hidden my-auto print:border-none print:shadow-none print:max-w-none print:rounded-none"
      >
        {/* Barre de contrôle interactive (HORS ZONE D'IMPRESSION) */}
        <div className="passport-no-print p-4 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Award className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <div className="font-bold text-sm tracking-tight truncate">
                {L(
                  lang,
                  'Passeport de Qualification — Consultation & Impression A4',
                  'Qualification Passport — Viewer & A4 Print',
                  'جواز التأهيل — المعاينة والطباعة A4'
                )}
              </div>
              <div className="text-[11px] text-slate-300 truncate">
                {recruit.nom} {recruit.prenom} ·{' '}
                {activeModel
                  ? activeModel.mode === 'SNAPSHOT_FINAL'
                    ? `${L(lang, 'Instantané figé', 'Frozen snapshot', 'لقطة ثابتة')} v${activeModel.versionDecision}`
                    : L(lang, 'Aperçu BROUILLON – NON VALIDÉ', 'DRAFT – NOT VALIDATED preview', 'معاينة مسودة – غير مصادق عليها')
                  : L(lang, 'Aucun passeport final disponible', 'No final passport available', 'لا يوجد جواز نهائي متاح')}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {activeModel && (
              <>
                {/* Sélecteur d'orientation A4 (Portrait par défaut, Paysage optionnel pour matrice détaillée) */}
                <div
                  role="group"
                  aria-label={L(lang, 'Orientation d’impression', 'Print orientation', 'اتجاه الطباعة')}
                  className="flex items-center bg-slate-800 rounded-lg p-0.5 text-[11px]"
                >
                  <button
                    type="button"
                    onClick={() => setOrientation('PORTRAIT')}
                    className={`min-h-[36px] px-2.5 py-1 rounded-md font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      orientation === 'PORTRAIT'
                        ? 'bg-white text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {L(lang, 'A4 Portrait', 'A4 Portrait', 'A4 عمودي')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrientation('LANDSCAPE')}
                    className={`min-h-[36px] px-2.5 py-1 rounded-md font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      orientation === 'LANDSCAPE'
                        ? 'bg-white text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {L(lang, 'A4 Paysage', 'A4 Landscape', 'A4 أفقي')}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handlePrint}
                  className="min-h-[44px] px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold text-xs flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>
                    {L(
                      lang,
                      'Imprimer ou enregistrer en PDF',
                      'Print or save as PDF',
                      'طباعة أو حفظ بصيغة PDF'
                    )}
                  </span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label={L(lang, 'Fermer', 'Close', 'إغلاق')}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Sélecteur de versions & bandeau d'évolution du dossier (HORS ZONE D'IMPRESSION) */}
        {!loading && snapshots.length > 0 && (
          <div className="passport-no-print bg-slate-50 border-b border-slate-200 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <History className="w-4 h-4 text-slate-600" />
                <span>
                  {L(
                    lang,
                    `Versions de décision disponibles (${versionOptions.length})`,
                    `Available decision versions (${versionOptions.length})`,
                    `نسخ القرار المتاحة (${versionOptions.length})`
                  )}
                </span>
              </div>
              <span className="text-[11px] text-slate-500">
                {L(
                  lang,
                  'Source unique : instantané immuable (aucun recalcul sur le dossier courant)',
                  'Single source: immutable snapshot (no recalculation from live dossier)',
                  'مصدر وحيد: لقطة ثابتة (لا يعاد الحساب من الملف الحالي)'
                )}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {versionOptions.map((opt) => {
                const isSelected = opt.snapshotId === selectedSnapshotId;
                return (
                  <button
                    key={opt.snapshotId}
                    type="button"
                    onClick={() => handleSelectVersion(opt.snapshotId)}
                    aria-pressed={isSelected}
                    className={`p-3 rounded-xl border text-start transition-colors cursor-pointer space-y-1 ${
                      isSelected
                        ? 'bg-white border-blue-600 ring-2 ring-blue-600/20'
                        : 'bg-white/70 border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-black text-slate-900">
                        v{opt.versionDecision} · {opt.decisionProduction}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-700">
                        {getVersionChipText(opt.statutVersion, lang)}
                        {opt.avecDerogation ? ` · ${L(lang, 'Dérogation', 'Waiver', 'استثناء')}` : ''}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-mono">{formatDateDisplay(opt.dateDecision)}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {opt.workstationCode} ({opt.workstationNature})
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {opt.auteurDecisionNom} ({getRoleLabel(opt.auteurDecisionRole, lang)})
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Bandeau hors impression si le dossier a évolué après cet instantané */}
            {finalPassportModel && finalPassportModel.dossierHasEvolvedSinceSnapshot && (
              <div
                data-testid="passport-newer-version-banner"
                className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <strong className="block">
                      {L(
                        lang,
                        'Une version plus récente du dossier existe',
                        'A newer version of the dossier exists',
                        'توجد نسخة أحدث من هذا الملف'
                      )}
                    </strong>
                    <span className="text-[11px] text-amber-900">
                      {L(
                        lang,
                        'Le passeport historique affiché ci-dessous reste strictement inchangé (données figées à la date de la décision).',
                        'The historical passport shown below remains strictly unchanged (data frozen at decision time).',
                        'يبقى الجواز التاريخي المعروض أدناه دون تغيير (بيانات مجمدة بتاريخ القرار).'
                      )}
                    </span>
                  </div>
                </div>

                {finalPassportModel.dossierHasNewerVersion && finalPassportModel.newerSnapshotId && (
                  <button
                    type="button"
                    onClick={() => handleSelectVersion(finalPassportModel.newerSnapshotId!)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-amber-900 hover:bg-slate-900 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <span>
                      {L(
                        lang,
                        `Consulter la version v${finalPassportModel.newerVersionNumber}`,
                        `View version v${finalPassportModel.newerVersionNumber}`,
                        `عرض النسخة v${finalPassportModel.newerVersionNumber}`
                      )}
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Corps : chargement / absence de décision finale / document imprimable A4 */}
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-600">
            {L(
              lang,
              'Chargement de l’instantané de décision...',
              'Loading decision snapshot...',
              'جاري تحميل لقطة القرار...'
            )}
          </div>
        ) : activeModel ? (
          <div className="bg-slate-100/70 p-2 sm:p-6 print:p-0 print:bg-white">
            <div className="bg-white border border-slate-300 shadow-sm mx-auto print:border-none print:shadow-none">
              <QualificationPassportDocument
                model={activeModel}
                lang={lang}
                orientation={orientation}
              />
            </div>
          </div>
        ) : (
          <div className="passport-no-print p-8 sm:p-10 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center mx-auto">
              <FileWarning className="w-6 h-6" />
            </div>
            <div className="space-y-1.5 max-w-xl mx-auto">
              <h2 className="text-base font-extrabold text-slate-950" data-testid="passport-empty-title">
                {L(
                  lang,
                  'Aucun passeport final disponible',
                  'No final passport available',
                  'لا يوجد جواز نهائي متاح'
                )}
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                {L(
                  lang,
                  'Aucune décision finale de qualification production (QualificationDecisionSnapshot) n’a encore été enregistrée pour ce dossier. Le système ne fabrique jamais de passeport qualifié sans instantané validé.',
                  'No final production qualification decision (QualificationDecisionSnapshot) has been recorded for this dossier yet. The system never fabricates a qualified passport without a finalized snapshot.',
                  'لم يتم تسجيل أي قرار نهائي للتأهيل الإنتاجي لهذا الملف بعد. لا يُنشئ النظام أبداً جوازاً مؤهلاً دون لقطة قرار نهائية.'
                )}
              </p>
              {recruit.qualificationHistorique?.estQualificationHistorique && (
                <p className="text-xs text-amber-900 bg-amber-50 border border-amber-300 rounded-lg p-2.5">
                  {L(
                    lang,
                    'Ce dossier porte une qualification historique migrée (avant Phase 3A) sans instantané formalisé ni visas structurés.',
                    'This dossier holds a migrated historical qualification (pre-Phase 3A) without a formalized snapshot or structured visas.',
                    'يحمل هذا الملف تأهيلاً تاريخياً مُرحّلاً دون لقطة قرار رسمية أو تأشيرات مهيكلة.'
                  )}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleOpenDraftPreview}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-400 bg-white hover:bg-slate-50 text-slate-900 text-xs font-bold flex items-center gap-2 cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                <span>
                  {L(
                    lang,
                    'Ouvrir un aperçu de préparation (BROUILLON – NON VALIDÉ)',
                    'Open preparation preview (DRAFT – NOT VALIDATED)',
                    'فتح معاينة تحضيرية (مسودة – غير مصادق عليها)'
                  )}
                </span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
              >
                {L(lang, 'Fermer', 'Close', 'إغلاق')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};
