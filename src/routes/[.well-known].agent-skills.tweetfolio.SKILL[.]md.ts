import { createFileRoute } from "@tanstack/react-router";

import { skillMarkdown } from "@/lib/agent-skills";

/** The artifact the index points at, served byte for byte as the text its digest is taken from. */
export const Route = createFileRoute("/.well-known/agent-skills/tweetfolio/SKILL.md")({
  server: {
    handlers: {
      GET: async () =>
        new Response(skillMarkdown(), {
          headers: {
            "content-type": "text/markdown; charset=utf-8",
            "cache-control": "public, max-age=3600",
          },
        }),
    },
  },
});
