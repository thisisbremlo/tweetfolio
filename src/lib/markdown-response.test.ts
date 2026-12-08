import { describe, expect, it } from "vitest";

import { asMarkdown } from "@/lib/markdown-response";

const page = (status: number, heading: string, line: string) =>
  new Response(
    `<!doctype html><html><body><main><h1>${heading}</h1><p>${line}</p></main></body></html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8" } },
  );

const NOT_FOUND = page(404, "404", "Page not found");
const FAILED = page(500, "Something went wrong", "Try again in a moment");
const HOME = page(200, "tweetfolio", "Posts from the people who build the web");

describe("asMarkdown", () => {
  it("keeps the missing page's status", async () => {
    const answer = await asMarkdown(NOT_FOUND);

    expect(answer.status).toBe(404);
    expect(answer.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(answer.headers.get("vary")).toBe("Accept");
    expect(await answer.text()).toBe("# 404\n\nPage not found\n");
  });

  it("keeps the failed page's status", async () => {
    const answer = await asMarkdown(FAILED);

    expect(answer.status).toBe(500);
    expect(answer.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(await answer.text()).toBe("# Something went wrong\n\nTry again in a moment\n");
  });

  it("still converts a page that answered", async () => {
    const answer = await asMarkdown(HOME);

    expect(answer.status).toBe(200);
    expect(answer.headers.get("x-markdown-tokens")).toBe(
      String(Math.ceil((await answer.clone().text()).length / 4)),
    );
    expect(await answer.text()).toBe("# tweetfolio\n\nPosts from the people who build the web\n");
  });
});
