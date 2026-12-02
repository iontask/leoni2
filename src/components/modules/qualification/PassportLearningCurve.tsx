/**
 * LEONI QualiTrack - Courbe d'apprentissage honnête & accessible du Passeport (Phase 3B)
 *
 * GARANTIES :
 * - Utilise exclusivement les observations datées réelles figées dans l'instantané.
 * - Distingue visuellement et textuellement :
 *     1. Score Carré Magique (%) — trait plein + cercles
 *     2. Score exercices pratiques (%) — tirets longs + carrés
 *     3. Complétude évaluation (%) — pointillés + losanges
 *   (lisible en noir et blanc sans dépendre uniquement de la couleur).
 * - Conserve les vraies valeurs 0 (tracées sur la ligne 0 %).
 * - Représente les absences d'évaluation (`null`) par une rupture de tracé (jamais 0 ni interpolation).
 * - N'invente jamais de point intermédiaire ni de date du jour.
 * - Fournit systématiquement un tableau textuel accessible des valeurs.
 */

import React from 'react';
import { Language, PassportLearningCurveModel } from '../../../types';
import { L, formatDateDisplay } from '../../../i18n/translations';

interface PassportLearningCurveProps {
  curve: PassportLearningCurveModel;
  lang: Language;
}

interface PlottedPoint {
  index: number;
  x: number;
  y: number;
  value: number;
  date: string;
}

function splitContinuousSegments(points: Array<PlottedPoint | null>): PlottedPoint[][] {
  const segments: PlottedPoint[][] = [];
  let current: PlottedPoint[] = [];

  for (const pt of points) {
    if (pt === null) {
      if (current.length > 0) {
        segments.push(current);
        current = [];
      }
    } else {
      current.push(pt);
    }
  }
  if (current.length > 0) {
    segments.push(current);
  }
  return segments;
}

export const PassportLearningCurve: React.FC<PassportLearningCurveProps> = ({ curve, lang }) => {
  const rows = curve.rows;

  const emptyMessage =
    lang === 'ar'
      ? curve.insufficientHistoryMessageAr
      : lang === 'en'
      ? curve.insufficientHistoryMessageEn
      : curve.insufficientHistoryMessageFr;

  if (!curve.hasEnoughData) {
    return (
      <div
        data-passport-section="learning-curve"
        className="space-y-2 border border-slate-300 passport-border-bw rounded-lg p-3 bg-slate-50/60 passport-avoid-break"
      >
        <div className="text-xs font-bold text-slate-900">
          {L(
            lang,
            'Courbe d’apprentissage (observations datées de l’instantané)',
            'Learning Curve (dated snapshot observations)',
            'منحنى التعلم (الملاحظات المؤرخة في اللقطة)'
          )}
        </div>
        <p className="text-xs text-slate-700" data-testid="learning-curve-insufficient">
          {emptyMessage}
        </p>

        {rows.length > 0 && (
          <div className="passport-table-wrapper overflow-x-auto pt-1">
            <table className="w-full text-[11px] border-collapse border border-slate-300 passport-border-bw">
              <caption className="sr-only">
                {L(
                  lang,
                  'Tableau accessible des observations datées enregistrées dans l’instantané',
                  'Accessible table of dated observations recorded in the snapshot',
                  'جدول نصي للملاحظات المؤرخة المسجلة في اللقطة'
                )}
              </caption>
              <thead>
                <tr className="bg-slate-100 text-slate-900 border-b border-slate-300 passport-border-bw">
                  <th scope="col" className="p-1.5 text-start font-bold border-e border-slate-300">
                    {L(lang, 'Date', 'Date', 'التاريخ')}
                  </th>
                  <th scope="col" className="p-1.5 text-start font-bold border-e border-slate-300">
                    {L(lang, 'Observation', 'Observation', 'الملاحظة')}
                  </th>
                  <th scope="col" className="p-1.5 text-end font-bold border-e border-slate-300 tabular-nums">
                    {L(lang, 'Carré Magique (%)', 'Magic Square (%)', 'المربع السحري (%)')}
                  </th>
                  <th scope="col" className="p-1.5 text-end font-bold border-e border-slate-300 tabular-nums">
                    {L(lang, 'Pratique (%)', 'Practical (%)', 'العملي (%)')}
                  </th>
                  <th scope="col" className="p-1.5 text-end font-bold tabular-nums">
                    {L(lang, 'Complétude (%)', 'Completeness (%)', 'الاكتمال (%)')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={`${r.date}-${r.source}`} className="border-b border-slate-200">
                    <td className="p-1.5 font-mono tabular-nums border-e border-slate-200 whitespace-nowrap">
                      {formatDateDisplay(r.date)}
                    </td>
                    <td className="p-1.5 border-e border-slate-200 passport-wrap-text">
                      {lang === 'ar' ? r.libelleAr : lang === 'en' ? r.libelleEn : r.libelleFr}
                    </td>
                    <td className="p-1.5 text-end font-mono tabular-nums border-e border-slate-200">
                      {typeof r.scoreCarreMagiquePourcent === 'number'
                        ? `${r.scoreCarreMagiquePourcent}%`
                        : '—'}
                    </td>
                    <td className="p-1.5 text-end font-mono tabular-nums border-e border-slate-200">
                      {typeof r.scorePratiquePourcent === 'number'
                        ? `${r.scorePratiquePourcent}%`
                        : '—'}
                    </td>
                    <td className="p-1.5 text-end font-mono tabular-nums">
                      {typeof r.completudePourcent === 'number' ? `${r.completudePourcent}%` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  // Dimensions SVG contrôlées (compatibles A4 portrait et écran)
  const width = 640;
  const height = 210;
  const padLeft = 44;
  const padRight = 22;
  const padTop = 18;
  const padBottom = 38;
  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;

  const getX = (idx: number) =>
    rows.length <= 1
      ? padLeft + plotWidth / 2
      : padLeft + (idx / (rows.length - 1)) * plotWidth;

  const getY = (val: number) => {
    const clamped = Math.max(0, Math.min(100, val));
    return padTop + plotHeight - (clamped / 100) * plotHeight;
  };

  const mapSeries = (getter: (r: typeof rows[number]) => number | null) =>
    rows.map((r, idx): PlottedPoint | null => {
      const v = getter(r);
      if (typeof v !== 'number' || !Number.isFinite(v)) return null;
      return { index: idx, x: getX(idx), y: getY(v), value: v, date: r.date };
    });

  const cmPoints = mapSeries((r) => r.scoreCarreMagiquePourcent);
  const prPoints = mapSeries((r) => r.scorePratiquePourcent);
  const compPoints = mapSeries((r) => r.completudePourcent);

  const cmSegments = splitContinuousSegments(cmPoints);
  const prSegments = splitContinuousSegments(prPoints);
  const compSegments = splitContinuousSegments(compPoints);

  const yTicks = [0, 25, 50, 75, 100];

  const chartAriaLabel = L(
    lang,
    `Courbe d'apprentissage en pourcentage (%) sur ${rows.length} dates enregistrées dans l'instantané. Les valeurs manquantes apparaissent comme des interruptions, les valeurs 0 % sont tracées à 0.`,
    `Learning curve in percent (%) across ${rows.length} snapshot-recorded dates. Missing evaluations appear as gaps; real 0% values are plotted at 0.`,
    `منحنى التعلم بالنسبة المئوية (%) عبر ${rows.length} تواريخ مسجلة في اللقطة. الفترات غير المقيمة تظهر كانقطاعات، والقيم الصفرية الحقيقية تُرسم عند 0.`
  );

  return (
    <div
      data-passport-section="learning-curve"
      className="space-y-3 border border-slate-300 passport-border-bw rounded-lg p-3 bg-white passport-avoid-break"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-bold text-slate-900">
          {L(
            lang,
            'Courbe d’apprentissage — Unité : % (observations datées réelles de l’instantané)',
            'Learning Curve — Unit: % (real dated observations from snapshot)',
            'منحنى التعلم — الوحدة: % (ملاحظات مؤرخة حقيقية من اللقطة)'
          )}
        </div>
        <div className="text-[10px] text-slate-600">
          {L(
            lang,
            'Les absences de mesure créent une rupture (jamais remplacées par 0 %)',
            'Missing measurements create a gap (never replaced with 0%)',
            'غياب التقييم يظهر كانقطاع (لا يُستبدل بـ 0%)'
          )}
        </div>
      </div>

      {/* Légende lisible en couleur ET en noir et blanc (styles de trait + symboles distincts) */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-slate-800">
        <span className="inline-flex items-center gap-1.5">
          <svg width="24" height="10" aria-hidden="true">
            <line x1="0" y1="5" x2="24" y2="5" stroke="#0f172a" strokeWidth="2" />
            <circle cx="12" cy="5" r="3" fill="#0f172a" />
          </svg>
          <span>
            {lang === 'ar'
              ? curve.series.carreMagique.labelAr
              : lang === 'en'
              ? curve.series.carreMagique.labelEn
              : curve.series.carreMagique.labelFr}
          </span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <svg width="24" height="10" aria-hidden="true">
            <line
              x1="0"
              y1="5"
              x2="24"
              y2="5"
              stroke="#1d4ed8"
              strokeWidth="2"
              strokeDasharray="6 3"
            />
            <rect x="9" y="2" width="6" height="6" fill="#1d4ed8" />
          </svg>
          <span>
            {lang === 'ar'
              ? curve.series.pratique.labelAr
              : lang === 'en'
              ? curve.series.pratique.labelEn
              : curve.series.pratique.labelFr}
          </span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <svg width="24" height="10" aria-hidden="true">
            <line
              x1="0"
              y1="5"
              x2="24"
              y2="5"
              stroke="#475569"
              strokeWidth="1.75"
              strokeDasharray="2 3"
            />
            <polygon points="12,1 16,5 12,9 8,5" fill="#ffffff" stroke="#475569" strokeWidth="1.5" />
          </svg>
          <span>
            {lang === 'ar'
              ? curve.series.completude.labelAr
              : lang === 'en'
              ? curve.series.completude.labelEn
              : curve.series.completude.labelFr}
          </span>
        </span>
      </div>

      {/* Graphique SVG vectoriel haute lisibilité (LTR interne pour axe temporel mathématique) */}
      <div dir="ltr" className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={chartAriaLabel}
          className="w-full max-w-full h-auto block"
        >
          {/* Grille horizontale 0 / 25 / 50 / 75 / 100 % */}
          {yTicks.map((tick) => {
            const y = getY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke={tick === 0 ? '#334155' : '#cbd5e1'}
                  strokeWidth={tick === 0 ? 1.25 : 0.75}
                  strokeDasharray={tick === 0 ? undefined : '2 2'}
                />
                <text
                  x={padLeft - 6}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="9.5"
                  fill="#334155"
                  fontFamily="monospace"
                >
                  {tick}%
                </text>
              </g>
            );
          })}

          {/* Axe vertical */}
          <line
            x1={padLeft}
            y1={padTop}
            x2={padLeft}
            y2={padTop + plotHeight}
            stroke="#334155"
            strokeWidth="1.25"
          />

          {/* Dates sur l'axe X (uniquement les dates réelles enregistrées) */}
          {rows.map((r, idx) => {
            const x = getX(idx);
            const showLabel =
              rows.length <= 8 || idx === 0 || idx === rows.length - 1 || idx % 2 === 0;
            return (
              <g key={`x-${r.date}-${idx}`}>
                <line
                  x1={x}
                  y1={padTop + plotHeight}
                  x2={x}
                  y2={padTop + plotHeight + 4}
                  stroke="#334155"
                  strokeWidth="1"
                />
                {showLabel && (
                  <text
                    x={x}
                    y={padTop + plotHeight + 17}
                    textAnchor="middle"
                    fontSize="9"
                    fill="#1e293b"
                    fontFamily="monospace"
                  >
                    {r.date.slice(5)}
                  </text>
                )}
              </g>
            );
          })}

          {/* Série 3 : Complétude (%) — pointillés + losanges */}
          {compSegments.map((seg, i) =>
            seg.length >= 2 ? (
              <polyline
                key={`comp-seg-${i}`}
                fill="none"
                stroke="#475569"
                strokeWidth="1.75"
                strokeDasharray="2 3"
                points={seg.map((p) => `${p.x},${p.y}`).join(' ')}
              />
            ) : null
          )}
          {compPoints.map((pt) =>
            pt ? (
              <polygon
                key={`comp-pt-${pt.index}`}
                points={`${pt.x},${pt.y - 4} ${pt.x + 4},${pt.y} ${pt.x},${pt.y + 4} ${pt.x - 4},${pt.y}`}
                fill="#ffffff"
                stroke="#475569"
                strokeWidth="1.5"
              >
                <title>{`${pt.date} — Complétude: ${pt.value}%`}</title>
              </polygon>
            ) : null
          )}

          {/* Série 2 : Pratique (%) — tirets + carrés */}
          {prSegments.map((seg, i) =>
            seg.length >= 2 ? (
              <polyline
                key={`pr-seg-${i}`}
                fill="none"
                stroke="#1d4ed8"
                strokeWidth="2"
                strokeDasharray="6 3"
                points={seg.map((p) => `${p.x},${p.y}`).join(' ')}
              />
            ) : null
          )}
          {prPoints.map((pt) =>
            pt ? (
              <rect
                key={`pr-pt-${pt.index}`}
                x={pt.x - 3.5}
                y={pt.y - 3.5}
                width="7"
                height="7"
                fill="#1d4ed8"
              >
                <title>{`${pt.date} — Pratique: ${pt.value}%`}</title>
              </rect>
            ) : null
          )}

          {/* Série 1 : Carré Magique (%) — trait plein + cercles */}
          {cmSegments.map((seg, i) =>
            seg.length >= 2 ? (
              <polyline
                key={`cm-seg-${i}`}
                fill="none"
                stroke="#0f172a"
                strokeWidth="2.25"
                points={seg.map((p) => `${p.x},${p.y}`).join(' ')}
              />
            ) : null
          )}
          {cmPoints.map((pt) =>
            pt ? (
              <circle key={`cm-pt-${pt.index}`} cx={pt.x} cy={pt.y} r="3.5" fill="#0f172a">
                <title>{`${pt.date} — Carré Magique: ${pt.value}%`}</title>
              </circle>
            ) : null
          )}
        </svg>
      </div>

      {/* Tableau textuel accessible systématiquement fourni (alternative textuelle exacte) */}
      <div className="passport-table-wrapper overflow-x-auto">
        <table className="w-full text-[11px] border-collapse border border-slate-300 passport-border-bw">
          <caption className="text-start text-[10px] font-semibold text-slate-600 mb-1">
            {L(
              lang,
              'Tableau textuel des valeurs de la courbe (unité : % ; « — » = non évalué à cette date)',
              'Textual table of curve values (unit: %; "—" = not evaluated on that date)',
              'جدول نصي لقيم المنحنى (الوحدة: %؛ «—» = غير مقيّم في هذا التاريخ)'
            )}
          </caption>
          <thead>
            <tr className="bg-slate-100 text-slate-900 border-b border-slate-300 passport-border-bw">
              <th scope="col" className="p-1.5 text-start font-bold border-e border-slate-300">
                {L(lang, 'Date', 'Date', 'التاريخ')}
              </th>
              <th scope="col" className="p-1.5 text-start font-bold border-e border-slate-300">
                {L(lang, 'Événement / Mesure', 'Event / Measurement', 'الحدث / القياس')}
              </th>
              <th scope="col" className="p-1.5 text-end font-bold border-e border-slate-300 tabular-nums">
                {L(lang, 'Carré Magique (%)', 'Magic Square (%)', 'المربع السحري (%)')}
              </th>
              <th scope="col" className="p-1.5 text-end font-bold border-e border-slate-300 tabular-nums">
                {L(lang, 'Pratique (%)', 'Practical (%)', 'العملي (%)')}
              </th>
              <th scope="col" className="p-1.5 text-end font-bold tabular-nums">
                {L(lang, 'Complétude (%)', 'Completeness (%)', 'الاكتمال (%)')}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.date}-${r.source}`} className="border-b border-slate-200">
                <td className="p-1.5 font-mono tabular-nums border-e border-slate-200 whitespace-nowrap">
                  {formatDateDisplay(r.date)}
                </td>
                <td className="p-1.5 border-e border-slate-200 passport-wrap-text">
                  {lang === 'ar' ? r.libelleAr : lang === 'en' ? r.libelleEn : r.libelleFr}
                </td>
                <td className="p-1.5 text-end font-mono tabular-nums border-e border-slate-200">
                  {typeof r.scoreCarreMagiquePourcent === 'number'
                    ? `${r.scoreCarreMagiquePourcent}%`
                    : '—'}
                </td>
                <td className="p-1.5 text-end font-mono tabular-nums border-e border-slate-200">
                  {typeof r.scorePratiquePourcent === 'number'
                    ? `${r.scorePratiquePourcent}%`
                    : '—'}
                </td>
                <td className="p-1.5 text-end font-mono tabular-nums">
                  {typeof r.completudePourcent === 'number' ? `${r.completudePourcent}%` : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
