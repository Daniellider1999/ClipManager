import type { Clip, CreatorInfo, JobStatus, Platform } from "./types";
import { locale, t } from "./i18n";

export const META: Record<Platform, { label: string; short: string; format: string; color: string }> = {
  instagram: { label: "Instagram", short: "IG", format: "Instagram Reel", color: "#E04BB0" },
  tiktok: { label: "TikTok", short: "TT", format: "TikTok", color: "#2DD4DB" },
  youtube: { label: "YouTube", short: "YT", format: "YouTube Short", color: "#FF5A4E" },
};

export const TIKTOK_PRIVACY_LABEL: Record<string, string> = {
  PUBLIC_TO_EVERYONE: "Everyone",
  MUTUAL_FOLLOW_FRIENDS: "Friends",
  FOLLOWER_OF_CREATOR: "Followers",
  SELF_ONLY: "Only me",
};

export const CAPTION_LIMIT: Record<Platform, number> = { instagram: 2200, tiktok: 2200, youtube: 5000 };

export type CheckLevel = "ok" | "info" | "warn" | "error";

/** Where to finish an upload by hand when the API can't do it. */
export const MANUAL_UPLOAD_URL: Record<Platform, string> = {
  instagram: "https://www.instagram.com/",
  tiktok: "https://www.tiktok.com/tiktokstudio/upload",
  youtube: "https://studio.youtube.com/",
};
export interface Check {
  level: CheckLevel;
  text: string;
  /** A couple of words for the library card. */
  short?: string;
}

export function ratioLabel(c: Clip): string {
  if (!c.width || !c.height) return "…";
  const r = c.width / c.height;
  if (Math.abs(r - 9 / 16) < 0.02) return "9:16";
  if (Math.abs(r - 16 / 9) < 0.03) return "16:9";
  if (Math.abs(r - 1) < 0.02) return "1:1";
  if (Math.abs(r - 4 / 5) < 0.02) return "4:5";
  return r < 1 ? t("Vertical") : t("Wide");
}

const isVertical916 = (c: Clip) => !!c.width && !!c.height && Math.abs(c.width / c.height - 9 / 16) < 0.02;

export function checks(c: Clip, p: Platform, creator?: CreatorInfo | null): Check[] {
  const out: Check[] = [];
  const d = c.duration;
  if (d == null) return [{ level: "ok", text: t("Reading clip…") }];
  if (d < 3) out.push({ level: "error", text: t("Shorter than 3 seconds"), short: t("too short") });
  if (p === "instagram") {
    if (d > 900) out.push({ level: "error", text: t("Longer than 15 min (API limit)"), short: t("too long") });
    else if (d > 180) out.push({ level: "warn", text: t("Over 3 min: Instagram may not show it as a Reel"), short: t("long") });
  }
  if (p === "tiktok") {
    const max = creator?.maxDurationSec ?? 600;
    if (d > max) out.push({ level: "error", text: t("Longer than this account's {max} limit", { max: fmtDur(max) }), short: t("too long") });
  }
  if (p === "youtube") {
    if (d > 180) out.push({ level: "warn", text: t("Over 3 min: posts as a normal video, not a Short"), short: t("not a Short") });
    if (c.width && c.height && c.width > c.height) out.push({ level: "warn", text: t("Landscape: posts as a normal video, not a Short"), short: t("not a Short") });
  }
  if (c.width && c.height && !isVertical916(c)) out.push({ level: "info", text: t("{ratio}: plays with black bars", { ratio: ratioLabel(c) }) });
  if (!out.some((x) => x.level !== "info")) out.unshift({ level: "ok", text: t("Ready") });
  return out;
}

/** The most serious problem; "info" notes never block or flag a clip. */
export const worst = (cs: Check[]): CheckLevel =>
  cs.some((c) => c.level === "error") ? "error" : cs.some((c) => c.level === "warn") ? "warn" : "ok";

export const headline = (cs: Check[]): Check => {
  const w = worst(cs);
  return cs.find((c) => c.level === w) ?? cs[0];
};

export function fmtDur(s: number | null | undefined): string {
  if (s == null || !isFinite(s)) return "–:––";
  const m = Math.floor(s / 60);
  const sec = Math.round(s % 60);
  return `${m}:${String(sec).padStart(2, "0")}`;
}

export function fmtBytes(b: number): string {
  if (b < 1024 * 1024) return `${Math.max(1, Math.round(b / 1024))} KB`;
  if (b < 1024 ** 3) return `${(b / 1024 / 1024).toFixed(b < 100 * 1024 * 1024 ? 1 : 0)} MB`;
  return `${(b / 1024 ** 3).toFixed(2)} GB`;
}

export function fmtNum(n: number | null | undefined): string {
  if (n == null) return "–";
  const dec = (v: number, d: number) => v.toLocaleString(locale(), { minimumFractionDigits: d, maximumFractionDigits: d });
  if (n >= 1e6) return `${dec(n / 1e6, n >= 1e7 ? 0 : 1)}M`;
  if (n >= 1e4) return `${dec(n / 1e3, n >= 1e5 ? 0 : 1)}K`;
  return n.toLocaleString(locale());
}

export function fmtWhen(ms: number): string {
  const d = new Date(ms);
  const today = new Date();
  const tomorrow = new Date();
  tomorrow.setDate(today.getDate() + 1);
  const time = d.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
  if (d.toDateString() === today.toDateString()) return t("Today {time}", { time });
  if (d.toDateString() === tomorrow.toDateString()) return t("Tomorrow {time}", { time });
  return `${d.toLocaleDateString(locale(), { weekday: "short", day: "numeric", month: "short" })} ${time}`;
}

export const ACTIVE: JobStatus[] = ["uploading", "processing"];
export const isActive = (s: JobStatus) => ACTIVE.includes(s);
