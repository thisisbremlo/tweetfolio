import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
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

// Hosting compresses every response at the edge. Never compress a body (gzip, brotli,
// CompressionStream) or set content-encoding here or in a server route: the body gets encoded
// twice and renders garbled.
export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return withDiscoveryLinks(request, await normalizeCatastrophicSsrResponse(response));
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
