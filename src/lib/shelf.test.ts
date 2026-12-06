import { describe, expect, it } from "vitest";

import { parseShelf, readShelf, shelfParam, toggleShelfId, writeShelf } from "@/lib/shelf";

const fakeStore = (initial: string | null = null) => {
  let value = initial;
  return {
    getItem: () => value,
    setItem: (_key: string, next: string) => {
      value = next;
    },
    read: () => value,
  };
};

describe("parseShelf", () => {
  it("reads a comma list in the order given", () => {
    expect(parseShelf("12,34,5")).toEqual(["12", "34", "5"]);
  });

  it("drops anything that is not a post id", () => {
    expect(parseShelf("12, abc, -3, 4.5, ,34")).toEqual(["12", "34"]);
  });

  it("drops repeats so a link cannot grow the shelf with the same post", () => {
    expect(parseShelf("12,12,34,12")).toEqual(["12", "34"]);
  });

  it("reads the prefixed form it writes", () => {
    expect(parseShelf(shelfParam(["1", "2"]))).toEqual(["1", "2"]);
    expect(parseShelf(shelfParam(["2"]))).toBeTruthy();
    expect(parseShelf(shelfParam(["2"]))).toHaveLength(1);
  });

  it("reads nothing from an empty or missing value", () => {
    expect(parseShelf("")).toEqual([]);
    expect(parseShelf(null)).toEqual([]);
    expect(parseShelf(undefined)).toEqual([]);
  });

  it("caps a pasted list", () => {
    const many = Array.from({ length: 260 }, (_, i) => String(1000 + i)).join(",");
    expect(parseShelf(many)).toHaveLength(200);
  });
});

describe("toggleShelfId", () => {
  it("adds a post once", () => {
    expect(toggleShelfId([], "7")).toEqual(["7"]);
    expect(toggleShelfId(["7"], "9")).toEqual(["7", "9"]);
  });

  it("takes the same post off again", () => {
    expect(toggleShelfId(["7", "9"], "7")).toEqual(["9"]);
  });

  it("does not mutate the list it was given", () => {
    const ids = ["7"];
    toggleShelfId(ids, "9");
    expect(ids).toEqual(["7"]);
  });
});

describe("readShelf / writeShelf", () => {
  it("round-trips through storage", () => {
    const store = fakeStore();
    writeShelf(["1", "2"], store);
    expect(readShelf(store)).toEqual(["1", "2"]);
  });

  it("survives a store that throws on write", () => {
    const store = {
      getItem: () => null,
      setItem: () => {
        throw new Error("private mode");
      },
    };
    expect(() => writeShelf(["1"], store)).not.toThrow();
    expect(readShelf(store)).toEqual([]);
  });

  it("survives a store that throws on read", () => {
    const store = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {},
    };
    expect(readShelf(store)).toEqual([]);
  });

  it("reads an empty shelf when there is no store at all", () => {
    expect(readShelf(null)).toEqual([]);
  });
});
