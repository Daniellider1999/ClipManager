// Board columns and dashboard numbers, worked out from clips and upload jobs.
import type { Clip, Job, Platform, Store } from "./types";
import { PLATFORMS } from "./types";
import { t, locale } from "./i18n";

export type Column = "inbox" | "ready" | "scheduled" | "publishing" | "published" | "attention";
export const COLUMNS: Column[] = ["inbox", "ready", "scheduled", "publishing", "published", "attention"];

export const columnLabel = (c: Column) =>
  ({
    inbox: t("Inbox"),
    ready: t("Ready to post"),
    scheduled: t("Scheduled"),
    publishing: t("Publishing"),
    published: t("Published"),
    attention: t("Needs attention"),
  })[c];

export const columnHint = (c: Column) =>
  ({
    inbox: t("New clips land here"),
    ready: t("Edited and waiting for a slot"),
    scheduled: t("Planned with a time"),
    publishing: t("Uploading or processing"),
    published: t("Live on at least one platform"),
    attention: t("An upload failed"),
  })[c];

/** The newest job per platform for each clip. */
export function latestByClip(jobs: Job[]): Map<string, Map<Platform, Job>> {
  const m = new Map<string, Map<Platform, Job>>();
  for (const j of [...jobs].sort((a, b) => a.createdAt - b.createdAt)) {
    if (!m.has(j.clipId)) m.set(j.clipId, new Map());
    m.get(j.clipId)!.set(j.platform, j);
  }
  return m;
}

export function columnOf(clip: Clip, latest?: Map<Platform, Job>): Column {
  const js = latest ? [...latest.values()].filter((j) => j.status !== "canceled") : [];
  const now = Date.now();
  if (js.some((j) => j.status === "failed")) return "attention";
  if (js.some((j) => ["queued", "uploading", "processing"].includes(j.status))) return "publishing";
  if (js.some((j) => j.status === "scheduled" || (j.nativeSchedule && j.status === "done" && (j.scheduledAt ?? 0) > now))) return "scheduled";
  if (js.some((j) => j.status === "done")) return "published";
  if (clip.stage === "published") return "published";
  if (clip.stage === "ready") return "ready";
  return "inbox";
}

/** Whether the user may move this clip by hand (nothing is planned, running or failed for it). */
export const movable = (c: Column) => c === "inbox" || c === "ready" || c === "published";

export function boardOf(store: Store): Record<Column, Clip[]> {
  const latest = latestByClip(store.jobs);
  const out = Object.fromEntries(COLUMNS.map((c) => [c, [] as Clip[]])) as Record<Column, Clip[]>;
  for (const c of [...store.clips].sort((a, b) => b.addedAt - a.addedAt)) out[columnOf(c, latest.get(c.id))].push(c);
  return out;
}

export const DAY = 864e5;
export const startOfDay = (ms: number) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };

/** When a finished job went live: its YouTube publish time if scheduled there, else when it finished. */
export const liveAt = (j: Job) => (j.nativeSchedule && j.scheduledAt ? j.scheduledAt : j.finishedAt ?? j.createdAt);

export const postedJobs = (jobs: Job[]) => jobs.filter((j) => j.status === "done" && liveAt(j) <= Date.now());

/** Posts per day for the last `days` days, oldest first. */
export function perDay(jobs: Job[], days: number): { day: number; n: number }[] {
  const today = startOfDay(Date.now());
  const counts = new Map<number, number>();
  for (const j of postedJobs(jobs)) {
    const d = startOfDay(liveAt(j));
    counts.set(d, (counts.get(d) ?? 0) + 1);
  }
  const out: { day: number; n: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = startOfDay(today - i * DAY + 3_600_000 * 2); // +2 h survives DST shifts
    out.push({ day: d, n: counts.get(d) ?? 0 });
  }
  return out;
}

/** Posts per week and platform for the last `weeks` weeks, oldest first. */
export function perWeek(jobs: Job[], weeks: number, weekStart: "mon" | "sun"): { start: number; by: Record<Platform, number> }[] {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const shift = weekStart === "mon" ? (now.getDay() + 6) % 7 : now.getDay();
  const thisWeek = now.getTime() - shift * DAY;
  const out = Array.from({ length: weeks }, (_, i) => ({
    start: startOfDay(thisWeek - (weeks - 1 - i) * 7 * DAY + 7_200_000),
    by: { instagram: 0, tiktok: 0, youtube: 0 } as Record<Platform, number>,
  }));
  for (const j of postedJobs(jobs)) {
    const at = liveAt(j);
    for (let i = out.length - 1; i >= 0; i--) {
      if (at >= out[i].start) { out[i].by[j.platform]++; break; } // posted jobs are never in the future
    }
  }
  return out;
}

export function upcoming(jobs: Job[]): Job[] {
  const now = Date.now();
  return jobs
    .filter((j) => j.scheduledAt && j.scheduledAt > now && (j.status === "scheduled" || (j.nativeSchedule && j.status !== "canceled" && j.status !== "failed")))
    .sort((a, b) => a.scheduledAt! - b.scheduledAt!);
}

export function relTime(ms: number): string {
  const rtf = new Intl.RelativeTimeFormat(locale(), { numeric: "auto" });
  const diff = ms - Date.now();
  const abs = Math.abs(diff);
  if (abs < 60_000) return t("just now");
  if (abs < 3_600_000) return rtf.format(Math.round(diff / 60_000), "minute");
  if (abs < DAY) return rtf.format(Math.round(diff / 3_600_000), "hour");
  if (abs < 7 * DAY) return rtf.format(Math.round(diff / DAY), "day");
  return new Date(ms).toLocaleDateString(locale(), { day: "numeric", month: "short" });
}

export const shortDay = (ms: number) => new Date(ms).toLocaleDateString(locale(), { weekday: "short", day: "numeric", month: "short" });
export const clock = (ms: number) => new Date(ms).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });

export function greeting(): string {
  const h = new Date().getHours();
  return h < 5 ? t("Good night") : h < 12 ? t("Good morning") : h < 18 ? t("Good afternoon") : t("Good evening");
}

export const platformsUsed = (store: Store): Platform[] => {
  const c = PLATFORMS.filter((p) => store.accounts.some((a) => a.platform === p));
  return c.length ? c : PLATFORMS;
};

/** "boss_no_hit_phase2.mp4" → "boss no hit phase2", which wraps between words. */
export const prettyName = (name: string) => name.replace(/\.[^.]+$/, "").replace(/_+/g, " ").trim();
