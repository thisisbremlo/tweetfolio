import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { getTweets } from "@/lib/tweets.functions";
import type { Tweet } from "@/lib/tweets.server";

const tweetsQuery = queryOptions({ queryKey: ["tweets"], queryFn: () => getTweets(), staleTime: 5 * 60_000 });

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Tweetfolio — a hand-picked archive of beautiful design posts" },
      { name: "description", content: "A hand-picked archive of the coolest design posts on X." },
      { property: "og:title", content: "Tweetfolio" },
      { property: "og:description", content: "A hand-picked archive of the coolest design posts on X." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(tweetsQuery),
  component: Index,
  errorComponent: () => <p className="p-10 text-center text-muted-foreground">Couldn't load the archive.</p>,
  notFoundComponent: () => <p className="p-10 text-center">Not found</p>,
});

function fmt(d: string | null) {
  if (!d) return "";
  return new Date(d).toLocaleDateString("en-US", { month: "short", day: "2-digit" });
}

function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => { setDark(document.documentElement.classList.contains("dark")); }, []);
  const set = (d: boolean) => { setDark(d); document.documentElement.classList.toggle("dark", d); };
  const btn = (on: boolean) => `grid h-8 w-8 place-items-center rounded-full transition ${on ? "bg-card shadow-sm text-foreground" : "text-muted-foreground"}`;
  return (
    <div className="flex gap-0.5 rounded-full bg-muted p-1">
      <button aria-label="Light mode" className={btn(!dark)} onClick={() => set(false)}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>
      </button>
      <button aria-label="Dark mode" className={btn(dark)} onClick={() => set(true)}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>
      </button>
    </div>
  );
}

function Fan({ tweets }: { tweets: Tweet[] }) {
  const items = tweets.filter((t) => t.media).slice(0, 5);
  const rot = [-8, -4, 0, 4, 8];
  const x = [-200, -110, 0, 110, 200];
  const w = [80, 80, 200, 80, 80];
  const order = [1, 2, 3, 2, 1];
  if (items.length === 0) return <div className="h-40" />;
  return (
    <div className="relative mx-auto h-44 w-full max-w-[520px]">
      {items.map((t, i) => {
        const idx = items.length === 5 ? i : i + Math.floor((5 - items.length) / 2);
        const m = t.media!;
        return (
          <a key={t.id} href={t.url} target="_blank" rel="noreferrer"
            className="absolute left-1/2 top-2 overflow-hidden rounded-md border-4 border-card bg-card shadow-[var(--shadow-card)] transition hover:-translate-y-2"
            style={{ width: (w[idx] ?? 80) + 20, height: 130, transform: `translateX(calc(-50% + ${x[idx] ?? 0}px)) rotate(${rot[idx] ?? 0}deg)`, zIndex: order[idx] ?? 1 }}>
            <img src={m.poster ?? m.src} alt="" className="h-full w-full object-cover" fetchPriority="high" />
          </a>
        );
      })}
    </div>
  );
}

function Card({ t }: { t: Tweet }) {
  const ref = useRef<HTMLVideoElement>(null);
  const m = t.media;
  return (
    <a href={t.url} target="_blank" rel="noreferrer" className="group mb-4 block break-inside-avoid"
      onMouseEnter={() => { void ref.current?.play().catch(() => {}); }}
      onMouseLeave={() => ref.current?.pause()}>
      <div className="relative overflow-hidden rounded-lg bg-muted ring-1 ring-border transition group-hover:shadow-[var(--shadow-card)]">
        {m ? (
          m.type === "video" ? (
            <>
              <video ref={ref} src={m.src} poster={m.poster ?? undefined} muted loop playsInline preload="none"
                className="block w-full" style={{ aspectRatio: `${m.width} / ${m.height}` }} />
              <span className="absolute right-2 top-2 rounded-full bg-background/80 px-2 py-0.5 text-[11px] text-foreground backdrop-blur">▶ video</span>
            </>
          ) : (
            <img src={m.src} alt={t.text.slice(0, 80)} loading="lazy" className="block w-full" style={{ aspectRatio: `${m.width} / ${m.height}` }} />
          )
        ) : (
          <p className="p-4 text-sm text-foreground">{t.text}</p>
        )}
      </div>
      <div className="mt-2 flex items-center gap-2 px-0.5 text-[13px]">
        {t.avatar && <img src={t.avatar} alt="" loading="lazy" className="h-4 w-4 shrink-0 rounded-full" />}
        <span className="min-w-0 truncate text-foreground">{t.authorName}</span>
        <span className="min-w-0 truncate text-muted-foreground">@{t.authorHandle}</span>
        <span className="ml-auto shrink-0 font-mono text-[11px] text-muted-foreground">{fmt(t.date)}</span>
      </div>
    </a>
  );
}

function Index() {
  const { data } = useSuspenseQuery(tweetsQuery);
  const [q, setQ] = useState("");
  const [tag, setTag] = useState("All");
  const [kind, setKind] = useState("All");
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "/" && document.activeElement !== searchRef.current) { e.preventDefault(); searchRef.current?.focus(); } };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const tags = useMemo(() => ["All", ...Array.from(new Set(data.tweets.flatMap((t) => t.tags)))], [data.tweets]);
  const list = data.tweets.filter((t) =>
    (tag === "All" || t.tags.includes(tag)) &&
    (kind === "All" || (kind === "Videos" ? t.media?.type === "video" : kind === "Images" ? t.media?.type === "photo" : !t.media)) &&
    (q === "" || `${t.text} ${t.authorName} ${t.authorHandle}`.toLowerCase().includes(q.toLowerCase())));

  const surprise = () => {
    const t = data.tweets[Math.floor(Math.random() * data.tweets.length)];
    if (t) window.open(t.url, "_blank");
  };

  return (
    <div className="min-h-screen bg-background text-[15px] text-muted-foreground">
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 h-10 bg-linear-to-b from-background to-transparent" />
      <header className="flex justify-center pt-8"><ThemeToggle /></header>

      <div className="mx-auto mt-16 max-w-[520px] px-4"><Fan tweets={data.tweets} /></div>

      <div className="relative mx-auto mt-16 max-w-[1000px] px-4 md:grid md:grid-cols-[200px_minmax(0,1fr)_200px]">
        <aside className="hidden md:block">
          <nav className="sticky top-24 mt-14 flex flex-col gap-3">
            {tags.map((t) => (
              <button key={t} onClick={() => setTag(t)} className={`flex items-center gap-2 text-left transition ${tag === t ? "text-foreground" : "hover:text-foreground"}`}>
                {t}{tag === t && <span className="h-1.5 w-1.5 rounded-full bg-foreground" />}
              </button>
            ))}
          </nav>
        </aside>

        <main className="min-w-0 md:col-span-2">
          <div className="max-w-[500px] space-y-6 px-2">
            <p>Hey,</p>
            <h1 className="leading-relaxed">
              This is <span className="font-medium text-foreground">tweetfolio</span>, a hand-picked archive of the coolest design posts on X.
            </h1>
            <p>
              <span className="text-foreground">{data.tweets.length}</span> posts and counting. Saw one that belongs here?{" "}
              <a href="https://x.com" target="_blank" rel="noreferrer" className="rounded-md bg-muted px-2 py-1 text-foreground/80 hover:text-foreground">share it</a>
            </p>
          </div>
        </main>

        <div className="md:col-span-3 md:col-start-1">
          <div className="mx-auto mt-12 max-w-[1000px] border-t border-border pt-12">
            <div className="mx-auto flex max-w-[520px] gap-2">
              <label className="flex flex-1 items-center gap-2 rounded-lg bg-muted px-3 py-2">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
                <input ref={searchRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search posts" aria-label="Search posts"
                  className="w-full bg-transparent text-foreground outline-hidden placeholder:text-muted-foreground" />
                <kbd className="rounded bg-card px-1.5 text-xs shadow-sm">/</kbd>
              </label>
            </div>
            <div className="mx-auto mt-3 grid max-w-[520px] grid-cols-4 rounded-lg bg-muted p-1 text-sm">
              {["All", "Videos", "Images", "Text"].map((k) => (
                <button key={k} onClick={() => setKind(k)} className={`rounded-md py-1.5 transition ${kind === k ? "bg-card text-foreground shadow-sm" : "hover:text-foreground"}`}>{k}</button>
              ))}
            </div>
            <div className="mt-3 flex gap-2 overflow-x-auto md:hidden">
              {tags.map((t) => (
                <button key={t} onClick={() => setTag(t)} className={`shrink-0 rounded-full px-3 py-1 text-sm ${tag === t ? "bg-foreground text-background" : "bg-muted"}`}>{t}</button>
              ))}
            </div>

            {!data.connected ? (
              <Empty title="Connect your Notion database" body="Link Notion and share a database with a column of X / Twitter post links — they'll show up here as a grid." />
            ) : data.error ? (
              <Empty title="Nothing to show yet" body={data.error} />
            ) : list.length === 0 ? (
              <Empty title="No posts match" body="Try another search or filter." />
            ) : (
              <div className="mt-10 columns-1 gap-4 pb-32 sm:columns-2 lg:columns-3">
                {list.map((t) => <Card key={t.id} t={t} />)}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 h-24 bg-linear-to-t from-background to-transparent" />
      {data.tweets.length > 0 && (
        <button onClick={surprise} className="fixed bottom-6 left-1/2 z-30 -translate-x-1/2 rounded-full bg-card px-4 py-2 text-sm text-foreground shadow-[var(--shadow-card)] ring-1 ring-border transition hover:scale-105">
          Surprise me
        </button>
      )}
    </div>
  );
}

function Empty({ title, body }: { title: string; body: string }) {
  return (
    <div className="mx-auto mt-16 max-w-[420px] pb-32 text-center">
      <p className="text-foreground">{title}</p>
      <p className="mt-2 text-sm">{body}</p>
    </div>
  );
}
