import type { Settings } from "./types";
import { guessLang, type Lang } from "./i18n";

export type Theme = "dark" | "midnight" | "light" | "system";
export type Accent = "indigo" | "violet" | "teal" | "amber" | "rose" | "lime";
export type Layout = "sidebar" | "rail" | "top";
export type Density = "comfortable" | "compact";
export type HomeView = "overview" | "board" | "calendar" | "list";
export type StartPage = "home" | "library" | "queue";
export type TileId = "welcome" | "upnext" | "stats" | "heatmap" | "pipeline" | "weekly" | "activity" | "platforms" | "library";
/** Tile width in twelfths of the dashboard. */
export type TileSize = 4 | 6 | 8 | 12;
export interface TilePref { id: TileId; on: boolean; size: TileSize }

export interface UiPrefs {
  theme: Theme;
  accent: Accent;
  layout: Layout;
  density: Density;
  motion: boolean;
  language: Lang;
  startPage: StartPage;
  homeView: HomeView;
  weekStart: "mon" | "sun";
  libraryView: "grid" | "list";
  cardSize: "s" | "m" | "l";
  tiles: TilePref[];
}

export const DEFAULT_TILES: TilePref[] = [
  { id: "welcome", on: true, size: 8 },
  { id: "upnext", on: true, size: 4 },
  { id: "stats", on: true, size: 12 },
  { id: "heatmap", on: true, size: 8 },
  { id: "pipeline", on: true, size: 4 },
  { id: "weekly", on: true, size: 6 },
  { id: "activity", on: true, size: 6 },
  { id: "platforms", on: true, size: 6 },
  { id: "library", on: true, size: 6 },
];

export function defaultPrefs(): UiPrefs {
  const lang = guessLang();
  return {
    theme: "dark",
    accent: "indigo",
    layout: "sidebar",
    density: "comfortable",
    motion: true,
    language: lang,
    startPage: "home",
    homeView: "overview",
    weekStart: "mon",
    libraryView: "grid",
    cardSize: "m",
    tiles: DEFAULT_TILES,
  };
}

/** The saved preferences, with defaults for anything missing or unknown. */
export function prefsOf(s: Settings): UiPrefs {
  const d = defaultPrefs();
  const saved = (s.ui ?? {}) as Partial<UiPrefs>;
  const p = { ...d, ...saved };
  // Keep every known tile exactly once, in the saved order, adding tiles from newer versions.
  const known = new Set(DEFAULT_TILES.map((x) => x.id));
  const tiles = (Array.isArray(saved.tiles) ? saved.tiles : []).filter((x) => known.has(x.id));
  for (const x of DEFAULT_TILES) if (!tiles.some((y) => y.id === x.id)) tiles.push(x);
  p.tiles = tiles;
  return p;
}

/** Accent colours per theme family; validated for contrast against the matching surfaces. */
export const ACCENTS: Record<Accent, { dark: string; light: string }> = {
  indigo: { dark: "#7C9CFF", light: "#3D5BD9" },
  violet: { dark: "#A98BFA", light: "#7046D6" },
  teal: { dark: "#2DCDB8", light: "#0B7D70" },
  amber: { dark: "#F2B04E", light: "#A15C00" },
  rose: { dark: "#FB7C90", light: "#C8254A" },
  lime: { dark: "#A6DC4A", light: "#4C7A0B" },
};

export function resolvedTheme(theme: Theme): "dark" | "midnight" | "light" {
  if (theme !== "system") return theme;
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

/** Applies theme, accent, layout and density to the document. */
export function applyPrefs(p: UiPrefs) {
  const root = document.documentElement;
  const theme = resolvedTheme(p.theme);
  root.dataset.theme = theme;
  root.dataset.layout = p.layout;
  root.dataset.density = p.density;
  root.dataset.motion = p.motion ? "on" : "off";
  root.style.setProperty("--accent", ACCENTS[p.accent][theme === "light" ? "light" : "dark"]);
}
