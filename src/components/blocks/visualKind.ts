import type { UseVisual, Visual } from "@/data/types";

const useTypes: ReadonlySet<Visual["type"]> = new Set<UseVisual["type"]>(["steps", "next", "found", "choice"]);

export const isUseVisual = (visual: Visual): visual is UseVisual => useTypes.has(visual.type);
