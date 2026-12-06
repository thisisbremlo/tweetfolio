/**
 * Writes each sponsor's card into public/sponsors and records it in the manifest.
 *
 * Run it after adding or replacing a sponsor: `bun run sponsors:cards`. The card is the og:image
 * the site already publishes for link previews — or the Next convention that serves one without
 * naming it in the head. Nothing is rendered here and nobody is asked at request time: the file is
 * the snapshot, and a sponsor without one falls back to their own mark on the tile.
 *
 * A run that cannot read a sponsor's page is not a run that throws their card away. The card from
 * the last good run stays on disk and stays in the manifest, nothing is swept, and the script exits
 * non-zero — so a deploy or a cron job fails loudly instead of quietly shipping without a sponsor.
 */
import { mkdir, readdir, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { NEXT_CARD_PATHS, parseOgImage } from "../src/lib/sponsor-cards";
import { SPONSOR_CARDS } from "../src/lib/sponsor-cards.gen";
import { sponsors, sponsorSlug, type Sponsor } from "../src/lib/sponsors";

const root = fileURLToPath(new URL("..", import.meta.url));
const outDir = join(root, "public/sponsors");
const manifestPath = join(root, "src/lib/sponsor-cards.gen.ts");
const TIMEOUT_MS = 10_000;
/** The card keeps the shape it came in; a type we do not know is stored as png. */
const EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/svg+xml": "svg",
};

/** One request, with the reason it failed instead of a bare null: "answered 503" is not "no card". */
type Fetched = { ok: true; response: Response } | { ok: false; reason: string };

async function get(url: string): Promise<Fetched> {
  try {
    const response = await fetch(url, {
      headers: { accept: "text/html,image/*" },
      redirect: "follow",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return response.ok
      ? { ok: true, response }
      : { ok: false, reason: `answered ${response.status}` };
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      return { ok: false, reason: `no answer within ${TIMEOUT_MS / 1000}s` };
    }
    return { ok: false, reason: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * What a sponsor currently publishes: their card, nothing, or a reason we could not tell.
 * "Nothing" is a page that answers and names no card; everything that stops us from reading the
 * page at all — a timeout, a 500, a probe that hangs — is a failure, because the card may well
 * still be there.
 */
type Found =
  | { kind: "card"; bytes: Uint8Array; ext: string; from: string }
  | { kind: "none" }
  | { kind: "failed"; reason: string };

async function snapshot(sponsor: Sponsor): Promise<Found> {
  const page = await get(sponsor.url);
  if (!page.ok) return { kind: "failed", reason: `the page ${page.reason}` };
  const pageType = page.response.headers.get("content-type") ?? "";
  if (!pageType.includes("html")) {
    return {
      kind: "failed",
      reason: `the page answered ${pageType || "without a content type"}, not as html`,
    };
  }

  let source: { url: string; from: string } | null = null;
  const published = parseOgImage(await page.response.text(), page.response.url || sponsor.url);
  if (published) {
    source = { url: published, from: "og:image" };
  } else {
    let origin: string;
    try {
      origin = new URL(sponsor.url).origin;
    } catch {
      return { kind: "failed", reason: `${sponsor.url} is not an address` };
    }
    for (const path of NEXT_CARD_PATHS) {
      const probe = await get(origin + path);
      // A probe saying 404 is the convention not being used; a probe that cannot answer at all
      // leaves us unable to say whether a card is there.
      if (!probe.ok) {
        if (!probe.reason.startsWith("answered 4")) {
          return { kind: "failed", reason: `${path} ${probe.reason}` };
        }
        continue;
      }
      const probeType = probe.response.headers.get("content-type") ?? "";
      await probe.response.body?.cancel().catch(() => {});
      if (probeType.startsWith("image/")) {
        source = { url: origin + path, from: path };
        break;
      }
    }
  }

  if (!source) return { kind: "none" };

  const image = await get(source.url);
  if (!image.ok) return { kind: "failed", reason: `${source.from} ${image.reason}` };
  const imageType = (image.response.headers.get("content-type") ?? "").split(";")[0]?.trim() ?? "";
  if (!imageType.startsWith("image/")) {
    return {
      kind: "failed",
      reason: `${source.from} answered ${imageType || "no type"}, not an image`,
    };
  }
  const bytes = new Uint8Array(await image.response.arrayBuffer());
  if (bytes.byteLength === 0)
    return { kind: "failed", reason: `${source.from} answered with an empty file` };
  return { kind: "card", bytes, ext: EXTENSIONS[imageType] ?? "png", from: source.from };
}

async function main(): Promise<void> {
  await mkdir(outDir, { recursive: true });
  const manifest = new Map<string, string>();
  const failed: { slug: string; reason: string }[] = [];
  let saved = 0;

  for (const sponsor of sponsors) {
    const slug = sponsorSlug(sponsor);
    const previous = SPONSOR_CARDS[slug]?.src;
    const found = await snapshot(sponsor);

    if (found.kind === "failed") {
      failed.push({ slug, reason: found.reason });
      // Kept, not dropped: the manifest still names a file that is still on disk.
      if (previous) manifest.set(slug, previous);
      const kept = previous ? "keeping the card from the last good run" : "no earlier card to keep";
      console.log(`✗ ${slug}: ${found.reason} — ${kept}`);
      continue;
    }

    if (found.kind === "none") {
      console.log(`– ${slug}: publishes no card, the tile will show their mark`);
      continue;
    }

    const file = `${slug}-card.${found.ext}`;
    await writeFile(join(outDir, file), found.bytes);
    manifest.set(slug, `/sponsors/${file}`);
    saved++;
    // The extension can change between runs; the old file would otherwise sit there unlisted.
    if (previous && previous !== `/sponsors/${file}`) {
      await unlink(join(root, "public", previous)).catch(() => {});
    }
    console.log(
      `✓ ${slug}: ${file} from ${found.from} (${Math.round(found.bytes.byteLength / 1024)} kB)`,
    );
  }

  // Nothing came of this run and it failed: writing now would replace what the last good run
  // knew with an empty manifest, so the file is left exactly as it is.
  if (failed.length > 0 && saved === 0) {
    console.error(
      `\n${failed.length} of ${sponsors.length} sponsors could not be read and no card was written. ` +
        "The manifest and the cards on disk are untouched.",
    );
    process.exit(1);
  }

  // Only a clean run sweeps. A card missing from the manifest because its sponsor was unreadable
  // is not a stale card.
  if (failed.length === 0) {
    for (const file of await readdir(outDir)) {
      const listed = [...manifest.values()].some((src) => src.endsWith(`/${file}`));
      if (file.includes("-card.") && !listed) await unlink(join(outDir, file));
    }
  }

  const lines = [
    "// Generated by `bun run sponsors:cards`. Do not edit by hand.",
    "",
    "export const SPONSOR_CARDS: Record<string, { src: string }> = {",
  ];
  for (const [slug, src] of manifest)
    lines.push(`  ${JSON.stringify(slug)}: { src: ${JSON.stringify(src)} },`);
  lines.push("};", "");
  await writeFile(manifestPath, lines.join("\n"));

  if (failed.length > 0) {
    console.error(
      `\n${failed.length} of ${sponsors.length} sponsors could not be read: ` +
        `${failed.map((f) => f.slug).join(", ")}. ${saved} card(s) written, the rest kept as they were. ` +
        "Run it again once they answer.",
    );
    process.exit(1);
  }

  console.log(`\n${manifest.size} of ${sponsors.length} sponsors have a card.`);
}

await main();
