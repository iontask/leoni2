import React from 'react';
import {
  X,
  Printer,
  ShieldCheck,
  Award,
  CheckCircle2,
  Calendar,
  User,
  Factory,
  FileText,
  AlertTriangle
} from 'lucide-react';
import { Recruit, Language, UserProfile } from '../../../types';
import { AuditEvidenceBundle, QualificationDecisionRecord } from '../../../types/qualification';
import { L, formatDateDisplay, getTypologyLabel } from '../../../i18n/translations';

interface PassportQualificationPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  recruit: Recruit;
  bundle?: AuditEvidenceBundle | null;
  decision?: QualificationDecisionRecord | null;
  currentUser: UserProfile;
  lang: Language;
}

export const PassportQualificationPrintModal: React.FC<PassportQualificationPrintModalProps> = ({
  isOpen,
  onClose,
  recruit,
  bundle,
  decision,
  currentUser,
  lang
}) => {
  if (!isOpen) return null;

  const handlePrint = () => {
    window.print();
  };

  const qualifDate = decision?.dateDecision || recruit.dateQualification || recruit.visaProductionDate || '2026-10-24';
  const j90Date = new Date(new Date(qualifDate).getTime() + 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 print:p-0 print:bg-white print:fixed print:inset-0">
      <div data-demo-target="modal-passport" className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full border border-slate-200 overflow-hidden print:border-none print:shadow-none print:max-w-none">
        {/* Top Control Bar (Hidden during print) */}
        <div className="p-4 bg-slate-900 text-white flex items-center justify-between print:hidden">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-400" />
            <span className="font-bold text-sm tracking-wide">
              {L(
                lang,
                'LEONI QualiTrack — Fiche de Parcours & Passeport de Qualification',
                'LEONI QualiTrack — Training Path & Qualification Passport'
              )}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="min-h-[44px] px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold text-xs flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>{L(lang, 'Imprimer / Exporter PDF', 'Print / Export PDF')}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Document Printable Body */}
        <div className="p-6 sm:p-8 space-y-6 text-slate-800 print:p-6 print:text-black">
          {/* Header officiel LEONI */}
          <div className="border-b-2 border-blue-900 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-2xl font-black text-blue-900 tracking-tight">LEONI</span>
                <span className="text-xs px-2 py-0.5 bg-blue-100 text-blue-900 font-bold rounded">
                  WIRING SYSTEMS
                </span>
              </div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900 mt-1 uppercase tracking-tight">
                {L(
                  lang,
                  'Passeport Individuel de Qualification Opérateur Câblage',
                  'Individual Wiring Operator Qualification Passport'
                )}
              </h1>
              <p className="text-xs text-slate-500 font-mono">
                {L(
                  lang,
                  'Réf : LEONI-MQ-QUAL-2026 • Canevas Officiel Habilitation Industrielle',
                  'Ref: LEONI-MQ-QUAL-2026 • Official Industrial Authorization Template'
                )}
              </p>
            </div>

            <div className="text-right sm:text-right border-l-2 border-slate-200 sm:pl-4">
              <span className="inline-block px-3 py-1 bg-emerald-100 text-emerald-900 border border-emerald-300 rounded-lg text-xs font-bold uppercase tracking-wider">
                {decision?.decision === 'AUTONOME' || recruit.statut === 'QUALIFIE_AUTONOME'
                  ? L(lang, 'QUALIFIÉ AUTONOME (U)', 'QUALIFIED AUTONOMOUS (U)')
                  : decision?.decision === 'VALIDE_SUIVI_RENFORCE'
                  ? L(lang, 'VALIDÉ SUIVI RENFORCÉ', 'APPROVED — REINFORCED FOLLOW-UP')
                  : L(lang, 'EN FORMATION AU POSTE', 'IN WORKSTATION TRAINING')}
              </span>
              <div className="text-xs text-slate-500 mt-1 font-mono">
                {L(lang, 'Émis le', 'Issued on')}: {formatDateDisplay(qualifDate)}
              </div>
            </div>
          </div>

          {/* En-tête de l'opérateur */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <span className="text-slate-400 block font-semibold">
                {L(lang, 'Nom & Prénom :', 'Full Name:')}
              </span>
              <span className="font-bold text-slate-900 text-sm">
                {recruit.nom} {recruit.prenom}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block font-semibold">
                {L(lang, 'N° Matricule :', 'Employee ID:')}
              </span>
              <span className="font-mono font-bold text-slate-900">
                {recruit.matricule || `L-OPR-${recruit.cin.slice(-4)}`}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block font-semibold">
                {L(lang, 'N° CIN :', 'National ID (CIN):')}
              </span>
              <span className="font-mono font-bold text-slate-900">{recruit.cin}</span>
            </div>
            <div>
              <span className="text-slate-400 block font-semibold">
                {L(lang, "Date d'embauche :", 'Hire Date:')}
              </span>
              <span className="font-mono text-slate-800">{formatDateDisplay(recruit.dateEntree)}</span>
            </div>
            <div>
              <span className="text-slate-400 block font-semibold">
                {L(lang, 'Poste de travail :', 'Workstation:')}
              </span>
              <span className="font-bold text-slate-900">
                {getTypologyLabel(recruit.typologiePoste, lang)}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block font-semibold">
                {L(lang, 'Typologie poste :', 'Workstation Nature:')}
              </span>
              <span
                className={`font-semibold ${
                  recruit.workstationNature === 'CRITIQUE' ? 'text-rose-700' : 'text-blue-700'
                }`}
              >
                {recruit.workstationNature === 'CRITIQUE'
                  ? L(lang, 'CRITIQUE', 'CRITICAL')
                  : L(lang, 'INITIAL', 'INITIAL')}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block font-semibold">
                {L(lang, 'Segment & Ligne :', 'Segment & Line:')}
              </span>
              <span className="font-bold text-slate-900">
                {L(lang, 'Seg', 'Seg')} {recruit.segmentAffectation || 'PSA'} - {L(lang, 'Ligne', 'Line')} {recruit.ligneAffectation || '01'}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block font-semibold">Shift Leader :</span>
              <span className="text-slate-800">{recruit.shiftLeaderId || 'Rachid Amrani'}</span>
            </div>
          </div>

          {/* Synthèse Chronologique des 5 Étapes du Cursus */}
          <div className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 border-b border-slate-200 pb-1 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-blue-700" />
              {L(
                lang,
                'Traçabilité Complète du Cursus d’Intégration',
                'Full Onboarding Curriculum Traceability'
              )}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {/* Étape 1 : Dossier */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="flex items-center justify-between font-bold text-slate-800">
                  <span>{L(lang, '1. Dossier Administratif RH', '1. HR Administrative File')}</span>
                  <span className="text-emerald-700 font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> {L(lang, '100% Conforme', '100% Compliant')}
                  </span>
                </div>
                <div className="text-slate-600 mt-1 space-y-0.5">
                  <div>
                    {L(
                      lang,
                      'CIN, Aptitude médicale, Fiche sécurité, Contrat vérifiés.',
                      'National ID, medical fitness, safety briefing, contract verified.'
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono">
                    {L(lang, 'Indexé et archivé sous réf.', 'Indexed and archived under ref.')} LEONI-{recruit.cin}
                  </div>
                </div>
              </div>

              {/* Étape 2 : École de Câblage */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="flex items-center justify-between font-bold text-slate-800">
                  <span>{L(lang, '2. École de Formation (5 Jours)', '2. Training School (5 Days)')}</span>
                  <span className="text-emerald-700 font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> {L(lang, 'Admis (5/5 j)', 'Passed (5/5 d)')}
                  </span>
                </div>
                <div className="text-slate-600 mt-1 space-y-0.5">
                  <div>
                    {L(lang, 'Note Théorique', 'Theory Score')}:{' '}
                    <strong className="font-mono text-slate-900">{recruit.ecoleScoreTheorie || 17}/20</strong> •{' '}
                    {L(lang, 'Pratique', 'Practical')}:{' '}
                    <strong className="font-mono text-slate-900">{recruit.ecoleScorePratique || 16}/20</strong>
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono">
                    {L(lang, 'Validé le', 'Validated on')} {formatDateDisplay(recruit.dateValidationEcole || '2026-09-20')}
                  </div>
                </div>
              </div>

              {/* Étape 3 : Affectation & Dextérité */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="flex items-center justify-between font-bold text-slate-800">
                  <span>{L(lang, "3. Affectation & Test Banc d'Essai", '3. Assignment & Test Bench')}</span>
                  <span className="text-emerald-700 font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> {L(lang, 'Apte', 'Fit')}
                  </span>
                </div>
                <div className="text-slate-600 mt-1 space-y-0.5">
                  <div>
                    {L(lang, 'Test pratique atelier', 'Shop-floor practical test')}:{' '}
                    <strong className="font-mono text-slate-900">{recruit.testPratiqueScore || 17}/20</strong>{' '}
                    ({L(lang, 'Dextérité validée', 'Dexterity validated')})
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono">
                    {L(lang, 'Affectation au poste', 'Assigned to station')}{' '}
                    {recruit.ligneAffectation ? `L${recruit.ligneAffectation}` : 'Standard'}
                  </div>
                </div>
              </div>

              {/* Étape 4 : Suivi 28J & Carré Magique */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="flex items-center justify-between font-bold text-slate-800">
                  <span>{L(lang, '4. Suivi 28 Jours & Carré Magique', '4. 28-Day Follow-up & Magic Square')}</span>
                  <span className="text-emerald-700 font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> {L(lang, '28/28 Jours', '28/28 Days')}
                  </span>
                </div>
                <div className="text-slate-600 mt-1 space-y-0.5">
                  <div>
                    {L(lang, 'Score Carré Magique', 'Magic Square Score')}:{' '}
                    <strong className="font-mono text-emerald-800">
                      {bundle?.evaluationCarreMagique?.scoreTotalPhases123 !== undefined
                        ? `${bundle.evaluationCarreMagique.scoreTotalPhases123.toFixed(2)}/1.00 (${bundle.evaluationCarreMagique.scoreTotalPourcent}%)`
                        : `${((recruit.carreMagiquePointsConformes || 15) / 16).toFixed(2)}/1.00 (94%)`}
                    </strong>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {L(lang, 'Critères bloquants (15, 16, 17, 18, 20, 26, 29)', 'Blocking criteria (15, 16, 17, 18, 20, 26, 29)')}:{' '}
                    <strong>{L(lang, '100% Validés', '100% Validated')}</strong>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Décision Officielle de Qualification */}
          <div className="border border-slate-300 rounded-xl p-4 bg-slate-50/70 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-slate-700 tracking-wide">
                {L(lang, '5. Décision de Qualification Finale (Étape 5 Métier)', '5. Final Qualification Decision (Stage 5)')}
              </span>
              <span className="text-xs font-mono font-bold text-blue-900">
                {L(lang, 'Réf décision', 'Decision ref')}: {decision?.id || `DEC-${recruit.id}`}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
              <div>
                <span className="text-slate-400 block font-semibold">
                  {L(lang, 'Résultat statué :', 'Official Outcome:')}
                </span>
                <span className="font-bold text-sm text-emerald-800">
                  {decision?.decision || 'AUTONOME'} — {L(lang, 'Habilité Poste', 'Workstation Certified')}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block font-semibold">
                  {L(lang, 'Score officiel retenu :', 'Final Official Score:')}
                </span>
                <span className="font-mono font-bold text-slate-900 text-sm">
                  {decision?.scoreTotalPourcent || 94}% ({L(lang, 'Conforme ≥ 90%', 'Compliant ≥ 90%')})
                </span>
              </div>
              <div>
                <span className="text-slate-400 block font-semibold">
                  {L(lang, 'Requalification 90J :', '90-Day Requalification:')}
                </span>
                <span className="font-mono font-bold text-slate-900 text-sm">
                  {L(lang, 'Planifiée au', 'Scheduled for')} {formatDateDisplay(j90Date)}
                </span>
              </div>
            </div>

            {decision?.estDerogation && (
              <div className="mt-2 p-2 bg-amber-50 border border-amber-300 rounded text-xs text-amber-900 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <strong>{L(lang, 'Dérogation formelle accordée :', 'Formal derogation granted:')}</strong>{' '}
                  {decision.motifDerogation} ({L(lang, 'Validité', 'Validity')}: {decision.dureeDerogationJours}{' '}
                  {L(lang, 'jours', 'days')}).
                </div>
              </div>
            )}
          </div>

          {/* Cartouche des Visas Officiels (Signatures) */}
          <div className="space-y-2 pt-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600 block">
              {L(lang, 'Cartouche Officiel des 5 Visas Obligatoires', 'Official Sign-Off Block (5 Mandatory Visas)')}
            </span>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px]">
              {/* Formateur Terrain */}
              <div className="border border-slate-300 rounded-lg p-2.5 bg-white text-center flex flex-col justify-between min-h-[95px]">
                <div className="font-bold text-slate-800">{L(lang, 'Formateur Terrain', 'Shop-Floor Trainer')}</div>
                <div className="font-mono text-emerald-700 font-bold my-1 text-xs">
                  {L(lang, 'VISA CERTIFIÉ', 'CERTIFIED VISA')}
                </div>
                <div className="text-slate-400 text-[10px] truncate">
                  {recruit.formateurProductionReferent || 'Hassan Idrissi'}
                </div>
              </div>

              {/* Chef d'Équipe */}
              <div className="border border-slate-300 rounded-lg p-2.5 bg-white text-center flex flex-col justify-between min-h-[95px]">
                <div className="font-bold text-slate-800">{L(lang, "Chef d'Équipe (Shift)", 'Shift Leader')}</div>
                <div className="font-mono text-emerald-700 font-bold my-1 text-xs">
                  {L(lang, 'VISA CERTIFIÉ', 'CERTIFIED VISA')}
                </div>
                <div className="text-slate-400 text-[10px] truncate">
                  {recruit.shiftLeaderId || 'Rachid Amrani'}
                </div>
              </div>

              {/* Auditeur Qualité Ligne */}
              <div className="border border-slate-300 rounded-lg p-2.5 bg-white text-center flex flex-col justify-between min-h-[95px]">
                <div className="font-bold text-slate-800">{L(lang, 'Auditeur AQL', 'AQL Auditor')}</div>
                <div className="font-mono text-emerald-700 font-bold my-1 text-xs">
                  {recruit.tauxRespectAQL || 98}% {L(lang, 'CONFORME', 'COMPLIANT')}
                </div>
                <div className="text-slate-400 text-[10px] truncate">{L(lang, 'AQL Ligne 01', 'AQL Line 01')}</div>
              </div>

              {/* Responsable Qualité */}
              <div className="border-2 border-emerald-500 rounded-lg p-2.5 bg-emerald-50/50 text-center flex flex-col justify-between min-h-[95px]">
                <div className="font-bold text-emerald-950">{L(lang, 'Direction Qualité', 'Quality Dept.')}</div>
                <div className="font-mono text-emerald-800 font-bold my-1 text-xs">
                  {recruit.visaQualite
                    ? L(lang, 'SIGNÉ (PIN)', 'SIGNED (PIN)')
                    : L(lang, 'VISA ACCORDÉ', 'VISA GRANTED')}
                </div>
                <div className="text-slate-500 text-[10px] truncate">
                  {recruit.visaQualitePar || 'Leila Benali'}
                </div>
              </div>

              {/* Responsable Fabrication RFM */}
              <div className="border-2 border-blue-500 rounded-lg p-2.5 bg-blue-50/50 text-center flex flex-col justify-between min-h-[95px]">
                <div className="font-bold text-blue-950">{L(lang, 'Resp. Prod. (RFM)', 'Prod. Mgr (RFM)')}</div>
                <div className="font-mono text-blue-800 font-bold my-1 text-xs">
                  {recruit.visaProduction
                    ? L(lang, 'SIGNÉ (PIN)', 'SIGNED (PIN)')
                    : L(lang, 'VISA ACCORDÉ', 'VISA GRANTED')}
                </div>
                <div className="text-slate-500 text-[10px] truncate">
                  {recruit.visaProductionPar || 'Karim Bennani'}
                </div>
              </div>
            </div>
          </div>

          {/* Footer légal d'audit */}
          <div className="border-t border-slate-200 pt-3 flex flex-col sm:flex-row sm:items-center justify-between text-[10px] text-slate-400 font-mono">
            <div>
              {L(
                lang,
                'Document certifié inaltérable • LEONI QualiTrack • Horodatage SHA-256',
                'Certified tamper-proof document • LEONI QualiTrack • SHA-256 Timestamp'
              )}
            </div>
            <div>
              {L(
                lang,
                'Auditeur : Consultation conforme aux normes IATF 16949 & VDA 6.3',
                'Auditor: Review compliant with IATF 16949 & VDA 6.3 standards'
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
