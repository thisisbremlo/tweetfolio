import { createFileRoute } from "@tanstack/react-router";

import { parseSearch } from "@/lib/filters";
import { searchResponse } from "@/lib/site-search";
import { fetchTweets } from "@/lib/tweets.server";

/**
 * The site's search, for an agent that would rather ask than crawl. Keyword only, on the ranking
 * the wall uses; the query is read through the archive's own parser, so a term too long or oddly
 * spaced is answered the way the page would answer it.
 *
 * The origin comes from the request rather than from the configured address, so the links in the
 * answer point at the host the agent actually reached — including a preview.
 */
export const Route = createFileRoute("/.well-known/search")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const query = parseSearch({ q: url.searchParams.get("q") ?? "" }).q ?? "";
        const posts = query ? (await fetchTweets()).tweets : [];
        return searchResponse(query, posts, url.origin);
      },
    },
  },
});
