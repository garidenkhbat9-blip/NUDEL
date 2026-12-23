import runnerList from './runners.json';

/**
 * What the admin publishes from NUDEL World Studio (world/content.json): when runners unlock,
 * missions and events. Pure. Anything malformed is dropped, so a bad file never breaks the app.
 */
export type RunnerInfo = { id: string; name: string; looks: string[]; km: number[] };
/** In unlock order, with the kilometres used until something is published. */
export const RUNNERS: readonly RunnerInfo[] = runnerList;

export type Reward = { runner: string; look: number } | null;
export type MissionPoint = { lng: number; lat: number };
export type Mission = {
  id: string; name: string; description: string;
  kind: 'visit' | 'distance' | 'territory';
  /** Kilometres or new cells in one run. */
  target: number;
  points: MissionPoint[]; radius: number; ordered: boolean;
  reward: Reward;
};
export type GameEvent = {
  id: string; name: string; description: string;
  startsAt: number; endsAt: number;
  kmBonus: number; goalKm: number; reward: Reward;
  /** Missions open only while this event runs. */
  missionIds: string[];
};
export type Content = { rules: Record<string, number[]>; missions: Mission[]; events: GameEvent[] };

export const defaultContent = (): Content => ({
  rules: Object.fromEntries(RUNNERS.map(runner => [runner.id, [...runner.km]])), missions: [], events: [],
});

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => !!value && typeof value === 'object' && !Array.isArray(value);
const objects = (value: unknown): Json[] => Array.isArray(value) ? value.filter(isObject) : [];
const text = (value: unknown) => typeof value === 'string' ? value.trim().slice(0, 200) : '';
const positive = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
const readReward = (value: unknown): Reward => {
  if (!isObject(value)) return null;
  const runner = RUNNERS.find(item => item.id === value.runner);
  return runner && typeof value.look === 'number' && runner.looks[value.look] ? { runner: runner.id, look: value.look } : null;
};

/** Null when the answer is not a published content file at all. */
export function parseContent(json: unknown): Content | null {
  if (!isObject(json) || json.format !== 1) return null;
  const content = defaultContent();
  if (isObject(json.rules)) for (const runner of RUNNERS) {
    const km = json.rules[runner.id];
    if (Array.isArray(km)) content.rules[runner.id] = runner.km.map((own, look) => {
      const value: unknown = km[look];
      return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : own;
    });
  }
  content.missions = objects(json.missions).flatMap((item): Mission[] => {
    const id = text(item.id), name = text(item.name), kind = item.kind;
    if (!id || !name || (kind !== 'visit' && kind !== 'distance' && kind !== 'territory')) return [];
    const points = objects(item.points).filter(point => Number.isFinite(point.lng) && Number.isFinite(point.lat))
      .map(point => ({ lng: point.lng as number, lat: point.lat as number }));
    const target = positive(item.target);
    if (kind === 'visit' ? !points.length : !target) return [];
    return [{ id, name, description: text(item.description), kind, target, points, radius: positive(item.radius) || 40, ordered: item.ordered === true, reward: readReward(item.reward) }];
  });
  content.events = objects(json.events).flatMap((item): GameEvent[] => {
    const id = text(item.id), name = text(item.name), startsAt = positive(item.startsAt), endsAt = positive(item.endsAt);
    if (!id || !name || !(endsAt > startsAt)) return [];
    return [{
      id, name, description: text(item.description), startsAt, endsAt,
      kmBonus: Math.min(5, Math.max(1, positive(item.kmBonus))), goalKm: positive(item.goalKm), reward: readReward(item.reward),
      missionIds: Array.isArray(item.missionIds) ? item.missionIds.filter((mission): mission is string => typeof mission === 'string') : [],
    }];
  });
  return content;
}

export const runnerInfo = (id: string) => RUNNERS.find(runner => runner.id === id);
export const outfitOf = (look: number) => `look-${look + 1}`;
export const lookOf = (outfitId: string) => Number(outfitId.replace('look-', '')) - 1;
