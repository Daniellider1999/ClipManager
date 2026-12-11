import { useEffect, useState } from "react";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { errText } from "../api";

const SIX_HOURS = 6 * 3600 * 1000;

/** Checks GitHub Releases for a newer version and offers a one-click update. */
export default function UpdateBanner({ busyUploads }: { busyUploads: number }) {
  const [update, setUpdate] = useState<Update | null>(null);
  const [state, setState] = useState<"idle" | "downloading" | "installing" | "error">("idle");
  const [pct, setPct] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (import.meta.env.DEV) return;
    const run = () => check().then((u) => { if (u) { setUpdate(u); setHidden(false); } }).catch(() => {});
    run();
    const t = setInterval(run, SIX_HOURS);
    return () => clearInterval(t);
  }, []);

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

  return (
    <div className="update" role="status">
      <div style={{ fontWeight: 700 }}>Update available</div>
      <div className="hint">Version {update.version} is ready (you have {update.currentVersion}).</div>
      {update.body && <div className="hint update-notes">{update.body}</div>}
      {busyUploads > 0 && state === "idle" && <div className="warn-t" style={{ fontSize: 12 }}>Updating restarts ClipManager and stops {busyUploads} running upload{busyUploads === 1 ? "" : "s"}; you can retry them after.</div>}
      {state === "downloading" && <div className="bar"><div style={{ width: `${pct}%` }} /></div>}
      {error && <div className="err-t" style={{ fontSize: 12 }}>{error}</div>}
      <div className="row" style={{ gap: 6 }}>
        <button className="btn primary sm" disabled={state === "downloading" || state === "installing"} onClick={install}>
          {state === "downloading" ? `Downloading ${pct}%` : state === "installing" ? "Installing…" : state === "error" ? "Try again" : "Update now"}
        </button>
        {state === "idle" && <button className="btn ghost sm" onClick={() => setHidden(true)}>Later</button>}
      </div>
    </div>
  );
}
