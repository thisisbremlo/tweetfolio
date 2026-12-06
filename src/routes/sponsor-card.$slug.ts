import { createFileRoute } from "@tanstack/react-router";

import { cardFor } from "@/lib/sponsor-card.server";
import { sponsorBySlug } from "@/lib/sponsors";

/**
 * The sponsor card as an image, from our own address: the page never points a reader's browser
 * at somebody else's renderer. The bytes are cached at the edge for a week, so one request per
 * card per week reaches the origin. A sponsor we cannot draw (no card, service down) is sent to
 * their icon instead — briefly cached, so the tile tries again soon.
 */
export const Route = createFileRoute("/sponsor-card/$slug")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const sponsor = sponsorBySlug(params.slug);
        if (!sponsor) return new Response("Not found", { status: 404 });

        const card = await cardFor(sponsor.url);
        if (!card) {
          return new Response(null, {
            status: 302,
            headers: { location: sponsor.icon, "cache-control": "public, max-age=300" },
          });
        }

        return new Response(card.body, {
          headers: {
            "content-type": card.type,
            "cache-control": "public, max-age=3600, s-maxage=604800, stale-while-revalidate=86400",
          },
        });
      },
    },
  },
});
