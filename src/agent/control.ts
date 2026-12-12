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
import { cancelAgentRun, noteRun } from "./bridge";
import { fixFor, friendlyError, isContextError, unrecognizedError, unrecognizedText, type FixTarget } from "./errors";
import { failureOf, type FailCause } from "./failure";
import { port } from "./port";

const t = texts({
  en: {
    stopped: "All right, I stopped here. Whenever you want, just run it again.",
    communityTitle: (names: string[]) => (names.length === 1 ? `Use ${names[0]}?` : `Use ${names.length} community tools?`),
    communityDetail: (n: number): string => n === 1 ? "It's a free program made by other people, not by the OpenDoo team. You answer once and OpenDoo remembers." : "They're free programs made by other people, not by the OpenDoo team. You answer once and OpenDoo remembers.",
    typedInstead: (text: string) => `The person didn't answer OpenDoo's confirmation card, so nothing was done, and wrote instead: ${text}`,
  },
  "pt-BR": {
    stopped: "Tudo bem, parei por aqui. Quando quiser, é só rodar de novo.",
    communityTitle: (names: string[]) => (names.length === 1 ? `Usar ${names[0]}?` : `Usar ${names.length} ferramentas da comunidade?`),
    communityDetail: (n: number): string => n === 1 ? "É um programa gratuito feito por outras pessoas, não pela equipe do OpenDoo. Você responde uma vez e o OpenDoo lembra." : "São programas gratuitos feitos por outras pessoas, não pela equipe do OpenDoo. Você responde uma vez e o OpenDoo lembra.",
    typedInstead: (text: string) => `A pessoa não respondeu ao cartão de confirmação do OpenDoo, então nada foi feito, e escreveu: ${text}`,
  },
  es: {
    stopped: "Está bien, me detuve aquí. Cuando quieras, solo vuelve a ejecutarla.",
    communityTitle: (names: string[]) => (names.length === 1 ? `¿Usar ${names[0]}?` : `¿Usar ${names.length} herramientas de la comunidad?`),
    communityDetail: (n: number): string => n === 1 ? "Es un programa gratuito hecho por otras personas, no por el equipo de OpenDoo. Respondes una vez y OpenDoo lo recuerda." : "Son programas gratuitos hechos por otras personas, no por el equipo de OpenDoo. Respondes una vez y OpenDoo lo recuerda.",
    typedInstead: (text: string) => `La persona no respondió la tarjeta de confirmación de OpenDoo, así que no se hizo nada, y escribió: ${text}`,
  },
  fr: {
    stopped: "D'accord, je me suis arrêté ici. Quand vous voulez, relancez-la.",
    communityTitle: (names: string[]) => (names.length === 1 ? `Utiliser ${names[0]} ?` : `Utiliser ${names.length} outils de la communauté ?`),
    communityDetail: (n: number): string => n === 1 ? "C'est un programme gratuit créé par d'autres personnes, pas par l'équipe d'OpenDoo. Vous répondez une fois et OpenDoo s'en souvient." : "Ce sont des programmes gratuits créés par d'autres personnes, pas par l'équipe d'OpenDoo. Vous répondez une fois et OpenDoo s'en souvient.",
    typedInstead: (text: string) => `La personne n'a pas répondu à la carte de confirmation d'OpenDoo, donc rien n'a été fait, et elle a écrit à la place : ${text}`,
  },
  "zh-CN": {
    stopped: "好的，我先停在这里。想继续时，再运行一次就行。",
    communityTitle: (names: string[]) => (names.length === 1 ? `要使用 ${names[0]} 吗？` : `要使用 ${names.length} 个社区工具吗？`),
    communityDetail: (n: number): string => n === 1 ? "这是由其他人制作的免费程序，不是 OpenDoo 团队做的。你只需回答一次，OpenDoo 会记住。" : "这些是由其他人制作的免费程序，不是 OpenDoo 团队做的。你只需回答一次，OpenDoo 会记住。",
    typedInstead: (text: string) => `这个人没有回应 OpenDoo 的确认卡片，所以什么都没做，而是写了：${text}`,
  },
  ja: {
    stopped: "わかりました。ここで止めました。必要なときに、もう一度実行してください。",
    communityTitle: (names: string[]) => (names.length === 1 ? `${names[0]} を使いますか？` : `コミュニティのツール ${names.length} 個を使いますか？`),
    communityDetail: (n: number): string => n === 1 ? "OpenDooのチームではなく、ほかの人が作った無料のプログラムです。答えるのは一度だけで、OpenDooが覚えておきます。" : "OpenDooのチームではなく、ほかの人が作った無料のプログラムです。答えるのは一度だけで、OpenDooが覚えておきます。",
    typedInstead: (text: string) => `その人は OpenDoo の確認カードに答えなかったため、何も行われていません。代わりにこう書きました：${text}`,
  },
});

/** A senha em si nunca chega aqui: só a contagem da conferência. */
export interface InputAnswer {
  shown: string;
  outcome?: { tone: Tone; text: string };
  count?: number;
  error?: string;
}

type Wait = { kind: "approval"; resolve: (approved: boolean) => void } | { kind: "input"; resolve: (answer: InputAnswer | null) => void };

/** Começar de novo aborta o anterior: um loop cancelado nunca volta à vida. */
export interface Control {
  runId: string;
  aborted: boolean;
  wait: Wait | null;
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

function abort(control: Control) {
  control.aborted = true;
  const wait = control.wait;
  control.wait = null;
  if (wait?.kind === "approval") wait.resolve(false);
  else wait?.resolve(null);
}

export const alive = (control: Control) => !control.aborted;

const owns = (control: Control) => controls.get(control.runId) === control;

export const runOf = (id: string) => store().get().runs.find(r => r.id === id);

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

export function trackStats(previous: RunStats | undefined, model: string): { stats: RunStats; snapshot: () => RunStats } {
  const stats: RunStats = previous
    ? { ...previous }
    : { model, turns: 0, promptTokens: 0, completionTokens: 0, reasoningTokens: 0, modelMs: 0, generationMs: 0, elapsedMs: 0 };
  const before = stats.elapsedMs;
  const started = performance.now();
  return { stats, snapshot: () => ({ ...stats, elapsedMs: before + Math.round(performance.now() - started) }) };
}

export interface TurnUsage {
  ms: number;
  promptTokens?: number | null;
  completionTokens?: number | null;
  reasoningTokens?: number | null;
  /** Tempo gerando tokens, sem o processamento do prompt. */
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

function fixTarget(run: Run | undefined): FixTarget {
  if (run?.engine === "local") return { engine: "local" };
  if (run?.engine === "cloud") return { engine: "cloud", provider: run.provider };
  return { engine: "agent" };
}

export function errorEntry(runId: string, title: string, error: unknown, cause: FailCause | null = null): RunMessage {
  const failure = failureOf(error);
  const kind = (cause ?? failure.cause)?.kind ?? (isContextError(error) ? "contextTooLong" : undefined);
  const raw = kind === undefined || kind === "unknown" ? unrecognizedError(error) : null;
  const fix = raw ? ({ kind: "retry" } as const) : fixFor(kind, fixTarget(runOf(runId)));
  return {
    id: uid("error"),
    kind: "error",
    title,
    detail: raw ? unrecognizedText() : friendlyError(cause ? { kind: "failed", message: failure.message, cause } : error),
    ...(kind ? { cause: kind } : {}),
    ...(raw ? { raw } : {}),
    ...(failure.reference ? { reference: failure.reference } : {}),
    ...(fix ? { fix } : {}),
  };
}

/** Um loop substituído não grava mais; um cancelado ainda grava até onde chegou. */
export function save(control: Control, patch: RunPatch) {
  if (owns(control)) store().dispatch({ type: "runPatch", runId: control.runId, patch });
}

function end(control: Control, event: "finish" | "fail") {
  if (owns(control)) controls.delete(control.runId);
  const typed = takeTyped(control);
  if (typed && alive(control)) enqueue(control.runId, { text: typed, shown: true });
  if (!alive(control)) return;
  store().dispatch({ type: "runEvent", runId: control.runId, event });
  noteRun(event === "fail" ? failKind(control.runId) : null);
}

/** O tipo da última falha mostrada na conversa; sem um, "unknown". */
function failKind(runId: string) {
  const error = runOf(runId)?.messages.findLast(m => m.kind === "error");
  return (error?.kind === "error" && error.cause) || "unknown";
}

export const append = (runId: string, message: RunMessage) => store().dispatch({ type: "runAppend", runId, message });
export const update = (runId: string, messageId: string, event: MessageEvent) => store().dispatch({ type: "runMessage", runId, messageId, event });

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

/** O cartão fica como não permitido: texto nunca vale como sim (decisão 12, SECURITY.md). */
export function answerWithText(runId: string, text: string): boolean {
  const control = controls.get(runId);
  if (!control || control.wait?.kind !== "approval") return false;
  control.typed = control.typed ? `${control.typed}

${text}` : text;
  answerApproval(runId, false);
  append(runId, { id: uid("user"), kind: "user", text });
  return true;
}

export function takeTyped(control: Control): string | null {
  const text = control.typed;
  control.typed = null;
  return text ? t().typedInstead(text) : null;
}

export const trust = (runId: string, added: RunTrust) => store().dispatch({ type: "trustRun", runId, trust: added });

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

export function askCommunityConsent(control: Control, unknown: Mcp[]): Promise<boolean> {
  return askApproval(control, t().communityTitle(unknown.map(m => m.name)), t().communityDetail(unknown.length), {
    items: unknown.map(mcp => ({ label: mcp.name, meta: firstSentence(mcp.description) })),
    tech: unknown.map(installLine).join("\n"),
  });
}

const MAX_INPUT_TEXT = 4_000;

export async function askText(control: Control, field: InputField): Promise<string | null> {
  const answer = await askInput(control, field);
  if (!alive(control)) return null;
  const text = answer?.shown.trim().slice(0, MAX_INPUT_TEXT);
  if (text) return text;
  append(control.runId, { id: uid("agent"), kind: "agent", text: t().stopped });
  return null;
}
