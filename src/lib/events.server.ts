/**
 * Interaction counts in D1: which filters, searches and sponsor slots earn their place.
 *
 * One row per day, event and label, incremented in place. That is a counter, not a log: no
 * reader, no session, no free text — the label is built from the event's own handful of
 * properties. Host logs rotate within days; these numbers are still there next month, which is
 * what a sponsor conversation and a curation decision need. Without a D1 binding the events go
 * to the host's log exactly as before, so nothing is lost in local dev.
 */
import { d1Binding, waitUntil, type D1Like } from "./bindings.server";

const TABLE = "events";
const LABEL_MAX = 160;
const VALUE_MAX = 40;

const dayKey = (now: Date) => now.toISOString().slice(0, 10);

let schema: Promise<void> | null = null;

/** The row a set of properties falls into: `slot=grid&tag=Type`. Order never matters. */
export function eventLabel(props: Record<string, string>): string {
  return Object.entries(props)
    .filter(([, value]) => value !== "")
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value.slice(0, VALUE_MAX)}`)
    .join("&")
    .slice(0, LABEL_MAX);
}

function ready(store: D1Like): Promise<void> {
  schema ??= store
    .prepare(
      `CREATE TABLE IF NOT EXISTS ${TABLE} (day TEXT NOT NULL, event TEXT NOT NULL, label TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (day, event, label))`,
    )
    .run()
    .then(() => undefined)
    .catch((error: unknown) => {
      schema = null;
      throw error;
    });
  return schema;
}

function logLine(event: string, props: Record<string, string>, now: Date): void {
  console.log(`[event] ${JSON.stringify({ event, props, at: now.toISOString() })}`);
}

/** Counts one interaction; never awaited by a handler, the reader is already on their way. */
export function recordEvent(event: string, props: Record<string, string>, now: Date = new Date()): void {
  const store = d1Binding(["DB", "TRENDING_DB"]);
  if (!store) {
    logLine(event, props, now);
    return;
  }
  const write = (async () => {
    await ready(store);
    await store
      .prepare(
        `INSERT INTO ${TABLE} (day, event, label, count) VALUES (?, ?, ?, 1) ON CONFLICT(day, event, label) DO UPDATE SET count = count + 1`,
      )
      .bind(dayKey(now), event, eventLabel(props))
      .run();
  })().catch((error: unknown) => {
    // A counter is not worth failing a page for; the line keeps the event findable in the log.
    console.error("events: could not count the interaction", error);
    logLine(event, props, now);
  });
  waitUntil(write);
}
