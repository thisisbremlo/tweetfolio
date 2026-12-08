import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it, vi } from "vitest";

import { SUBMISSION_RETENTION_DAYS } from "@/lib/submission";
import { SUBMIT_FIELD, submitLink } from "@/lib/submission.server";

const stub = (response: Response | Error) =>
  vi.fn(async () => {
    if (response instanceof Error) throw response;
    return response;
  });

afterEach(() => {
  vi.unstubAllGlobals();
});

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

/* The retention is one number, so the docs and the policies cannot quietly promise another: the
 * README must quote the constant, and neither policy may hard-code a number of its own. */
describe("the submission retention window", () => {
  it("is the number the README quotes", () => {
    expect(read("README.md")).toContain(`${SUBMISSION_RETENTION_DAYS} days`);
  });

  it("is what the policies read instead of a number of their own", () => {
    const privacy = read("src/routes/privacy.tsx");
    const terms = read("src/routes/terms.tsx");
    expect(privacy).toContain("SUBMISSION_RETENTION_DAYS");
    expect(terms).toContain("SUBMISSION_RETENTION_DAYS");
    expect(privacy).not.toContain("90 days");
    expect(terms).not.toContain("90 days");
  });
});

describe("submitLink", () => {
  it("refuses anything that is not a post link, without calling the webhook", async () => {
    const fetchMock = stub(new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await submitLink("https://example.com/not-a-post");
    expect(result.status).toBe(400);
    expect(result.body.error).toContain("post link");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts the link in the field the endpoint reads, and reports the success it got", async () => {
    const fetchMock = stub(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await submitLink("  https://x.com/studio/status/1893456789012345678  ");
    expect(result).toEqual({ status: 200, body: { ok: true } });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      { body: string; method: string },
    ];
    expect(url).toBe("https://grabby.savault.de/submit?source=https://tweetfolio.fyi");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({
      [SUBMIT_FIELD]: "https://x.com/studio/status/1893456789012345678",
    });
  });

  it("calls a bot challenge what it is instead of a success", async () => {
    vi.stubGlobal(
      "fetch",
      stub(
        new Response("<html>challenge</html>", {
          status: 403,
          headers: { "cf-mitigated": "challenge" },
        }),
      ),
    );

    const result = await submitLink("https://x.com/studio/status/1893456789012345678");
    expect(result.status).toBe(503);
    expect(result.body.error).toContain("refusing automated requests");
  });

  it("passes an upstream failure on with its status", async () => {
    vi.stubGlobal("fetch", stub(new Response("nope", { status: 500 })));

    const result = await submitLink("https://x.com/studio/status/1893456789012345678");
    expect(result.status).toBe(503);
    expect(result.body.error).toContain("500");
  });

  it("reports a webhook that never answers as a timeout", async () => {
    vi.stubGlobal("fetch", stub(new Error("network")));

    const result = await submitLink("https://x.com/studio/status/1893456789012345678");
    expect(result.status).toBe(503);
    expect(result.body.error).toContain("did not answer");
  });

  it("never answers 502 or 504, which Cloudflare would replace with its own page", async () => {
    for (const upstream of [new Response("nope", { status: 500 }), new Error("network")]) {
      vi.stubGlobal("fetch", stub(upstream));
      const result = await submitLink("https://x.com/studio/status/1893456789012345678");
      expect(result.status).not.toBe(502);
      expect(result.status).not.toBe(504);
    }
    vi.unstubAllGlobals();
  });
});
