/**
 * Interaction counts as one line per interaction, in the host's log.
 *
 * Which filters, searches and sponsor slots earn their place is worth knowing, and one log line
 * answers it without a database: the event, its properties and the timestamp. Host logs rotate,
 * so this is a near-term signal rather than a report to quote a quarter later — the trade is
 * deliberate, because the alternative was a D1 database kept for three counters. No reader, no
 * session and no free text is written: the label is built from the event's own handful of values.
 */

const LABEL_MAX = 160;
const VALUE_MAX = 40;

/** The row a set of properties falls into: `slot=grid&tag=Type`. Order never matters. */
export function eventLabel(props: Record<string, string>): string {
  return Object.entries(props)
    .filter(([, value]) => value !== "")
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value.slice(0, VALUE_MAX)}`)
    .join("&")
    .slice(0, LABEL_MAX);
}

/** Counts one interaction; never awaited by a handler, the reader is already on their way. */
export function recordEvent(
  event: string,
  props: Record<string, string>,
  now: Date = new Date(),
): void {
  console.log(`[event] ${JSON.stringify({ event, props, at: now.toISOString() })}`);
}
