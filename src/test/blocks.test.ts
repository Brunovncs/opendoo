import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { appliedFrom } from "@/agent/choice";
import { agenticdiskVisuals } from "@/agent/visuals/fromAgenticdisk";
import { chipName, undoMoves } from "@/agent/visuals/fromBuiltin";
import { drawsVisuals, mcpVisuals } from "@/agent/visuals/fromTools";
import { mcps } from "@/data/catalog";
import type { ChoiceVisual, Visual } from "@/data/types";
import { runOutcome } from "@/components/stepVisuals";
import type { Run, RunMessage } from "@/state/types";

// Data fixa: as linhas do tempo e as idades dos drivers contam a partir de "hoje".
const NOW = "2026-03-15T12:00:00.000Z";
beforeEach(() => vi.setSystemTime(NOW));
afterEach(() => vi.useRealTimers());

const of = <T extends Visual["type"]>(visuals: Visual[], type: T) => visuals.find((v): v is Extract<Visual, { type: T }> => v.type === type);
const step = (mcpId: string, name: string, result: unknown, args: Record<string, unknown> = {}): RunMessage => ({
  id: `s-${name}-${Math.random()}`,
  kind: "step",
  label: name,
  status: "done",
  tool: { name, args, source: "mcp", mcpId, result },
});

const ping = (router: unknown, fails = 0, dnsOk = true) => ({
  resultados: [
    { destino: "Cloudflare (1.1.1.1)", media_ms: 20, falhas: fails, tentativas: 4 },
    { destino: "Google (8.8.8.8)", media_ms: 24, falhas: fails, tentativas: 4 },
  ],
  roteador: router,
  nomes_de_sites: { site: "google.com", ok: dnsOk, ms: 40 },
});

describe("caminho até a internet", () => {
  it("tudo respondendo", () => {
    const path = of(mcpVisuals("net-probe", "net_ping", ping({ endereco: "192.168.0.1", respondeu: true, ms: 1 })), "path")!;
    expect(path.links).toEqual(["ok", "ok", "ok"]);
    expect(path.nodes).toHaveLength(4);
  });

  it("roteador que não responde ao teste com a internet funcionando não é falha", () => {
    const path = of(mcpVisuals("net-probe", "net_ping", ping({ endereco: "192.168.0.1", respondeu: false, ms: null })), "path")!;
    expect(path.links[0]).toBe("unknown");
  });

  it("sem roteador e sem internet, a falha fica no primeiro trecho", () => {
    const path = of(mcpVisuals("net-probe", "net_ping", ping({ endereco: "192.168.0.1", respondeu: false, ms: null }, 4, false)), "path")!;
    expect(path.links).toEqual(["bad", "bad", "bad"]);
  });
});

describe("velocidade", () => {
  it("compara com o plano e mostra quando o Wi-Fi é o limite", () => {
    const visuals = mcpVisuals("net-probe", "net_speedtest", { download_mbps: 90, upload_mbps: 40, latencia_ms: 12, variacao_ms: 3, contratado_mbps: 300, wifi_link_mbps: 144 });
    const verdict = of(visuals, "verdict")!;
    expect(verdict.tone).toBe("danger");
    expect(verdict.title).toContain("30%");
    const scale = of(visuals, "scale")!;
    expect(scale.items.map(i => i.value)).toEqual([300, 144, 90, 40]);
    expect(scale.items[1]?.tone).toBe("warning");
  });

  it("sem plano, só a medição", () => {
    const visuals = mcpVisuals("net-probe", "net_speedtest", { download_mbps: 90 });
    expect(of(visuals, "verdict")).toBeUndefined();
    expect(of(visuals, "scale")!.items).toHaveLength(1);
  });
});

describe("arquivo encontrado", () => {
  it("lista os achados com a Lixeira marcada e a pasta no idioma do app", () => {
    const found = of(
      mcpVisuals("file-finder", "files_find", {
        criterios: { palavras: ["orcamento", "reforma"] },
        resultados: [
          { arquivo: "~\\Documents\\Obra\\Orçamento reforma.xlsx", nome: "Orçamento reforma.xlsx", pasta: "~\\Documents\\Obra", modificado: "2025-03-02T10:00:00Z", tamanho_kb: 48, palavras_no_nome: 2, na_lixeira: false },
          { arquivo: "C:\\$Recycle.Bin\\S-1\\$Rabc.xlsx", nome: "orcamento.xlsx", pasta: "Lixeira", modificado: "2025-01-02T10:00:00Z", tamanho_kb: 20, palavras_no_nome: 1, na_lixeira: true, caminho_original: "~\\Desktop\\orcamento.xlsx" },
        ],
        total_encontrado: 2,
        pastas_procuradas: ["~\\Documents", "~\\Desktop"],
      }),
      "found",
    )!;
    expect(found.items[0]?.place).toBe("Documentos › Obra");
    expect(found.items[0]?.badge).toBeTruthy();
    expect(found.items[1]?.recycled).toBe(true);
    expect(found.items[1]?.place).toBe("Área de trabalho");
  });

  it("nada achado vira um veredito", () => {
    expect(of(mcpVisuals("file-finder", "files_find", { resultados: [], pastas_procuradas: ["~"] }), "verdict")).toBeTruthy();
  });
});

const downloads = {
  arquivos_soltos: 4,
  grupos: [
    { tipo: "documentos", nome: "Documentos", destino: "~\\Downloads\\Documentos", quantidade: 2, tamanho_mb: 3, extensoes: ["pdf"], arquivos: ["~\\Downloads\\a.pdf", "~\\Downloads\\b.pdf"] },
    { tipo: "instaladores", nome: "Instaladores", destino: "~\\Downloads\\Instaladores", quantidade: 2, tamanho_mb: 300, extensoes: ["exe"], arquivos: ["~\\Downloads\\x.exe", "~\\Downloads\\y.exe"], com_mais_de_90_dias: 1 },
  ],
};

describe("arrumar Downloads", () => {
  const choice = of(mcpVisuals("downloads-organizer", "files_organize", downloads), "choice") as ChoiceVisual;

  it("cada tipo é um bloco com os arquivos e a pasta de destino; instaladores desmarcados", () => {
    expect(choice).toMatchObject({ source: "files", kind: "organize", mcpId: "downloads-organizer" });
    const items = choice.groups.flatMap(g => g.items);
    expect(items.map(i => [i.id, i.checked])).toEqual([
      ["documentos", true],
      ["instaladores", false],
    ]);
    expect(items[0]?.files).toHaveLength(2);
    expect(items[0]?.to).toBe("~\\Downloads\\Documentos");
  });

  it("reconhece o que foi movido e o desfazer depois", () => {
    const move = { movidos: [{ de: "~\\Downloads\\a.pdf", para: "~\\Downloads\\Documentos\\a.pdf" }], quantidade_movida: 1, ja_estavam_la: 0, falhas: [] };
    const applied = appliedFrom([step("downloads-organizer", "files_move", move)], choice)!;
    expect(applied.ids).toEqual(["documentos"]);
    expect(applied.undone).toBeUndefined();
    expect(undoMoves(move)).toEqual([{ arquivo: "~\\Downloads\\Documentos\\a.pdf", pasta: "~\\Downloads" }]);
    const back = { movidos: [{ de: "~\\Downloads\\Documentos\\a.pdf", para: "~\\Downloads\\a.pdf" }], quantidade_movida: 1, ja_estavam_la: 0, falhas: [] };
    expect(appliedFrom([step("file-scout", "files_move", move), step("file-scout", "files_move", back)], choice)!.undone).toBe(true);
    expect(of(mcpVisuals("file-scout", "files_move", back), "verdict")!.title).toMatch(/volt/);
  });
});

describe("duplicados", () => {
  const found = {
    espaco_desperdicado_mb: 4,
    grupos: [
      {
        tamanho_mb: 2,
        arquivos: ["~\\Videos\\a.mp4", "~\\Downloads\\a.mp4", "~\\Desktop\\a (1).mp4"],
        manter: "~\\Videos\\a.mp4",
        sobras: ["~\\Downloads\\a.mp4", "~\\Desktop\\a (1).mp4"],
      },
    ],
  };

  it("oferece só as sobras, desmarcadas, e cada bloco diz qual cópia fica", () => {
    const choice = of(mcpVisuals("file-scout", "files_duplicates", found), "choice") as ChoiceVisual;
    expect(choice).toMatchObject({ source: "files", kind: "recycle", layout: "tiles" });
    const items = choice.groups.flatMap(g => g.items);
    expect(items.map(i => [i.id, i.checked, i.meta])).toEqual([
      ["~\\Downloads\\a.mp4", false, "~\\Downloads\\a.mp4"],
      ["~\\Desktop\\a (1).mp4", false, "~\\Desktop\\a (1).mp4"],
    ]);
    expect(items.every(i => i.stays === items[0]?.stays && (i.stays ?? "").startsWith("Fica a de "))).toBe(true);
  });

  it("sem sobras, nada para marcar", () => {
    expect(of(mcpVisuals("file-scout", "files_duplicates", { grupos: [], parcial: true }), "choice")).toBeUndefined();
  });
});

describe("backup", () => {
  const plan = {
    pastas: [
      { pasta: "Documents", caminho: "C:\\Users\\a\\Documents", tamanho_gb: 10, arquivos: 900, sugerida: true },
      { pasta: "Downloads", caminho: "C:\\Users\\a\\Downloads", tamanho_gb: 30, arquivos: 300, sugerida: false },
    ],
    discos: [{ unidade: "E:\\", nome: "HD", livre_gb: 12, total_gb: 500, removivel: true, do_windows: false }],
    destino: { caminho: "E:\\", existe: true, unidade: "E:\\", livre_gb: 12, total_gb: 500 },
    fora_das_pastas: [{ id: "navegador", item: "Senhas do navegador", detalhe: "Chrome", encontrado: true }],
  };

  it("pastas para marcar, com o destino e o espaço livre", () => {
    const visuals = mcpVisuals("backup-copier", "files_backup_plan", plan);
    const choice = of(visuals, "choice")!;
    expect(choice.destination).toEqual({ path: "E:\\", exists: true, freeGb: 12 });
    expect(choice.groups[0]?.items.map(i => i.checked)).toEqual([true, false]);
    expect(of(visuals, "table")!.rows[0]?.badge).toBeTruthy();
    expect(of(visuals, "list")!.items).toHaveLength(1);
  });

  it("o disco do Windows não serve de destino", () => {
    const choice = of(mcpVisuals("backup-copier", "files_backup_plan", { ...plan, destino: { ...plan.destino, caminho: "C:\\", mesmo_disco_do_windows: true } }), "choice")!;
    expect(choice.destination?.windowsDisk).toBe(true);
  });

  it("a cópia feita fecha o bloco com as pastas enviadas", () => {
    const choice = of(mcpVisuals("backup-copier", "files_backup_plan", plan), "choice")!;
    const copy = step("backup-copier", "files_copy", { destino: "E:\\", arquivos_copiados: 900, copiado_mb: 10_000, falhas: [] }, { arquivos: ["C:\\Users\\a\\Documents"], destino: "E:\\" });
    expect(appliedFrom([copy], choice)!.ids).toEqual(["C:\\Users\\a\\Documents"]);
  });
});

describe("passos", () => {
  it("show_steps vira a lista para marcar com a pergunta", () => {
    const steps = of(mcpVisuals("step-guide", "show_steps", { titulo: "Reiniciar o roteador", passos: [{ texto: "Tire da tomada" }, { texto: "Espere 30 s", detalhe: "conte" }], pergunta: "Resolveu?" }), "steps")!;
    expect(steps.items).toEqual([{ label: "Tire da tomada" }, { label: "Espere 30 s", detail: "conte" }]);
    expect(steps.question).toBe("Resolveu?");
  });
});

describe("PC", () => {
  it("disco quase cheio sugere a faxina, e as quedas viram linha do tempo", () => {
    const overview = mcpVisuals("pc-doctor", "pc_overview", {
      sistema: "Windows 11",
      processador: "Intel(R) Core(TM) i5",
      memoria_total_gb: 16,
      memoria_em_uso_gb: 8,
      memoria_em_uso_pct: 50,
      discos: [{ unidade: "C:\\", livre_gb: 20, total_gb: 500, livre_pct: 4, tipo: "SSD" }],
      ligado_ha_horas: 200,
    });
    expect(of(overview, "facts")!.items.some(i => i.tone === "danger")).toBe(true);
    expect(of(overview, "next")!.items[0]?.actionId).toBe("faxina-disco");

    const today = NOW.slice(0, 10);
    const stability = mcpVisuals("pc-doctor", "pc_stability", { periodo: "últimos 90 dias", telas_azuis: 1, datas_telas_azuis: [today], desligamentos_inesperados: 1, datas_desligamentos_inesperados: [today] });
    expect(of(stability, "timeline")!.series).toHaveLength(2);
    expect(of(stability, "next")!.items[0]?.actionId).toBe("telas-azuis");
  });
});

describe("nomes de processador e placa de vídeo", () => {
  it.each([
    ["Intel(R) Core(TM) i9-14900HX", { vendor: "Intel", model: "Core i9-14900HX" }],
    ["12th Gen Intel(R) Core(TM) i7-1255U", { vendor: "Intel", model: "Core i7-1255U" }],
    ["Intel(R) Core(TM) i5-4590 CPU @ 3.30GHz", { vendor: "Intel", model: "Core i5-4590" }],
    ["AMD Ryzen 5 5600X 6-Core Processor", { vendor: "AMD", model: "Ryzen 5 5600X" }],
    ["AMD Ryzen 7 7840HS w/ Radeon 780M Graphics", { vendor: "AMD", model: "Ryzen 7 7840HS", extra: "Radeon 780M" }],
    ["NVIDIA GeForce RTX 4070 Laptop GPU", { vendor: "NVIDIA", model: "GeForce RTX 4070 Laptop" }],
    ["Intel(R) UHD Graphics 620", { vendor: "Intel", model: "UHD Graphics 620" }],
    ["Apple M2", { model: "Apple M2" }],
  ])("%s", (raw, expected) => {
    expect(chipName(raw)).toEqual(expected);
  });

  it("o fabricante vai para o rótulo e o que vem junto para o detalhe", () => {
    const facts = of(
      mcpVisuals("pc-doctor", "pc_overview", {
        processador: "AMD Ryzen 7 7840HS w/ Radeon 780M Graphics",
        nucleos_logicos: 16,
        placas_de_video: [{ nome: "NVIDIA GeForce RTX 4070 Laptop GPU", integrada: false }],
      }),
      "facts",
    )!;
    expect(facts.items[0]).toEqual({ label: "Processador AMD", value: "Ryzen 7 7840HS", detail: "16 núcleos lógicos · com Radeon 780M" });
    expect(facts.items[1]).toEqual({ label: "Placa de vídeo NVIDIA", value: "GeForce RTX 4070 Laptop" });
  });
});

const doneRun = (messages: RunMessage[]): Run => ({ id: "r", actionId: "telas-azuis", title: "", startedAt: 0, status: "done", messages, via: "", costNote: "", engine: "local", history: [] });

describe("resultado de uma conversa", () => {
  it("mostra o veredito mais grave e conta os passos que ficaram", () => {
    const result = runOutcome(
      doneRun([
        { id: "1", kind: "visual", visual: { type: "verdict", tone: "success", title: "Memória ok", detail: "" } },
        { id: "2", kind: "visual", visual: { type: "verdict", tone: "danger", title: "2 telas azuis", detail: "Driver de vídeo" } },
        { id: "3", kind: "visual", visual: { type: "steps", title: "Passos", items: [{ label: "a" }, { label: "b" }] } },
      ]),
    );
    expect(result.verdict?.title).toBe("2 telas azuis");
    expect(result.steps).toBe(2);
  });

  it("sem veredito, vale a primeira frase da última resposta", () => {
    const result = runOutcome(doneRun([{ id: "1", kind: "agent", text: "**O driver de vídeo** é o suspeito. Atualize pelo site." }]));
    expect(result.verdict).toEqual({ tone: "neutral", title: "O driver de vídeo é o suspeito.", detail: "" });
  });
});

describe("agenticdisk", () => {
  it("estabilidade: linha do tempo dos desligamentos e o que não deu para conferir", () => {
    const visuals = agenticdiskVisuals("pc_inspect", {
      blind_spots: ["stability: Minidump folder needs admin to list (dumps may exist)"],
      findings: [{ id: "stability.unexpected_shutdowns", severity: "medium", title: "2 unexpected shutdowns", evidence: [NOW, "2026-03-14T12:00:00.000Z"] }],
      sections: { stability: { bluescreens: 0, unclean_restarts_without_bluescreen: 2, window_days: 90, crashes: [] } },
    });
    expect(of(visuals, "timeline")!.series[0]?.dates).toHaveLength(2);
    expect(of(visuals, "list")!.items[0]?.badge).toBeTruthy();
  });

  it("segurança: placar da proteção", () => {
    const visuals = agenticdiskVisuals("pc_inspect", {
      sections: { security: { defender: { antivirus: true, realtime: false, tamper_protection: true, quick_scan_age_days: 0, signature_age_days: 9 }, flagged: 0 } },
    });
    const facts = of(visuals, "facts")!;
    expect(facts.items.map(i => i.tone)).toEqual(["success", "danger", "success", "warning", "success", "success"]);
  });

  it("programas: o que ninguém pediu separado do que talvez a pessoa use", () => {
    const choice = agenticdiskVisuals("pc_plan", {
      goal: "debloat",
      plan: "debloat-1",
      actions: [
        { id: "a5", consent: "software", runs: "script", safety: "safe", script: "'Microsoft.BingNews','Microsoft.GetHelp' | ForEach-Object {}", title: "2 preinstalled apps nobody asked for", undo: "reinstall" },
        { id: "a8", consent: "software", runs: "script", safety: "manual", title: "Optional app: Clipchamp.Clipchamp (Clipchamp video editor)", undo: "reinstall" },
      ],
    }).find((v): v is ChoiceVisual => v.type === "choice")!;
    expect(choice.groups).toHaveLength(2);
    const [nobody, maybe] = choice.groups;
    expect(nobody?.items[0]?.meta).toMatch(/Bing/);
    expect(maybe?.items[0]?.checked).toBe(false);
  });
});

describe("drawsVisuals", () => {
  it("vale para os MCPs com blocos, e não para os embutidos que só leem texto", () => {
    const drawn = mcps.filter(m => drawsVisuals(m.id)).map(m => m.id);
    expect(drawn.sort()).toEqual(["agenticdisk", "backup-copier", "downloads-organizer", "file-finder", "file-scout", "net-probe", "open-meteo", "pc-doctor", "step-guide", "web-search"]);
  });
});
