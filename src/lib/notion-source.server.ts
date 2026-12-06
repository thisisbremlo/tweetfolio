/**
 * Which data source the app reads, and the Notion request basics every caller shares.
 *
 * Since API version 2025-09-03 a database is only the container: rows and their schema live on a
 * data source, and `/data_sources/{id}/query` accepts nothing else. The id Notion puts in its URL
 * (`app.notion.com/p/42e75f4e…?v=…`) is the *database*, and its 32 hex characters look exactly like
 * a data source id, so which one was pasted cannot be told from the value. It is asked instead:
 * a data source answers `/data_sources/{id}`, a database answers `/databases/{id}` with the data
 * sources it holds. Pasting either into NOTION_DATA_SOURCE_ID therefore works.
 *
 * Querying a database id as if it were a data source is what produced
 * `404 object_not_found: Could not find data_source with ID: …` on a site whose Notion connection
 * was set up correctly.
 */

export const NOTION = "https://api.notion.com/v1";
// 2025-09-03 introduced data sources; it is also the version in which a database lists them.
export const NOTION_VERSION = "2025-09-03";

const TIMEOUT_MS = 10_000;

const headers = () => {
  const token = process.env["NOTION_API_KEY"];
  if (!token) throw new Error("NOT_CONNECTED");
  return {
    Authorization: `Bearer ${token}`,
    "Notion-Version": NOTION_VERSION,
    "Content-Type": "application/json",
  };
};

/** The few fields of an answer this module reads. */
type NotionAnswer = { id?: string; data_sources?: { id?: string }[]; results?: { id?: string }[] };

/** One Notion call. A body makes it a POST, as search is the only one that needs. */
async function call(path: string, body?: unknown) {
  const response = await fetch(`${NOTION}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: headers(),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  let json: NotionAnswer = {};
  try {
    json = text ? (JSON.parse(text) as NotionAnswer) : {};
  } catch {
    json = {};
  }
  return { ok: response.ok, status: response.status, text, json };
}

let known: string | null = null;

/** The data source id, whether the environment names the source itself or its database. */
export async function dataSourceId(): Promise<string> {
  // Kept for the life of the instance: the answer cannot change while it is warm, and a cold start
  // pays one lookup rather than one per read.
  if (known) return known;
  const configured = (process.env["NOTION_DATA_SOURCE_ID"] ?? "").trim();
  known = configured ? await idFrom(configured) : await firstShared();
  return known;
}

/** Forgets the answer, so a test can ask again under a different environment. */
export function forgetDataSource(): void {
  known = null;
}

async function idFrom(id: string): Promise<string> {
  const source = await call(`/data_sources/${id}`);
  if (source.ok) return id;
  if (source.status !== 404) {
    throw new Error(
      `Notion answered ${source.status} for the data source: ${source.text.slice(0, 300)}`,
    );
  }
  // Not a data source: it may be the database it lives in, which is the id a Notion URL carries.
  const database = await call(`/databases/${id}`);
  if (!database.ok) {
    console.error(
      `Notion answered ${database.status} for ${id}, as a data source and as a database. ` +
        `Share the database with the "tweetfolio" integration, and check the id.`,
    );
    throw new Error("NO_DATABASE");
  }
  const first = database.json.data_sources?.[0]?.id;
  if (!first) throw new Error("NO_DATABASE");
  return first;
}

async function firstShared(): Promise<string> {
  const search = await call("/search", {
    filter: { property: "object", value: "data_source" },
    page_size: 20,
  });
  if (!search.ok) throw new Error(`Notion search failed [${search.status}]: ${search.text}`);
  const id = search.json.results?.[0]?.id;
  if (!id) throw new Error("NO_DATABASE");
  return id;
}
