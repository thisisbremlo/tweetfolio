import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const eventSchema = z.object({
  event: z.enum(["filter", "search", "post_click", "sponsor_click", "submit_open", "submit_send"]),
  props: z.record(z.string(), z.string().max(80)).default({}),
});

export type TelemetryEvent = z.infer<typeof eventSchema>;

/**
 * Curation signal without surveillance: each interaction becomes one JSON line in the
 * hosting logs. No cookies, no user or session ids, no third-party script, and the only
 * search detail recorded is how many characters were typed.
 */
export const logEvent = createServerFn({ method: "POST" })
  .validator((input: unknown) => eventSchema.parse(input))
  .handler(async ({ data }) => {
    console.log(`[event] ${JSON.stringify({ ...data, at: new Date().toISOString() })}`);
    return { ok: true };
  });
