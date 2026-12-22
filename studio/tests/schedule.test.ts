import { describe, expect, it } from "vitest";
import { cityMinutes, describeSchedule, isScheduledNow } from "../src/world/objects/schedule";

// Ulaanbaatar is UTC+8: 12:00Z = 20:00 there, 20:00Z = 04:00 next day.
const at = (utc: string) => new Date(utc);

describe("object schedule", () => {
  it("reads Ulaanbaatar time", () => {
    expect(cityMinutes(at("2026-12-22T12:00:00Z"))).toBe(20 * 60);
  });

  it("is always there without a schedule, and never when switched off", () => {
    expect(isScheduledNow(undefined)).toBe(true);
    expect(isScheduledNow({ on: false, from: "18:00", to: "23:00" }, at("2026-12-22T12:00:00Z"))).toBe(false);
    expect(isScheduledNow({ on: true }, at("2026-12-22T12:00:00Z"))).toBe(true);
  });

  it("shows only inside the daily window", () => {
    const evening = { on: true, from: "18:00", to: "23:00" };
    expect(isScheduledNow(evening, at("2026-12-22T12:00:00Z"))).toBe(true); // 20:00
    expect(isScheduledNow(evening, at("2026-12-22T02:00:00Z"))).toBe(false); // 10:00
    expect(isScheduledNow(evening, at("2026-12-22T15:00:00Z"))).toBe(false); // 23:00 sharp: gone
  });

  it("runs past midnight when the end is before the start", () => {
    const night = { on: true, from: "22:00", to: "02:00" };
    expect(isScheduledNow(night, at("2026-12-22T17:00:00Z"))).toBe(true); // 01:00
    expect(isScheduledNow(night, at("2026-12-22T20:00:00Z"))).toBe(false); // 04:00
  });

  it("says when it changes", () => {
    expect(describeSchedule({ on: true, from: "18:00", to: "23:00" }, at("2026-12-22T02:00:00Z"))).toContain("18:00-д гарч ирнэ");
    expect(describeSchedule({ on: true, from: "18:00", to: "23:00" }, at("2026-12-22T12:00:00Z"))).toContain("23:00-д алга болно");
    expect(describeSchedule({ on: false })).toContain("Унтраалттай");
  });
});
