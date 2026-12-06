/**
 * Cloudflare gives a Worker its bindings as an argument to `fetch`, and nitro's Pages entry
 * hands them to the request instead of to the app. This plugin copies them onto the global
 * the click counter reads, before any handler runs, so the daily trending counts can live in
 * a D1 database or a KV namespace on Pages too.
 *
 * The value is written straight to `globalThis` on purpose: this file imports nothing from
 * the app, so a bundler has no inlined call it could judge free of side effects and drop.
 */
import { definePlugin } from "nitro";

const ENV_KEY = "__cloudflare_bindings__";

type RequestWithRuntime = {
  req?: { runtime?: { cloudflare?: { env?: unknown } } };
};

export default definePlugin((nitroApp) => {
  nitroApp.hooks.hook("request", (event) => {
    const env = (event as unknown as RequestWithRuntime).req?.runtime?.cloudflare?.env;
    if (env) (globalThis as Record<string, unknown>)[ENV_KEY] = env;
  });
});
