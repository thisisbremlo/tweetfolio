import { logEvent, type TelemetryEvent } from "./events.functions";

/** Fire-and-forget interaction log; never blocks or breaks the UI. */
export function track(event: TelemetryEvent["event"], props: Record<string, string> = {}) {
  if (typeof window === "undefined") return;
  void logEvent({ data: { event, props } }).catch(() => {});
}
