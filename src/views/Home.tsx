import type { CreatorInfo, Store } from "../types";
import { locale, t } from "../i18n";
import type { HomeView, UiPrefs } from "../prefs";
import { greeting } from "../derive";
import { IconBoard, IconCalendar, IconPlus, IconRows, IconSettings, IconTiles } from "../icons";
import Overview from "./home/Overview";
import Board from "./home/Board";
import Calendar from "./home/Calendar";
import ClipList from "./home/ClipList";

export type Page = "home" | "library" | "queue" | "scheduled" | "insights" | "accounts" | "settings";

export interface HomeNav {
  go: (p: Page) => void;
  openClip: (id: string) => void;
  importClips: () => void;
  setHomeView: (v: HomeView) => void;
  toast: (m: string, k?: "ok" | "err") => void;
  onMeta: (id: string, d: number, w: number, h: number) => void;
}

export const HOME_VIEWS: [HomeView, () => string, JSX.Element][] = [
  ["overview", () => t("Overview"), <IconTiles size={14} />],
  ["board", () => t("Board"), <IconBoard size={14} />],
  ["calendar", () => t("Calendar"), <IconCalendar size={14} />],
  ["list", () => t("List"), <IconRows size={14} />],
];

export default function Home({ store, prefs, view, nav, creator }: { store: Store; prefs: UiPrefs; view: HomeView; nav: HomeNav; creator: CreatorInfo | null }) {
  const date = new Date().toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" });
  return (
    <main className="main">
      <div className="topbar">
        <div className="title-block">
          <h1>{greeting()}</h1>
          <span className="sub">{date}</span>
        </div>
        <div className="spacer" />
        <div className="seg view-switch" role="tablist" aria-label={t("Dashboard view")}>
          {HOME_VIEWS.map(([v, label, icon]) => (
            <button key={v} role="tab" aria-selected={view === v} className={view === v ? "on" : ""} onClick={() => nav.setHomeView(v)}>{icon}<span>{label()}</span></button>
          ))}
        </div>
        <button className="icon-btn" title={t("Customize")} aria-label={t("Customize")} onClick={() => nav.go("settings")}><IconSettings size={16} /></button>
        <button className="btn primary" onClick={nav.importClips}><IconPlus size={15} />{t("Import clips")}</button>
      </div>
      <div className={`scroll home-scroll ${view}`}>
        {view === "overview" && <Overview store={store} prefs={prefs} nav={nav} />}
        {view === "board" && <Board store={store} nav={nav} creator={creator} />}
        {view === "calendar" && <Calendar store={store} prefs={prefs} nav={nav} />}
        {view === "list" && <ClipList store={store} nav={nav} creator={creator} />}
      </div>
    </main>
  );
}
