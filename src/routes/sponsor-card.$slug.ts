import { createFileRoute } from "@tanstack/react-router";

import { cardFor } from "@/lib/sponsor-card.server";
import { sponsorBySlug, type Sponsor } from "@/lib/sponsors";

/** The card's own shape, and the mark's lane on it. */
const CARD = { width: 1200, height: 675, mark: 200 } as const;
/** Card ground, the same grey the site's cards sit on. */
const PLATE_INK = "#1b1b1b";

/**
 * The deliberate version of "this sponsor has no card": their own mark, centred on the site's
 * ground, drawn as an SVG. Redirecting to the square favicon instead would have the tile crop it
 * to 16:9 — a broken-looking fragment of somebody's logo, which is worse than a plain plate.
 */
async function iconPlate(sponsor: Sponsor, origin: string): Promise<string | null> {
  const response = await fetch(new URL(sponsor.icon, origin)).catch(() => null);
  if (!response?.ok) return null;
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength === 0) return null;
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);

  const x = (CARD.width - CARD.mark) / 2;
  const y = (CARD.height - CARD.mark) / 2;
  const type = response.headers.get("content-type") ?? "image/png";
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD.width}" height="${CARD.height}" viewBox="0 0 ${CARD.width} ${CARD.height}">`,
    `<rect width="${CARD.width}" height="${CARD.height}" fill="${PLATE_INK}"/>`,
    `<image x="${x}" y="${y}" width="${CARD.mark}" height="${CARD.mark}" href="data:${type};base64,${btoa(binary)}"/>`,
    "</svg>",
  ].join("");
}

/**
 * The sponsor card as an image, from our own address: the page never points a reader's browser
 * at somebody else's renderer. The bytes are cached at the edge for a week, so one request per
 * card per week reaches the origin. A sponsor we cannot draw (no card, service down) gets a plate
 * with their mark instead, cached for an hour so the next visit tries again.
 */
export const Route = createFileRoute("/sponsor-card/$slug")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const sponsor = sponsorBySlug(params.slug);
        if (!sponsor) return new Response("Not found", { status: 404 });

        const card = await cardFor(sponsor.url);
        if (card) {
          return new Response(card.body, {
            headers: {
              "content-type": card.type,
              "cache-control": "public, max-age=3600, s-maxage=604800, stale-while-revalidate=86400",
            },
          });
        }

        const plate = await iconPlate(sponsor, new URL(request.url).origin);
        if (plate) {
          return new Response(plate, {
            headers: {
              "content-type": "image/svg+xml; charset=utf-8",
              "cache-control": "public, max-age=300, s-maxage=3600",
            },
          });
        }

        // Nothing to draw from: the mark itself, for a client that can only follow a redirect.
        return new Response(null, {
          status: 302,
          headers: { location: sponsor.icon, "cache-control": "public, max-age=60" },
        });
      },
    },
  },
});
