import { createFileRoute } from "@tanstack/react-router";

import { answerSiteSearch } from "@/lib/search.server";

/**
 * The site's search, for an agent that would rather ask than crawl. Keyword only, on the ranking
 * the wall uses; the query is read through the archive's own parser, so a term too long or oddly
 * spaced is answered the way the page would answer it.
 *
 * The origin comes from the request rather than from the configured address, so the links in the
 * answer point at the host the agent actually reached — including a preview.
 *
 * `GET` is routed here, `QUERY` in the server entry: the router's handler map knows the standard
 * methods and nothing else, and an unknown one would be answered before this file is reached.
 */
export const Route = createFileRoute("/.well-known/search")({
  server: {
    handlers: {
      GET: ({ request }) => answerSiteSearch(request),
    },
  },
});
