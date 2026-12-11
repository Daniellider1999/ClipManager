import { useMemo, useRef, useState } from "react";
import { api } from "../../api";
import { fmtDur, ratioLabel } from "../../platforms";
import type { Clip, CreatorInfo, Job, Store } from "../../types";
import { t } from "../../i18n";
import { COLUMNS, boardOf, prettyName, clock, columnHint, columnLabel, latestByClip, movable, platformsUsed, shortDay, type Column } from "../../derive";
import ClipChips, { Thumb } from "../../components/ClipChips";
import { JobBar } from "../../components/JobRow";
import { IconAlert, IconCheck, IconClock, IconPlus, IconSend, IconUpload } from "../../icons";
import type { HomeNav } from "../Home";

const COL_ICON: Record<Column, JSX.Element> = {
  inbox: <IconPlus size={14} />,
  ready: <IconSend size={14} />,
  scheduled: <IconClock size={14} />,
  publishing: <IconUpload size={14} />,
  published: <IconCheck size={14} />,
  attention: <IconAlert size={14} />,
};

interface Drag { id: string; from: Column; x: number; y: number; dx: number; dy: number; w: number; started: boolean; over: Column | null }

export default function Board({ store, nav, creator }: { store: Store; nav: HomeNav; creator: CreatorInfo | null }) {
  const board = useMemo(() => boardOf(store), [store]);
  const latest = useMemo(() => latestByClip(store.jobs), [store.jobs]);
  const platforms = platformsUsed(store);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const update = (d: Drag | null) => { dragRef.current = d; setDrag(d); };

  function down(e: React.PointerEvent, clip: Clip, from: Column) {
    if (e.button !== 0) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    update({ id: clip.id, from, x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width, started: false, over: null });
    const move = (ev: PointerEvent) => {
      const d = dragRef.current!;
      const started = d.started || Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 5;
      const col = (document.elementsFromPoint(ev.clientX, ev.clientY).find((el) => (el as HTMLElement).dataset?.col) as HTMLElement | undefined)?.dataset.col as Column | undefined;
      update({ ...d, x: ev.clientX, y: ev.clientY, started, over: col ?? null });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      const d = dragRef.current!;
      update(null);
      if (!d.started) return nav.openClip(d.id);
      if (d.over && d.over !== d.from) drop(d.id, d.from, d.over);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  function drop(id: string, from: Column, to: Column) {
    if (!movable(from)) return nav.toast(t("This clip has uploads planned or running. Manage them in the queue."));
    if (to === "scheduled" || to === "publishing") {
      nav.toast(t("Pick the platforms and a time in the panel on the right."));
      return nav.openClip(id);
    }
    if (to === "attention") return;
    api.setClipStage(id, to);
  }

  const dragged = drag?.started ? store.clips.find((c) => c.id === drag.id) : null;
  return (
    <div className={`board ${drag?.started ? "dragging" : ""}`}>
      {COLUMNS.map((col) => {
        const target = drag?.started && drag.over === col && col !== drag.from;
        const allowed = drag?.started ? movable(drag.from) && col !== "attention" : true;
        return (
          <section key={col} className={`bcol ${col} ${target ? (allowed ? "over" : "nope") : ""}`} data-col={col}>
            <header>
              <span className={`bcol-ic ${col}`}>{COL_ICON[col]}</span>
              <span className="bcol-title">{columnLabel(col)}</span>
              <span className="bcol-n">{board[col].length}</span>
            </header>
            <div className="hint bcol-hint">{columnHint(col)}</div>
            <div className="bcol-cards">
              {board[col].map((c) => (
                <BoardCard key={c.id} clip={c} col={col} jobs={[...(latest.get(c.id)?.values() ?? [])]} allJobs={store.jobs} platforms={platforms} creator={creator}
                  ghost={drag?.started && drag.id === c.id} onDown={(e) => down(e, c, col)} onMeta={nav.onMeta} />
              ))}
              {board[col].length === 0 && <div className="bcol-empty">{col === "inbox" ? <button className="btn ghost sm" onClick={() => nav.importClips()}><IconPlus size={14} />{t("Import clips")}</button> : t("Nothing here")}</div>}
            </div>
          </section>
        );
      })}
      {dragged && drag && (
        <div className="bcard floating" style={{ left: drag.x - drag.dx, top: drag.y - drag.dy, width: drag.w }}>
          <div className="bcard-name ellipsis">{dragged.name}</div>
        </div>
      )}
    </div>
  );
}

function BoardCard({ clip, col, jobs, allJobs, platforms, creator, ghost, onDown, onMeta }: {
  clip: Clip; col: Column; jobs: Job[]; allJobs: Job[]; platforms: ReturnType<typeof platformsUsed>; creator: CreatorInfo | null;
  ghost?: boolean; onDown: (e: React.PointerEvent) => void; onMeta: HomeNav["onMeta"];
}) {
  const next = jobs.filter((j) => j.scheduledAt && (j.status === "scheduled" || j.nativeSchedule)).sort((a, b) => a.scheduledAt! - b.scheduledAt!)[0];
  const running = jobs.find((j) => j.status === "uploading" || j.status === "processing");
  const err = jobs.find((j) => j.status === "failed");
  return (
    <div className={`bcard ${ghost ? "ghost" : ""}`} onPointerDown={onDown} role="button" tabIndex={0} title={t("Click to open, drag to move")}>
      <div className="bcard-top">
        <div className="bthumb"><Thumb clip={clip} onMeta={onMeta} /></div>
        <div className="bcard-text">
          <div className="bcard-name" title={clip.name}>{prettyName(clip.name)}</div>
          <div className="hint mono">{fmtDur(clip.duration)} · {ratioLabel(clip)}</div>
          {col === "scheduled" && next && <div className="bcard-when"><IconClock size={12} />{shortDay(next.scheduledAt!)}, {clock(next.scheduledAt!)}</div>}
        </div>
      </div>
      {running && <JobBar j={running} />}
      {err && <div className="bcard-err ellipsis" title={err.error ?? ""}>{err.error}</div>}
      <div className="pchips"><ClipChips clip={clip} jobs={allJobs.filter((j) => j.clipId === clip.id)} platforms={platforms} creator={creator} /></div>
    </div>
  );
}

