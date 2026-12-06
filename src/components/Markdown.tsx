import { Fragment, type ReactNode } from "react";
import { CircleAlert, CircleCheck, ExternalLink, Info, TriangleAlert } from "lucide-react";
import { openLink } from "@/agent/bridge";
import { Badge, type BadgeTone } from "@/components/arc/badge/badge";
import { statusTone } from "./statusTone";
import { TechDetails } from "./TechDetails";
import styles from "./Markdown.module.css";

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
 * Markdown das respostas do modelo: parágrafos, títulos, listas, citações, tabelas, blocos de código, separadores,
 * **negrito**, *itálico*, `código` e [links](https://...). Monta elementos React, nunca HTML, então o texto do modelo
 * não injeta nada na página. Alguns formatos ganham desenho próprio: palavras de situação nas tabelas viram selos, uma
 * lista de itens "[Situação] Título — explicação" vira a lista de atenção, e a prévia em inglês de uma ferramenta fica
 * guardada em "Detalhes técnicos".
 */
export function Markdown({ text }: { text: string }) {
  return <div className={styles.root}>{blocks(text.replace(/\r/g, "").split("\n"))}</div>;
}

function blocks(lines: string[]): ReactNode[] {
  const out: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    if (fence.test(line)) {
      const mark = fence.exec(line)![1];
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith(mark)) code.push(lines[i++]);
      i++;
      if (isToolPreview(code)) {
        // A prévia em inglês que uma ferramenta devolveu, copiada pelo modelo: fica guardada, junto com as seguintes.
        const previews = [dedent(code).join("\n")];
        let next = i;
        while (next < lines.length && !lines[next].trim()) next++;
        while (next < lines.length && fence.test(lines[next])) {
          const more: string[] = [];
          const close = fence.exec(lines[next])![1];
          next++;
          while (next < lines.length && !lines[next].trim().startsWith(close)) more.push(lines[next++]);
          next++;
          if (!isToolPreview(more)) break;
          previews.push(dedent(more).join("\n"));
          i = next;
          while (next < lines.length && !lines[next].trim()) next++;
        }
        out.push(
          <TechDetails key={i}>
            <pre className={styles.pre}>
              <code>{previews.join("\n\n")}</code>
            </pre>
          </TechDetails>,
        );
        continue;
      }
      // Durante o streaming a cerca ainda não fechou: o bloco aparece mesmo assim, sem as crases.
      out.push(
        <pre key={i} className={styles.pre}>
          <code>{dedent(code).join("\n")}</code>
        </pre>,
      );
      continue;
    }
    if (rule.test(line)) {
      out.push(<hr key={i} className={styles.rule} />);
      i++;
      continue;
    }
    const h = heading.exec(line);
    if (h) {
      // A página já tem o h1 (o título da conversa) e os seus h2: o título da resposta começa no h3, para quem navega por títulos.
      const Heading = h[1].length <= 2 ? "h3" : h[1].length === 3 ? "h4" : "h5";
      out.push(
        <Heading key={i} className={styles.heading}>
          {inline(h[2])}
        </Heading>,
      );
      i++;
      continue;
    }
    if (quote.test(line)) {
      const inner: string[] = [];
      while (i < lines.length && quote.test(lines[i])) inner.push(lines[i++].replace(quote, ""));
      out.push(
        <blockquote key={i} className={styles.quote}>
          {blocks(inner)}
        </blockquote>,
      );
      continue;
    }
    if (tableRow.test(line) && i + 1 < lines.length && tableDivider.test(lines[i + 1])) {
      const head = cells(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && tableRow.test(lines[i])) rows.push(cells(lines[i++]));
      out.push(
        <div key={i} className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                {head.map((c, n) => (
                  <th key={n}>{inline(c)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, r) => (
                <tr key={r}>
                  {head.map((_, n) => (
                    <td key={n}>{cell(row[n] ?? "")}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (bullet.test(line) || numbered.test(line)) {
      const ordered = numbered.test(line);
      const pattern = ordered ? numbered : bullet;
      const start = ordered ? Number(/\d+/.exec(line)![0]) : 1;
      const items: string[] = [];
      while (i < lines.length) {
        if (pattern.test(lines[i])) items.push(lines[i++].replace(pattern, ""));
        else if (/^\s{2,}\S/.test(lines[i]) && !startsBlock(lines[i])) items[items.length - 1] += ` ${lines[i++].trim()}`;
        // Modelos separam itens com linha em branco ("1.", linha vazia, "2."): continua a mesma lista.
        else if (!lines[i].trim() && i + 1 < lines.length && pattern.test(lines[i + 1])) i++;
        else break;
      }
      const notes = ordered ? [] : items.map(attentionOf);
      if (notes.length && notes.every(Boolean)) {
        out.push(
          <ul key={i} className={styles.attention}>
            {(notes as Attention[]).map((note, n) => (
              <AttentionRow key={n} note={note} />
            ))}
          </ul>,
        );
        continue;
      }
      const List = ordered ? "ol" : "ul";
      out.push(
        <List key={i} className={styles.list} start={ordered && start !== 1 ? start : undefined}>
          {items.map((item, n) => (
            <li key={n}>{inline(item)}</li>
          ))}
        </List>,
      );
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && (para.length === 0 || !startsBlock(lines[i]))) {
      para.push(lines[i].trim());
      i++;
    }
    out.push(
      <p key={i} className={styles.paragraph}>
        {para.map((p, n) => (
          <Fragment key={n}>
            {n > 0 && <br />}
            {inline(p)}
          </Fragment>
        ))}
      </p>,
    );
  }
  return out;
}

function dedent(lines: string[]): string[] {
  const indent = Math.min(...lines.filter(l => l.trim()).map(l => /^\s*/.exec(l)![0].length));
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

/** Tira a barra de escape do Markdown (`C:\\` vira `C:\`, `\*` vira `*`). Barras de caminhos comuns ficam. */
const unescape = (text: string) => text.replace(/\\([\\`*_{}[\]()#+\-.!|>])/g, "$1");

/** A prévia que uma ferramenta devolve em inglês ("agenticdisk will make these changes: ..."), com comandos dentro. */
const isToolPreview = (code: string[]) => /will make these changes|nothing else is touched/i.test(code.join("\n"));

/** Uma célula de tabela: palavras de situação ("Em dia", "Atualizar", "[Corrigir]") viram selo colorido. */
function cell(text: string): ReactNode {
  const bracket = /^\[([^\]]{1,24})\]$/.exec(text);
  const word = bracket ? bracket[1] : text.replace(/^\*\*(.+)\*\*$/, "$1");
  const tone = statusTone(word);
  if (!tone && !bracket) return inline(text);
  return (
    <Badge tone={tone ?? "neutral"} size="sm" dot>
      {word}
    </Badge>
  );
}

interface Attention {
  status: string;
  tone: BadgeTone;
  title: string;
  note?: string;
}

/** Um item "[Corrigir] O controle não liga — explicação": a situação, o título e a explicação. */
function attentionOf(item: string): Attention | null {
  const match = /^(?:\*\*)?\[([^\]]{1,24})\](?:\*\*)?(?!\()\s*(.+)$/.exec(item.trim());
  if (!match) return null;
  const [, status, rest] = match;
  const split = /\s+[—–]\s+|\s+-\s+|:\s+/.exec(rest);
  const title = split ? rest.slice(0, split.index) : rest;
  const note = split ? rest.slice(split.index + split[0].length) : undefined;
  return { status, tone: statusTone(status) ?? "neutral", title: title.replace(/^\*\*(.+)\*\*$/, "$1"), note };
}

const attentionIcon: Record<BadgeTone, typeof Info> = { danger: CircleAlert, warning: TriangleAlert, success: CircleCheck, info: Info, neutral: Info };

function AttentionRow({ note }: { note: Attention }) {
  const Icon = attentionIcon[note.tone];
  return (
    <li className={styles.attentionItem} data-tone={note.tone}>
      <Icon size={16} strokeWidth={1.75} className={styles.attentionIcon} aria-hidden="true" />
      <span className={styles.attentionText}>
        <span className={styles.attentionTitle}>{inline(note.title)}</span>
        {note.note && <span className={styles.attentionNote}>{inline(note.note)}</span>}
      </span>
      <Badge tone={note.tone} size="sm" dot className={styles.attentionBadge}>
        {note.status}
      </Badge>
    </li>
  );
}

/** Um link [texto](https://...) vira um botão que abre o site no navegador; outros endereços ficam só como texto. */
function LinkButton({ label, url }: { label: string; url: string }) {
  let host = "";
  try {
    host = new URL(url).host.replace(/^www\./, "");
  } catch {
    return <>{label}</>;
  }
  return (
    <button type="button" className={styles.link} title={host} onClick={() => openLink(url)}>
      {label}
      <ExternalLink size={12} strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
}

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const pattern = /(\[[^\]\n]+\]\([^)\s]+\)|`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|\*[^*\s][^*]*\*)/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0;
    if (start > last) out.push(unescape(text.slice(last, start)));
    const token = match[0];
    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
    if (link) out.push(/^https:\/\//i.test(link[2]) ? <LinkButton key={start} label={unescape(link[1])} url={link[2]} /> : unescape(link[1]));
    else if (token.startsWith("`")) out.push(<code key={start}>{token.slice(1, -1)}</code>);
    else if (token.startsWith("**") || token.startsWith("__")) out.push(<strong key={start}>{unescape(token.slice(2, -2))}</strong>);
    else out.push(<em key={start}>{unescape(token.slice(1, -1))}</em>);
    last = start + token.length;
  }
  if (last < text.length) out.push(unescape(text.slice(last)));
  return out;
}
