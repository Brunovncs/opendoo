import { beforeEach, describe, expect, it } from "vitest";
import { write } from "@/state/persist";
import { initialState, load } from "@/state/reducer";
import { migrate, migrations, SCHEMA_VERSION, STORAGE_KEY } from "@/state/storage";
import { storageKeys } from "@/state/storageKeys";

const memory = new Map<string, string>();
const storage = {
  get length() {
    return memory.size;
  },
  key: (i: number) => [...memory.keys()][i] ?? null,
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => void memory.set(key, value),
  removeItem: (key: string) => void memory.delete(key),
  clear: () => memory.clear(),
} as Storage;

beforeEach(() => {
  memory.clear();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
});

describe("versão do formato salvo", () => {
  it("toda versão abaixo da atual tem a sua migração", () => {
    for (let v = 1; v < SCHEMA_VERSION; v++) expect(typeof migrations[v]).toBe("function");
  });

  it("1 -> 2: sem número é a 1, e o formato continua o mesmo", () => {
    const v1 = { favorites: ["golpe"], runIds: [] };
    expect(migrate(v1)).toEqual({ saved: v1, newer: null });
    expect(migrate({ ...v1, schema: 2 })).toEqual({ saved: { ...v1, schema: 2 }, newer: null });
  });

  it("um número maior que o conhecido abre o que dá para ler e diz de que versão veio", () => {
    memory.set(STORAGE_KEY, JSON.stringify({ schema: SCHEMA_VERSION + 1, settings: { name: "Ana" }, campoNovo: { x: 1 } }));
    const loaded = load();
    expect(loaded.newer).toBe(SCHEMA_VERSION + 1);
    expect(loaded.state.settings.name).toBe("Ana");
  });

  it("vindo de uma versão mais nova, nada é gravado por cima", () => {
    const saved = JSON.stringify({ schema: SCHEMA_VERSION + 1, settings: { name: "Ana" } });
    memory.set(STORAGE_KEY, saved);
    expect(write(storage, { ...initialState, settings: { ...initialState.settings, name: "Outro" } })).toBe(false);
    expect(memory.get(STORAGE_KEY)).toBe(saved);
  });
});

const withoutComments = (code: string) => code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

describe("chaves do localStorage", () => {
  it("todas ficam em storageKeys.ts: ninguém escreve o nome à mão", () => {
    const sources = import.meta.glob(["/src/**/*.{ts,tsx}", "!/src/test/**", "!/src/state/storageKeys.ts", "!/src/bindings/**"], { query: "?raw", import: "default", eager: true });
    const literal = /["'`](?:opendoo|doable):[\w-]/;
    const offenders = Object.entries(sources)
      .filter(([, text]) => literal.test(withoutComments(text as string)))
      .map(([path]) => path);
    expect(offenders).toEqual([]);
    expect(Object.values(storageKeys).every(key => key.startsWith("opendoo:"))).toBe(true);
  });
});
