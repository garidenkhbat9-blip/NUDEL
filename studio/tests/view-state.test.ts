import { describe, expect, it } from "vitest";
import { effectivePhase, formatCoords, headingDegrees, themeKey } from "../src/world/view-state";

describe("view state", () => {
  it("auto follows the clock, explicit choices win", () => {
    expect(effectivePhase("auto", () => "night")).toBe("night");
    expect(effectivePhase("day", () => "night")).toBe("day");
  });
  it("builds the NUDEL theme key", () => {
    expect(themeKey("neon", "night")).toBe("neon-night");
  });
  it("formats coordinates with hemisphere letters", () => {
    expect(formatCoords(106.9176, 47.9189, "en-US")).toBe("47.91890° N, 106.91760° E");
    expect(formatCoords(-3.2, -10.5, "en-US")).toBe("10.50000° S, 3.20000° W");
  });
  it("normalises bearings to a compass heading", () => {
    expect(headingDegrees(-15)).toBe(345);
    expect(headingDegrees(720.4)).toBe(0);
  });
});
