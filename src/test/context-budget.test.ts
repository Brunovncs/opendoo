import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { actionHistory } from "@/agent/modelRunner";
import { toolsForAction } from "@/agent/tools";
import { actions } from "@/data/catalog";
import baseline from "./context-budget.json";

/** Catraca: subir ou descer falha; a mensagem traz o JSON novo para colar em context-budget.json. */
function measure(): Record<string, number> {
  const sizes: Record<string, number> = {};
  for (const action of actions) {
    const history = actionHistory(action).reduce((n, m) => n + ("content" in m && typeof m.content === "string" ? m.content.length : 0), 0);
    sizes[action.id] = history + JSON.stringify(toolsForAction(action, []).defs).length;
  }
  sizes["*pior caso"] = Math.max(...Object.values(sizes));
  return sizes;
}

describe("orçamento de contexto por ação", () => {
  // O prompt traz a data de hoje: um dia com dois dígitos somaria um caractere a todas as ações.
  beforeAll(() => vi.setSystemTime(new Date("2026-12-08T12:00:00Z")));
  afterAll(() => vi.useRealTimers());

  it("nenhuma ação passa do número gravado, e o ganho fica gravado", () => {
    const now = measure();
    const saved = baseline as Record<string, number>;
    const grew = Object.keys(now).filter(id => saved[id] === undefined || (now[id] ?? 0) > saved[id]);
    const shrank = Object.keys(now).filter(id => saved[id] !== undefined && (now[id] ?? 0) < saved[id]);
    const gone = Object.keys(saved).filter(id => now[id] === undefined);
    const json = JSON.stringify(Object.fromEntries(Object.keys(now).sort().map(id => [id, now[id]])), null, 2);
    expect(grew, `Contexto maior em: ${grew.join(", ")}. Se for de propósito, grave:\n${json}`).toEqual([]);
    expect([...shrank, ...gone], `Contexto menor (ou ação removida) em: ${[...shrank, ...gone].join(", ")}. Grave o ganho:\n${json}`).toEqual([]);
  });
});
