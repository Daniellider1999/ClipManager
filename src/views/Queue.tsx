import { api } from "../api";
import { isActive } from "../platforms";
import type { Store } from "../types";
import JobRow from "../components/JobRow";

export default function Queue({ store, toast }: { store: Store; toast: (m: string, k?: "ok" | "err") => void }) {
  const jobs = [...store.jobs].sort((a, b) => b.createdAt - a.createdAt);
  const active = jobs.filter((j) => isActive(j.status) || j.status === "queued");
  const failed = jobs.filter((j) => j.status === "failed");
  const done = jobs.filter((j) => j.status === "done" || j.status === "canceled");
  return (
    <main className="main">
      <div className="topbar">
        <h1>Upload queue</h1>
        <span className="sub">{active.length} active · {failed.length} failed · {done.length} finished</span>
        <div className="spacer" />
        {done.length > 0 && <button className="btn" onClick={() => api.clearFinished()}>Clear finished</button>}
      </div>
      <div className="scroll">
        {jobs.filter((j) => j.status !== "scheduled").length === 0 && (
          <div className="empty"><h2>Nothing uploading</h2><div>Pick a clip in the Library and press Upload. Progress for every platform shows up here.</div></div>
        )}
        {active.length > 0 && <section className="qsection"><h2>In progress</h2>{active.map((j) => <JobRow key={j.id} j={j} toast={toast} />)}</section>}
        {failed.length > 0 && <section className="qsection"><h2>Needs attention</h2>{failed.map((j) => <JobRow key={j.id} j={j} toast={toast} />)}</section>}
        {done.length > 0 && <section className="qsection"><h2>Finished</h2>{done.map((j) => <JobRow key={j.id} j={j} toast={toast} />)}</section>}
      </div>
    </main>
  );
}
