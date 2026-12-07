import type { Visual } from "@/data/types";
import { cleanPreview, disk, preview, previewApproval } from "./agenticdisk/disk";
import { explain, history, inspect, overview } from "./agenticdisk/overview";
import { applied, plan } from "./agenticdisk/plan";

export { previewApproval };

/**
 * Blocos visuais montados do JSON do agenticdisk (pc_overview, pc_plan, pc_disk, pc_preview, pc_clean_preview,
 * pc_apply, pc_inspect, pc_history, pc_explain; pc_rules e pc_goals não viram quadro). Cada família mora em
 * agenticdisk/, com os próprios textos.
 */
export const agenticdiskDraw = new Map<string, (r: Record<string, unknown>) => Visual[]>([
  ["pc_overview", overview],
  ["pc_plan", plan],
  ["pc_disk", disk],
  ["pc_preview", preview],
  ["pc_clean_preview", cleanPreview],
  ["pc_apply", applied],
  ["pc_inspect", inspect],
  ["pc_history", history],
  ["pc_explain", explain],
]);

export function agenticdiskVisuals(name: string, r: Record<string, unknown>): Visual[] {
  return agenticdiskDraw.get(name)?.(r) ?? [];
}
