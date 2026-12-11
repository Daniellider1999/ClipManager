import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { fileSrc } from "../api";
import { t } from "../i18n";
import { META, fmtDur } from "../platforms";
import type { Account, Clip, Platform } from "../types";
import { PLATFORMS } from "../types";
import {
  GBookmark, GCamera, GComment, GHeart, GHome, GInbox, GMore, GMusic, GPlusBox, GReel, GSend, GShare, GSubs,
  GThumbDown, GThumbUp, IconMonitor, IconMute, IconPause, IconPhone, IconPlay, IconSearch, IconUser, IconVolume, IconX,
} from "../icons";

export interface PreviewText {
  caption: string;
  title: string;
}

interface Props {
  clip: Clip;
  platform: Platform;
  text: Record<Platform, PreviewText>;
  accounts: Account[];
  onClose: () => void;
}

type Device = "phone" | "pc";

// Areas of the video the apps cover with buttons and text (share of the video area).
const SAFE: Record<Platform, { top: number; bottom: number; right: number; rightFrom: number }> = {
  tiktok: { top: 0.11, bottom: 0.26, right: 0.17, rightFrom: 0.42 },
  instagram: { top: 0.09, bottom: 0.22, right: 0.15, rightFrom: 0.5 },
  youtube: { top: 0.08, bottom: 0.25, right: 0.17, rightFrom: 0.45 },
};

function useSize(ref: React.RefObject<HTMLElement>) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

export default function Preview({ clip, platform: initial, text, accounts, onClose }: Props) {
  const [platform, setPlatform] = useState<Platform>(initial);
  const [device, setDevice] = useState<Device>("phone");
  const [ui, setUi] = useState(true);
  const [safe, setSafe] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(true);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(clip.duration ?? 0);
  const video = useRef<HTMLVideoElement>(null);
  const resume = useRef({ t: 0 });
  const stage = useRef<HTMLDivElement>(null);
  const { w, h } = useSize(stage);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === " " && (e.target as HTMLElement).tagName !== "INPUT") {
        e.preventDefault();
        setPlaying((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (playing) v.play().catch(() => setPlaying(false));
    else v.pause();
  }, [playing, device]);

  const acc = accounts.find((a) => a.platform === platform);
  const handle = acc?.username ? acc.username.replace(/^@/, "") : "yourhandle";
  const avatar = acc?.avatarUrl ?? null;
  const tx = text[platform];

  // Fit the device into the stage at its real proportions.
  let frameW: number, frameH: number;
  if (device === "phone") {
    const ratio = 19.5 / 9;
    frameH = Math.min(h, w * ratio);
    frameW = frameH / ratio;
  } else {
    const ratio = 9 / 16;
    frameW = Math.min(w, h / ratio);
    frameH = frameW * ratio;
  }

  const videoEl = (
    <video
      key={device}
      ref={video}
      src={fileSrc(clip.path)}
      muted={muted}
      loop
      playsInline
      onLoadedMetadata={(e) => {
        const v = e.currentTarget;
        setDur(v.duration);
        if (resume.current.t) v.currentTime = resume.current.t;
        if (playing) v.play().catch(() => setPlaying(false));
      }}
      onTimeUpdate={(e) => {
        resume.current.t = e.currentTarget.currentTime;
        setTime(e.currentTarget.currentTime);
      }}
      onClick={() => setPlaying((p) => !p)}
    />
  );

  return (
    <div className="modal-bg" role="dialog" aria-modal="true" aria-label={t("Preview")}>
      <div className="pv-bar">
        <h2 style={{ fontSize: 15 }}>{t("Preview")}</h2>
        <span className="hint" style={{ maxWidth: 260, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{clip.name}</span>
        <div className="spacer" />
        <div className="seg" role="group" aria-label={t("Platform")}>
          {PLATFORMS.map((p) => (
            <button key={p} className={platform === p ? "on" : ""} onClick={() => setPlatform(p)}>
              <span className="dot" style={{ background: META[p].color }} />
              {META[p].label}
            </button>
          ))}
        </div>
        <div className="seg" role="group" aria-label={t("Device")}>
          <button className={device === "phone" ? "on" : ""} onClick={() => setDevice("phone")}><IconPhone size={14} />{t("Phone")}</button>
          <button className={device === "pc" ? "on" : ""} onClick={() => setDevice("pc")}><IconMonitor size={14} />PC</button>
        </div>
        <button className={`switch ${ui ? "on" : ""}`} onClick={() => setUi(!ui)} aria-pressed={ui}><span className="track" />{t("App UI")}</button>
        <button className={`switch ${safe ? "on" : ""}`} onClick={() => setSafe(!safe)} aria-pressed={safe} disabled={device === "pc"} title={device === "pc" ? t("Safe zones apply to the phone view") : ""}>
          <span className="track" />{t("Safe zones")}
        </button>
        <button className="icon-btn" onClick={onClose} aria-label={t("Close preview")}><IconX /></button>
      </div>

      <div className="pv-stage" ref={stage}>
        {w > 0 && device === "phone" && (
          <div className="phone" style={{ width: frameW, height: frameH, fontSize: frameW / 27 }}>
            <div className="phone-screen">
              <div className="phone-status" style={{ visibility: ui ? "visible" : "hidden" }}>
                <span>9:41</span>
                <span style={{ letterSpacing: 2 }}>▮▮▮</span>
              </div>
              <div className="phone-video">
                {videoEl}
                {ui && <PhoneUI platform={platform} handle={handle} avatar={avatar} tx={tx} />}
                {safe && <SafeZones platform={platform} />}
              </div>
              <div className="phone-nav" style={{ visibility: ui ? "visible" : "hidden" }}>
                <PhoneNav platform={platform} />
              </div>
            </div>
          </div>
        )}
        {w > 0 && device === "pc" && (
          <div className="pc" style={{ width: frameW, height: frameH, fontSize: Math.max(10, frameW / 85) }}>
            <div className="pc-chrome">
              <div className="lights"><span /><span /><span /></div>
              <div className="url">{platform === "tiktok" ? `tiktok.com/@${handle}` : platform === "instagram" ? "instagram.com/reels" : "youtube.com/shorts"}</div>
            </div>
            <div className="pc-page">
              {ui && <PcSide platform={platform} />}
              <div className="pc-center">
                <div className="pc-player">
                  {videoEl}
                  {ui && (
                    <div className="ui-layer">
                      <div className="ui-shade" />
                      <div className="ui-cap" style={{ right: "6%" }}>
                        <UserLine platform={platform} handle={handle} avatar={avatar} />
                        <div className="ui-text" style={{ WebkitLineClamp: platform === "instagram" ? 1 : 2 }}>
                          {platform === "youtube" ? tx.title : tx.caption || " "}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
                {ui && <PcRail platform={platform} />}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="pv-controls">
        <button className="icon-btn" onClick={() => setPlaying(!playing)} aria-label={playing ? t("Pause") : t("Play")}>
          {playing ? <IconPause /> : <IconPlay />}
        </button>
        <span className="mono" style={{ fontSize: 12, color: "var(--muted)", width: 90 }}>{fmtDur(time)} / {fmtDur(dur)}</span>
        <input
          type="range"
          min={0}
          max={dur || 1}
          step={0.01}
          value={time}
          aria-label={t("Position")}
          onChange={(e) => {
            const v = Number(e.target.value);
            if (video.current) video.current.currentTime = v;
            setTime(v);
          }}
        />
        <button className="icon-btn" onClick={() => setMuted(!muted)} aria-label={muted ? t("Unmute") : t("Mute")}>
          {muted ? <IconMute /> : <IconVolume />}
        </button>
        <span className="hint">
          {clip.width}×{clip.height} · {device === "phone" ? t("phone, 9:19.5 screen") : t("desktop browser, 16:9")}
        </span>
      </div>
    </div>
  );
}

function UserLine({ platform, handle, avatar }: { platform: Platform; handle: string; avatar: string | null }) {
  const av = avatar ? <img className="av" src={avatar} alt="" /> : <span className="av" />;
  if (platform === "tiktok") return <div className="ui-user">@{handle}</div>;
  if (platform === "instagram")
    return <div className="ui-user">{av}{handle}<span className="ui-pill">{t("Follow")}</span></div>;
  return <div className="ui-user">{av}@{handle}<span className="ui-pill solid">{t("Subscribe")}</span></div>;
}

function PhoneUI({ platform, handle, avatar, tx }: { platform: Platform; handle: string; avatar: string | null; tx: PreviewText }) {
  const s = 1.55;
  const act = (icon: JSX.Element, label: string) => (
    <div className="act">{icon}<span>{label}</span></div>
  );
  const icon = (I: (p: { size?: number }) => JSX.Element) => <I size={Math.round(16 * s)} />;
  return (
    <div className="ui-layer">
      <div className="ui-shade" />
      {platform === "tiktok" && (
        <div className="ui-top">
          <span style={{ opacity: .7 }}>{t("Following")}</span>
          <span style={{ borderBottom: "2px solid #fff", paddingBottom: 3 }}>{t("For You")}</span>
          <span style={{ position: "absolute", right: "5%" }}><IconSearch size={20} /></span>
        </div>
      )}
      {platform === "instagram" && (
        <div className="ui-top" style={{ justifyContent: "space-between", padding: "0 5%" }}>
          <span style={{ fontSize: "1.25em", fontWeight: 700 }}>{t("Reels")} ▾</span>
          <GCamera size={22} />
        </div>
      )}
      {platform === "youtube" && (
        <div className="ui-top" style={{ justifyContent: "flex-end", gap: "1.2em", padding: "0 5%" }}>
          <IconSearch size={20} />
          <GMore size={20} />
        </div>
      )}

      <div className="ui-rail">
        {platform === "tiktok" && (
          <>
            {avatar ? <img className="av" src={avatar} alt="" style={{ width: "2.6em", height: "2.6em", borderRadius: "50%", border: "1.5px solid #fff" }} /> : <span style={{ width: "2.6em", height: "2.6em", borderRadius: "50%", background: "#666", border: "1.5px solid #fff" }} />}
            {act(icon(GHeart), "0")}
            {act(icon(GComment), "0")}
            {act(icon(GBookmark), "0")}
            {act(icon(GShare), t("Share"))}
            <span style={{ width: "2.2em", height: "2.2em", borderRadius: "50%", background: "#222", border: "5px solid #333" }} />
          </>
        )}
        {platform === "instagram" && (
          <>
            {act(icon(GHeart), "0")}
            {act(icon(GComment), "0")}
            {act(icon(GSend), "")}
            {act(icon(GMore), "")}
            <span style={{ width: "1.8em", height: "1.8em", borderRadius: 6, border: "2px solid #fff", background: "#333" }} />
          </>
        )}
        {platform === "youtube" && (
          <>
            {act(icon(GThumbUp), t("Like"))}
            {act(icon(GThumbDown), t("Dislike"))}
            {act(icon(GComment), "0")}
            {act(icon(GShare), t("Share"))}
            <span style={{ width: "1.8em", height: "1.8em", borderRadius: 6, border: "2px solid #fff", background: "#333" }} />
          </>
        )}
      </div>

      <div className="ui-cap">
        {platform === "youtube" ? (
          <>
            <div className="ui-text" style={{ WebkitLineClamp: 2, fontWeight: 500 }}>{tx.title}</div>
            <UserLine platform={platform} handle={handle} avatar={avatar} />
          </>
        ) : (
          <>
            <UserLine platform={platform} handle={handle} avatar={avatar} />
            <div className="ui-text" style={{ WebkitLineClamp: platform === "instagram" ? 1 : 2 }}>{tx.caption || " "}</div>
            <div className="ui-music"><GMusic size={14} />{platform === "tiktok" ? `${t("original sound")} - ${handle}` : `${handle} · ${t("Original audio")}`}</div>
          </>
        )}
      </div>
    </div>
  );
}

function PhoneNav({ platform }: { platform: Platform }) {
  const i = 22;
  if (platform === "tiktok")
    return (
      <>
        <GHome size={i} /><IconUser size={i} />
        <span style={{ background: "#fff", color: "#000", borderRadius: 8, padding: "2px 12px", fontWeight: 800 }}>+</span>
        <GInbox size={i} /><IconUser size={i} />
      </>
    );
  if (platform === "instagram")
    return (<><GHome size={i} /><IconSearch size={i} /><GPlusBox size={i} /><GReel size={i} /><IconUser size={i} /></>);
  return (<><GHome size={i} /><GReel size={i} /><GPlusBox size={i} /><GSubs size={i} /><IconUser size={i} /></>);
}

function SafeZones({ platform }: { platform: Platform }) {
  const s = SAFE[platform];
  return (
    <>
      <div className="safe" style={{ top: 0, left: 0, right: 0, height: `${s.top * 100}%` }} />
      <div className="safe" style={{ bottom: 0, left: 0, right: 0, height: `${s.bottom * 100}%` }} />
      <div className="safe" style={{ right: 0, top: `${s.rightFrom * 100}%`, bottom: `${s.bottom * 100}%`, width: `${s.right * 100}%` }} />
    </>
  );
}

function PcSide({ platform }: { platform: Platform }) {
  const items: [JSX.Element, string][] =
    platform === "tiktok"
      ? [[<GHome size={18} />, t("For You")], [<IconSearch size={18} />, t("Explore")], [<IconUser size={18} />, t("Following")], [<GInbox size={18} />, t("Messages")], [<IconUser size={18} />, t("Profile")]]
      : platform === "instagram"
        ? [[<GHome size={18} />, t("Home|tab")], [<IconSearch size={18} />, t("Search")], [<GReel size={18} />, t("Reels")], [<GSend size={18} />, t("Messages")], [<IconUser size={18} />, t("Profile")]]
        : [[<GHome size={18} />, t("Home|tab")], [<GReel size={18} />, "Shorts"], [<GSubs size={18} />, t("Subscriptions")], [<IconUser size={18} />, t("You")]];
  return (
    <div className="pc-side">
      <div style={{ fontWeight: 800, fontSize: "1.2em", marginBottom: ".4em" }}>{META[platform].label}</div>
      {items.map(([ic, label]) => <div className="item" key={label}>{ic}{label}</div>)}
    </div>
  );
}

function PcRail({ platform }: { platform: Platform }) {
  const c = (icon: JSX.Element, label: string) => (
    <div className="act"><span className="circ">{icon}</span>{label}</div>
  );
  if (platform === "youtube")
    return <div className="pc-rail">{c(<GThumbUp size={18} />, t("Like"))}{c(<GThumbDown size={18} />, t("Dislike"))}{c(<GComment size={18} />, "0")}{c(<GShare size={18} />, t("Share"))}{c(<GMore size={18} />, "")}</div>;
  if (platform === "instagram")
    return <div className="pc-rail">{c(<GHeart size={18} />, "0")}{c(<GComment size={18} />, "0")}{c(<GSend size={18} />, "")}{c(<GBookmark size={18} />, "")}{c(<GMore size={18} />, "")}</div>;
  return <div className="pc-rail">{c(<GHeart size={18} />, "0")}{c(<GComment size={18} />, "0")}{c(<GBookmark size={18} />, "0")}{c(<GShare size={18} />, t("Share"))}</div>;
}
