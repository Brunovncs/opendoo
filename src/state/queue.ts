import { createSignal } from "@/lib/signal";

/** Só na memória: fechar o app ou cancelar a conversa descarta a fila. */
export interface Queued {
  text: string;
  shown: boolean;
}

const queues = createSignal<Readonly<Record<string, readonly Queued[]>>>({});

export function enqueue(runId: string, item: Queued) {
  const current = queues.get();
  queues.set({ ...current, [runId]: [...(current[runId] ?? []), item] });
}

export function takeQueue(runId: string): readonly Queued[] {
  const current = queues.get();
  const items = current[runId] ?? [];
  if (!items.length) return items;
  const { [runId]: _taken, ...rest } = current;
  queues.set(rest);
  return items;
}

export const queuedFor = (runId: string): readonly Queued[] => queues.get()[runId] ?? [];

export const queuedRuns = (): string[] => Object.keys(queues.get());

export function useQueuedCount(runId: string): number {
  return (queues.use()[runId] ?? []).filter(q => !q.shown).length;
}
