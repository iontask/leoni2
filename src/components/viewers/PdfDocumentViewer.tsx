import React, { useCallback, useEffect, useRef, useState } from 'react';
import type * as PdfJsTypes from 'pdfjs-dist';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Maximize2,
  RotateCw,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { Language } from '../../types';
import { DEMO_SUPPORT_WATERMARK_NOTICE, getDocumentNotice } from '../../types/documents';

// Chargement paresseux et local de pdfjs-dist et de son worker bundlé par Vite (aucun appel CDN externe)
let cachedPdfJsPromise: Promise<typeof PdfJsTypes> | null = null;
async function loadPdfJsLibrary(): Promise<typeof PdfJsTypes> {
  if (!cachedPdfJsPromise) {
    cachedPdfJsPromise = Promise.all([
      import('pdfjs-dist'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?url')
    ]).then(([pdfjsLib, workerMod]) => {
      if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
        pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;
      }
      return pdfjsLib;
    });
  }
  return cachedPdfJsPromise;
}

export type PdfSourceInput =
  | { type: 'url'; url: string }
  | { type: 'blob'; blob: Blob }
  | { type: 'bytes'; bytes: Uint8Array };

interface PdfDocumentViewerProps {
  source: PdfSourceInput;
  title?: string;
  lang: Language;
  showDemoWatermark?: boolean;
}

type PdfErrorKind = 'PASSWORD' | 'CORRUPTED' | 'UNREADABLE' | null;

const LABELS = {
  fr: {
    loading: 'Chargement du document PDF…',
    rendering: 'Rendu de la page…',
    prev: 'Page précédente',
    next: 'Page suivante',
    pageOf: 'sur',
    zoomOut: 'Zoom arrière',
    zoomIn: 'Zoom avant',
    fitWidth: 'Ajuster largeur',
    rotate: 'Pivoter 90°',
    errPassword:
      'Ce document PDF est protégé par mot de passe et ne peut pas être ouvert dans la visionneuse intégrée.',
    errCorrupted:
      'Le fichier PDF est invalide ou corrompu (en-tête %PDF- ou structure interne illisible).',
    errUnreadable:
      'Impossible de charger ou d’afficher ce document PDF. Vérifiez que le fichier est présent et non altéré.',
    keyboardHint: 'Raccourcis : ← / → changer de page, + / - zoom'
  },
  en: {
    loading: 'Loading PDF document…',
    rendering: 'Rendering page…',
    prev: 'Previous page',
    next: 'Next page',
    pageOf: 'of',
    zoomOut: 'Zoom out',
    zoomIn: 'Zoom in',
    fitWidth: 'Fit width',
    rotate: 'Rotate 90°',
    errPassword:
      'This PDF document is password-protected and cannot be opened in the built-in viewer.',
    errCorrupted:
      'The PDF file is invalid or corrupted (missing %PDF- header or unreadable structure).',
    errUnreadable:
      'Unable to load or render this PDF document. Verify that the file is present and intact.',
    keyboardHint: 'Shortcuts: ← / → change page, + / - zoom'
  },
  ar: {
    loading: 'جاري تحميل مستند PDF…',
    rendering: 'جاري عرض الصفحة…',
    prev: 'الصفحة السابقة',
    next: 'الصفحة التالية',
    pageOf: 'من',
    zoomOut: 'تصغير',
    zoomIn: 'تكبير',
    fitWidth: 'ملاءمة العرض',
    rotate: 'تدوير 90°',
    errPassword: 'مستند PDF هذا محمي بكلمة مرور ولا يمكن فتحه في العارض المدمج.',
    errCorrupted: 'ملف PDF غير صالح أو تالف (ترويسة %PDF- أو بنية داخلية غير مقروءة).',
    errUnreadable: 'تعذر تحميل أو عرض مستند PDF هذا. تحقق من وجود الملف وسلامته.',
    keyboardHint: 'اختصارات: ← / → لتغيير الصفحة، + / - للتكبير'
  }
} as const;

export const PdfDocumentViewer: React.FC<PdfDocumentViewerProps> = ({
  source,
  title,
  lang,
  showDemoWatermark = false
}) => {
  const t = LABELS[lang] || LABELS.fr;
  const isRtl = lang === 'ar';

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfDocRef = useRef<PdfJsTypes.PDFDocumentProxy | null>(null);
  const renderTaskRef = useRef<PdfJsTypes.RenderTask | null>(null);

  const [numPages, setNumPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageInput, setPageInput] = useState<string>('1');
  const [scale, setScale] = useState<number>(1.15);
  const [fitWidth, setFitWidth] = useState<boolean>(true);
  const [rotation, setRotation] = useState<number>(0);
  const [isLoadingDoc, setIsLoadingDoc] = useState<boolean>(true);
  const [isRenderingPage, setIsRenderingPage] = useState<boolean>(false);
  const [errorKind, setErrorKind] = useState<PdfErrorKind>(null);
  const [errorDetail, setErrorDetail] = useState<string>('');
  const [containerWidth, setContainerWidth] = useState<number>(760);

  // Suivi de la largeur disponible pour l'option "Ajuster largeur"
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateWidth = () => {
      const w = el.clientWidth;
      if (w > 120) setContainerWidth(w - 32);
    };
    updateWidth();
    if (typeof ResizeObserver !== 'undefined') {
      const obs = new ResizeObserver(updateWidth);
      obs.observe(el);
      return () => obs.disconnect();
    }
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  // Chargement du document PDF avec libération complète au démontage
  useEffect(() => {
    let cancelled = false;
    let loadingTask: PdfJsTypes.PDFDocumentLoadingTask | null = null;

    const cleanupDoc = () => {
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // Ignorer
        }
        renderTaskRef.current = null;
      }
      if (pdfDocRef.current) {
        const docToClose = pdfDocRef.current as unknown as {
          destroy?: () => Promise<void>;
          cleanup?: () => Promise<void>;
        };
        pdfDocRef.current = null;
        try {
          if (typeof docToClose.destroy === 'function') {
            void docToClose.destroy();
          } else if (typeof docToClose.cleanup === 'function') {
            void docToClose.cleanup();
          }
        } catch {
          // Ignorer
        }
      }
      if (loadingTask) {
        try {
          void loadingTask.destroy();
        } catch {
          // Ignorer
        }
        loadingTask = null;
      }
      if (canvasRef.current) {
        canvasRef.current.width = 0;
        canvasRef.current.height = 0;
      }
    };

    const loadPdf = async () => {
      cleanupDoc();
      setIsLoadingDoc(true);
      setErrorKind(null);
      setErrorDetail('');
      setNumPages(0);
      setCurrentPage(1);
      setPageInput('1');
      setRotation(0);

      try {
        let bytes: Uint8Array;
        if (source.type === 'bytes') {
          bytes = new Uint8Array(source.bytes);
        } else if (source.type === 'blob') {
          const buf = await source.blob.arrayBuffer();
          bytes = new Uint8Array(buf);
        } else {
          const response = await fetch(source.url);
          if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
          }
          const buf = await response.arrayBuffer();
          bytes = new Uint8Array(buf);
        }

        if (cancelled) return;

        // Vérification rapide signature %PDF-
        if (
          bytes.length < 5 ||
          bytes[0] !== 0x25 ||
          bytes[1] !== 0x50 ||
          bytes[2] !== 0x44 ||
          bytes[3] !== 0x46 ||
          bytes[4] !== 0x2d
        ) {
          setErrorKind('CORRUPTED');
          setErrorDetail('Signature %PDF- absente.');
          setIsLoadingDoc(false);
          return;
        }

        const pdfjsLib = await loadPdfJsLibrary();
        if (cancelled) return;

        loadingTask = pdfjsLib.getDocument({
          data: bytes,
          useSystemFonts: true
        });

        const pdf = await loadingTask.promise;
        if (cancelled) {
          try {
            await loadingTask.destroy();
          } catch {
            // Ignorer
          }
          return;
        }

        pdfDocRef.current = pdf;
        setNumPages(pdf.numPages);
        setCurrentPage(1);
        setPageInput('1');
        setIsLoadingDoc(false);
      } catch (err: unknown) {
        if (cancelled) return;
        const name =
          err && typeof err === 'object' && 'name' in err
            ? String((err as { name?: string }).name)
            : '';
        const msg = err instanceof Error ? err.message : String(err || '');

        if (name === 'PasswordException' || msg.toLowerCase().includes('password')) {
          setErrorKind('PASSWORD');
        } else if (
          name === 'InvalidPDFException' ||
          msg.toLowerCase().includes('invalid pdf') ||
          msg.toLowerCase().includes('corrupt')
        ) {
          setErrorKind('CORRUPTED');
        } else {
          setErrorKind('UNREADABLE');
        }
        setErrorDetail(msg);
        setIsLoadingDoc(false);
      }
    };

    void loadPdf();

    return () => {
      cancelled = true;
      cleanupDoc();
    };
  }, [source]);

  // Rendu réel de la page courante sur canvas
  useEffect(() => {
    const pdf = pdfDocRef.current;
    const canvas = canvasRef.current;
    if (!pdf || !canvas || isLoadingDoc || errorKind || currentPage < 1 || currentPage > numPages) {
      return;
    }

    let cancelled = false;

    const renderPage = async () => {
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // Ignorer
        }
        renderTaskRef.current = null;
      }

      setIsRenderingPage(true);
      try {
        const page = await pdf.getPage(currentPage);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1, rotation });
        const effectiveScale = fitWidth
          ? Math.max(0.5, Math.min(2.5, containerWidth / baseViewport.width))
          : scale;
        const viewport = page.getViewport({ scale: effectiveScale, rotation });
        const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          throw new Error('Contexte graphique 2D indisponible.');
        }

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, viewport.width, viewport.height);

        const task = page.render({
          canvasContext: ctx,
          canvas,
          viewport
        });
        renderTaskRef.current = task;
        await task.promise;
        if (!cancelled) {
          setIsRenderingPage(false);
        }
      } catch (err: unknown) {
        if (cancelled) return;
        const name =
          err && typeof err === 'object' && 'name' in err
            ? String((err as { name?: string }).name)
            : '';
        if (name === 'RenderingCancelledException') {
          return;
        }
        setErrorKind('UNREADABLE');
        setErrorDetail(err instanceof Error ? err.message : 'Erreur de rendu de page PDF.');
        setIsRenderingPage(false);
      }
    };

    void renderPage();

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // Ignorer
        }
        renderTaskRef.current = null;
      }
    };
  }, [currentPage, numPages, scale, fitWidth, rotation, containerWidth, isLoadingDoc, errorKind]);

  const goToPage = useCallback(
    (target: number) => {
      if (numPages < 1) return;
      const clamped = Math.max(1, Math.min(numPages, target));
      setCurrentPage(clamped);
      setPageInput(String(clamped));
    },
    [numPages]
  );

  const handlePageInputSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(pageInput, 10);
    if (!Number.isNaN(parsed)) {
      goToPage(parsed);
    } else {
      setPageInput(String(currentPage));
    }
  };

  const handleZoomOut = useCallback(() => {
    setFitWidth(false);
    setScale((prev) => Math.max(0.5, Number((prev - 0.2).toFixed(2))));
  }, []);

  const handleZoomIn = useCallback(() => {
    setFitWidth(false);
    setScale((prev) => Math.min(2.6, Number((prev + 0.2).toFixed(2))));
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goToPage(currentPage - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      goToPage(currentPage + 1);
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      handleZoomIn();
    } else if (e.key === '-') {
      e.preventDefault();
      handleZoomOut();
    }
  };

  return (
    <div
      className="flex flex-col h-full bg-slate-100 rounded-xl border border-slate-200 overflow-hidden"
      role="region"
      aria-label={title || 'PDF Viewer'}
      tabIndex={0}
      onKeyDown={handleKeyDown}
    >
      {/* Barre d'outils (respecte RTL en arabe) */}
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-white border-b border-slate-200 text-xs"
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => goToPage(currentPage - 1)}
            disabled={isLoadingDoc || !!errorKind || currentPage <= 1}
            aria-label={t.prev}
            className="p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <form onSubmit={handlePageInputSubmit} className="flex items-center gap-1">
            <input
              type="text"
              inputMode="numeric"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              onBlur={() => {
                const parsed = parseInt(pageInput, 10);
                if (!Number.isNaN(parsed)) goToPage(parsed);
                else setPageInput(String(currentPage));
              }}
              aria-label="Page"
              disabled={isLoadingDoc || !!errorKind || numPages < 1}
              className="w-11 px-1.5 py-1 text-center font-mono font-semibold border border-slate-300 rounded-md bg-white text-slate-900"
            />
            <span className="text-slate-500 font-medium">
              {t.pageOf} {numPages || '–'}
            </span>
          </form>

          <button
            type="button"
            onClick={() => goToPage(currentPage + 1)}
            disabled={isLoadingDoc || !!errorKind || currentPage >= numPages}
            aria-label={t.next}
            className="p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleZoomOut}
            disabled={isLoadingDoc || !!errorKind}
            aria-label={t.zoomOut}
            className="p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="px-2 font-mono text-slate-700 min-w-[52px] text-center">
            {fitWidth ? 'Auto' : `${Math.round(scale * 100)}%`}
          </span>
          <button
            type="button"
            onClick={handleZoomIn}
            disabled={isLoadingDoc || !!errorKind}
            aria-label={t.zoomIn}
            className="p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setFitWidth((v) => !v)}
            disabled={isLoadingDoc || !!errorKind}
            className={`px-2 py-1 rounded-lg border font-semibold cursor-pointer inline-flex items-center gap-1 ${
              fitWidth
                ? 'bg-[#003366] text-white border-[#003366]'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>{t.fitWidth}</span>
          </button>
          <button
            type="button"
            onClick={() => setRotation((r) => (r + 90) % 360)}
            disabled={isLoadingDoc || !!errorKind}
            aria-label={t.rotate}
            title={t.rotate}
            className="p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
          >
            <RotateCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Zone de rendu graphique PDF — toujours strictement LTR même en interface arabe */}
      <div
        ref={containerRef}
        dir="ltr"
        className="flex-1 overflow-auto p-4 flex flex-col items-center justify-start min-h-[380px] max-h-[68vh] relative"
      >
        {showDemoWatermark && !errorKind && (
          <div className="mb-3 px-3 py-1 rounded-md bg-amber-50 border border-amber-300 text-amber-900 text-[11px] font-semibold">
            {getDocumentNotice(DEMO_SUPPORT_WATERMARK_NOTICE, lang)}
          </div>
        )}

        {isLoadingDoc && (
          <div
            className="flex flex-col items-center justify-center py-16 text-slate-600 gap-2"
            aria-live="polite"
          >
            <Loader2 className="w-7 h-7 animate-spin text-[#003366]" />
            <p className="text-sm font-medium">{t.loading}</p>
          </div>
        )}

        {errorKind && (
          <div
            role="alert"
            dir={isRtl ? 'rtl' : 'ltr'}
            className="max-w-lg my-8 p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 space-y-2"
          >
            <div className="flex items-center gap-2 font-bold text-sm">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
              <span>
                {errorKind === 'PASSWORD'
                  ? t.errPassword
                  : errorKind === 'CORRUPTED'
                  ? t.errCorrupted
                  : t.errUnreadable}
              </span>
            </div>
            {errorDetail && (
              <p className="text-xs text-red-700 font-mono break-all">{errorDetail}</p>
            )}
          </div>
        )}

        {!isLoadingDoc && !errorKind && (
          <div className="relative bg-white shadow-md border border-slate-300 rounded">
            {isRenderingPage && (
              <div className="absolute inset-0 bg-white/70 flex items-center justify-center z-10">
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{t.rendering}</span>
                </div>
              </div>
            )}
            <canvas
              ref={canvasRef}
              className="block max-w-full"
              aria-label={`Page ${currentPage} / ${numPages}`}
            />
          </div>
        )}
      </div>

      {/* Pied d'aide clavier */}
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        className="px-3 py-1.5 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500 flex items-center justify-between"
      >
        <span>{t.keyboardHint}</span>
        {numPages > 0 && (
          <span aria-live="polite" className="font-mono">
            {currentPage} / {numPages}
          </span>
        )}
      </div>
    </div>
  );
};
