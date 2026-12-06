import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState, type FormEvent } from "react";

import { SITE_NAME } from "@/lib/seo";

/* The page's own link style, the same one the facts page uses: a legal sheet, not a card. */
const LINK =
  "text-foreground underline decoration-foreground decoration-dotted decoration-[1.5px] underline-offset-[3px] transition-colors hover:text-[color:var(--link-hover)] hover:decoration-current focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-hidden";

const BUTTON =
  "border border-border px-3 py-2 text-[15px] text-foreground transition-colors hover:bg-border/40 focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-hidden disabled:opacity-50";

const INPUT =
  "mt-2 w-full border border-border bg-transparent px-3 py-2 text-[15px] text-foreground placeholder:text-muted-foreground/70 focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-hidden";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: `${SITE_NAME}: admin` },
      // Nothing here is for a crawler, and no answer engine should quote a form.
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminPage,
});

type Status = "checking" | "in" | "out";

type Published = { id: string; link: string; items: number; files: string[]; commits: number };

/** What one click of "Fill five" resolved: the rows it wrote, and the work behind them. */
type Filled = {
  filled: string[];
  failed: { id: string; reason: string }[];
  /** Files hosted and commits written across the whole batch. */
  files: number;
  commits: number;
};

/**
 * The owner's one screen: paste a link, and the post is resolved, its media hosted and its row
 * written into Notion; or work through the rows that have no card yet. Everything that needs a
 * secret happens on the server — this page only carries the session cookie and the words.
 */
function AdminPage() {
  const [status, setStatus] = useState<Status>("checking");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState<"add" | "fill" | null>(null);
  const [published, setPublished] = useState<Published | null>(null);
  const [filled, setFilled] = useState<Filled | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const failure = new URLSearchParams(window.location.search).get("error");
    if (failure) {
      setError(
        failure === "not-allowed"
          ? "That GitHub account is not the owner's."
          : "Sign in failed. Try again.",
      );
    }
    fetch("/admin/api", { credentials: "same-origin" })
      .then((response) => response.json() as Promise<{ signedIn?: boolean }>)
      .then((data) => setStatus(data.signedIn ? "in" : "out"))
      .catch(() => setStatus("out"));
  }, []);

  const send = useCallback(async (body: Record<string, unknown>) => {
    const response = await fetch("/admin/api", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) {
      const detail = data["error"];
      throw new Error(
        typeof detail === "string" ? detail : `The server answered ${response.status}.`,
      );
    }
    return data;
  }, []);

  async function add(event: FormEvent) {
    event.preventDefault();
    setBusy("add");
    setError(null);
    setPublished(null);
    try {
      const data = await send({ action: "add", link });
      setPublished(data["published"] as Published);
      setLink("");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem));
    } finally {
      setBusy(null);
    }
  }

  async function fill() {
    setBusy("fill");
    setError(null);
    setFilled(null);
    try {
      const data = await send({ action: "fill", limit: 5 });
      setFilled(data as unknown as Filled);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem));
    } finally {
      setBusy(null);
    }
  }

  async function signOut() {
    await send({ action: "logout" }).catch(() => undefined);
    setStatus("out");
  }

  return (
    <div className="min-h-screen bg-background text-[15px] text-muted-foreground">
      <div className="mx-auto w-full max-w-[640px] px-4 py-12 sm:py-16">
        <p className="text-sm">
          <a href="/" className={LINK}>
            ← {SITE_NAME}
          </a>
        </p>

        <h1 className="mt-8 text-2xl leading-tight font-medium text-foreground">Publish a post</h1>
        <p className="mt-1 text-sm">Admin · one link in, one card out</p>

        {status === "checking" ? <p className="mt-8">Checking the session…</p> : null}

        {status === "out" ? (
          <div className="mt-8 space-y-4">
            <p className="leading-relaxed">
              This page writes into the archive&apos;s Notion database, so it asks GitHub who you
              are first. Only the owner&apos;s account is let in.
            </p>
            <a href="/admin/auth" className={BUTTON}>
              Sign in with GitHub
            </a>
            {error ? <p className="text-foreground">{error}</p> : null}
          </div>
        ) : null}

        {status === "in" ? (
          <>
            <form onSubmit={add} className="mt-8">
              <label htmlFor="link" className="text-foreground">
                Post link
              </label>
              <input
                id="link"
                value={link}
                onChange={(event) => setLink(event.target.value)}
                placeholder="https://x.com/…/status/…"
                autoComplete="off"
                spellCheck={false}
                className={INPUT}
              />
              <div className="mt-3 flex items-center gap-3">
                <button
                  type="submit"
                  disabled={busy !== null || link.trim() === ""}
                  className={BUTTON}
                >
                  {busy === "add" ? "Publishing…" : "Publish"}
                </button>
                <button type="button" onClick={signOut} disabled={busy !== null} className={LINK}>
                  Sign out
                </button>
              </div>
            </form>

            {published ? (
              <div className="mt-8 border-t border-border/70 pt-5">
                <p className="text-foreground">Published {published.id}</p>
                <p className="mt-1">
                  <a href={published.link} target="_blank" rel="noreferrer" className={LINK}>
                    {published.link}
                  </a>
                </p>
                <p className="mt-2">
                  {published.items > 1
                    ? `Carousel of ${published.items} items`
                    : "One picture or clip"}
                  {", "}
                  {published.files.length} file{published.files.length === 1 ? "" : "s"} hosted in{" "}
                  {published.commits} commit{published.commits === 1 ? "" : "s"}
                </p>
                <p className="mt-2">
                  In Notion, and on the site after the next archive refresh (≤ 5 min).
                </p>
              </div>
            ) : null}

            <div className="mt-12 border-t border-border/70 pt-5">
              <h2 className="text-lg font-medium text-foreground">Rows without a card</h2>
              <p className="mt-2 leading-relaxed">
                Posts that are already in Notion but have no stored preview: each click resolves and
                hosts five of them, so the wall fills up without asking anyone&apos;s server at
                refresh time.
              </p>
              <button
                type="button"
                onClick={fill}
                disabled={busy !== null}
                className={`${BUTTON} mt-4`}
              >
                {busy === "fill" ? "Working…" : "Fill five"}
              </button>
              {filled ? (
                <p className="mt-3">
                  {filled.filled.length} filled
                  {filled.failed.length ? `, ${filled.failed.length} failed` : ""}
                  {filled.filled.length
                    ? ` — ${filled.files} file${filled.files === 1 ? "" : "s"} in ${filled.commits} commit${
                        filled.commits === 1 ? "" : "s"
                      }`
                    : ""}
                  {filled.filled.length ? `: ${filled.filled.join(", ")}` : ""}
                </p>
              ) : null}
              {filled?.failed.map((failure) => (
                <p key={failure.id} className="mt-1">
                  {failure.id}: {failure.reason}
                </p>
              ))}
            </div>
          </>
        ) : null}

        {error && status === "in" ? <p className="mt-6 text-foreground">{error}</p> : null}
      </div>
    </div>
  );
}
