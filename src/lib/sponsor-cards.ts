/**
 * Reading a sponsor's own preview card, shared by the snapshot script.
 *
 * The site does not ask anyone for this at request time: `bun run sponsors:cards` writes the card
 * into public/sponsors once, and the fan draws the file. What is left here is the part worth
 * testing on its own — finding the card in a page's head.
 */

/** Where a Next app serves its card without naming it in the head. */
export const NEXT_CARD_PATHS = ["/opengraph-image.png", "/opengraph-image"] as const;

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
