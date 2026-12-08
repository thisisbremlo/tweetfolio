import { describe, expect, it } from "vitest";

import { readVisit, sinceLabel, unseen, writeVisit } from "@/lib/last-visit";

function store(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}

describe("the last visit", () => {
  it("is null on a first visit, or when what is stored is not a visit", () => {
    expect(readVisit(store())).toBeNull();
    expect(readVisit(store({ "tweetfolio.last-visit": "not json" }))).toBeNull();
    expect(
      readVisit(store({ "tweetfolio.last-visit": '{"at":"2026-12-01T00:00:00.000Z"}' })),
    ).toBeNull();
    expect(
      readVisit(
        store({ "tweetfolio.last-visit": '{"at":"2026-12-01T00:00:00.000Z","ids":"1,2"}' }),
      ),
    ).toBeNull();
  });

  it("survives a round trip, ids and time kept", () => {
    const storage = store();
    const at = new Date("2026-12-01T09:00:00.000Z");

    writeVisit(["1", "2"], at, storage);

    expect(readVisit(storage)).toEqual({ at: at.toISOString(), ids: ["1", "2"] });
  });

  it("reads a blocked store as no visit rather than throwing", () => {
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };

    expect(() => writeVisit(["1"], new Date(), blocked)).not.toThrow();
    expect(readVisit(blocked)).toBeNull();
  });

  it("names what was not on the wall last time, in the order given", () => {
    const posts = [{ id: "1" }, { id: "2" }, { id: "3" }];

    expect(unseen(["1", "3"], posts)).toEqual([{ id: "2" }]);
    // A first visit calls nothing new: every post would count.
    expect(unseen([], posts)).toEqual([]);
  });

  it("says today and yesterday, then the day and month, with the year only when it differs", () => {
    const now = new Date(2026, 11, 8, 12);

    expect(sinceLabel(new Date(2026, 11, 8, 8).toISOString(), now)).toBe("today");
    expect(sinceLabel(new Date(2026, 11, 7, 8).toISOString(), now)).toBe("yesterday");
    expect(sinceLabel(new Date(2026, 11, 1).toISOString(), now)).toBe("1 December");
    expect(sinceLabel(new Date(2025, 11, 1).toISOString(), now)).toBe("1 December 2025");
    expect(sinceLabel("not a date", now)).toBe("");
  });
});
