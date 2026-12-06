import { fileURLToPath } from "node:url";

import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { nitro } from "nitro/vite";

// Dev is plain Vite; TanStack Start owns routing and SSR in both commands, and at build time
// nitro packages the server for Cloudflare Pages.
//
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
export default defineConfig(({ command }) => ({
  plugins: [
    tailwindcss(),
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    tanstackStart({
      // A client module that reaches into server code fails the build instead of shipping it.
      importProtection: {
        behavior: "error",
        client: { files: ["**/server/**"], specifiers: ["server-only"] },
      },
      // Redirect TanStack Start's bundled server entry to src/server.ts (the SSR error wrapper).
      server: { entry: "server" },
    }),
    ...(command === "build"
      ? [
          // Cloudflare Pages: the Worker lands in dist/_worker.js and the static files next
          // to it, which is exactly what a Pages project uploads. The preset turns on
          // nodejs_compat itself and writes _headers/_routes.json for the project.
          nitro({
            preset: "cloudflare-pages",
            // Pages hands the bindings to the request; this plugin copies them where the
            // click counter can read them.
            plugins: [
              fileURLToPath(new URL("./server/plugins/cloudflare-bindings.ts", import.meta.url)),
            ],
          }),
        ]
      : []),
    react(),
  ],
  resolve: {
    alias: { "@": `${process.cwd()}/src` },
    // One copy of React and the query client, or hooks and contexts stop matching.
    dedupe: [
      "react",
      "react-dom",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
      "@tanstack/react-query",
      "@tanstack/query-core",
    ],
  },
  optimizeDeps: {
    include: [
      "react",
      "react-dom",
      "react-dom/client",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
    ],
    ignoreOutdatedRequests: true,
  },
}));
