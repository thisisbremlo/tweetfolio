import { createFileRoute } from "@tanstack/react-router";

import { cookieValue, sessionCookie, verifySession } from "@/lib/admin-auth.server";
import { dataSource, fillPreview, pendingRows, publish } from "@/lib/publish.server";

/**
 * The admin page's only door: it says whether the visitor is signed in, publishes one pasted
 * link, and works through the rows that have no card yet. Every answer is JSON, and every write
 * needs a signed session — the page itself holds no authority.
 *
 * A POST must come from this origin: the session cookie is SameSite=Lax, and this check means a
 * form on someone else's page cannot publish into the archive either.
 */
export const Route = createFileRoute("/admin/api")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const signedIn = await verifySession(cookieValue(request.headers.get("cookie")));
        const headers = { "cache-control": "no-store" };
        if (!signedIn) return Response.json({ signedIn }, { headers });
        /* The form offers the categories and tags the data source actually has, so the page never
         * invents an option Notion would refuse. A schema that cannot be read leaves the form
         * without them rather than without a form. */
        try {
          const source = await dataSource();
          return Response.json(
            { signedIn, categories: source.options.categories, tags: source.options.tags },
            { headers },
          );
        } catch (error) {
          return Response.json(
            {
              signedIn,
              categories: [],
              tags: [],
              optionsError: error instanceof Error ? error.message : String(error),
            },
            { headers },
          );
        }
      },

      POST: async ({ request }) => {
        const url = new URL(request.url);
        const origin = request.headers.get("origin");
        if (origin && origin !== url.origin) {
          return Response.json({ error: "Cross-origin request refused." }, { status: 403 });
        }
        if (!(await verifySession(cookieValue(request.headers.get("cookie"))))) {
          return Response.json({ error: "Not signed in." }, { status: 401 });
        }

        let body: {
          action?: string;
          link?: string;
          limit?: number;
          category?: unknown;
          tags?: unknown;
        };
        try {
          body = (await request.json()) as typeof body;
        } catch {
          return Response.json({ error: "Expected JSON." }, { status: 400 });
        }

        try {
          if (body.action === "add") {
            if (!body.link) return Response.json({ error: "Paste a post link." }, { status: 400 });
            const category =
              typeof body.category === "string" && body.category.trim()
                ? body.category.trim()
                : undefined;
            const tags = Array.isArray(body.tags)
              ? body.tags.filter((tag): tag is string => typeof tag === "string").slice(0, 20)
              : undefined;
            return Response.json(
              { published: await publish(body.link, { category, tags }) },
              { headers: { "cache-control": "no-store" } },
            );
          }

          if (body.action === "fill") {
            // Five per click: each one is a preview request, a download, an upload and a Notion
            // write — four requests, so a click stays far below the invocation's budget.
            const limit = Math.min(Math.max(Number(body.limit ?? 5) || 5, 1), 10);
            const rows = await pendingRows(limit);
            const done: string[] = [];
            const failed: { id: string; reason: string }[] = [];
            // Summed across the batch, so the page can say how much work the click really was —
            // the same way the single-publish message does.
            let files = 0;
            let commits = 0;
            for (const row of rows) {
              try {
                const result = await fillPreview(row);
                files += result.files;
                commits += result.commits;
                done.push(row.id);
              } catch (error) {
                failed.push({
                  id: row.id,
                  reason: error instanceof Error ? error.message : String(error),
                });
              }
            }
            return Response.json(
              { filled: done, failed, pending: rows.length, files, commits },
              { headers: { "cache-control": "no-store" } },
            );
          }

          if (body.action === "logout") {
            return Response.json(
              { signedIn: false },
              {
                headers: { "set-cookie": sessionCookie(null), "cache-control": "no-store" },
              },
            );
          }

          return Response.json({ error: "Unknown action." }, { status: 400 });
        } catch (error) {
          console.error("admin api:", error);
          const message = error instanceof Error ? error.message : String(error);
          return Response.json({ error: message }, { status: 500 });
        }
      },
    },
  },
});
