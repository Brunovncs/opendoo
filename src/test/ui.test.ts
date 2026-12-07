import { describe, expect, it } from "vitest";
import { splitBlocks } from "@/components/markdownBlocks";
import { sameSummaries, type RunSummary } from "@/components/runSummary";
import { fold, matchesQuery } from "@/lib/text";

describe("blocos do Markdown", () => {
  it("separa por tipo e guarda a linha de começo", () => {
    const text = "# Título\n\nUm parágrafo\nque continua.\n\n- um\n- dois\n\n---\n\n> citado\n\n| a | b |\n|---|---|\n| 1 | 2 |";
    const blocks = splitBlocks(text);
    expect(blocks.map(b => [b.kind, b.start])).toEqual([
      ["heading", 0],
      ["paragraph", 2],
      ["list", 5],
      ["rule", 8],
      ["quote", 10],
      ["table", 12],
    ]);
    expect(blocks[1]).toMatchObject({ kind: "paragraph", lines: ["Um parágrafo", "que continua."] });
    expect(blocks[5]).toMatchObject({ kind: "table", head: ["a", "b"], rows: [["1", "2"]] });
  });

  it("o texto crescendo no streaming não muda o começo nem as linhas dos blocos de cima", () => {
    const before = splitBlocks("Primeiro parágrafo.\n\n```\ncomando");
    const after = splitBlocks("Primeiro parágrafo.\n\n```\ncomando\noutro\n```\n\nE mais um");
    expect(after[0]).toEqual(before[0]);
    expect(before[1]).toMatchObject({ kind: "code", start: 2, code: "comando" });
    expect(after[1]).toMatchObject({ kind: "code", start: 2, code: "comando\noutro" });
    expect(after[2]).toMatchObject({ kind: "paragraph", start: 7 });
  });

  it("uma lista que cresce mantém a chave (antes era a última linha)", () => {
    const short = splitBlocks("1. um\n2. dois");
    const long = splitBlocks("1. um\n2. dois\n\n3. três");
    expect(short[0]!.start).toBe(0);
    expect(long).toHaveLength(1);
    expect(long[0]).toMatchObject({ kind: "list", start: 0, ordered: true, first: 1, items: ["um", "dois", "três"] });
  });

  it("prévias seguidas de uma ferramenta viram um bloco só", () => {
    const text = "```\nagenticdisk will make these changes: a\n```\n\n```\nnothing else is touched\n```\nfim";
    const blocks = splitBlocks(text);
    expect(blocks[0]).toMatchObject({ kind: "preview", start: 0, code: "agenticdisk will make these changes: a\n\nnothing else is touched" });
    expect(blocks[1]).toMatchObject({ kind: "paragraph", start: 7 });
  });

  it("a citação guarda o texto de dentro, sem o >", () => {
    expect(splitBlocks("> a\n> - b")[0]).toMatchObject({ kind: "quote", inner: "a\n- b" });
  });
});

describe("busca sem acento (B5)", () => {
  it("fold tira acento e maiúsculas", () => {
    expect(fold("Atenção Crítica")).toBe("atencao critica");
  });

  it("acha com ou sem acento, em qualquer campo", () => {
    expect(matchesQuery("seguranca", "Segurança da família")).toBe(true);
    expect(matchesQuery("SEGURANÇA", "seguranca")).toBe(true);
    expect(matchesQuery("  ", "qualquer")).toBe(true);
    expect(matchesQuery("wifi", "Internet", undefined, "Wi-Fi")).toBe(false);
    expect(matchesQuery("impressora", "Nada", "Consertar a impressora")).toBe(true);
  });
});

const run = (id: string, title = "Conversa"): RunSummary => ({ id, title, status: "done", startedAt: 1, actionId: null });

describe("resumo das conversas", () => {
  it("mesmos campos, em objetos novos, contam como iguais", () => {
    expect(sameSummaries([run("a"), run("b")], [run("a"), run("b")])).toBe(true);
  });

  it("título, ordem ou tamanho diferentes contam como mudança", () => {
    expect(sameSummaries([run("a")], [run("a", "Outra")])).toBe(false);
    expect(sameSummaries([run("a"), run("b")], [run("b"), run("a")])).toBe(false);
    expect(sameSummaries([run("a")], [run("a"), run("b")])).toBe(false);
  });
});
