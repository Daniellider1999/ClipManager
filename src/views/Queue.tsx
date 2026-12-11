import { api } from "../api";
import { fmtBytes, isActive } from "../platforms";
import type { Store } from "../types";
import { t } from "../i18n";
import JobRow from "../components/JobRow";
import { IconList, IconUpload } from "../icons";

export default function Queue({ store, toast }: { store: Store; toast: (m: string, k?: "ok" | "err") => void }) {
  const jobs = [...store.jobs].sort((a, b) => b.createdAt - a.createdAt);
  const active = jobs.filter((j) => isActive(j.status) || j.status === "queued");
  const failed = jobs.filter((j) => j.status === "failed");
  const done = jobs.filter((j) => j.status === "done" || j.status === "canceled");
  const speed = active.reduce((s, j) => s + (j.status === "uploading" ? j.speedBps : 0), 0);
  const left = active.reduce((s, j) => s + Math.max(0, j.bytesTotal - j.bytesSent), 0);
  return (
    <main className="main">
      <div className="topbar">
        <div className="title-block">
          <h1>{t("Upload queue")}</h1>
          <span className="sub">{t("{a} active · {f} failed · {d} finished", { a: active.length, f: failed.length, d: done.length })}</span>
        </div>
        <div className="spacer" />
        {done.length > 0 && <button className="btn" onClick={() => api.clearFinished()}>{t("Clear finished")}</button>}
      </div>
      <div className="scroll">
        {active.length > 0 && (
          <div className="queue-summary">
            <div><span className="qs-ic"><IconUpload size={16} /></span><b>{active.length}</b><span className="hint">{t("in progress")}</span></div>
            <div><b className="mono">{(speed / 1024 / 1024).toFixed(1)} MB/s</b><span className="hint">{t("upload speed")}</span></div>
            <div><b className="mono">{fmtBytes(left)}</b><span className="hint">{t("still to send")}</span></div>
          </div>
        )}
        {jobs.filter((j) => j.status !== "scheduled").length === 0 && (
          <div className="empty"><span className="empty-ic"><IconList size={22} /></span><h2>{t("Nothing uploading")}</h2><div>{t("Pick a clip in the Library and press Upload. Progress for every platform shows up here.")}</div></div>
        )}
        {active.length > 0 && <section className="qsection"><h2>{t("In progress")}</h2>{active.map((j) => <JobRow key={j.id} j={j} toast={toast} />)}</section>}
        {failed.length > 0 && <section className="qsection"><h2>{t("Needs attention")}</h2>{failed.map((j) => <JobRow key={j.id} j={j} toast={toast} />)}</section>}
        {done.length > 0 && <section className="qsection"><h2>{t("Finished")}</h2>{done.map((j) => <JobRow key={j.id} j={j} toast={toast} />)}</section>}
      </div>
    </main>
  );
}
