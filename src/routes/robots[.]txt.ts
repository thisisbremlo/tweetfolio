import { createFileRoute } from "@tanstack/react-router";

import { robotsTxt } from "@/lib/crawl";

/** Served rather than kept in public/, because the Sitemap: line has to name the host the reader
 *  arrived at and a static file cannot know it. The static copy is gone, so nothing shadows this. */
export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: ({ request }) =>
        new Response(robotsTxt(new URL(request.url).origin), {
          headers: {
            "content-type": "text/plain; charset=utf-8",
            "cache-control": "public, max-age=3600",
          },
        }),
    },
  },
});
