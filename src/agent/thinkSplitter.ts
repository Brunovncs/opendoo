/** As duas formas que os runtimes locais usam para o raciocínio dentro do texto. */
const TAGS: readonly (readonly [open: string, close: string])[] = [
  ["<think>", "</think>"],
  ["<thinking>", "</thinking>"],
];

export interface ThinkPiece {
  thought: string;
  answer: string;
}

const NOTHING: ThinkPiece = { thought: "", answer: "" };

/** Quantos caracteres do fim de `text` podem ser o começo de `tag` (uma tag partida entre dois pedaços). */
function partialTail(text: string, tag: string): number {
  for (let n = Math.min(tag.length - 1, text.length); n > 0; n--) if (text.endsWith(tag.slice(0, n))) return n;
  return 0;
}

/**
 * Separa um `<think>` (ou `<thinking>`) do começo da resposta enquanto ela chega aos pedaços:
 *
 *   começo --tag de abertura--> pensando --tag de fechamento--> depois (espaços somem) --texto--> resposta
 *   começo --qualquer outro texto--> resposta
 *
 * Uma tag partida entre dois pedaços ("<thi" + "nk>") fica segura até dar para saber o que é. Só o começo conta: um
 * `<think>` no meio da resposta é texto. Se a resposta acabar dentro do pensamento (`end`), o que veio vira a resposta
 * e `cut` diz que ela foi cortada.
 */
export class ThinkSplitter {
  private state: "lead" | "inside" | "after" | "answer" = "lead";
  private held = "";
  private close = "";
  private thought = "";

  feed(chunk: string): ThinkPiece {
    if (!chunk) return NOTHING;
    if (this.state === "answer") return { thought: "", answer: chunk };
    this.held += chunk;
    if (this.state === "lead") {
      const lead = this.held.trimStart();
      if (!lead) return NOTHING;
      const tag = TAGS.find(([open]) => lead.startsWith(open));
      if (!tag) {
        if (TAGS.some(([open]) => open.startsWith(lead))) return NOTHING;
        return { thought: "", answer: this.release() };
      }
      this.held = lead.slice(tag[0].length);
      this.close = tag[1];
      this.state = "inside";
    }
    let thought = "";
    if (this.state === "inside") {
      const end = this.held.indexOf(this.close);
      if (end < 0) {
        const keep = partialTail(this.held, this.close);
        thought = this.held.slice(0, this.held.length - keep);
        this.held = this.held.slice(this.held.length - keep);
        this.thought += thought;
        return { thought, answer: "" };
      }
      thought = this.held.slice(0, end);
      this.thought += thought;
      this.held = this.held.slice(end + this.close.length);
      this.state = "after";
    }
    const answer = this.held.trimStart();
    this.held = "";
    if (answer) this.state = "answer";
    return { thought, answer };
  }

  /** A resposta acabou. Dentro do pensamento, o que veio vira a resposta e a resposta conta como cortada. */
  end(): { answer: string; cut: boolean } {
    const cut = this.state === "inside";
    const answer = cut ? (this.thought + this.held).trim() : this.state === "lead" ? this.held : "";
    this.thought = cut ? "" : this.thought;
    this.held = "";
    this.state = "answer";
    return { answer, cut };
  }

  private release(): string {
    const text = this.held;
    this.held = "";
    this.state = "answer";
    return text;
  }
}

/** O texto inteiro de uma vez: o pensamento do começo, a resposta e se ela acabou dentro do pensamento. */
export function splitThink(text: string): { reasoning: string; content: string; cut: boolean } {
  const splitter = new ThinkSplitter();
  const piece = splitter.feed(text);
  const end = splitter.end();
  if (end.cut) return { reasoning: "", content: end.answer, cut: true };
  return { reasoning: piece.thought.trim(), content: piece.answer + end.answer, cut: false };
}
