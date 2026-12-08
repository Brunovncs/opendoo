import type { Visual } from "@/data/types";
import { VisualView } from "./Blocks";
import { ChoiceView } from "./Choice";
import { GuideView } from "./Guide";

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
