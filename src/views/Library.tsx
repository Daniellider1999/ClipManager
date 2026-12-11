import { useMemo, useState } from "react";
import { api } from "../api";
import { META, checks, fmtBytes, fmtDur, isActive, ratioLabel, worst } from "../platforms";
import type { Clip, CreatorInfo, Job, Platform, Store } from "../types";
import { PLATFORMS } from "../types";
import { locale, t, tn } from "../i18n";
import type { UiPrefs } from "../prefs";
import { importClips, watchFolder } from "../actions";
import { columnLabel, columnOf, latestByClip } from "../derive";
import { IconEye, IconFolder, IconGrid, IconPlus, IconRows, IconSearch, IconSend } from "../icons";
import Inspector from "../components/Inspector";
import ClipChips, { Thumb } from "../components/ClipChips";
import { JobBar, jobLine } from "../components/JobRow";
import type { PreviewText } from "../components/Preview";

type Filter = "all" | "new" | "planned" | "fix";

interface Props {
  store: Store;
  prefs: UiPrefs;
  setPrefs: (p: Partial<UiPrefs>) => void;
  selected: string | null;
  setSelected: (id: string | null) => void;
  creator: CreatorInfo | null;
  creatorError: string | null;
  dragging: boolean;
  onPreview: (clip: Clip, p: Platform, text: Record<Platform, PreviewText>) => void;
  onMeta: (id: string, duration: number, width: number, height: number) => void;
  toast: (msg: string, kind?: "ok" | "err") => void;
  goQueue: () => void;
  goAccounts: () => void;
}

const blankText = (c: Clip): Record<Platform, PreviewText> => ({ instagram: { caption: "", title: "" }, tiktok: { caption: "", title: "" }, youtube: { caption: "", title: c.name.replace(/\.[^.]+$/, "") } });

export default function Library({ store, prefs, setPrefs, selected, setSelected, creator, creatorError, dragging, onPreview, onMeta, toast, goQueue, goAccounts }: Props) {
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const connected = PLATFORMS.filter((p) => store.accounts.some((a) => a.platform === p));
  const shown = connected.length ? connected : PLATFORMS;

  const jobsByClip = useMemo(() => {
    const m = new Map<string, Job[]>();
    for (const j of store.jobs) m.set(j.clipId, [...(m.get(j.clipId) ?? []), j]);
    return m;
  }, [store.jobs]);
  const latest = useMemo(() => latestByClip(store.jobs), [store.jobs]);

  const counts = useMemo(() => {
    const c = { all: store.clips.length, new: 0, planned: 0, fix: 0 };
    for (const clip of store.clips) {
      const js = jobsByClip.get(clip.id) ?? [];
      if (!js.some((j) => j.status === "done")) c.new++;
      if (js.some((j) => ["scheduled", "queued"].includes(j.status))) c.planned++;
      if (js.some((j) => j.status === "failed") || connected.some((p) => worst(checks(clip, p, creator)) !== "ok")) c.fix++;
    }
    return c;
  }, [store.clips, jobsByClip, creator]); // eslint-disable-line react-hooks/exhaustive-deps

  const clips = useMemo(() => {
    const list = [...store.clips].sort((a, b) => b.addedAt - a.addedAt);
    return list.filter((c) => {
      if (q && !c.name.toLowerCase().includes(q.toLowerCase())) return false;
      const js = jobsByClip.get(c.id) ?? [];
      if (filter === "new") return !js.some((j) => j.status === "done");
      if (filter === "planned") return js.some((j) => ["scheduled", "queued"].includes(j.status));
      if (filter === "fix") return js.some((j) => j.status === "failed") || connected.some((p) => worst(checks(c, p, creator)) !== "ok");
      return true;
    });
  }, [store.clips, q, filter, jobsByClip, creator]); // eslint-disable-line react-hooks/exhaustive-deps

  const clip = store.clips.find((c) => c.id === selected) ?? null;
  const active = store.jobs.filter((j) => isActive(j.status) || j.status === "queued");
  const left = active.reduce((s, j) => s + Math.max(0, j.bytesTotal - j.bytesSent), 0);
  const totalSecs = store.clips.reduce((s, c) => s + (c.duration ?? 0), 0);

  const filters: [Filter, string][] = [["all", t("All")], ["new", t("Not posted")], ["planned", t("Scheduled")], ["fix", t("Needs attention")]];

  return (
    <div className="split">
      <main className="main" style={{ position: "relative" }}>
        <div className="topbar">
          <div className="title-block">
            <h1>{t("Library")}</h1>
            <span className="sub">{tn(store.clips.length, "{n} clip", "{n} clips")}{totalSecs > 0 ? ` · ${Math.round(totalSecs / 60)} min` : ""}{store.settings.watchFolder ? ` · ${store.settings.watchFolder}` : ""}</span>
          </div>
          <div className="spacer" />
          <label className="search"><IconSearch size={14} /><input type="text" placeholder={t("Search clips")} aria-label={t("Search clips")} value={q} onChange={(e) => setQ(e.target.value)} /></label>
          <button className="btn" onClick={() => watchFolder(store, toast)}><IconFolder size={15} />{store.settings.watchFolder ? t("Change folder") : t("Watch folder")}</button>
          <button className="btn primary" onClick={() => importClips(toast)}><IconPlus size={15} />{t("Import clips")}</button>
        </div>
        <div className="filters">
          {filters.map(([k, l]) => (
            <button key={k} className={`chip ${filter === k ? "on" : ""}`} onClick={() => setFilter(k)}>{l}<span className="chip-n">{counts[k]}</span></button>
          ))}
          <div className="spacer" />
          <div className="seg mini" role="group" aria-label={t("Library layout")}>
            <button className={prefs.libraryView === "grid" ? "on" : ""} onClick={() => setPrefs({ libraryView: "grid" })} title={t("Grid")} aria-label={t("Grid")}><IconGrid size={14} /></button>
            <button className={prefs.libraryView === "list" ? "on" : ""} onClick={() => setPrefs({ libraryView: "list" })} title={t("List")} aria-label={t("List")}><IconRows size={14} /></button>
          </div>
          {prefs.libraryView === "grid" && (
            <div className="seg mini" role="group" aria-label={t("Card size")}>
              {(["s", "m", "l"] as const).map((s) => <button key={s} className={prefs.cardSize === s ? "on" : ""} onClick={() => setPrefs({ cardSize: s })}>{s.toUpperCase()}</button>)}
            </div>
          )}
        </div>
        <div className="scroll">
          {store.clips.length === 0 ? (
            <LibraryEmpty onImport={() => importClips(toast)} onWatch={() => watchFolder(store, toast)} connected={connected.length > 0} goAccounts={goAccounts} />
          ) : clips.length === 0 ? (
            <div className="empty"><IconSearch size={24} /><div>{t("No clips match.")}</div><button className="btn sm" onClick={() => { setQ(""); setFilter("all"); }}>{t("Show all clips")}</button></div>
          ) : prefs.libraryView === "grid" ? (
            <div className={`grid size-${prefs.cardSize}`}>
              {clips.map((c) => (
                <button key={c.id} className={`card ${c.id === selected ? "on" : ""}`} onClick={() => setSelected(c.id)} onDoubleClick={() => onPreview(c, connected[0] ?? "tiktok", blankText(c))} title={t("Double-click to preview")}>
                  <div className="thumb">
                    <Thumb clip={c} onMeta={onMeta} />
                    <span className="badge mono" style={{ right: 8, bottom: 8 }}>{fmtDur(c.duration)}</span>
                    <span className="badge" style={{ left: 8, top: 8 }}>{ratioLabel(c)}</span>
                    <span className="thumb-hover"><IconEye size={20} /></span>
                  </div>
                  <div className="card-name">{c.name}</div>
                  <div className="pchips">
                    <ClipChips clip={c} jobs={jobsByClip.get(c.id) ?? []} platforms={shown} creator={creator} />
                    <span className="hint" style={{ marginLeft: "auto", fontSize: 11 }}>{fmtBytes(c.size)}</span>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="lib-list">
              {clips.map((c) => {
                const col = columnOf(c, latest.get(c.id));
                return (
                  <button key={c.id} className={`lib-row ${c.id === selected ? "on" : ""}`} onClick={() => setSelected(c.id)} onDoubleClick={() => onPreview(c, connected[0] ?? "tiktok", blankText(c))}>
                    <span className="lthumb"><Thumb clip={c} onMeta={onMeta} /></span>
                    <span className="lib-main">
                      <span className="ellipsis" style={{ fontWeight: 600 }}>{c.name}</span>
                      <span className="hint mono">{fmtDur(c.duration)} · {ratioLabel(c)} · {fmtBytes(c.size)} · {new Date(c.addedAt).toLocaleDateString(locale(), { day: "numeric", month: "short" })}</span>
                    </span>
                    <span className={`status-pill ${col}`}>{columnLabel(col)}</span>
                    <span className="pchips" style={{ marginTop: 0 }}><ClipChips clip={c} jobs={jobsByClip.get(c.id) ?? []} platforms={shown} creator={creator} /></span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {active.length > 0 && (
          <section className="dock" aria-label={t("Uploading now")}>
            <div className="dock-head">
              <h2>{t("Uploading now")}</h2>
              <span className="hint">{t("{n} active · {left} left", { n: active.length, left: fmtBytes(left) })}</span>
              <div className="spacer" />
              <button className="btn ghost sm" onClick={goQueue}>{t("Open queue")}</button>
            </div>
            <div className="jobs-grid">
              {active.slice(0, 3).map((j) => (
                <div className="jobcard" key={j.id}>
                  <div className="row" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
                    <span style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 8 }}>
                      <span className="dot" style={{ background: `var(--c-${j.platform})` }} />
                      {META[j.platform].format}
                    </span>
                    <span className="mono" style={{ color: "var(--accent-text)" }}>{j.status === "uploading" ? `${Math.round(j.progress * 100)}%` : ""}</span>
                  </div>
                  <div className="hint ellipsis" style={{ marginTop: 4 }}>{j.clipName}</div>
                  <div style={{ margin: "10px 0 8px" }}><JobBar j={j} /></div>
                  <div className="hint ellipsis">{jobLine(j)}</div>
                </div>
              ))}
            </div>
          </section>
        )}
        {dragging && <div className="dropzone">{t("Drop videos to add them")}</div>}
      </main>

      {clip ? (
        <Inspector
          key={clip.id}
          clip={clip}
          accounts={store.accounts}
          creator={creator}
          creatorError={creatorError}
          onPreview={(p, text) => onPreview(clip, p, text)}
          onRemove={async () => { await api.removeClip(clip.id); setSelected(null); }}
          onQueued={(m) => toast(m, "ok")}
          onError={(m) => toast(m, "err")}
        />
      ) : (
        <aside className="inspector">
          <div className="inspector-empty">
            <div className="ie-art" aria-hidden>
              <span className="ie-phone p1" /><span className="ie-phone p2" /><span className="ie-phone p3" />
            </div>
            <h2>{t("Pick a clip")}</h2>
            <div>{t("Select a clip to preview it on a phone and a PC, write captions and send it to Instagram, TikTok and YouTube in one go.")}</div>
            {connected.length === 0 && store.clips.length > 0 && <button className="btn sm" onClick={goAccounts}>{t("Connect an account first")}</button>}
          </div>
        </aside>
      )}
    </div>
  );
}

function LibraryEmpty({ onImport, onWatch, connected, goAccounts }: { onImport: () => void; onWatch: () => void; connected: boolean; goAccounts: () => void }) {
  const steps: [JSX.Element, string, string][] = [
    [<IconPlus size={16} />, t("Add clips"), t("Drop videos on this window, import them, or watch the folder your editor exports to.")],
    [<IconEye size={16} />, t("Preview and caption"), t("See the clip exactly as it shows on a phone and a PC, with each app's buttons on top.")],
    [<IconSend size={16} />, t("Post or schedule"), t("Send it to Instagram, TikTok and YouTube at once, now or at a set time.")],
  ];
  return (
    <div className="lib-empty">
      <div className="hero-art" aria-hidden>
        {PLATFORMS.map((p, i) => (
          <span key={p} className={`art-phone a${i}`} style={{ ["--pc" as string]: `var(--c-${p})` }}>
            <span className="art-play" />
            <span className="art-bar" /><span className="art-bar short" />
          </span>
        ))}
      </div>
      <h2>{t("Add your first clips")}</h2>
      <p className="hint">{t("Everything you add stays on your PC until you post it.")}</p>
      <div className="row" style={{ justifyContent: "center" }}>
        <button className="btn primary lg" onClick={onImport}><IconPlus size={16} />{t("Import clips")}</button>
        <button className="btn lg" onClick={onWatch}><IconFolder size={16} />{t("Watch folder")}</button>
      </div>
      <div className="how">
        {steps.map(([icon, title, sub], i) => (
          <div key={i} className="how-step">
            <span className="how-ic">{icon}</span>
            <b>{i + 1}. {title}</b>
            <span className="hint">{sub}</span>
          </div>
        ))}
      </div>
      {!connected && <div className="hint">{t("Haven't connected an account yet?")} <button className="linkish" onClick={goAccounts}>{t("Open Accounts")}</button></div>}
    </div>
  );
}
