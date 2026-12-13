import { useEffect, useRef, useState } from "react";
import ImgOr from "../components/ImgOr";
import { openUrl } from "@tauri-apps/plugin-opener";
import { api, errText } from "../api";
import { META, fmtNum } from "../platforms";
import type { Overview, Platform, Store, VideoStat } from "../types";
import { PLATFORMS } from "../types";
import { locale, t } from "../i18n";
import { useTip } from "../components/Charts";
import { IconChart, IconExternal, IconRefresh } from "../icons";

const cache = new Map<Platform, { at: number; data: Overview }>();
const cacheOwner = new Map<Platform, string>();

export default function Insights({ store, goAccounts }: { store: Store; goAccounts: () => void }) {
  const connected = PLATFORMS.filter((p) => store.accounts.some((a) => a.platform === p));
  const [tab, setTab] = useState<Platform | null>(connected[0] ?? null);
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Only the newest request may update the page: a slower answer for the previous tab must not overwrite it.
  const reqId = useRef(0);
  async function load(p: Platform, force = false) {
    const id = ++reqId.current;
    const hit = cache.get(p);
    if (hit && !force && Date.now() - hit.at < 5 * 60_000) {
      setData(hit.data);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    setData(null);
    try {
      const d = await api.overview(p);
      cache.set(p, { at: Date.now(), data: d });
      if (id === reqId.current) setData(d);
    } catch (e) {
      if (id === reqId.current) { setError(errText(e)); setData(null); }
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }

  useEffect(() => {
    if (tab) load(tab);
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  // An account was disconnected or switched: drop its cached stats and leave its tab.
  const accountsKey = store.accounts.map((a) => `${a.platform}:${a.username}`).join("|");
  useEffect(() => {
    let tabChanged = false;
    for (const p of PLATFORMS) {
      const a = store.accounts.find((x) => x.platform === p);
      const owner = cacheOwner.get(p);
      if (a?.username === owner) continue;
      if (owner !== undefined) { cache.delete(p); if (p === tab) tabChanged = true; }
      if (a) cacheOwner.set(p, a.username); else cacheOwner.delete(p);
    }
    if (tab && !connected.includes(tab)) setTab(connected[0] ?? null);
    else if (tab && tabChanged) load(tab);
  }, [accountsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!tab)
    return (
      <main className="main">
        <div className="topbar"><div className="title-block"><h1>{t("Insights")}</h1><span className="sub">{t("Followers, views and your latest videos")}</span></div></div>
        <div className="scroll">
          <div className="empty">
            <span className="empty-ic"><IconChart size={22} /></span>
            <h2>{t("No accounts connected")}</h2>
            <div>{t("Connect Instagram, TikTok or YouTube to see followers, views and how your latest videos do.")}</div>
            <button className="btn primary" onClick={goAccounts}>{t("Open Accounts")}</button>
          </div>
        </div>
      </main>
    );

  const acc = store.accounts.find((a) => a.platform === tab);
  if (!acc) return null; // the tab's account was just disconnected; the effect above moves to another tab
  const withViews = (data?.videos ?? []).filter((v) => v.views != null);
  const avg = withViews.length ? Math.round(withViews.reduce((s, v) => s + (v.views ?? 0), 0) / withViews.length) : null;
  return (
    <main className="main">
      <div className="topbar">
        <div className="title-block">
          <h1>{t("Insights")}</h1>
          <span className="sub">{acc.displayName}{acc.username ? ` · ${acc.username.startsWith("@") ? acc.username : "@" + acc.username}` : ""}</span>
        </div>
        <div className="spacer" />
        <button className="btn" onClick={() => load(tab, true)} disabled={loading}><IconRefresh size={15} />{loading ? t("Loading…") : t("Refresh")}</button>
      </div>
      <div className="tabs">
        {connected.map((p) => (
          <button key={p} className={`chip ${tab === p ? "on" : ""}`} onClick={() => setTab(p)}>
            <span className="dot" style={{ background: `var(--c-${p})`, display: "inline-block", marginRight: 8 }} />{META[p].label}
          </button>
        ))}
      </div>
      <div className="scroll">
        {error && (
          <div className="notice err">
            <div style={{ flex: 1 }}>{error}</div>
            {/reconnect|sign-in|token|connect|anmeld|konten/i.test(error) && <button className="btn sm" onClick={goAccounts}>{t("Open Accounts")}</button>}
            <button className="btn sm" onClick={() => load(tab, true)}>{t("Try again")}</button>
          </div>
        )}
        {loading && !data && (
          <div className="stats">{[0, 1, 2, 3].map((i) => <div key={i} className="stat skeleton" />)}</div>
        )}
        {data && (
          <>
            <div className="stats">
              <Stat label={tab === "youtube" ? t("Subscribers") : t("Followers")} v={data.followers} />
              <Stat label={tab === "youtube" ? t("Channel views") : t("Views (latest)")} v={data.totalViews} />
              {/* YouTube's API policy (III.E.4.h) forbids self-calculated metrics, so its tab shows only numbers the API returns. */}
              {tab !== "youtube" && <Stat label={tab === "tiktok" ? t("Total likes") : t("Likes (latest)")} v={data.totalLikes} />}
              <Stat label={tab === "instagram" ? t("Posts") : tab === "youtube" ? t("Public videos") : t("Videos")} v={data.videoCount} />
              {tab !== "youtube" && <Stat label={t("Average views per video")} v={avg} sub={withViews.length ? t("over the {n} latest", { n: withViews.length }) : undefined} />}
            </div>
            {data.note && <div className="hint" style={{ padding: "0 28px 12px" }}>{data.note}</div>}
            {withViews.length > 1 && (
              <section className="chart-card">
                <header><h3>{t("Views of your latest videos")}</h3><span className="hint">{t("Newest at the top")}</span></header>
                <ViewBars videos={withViews.slice(0, 12)} />
              </section>
            )}
            <div className="table-wrap">
              <div className="table-card">
                <table>
                  <thead>
                    <tr><th style={{ width: 56 }} /><th>{t("Video")}</th><th>{t("Published")}</th><th className="num">{t("Views")}</th><th className="num">{t("Likes")}</th><th className="num">{t("Comments")}</th><th style={{ width: 40 }} /></tr>
                  </thead>
                  <tbody>
                    {data.videos.map((v) => (
                      <tr key={v.id}>
                        <td><ImgOr className="vthumb" src={v.thumbnail} fallback={<div className="vthumb" />} /></td>
                        <td style={{ maxWidth: 420 }}><div className="ellipsis">{v.title}</div></td>
                        <td style={{ color: "var(--muted)" }}>{v.publishedAt ? new Date(v.publishedAt).toLocaleDateString(locale()) : "–"}</td>
                        <td className="num">{fmtNum(v.views)}</td>
                        <td className="num">{fmtNum(v.likes)}</td>
                        <td className="num">{fmtNum(v.comments)}</td>
                        <td>{v.url && <button className="icon-btn" onClick={() => openUrl(v.url!)} aria-label={t("Open video")}><IconExternal size={15} /></button>}</td>
                      </tr>
                    ))}
                    {data.videos.length === 0 && <tr><td colSpan={7} style={{ color: "var(--faint)" }}>{t("No videos yet.")}</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </main>
  );
}

function Stat({ label, v, sub }: { label: string; v: number | null; sub?: string }) {
  return <div className="stat"><div className="eyebrow">{label}</div><div className="v">{fmtNum(v)}</div>{sub && <div className="hint">{sub}</div>}</div>;
}

/** Horizontal bars, one per video, with the value at the tip. */
function ViewBars({ videos }: { videos: VideoStat[] }) {
  const tip = useTip();
  const max = Math.max(1, ...videos.map((v) => v.views ?? 0));
  return (
    <div className="hbars">
      {videos.map((v) => (
        <div key={v.id} className="hbar-row"
          onMouseMove={(e) => tip.show(e, <><b>{v.title || t("Untitled")}</b><div>{t("{n} views", { n: (v.views ?? 0).toLocaleString(locale()) })}</div>{v.likes != null && <div>{t("{n} likes", { n: v.likes.toLocaleString(locale()) })}</div>}</>)}
          onMouseLeave={tip.hide}>
          <span className="hbar-label ellipsis">{v.title || t("Untitled")}</span>
          <span className="hbar-track"><span className="hbar" style={{ width: `${((v.views ?? 0) / max) * 100}%` }} /><span className="hbar-v">{fmtNum(v.views)}</span></span>
        </div>
      ))}
      {tip.el}
    </div>
  );
}
