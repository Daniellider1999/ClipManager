import { openUrl, revealItemInDir } from "@tauri-apps/plugin-opener";
import { api, fileSrc } from "../api";
import { MANUAL_UPLOAD_URL, META, fmtBytes, fmtWhen } from "../platforms";
import type { Job } from "../types";
import { t } from "../i18n";
import { clock } from "../derive";
import { IconExternal, IconHand, IconRetry, IconSend, IconTrash, IconX } from "../icons";

export function eta(j: Job): string {
  if (j.speedBps <= 0 || j.bytesTotal <= j.bytesSent) return "";
  const s = (j.bytesTotal - j.bytesSent) / j.speedBps;
  return s < 60 ? t("{n} s left", { n: Math.ceil(s) }) : t("{n} min left", { n: Math.ceil(s / 60) });
}

export function JobBar({ j }: { j: Job }) {
  const cls = j.status === "processing" ? "processing" : j.status === "done" ? "done" : "";
  const pct = j.status === "processing" || j.status === "done" ? 100 : Math.round(j.progress * 100);
  return <div className={`bar ${cls}`}><div style={{ width: `${pct}%` }} /></div>;
}

export function jobLine(j: Job): string {
  switch (j.status) {
    case "uploading":
      return j.bytesTotal ? t("{sent} of {total} · {speed} MB/s · {eta}", { sent: fmtBytes(j.bytesSent), total: fmtBytes(j.bytesTotal), speed: (j.speedBps / 1024 / 1024).toFixed(1), eta: eta(j) }) : j.stage;
    case "scheduled":
      return j.scheduledAt ? t("Posts at {time}", { time: clock(j.scheduledAt) }) : j.stage;
    case "queued":
      return t("Waiting for a free upload slot");
    default:
      return j.stage;
  }
}

/** Copies the caption, shows the file in Explorer and opens the platform's upload page. */
export async function uploadByHand(j: Job, toast?: (m: string, k?: "ok" | "err") => void) {
  const text = j.platform === "youtube" && j.options.title ? `${j.options.title}\n\n${j.options.caption}` : j.options.caption;
  try { await navigator.clipboard.writeText(text); } catch { /* clipboard is optional */ }
  try { await revealItemInDir(j.path); } catch { /* file may have moved */ }
  await openUrl(MANUAL_UPLOAD_URL[j.platform]);
  toast?.(t("Caption copied and the file is shown in Explorer. Drag it into the {platform} upload page.", { platform: META[j.platform].label }), "ok");
}

export default function JobRow({ j, toast }: { j: Job; toast?: (m: string, k?: "ok" | "err") => void }) {
  const m = META[j.platform];
  const canCancel = ["scheduled", "queued", "uploading", "processing"].includes(j.status);
  const canRetry = j.status === "failed" || j.status === "canceled";
  const showBar = ["uploading", "processing", "done"].includes(j.status);
  return (
    <div className={`qrow ${j.status}`}>
      <div className="qthumb"><video src={fileSrc(j.path) + "#t=1"} preload="metadata" muted /></div>
      <div className="qmeta">
        <div className="qtitle">
          <span className="dot" style={{ background: `var(--c-${j.platform})` }} />
          <span className="name">{j.clipName}</span>
          <span style={{ color: "var(--faint)", fontWeight: 400, whiteSpace: "nowrap" }}>→ {m.format}</span>
          {j.status === "uploading" && <span className="mono" style={{ marginLeft: "auto", color: "var(--accent-text)" }}>{Math.round(j.progress * 100)}%</span>}
        </div>
        {showBar && <JobBar j={j} />}
        <div className="qsub">
          <span className={j.status === "done" ? "ok-t" : j.status === "failed" ? "err-t" : ""}>{j.status === "failed" ? t("Failed") : jobLine(j)}</span>
          {j.nativeSchedule && j.scheduledAt && j.status !== "done" && <span>{t("Goes live {when}", { when: fmtWhen(j.scheduledAt) })}</span>}
          {j.finishedAt && j.status !== "failed" && <span>{fmtWhen(j.finishedAt)}</span>}
        </div>
        {j.error && <div className="qerr">{j.error}</div>}
      </div>
      <div className="qactions">
        {j.status === "scheduled" && <button className="btn sm" onClick={() => api.postNow(j.id)} title={t("Upload now instead of waiting")}><IconSend size={14} />{t("Post now")}</button>}
        {canRetry && <button className="btn sm" onClick={() => uploadByHand(j, toast)} title={t("Open the upload page and do it yourself")}><IconHand size={14} />{t("Upload by hand")}</button>}
        {j.resultUrl && <button className="icon-btn" onClick={() => openUrl(j.resultUrl!)} aria-label={t("Open post")} title={t("Open post")}><IconExternal size={15} /></button>}
        {canRetry && <button className="icon-btn" onClick={() => api.retryJob(j.id)} aria-label={t("Retry")} title={t("Retry")}><IconRetry size={15} /></button>}
        {canCancel && <button className="icon-btn" onClick={() => api.cancelJob(j.id)} aria-label={t("Cancel")} title={t("Cancel")}><IconX size={15} /></button>}
        {!canCancel && <button className="icon-btn" onClick={() => api.removeJob(j.id)} aria-label={t("Remove from list")} title={t("Remove from list")}><IconTrash size={15} /></button>}
      </div>
    </div>
  );
}
