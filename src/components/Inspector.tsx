import { useEffect, useMemo, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { api, errText, fileSrc } from "../api";
import { CAPTION_LIMIT, META, TIKTOK_PRIVACY_LABEL, checks, fmtBytes, fmtDur, headline, ratioLabel, worst } from "../platforms";
import type { Account, Clip, CreatorInfo, JobOptions, Platform } from "../types";
import { PLATFORMS } from "../types";
import { IconEye, IconTrash } from "../icons";
import type { PreviewText } from "./Preview";
import { t, tn } from "../i18n";
import { postNote } from "../limits";

interface Draft {
  targets: Record<Platform, boolean>;
  tab: "shared" | Platform;
  shared: string;
  override: Partial<Record<Platform, string>>;
  ytTitle: string;
  ytPrivacy: "public" | "unlisted" | "private";
  madeForKids: boolean | null;
  ttMode: "direct" | "inbox";
  ttPrivacy: string;
  ttComments: boolean;
  ttDuet: boolean;
  ttStitch: boolean;
  ttDisclose: boolean;
  ttBrandOrganic: boolean;
  ttBrandContent: boolean;
  igShareToFeed: boolean;
  when: "now" | "later";
  at: string;
}

const drafts = new Map<string, Draft>();

function localInput(ms: number) {
  const d = new Date(ms);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

function newDraft(clip: Clip, accounts: Account[]): Draft {
  const has = (p: Platform) => accounts.some((a) => a.platform === p);
  const nextHour = new Date();
  nextHour.setHours(nextHour.getHours() + 1, 0, 0, 0);
  return {
    targets: { instagram: has("instagram"), tiktok: has("tiktok"), youtube: has("youtube") },
    tab: "shared",
    shared: "",
    override: {},
    ytTitle: clip.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "),
    ytPrivacy: "public",
    madeForKids: null,
    ttMode: "direct",
    ttPrivacy: "",
    ttComments: false,
    ttDuet: false,
    ttStitch: false,
    ttDisclose: false,
    ttBrandOrganic: false,
    ttBrandContent: false,
    igShareToFeed: true,
    when: "now",
    at: localInput(nextHour.getTime()),
  };
}

export function captionFor(d: Draft, p: Platform) {
  return d.override[p] ?? d.shared;
}

interface Props {
  clip: Clip;
  accounts: Account[];
  creator: CreatorInfo | null;
  creatorError: string | null;
  onPreview: (p: Platform, text: Record<Platform, PreviewText>) => void;
  onRemove: () => void;
  onQueued: (msg: string) => void;
  onError: (msg: string) => void;
}

export default function Inspector({ clip, accounts, creator, creatorError, onPreview, onRemove, onQueued, onError }: Props) {
  const [d, setD] = useState<Draft>(() => drafts.get(clip.id) ?? newDraft(clip, accounts));
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setD(drafts.get(clip.id) ?? newDraft(clip, accounts));
  }, [clip.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    drafts.set(clip.id, d);
  }, [clip.id, d]);
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));

  const connected = (p: Platform) => accounts.some((a) => a.platform === p);
  const chosen = PLATFORMS.filter((p) => d.targets[p] && connected(p));
  const tt = d.targets.tiktok && connected("tiktok");

  const problems = useMemo(() => {
    const out: string[] = [];
    if (!chosen.length) out.push(t("Pick at least one platform"));
    for (const p of chosen) {
      if (worst(checks(clip, p, creator)) === "error") out.push(`${META[p].label}: ${checks(clip, p, creator).find((c) => c.level === "error")?.text}`);
      if (captionFor(d, p).length > CAPTION_LIMIT[p]) out.push(`${META[p].label}: ${t("caption is too long")}`);
    }
    if (d.targets.youtube && connected("youtube") && d.madeForKids === null) out.push(t("YouTube: say whether it's made for kids"));
    if (tt && d.ttMode === "direct") {
      if (!creator) out.push(t("TikTok: account details not loaded yet"));
      else if (!d.ttPrivacy) out.push(t("TikTok: choose who can watch"));
      if (d.ttDisclose && !d.ttBrandOrganic && !d.ttBrandContent) out.push(t("TikTok: say what the promotion is for, or turn disclosure off"));
      if (d.ttBrandContent && d.ttPrivacy === "SELF_ONLY") out.push(t("TikTok: branded content can't be private"));
    }
    if (d.when === "later") {
      const at = new Date(d.at).getTime();
      if (!at || at < Date.now() + 60_000) out.push(t("Pick a time in the future"));
    }
    return out;
  }, [d, clip, creator, accounts]); // eslint-disable-line react-hooks/exhaustive-deps

  const previewText = (): Record<Platform, PreviewText> => ({
    instagram: { caption: captionFor(d, "instagram"), title: "" },
    tiktok: { caption: captionFor(d, "tiktok"), title: "" },
    youtube: { caption: captionFor(d, "youtube"), title: d.ytTitle },
  });

  async function submit() {
    setBusy(true);
    try {
      const targets = chosen.map((p) => {
        const o: JobOptions = {
          caption: captionFor(d, p),
          allowComments: false,
          allowDuet: false,
          allowStitch: false,
          brandOrganic: false,
          brandContent: false,
        };
        if (p === "youtube") Object.assign(o, { title: d.ytTitle, privacy: d.ytPrivacy, madeForKids: d.madeForKids });
        if (p === "tiktok")
          Object.assign(o, {
            tiktokMode: d.ttMode,
            privacy: d.ttMode === "direct" ? d.ttPrivacy : null,
            allowComments: d.ttComments,
            allowDuet: d.ttDuet,
            allowStitch: d.ttStitch,
            brandOrganic: d.ttDisclose && d.ttBrandOrganic,
            brandContent: d.ttDisclose && d.ttBrandContent,
          });
        if (p === "instagram") o.shareToFeed = d.igShareToFeed;
        return { platform: p, options: o };
      });
      const at = d.when === "later" ? new Date(d.at).getTime() : null;
      await api.createJobs(clip.id, targets, at);
      drafts.delete(clip.id);
      setD(newDraft(clip, accounts));
      onQueued(t(at ? "Scheduled for {list}" : "Uploading to {list}", { list: chosen.map((p) => META[p].label).join(", ") }));
    } catch (e) {
      onError(errText(e));
    } finally {
      setBusy(false);
    }
  }

  const tabText = d.tab === "shared" ? d.shared : d.override[d.tab] ?? "";
  const limit = d.tab === "shared" ? 2200 : CAPTION_LIMIT[d.tab];

  return (
    <aside className="inspector" aria-label={t("Clip details")}>
      <div className="body">
        <div className="mini-preview">
          <button className="frame" onClick={() => onPreview(chosen[0] ?? "tiktok", previewText())} aria-label={t("Open preview")}>
            <video src={fileSrc(clip.path) + "#t=1"} preload="metadata" muted />
            <span className="over"><IconEye size={22} /></span>
          </button>
          <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
            <div className="eyebrow">{t("Selected")}</div>
            <div style={{ fontWeight: 700, fontSize: 14, wordBreak: "break-all" }}>{clip.name}</div>
            <div className="mono hint">{fmtDur(clip.duration)} · {clip.width ?? "?"}×{clip.height ?? "?"} · {ratioLabel(clip)} · {fmtBytes(clip.size)}</div>
            <div className="row" style={{ gap: 6, marginTop: 4 }}>
              <button className="btn sm" onClick={() => onPreview(chosen[0] ?? "tiktok", previewText())}><IconEye size={14} />{t("Preview")}</button>
              <button className="icon-btn" onClick={onRemove} aria-label={t("Remove from library")} title={t("Remove from library (the file stays on disk)")}><IconTrash size={15} /></button>
            </div>
          </div>
        </div>

        <fieldset style={{ border: 0, padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 8 }}>
          <legend className="label" style={{ marginBottom: 8 }}>{t("Post to")}</legend>
          {PLATFORMS.map((p) => {
            const ok = connected(p);
            const cs = checks(clip, p, p === "tiktok" ? creator : null);
            const lvl = worst(cs);
            const notes = cs.filter((c) => c.level === "info");
            return (
              <label key={p} className={`target ${ok ? "" : "off"}`}>
                <input type="checkbox" disabled={!ok} checked={ok && d.targets[p]} onChange={(e) => set({ targets: { ...d.targets, [p]: e.target.checked } })} />
                <span className="dot" style={{ background: `var(--c-${p})` }} />
                <span className="target-text">
                  <span>{META[p].format}</span>
                  <span className={`target-sub ${!ok ? "" : lvl === "ok" ? "ok-t" : lvl === "warn" ? "warn-t" : "err-t"}`}>
                    {!ok ? t("Not connected") : headline(cs).text}
                    {ok && notes.length > 0 && <span className="hint"> · {notes.map((n) => n.text).join(" · ")}</span>}
                  </span>
                </span>
              </label>
            );
          })}
        </fieldset>

        <div className="field">
          <div className="seg" role="tablist" aria-label={t("Caption for")}>
            <button className={d.tab === "shared" ? "on" : ""} onClick={() => set({ tab: "shared" })}>{t("Shared")}</button>
            {PLATFORMS.map((p) => (
              <button key={p} className={d.tab === p ? "on" : ""} onClick={() => set({ tab: p })}>
                {META[p].short}{d.override[p] !== undefined ? " •" : ""}
              </button>
            ))}
          </div>
          {d.tab === "youtube" && (
            <label className="field">
              <span>{t("Title")}</span>
              <input className="input" type="text" value={d.ytTitle} maxLength={100} onChange={(e) => set({ ytTitle: e.target.value })} />
            </label>
          )}
          <label className="field">
            <span>{d.tab === "shared" ? t("Caption for all platforms") : d.tab === "youtube" ? t("Description") : t("{platform} caption", { platform: META[d.tab].label })}</span>
            <textarea
              className="textarea"
              rows={4}
              value={tabText}
              placeholder={d.tab === "shared" ? t("Write a caption… #hashtags") : t("Uses the shared caption: {text}", { text: d.shared.slice(0, 60) || t("(empty)") })}
              onChange={(e) => {
                if (d.tab === "shared") set({ shared: e.target.value });
                else set({ override: { ...d.override, [d.tab]: e.target.value } });
              }}
            />
          </label>
          <div className="row" style={{ justifyContent: "space-between" }}>
            {d.tab !== "shared" && d.override[d.tab] !== undefined ? (
              <button className="btn ghost sm" onClick={() => { const o = { ...d.override }; delete o[d.tab as Platform]; set({ override: o }); }}>{t("Use shared caption")}</button>
            ) : <span />}
            <span className="counter">{tabText.length} / {limit}</span>
          </div>
        </div>

        {d.targets.youtube && connected("youtube") && (
          <div className="box">
            <div className="box-title"><span className="dot" style={{ background: "var(--c-youtube)" }} />{t("YouTube settings")}</div>
            <label className="field"><span>{t("Visibility")}</span>
              <select className="select" value={d.ytPrivacy} onChange={(e) => set({ ytPrivacy: e.target.value as Draft["ytPrivacy"] })}>
                <option value="public">{t("Public")}</option>
                <option value="unlisted">{t("Unlisted")}</option>
                <option value="private">{t("Private")}</option>
              </select>
            </label>
            {postNote("youtube") && <div className="post-limit">{postNote("youtube")}</div>}
            <div className="field">
              <span>{t("Made for kids? (required by YouTube)")}</span>
              <div className="row">
                <label className="check"><input type="radio" name="mfk" checked={d.madeForKids === false} onChange={() => set({ madeForKids: false })} />{t("No")}</label>
                <label className="check"><input type="radio" name="mfk" checked={d.madeForKids === true} onChange={() => set({ madeForKids: true })} />{t("Yes")}</label>
              </div>
            </div>
          </div>
        )}

        {tt && (
          <div className="box attn">
            <div className="box-title">
              <span className="dot" style={{ background: "var(--c-tiktok)" }} />{t("TikTok settings")}
              <span className="hint" style={{ fontWeight: 400 }}>· {t("posting as {name}", { name: creator ? creator.nickname || creator.username : "…" })}</span>
            </div>
            {creatorError && <div className="err-t" style={{ fontSize: 12 }}>{creatorError}</div>}
            <div className="seg">
              <button className={d.ttMode === "direct" ? "on" : ""} onClick={() => set({ ttMode: "direct" })}>{t("Post directly")}</button>
              <button className={d.ttMode === "inbox" ? "on" : ""} onClick={() => set({ ttMode: "inbox" })}>{t("Send to TikTok drafts")}</button>
            </div>
            {d.ttMode === "direct" && postNote("tiktok") && <div className="post-limit">{postNote("tiktok")}</div>}
            {d.ttMode === "inbox" ? (
              <div className="hint">{t("The video lands in your TikTok inbox; you finish the caption and settings in the TikTok app.")}</div>
            ) : (
              <>
                <label className="field"><span>{t("Who can watch")}</span>
                  <select className={`select ${d.ttPrivacy ? "" : "required"}`} value={d.ttPrivacy} onChange={(e) => set({ ttPrivacy: e.target.value })}>
                    <option value="" disabled>{t("Choose…")}</option>
                    {(creator?.privacyOptions ?? []).map((o) => <option key={o} value={o}>{TIKTOK_PRIVACY_LABEL[o] ? t(TIKTOK_PRIVACY_LABEL[o]) : o}</option>)}
                  </select>
                </label>
                <div className="field">
                  <span>{t("Let others")}</span>
                  <div className="row" style={{ gap: 16 }}>
                    <label className={`check ${creator?.commentDisabled ? "disabled" : ""}`}><input type="checkbox" disabled={creator?.commentDisabled} checked={d.ttComments && !creator?.commentDisabled} onChange={(e) => set({ ttComments: e.target.checked })} />{t("Comment")}</label>
                    <label className={`check ${creator?.duetDisabled ? "disabled" : ""}`}><input type="checkbox" disabled={creator?.duetDisabled} checked={d.ttDuet && !creator?.duetDisabled} onChange={(e) => set({ ttDuet: e.target.checked })} />{t("Duet")}</label>
                    <label className={`check ${creator?.stitchDisabled ? "disabled" : ""}`}><input type="checkbox" disabled={creator?.stitchDisabled} checked={d.ttStitch && !creator?.stitchDisabled} onChange={(e) => set({ ttStitch: e.target.checked })} />{t("Stitch")}</label>
                  </div>
                </div>
                <label className="check"><input type="checkbox" checked={d.ttDisclose} onChange={(e) => set({ ttDisclose: e.target.checked })} />{t("This video promotes a brand, product or service")}</label>
                {d.ttDisclose && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 6, paddingLeft: 24 }}>
                    <label className="check"><input type="checkbox" checked={d.ttBrandOrganic} onChange={(e) => set({ ttBrandOrganic: e.target.checked })} />{t("Your brand (labelled \"Promotional content\")")}</label>
                    <label className="check"><input type="checkbox" checked={d.ttBrandContent} onChange={(e) => set({ ttBrandContent: e.target.checked })} />{t("Branded content for a third party (labelled \"Paid partnership\")")}</label>
                  </div>
                )}
                <div className="hint">
                  {t("By posting, you agree to TikTok's")}{" "}
                  {d.ttDisclose && d.ttBrandContent && (<><a href="#" onClick={(e) => { e.preventDefault(); openUrl("https://www.tiktok.com/legal/page/global/bc-policy/en"); }}>{t("Branded Content Policy")}</a>{" " + t("and") + " "}</>)}
                  <a href="#" onClick={(e) => { e.preventDefault(); openUrl("https://www.tiktok.com/legal/page/global/music-usage-confirmation/en"); }}>{t("Music Usage Confirmation")}</a>{t(".|agree")}
                  {" "}{t("After posting, TikTok may take a few minutes to process the video.")}
                </div>
              </>
            )}
          </div>
        )}

        {d.targets.instagram && connected("instagram") && (
          <div className="box">
            <div className="box-title"><span className="dot" style={{ background: "var(--c-instagram)" }} />{t("Instagram settings")}</div>
            <label className="check"><input type="checkbox" checked={d.igShareToFeed} onChange={(e) => set({ igShareToFeed: e.target.checked })} />{t("Also show the reel in the profile grid")}</label>
          </div>
        )}
      </div>

      <div className="foot">
        <div className="seg">
          <button className={d.when === "now" ? "on" : ""} onClick={() => set({ when: "now" })}>{t("Post now")}</button>
          <button className={d.when === "later" ? "on" : ""} onClick={() => set({ when: "later" })}>{t("Schedule")}</button>
        </div>
        {d.when === "later" && (
          <input className="input" type="datetime-local" value={d.at} onChange={(e) => set({ at: e.target.value })} aria-label={t("Post at")} />
        )}
        {problems.length > 0 && (
          <div className="issues">{problems.slice(0, 3).map((p) => <div key={p} className="warn-t">• {p}</div>)}</div>
        )}
        <button className="btn primary lg" disabled={busy || problems.length > 0} onClick={submit}>
          {busy ? t("Adding…") : chosen.length === 0 ? (d.when === "later" ? t("Schedule") : t("Upload"))
            : d.when === "later" ? tn(chosen.length, "Schedule {n} post", "Schedule {n} posts") : tn(chosen.length, "Upload to {n} platform", "Upload to {n} platforms")}
        </button>
      </div>
    </aside>
  );
}
