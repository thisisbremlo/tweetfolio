import { describe, expect, it } from "vitest";

import {
  agentFrontMatter,
  agentSearchMeta,
  answerSearch,
  searchOptions,
  searchResponse,
} from "@/lib/site-search";

const ORIGIN = "https://tweetfolio.test";

const posts = [
  {
    id: "1",
    url: "https://x.com/figma/status/1",
    text: "The onboarding flow in Linear is quick",
    authorName: "Figma",
    authorHandle: "figmadesign",
    tags: ["Minimal", "UI"],
    category: "Product",
    date: "2026-03-03",
  },
  {
    id: "2",
    url: "https://x.com/gardener/status/2",
    text: "A fig grows in the garden",
    authorName: "Garden",
    authorHandle: "gardener",
    tags: [],
    category: "Life",
    date: null,
  },
];

describe("searchResponse", () => {
  it("opens with the heading, the query and the post that matches", async () => {
    const answer = searchResponse("onboarding", posts, ORIGIN);
    const text = await answer.text();

    expect(answer.status).toBe(200);
    expect(answer.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(answer.headers.get("accept-query")).toBe("?q={query}");
    expect(text.startsWith('# Search results for: "onboarding"\n')).toBe(true);
    expect(text).toContain(
      "[The onboarding flow in Linear is quick](https://tweetfolio.test/?q=onboarding#post-1)",
    );
    expect(text).toContain("· [original](https://x.com/figma/status/1)");
    expect(text).toContain("@figmadesign · 3 Mar 2026 · Product · Minimal, UI");
    expect(answer.headers.get("allow")).toBe("GET, HEAD, QUERY, OPTIONS");
    expect(answer.headers.get("access-control-allow-origin")).toBe("*");
    expect(text).not.toContain("gardener");
  });

  it("finds a page of the site by its name, at the host the request reached", async () => {
    const text = await searchResponse("privacy", [], ORIGIN).text();

    expect(text).toContain(`[Privacy policy](${ORIGIN}/privacy)`);
    expect(text).toContain("no posts and one page match.");
  });

  it("finds the endpoint's own manual under the word api", async () => {
    const text = await searchResponse("api", [], ORIGIN).text();

    expect(text).toContain(`[Search API](${ORIGIN}/search-api)`);
  });

  it("says how old the archive was when it answered", async () => {
    const text = await searchResponse(
      "onboarding",
      posts,
      ORIGIN,
      "2026-12-08T17:50:00.000Z",
    ).text();

    expect(text.trimEnd().endsWith("_The archive was last read 8 Dec 2026, 17:50 UTC._"));
  });

  it("says plainly that nothing matches, and where the site is described", async () => {
    const answer = searchResponse("brutalist", posts, ORIGIN);
    const text = await answer.text();

    expect(answer.status).toBe(200);
    expect(text).toContain('# Search results for: "brutalist"');
    expect(text).toContain("Nothing on this site matches those words.");
    expect(text).toContain(`${ORIGIN}/grounding`);
  });

  it("asks for a query rather than answering with the whole archive", async () => {
    const answer = searchResponse("", posts, ORIGIN);
    const text = await answer.text();

    expect(answer.status).toBe(400);
    expect(answer.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(text.startsWith("# Search needs a query")).toBe(true);
    expect(text).not.toContain("figmadesign");
  });

  it("keeps a bracket in a post's text from breaking the link label", async () => {
    const bracketed = [{ ...posts[0]!, text: "[draft] onboarding flow" }];
    const text = await searchResponse("onboarding", bracketed, ORIGIN).text();

    expect(text).toContain("- [(draft) onboarding flow]");
  });
});

const load = async () => ({ posts });

const query = (body: string, contentType: string) =>
  new Request(`${ORIGIN}/.well-known/search`, {
    method: "QUERY",
    headers: { "content-type": contentType },
    body,
  });

describe("answerSearch", () => {
  it("answers a QUERY request that sends its words as plain text", async () => {
    const answer = await answerSearch(query("onboarding", "text/plain"), load);
    const text = await answer.text();

    expect(answer.status).toBe(200);
    expect(answer.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(text.startsWith('# Search results for: "onboarding"\n')).toBe(true);
    expect(text).toContain("https://tweetfolio.test/?q=onboarding#post-1");
    expect(text).toContain("[original](https://x.com/figma/status/1)");
  });

  it("answers a QUERY request that sends a JSON object", async () => {
    const answer = await answerSearch(
      query(JSON.stringify({ q: "privacy" }), "application/json"),
      load,
    );

    expect(answer.status).toBe(200);
    expect(await answer.text()).toContain(`[Privacy policy](${ORIGIN}/privacy)`);
  });

  it("asks for a query when the JSON body has no q", async () => {
    const answer = await answerSearch(
      query(JSON.stringify({ query: "privacy" }), "application/json"),
      load,
    );

    expect(answer.status).toBe(400);
    expect(await answer.text()).toContain("# Search needs a query");
  });

  it("keeps GET working with the query in the address", async () => {
    const answer = await answerSearch(
      new Request(`${ORIGIN}/.well-known/search?q=onboarding`),
      load,
    );

    expect(answer.status).toBe(200);
    expect(await answer.text()).toContain('# Search results for: "onboarding"');
  });

  it("does not read the archive when there is nothing to search for", async () => {
    let loaded = false;
    const answer = await answerSearch(new Request(`${ORIGIN}/.well-known/search`), async () => {
      loaded = true;
      return { posts };
    });

    expect(answer.status).toBe(400);
    expect(loaded).toBe(false);
  });
});

describe("the preflight", () => {
  it("names the method the router does not, and the headers a browser tool sends", () => {
    const answer = searchOptions();

    expect(answer.status).toBe(204);
    expect(answer.headers.get("access-control-allow-methods")).toBe("GET, HEAD, QUERY, OPTIONS");
    expect(answer.headers.get("access-control-allow-headers")).toContain("content-type");
    expect(answer.headers.get("allow")).toBe("GET, HEAD, QUERY, OPTIONS");
  });
});

describe("answering safely", () => {
  it("refuses a body that is not a query instead of reading it", async () => {
    const answer = await answerSearch(query("x".repeat(9_000), "text/plain"), load);

    expect(answer.status).toBe(413);
    expect(answer.headers.get("cache-control")).toBe("no-store");
    expect(await answer.text()).toContain("# Search body too long");
  });

  it("answers 304 to a reader that already holds the answer", async () => {
    const first = await answerSearch(query("onboarding", "text/plain"), load);
    const etag = first.headers.get("etag");

    expect(etag).toMatch(/^W\/"/);
    const again = await answerSearch(
      new Request(`${ORIGIN}/.well-known/search`, {
        method: "QUERY",
        headers: { "content-type": "text/plain", "if-none-match": etag! },
        body: "onboarding",
      }),
      load,
    );
    expect(again.status).toBe(304);
    expect(again.headers.get("etag")).toBe(etag);
  });

  it("does not let a cache keep the mistake of a missing query", () => {
    expect(searchResponse("", posts, ORIGIN).headers.get("cache-control")).toBe("no-store");
  });
});

describe("advertising the endpoint", () => {
  it("names the same endpoint, method and documentation in the head and the front-matter", () => {
    const meta = Object.fromEntries(agentSearchMeta().map((entry) => [entry.name, entry.content]));
    const frontMatter = agentFrontMatter();

    expect(meta["agent:endpoint"]).toBe("https://tweetfolio.fyi/.well-known/search?q={query}");
    expect(meta["agent:method"]).toBe("GET");
    for (const key of ["instructions", "endpoint", "documentation"] as const) {
      expect(frontMatter).toContain(JSON.stringify(meta[`agent:${key}`]));
    }
    expect(frontMatter.startsWith("---\nagent:\n")).toBe(true);
    expect(frontMatter.endsWith("---\n\n")).toBe(true);
  });
});
