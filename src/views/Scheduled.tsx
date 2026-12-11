import type { Job, Store } from "../types";
import JobRow from "../components/JobRow";
import { IconClock } from "../icons";

export default function Scheduled({ store, toast }: { store: Store; toast: (m: string, k?: "ok" | "err") => void }) {
  const now = Date.now();
  const upcoming = store.jobs
    .filter((j) => j.scheduledAt && j.scheduledAt > now - 60_000 && j.status !== "canceled" && (j.status === "scheduled" || j.nativeSchedule))
    .sort((a, b) => (a.scheduledAt ?? 0) - (b.scheduledAt ?? 0));
  const days = new Map<string, Job[]>();
  for (const j of upcoming) {
    const key = new Date(j.scheduledAt!).toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
    days.set(key, [...(days.get(key) ?? []), j]);
  }
  const localOnes = upcoming.some((j) => !j.nativeSchedule);
  return (
    <main className="main">
      <div className="topbar">
        <h1>Scheduled</h1>
        <span className="sub">{upcoming.length} upcoming post{upcoming.length === 1 ? "" : "s"}</span>
      </div>
      <div className="scroll">
        {localOnes && (
          <div className="notice">
            <IconClock size={18} />
            <div>
              Instagram and TikTok posts are sent by this PC at the scheduled time, so leave ClipManager running: closing the window keeps it in the tray.
              YouTube posts are uploaded right away and YouTube publishes them on time, even if this PC is off.
            </div>
          </div>
        )}
        {upcoming.length === 0 && (
          <div className="empty"><h2>Nothing scheduled</h2><div>In the Library, pick a clip, choose Schedule at the bottom of the panel and set a time.</div></div>
        )}
        {[...days.entries()].map(([day, js]) => (
          <section className="day" key={day}>
            <h3>{day}</h3>
            {js.map((j) => <JobRow key={j.id} j={j} toast={toast} />)}
          </section>
        ))}
      </div>
    </main>
  );
}
