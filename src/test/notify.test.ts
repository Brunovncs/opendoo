import { describe, expect, it } from "vitest";
import { noticesBetween } from "@/agent/notify";
import { store } from "@/state/storeRef";
import type { AppState, Run } from "@/state/types";

const base = (): AppState => {
  store().dispatch({ type: "reset" });
  return store().get();
};

const run = (patch: Partial<Run>): Run =>
  ({ id: "r1", actionId: null, title: "Limpar a fila", startedAt: 0, status: "running", via: "", costNote: "", engine: "local", messages: [], history: [], ...patch }) as Run;

describe("avisos do Windows", () => {
  it("um cartão novo avisa uma vez, com o título do cartão e nada do conteúdo", () => {
    const empty = base();
    const card = { id: "a1", kind: "approval" as const, title: "Limpar a fila da HP", detail: "segredo.txt", status: "pending" as const };
    const waiting = { ...empty, runs: [run({ status: "waiting", wait: { kind: "approval", messageId: "a1" }, messages: [card] })] };
    const seen = new Set<string>();
    const first = noticesBetween({ ...empty, runs: [run({})] }, waiting, seen);
    expect(first).toEqual([{ runId: "r1", title: "Limpar a fila da HP", body: "O OpenDoo espera a sua confirmação" }]);
    expect(noticesBetween(waiting, waiting, seen)).toEqual([]);
  });

  it("terminar ou falhar avisa com o título da conversa; cancelar não", () => {
    const empty = base();
    const before = { ...empty, runs: [run({})] };
    expect(noticesBetween(before, { ...empty, runs: [run({ status: "done" })] }, new Set())).toEqual([{ runId: "r1", title: "Limpar a fila", body: "Terminou" }]);
    expect(noticesBetween(before, { ...empty, runs: [run({ status: "failed" })] }, new Set())[0]?.body).toBe("Não terminou");
    expect(noticesBetween(before, { ...empty, runs: [run({ status: "cancelled" })] }, new Set())).toEqual([]);
  });
});
