/** Explicit future integration seams. Null means unavailable, never a synthetic measurement. */
export type RunMode = 'solo' | 'explore' | 'crew' | 'walk';
export type RunPhase = 'ready' | 'active' | 'summary';
export interface RunMetrics {
  distanceKm: number | null;
  elapsedSeconds: number | null;
  paceSecondsPerKm: number | null;
}
export interface RunSummary extends RunMetrics {
  id: string;
  capturedHexagons: number | null;
  experiencePoints: number | null;
  route: readonly { latitude: number; longitude: number }[];
}
export type SocialSection = 'activity' | 'friends' | 'crews' | 'chat' | 'challenges' | 'events' | 'territory';
export type RunnerCategory = 'outfit' | 'hair' | 'face' | 'accessories';

export type RunnerMotion = 'idle' | 'walk' | 'run' | 'celebrate';
export type RouteVisibility = 'private' | 'approved-friends' | 'crew';
/** Route sharing requires an explicit audience; there is no public default. */
export interface RouteSharingPolicy {
  visibility: RouteVisibility;
  hideStartAndEnd: true;
  shareLiveLocation: false;
}
export const PRIVATE_ROUTE_POLICY: Readonly<RouteSharingPolicy> = {
  visibility: 'private', hideStartAndEnd: true, shareLiveLocation: false,
};
/** Real integrations must supply persisted identities and verified events. */
export interface RunnerIdentity { presetId: string; displayName: string }
export type VerifiedGameMoment =
  | { kind: 'territory'; runId: string; capturedHexagons: number }
  | { kind: 'achievement'; achievementId: string; earnedAt: string }
  | { kind: 'cosmetic'; itemId: string; unlockedAt: string };
