/**
 * When a placed object is in the city: switched on or off, and optionally only between two times of
 * day (Ulaanbaatar time). An end before the start runs past midnight (22:00–02:00).
 */
export interface Schedule {
  /** Off: never shown in the city. */
  on: boolean;
  /** "HH:MM" each day; both empty means all day. */
  from?: string;
  to?: string;
  /**
   * Shows only (the UFO): hours between appearances, starting at `from`; absent = once a day.
   * For a show, `from` is its first appearance and `to` (optional) the last time it may start.
   */
  every?: number;
}

export const CITY_TIME_ZONE = "Asia/Ulaanbaatar";

const minutesOf = (hhmm?: string): number | null => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm ?? "");
  if (!m) return null;
  const h = Number(m[1]); const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
};

let cityClock: Intl.DateTimeFormat | undefined;

/** Minutes since midnight in Ulaanbaatar. */
export function cityMinutes(date: Date): number {
  cityClock ??= new Intl.DateTimeFormat("en-GB", { timeZone: CITY_TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const parts = cityClock.formatToParts(date);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h * 60 + m;
}

/** The daily window in minutes, or null for all day. */
function windowOf(s: Schedule): [number, number] | null {
  const a = minutesOf(s.from); const b = minutesOf(s.to);
  return a === null || b === null || a === b ? null : [a, b];
}

/** Whether the object is in the city at this moment. No schedule: always. */
export function isScheduledNow(s: Schedule | undefined, date: Date = new Date()): boolean {
  if (!s) return true;
  if (!s.on) return false;
  const w = windowOf(s);
  if (!w) return true;
  const now = cityMinutes(date);
  return w[0] < w[1] ? now >= w[0] && now < w[1] : now >= w[0] || now < w[1];
}

/** A short line for the admin: is it there now, and when does that change. */
export function describeSchedule(s: Schedule | undefined, date: Date = new Date()): string {
  if (!s || (s.on && !windowOf(s))) return "Үргэлж харагдана.";
  if (!s.on) return "Унтраалттай: хотод харагдахгүй.";
  const [from, to] = [s.from!, s.to!];
  return isScheduledNow(s, date)
    ? `Одоо харагдаж байна · өнөөдөр ${to}-д алга болно (өдөр бүр ${from}–${to}).`
    : `Одоо харагдахгүй · ${from}-д гарч ирнэ (өдөр бүр ${from}–${to}).`;
}

const DAY = 86_400;
const hhmm = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/** Start times of a show each day, in minutes after midnight, in order from `from`. */
export function showStarts(s: Schedule): number[] {
  const first = minutesOf(s.from);
  if (first === null) return [];
  const last = minutesOf(s.to);
  // Starts may run up to the last start time (inclusive), or round the whole day.
  const span = last === null ? DAY / 60 : ((last - first + 1440) % 1440) + 1;
  const step = s.every && s.every > 0 ? Math.max(15, Math.round(s.every * 60)) : DAY / 60;
  const out: number[] = [];
  for (let off = 0; off < span && off < 1440; off += step) out.push((first + off) % 1440);
  return out;
}

/**
 * Seconds into the show running now, or null when none is. A show is shown only while it runs:
 * it arrives at its start time, plays once (`cycleSeconds`) and leaves. No start time set: it
 * plays round the clock (as when placed), unless switched off.
 */
export function showPhase(s: Schedule | undefined, cycleSeconds: number, date: Date = new Date()): number | null {
  if (!s) return ((date.getTime() / 1000) % cycleSeconds + cycleSeconds) % cycleSeconds;
  if (!s.on) return null;
  const starts = showStarts(s);
  if (!starts.length) return ((date.getTime() / 1000) % cycleSeconds + cycleSeconds) % cycleSeconds;
  const now = cityMinutes(date) * 60 + date.getSeconds() + date.getMilliseconds() / 1000;
  let best: number | null = null;
  for (const m of starts) {
    const into = (now - m * 60 + DAY) % DAY;
    if (into < cycleSeconds && (best === null || into < best)) best = into;
  }
  return best;
}

const duration = (sec: number) => {
  const m = Math.floor(sec / 60); const s = Math.round(sec % 60);
  return m ? `${m} мин ${s} сек` : `${s} сек`;
};

/** The admin's line for a show: running now, or when it next arrives, and how often. */
export function describeShow(s: Schedule | undefined, cycleSeconds: number | undefined, date: Date = new Date()): string {
  const len = cycleSeconds ? ` Нэг удаагийн үзүүлбэр ${duration(cycleSeconds)}.` : "";
  if (!s || (s.on && !showStarts(s).length)) return `Гарч ирэх цаг тохируулаагүй: тасралтгүй давтагдана.${len}`;
  if (!s.on) return "Унтраалттай: хотод харагдахгүй.";
  const starts = showStarts(s);
  const how = starts.length === 1 ? "өдөрт нэг удаа" : `${s.every} цаг тутам`;
  if (cycleSeconds && showPhase(s, cycleSeconds, date) !== null) return `Одоо хотын дээгүүр нисч байна (${how}).${len}`;
  const now = cityMinutes(date);
  const next = starts.map((m) => ({ m, wait: (m - now + 1440) % 1440 || 1440 })).sort((a, b) => a.wait - b.wait)[0];
  return `Дараа нь ${hhmm(next.m)}-д гарч ирнэ (${how}: ${starts.map(hhmm).join(", ")}).${len}`;
}
