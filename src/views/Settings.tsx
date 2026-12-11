import { useEffect, useState, type ReactNode } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { openUrl } from "@tauri-apps/plugin-opener";
import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";
import { api, errText } from "../api";
import type { Settings as S, Store } from "../types";
import { t } from "../i18n";
import { ACCENTS, DEFAULT_TILES, type Accent, type Layout, type Theme, type TilePref, type TileSize, type UiPrefs } from "../prefs";
import { TILE_NAMES } from "./home/Overview";
import { HOME_VIEWS } from "./Home";
import { IconChevronDown, IconChevronUp, IconDownload, IconFolder, IconGlobe, IconGrid, IconInfo, IconPalette, IconRows, IconTiles, IconUpload } from "../icons";

const SECTIONS: [string, () => string, JSX.Element][] = [
  ["appearance", () => t("Appearance"), <IconPalette size={15} />],
  ["language", () => t("Language"), <IconGlobe size={15} />],
  ["workspace", () => t("Workspace"), <IconGrid size={15} />],
  ["dashboard", () => t("Dashboard"), <IconTiles size={15} />],
  ["uploads", () => t("Uploads & system"), <IconUpload size={15} />],
  ["about", () => t("About"), <IconInfo size={15} />],
];

export default function Settings({ store, prefs, setPrefs, toast }: {
  store: Store; prefs: UiPrefs; setPrefs: (p: Partial<UiPrefs>) => void; toast: (m: string, k?: "ok" | "err") => void;
}) {
  const [section, setSection] = useState("appearance");
  const jump = (id: string) => { setSection(id); document.getElementById(`set-${id}`)?.scrollIntoView({ behavior: prefs.motion ? "smooth" : "auto", block: "start" }); };

  return (
    <main className="main">
      <div className="topbar">
        <div className="title-block">
          <h1>{t("Settings")}</h1>
          <span className="sub">{t("Make ClipManager fit the way you work")}</span>
        </div>
      </div>
      <div className="settings-wrap">
        <nav className="settings-nav" aria-label={t("Settings sections")}>
          {SECTIONS.map(([id, label, icon]) => (
            <button key={id} className={`nav ${section === id ? "on" : ""}`} onClick={() => jump(id)}>{icon}<span className="nav-label">{label()}</span></button>
          ))}
        </nav>
        <div className="scroll settings-scroll" onScroll={(e) => {
          const top = (e.currentTarget as HTMLElement).getBoundingClientRect().top;
          const cur = SECTIONS.map(([id]) => id).filter((id) => (document.getElementById(`set-${id}`)?.getBoundingClientRect().top ?? 1e9) - top < 120).pop();
          if (cur && cur !== section) setSection(cur);
        }}>
          <Appearance prefs={prefs} setPrefs={setPrefs} />
          <Language prefs={prefs} setPrefs={setPrefs} />
          <Workspace prefs={prefs} setPrefs={setPrefs} />
          <Dashboard prefs={prefs} setPrefs={setPrefs} />
          <Uploads store={store} toast={toast} />
          <About />
        </div>
      </div>
    </main>
  );
}

function Section({ id, title, sub, children }: { id: string; title: string; sub: string; children: ReactNode }) {
  return (
    <section id={`set-${id}`} className="set-section">
      <h2>{title}</h2>
      <div className="hint">{sub}</div>
      <div className="set-card">{children}</div>
    </section>
  );
}

function Row({ label, sub, children, stack }: { label: string; sub?: string; children: ReactNode; stack?: boolean }) {
  return (
    <div className={`set-row ${stack ? "stack" : ""}`}>
      <div className="set-label"><span>{label}</span>{sub && <span className="hint">{sub}</span>}</div>
      <div className="set-control">{children}</div>
    </div>
  );
}

function Seg<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="seg">
      {options.map(([v, l]) => <button key={v} className={value === v ? "on" : ""} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  );
}

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button className={`switch ${on ? "on" : ""}`} onClick={() => onChange(!on)} aria-pressed={on} aria-label={label}><span className="track" /></button>;
}

type P = { prefs: UiPrefs; setPrefs: (p: Partial<UiPrefs>) => void };

const THEMES: [Theme, () => string, string[]][] = [
  ["dark", () => t("Dark"), ["#0e0f12", "#121419", "#1d2027", "#e8eaed"]],
  ["midnight", () => t("Midnight"), ["#000000", "#08080a", "#141418", "#f2f2f4"]],
  ["light", () => t("Light"), ["#f3f4f6", "#ffffff", "#e9ebef", "#15171c"]],
  ["system", () => t("Match Windows"), ["#0e0f12", "#121419", "#f3f4f6", "#ffffff"]],
];

function Appearance({ prefs, setPrefs }: P) {
  const accentNames: Record<Accent, string> = { indigo: t("Indigo"), violet: t("Violet"), teal: t("Teal"), amber: t("Amber"), rose: t("Rose"), lime: t("Lime") };
  const layouts: [Layout, string, string][] = [
    ["sidebar", t("Sidebar"), t("Labels and accounts always visible")],
    ["rail", t("Icon rail"), t("Slim icon bar, more room for clips")],
    ["top", t("Top bar"), t("Navigation across the top")],
  ];
  return (
    <Section id="appearance" title={t("Appearance")} sub={t("Colours, navigation and spacing.")}>
      <Row label={t("Theme")} stack>
        <div className="choice-grid four">
          {THEMES.map(([id, label, c]) => (
            <button key={id} className={`choice ${prefs.theme === id ? "on" : ""}`} onClick={() => setPrefs({ theme: id })} aria-pressed={prefs.theme === id}>
              <span className="theme-mini" style={{ background: id === "system" ? `linear-gradient(135deg, ${c[0]} 50%, ${c[2]} 50%)` : c[0] }}>
                <span className="tm-side" style={{ background: id === "system" ? "transparent" : c[1] }} />
                <span className="tm-body">
                  <span className="tm-line" style={{ background: c[3], opacity: .8, width: "55%" }} />
                  <span className="tm-card" style={{ background: id === "system" ? "transparent" : c[2] }}><span className="tm-dot" /></span>
                </span>
              </span>
              <span className="choice-label">{label()}</span>
            </button>
          ))}
        </div>
      </Row>
      <Row label={t("Accent colour")} sub={t("Buttons, highlights and charts")}>
        <div className="swatches">
          {(Object.keys(ACCENTS) as Accent[]).map((a) => (
            <button key={a} className={`swatch ${prefs.accent === a ? "on" : ""}`} style={{ background: ACCENTS[a].dark }} onClick={() => setPrefs({ accent: a })} title={accentNames[a]} aria-label={accentNames[a]} aria-pressed={prefs.accent === a} />
          ))}
        </div>
      </Row>
      <Row label={t("Navigation")} stack>
        <div className="choice-grid three">
          {layouts.map(([id, label, sub]) => (
            <button key={id} className={`choice ${prefs.layout === id ? "on" : ""}`} onClick={() => setPrefs({ layout: id })} aria-pressed={prefs.layout === id}>
              <span className={`layout-mini ${id}`}><span className="lm-nav" /><span className="lm-main"><i /><i /><i /><i /></span></span>
              <span className="choice-label">{label}</span>
              <span className="hint">{sub}</span>
            </button>
          ))}
        </div>
      </Row>
      <Row label={t("Density")} sub={t("Compact fits more on screen")}>
        <Seg value={prefs.density} options={[["comfortable", t("Comfortable")], ["compact", t("Compact")]]} onChange={(density) => setPrefs({ density })} />
      </Row>
      <Row label={t("Animations")} sub={t("Transitions and moving progress bars")}>
        <Switch on={prefs.motion} onChange={(motion) => setPrefs({ motion })} label={t("Animations")} />
      </Row>
    </Section>
  );
}

function Language({ prefs, setPrefs }: P) {
  const langs: ["en" | "de", string, string][] = [
    ["en", "English", "Upload to 3 platforms · Tue, 14:00"],
    ["de", "Deutsch", "Auf 3 Plattformen hochladen · Di., 14:00"],
  ];
  return (
    <Section id="language" title={t("Language")} sub={t("For menus, messages, dates and the app preview.")}>
      <Row label={t("Language")} stack>
        <div className="choice-grid two">
          {langs.map(([id, name, sample]) => (
            <button key={id} className={`choice lang ${prefs.language === id ? "on" : ""}`} onClick={() => setPrefs({ language: id })} aria-pressed={prefs.language === id}>
              <span className="lang-code">{id.toUpperCase()}</span>
              <span><span className="choice-label">{name}</span><span className="hint">{sample}</span></span>
            </button>
          ))}
        </div>
      </Row>
      <Row label={t("Week starts on")}>
        <Seg value={prefs.weekStart} options={[["mon", t("Monday")], ["sun", t("Sunday")]]} onChange={(weekStart) => setPrefs({ weekStart })} />
      </Row>
    </Section>
  );
}

function Workspace({ prefs, setPrefs }: P) {
  const descr: Record<string, string> = {
    overview: t("Tiles with numbers, charts and what's next"),
    board: t("Kanban columns from Inbox to Published"),
    calendar: t("Month view of planned and posted clips"),
    list: t("Sortable table of every clip"),
  };
  return (
    <Section id="workspace" title={t("Workspace")} sub={t("What you see first and how clips are shown.")}>
      <Row label={t("Open on")} sub={t("The page ClipManager starts with")}>
        <select className="select" style={{ width: 200 }} value={prefs.startPage} onChange={(e) => setPrefs({ startPage: e.target.value as UiPrefs["startPage"] })}>
          <option value="home">{t("Home")}</option>
          <option value="library">{t("Library")}</option>
          <option value="queue">{t("Upload queue")}</option>
        </select>
      </Row>
      <Row label={t("Home view")} sub={t("You can switch any time on the Home page")} stack>
        <div className="choice-grid four">
          {HOME_VIEWS.map(([id, label, icon]) => (
            <button key={id} className={`choice ${prefs.homeView === id ? "on" : ""}`} onClick={() => setPrefs({ homeView: id })} aria-pressed={prefs.homeView === id}>
              <span className="choice-ic">{icon}</span>
              <span className="choice-label">{label()}</span>
              <span className="hint">{descr[id]}</span>
            </button>
          ))}
        </div>
      </Row>
      <Row label={t("Library layout")}>
        <div className="seg">
          <button className={prefs.libraryView === "grid" ? "on" : ""} onClick={() => setPrefs({ libraryView: "grid" })}><IconGrid size={14} />{t("Grid")}</button>
          <button className={prefs.libraryView === "list" ? "on" : ""} onClick={() => setPrefs({ libraryView: "list" })}><IconRows size={14} />{t("List")}</button>
        </div>
      </Row>
      <Row label={t("Card size")} sub={t("In the grid layout")}>
        <Seg value={prefs.cardSize} options={[["s", t("Small")], ["m", t("Medium")], ["l", t("Large")]]} onChange={(cardSize) => setPrefs({ cardSize })} />
      </Row>
    </Section>
  );
}

function Dashboard({ prefs, setPrefs }: P) {
  const tiles = prefs.tiles;
  const set = (next: TilePref[]) => setPrefs({ tiles: next });
  const move = (i: number, d: -1 | 1) => { const n = [...tiles]; [n[i], n[i + d]] = [n[i + d], n[i]]; set(n); };
  const sizes: [TileSize, string][] = [[4, "⅓"], [6, "½"], [8, "⅔"], [12, t("Full")]];
  return (
    <Section id="dashboard" title={t("Dashboard")} sub={t("Choose which tiles the Overview shows, their order and width.")}>
      <div className="tile-list">
        {tiles.map((x, i) => (
          <div key={x.id} className={`tile-item ${x.on ? "" : "off"}`}>
            <Switch on={x.on} onChange={(on) => set(tiles.map((y) => (y.id === x.id ? { ...y, on } : y)))} label={TILE_NAMES[x.id]()} />
            <span className="tile-name">{TILE_NAMES[x.id]()}</span>
            <div className="seg sizes" aria-label={t("Width")}>
              {sizes.map(([s, l]) => <button key={s} className={x.size === s ? "on" : ""} disabled={!x.on} onClick={() => set(tiles.map((y) => (y.id === x.id ? { ...y, size: s } : y)))}>{l}</button>)}
            </div>
            <button className="icon-btn" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t("Move up")}><IconChevronUp size={15} /></button>
            <button className="icon-btn" disabled={i === tiles.length - 1} onClick={() => move(i, 1)} aria-label={t("Move down")}><IconChevronDown size={15} /></button>
          </div>
        ))}
      </div>
      <div className="set-foot"><button className="btn sm" onClick={() => set(DEFAULT_TILES)}>{t("Reset to default")}</button></div>
    </Section>
  );
}

function Uploads({ store, toast }: { store: Store; toast: (m: string, k?: "ok" | "err") => void }) {
  const [autostart, setAutostart] = useState(false);
  useEffect(() => { isEnabled().then(setAutostart).catch(() => {}); }, []);
  const s = store.settings;
  const save = (patch: Partial<S>) => api.saveSettings({ ...s, ...patch }).catch((e) => toast(errText(e), "err"));
  return (
    <Section id="uploads" title={t("Uploads & system")} sub={t("How ClipManager runs in the background.")}>
      <Row label={t("Start with Windows")} sub={t("Starts in the tray, so scheduled posts go out")}>
        <Switch on={autostart} label={t("Start with Windows")} onChange={async (v) => {
          try { if (v) await enable(); else await disable(); setAutostart(await isEnabled()); } catch (err) { toast(errText(err), "err"); }
        }} />
      </Row>
      <Row label={t("Keep running in the tray")} sub={t("Closing the window doesn't stop uploads")}>
        <Switch on={s.closeToTray} onChange={(closeToTray) => save({ closeToTray })} label={t("Keep running in the tray")} />
      </Row>
      <Row label={t("Uploads at the same time")} sub={t("More is faster on a quick connection")}>
        <Seg value={String(s.maxParallel)} options={[["1", "1"], ["2", "2"], ["3", "3"], ["4", "4"]]} onChange={(v) => save({ maxParallel: Number(v) })} />
      </Row>
      <Row label={t("Watch folder")} sub={s.watchFolder ?? t("Not set: new videos there are added automatically")}>
        {s.watchFolder ? <button className="btn sm" onClick={() => save({ watchFolder: null })}>{t("Stop watching")}</button>
          : <span className="hint"><IconFolder size={13} /> {t("Set it in the Library")}</span>}
      </Row>
    </Section>
  );
}

function About() {
  const [version, setVersion] = useState("");
  useEffect(() => { getVersion().then(setVersion).catch(() => {}); }, []);
  return (
    <Section id="about" title={t("About")} sub={t("Version and updates.")}>
      <Row label="ClipManager" sub={t("Version {v}", { v: version })}>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn sm" onClick={() => window.dispatchEvent(new Event("clipmanager:check-update"))}><IconDownload size={14} />{t("Check for updates")}</button>
          <button className="btn ghost sm" onClick={() => openUrl("https://github.com/Daniellider1999/ClipManager/releases")}>{t("Release notes")}</button>
          <button className="btn ghost sm" onClick={() => openUrl("https://daniellider1999.github.io/ClipManager/privacy.html")}>{t("Privacy Policy")}</button>
          <button className="btn ghost sm" onClick={() => openUrl("https://daniellider1999.github.io/ClipManager/terms.html")}>{t("Terms of Service")}</button>
        </div>
      </Row>
    </Section>
  );
}
