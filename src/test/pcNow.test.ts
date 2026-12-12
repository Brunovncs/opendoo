import { afterEach, describe, expect, it } from "vitest";
import type { McpSpec } from "@/agent/bridge";
import { errorEntry } from "@/agent/control";
import { stopMcp } from "@/agent/mcps";
import { readPcNow } from "@/agent/pcNow";
import { setPort } from "@/agent/port";
import { href, parse } from "@/lib/router";
import { gate } from "@/state/metering";
import { store } from "@/state/storeRef";

const text = (value: unknown) => ({ content: [{ type: "text", text: JSON.stringify(value) }] });

let restore: (() => void) | null = null;

afterEach(async () => {
  restore?.();
  restore = null;
  await stopMcp("pc-doctor");
});

describe("ver o PC sem IA", () => {
  it("chama só as três leituras do OpenDoo e deixa de fora as teclas que pediriam uma IA", async () => {
    const started: McpSpec[] = [];
    const calls: string[] = [];
    restore = setPort({
      mcpStart: async spec => {
        started.push(spec);
        return { tools: [], instructions: null, serverName: "pc", serverVersion: "1", ms: 1, firstRun: false };
      },
      mcpCall: async (_id, name) => {
        calls.push(name);
        if (name === "pc_overview") return text({ sistema: "Windows 11", memoria_total_gb: 16, memoria_em_uso_gb: 8, memoria_em_uso_pct: 50, discos: [{ unidade: "C:\\", livre_gb: 20, total_gb: 500, livre_pct: 4 }] });
        if (name === "pc_stability") return { ...text("wevtutil falhou"), isError: true };
        return text({ total: 3, programas: [] });
      },
    });
    const parts = await readPcNow();
    expect(started).toEqual([expect.objectContaining({ id: "pc-doctor", builtin: "pc" })]);
    expect(calls.sort()).toEqual(["pc_overview", "pc_stability", "pc_startup"]);
    const visuals = parts.flatMap(p => p.visuals);
    expect(visuals.some(v => v.type === "meters")).toBe(true);
    expect(visuals.some(v => ["next", "steps", "found", "choice"].includes(v.type))).toBe(false);
    expect(parts.find(p => p.tool === "pc_stability")?.error).toBeTruthy();
  });

  it("sem IA, o cartão de bloqueio oferece o panorama do PC", () => {
    const check = gate({ ...store().get().connection, mode: null });
    expect(check.ok).toBe(false);
    if (!check.ok) expect(check.limit.pcNow).toBe(true);
  });

  it("a tela tem endereço próprio", () => {
    expect(parse(href({ name: "pc" }))).toEqual({ name: "pc" });
  });
});

describe("erro que nenhuma regra reconhece", () => {
  it("vira uma frase humana com tentar de novo, e a linha crua fica para os detalhes", () => {
    const entry = errorEntry("run-x", "O Codex não conseguiu continuar", new Error("stream ended unexpectedly: connection reset by peer (os error 10054)\n    at foo (bar.js:1)"));
    expect(entry).toMatchObject({ kind: "error", fix: { kind: "retry" }, raw: "stream ended unexpectedly: connection reset by peer (os error 10054)" });
    if (entry.kind === "error") expect(entry.detail).toMatch(/não reconheceu o motivo/);
  });

  it("um erro reconhecido continua com o texto e o botão próprios", () => {
    const entry = errorEntry("run-x", "Falhou", new Error("HTTP 429 Too Many Requests"));
    expect(entry).not.toHaveProperty("raw");
    if (entry.kind === "error") expect(entry.detail).toMatch(/limite de uso/);
  });
});
