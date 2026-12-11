import { allLangs, texts } from "@/i18n";

const t = texts({
  en: { heading: "## Proposed changes" },
  "pt-BR": { heading: "## Mudanças propostas" },
  es: { heading: "## Cambios propuestos" },
  fr: { heading: "## Modifications proposées" },
  "zh-CN": { heading: "## 拟进行的更改" },
  ja: { heading: "## 提案する変更" },
});

export const proposalHeading = () => t().heading;

const headings = () => allLangs(t).map(x => x.heading.toLowerCase());

const ITEM = /^([-*•+]|\d+[.)])\s+/;
const RULE = /^([-*_])(\s*\1){2,}\s*$/;

/** Aprovar esta lista libera escrita no Claude Code: só entra o que está logo sob o cabeçalho. */
export function parseProposal(text: string): string[] {
  return proposalSection(text.split(/\r?\n/))?.items ?? [];
}

export function withoutProposal(text: string): string {
  const lines = text.split(/\r?\n/);
  const section = proposalSection(lines);
  if (!section?.items.length) return text;
  return [...lines.slice(0, section.start), ...lines.slice(section.end)].join("\n").trimEnd();
}

function proposalSection(lines: string[]): { items: string[]; start: number; end: number } | null {
  const known = headings();
  const at = lines.findLastIndex(raw => {
    const line = raw.trim().toLowerCase();
    return known.some(h => line.startsWith(h));
  });
  if (at < 0) return null;

  const items: string[] = [];
  let blankSinceItem = false;
  let base = -1;
  let end = lines.length;
  for (const [i, raw] of lines.entries()) {
    if (i <= at) continue;
    const line = raw.trim();
    if (!line) {
      blankSinceItem = true;
      continue;
    }
    if (line.startsWith("#") || RULE.test(line)) {
      end = i;
      break;
    }
    const indent = raw.length - raw.trimStart().length;
    if (ITEM.test(line) && (base < 0 || indent <= base)) {
      if (base < 0) base = indent;
      items.push(clean(line.replace(ITEM, "")));
      blankSinceItem = false;
      continue;
    }
    if (items.length && !blankSinceItem && indent > base) {
      items[items.length - 1] = `${items[items.length - 1]} ${clean(line.replace(ITEM, ""))}`.trim();
      continue;
    }
    // Um parágrafo antes do primeiro item anula a lista; depois dela, encerra.
    if (!items.length) return { items: [], start: at, end: at + 1 };
    end = i;
    break;
  }
  return { items: items.filter(Boolean).slice(0, 20), start: at, end };
}

const clean = (item: string) => item.replace(/\*\*/g, "").trim();
