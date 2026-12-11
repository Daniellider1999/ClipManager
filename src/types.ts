export type Platform = "instagram" | "tiktok" | "youtube";
export const PLATFORMS: Platform[] = ["instagram", "tiktok", "youtube"];

export interface Settings {
  googleClientId: string;
  googleClientSecret: string;
  tiktokClientKey: string;
  tiktokClientSecret: string;
  watchFolder: string | null;
  closeToTray: boolean;
  maxParallel: number;
  /** Interface preferences; see prefs.ts. */
  ui: Record<string, unknown>;
}

export interface Clip {
  id: string;
  path: string;
  name: string;
  size: number;
  addedAt: number;
  duration: number | null;
  width: number | null;
  height: number | null;
  /** Board column the user put it in: inbox, ready or published (posted by hand). */
  stage: "inbox" | "ready" | "published" | null;
}

export interface Account {
  platform: Platform;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  connectedAt: number;
  tokenExpiresAt: number;
  tokenRefreshedAt: number;
}

export interface JobOptions {
  caption: string;
  title?: string | null;
  privacy?: string | null;
  madeForKids?: boolean | null;
  allowComments: boolean;
  allowDuet: boolean;
  allowStitch: boolean;
  brandOrganic: boolean;
  brandContent: boolean;
  tiktokMode?: "direct" | "inbox" | null;
  shareToFeed?: boolean | null;
  coverMs?: number | null;
}

export type JobStatus = "scheduled" | "queued" | "uploading" | "processing" | "done" | "failed" | "canceled";

export interface Job {
  id: string;
  batchId: string;
  clipId: string;
  path: string;
  clipName: string;
  platform: Platform;
  options: JobOptions;
  scheduledAt: number | null;
  nativeSchedule: boolean;
  createdAt: number;
  finishedAt: number | null;
  status: JobStatus;
  progress: number;
  stage: string;
  bytesSent: number;
  bytesTotal: number;
  speedBps: number;
  error: string | null;
  resultUrl: string | null;
  remoteId: string | null;
}

export interface Store {
  settings: Settings;
  clips: Clip[];
  accounts: Account[];
  jobs: Job[];
}

export interface VideoStat {
  id: string;
  title: string;
  thumbnail: string | null;
  url: string | null;
  publishedAt: number | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
}

export interface Overview {
  followers: number | null;
  totalViews: number | null;
  totalLikes: number | null;
  videoCount: number | null;
  videos: VideoStat[];
  note: string | null;
}

export interface CreatorInfo {
  nickname: string;
  username: string;
  avatarUrl: string | null;
  privacyOptions: string[];
  commentDisabled: boolean;
  duetDisabled: boolean;
  stitchDisabled: boolean;
  maxDurationSec: number | null;
}
