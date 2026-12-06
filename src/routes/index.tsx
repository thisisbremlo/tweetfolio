import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { sponsors, type Sponsor } from "@/lib/sponsors";
import { tweetsQuery } from "@/lib/tweets.queries";
import type { Tweet } from "@/lib/tweets.server";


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

const PLACEHOLDER = [
  "linear-gradient(135deg, oklch(0.45 0.2 260), oklch(0.3 0.15 265))",
  "linear-gradient(135deg, oklch(0.3 0 0), oklch(0.15 0 0))",
  "radial-gradient(circle at 50% 50%, oklch(0.75 0 0), oklch(0.18 0 0) 45%)",
  "linear-gradient(135deg, oklch(0.42 0.05 70), oklch(0.3 0.04 60))",
  "linear-gradient(135deg, oklch(0.25 0 0), oklch(0.5 0.08 230))",
];

function Fan({ tweets }: { tweets: Tweet[] }) {
  const media = tweets.filter((t) => t.media).slice(0, 5);
  // left-to-right: far, near, center, near, far (center sits on top, landscape)
  const slots = [
    { x: -215, y: 18, r: -6, w: 92, h: 130, z: 1 },
    { x: -125, y: 8, r: -3, w: 100, h: 134, z: 2 },
    { x: 0, y: 0, r: 0, w: 210, h: 132, z: 5 },
    { x: 125, y: 8, r: 3, w: 100, h: 134, z: 2 },
    { x: 215, y: 18, r: 6, w: 92, h: 130, z: 1 },
  ];
  const order = [3, 1, 0, 2, 4];
  return (
    <div className="relative mx-auto h-[170px] w-full max-w-[540px] [perspective:800px]">
      {slots.map((s, i) => {
        const t = media[order[i] ?? 0];
        const m = t?.media;
        const style = { width: s.w, height: s.h, zIndex: s.z, transform: `translateX(calc(-50% + ${s.x}px)) translateY(${s.y}px) rotate(${s.r}deg)` };
        const cls = "absolute left-1/2 top-0 overflow-hidden rounded-[6px] border-[5px] border-card bg-card shadow-[var(--shadow-card)] transition-transform duration-300 hover:-translate-y-3";
        return t && m ? (
          <a key={i} href={t.url} target="_blank" rel="noreferrer" className={cls} style={style}>
            <img src={m.poster ?? m.src} alt="" className="h-full w-full object-cover" fetchPriority="high" />
          </a>
        ) : (
          <div key={i} className={cls} style={style}><div className="h-full w-full" style={{ background: PLACEHOLDER[i] }} /></div>
        );
      })}
    </div>
  );
}

function Mark() {
  return (
    <span className="relative -mb-1 mr-px inline-grid h-6 w-5 place-items-center rounded-[4px] border border-foreground/70 align-baseline text-[11px] font-semibold text-foreground">
      𝕏
    </span>
  );
}

function SponsorRow({ s }: { s: Sponsor }) {
  return (
    <a href={s.url} target="_blank" rel="noreferrer" className="group flex items-center gap-3 py-1.5">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-muted font-semibold text-foreground">{s.mark}</span>
      <span className="min-w-0 truncate"><span className="text-foreground">{s.name}</span>: {s.tagline}</span>
      <span className="text-xs opacity-60 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5">↗</span>
    </a>
  );
}

function SponsorRail() {
  return (
    <aside className="hidden lg:block">
      <div className="sticky top-24 mt-14 w-[180px] rounded-xl bg-card p-3 ring-1 ring-border">
        <p className="text-[11px] uppercase tracking-wider">Sponsored</p>
        <div className="mt-3 space-y-3">
          {sponsors.map((s) => (
            <a key={s.name} href={s.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-[13px] hover:text-foreground">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded bg-muted text-xs font-semibold text-foreground">{s.mark}</span>
              <span className="min-w-0"><span className="block truncate text-foreground">{s.name}</span><span className="block truncate text-[12px]">{s.tagline}</span></span>
            </a>
          ))}
        </div>
        <a href="mailto:hello@example.com?subject=Sponsoring" className="mt-4 block rounded-md bg-muted py-1.5 text-center text-xs text-foreground">Your brand here</a>
      </div>
    </aside>
  );
}

function SponsorCard({ s }: { s: Sponsor }) {
  return (
    <a href={s.url} target="_blank" rel="noreferrer" className="mb-4 block break-inside-avoid rounded-lg bg-card p-5 ring-1 ring-border transition hover:shadow-[var(--shadow-card)]">
      <span className="text-[11px] uppercase tracking-wider">Sponsor</span>
      <div className="mt-6 grid h-12 w-12 place-items-center rounded-xl bg-foreground text-xl font-semibold text-background">{s.mark}</div>
      <p className="mt-4 text-foreground">{s.name}</p>
      <p className="text-sm">{s.tagline} ↗</p>
    </a>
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
        <span className="min-w-0 truncate text-foreground">{t.authorName}</span>
        <span className="ml-auto shrink-0 font-mono text-[11px]">{fmt(t.date)}</span>
      </div>
    </a>
  );
}

const DEFAULT_TAGS = ["Minimal", "Thoughtful", "Playful", "Creative", "Showcase"];
const DEFAULT_CATS = ["UI", "Motion", "3D", "Brand"];

function Index() {
  const { data } = useSuspenseQuery(tweetsQuery);
  const [q, setQ] = useState("");
  const [tag, setTag] = useState("All");
  const [cat, setCat] = useState("All");
  const [view, setView] = useState<"list" | "grid">("grid");
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "/" && document.activeElement !== searchRef.current) { e.preventDefault(); searchRef.current?.focus(); } };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const found = (xs: string[]) => Array.from(new Set(xs));
  const tagList = found(data.tweets.flatMap((t) => t.tags));
  const catList = found(data.tweets.flatMap((t) => (t.category ? [t.category] : [])));
  const tags = ["All", ...(tagList.length ? tagList : DEFAULT_TAGS)];
  const cats = ["All", ...(catList.length ? catList : DEFAULT_CATS)].slice(0, 5);

  const list = data.tweets.filter((t) =>
    (tag === "All" || t.tags.includes(tag)) && (cat === "All" || t.category === cat) &&
    (q === "" || `${t.text} ${t.authorName} ${t.authorHandle}`.toLowerCase().includes(q.toLowerCase())));

  const surprise = () => {
    const t = data.tweets[Math.floor(Math.random() * data.tweets.length)];
    if (t) window.open(t.url, "_blank");
  };

  const gridItems: React.ReactNode[] = [];
  list.forEach((t, i) => {
    gridItems.push(<Card key={t.id} t={t} />);
    const s = sponsors[Math.floor(i / 9) % sponsors.length];
    if (i % 9 === 4 && s) gridItems.push(<SponsorCard key={`s${i}`} s={s} />);
  });

  return (
    <div className="min-h-screen bg-background text-[15px] text-muted-foreground">
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 h-10 bg-linear-to-b from-background to-transparent" />
      <header className="flex justify-center pt-8"><ThemeToggle /></header>

      <div className="mx-auto mt-16 px-4"><Fan tweets={data.tweets} /></div>

      <div className="mx-auto mt-14 grid max-w-[1100px] px-4 md:grid-cols-[180px_minmax(0,520px)] md:justify-center md:gap-10 lg:grid-cols-[180px_minmax(0,520px)_180px]">
        <aside className="hidden md:block">
          <nav className="sticky top-24 mt-14 flex flex-col gap-3">
            {tags.map((t) => (
              <button key={t} onClick={() => setTag(t)} className={`flex items-center gap-2 text-left transition ${tag === t ? "text-foreground" : "hover:text-foreground"}`}>
                {t}{tag === t && <span className="h-1.5 w-1.5 rounded-full bg-foreground" />}
              </button>
            ))}
          </nav>
        </aside>

        <main className="min-w-0">
          <div className="space-y-6 px-2">
            <p>Hey,</p>
            <h1 className="leading-relaxed">
              This is <Mark /><span className="font-medium text-foreground">weetfolio</span>, a hand-picked archive of the coolest design posts on X.
            </h1>
            <p className="pt-4">
              <span className="text-foreground">{data.tweets.length}</span> posts and counting. Saw one that belongs here?{" "}
              <a href="https://x.com" target="_blank" rel="noreferrer" className="rounded-md bg-muted px-2 py-1 text-foreground/80 hover:text-foreground">submit it</a>
            </p>
            <div>
              <p className="flex items-center gap-2 text-sm">Sponsors <a href="mailto:hello@example.com?subject=Sponsoring" className="rounded bg-muted px-1.5 py-0.5 text-xs text-foreground">become one</a></p>
              <div className="mt-2">{sponsors.map((s) => <SponsorRow key={s.name} s={s} />)}</div>
            </div>
          </div>

          <div className="mt-10 border-t border-border pt-12">
            <div className="flex gap-2">
              <label className="flex flex-1 items-center gap-2 rounded-lg bg-muted px-3 py-2">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
                <input ref={searchRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search posts" aria-label="Search posts"
                  className="w-full bg-transparent text-foreground outline-hidden placeholder:text-muted-foreground" />
                <kbd className="rounded bg-card px-1.5 text-xs shadow-sm">/</kbd>
              </label>
              <div className="flex gap-0.5 rounded-lg bg-muted p-1">
                {(["list", "grid"] as const).map((v) => (
                  <button key={v} aria-label={`${v} view`} onClick={() => setView(v)} className={`grid w-8 place-items-center rounded-md ${view === v ? "bg-card text-foreground shadow-sm" : ""}`}>
                    {v === "list"
                      ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
                      : <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/></svg>}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-3 grid rounded-lg bg-muted p-1 text-sm" style={{ gridTemplateColumns: `repeat(${cats.length}, minmax(0, 1fr))` }}>
              {cats.map((k) => (
                <button key={k} onClick={() => setCat(k)} className={`truncate rounded-md py-1.5 transition ${cat === k ? "bg-card text-foreground shadow-sm" : "hover:text-foreground"}`}>{k}</button>
              ))}
            </div>
            <div className="mt-3 flex gap-2 overflow-x-auto md:hidden">
              {tags.map((t) => (
                <button key={t} onClick={() => setTag(t)} className={`shrink-0 rounded-full px-3 py-1 text-sm ${tag === t ? "bg-foreground text-background" : "bg-muted"}`}>{t}</button>
              ))}
            </div>

            {!data.connected ? (
              <Empty title="Connect your Notion database" body="Link Notion and share a database with a column of X / Twitter post links — they'll show up here." />
            ) : data.error ? (
              <Empty title="Nothing to show yet" body={data.error} />
            ) : list.length === 0 ? (
              <Empty title="No posts match" body="Try another search or filter." />
            ) : view === "list" ? (
              <ul className="mt-10 pb-32">
                {list.map((t) => (
                  <li key={t.id}>
                    <a href={t.url} target="_blank" rel="noreferrer" className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 rounded-md px-2 py-2 hover:bg-muted">
                      <span className="truncate"><span className="text-foreground">{t.authorName}</span>&nbsp;&nbsp;{t.text}</span>
                      <span className="font-mono text-xs leading-6">{fmt(t.date)}</span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </main>

        <SponsorRail />
      </div>

      {data.connected && !data.error && list.length > 0 && view === "grid" && (
        <div className="mx-auto mt-10 max-w-[1100px] columns-1 gap-4 px-4 pb-32 sm:columns-2 lg:columns-3">{gridItems}</div>
      )}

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
