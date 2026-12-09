import type { Tone } from "@/data/types";
import type { RunMessage, StepStatus, ToolTrace } from "./types";

/** Só uma mensagem aberta muda, e só para a frente. */
export type MessageEvent =
  | { type: "stepUpdate"; label?: string; detail?: string; progress?: number; waiting?: boolean }
  | { type: "stepDone"; label?: string; detail?: string; tool?: ToolTrace }
  | { type: "stepFailed"; label?: string; detail?: string; tool?: ToolTrace }
  | { type: "thinkingText"; text: string }
  | { type: "thinkingDone"; text: string; ms: number }
  | { type: "agentText"; text: string }
  | { type: "agentDone" }
  | { type: "approvalAnswered"; approved: boolean }
  | { type: "inputAnswered"; shown?: string; outcome?: { tone: Tone; text: string } }
  | { type: "inputCancelled" }
  | { type: "close"; stepOutcome: Exclude<StepStatus, "running"> };

const defined = <T extends object>(fields: T) => Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)) as Partial<T>;

/** O andamento e a espera só valem enquanto o passo roda. */
function settled(m: Extract<RunMessage, { kind: "step" }>): Extract<RunMessage, { kind: "step" }> {
  const { progress: _progress, waiting: _waiting, ...rest } = m;
  return rest;
}

function applyMessageEvent(m: RunMessage, event: MessageEvent): RunMessage {
  switch (m.kind) {
    case "step":
      if (m.status !== "running") return m;
      if (event.type === "stepUpdate") return { ...m, ...defined({ label: event.label, detail: event.detail, progress: event.progress, waiting: event.waiting }) };
      if (event.type === "stepDone") return { ...settled(m), ...defined({ label: event.label, detail: event.detail, tool: event.tool }), status: "done" };
      if (event.type === "stepFailed") return { ...settled(m), ...defined({ label: event.label, detail: event.detail, tool: event.tool }), status: "error" };
      if (event.type === "close") return { ...settled(m), status: event.stepOutcome };
      return m;
    case "thinking":
      if (m.status !== "running") return m;
      if (event.type === "thinkingText") return { ...m, text: event.text };
      if (event.type === "thinkingDone") return { ...m, text: event.text, ms: event.ms, status: "done" };
      if (event.type === "close") return { ...m, status: "done" };
      return m;
    case "agent":
      if (!m.streaming) return m;
      if (event.type === "agentText") return { ...m, text: event.text };
      if (event.type === "agentDone" || event.type === "close") return { ...m, streaming: false };
      return m;
    case "approval":
      if (m.status !== "pending") return m;
      if (event.type === "approvalAnswered") return { ...m, status: event.approved ? "approved" : "denied" };
      // Uma aprovação ainda aberta quando a execução para conta como não permitida.
      if (event.type === "close") return { ...m, status: "denied" };
      return m;
    case "input":
      if (m.status !== "pending") return m;
      if (event.type === "inputAnswered") return { ...m, status: "done", shown: event.shown, outcome: event.outcome };
      if (event.type === "inputCancelled" || event.type === "close") return { ...m, status: "cancelled" };
      return m;
    default:
      return m;
  }
}

export function patchMessage(messages: RunMessage[], messageId: string, event: MessageEvent): RunMessage[] {
  return messages.map(m => (m.id === messageId ? applyMessageEvent(m, event) : m));
}

export function closeOpenMessages(messages: RunMessage[], stepOutcome: Exclude<StepStatus, "running">): RunMessage[] {
  return messages.map(m => applyMessageEvent(m, { type: "close", stepOutcome }));
}
