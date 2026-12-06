/**
 * The picture a sponsor's tile shows, fetched here and handed out from our own origin.
 *
 * The first choice is the card the site already publishes for link previews (og:image, then the
 * Next convention that serves one without naming it). A site with no card gets a 16:9 screenshot
 * of its first screen from a rendering service — a Worker cannot run a browser. Either way the
 * bytes come through this module, so a visitor's address never reaches the third party.
 *
 * When neither works, the tile is not left empty and the favicon is not cropped into it: the route
 * answers with a plate of the card's own shape, the sponsor's mark centred on the site's card grey.
 * That outcome is remembered for a few minutes rather than for hours, so one unreadable site is not
 * paid for by every visitor, and the next attempt still happens soon.
 */
const CARD_MS = 6 * 60 * 60_000;
const PLATE_MS = 10 * 60_000;
const CARD_MAX_AGE = 604_800;
const PLATE_MAX_AGE = 600;
const FETCH_TIMEOUT_MS = 4_000;
/** A card is a thumbnail, not a photograph: anything past this is not worth proxying. */
const MAX_BYTES = 4 * 1024 * 1024;
/** Where a Next app's og image lives when the head does not advertise it. */
const CARD_PATHS = ["/opengraph-image.png", "/opengraph-image"] as const;
/** The rendering service that screenshots a page and crops its first screen to 16:9. */
const SHOT_BASE = "https://image.thum.io/get/width/1200/crop/675/noanimate";
/** The plate's shape, the mark's lane on it, and the ground it sits on. */
const PLATE = { width: 1200, height: 675, mark: 200, ink: "#1b1b1b" } as const;

export type SponsorImage = {
  body: ArrayBuffer | string;
  type: string;
  /** How long the answer may be cached, in seconds: short for a plate, a week for a card. */
  maxAge: number;
};

const memory = new Map<string, { at: number; ttl: number; image: SponsorImage }>();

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
  // A Next app serves its card at a fixed address without naming it in the head. Only the header
  // is read; the picture itself is fetched once, by imageBytes.
  for (const path of CARD_PATHS) {
    const probe = await get(origin + path);
    if (!probe) continue;
    await probe.body?.cancel().catch(() => {});
    if ((probe.headers.get("content-type") ?? "").startsWith("image/")) return origin + path;
  }
  return null;
}

/** The bytes of an image address, or null when it is not an image we can serve. */
async function imageBytes(url: string): Promise<{ body: ArrayBuffer; type: string } | null> {
  const response = await get(url);
  if (!response) return null;
  const type = response.headers.get("content-type") ?? "";
  if (!type.startsWith("image/")) return null;
  const body = await response.arrayBuffer();
  if (body.byteLength === 0 || body.byteLength > MAX_BYTES) return null;
  return { body, type };
}

/** The card of a sponsor's page: their own preview image, else a screenshot of their first screen. */
async function loadCard(pageUrl: string): Promise<{ body: ArrayBuffer; type: string } | null> {
  const source = (await cardSource(pageUrl)) ?? screenshotFor(pageUrl);
  return source ? imageBytes(source) : null;
}

/** Up to two letters, for the plate of a sponsor whose icon cannot be read either. */
function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length > 1) return `${words[0]?.[0] ?? ""}${words[1]?.[0] ?? ""}`.toUpperCase();
  return (words[0]?.slice(0, 1) ?? "?").toUpperCase();
}

/**
 * A card-shaped plate for a sponsor we cannot draw: their mark centred on the site's ground, or,
 * if even the icon cannot be read, their initials. Deliberate, and never a cropped square.
 */
async function plate(sponsor: { name: string; icon: string }, origin: string): Promise<string> {
  const x = (PLATE.width - PLATE.mark) / 2;
  const y = (PLATE.height - PLATE.mark) / 2;
  const frame = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${PLATE.width}" height="${PLATE.height}" viewBox="0 0 ${PLATE.width} ${PLATE.height}">`,
    `<rect width="${PLATE.width}" height="${PLATE.height}" fill="${PLATE.ink}"/>`,
  ];

  const response = await get(new URL(sponsor.icon, origin).toString());
  const bytes = response ? new Uint8Array(await response.arrayBuffer()) : new Uint8Array();
  if (bytes.byteLength > 0) {
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    const type = response?.headers.get("content-type") ?? "image/png";
    frame.push(
      `<image x="${x}" y="${y}" width="${PLATE.mark}" height="${PLATE.mark}" href="data:${type};base64,${btoa(binary)}"/>`,
    );
  } else {
    frame.push(
      `<text x="${PLATE.width / 2}" y="${y + PLATE.mark / 2}" text-anchor="middle" dominant-baseline="central" font-family="system-ui, sans-serif" font-size="300" font-weight="600" fill="#e6e6e6">${initials(sponsor.name)}</text>`,
    );
  }
  frame.push("</svg>");
  return frame.join("");
}

/**
 * The image for a sponsor's tile: their card, or a plate when there is no card to be had. A card is
 * remembered for hours, a plate only for minutes, so an unreadable site costs one attempt instead
 * of one per visitor and still gets another chance soon.
 */
export async function sponsorImage(sponsor: { name: string; url: string; icon: string }, origin: string): Promise<SponsorImage> {
  const remembered = memory.get(sponsor.name);
  if (remembered && Date.now() - remembered.at < remembered.ttl) return remembered.image;

  const card = await loadCard(sponsor.url);
  const image: SponsorImage = card
    ? { body: card.body, type: card.type, maxAge: CARD_MAX_AGE }
    : { body: await plate(sponsor, origin), type: "image/svg+xml; charset=utf-8", maxAge: PLATE_MAX_AGE };

  memory.set(sponsor.name, { at: Date.now(), ttl: card ? CARD_MS : PLATE_MS, image });
  return image;
}
