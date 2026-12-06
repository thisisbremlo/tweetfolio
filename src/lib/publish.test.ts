import { afterEach, describe, expect, it, vi } from "vitest";

import {
  fetchPost,
  pageParent,
  planOption,
  PREVIEW_CHAR_LIMIT,
  previewContent,
  rowProperties,
  titleFor,
  type DataSource,
} from "@/lib/publish.server";
import { type Preview, parsePreview, serializePreview } from "@/lib/preview-record";

const photo = (src: string) => ({
  type: "photo" as const,
  src,
  poster: null,
  width: 1200,
  height: 800,
});

const card = (items: Preview["items"], authorName = "Studio"): Preview => ({
  items,
  authorName,
  authorHandle: "studio",
  avatar: null,
  date: "2024-05-03T09:00:00.000Z",
});

/** What a full carousel of hosted pictures actually looks like. */
const hosted = (position: number) =>
  photo(
    `https://cdn.jsdelivr.net/gh/thisisbremlo/tweetfolio@main/media/studio/1893456789012345678/${position}-photo-9f2c1a4b.jpg`,
  );

const source: DataSource = {
  id: "2f26ee68-df30-4251-aad4-8ddc420cba3d",
  title: "Name",
  link: "Link",
  preview: "Preview",
  content: "Content",
  category: "Category",
  tags: "Tags",
  date: "Added date",
  options: { categories: ["UI", "Motion"], tags: ["Minimal", "Bold"] },
};

const row = (overrides: Partial<Parameters<typeof rowProperties>[0]> = {}) =>
  rowProperties({
    source,
    handle: "studio",
    link: "https://x.com/studio/status/123",
    preview: '{"items":[]}',
    text: "A quiet onboarding flow",
    now: new Date("2026-12-06T23:30:00.000Z"),
    ...overrides,
  });

describe("planOption", () => {
  it("trims the name and collapses the spaces inside it", () => {
    expect(planOption([], "  Motion   design ")).toEqual({ name: "Motion design", created: true });
  });

  it("reuses an option the column already has, whatever the case", () => {
    expect(planOption(["UI", "Motion"], "ui")).toEqual({ name: "UI", created: false });
  });

  it("refuses a name that is empty or longer than Notion keeps", () => {
    expect(() => planOption([], "   ")).toThrow(/name/);
    expect(() => planOption([], "x".repeat(101))).toThrow(/100/);
  });
});

describe("titleFor", () => {
  it("names the row after the handle, with one @ whether or not X gave one", () => {
    expect(titleFor("studio", "words")).toBe("@studio");
    expect(titleFor("@studio", "words")).toBe("@studio");
  });

  it("falls back to the words when the author could not be read", () => {
    expect(titleFor("", "A quiet onboarding flow")).toBe("A quiet onboarding flow");
  });
});

describe("rowProperties", () => {
  it("puts the handle in the title and the words in the content column", () => {
    const properties = row();
    const name = (properties["Name"] as { title: { text: { content: string } }[] }).title;
    expect(name[0]?.text.content).toBe("@studio");
    expect(properties["Content"]).toEqual({
      rich_text: [{ type: "text", text: { content: "A quiet onboarding flow" } }],
    });
  });

  it("writes the day the row was made, as a UTC date", () => {
    expect(row()["Added date"]).toEqual({ date: { start: "2026-12-06" } });
  });

  it("writes nothing about a choice the curator did not make", () => {
    const properties = row();
    expect(properties["Category"]).toBeUndefined();
    expect(properties["Tags"]).toBeUndefined();
  });

  it("writes the picked category and tags", () => {
    const properties = row({ choices: { category: "Motion", tags: ["Bold"] } });
    expect(properties["Category"]).toEqual({ select: { name: "Motion" } });
    expect(properties["Tags"]).toEqual({ multi_select: [{ name: "Bold" }] });
  });

  it("drops a tag the column does not offer, and refuses an unknown category", () => {
    const properties = row({ choices: { category: "UI", tags: ["Minimal", "Gone"] } });
    expect(properties["Tags"]).toEqual({ multi_select: [{ name: "Minimal" }] });
    expect(() => row({ choices: { category: "Gone" } })).toThrow(/not a category/);
  });

  it("leaves out a text column the database does not have", () => {
    const properties = row({ source: { ...source, content: undefined } });
    expect(properties["Content"]).toBeUndefined();
  });
});

/* The 400 that sent a post back: the parent named the data source and the database at once, so
 * Notion validated the database branch and refused the data source type. */
describe("pageParent", () => {
  it("names the data source and nothing else", () => {
    expect(pageParent("2f26ee68-df30-4251-aad4-8ddc420cba3d")).toEqual({
      type: "data_source_id",
      data_source_id: "2f26ee68-df30-4251-aad4-8ddc420cba3d",
    });
  });
});

describe("previewContent", () => {
  it("returns the record for a full carousel of hosted pictures", () => {
    const content = previewContent(card([hosted(1), hosted(2), hosted(3), hosted(4)]));
    expect(content.length).toBeLessThanOrEqual(PREVIEW_CHAR_LIMIT);
    expect(parsePreview(content)?.items).toHaveLength(4);
  });

  it("accepts a record of exactly the limit", () => {
    const empty = card([photo("a.jpg")], "");
    const room = PREVIEW_CHAR_LIMIT - serializePreview(empty).length;
    const content = previewContent(card([photo("a.jpg")], "a".repeat(room)));
    expect(content.length).toBe(PREVIEW_CHAR_LIMIT);
  });

  it("saves without the avatar rather than refusing a post that only just does not fit", () => {
    const crowded: Preview = {
      ...card([photo("a".repeat(1700))]),
      avatar: `https://pbs.twimg.com/${"x".repeat(300)}.jpg`,
    };
    expect(serializePreview(crowded).length).toBeGreaterThan(PREVIEW_CHAR_LIMIT);
    expect(serializePreview({ ...crowded, avatar: null }).length).toBeLessThanOrEqual(
      PREVIEW_CHAR_LIMIT,
    );

    const content = previewContent(crowded);
    expect(content.length).toBeLessThanOrEqual(PREVIEW_CHAR_LIMIT);
    // Still a whole record, just one without a face.
    const parsed = parsePreview(content);
    expect(parsed?.avatar).toBeNull();
    expect(parsed?.items).toHaveLength(1);
  });

  it("refuses a longer record with its length, instead of cutting it into nonsense", () => {
    const tooLong = card([photo("a".repeat(2000)), photo("b.jpg")]);
    const withoutAvatar = serializePreview({ ...tooLong, avatar: null }).length;
    expect(withoutAvatar).toBeGreaterThan(PREVIEW_CHAR_LIMIT);
    expect(() => previewContent(tooLong)).toThrow(
      new RegExp(
        `record is ${serializePreview(tooLong).length} characters \\(${withoutAvatar} without the avatar\\); Notion keeps ${PREVIEW_CHAR_LIMIT}`,
      ),
    );
  });
});

describe("fetchPost", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const stub = (status: number, body: unknown) => {
    const calls: { url: string; init?: RequestInit | undefined }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url, init });
        return {
          ok: status < 400,
          status,
          text: async () => JSON.stringify(body),
          json: async () => body,
        } as unknown as Response;
      }),
    );
    return calls;
  };

  it("names itself, since the endpoint answers 401 to a request without a User-Agent", async () => {
    const calls = stub(200, { tweet: { text: "A post" } });
    await expect(fetchPost("20")).resolves.toEqual({ text: "A post" });
    expect(calls[0]?.url).toBe("https://api.fxtwitter.com/status/20");
    const headers = calls[0]?.init?.headers as Record<string, string>;
    expect(headers["user-agent"]).toMatch(/tweetfolio/);
  });

  it("reports the body of a refusal, so a 401 says why", async () => {
    stub(401, { message: "missing user agent" });
    await expect(fetchPost("20")).rejects.toThrow(/401: .*missing user agent/);
  });
});
