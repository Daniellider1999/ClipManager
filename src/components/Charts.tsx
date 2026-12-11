import { useState, type ReactNode } from "react";
import { META } from "../platforms";
import type { Platform } from "../types";
import { PLATFORMS } from "../types";
import { locale, t, tn } from "../i18n";
import { DAY } from "../derive";

/** A tooltip that follows the pointer. */
export function useTip() {
  const [tip, setTip] = useState<{ x: number; y: number; body: ReactNode } | null>(null);
  const show = (e: React.MouseEvent, body: ReactNode) => setTip({ x: e.clientX, y: e.clientY, body });
  const hide = () => setTip(null);
  const el = tip ? (
    <div className="tip" style={{ left: Math.min(tip.x + 14, window.innerWidth - 220), top: tip.y + 16 }} role="tooltip">{tip.body}</div>
  ) : null;
  return { el, show, hide };
}

/** Rounds a maximum up to a clean axis end and returns the ticks. */
function ticks(max: number): number[] {
  if (max <= 4) return [0, 1, 2, 3, 4].slice(0, Math.max(2, max + 1));
  const step = [1, 2, 5, 10, 20, 50, 100].find((s) => max / s <= 4) ?? Math.ceil(max / 4);
  const top = Math.ceil(max / step) * step;
  return Array.from({ length: top / step + 1 }, (_, i) => i * step);
}

/** Posts per day as a calendar heatmap: one hue, light to dark. */
export function Heatmap({ days, weekStart }: { days: { day: number; n: number }[]; weekStart: "mon" | "sun" }) {
  const tip = useTip();
  const max = Math.max(1, ...days.map((d) => d.n));
  const level = (n: number) => (n === 0 ? 0 : Math.min(4, Math.ceil((n / max) * 4)));
  const dow = (ms: number) => (weekStart === "mon" ? (new Date(ms).getDay() + 6) % 7 : new Date(ms).getDay());
  // Pad the start so the first column begins on the first day of the week.
  const lead = dow(days[0].day);
  const cells: ({ day: number; n: number } | null)[] = [...Array(lead).fill(null), ...days];
  const weeks: (typeof cells)[] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  const S = 16, G = 4, L = 34, T = 18;
  const w = L + weeks.length * (S + G) + 24;
  const h = T + 7 * (S + G);
  const dayNames = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, (weekStart === "mon" ? 1 : 7) + i).toLocaleDateString(locale(), { weekday: "short" }));
  let lastMonth = -1;
  return (
    <div className="heatmap">
      <svg width={w} height={h} role="img" aria-label={t("Posts per day")}>
        {weeks.map((wk, x) => {
          const first = wk.find(Boolean);
          const m = first ? new Date(first.day).getMonth() : -1;
          const label = m !== lastMonth && first && new Date(first.day).getDate() <= 7 ? new Date(first.day).toLocaleDateString(locale(), { month: "short" }) : null;
          if (label) lastMonth = m;
          return (
            <g key={x} transform={`translate(${L + x * (S + G)},0)`}>
              {label && <text className="axis" x={0} y={11}>{label}</text>}
              {wk.map((c, y) => c && (
                <rect
                  key={y}
                  y={T + y * (S + G)}
                  width={S}
                  height={S}
                  rx={3}
                  className={`hm l${level(c.n)}`}
                  onMouseMove={(e) => tip.show(e, <><b>{tn(c.n, "{n} post", "{n} posts")}</b><div>{new Date(c.day).toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" })}</div></>)}
                  onMouseLeave={tip.hide}
                />
              ))}
            </g>
          );
        })}
        {[0, 2, 4].map((i) => <text key={i} className="axis" x={0} y={T + i * (S + G) + 12}>{dayNames[i]}</text>)}
      </svg>
      <div className="hm-legend">
        <span>{t("Less")}</span>
        {[0, 1, 2, 3, 4].map((l) => <svg key={l} width={11} height={11}><rect width={11} height={11} rx={2.5} className={`hm l${l}`} /></svg>)}
        <span>{t("More")}</span>
      </div>
      {tip.el}
    </div>
  );
}

/** Posts per week, stacked by platform, with a legend, hover details and a table view. */
export function WeeklyColumns({ weeks, table }: { weeks: { start: number; by: Record<Platform, number> }[]; table: boolean }) {
  const tip = useTip();
  const totals = weeks.map((w) => PLATFORMS.reduce((s, p) => s + w.by[p], 0));
  const tk = ticks(Math.max(...totals, 1));
  const top = tk[tk.length - 1];
  const label = (ms: number) => new Date(ms).toLocaleDateString(locale(), { day: "numeric", month: "short" });
  const legend = (
    <div className="legend">
      {PLATFORMS.map((p) => <span key={p}><i style={{ background: `var(--c-${p})` }} />{META[p].label}</span>)}
    </div>
  );
  if (table)
    return (
      <>
        <table className="mini-table">
          <thead><tr><th>{t("Week of")}</th>{PLATFORMS.map((p) => <th key={p} className="num">{META[p].short}</th>)}<th className="num">{t("Total")}</th></tr></thead>
          <tbody>{weeks.map((w, i) => <tr key={w.start}><td>{label(w.start)}</td>{PLATFORMS.map((p) => <td key={p} className="num">{w.by[p]}</td>)}<td className="num">{totals[i]}</td></tr>)}</tbody>
        </table>
      </>
    );
  return (
    <div>
      {legend}
      <div className="cols">
        <div className="cols-plot">
          {tk.map((v) => (
            <div key={v} className="gridline" style={{ bottom: `${(v / top) * 100}%` }}><span>{v}</span></div>
          ))}
          <div className="cols-bars">
            {weeks.map((w, i) => (
              <div
                key={w.start}
                className="col-hit"
                onMouseMove={(e) => tip.show(e, (
                  <>
                    <b>{t("Week of {date}", { date: label(w.start) })}</b>
                    {PLATFORMS.map((p) => <div key={p} className="tip-row"><i style={{ background: `var(--c-${p})` }} />{META[p].label}<span>{w.by[p]}</span></div>)}
                    <div className="tip-row total">{t("Total")}<span>{totals[i]}</span></div>
                  </>
                ))}
                onMouseLeave={tip.hide}
              >
                <div className="col-stack" style={{ height: `${(totals[i] / top) * 100}%` }}>
                  {PLATFORMS.filter((p) => w.by[p] > 0).map((p) => (
                    <div key={p} className="seg-fill" style={{ flexGrow: w.by[p], background: `var(--c-${p})` }} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="cols-x">{weeks.map((w, i) => <span key={w.start}>{i % 2 === weeks.length % 2 ? label(w.start) : ""}</span>)}</div>
      </div>
      {tip.el}
    </div>
  );
}

/** A 14-point trend line: past in a quiet tone, today marked in the accent. */
export function Sparkline({ values }: { values: number[] }) {
  const W = 96, H = 28, P = 4;
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => [P + (i * (W - 2 * P)) / (values.length - 1), H - P - (v / max) * (H - 2 * P)]);
  const last = pts[pts.length - 1];
  return (
    <svg width={W} height={H} className="spark" aria-hidden>
      <polyline points={pts.map((p) => p.join(",")).join(" ")} />
      <circle cx={last[0]} cy={last[1]} r={4} />
    </svg>
  );
}

/** A thin bar showing part of a whole. */
export function Meter({ value, max, tone = "accent" }: { value: number; max: number; tone?: "accent" | "err" | "ok" }) {
  return <div className={`meter ${tone}`}><div style={{ width: `${max ? Math.max(value ? 3 : 0, (value / max) * 100) : 0}%` }} /></div>;
}

export const daysAgo = (n: number) => Date.now() - n * DAY;
