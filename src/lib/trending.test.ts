import { describe, expect, it } from "vitest";

import { topTrending, TRENDING_MIN_CLICKS, TRENDING_TOP } from "@/lib/trending";

describe("topTrending", () => {
  it("takes the most opened posts first", () => {
    expect(
      topTrending([
        ["1", 6],
        ["2", 9],
        ["3", 7],
      ]),
    ).toEqual(["2", "3", "1"]);
  });

  it(`keeps only ${TRENDING_TOP} posts`, () => {
    const counts = Array.from({ length: 10 }, (_, i) => [`${i}`, 20 - i] as const);
    expect(topTrending(counts)).toHaveLength(TRENDING_TOP);
  });

  it("marks nothing on a day nobody read a post enough", () => {
    expect(topTrending([["1", TRENDING_MIN_CLICKS - 1]])).toEqual([]);
  });

  it("breaks a tie the same way every time", () => {
    expect(
      topTrending([
        ["9", 5],
        ["8", 5],
      ]),
    ).toEqual(["8", "9"]);
  });

  it("has nothing to say about an empty day", () => {
    expect(topTrending([])).toEqual([]);
  });
});
