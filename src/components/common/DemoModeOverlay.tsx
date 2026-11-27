/**
 * LEONI QualiTrack - Interactive Screen-Share Demo Mode Overlay
 * Two-tier arrow navigation:
 *  - Main Arrows (← / →): Navigate between application modules
 *  - Feature Sub-Navigation Bar with Arrows (directly below main arrows): Step through each feature inside the active module
 *  - Live Interactive Spotlight Frame: Automatically activates tabs/modals & frames the live UI element so the presenter can interact directly inside the frame.
 */

import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  X,
  Presentation,
  Sparkles,
  CheckCircle2,
  Minimize2,
  Maximize2,
  Layers,
  MousePointerClick,
  Play,
  EyeOff,
  PanelLeft,
  PanelRight
} from 'lucide-react';
import { DEMO_TOUR_STEPS, DemoTourStep } from '../../data/demoTourSteps';
import { AppModule } from '../layout/Sidebar';
import { dispatchDemoFeature } from '../../utils/demoBridge';

interface DemoModeOverlayProps {
  isOpen: boolean;
  currentStepIndex: number;
  onChangeStep: (index: number) => void;
  onSelectModule: (module: AppModule) => void;
  onClose: () => void;
}

interface HighlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
  isModal: boolean;
  isNavbar: boolean;
}

export const DemoModeOverlay: React.FC<DemoModeOverlayProps> = ({
  isOpen,
  currentStepIndex,
  onChangeStep,
  onSelectModule,
  onClose
}) => {
  const [isMinimized, setIsMinimized] = useState(false);
  const [dockSide, setDockSide] = useState<'right' | 'left'>('right');
  const [subFeatureIndex, setSubFeatureIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<HighlightRect | null>(null);
  const [isModalVisibleInDom, setIsModalVisibleInDom] = useState(false);

  const lastScrolledFeatureRef = useRef<string | null>(null);

  const totalSteps = DEMO_TOUR_STEPS.length;
  const step: DemoTourStep = DEMO_TOUR_STEPS[currentStepIndex] || DEMO_TOUR_STEPS[0];
  const totalSubFeatures = step.subFeatures.length;
  const activeSubFeature = step.subFeatures[subFeatureIndex] || step.subFeatures[0];

  // Reset sub-feature index whenever main module step changes
  useEffect(() => {
    setSubFeatureIndex(0);
  }, [currentStepIndex]);

  const goPrevModule = useCallback(() => {
    const nextIdx = currentStepIndex > 0 ? currentStepIndex - 1 : totalSteps - 1;
    onChangeStep(nextIdx);
  }, [currentStepIndex, totalSteps, onChangeStep]);

  const goNextModule = useCallback(() => {
    const nextIdx = currentStepIndex < totalSteps - 1 ? currentStepIndex + 1 : 0;
    onChangeStep(nextIdx);
  }, [currentStepIndex, totalSteps, onChangeStep]);

  const goPrevFeature = useCallback(() => {
    setSubFeatureIndex((prev) => (prev > 0 ? prev - 1 : totalSubFeatures - 1));
  }, [totalSubFeatures]);

  const goNextFeature = useCallback(() => {
    setSubFeatureIndex((prev) => (prev < totalSubFeatures - 1 ? prev + 1 : 0));
  }, [totalSubFeatures]);

  // Sync active module whenever step changes
  useEffect(() => {
    if (!isOpen) return;
    onSelectModule(step.module);
  }, [isOpen, step.module, onSelectModule]);

  // Dispatch interactive demo feature event whenever Demo Mode, step, or sub-feature changes
  useEffect(() => {
    if (!isOpen) {
      dispatchDemoFeature({
        isDemoMode: false,
        stepId: null,
        featureId: null,
        action: 'CLOSE_PREVIEW'
      });
      return;
    }

    dispatchDemoFeature({
      isDemoMode: true,
      stepId: step.id,
      featureId: activeSubFeature?.id || null
    });
  }, [isOpen, step.id, activeSubFeature?.id]);

  // Ensure clean cleanup on unmount
  useEffect(() => {
    return () => {
      dispatchDemoFeature({
        isDemoMode: false,
        stepId: null,
        featureId: null,
        action: 'CLOSE_PREVIEW'
      });
    };
  }, []);

  // Trigger interactive live preview / action directly from the frame or spotlight card
  const handleTriggerFeatureAction = useCallback(() => {
    if (!activeSubFeature) return;

    if (activeSubFeature.hasModalPreview) {
      dispatchDemoFeature({
        isDemoMode: true,
        stepId: step.id,
        featureId: activeSubFeature.id,
        action: isModalVisibleInDom ? 'CLOSE_PREVIEW' : 'OPEN_PREVIEW'
      });
    } else if (activeSubFeature.actionLabel) {
      dispatchDemoFeature({
        isDemoMode: true,
        stepId: step.id,
        featureId: activeSubFeature.id,
        action: 'RUN_ACTION'
      });
    }
  }, [activeSubFeature, step.id, isModalVisibleInDom]);

  // Keyboard navigation: Left/Right = modules, Up/Down = module features, Esc = exit
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNextModule();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrevModule();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        goNextFeature();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        goPrevFeature();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, goNextModule, goPrevModule, goNextFeature, goPrevFeature, onClose]);

  // Measure active sub-feature target rect dynamically (with MutationObserver + smooth scroll)
  useEffect(() => {
    if (!isOpen || !activeSubFeature) return;

    const primarySelector = activeSubFeature.targetSelector || step.targetSelector;
    const fallbackSelector = activeSubFeature.fallbackSelector || step.targetSelector;

    const findElement = (): { el: HTMLElement | null; selectorUsed: string } => {
      const primary = document.querySelector(primarySelector) as HTMLElement | null;
      if (primary) {
        const r = primary.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          return { el: primary, selectorUsed: primarySelector };
        }
      }
      if (fallbackSelector && fallbackSelector !== primarySelector) {
        const fb = document.querySelector(fallbackSelector) as HTMLElement | null;
        if (fb) {
          const r = fb.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) {
            return { el: fb, selectorUsed: fallbackSelector };
          }
        }
      }
      const stepEl = document.querySelector(step.targetSelector) as HTMLElement | null;
      return { el: stepEl, selectorUsed: step.targetSelector };
    };

    const measure = (allowAutoScroll = false) => {
      const { el, selectorUsed } = findElement();
      const isModal = selectorUsed.includes('modal-');
      const isNavbar = selectorUsed.includes('navbar-');
      setIsModalVisibleInDom(isModal);

      if (!el) {
        setTargetRect(null);
        return;
      }

      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) {
        setTargetRect(null);
        return;
      }

      const vh = window.innerHeight;
      if (
        allowAutoScroll &&
        !isModal &&
        !isNavbar &&
        lastScrolledFeatureRef.current !== activeSubFeature.id
      ) {
        if (rect.top < 80 || rect.top > vh - 200) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        lastScrolledFeatureRef.current = activeSubFeature.id;
      }

      setTargetRect({
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
        isModal,
        isNavbar
      });
    };

    measure(true);
    const t1 = window.setTimeout(() => measure(true), 80);
    const t2 = window.setTimeout(() => measure(false), 240);
    const t3 = window.setTimeout(() => measure(false), 500);

    const onViewportChange = () => measure(false);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);

    const observer = new MutationObserver(() => {
      measure(false);
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: false
    });

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
      observer.disconnect();
    };
  }, [isOpen, activeSubFeature, step.targetSelector, currentStepIndex]);

  if (!isOpen) return null;

  const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const viewportH = typeof window !== 'undefined' ? window.innerHeight : 800;
  const pointerLabel = activeSubFeature?.arrowTag || step.arrowLabel;

  // Clamp spotlight frame cleanly into visible viewport so tall sections remain crisp & fully interactive
  let frameTop = 0;
  let frameLeft = 0;
  let frameWidth = 0;
  let frameHeight = 0;

  if (targetRect) {
    const minTop = targetRect.isNavbar || targetRect.isModal ? 6 : 78;
    const maxBottom = viewportH - 12;

    const rawTop = targetRect.top - 5;
    const rawBottom = targetRect.top + targetRect.height + 5;
    const clampedTop = Math.max(minTop, Math.min(rawTop, maxBottom - 48));
    const clampedBottom = Math.min(maxBottom, Math.max(rawBottom, clampedTop + 44));

    const rawLeft = targetRect.left - 5;
    const clampedLeft = Math.max(6, Math.min(rawLeft, viewportW - 60));
    const clampedRight = Math.min(viewportW - 6, targetRect.left + targetRect.width + 5);

    frameTop = clampedTop;
    frameLeft = clampedLeft;
    frameWidth = Math.max(48, clampedRight - clampedLeft);
    frameHeight = Math.max(44, clampedBottom - clampedTop);
  }

  // Position interactive frame label toolbar above or below the highlighted frame without going offscreen
  const toolbarAbove = targetRect && !targetRect.isNavbar && frameTop >= 112;
  const toolbarTop = targetRect
    ? toolbarAbove
      ? frameTop - 36
      : targetRect.isNavbar
      ? frameTop + frameHeight + 10
      : Math.min(viewportH - 52, frameTop + 10)
    : 84;
  const toolbarLeft = targetRect
    ? Math.max(12, Math.min(frameLeft, viewportW - 440))
    : 16;

  return (
    <>
      {/* 1. LIVE INTERACTIVE SPOTLIGHT FRAME (Non-blocking interior so user clicks directly inside the live app!) */}
      {targetRect && (
        <div className="fixed inset-0 z-[65] pointer-events-none overflow-hidden print:hidden">
          {/* Glowing Interactive Frame Border with Corner Brackets */}
          <div
            className={`fixed rounded-2xl border-[2.5px] transition-all duration-300 ease-out ${
              targetRect.isModal
                ? 'border-indigo-500 shadow-[0_0_0_4px_rgba(99,102,241,0.28),0_0_32px_rgba(59,130,246,0.28)]'
                : 'border-blue-500 shadow-[0_0_0_4px_rgba(59,130,246,0.22),0_0_24px_rgba(37,99,235,0.20)]'
            }`}
            style={{
              top: frameTop,
              left: frameLeft,
              width: frameWidth,
              height: frameHeight
            }}
          >
            {/* Precision corner accents */}
            <span className="absolute -top-1 -left-1 w-3.5 h-3.5 border-t-[3px] border-l-[3px] border-amber-400 rounded-tl-md" />
            <span className="absolute -top-1 -right-1 w-3.5 h-3.5 border-t-[3px] border-r-[3px] border-amber-400 rounded-tr-md" />
            <span className="absolute -bottom-1 -left-1 w-3.5 h-3.5 border-b-[3px] border-l-[3px] border-amber-400 rounded-bl-md" />
            <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 border-b-[3px] border-r-[3px] border-amber-400 rounded-br-md" />
          </div>

          {/* Interactive Floating Frame Header Pill (Clickable controls attached directly to the live frame!) */}
          <div
            className="fixed pointer-events-auto flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-950/95 text-white text-xs font-bold shadow-xl border border-blue-400/70 transition-all duration-300 ease-out max-w-[calc(100vw-24px)]"
            style={{
              top: toolbarTop,
              left: toolbarLeft
            }}
          >
            <span className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[10px] font-extrabold uppercase tracking-wider shrink-0">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              LIVE
            </span>

            <span className="truncate max-w-[200px] sm:max-w-[280px] text-white">
              {pointerLabel}
            </span>

            {/* Inline Quick Feature Step Arrows right on the interactive frame */}
            <div className="flex items-center gap-0.5 ml-1 pl-1.5 border-l border-slate-700 shrink-0">
              <button
                type="button"
                onClick={goPrevFeature}
                title="Previous feature (Up Arrow)"
                className="w-6 h-6 rounded-md bg-slate-800 hover:bg-indigo-600 text-slate-200 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="text-[10px] font-mono text-slate-300 px-1">
                {subFeatureIndex + 1}/{totalSubFeatures}
              </span>
              <button
                type="button"
                onClick={goNextFeature}
                title="Next feature (Down Arrow)"
                className="w-6 h-6 rounded-md bg-slate-800 hover:bg-indigo-600 text-slate-200 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Direct Live Modal Toggle / Interactive Action Trigger right on the frame */}
            {activeSubFeature?.actionLabel && (
              <button
                type="button"
                onClick={handleTriggerFeatureAction}
                className={`ml-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold flex items-center gap-1 cursor-pointer transition-colors shrink-0 ${
                  activeSubFeature.hasModalPreview && isModalVisibleInDom
                    ? 'bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-600'
                    : 'bg-blue-600 hover:bg-blue-500 text-white shadow-xs'
                }`}
              >
                {activeSubFeature.hasModalPreview && isModalVisibleInDom ? (
                  <>
                    <EyeOff className="w-3 h-3" />
                    <span>Hide Preview</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3 fill-current" />
                    <span>{activeSubFeature.actionLabel}</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      )}

      {/* 2. FLOATING SCREEN-EDGE NAVIGATION ARROWS (Main Module Arrows + Sub-Feature Arrows underneath) */}
      <div className="fixed left-3 sm:left-5 top-1/2 -translate-y-1/2 z-[70] flex flex-col items-center gap-2 print:hidden">
        <button
          type="button"
          onClick={goPrevModule}
          title="Previous module (Left Arrow)"
          aria-label="Previous module"
          className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-slate-900/90 hover:bg-blue-700 text-white shadow-xl border-2 border-white/25 hover:border-blue-300 flex items-center justify-center transition-all duration-200 cursor-pointer hover:scale-105 active:scale-95"
        >
          <ChevronLeft className="w-7 h-7" />
        </button>
        <button
          type="button"
          onClick={goPrevFeature}
          title="Previous module feature (Up Arrow)"
          aria-label="Previous module feature"
          className="w-9 h-9 rounded-full bg-slate-900/85 hover:bg-indigo-600 text-blue-200 hover:text-white shadow-lg border border-blue-400/40 flex items-center justify-center transition-all duration-200 cursor-pointer hover:scale-105 active:scale-95"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>

      <div className="fixed right-3 sm:right-5 top-1/2 -translate-y-1/2 z-[70] flex flex-col items-center gap-2 print:hidden">
        <button
          type="button"
          onClick={goNextModule}
          title="Next module (Right Arrow)"
          aria-label="Next module"
          className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-blue-700 hover:bg-blue-600 text-white shadow-xl border-2 border-blue-300 flex items-center justify-center transition-all duration-200 cursor-pointer hover:scale-105 active:scale-95"
        >
          <ChevronRight className="w-7 h-7" />
        </button>
        <button
          type="button"
          onClick={goNextFeature}
          title="Next module feature (Down Arrow)"
          aria-label="Next module feature"
          className="w-9 h-9 rounded-full bg-indigo-600/95 hover:bg-indigo-500 text-white shadow-lg border border-indigo-300/60 flex items-center justify-center transition-all duration-200 cursor-pointer hover:scale-105 active:scale-95"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* 3. CLEAN FEATURE SPOTLIGHT CARD WITH TWO-LEVEL ARROW NAVIGATION (Dockable Left/Right) */}
      <div
        className={`fixed bottom-4 z-[70] print:hidden transition-all duration-200 ${
          dockSide === 'right'
            ? 'right-4 left-4 sm:left-auto sm:w-[480px] lg:w-[520px]'
            : 'left-4 right-4 sm:right-auto sm:w-[480px] lg:w-[520px]'
        }`}
      >
        <div className="bg-slate-950/94 backdrop-blur-md text-white rounded-2xl shadow-2xl border border-slate-700/80 overflow-hidden transition-all duration-200">
          {/* Card Header */}
          <div className="px-4 py-3 bg-gradient-to-r from-blue-900 via-blue-800 to-slate-900 border-b border-slate-700/80 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-blue-600/40 border border-blue-400/40 flex items-center justify-center shrink-0">
                <Presentation className="w-4 h-4 text-blue-200" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-600 text-white font-mono">
                    {String(currentStepIndex + 1).padStart(2, '0')} / {String(totalSteps).padStart(2, '0')}
                  </span>
                  <span className="text-[11px] font-bold text-blue-200 uppercase tracking-wide truncate">
                    {step.badge}
                  </span>
                </div>
                <h3 className="text-sm font-extrabold text-white truncate mt-0.5">
                  {step.title}
                </h3>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setDockSide((s) => (s === 'right' ? 'left' : 'right'))}
                className="hidden sm:flex p-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer transition-colors"
                title={dockSide === 'right' ? 'Move panel to bottom-left' : 'Move panel to bottom-right'}
              >
                {dockSide === 'right' ? <PanelLeft className="w-4 h-4" /> : <PanelRight className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => setIsMinimized((v) => !v)}
                className="p-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer transition-colors"
                title={isMinimized ? 'Expand card' : 'Minimize card'}
              >
                {isMinimized ? <Maximize2 className="w-4 h-4" /> : <Minimize2 className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg bg-slate-800/90 hover:bg-rose-600 text-slate-300 hover:text-white cursor-pointer transition-colors"
                title="Exit Demo Mode (Esc)"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Card Body: Focused Active Feature + Interactive Action + Scannable Module Feature List */}
          {!isMinimized && (
            <div className="p-4 space-y-3">
              {/* Spotlight Box for Currently Selected Module Feature */}
              {activeSubFeature && (
                <div className="p-3 rounded-xl bg-blue-950/70 border border-blue-500/50 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-[13px] font-extrabold text-white flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                      <span>{activeSubFeature.label}</span>
                    </span>
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-blue-600/40 text-blue-200 shrink-0">
                      {subFeatureIndex + 1} / {totalSubFeatures}
                    </span>
                  </div>

                  <p className="text-xs text-slate-200 leading-relaxed">
                    {activeSubFeature.detail}
                  </p>

                  {/* Interactive Cue + 1-Click Live Preview / Action Trigger */}
                  <div className="pt-1.5 border-t border-blue-800/60 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-amber-300 flex items-center gap-1.5">
                      <MousePointerClick className="w-3.5 h-3.5 shrink-0" />
                      <span>{activeSubFeature.interactiveHint}</span>
                    </span>

                    {activeSubFeature.actionLabel && (
                      <button
                        type="button"
                        onClick={handleTriggerFeatureAction}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold flex items-center gap-1 cursor-pointer transition-colors shrink-0 ${
                          activeSubFeature.hasModalPreview && isModalVisibleInDom
                            ? 'bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-600'
                            : 'bg-blue-600 hover:bg-blue-500 text-white'
                        }`}
                      >
                        {activeSubFeature.hasModalPreview && isModalVisibleInDom ? (
                          <>
                            <EyeOff className="w-3 h-3" />
                            <span>Hide Preview</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3 h-3 fill-current" />
                            <span>{activeSubFeature.actionLabel}</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Compact Clickable Feature Overview List */}
              <ul className="space-y-1">
                {step.subFeatures.map((feat, idx) => {
                  const isActiveFeat = idx === subFeatureIndex;
                  return (
                    <li key={feat.id}>
                      <button
                        type="button"
                        onClick={() => setSubFeatureIndex(idx)}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          isActiveFeat
                            ? 'bg-slate-800 text-white font-bold border border-blue-500/40'
                            : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/80'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <CheckCircle2
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isActiveFeat ? 'text-blue-400' : 'text-slate-600'
                            }`}
                          />
                          <span className="truncate">{feat.label}</span>
                        </span>
                        {feat.hasModalPreview && (
                          <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-400/30 shrink-0">
                            Live Modal
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>

              {/* Key Business Impact */}
              <div className="px-3 py-2 rounded-xl bg-emerald-950/60 border border-emerald-700/60 text-emerald-200 text-xs font-semibold flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{step.keyImpact}</span>
              </div>
            </div>
          )}

          {/* ROW 1: MAIN MODULE NAVIGATION BAR WITH ARROWS */}
          <div className="px-4 py-2.5 bg-slate-900 border-t border-slate-800 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={goPrevModule}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Prev Module</span>
            </button>

            <div className="flex items-center gap-1.5 overflow-x-auto py-1">
              {DEMO_TOUR_STEPS.map((s, idx) => {
                const active = idx === currentStepIndex;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onChangeStep(idx)}
                    title={`${idx + 1}. ${s.badge} — ${s.title}`}
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      active
                        ? 'w-6 bg-blue-500'
                        : 'w-2 bg-slate-600 hover:bg-slate-400'
                    }`}
                  />
                );
              })}
            </div>

            <button
              type="button"
              onClick={goNextModule}
              className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors shadow-xs shrink-0"
            >
              <span>{currentStepIndex === totalSteps - 1 ? 'Restart' : 'Next Module'}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* ROW 2: SUB-FEATURE NAVIGATION BAR WITH ARROWS (Directly under main arrows) */}
          <div className="px-4 py-2 bg-slate-950 border-t border-slate-800/90 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={goPrevFeature}
              className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-indigo-600/80 text-indigo-200 hover:text-white border border-slate-700/80 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors shrink-0"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Prev Feature</span>
            </button>

            <div className="flex items-center gap-1.5 min-w-0 overflow-x-auto">
              <span className="text-[10px] font-mono text-slate-400 uppercase tracking-wider shrink-0">
                Feature {subFeatureIndex + 1}/{totalSubFeatures}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                {step.subFeatures.map((f, idx) => {
                  const active = idx === subFeatureIndex;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setSubFeatureIndex(idx)}
                      title={f.label}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        active
                          ? 'w-5 bg-indigo-400'
                          : 'w-1.5 bg-slate-700 hover:bg-slate-500'
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={goNextFeature}
              className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors shrink-0"
            >
              <span>Next Feature</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </>
  );
};
