import changelog from "../../CHANGELOG.md?raw";
import changelogEn from "../../changelog/en.md?raw";
import changelogEs from "../../changelog/es.md?raw";
import { lang, type Lang } from "@/i18n";

const versionParts = (v: string) => (v.split("-")[0] ?? "").split(".").map(n => Number.parseInt(n, 10) || 0);

/** "0.5.10" > "0.5.9": compara número a número. Sufixos de pré-lançamento ("-beta.1") contam como a versão base. */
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

/** O CHANGELOG.md (pt-BR) é a fonte; changelog/en.md e es.md são traduções com as mesmas versões e itens. */
export const changelogs: Record<Lang, string> = { "pt-BR": changelog, en: changelogEn, es: changelogEs };

/** As seções "## X.Y.Z" de um CHANGELOG, da mais nova para a mais antiga. "## Não lançado" fica de fora. */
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

/**
 * O que mudou depois de `from` até `to`, inclusive: quem pulou versões vê todas as que perdeu. Sem `text`, no idioma da
 * tela; uma versão que falte na tradução sai em português.
 */
export function releasesBetween(from: string, to: string, text?: string): Release[] {
  const inRange = (r: Release) => compareVersions(r.version, from) > 0 && compareVersions(r.version, to) <= 0;
  if (text !== undefined) return parseChangelog(text).filter(inRange);
  const local = new Map(parseChangelog(changelogs[lang()]).map(r => [r.version, r]));
  return parseChangelog(changelog)
    .filter(inRange)
    .map(r => local.get(r.version) ?? r);
}
