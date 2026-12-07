import { canChoose } from "@/agent/choice";
import { useStoreSelector } from "@/state/context";

/** A conversa aceita um clique num bloco agora (escolher, desfazer, responder os passos): nada em andamento nem esperando outra resposta. */
export function useRunIdle(runId: string): boolean {
  return useStoreSelector(state => {
    const run = state.runs.find(r => r.id === runId);
    return Boolean(run && canChoose(run));
  });
}
