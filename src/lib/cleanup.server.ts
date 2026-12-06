import { filesUnder, removePaths } from "./github-commit.server";
import { dataSourceId, NOTION, NOTION_VERSION } from "./notion-source.server";
import { TWEET_URL_RE } from "./tweet-link";

/**
 * The media an entry left behind.
 *
 * A row can leave Notion while its files stay in the repository: a post deleted or replaced there
 * never tells GitHub anything, so `media/<author>/<post>/` keeps its pictures, jsDelivr keeps
 * serving them and the branch grows one card at a time. This module compares the two sides — the
 * post ids the data source still holds against the folders in `media/` — and can remove the folders
 * that belong to no entry.
 *
 * Nothing here reads a Notion entry as live unless its link says so: a row whose card failed to
 * resolve, or that carries no preview yet, is still an entry, and its files are not leftovers.
 */

const MEDIA_DIR = "media";
const PAGE_SIZE = 100;
/** Twenty pages of a hundred rows: far past a curated archive, and a stop rather than a hang. */
const MAX_PAGES = 20;
/** One commit per this many deleted files, so a large cleanup still lands in answerable requests. */
const FILES_PER_COMMIT = 500;

export type Leftover = { folder: string; id: string; files: number };
export type CleanupScan = {
  leftovers: Leftover[];
  /** Files across every leftover folder. */
  files: number;
  /** Entries the scan compared against, so a surprising answer can be read in context. */
  entries: number;
};

type NotionPage = { properties?: Record<string, Record<string, unknown>> };

function plain(value: unknown): string {
  if (!Array.isArray(value)) return "";
  return value.map((part) => (part as { plain_text?: string }).plain_text ?? "").join("");
}

/**
 * Every post id the data source still holds, read from whatever property carries the link — a URL
 * column, but also the text columns an older row may have kept it in.
 */
async function liveIds(): Promise<Set<string>> {
  const token = process.env["NOTION_API_KEY"];
  if (!token) throw new Error("NOTION_API_KEY is not set.");
  const id = await dataSourceId();
  const ids = new Set<string>();
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const body: Record<string, unknown> = { page_size: PAGE_SIZE };
    if (cursor) body["start_cursor"] = cursor;
    const response = await fetch(`${NOTION}/data_sources/${id}/query`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Notion-Version": NOTION_VERSION,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) {
      throw new Error(
        `Notion query failed [${response.status}]: ${(await response.text()).slice(0, 300)}`,
      );
    }
    const answer = (await response.json()) as {
      results?: NotionPage[];
      has_more?: boolean;
      next_cursor?: string | null;
    };
    for (const row of answer.results ?? []) {
      for (const property of Object.values(row.properties ?? {})) {
        const type = property["type"];
        const values =
          type === "url"
            ? [property["url"]]
            : type === "title"
              ? [plain(property["title"])]
              : type === "rich_text"
                ? [plain(property["rich_text"])]
                : [];
        for (const value of values) {
          if (typeof value !== "string") continue;
          const found = value.match(TWEET_URL_RE);
          if (found?.[2]) ids.add(found[2]);
        }
      }
    }
    if (!answer.has_more || !answer.next_cursor) break;
    cursor = answer.next_cursor;
  }
  return ids;
}

/** `media/<author>/<post>/<file>` → `media/<author>/<post>`; anything else is not a card's file. */
function folderOf(path: string): string | null {
  const parts = path.split("/");
  if (parts.length < 4 || parts[0] !== MEDIA_DIR || !parts[1] || !parts[2]) return null;
  // A path that walks itself somewhere else is not a card's file, whatever it is.
  if (parts.some((part) => part === "." || part === "..")) return null;
  return `${MEDIA_DIR}/${parts[1]}/${parts[2]}`;
}

/** Folders holding files but no entry, one per post id, with the number of files each keeps. */
export function leftoverFolders(files: string[], ids: Set<string>): Leftover[] {
  const byFolder = new Map<string, Leftover>();
  for (const path of files) {
    const folder = folderOf(path);
    if (!folder) continue;
    const id = folder.split("/")[2] as string;
    if (ids.has(id)) continue;
    const known = byFolder.get(folder);
    if (known) known.files += 1;
    else byFolder.set(folder, { folder, id, files: 1 });
  }
  return [...byFolder.values()].sort((a, b) => a.folder.localeCompare(b.folder));
}

async function inspect(): Promise<{ paths: string[]; ids: Set<string>; leftovers: Leftover[] }> {
  const [paths, ids] = await Promise.all([filesUnder(`${MEDIA_DIR}/`), liveIds()]);
  // A failed read of Notion must never look like "no entries left": that would delete every card.
  if (ids.size === 0) {
    throw new Error(
      "Notion answered with no entries at all, so every folder would look like a leftover. Nothing was deleted.",
    );
  }
  return { paths, ids, leftovers: leftoverFolders(paths, ids) };
}

/** What the cleanup would remove, and what it compared to say so. Touches nothing. */
export async function scanLeftovers(): Promise<CleanupScan> {
  const { leftovers, ids } = await inspect();
  return {
    leftovers,
    files: leftovers.reduce((sum, folder) => sum + folder.files, 0),
    entries: ids.size,
  };
}

/**
 * Removes the files of every leftover folder, in commits of {@link FILES_PER_COMMIT}, and answers
 * what it found before deleting. The scan is fresh, so a folder that gained a row in the meantime
 * stays where it is — the decision is always made against Notion as it is now, not a stale page.
 */
export async function removeLeftovers(): Promise<
  CleanupScan & { removed: number; commits: number }
> {
  const { paths, ids, leftovers } = await inspect();
  if (leftovers.length === 0)
    return { leftovers, files: 0, entries: ids.size, removed: 0, commits: 0 };
  const doomed = new Set(leftovers.map((folder) => folder.folder));
  const removing = paths.filter((path) => {
    const folder = folderOf(path);
    return folder !== null && doomed.has(folder);
  });
  let commits = 0;
  for (let offset = 0; offset < removing.length; offset += FILES_PER_COMMIT) {
    const part = removing.slice(offset, offset + FILES_PER_COMMIT);
    const suffix =
      removing.length > FILES_PER_COMMIT
        ? ` (${Math.floor(offset / FILES_PER_COMMIT) + 1}/${Math.ceil(removing.length / FILES_PER_COMMIT)})`
        : "";
    await removePaths(
      part,
      `Remove ${part.length} media file${part.length === 1 ? "" : "s"} of deleted entries${suffix}`,
    );
    commits += 1;
  }
  return {
    leftovers,
    files: removing.length,
    entries: ids.size,
    removed: leftovers.length,
    commits,
  };
}
