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
}

export const CITY_TIME_ZONE = "Asia/Ulaanbaatar";

const minutesOf = (hhmm?: string): number | null => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm ?? "");
  if (!m) return null;
  const h = Number(m[1]); const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
};

/** Minutes since midnight in Ulaanbaatar. */
export function cityMinutes(date: Date): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: CITY_TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date);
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
