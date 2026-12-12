import { storageKeys } from "./storageKeys";

/** Cada conversa na sua chave; até a 0.5.5 `runs` ficava na principal (a leitura aceita os dois). */
export const STORAGE_KEY = storageKeys.state;

const RUN_PREFIX = storageKeys.runPrefix;

export const runKey = (id: string) => `${RUN_PREFIX}${id}`;

/** O id de uma chave de conversa; `null` para as outras. */
export const runIdOf = (key: string) => (key.startsWith(RUN_PREFIX) ? key.slice(RUN_PREFIX.length) : null);

/** O que o app usa do `localStorage`; as conversas em arquivos imitam isso (src/agent/history.ts). */
export type KeyValueStore = Pick<Storage, "length" | "key" | "getItem" | "setItem" | "removeItem">;

let history: KeyValueStore | null = null;
let flushFiles: () => Promise<void> = async () => undefined;
const filesFailed = new Set<() => void>();

/** Chamado antes da primeira leitura do estado, em main.tsx; sem isso (testes, falha ao abrir), o `localStorage`. */
export function setHistoryStore(store: KeyValueStore | null, flush: () => Promise<void> = async () => undefined) {
  history = store;
  flushFiles = flush;
}

export const historyStore = (): KeyValueStore => history ?? localStorage;

export const flushHistoryFiles = () => flushFiles();

export function historyFilesFailed() {
  for (const listener of filesFailed) listener();
}

export function onHistoryFilesFailed(listener: () => void) {
  filesFailed.add(listener);
  return () => void filesFailed.delete(listener);
}

export function savedRunIds(storage: KeyValueStore): string[] {
  const ids: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key?.startsWith(RUN_PREFIX)) ids.push(key.slice(RUN_PREFIX.length));
  }
  return ids;
}

/** Um número maior veio de um OpenDoo mais novo: o app não grava por cima. */
export const SCHEMA_VERSION = 2;

type Saved = Record<string, unknown>;

/** Cada migração vai de N para N + 1; um formato novo ganha número aqui, com teste. */
export const migrations: Record<number, (saved: Saved) => Saved> = {
  // 1 -> 2: o formato não muda; o salvo só passa a dizer o número.
  1: saved => saved,
};

export function migrate(saved: Saved): { saved: Saved; newer: number | null } {
  const version = typeof saved.schema === "number" && Number.isInteger(saved.schema) && saved.schema > 0 ? saved.schema : 1;
  if (version > SCHEMA_VERSION) return { saved, newer: version };
  let current = saved;
  for (let v = version; v < SCHEMA_VERSION; v++) {
    const step = migrations[v];
    if (!step) throw new Error(`Falta a migração ${v} -> ${v + 1}`);
    current = step(current);
  }
  return { saved: current, newer: null };
}
