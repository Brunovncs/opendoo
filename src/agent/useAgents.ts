import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AgentId } from "@/data/agents";
import { useAsync } from "@/hooks/useAsync";
import { useBrowserSignIn } from "@/hooks/useBrowserSignIn";
import { createSignal } from "@/lib/signal";
import {
  agentSignIn,
  agentStatus,
  agentUsage,
  cancelAgentInstall,
  cancelAgentSignIn,
  errorText,
  installAgent,
  isCancelled,
  scanAgents,
  uninstallAgent,
  type AgentFound,
  type AgentUsage,
  type AgentStatus,
  type InstallEvent,
  type ModelOption,
} from "./bridge";
import { friendlyError } from "./errors";
import { storageKeys } from "@/state/storageKeys";

/** Detecção, instalação e login dos agentes, de verdade (src-tauri/src/agents/ e agent_install.rs). */

// ---------- Quais agentes estão instalados ----------

let scanCache: { at: number; found: AgentFound[] } | null = null;
/** A busca em andamento, dividida por todas as grades montadas: cada uma roda os programas para ver a versão. */
let scanning: Promise<AgentFound[]> | null = null;
/** Quem mostra a grade escuta aqui: instalar, remover ou "Já instalei" num painel atualiza os cartões também. */
const scanChanges = createSignal(0);

function scan(): Promise<AgentFound[]> {
  if (scanCache && Date.now() - scanCache.at < 60_000) return Promise.resolve(scanCache.found);
  if (scanning) return scanning;
  const current: Promise<AgentFound[]> = scanAgents().then(
    found => {
      if (scanning === current) scanCache = { at: Date.now(), found };
      return found;
    },
  );
  scanning = current;
  void current.catch(() => undefined).finally(() => {
    if (scanning === current) scanning = null;
  });
  return current;
}

/** Algo mudou num agente: esquece a busca anterior (feita ou em andamento), procura de novo e avisa a grade. */
function agentsChanged() {
  scanCache = null;
  scanning = null;
  scanChanges.set(scanChanges.get() + 1);
}

/** Quais agentes estão instalados. Rápido: não confere login. */
export function useAgentScan() {
  // Cada "algo mudou" procura de novo; uma busca de antes não sobrescreve a nova.
  const changes = scanChanges.use();
  const result = useAsync(() => scan(), [changes], scanCache?.found);
  const found = useMemo(() => (result.status === "ok" ? new Map(result.value.map(f => [f.id, f])) : result.status === "failed" ? new Map<AgentId, AgentFound>() : null), [result]);
  const error = result.status === "failed" ? friendlyError(result.error) : null;
  return { found, error, rescan: agentsChanged };
}

// ---------- Um agente: estado, instalação e login ----------

/** O uso do plano, perguntado ao agente na hora. */
export const planUsage = (id: AgentId): Promise<AgentUsage> => agentUsage(id);

/** Instalações de agente em andamento: reiniciar o app para atualizar no meio delas deixaria a instalação pela metade. */
const installs = createSignal(0);
export const useAgentInstalling = (): boolean => installs.use() > 0;

// ---------- Os modelos de cada agente ----------

type ModelList = { models: ModelOption[]; defaultModel: string | null };

/**
 * A última lista de modelos que cada agente informou, para o seletor dos chats. Guardada entre aberturas: perguntar ao
 * agente abre o CLI e leva alguns segundos, então o seletor mostra a lista guardada e confere de novo uma vez por sessão.
 */
const modelsKey = storageKeys.agentModels;
const modelCache = createSignal<Partial<Record<AgentId, ModelList>>>(
  (() => {
    try {
      const saved = JSON.parse(localStorage.getItem(modelsKey) ?? "null") as unknown;
      return saved && typeof saved === "object" ? (saved as Partial<Record<AgentId, ModelList>>) : {};
    } catch {
      return {};
    }
  })(),
);
/** Quem já foi conferido nesta sessão (ou está sendo). */
const modelsChecked = new Set<AgentId>();

function rememberModels(id: AgentId, { models, defaultModel }: AgentStatus) {
  modelsChecked.add(id);
  const previous = modelCache.get()[id];
  if (previous && JSON.stringify(previous) === JSON.stringify({ models, defaultModel })) return;
  const next = { ...modelCache.get(), [id]: { models, defaultModel } };
  try {
    localStorage.setItem(modelsKey, JSON.stringify(next));
  } catch {
    // Sem espaço: a lista só vale nesta sessão.
  }
  modelCache.set(next);
}

/**
 * As conferências de status em andamento, uma por agente: o seletor de modelos e o painel do agente abertos juntos
 * dividem a mesma chamada, que abre o programa e leva alguns segundos.
 */
const statusCalls = new Map<AgentId, Promise<AgentStatus>>();

/** `fresh`: depois de instalar ou entrar, uma conferência que começou antes não vale. */
function checkStatus(id: AgentId, fresh = false): Promise<AgentStatus> {
  const running = statusCalls.get(id);
  if (running && !fresh) return running;
  const call = agentStatus(id).finally(() => {
    if (statusCalls.get(id) === call) statusCalls.delete(id);
  });
  statusCalls.set(id, call);
  return call;
}

/** Os modelos do agente (`null` enquanto não se sabe). Confere com o agente uma vez por sessão. */
export function useAgentModels(id: AgentId): ModelList | null {
  const list = modelCache.use()[id] ?? null;
  useEffect(() => {
    if (modelsChecked.has(id)) return;
    modelsChecked.add(id);
    checkStatus(id).then(
      next => rememberModels(id, next),
      () => modelsChecked.delete(id),
    );
  }, [id]);
  return list;
}

export type InstallState =
  | { phase: "idle" }
  | { phase: "running"; event: InstallEvent | null }
  /** Terminou. `updated: false`: já estava na versão mais nova. */
  | { phase: "done"; version: string; updated: boolean }
  | { phase: "failed"; error: string };

/** O estado de um agente (instalado, versão, login), a instalação pelo OpenDoo e o login pelo próprio agente. Quem usa troca de agente pela `key`. */
export function useAgentStatus(id: AgentId) {
  // Conferindo (com a resposta anterior, se já houve) ou com a resposta na mão.
  const [check, setCheck] = useState<{ checking: true; status: AgentStatus | null } | { checking: false; status: AgentStatus }>({ checking: true, status: null });
  const [install, setInstall] = useState<InstallState>({ phase: "idle" });
  // Respostas de uma conferência antiga (outro agente escolhido no meio) não podem sobrescrever a atual.
  const ticket = useRef(0);

  /** Confere de novo. Só muda o estado depois da resposta, e respostas de uma conferência antiga são ignoradas. */
  const load = useCallback(async (fresh = false) => {
    const mine = ++ticket.current;
    let next: AgentStatus;
    try {
      next = await checkStatus(id, fresh);
      rememberModels(id, next);
    } catch (error) {
      next = { installed: false, path: null, version: null, managed: false, signedIn: null, account: null, plan: null, detail: friendlyError(error), models: [], defaultModel: null };
    }
    if (ticket.current !== mine) return;
    setCheck({ checking: false, status: next });
  }, [id]);

  const refresh = useCallback(() => {
    setCheck(previous => ({ checking: true, status: previous.status }));
    agentsChanged();
    return load(true);
  }, [load]);

  useEffect(() => {
    const tickets = ticket;
    void load();
    return () => {
      tickets.current++;
    };
  }, [load]);

  const startInstall = useCallback(async () => {
    setInstall({ phase: "running", event: null });
    const onEvent = (event: InstallEvent) => setInstall({ phase: "running", event });
    installs.set(installs.get() + 1);
    try {
      const outcome = await installAgent(id, onEvent);
      setInstall({ phase: "done", version: outcome.version, updated: outcome.updated });
      await refresh();
    } catch (error) {
      const text = errorText(error);
      setInstall(isCancelled(text) ? { phase: "idle" } : { phase: "failed", error: friendlyError(text) });
    } finally {
      installs.set(installs.get() - 1);
    }
  }, [id, refresh]);

  const cancelInstall = useCallback(() => {
    void cancelAgentInstall(id).catch(() => undefined);
  }, [id]);

  /** Remove só a cópia do OpenDoo. */
  const uninstall = useCallback(async () => {
    try {
      await uninstallAgent(id);
      setInstall({ phase: "idle" });
    } catch (error) {
      setInstall({ phase: "failed", error: friendlyError(error) });
    }
    await refresh();
  }, [id, refresh]);

  const login = useBrowserSignIn({
    start: (onUrl, api: boolean) => agentSignIn(id, event => onUrl(event.url), api),
    cancel: () => cancelAgentSignIn(id),
    onSignedIn: refresh,
    resetOnCancel: true,
  });
  /** `true` quando o login terminou. */
  const startSignIn = (api = false) => login.signIn(api);

  return { status: check.status, checking: check.checking, refresh, signIn: login.state, startSignIn, cancelSignIn: login.cancel, install, startInstall, cancelInstall, uninstall };
}
