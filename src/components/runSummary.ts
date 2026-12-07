import { shallowEqual } from "@/state/context";
import type { Run } from "@/state/types";

/** O que uma lista de conversas mostra. Assinar só isso não desenha a lista de novo a cada trecho do streaming. */
export type RunSummary = Pick<Run, "id" | "title" | "status" | "startedAt" | "actionId">;

export const summarize = ({ id, title, status, startedAt, actionId }: Run): RunSummary => ({ id, title, status, startedAt, actionId });

/** Mesmos resumos, na mesma ordem: o seletor devolve a lista de antes. */
export const sameSummaries = (a: RunSummary[], b: RunSummary[]) => a.length === b.length && a.every((run, i) => shallowEqual(run, b[i]));
