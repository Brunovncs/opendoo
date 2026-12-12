import { describe, expect, it } from "vitest";
import { approvalFor } from "@/agent/tools";
import { actions, mcpById, mcps } from "@/data/catalog";

describe("integridade do catálogo", () => {
  it("legendas, leituras e ofertas só citam ferramentas do próprio MCP", () => {
    for (const m of mcps) {
      const tools = new Set(m.tools);
      for (const name of Object.keys(m.labels ?? {})) expect(tools.has(name), `${m.id}: legenda de ${name}`).toBe(true);
      // Num MCP de fora, `readOnly` é a lista inteira de leituras do servidor, não só as oferecidas.
      if (m.runtime.kind === "builtin") for (const name of m.readOnly ?? []) expect(tools.has(name), `${m.id}: leitura ${name}`).toBe(true);
      for (const name of m.runtime.offer ?? []) expect(tools.has(name), `${m.id}: oferta ${name}`).toBe(true);
    }
  });

  it("toda ação usa MCPs que existem", () => {
    for (const a of actions) for (const id of a.mcps) expect(mcpById.has(id), `${a.id}: ${id}`).toBe(true);
  });

  it("toda ferramenta embutida que muda algo tem cartão de confirmação próprio", () => {
    const generic = mcps
      .filter(m => m.runtime.kind === "builtin")
      .flatMap(m => m.tools.filter(name => !m.readOnly?.includes(name)).map(name => ({ m, name })))
      .filter(({ m, name }) => !approvalFor(name, {}, m.id));
    expect(generic.map(({ m, name }) => `${m.id}:${name}`)).toEqual([]);
  });

  it("files_move mostra cada arquivo e a pasta de destino", () => {
    const card = approvalFor("files_move", { movimentos: [{ arquivo: "~/Downloads/a.pdf", pasta: "~/Downloads/Documentos" }] }, "file-scout")!;
    expect(card.title).toBe("Mover 1 arquivo para outra pasta");
    expect(card.items).toEqual([{ label: "a.pdf", meta: "para ~/Downloads/Documentos" }]);
    expect(card.same?.key).toBe("mcp:file-scout:files_move");
  });
});

describe("buscar uma URL nunca passa sozinho", () => {
  it("o que pede um cartão a cada endereço nunca está em readOnly e tem cartão próprio", () => {
    for (const m of mcps) {
      for (const name of m.asks ?? []) {
        expect(m.readOnly ?? [], `${m.id}: ${name}`).not.toContain(name);
        expect(approvalFor(name, { url: "https://x" }, m.id)?.items, `${m.id}: ${name}`).toEqual([{ label: "https://x" }]);
      }
    }
    const fetch = mcpById.get("web-fetch");
    expect(fetch?.readOnly).toEqual([]);
    expect([...(fetch?.asks ?? [])].sort()).toEqual(["web_read", "youtube_transcript"]);
  });
});

const npmPackages = Object.values(import.meta.glob<Record<string, string[]>>("../bindings/npm-packages.json", { eager: true, import: "default" }))[0];

describe("contrato catálogo × lista de pacotes do Rust", () => {
  it("cada MCP do npm está na lista do Rust, com as mesmas leituras", () => {
    if (!npmPackages) throw new Error("src/bindings/npm-packages.json não existe: rode os testes do Rust para gerar.");
    for (const m of mcps) {
      if (m.runtime.kind !== "npm") continue;
      const reads = npmPackages[m.runtime.package];
      expect(reads, `${m.id}: ${m.runtime.package} não está em mcp.rs (NPM_PACKAGES)`).toBeDefined();
      expect([...(m.readOnly ?? [])].sort(), m.id).toEqual([...(reads ?? [])].sort());
    }
  });
});

// Gerado pelo Rust (opendoo_mcp.rs). O glob devolve {} se o arquivo não existe.
const served = Object.values(import.meta.glob<Record<string, string[]>>("../bindings/served-tools.json", { eager: true, import: "default" }))[0];

describe("contrato catálogo × Rust", () => {
  it("existe src/bindings/served-tools.json", () => {
    expect(served, "src/bindings/served-tools.json não existe: ele é gerado pelo Rust (trilho R). Rode o build do Tauri ou os testes do Rust para gerar.").toBeDefined();
  });

  it("cada MCP embutido lista exatamente as ferramentas que o grupo dele serve", () => {
    if (!served) throw new Error("src/bindings/served-tools.json não existe: o contrato não pôde ser conferido.");
    for (const m of mcps) {
      if (m.runtime.kind !== "builtin") continue;
      const group = m.runtime.group;
      expect(served[group], `grupo ${group} não está em served-tools.json`).toBeDefined();
      expect([...m.tools].sort(), `${m.id} (grupo ${group})`).toEqual([...(served[group] ?? [])].sort());
    }
  });
});
