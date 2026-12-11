import type { Job, Store } from "../types";
import { locale, t, tn } from "../i18n";
import JobRow from "../components/JobRow";
import { IconCalendar, IconClock } from "../icons";

export default function Scheduled({ store, toast, openCalendar }: { store: Store; toast: (m: string, k?: "ok" | "err") => void; openCalendar: () => void }) {
  const now = Date.now();
  const upcoming = store.jobs
    .filter((j) => j.scheduledAt && j.scheduledAt > now - 60_000 && j.status !== "canceled" && (j.status === "scheduled" || j.nativeSchedule))
    .sort((a, b) => (a.scheduledAt ?? 0) - (b.scheduledAt ?? 0));
  const days = new Map<string, Job[]>();
  for (const j of upcoming) {
    const key = new Date(j.scheduledAt!).toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" });
    days.set(key, [...(days.get(key) ?? []), j]);
  }
  const localOnes = upcoming.some((j) => !j.nativeSchedule);
  return (
    <main className="main">
      <div className="topbar">
        <div className="title-block">
          <h1>{t("Scheduled")}</h1>
          <span className="sub">{tn(upcoming.length, "{n} upcoming post", "{n} upcoming posts")}</span>
        </div>
        <div className="spacer" />
        <button className="btn" onClick={openCalendar}><IconCalendar size={15} />{t("Calendar view")}</button>
      </div>
      <div className="scroll">
        {localOnes && (
          <div className="notice">
            <IconClock size={18} />
            <div>{t("Instagram and TikTok posts are sent by this PC at the scheduled time, so leave ClipManager running: closing the window keeps it in the tray. YouTube posts are uploaded right away and YouTube publishes them on time, even if this PC is off.")}</div>
          </div>
        )}
        {upcoming.length === 0 && (
          <div className="empty"><span className="empty-ic"><IconClock size={22} /></span><h2>{t("Nothing scheduled")}</h2><div>{t("In the Library, pick a clip, choose Schedule at the bottom of the panel and set a time.")}</div></div>
        )}
        {[...days.entries()].map(([day, js]) => (
          <section className="day" key={day}>
            <h3>{day}<span className="hint"> · {tn(js.length, "{n} post", "{n} posts")}</span></h3>
            {js.map((j) => <JobRow key={j.id} j={j} toast={toast} />)}
          </section>
        ))}
      </div>
    </main>
  );
}
