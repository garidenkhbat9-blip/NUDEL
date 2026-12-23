/**
 * Run times are Unix milliseconds; durations are whole seconds. Elapsed time is
 * always derived from the saved start, never from counted timer ticks.
 */
export function elapsedSecondsSince(startedAt: number, now: number, savedDuration = 0): number {
  return Math.max(0, savedDuration, Math.floor((now - startedAt) / 1000));
}

/** Milliseconds paused before `now`; an open pause counts up to `now`. */
export function pausedMs(pauses: readonly { paused_at: number; resumed_at: number | null }[], now: number): number {
  return pauses.reduce((sum, pause) => sum + Math.max(0, Math.min(pause.resumed_at ?? now, now) - pause.paused_at), 0);
}

export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainder = total % 60;
  return hours
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
    : `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
}

// Written out by hand: Hermes does not reliably ship Intl's "mn" locale.
const WEEKDAYS = ['Ням', 'Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан', 'Бямба'] as const;

/** Reads the start in the phone's own timezone; null when the timestamp is unusable. */
function localStart(startedAt: number) {
  const date = new Date(startedAt);
  if (Number.isNaN(date.getTime())) return null;
  const two = (value: number) => String(value).padStart(2, '0');
  return {
    weekday: WEEKDAYS[date.getDay()],
    month: date.getMonth() + 1,
    day: date.getDate(),
    hour: date.getHours(),
    clock: `${two(date.getHours())}:${two(date.getMinutes())}`,
  };
}

/** "Даваа, 12-р сарын 14 · 18:42" */
export function formatRunStart(startedAt: number): string {
  const start = localStart(startedAt);
  return start ? `${start.weekday}, ${start.month}-р сарын ${start.day} · ${start.clock}` : '—';
}

/** "Даваа, 12/14 · 18:42", for lists. */
export function formatRunStartShort(startedAt: number): string {
  const start = localStart(startedAt);
  return start ? `${start.weekday}, ${start.month}/${start.day} · ${start.clock}` : '—';
}

/** Names a run after the local hour it started. */
export function runTitle(startedAt: number): string {
  const hour = localStart(startedAt)?.hour;
  if (hour === undefined) return 'Гүйлт';
  if (hour >= 5 && hour < 11) return 'Өглөөний гүйлт';
  if (hour >= 11 && hour < 17) return 'Өдрийн гүйлт';
  if (hour >= 17 && hour < 22) return 'Оройн гүйлт';
  return 'Шөнийн гүйлт';
}
