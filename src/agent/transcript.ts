import { uid } from "@/lib/uid";
import { append, update } from "./control";
import { splitThink, ThinkSplitter } from "./thinkSplitter";

/**
 * O que uma volta escreve na conversa enquanto o modelo ou o agente transmite, nos dois motores:
 *
 *   nada --texto--> balão aberto --raciocínio ou pause()--> balão fechado
 *   nada --raciocínio--> raciocínio aberto --texto, ferramenta ou pause()--> raciocínio fechado
 *
 * Cada pedaço vai direto para o store, sem timer: o Rust já agrupa os eventos a cada 60 ms (o chat em local.rs e os
 * agentes em src-tauri/src/agents/).
 */
export class TranscriptWriter {
  /** Tudo o que a volta escreveu, inclusive o que não aparece no balão (um `<think>` do começo). */
  written = "";
  private raw = "";
  private bubble: string | null = null;
  /** Algum balão de texto já apareceu nesta volta. */
  private opened = false;
  private thinking: { id: string; text: string; at: number } | null = null;
  private readonly runId: string;
  private readonly splitter: ThinkSplitter | null;
  private readonly showThought: boolean;
  private readonly trimThinking: boolean;

  /**
   * `think`: o texto pode começar com um `<think>` (a IA local), que vira raciocínio, mostrado só com `showThought`.
   * `trimThinking`: o raciocínio aparece sem espaços nas pontas (os agentes mandam quebras de linha soltas).
   */
  constructor(runId: string, { think = false, showThought = true, trimThinking = false }: { think?: boolean; showThought?: boolean; trimThinking?: boolean } = {}) {
    this.runId = runId;
    this.splitter = think ? new ThinkSplitter() : null;
    this.showThought = showThought;
    this.trimThinking = trimThinking;
  }

  /** O balão do texto está aberto. */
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

  /** Antes de um passo ou de um pedido de confirmação: o texto e o raciocínio até ali ficam fechados na tela. */
  pause() {
    this.closeThinking();
    this.closeBubble();
  }

  /** Troca o texto do balão aberto pelo que o motor devolveu no fim (a transmissão pode ter perdido um pedaço). */
  replace(final: string) {
    if (this.bubble) update(this.runId, this.bubble, { type: "agentText", text: this.answerOf(final) || this.raw });
  }

  /**
   * Fim da volta: tudo fecha, e `final` aparece sozinho quando nenhum balão apareceu (nada transmitido, ou a resposta
   * acabou dentro de um `<think>` e o que veio vira a resposta).
   */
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
