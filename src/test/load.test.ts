import { beforeEach, describe, expect, it } from "vitest";
import { initialState, load, STORAGE_KEY } from "@/state/reducer";

const memory = new Map<string, string>();

beforeEach(() => {
  memory.clear();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => void memory.set(key, value),
      removeItem: (key: string) => void memory.delete(key),
    },
  });
});

describe("load", () => {
  it("sem nada salvo, começa do estado inicial", () => {
    expect(load()).toEqual({ state: initialState, damaged: null });
  });

  it("um campo corrompido volta ao padrão sem levar os outros junto", () => {
    memory.set(STORAGE_KEY, JSON.stringify({ installed: { golpe: { enabled: true } }, favorites: ["golpe"], customCategories: "quebrado" }));
    const { state, damaged } = load();
    expect(state.favorites).toEqual(["golpe"]);
    expect(state.customCategories).toEqual(initialState.customCategories);
    expect(damaged?.fields).toContain("customCategories");
  });

  it("a barra lateral recolhida volta recolhida; sem o campo, ou com outro tipo, começa aberta", () => {
    memory.set(STORAGE_KEY, JSON.stringify({ settings: { sidebarCollapsed: true } }));
    expect(load().state.settings.sidebarCollapsed).toBe(true);
    memory.set(STORAGE_KEY, JSON.stringify({ settings: { sidebarCollapsed: "sim" } }));
    expect(load().state.settings.sidebarCollapsed).toBe(false);
    memory.set(STORAGE_KEY, JSON.stringify({ settings: { name: "Ana" } }));
    expect(load().state.settings.sidebarCollapsed).toBe(false);
  });

  it("JSON quebrado guarda o texto bruto para a cópia de segurança", () => {
    memory.set(STORAGE_KEY, "{quebrado");
    const { state, damaged } = load();
    expect(state).toBe(initialState);
    expect(damaged).toEqual({ raw: "{quebrado", fields: ["tudo"] });
  });

  it("liberações de uma conversa não sobrevivem a reabrir o app", () => {
    const run = { id: "r1", title: "Teste", startedAt: 1, status: "done", messages: [], engine: "agent", agent: { id: "codex" }, trust: { all: true } };
    memory.set(STORAGE_KEY, JSON.stringify({ runs: [run] }));
    const saved = load().state.runs[0] as unknown as Record<string, unknown>;
    expect(saved.id).toBe("r1");
    expect(saved.trust).toBeUndefined();
  });
});

describe("compact", () => {
  it("corta resultados grandes das conversas antigas, mas não o registro do que foi aplicado", async () => {
    const { compact } = await import("@/state/persist");
    const big = { movidos: Array.from({ length: 200 }, (_, i) => ({ de: `C:/Downloads/foto${i}.jpg`, para: `C:/Imagens/foto${i}.jpg` })) };
    const step = (id: string, name: string) => ({ id, kind: "step" as const, label: name, status: "done" as const, tool: { name, args: {}, result: big, source: "mcp" as const } });
    const run = { id: "r", actionId: null, title: "", startedAt: 0, status: "done" as const, via: "", costNote: "", engine: "agent" as const, agent: { id: "codex" as const }, messages: [step("a", "files_organize"), step("b", "files_move")] };
    const [kept] = compact({ ...initialState, runs: [run] }, { recent: 0, limit: 2_000 }, Infinity).runs;
    const result = (i: number) => (kept!.messages[i] as { tool: { result: unknown } }).tool.result;
    expect(typeof result(0)).toBe("string");
    expect(result(1)).toBe(big);
  });
});
