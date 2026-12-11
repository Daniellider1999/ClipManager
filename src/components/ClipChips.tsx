import { fileSrc } from "../api";
import { META, checks, headline, worst } from "../platforms";
import type { Clip, CreatorInfo, Job, Platform } from "../types";
import { t } from "../i18n";

/** One chip per platform: posted, planned/progress, failed, a problem with the clip, or ready. */
export default function ClipChips({ clip, jobs, platforms, creator }: { clip: Clip; jobs: Job[]; platforms: Platform[]; creator: CreatorInfo | null }) {
  return (
    <>
      {platforms.map((p) => {
        const m = META[p];
        const mine = jobs.filter((j) => j.platform === p).sort((a, b) => b.createdAt - a.createdAt);
        const last = mine.find((j) => j.status !== "canceled");
        const style = { ["--pc" as string]: `var(--c-${p})` };
        if (last?.status === "done") return <span key={p} className="pchip solid" style={style} title={t("Posted to {platform}", { platform: m.label })}>{m.short} ✓</span>;
        if (last && ["scheduled", "queued", "uploading", "processing"].includes(last.status)) {
          const label = last.status === "scheduled" ? t("planned") : last.status === "uploading" ? `${Math.round(last.progress * 100)}%` : last.status === "processing" ? t("processing") : t("queued");
          return <span key={p} className="pchip" style={style} title={last.stage}>{m.short} {label}</span>;
        }
        if (last?.status === "failed") return <span key={p} className="pchip error" title={t("Upload failed: see the queue")}>{m.short} {t("failed")}</span>;
        const cs = checks(clip, p, p === "tiktok" ? creator : null);
        const lvl = worst(cs);
        const top = headline(cs);
        if (lvl !== "ok") return <span key={p} className={`pchip ${lvl}`} title={top.text}>{m.short} {top.short ?? "!"}</span>;
        return <span key={p} className="pchip" style={style} title={t("Ready")}>{m.short}</span>;
      })}
    </>
  );
}

/** A still frame of the clip; also reports its length and size the first time it loads. */
export function Thumb({ clip, onMeta, className = "" }: { clip: Clip; onMeta?: (id: string, d: number, w: number, h: number) => void; className?: string }) {
  return (
    <video
      className={className}
      src={fileSrc(clip.path) + "#t=1"}
      preload="metadata"
      muted
      onLoadedMetadata={(e) => {
        const v = e.currentTarget;
        if (onMeta && clip.duration == null && v.videoWidth) onMeta(clip.id, v.duration, v.videoWidth, v.videoHeight);
      }}
    />
  );
}
