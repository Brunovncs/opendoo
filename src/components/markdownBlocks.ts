const bullet = /^\s*[-*•]\s+/;
const numbered = /^\s*\d+[.)]\s+/;
const heading = /^(#{1,6})\s+(.*)$/;
const fence = /^\s*(```|~~~)/;
const rule = /^\s*([-*_])(\s*\1){2,}\s*$/;
const quote = /^\s*>\s?/;
const tableRow = /^\s*\|.*\|\s*$/;
const tableDivider = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

const startsBlock = (line: string) =>
  bullet.test(line) || numbered.test(line) || heading.test(line) || fence.test(line) || rule.test(line) || quote.test(line) || tableRow.test(line);

/**
 * Um bloco do Markdown: `start` é a linha onde ele começa (a chave estável enquanto o texto cresce no streaming) e
 * `source`, as linhas que ele ocupou. O resto sai dessas linhas: mesmo `kind` e mesmo `source`, mesmo desenho.
 */
export type MarkdownBlock = { start: number; source: string } & (
  | { kind: "preview"; code: string }
  | { kind: "code"; code: string }
  | { kind: "rule" }
  | { kind: "heading"; level: number; text: string }
  | { kind: "quote"; inner: string }
  | { kind: "table"; head: string[]; rows: string[][] }
  | { kind: "list"; ordered: boolean; first: number; items: string[] }
  | { kind: "paragraph"; lines: string[] }
);

type Body = MarkdownBlock extends infer B ? (B extends unknown ? Omit<B, "start" | "source"> : never) : never;

/** Separa o texto em blocos, sem desenhar nada: quem desenha (Markdown.tsx) memoriza cada um pela linha de começo. */
export function splitBlocks(text: string): MarkdownBlock[] {
  const lines = text.replace(/\r/g, "").split("\n");
  const out: MarkdownBlock[] = [];
  let i = 0;
  const push = (start: number, body: Body) => out.push({ start, source: lines.slice(start, i).join("\n"), ...body } as MarkdownBlock);
  // Fora do texto vale como linha vazia: os laços abaixo já param em `lines.length`.
  const at = (n: number) => lines[n] ?? "";
  while (i < lines.length) {
    const line = at(i);
    const start = i;
    if (!line.trim()) {
      i++;
      continue;
    }
    if (fence.test(line)) {
      const mark = fence.exec(line)?.[1] ?? "```";
      const code: string[] = [];
      i++;
      while (i < lines.length && !at(i).trim().startsWith(mark)) code.push(at(i++));
      i++;
      if (isToolPreview(code)) {
        // A prévia em inglês que uma ferramenta devolveu, copiada pelo modelo: fica guardada, junto com as seguintes.
        const previews = [dedent(code).join("\n")];
        let next = i;
        while (next < lines.length && !at(next).trim()) next++;
        while (next < lines.length && fence.test(at(next))) {
          const more: string[] = [];
          const close = fence.exec(at(next))?.[1] ?? "```";
          next++;
          while (next < lines.length && !at(next).trim().startsWith(close)) more.push(at(next++));
          next++;
          if (!isToolPreview(more)) break;
          previews.push(dedent(more).join("\n"));
          i = next;
          while (next < lines.length && !at(next).trim()) next++;
        }
        push(start, { kind: "preview", code: previews.join("\n\n") });
        continue;
      }
      // Durante o streaming a cerca ainda não fechou: o bloco aparece mesmo assim, sem as crases.
      push(start, { kind: "code", code: dedent(code).join("\n") });
      continue;
    }
    if (rule.test(line)) {
      i++;
      push(start, { kind: "rule" });
      continue;
    }
    const h = heading.exec(line);
    if (h) {
      i++;
      push(start, { kind: "heading", level: (h[1] ?? "").length, text: h[2] ?? "" });
      continue;
    }
    if (quote.test(line)) {
      const inner: string[] = [];
      while (i < lines.length && quote.test(at(i))) inner.push(at(i++).replace(quote, ""));
      push(start, { kind: "quote", inner: inner.join("\n") });
      continue;
    }
    if (tableRow.test(line) && i + 1 < lines.length && tableDivider.test(at(i + 1))) {
      const head = cells(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && tableRow.test(at(i))) rows.push(cells(at(i++)));
      push(start, { kind: "table", head, rows });
      continue;
    }
    if (bullet.test(line) || numbered.test(line)) {
      const ordered = numbered.test(line);
      const pattern = ordered ? numbered : bullet;
      const first = ordered ? Number(/\d+/.exec(line)?.[0] ?? 1) : 1;
      const items: string[] = [];
      while (i < lines.length) {
        if (pattern.test(at(i))) items.push(at(i++).replace(pattern, ""));
        else if (/^\s{2,}\S/.test(at(i)) && !startsBlock(at(i))) items[items.length - 1] += ` ${at(i++).trim()}`;
        // Modelos separam itens com linha em branco ("1.", linha vazia, "2."): continua a mesma lista.
        else if (!at(i).trim() && i + 1 < lines.length && pattern.test(at(i + 1))) i++;
        else break;
      }
      push(start, { kind: "list", ordered, first, items });
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && at(i).trim() && (para.length === 0 || !startsBlock(at(i)))) {
      para.push(at(i).trim());
      i++;
    }
    push(start, { kind: "paragraph", lines: para });
  }
  return out;
}

function dedent(lines: string[]): string[] {
  const indent = Math.min(...lines.filter(l => l.trim()).map(l => l.length - l.trimStart().length));
  return Number.isFinite(indent) && indent > 0 ? lines.map(l => l.slice(indent)) : lines;
}

function cells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map(c => c.trim());
}

/** A prévia que uma ferramenta devolve em inglês ("agenticdisk will make these changes: ..."), com comandos dentro. */
const isToolPreview = (code: string[]) => /will make these changes|nothing else is touched/i.test(code.join("\n"));
