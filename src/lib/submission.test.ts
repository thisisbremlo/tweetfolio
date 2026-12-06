import { afterEach, describe, expect, it, vi } from "vitest";

import { SUBMIT_FIELD, submitLink } from "@/lib/submission.server";

const stub = (response: Response | Error) =>
  vi.fn(async () => {
    if (response instanceof Error) throw response;
    return response;
  });

afterEach(() => {
  vi.unstubAllGlobals();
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
    expect(result.status).toBe(502);
    expect(result.body.error).toContain("bot challenge");
  });

  it("passes an upstream failure on with its status", async () => {
    vi.stubGlobal("fetch", stub(new Response("nope", { status: 500 })));

    const result = await submitLink("https://x.com/studio/status/1893456789012345678");
    expect(result.status).toBe(502);
    expect(result.body.error).toContain("500");
  });

  it("reports a webhook that never answers as a timeout", async () => {
    vi.stubGlobal("fetch", stub(new Error("network")));

    const result = await submitLink("https://x.com/studio/status/1893456789012345678");
    expect(result.status).toBe(504);
    expect(result.body.error).toContain("did not answer");
  });
});
