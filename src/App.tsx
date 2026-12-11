import { useCallback, useEffect, useRef, useState } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { api, errText, onJob, onStore } from "./api";
import { META, isActive } from "./platforms";
import type { Clip, CreatorInfo, Platform, Store } from "./types";
import { PLATFORMS } from "./types";
import { IconCalendar, IconChart, IconGrid, IconList, IconLogo, IconUser } from "./icons";
import Library from "./views/Library";
import Queue from "./views/Queue";
import Scheduled from "./views/Scheduled";
import Insights from "./views/Insights";
import Accounts from "./views/Accounts";
import Preview, { type PreviewText } from "./components/Preview";
import UpdateBanner from "./components/UpdateBanner";

type View = "library" | "queue" | "scheduled" | "insights" | "accounts";
interface Toast { id: number; text: string; kind: "ok" | "err" | "" }

export default function App() {
  const [store, setStore] = useState<Store | null>(null);
  const [view, setView] = useState<View>("library");
  const [selected, setSelected] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ clip: Clip; platform: Platform; text: Record<Platform, PreviewText> } | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [dragging, setDragging] = useState(false);
  const [creator, setCreator] = useState<CreatorInfo | null>(null);
  const [creatorError, setCreatorError] = useState<string | null>(null);
  const tid = useRef(0);

  const toast = useCallback((text: string, kind: "ok" | "err" | "" = "") => {
    const id = ++tid.current;
    setToasts((t) => [...t, { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "err" ? 9000 : 4000);
  }, []);

  // Store + live job updates from the backend.
  useEffect(() => {
    api.getStore().then(setStore);
    const un1 = onStore(setStore);
    const un2 = onJob((j) => setStore((s) => (s ? { ...s, jobs: s.jobs.map((x) => (x.id === j.id ? j : x)) } : s)));
    return () => { un1.then((f) => f()); un2.then((f) => f()); };
  }, []);

  // Notify when uploads finish or fail.
  const lastStatus = useRef(new Map<string, string>());
  useEffect(() => {
    if (!store) return;
    for (const j of store.jobs) {
      const prev = lastStatus.current.get(j.id);
      if (prev && prev !== j.status) {
        if (j.status === "done") toast(`${j.clipName}: ${j.stage}`, "ok");
        if (j.status === "failed") toast(`${META[j.platform].label} upload of ${j.clipName} failed: ${j.error ?? ""}`, "err");
      }
      lastStatus.current.set(j.id, j.status);
    }
  }, [store, toast]);

  // Drag and drop video files onto the window.
  useEffect(() => {
    const un = getCurrentWebview().onDragDropEvent((e) => {
      const p = e.payload;
      if (p.type === "enter" || p.type === "over") setDragging(true);
      else if (p.type === "leave") setDragging(false);
      else if (p.type === "drop") {
        setDragging(false);
        api.addClips(p.paths).then(() => setView("library")).catch((err) => toast(errText(err), "err"));
      }
    });
    return () => { un.then((f) => f()); };
  }, [toast]);

  // Re-scan the watch folder every minute and when the window gets focus.
  const watch = store?.settings.watchFolder;
  useEffect(() => {
    if (!watch) return;
    const scan = () => api.scanFolder().catch(() => {});
    const t = setInterval(scan, 60_000);
    window.addEventListener("focus", scan);
    return () => { clearInterval(t); window.removeEventListener("focus", scan); };
  }, [watch]);

  // TikTok requires fresh creator info whenever the posting screen is shown.
  const tiktokConnected = !!store?.accounts.some((a) => a.platform === "tiktok");
  useEffect(() => {
    if (!tiktokConnected || view !== "library") return;
    api.creatorInfo().then((c) => { setCreator(c); setCreatorError(null); }).catch((e) => { setCreator(null); setCreatorError(errText(e)); });
  }, [tiktokConnected, view, selected]);

  const onMeta = useCallback((id: string, duration: number, width: number, height: number) => {
    api.updateClipMeta(id, duration, width, height);
    setStore((s) => (s ? { ...s, clips: s.clips.map((c) => (c.id === id ? { ...c, duration, width, height } : c)) } : s));
  }, []);

  if (!store) return <div style={{ display: "grid", placeItems: "center", height: "100%", color: "var(--faint)" }}>Loading…</div>;

  const activeCount = store.jobs.filter((j) => isActive(j.status) || j.status === "queued").length;
  const scheduledCount = store.jobs.filter((j) => j.status === "scheduled").length;
  const nav: [View, string, JSX.Element, number][] = [
    ["library", "Library", <IconGrid />, 0],
    ["queue", "Upload queue", <IconList />, activeCount],
    ["scheduled", "Scheduled", <IconCalendar />, scheduledCount],
    ["insights", "Insights", <IconChart />, 0],
    ["accounts", "Accounts", <IconUser />, 0],
  ];

  return (
    <div className="app">
      <nav className="side" aria-label="Main">
        <div className="brand"><span className="brand-mark"><IconLogo size={17} /></span>ClipManager</div>
        {nav.map(([v, label, icon, n]) => (
          <button key={v} className={`nav ${view === v ? "on" : ""}`} onClick={() => setView(v)} aria-current={view === v ? "page" : undefined}>
            {icon}{label}{n > 0 && <span className="count">{n}</span>}
          </button>
        ))}
        <UpdateBanner busyUploads={store.jobs.filter((j) => isActive(j.status)).length} />
        <div className="side-accounts">
          <div className="eyebrow">Accounts</div>
          {PLATFORMS.map((p) => {
            const a = store.accounts.find((x) => x.platform === p);
            return (
              <button key={p} className="acct-row" onClick={() => setView("accounts")}>
                <span className="dot" style={{ background: a ? META[p].color : "#3a3f48" }} />
                <span style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600 }}>{META[p].label}</div>
                  <div className="sub" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 160 }}>
                    {a ? (a.username ? (a.username.startsWith("@") ? a.username : "@" + a.username) : a.displayName) : "Connect…"}
                  </div>
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {view === "library" && (
        <Library
          store={store}
          selected={selected}
          setSelected={setSelected}
          creator={creator}
          creatorError={creatorError}
          dragging={dragging}
          onPreview={(clip, platform, text) => setPreview({ clip, platform, text })}
          onMeta={onMeta}
          toast={toast}
          goQueue={() => setView("queue")}
        />
      )}
      {view === "queue" && <Queue store={store} toast={toast} />}
      {view === "scheduled" && <Scheduled store={store} toast={toast} />}
      {view === "insights" && <Insights store={store} goAccounts={() => setView("accounts")} />}
      {view === "accounts" && <Accounts store={store} toast={toast} />}

      {preview && (
        <Preview clip={store.clips.find((c) => c.id === preview.clip.id) ?? preview.clip} platform={preview.platform} text={preview.text} accounts={store.accounts} onClose={() => setPreview(null)} />
      )}

      <div className="toasts" aria-live="polite">
        {toasts.map((t) => <div key={t.id} className={`toast ${t.kind}`}>{t.text}</div>)}
      </div>
    </div>
  );
}
