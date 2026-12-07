import { storageKeys } from "./storageKeys";

/**
 * Onde o estado fica no localStorage. Cada conversa tem a sua chave (`opendoo:v2:run:<id>`) e a chave principal guarda
 * o resto do estado mais a ordem das conversas (`runIds`): durante uma conversa, cada gravação reescreve só a conversa
 * que mudou, em vez do histórico inteiro. Até a 0.5.5, `opendoo:v2` guardava tudo, com `runs` dentro; a leitura aceita
 * os dois formatos, e a primeira gravação passa para o novo.
 */
export const STORAGE_KEY = storageKeys.state;

const RUN_PREFIX = storageKeys.runPrefix;

export const runKey = (id: string) => `${RUN_PREFIX}${id}`;

/** As conversas que estão gravadas, pelas chaves (inclusive as que o índice já esqueceu). */
export function savedRunIds(storage: Storage): string[] {
  const ids: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key?.startsWith(RUN_PREFIX)) ids.push(key.slice(RUN_PREFIX.length));
  }
  return ids;
}

/**
 * O número do formato da chave principal (`schema`). Salvos sem número são o 1 (até esta versão). Um número maior que
 * este veio de um OpenDoo mais novo: o app abre com o que conseguir ler e não grava por cima (persist.ts avisa).
 */
export const SCHEMA_VERSION = 2;

type Saved = Record<string, unknown>;

/**
 * As migrações da chave principal, cada uma de N para N + 1, aplicadas em ordem ao ler. Uma mudança de formato que o
 * `load` não aceita mais como veio ganha um número novo aqui, com teste (storage.test.ts).
 */
export const migrations: Record<number, (saved: Saved) => Saved> = {
  // 1 -> 2: o formato não muda; o salvo só passa a dizer o número. Os dois jeitos da 1 (conversas dentro de `runs`,
  // até a 0.5.5, ou cada uma na sua chave) continuam lidos pelo `load`.
  1: saved => saved,
};

/** O salvo levado ao formato de agora. `newer`: veio de uma versão mais nova (nada é migrado nem gravado). */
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
