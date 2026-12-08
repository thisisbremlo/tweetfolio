import { createFileRoute } from "@tanstack/react-router";

import { skillMarkdown } from "@/lib/agent-skills";
import { conditional, weakEtag } from "@/lib/http-cache";

/** The artifact the index points at, served byte for byte as the text its digest is taken from,
 *  with a tag a client can ask again with. */
export const Route = createFileRoute("/.well-known/agent-skills/tweetfolio/SKILL.md")({
  server: {
    handlers: {
      GET: ({ request }) => {
        const text = skillMarkdown();
        const answer = new Response(text, {
          headers: {
            "content-type": "text/markdown; charset=utf-8",
            "cache-control": "public, max-age=3600",
            etag: weakEtag(text),
          },
        });
        return conditional(answer, request);
      },
    },
  },
});
