import { createFileRoute } from "@tanstack/react-router";

import { submitLink } from "@/lib/submission.server";
import { rememberSubmission } from "@/lib/submission-status.server";
import { submissionTokenPath } from "@/lib/submission-status";
import { statusId } from "@/lib/tweet-link";

/**
 * The submit sheet's one door, on this origin: the browser posts a link here, the server posts it
 * to the webhook, and the reader is told the answer the webhook gave.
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
        if (result.status !== 200) {
          return Response.json(result.body, {
            status: result.status,
            headers: { "cache-control": "no-store" },
          });
        }

        /* The webhook took it, so the record is worth keeping: from here the sender can read
         * what happened without an account. No store means no link, and the form still works. */
        const link = typeof body.link === "string" ? body.link.trim() : "";
        const token = await rememberSubmission(link, statusId(link));

        return Response.json(
          { ...result.body, ...(token ? { status: submissionTokenPath(token) } : {}) },
          { status: 200, headers: { "cache-control": "no-store" } },
        );
      },
    },
  },
});
