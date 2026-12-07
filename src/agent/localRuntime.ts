import { createSignal } from "@/lib/signal";
import { friendlyError } from "./errors";

/**
 * Uma operação de cada vez no programa de IA local: carregar, descarregar ou testar um modelo. O estado é do app
 * inteiro, não de uma tela, porque o recurso também é: a tela de configuração e uma execução em segundo plano
 * mexem no mesmo modelo. Com uma fila só, um "Descarregar" nunca corre junto com o carregamento de uma execução.
 *
 *   idle --começa--> busy --termina--> idle        busy --falha (pedida pela tela)--> idle com `error`
 */
export type RuntimeOp = { status: "idle"; error?: string } | { status: "busy"; kind: "load" | "unload" | "test"; model: string };

type Kind = Extract<RuntimeOp, { status: "busy" }>["kind"];

const op = createSignal<RuntimeOp>({ status: "idle" });
let tail: Promise<unknown> = Promise.resolve();
const set = op.set;

export const useRuntimeOp = op.use;

/** Roda `task` quando chegar a vez dela. Usado pelo runner, que pode esperar a operação da tela terminar. */
export function exclusive<T>(kind: Kind, model: string, task: () => Promise<T>): Promise<T> {
  const run = tail.then(async () => {
    set({ status: "busy", kind, model });
    try {
      return await task();
    } finally {
      set({ status: "idle" });
    }
  });
  tail = run.catch(() => undefined);
  return run;
}

/** Operação pedida por um botão: recusada se já houver outra, e o erro fica no estado para a tela mostrar. */
export async function requestRuntimeOp(kind: Kind, model: string, task: () => Promise<unknown>): Promise<void> {
  if (op.get().status === "busy") return;
  try {
    await exclusive(kind, model, task);
  } catch (error) {
    if (op.get().status === "idle") set({ status: "idle", error: friendlyError(error) });
  }
}

export function dismissRuntimeError() {
  const current = op.get();
  if (current.status === "idle" && current.error) set({ status: "idle" });
}
