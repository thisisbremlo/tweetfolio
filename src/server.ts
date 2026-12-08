import "./lib/error-capture";

import { prefersMarkdown } from "./lib/accept";
import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { htmlToMarkdown } from "./lib/html-to-markdown";
import { GROUNDING_PATH } from "./lib/site-facts";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

/**
 * Agent discovery, per RFC 8288: the homepage's answer names the one document that describes this
 * site, so a machine reading the front page does not have to infer what it is from the markup.
 *
 * One link, to a page that really exists. The sitemap is not repeated here: robots.txt already
 * points at it, and "describedby" is a claim about a description, which a list of URLs is not.
 * The fact sheet is exactly that description — for a reader and, through its JSON-LD, for a
 * machine.
 *
 * Only the homepage carries it: the same link on every page would say nothing new, and the agent
 * looking for it only asks the front door.
 */
const DISCOVERY_LINK = `<${GROUNDING_PATH}>; rel="describedby"; type="text/html"`;

/**
 * The homepage's HTML answer, with the discovery link on it; anything else is handed back
 * untouched. A response this app built has mutable headers, so the answer is amended in place
 * rather than rebuilt around its body.
 */
function withDiscoveryLinks(request: Request, response: Response): Response {
  if (new URL(request.url).pathname !== "/" || response.status !== 200) return response;
  if (!(response.headers.get("content-type") ?? "").includes("text/html")) return response;
  response.headers.append("link", DISCOVERY_LINK);
  return response;
}

/**
 * The same request, asking for the page's own form. The router renders HTML and answers 406 to
 * anything else, so the page is rendered as HTML and converted afterwards, not instead.
 */
function asHtmlRequest(request: Request): Request {
  const headers = new Headers(request.headers);
  headers.set("accept", "text/html");
  /* Built from its parts rather than copied from the original: a Request cloned across the dev
   * server's own Request class throws on the first read. Only ever used for GET. */
  return new Request(request.url, { method: request.method, headers, signal: request.signal });
}

/**
 * The page as Markdown, for the reader that asked for it. A page that is missing or broken is
 * converted too, with its own status: an agent that followed a dead link or hit a failed render
 * should read the same 404 or 500 a browser sees instead of falling back to parsing HTML. `Vary` keeps a cache from handing the
 * markdown to a browser, and the token count is the estimate the convention carries — four
 * characters to a token — so an agent can budget before it reads.
 */
async function asMarkdown(response: Response): Promise<Response> {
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

// Hosting compresses every response at the edge. Never compress a body (gzip, brotli,
// CompressionStream) or set content-encoding here or in a server route: the body gets encoded
// twice and renders garbled.
export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    /* Read before anything can fail: an answer to a failed render is still an answer, and it
     * should come in the form the request asked for like every other one. */
    const markdown = request.method === "GET" && prefersMarkdown(request.headers.get("accept"));
    try {
      const handler = await getServerEntry();
      const response = await handler.fetch(markdown ? asHtmlRequest(request) : request, env, ctx);
      const answer = withDiscoveryLinks(request, await normalizeCatastrophicSsrResponse(response));
      return markdown ? await asMarkdown(answer) : answer;
    } catch (error) {
      console.error(error);
      const page = new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
      return markdown ? await asMarkdown(page) : page;
    }
  },
};
