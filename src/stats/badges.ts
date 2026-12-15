/** The four badges on the Profile screen. Pure: earned only from real totals. */

export type BadgeInput = {
  runCount: number;
  totalMeters: number;
  longestStreakDays: number;
  territoryTotal: number;
};

export type Badge = {
  id: 'first-run' | 'fifty-km' | 'seven-day-streak' | 'hundred-cells';
  label: string;
  earned: boolean;
  tone: 'mint' | 'gold';
};

export function computeBadges(input: BadgeInput): Badge[] {
  return [
    { id: 'first-run', label: 'Эхний гүйлт', earned: input.runCount >= 1, tone: 'mint' },
    { id: 'fifty-km', label: '50 км', earned: input.totalMeters >= 50_000, tone: 'mint' },
    { id: 'seven-day-streak', label: '7 өдөр дараалан', earned: input.longestStreakDays >= 7, tone: 'gold' },
    { id: 'hundred-cells', label: '100 нутаг', earned: input.territoryTotal >= 100, tone: 'gold' },
  ];
}
