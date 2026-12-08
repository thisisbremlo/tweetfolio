import { htmlToMarkdown } from "./html-to-markdown";

/**
 * The page as Markdown, for the reader that asked for it. A page that is missing or broken is
 * converted too, with its own status: an agent that followed a dead link or hit a failed render
 * should read the same 404 or 500 a browser sees instead of falling back to parsing HTML. `Vary` keeps a cache from handing the
 * markdown to a browser, and the token count is the estimate the convention carries — four
 * characters to a token — so an agent can budget before it reads.
 */
export async function asMarkdown(response: Response): Promise<Response> {
  if (response.status !== 200 && response.status !== 404 && response.status !== 500)
    return response;
  if (!(response.headers.get("content-type") ?? "").includes("text/html")) return response;
  const markdown = htmlToMarkdown(await response.text());
  const headers = new Headers(response.headers);
  headers.set("content-type", "text/markdown; charset=utf-8");
  headers.delete("content-length");
  headers.set("x-markdown-tokens", String(Math.ceil(markdown.length / 4)));
  const vary = headers.get("vary");
  headers.set("vary", vary && !/accept/i.test(vary) ? `${vary}, Accept` : "Accept");
  return new Response(markdown, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
