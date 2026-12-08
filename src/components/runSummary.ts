import { shallowEqual } from "@/state/context";
import type { Run } from "@/state/types";

export type RunSummary = Pick<Run, "id" | "title" | "status" | "startedAt" | "actionId">;

export const summarize = ({ id, title, status, startedAt, actionId }: Run): RunSummary => ({ id, title, status, startedAt, actionId });

export const sameSummaries = (a: RunSummary[], b: RunSummary[]) => a.length === b.length && a.every((run, i) => shallowEqual(run, b[i]));
