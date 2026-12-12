import { beforeEach, describe, expect, it } from "vitest";
import type { ChoiceVisual } from "@/data/types";
import { MIN_RUNS, storageWarning, write } from "@/state/persist";
import { initialState, load, migrateVisual, reducer } from "@/state/reducer";
import { runKey, STORAGE_KEY } from "@/state/storage";
import type { AppState, Run, RunMessage } from "@/state/types";

const memory = new Map<string, string>();
const sets: string[] = [];

const storage = {
  get length() {
    return memory.size;
  },
  key: (i: number) => [...memory.keys()][i] ?? null,
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => {
    sets.push(key);
    memory.set(key, value);
  },
  removeItem: (key: string) => void memory.delete(key),
  clear: () => memory.clear(),
} as Storage;

beforeEach(() => {
  memory.clear();
  sets.length = 0;
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
});

const run = (id: string, messages: RunMessage[] = []): Run => ({
  id,
  actionId: null,
  title: `Conversa ${id}`,
  startedAt: 1,
  status: "done",
  via: "",
  costNote: "",
  engine: "agent",
  agent: { id: "codex" },
  messages,
});

const text = (id: string, content: string): RunMessage => ({ id, kind: "agent", text: content }) as RunMessage;
const stateWith = (runs: Run[]): AppState => ({ ...initialState, runs });
const toolStep = (id: string, result: string): RunMessage => ({ id, kind: "step", label: id, status: "done", tool: { name: "pc_overview", args: {}, result, source: "mcp", mcpId: "pc-doctor" } });

const used = () => [...memory].reduce((n, [k, v]) => n + k.length + v.length, 0);

function withQuota(quota: number): Storage {
  const limited = {
    ...storage,
    get length() {
      return memory.size;
    },
    setItem: (key: string, value: string) => {
      const before = memory.get(key);
      if (used() - (before === undefined ? 0 : key.length + before.length) + key.length + value.length > quota) throw new DOMException("cheio", "QuotaExceededError");
      memory.set(key, value);
    },
  } as Storage;
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: limited });
  return limited;
}

describe("gravação por conversa (T5)", () => {
  it("cada conversa vai para a sua chave e a principal guarda só a ordem", () => {
    expect(write(storage, stateWith([run("a"), run("b")]))).toBe(true);
    const base = JSON.parse(memory.get(STORAGE_KEY)!);
    expect(base.runs).toBeUndefined();
    expect(base.runIds).toEqual(["a", "b"]);
    expect(JSON.parse(memory.get(runKey("a"))!).title).toBe("Conversa a");
  });

  it("uma mudança numa conversa reescreve só ela", () => {
    const a = run("c1");
    const b = run("c2");
    write(storage, stateWith([a, b]));
    sets.length = 0;
    write(storage, stateWith([a, { ...b, messages: [text("m", "oi")] }]));
    expect(sets).toEqual([runKey("c2")]);
  });

  it("a conversa que sai do estado sai do armazenamento", () => {
    const a = run("d1");
    write(storage, stateWith([a, run("d2")]));
    write(storage, stateWith([a]));
    expect(memory.has(runKey("d2"))).toBe(false);
    expect(JSON.parse(memory.get(STORAGE_KEY)!).runIds).toEqual(["d1"]);
  });

  it("lê o formato novo de volta", () => {
    write(storage, stateWith([run("e1", [text("m", "oi")])]));
    const { state, damaged } = load();
    expect(damaged).toBeNull();
    expect(state.runs.map(r => r.id)).toEqual(["e1"]);
    expect(state.runs[0]!.messages).toHaveLength(1);
  });

  it("lê o formato da 0.5.5 (tudo numa chave) e a próxima gravação passa para o novo", () => {
    memory.set(STORAGE_KEY, JSON.stringify({ favorites: [], runs: [run("old")] }));
    const { state, damaged } = load();
    expect(damaged).toBeNull();
    expect(state.runs.map(r => r.id)).toEqual(["old"]);
    write(storage, state);
    expect(JSON.parse(memory.get(STORAGE_KEY)!).runIds).toEqual(["old"]);
    expect(memory.has(runKey("old"))).toBe(true);
  });

  it("a 0.5.5 gravando por cima não apaga as conversas que estão nas chaves", () => {
    memory.set(runKey("novo"), JSON.stringify({ ...run("novo"), startedAt: 5 }));
    memory.set(STORAGE_KEY, JSON.stringify({ favorites: [], runs: [{ ...run("velho"), startedAt: 9 }] }));
    const { state, damaged } = load();
    expect(damaged).toBeNull();
    expect(state.runs.map(r => r.id)).toEqual(["velho", "novo"]);
    write(storage, state);
    expect(memory.has(runKey("novo"))).toBe(true);
    expect(JSON.parse(memory.get(STORAGE_KEY)!).runIds).toEqual(["velho", "novo"]);
  });

  it("uma conversa ilegível sai sozinha e vai para a cópia de segurança", () => {
    memory.set(STORAGE_KEY, JSON.stringify({ runIds: ["ok", "ruim", "sumiu"] }));
    memory.set(runKey("ok"), JSON.stringify(run("ok")));
    memory.set(runKey("ruim"), "{quebrado");
    const { state, damaged } = load();
    expect(state.runs.map(r => r.id)).toEqual(["ok"]);
    expect(damaged?.fields).toContain("runs");
    expect(JSON.parse(damaged!.raw!).conversas).toEqual({ ruim: "{quebrado" });
  });

  it("uma conversa que é JSON mas não dá para ler também vai para a cópia de segurança", () => {
    const odd = JSON.stringify({ ...run("estranha"), status: "de-outra-versao" });
    memory.set(STORAGE_KEY, JSON.stringify({ runIds: ["boa", "estranha"] }));
    memory.set(runKey("boa"), JSON.stringify(run("boa")));
    memory.set(runKey("estranha"), odd);
    const { state, damaged } = load();
    expect(state.runs.map(r => r.id)).toEqual(["boa"]);
    expect(JSON.parse(damaged!.raw!).conversas).toEqual({ estranha: odd });
  });

  it("a primeira gravação depois da 0.5.5 não apaga conversas quando o histórico ocupa mais da metade do espaço", () => {
    const old = Array.from({ length: 50 }, (_, i) => ({ ...run(`q${i}`, [text("m", "x".repeat(2_000))]), startedAt: 100 - i }));
    const blob = JSON.stringify({ favorites: [], runs: old });
    // Cabe o salvo antigo inteiro e mais um pouco, mas não duas cópias dele.
    const quota = Math.round(blob.length * 1.3);
    const limited = {
      ...storage,
      get length() {
        return memory.size;
      },
      setItem: (key: string, value: string) => {
        const before = memory.get(key);
        if (used() - (before === undefined ? 0 : key.length + before.length) + key.length + value.length > quota) throw new DOMException("cheio", "QuotaExceededError");
        memory.set(key, value);
      },
    } as Storage;
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: limited });
    memory.set(STORAGE_KEY, blob);
    const { state } = load();
    expect(write(limited, state)).toBe(true);
    expect(JSON.parse(memory.get(STORAGE_KEY)!).runIds).toHaveLength(50);
    expect(old.every(r => memory.has(runKey(r.id)))).toBe(true);
  });

  it("sem espaço, encurta os resultados antigos antes de tirar qualquer conversa, e avisa", () => {
    const runs = Array.from({ length: 30 }, (_, i) => run(`r${i}`, [toolStep(`s${i}`, "x".repeat(8_000))]));
    const limited = withQuota(60_000);
    expect(write(limited, stateWith(runs))).toBe(true);
    expect(JSON.parse(memory.get(STORAGE_KEY)!).runIds).toHaveLength(30);
    expect(memory.get(runKey("r29"))!.length).toBeLessThan(3_000);
    expect(storageWarning()).toMatch(/encurtados/);
  });

  it("quando nem assim cabe, guarda as mais recentes, nunca menos que o mínimo, e diz quantas", () => {
    const runs = Array.from({ length: 40 }, (_, i) => run(`r${i}`, [text("m", "y".repeat(3_000))]));
    const limited = withQuota(3_200 * (MIN_RUNS + 3));
    expect(write(limited, stateWith(runs))).toBe(true);
    const ids: string[] = JSON.parse(memory.get(STORAGE_KEY)!).runIds;
    expect(ids).toEqual(runs.slice(0, MIN_RUNS).map(r => r.id));
    expect(ids.every(id => memory.has(runKey(id)))).toBe(true);
    expect(storageWarning()).toMatch(new RegExp(`só as ${MIN_RUNS} conversas`));
  });

  it("se nem o mínimo cabe, não grava e não apaga o que já estava salvo", () => {
    const runs = Array.from({ length: MIN_RUNS }, (_, i) => run(`p${i}`, [text("m", "z".repeat(1_000))]));
    expect(write(storage, stateWith(runs))).toBe(true);
    const before = new Map(memory);
    const bigger = runs.map(r => ({ ...r, messages: [text("m", "z".repeat(9_000))] }));
    expect(write(withQuota(30_000), stateWith(bigger))).toBe(false);
    expect(JSON.parse(memory.get(STORAGE_KEY)!).runIds).toEqual(JSON.parse(before.get(STORAGE_KEY)!).runIds);
    expect(storageWarning()).toMatch(/Não sobrou espaço/);
  });

  it("execução barrada antiga vira engine none", () => {
    memory.set(STORAGE_KEY, JSON.stringify({ runs: [{ ...run("b"), status: "blocked", engine: "local", history: [] }] }));
    const saved = load().state.runs[0]!;
    expect(saved.engine).toBe("none");
    expect("history" in saved).toBe(false);
  });
});

describe("blocos de escolha salvos (T6)", () => {
  const body = { type: "choice", goal: "space", layout: "list", groups: [] } as const;

  it("o plano do agenticdisk vira source agenticdisk com planId", () => {
    const old = { ...body, mcpId: "agenticdisk", plan: "p-123" } as unknown as ChoiceVisual;
    expect(migrateVisual(old)).toEqual({ ...body, source: "agenticdisk", planId: "p-123" });
  });

  it("o bloco de arquivos leva o tipo pela ferramenta e o MCP pelo passo", () => {
    const organize = { ...body, mcpId: "file-scout", plan: "files_organize" } as unknown as ChoiceVisual;
    expect(migrateVisual(organize, "downloads-organizer")).toEqual({ ...body, source: "files", kind: "organize", mcpId: "downloads-organizer" });
    const backup = { ...body, mcpId: "file-scout", plan: "files_backup_plan" } as unknown as ChoiceVisual;
    expect(migrateVisual(backup, "backup-copier")).toMatchObject({ kind: "backup", mcpId: "backup-copier" });
    const recycle = { ...body, mcpId: "file-scout", plan: "files_scan" } as unknown as ChoiceVisual;
    expect(migrateVisual(recycle)).toMatchObject({ source: "files", kind: "recycle", mcpId: "file-scout" });
  });

  it("um bloco já no formato novo fica igual", () => {
    const current = { ...body, source: "agenticdisk", planId: "p" } as unknown as ChoiceVisual;
    expect(migrateVisual(current)).toBe(current);
  });

  it("a leitura migra os blocos dentro dos passos e das mensagens de visual", () => {
    const visual = { ...body, mcpId: "file-scout", plan: "files_organize" };
    const step = { id: "s", kind: "step", label: "", status: "done", tool: { name: "files_organize", mcpId: "downloads-organizer", args: "x", result: {}, source: "mcp", visuals: [visual] } };
    const message = { id: "v", kind: "visual", visual: { ...body, mcpId: "agenticdisk", plan: "p" } };
    memory.set(STORAGE_KEY, JSON.stringify({ runs: [run("v", [step, message] as unknown as RunMessage[])] }));
    const [s, v] = load().state.runs[0]!.messages as unknown as [{ tool: { args: unknown; visuals: ChoiceVisual[] } }, { visual: ChoiceVisual }];
    expect(s.tool.args).toEqual({});
    expect(s.tool.visuals[0]).toMatchObject({ source: "files", kind: "organize", mcpId: "downloads-organizer" });
    expect(v.visual).toMatchObject({ source: "agenticdisk", planId: "p" });
  });
});

describe("followUp (T14)", () => {
  const user = { id: "u", kind: "user", text: "e agora?" } as RunMessage;

  it("retoma, tira o aviso, junta a mensagem e o histórico numa ação só", () => {
    const local: Run = { ...run("f"), engine: "local", history: [], note: "parou" } as Run;
    const next = reducer(stateWith([local]), { type: "followUp", runId: "f", message: user, told: "e agora? (com regras)" }).runs[0]!;
    expect(next.status).toBe("running");
    expect(next.note).toBeUndefined();
    expect(next.messages).toEqual([user]);
    expect(next.engine === "local" && next.history).toEqual([{ role: "user", content: "e agora? (com regras)" }]);
  });

  it("num agente não há histórico para juntar", () => {
    const next = reducer(stateWith([run("g")]), { type: "followUp", runId: "g", message: user, told: "x" }).runs[0]!;
    expect(next.status).toBe("running");
    expect("history" in next).toBe(false);
  });

  it("uma conversa que não pode ser retomada fica igual", () => {
    const busy = { ...run("h"), status: "running" } as Run;
    const state = stateWith([busy]);
    expect(reducer(state, { type: "followUp", runId: "h", message: user, told: "x" }).runs[0]).toBe(busy);
  });
});
