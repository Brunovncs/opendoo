import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openHistory } from "@/agent/history";
import { storageWarning, write } from "@/state/persist";
import { initialState, load } from "@/state/reducer";
import { historyStore, onHistoryFilesFailed, runKey, setHistoryStore, STORAGE_KEY } from "@/state/storage";
import type { AppState, Run } from "@/state/types";

const memory = new Map<string, string>();
const disk = new Map<string, string>();
let failNext = 0;
let quota = Infinity;

const used = () => [...memory].reduce((n, [k, v]) => n + k.length + v.length, 0);

const local = {
  get length() {
    return memory.size;
  },
  key: (i: number) => [...memory.keys()][i] ?? null,
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => {
    const before = memory.get(key);
    if (used() - (before === undefined ? 0 : key.length + before.length) + key.length + value.length > quota) throw new DOMException("cheio", "QuotaExceededError");
    memory.set(key, value);
  },
  removeItem: (key: string) => void memory.delete(key),
};

/** O Rust de mentira: um Map no lugar da pasta history\runs. */
const io = {
  load: async () => Object.fromEntries(disk),
  write: async (put: Record<string, string>, remove: string[]) => {
    if (failNext > 0) {
      failNext--;
      throw new Error("disco cheio");
    }
    for (const [id, text] of Object.entries(put)) disk.set(id, text);
    for (const id of remove) disk.delete(id);
  },
};

beforeEach(() => {
  memory.clear();
  disk.clear();
  failNext = 0;
  quota = Infinity;
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: local });
});
afterEach(() => setHistoryStore(null));

let n = 0;
const run = (id: string, title = `Conversa ${id}`): Run => ({ id, actionId: null, title, startedAt: ++n, status: "done", via: "", costNote: "", engine: "agent", agent: { id: "codex" }, messages: [] });
const stateWith = (runs: Run[]): AppState => ({ ...initialState, runs });

/** Como uma versão anterior gravava: o índice na chave principal e cada conversa na sua chave. */
function savedByOldVersion(runs: Run[]) {
  memory.set(STORAGE_KEY, JSON.stringify({ schema: 2, ...initialState, runs: undefined, runIds: runs.map(r => r.id) }));
  for (const r of runs) memory.set(runKey(r.id), JSON.stringify(r));
}

describe("histórico em arquivos (decisão 41)", () => {
  it("na primeira abertura, as conversas vão para os arquivos, são conferidas e continuam no localStorage", async () => {
    const runs = [run("a"), run("b")];
    savedByOldVersion(runs);
    const store = await openHistory(io, local);
    expect(store).not.toBeNull();
    expect(historyStore()).toBe(store);
    expect([...disk.keys()].sort()).toEqual(["a", "b"]);
    expect(memory.has(runKey("a")) && memory.has(runKey("b"))).toBe(true);
    expect(load().state.runs.map(r => r.id).sort()).toEqual(["a", "b"]);
  });

  it("se a leitura de volta não bate, fica tudo no localStorage, como antes", async () => {
    savedByOldVersion([run("a")]);
    const store = await openHistory({ ...io, write: async put => void Object.keys(put).forEach(id => disk.set(id, "torto")) }, local);
    expect(store).toBeNull();
    expect(historyStore()).toBe(localStorage);
    expect(load().state.runs.map(r => r.id)).toEqual(["a"]);
  });

  it("sem a pasta (o Rust falhou), o app abre com o localStorage", async () => {
    savedByOldVersion([run("a")]);
    expect(await openHistory({ ...io, load: async () => Promise.reject(new Error("sem acesso")) }, local)).toBeNull();
    expect(load().state.runs.map(r => r.id)).toEqual(["a"]);
  });

  it("depois de aberto, conversas novas vão só para os arquivos, e a chave principal fica no localStorage", async () => {
    const store = (await openHistory(io, local))!;
    const fresh = [run("n1"), run("n2")];
    expect(write(store, stateWith(fresh))).toBe(true);
    await store.flush();
    expect([...disk.keys()].sort()).toEqual(["n1", "n2"]);
    expect(memory.has(runKey("n1"))).toBe(false);
    expect(JSON.parse(memory.get(STORAGE_KEY)!).runIds).toEqual(["n1", "n2"]);
    setHistoryStore(null);
    await openHistory(io, local);
    expect(load().state.runs.map(r => r.title)).toEqual(["Conversa n1", "Conversa n2"]);
  });

  it("apagar uma conversa apaga o arquivo e a cópia antiga: ela não volta na próxima abertura", async () => {
    savedByOldVersion([run("a"), run("b")]);
    const store = (await openHistory(io, local))!;
    write(store, stateWith(load().state.runs.filter(r => r.id === "b")));
    await store.flush();
    expect([...disk.keys()]).toEqual(["b"]);
    expect(memory.has(runKey("a"))).toBe(false);
    setHistoryStore(null);
    await openHistory(io, local);
    expect(load().state.runs.map(r => r.id)).toEqual(["b"]);
  });

  it("uma conversa feita numa versão anterior (depois de voltar) entra nos arquivos na abertura seguinte", async () => {
    savedByOldVersion([run("a")]);
    await openHistory(io, local);
    setHistoryStore(null);
    memory.set(runKey("velha"), JSON.stringify(run("velha")));
    await openHistory(io, local);
    expect(disk.has("velha")).toBe(true);
    expect(load().state.runs.map(r => r.id).sort()).toEqual(["a", "velha"]);
  });

  it("uma gravação que falhou avisa na barra lateral e vai de novo na próxima", async () => {
    let failed = 0;
    const stop = onHistoryFilesFailed(() => failed++);
    const store = (await openHistory(io, local))!;
    failNext = 1;
    write(store, stateWith([run("f1")]));
    await store.flush();
    stop();
    expect(failed).toBe(1);
    expect(storageWarning()).toMatch(/não conseguiu guardar/);
    expect(disk.has("f1")).toBe(false);
    await store.flush();
    expect(disk.get("f1")).toContain("Conversa f1");
  });

  it("sem espaço no localStorage, as cópias antigas já conferidas saem antes de faltar para a chave principal", async () => {
    const runs = Array.from({ length: 5 }, (_, i) => ({ ...run(`q${i}`), messages: [{ id: "m", kind: "agent", text: "x".repeat(2_000) }] }) as Run);
    savedByOldVersion(runs);
    const store = (await openHistory(io, local))!;
    quota = used() + 200;
    expect(write(store, { ...stateWith(load().state.runs), settings: { ...initialState.settings, name: "y".repeat(500) } })).toBe(true);
    expect(JSON.parse(memory.get(STORAGE_KEY)!).settings.name).toHaveLength(500);
    expect(runs.some(r => memory.has(runKey(r.id)))).toBe(false);
    expect(disk.size).toBe(5);
  });
});
