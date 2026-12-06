/**
 * The picture a sponsor's tile shows, fetched here and handed out from our own origin.
 *
 * The first choice is the card the site already publishes for link previews (og:image, then the
 * Next convention that serves one without naming it). A site with no card gets a 16:9 screenshot
 * of its first screen from a rendering service — a Worker cannot run a browser. Either way the
 * bytes come through this module, so a visitor's address never reaches the third party, the same
 * picture is not downloaded once per visitor, and a service outage costs the tile its card
 * rather than its picture: the route falls back to the sponsor's icon.
 *
 * Cached twice, without storage to keep: the response carries a long edge cache header, and this
 * instance holds the bytes in memory. A miss is not remembered — the next request tries again.
 */
const MEMORY_MS = 6 * 60 * 60_000;
const FETCH_TIMEOUT_MS = 4_000;
/** A card is a thumbnail, not a photograph: anything past this is not worth proxying. */
const MAX_BYTES = 4 * 1024 * 1024;
/** Where a Next app's og image lives when the head does not advertise it. */
const CARD_PATHS = ["/opengraph-image.png", "/opengraph-image"] as const;
/** The rendering service that screenshots a page and crops its first screen to 16:9. */
const SHOT_BASE = "https://image.thum.io/get/width/1200/crop/675/noanimate";

type Card = { body: ArrayBuffer; type: string };

const memory = new Map<string, { at: number; card: Card }>();

const META_TAG_RE = /<meta\s[^>]*>/gi;
const ATTR_RE = /([a-zA-Z:-]+)\s*=\s*(["'])(.*?)\2/g;

/** The attributes of a tag, lowercased by name: one pass, no regex per name. */
function attrs(tag: string): Record<string, string> {
  const found: Record<string, string> = {};
  for (const [, name, , value] of tag.matchAll(ATTR_RE)) {
    if (name && value !== undefined) found[name.toLowerCase()] = value;
  }
  return found;
}

/**
 * The og:image of an HTML document, resolved against the page's own address, because sites
 * publish it relative as often as absolute. Pure, so the parsing is testable on its own.
 */
export function parseOgImage(html: string, pageUrl: string): string | null {
  for (const tag of html.match(META_TAG_RE) ?? []) {
    const meta = attrs(tag);
    const name = meta["property"] ?? meta["name"];
    const content = meta["content"];
    if (!name || !content || !/^og:image(?::url)?$/i.test(name)) continue;
    try {
      const url = new URL(content, pageUrl);
      if (url.protocol === "https:" || url.protocol === "http:") return url.toString();
    } catch {
      continue;
    }
  }
  return null;
}

/**
 * A screenshot of the page's first screen, as an image address: the fallback for a sponsor who
 * publishes no card. Exported so the rule is testable without a network.
 */
export function screenshotFor(pageUrl: string): string | null {
  try {
    const url = new URL(pageUrl);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return `${SHOT_BASE}/${url.origin}${url.pathname}`;
  } catch {
    return null;
  }
}

async function get(url: string): Promise<Response | null> {
  try {
    const response = await fetch(url, {
      headers: { accept: "text/html,image/*" },
      redirect: "follow",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    return response.ok ? response : null;
  } catch {
    return null;
  }
}

/** The card a page advertises, or null when it advertises none we can find. */
async function cardSource(pageUrl: string): Promise<string | null> {
  const response = await get(pageUrl);
  if (!response) return null;
  if (!(response.headers.get("content-type") ?? "").includes("html")) return null;
  const page = response.url || pageUrl;
  const published = parseOgImage(await response.text(), page);

  if (published) return published;
  let origin: string;
  try {
    origin = new URL(page).origin;
  } catch {
    return null;
  }
  // A Next app serves its card at a fixed address without naming it in the head. Only the
  // header is read; the picture itself is fetched once, by imageBytes.
  for (const path of CARD_PATHS) {
    const probe = await get(origin + path);
    if (!probe) continue;
    await probe.body?.cancel().catch(() => {});
    if ((probe.headers.get("content-type") ?? "").startsWith("image/")) return origin + path;
  }
  return null;
}

/** The bytes of an image address, or null when it is not an image we can serve. */
async function imageBytes(url: string): Promise<Card | null> {
  const response = await get(url);
  if (!response) return null;
  const type = response.headers.get("content-type") ?? "";
  if (!type.startsWith("image/")) return null;
  const body = await response.arrayBuffer();
  if (body.byteLength === 0 || body.byteLength > MAX_BYTES) return null;
  return { body, type };
}

/** The card of a sponsor's page: their own preview image, else a screenshot of their first screen. */
export async function cardFor(pageUrl: string): Promise<Card | null> {
  const remembered = memory.get(pageUrl);
  if (remembered && Date.now() - remembered.at < MEMORY_MS) return remembered.card;

  const source = (await cardSource(pageUrl)) ?? screenshotFor(pageUrl);
  const card = source ? await imageBytes(source) : null;
  if (card) memory.set(pageUrl, { at: Date.now(), card });
  return card;
}

export type { Card };
