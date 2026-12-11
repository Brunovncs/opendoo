import { driveAgentRun, type AgentTurn } from "@/agent/agentRunner";
import { cloudKeyInfo } from "@/agent/bridge";
import { answerWithText } from "@/agent/control";
import { actionHistory, chatHistory, driveModelRun } from "@/agent/modelRunner";
import { agentPrompt, buildPrompt, chatPrompt } from "@/agent/prompts";
import { agentById, agentName } from "@/data/agents";
import { actionById, mcpsOf } from "@/data/catalog";
import { byokProviders, type ByokProvider } from "@/data/connections";
import { texts } from "@/i18n";
import { navigate } from "@/lib/router";
import { uid } from "@/lib/uid";
import { isReady } from "./connection";
import { describeVia, gate, planWarning, type Gate } from "./metering";
import { enqueue, queuedRuns, takeQueue } from "./queue";
import { canResume, isActive } from "./runMachine";
import { onStoreChange, store } from "./storeRef";
import type { ChatMessage, Connection, Run, RunEngine, RunMessage } from "./types";

type Body = Pick<Run, "messages"> & Exclude<RunEngine, { engine: "none" }>;

const t = texts({
  en: {
    notStarted: "Didn't start",
    retryTold: "Try again from where you stopped.",
    seeOptions: "See the options",
    agentGone: "This AI left OpenDoo",
    agentGoneDetail: "The conversation started with an AI that OpenDoo no longer offers. Start a new conversation to continue.",
    agentOff: (name: string) => `${name} isn't connected`,
    agentOffDetail: (name: string) => `This conversation started with ${name}. Connect it again to continue, or start a new conversation with your current AI.`,
    localOff: "Local AI isn't ready",
    localOffDetail: "This conversation started with local AI, which has no model chosen. Choose a model to continue.",
    openrouterOff: "OpenRouter was disconnected",
    openrouterOffDetail: "This conversation started with your OpenRouter account. Connect it again to continue, or start a new conversation with your current AI.",
    keyGone: (label: string) => `The ${label} API key is no longer in OpenDoo`,
    keyGoneDetail: (label: string) => `This conversation started with your ${label} API key, which was removed. Add the key again to continue, or start a new conversation with your current AI.`,
  },
  "pt-BR": {
    notStarted: "Não começou",
    retryTold: "Tente de novo de onde parou.",
    seeOptions: "Ver as opções",
    agentGone: "Esta IA saiu do OpenDoo",
    agentGoneDetail: "A conversa começou com uma IA que o OpenDoo não oferece mais. Comece uma conversa nova para continuar.",
    agentOff: (name: string) => `O ${name} não está conectado`,
    agentOffDetail: (name: string) => `Esta conversa começou com o ${name}. Conecte ele de novo para continuar, ou comece uma conversa nova com a IA de agora.`,
    localOff: "A IA local não está pronta",
    localOffDetail: "Esta conversa começou com a IA local, que está sem modelo escolhido. Escolha um modelo para continuar.",
    openrouterOff: "O OpenRouter foi desconectado",
    openrouterOffDetail: "Esta conversa começou com a sua conta do OpenRouter. Conecte ela de novo para continuar, ou comece uma conversa nova com a IA de agora.",
    keyGone: (label: string) => `A chave de API ${label} não está mais no OpenDoo`,
    keyGoneDetail: (label: string) => `Esta conversa começou com a sua chave de API ${label}, que foi removida. Coloque a chave de novo para continuar, ou comece uma conversa nova com a IA de agora.`,
  },
  es: {
    notStarted: "No empezó",
    retryTold: "Intenta de nuevo desde donde te quedaste.",
    seeOptions: "Ver las opciones",
    agentGone: "Esta IA ya no está en OpenDoo",
    agentGoneDetail: "La conversación empezó con una IA que OpenDoo ya no ofrece. Empieza una conversación nueva para continuar.",
    agentOff: (name: string) => `${name} no está conectado`,
    agentOffDetail: (name: string) => `Esta conversación empezó con ${name}. Conéctalo de nuevo para continuar, o empieza una conversación nueva con la IA actual.`,
    localOff: "La IA local no está lista",
    localOffDetail: "Esta conversación empezó con la IA local, que no tiene un modelo elegido. Elige un modelo para continuar.",
    openrouterOff: "OpenRouter se desconectó",
    openrouterOffDetail: "Esta conversación empezó con tu cuenta de OpenRouter. Conéctala de nuevo para continuar, o empieza una conversación nueva con la IA actual.",
    keyGone: (label: string) => `La clave de API de ${label} ya no está en OpenDoo`,
    keyGoneDetail: (label: string) => `Esta conversación empezó con tu clave de API de ${label}, que se eliminó. Pon la clave de nuevo para continuar, o empieza una conversación nueva con la IA actual.`,
  },
  fr: {
    notStarted: "N'a pas démarré",
    retryTold: "Réessaie à partir de là où tu t'es arrêté.",
    seeOptions: "Voir les options",
    agentGone: "Cette IA n'est plus dans OpenDoo",
    agentGoneDetail: "La conversation a commencé avec une IA qu'OpenDoo ne propose plus. Commencez une nouvelle conversation pour continuer.",
    agentOff: (name: string) => `${name} n'est pas connecté`,
    agentOffDetail: (name: string) => `Cette conversation a commencé avec ${name}. Reconnectez-le pour continuer, ou commencez une nouvelle conversation avec votre IA actuelle.`,
    localOff: "L'IA locale n'est pas prête",
    localOffDetail: "Cette conversation a commencé avec l'IA locale, qui n'a pas de modèle choisi. Choisissez un modèle pour continuer.",
    openrouterOff: "OpenRouter a été déconnecté",
    openrouterOffDetail: "Cette conversation a commencé avec votre compte OpenRouter. Reconnectez-le pour continuer, ou commencez une nouvelle conversation avec votre IA actuelle.",
    keyGone: (label: string) => `La clé d'API ${label} n'est plus dans OpenDoo`,
    keyGoneDetail: (label: string) => `Cette conversation a commencé avec votre clé d'API ${label}, qui a été supprimée. Ajoutez de nouveau la clé pour continuer, ou commencez une nouvelle conversation avec votre IA actuelle.`,
  },
  "zh-CN": {
    notStarted: "没有开始",
    retryTold: "从上次停下的地方重试。",
    seeOptions: "查看选项",
    agentGone: "这个 AI 已不在 OpenDoo 中",
    agentGoneDetail: "这个对话开始时用的 AI，OpenDoo 已不再提供。请开始新对话以继续。",
    agentOff: (name: string) => `${name} 未连接`,
    agentOffDetail: (name: string) => `这个对话是用 ${name} 开始的。重新连接它以继续，或者用你现在的 AI 开始新对话。`,
    localOff: "本地 AI 还没准备好",
    localOffDetail: "这个对话是用本地 AI 开始的，但现在没有选择模型。选择一个模型以继续。",
    openrouterOff: "OpenRouter 已断开连接",
    openrouterOffDetail: "这个对话是用你的 OpenRouter 账号开始的。重新连接以继续，或者用你现在的 AI 开始新对话。",
    keyGone: (label: string) => `${label} API 密钥已不在 OpenDoo 中`,
    keyGoneDetail: (label: string) => `这个对话是用你的 ${label} API 密钥开始的，但它已被移除。重新添加密钥以继续，或者用你现在的 AI 开始新对话。`,
  },
  ja: {
    notStarted: "開始されませんでした",
    retryTold: "止まったところからもう一度試してください。",
    seeOptions: "オプションを見る",
    agentGone: "このAIはOpenDooから外れました",
    agentGoneDetail: "この会話は、OpenDooで提供されなくなったAIで始まりました。続けるには新しい会話を始めてください。",
    agentOff: (name: string) => `${name}が接続されていません`,
    agentOffDetail: (name: string) => `この会話は${name}で始まりました。続けるにはもう一度接続するか、今のAIで新しい会話を始めてください。`,
    localOff: "ローカルAIの準備ができていません",
    localOffDetail: "この会話はローカルAIで始まりましたが、モデルが選ばれていません。続けるにはモデルを選んでください。",
    openrouterOff: "OpenRouterの接続が解除されました",
    openrouterOffDetail: "この会話はあなたのOpenRouterアカウントで始まりました。続けるにはもう一度接続するか、今のAIで新しい会話を始めてください。",
    keyGone: (label: string) => `${label}のAPIキーがOpenDooにありません`,
    keyGoneDetail: (label: string) => `この会話はあなたの${label}のAPIキーで始まりましたが、そのキーは削除されました。続けるにはキーをもう一度追加するか、今のAIで新しい会話を始めてください。`,
  },
});

function currentAgent(connection: Connection) {
  const id = connection.external.agent;
  return { id, model: connection.external.models?.[id] };
}

/** `gate` já conferiu que o modo está pronto, então o modelo da nuvem existe. */
function engineFor(connection: Connection, first: RunMessage, history: () => ChatMessage[], agentFirst: RunMessage): Body {
  switch (connection.mode) {
    case "openrouter":
      return { engine: "cloud", provider: "openrouter", model: connection.openrouter.model!.id, messages: [first], history: history() };
    case "byok":
      return { engine: "cloud", provider: connection.byok!.provider, model: connection.byok!.model!.id, messages: [first], history: history() };
    case "local":
      return { engine: "local", messages: [first], history: history() };
    default:
      return { engine: "agent", messages: [agentFirst], agent: currentAgent(connection) };
  }
}

function start(base: Pick<Run, "actionId" | "title" | "from">, build: (connection: Connection) => Body, turn: AgentTurn) {
  const { get, dispatch } = store();
  const { connection } = get();
  const id = uid("run");
  const via = describeVia(connection);
  const check = gate(connection);
  const startedAt = Date.now();
  if (!check.ok) {
    dispatch({
      type: "startRun",
      run: { ...base, id, startedAt, status: "blocked", engine: "none", via, costNote: t().notStarted, messages: [{ id: uid("limit"), kind: "limit", ...check.limit }] },
    });
  } else {
    const body = build(connection);
    dispatch({ type: "startRun", run: { ...base, id, startedAt, status: "running", via, costNote: "", ...body } });
    // Leitura velha do plano esgotado: não barra (ele pode ter voltado), mas avisa.
    const warning = body.engine === "agent" ? planWarning(connection) : null;
    if (warning) dispatch({ type: "runAppend", runId: id, message: { id: uid("step"), kind: "step", label: warning, status: "done" } });
    if (body.engine === "agent") void driveAgentRun(id, turn);
    else void driveModelRun(id);
  }
  navigate({ name: "run", id });
}

function runAction(actionId: string, from?: string) {
  const action = actionById.get(actionId);
  if (!action) return;
  start(
    { actionId, title: action.name, ...(from ? { from } : {}) },
    connection => engineFor(connection, promptMessage(buildPrompt(action, { setup: false })), () => actionHistory(action), promptMessage(agentPrompt(action, mcpsOf(action)))),
    { kind: "action" },
  );
}

const promptMessage = (text: string): RunMessage => ({ id: uid("prompt"), kind: "prompt", text });

function askAgent(text: string) {
  const title = text.length > 60 ? `${text.slice(0, 57)}...` : text;
  const user: RunMessage = { id: uid("user"), kind: "user", text };
  start({ actionId: null, title }, connection => engineFor(connection, user, () => chatHistory(text), user), { kind: "text", text: chatPrompt(text) });
}

const unavailable = (title: string, detail: string): Gate => ({ ok: false, limit: { title, detail, cta: "connect", ctaLabel: t().seeOptions } });

/** Confere a IA em que a conversa começou. `null`: falta ver no cofre se a chave ainda está lá. */
function engineGate(connection: Connection, run: Run): Gate | null {
  switch (run.engine) {
    case "agent": {
      if (!agentById.has(run.agent.id)) return unavailable(t().agentGone, t().agentGoneDetail);
      const name = agentName(run.agent.id);
      // A última conferência só vale para a IA escolhida agora; outra o próprio programa confere.
      if (connection.external.agent === run.agent.id && !connection.external.connected) {
        return unavailable(t().agentOff(name), t().agentOffDetail(name));
      }
      return { ok: true };
    }
    case "local":
      return isReady(connection, "local") ? { ok: true } : unavailable(t().localOff, t().localOffDetail);
    case "cloud":
      if (run.provider === "openrouter") {
        if (!connection.openrouter.connected) return unavailable(t().openrouterOff, t().openrouterOffDetail);
        return gate({ ...connection, mode: "openrouter", openrouter: { ...connection.openrouter, model: { id: run.model, name: run.model } } });
      }
      return connection.byok?.provider === run.provider ? { ok: true } : null;
    case "none":
      return null;
  }
}

async function keyGate(provider: ByokProvider): Promise<Gate> {
  try {
    if ((await cloudKeyInfo(provider)).saved) return { ok: true };
  } catch {
    /* sem resposta do cofre: trata como chave ausente */
  }
  const label = byokProviders.find(p => p.value === provider)?.label ?? provider;
  return unavailable(t().keyGone(label), t().keyGoneDetail(label));
}

/** Um segundo envio enquanto o cofre responde não vira duas mensagens. */
const checking = new Set<string>();

/** Com a IA trabalhando, a mensagem não se perde: responde no lugar do cartão ou espera na fila. */
function sendFollowUp(runId: string, text: string) {
  const run = store().get().runs.find(r => r.id === runId);
  if (!run) return;
  if (isActive(run.status)) {
    if (run.wait?.kind === "input") return;
    if (run.status === "waiting" && answerWithText(runId, text)) return;
    enqueue(runId, { text, shown: false });
    return;
  }
  resume(runId, text, text);
}

function resume(runId: string, text: string, shown: string | null) {
  const { runs, connection } = store().get();
  const run = runs.find(r => r.id === runId);
  if (!run || !canResume(run.status) || checking.has(runId)) return;
  const check = engineGate(connection, run);
  if (check) {
    continueRun(runId, text, shown, check);
    return;
  }
  if (run.engine !== "cloud" || run.provider === "openrouter") return;
  checking.add(runId);
  void keyGate(run.provider)
    .then(result => continueRun(runId, text, shown, result))
    .finally(() => checking.delete(runId));
}

/** Cancelada, a fila é descartada: a pessoa parou a conversa. */
function flushQueues() {
  for (const runId of queuedRuns()) {
    const run = store().get().runs.find(r => r.id === runId);
    if (run && (isActive(run.status) || checking.has(runId))) continue;
    const queued = takeQueue(runId);
    if (run?.status !== "done" && run?.status !== "failed") continue;
    const hidden = queued.filter(q => !q.shown).map(q => q.text);
    resume(runId, queued.map(q => q.text).join(PARAGRAPH), hidden.length ? hidden.join(PARAGRAPH) : null);
  }
}

const PARAGRAPH = "\n\n";

onStoreChange(flushQueues);

function continueRun(runId: string, text: string, shown: string | null, check: Gate) {
  const { get, dispatch } = store();
  const run = get().runs.find(r => r.id === runId);
  if (!run || !canResume(run.status)) return;
  const message = shown === null ? null : { id: uid("user"), kind: "user" as const, text: shown };
  if (!check.ok) {
    if (message) dispatch({ type: "runAppend", runId, message });
    dispatch({ type: "runAppend", runId, message: { id: uid("limit"), kind: "limit", ...check.limit } });
    return;
  }
  const told = run.note ? `${run.note}${PARAGRAPH}${text}` : text;
  dispatch({ type: "followUp", runId, message, told });
  if (run.engine === "agent") void driveAgentRun(runId, { kind: "text", text: chatPrompt(told) });
  else void driveModelRun(runId);
}


function retryRun(runId: string) {
  resume(runId, t().retryTold, null);
}

export const commands = { runAction, askAgent, sendFollowUp, retryRun };

export function useCommands() {
  return commands;
}
