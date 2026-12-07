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
});

function currentAgent(connection: Connection) {
  const id = connection.external.agent;
  return { id, model: connection.external.models?.[id] };
}

/**
 * O motor de uma execução nova, pelo modo de agora: o agente instalado, a IA local ou um modelo na nuvem. `gate`
 * já conferiu que o modo está pronto, então o modelo da nuvem existe.
 */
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

/** Começa uma execução com o modo de agora. Se o modo não estiver pronto, a execução fica barrada com o motivo. */
function start(base: Pick<Run, "actionId" | "title" | "from">, build: (connection: Connection) => Body, turn: AgentTurn) {
  const { get, dispatch } = store();
  const { connection } = get();
  const id = uid("run");
  const via = describeVia(connection);
  const check = gate(connection);
  const startedAt = Date.now();
  if (!check.ok) {
    // Sem motor pronto, a execução barrada guarda só a mensagem do limite e não tem motor.
    dispatch({
      type: "startRun",
      run: { ...base, id, startedAt, status: "blocked", engine: "none", via, costNote: t().notStarted, messages: [{ id: uid("limit"), kind: "limit", ...check.limit }] },
    });
  } else {
    const body = build(connection);
    dispatch({ type: "startRun", run: { ...base, id, startedAt, status: "running", via, costNote: "", ...body } });
    // Uma leitura velha mostrava o plano do agente esgotado: não barra (ele pode ter voltado), mas avisa.
    const warning = body.engine === "agent" ? planWarning(connection) : null;
    if (warning) dispatch({ type: "runAppend", runId: id, message: { id: uid("step"), kind: "step", label: warning, status: "done" } });
    if (body.engine === "agent") void driveAgentRun(id, turn);
    else void driveModelRun(id);
  }
  navigate({ name: "run", id });
}

/** `from`: a conversa cujo cartão de próximo passo começou esta. */
function runAction(actionId: string, from?: string) {
  const action = actionById.get(actionId);
  if (!action) return;
  start(
    { actionId, title: action.name, ...(from ? { from } : {}) },
    connection => engineFor(connection, promptMessage(buildPrompt(action)), () => actionHistory(action), promptMessage(agentPrompt(action, mcpsOf(action)))),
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

/**
 * Quem responde uma mensagem nova é a IA em que a conversa começou, não a escolhida agora: é ela que é conferida, e o
 * aviso diz qual falta. `null`: a conversa usa uma chave de API de outro provedor, e falta ver no cofre se ela ainda está lá.
 */
function engineGate(connection: Connection, run: Run): Gate | null {
  switch (run.engine) {
    case "agent": {
      if (!agentById.has(run.agent.id)) return unavailable(t().agentGone, t().agentGoneDetail);
      const name = agentName(run.agent.id);
      // A última conferência só vale para a IA escolhida agora. Outra é conferida pelo próprio programa ao rodar, e um erro aparece na conversa.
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
        // O modelo é o da conversa; o teto do mês vale do mesmo jeito.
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

/** Conversas esperando a resposta do cofre: um segundo envio no meio não vira duas mensagens. */
const checking = new Set<string>();

/**
 * Uma mensagem nova na conversa. Com a IA trabalhando, ela não se perde: com um cartão de confirmação aberto, responde
 * no lugar dele (o cartão fica como não permitido); senão espera na fila e vai quando a resposta terminar.
 */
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

/** `shown`: o que aparece na conversa como mensagem da pessoa; `null` quando o texto já está nela. */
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

/**
 * A resposta terminou com mensagens esperando: vão todas juntas, numa mensagem só (as da fila aparecem como a
 * mensagem da pessoa; as escritas no lugar de um cartão já estão na conversa). Cancelada, a fila é descartada: a
 * pessoa parou a conversa.
 */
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
  // O que o OpenDoo fez fora da IA (uma escolha aplicada no bloco) vai junto, e só desta vez.
  const told = run.note ? `${run.note}${PARAGRAPH}${text}` : text;
  dispatch({ type: "followUp", runId, message, told });
  if (run.engine === "agent") void driveAgentRun(runId, { kind: "text", text: chatPrompt(told) });
  else void driveModelRun(runId);
}


/** "Tentar de novo" num erro: a conversa continua com um pedido só para a IA, sem mensagem nova na tela. */
function retryRun(runId: string) {
  resume(runId, t().retryTold, null);
}

/** Os mesmos comandos fora do React (testes, módulos sem tela). */
export const commands = { runAction, askAgent, sendFollowUp, retryRun };

/**
 * Operações de alto nível usadas pelas telas. Leem o estado na hora do clique, então não assinam o store: quem só
 * usa os comandos não renderiza de novo a cada mudança.
 */
export function useCommands() {
  return commands;
}
