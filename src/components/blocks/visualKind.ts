import type { UseVisual, Visual } from "@/data/types";

const useTypes: ReadonlySet<Visual["type"]> = new Set<UseVisual["type"]>(["steps", "next", "found", "choice"]);

/** Um bloco de usar (passos, próxima ação, arquivos, escolha), e não só de ler. */
export const isUseVisual = (visual: Visual): visual is UseVisual => useTypes.has(visual.type);
