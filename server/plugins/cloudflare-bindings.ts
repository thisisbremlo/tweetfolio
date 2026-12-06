/**
 * Cloudflare gives a Worker its bindings as an argument to `fetch`, and nitro's Pages entry
 * hands them to the request instead of to the app. This plugin copies them onto the global
 * `src/lib/bindings.server.ts` reads, before any handler runs, so the click counter can live
 * in D1 or KV on Pages too — and copies the request's context, which carries the
 * `waitUntil` that lets an archive refresh outlive the response.
 *
 * The values are written straight to `globalThis` on purpose: this file imports nothing from
 * the app, so a bundler has no inlined call it could judge free of side effects and drop.
 */
import { definePlugin } from "nitro";

const ENV_KEY = "__cloudflare_bindings__";
const CONTEXT_KEY = "__cloudflare_context__";

type RequestWithRuntime = {
  req?: { runtime?: { cloudflare?: { env?: unknown; context?: unknown } } };
};

export default definePlugin((nitroApp) => {
  nitroApp.hooks.hook("request", (event) => {
    const runtime = (event as unknown as RequestWithRuntime).req?.runtime?.cloudflare;
    if (!runtime) return;
    const globals = globalThis as Record<string, unknown>;
    if (runtime.env) globals[ENV_KEY] = runtime.env;
    if (runtime.context) globals[CONTEXT_KEY] = runtime.context;
  });
});
