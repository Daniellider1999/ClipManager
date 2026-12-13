import { useEffect, useState } from "react";
import ImgOr from "../components/ImgOr";
import { openUrl } from "@tauri-apps/plugin-opener";
import { api, errText } from "../api";
import { META } from "../platforms";
import type { Platform, Settings, Store } from "../types";
import { PLATFORMS } from "../types";
import { IconCopy } from "../icons";
import { t } from "../i18n";
import { limits } from "../limits";

const REDIRECT = "http://127.0.0.1:47615/callback";

function Link({ href, children }: { href: string; children: React.ReactNode }) {
  return <a href="#" onClick={(e) => { e.preventDefault(); openUrl(href); }}>{children}</a>;
}

/** Puts a link where "{link}" stands in a translated sentence. */
function withLink(text: string, href: string, label: string) {
  const [a, b = ""] = text.split("{link}");
  return <>{a}<Link href={href}>{label}</Link>{b}</>;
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
  const [builtin, setBuiltin] = useState({ google: false, tiktok: false, instagram: false });
  useEffect(() => { api.builtinCreds().then(setBuiltin).catch(() => {}); }, []);
    useEffect(() => setS(store.settings), [store.settings]);

  const dirty = JSON.stringify(s) !== JSON.stringify(store.settings);
  const save = async (next: Settings = s) => {
    try {
      await api.saveSettings(next);
    } catch (e) {
      toast(errText(e), "err");
    }
  };

  async function connect(p: Platform, token?: string) {
    if (dirty) await save();
    setBusy(p);
    try {
      await api.connect(p, token);
      setIgToken("");
      toast(t("{platform} connected", { platform: META[p].label }), "ok");
    } catch (e) {
      // A cancelled sign-in (Cancel button, or a newer sign-in replaced it) is not an error.
      if (!errText(e).startsWith("Sign-in cancelled")) toast(errText(e), "err");
    } finally {
      setBusy(null);
    }
  }

  const ownKeys = (p: Platform) =>
    p === "youtube" ? !!(s.googleClientId && s.googleClientSecret) : p === "tiktok" ? !!(s.tiktokClientKey && s.tiktokClientSecret) : false;
  const builtIn = (p: Platform) => (p === "youtube" ? builtin.google : p === "tiktok" ? builtin.tiktok : builtin.instagram);
  const canSignIn = (p: Platform) => builtIn(p) || ownKeys(p);
  const who = (p: Platform) => (p === "youtube" ? "Google" : p === "tiktok" ? "TikTok" : "Instagram");
  const uses: Record<Platform, string[]> = {
    youtube: [t("Upload videos to your channel as Shorts"), t("Read your channel name and your videos' statistics")],
    tiktok: [t("Read your profile and follower counts"), t("Post videos with the settings you choose before each post"), t("Read your videos' statistics")],
    instagram: [t("Read your profile"), t("Publish Reels you choose to post"), t("Read insights for your own posts")],
  };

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
                  <ImgOr className="avatar" src={acc?.avatarUrl} fallback={<span className="avatar" style={{ display: "grid", placeItems: "center" }}><span className="dot" style={{ background: META[p].color, width: 12, height: 12 }} /></span>} />
                  <div style={{ minWidth: 0 }}>
                    <h2 style={{ fontSize: 15 }}>{META[p].label}</h2>
                    <div className="hint">{acc ? `${acc.displayName}${acc.username ? " · " + acc.username : ""}` : t("Not connected")}</div>
                  </div>
                  <div className="spacer" />
                  {acc && <button className="btn sm" onClick={() => api.disconnect(p)}>{t("Disconnect")}</button>}
                </div>
                {expiring && <div className="warn-t">{t("The Instagram sign-in runs out soon: sign in again.")}</div>}

                <div className="acct-uses">
                  <div className="hint">{t("ClipManager will be able to:")}</div>
                  <ul>{uses[p].map((u) => <li key={u}>{u}</li>)}</ul>
                  <div className="hint">{t("It never posts without your action. You can remove access any time.")}</div>
                  {p === "youtube" && <div className="hint">{withLink(t("By connecting YouTube you agree to the {link}."), "https://www.youtube.com/t/terms", t("YouTube Terms of Service"))}</div>}
                </div>
                {(() => {
                  const l = limits(p, builtIn(p) || ownKeys(p));
                  return l && (
                    <div className="acct-limits">
                      <div className="acct-limits-h">{t("Current limits")} · <b>{l.status}</b></div>
                      <ul>{l.items.map((x) => <li key={x}>{x}</li>)}</ul>
                    </div>
                  );
                })()}

                {p === "instagram" && builtIn(p) && (
                  <details className="acct-setup" open={!acc}>
                    <summary>{t("Before you sign in: one-time setup (about 5 minutes)")}</summary>
                    <ol className="steps">
                      <li>{t("Send the ClipManager developer the name or profile link of your Facebook account. While ClipManager is in test mode at Meta, only Facebook accounts added as testers can sign in.")}</li>
                      <li>{withLink(t("You'll get a tester invitation. Log in to Facebook and accept it at {link}. If Meta asks you to register as a developer first, do that (it's free)."), "https://developers.facebook.com/requests/", "developers.facebook.com/requests")}</li>
                      <li>{t("Switch your Instagram to a professional account: in the Instagram app, open Settings › Account type and tools › Switch to professional account and choose Creator. Your profile becomes public.")}</li>
                      <li>{withLink(t("Add your Instagram to a business portfolio: open {link}, create a portfolio if you don't have one (free, any name), then go to Settings › Accounts › Instagram accounts › Add and log in with your Instagram."), "https://business.facebook.com/latest/settings/instagram_account", "business.facebook.com")}</li>
                      <li>{t("Click \"Sign in with Instagram\" below, continue with your Facebook account, choose your business portfolio and your Instagram account, then approve.")}</li>
                    </ol>
                    <div className="hint">{t("If you see \"App not active\", your Facebook account isn't a tester yet (step 1–2). If your Instagram account isn't listed, it isn't professional or not in the portfolio yet (step 3–4).")}</div>
                  </details>
                )}

                {canSignIn(p) ? (
                  <div className="row">
                    <button className="btn primary" disabled={busy !== null} onClick={() => connect(p)}>
                      {busy === p ? t("Waiting for your browser…") : acc ? t("Switch account") : t("Sign in with {who}", { who: who(p) })}
                    </button>
                    {busy === p && !igToken && <button className="btn" onClick={() => api.cancelSignIn()}>{t("Cancel")}</button>}
                  </div>
                ) : (
                  <div className="hint">{t("This build has no built-in {who} access. Add your own API keys below.", { who: who(p) })}</div>
                )}

                <details open={!canSignIn(p) && p !== "instagram"}>
                  <summary>{p === "instagram" ? t("Use an access token instead (advanced)") : t("Use your own API keys (advanced)")}</summary>
                  {p === "youtube" && (
                    <>
                      <ol className="steps">
                        <li>{t("In {link}, create a project.").split("{link}")[0]}<Link href="https://console.cloud.google.com/projectcreate">Google Cloud Console</Link>{t("In {link}, create a project.").split("{link}")[1]}</li>
                        <li>{t("Enable the {link}.").split("{link}")[0]}<Link href="https://console.cloud.google.com/apis/library/youtube.googleapis.com">YouTube Data API v3</Link>{t("Enable the {link}.").split("{link}")[1]}</li>
                        <li>{t("Under Google Auth Platform, set up the consent screen (External) and set its publishing status to In production. In Testing, Google signs you out every 7 days.")}</li>
                        <li>{t("Under Clients, create an OAuth client of type Desktop app and paste its ID and secret here.")}</li>
                      </ol>
                      <label className="field"><span>{t("Client ID")}</span><input className="input" type="text" value={s.googleClientId} onChange={(e) => setS({ ...s, googleClientId: e.target.value.trim() })} /></label>
                      <label className="field"><span>{t("Client secret")}</span><input className="input" type="password" value={s.googleClientSecret} onChange={(e) => setS({ ...s, googleClientSecret: e.target.value.trim() })} /></label>
                    </>
                  )}
                  {p === "tiktok" && (
                    <>
                      <ol className="steps">
                        <li>{t("On {link}, create an app with the Desktop platform.").split("{link}")[0]}<Link href="https://developers.tiktok.com/apps">TikTok for Developers</Link>{t("On {link}, create an app with the Desktop platform.").split("{link}")[1]}</li>
                        <li>{t("Add the products Login Kit and Content Posting API (switch on Direct Post), with the scopes user.info.basic, user.info.profile, user.info.stats, video.list, video.publish and video.upload.")}</li>
                        <li>{t("Add this redirect URI to Login Kit:")}</li>
                      </ol>
                      <Copy text={REDIRECT} />
                      <label className="field"><span>{t("Client key")}</span><input className="input" type="text" value={s.tiktokClientKey} onChange={(e) => setS({ ...s, tiktokClientKey: e.target.value.trim() })} /></label>
                      <label className="field"><span>{t("Client secret")}</span><input className="input" type="password" value={s.tiktokClientSecret} onChange={(e) => setS({ ...s, tiktokClientSecret: e.target.value.trim() })} /></label>
                    </>
                  )}
                  {p === "instagram" && (
                    <>
                      <ol className="steps">
                        <li>{t("Make the Instagram account a Professional (Creator or Business) account in the Instagram app.")}</li>
                        <li>{t("On {link}, create an app with the use case Manage messaging & content on Instagram.").split("{link}")[0]}<Link href="https://developers.facebook.com/apps/creation/">Meta for Developers</Link>{t("On {link}, create an app with the use case Manage messaging & content on Instagram.").split("{link}")[1]}</li>
                        <li>{t("Under App roles › Roles, add your account as an Instagram tester and accept the invite in Instagram.")}</li>
                        <li>{t("In the Instagram use case's API setup, generate an access token for your account (allow content publishing and insights) and paste it below.")}</li>
                      </ol>
                      <label className="field"><span>{t("Access token")}</span><input className="input" type="password" value={igToken} onChange={(e) => setIgToken(e.target.value.trim())} placeholder="IGAA…" /></label>
                      <button className="btn" disabled={busy !== null || !igToken} onClick={() => connect(p, igToken)}>{busy === p ? t("Checking…") : t("Use this token")}</button>
                    </>
                  )}
                  {p !== "instagram" && <div className="hint" style={{ marginTop: 8 }}>{t("Your own keys replace ClipManager's built-in access for this platform.")}</div>}
                </details>
              </section>
            );
          })}
        </div>

        <div className="hint" style={{ padding: "0 28px 28px" }}>{t("App settings moved to Settings in the sidebar.")}</div>
      </div>
    </main>
  );
}
