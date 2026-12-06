import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { dataSourceId, forgetDataSource, NOTION } from "@/lib/notion-source.server";

// The archive broke with `404 object_not_found: Could not find data_source with ID: 42e75f4e…`
// because the id in NOTION_DATA_SOURCE_ID came from the Notion URL, where it names the database.
// These tests pin down that both shapes are accepted.

const answer = (status: number, body: unknown) =>
  ({ ok: status < 400, status, text: async () => JSON.stringify(body) }) as unknown as Response;

/** Stubs fetch with one answer per path, and reports the paths that were asked for. */
const stubNotion = (routes: Record<string, [status: number, body: unknown]>) => {
  const asked: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown) => {
      const path = String(input).replace(NOTION, "");
      asked.push(path);
      const route = routes[path];
      if (!route) throw new Error(`unexpected Notion request: ${path}`);
      return answer(route[0], route[1]);
    }),
  );
  return asked;
};

const DATABASE = "42e75f4e-f864-8098-bda2-c17e00bbc345";
const SOURCE = "8a1c2d3e-0000-4000-8000-000000000000";
const notFound = [404, { object: "error", status: 404, code: "object_not_found" }] as [
  number,
  unknown,
];

describe("dataSourceId", () => {
  const original = process.env;

  beforeEach(() => {
    process.env = { ...original, NOTION_API_KEY: "secret" };
    forgetDataSource();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    process.env = original;
    forgetDataSource();
  });

  it("uses a configured data source id as it is", async () => {
    process.env["NOTION_DATA_SOURCE_ID"] = SOURCE;
    const asked = stubNotion({
      [`/data_sources/${SOURCE}`]: [200, { object: "data_source", id: SOURCE }],
    });
    await expect(dataSourceId()).resolves.toBe(SOURCE);
    expect(asked).toEqual([`/data_sources/${SOURCE}`]);
  });

  it("reads the data source behind a database id, the id a Notion URL carries", async () => {
    process.env["NOTION_DATA_SOURCE_ID"] = DATABASE;
    const asked = stubNotion({
      [`/data_sources/${DATABASE}`]: notFound,
      [`/databases/${DATABASE}`]: [
        200,
        { object: "database", id: DATABASE, data_sources: [{ id: SOURCE, name: "Posts" }] },
      ],
    });
    await expect(dataSourceId()).resolves.toBe(SOURCE);
    expect(asked).toEqual([`/data_sources/${DATABASE}`, `/databases/${DATABASE}`]);
  });

  it("takes the first shared data source when none is configured", async () => {
    const asked = stubNotion({
      "/search": [200, { object: "list", results: [{ id: SOURCE, object: "data_source" }] }],
    });
    await expect(dataSourceId()).resolves.toBe(SOURCE);
    expect(asked).toEqual(["/search"]);
  });

  it("says the database is not shared when Notion cannot see the id at all", async () => {
    process.env["NOTION_DATA_SOURCE_ID"] = DATABASE;
    stubNotion({
      [`/data_sources/${DATABASE}`]: notFound,
      [`/databases/${DATABASE}`]: notFound,
    });
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(dataSourceId()).rejects.toThrow("NO_DATABASE");
    expect(logged.mock.calls[0]?.[0]).toContain("Share the database");
    logged.mockRestore();
  });

  it("asks once, so a warm instance does not look the id up again", async () => {
    process.env["NOTION_DATA_SOURCE_ID"] = SOURCE;
    const asked = stubNotion({
      [`/data_sources/${SOURCE}`]: [200, { object: "data_source", id: SOURCE }],
    });
    await dataSourceId();
    await dataSourceId();
    expect(asked).toHaveLength(1);
  });

  it("reports a missing token instead of asking Notion without one", async () => {
    delete process.env["NOTION_API_KEY"];
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(dataSourceId()).rejects.toThrow("NOT_CONNECTED");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
