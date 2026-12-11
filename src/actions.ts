import { open } from "@tauri-apps/plugin-dialog";
import { api, errText } from "./api";
import type { Store } from "./types";
import { t } from "./i18n";

export type Toast = (msg: string, kind?: "ok" | "err") => void;

export const VIDEO_FILTER = () => [{ name: t("Videos"), extensions: ["mp4", "mov", "m4v", "webm"] }];

export async function importClips(toast?: Toast) {
  const picked = await open({ multiple: true, filters: VIDEO_FILTER() });
  if (!picked) return false;
  const paths = Array.isArray(picked) ? picked : [picked];
  try {
    await api.addClips(paths as string[]);
    toast?.(paths.length === 1 ? t("1 clip added") : t("{n} clips added", { n: paths.length }), "ok");
    return true;
  } catch (e) {
    toast?.(errText(e), "err");
    return false;
  }
}

export async function watchFolder(store: Store, toast: Toast) {
  const dir = await open({ directory: true, defaultPath: store.settings.watchFolder ?? undefined });
  if (!dir || Array.isArray(dir)) return;
  try {
    await api.scanFolder(dir);
    toast(t("Watching that folder: new videos in it appear here automatically"), "ok");
  } catch (e) {
    toast(errText(e), "err");
  }
}
