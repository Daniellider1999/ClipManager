import { useEffect, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { api, errText } from "../api";
import { META } from "../platforms";
import type { Platform, Settings, Store } from "../types";
import { PLATFORMS } from "../types";
import { IconCopy } from "../icons";
import { t } from "../i18n";

const REDIRECT = "http://127.0.0.1:47615/callback";

function Link({ href, children }: { href: string; children: React.ReactNode }) {
  return <a href="#" onClick={(e) => { e.preventDefault(); openUrl(href); }}>{children}</a>;
}

function Copy({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="code">
      <span>{text}</span>
      <button className="icon-btn" aria-label={t("Copy")} onClick={() => { navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); }}>
        {done ? "✓" : <IconCopy size={14} />}
      </button>
    </div>
  );
}

export default function Accounts({ store, toast }: { store: Store; toast: (m: string, k?: "ok" | "err") => void }) {
  const [s, setS] = useState<Settings>(store.settings);
  const [busy, setBusy] = useState<Platform | null>(null);
  const [igToken, setIgToken] = useState("");
    useEffect(() => setS(store.settings), [store.settings]);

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
      toast(t("{platform} connected", { platform: META[p].label }), "ok");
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
        <div className="title-block">
          <h1>{t("Accounts")}</h1>
          <span className="sub">{t("Sign-ins are kept in Windows Credential Manager on this PC")}</span>
        </div>
        <div className="spacer" />
        {dirty && <button className="btn primary" onClick={() => save()}>{t("Save API keys")}</button>}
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
                    <div className="hint">{acc ? `${acc.displayName}${acc.username ? " · " + acc.username : ""}` : t("Not connected")}</div>
                  </div>
                  <div className="spacer" />
                  {acc && <button className="btn sm" onClick={() => api.disconnect(p)}>{t("Disconnect")}</button>}
                </div>
                {expiring && <div className="warn-t">{t("The Instagram token runs out soon: paste a fresh one below.")}</div>}

                {p === "youtube" && (
                  <>
                    <details open={!hasCreds(p)}>
                      <summary>{t("API setup (once)")}</summary>
                      <ol className="steps">
                        <li>{t("In {link}, create a project.").split("{link}")[0]}<Link href="https://console.cloud.google.com/projectcreate">Google Cloud Console</Link>{t("In {link}, create a project.").split("{link}")[1]}</li>
                        <li>{t("Enable the {link}.").split("{link}")[0]}<Link href="https://console.cloud.google.com/apis/library/youtube.googleapis.com">YouTube Data API v3</Link>{t("Enable the {link}.").split("{link}")[1]}</li>
                        <li>{t("Under Google Auth Platform, set up the consent screen (External) and set its publishing status to In production. In Testing, Google signs you out every 7 days.")}</li>
                        <li>{t("Under Clients, create an OAuth client of type Desktop app and paste its ID and secret here.")}</li>
                      </ol>
                      <div className="hint">{t("Google keeps uploads from new API projects private until the project passes the free YouTube API audit. Each upload uses 1,600 of the 10,000 daily quota units, so about 6 uploads a day.")} <Link href="https://support.google.com/youtube/contact/yt_api_form">{t("Audit form")}</Link></div>
                    </details>
                    <label className="field"><span>{t("Client ID")}</span><input className="input" type="text" value={s.googleClientId} onChange={(e) => setS({ ...s, googleClientId: e.target.value.trim() })} /></label>
                    <label className="field"><span>{t("Client secret")}</span><input className="input" type="password" value={s.googleClientSecret} onChange={(e) => setS({ ...s, googleClientSecret: e.target.value.trim() })} /></label>
                  </>
                )}

                {p === "tiktok" && (
                  <>
                    <details open={!hasCreds(p)}>
                      <summary>{t("API setup (once)")}</summary>
                      <ol className="steps">
                        <li>{t("On {link}, create an app with the Desktop platform.").split("{link}")[0]}<Link href="https://developers.tiktok.com/apps">TikTok for Developers</Link>{t("On {link}, create an app with the Desktop platform.").split("{link}")[1]}</li>
                        <li>{t("Add the products Login Kit and Content Posting API (switch on Direct Post), with the scopes user.info.basic, user.info.profile, user.info.stats, video.list, video.publish and video.upload.")}</li>
                        <li>{t("Add this redirect URI to Login Kit:")}</li>
                      </ol>
                      <Copy text={REDIRECT} />
                      <div className="hint" style={{ marginTop: 8 }}>{t("Until TikTok audits your app, posts are visible only to you, and your TikTok account must be set to private while posting. \"Send to TikTok drafts\" works without that limit.")}</div>
                    </details>
                    <label className="field"><span>{t("Client key")}</span><input className="input" type="text" value={s.tiktokClientKey} onChange={(e) => setS({ ...s, tiktokClientKey: e.target.value.trim() })} /></label>
                    <label className="field"><span>{t("Client secret")}</span><input className="input" type="password" value={s.tiktokClientSecret} onChange={(e) => setS({ ...s, tiktokClientSecret: e.target.value.trim() })} /></label>
                  </>
                )}

                {p === "instagram" && (
                  <>
                    <details open={!acc}>
                      <summary>{t("How to get the access token")}</summary>
                      <ol className="steps">
                        <li>{t("Make the Instagram account a Professional (Creator or Business) account in the Instagram app.")}</li>
                        <li>{t("On {link}, create an app with the use case Manage messaging & content on Instagram.").split("{link}")[0]}<Link href="https://developers.facebook.com/apps/creation/">Meta for Developers</Link>{t("On {link}, create an app with the use case Manage messaging & content on Instagram.").split("{link}")[1]}</li>
                        <li>{t("Under App roles › Roles, add your account as an Instagram tester and accept the invite in Instagram.")}</li>
                        <li>{t("In API setup with Instagram login, press Generate token next to your account, sign in and paste the token below. Allow content publishing and insights.")}</li>
                      </ol>
                      <div className="hint">{t("Tokens last 60 days; ClipManager renews it automatically each week as long as it runs now and then.")}</div>
                    </details>
                    <label className="field"><span>{acc ? t("Replace access token") : t("Access token")}</span><input className="input" type="password" value={igToken} onChange={(e) => setIgToken(e.target.value.trim())} placeholder="IGAA…" /></label>
                  </>
                )}

                {(!acc || p === "instagram") && (
                  <button className="btn primary" disabled={busy !== null || !hasCreds(p) || (p === "instagram" && !igToken)} onClick={() => connect(p)}>
                    {busy === p ? (p === "instagram" ? t("Checking…") : t("Waiting for your browser…")) : p === "instagram" ? (acc ? t("Use new token") : t("Connect Instagram")) : t("Sign in with {who}", { who: p === "youtube" ? "Google" : "TikTok" })}
                  </button>
                )}
                {acc && p !== "instagram" && <button className="btn" disabled={busy !== null} onClick={() => connect(p)}>{busy === p ? t("Waiting for your browser…") : t("Switch account")}</button>}
              </section>
            );
          })}
        </div>

        <div className="hint" style={{ padding: "0 28px 28px" }}>{t("App settings moved to Settings in the sidebar.")}</div>
      </div>
    </main>
  );
}
