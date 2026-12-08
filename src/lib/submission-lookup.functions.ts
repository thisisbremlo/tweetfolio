import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { submissionState, type SubmissionState } from "./submission-status";
import { readSubmission } from "./submission-status.server";
import { fetchTweets } from "./tweets.server";

const tokenSchema = z.object({ token: z.string().max(64) });

/** What the page knows: nothing, or the record and how far it got. */
export type SubmissionLookup =
  | { known: false }
  | { known: true; state: SubmissionState; link: string; at: string; id: string | null };

/**
 * Reads one submission by its token. The archive is asked only after a record is found, so a
 * stranger's guessed address costs one empty KV read and no walk through the posts.
 */
export const lookupSubmission = createServerFn({ method: "GET" })
  .validator((input: unknown): { token: string } => tokenSchema.parse(input))
  .handler(async ({ data }): Promise<SubmissionLookup> => {
    const record = await readSubmission(data.token);
    if (!record) return { known: false };
    const archive = await fetchTweets();
    const ids = new Set(archive.tweets.map((post) => post.id));
    return {
      known: true,
      state: submissionState(record, ids),
      link: record.link,
      at: record.at,
      id: record.id,
    };
  });
