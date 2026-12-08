import { createSignal } from "@/lib/signal";
import { friendlyError } from "./errors";

/** Uma fila só: um "Descarregar" nunca corre junto com o carregamento de uma execução. */
export type RuntimeOp = { status: "idle"; error?: string } | { status: "busy"; kind: "load" | "unload" | "test"; model: string };

type Kind = Extract<RuntimeOp, { status: "busy" }>["kind"];

const op = createSignal<RuntimeOp>({ status: "idle" });
let tail: Promise<unknown> = Promise.resolve();
const set = op.set;

export const useRuntimeOp = op.use;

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
