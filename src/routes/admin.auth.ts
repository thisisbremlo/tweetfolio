import { createFileRoute } from "@tanstack/react-router";

import {
  ADMIN_LOGIN,
  authorizeUrl,
  cookieValue,
  exchangeCode,
  githubLogin,
  issueSession,
  sessionCookie,
} from "@/lib/admin-auth.server";

/**
 * The OAuth round-trip: `/admin/auth` starts it, and the callback lands on the same address, so
 * the only URL to register with GitHub is this one. Anything that is not the owner's login is
 * refused here, before a session exists.
 */
export const Route = createFileRoute("/admin/auth")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const redirectUri = `${url.origin}/admin/auth`;
        const code = url.searchParams.get("code");

        if (!code) {
          const clientId = process.env["GITHUB_CLIENT_ID"];
          if (!clientId) return new Response("GITHUB_CLIENT_ID is not set", { status: 500 });
          if (await cookieValue(request.headers.get("cookie"))) {
            // Already signed in: a fresh round-trip would only ask GitHub again.
            const existing = cookieValue(request.headers.get("cookie"));
            const { verifySession } = await import("@/lib/admin-auth.server");
            if (await verifySession(existing)) return Response.redirect(`${url.origin}/admin`, 302);
          }
          return Response.redirect(authorizeUrl(clientId, redirectUri), 302);
        }

        try {
          const token = await exchangeCode(code, redirectUri);
          const login = await githubLogin(token);
          if (login !== ADMIN_LOGIN) {
            return Response.redirect(`${url.origin}/admin?error=not-allowed`, 302);
          }
          const session = await issueSession();
          return new Response(null, {
            status: 302,
            headers: { location: `${url.origin}/admin`, "set-cookie": sessionCookie(session) },
          });
        } catch (error) {
          console.error("admin auth:", error);
          return Response.redirect(`${url.origin}/admin?error=sign-in-failed`, 302);
        }
      },
    },
  },
});
