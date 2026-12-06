import changelog from "../../CHANGELOG.md?raw";

const versionParts = (v: string) => v.split("-")[0].split(".").map(n => Number.parseInt(n, 10) || 0);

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

/** As seções "## X.Y.Z" de um CHANGELOG, da mais nova para a mais antiga. "## Não lançado" fica de fora. */
export function parseChangelog(text: string): Release[] {
  const out: Release[] = [];
  for (const section of text.replace(/\r/g, "").split(/^## /m).slice(1)) {
    const [head, ...body] = section.split("\n");
    const version = head.trim();
    if (!/^\d+\.\d+\.\d+/.test(version)) continue;
    const notes = body.join("\n").trim();
    if (notes) out.push({ version, notes });
  }
  return out;
}

/** O que mudou depois de `from` até `to`, inclusive: quem pulou versões vê todas as que perdeu. */
export function releasesBetween(from: string, to: string, text = changelog): Release[] {
  return parseChangelog(text).filter(r => compareVersions(r.version, from) > 0 && compareVersions(r.version, to) <= 0);
}
