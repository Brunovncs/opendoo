const TAGS: readonly (readonly [open: string, close: string])[] = [
  ["<think>", "</think>"],
  ["<thinking>", "</thinking>"],
];

export interface ThinkPiece {
  thought: string;
  answer: string;
}

const NOTHING: ThinkPiece = { thought: "", answer: "" };

function partialTail(text: string, tag: string): number {
  for (let n = Math.min(tag.length - 1, text.length); n > 0; n--) if (text.endsWith(tag.slice(0, n))) return n;
  return 0;
}

/** Só o `<think>` do começo conta; uma tag partida entre pedaços ("<thi" + "nk>") fica segura. */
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

export function splitThink(text: string): { reasoning: string; content: string; cut: boolean } {
  const splitter = new ThinkSplitter();
  const piece = splitter.feed(text);
  const end = splitter.end();
  if (end.cut) return { reasoning: "", content: end.answer, cut: true };
  return { reasoning: piece.thought.trim(), content: piece.answer + end.answer, cut: false };
}
