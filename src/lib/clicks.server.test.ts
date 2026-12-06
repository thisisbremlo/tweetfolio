import { describe, expect, it } from "vitest";

import { recordClick, todayClicks } from "@/lib/clicks.server";
import { isTrending, TRENDING_CLICKS } from "@/lib/trending";

const at = (day: string) => new Date(`${day}T10:00:00.000Z`);

describe("isTrending", () => {
  it("marks a post only once it reaches the threshold", () => {
    expect(isTrending(TRENDING_CLICKS - 1)).toBe(false);
    expect(isTrending(TRENDING_CLICKS)).toBe(true);
    expect(isTrending(TRENDING_CLICKS + 120)).toBe(true);
  });

  it("treats a post nobody opened as not trending", () => {
    expect(isTrending(undefined)).toBe(false);
    expect(isTrending(0)).toBe(false);
  });
});

describe("click counter", () => {
  it("counts opens per post", () => {
    recordClick("111", at("2026-05-01"));
    recordClick("111", at("2026-05-01"));
    recordClick("222", at("2026-05-01"));
    expect(todayClicks(at("2026-05-01"))).toEqual({ "111": 2, "222": 1 });
  });

  it("starts over when the day turns", () => {
    recordClick("444", at("2026-05-02"));
    recordClick("555", at("2026-05-03"));
    expect(todayClicks(at("2026-05-03"))).toEqual({ "555": 1 });
    expect(todayClicks(at("2026-05-02"))).toEqual({});
  });

  it("ignores anything that is not a post id", () => {
    recordClick("not-an-id", at("2026-05-04"));
    recordClick("", at("2026-05-04"));
    recordClick("12ab", at("2026-05-04"));
    expect(todayClicks(at("2026-05-04"))).toEqual({});
  });
});
