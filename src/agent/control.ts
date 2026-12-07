import type { InputField, Mcp, Tone } from "@/data/types";
import { texts } from "@/i18n";
import { firstSentence, installLine } from "@/lib/catalogFormat";
import { uid } from "@/lib/uid";
import type { MessageEvent } from "@/state/messageMachine";
import type { RunPatch } from "@/state/reducer";
import { isActive } from "@/state/runMachine";
import { enqueue } from "@/state/queue";
import { onStoreChange, store } from "@/state/storeRef";
import type { ApprovalMessage, ApprovalScope, Run, RunMessage, RunStats, RunTrust } from "@/state/types";
import { cancelAgentRun } from "./bridge";
import { fixFor, friendlyError, isContextError, type FixTarget } from "./errors";
import { failureOf, type FailCause } from "./failure";
import { port } from "./port";

const t = texts({
  en: {
    stopped: "All right, I stopped here. Whenever you want, just run it again.",
    communityTitle: (names: string[]) => (names.length === 1 ? `Use ${names[0]}, a tool made by the community?` : `Use ${names.length} tools made by the community?`),
    typedInstead: (text: string) => `The person didn't answer OpenDoo's confirmation card, so nothing was done, and wrote instead: ${text}`,
  },
  "pt-BR": {
    stopped: "Tudo bem, parei por aqui. Quando quiser, é só rodar de novo.",
    communityTitle: (names: string[]) => (names.length === 1 ? `Usar ${names[0]}, uma ferramenta feita pela comunidade?` : `Usar ${names.length} ferramentas feitas pela comunidade?`),
    typedInstead: (text: string) => `A pessoa não respondeu ao cartão de confirmação do OpenDoo, então nada foi feito, e escreveu: ${text}`,
  },
  es: {
    stopped: "Está bien, me detuve aquí. Cuando quieras, solo vuelve a ejecutarla.",
    communityTitle: (names: string[]) => (names.length === 1 ? `¿Usar ${names[0]}, una herramienta hecha por la comunidad?` : `¿Usar ${names.length} herramientas hechas por la comunidad?`),
    typedInstead: (text: string) => `La persona no respondió la tarjeta de confirmación de OpenDoo, así que no se hizo nada, y escribió: ${text}`,
  },
});

/**
 * O que os motores ao vivo (o modelo em modelRunner.ts, o agente instalado em agentRunner.ts e o bloco de escolha em
 * choice.ts) dividem: o controle de cada loop, os pedidos à pessoa e o jeito de gravar e encerrar a execução.
 */

/** O que a caixa de pedido devolve. A senha em si nunca chega aqui: só a contagem da conferência. */
export interface InputAnswer {
  shown: string;
  outcome?: { tone: Tone; text: string };
  count?: number;
  error?: string;
}

/** A promessa que o loop espera enquanto a pessoa responde. É o lado do runner de `Run.wait`, que fica no store. */
type Wait = { kind: "approval"; resolve: (approved: boolean) => void } | { kind: "input"; resolve: (answer: InputAnswer | null) => void };

/**
 * Cada vez que o loop começa (ou recomeça numa mensagem de acompanhamento) ganha um controle novo, que só tem dois
 * estados: vivo ou abortado, sem volta. Começar de novo aborta o anterior, então um loop cancelado nunca "volta à
 * vida" quando a pessoa manda outra mensagem. O controle fica no mapa até o seu loop terminar de desmontar.
 */
export interface Control {
  runId: string;
  aborted: boolean;
  wait: Wait | null;
  /** O que a pessoa escreveu no lugar de responder um cartão, até o loop usar (`takeTyped`). */
  typed: string | null;
}

const controls = new Map<string, Control>();

function begin(runId: string): Control {
  const previous = controls.get(runId);
  if (previous) abort(previous);
  const control: Control = { runId, aborted: false, wait: null, typed: null };
  controls.set(runId, control);
  return control;
}

/** Uma espera aberta termina como "não": a confirmação não foi dada, o pedido não foi preenchido. */
function abort(control: Control) {
  control.aborted = true;
  const wait = control.wait;
  control.wait = null;
  if (wait?.kind === "approval") wait.resolve(false);
  else wait?.resolve(null);
}

export const alive = (control: Control) => !control.aborted;

/** O loop ainda é o dono da execução (não foi substituído por outro). */
const owns = (control: Control) => controls.get(control.runId) === control;

export const runOf = (id: string) => store().get().runs.find(r => r.id === id);

/**
 * O store manda: quando a execução deixa de estar ativa por qualquer caminho (cancelada, histórico limpo,
 * app recomeçado do zero), o loop dela é abortado na mesma hora e o pedido em andamento é cortado.
 */
onStoreChange(state => {
  for (const control of controls.values()) {
    if (control.aborted) continue;
    const run = state.runs.find(r => r.id === control.runId);
    if (run && isActive(run.status)) continue;
    abort(control);
    port().cancelChat(control.runId).catch(() => undefined);
    cancelAgentRun(control.runId).catch(() => undefined);
  }
});

// ---------- Gravar e encerrar ----------

/** As estatísticas do loop, somadas às de antes numa mensagem de acompanhamento. `snapshot` inclui o tempo até agora. */
export function trackStats(previous: RunStats | undefined, model: string): { stats: RunStats; snapshot: () => RunStats } {
  const stats: RunStats = previous
    ? { ...previous }
    : { model, turns: 0, promptTokens: 0, completionTokens: 0, reasoningTokens: 0, modelMs: 0, generationMs: 0, elapsedMs: 0 };
  const before = stats.elapsedMs;
  const started = performance.now();
  return { stats, snapshot: () => ({ ...stats, elapsedMs: before + Math.round(performance.now() - started) }) };
}

/** O que uma volta do modelo ou do agente informou, somado às estatísticas da execução. */
export interface TurnUsage {
  ms: number;
  promptTokens?: number | null;
  completionTokens?: number | null;
  reasoningTokens?: number | null;
  /** Tempo gerando tokens, sem o processamento do prompt. Sem ele, não entra na conta. */
  generationMs?: number;
  firstTokenMs?: number | null;
  costUsd?: number | null;
}

export function addTurnStats(stats: RunStats, turn: TurnUsage) {
  stats.turns += 1;
  stats.promptTokens += turn.promptTokens ?? 0;
  stats.completionTokens += turn.completionTokens ?? 0;
  stats.reasoningTokens += turn.reasoningTokens ?? 0;
  stats.modelMs += turn.ms;
  if (turn.generationMs !== undefined) stats.generationMs += turn.generationMs;
  stats.firstTokenMs ??= turn.firstTokenMs ?? undefined;
  if (turn.costUsd) stats.costUsd = (stats.costUsd ?? 0) + turn.costUsd;
}

export type LoopEnd = "finish" | "fail";

/**
 * O esqueleto de todo loop: um controle novo, o corpo, um erro inesperado virando mensagem na conversa e o evento
 * final. `settle` grava o que o loop guarda, com ou sem erro, antes de encerrar. `onError`: o evento quando o corpo
 * falha (o bloco de escolha encerra como "finish", porque a falha já está no passo dela). `quiet`: um erro que já
 * apareceu na conversa e não vira outra mensagem.
 */
export async function runLoop(
  runId: string,
  failTitle: string,
  body: (control: Control) => Promise<LoopEnd>,
  { settle, onError = "fail", quiet }: { settle?: () => void; onError?: LoopEnd; quiet?: (error: unknown) => boolean } = {},
): Promise<void> {
  const control = begin(runId);
  let event: LoopEnd;
  try {
    event = await body(control);
  } catch (error) {
    if (alive(control) && !quiet?.(error)) append(runId, errorEntry(runId, failTitle, error));
    event = onError;
  }
  settle?.();
  end(control, event);
}

/** Onde a execução roda, para a ação certa depois de um erro. */
function fixTarget(run: Run | undefined): FixTarget {
  if (run?.engine === "local") return { engine: "local" };
  if (run?.engine === "cloud") return { engine: "cloud", provider: run.provider };
  return { engine: "agent" };
}

/**
 * Um erro como mensagem da conversa: o texto para leigo, a causa e a referência que o Rust mandou (vão para os
 * detalhes técnicos) e a ação que resolve. `cause` vale quando a causa veio fora do erro (no resultado de um agente).
 */
export function errorEntry(runId: string, title: string, error: unknown, cause: FailCause | null = null): RunMessage {
  const failure = failureOf(error);
  const kind = (cause ?? failure.cause)?.kind ?? (isContextError(error) ? "contextTooLong" : undefined);
  const fix = fixFor(kind, fixTarget(runOf(runId)));
  return {
    id: uid("error"),
    kind: "error",
    title,
    detail: friendlyError(cause ? { kind: "failed", message: failure.message, cause } : error),
    ...(kind ? { cause: kind } : {}),
    ...(failure.reference ? { reference: failure.reference } : {}),
    ...(fix ? { fix } : {}),
  };
}

/** Um loop substituído por outro não grava mais nada; um cancelado ainda grava até onde chegou. */
export function save(control: Control, patch: RunPatch) {
  if (owns(control)) store().dispatch({ type: "runPatch", runId: control.runId, patch });
}

/**
 * O loop terminou: solta o controle e aplica o evento final. Abortado no meio, quem abortou já decidiu o estado. O que
 * a pessoa escreveu no lugar de um cartão e o loop não usou segue como a próxima mensagem (commands.ts envia a fila).
 */
function end(control: Control, event: "finish" | "fail") {
  if (owns(control)) controls.delete(control.runId);
  const typed = takeTyped(control);
  if (typed && alive(control)) enqueue(control.runId, { text: typed, shown: true });
  if (alive(control)) store().dispatch({ type: "runEvent", runId: control.runId, event });
}

// ---------- Mensagens ----------

export const append = (runId: string, message: RunMessage) => store().dispatch({ type: "runAppend", runId, message });
export const update = (runId: string, messageId: string, event: MessageEvent) => store().dispatch({ type: "runMessage", runId, messageId, event });

// ---------- Pedidos à pessoa ----------

/** Tira a espera aberta do loop, se for do tipo respondido. Sem loop nenhum, a execução ficou órfã e é encerrada. */
function takeWait<K extends Wait["kind"]>(runId: string, kind: K): Extract<Wait, { kind: K }> | null {
  const control = controls.get(runId);
  if (!control) {
    store().dispatch({ type: "runEvent", runId, event: "interrupt" });
    return null;
  }
  const wait = control.wait;
  if (wait?.kind !== kind) return null;
  control.wait = null;
  return wait as Extract<Wait, { kind: K }>;
}

/**
 * A resposta a um cartão. `remember` guarda a liberação na execução (as mensagens seguintes herdam), mas só a que o
 * próprio cartão ofereceu: "all" se ele tinha "Permitir tudo", "same" com a chave dos pedidos iguais dele.
 */
export function answerApproval(runId: string, approved: boolean, remember?: "all" | "same") {
  const pending = pendingApproval(runId);
  const wait = takeWait(runId, "approval");
  if (!wait) return;
  if (approved && remember === "all" && pending?.allowAll) trust(runId, { all: true });
  if (approved && remember === "same" && pending?.same) trust(runId, { same: [pending.same.key] });
  store().dispatch({ type: "resolveApproval", runId, approved });
  wait.resolve(approved);
}

function pendingApproval(runId: string): ApprovalMessage | undefined {
  const run = runOf(runId);
  if (run?.wait?.kind !== "approval") return undefined;
  const id = run.wait.messageId;
  return run.messages.find((m): m is ApprovalMessage => m.kind === "approval" && m.id === id);
}

/**
 * A pessoa escreveu na caixa da conversa enquanto um cartão esperava. O cartão fica como não permitido (texto nunca
 * vale como sim: decisão 12 e SECURITY.md) e a mensagem aparece na conversa. O loop recebe o texto com `takeTyped`;
 * se não usar, ele segue como a próxima mensagem quando a resposta terminar. Devolve se havia um cartão para isso.
 */
export function answerWithText(runId: string, text: string): boolean {
  const control = controls.get(runId);
  if (!control || control.wait?.kind !== "approval") return false;
  control.typed = control.typed ? `${control.typed}

${text}` : text;
  answerApproval(runId, false);
  append(runId, { id: uid("user"), kind: "user", text });
  return true;
}

/** O texto que a pessoa escreveu no lugar do cartão, já como frase para a IA. Some depois de lido. */
export function takeTyped(control: Control): string | null {
  const text = control.typed;
  control.typed = null;
  return text ? t().typedInstead(text) : null;
}

export const trust = (runId: string, added: RunTrust) => store().dispatch({ type: "trustRun", runId, trust: added });

/** O que a pessoa já liberou nesta conversa. */
export const trustOf = (runId: string): RunTrust => runOf(runId)?.trust ?? {};

export function answerInput(runId: string, answer: InputAnswer | null) {
  const wait = takeWait(runId, "input");
  if (!wait) return;
  store().dispatch({ type: "resolveInput", runId, cancelled: !answer, shown: answer?.shown, outcome: answer?.outcome });
  wait.resolve(answer);
}

export interface ApprovalExtra {
  items?: { label: string; meta?: string }[];
  allowAll?: boolean;
  same?: ApprovalScope;
  readOnly?: boolean;
  tech?: string;
}

/**
 * Abre um cartão de confirmação. Passa sem cartão só o que a pessoa já liberou para pedidos como este: "Permitir
 * tudo" vale para os cartões que ofereciam a opção, e os pedidos iguais, só para a mesma chave.
 */
export function askApproval(control: Control, title: string, detail: string, extra: ApprovalExtra = {}): Promise<boolean> {
  if (!alive(control)) return Promise.resolve(false);
  const trusted = trustOf(control.runId);
  if ((extra.allowAll && trusted.all) || (extra.same && trusted.same?.includes(extra.same.key))) return Promise.resolve(true);
  return new Promise(resolve => {
    control.wait = { kind: "approval", resolve };
    store().dispatch({ type: "ask", runId: control.runId, message: { id: uid("approval"), kind: "approval", title, detail, status: "pending", ...extra } });
  });
}

export function askInput(control: Control, field: InputField): Promise<InputAnswer | null> {
  if (!alive(control)) return Promise.resolve(null);
  return new Promise(resolve => {
    control.wait = { kind: "input", resolve };
    store().dispatch({ type: "ask", runId: control.runId, message: { id: uid("input"), kind: "input", field, status: "pending" } });
  });
}

/**
 * Um MCP da comunidade não foi revisado pelo OpenDoo: antes de rodá-lo, a mesma pergunta nos dois motores. Uma
 * pergunta só para todos: cada um diz para que serve, e o comando de instalação fica nos detalhes técnicos.
 */
export function askCommunityConsent(control: Control, unknown: Mcp[]): Promise<boolean> {
  return askApproval(control, t().communityTitle(unknown.map(m => m.name)), "", {
    items: unknown.map(mcp => ({ label: mcp.name, meta: firstSentence(mcp.description) })),
    tech: unknown.map(installLine).join("\n"),
  });
}

/** Maior texto da caixa de pedido que entra no prompt. */
const MAX_INPUT_TEXT = 4_000;

/** Pede um texto (um link, uma mensagem suspeita). Sem resposta, avisa na conversa e devolve `null`: a ação para ali. */
export async function askText(control: Control, field: InputField): Promise<string | null> {
  const answer = await askInput(control, field);
  if (!alive(control)) return null;
  const text = answer?.shown.trim().slice(0, MAX_INPUT_TEXT);
  if (text) return text;
  append(control.runId, { id: uid("agent"), kind: "agent", text: t().stopped });
  return null;
}
