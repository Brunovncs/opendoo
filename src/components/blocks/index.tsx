import type { Visual } from "@/data/types";
import { VisualView } from "./Blocks";
import { ChoiceView } from "./Choice";
import { GuideView } from "./Guide";

/**
 * Um bloco da conversa, qualquer que seja: os de ler (Blocks.tsx) e os de usar, que precisam da conversa por perto
 * (`runId`: dá para clicar agora; `stepId`: o passo que montou o bloco).
 */
export function BlockView({ visual, runId, stepId }: { visual: Visual; runId: string; stepId: string }) {
  switch (visual.type) {
    case "choice":
      return <ChoiceView visual={visual} runId={runId} />;
    case "steps":
    case "next":
    case "found":
      return <GuideView visual={visual} runId={runId} stepId={stepId} />;
    default:
      return <VisualView visual={visual} />;
  }
}
