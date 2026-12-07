import { describe, expect, it } from "vitest";
import { actionHistory } from "@/agent/modelRunner";
import { toolsForAction } from "@/agent/tools";
import { actions } from "@/data/catalog";
import baseline from "./context-budget.json";

/**
 * Catraca do tamanho do contexto: o que o modelo recebe na primeira volta de cada ação (instruções, pedido e as
 * definições das ferramentas, com nenhum MCP rodando ainda), em caracteres, em pt-BR. As ferramentas dos MCPs
 * embutidos vêm do Rust quando eles sobem e ficam fora desta conta.
 *
 * Subiu: o teste falha (diminua, ou suba o número de propósito no JSON). Desceu: também falha, para gravar o ganho e
 * ele não se perder. A mensagem traz o JSON novo inteiro, para colar em src/test/context-budget.json.
 */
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
