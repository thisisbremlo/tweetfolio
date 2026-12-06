import { createFileRoute } from "@tanstack/react-router";

import { sitemapXml } from "@/lib/crawl";

/** A file, not a page: the handler answers the whole request, which is why this route has no
 *  component. The origin comes from the request so the file is right on every host the site is
 *  served from, including a preview. */
export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: ({ request }) =>
        new Response(sitemapXml(new URL(request.url).origin), {
          headers: {
            "content-type": "application/xml; charset=utf-8",
            "cache-control": "public, max-age=3600",
          },
        }),
    },
  },
});
