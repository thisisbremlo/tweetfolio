import { createFileRoute } from "@tanstack/react-router";

import { sponsorImage } from "@/lib/sponsor-card.server";
import { sponsorBySlug } from "@/lib/sponsors";

/**
 * The sponsor card as an image, from our own address: the page never points a reader's browser
 * at somebody else's renderer. A real card is cached at the edge for a week; a plate — the
 * sponsor's mark on our own ground, for a site we cannot draw — only for minutes, so the next
 * visitor asks again.
 */
export const Route = createFileRoute("/sponsor-card/$slug")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const sponsor = sponsorBySlug(params.slug);
        if (!sponsor) return new Response("Not found", { status: 404 });

        const image = await sponsorImage(sponsor, new URL(request.url).origin);
        return new Response(image.body, {
          headers: {
            "content-type": image.type,
            "cache-control": `public, max-age=${image.maxAge}, s-maxage=${image.maxAge}`,
          },
        });
      },
    },
  },
});
