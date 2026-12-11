import { useMemo, useState } from "react";
import { fmtBytes, fmtDur, ratioLabel } from "../../platforms";
import type { CreatorInfo, Store } from "../../types";
import { locale, t } from "../../i18n";
import { COLUMNS, columnLabel, columnOf, latestByClip, platformsUsed, type Column } from "../../derive";
import ClipChips, { Thumb } from "../../components/ClipChips";
import { IconChevronDown, IconChevronUp } from "../../icons";
import type { HomeNav } from "../Home";

type Key = "name" | "status" | "duration" | "format" | "size" | "added";

export default function ClipList({ store, nav, creator }: { store: Store; nav: HomeNav; creator: CreatorInfo | null }) {
  const [sort, setSort] = useState<{ key: Key; asc: boolean }>({ key: "added", asc: false });
  const [only, setOnly] = useState<Column | null>(null);
  const latest = useMemo(() => latestByClip(store.jobs), [store.jobs]);
  const platforms = platformsUsed(store);

  const rows = useMemo(() => {
    const list = store.clips.map((c) => ({ c, col: columnOf(c, latest.get(c.id)) })).filter((r) => !only || r.col === only);
    const val = (r: (typeof list)[number]): string | number => {
      switch (sort.key) {
        case "name": return r.c.name.toLowerCase();
        case "status": return COLUMNS.indexOf(r.col);
        case "duration": return r.c.duration ?? 0;
        case "format": return ratioLabel(r.c);
        case "size": return r.c.size;
        case "added": return r.c.addedAt;
      }
    };
    return list.sort((a, b) => (val(a) < val(b) ? -1 : val(a) > val(b) ? 1 : 0) * (sort.asc ? 1 : -1));
  }, [store.clips, latest, sort, only]);

  const head = (key: Key, label: string, num = false) => (
    <th className={num ? "num" : ""} aria-sort={sort.key === key ? (sort.asc ? "ascending" : "descending") : "none"}>
      <button className="th-btn" onClick={() => setSort({ key, asc: sort.key === key ? !sort.asc : key === "name" })}>
        {label}{sort.key === key && (sort.asc ? <IconChevronUp size={12} /> : <IconChevronDown size={12} />)}
      </button>
    </th>
  );

  return (
    <div className="list-view">
      <div className="filters" style={{ padding: "0 0 12px" }}>
        <button className={`chip ${only === null ? "on" : ""}`} onClick={() => setOnly(null)}>{t("All")} · {store.clips.length}</button>
        {COLUMNS.map((c) => {
          const n = store.clips.filter((x) => columnOf(x, latest.get(x.id)) === c).length;
          return <button key={c} className={`chip ${only === c ? "on" : ""}`} onClick={() => setOnly(only === c ? null : c)}>{columnLabel(c)} · {n}</button>;
        })}
      </div>
      <div className="table-card">
        <table className="clip-table">
          <thead>
            <tr>
              <th style={{ width: 52 }} />
              {head("name", t("Clip"))}
              {head("status", t("Status"))}
              <th>{t("Platforms")}</th>
              {head("duration", t("Length"), true)}
              {head("format", t("Format"))}
              {head("size", t("Size"), true)}
              {head("added", t("Added"), true)}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ c, col }) => (
              <tr key={c.id} onClick={() => nav.openClip(c.id)} className="clickable">
                <td><div className="lthumb"><Thumb clip={c} onMeta={nav.onMeta} /></div></td>
                <td className="name-cell"><span className="ellipsis">{c.name}</span></td>
                <td><span className={`status-pill ${col}`}>{columnLabel(col)}</span></td>
                <td><div className="pchips" style={{ marginTop: 0 }}><ClipChips clip={c} jobs={store.jobs.filter((j) => j.clipId === c.id)} platforms={platforms} creator={creator} /></div></td>
                <td className="num">{fmtDur(c.duration)}</td>
                <td>{ratioLabel(c)}</td>
                <td className="num">{fmtBytes(c.size)}</td>
                <td className="num">{new Date(c.addedAt).toLocaleDateString(locale(), { day: "numeric", month: "short" })}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={8} className="hint" style={{ padding: 24, textAlign: "center" }}>{store.clips.length ? t("No clips in this column.") : t("Your library is empty.")}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
