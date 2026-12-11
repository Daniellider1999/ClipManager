import { useEffect, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { api, errText } from "../api";
import { META, fmtNum } from "../platforms";
import type { Overview, Platform, Store } from "../types";
import { PLATFORMS } from "../types";
import { IconExternal, IconRefresh } from "../icons";

const cache = new Map<Platform, { at: number; data: Overview }>();

export default function Insights({ store, goAccounts }: { store: Store; goAccounts: () => void }) {
  const connected = PLATFORMS.filter((p) => store.accounts.some((a) => a.platform === p));
  const [tab, setTab] = useState<Platform | null>(connected[0] ?? null);
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load(p: Platform, force = false) {
    const hit = cache.get(p);
    if (hit && !force && Date.now() - hit.at < 5 * 60_000) {
      setData(hit.data);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const d = await api.overview(p);
      cache.set(p, { at: Date.now(), data: d });
      setData(d);
    } catch (e) {
      setError(errText(e));
      setData(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (tab) load(tab);
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!tab)
    return (
      <main className="main">
        <div className="topbar"><h1>Insights</h1></div>
        <div className="empty"><h2>No accounts connected</h2><div>Connect Instagram, TikTok or YouTube to see followers, views and how your latest videos do.</div><button className="btn primary" onClick={goAccounts}>Open Accounts</button></div>
      </main>
    );

  const acc = store.accounts.find((a) => a.platform === tab)!;
  const followerWord = tab === "youtube" ? "Subscribers" : "Followers";
  return (
    <main className="main">
      <div className="topbar">
        <h1>Insights</h1>
        <span className="sub">{acc.displayName}{acc.username ? ` · ${acc.username.startsWith("@") ? acc.username : "@" + acc.username}` : ""}</span>
        <div className="spacer" />
        <button className="btn" onClick={() => load(tab, true)} disabled={loading}><IconRefresh size={15} />{loading ? "Loading…" : "Refresh"}</button>
      </div>
      <div className="tabs">
        {connected.map((p) => (
          <button key={p} className={`chip ${tab === p ? "on" : ""}`} onClick={() => setTab(p)}>
            <span className="dot" style={{ background: META[p].color, display: "inline-block", marginRight: 8 }} />{META[p].label}
          </button>
        ))}
      </div>
      <div className="scroll">
        {error && (
          <div className="notice" style={{ background: "#2a1715", borderColor: "#5a2a26", color: "var(--err)", alignItems: "center" }}>
            <div style={{ flex: 1 }}>{error}</div>
            {/reconnect|sign-in|token|connect/i.test(error) && <button className="btn sm" onClick={goAccounts}>Open Accounts</button>}
            <button className="btn sm" onClick={() => load(tab, true)}>Try again</button>
          </div>
        )}
        {loading && !data && (
          <div className="stats">{[0, 1, 2, 3].map((i) => <div key={i} className="stat skeleton" />)}</div>
        )}
        {data && (
          <>
            <div className="stats">
              <Stat label={followerWord} v={data.followers} />
              <Stat label={tab === "youtube" ? "Channel views" : "Views (latest)"} v={data.totalViews} />
              <Stat label={tab === "tiktok" ? "Total likes" : "Likes (latest)"} v={data.totalLikes} />
              <Stat label={tab === "instagram" ? "Posts" : "Videos"} v={data.videoCount} />
            </div>
            {data.note && <div className="hint" style={{ padding: "0 28px 12px" }}>{data.note}</div>}
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th style={{ width: 56 }} /><th>Video</th><th>Published</th><th className="num">Views</th><th className="num">Likes</th><th className="num">Comments</th><th style={{ width: 40 }} /></tr>
                </thead>
                <tbody>
                  {data.videos.map((v) => (
                    <tr key={v.id}>
                      <td>{v.thumbnail ? <img className="vthumb" src={v.thumbnail} alt="" /> : <div className="vthumb" />}</td>
                      <td style={{ maxWidth: 420 }}><div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v.title}</div></td>
                      <td style={{ color: "var(--muted)" }}>{v.publishedAt ? new Date(v.publishedAt).toLocaleDateString() : "–"}</td>
                      <td className="num">{fmtNum(v.views)}</td>
                      <td className="num">{fmtNum(v.likes)}</td>
                      <td className="num">{fmtNum(v.comments)}</td>
                      <td>{v.url && <button className="icon-btn" onClick={() => openUrl(v.url!)} aria-label="Open video"><IconExternal size={15} /></button>}</td>
                    </tr>
                  ))}
                  {data.videos.length === 0 && <tr><td colSpan={7} style={{ color: "var(--faint)" }}>No videos yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </main>
  );
}

function Stat({ label, v }: { label: string; v: number | null }) {
  return <div className="stat"><div className="eyebrow">{label}</div><div className="v">{fmtNum(v)}</div></div>;
}
