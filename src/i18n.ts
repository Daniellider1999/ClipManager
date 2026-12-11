import { DE } from "./i18n-de";

export type Lang = "en" | "de";
let current: Lang = "en";
const missing = new Set<string>();

export function setLang(l: Lang) {
  current = l;
  document.documentElement.lang = l;
}
export const lang = () => current;
/** Locale for dates and numbers: German, or English with day-month order and a 24-hour clock. */
export const locale = () => (current === "de" ? "de-DE" : "en-GB");

/** The text in the current language. English text is the key; {name} placeholders are filled from vars. */
export function t(text: string, vars?: Record<string, string | number>): string {
  // "Home|tab" lets one English word have two translations; English shows the part before "|".
  let out = text.split("|")[0];
  if (current === "de") {
    const hit = DE[text];
    if (hit !== undefined) out = hit;
    else if (import.meta.env.DEV && !missing.has(text)) { missing.add(text); console.warn("[i18n] missing German:", text); }
  }
  if (vars) for (const k in vars) out = out.split(`{${k}}`).join(String(vars[k]));
  return out;
}

/** Singular or plural text; {n} is the count. */
export const tn = (n: number, one: string, many: string, vars?: Record<string, string | number>) =>
  t(n === 1 ? one : many, { n: n.toLocaleString(locale()), ...vars });

export function guessLang(): Lang {
  return navigator.language.toLowerCase().startsWith("de") ? "de" : "en";
}
