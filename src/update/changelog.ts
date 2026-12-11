import changelog from "../../CHANGELOG.md?raw";
import changelogEn from "../../changelog/en.md?raw";
import changelogEs from "../../changelog/es.md?raw";
import { lang, type Lang } from "@/i18n";

const versionParts = (v: string) => (v.split("-")[0] ?? "").split(".").map(n => Number.parseInt(n, 10) || 0);

/** Sufixos de pré-lançamento ("-beta.1") contam como a versão base. */
export function compareVersions(a: string, b: string): number {
  const [x, y] = [versionParts(a), versionParts(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

export interface Release {
  version: string;
  notes: string;
}

/** O changelog só existe em português, inglês e espanhol: francês, chinês e japonês leem o inglês. */
export const changelogs: Record<Lang, string> = { "pt-BR": changelog, en: changelogEn, es: changelogEs, fr: changelogEn, "zh-CN": changelogEn, ja: changelogEn };

export function parseChangelog(text: string): Release[] {
  const out: Release[] = [];
  for (const section of text.replace(/\r/g, "").split(/^## /m).slice(1)) {
    const [head = "", ...body] = section.split("\n");
    const version = head.trim();
    if (!/^\d+\.\d+\.\d+/.test(version)) continue;
    const notes = body.join("\n").trim();
    if (notes) out.push({ version, notes });
  }
  return out;
}

/** Uma versão que falte na tradução sai em português. */
export function releasesBetween(from: string, to: string, text?: string): Release[] {
  const inRange = (r: Release) => compareVersions(r.version, from) > 0 && compareVersions(r.version, to) <= 0;
  if (text !== undefined) return parseChangelog(text).filter(inRange);
  const local = new Map(parseChangelog(changelogs[lang()]).map(r => [r.version, r]));
  return parseChangelog(changelog)
    .filter(inRange)
    .map(r => local.get(r.version) ?? r);
}
