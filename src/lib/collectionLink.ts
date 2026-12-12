import type { Lang } from "@/i18n";

/** The site page that shows a shared collection. The list rides after the "#", which browsers never send to a server. */
const SITE = "https://opendoo.app";
const PAGE: Record<Lang, string> = { en: "/c/", "pt-BR": "/pt/c/", es: "/es/c/", fr: "/fr/c/", "zh-CN": "/zh/c/", ja: "/ja/c/" };
const LINK = /\/c\/?#([A-Za-z0-9_-]+)/;
/** The code before the link, and the one from when the app was called Doable. */
const CODES = ["opendoo-colecao:", "doable-colecao:"];

export interface SharedCollection {
  name: string | null;
  actionIds: string[];
}

const toBase64 = (text: string) => btoa(Array.from(new TextEncoder().encode(text), b => String.fromCharCode(b)).join(""));
const fromBase64 = (code: string) => new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(atob(code), c => c.charCodeAt(0)));

export function collectionLink(lang: Lang, name: string, actionIds: string[]): string {
  const payload = toBase64(JSON.stringify({ name, actions: actionIds })).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${SITE}${PAGE[lang]}#${payload}`;
}

/** Reads a link from the site or an old code; `isAction` drops ids this version doesn't have. */
export function readCollection(text: string, isAction: (id: string) => boolean): SharedCollection | null {
  const link = LINK.exec(text)?.[1];
  const prefix = link ? undefined : CODES.find(p => text.includes(p));
  const code = link ? link.replace(/-/g, "+").replace(/_/g, "/") : prefix ? (text.slice(text.indexOf(prefix) + prefix.length).trim().split(/\s/)[0] ?? "") : null;
  if (!code) return null;
  try {
    const data = JSON.parse(fromBase64(code.padEnd(Math.ceil(code.length / 4) * 4, "="))) as { name?: unknown; actions?: unknown };
    const actionIds = [...new Set((Array.isArray(data.actions) ? data.actions : []).map(String).filter(isAction))];
    const name = typeof data.name === "string" && data.name.trim() ? data.name.trim().slice(0, 60) : null;
    return actionIds.length ? { name, actionIds } : null;
  } catch {
    return null;
  }
}
