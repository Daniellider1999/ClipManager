// What each platform does not allow yet while ClipManager's reviews are pending.
// When a review passes and the feature unlocks, set its flag to false and release:
// the matching notices (Accounts page and post settings) disappear. Keep HANDOFF.md in step.
import type { Platform } from "./types";
import { t } from "./i18n";

export const PENDING = {
  /** Google: app published but not verified yet (sign-in shows an "unverified app" warning). */
  googleUnverified: true,
  /** Google: app verification + YouTube API audit (uploads locked private, ~6 uploads/day in total). */
  youtubeAudit: true,
  /** TikTok: app review (sign-in not open to everyone). */
  tiktokReview: true,
  /** TikTok: Direct Post audit (direct posts only to private accounts, visible only to you). */
  tiktokDirectPost: true,
};

export interface Limits {
  status: string;
  items: string[];
}

/** The current limits for one platform, or null when there are none. */
export function limits(p: Platform, builtIn = true): Limits | null {
  const items: string[] = [];
  if (p === "youtube") {
    if (PENDING.googleUnverified) items.push(t("At sign-in Google warns that the app isn't verified yet: click \"Advanced\", then \"Go to ClipManager\"."));
    if (PENDING.youtubeAudit) {
      items.push(t("Uploads stay private: YouTube locks them, so they can't be made public later."));
      items.push(t("About 6 uploads a day in total, shared by all ClipManager users."));
    }
    return items.length ? { status: t("Under review by Google"), items } : null;
  }
  if (p === "tiktok") {
    if (PENDING.tiktokReview) items.push(t("Sign-in is not open to every TikTok account yet."));
    if (PENDING.tiktokDirectPost) {
      items.push(t("Posting directly only works while your TikTok account is set to private, and only you can see the post."));
      items.push(t("To post publicly, choose \"Send to TikTok drafts\" and finish in the TikTok app on your phone (drafts don't show on the TikTok website)."));
    }
    if (!items.length) return null;
    return { status: PENDING.tiktokReview ? t("Under review by TikTok") : t("Direct posting under review by TikTok"), items };
  }
  if (!builtIn) {
    return {
      status: t("Coming soon"),
      items: [t("Sign-in with Instagram comes in a later update. Until then, advanced users can connect with an access token below.")],
    };
  }
  return {
    status: t("Tester access"),
    items: [
      t("The Facebook account you sign in with must be added as a tester by the developer."),
      t("Your Instagram account must be Professional (Creator or Business) and added to a Meta business portfolio (free, at business.facebook.com)."),
      t("Reels are posted publicly as usual."),
    ],
  };
}

/** One line for the post settings, or null. */
export function postNote(p: Platform): string | null {
  if (p === "youtube" && PENDING.youtubeAudit) return t("While ClipManager is under review by Google, every upload stays private.");
  if (p === "tiktok" && PENDING.tiktokDirectPost) return t("While ClipManager is under review by TikTok, direct posts need a private account and are visible only to you. Use drafts to post publicly.");
  return null;
}
