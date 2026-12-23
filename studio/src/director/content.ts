import runnerList from "./runners.json";

/**
 * What the admin decides besides the 3D world: when runners unlock, missions, events and the map's
 * default look. Published as one file (map/public/world/content.json) for the NUDEL app and map.
 * Everything here is pure: no DOM, no storage.
 */
export const CONTENT_FORMAT = 1;

/** The app's runners in unlock order, with the kilometres they start from. Made from the app's roster. */
export interface Runner { id: string; name: string; looks: string[]; km: number[] }
export const RUNNERS: readonly Runner[] = runnerList;

/** Total kilometres that unlock each look of a runner. */
export type Rules = Record<string, number[]>;
/** A look given early, whatever its kilometres; null for no reward. */
export type Reward = { runner: string; look: number } | null;

export type MissionKind = "visit" | "distance" | "territory";
export interface MissionPoint { lng: number; lat: number }
export interface Mission {
  id: string;
  name: string;
  description: string;
  kind: MissionKind;
  /** Kilometres (distance) or new cells (territory) in one run. Unused by "visit". */
  target: number;
  points: MissionPoint[];
  /** How close, in metres, a run has to come to a point. */
  radius: number;
  /** Points count only in their order. */
  ordered: boolean;
  reward: Reward;
  enabled: boolean;
}

export interface GameEvent {
  id: string;
  name: string;
  description: string;
  /** Epoch milliseconds. */
  startsAt: number;
  endsAt: number;
  /** Kilometres run during the event count this many times towards unlocking runners. */
  kmBonus: number;
  /** Kilometres to run during the event for its reward; 0 for none. */
  goalKm: number;
  reward: Reward;
  /** Missions that are open only while the event runs. */
  missionIds: string[];
  enabled: boolean;
}

export interface Environment {
  /** What a runner who never chose sees on the map. */
  time: "auto" | "day" | "night";
  mountains: boolean;
}

export interface Content { rules: Rules; missions: Mission[]; events: GameEvent[]; environment: Environment }
export interface PublishedContent extends Content { format: typeof CONTENT_FORMAT; publishedAt: string }

export const LIMITS = { km: 5000, radius: [10, 200] as const, points: 20, name: 40, description: 160, cells: 5000 };
export const KM_BONUSES = [1, 1.5, 2, 3];
export const HOUR = 3_600_000, DAY = 24 * HOUR;

export const defaultRules = (): Rules => Object.fromEntries(RUNNERS.map((r) => [r.id, [...r.km]]));
export const emptyContent = (): Content => ({ rules: defaultRules(), missions: [], events: [], environment: { time: "auto", mountains: true } });
export const newId = () => crypto.randomUUID().slice(0, 8);

export function newMission(kind: MissionKind = "visit"): Mission {
  return { id: newId(), name: "", description: "", kind, target: kind === "territory" ? 30 : 5, points: [], radius: 40, ordered: false, reward: null, enabled: true };
}
export function newEvent(now: number): GameEvent {
  // Starts at the next full hour and lasts a week.
  const startsAt = Math.ceil(now / HOUR) * HOUR;
  return { id: newId(), name: "", description: "", startsAt, endsAt: startsAt + 7 * DAY, kmBonus: 1, goalKm: 0, reward: null, missionIds: [], enabled: true };
}

// ---- reading anything that was stored or typed ----

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const number = (v: unknown, fallback: number, min: number, max: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(isObject) : []);
const id = (v: unknown) => (typeof v === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(v) ? v : newId());
/** Half a kilometre is the finest step the admin can set. */
export const roundKm = (km: number) => Math.round(Math.min(LIMITS.km, Math.max(0, km)) * 2) / 2;

export function readReward(v: unknown): Reward {
  if (!isObject(v)) return null;
  const runner = RUNNERS.find((r) => r.id === v.runner);
  return runner && typeof v.look === "number" && runner.looks[v.look] ? { runner: runner.id, look: v.look } : null;
}

export function readContent(json: unknown): Content {
  const base = emptyContent();
  if (!isObject(json)) return base;
  const rules = isObject(json.rules) ? json.rules : {};
  for (const runner of RUNNERS) {
    const stored = rules[runner.id];
    if (Array.isArray(stored)) base.rules[runner.id] = runner.km.map((km, look) => roundKm(number(stored[look], km, 0, LIMITS.km)));
  }
  base.missions = list(json.missions).map((m) => ({
    id: id(m.id), name: text(m.name, LIMITS.name), description: text(m.description, LIMITS.description),
    kind: m.kind === "distance" || m.kind === "territory" ? m.kind : "visit",
    target: number(m.target, 5, 0, LIMITS.cells),
    points: list(m.points).slice(0, LIMITS.points)
      .filter((p) => typeof p.lng === "number" && typeof p.lat === "number" && Math.abs(p.lng) <= 180 && Math.abs(p.lat) <= 85)
      .map((p) => ({ lng: p.lng as number, lat: p.lat as number })),
    radius: Math.round(number(m.radius, 40, ...LIMITS.radius)),
    ordered: m.ordered === true, reward: readReward(m.reward), enabled: m.enabled !== false,
  }));
  const known = new Set(base.missions.map((m) => m.id));
  base.events = list(json.events).filter((e) => Number.isFinite(e.startsAt) && Number.isFinite(e.endsAt)).map((e) => ({
    id: id(e.id), name: text(e.name, LIMITS.name), description: text(e.description, LIMITS.description),
    startsAt: e.startsAt as number, endsAt: e.endsAt as number,
    kmBonus: KM_BONUSES.find((b) => b === e.kmBonus) ?? 1, goalKm: roundKm(number(e.goalKm, 0, 0, LIMITS.km)),
    reward: readReward(e.reward),
    missionIds: Array.isArray(e.missionIds) ? [...new Set(e.missionIds.filter((x): x is string => typeof x === "string" && known.has(x)))] : [],
    enabled: e.enabled !== false,
  }));
  const env = isObject(json.environment) ? json.environment : {};
  base.environment = { time: env.time === "day" || env.time === "night" ? env.time : "auto", mountains: env.mountains !== false };
  return base;
}

// ---- rules ----

export const lastUnlock = (rules: Rules) => Math.max(0, ...RUNNERS.map((r) => rules[r.id]?.[0] ?? 0));

/** Stretches or squeezes every unlock so that the last runner opens at `total` km. */
export function spreadRules(rules: Rules, total: number): Rules {
  const last = lastUnlock(rules);
  if (!last) return rules;
  return Object.fromEntries(Object.entries(rules).map(([key, [first, ...rest]]) => {
    const next = first === 0 ? 0 : Math.max(0.5, roundKm((first / last) * total));
    // A second look keeps its distance from its runner.
    return [key, [next, ...rest.map((km) => roundKm(next + Math.max(0, km - first)))]];
  }));
}

// ---- missions ----

const RAD = Math.PI / 180, EARTH = 6_371_008.8;
export function metresBetween(a: MissionPoint, b: MissionPoint): number {
  const s = Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lng - a.lng) * RAD) / 2) ** 2;
  return 2 * EARTH * Math.asin(Math.min(1, Math.sqrt(s)));
}
/** Straight lines from point to point: the least a run between them can be. */
export const pointsLength = (points: readonly MissionPoint[]) =>
  points.slice(1).reduce((sum, p, i) => sum + metresBetween(points[i], p), 0);

// ---- events ----

export type EventStatus = "off" | "soon" | "live" | "over";
export const eventStatus = (e: GameEvent, now: number): EventStatus =>
  !e.enabled ? "off" : now < e.startsAt ? "soon" : now < e.endsAt ? "live" : "over";

/** The value of a datetime-local field, always Ulaanbaatar time whatever the computer is set to. */
const UB = 8 * HOUR;
export const toLocalInput = (ms: number) => new Date(ms + UB).toISOString().slice(0, 16);
export const fromLocalInput = (value: string): number | null => {
  const ms = /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(value) ? Date.parse(`${value.slice(0, 16)}:00Z`) - UB : NaN;
  return Number.isFinite(ms) ? ms : null;
};

// ---- checking and publishing ----

export type PageId = "overview" | "editor" | "missions" | "events" | "environment" | "rules";
export interface Problem { page: PageId; id?: string; text: string }

export function missionProblem(m: Mission): string | null {
  if (!m.name.trim()) return "Нэргүй даалгавар байна";
  if (m.kind === "visit" && !m.points.length) return `«${m.name}» — газрын зураг дээр цэг тавиагүй`;
  if (m.kind !== "visit" && !(m.target > 0)) return `«${m.name}» — зорилго 0-ээс их байх ёстой`;
  return null;
}
export function eventProblem(e: GameEvent): string | null {
  if (!e.name.trim()) return "Нэргүй эвент байна";
  if (e.endsAt <= e.startsAt) return `«${e.name}» — дуусах цаг нь эхлэхээсээ өмнө байна`;
  if (e.reward && !(e.goalKm > 0)) return `«${e.name}» — шагналтай ч хэдэн км гүйхийг заагаагүй`;
  return null;
}
/** Everything that keeps part of the content out of the app; only what is switched on is checked. */
export function problems(c: Content): Problem[] {
  const out: Problem[] = [];
  if (!RUNNERS.some((r) => c.rules[r.id]?.[0] === 0)) out.push({ page: "rules", text: "Шинэ хэрэглэгчид нээлттэй дүр алга: дор хаяж нэг дүрийг 0 км болгоно уу" });
  for (const m of c.missions) { const text = m.enabled ? missionProblem(m) : null; if (text) out.push({ page: "missions", id: m.id, text }); }
  for (const e of c.events) { const text = e.enabled ? eventProblem(e) : null; if (text) out.push({ page: "events", id: e.id, text }); }
  return out;
}

/** What the app gets: only finished, switched-on missions and events that are not over. */
export function publishedContent(c: Content, now: Date): PublishedContent {
  const missions = c.missions.filter((m) => m.enabled && !missionProblem(m)).map((m) => (m.kind === "visit" ? m : { ...m, points: [] }));
  const open = new Set(missions.map((m) => m.id));
  return {
    format: CONTENT_FORMAT, publishedAt: now.toISOString(), rules: c.rules, missions,
    events: c.events.filter((e) => e.enabled && !eventProblem(e) && e.endsAt > now.getTime())
      .map((e) => ({ ...e, missionIds: e.missionIds.filter((m) => open.has(m)) })),
    environment: c.environment,
  };
}
