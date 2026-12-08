import { createFileRoute } from "@tanstack/react-router";

import { llmsTxt } from "@/lib/crawl";

/** A file, not a page: one flat map of the site for the reader that starts with `llms.txt`. The
 *  addresses come from the request, so a preview names itself rather than the published host. */
export const Route = createFileRoute("/llms.txt")({
  server: {
    handlers: {
      GET: ({ request }) =>
        new Response(llmsTxt(new URL(request.url).origin), {
          headers: {
            "content-type": "text/plain; charset=utf-8",
            "cache-control": "public, max-age=3600",
          },
        }),
    },
  },
});
