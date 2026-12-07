import { describe, expect, it } from "vitest";
import { mcpToolOf, mcpTrace } from "@/agent/agentRunner";
import { appliedFrom } from "@/agent/choice";
import { agenticdiskVisuals } from "@/agent/visuals/fromAgenticdisk";
import { mcpVisuals } from "@/agent/visuals/fromTools";
import type { ChoiceVisual } from "@/data/types";
import type { RunMessage } from "@/state/types";

// O formato de um pc_plan de espaço de verdade (agenticdisk 0.1.1), sem caminhos nem scripts.
const spacePlan = {
  tool: "agenticdisk",
  command: "plan",
  goal: "space",
  plan: "space-acda74fe",
  actions: [
    { admin: true, consent: "cache", id: "a1", runs: "script", safety: "caution", size: "21.4G", title: "Docker Desktop data disk (images, containers, build cache, volumes)", undo: "none" },
    { consent: "cache", id: "a3", reclaim: "11.1G", runs: "agenticdisk", safety: "caution", title: "Hugging Face models and datasets", undo: "not needed: regenerates" },
    { consent: "cache", id: "a5", reclaim: "6.6G", runs: "script", safety: "safe", title: "npm package cache", undo: "none" },
    { consent: "cache", id: "a7", reclaim: "2.4G", runs: "agenticdisk", safety: "safe", title: "Go build cache", undo: "not needed: regenerates" },
    { consent: "user_data", id: "a15", reclaim: "765M", runs: "script", safety: "manual", title: "Recycle Bin", undo: "see note" },
    { consent: "evidence", id: "a18", reclaim: "87.2M", runs: "agenticdisk", safety: "safe", title: "Application crash dumps", undo: "not needed: regenerates" },
  ],
  advice: [
    { finding: "cleanup.win.downloads", severity: "medium", size: "10.5G", title: "User Downloads folder" },
    { finding: "x", severity: "low", title: "Something without a size" },
  ],
  questions: [{ about: ["a15"], ask: "Recycle Bin: these are your files." }],
};

const choiceOf = (plan: Record<string, unknown>) => agenticdiskVisuals("pc_plan", plan).find((v): v is ChoiceVisual => v.type === "choice");

describe("bloco de escolha do plano", () => {
  it("espaço vira blocos em três grupos, com só o seguro marcado", () => {
    const choice = choiceOf(spacePlan)!;
    expect(choice.layout).toBe("tiles");
    expect(choice).toMatchObject({ source: "agenticdisk", planId: "space-acda74fe" });
    expect(choice.groups.map(g => g.tone)).toEqual(["success", "warning", "accent"]);
    const [safe, caution, yours] = choice.groups;
    expect(safe?.items.map(i => i.id)).toEqual(["a5", "a7"]);
    expect(safe?.items.every(i => i.checked)).toBe(true);
    expect(caution?.items.map(i => i.id)).toEqual(["a1", "a3"]);
    expect(caution?.items.some(i => i.checked)).toBe(false);
    // Arquivos da pessoa e evidência nunca vêm marcados, mesmo "safe".
    expect(yours?.items.map(i => [i.id, i.checked])).toEqual([["a15", false], ["a18", false]]);
    expect(yours?.info).toEqual([expect.objectContaining({ gb: 10.5 })]);
  });

  it("o disco virtual mostra 'até', e o que roda por script ou administrador fica marcado", () => {
    const items = choiceOf(spacePlan)!.groups.flatMap(g => g.items);
    const docker = items.find(i => i.id === "a1")!;
    expect(docker).toMatchObject({ gb: 21.4, upTo: true, admin: true, script: true });
    expect(items.find(i => i.id === "a5")).toMatchObject({ script: true, gb: 6.6 });
    expect(items.find(i => i.id === "a7")!.script).toBeUndefined();
  });

  it("outros objetivos viram lista agrupada pelo tipo de ajuste", () => {
    const choice = choiceOf({
      goal: "privacy",
      plan: "privacy-1",
      actions: [{ id: "a1", title: "Advertising ID is on", safety: "safe", consent: "setting", undo: "journaled" }],
      advice: [],
    })!;
    expect(choice.layout).toBe("list");
    expect(choice.groups[0]?.items[0]).toMatchObject({ id: "a1", checked: true });
  });

  it("o que vale para quase todas as linhas vai para a legenda e só a exceção fala", () => {
    const choice = choiceOf({
      goal: "privacy",
      plan: "privacy-2",
      actions: [
        { id: "a1", title: "Advertising ID is on", safety: "safe", consent: "setting", undo: "journaled" },
        { id: "a2", title: "Advertising ID is on (policy)", safety: "safe", consent: "setting", undo: "journaled" },
        { id: "a3", title: "Advertising ID is on (machine)", safety: "caution", consent: "setting", undo: "none" },
      ],
      advice: [],
    })!;
    const group = choice.groups.find(g => g.items.length === 3)!;
    expect(group.hint).toBeTruthy();
    expect(group.items.filter(i => i.meta).map(i => i.id)).toEqual(["a3"]);
    expect(group.items.filter(i => i.badge).map(i => i.id)).toEqual(["a3"]);
  });

  it("um plano sem ações não vira bloco", () => {
    expect(choiceOf({ goal: "space", plan: "space-x", actions: [] })).toBeUndefined();
  });
});

const step = (name: string, args: Record<string, unknown>, result: unknown, mcpId = "agenticdisk"): RunMessage => ({ id: name, kind: "step", label: name, status: "done", tool: { name, args, result, source: "mcp", mcpId } });
const plan = (id: string): ChoiceVisual => ({ type: "choice", source: "agenticdisk", planId: id, goal: "space", layout: "tiles", groups: [] });

// O formato do files_scan (src-tauri/src/tools.rs), com caminhos inventados.
const scan = {
  pastas: [{ pasta: "Downloads", caminho: "~\\Downloads", tamanho_gb: 12.4, arquivos: 300, so_na_nuvem_gb: 0, contagem_parcial: false }],
  maiores_arquivos: [
    { arquivo: "~\\Videos\\viagem.mp4", tamanho_gb: 3.2, dias_sem_mudar: 400 },
    { arquivo: "~\\Downloads\\jogo-setup.exe", tamanho_gb: 1.1, dias_sem_mudar: 200 },
  ],
  instaladores_antigos_em_downloads: {
    quantidade: 2,
    tamanho_gb: 1.3,
    arquivos: [
      { caminho: "~\\Downloads\\jogo-setup.exe", tamanho_mb: 1126.4, modificado: "2026-05-01" },
      { caminho: "~\\Downloads\\fotos.zip", tamanho_mb: 204.8, modificado: "2026-01-10" },
    ],
  },
};
const fileChoiceOf = () => mcpVisuals("file-scout", "files_scan", scan).find((v): v is ChoiceVisual => v.type === "choice")!;

describe("bloco de arquivos do files_scan", () => {
  it("instaladores e maiores arquivos viram blocos; só exe e msi vêm marcados", () => {
    const choice = fileChoiceOf();
    expect(choice).toMatchObject({ source: "files", kind: "recycle", mcpId: "file-scout", layout: "tiles" });
    const [installers, big] = choice.groups;
    expect(installers?.items.map(i => [i.label, i.checked])).toEqual([["jogo-setup.exe", true], ["fotos.zip", false]]);
    // O instalador que também é um dos maiores arquivos aparece uma vez só.
    expect(big?.items.map(i => i.id)).toEqual(["~\\Videos\\viagem.mp4"]);
    expect(big).toMatchObject({ personal: true, items: [{ checked: false }] });
  });

  it("fecha com o que o files_to_recycle_bin moveu, e o resultado vira veredito", () => {
    const moved = { movidos: ["~\\Downloads\\jogo-setup.exe"], quantidade_movida: 1, liberado_mb: 1126.4, falhas: [] };
    const messages = [step("files_to_recycle_bin", { arquivos: ["~\\Downloads\\jogo-setup.exe"] }, moved, "file-scout")];
    expect(appliedFrom(messages, fileChoiceOf())?.ids).toEqual(["~\\Downloads\\jogo-setup.exe"]);
    expect(appliedFrom([], fileChoiceOf())).toBeNull();
    expect(mcpVisuals("file-scout", "files_to_recycle_bin", moved)).toMatchObject([{ type: "verdict", tone: "success" }]);
  });
});

describe("appliedFrom", () => {
  it("acha os ids aplicados pela prévia do mesmo token", () => {
    const messages = [
      step("pc_preview", { plan: "space-acda74fe", actions: ["a5", "a7"] }, { plan: "space-acda74fe", token: "t1" }),
      step("pc_apply", { token: "t1" }, { plan: "space-acda74fe", status: "applied", freed: "2.4G" }),
    ];
    expect(appliedFrom(messages, plan("space-acda74fe"))?.ids).toEqual(["a5", "a7"]);
    expect(appliedFrom(messages, plan("outro-plano"))).toBeNull();
  });

  it("uma prévia sem aplicação não fecha o bloco", () => {
    expect(appliedFrom([step("pc_preview", { plan: "p", actions: ["a1"] }, { plan: "p", token: "t" })], plan("p"))).toBeNull();
  });
});

describe("resultados de MCP vindos dos agentes", () => {
  it("reconhece o nome qualificado e o título dos agentes ACP", () => {
    expect(mcpToolOf("mcp__agenticdisk__pc_plan")).toEqual({ mcpId: "agenticdisk", tool: "pc_plan" });
    expect(mcpToolOf("pc_plan (agenticdisk MCP Server)")).toEqual({ mcpId: "agenticdisk", tool: "pc_plan" });
    expect(mcpToolOf("mcp_file-scout_files_scan")).toEqual({ mcpId: "file-scout", tool: "files_scan" });
    expect(mcpToolOf("mcp__desconhecido__pc_plan")).toBeNull();
    expect(mcpToolOf("Read file")).toBeNull();
  });

  it("o plano de um agente vira o mesmo bloco, com ou sem o envelope do MCP", () => {
    const text = JSON.stringify(spacePlan);
    const direct = mcpTrace("mcp__agenticdisk__pc_plan", text);
    const wrapped = mcpTrace("pc_plan", JSON.stringify({ content: [{ type: "text", text }] }));
    for (const trace of [direct, wrapped]) {
      expect(trace?.mcpId).toBe("agenticdisk");
      expect(trace?.visuals?.[0]?.type).toBe("choice");
    }
  });

  it("no Antigravity o título é uma frase do agente: o resultado se reconhece pelo formato", () => {
    const text = JSON.stringify(scan);
    for (const output of [text, JSON.stringify({ content: [{ type: "text", text }] }), JSON.stringify({ output: text })]) {
      const trace = mcpTrace("Análise de espaço das pastas", output);
      expect(trace).toMatchObject({ mcpId: "file-scout", name: "files_scan" });
      expect(trace?.visuals?.some(v => v.type === "choice")).toBe(true);
    }
    expect(mcpTrace(undefined, JSON.stringify(spacePlan))).toMatchObject({ mcpId: "agenticdisk", name: "pc_plan" });
  });

  it("sem resultado reconhecível, nada muda no passo", () => {
    expect(mcpTrace("mcp__agenticdisk__pc_plan", "não é json")).toBeNull();
    expect(mcpTrace(undefined, "{}")).toBeNull();
  });
});
