/**
 * A sponsor's own social card, read from their site.
 *
 * The fan shows a screen, not a logo, so the middle tile is filled with the sponsor's
 * og:image — the picture they already publish for link previews, which needs no artwork from
 * them and stays current when they redesign. Reading it means fetching their HTML, so the
 * answer is remembered: for a few hours in this instance, and for a week in KV where the host
 * bound a namespace. A site built with Next's file conventions serves a card without naming it
 * in the head, so that address is tried too; a site with no card at all gets a screenshot of its
 * own first screen, taken by a rendering service (a Worker cannot run a browser). Only when even
 * that is impossible does the tile fall back to the sponsor's icon.
 */
import { kvBinding, waitUntil } from "./bindings.server";

/** One key per site: the answer is the card's URL, or "-" for "asked, there is none". */
const KEY_PREFIX = "og:v1:";
const NONE = "-";
const MEMORY_MS = 6 * 60 * 60_000;
const STORE_TTL_S = 7 * 24 * 60 * 60;
const FETCH_TIMEOUT_MS = 4_000;
/** Where a Next app's og image lives when the head does not advertise it. */
const CARD_PATHS = ["/opengraph-image.png", "/opengraph-image"] as const;
/**
 * The last resort: a rendering service that screenshots the page and hands back a 16:9 crop of
 * its first screen. Hotlinked rather than stored, because a Worker has nowhere to put a file
 * and the picture should follow the site when it changes.
 */
const SHOT_BASE = "https://image.thum.io/get/width/1200/crop/675/noanimate";
/** The card sits in the head, so only the start of the document is ever scanned. */
const HEAD_CHARS = 200_000;
/** The same namespace the archive cache and the click counter use. */
const KV_NAMES = ["ARCHIVE_KV", "CACHE_KV", "TRENDING_KV", "KV"] as const;

const memory = new Map<string, { at: number; image: string | null }>();

const META_TAG_RE = /<meta\s[^>]*>/gi;

function attr(tag: string, name: string): string | null {
  const match = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(["'])(.*?)\\1`, "i").exec(tag);
  return match?.[2]?.trim() ?? null;
}

/**
 * The og:image of an HTML document, resolved against the page's own address, because sites
 * publish it relative as often as absolute. Pure, so the parsing is testable on its own.
 */
export function parseOgImage(html: string, pageUrl: string): string | null {
  for (const tag of html.slice(0, HEAD_CHARS).match(META_TAG_RE) ?? []) {
    const name = attr(tag, "property") ?? attr(tag, "name");
    if (!name || !/^og:image(?::url)?$/i.test(name)) continue;
    const content = attr(tag, "content");
    if (!content) continue;
    try {
      const url = new URL(content, pageUrl);
      if (url.protocol !== "https:" && url.protocol !== "http:") continue;
      return url.toString();
    } catch {
      continue;
    }
  }
  return null;
}

/** The card at one of the conventional addresses, if the site serves one. */
async function conventionalCard(pageUrl: string): Promise<string | null> {
  let origin: string;
  try {
    origin = new URL(pageUrl).origin;
  } catch {
    return null;
  }
  for (const path of CARD_PATHS) {
    const candidate = origin + path;
    try {
      const response = await fetch(candidate, {
        headers: { accept: "image/*" },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      const type = response.headers.get("content-type") ?? "";
      if (response.ok && type.startsWith("image/")) {
        // Only the address is wanted, not the bytes.
        await response.body?.cancel().catch(() => {});
        return candidate;
      }
      await response.body?.cancel().catch(() => {});
    } catch {
      // An address that does not answer is simply not the card.
    }
  }
  return null;
}

async function fetchCard(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, {
      headers: { accept: "text/html,application/xhtml+xml" },
      redirect: "follow",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    if (!(response.headers.get("content-type") ?? "").includes("html")) return null;
    const html = await response.text();
    const page = response.url || url;
    return parseOgImage(html, page) ?? (await conventionalCard(page)) ?? screenshotFor(page);
  } catch (error) {
    // A sponsor's site being down, slow or bot-walled is not an error on our side: the rendering
    // service often gets in where we cannot, and the next visit asks again either way.
    console.error("og: could not read the card of", url, error);
    return screenshotFor(url);
  }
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

/** The card of `url`, or null when the site has none and no screenshot can be asked for. */
export async function ogImageFor(url: string, now = Date.now()): Promise<string | null> {
  const remembered = memory.get(url);
  if (remembered && now - remembered.at < MEMORY_MS) return remembered.image;

  const store = kvBinding(KV_NAMES);
  if (store) {
    try {
      const stored = await store.get(KEY_PREFIX + url);
      if (typeof stored === "string" && stored.length > 0) {
        const image = stored === NONE ? null : stored;
        memory.set(url, { at: now, image });
        return image;
      }
    } catch (error) {
      console.error("og: could not read the stored card of", url, error);
    }
  }

  const image = await fetchCard(url);
  memory.set(url, { at: now, image });
  if (store) {
    waitUntil(
      store.put(KEY_PREFIX + url, image ?? NONE, { expirationTtl: STORE_TTL_S }).catch((error: unknown) => {
        console.error("og: could not store the card of", url, error);
      }),
    );
  }
  return image;
}
