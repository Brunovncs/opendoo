import { createSignal } from "@/lib/signal";

/**
 * Mensagens que a pessoa mandou enquanto a IA ainda respondia: saem juntas, como uma mensagem só, quando a resposta
 * atual termina (commands.ts). Ficam só na memória: fechar o app ou cancelar a conversa descarta a fila.
 *
 * `shown`: a mensagem já está na conversa (o texto escrito no lugar de responder um cartão) e não aparece de novo.
 */
export interface Queued {
  text: string;
  shown: boolean;
}

const queues = createSignal<Readonly<Record<string, readonly Queued[]>>>({});

export function enqueue(runId: string, item: Queued) {
  const current = queues.get();
  queues.set({ ...current, [runId]: [...(current[runId] ?? []), item] });
}

/** Tira a fila da conversa para enviar. */
export function takeQueue(runId: string): readonly Queued[] {
  const current = queues.get();
  const items = current[runId] ?? [];
  if (!items.length) return items;
  const { [runId]: _taken, ...rest } = current;
  queues.set(rest);
  return items;
}

export const queuedFor = (runId: string): readonly Queued[] => queues.get()[runId] ?? [];

/** As conversas com mensagens esperando. */
export const queuedRuns = (): string[] => Object.keys(queues.get());

/** Quantas mensagens esperam a resposta atual terminar, para a tela. */
export function useQueuedCount(runId: string): number {
  return (queues.use()[runId] ?? []).filter(q => !q.shown).length;
}
