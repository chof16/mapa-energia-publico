import { useSyncExternalStore } from 'react';

export type MapLayoutMode = 'wide' | 'portrait' | 'landscape';

function subscribe(onChange: () => void) {
  window.addEventListener('resize', onChange);
  return () => window.removeEventListener('resize', onChange);
}

export function isCompactViewport(maxWidth = 700) {
  return window.innerWidth <= maxWidth || window.innerHeight <= 600;
}

function layoutMode(maxWidth: number): MapLayoutMode {
  if (!isCompactViewport(maxWidth)) return 'wide';
  return window.innerWidth > window.innerHeight ? 'landscape' : 'portrait';
}

export function useMapLayout(maxWidth = 700) {
  return useSyncExternalStore(subscribe, () => layoutMode(maxWidth), (): MapLayoutMode => 'wide');
}
