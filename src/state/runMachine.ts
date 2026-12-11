import { texts } from "@/i18n";
import type { ChatMessage, RunStatus } from "./types";

const t = texts({
  en: { notRun: "Cancelled before running." },
  "pt-BR": { notRun: "Cancelado antes de rodar." },
  es: { notRun: "Cancelado antes de ejecutarse." },
  fr: { notRun: "Annulé avant de s'exécuter." },
  "zh-CN": { notRun: "运行前已取消。" },
  ja: { notRun: "実行前にキャンセルされました。" },
});

/** Ninguém escreve `status` direto: o reducer aplica um evento e esta tabela diz o destino. */
export type RunEvent = "ask" | "answer" | "finish" | "fail" | "cancel" | "interrupt" | "resume";

const table: Record<RunStatus, Partial<Record<RunEvent, RunStatus>>> = {
  running: { ask: "waiting", finish: "done", fail: "failed", cancel: "cancelled", interrupt: "interrupted" },
  waiting: { answer: "running", fail: "failed", cancel: "cancelled", interrupt: "interrupted" },
  done: { resume: "running" },
  failed: { resume: "running" },
  cancelled: { resume: "running" },
  interrupted: { resume: "running" },
  blocked: {},
};

export function nextStatus(status: RunStatus, event: RunEvent): RunStatus | null {
  return table[status]?.[event] ?? null;
}

export const isActive = (status: RunStatus) => status === "running" || status === "waiting";

export const canResume = (status: RunStatus) => nextStatus(status, "resume") !== null;

/** Cancelar entre ferramentas deixaria um `tool_call` órfão, e o servidor recusaria a próxima mensagem. */
export function sealHistory(history: ChatMessage[]): ChatMessage[] {
  const answered = new Set(history.flatMap(m => (m.role === "tool" ? [m.tool_call_id] : [])));
  const out: ChatMessage[] = [];
  for (const m of history) {
    out.push(m);
    if (m.role !== "assistant" || !m.tool_calls) continue;
    for (const call of m.tool_calls) {
      if (!answered.has(call.id)) out.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify({ erro: t().notRun }) });
    }
  }
  return out;
}
