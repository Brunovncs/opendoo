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

let scanCache: { at: number; found: AgentFound[] } | null = null;
let scanning: Promise<AgentFound[]> | null = null;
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

function agentsChanged() {
  scanCache = null;
  scanning = null;
  scanChanges.set(scanChanges.get() + 1);
}

export function useAgentScan() {
  const changes = scanChanges.use();
  const result = useAsync(() => scan(), [changes], scanCache?.found);
  const found = useMemo(() => (result.status === "ok" ? new Map(result.value.map(f => [f.id, f])) : result.status === "failed" ? new Map<AgentId, AgentFound>() : null), [result]);
  const error = result.status === "failed" ? friendlyError(result.error) : null;
  return { found, error, rescan: agentsChanged };
}

export const planUsage = (id: AgentId): Promise<AgentUsage> => agentUsage(id);

/** Reiniciar para atualizar no meio de uma instalação a deixaria pela metade. */
const installs = createSignal(0);
export const useAgentInstalling = (): boolean => installs.use() > 0;

type ModelList = { models: ModelOption[]; defaultModel: string | null };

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

/** Uma chamada por agente: abre o programa e leva segundos, então os chamadores dividem. */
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

/** `update`: atualiza uma cópia que já existe, em vez de instalar a primeira. */
export type InstallState =
  | { phase: "idle" }
  | { phase: "running"; update: boolean; event: InstallEvent | null; cancelling: boolean }
  | { phase: "done"; version: string; updated: boolean }
  | { phase: "failed"; update: boolean; error: string };

export type RemovalState = { removing: boolean; error: string | null };

export function useAgentStatus(id: AgentId) {
  const [check, setCheck] = useState<{ checking: true; status: AgentStatus | null } | { checking: false; status: AgentStatus }>({ checking: true, status: null });
  const [install, setInstall] = useState<InstallState>({ phase: "idle" });
  const [removal, setRemoval] = useState<RemovalState>({ removing: false, error: null });
  // O estado do React chega um render depois: dois cliques seguidos começariam duas instalações.
  const installing = useRef(false);
  // Respostas de uma conferência antiga (outro agente escolhido) não sobrescrevem a atual.
  const ticket = useRef(0);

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

  const startInstall = useCallback(
    async (update = false) => {
      if (installing.current) return;
      installing.current = true;
      setInstall({ phase: "running", update, event: null, cancelling: false });
      const onEvent = (event: InstallEvent) => setInstall(current => (current.phase === "running" ? { ...current, event } : current));
      installs.set(installs.get() + 1);
      try {
        const outcome = await installAgent(id, onEvent);
        // Sai de "running" só com o status novo: antes dele o painel ainda ofereceria "Preparar".
        await refresh();
        setInstall({ phase: "done", version: outcome.version, updated: outcome.updated });
      } catch (error) {
        const text = errorText(error);
        setInstall(isCancelled(text) ? { phase: "idle" } : { phase: "failed", update, error: friendlyError(text) });
      } finally {
        installing.current = false;
        installs.set(installs.get() - 1);
      }
    },
    [id, refresh],
  );

  const cancelInstall = useCallback(() => {
    setInstall(current => (current.phase === "running" ? { ...current, cancelling: true } : current));
    cancelAgentInstall(id).catch(() => setInstall(current => (current.phase === "running" ? { ...current, cancelling: false } : current)));
  }, [id]);

  const dismissInstallError = useCallback(() => {
    setInstall(current => (current.phase === "failed" ? { phase: "idle" } : current));
  }, []);

  // Sem a tela que a acompanha, ninguém veria o fim nem poderia cancelar.
  useEffect(() => {
    const running = installing;
    return () => {
      if (running.current) void cancelAgentInstall(id).catch(() => undefined);
    };
  }, [id]);

  /** Remove só a cópia do OpenDoo. */
  const uninstall = useCallback(async () => {
    if (installing.current) return;
    setRemoval({ removing: true, error: null });
    let error: string | null = null;
    try {
      await uninstallAgent(id);
      setInstall({ phase: "idle" });
    } catch (failure) {
      error = friendlyError(failure);
    }
    await refresh();
    setRemoval({ removing: false, error });
  }, [id, refresh]);

  const login = useBrowserSignIn({
    start: (onUrl, api: boolean) => agentSignIn(id, event => onUrl(event.url), api),
    cancel: () => cancelAgentSignIn(id),
    onSignedIn: refresh,
    resetOnCancel: true,
  });
  const startSignIn = (api = false) => login.signIn(api);

  return {
    status: check.status,
    checking: check.checking,
    refresh,
    signIn: login.state,
    startSignIn,
    cancelSignIn: login.cancel,
    install,
    startInstall,
    cancelInstall,
    dismissInstallError,
    removal,
    uninstall,
  };
}
