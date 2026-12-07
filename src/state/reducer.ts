import { agentById, type AgentId } from "@/data/agents";
import { actionById, mcpById } from "@/data/catalog";
import { byokProviders, modeById, type ExecMode } from "@/data/connections";
import { localRuntimes } from "@/data/local";
import type { ChoiceBody, Tone, Visual } from "@/data/types";
import { isReady, patchLocal } from "./connection";
import { closeOpenMessages, patchMessage, type MessageEvent } from "./messageMachine";
import { isActive, nextStatus, sealHistory, type RunEvent } from "./runMachine";
import { migrate, runKey, savedRunIds, STORAGE_KEY } from "./storage";
import type { AgentConnection, AgentRunState, AppState, ApprovalMessage, ByokEstimate, ChatMessage, Connection, CustomCategory, InputMessage, LocalConfig, OpenRouterConfig, Run, RunMessage, RunStats, RunTrust, RunWait, Settings } from "./types";

export { STORAGE_KEY } from "./storage";

const byokIds = new Set<string>(byokProviders.map(p => p.value));

const initialLocal: LocalConfig = {
  runtime: "lmstudio",
  baseUrl: "http://127.0.0.1:1234",
  model: null,
  modelName: null,
  reasoning: false,
  showReasoning: true,
  temperature: 0.6,
  contextLength: 16384,
  maxTurns: 10,
  toolCheck: null,
};

const initialExternal: AgentConnection = { agent: "codex", connected: false, account: null, plan: null };

/** O mês corrente ("2026-12"), para zerar o gasto do teto do OpenRouter na virada. */
export const currentMonth = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

const initialOpenRouter: OpenRouterConfig = { connected: false, last4: null, model: null, monthlyCap: null, spent: { month: currentMonth(), usd: 0 } };

/** Quem abre o app pela primeira vez já tem na biblioteca ações que rodam sem instalar nada (sem Node.js), e as três primeiras nos favoritos. */
const starter = ["analisar-pc", "liberar-espaco", "diagnosticar-internet", "conferir-link", "senha-vazada", "contas-casa"];

export const initialState: AppState = {
  installed: Object.fromEntries(starter.map(id => [id, { enabled: true }])),
  favorites: starter.slice(0, 3),
  customCategories: [],
  installedMcps: [],
  runs: [],
  onboarded: false,
  settings: { name: "", theme: "dark", accent: "neutral", checkUpdates: true, keySound: false, notify: true, sidebarCollapsed: false },
  connection: {
    mode: null,
    openrouter: initialOpenRouter,
    byok: null,
    external: initialExternal,
    local: initialLocal,
  },
};

export type StoreAction =
  | { type: "install"; ids: string[] }
  | { type: "uninstall"; id: string }
  | { type: "setEnabled"; id: string; enabled: boolean }
  | { type: "toggleFavorite"; id: string }
  | { type: "reorderFavorites"; ids: string[] }
  | { type: "addCategory"; category: CustomCategory }
  | { type: "removeCategory"; id: string }
  | { type: "toggleInCategory"; categoryId: string; actionId: string }
  | { type: "startRun"; run: Run }
  /** Abre um pedido à pessoa numa execução ao vivo: a mensagem entra e a execução passa a esperar, de uma vez. */
  | { type: "ask"; runId: string; message: ApprovalMessage | InputMessage }
  | { type: "resolveApproval"; runId: string; approved: boolean }
  | { type: "resolveInput"; runId: string; cancelled?: boolean; shown?: string; outcome?: { tone: Tone; text: string } }
  /** Soma ao que a pessoa já liberou na conversa. Nada é tirado: só um "não" no próximo cartão. */
  | { type: "trustRun"; runId: string; trust: RunTrust }
  | { type: "cancelRun"; runId: string }
  | { type: "runAppend"; runId: string; message: RunMessage }
  | { type: "runMessage"; runId: string; messageId: string; event: MessageEvent }
  /** `ask` e `answer` não entram aqui: precisam da mensagem e da resposta, e têm ações próprias. */
  | { type: "runEvent"; runId: string; event: Exclude<RunEvent, "ask" | "answer"> }
  /** O que um motor grava durante a execução. `history` vale nos motores `local` e `cloud`, e `agent` no `agent`. */
  | { type: "runPatch"; runId: string; patch: RunPatch }
  /**
   * Uma mensagem de acompanhamento, de uma vez: a mensagem entra, a execução retoma, a nota do que o OpenDoo fez fora
   * da IA sai e, nos motores com histórico, `told` (a mensagem com a nota) entra no histórico.
   */
  /** `message: null`: o texto já aparece na conversa (escrito no lugar de um cartão) e só vai para a IA. */
  | { type: "followUp"; runId: string; message: RunMessage | null; told: string }
  | { type: "mcpInstalled"; id: string }
  | { type: "updateLocal"; local: Partial<LocalConfig> }
  | { type: "removeMcp"; id: string }
  | { type: "clearHistory" }
  | { type: "updateSettings"; settings: Partial<Settings> }
  /** Muda os dados de um jeito de rodar, sem trocar o modo ativo. */
  | { type: "updateConnection"; connection: ConnectionPatch }
  /** Passa a usar um jeito de rodar, se ele estiver pronto depois de aplicar `connection`. */
  | { type: "activateMode"; mode: ExecMode; connection?: ConnectionPatch }
  /** Esquece a conta ou a chave de um jeito de rodar. Se ele era o ativo, fica sem modo. */
  | { type: "disconnectMode"; mode: "openrouter" | "byok" }
  /** O custo que o OpenRouter informou numa resposta, somado ao gasto do mês. */
  | { type: "addSpend"; usd: number }
  /** O gasto estimado de uma resposta com a chave de API própria (preço público do OpenRouter, lido em `basis`). */
  | { type: "addEstimate"; usd: number; basis: number }
  /** O modelo de um agente (escolhido pela pessoa ou sugerido pelo OpenDoo ao conectar). */
  | { type: "setAgentModel"; agent: AgentId; model: string }
  /** Sai da tela de configuração sem conectar nada ("Agora não"). */
  | { type: "finishSetup" }
  | { type: "reset" };

export type ConnectionPatch = Partial<Omit<Connection, "mode" | "local">>;

/** `note: null` apaga a nota depois que ela foi junto com uma mensagem. */
export type RunPatch = { stats?: RunStats; history?: ChatMessage[]; agent?: AgentRunState; note?: string | null };

function updateRun(state: AppState, runId: string, change: (run: Run) => Run): AppState {
  return { ...state, runs: state.runs.map(run => (run.id === runId ? change(run) : run)) };
}

/** Aplica um evento do ciclo de vida. Fora da tabela de `runMachine.ts`, nada muda. */
function applyEvent(run: Run, event: Exclude<RunEvent, "ask" | "answer">): Run {
  const status = nextStatus(run.status, event);
  if (!status) return run;
  switch (event) {
    case "cancel":
    case "interrupt":
      return sealed({ ...run, status, wait: undefined, messages: closeOpenMessages(run.messages, "stopped") });
    case "fail":
      return sealed({ ...run, status, wait: undefined, messages: closeOpenMessages(run.messages, "error") });
    case "finish":
      return { ...run, status, wait: undefined, messages: closeOpenMessages(run.messages, "done") };
    case "resume":
      return { ...run, status };
  }
}

const sealed = (run: Run): Run => (run.engine === "local" || run.engine === "cloud" ? { ...run, history: sealHistory(run.history) } : run);

function patchRun(run: Run, { stats, history, agent, note }: RunPatch): Run {
  let next = stats ? { ...run, stats } : run;
  if (note !== undefined) {
    const { note: _old, ...rest } = next;
    next = (note ? { ...rest, note } : rest) as Run;
  }
  if (history && (next.engine === "local" || next.engine === "cloud")) return { ...next, history };
  if (agent && next.engine === "agent") return { ...next, agent };
  return next;
}

function followUp(run: Run, message: RunMessage | null, told: string): Run {
  const status = nextStatus(run.status, "resume");
  if (!status) return run;
  const { note: _note, ...rest } = run;
  const next = { ...rest, status, messages: message ? [...run.messages, message] : run.messages } as Run;
  return next.engine === "local" || next.engine === "cloud" ? { ...next, history: [...next.history, { role: "user", content: told }] } : next;
}

/** A mensagem do pedido e a espera entram juntas: não existe pedido aberto sem execução esperando, nem o contrário. */
function ask(run: Run, message: ApprovalMessage | InputMessage, wait: RunWait): Run {
  const status = nextStatus(run.status, "ask");
  if (!status) return run;
  return { ...run, status, wait, messages: [...run.messages, message] };
}

/** Fecha o pedido aberto; quem segue é o runner, que estava esperando a resposta. */
function answered(run: Run, wait: RunWait, event: MessageEvent): Run {
  const status = nextStatus(run.status, "answer");
  if (!status) return run;
  return { ...run, status, wait: undefined, messages: patchMessage(run.messages, wait.messageId, event) };
}

/** Os itens aprovados de uma conversa longa não crescem sem fim: ficam os mais recentes. */
const MAX_TRUSTED_ITEMS = 500;

const union = (a: string[] = [], b: string[] = []) => [...new Set([...a, ...b])];

function mergeTrust(current: RunTrust = {}, added: RunTrust): RunTrust {
  return {
    all: current.all || added.all || undefined,
    same: added.same ? union(current.same, added.same) : current.same,
    approved: added.approved ? union(current.approved, added.approved).slice(-MAX_TRUSTED_ITEMS) : current.approved,
  };
}

function activate(state: AppState, mode: ExecMode, patch: ConnectionPatch = {}): AppState {
  const connection = { ...state.connection, ...patch };
  if (!isReady(connection, mode)) return { ...state, connection };
  // A primeira ativação também encerra as boas-vindas. Fica separado de `mode` para desconectar não voltar ao começo.
  return { ...state, onboarded: true, connection: { ...connection, mode } };
}

function disconnect(c: Connection, mode: "openrouter" | "byok"): Connection {
  const next = { ...c, mode: c.mode === mode ? null : c.mode };
  switch (mode) {
    case "openrouter":
      return { ...next, openrouter: { ...c.openrouter, connected: false, last4: null } };
    case "byok":
      return { ...next, byok: null };
  }
}

function addSpend(c: Connection, usd: number): Connection {
  const month = currentMonth();
  const spent = c.openrouter.spent.month === month ? c.openrouter.spent.usd : 0;
  return { ...c, openrouter: { ...c.openrouter, spent: { month, usd: spent + usd } } };
}

export function reducer(state: AppState, action: StoreAction): AppState {
  switch (action.type) {
    case "install": {
      const installed = { ...state.installed };
      for (const id of action.ids) installed[id] = installed[id] ?? { enabled: true };
      return { ...state, installed };
    }
    case "uninstall": {
      const { [action.id]: _removed, ...installed } = state.installed;
      return {
        ...state,
        installed,
        favorites: state.favorites.filter(id => id !== action.id),
        customCategories: state.customCategories.map(c => ({ ...c, actionIds: c.actionIds.filter(id => id !== action.id) })),
      };
    }
    case "setEnabled":
      return state.installed[action.id] ? { ...state, installed: { ...state.installed, [action.id]: { enabled: action.enabled } } } : state;
    case "toggleFavorite":
      return {
        ...state,
        favorites: state.favorites.includes(action.id) ? state.favorites.filter(id => id !== action.id) : [...state.favorites, action.id],
      };
    case "reorderFavorites":
      return { ...state, favorites: action.ids };
    case "addCategory":
      return { ...state, customCategories: [...state.customCategories, action.category] };
    case "removeCategory":
      return { ...state, customCategories: state.customCategories.filter(c => c.id !== action.id) };
    case "toggleInCategory":
      return {
        ...state,
        customCategories: state.customCategories.map(c =>
          c.id !== action.categoryId
            ? c
            : { ...c, actionIds: c.actionIds.includes(action.actionId) ? c.actionIds.filter(id => id !== action.actionId) : [...c.actionIds, action.actionId] },
        ),
      };
    case "startRun":
      return { ...state, runs: [action.run, ...state.runs].slice(0, 50) };
    case "ask":
      return updateRun(state, action.runId, run => ask(run, action.message, { kind: action.message.kind, messageId: action.message.id }));
    // Cada resposta só vale para o tipo de pedido que está aberto: responder um texto não destrava uma confirmação.
    case "resolveApproval":
      return updateRun(state, action.runId, run => {
        const wait = run.wait;
        if (wait?.kind !== "approval") return run;
        return answered(run, wait, { type: "approvalAnswered", approved: action.approved });
      });
    case "resolveInput":
      return updateRun(state, action.runId, run => {
        const wait = run.wait;
        if (wait?.kind !== "input") return run;
        if (action.cancelled) return answered(run, wait, { type: "inputCancelled" });
        return answered(run, wait, { type: "inputAnswered", shown: action.shown, outcome: action.outcome });
      });
    case "trustRun":
      return updateRun(state, action.runId, run => ({ ...run, trust: mergeTrust(run.trust, action.trust) }));
    case "cancelRun":
      return updateRun(state, action.runId, run => applyEvent(run, "cancel"));
    case "runEvent":
      return updateRun(state, action.runId, run => applyEvent(run, action.event));
    case "runAppend":
      return updateRun(state, action.runId, run => ({ ...run, messages: [...run.messages, action.message] }));
    case "runMessage":
      return updateRun(state, action.runId, run => ({ ...run, messages: patchMessage(run.messages, action.messageId, action.event) }));
    case "runPatch":
      return updateRun(state, action.runId, run => patchRun(run, action.patch));
    case "followUp":
      return updateRun(state, action.runId, run => followUp(run, action.message, action.told));
    case "mcpInstalled":
      return state.installedMcps.includes(action.id) ? state : { ...state, installedMcps: [...state.installedMcps, action.id] };
    case "updateLocal":
      return { ...state, connection: { ...state.connection, local: patchLocal(state.connection.local, action.local) } };
    case "removeMcp":
      return { ...state, installedMcps: state.installedMcps.filter(id => id !== action.id) };
    case "clearHistory":
      return { ...state, runs: state.runs.filter(r => isActive(r.status)) };
    case "updateSettings":
      return { ...state, settings: { ...state.settings, ...action.settings } };
    case "updateConnection":
      return { ...state, connection: { ...state.connection, ...action.connection } };
    case "activateMode":
      return activate(state, action.mode, action.connection);
    case "disconnectMode":
      return { ...state, connection: disconnect(state.connection, action.mode) };
    case "addSpend":
      return action.usd > 0 ? { ...state, connection: addSpend(state.connection, action.usd) } : state;
    case "addEstimate": {
      const byok = state.connection.byok;
      if (!byok || !(action.usd > 0)) return state;
      const month = currentMonth();
      const before = byok.estimate?.month === month ? byok.estimate.usd : 0;
      return { ...state, connection: { ...state.connection, byok: { ...byok, estimate: { month, usd: before + action.usd, basis: action.basis } } } };
    }
    case "finishSetup":
      return { ...state, onboarded: true };
    case "setAgentModel": {
      const external = state.connection.external;
      return { ...state, connection: { ...state.connection, external: { ...external, models: { ...external.models, [action.agent]: action.model } } } };
    }
    case "reset":
      return { ...initialState, settings: { ...initialState.settings, theme: state.settings.theme } };
  }
}

/**
 * O que a leitura do salvo encontrou. `damaged` existe quando algo salvo não pôde ser aproveitado (JSON quebrado, um
 * campo com o formato errado): quem grava guarda `raw` numa cópia antes de escrever por cima. `raw` nulo quer dizer
 * que nem a leitura funcionou, e então nada deve ser gravado por cima.
 */
export interface Loaded {
  state: AppState;
  damaged: { raw: string | null; fields: string[] } | null;
  /** O salvo veio de um OpenDoo mais novo (o número do formato dele): o app abre com o que leu e não grava por cima. */
  newer?: number;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isString = (value: unknown): value is string => typeof value === "string";

/** Falha de formato num campo salvo: o campo volta ao padrão, e os outros continuam valendo. */
class Damaged extends Error {}

function expectArray(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new Damaged();
  return value;
}

function expectRecord(value: unknown): Record<string, unknown> {
  if (!isRecord(value)) throw new Damaged();
  return value;
}

const themes = new Set<unknown>(["light", "dark"]);
const accents = new Set<unknown>(["neutral", "violet", "blue", "green", "coral"]);
const runStatuses = new Set<unknown>(["running", "waiting", "done", "cancelled", "interrupted", "blocked", "failed"]);

/**
 * Lê o salvo campo a campo: um campo corrompido volta ao padrão sem levar junto os favoritos, as coleções e o
 * histórico. Itens ruins dentro de uma lista (uma conversa, uma categoria) saem sozinhos.
 */
export function load(): Loaded {
  let raw: string | null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return { state: initialState, damaged: { raw: null, fields: ["armazenamento"] } };
  }
  if (!raw) return { state: initialState, damaged: null };

  let saved: Record<string, unknown>;
  try {
    saved = expectRecord(JSON.parse(raw));
  } catch {
    return { state: initialState, damaged: { raw, fields: ["tudo"] } };
  }
  const upgraded = migrate(saved);
  saved = upgraded.saved;
  const newer = upgraded.newer;

  const fields: string[] = [];
  // O formato de agora: a ordem das conversas aqui, cada uma na sua chave (storage.ts).
  const brokenRuns: Record<string, string> = {};
  /** O texto de cada conversa lida da sua chave: uma que não passar na leitura vai assim para a cópia de segurança. */
  const fromKeys: Record<string, string> = {};
  if (saved.runs === undefined && Array.isArray(saved.runIds)) saved = { ...saved, runs: readRuns(saved.runIds, brokenRuns, fromKeys) };
  // Conversas gravadas na sua chave que o índice não lista: uma versão anterior (que não conhece as chaves) gravou por
  // cima. Voltam, senão a próxima gravação as apagaria.
  if (Array.isArray(saved.runs)) {
    const listed = new Set(saved.runs.flatMap(r => (isRecord(r) && isString(r.id) ? [r.id] : [])));
    const orphans = readRuns(savedRunIds(localStorage).filter(id => !listed.has(id)), brokenRuns, fromKeys);
    if (orphans.length) saved = { ...saved, runs: [...saved.runs, ...orphans].sort((a, b) => startedAt(b) - startedAt(a)).slice(0, 50) };
  }
  if (Object.keys(brokenRuns).length) fields.push("runs");

  const field = <T,>(name: keyof AppState, fallback: T, read: (value: unknown) => T): T => {
    if (saved[name] === undefined) return fallback;
    try {
      return read(saved[name]);
    } catch {
      fields.push(name);
      return fallback;
    }
  };
  /** Um item ruim dentro de um campo: sai, e o campo fica marcado para a cópia de segurança. */
  const keep = <T,>(name: keyof AppState, items: unknown[], read: (value: unknown) => T | null, valid: (value: unknown) => boolean): T[] =>
    items.flatMap(item => {
      if (!valid(item)) {
        if (!fields.includes(name)) fields.push(name);
        return [];
      }
      try {
        const value = read(item);
        return value === null ? [] : [value];
      } catch {
        if (!fields.includes(name)) fields.push(name);
        return [];
      }
    });

  const installed = field("installed", initialState.installed, value =>
    Object.fromEntries(
      Object.entries(expectRecord(value)).flatMap(([id, entry]) => {
        if (!actionById.has(id)) return [];
        if (!isRecord(entry) || typeof entry.enabled !== "boolean") {
          if (!fields.includes("installed")) fields.push("installed");
          return [];
        }
        return [[id, { enabled: entry.enabled }]];
      }),
    ),
  );
  const connection = field("connection", initialState.connection, value => migrateConnection(expectRecord(value) as SavedConnection));
  const savedSettings = field<Record<string, unknown>>("settings", {}, expectRecord);
  const settings: Settings = {
    name: isString(savedSettings.name) ? savedSettings.name : initialState.settings.name,
    theme: themes.has(savedSettings.theme) ? (savedSettings.theme as Settings["theme"]) : initialState.settings.theme,
    accent: accents.has(savedSettings.accent) ? (savedSettings.accent as Settings["accent"]) : initialState.settings.accent,
    checkUpdates: typeof savedSettings.checkUpdates === "boolean" ? savedSettings.checkUpdates : initialState.settings.checkUpdates,
    keySound: typeof savedSettings.keySound === "boolean" ? savedSettings.keySound : initialState.settings.keySound,
    notify: typeof savedSettings.notify === "boolean" ? savedSettings.notify : initialState.settings.notify,
    sidebarCollapsed: typeof savedSettings.sidebarCollapsed === "boolean" ? savedSettings.sidebarCollapsed : initialState.settings.sidebarCollapsed,
  };

  const handled = new Set<string>(["installed", "favorites", "customCategories", "installedMcps", "settings", "onboarded", "connection", "runs", "schema"]);
  // Campos que este código não conhece um a um (novos no estado) vêm do salvo se tiverem o mesmo tipo do padrão.
  const others = Object.fromEntries(
    Object.entries(initialState).flatMap(([key, fallback]) => (!handled.has(key) && key in saved && typeof saved[key] === typeof fallback && Array.isArray(saved[key]) === Array.isArray(fallback) ? [[key, saved[key]]] : [])),
  );

  const state: AppState = {
    ...initialState,
    ...others,
    installed,
    favorites: field("favorites", initialState.favorites, value => expectArray(value).filter(isString).filter(id => id in installed)),
    // A categoria de exemplo das versões de demonstração sai; as criadas pela pessoa ficam.
    customCategories: field("customCategories", [], value =>
      keep(
        "customCategories",
        expectArray(value),
        item => {
          const c = item as CustomCategory;
          return c.id === "cat-familia" && c.name === "PC da minha mãe" ? null : { id: c.id, name: c.name, actionIds: c.actionIds.filter(id => isString(id) && actionById.has(id)) };
        },
        item => isRecord(item) && isString(item.id) && isString(item.name) && Array.isArray(item.actionIds),
      ),
    ),
    installedMcps: field("installedMcps", [], value => expectArray(value).filter(isString).filter(id => mcpById.has(id))),
    settings,
    onboarded: field("onboarded", Boolean(connection.mode), value => (typeof value === "boolean" ? value : Boolean(connection.mode))),
    connection,
    // O app fechou no meio: as execuções vivas viram "interrompidas" e tudo o que estava aberto é fechado.
    runs: field("runs", [], value =>
      keep(
        "runs",
        expectArray(value),
        item => {
          const migrated = migrateRun(item as SavedRun);
          return migrated ? applyEvent(migrated, "interrupt") : null;
        },
        item => isRecord(item) && isString(item.id) && isString(item.title) && typeof item.startedAt === "number" && runStatuses.has(item.status) && Array.isArray(item.messages),
      ),
    ),
  };
  // Uma conversa que é JSON mas não passou na leitura sairia do armazenamento na próxima gravação: vai junto.
  if (fields.includes("runs")) {
    const kept = new Set(state.runs.map(r => r.id));
    const offered = Array.isArray(saved.runs) ? saved.runs.flatMap(r => (isRecord(r) && isString(r.id) ? [r.id] : [])) : [];
    for (const id of offered) if (!kept.has(id) && fromKeys[id] !== undefined) brokenRuns[id] = fromKeys[id];
  }
  // A cópia de segurança leva também as conversas que não deu para ler, como estavam.
  const backup = Object.keys(brokenRuns).length ? JSON.stringify({ principal: raw, conversas: brokenRuns }) : raw;
  return { state, damaged: fields.length ? { raw: backup, fields } : null, ...(newer ? { newer } : {}) };
}

const startedAt = (run: unknown) => (isRecord(run) && typeof run.startedAt === "number" ? run.startedAt : 0);

/** As conversas do índice. Uma que não é JSON fica em `broken`; uma que sumiu (gravação interrompida) fica de fora. */
function readRuns(ids: unknown[], broken: Record<string, string>, texts: Record<string, string>): unknown[] {
  return ids.filter(isString).flatMap(id => {
    const text = localStorage.getItem(runKey(id));
    if (text === null) return [];
    try {
      const run: unknown = JSON.parse(text);
      texts[id] = text;
      return [run];
    } catch {
      broken[id] = text;
      return [];
    }
  });
}

type SavedRun = Omit<Run, "engine"> & { engine?: string; queue?: unknown; history?: ChatMessage[]; agent?: AgentRunState; pending?: unknown; provider?: unknown; model?: unknown };

/**
 * Execuções salvas sem os dados de um motor de verdade eram demonstrações (o antigo motor `sim`) e saem do
 * histórico. As outras perdem os campos que só a demonstração usava. Uma barrada antes de começar era gravada como
 * `local` sem histórico e agora não tem motor (`none`).
 */
function migrateRun(saved: SavedRun): Run | null {
  const { pending: _pending, queue: _queue, trust: _trust, engine, history, agent, provider, model, ...base } = saved;
  const run = { ...base, wait: undefined, messages: base.messages.filter(m => (m.kind as string) !== "result").map(migrateMessage) };
  if (base.status === "blocked") return { ...run, engine: "none" };
  if (engine === "local" && history) return { ...run, engine, history };
  if (engine === "cloud" && history && typeof provider === "string" && typeof model === "string") return { ...run, engine, history, provider: provider as Extract<Run, { engine: "cloud" }>["provider"], model };
  if (engine === "agent" && agent) return { ...run, engine, agent };
  return null;
}

function migrateMessage(message: RunMessage): RunMessage {
  if (message.kind === "visual") return { ...message, visual: migrateVisual(message.visual) };
  if (message.kind !== "step" || !message.tool) return message;
  const { tool } = message;
  const args = isRecord(tool.args) ? tool.args : {};
  if (args === tool.args && !tool.visuals) return message;
  return { ...message, tool: { ...tool, args, ...(tool.visuals ? { visuals: tool.visuals.map(v => migrateVisual(v, tool.mcpId)) } : {}) } };
}

/**
 * Blocos de escolha gravados até a 0.5.5 diziam `mcpId` ("agenticdisk" ou sempre "file-scout") e `plan` (o id do
 * plano ou o nome da ferramenta). Passam a dizer a origem: o plano do agenticdisk, ou o tipo e o MCP de arquivos que
 * respondeu ao passo (`stepMcp`), para aplicar e desfazer pelo mesmo MCP estreito.
 */
export function migrateVisual(visual: Visual, stepMcp?: string): Visual {
  if (visual.type !== "choice" || "source" in visual) return visual;
  const { mcpId, plan, ...body } = visual as unknown as ChoiceBody & { mcpId?: string; plan?: string };
  if (mcpId === "agenticdisk") return { ...body, source: "agenticdisk", planId: plan ?? "" };
  const kind = plan === "files_organize" ? "organize" : plan === "files_backup_plan" ? "backup" : "recycle";
  return { ...body, source: "files", kind, mcpId: stepMcp && stepMcp !== "agenticdisk" ? stepMcp : (mcpId ?? "file-scout") };
}

type SavedConnection = Omit<Partial<Connection>, "mode" | "openrouter" | "byok"> & {
  mode?: string | null;
  chatgpt?: unknown;
  plan?: unknown;
  billing?: unknown;
  runsUsed?: unknown;
  openrouter?: Partial<OpenRouterConfig> & { balance?: unknown };
  byok?: (Partial<NonNullable<Connection["byok"]>> & { spent?: unknown }) | null;
};

/**
 * Versões antigas tinham o modo "Meu plano do ChatGPT" (simulado), que virou o Codex com o login do ChatGPT, o
 * "Agente do OpenDoo" com planos (saiu: fica sem modo, e a tela de configuração aparece), e guardavam o agente externo
 * como `{ agent, detected }`. O OpenRouter e a chave de API eram de demonstração (saldo inventado, chave não
 * guardada): sem `model`, voltam a desconectados, e quem os usava fica sem modo até conectar de verdade.
 */
function migrateConnection(saved: SavedConnection | undefined): Connection {
  const { chatgpt: _chatgpt, plan: _plan, billing: _billing, runsUsed: _runsUsed, openrouter: savedOpenRouter, byok: savedByok, ...rest } = saved ?? {};
  if (rest.external !== undefined && !isRecord(rest.external)) throw new Damaged();
  if (rest.local !== undefined && !isRecord(rest.local)) throw new Damaged();
  if ((savedOpenRouter != null && !isRecord(savedOpenRouter)) || (savedByok != null && !isRecord(savedByok))) throw new Damaged();
  const openrouter = savedOpenRouter && "model" in savedOpenRouter && savedOpenRouter.spent && typeof savedOpenRouter.spent === "object" ? { ...initialOpenRouter, ...savedOpenRouter } : initialOpenRouter;
  const byok =
    savedByok && "model" in savedByok && savedByok.provider && savedByok.last4 && byokIds.has(savedByok.provider)
      ? { provider: savedByok.provider, last4: savedByok.last4, model: savedByok.model ?? null, ...validEstimate(savedByok.estimate) }
      : null;
  const wasChatgpt = saved?.mode === "chatgpt";
  const external = saved?.external as (Partial<AgentConnection> & { detected?: boolean }) | undefined;
  const agent = wasChatgpt ? "codex" : external?.agent && agentById.has(external.agent) ? external.agent : initialExternal.agent;
  const mode = wasChatgpt ? "external" : rest.mode && modeById.has(rest.mode as ExecMode) ? (rest.mode as ExecMode) : null;
  return {
    ...initialState.connection,
    ...rest,
    openrouter,
    byok,
    mode: (mode === "openrouter" && !openrouter.connected) || (mode === "byok" && !byok) ? null : mode,
    external: { ...initialExternal, ...(external?.agent === agent ? external : {}), agent, connected: Boolean(external?.connected && external.agent === agent) },
    local: migrateLocal(saved?.local),
  };
}

function validEstimate(saved: unknown): { estimate?: ByokEstimate } {
  if (!isRecord(saved)) return {};
  const { month, usd, basis } = saved;
  return typeof month === "string" && typeof usd === "number" && Number.isFinite(usd) && typeof basis === "number" ? { estimate: { month, usd, basis } } : {};
}

function migrateLocal(saved: Partial<LocalConfig> | undefined): LocalConfig {
  const local = { ...initialLocal, ...saved };
  const runtime = localRuntimes.find(r => r.id === local.runtime);
  if (!runtime) return initialLocal;
  return patchLocal({ ...local, baseUrl: local.baseUrl || runtime.defaultUrl }, {});
}
