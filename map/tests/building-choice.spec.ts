import { test, expect } from '@playwright/test';
import {
  addFix, chooseBuilding, recentSpeed, weightedPosition, type HistoryEntry,
} from '../src/building-choice';

const LAT = 47.9189;
/** Longitude this many meters east of 106.9176. */
const east = (meters: number) => 106.9176 + meters / (111_320 * Math.cos(LAT * Math.PI / 180));

/** Builds a history of fixes one second apart; `walk` meters per fix eastwards. */
function fixes(buildings: (string | null | undefined)[], { accuracy = 8, walk = 1.4, start = 1_000_000 } = {}): HistoryEntry[] {
  let history: HistoryEntry[] = [];
  buildings.forEach((building, i) => {
    history = addFix(history, { longitude: east(i * walk), latitude: LAT, accuracy, timestamp: start + i * 1000, building });
  });
  return history;
}

test('one point jumping into the neighbour does not move the light', () => {
  expect(chooseBuilding(fixes(['A', 'A', 'A', 'B']), 'A')).toBe('A');
  expect(chooseBuilding(fixes(['A', 'A', 'B', 'A']), 'A')).toBe('A');
  expect(chooseBuilding(fixes(['A', 'B', 'B']), 'A')).toBe('A');
});

test('three precise fixes in a row in another building move it', () => {
  expect(chooseBuilding(fixes(['A', 'A', 'B', 'B', 'B']), 'A')).toBe('B');
  // From nothing, too.
  expect(chooseBuilding(fixes([null, 'A', 'A']), null)).toBe(null);
  expect(chooseBuilding(fixes([null, 'A', 'A', 'A']), null)).toBe('A');
});

test('ten seconds in another building move it, even with fewer fixes', () => {
  let history = fixes(['A', 'A']);
  const last = history.at(-1)!;
  history = addFix(history, { ...last, longitude: east(10), timestamp: last.timestamp + 2000, building: 'B' });
  history = addFix(history, { ...last, longitude: east(20), timestamp: last.timestamp + 12_000, building: 'B' });
  expect(chooseBuilding(history, 'A')).toBe('B');
});

test('vague fixes do not choose a new building but keep the current one up to 40 m', () => {
  expect(chooseBuilding(fixes(['B', 'B', 'B', 'B'], { accuracy: 20 }), 'A')).toBe('A');
  expect(chooseBuilding(fixes(['B', 'B', 'B', 'B'], { accuracy: 20 }), null)).toBe(null);
  expect(chooseBuilding(fixes(['A', 'A'], { accuracy: 40 }), 'A')).toBe('A');
  // A vague fix breaks a run of precise ones.
  const history = fixes(['B', 'B', 'B']);
  history[1].accuracy = 25;
  expect(chooseBuilding(history, 'A')).toBe('A');
});

test('standing still, the building is not changed', () => {
  // Jitter of a few centimetres a second: the average drifts into the neighbour.
  expect(chooseBuilding(fixes(['A', 'B', 'B', 'B', 'B'], { walk: .1 }), 'A')).toBe('A');
  expect(chooseBuilding(fixes(['A', 'A', null, null, null], { walk: .1 }), 'A')).toBe('A');
  // Walking at 1.4 m/s it does change.
  expect(chooseBuilding(fixes(['A', 'B', 'B', 'B', 'B'], { walk: 1.4 }), 'A')).toBe('B');
  expect(recentSpeed(fixes(['A', 'A', 'A'], { walk: .1 }))).toBeCloseTo(.1, 2);
});

test('leaving the building needs the same confirmation', () => {
  expect(chooseBuilding(fixes(['A', 'A', null]), 'A')).toBe('A');
  expect(chooseBuilding(fixes(['A', 'A', null, null, null]), 'A')).toBe(null);
});

test('worse than 40 m, or no fix for 30 seconds, turns the light off', () => {
  expect(chooseBuilding(fixes(['A', 'A'], { accuracy: 41 }), 'A')).toBe(null);
  const history = fixes(['A', 'A', 'A']);
  const last = history.at(-1)!.timestamp;
  expect(chooseBuilding(history, 'A', last + 29_000)).toBe('A');
  expect(chooseBuilding(history, 'A', last + 30_001)).toBe(null);
  expect(chooseBuilding([], 'A')).toBe(null);
});

test('unknown (tiles missing) keeps the current choice', () => {
  expect(chooseBuilding(fixes(['A', undefined, undefined, undefined]), 'A')).toBe('A');
  expect(chooseBuilding(fixes([undefined, undefined, undefined]), null)).toBe(null);
});

test('history keeps the last 10 fixes, none older than two minutes', () => {
  expect(fixes(Array(14).fill('A'))).toHaveLength(10);
  let history = fixes(['A', 'A', 'A']);
  const last = history.at(-1)!;
  history = addFix(history, { ...last, timestamp: last.timestamp + 119_500 });
  // Fixes 121.5 s and 120.5 s old are dropped; the one 119.5 s old stays.
  expect(history).toHaveLength(2);
});

test('the average weighs fixes by 1/accuracy²', () => {
  const history: HistoryEntry[] = [
    { longitude: 0, latitude: 0, accuracy: 5, timestamp: 1 },
    { longitude: 10, latitude: 10, accuracy: 10, timestamp: 2 },
  ];
  // Weights 1/25 and 1/100: the precise fix counts four times as much.
  const [longitude, latitude] = weightedPosition(history)!;
  expect(longitude).toBeCloseTo(2, 6);
  expect(latitude).toBeCloseTo(2, 6);
  expect(weightedPosition([])).toBeNull();
});

test('walking out and stopping just outside still turns the light off', () => {
  // Four fixes walking out at 1.4 m/s, then standing still outside.
  let history: HistoryEntry[] = [];
  const steps: [number, string | null][] = [[0, 'A'], [1.4, 'A'], [2.8, 'A'], [4.2, 'A'], [5.6, null], [5.6, null], [5.6, null]];
  steps.forEach(([meters, building], i) => {
    history = addFix(history, { longitude: east(meters), latitude: LAT, accuracy: 8, timestamp: 1_000_000 + i * 1000, building });
  });
  expect(chooseBuilding(history, 'A')).toBe(null);
});
