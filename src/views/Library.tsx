import { useMemo, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { api, errText, fileSrc } from "../api";
import { META, checks, fmtBytes, fmtDur, headline, isActive, ratioLabel, worst } from "../platforms";
import type { Clip, CreatorInfo, Job, Platform, Store } from "../types";
import { PLATFORMS } from "../types";
import { IconFolder, IconPlus, IconSearch } from "../icons";
import Inspector from "../components/Inspector";
import { JobBar, jobLine } from "../components/JobRow";
import type { PreviewText } from "../components/Preview";

type Filter = "all" | "new" | "planned" | "fix";

interface Props {
  store: Store;
  selected: string | null;
  setSelected: (id: string | null) => void;
  creator: CreatorInfo | null;
  creatorError: string | null;
  dragging: boolean;
  onPreview: (clip: Clip, p: Platform, text: Record<Platform, PreviewText>) => void;
  onMeta: (id: string, duration: number, width: number, height: number) => void;
  toast: (msg: string, kind?: "ok" | "err") => void;
  goQueue: () => void;
}

export const VIDEO_FILTER = [{ name: "Videos", extensions: ["mp4", "mov", "m4v", "webm"] }];

export default function Library({ store, selected, setSelected, creator, creatorError, dragging, onPreview, onMeta, toast, goQueue }: Props) {
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const connected = PLATFORMS.filter((p) => store.accounts.some((a) => a.platform === p));

  const jobsByClip = useMemo(() => {
    const m = new Map<string, Job[]>();
    for (const j of store.jobs) m.set(j.clipId, [...(m.get(j.clipId) ?? []), j]);
    return m;
  }, [store.jobs]);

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

  async function importClips() {
    const picked = await open({ multiple: true, filters: VIDEO_FILTER });
    if (!picked) return;
    const paths = Array.isArray(picked) ? picked : [picked];
    await api.addClips(paths as string[]);
  }

  async function watchFolder() {
    const dir = await open({ directory: true, defaultPath: store.settings.watchFolder ?? undefined });
    if (!dir || Array.isArray(dir)) return;
    try {
      await api.scanFolder(dir);
      toast("Watching that folder: new videos in it appear here automatically", "ok");
    } catch (e) {
      toast(errText(e), "err");
    }
  }

  return (
    <div style={{ display: "flex", flex: 1, minWidth: 0, overflow: "hidden" }}>
      <main className="main" style={{ position: "relative" }}>
        <div className="topbar">
          <h1>Library</h1>
          <span className="sub">{store.clips.length} clip{store.clips.length === 1 ? "" : "s"}{store.settings.watchFolder ? ` · ${store.settings.watchFolder}` : ""}</span>
          <div className="spacer" />
          <label className="search"><IconSearch size={14} /><input type="text" placeholder="Search clips" aria-label="Search clips" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          <button className="btn" onClick={watchFolder}><IconFolder size={15} />{store.settings.watchFolder ? "Change folder" : "Watch folder"}</button>
          <button className="btn primary" onClick={importClips}><IconPlus size={15} />Import clips</button>
        </div>
        <div className="filters">
          {([["all", "All"], ["new", "Not posted"], ["planned", "Scheduled"], ["fix", "Needs attention"]] as [Filter, string][]).map(([k, l]) => (
            <button key={k} className={`chip ${filter === k ? "on" : ""}`} onClick={() => setFilter(k)}>{l}</button>
          ))}
        </div>
        <div className="scroll">
          {store.clips.length === 0 ? (
            <div className="empty">
              <h2>Add your first clips</h2>
              <div>Drop video files anywhere on this window, import them, or pick a folder to watch: everything you export there shows up here.</div>
              <div className="row" style={{ justifyContent: "center" }}>
                <button className="btn primary" onClick={importClips}><IconPlus size={15} />Import clips</button>
                <button className="btn" onClick={watchFolder}><IconFolder size={15} />Watch folder</button>
              </div>
            </div>
          ) : clips.length === 0 ? (
            <div className="empty"><div>No clips match.</div></div>
          ) : (
            <div className="grid">
              {clips.map((c) => (
                <ClipCard
                  key={c.id}
                  clip={c}
                  on={c.id === selected}
                  jobs={jobsByClip.get(c.id) ?? []}
                  platforms={connected.length ? connected : PLATFORMS}
                  creator={creator}
                  onSelect={() => setSelected(c.id)}
                  onOpen={() => onPreview(c, connected[0] ?? "tiktok", { instagram: { caption: "", title: "" }, tiktok: { caption: "", title: "" }, youtube: { caption: "", title: c.name.replace(/\.[^.]+$/, "") } })}
                  onMeta={onMeta}
                />
              ))}
            </div>
          )}
        </div>

        {active.length > 0 && (
          <section className="dock" aria-label="Uploading now">
            <div className="dock-head">
              <h2>Uploading now</h2>
              <span className="hint">{active.length} active · {fmtBytes(left)} left</span>
              <div className="spacer" />
              <button className="btn ghost sm" onClick={goQueue}>Open queue</button>
            </div>
            <div className="jobs-grid">
              {active.slice(0, 3).map((j) => (
                <div className="jobcard" key={j.id}>
                  <div className="row" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
                    <span style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 8 }}>
                      <span className="dot" style={{ background: META[j.platform].color }} />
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
        {dragging && <div className="dropzone">Drop videos to add them</div>}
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
          <div className="empty" style={{ margin: "auto", padding: 24 }}>
            <h2>Pick a clip</h2>
            <div>Select a clip to preview it, write captions and send it to Instagram, TikTok and YouTube in one go.</div>
            {connected.length === 0 && <div className="warn-t">No account is connected yet: open Accounts first.</div>}
          </div>
        </aside>
      )}
    </div>
  );
}

function ClipCard({ clip, on, jobs, platforms, creator, onSelect, onOpen, onMeta }: {
  clip: Clip; on: boolean; jobs: Job[]; platforms: Platform[]; creator: CreatorInfo | null;
  onSelect: () => void; onOpen: () => void; onMeta: Props["onMeta"];
}) {
  return (
    <button className={`card ${on ? "on" : ""}`} onClick={onSelect} onDoubleClick={onOpen} title="Double-click to preview">
      <div className="thumb">
        <video
          src={fileSrc(clip.path) + "#t=1"}
          preload="metadata"
          muted
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            if (clip.duration == null && v.videoWidth) onMeta(clip.id, v.duration, v.videoWidth, v.videoHeight);
          }}
        />
        <span className="badge mono" style={{ right: 8, bottom: 8 }}>{fmtDur(clip.duration)}</span>
        <span className="badge" style={{ left: 8, top: 8 }}>{ratioLabel(clip)}</span>
      </div>
      <div className="card-name">{clip.name}</div>
      <div className="pchips">
        {platforms.map((p) => {
          const m = META[p];
          const done = jobs.some((j) => j.platform === p && j.status === "done");
          const planned = jobs.find((j) => j.platform === p && ["scheduled", "queued", "uploading", "processing"].includes(j.status));
          const failed = jobs.some((j) => j.platform === p && j.status === "failed");
          const cs = checks(clip, p, p === "tiktok" ? creator : null);
          const top = headline(cs);
          const lvl = worst(cs);
          if (done) return <span key={p} className="pchip" title={`Posted to ${m.label}`} style={{ background: m.color, borderColor: m.color, color: "#0E0F12" }}>{m.short} ✓</span>;
          if (planned) {
            const label = planned.status === "scheduled" ? "planned" : planned.status === "uploading" ? `${Math.round(planned.progress * 100)}%` : planned.status === "processing" ? "processing" : "queued";
            return <span key={p} className="pchip" title={planned.stage} style={{ borderColor: m.color, color: m.color }}>{m.short} {label}</span>;
          }
          if (failed) return <span key={p} className="pchip error" title="Upload failed: see the queue">{m.short} failed</span>;
          if (lvl !== "ok") return <span key={p} className={`pchip ${lvl}`} title={top.text}>{m.short} {top.short ?? "!"}</span>;
          return <span key={p} className="pchip" title="Ready" style={{ borderColor: m.color, color: m.color }}>{m.short}</span>;
        })}
        <span className="hint" style={{ marginLeft: "auto", fontSize: 11 }}>{fmtBytes(clip.size)}</span>
      </div>
    </button>
  );
}
