import { uid } from "@/lib/uid";
import { append, update } from "./control";
import { splitThink, ThinkSplitter } from "./thinkSplitter";

/** Sem timer: o Rust já agrupa os eventos a cada 60 ms. */
export class TranscriptWriter {
  written = "";
  private raw = "";
  private bubble: string | null = null;
  private opened = false;
  private thinking: { id: string; text: string; at: number } | null = null;
  private readonly runId: string;
  private readonly splitter: ThinkSplitter | null;
  private readonly showThought: boolean;
  private readonly trimThinking: boolean;

  constructor(runId: string, { think = false, showThought = true, trimThinking = false }: { think?: boolean; showThought?: boolean; trimThinking?: boolean } = {}) {
    this.runId = runId;
    this.splitter = think ? new ThinkSplitter() : null;
    this.showThought = showThought;
    this.trimThinking = trimThinking;
  }

  get answering(): boolean {
    return this.bubble !== null;
  }

  text(chunk: string) {
    if (!chunk) return;
    this.written += chunk;
    let answer = chunk;
    if (this.splitter) {
      const piece = this.splitter.feed(chunk);
      if (piece.thought && this.showThought) this.thought(piece.thought);
      answer = piece.answer;
      if (!answer) return;
    }
    this.closeThinking();
    this.raw += answer;
    if (this.bubble) {
      update(this.runId, this.bubble, { type: "agentText", text: this.raw });
      return;
    }
    this.bubble = uid("agent");
    this.opened = true;
    append(this.runId, { id: this.bubble, kind: "agent", text: this.raw, streaming: true });
  }

  thought(chunk: string) {
    if (!chunk.trim() && !this.thinking) return;
    if (!this.thinking) {
      this.closeBubble();
      this.thinking = { id: uid("thinking"), text: "", at: performance.now() };
      append(this.runId, { id: this.thinking.id, kind: "thinking", text: "", status: "running" });
    }
    this.thinking.text += chunk;
    update(this.runId, this.thinking.id, { type: "thinkingText", text: this.thinkingText() });
  }

  closeThinking() {
    if (!this.thinking) return;
    update(this.runId, this.thinking.id, { type: "thinkingDone", text: this.thinkingText(), ms: Math.round(performance.now() - this.thinking.at) });
    this.thinking = null;
  }

  closeBubble() {
    this.raw = "";
    if (!this.bubble) return;
    update(this.runId, this.bubble, { type: "agentDone" });
    this.bubble = null;
  }

  pause() {
    this.closeThinking();
    this.closeBubble();
  }

  /** A transmissão pode ter perdido um pedaço: vale o texto final do motor. */
  replace(final: string) {
    if (this.bubble) update(this.runId, this.bubble, { type: "agentText", text: this.answerOf(final) || this.raw });
  }

  finish(final = "") {
    this.pause();
    const shown = this.answerOf(final);
    if ((this.opened && this.written.trim()) || !shown.trim()) return;
    this.written = final;
    append(this.runId, { id: uid("agent"), kind: "agent", text: shown });
  }

  private answerOf(final: string) {
    return this.splitter ? splitThink(final).content : final;
  }

  private thinkingText() {
    return this.thinking ? (this.trimThinking ? this.thinking.text.trim() : this.thinking.text) : "";
  }
}
