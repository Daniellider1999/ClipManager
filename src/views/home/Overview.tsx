import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import ImgOr from "../../components/ImgOr";
import { META, fmtBytes, fmtDur, isActive } from "../../platforms";
import type { Job, Store } from "../../types";
import { PLATFORMS } from "../../types";
import { locale, t, tn } from "../../i18n";
import type { TileId, TilePref, UiPrefs } from "../../prefs";
import {
  COLUMNS, DAY, boardOf, clock, columnLabel, liveAt, perDay, perWeek, postedJobs, relTime, shortDay, startOfDay, upcoming,
} from "../../derive";
import { Heatmap, Meter, Sparkline, WeeklyColumns } from "../../components/Charts";
import {
  IconAlert, IconBoard, IconCalendar, IconCheck, IconClock, IconFolder, IconPlus, IconRows, IconSend, IconSettings, IconSparkle, IconUpload, IconUser, IconX,
} from "../../icons";
import type { HomeNav } from "../Home";

/** The element's width, kept up to date. */
function useWidth(): [(el: HTMLDivElement | null) => void, number] {
  const [w, setW] = useState(0);
  const obs = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: HTMLDivElement | null) => {
    obs.current?.disconnect();
    if (!el) return;
    obs.current = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    obs.current.observe(el);
  }, []);
  return [ref, w];
}

export default function Overview({ store, prefs, nav }: { store: Store; prefs: UiPrefs; nav: HomeNav }) {
  const tiles = prefs.tiles.filter((x) => x.on);
  if (!tiles.length)
    return (
      <div className="empty">
        <IconSparkle size={28} />
        <h2>{t("Your dashboard is empty")}</h2>
        <div>{t("Turn tiles on under Settings › Dashboard.")}</div>
        <button className="btn primary" onClick={() => nav.go("settings")}><IconSettings size={15} />{t("Customize dashboard")}</button>
      </div>
    );
  return (
    <div className="tiles">
      {tiles.map((x) => <TileFor key={x.id} tile={x} store={store} prefs={prefs} nav={nav} />)}
    </div>
  );
}

export const TILE_NAMES: Record<TileId, () => string> = {
  welcome: () => t("Today & getting started"),
  upnext: () => t("Up next"),
  stats: () => t("Key numbers"),
  heatmap: () => t("Posting activity"),
  pipeline: () => t("Pipeline"),
  weekly: () => t("Posts per week"),
  activity: () => t("Recent activity"),
  platforms: () => t("Platforms"),
  library: () => t("Library at a glance"),
};

function Tile({ size, title, sub, action, children, className = "" }: { size: number; title: string; sub?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`tile s${size} ${className}`}>
      <header className="tile-head">
        <div style={{ minWidth: 0 }}>
          <h3>{title}</h3>
          {sub && <div className="hint">{sub}</div>}
        </div>
        {action}
      </header>
      <div className="tile-body">{children}</div>
    </section>
  );
}

function TileFor({ tile, store, prefs, nav }: { tile: TilePref; store: Store; prefs: UiPrefs; nav: HomeNav }) {
  const s = tile.size;
  switch (tile.id) {
    case "welcome": return <Welcome size={s} store={store} prefs={prefs} nav={nav} />;
    case "upnext": return <UpNext size={s} store={store} nav={nav} />;
    case "stats": return <Stats size={s} store={store} />;
    case "heatmap": return <Activity size={s} store={store} prefs={prefs} />;
    case "pipeline": return <Pipeline size={s} store={store} nav={nav} />;
    case "weekly": return <Weekly size={s} store={store} prefs={prefs} />;
    case "activity": return <Feed size={s} store={store} />;
    case "platforms": return <Platforms size={s} store={store} nav={nav} />;
    case "library": return <LibraryGlance size={s} store={store} nav={nav} />;
  }
}

function Welcome({ size, store, prefs, nav }: { size: number; store: Store; prefs: UiPrefs; nav: HomeNav }) {
  const ui = store.settings.ui ?? {};
  const steps: [boolean, string, string, () => void][] = [
    [store.accounts.length > 0, t("Connect an account"), t("Instagram, TikTok or YouTube"), () => nav.go("accounts")],
    [store.clips.length > 0, t("Add your clips"), t("Import files or watch an export folder"), () => nav.importClips()],
    [store.jobs.length > 0, t("Post or schedule a clip"), t("Write captions once, send everywhere"), () => nav.go("library")],
    [Object.keys(ui).some((k) => k !== "language"), t("Make it yours"), t("Theme, layout, language and this dashboard"), () => nav.go("settings")],
  ];
  const done = steps.filter((x) => x[0]).length;
  const today = upcoming(store.jobs).filter((j) => startOfDay(j.scheduledAt!) === startOfDay(Date.now()));
  const live = postedJobs(store.jobs).filter((j) => liveAt(j) > startOfDay(Date.now())).length;

  const incomplete = done < steps.length;
  return (
    <Tile
      size={size}
      className="hero-tile"
      title={incomplete ? t("Getting started") : t("Today")}
      sub={incomplete ? t("{done} of {all} done", { done, all: steps.length }) : shortDay(Date.now())}
      action={incomplete ? <div style={{ width: 120 }}><Meter value={done} max={steps.length} /></div> : undefined}
    >
      {incomplete && (
        <div className="steps-grid">
          {steps.map(([ok, title, sub, go], i) => (
            <button key={i} className={`step ${ok ? "done" : ""}`} onClick={go}>
              <span className="step-n">{ok ? <IconCheck size={14} /> : i + 1}</span>
              <span><b>{title}</b><span className="hint">{sub}</span></span>
            </button>
          ))}
        </div>
      )}
      {!incomplete && <WeekStrip store={store} prefs={prefs} onOpen={() => nav.setHomeView("calendar")} />}
      <div className="today">
        <div className="today-stats">
          <div><span className="big">{today.length}</span><span className="hint">{tn(today.length, "post still to go out today", "posts still to go out today")}</span></div>
          <div><span className="big">{live}</span><span className="hint">{tn(live, "post went live today", "posts went live today")}</span></div>
        </div>
        <div className="today-actions">
          <button className="btn primary" onClick={() => nav.importClips()}><IconPlus size={15} />{t("Import clips")}</button>
          <button className="btn" onClick={() => nav.setHomeView("board")}><IconBoard size={15} />{t("Open board")}</button>
          <button className="btn" onClick={() => nav.setHomeView("calendar")}><IconCalendar size={15} />{t("Calendar")}</button>
        </div>
      </div>
    </Tile>
  );
}

/** This week, one column per day: how many posts went out or are planned, by platform. */
function WeekStrip({ store, prefs, onOpen }: { store: Store; prefs: UiPrefs; onOpen: () => void }) {
  const today = startOfDay(Date.now());
  const shift = prefs.weekStart === "mon" ? (new Date().getDay() + 6) % 7 : new Date().getDay();
  const days = Array.from({ length: 7 }, (_, i) => startOfDay(today + (i - shift) * DAY + 7_200_000));
  const items = store.jobs
    .map((j) => (j.status === "done" ? { j, at: liveAt(j) } : j.scheduledAt && j.status !== "canceled" && j.status !== "failed" ? { j, at: j.scheduledAt } : null))
    .filter(Boolean) as { j: Job; at: number }[];
  return (
    <div className="week-strip">
      {days.map((d) => {
        const mine = items.filter((x) => startOfDay(x.at) === d);
        const date = new Date(d);
        return (
          <button key={d} className={`wday ${d === today ? "today" : ""} ${d < today ? "past" : ""}`} onClick={onOpen}
            title={tn(mine.length, "{n} post", "{n} posts")}>
            <span className="wday-name">{date.toLocaleDateString(locale(), { weekday: "short" })}</span>
            <span className="wday-date">{date.getDate()}</span>
            <span className="wday-n">{mine.length || "–"}</span>
            <span className="wday-dots">{mine.slice(0, 6).map((x) => <i key={x.j.id} className={x.at > Date.now() ? "planned" : ""} style={{ ["--pc" as string]: `var(--c-${x.j.platform})` }} />)}</span>
          </button>
        );
      })}
    </div>
  );
}

function UpNext({ size, store, nav }: { size: number; store: Store; nav: HomeNav }) {
  const next = upcoming(store.jobs).slice(0, 5);
  return (
    <Tile size={size} title={t("Up next")} sub={next.length ? relTime(next[0].scheduledAt!) : t("Nothing planned")} action={<button className="btn ghost sm" onClick={() => nav.go("scheduled")}>{t("All")}</button>}>
      {next.length === 0 ? (
        <div className="tile-empty">
          <IconClock size={22} />
          <div>{t("No posts scheduled.")}</div>
          <button className="btn sm" onClick={() => nav.go("library")}>{t("Plan a post")}</button>
        </div>
      ) : (
        <ul className="agenda">
          {next.map((j) => (
            <li key={j.id} onClick={() => nav.openClip(j.clipId)}>
              <span className="when"><b>{clock(j.scheduledAt!)}</b><span>{shortDay(j.scheduledAt!)}</span></span>
              <span className="what">
                <span className="ellipsis">{j.clipName}</span>
                <span className="hint"><i className="dot" style={{ background: `var(--c-${j.platform})` }} />{META[j.platform].format}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Tile>
  );
}

function Stats({ size, store }: { size: number; store: Store }) {
  const board = useMemo(() => boardOf(store), [store]);
  const days = perDay(store.jobs, 60);
  const last30 = days.slice(30).reduce((s, d) => s + d.n, 0);
  const prev30 = days.slice(0, 30).reduce((s, d) => s + d.n, 0);
  const delta = last30 - prev30;
  const next = upcoming(store.jobs);
  const attention = board.attention.length;
  return (
    <section className={`tile s${size} stat-row`}>
      <div className="kpi">
        <span className="eyebrow">{t("Clips in library")}</span>
        <span className="kpi-v">{store.clips.length}</span>
        <span className="hint">{tn(board.inbox.length + board.ready.length, "{n} not posted yet", "{n} not posted yet")}</span>
      </div>
      <div className="kpi">
        <span className="eyebrow">{t("Posted, last 30 days")}</span>
        <span className="kpi-row"><span className="kpi-v">{last30}</span><Sparkline values={days.slice(-14).map((d) => d.n)} /></span>
        <span className={`hint ${delta > 0 ? "ok-t" : ""}`}>{delta === 0 ? t("Same as the 30 days before") : t("{d} vs the 30 days before", { d: (delta > 0 ? "+" : "−") + Math.abs(delta) })}</span>
      </div>
      <div className="kpi">
        <span className="eyebrow">{t("Scheduled")}</span>
        <span className="kpi-v">{next.length}</span>
        <span className="hint">{next.length ? t("Next: {when}", { when: `${shortDay(next[0].scheduledAt!)}, ${clock(next[0].scheduledAt!)}` }) : t("Nothing planned")}</span>
      </div>
      <div className="kpi">
        <span className="eyebrow">{t("Needs attention")}</span>
        <span className="kpi-v">{attention}</span>
        <span className={`hint status ${attention ? "err-t" : "ok-t"}`}>{attention ? <><IconAlert size={13} />{tn(attention, "{n} clip has a failed upload", "{n} clips have a failed upload")}</> : <><IconCheck size={13} />{t("All good")}</>}</span>
      </div>
    </section>
  );
}

function streak(jobs: Job[]): number {
  const days = new Set(postedJobs(jobs).map((j) => startOfDay(liveAt(j))));
  let d = startOfDay(Date.now());
  if (!days.has(d)) d = startOfDay(d - DAY + 7_200_000);
  let n = 0;
  while (days.has(d)) { n++; d = startOfDay(d - DAY + 7_200_000); }
  return n;
}

function Activity({ size, store, prefs }: { size: number; store: Store; prefs: UiPrefs }) {
  const [ref, width] = useWidth();
  const weeks = Math.max(8, Math.min(53, Math.floor((width - 80) / 20) - 1));
  const days = perDay(store.jobs, 7 * weeks);
  const total = days.reduce((s, d) => s + d.n, 0);
  const st = streak(store.jobs);
  return (
    <Tile size={size} title={t("Posting activity")} sub={<>{t("Posts per day, last {n} weeks", { n: weeks })} · {tn(total, "{n} post", "{n} posts")}{st > 1 ? ` · ${t("{n}-day streak", { n: st })}` : ""}</>}>
      <div ref={ref}>{width > 0 && <Heatmap days={days} weekStart={prefs.weekStart} />}</div>
    </Tile>
  );
}

function Pipeline({ size, store, nav }: { size: number; store: Store; nav: HomeNav }) {
  const board = useMemo(() => boardOf(store), [store]);
  const total = store.clips.length;
  return (
    <Tile size={size} title={t("Pipeline")} sub={t("Clips per board column")} action={<button className="btn ghost sm" onClick={() => nav.setHomeView("board")}>{t("Board")}</button>}>
      <div className="pipeline">
        {COLUMNS.map((c) => (
          <button key={c} className="pipe-row" onClick={() => nav.setHomeView("board")}>
            <span className="pipe-label">{columnLabel(c)}</span>
            <Meter value={board[c].length} max={total} tone={c === "attention" ? "err" : c === "published" ? "ok" : "accent"} />
            <span className="pipe-n">{board[c].length}</span>
          </button>
        ))}
      </div>
    </Tile>
  );
}

function Weekly({ size, store, prefs }: { size: number; store: Store; prefs: UiPrefs }) {
  const [table, setTable] = useState(false);
  const weeks = perWeek(store.jobs, 8, prefs.weekStart);
  return (
    <Tile
      size={size}
      title={t("Posts per week")}
      sub={t("By platform, last 8 weeks")}
      action={<button className="icon-btn" onClick={() => setTable(!table)} title={table ? t("Show chart") : t("Show as table")} aria-label={table ? t("Show chart") : t("Show as table")}>{table ? <IconBoard size={15} /> : <IconRows size={15} />}</button>}
    >
      <WeeklyColumns weeks={weeks} table={table} />
    </Tile>
  );
}

function Feed({ size, store }: { size: number; store: Store }) {
  type Ev = { at: number; icon: ReactNode; tone: string; text: string; sub: string };
  const evs: Ev[] = [];
  for (const j of store.jobs) {
    const p = META[j.platform].label;
    if (j.status === "done") evs.push({ at: liveAt(j), icon: <IconCheck size={13} />, tone: "ok", text: t("Posted to {platform}", { platform: p }), sub: j.clipName });
    else if (j.status === "failed") evs.push({ at: j.finishedAt ?? j.createdAt, icon: <IconX size={13} />, tone: "err", text: t("{platform} upload failed", { platform: p }), sub: j.clipName });
    else if (j.status === "scheduled") evs.push({ at: j.createdAt, icon: <IconClock size={13} />, tone: "", text: t("Scheduled for {platform}", { platform: p }), sub: `${j.clipName} · ${shortDay(j.scheduledAt!)}, ${clock(j.scheduledAt!)}` });
    else if (isActive(j.status) || j.status === "queued") evs.push({ at: j.createdAt, icon: <IconUpload size={13} />, tone: "accent", text: t("Uploading to {platform}", { platform: p }), sub: j.clipName });
  }
  for (const c of store.clips) evs.push({ at: c.addedAt, icon: <IconPlus size={13} />, tone: "", text: t("Clip added"), sub: c.name });
  const list = evs.filter((e) => e.at <= Date.now() + 60_000).sort((a, b) => b.at - a.at).slice(0, 7);
  return (
    <Tile size={size} title={t("Recent activity")}>
      {list.length === 0 ? (
        <div className="tile-empty"><IconSparkle size={22} /><div>{t("Things you do show up here.")}</div></div>
      ) : (
        <ul className="feed">
          {list.map((e, i) => (
            <li key={i}>
              <span className={`feed-ic ${e.tone}`}>{e.icon}</span>
              <span className="what"><span>{e.text}</span><span className="hint ellipsis">{e.sub}</span></span>
              <span className="hint when">{relTime(e.at)}</span>
            </li>
          ))}
        </ul>
      )}
    </Tile>
  );
}

function Platforms({ size, store, nav }: { size: number; store: Store; nav: HomeNav }) {
  const month = startOfDay(new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime());
  const posted = postedJobs(store.jobs);
  return (
    <Tile size={size} title={t("Platforms")} sub={t("Connections and posts this month")} action={<button className="btn ghost sm" onClick={() => nav.go("accounts")}>{t("Accounts")}</button>}>
      <div className="plat-list">
        {PLATFORMS.map((p) => {
          const a = store.accounts.find((x) => x.platform === p);
          const mine = posted.filter((j) => j.platform === p);
          const thisMonth = mine.filter((j) => liveAt(j) >= month).length;
          const last = mine.reduce((m, j) => Math.max(m, liveAt(j)), 0);
          return (
            <div key={p} className="plat-row">
              <ImgOr className="avatar sm" src={a?.avatarUrl} fallback={<span className={`acct-dot big ${a ? "on" : ""}`} style={{ ["--pc" as string]: `var(--c-${p})` }}>{META[p].short}</span>} />
              <span className="what">
                <span style={{ fontWeight: 600 }}>{META[p].label}</span>
                <span className="hint ellipsis">{a ? (a.username ? (a.username.startsWith("@") ? a.username : "@" + a.username) : a.displayName) : t("Not connected")}</span>
              </span>
              {a ? (
                <span className="plat-num"><span><b>{thisMonth}</b> <span className="hint">{t("this month")}</span></span><span className="hint">{last ? t("last post {when}", { when: relTime(last) }) : t("no posts yet")}</span></span>
              ) : (
                <button className="btn sm" onClick={() => nav.go("accounts")}><IconUser size={14} />{t("Connect")}</button>
              )}
            </div>
          );
        })}
      </div>
    </Tile>
  );
}

function LibraryGlance({ size, store, nav }: { size: number; store: Store; nav: HomeNav }) {
  const c = store.clips;
  const secs = c.reduce((s, x) => s + (x.duration ?? 0), 0);
  const bytes = c.reduce((s, x) => s + x.size, 0);
  const vertical = c.filter((x) => x.width && x.height && Math.abs(x.width / x.height - 9 / 16) < 0.02).length;
  const week = c.filter((x) => x.addedAt > Date.now() - 7 * DAY).length;
  const longest = c.reduce((m, x) => Math.max(m, x.duration ?? 0), 0);
  const h = Math.floor(secs / 3600), m = Math.round((secs % 3600) / 60);
  const rows: [string, string][] = [
    [t("Total length"), h ? `${h} h ${m} min` : `${m} min`],
    [t("On disk"), fmtBytes(bytes)],
    [t("Vertical 9:16"), t("{a} of {b}", { a: vertical, b: c.length })],
    [t("Added this week"), String(week)],
    [t("Longest clip"), fmtDur(longest || null)],
    [t("Average length"), fmtDur(c.length ? secs / c.length : null)],
  ];
  return (
    <Tile size={size} title={t("Library at a glance")} sub={store.settings.watchFolder ? <span className="ellipsis" style={{ display: "block" }}><IconFolder size={12} /> {store.settings.watchFolder}</span> : t("No folder watched")} action={<button className="btn ghost sm" onClick={() => nav.go("library")}>{t("Library")}</button>}>
      {c.length === 0 ? (
        <div className="tile-empty"><IconSend size={22} /><div>{t("Your library is empty.")}</div><button className="btn sm" onClick={() => nav.importClips()}><IconPlus size={14} />{t("Import clips")}</button></div>
      ) : (
        <dl className="kv">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      )}
    </Tile>
  );
}
