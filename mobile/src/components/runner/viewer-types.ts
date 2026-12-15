import type { ViewerEvent } from '@/characters/contracts.mjs';
import type { LoadedRunner } from '@/characters/repository.mjs';

export interface ViewerSurfaceProps {
  html: string;
  sendRef: { current: ((raw: string) => void) | null };
  onMessage: (raw: string) => void;
  onFailure: () => void;
}
export interface RunnerViewerProps {
  runner: LoadedRunner | null;
  animation: string;
  active: boolean;
  reducedMotion: boolean;
  onApplied: (runner: LoadedRunner | null) => void;
  onSwipe: (direction: -1 | 1) => void;
  onMetrics?: (event: Extract<ViewerEvent, { type: 'stats' }>) => void;
}
