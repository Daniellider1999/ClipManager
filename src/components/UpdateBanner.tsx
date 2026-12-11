import { useEffect, useState } from "react";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { errText } from "../api";
import { t, tn } from "../i18n";
import { IconDownload } from "../icons";

const SIX_HOURS = 6 * 3600 * 1000;

/** Checks GitHub Releases for a newer version and offers a one-click update. */
export default function UpdateBanner({ busyUploads, compact, toast }: { busyUploads: number; compact: boolean; toast: (m: string, k?: "ok" | "err") => void }) {
  const [update, setUpdate] = useState<Update | null>(null);
  const [state, setState] = useState<"idle" | "downloading" | "installing" | "error">("idle");
  const [pct, setPct] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const run = (manual: boolean) =>
      check()
        .then((u) => {
          if (u) { setUpdate(u); setHidden(false); setOpen(true); }
          else if (manual) toast(t("You have the latest version."), "ok");
        })
        .catch((e) => { if (manual) toast(errText(e), "err"); });
    const manual = () => run(true);
    window.addEventListener("clipmanager:check-update", manual);
    if (import.meta.env.DEV) return () => window.removeEventListener("clipmanager:check-update", manual);
    run(false);
    const timer = setInterval(() => run(false), SIX_HOURS);
    return () => { clearInterval(timer); window.removeEventListener("clipmanager:check-update", manual); };
  }, [toast]);

  if (!update || hidden) return null;

  async function install() {
    if (!update) return;
    setState("downloading");
    setError(null);
    let total = 0;
    let got = 0;
    try {
      await update.downloadAndInstall((e) => {
        if (e.event === "Started") total = e.data.contentLength ?? 0;
        if (e.event === "Progress") { got += e.data.chunkLength; if (total) setPct(Math.round((got / total) * 100)); }
        if (e.event === "Finished") setState("installing");
      });
      await relaunch();
    } catch (e) {
      setState("error");
      setError(errText(e));
    }
  }

  const card = (
    <div className={`update ${compact ? "pop" : ""}`} role="status">
      <div style={{ fontWeight: 700 }}>{t("Update available")}</div>
      <div className="hint">{t("Version {v} is ready (you have {cur}).", { v: update.version, cur: update.currentVersion })}</div>
      {update.body && <div className="hint update-notes">{update.body}</div>}
      {busyUploads > 0 && state === "idle" && <div className="warn-t" style={{ fontSize: 12 }}>{tn(busyUploads, "Updating restarts ClipManager and stops {n} running upload; you can retry it after.", "Updating restarts ClipManager and stops {n} running uploads; you can retry them after.")}</div>}
      {state === "downloading" && <div className="bar"><div style={{ width: `${pct}%` }} /></div>}
      {error && <div className="err-t" style={{ fontSize: 12 }}>{error}</div>}
      <div className="row" style={{ gap: 6 }}>
        <button className="btn primary sm" disabled={state === "downloading" || state === "installing"} onClick={install}>
          {state === "downloading" ? t("Downloading {p}%", { p: pct }) : state === "installing" ? t("Installing…") : state === "error" ? t("Try again") : t("Update now")}
        </button>
        {state === "idle" && <button className="btn ghost sm" onClick={() => (compact ? setOpen(false) : setHidden(true))}>{t("Later")}</button>}
      </div>
    </div>
  );

  if (!compact) return card;
  return (
    <div className="update-compact">
      <button className="update-pill" onClick={() => setOpen(!open)} title={t("Update available")} aria-expanded={open}>
        <IconDownload size={15} /><span className="nav-label">{t("Update")}</span>
      </button>
      {open && card}
    </div>
  );
}
