import { createFileRoute } from "@tanstack/react-router";

import { submitLink } from "@/lib/submission.server";

/**
 * The submit sheet's one door, on this origin: the browser posts a link here, the server posts it to
 * the webhook, and the reader is told the answer the webhook gave.
 *
 * Same-origin, like every other write on the site: a form on someone else's page has no business
 * filling the queue, and the check costs one header comparison.
 */
export const Route = createFileRoute("/submit.api")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const origin = request.headers.get("origin");
        if (origin && origin !== new URL(request.url).origin) {
          return Response.json({ error: "Cross-origin request refused." }, { status: 403 });
        }

        let body: { link?: unknown };
        try {
          body = (await request.json()) as { link?: unknown };
        } catch {
          return Response.json({ error: "Expected JSON." }, { status: 400 });
        }

        const result = await submitLink(body.link);
        return Response.json(result.body, {
          status: result.status,
          headers: { "cache-control": "no-store" },
        });
      },
    },
  },
});
