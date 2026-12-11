import { invoke, convertFileSrc } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { CreatorInfo, Job, JobOptions, Overview, Platform, Settings, Store } from "./types";

export const api = {
  getStore: () => invoke<Store>("get_store"),
  saveSettings: (settings: Settings) => invoke<Store>("save_settings", { settings }),
  addClips: (paths: string[]) => invoke<Store>("add_clips", { paths }),
  scanFolder: (path?: string) => invoke<Store>("scan_folder", { path: path ?? null }),
  removeClip: (id: string) => invoke<Store>("remove_clip", { id }),
  setClipStage: (id: string, stage: "inbox" | "ready" | "published" | null) => invoke<Store>("set_clip_stage", { id, stage }),
  updateClipMeta: (id: string, duration: number, width: number, height: number) =>
    invoke<void>("update_clip_meta", { id, duration, width, height }),
  connect: (platform: Platform, token?: string) => invoke<Store>("connect_account", { platform, token: token ?? null }),
  cancelSignIn: () => invoke<void>("cancel_sign_in"),
  builtinCreds: () => invoke<{ google: boolean; tiktok: boolean; instagram: boolean }>("builtin_creds"),
  disconnect: (platform: Platform) => invoke<Store>("disconnect_account", { platform }),
  overview: (platform: Platform) => invoke<Overview>("account_overview", { platform }),
  creatorInfo: () => invoke<CreatorInfo>("tiktok_creator_info"),
  createJobs: (clipId: string, targets: { platform: Platform; options: JobOptions }[], scheduledAt: number | null) =>
    invoke<Store>("create_jobs", { clipId, targets, scheduledAt }),
  cancelJob: (id: string) => invoke<Store>("cancel_job", { id }),
  retryJob: (id: string) => invoke<Store>("retry_job", { id }),
  postNow: (id: string) => invoke<Store>("post_now", { id }),
  removeJob: (id: string) => invoke<Store>("remove_job", { id }),
  clearFinished: () => invoke<Store>("clear_finished"),
};

export const onStore = (cb: (s: Store) => void) => listen<Store>("store", (e) => cb(e.payload));
export const onJob = (cb: (j: Job) => void) => listen<Job>("job", (e) => cb(e.payload));

export const fileSrc = (path: string) => convertFileSrc(path);

export function errText(e: unknown): string {
  if (typeof e === "string") return e;
  if (e instanceof Error) return e.message;
  return JSON.stringify(e);
}
