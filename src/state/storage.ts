import { storageKeys } from "./storageKeys";

/** Cada conversa na sua chave; até a 0.5.5 `runs` ficava na principal (a leitura aceita os dois). */
export const STORAGE_KEY = storageKeys.state;

const RUN_PREFIX = storageKeys.runPrefix;

export const runKey = (id: string) => `${RUN_PREFIX}${id}`;

export function savedRunIds(storage: Storage): string[] {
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
