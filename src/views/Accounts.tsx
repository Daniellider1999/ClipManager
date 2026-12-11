import { useEffect, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";
import { api, errText } from "../api";
import { META } from "../platforms";
import type { Platform, Settings, Store } from "../types";
import { PLATFORMS } from "../types";
import { IconCopy } from "../icons";

const REDIRECT = "http://127.0.0.1:47615/callback";

function Link({ href, children }: { href: string; children: React.ReactNode }) {
  return <a href="#" onClick={(e) => { e.preventDefault(); openUrl(href); }}>{children}</a>;
}

function Copy({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="code">
      <span>{text}</span>
      <button className="icon-btn" aria-label="Copy" onClick={() => { navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); }}>
        {done ? "✓" : <IconCopy size={14} />}
      </button>
    </div>
  );
}

export default function Accounts({ store, toast }: { store: Store; toast: (m: string, k?: "ok" | "err") => void }) {
  const [s, setS] = useState<Settings>(store.settings);
  const [busy, setBusy] = useState<Platform | null>(null);
  const [igToken, setIgToken] = useState("");
  const [autostart, setAutostart] = useState(false);
  useEffect(() => setS(store.settings), [store.settings]);
  useEffect(() => { isEnabled().then(setAutostart).catch(() => {}); }, []);

  const dirty = JSON.stringify(s) !== JSON.stringify(store.settings);
  const save = async (next: Settings = s) => {
    try {
      await api.saveSettings(next);
    } catch (e) {
      toast(errText(e), "err");
    }
  };

  async function connect(p: Platform) {
    if (dirty) await save();
    setBusy(p);
    try {
      await api.connect(p, p === "instagram" ? igToken : undefined);
      setIgToken("");
      toast(`${META[p].label} connected`, "ok");
    } catch (e) {
      toast(errText(e), "err");
    } finally {
      setBusy(null);
    }
  }

  const hasCreds = (p: Platform) =>
    p === "youtube" ? !!(s.googleClientId && s.googleClientSecret) : p === "tiktok" ? !!(s.tiktokClientKey && s.tiktokClientSecret) : true;

  return (
    <main className="main">
      <div className="topbar">
        <h1>Accounts</h1>
        <span className="sub">Sign-ins are kept in Windows Credential Manager on this PC</span>
        <div className="spacer" />
        {dirty && <button className="btn primary" onClick={() => save()}>Save API keys</button>}
      </div>
      <div className="scroll">
        <div className="acct-grid">
          {PLATFORMS.map((p) => {
            const acc = store.accounts.find((a) => a.platform === p);
            const expiring = acc && p === "instagram" && acc.tokenExpiresAt - Date.now() < 7 * 864e5;
            return (
              <section key={p} className="acct-card">
                <div className="row" style={{ flexWrap: "nowrap" }}>
                  {acc?.avatarUrl ? <img className="avatar" src={acc.avatarUrl} alt="" /> : <span className="avatar" style={{ display: "grid", placeItems: "center" }}><span className="dot" style={{ background: META[p].color, width: 12, height: 12 }} /></span>}
                  <div style={{ minWidth: 0 }}>
                    <h2 style={{ fontSize: 15 }}>{META[p].label}</h2>
                    <div className="hint">{acc ? `${acc.displayName}${acc.username ? " · " + acc.username : ""}` : "Not connected"}</div>
                  </div>
                  <div className="spacer" />
                  {acc && <button className="btn sm" onClick={() => api.disconnect(p)}>Disconnect</button>}
                </div>
                {expiring && <div className="warn-t">The Instagram token runs out soon: paste a fresh one below.</div>}

                {p === "youtube" && (
                  <>
                    <details open={!hasCreds(p)}>
                      <summary>API setup (once)</summary>
                      <ol className="steps">
                        <li>In <Link href="https://console.cloud.google.com/projectcreate">Google Cloud Console</Link>, create a project.</li>
                        <li>Enable the <Link href="https://console.cloud.google.com/apis/library/youtube.googleapis.com">YouTube Data API v3</Link>.</li>
                        <li>Under <b>Google Auth Platform</b>, set up the consent screen (External) and set its publishing status to <b>In production</b>. In Testing, Google signs you out every 7 days.</li>
                        <li>Under <b>Clients</b>, create an OAuth client of type <b>Desktop app</b> and paste its ID and secret here.</li>
                      </ol>
                      <div className="hint">Google keeps uploads from new API projects private until the project passes the free <Link href="https://support.google.com/youtube/contact/yt_api_form">YouTube API audit</Link>. Each upload uses 1,600 of the 10,000 daily quota units, so about 6 uploads a day.</div>
                    </details>
                    <label className="field"><span>Client ID</span><input className="input" type="text" value={s.googleClientId} onChange={(e) => setS({ ...s, googleClientId: e.target.value.trim() })} /></label>
                    <label className="field"><span>Client secret</span><input className="input" type="password" value={s.googleClientSecret} onChange={(e) => setS({ ...s, googleClientSecret: e.target.value.trim() })} /></label>
                  </>
                )}

                {p === "tiktok" && (
                  <>
                    <details open={!hasCreds(p)}>
                      <summary>API setup (once)</summary>
                      <ol className="steps">
                        <li>On <Link href="https://developers.tiktok.com/apps">TikTok for Developers</Link>, create an app with the <b>Desktop</b> platform.</li>
                        <li>Add the products <b>Login Kit</b> and <b>Content Posting API</b> (switch on <b>Direct Post</b>), with the scopes user.info.basic, user.info.profile, user.info.stats, video.list, video.publish and video.upload.</li>
                        <li>Add this redirect URI to Login Kit:</li>
                      </ol>
                      <Copy text={REDIRECT} />
                      <div className="hint" style={{ marginTop: 8 }}>Until TikTok audits your app, posts are visible only to you, and your TikTok account must be set to private while posting. "Send to TikTok drafts" works without that limit.</div>
                    </details>
                    <label className="field"><span>Client key</span><input className="input" type="text" value={s.tiktokClientKey} onChange={(e) => setS({ ...s, tiktokClientKey: e.target.value.trim() })} /></label>
                    <label className="field"><span>Client secret</span><input className="input" type="password" value={s.tiktokClientSecret} onChange={(e) => setS({ ...s, tiktokClientSecret: e.target.value.trim() })} /></label>
                  </>
                )}

                {p === "instagram" && (
                  <>
                    <details open={!acc}>
                      <summary>How to get the access token</summary>
                      <ol className="steps">
                        <li>Make the Instagram account a <b>Professional</b> (Creator or Business) account in the Instagram app.</li>
                        <li>On <Link href="https://developers.facebook.com/apps/creation/">Meta for Developers</Link>, create an app with the use case <b>Manage messaging & content on Instagram</b>.</li>
                        <li>Under <b>App roles › Roles</b>, add your account as an <b>Instagram tester</b> and accept the invite in Instagram.</li>
                        <li>In <b>API setup with Instagram login</b>, press <b>Generate token</b> next to your account, sign in and paste the token below. Allow content publishing and insights.</li>
                      </ol>
                      <div className="hint">Tokens last 60 days; ClipManager renews it automatically each week as long as it runs now and then.</div>
                    </details>
                    <label className="field"><span>{acc ? "Replace access token" : "Access token"}</span><input className="input" type="password" value={igToken} onChange={(e) => setIgToken(e.target.value.trim())} placeholder="IGAA…" /></label>
                  </>
                )}

                {(!acc || p === "instagram") && (
                  <button className="btn primary" disabled={busy !== null || !hasCreds(p) || (p === "instagram" && !igToken)} onClick={() => connect(p)}>
                    {busy === p ? (p === "instagram" ? "Checking…" : "Waiting for your browser…") : p === "instagram" ? (acc ? "Use new token" : "Connect Instagram") : `Sign in with ${p === "youtube" ? "Google" : "TikTok"}`}
                  </button>
                )}
                {acc && p !== "instagram" && <button className="btn" disabled={busy !== null} onClick={() => connect(p)}>{busy === p ? "Waiting for your browser…" : "Switch account"}</button>}
              </section>
            );
          })}
        </div>

        <div className="settings">
          <h2 style={{ fontSize: 15 }}>App settings</h2>
          <label className="check">
            <input type="checkbox" checked={autostart} onChange={async (e) => {
              try { if (e.target.checked) await enable(); else await disable(); setAutostart(await isEnabled()); } catch (err) { toast(errText(err), "err"); }
            }} />
            Start with Windows (in the tray), so scheduled posts go out
          </label>
          <label className="check">
            <input type="checkbox" checked={s.closeToTray} onChange={(e) => { const n = { ...s, closeToTray: e.target.checked }; setS(n); save(n); }} />
            Closing the window keeps ClipManager running in the tray
          </label>
          <label className="field" style={{ maxWidth: 260 }}>
            <span>Uploads at the same time</span>
            <select className="select" value={s.maxParallel} onChange={(e) => { const n = { ...s, maxParallel: Number(e.target.value) }; setS(n); save(n); }}>
              {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          {s.watchFolder && (
            <div className="row">
              <span className="hint">Watching {s.watchFolder}</span>
              <button className="btn sm" onClick={() => { const n = { ...s, watchFolder: null }; setS(n); save(n); }}>Stop watching</button>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
