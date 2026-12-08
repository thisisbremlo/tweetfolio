import { createFileRoute } from "@tanstack/react-router";

import { feedXml } from "@/lib/feed";
import { fetchTweets } from "@/lib/tweets.server";

/** A file, not a page: the archive as RSS, drawn from the copy the wall already reads. */
export const Route = createFileRoute("/feed.xml")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const archive = await fetchTweets();
        return new Response(feedXml(new URL(request.url).origin, archive.tweets, archive.asOf), {
          headers: {
            "content-type": "application/rss+xml; charset=utf-8",
            "cache-control": "public, max-age=900",
          },
        });
      },
    },
  },
});
