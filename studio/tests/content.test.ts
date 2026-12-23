import { describe, expect, it } from "vitest";
import {
  RUNNERS, defaultRules, emptyContent, eventStatus, fromLocalInput, lastUnlock, newEvent, newMission, pointsLength,
  problems, publishedContent, readContent, spreadRules, toLocalInput, DAY,
} from "../src/director/content";
import { ContentStore } from "../src/director/store";

const NOW = Date.UTC(2026, 11, 23, 6);

describe("rules", () => {
  it("starts with one free runner and the last at 150 km", () => {
    expect(RUNNERS.filter((r) => r.km[0] === 0).map((r) => r.id)).toEqual(["urban"]);
    expect(RUNNERS).toHaveLength(24);
    expect(lastUnlock(defaultRules())).toBe(150);
  });
  it("spreads to another total, keeping the free runner and the gap to the second look", () => {
    const rules = spreadRules(defaultRules(), 75);
    expect(lastUnlock(rules)).toBe(75);
    expect(rules.urban).toEqual([0, 5]);
    expect(rules.khan).toEqual([75, 80]);
    expect(rules.police[0]).toBe(0.5);
  });
});

describe("reading stored content", () => {
  it("falls back to defaults for anything malformed", () => {
    expect(readContent(null)).toEqual(emptyContent());
    const c = readContent({ rules: { police: ["x", -4], ghost: [1, 2] }, missions: [{ id: "a b", kind: "?", points: [{ lng: 500, lat: 1 }, { lng: 106.9, lat: 47.9 }], radius: 9999, reward: { runner: "ghost", look: 0 } }], events: [{ name: "no dates" }] });
    expect(c.rules.police).toEqual([1, 0]);
    expect("ghost" in c.rules).toBe(false);
    expect(c.missions[0]).toMatchObject({ kind: "visit", points: [{ lng: 106.9, lat: 47.9 }], radius: 200, reward: null });
    expect(c.missions[0].id).not.toBe("a b");
    expect(c.events).toEqual([]);
  });
  it("keeps what it wrote", () => {
    const c = { ...emptyContent(), missions: [{ ...newMission(), name: "Зайсан", points: [{ lng: 106.91, lat: 47.88 }] }] };
    expect(readContent(JSON.parse(JSON.stringify(c)))).toEqual(c);
  });
});

describe("events", () => {
  it("reads the date field as Ulaanbaatar time", () => {
    expect(toLocalInput(NOW)).toBe("2026-12-23T14:00");
    expect(fromLocalInput("2026-12-23T14:00")).toBe(NOW);
    expect(fromLocalInput("")).toBeNull();
  });
  it("knows when an event is on", () => {
    const e = { ...newEvent(NOW), startsAt: NOW, endsAt: NOW + DAY };
    expect([eventStatus(e, NOW - 1), eventStatus(e, NOW), eventStatus(e, NOW + DAY)]).toEqual(["soon", "live", "over"]);
    expect(eventStatus({ ...e, enabled: false }, NOW)).toBe("off");
  });
});

describe("publishing", () => {
  const good = { ...newMission(), id: "good", name: "Зайсан", points: [{ lng: 106.91, lat: 47.88 }] };
  const empty = { ...newMission(), id: "empty", name: "Цэггүй" };
  const event = { ...newEvent(NOW), name: "Цагаан сар", missionIds: ["good", "empty"] };
  it("leaves out what is unfinished, off or over, and says why", () => {
    const c = { ...emptyContent(), missions: [good, empty, { ...good, id: "off", enabled: false }], events: [event, { ...event, id: "old", endsAt: NOW - 1, startsAt: NOW - DAY }] };
    const out = publishedContent(c, new Date(NOW));
    expect(out.missions.map((m) => m.id)).toEqual(["good"]);
    expect(out.events).toHaveLength(1);
    expect(out.events[0].missionIds).toEqual(["good"]);
    expect(problems(c)).toEqual([{ page: "missions", id: "empty", text: "«Цэггүй» — газрын зураг дээр цэг тавиагүй" }]);
  });
  it("asks for a free runner", () => {
    const c = emptyContent();
    c.rules.urban = [2, 5];
    expect(problems(c)[0].page).toBe("rules");
  });
});

it("measures the shortest way between points", () => {
  expect(pointsLength([{ lng: 106.9, lat: 47.9 }, { lng: 106.9, lat: 47.91 }])).toBeCloseTo(1112, -1);
});

it("removing a mission takes it out of its events", () => {
  const data = new Map<string, string>();
  const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } };
  const store = new ContentStore(storage);
  const m = { ...newMission(), name: "A" };
  store.set({ missions: [m], events: [{ ...newEvent(NOW), missionIds: [m.id] }] });
  store.removeMission(m.id);
  expect(new ContentStore(storage).content.events[0].missionIds).toEqual([]);
});
