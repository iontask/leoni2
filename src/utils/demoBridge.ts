/**
 * LEONI QualiTrack - Interactive Demo Mode Event Bridge
 * Synchronizes Demo Mode feature stepping with live application modules, tabs, modals, and interactive previews.
 */

import { useEffect, useRef } from 'react';

export interface DemoFeatureEvent {
  isDemoMode: boolean;
  stepId: string | null;
  featureId: string | null;
  /** Optional explicit toggle/trigger action requested by the presenter (e.g., open/close modal preview or run benchmark) */
  action?: 'OPEN_PREVIEW' | 'CLOSE_PREVIEW' | 'RUN_ACTION';
  seq: number;
}

const DEMO_EVENT_NAME = 'leoni-demo-feature-change';

let lastEvent: DemoFeatureEvent = {
  isDemoMode: false,
  stepId: null,
  featureId: null,
  seq: 0
};

let seqCounter = 0;

export function dispatchDemoFeature(
  payload: Omit<DemoFeatureEvent, 'seq'>
): DemoFeatureEvent {
  seqCounter += 1;
  lastEvent = {
    ...payload,
    seq: seqCounter
  };
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<DemoFeatureEvent>(DEMO_EVENT_NAME, { detail: lastEvent }));
  }
  return lastEvent;
}

export function getLastDemoFeatureEvent(): DemoFeatureEvent {
  return lastEvent;
}

/**
 * Subscribe a module or component to Demo Mode feature transitions.
 * Also replays the current active demo feature immediately on mount so newly mounted tabs/modules synchronize seamlessly.
 */
export function useDemoFeatureListener(
  handler: (event: DemoFeatureEvent) => void
): void {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    if (lastEvent.isDemoMode && lastEvent.featureId) {
      handlerRef.current(lastEvent);
    }

    const listener = (e: Event) => {
      const custom = e as CustomEvent<DemoFeatureEvent>;
      if (custom.detail) {
        handlerRef.current(custom.detail);
      }
    };

    window.addEventListener(DEMO_EVENT_NAME, listener);
    return () => {
      window.removeEventListener(DEMO_EVENT_NAME, listener);
    };
  }, []);
}
