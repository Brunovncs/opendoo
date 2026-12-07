import { Fragment, memo, useMemo, type ReactNode } from "react";
import { CircleAlert, CircleCheck, SquareArrowOutUpRight, Info, TriangleAlert } from "@keyline-icons/react";
import { openLink } from "@/agent/bridge";
import { Badge, type BadgeTone } from "@/components/arc/badge/badge";
import { splitBlocks, type MarkdownBlock } from "./markdownBlocks";
import { statusTone } from "./statusTone";
import { TechDetails } from "./TechDetails";
import styles from "./Markdown.module.css";

/**
 * Markdown das respostas do modelo: parágrafos, títulos, listas, citações, tabelas, blocos de código, separadores,
 * **negrito**, *itálico*, `código` e [links](https://...). Monta elementos React, nunca HTML, então o texto do modelo
 * não injeta nada na página. Alguns formatos ganham desenho próprio: palavras de situação nas tabelas viram selos, uma
 * lista de itens "[Situação] Título — explicação" vira a lista de atenção, e a prévia em inglês de uma ferramenta fica
 * guardada em "Detalhes técnicos".
 *
 * Cada bloco tem como chave a linha onde começa e só desenha de novo quando as linhas dele mudam: durante o streaming
 * só o último bloco muda, e um "Detalhes técnicos" aberto mais acima continua aberto.
 */
export function Markdown({ text }: { text: string }) {
  return (
    <div className={styles.root}>
      <Blocks text={text} />
    </div>
  );
}

function Blocks({ text }: { text: string }) {
  const blocks = useMemo(() => splitBlocks(text), [text]);
  return blocks.map(block => <Block key={block.start} block={block} />);
}

const Block = memo(
  function Block({ block }: { block: MarkdownBlock }) {
    switch (block.kind) {
      case "preview":
        return (
          <TechDetails>
            <pre className={styles.pre}>
              <code>{block.code}</code>
            </pre>
          </TechDetails>
        );
      case "code":
        return (
          <pre className={styles.pre}>
            <code>{block.code}</code>
          </pre>
        );
      case "rule":
        return <hr className={styles.rule} />;
      case "heading": {
        // A página já tem o h1 (o título da conversa) e os seus h2: o título da resposta começa no h3, para quem navega por títulos.
        const Heading = block.level <= 2 ? "h3" : block.level === 3 ? "h4" : "h5";
        return <Heading className={styles.heading}>{inline(block.text)}</Heading>;
      }
      case "quote":
        return (
          <blockquote className={styles.quote}>
            <Blocks text={block.inner} />
          </blockquote>
        );
      case "table":
        return (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  {block.head.map((c, n) => (
                    <th key={n}>{inline(c)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, r) => (
                  <tr key={r}>
                    {block.head.map((_, n) => (
                      <td key={n}>{cell(row[n] ?? "")}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      case "list": {
        const notes = block.ordered ? [] : block.items.map(attentionOf);
        if (notes.length && notes.every(Boolean)) {
          return (
            <ul className={styles.attention}>
              {(notes as Attention[]).map((note, n) => (
                <AttentionRow key={n} note={note} />
              ))}
            </ul>
          );
        }
        const List = block.ordered ? "ol" : "ul";
        return (
          <List className={styles.list} start={block.ordered && block.first !== 1 ? block.first : undefined}>
            {block.items.map((item, n) => (
              <li key={n}>{inline(item)}</li>
            ))}
          </List>
        );
      }
      case "paragraph":
        return (
          <p className={styles.paragraph}>
            {block.lines.map((p, n) => (
              <Fragment key={n}>
                {n > 0 && <br />}
                {inline(p)}
              </Fragment>
            ))}
          </p>
        );
    }
  },
  // O resto do bloco sai das linhas: mesmas linhas, mesmo desenho.
  (prev, next) => prev.block.kind === next.block.kind && prev.block.source === next.block.source,
);

/** Tira a barra de escape do Markdown (`C:\\` vira `C:\`, `\*` vira `*`). Barras de caminhos comuns ficam. */
const unescape = (text: string) => text.replace(/\\([\\`*_{}[\]()#+\-.!|>])/g, "$1");

/** Uma célula de tabela: palavras de situação ("Em dia", "Atualizar", "[Corrigir]") viram selo colorido. */
function cell(text: string): ReactNode {
  const bracket = /^\[([^\]]{1,24})\]$/.exec(text);
  const word = bracket?.[1] ?? text.replace(/^\*\*(.+)\*\*$/, "$1");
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
  const [, status = "", rest = ""] = match;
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
      <SquareArrowOutUpRight size={12} strokeWidth={1.75} aria-hidden="true" />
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
    const [, label = "", url = ""] = link ?? [];
    if (link) out.push(/^https:\/\//i.test(url) ? <LinkButton key={start} label={unescape(label)} url={url} /> : unescape(label));
    else if (token.startsWith("`")) out.push(<code key={start}>{token.slice(1, -1)}</code>);
    else if (token.startsWith("**") || token.startsWith("__")) out.push(<strong key={start}>{unescape(token.slice(2, -2))}</strong>);
    else out.push(<em key={start}>{unescape(token.slice(1, -1))}</em>);
    last = start + token.length;
  }
  if (last < text.length) out.push(unescape(text.slice(last)));
  return out;
}
