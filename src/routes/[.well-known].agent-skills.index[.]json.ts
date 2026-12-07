import { createFileRoute } from "@tanstack/react-router";

import { agentSkillsIndex } from "@/lib/agent-skills";

/** The discovery index the Agent Skills RFC asks for. The dot in `.well-known` sits in brackets
 *  for the same reason as the one in `robots[.]txt`: outside them it would become a separator.
 *  HEAD comes with the router's GET answer, as it does for robots.txt. */
export const Route = createFileRoute("/.well-known/agent-skills/index.json")({
  server: {
    handlers: {
      GET: async () =>
        new Response(await agentSkillsIndex(), {
          headers: {
            "content-type": "application/json; charset=utf-8",
            "cache-control": "public, max-age=3600",
          },
        }),
    },
  },
});
