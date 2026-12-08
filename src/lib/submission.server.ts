/**
 * Submissions, made from our own origin.
 *
 * The sheet used to POST straight to the webhook. That made the endpoint's CORS headers the price of
 * a working form, and the fallback for a blocked answer re-sent the link as an opaque request — the
 * reader of that path could deliver the same submission twice and still be told it worked.
 *
 * Now the browser posts to /submit.api, this module makes the one call, and the answer is the real
 * one: a rejected link, a challenge, an upstream error or a timeout is reported as an error, never
 * as a thank-you.
 *
 * One thing to know about the endpoint: for clients that are not a browser it sits behind a
 * Cloudflare managed challenge, so a plain `fetch` gets `403` with `cf-mitigated: challenge`. That is
 * passed on as an error with its own message, because the fix for it is a WAF skip rule on the
 * endpoint's side, not something this code can work around.
 *
 * A second thing, learned the hard way: an answer with status 502 or 504 never reaches the reader.
 * Cloudflare reads those two as "the origin is down" and replaces the body with its own error page,
 * so the careful message would be thrown away. A refused or silent upstream is therefore reported as
 * 503, which passes through as written.
 */
import { isPostLink } from "./filters";

/* The service keeps every entry for a fixed window and then deletes it; the privacy policy, the
 * terms and the README state that window, and they all read the one constant. */
export { SUBMISSION_RETENTION_DAYS } from "./submission";

/** The one query string: where the submission came from. The channel is in the body, not repeated. */
export const SUBMIT_WEBHOOK = "https://grabby.savault.de/submit?source=https://tweetfolio.fyi";

/** The field the endpoint reads a link from. One place, so a different name is one edit. */
export const SUBMIT_FIELD = "url";

export type SubmissionResult = { status: number; body: { ok?: true; error?: string } };

export async function submitLink(raw: unknown): Promise<SubmissionResult> {
  const link = typeof raw === "string" ? raw.trim() : "";
  if (!isPostLink(link)) {
    return {
      status: 400,
      body: { error: "That doesn't look like a post link — try https://x.com/name/status/…" },
    };
  }

  let response: Response;
  try {
    response = await fetch(SUBMIT_WEBHOOK, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ [SUBMIT_FIELD]: link }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return { status: 503, body: { error: "The submission service did not answer in time." } };
  }

  if (response.ok) return { status: 200, body: { ok: true } };

  const challenged = response.headers.get("cf-mitigated") === "challenge";
  return {
    status: 503,
    body: {
      error: challenged
        ? "The submission service is refusing automated requests right now, so the link was not accepted."
        : `The submission service answered ${response.status}, so the link was not accepted.`,
    },
  };
}
