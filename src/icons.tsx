import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };
const base = (size = 16): SVGProps<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
});
const mk = (d: JSX.Element) => ({ size, ...rest }: P) => <svg {...base(size)} {...rest}>{d}</svg>;

export const IconLogo = mk(<><rect x="6" y="3" width="12" height="18" rx="3" /><path d="M12 15V9M9 11.5l3-3 3 3" /></>);
export const IconGrid = mk(<><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>);
export const IconList = mk(<path d="M4 6h16M4 12h16M4 18h10" />);
export const IconCalendar = mk(<><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>);
export const IconChart = mk(<path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />);
export const IconUser = mk(<><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></>);
export const IconSearch = mk(<><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></>);
export const IconPlus = mk(<path d="M12 5v14M5 12h14" />);
export const IconFolder = mk(<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />);
export const IconPlay = ({ size = 16, ...r }: P) => <svg {...base(size)} fill="currentColor" stroke="none" {...r}><path d="M8 5v14l11-7z" /></svg>;
export const IconPause = ({ size = 16, ...r }: P) => <svg {...base(size)} fill="currentColor" stroke="none" {...r}><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>;
export const IconX = mk(<path d="M6 6l12 12M18 6L6 18" />);
export const IconRetry = mk(<><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" /><path d="M21 3v5h-5" /><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" /><path d="M3 21v-5h5" /></>);
export const IconExternal = mk(<><path d="M14 4h6v6M20 4l-9 9" /><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5" /></>);
export const IconTrash = mk(<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />);
export const IconEye = mk(<><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>);
export const IconPhone = mk(<><rect x="7" y="2" width="10" height="20" rx="2.5" /><path d="M11 18h2" /></>);
export const IconMonitor = mk(<><rect x="2" y="4" width="20" height="13" rx="2" /><path d="M8 21h8M12 17v4" /></>);
export const IconVolume = mk(<><path d="M11 5 6 9H3v6h3l5 4z" /><path d="M16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12" /></>);
export const IconMute = mk(<><path d="M11 5 6 9H3v6h3l5 4z" /><path d="M22 9l-6 6M16 9l6 6" /></>);
export const IconCheck = mk(<path d="M5 12l5 5L20 7" />);
export const IconAlert = mk(<><path d="M12 3 2 20h20z" /><path d="M12 10v4M12 17v.5" /></>);
export const IconRefresh = IconRetry;
export const IconCopy = mk(<><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a1 1 0 0 1 1-1h10" /></>);
export const IconSend = mk(<path d="M21 3 10 14M21 3l-7 18-4-7-7-4z" />);
export const IconHand = mk(<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10V4.5a1.5 1.5 0 0 1 3 0V11M14 10.5V6a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7h-.5A6.5 6.5 0 0 1 4 17l-1.4-3.2a1.5 1.5 0 0 1 2.6-1.4L8 15" />);
export const IconDownload = mk(<><path d="M12 4v12M7 11l5 5 5-5" /><path d="M5 20h14" /></>);
export const IconClock = mk(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>);

// Generic app-UI glyphs used to draw the preview overlays.
export const GHeart = mk(<path d="M12 20s-7-4.5-9-9a4.8 4.8 0 0 1 9-3 4.8 4.8 0 0 1 9 3c-2 4.5-9 9-9 9z" />);
export const GComment = mk(<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />);
export const GShare = mk(<path d="M14 5l7 7-7 7v-4c-6 0-9 2-11 5 1-6 4-10 11-11z" />);
export const GSend = mk(<path d="M21 3 10 14M21 3l-7 18-4-7-7-4z" />);
export const GBookmark = mk(<path d="M6 3h12v18l-6-4-6 4z" />);
export const GMore = mk(<><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>);
export const GThumbUp = mk(<path d="M7 10v11H3V10zM7 10l4-8a3 3 0 0 1 3 3v4h6a2 2 0 0 1 2 2.3l-1.4 8A2 2 0 0 1 18.6 21H7" />);
export const GThumbDown = mk(<path d="M17 14V3h4v11zM17 14l-4 8a3 3 0 0 1-3-3v-4H4a2 2 0 0 1-2-2.3l1.4-8A2 2 0 0 1 5.4 3H17" />);
export const GMusic = mk(<><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></>);
export const GHome = mk(<path d="M3 11 12 4l9 7v9h-6v-6H9v6H3z" />);
export const GCamera = mk(<><rect x="3" y="7" width="18" height="13" rx="2" /><circle cx="12" cy="13" r="3.5" /><path d="M8 7l2-3h4l2 3" /></>);
export const GInbox = mk(<><path d="M3 13h5l1 3h6l1-3h5" /><path d="M5 5h14l2 8v6H3v-6z" /></>);
export const GPlusBox = mk(<><rect x="4" y="5" width="16" height="14" rx="4" /><path d="M12 9v6M9 12h6" /></>);
export const GReel = mk(<><rect x="3" y="3" width="18" height="18" rx="5" /><path d="M3 8h18M8 3l3 5M14 3l3 5" /><path d="M10 12v5l4-2.5z" /></>);
export const GSubs = mk(<><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M6 4h12" /><path d="M10 11v5l4-2.5z" /></>);

// Navigation, dashboard and settings.
export const IconHome = mk(<><path d="M3 11 12 4l9 7" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" /></>);
export const IconBoard = mk(<><rect x="3" y="4" width="5" height="16" rx="1.5" /><rect x="10" y="4" width="5" height="11" rx="1.5" /><rect x="17" y="4" width="4" height="7" rx="1.5" /></>);
export const IconTiles = mk(<><rect x="3" y="3" width="11" height="8" rx="1.5" /><rect x="16" y="3" width="5" height="8" rx="1.5" /><rect x="3" y="13" width="5" height="8" rx="1.5" /><rect x="10" y="13" width="11" height="8" rx="1.5" /></>);
export const IconRows = mk(<><rect x="3" y="4" width="18" height="4" rx="1" /><rect x="3" y="10" width="18" height="4" rx="1" /><rect x="3" y="16" width="18" height="4" rx="1" /></>);
export const IconSettings = mk(<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>);
export const IconChevronLeft = mk(<path d="M15 6l-6 6 6 6" />);
export const IconChevronRight = mk(<path d="M9 6l6 6-6 6" />);
export const IconChevronUp = mk(<path d="M6 15l6-6 6 6" />);
export const IconChevronDown = mk(<path d="M6 9l6 6 6-6" />);
export const IconGlobe = mk(<><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 3 2.5 15 0 18M12 3c-2.5 3-2.5 15 0 18" /></>);
export const IconPalette = mk(<><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.6-.8 1.3-1.7-.4-1 .2-2.3 1.4-2.3H17a4 4 0 0 0 4-4c0-5.5-4-10-9-10z" /><circle cx="7.5" cy="11" r="1" /><circle cx="10" cy="7" r="1" /><circle cx="14.5" cy="7" r="1" /></>);
export const IconUpload = mk(<><path d="M12 16V4M7 9l5-5 5 5" /><path d="M5 20h14" /></>);
export const IconInfo = mk(<><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8v.5" /></>);
export const IconSparkle = mk(<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z" />);
export const IconFilm = mk(<><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 3v18M16 3v18M4 8h4M4 13h4M4 18h4M16 8h4M16 13h4M16 18h4" /></>);
export const IconBolt = mk(<path d="M13 2 4 14h7l-1 8 9-12h-7z" />);
