import { useMemo, useState } from "react";
import { META } from "../../platforms";
import type { Job, Store } from "../../types";
import { locale, t, tn } from "../../i18n";
import type { UiPrefs } from "../../prefs";
import { DAY, boardOf, clock, liveAt, startOfDay } from "../../derive";
import { IconChevronLeft, IconChevronRight } from "../../icons";
import { Thumb } from "../../components/ClipChips";
import type { HomeNav } from "../Home";

interface Entry { job: Job; at: number; posted: boolean }

export default function Calendar({ store, prefs, nav }: { store: Store; prefs: UiPrefs; nav: HomeNav }) {
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); });
  const m = new Date(month);
  const first = new Date(m.getFullYear(), m.getMonth(), 1);
  const lead = prefs.weekStart === "mon" ? (first.getDay() + 6) % 7 : first.getDay();
  const start = new Date(first.getFullYear(), first.getMonth(), 1 - lead).getTime();
  const cells = Array.from({ length: 42 }, (_, i) => startOfDay(start + i * DAY + 7_200_000));
  const today = startOfDay(Date.now());

  const byDay = useMemo(() => {
    const map = new Map<number, Entry[]>();
    for (const j of store.jobs) {
      let e: Entry | null = null;
      if (j.status === "done") e = { job: j, at: liveAt(j), posted: liveAt(j) <= Date.now() };
      else if (j.scheduledAt && (j.status === "scheduled" || j.status === "queued" || j.status === "uploading" || j.status === "processing")) e = { job: j, at: j.scheduledAt, posted: false };
      if (!e) continue;
      const d = startOfDay(e.at);
      map.set(d, [...(map.get(d) ?? []), e]);
    }
    for (const list of map.values()) list.sort((a, b) => a.at - b.at);
    return map;
  }, [store.jobs]);

  const board = useMemo(() => boardOf(store), [store]);
  const waiting = [...board.ready, ...board.inbox].slice(0, 8);
  const weekdays = cells.slice(0, 7).map((d) => new Date(d).toLocaleDateString(locale(), { weekday: "short" }));
  const inMonth = cells.filter((d) => new Date(d).getMonth() === m.getMonth());
  const planned = inMonth.reduce((s, d) => s + (byDay.get(d)?.filter((e) => !e.posted).length ?? 0), 0);
  const posted = inMonth.reduce((s, d) => s + (byDay.get(d)?.filter((e) => e.posted).length ?? 0), 0);
  const shift = (n: number) => setMonth(new Date(m.getFullYear(), m.getMonth() + n, 1).getTime());

  return (
    <div className="cal-wrap">
      <div className="cal">
        <div className="cal-head">
          <h2>{m.toLocaleDateString(locale(), { month: "long", year: "numeric" })}</h2>
          <span className="hint">{tn(posted, "{n} posted", "{n} posted")} · {tn(planned, "{n} planned", "{n} planned")}</span>
          <div className="spacer" />
          <button className="icon-btn" onClick={() => shift(-1)} aria-label={t("Previous month")}><IconChevronLeft /></button>
          <button className="btn sm" onClick={() => { const d = new Date(); setMonth(new Date(d.getFullYear(), d.getMonth(), 1).getTime()); }}>{t("Today")}</button>
          <button className="icon-btn" onClick={() => shift(1)} aria-label={t("Next month")}><IconChevronRight /></button>
        </div>
        <div className="cal-grid">
          {weekdays.map((w) => <div key={w} className="cal-wd">{w}</div>)}
          {cells.map((d) => {
            const list = byDay.get(d) ?? [];
            const out = new Date(d).getMonth() !== m.getMonth();
            return (
              <div key={d} className={`cal-day ${out ? "out" : ""} ${d === today ? "today" : ""} ${d < today ? "past" : ""}`}>
                <span className="cal-n">{new Date(d).getDate()}</span>
                {list.slice(0, 3).map((e) => (
                  <button key={e.job.id} className={`cal-ev ${e.posted ? "posted" : ""}`} style={{ ["--pc" as string]: `var(--c-${e.job.platform})` }}
                    onClick={() => nav.openClip(e.job.clipId)} title={`${META[e.job.platform].format} · ${e.job.clipName}`}>
                    <span className="mono">{clock(e.at)}</span>
                    <span className="ellipsis">{e.job.clipName}</span>
                  </button>
                ))}
                {list.length > 3 && <span className="cal-more">{t("+{n} more", { n: list.length - 3 })}</span>}
              </div>
            );
          })}
        </div>
        <div className="legend" style={{ marginTop: 10 }}>
          <span><i className="ev-key planned" />{t("Planned")}</span>
          <span><i className="ev-key posted" />{t("Posted")}</span>
          <span className="hint">{t("The coloured edge shows the platform.")}</span>
        </div>
      </div>
      <aside className="cal-side">
        <h3>{t("Waiting for a date")}</h3>
        <div className="hint">{t("Clips in Inbox and Ready. Click one to schedule it.")}</div>
        {waiting.length === 0 && <div className="tile-empty" style={{ padding: "24px 0" }}>{t("Everything is planned.")}</div>}
        {waiting.map((c) => (
          <button key={c.id} className="side-clip" onClick={() => nav.openClip(c.id)}>
            <span className="sthumb"><Thumb clip={c} onMeta={nav.onMeta} /></span>
            <span className="ellipsis">{c.name}</span>
          </button>
        ))}
      </aside>
    </div>
  );
}
