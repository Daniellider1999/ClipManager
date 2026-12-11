import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { api, errText, onJob, onStore } from "./api";
import { META, isActive } from "./platforms";
import type { Clip, CreatorInfo, Platform, Store } from "./types";
import { PLATFORMS } from "./types";
import { setLang, t } from "./i18n";
import { applyPrefs, prefsOf, type HomeView, type UiPrefs } from "./prefs";
import { importClips } from "./actions";
import { IconCalendar, IconChart, IconGrid, IconHome, IconList, IconLogo, IconSettings, IconUser } from "./icons";
import Home, { type HomeNav, type Page } from "./views/Home";
import Library from "./views/Library";
import Queue from "./views/Queue";
import Scheduled from "./views/Scheduled";
import Insights from "./views/Insights";
import Accounts from "./views/Accounts";
import Settings from "./views/Settings";
import Preview, { type PreviewText } from "./components/Preview";
import UpdateBanner from "./components/UpdateBanner";

interface Toast { id: number; text: string; kind: "ok" | "err" | "" }

export default function App() {
  const [store, setStore] = useState<Store | null>(null);
  const [page, setPage] = useState<Page | null>(null);
  const [homeView, setHomeView] = useState<HomeView | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ clip: Clip; platform: Platform; text: Record<Platform, PreviewText> } | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [dragging, setDragging] = useState(false);
  const [creator, setCreator] = useState<CreatorInfo | null>(null);
  const [creatorError, setCreatorError] = useState<string | null>(null);
  const tid = useRef(0);

  const prefs = useMemo(() => (store ? prefsOf(store.settings) : null), [store?.settings]); // eslint-disable-line react-hooks/exhaustive-deps
  // Language must be set before children render, so it's applied during render.
  if (prefs) setLang(prefs.language);
  useEffect(() => {
    if (!prefs) return;
    applyPrefs(prefs);
    if (prefs.theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const on = () => applyPrefs(prefs);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [prefs]);

  const toast = useCallback((text: string, kind: "ok" | "err" | "" = "") => {
    const id = ++tid.current;
    setToasts((x) => [...x, { id, text, kind }]);
    setTimeout(() => setToasts((x) => x.filter((y) => y.id !== id)), kind === "err" ? 9000 : 4000);
  }, []);

  const storeRef = useRef<Store | null>(null);
  storeRef.current = store;
  const setPrefs = useCallback((patch: Partial<UiPrefs>) => {
    const s = storeRef.current;
    if (!s) return;
    const settings = { ...s.settings, ui: { ...(s.settings.ui ?? {}), ...patch } };
    storeRef.current = { ...s, settings };
    setStore(storeRef.current);
    api.saveSettings(settings).catch((e) => toast(errText(e), "err"));
  }, [toast]);

  // Store + live job updates from the backend.
  useEffect(() => {
    api.getStore().then((s) => {
      setStore(s);
      // Remember the guessed language, so the backend writes its messages in it too.
      if (!s.settings.ui?.language) api.saveSettings({ ...s.settings, ui: { ...(s.settings.ui ?? {}), language: prefsOf(s.settings).language } });
    });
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
        if (j.status === "failed") toast(t("{platform} upload of {clip} failed: {error}", { platform: META[j.platform].label, clip: j.clipName, error: j.error ?? "" }), "err");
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
        api.addClips(p.paths).then(() => setPage((v) => (v === "home" || v === "library" ? v : "library"))).catch((err) => toast(errText(err), "err"));
      }
    });
    return () => { un.then((f) => f()); };
  }, [toast]);

  // Re-scan the watch folder every minute and when the window gets focus.
  const watch = store?.settings.watchFolder;
  useEffect(() => {
    if (!watch) return;
    const scan = () => api.scanFolder().catch(() => {});
    const timer = setInterval(scan, 60_000);
    window.addEventListener("focus", scan);
    return () => { clearInterval(timer); window.removeEventListener("focus", scan); };
  }, [watch]);

  const current: Page = page ?? prefs?.startPage ?? "home";
  const view: HomeView = homeView ?? prefs?.homeView ?? "overview";

  // TikTok requires fresh creator info whenever the posting screen is shown.
  const tiktokConnected = !!store?.accounts.some((a) => a.platform === "tiktok");
  useEffect(() => {
    if (!tiktokConnected || current !== "library") return;
    api.creatorInfo().then((c) => { setCreator(c); setCreatorError(null); }).catch((e) => { setCreator(null); setCreatorError(errText(e)); });
  }, [tiktokConnected, current, selected]);

  const onMeta = useCallback((id: string, duration: number, width: number, height: number) => {
    api.updateClipMeta(id, duration, width, height);
    setStore((s) => (s ? { ...s, clips: s.clips.map((c) => (c.id === id ? { ...c, duration, width, height } : c)) } : s));
  }, []);

  const nav: HomeNav = useMemo(() => ({
    go: (p) => setPage(p),
    openClip: (id) => { setSelected(id); setPage("library"); },
    importClips: () => { importClips(toast); },
    setHomeView: (v) => { setHomeView(v); setPage("home"); },
    toast,
    onMeta,
  }), [toast, onMeta]);

  if (!store || !prefs) return <div className="boot"><span className="brand-mark"><IconLogo size={17} /></span></div>;

  const activeCount = store.jobs.filter((j) => isActive(j.status) || j.status === "queued").length;
  const failedCount = store.jobs.filter((j) => j.status === "failed").length;
  const scheduledCount = store.jobs.filter((j) => j.status === "scheduled").length;
  const items: [Page, string, JSX.Element, number, boolean?][] = [
    ["home", t("Home"), <IconHome />, 0],
    ["library", t("Library"), <IconGrid />, 0],
    ["queue", t("Upload queue"), <IconList />, activeCount || failedCount, !activeCount && failedCount > 0],
    ["scheduled", t("Scheduled"), <IconCalendar />, scheduledCount],
    ["insights", t("Insights"), <IconChart />, 0],
    ["accounts", t("Accounts"), <IconUser />, 0],
  ];
  const navBtn = ([v, label, icon, n, bad]: (typeof items)[number]) => (
    <button key={v} className={`nav ${current === v ? "on" : ""}`} onClick={() => setPage(v)} aria-current={current === v ? "page" : undefined} title={prefs.layout === "sidebar" ? undefined : label}>
      {icon}<span className="nav-label">{label}</span>{n > 0 && <span className={`count ${bad ? "bad" : ""}`}>{n}</span>}
    </button>
  );

  return (
    <div className="app">
      <nav className="side" aria-label={t("Main")}>
        <div className="brand"><span className="brand-mark"><IconLogo size={17} /></span><span className="brand-name">ClipManager</span></div>
        <div className="nav-list">{items.map(navBtn)}</div>
        <UpdateBanner busyUploads={store.jobs.filter((j) => isActive(j.status)).length} compact={prefs.layout !== "sidebar"} toast={toast} />
        <div className="side-accounts">
          <div className="eyebrow">{t("Accounts")}</div>
          {PLATFORMS.map((p) => {
            const a = store.accounts.find((x) => x.platform === p);
            const handle = a ? (a.username ? (a.username.startsWith("@") ? a.username : "@" + a.username) : a.displayName) : t("Connect…");
            return (
              <button key={p} className="acct-row" onClick={() => setPage("accounts")} title={`${META[p].label}: ${handle}`}>
                <span className={`acct-dot ${a ? "on" : ""}`} style={{ ["--pc" as string]: `var(--c-${p})` }}>{META[p].short}</span>
                <span className="acct-text">
                  <span style={{ fontWeight: 600 }}>{META[p].label}</span>
                  <span className="sub ellipsis">{handle}</span>
                </span>
              </button>
            );
          })}
        </div>
        {navBtn(["settings", t("Settings"), <IconSettings />, 0])}
      </nav>

      {current === "home" && <Home store={store} prefs={prefs} view={view} nav={nav} creator={creator} />}
      {current === "library" && (
        <Library
          store={store}
          prefs={prefs}
          setPrefs={setPrefs}
          selected={selected}
          setSelected={setSelected}
          creator={creator}
          creatorError={creatorError}
          dragging={dragging}
          onPreview={(clip, platform, text) => setPreview({ clip, platform, text })}
          onMeta={onMeta}
          toast={toast}
          goQueue={() => setPage("queue")}
          goAccounts={() => setPage("accounts")}
        />
      )}
      {current === "queue" && <Queue store={store} toast={toast} />}
      {current === "scheduled" && <Scheduled store={store} toast={toast} openCalendar={() => nav.setHomeView("calendar")} />}
      {current === "insights" && <Insights store={store} goAccounts={() => setPage("accounts")} />}
      {current === "accounts" && <Accounts store={store} toast={toast} />}
      {current === "settings" && <Settings store={store} prefs={prefs} setPrefs={setPrefs} toast={toast} />}
      {dragging && current !== "library" && <div className="dropzone full">{t("Drop videos to add them")}</div>}

      {preview && (
        <Preview clip={store.clips.find((c) => c.id === preview.clip.id) ?? preview.clip} platform={preview.platform} text={preview.text} accounts={store.accounts} onClose={() => setPreview(null)} />
      )}

      <div className="toasts" aria-live="polite">
        {toasts.map((x) => <div key={x.id} className={`toast ${x.kind}`}>{x.text}</div>)}
      </div>
    </div>
  );
}
