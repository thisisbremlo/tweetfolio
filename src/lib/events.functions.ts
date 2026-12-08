import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { recordEvent } from "./events.server";

const eventSchema = z.object({
  event: z.enum([
    "filter",
    "search",
    /* The die, and which post it landed on: a clear signal that a post is worth a second look. */
    "roll",
    "post_click",
    /* A card was taken away as embed code: the archive is being quoted somewhere else. */
    "embed_copy",
    "sponsor_click",
    /* The sponsor sheet: opened, mail client asked for, address copied. The last two are the
       pair the sheet exists for, so they are worth counting separately. */
    "sponsor_open",
    "sponsor_mail",
    "sponsor_copy",
    "submit_open",
    "submit_send",
  ]),
  props: z.record(z.string(), z.string().max(80)).default({}),
});

export type TelemetryEvent = z.infer<typeof eventSchema>;

/**
 * Curation signal without surveillance: each interaction becomes one counter row in D1 (or one
 * JSON line in the hosting logs when no database is bound). No cookies, no user or session ids,
 * no third-party script, and the only search detail recorded is how many characters were typed.
 */
export const logEvent = createServerFn({ method: "POST" })
  .validator((input: unknown) => eventSchema.parse(input))
  .handler(async ({ data }) => {
    recordEvent(data.event, data.props);
    return { ok: true };
  });
