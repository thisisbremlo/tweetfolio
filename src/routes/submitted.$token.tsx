import { createFileRoute, Link } from "@tanstack/react-router";

import { SITE_NAME } from "@/lib/seo";
import { lookupSubmission } from "@/lib/submission-lookup.functions";
import { submissionDateLabel } from "@/lib/submission-status";

/**
 * What happened to a submitted link, for the person who sent it. The address is the token: no
 * account, no email — whoever holds the link can read the one entry it names, and it stops
 * working when the record expires.
 */
export const Route = createFileRoute("/submitted/$token")({
  head: () => ({
    meta: [
      { title: `Submission status — ${SITE_NAME}` },
      { name: "description", content: "What happened to the link you sent to the archive." },
      { name: "robots", content: "noindex" },
    ],
    links: [],
  }),
  loader: async ({ params }) => lookupSubmission({ data: { token: params.token } }),
  component: SubmittedPage,
});

const PILL =
  "inline-flex items-center gap-1 rounded-md bg-muted px-2.5 py-1 text-xs font-bold text-foreground transition hover:bg-foreground/12";

const LINK =
  "text-foreground underline decoration-foreground decoration-dotted decoration-[1.5px] underline-offset-[3px] transition-colors hover:text-[color:var(--link-hover)] hover:decoration-current";

const COPY = {
  unknown: {
    title: "This link is unknown",
    body: "The address may have expired — a submission link lasts 30 days — or it was not made here. You can send the post again from the archive.",
  },
  waiting: {
    title: "Your link is in the queue",
    body: "A person looks at every suggestion by hand, so it can take a few days. Nothing is published automatically.",
  },
  unused: {
    title: "Your link was not added",
    body: "It arrived and was looked at, but it is not part of the archive. Most posts that are not added are simply not a fit, not a mistake.",
  },
  "in-archive": {
    title: "Your link is in the archive",
    body: "The card is on the wall.",
  },
} as const;

function SubmittedPage() {
  const lookup = Route.useLoaderData();
  const state = lookup.known ? lookup.state : "unknown";
  const copy = COPY[state];

  return (
    <div className="min-h-screen bg-background text-[15px] text-muted-foreground">
      <div className="mx-auto w-full max-w-[560px] px-4 py-12 sm:py-16">
        <Link to="/" className={PILL}>
          ← Back to the archive
        </Link>

        <h1 className="mt-8 text-2xl leading-tight font-medium text-foreground">{copy.title}</h1>
        <p className="mt-3 leading-relaxed">{copy.body}</p>

        {lookup.known ? (
          <div className="mt-6">
            <p className="break-all rounded-lg bg-card px-3 py-2 text-[13px] text-foreground">
              {lookup.link}
            </p>
            <p className="mt-2 text-xs">Sent on {submissionDateLabel(lookup.at)}.</p>
            {lookup.state === "in-archive" && lookup.id ? (
              <p className="mt-4">
                <a href={`/#post-${lookup.id}`} className={LINK}>
                  See the card on the wall
                </a>
              </p>
            ) : null}
          </div>
        ) : null}

        <p className="mt-10 border-t border-border/70 pt-5 text-sm">
          <Link to="/" className={LINK}>
            The archive
          </Link>{" "}
          · {SITE_NAME}
        </p>
      </div>
    </div>
  );
}
