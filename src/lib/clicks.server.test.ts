import { describe, expect, it } from "vitest";

import { CLICKS_PER_CLIENT_PER_DAY, recordClick, trendingToday } from "@/lib/clicks.server";
import { TRENDING_MIN_CLICKS } from "@/lib/trending";

const at = (day: string) => new Date(`${day}T10:00:00.000Z`);

const open = async (id: string, day: Date, times: number, client: string | null = null) => {
  for (let i = 0; i < times; i += 1) await recordClick(id, day, client);
};

describe("click counter", () => {
  it("counts in memory, since there is no store behind it", async () => {
    const day = at("2026-06-01");
    expect(await recordClick("111", day)).toBe("counted");
    expect(await trendingToday(day)).toEqual([]);
  });

  it("marks the day's most opened posts once they clear the floor", async () => {
    const day = at("2026-06-02");
    await open("222", day, TRENDING_MIN_CLICKS);
    expect(await trendingToday(day)).toEqual(["222"]);
  });

  it("leaves a post below the floor unmarked", async () => {
    const day = at("2026-06-09");
    await open("901", day, TRENDING_MIN_CLICKS - 1, "a");
    expect(await trendingToday(day)).toEqual([]);
  });

  it("ranks the day and keeps only the top three", async () => {
    const day = at("2026-06-10");
    await open("1", day, 7);
    await open("2", day, 9);
    await open("3", day, 8);
    await open("4", day, 6);
    expect(await trendingToday(day)).toEqual(["2", "3", "1"]);
  });

  it("starts over when the day turns", async () => {
    await open("333", at("2026-06-03"), TRENDING_MIN_CLICKS);
    expect(await trendingToday(at("2026-06-04"))).toEqual([]);
  });

  it("ignores anything that is not a post id", async () => {
    const day = at("2026-06-05");
    for (const id of ["", "not-an-id", "12ab"]) await recordClick(id, day);
    expect(await trendingToday(day)).toEqual([]);
  });

  it("stops counting one client after its daily allowance", async () => {
    const day = at("2026-06-11");
    const results = [];
    for (let i = 0; i < CLICKS_PER_CLIENT_PER_DAY + 2; i += 1)
      results.push(await recordClick("801", day, "a"));
    expect(results.filter((result) => result === "counted")).toHaveLength(
      CLICKS_PER_CLIENT_PER_DAY,
    );
    expect(results.at(-1)).toBe("capped");
    // The allowance is under the floor, so one client alone can never mark a post.
    expect(await trendingToday(day)).toEqual([]);
    await recordClick("801", day, "b");
    expect(await trendingToday(day)).toEqual(["801"]);
  });

  it("counts without a client handle, since nothing can be capped then", async () => {
    const day = at("2026-06-14");
    await open("804", day, TRENDING_MIN_CLICKS + 2);
    expect(await trendingToday(day)).toEqual(["804"]);
  });
});
