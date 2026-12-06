import { readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

// TanStack Router turns file names into paths by splitting on the dots that sit outside brackets
// and joining the pieces with slashes, so `admin.api.ts` next to `admin.tsx` is `/admin/api` while
// `admin[.]api.ts` is the single segment `/admin.api`.
//
// That distinction cost us two production 404s: the files carried the escaped name, the generated
// tree offered `/admin.api` and `/admin.auth`, and `/admin/api` — which the admin page fetches and
// which the GitHub OAuth app uses as its callback — answered 404. Nothing in a type check or the
// other tests noticed, because file-name routing is not visible until a request arrives. This test
// reads the route files themselves and asserts the paths the rest of the app asks for.

const ROUTES_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..", "routes");

/** Every route file, as a path relative to src/routes. */
const routeFiles = (dir = ROUTES_DIR, prefix = ""): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const name = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return routeFiles(resolve(dir, entry.name), name);
    return /\.(ts|tsx)$/.test(entry.name) ? [name] : [];
  });

/** The path segments a file name stands for; `[x]` keeps the escaped text inside the name. */
const segmentsOf = (name: string) => {
  const segments: string[] = [];
  let current = "";
  for (let i = 0; i < name.length; i++) {
    const char = name[i];
    const close = char === "[" ? name.indexOf("]", i + 1) : -1;
    if (close === -1) {
      if (char === ".") {
        segments.push(current);
        current = "";
      } else {
        current += char;
      }
    } else {
      current += name.slice(i + 1, close);
      i = close;
    }
  }
  segments.push(current);
  return segments.filter(Boolean);
};

/** The full path a route file serves, the way file-based routing resolves it. */
const fileRoutePath = (file: string) => {
  const segments = file
    .split("/")
    .map((part) => part.replace(/\.(ts|tsx)$/, "").replace(/\.lazy$/, ""))
    .flatMap(segmentsOf)
    // `__root` is the layout everything hangs under, `route` a layout for its folder, `index` the
    // folder's own path: none of them adds a segment.
    .filter((segment) => !["__root", "route", "index"].includes(segment));
  return `/${segments.join("/")}`;
};

describe("file routes", () => {
  const paths = routeFiles().map(fileRoutePath);

  it("serves the admin endpoints under /admin, where the page and the OAuth app look", () => {
    expect(paths).toContain("/admin/api");
    expect(paths).toContain("/admin/auth");
  });

  it("keeps a dot inside brackets out of the path, so /submit.api stays one segment", () => {
    expect(paths).toContain("/submit.api");
    expect(paths).toContain("/robots.txt");
    expect(paths).toContain("/sitemap.xml");
  });

  it("never lets a bracket reach the path a request matches", () => {
    expect(paths.filter((path) => /[[\]]/.test(path))).toEqual([]);
  });
});
