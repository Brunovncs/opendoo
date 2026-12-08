import { mcpVisuals } from "@/agent/visuals/fromTools";
import { mcps } from "@/data/catalog";
import type { ReadVisual, Tone, Visual } from "@/data/types";
import type { Run, RunMessage, ToolTrace } from "@/state/types";

/** Um resultado grande é guardado cortado e não rende blocos: aí valem os salvos. */
export function stepVisuals(tool: ToolTrace) {
  // Execuções de antes de `mcpId` só tinham MCPs do npm com resultado guardado.
  const owner = tool.mcpId ?? mcps.find(m => m.runtime.kind === "npm" && m.tools.includes(tool.name))?.id;
  if (tool.source === "mcp" && owner && tool.result !== undefined && typeof tool.result !== "number") {
    const redrawn = mcpVisuals(owner, tool.name, tool.result);
    if (redrawn.length) return redrawn;
  }
  return tool.visuals ?? [];
}

function runVisuals(messages: RunMessage[]): Visual[] {
  return messages.flatMap(m => (m.kind === "visual" ? [m.visual] : m.kind === "step" && m.tool && m.status === "done" ? stepVisuals(m.tool) : []));
}

type Verdict = Extract<ReadVisual, { type: "verdict" }>;

const severity: Partial<Record<Tone, number>> = { danger: 3, warning: 2 };

export function runOutcome(run: Run): { verdict?: Pick<Verdict, "tone" | "title" | "detail">; steps: number } {
  const visuals = runVisuals(run.messages);
  const verdicts = visuals.filter((v): v is Verdict => v.type === "verdict");
  const verdict = verdicts.reduce<Verdict | undefined>((best, v) => (!best || (severity[v.tone] ?? 0) > (severity[best.tone] ?? 0) ? v : best), undefined);
  const steps = visuals.findLast(v => v.type === "steps");
  const count = steps?.type === "steps" ? steps.items.length : 0;
  if (verdict) return { verdict, steps: count };
  const answer = run.messages.findLast(m => m.kind === "agent");
  const line = answer?.kind === "agent" ? firstLine(answer.text) : "";
  return line ? { verdict: { tone: "neutral", title: line, detail: "" }, steps: count } : { steps: count };
}

function firstLine(text: string): string {
  const plain = text
    .replace(/[#*_`>]+/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .trim();
  const match = /^(.+?[.!?])(?:\s|$)/.exec(plain);
  return (match?.[1] ?? plain.split("\n")[0] ?? "").trim();
}
