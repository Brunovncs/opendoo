import { canChoose } from "@/agent/choice";
import { useStoreSelector } from "@/state/context";

export function useRunIdle(runId: string): boolean {
  return useStoreSelector(state => {
    const run = state.runs.find(r => r.id === runId);
    return Boolean(run && canChoose(run));
  });
}
