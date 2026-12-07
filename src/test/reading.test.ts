import { describe, expect, it } from "vitest";
import { cleanSearch, isInternalRead, isInternalStep, isSearchStep, isTechnicalError } from "@/agent/agentSteps";
import { statusTone, tagTone } from "@/components/statusTone";
import type { AgentToolKind } from "@/agent/bridge";
import { parseProposal, withoutProposal } from "@/agent/proposal";
import { firstSentence } from "@/lib/catalogFormat";

const step = (label: string, detail?: string, agentKind?: AgentToolKind) => ({ id: "s", kind: "step" as const, label, detail, status: "done" as const, agentKind });

describe("passos do agente", () => {
  it("limpa a busca: sem aspas escapadas, sem OR e sem o 'on Web'", () => {
    expect(cleanSearch('"\\"GeForce RTX 5070\\" \\"Game Ready Driver\\" Windows 11 2026 OR 32.0.16" on Web')).toBe("GeForce RTX 5070 Game Ready Driver Windows 11 2026, 32.0.16");
    expect(cleanSearch("clima em Campinas")).toBe("clima em Campinas");
  });

  it("corta busca longa", () => {
    expect(cleanSearch(`${"palavra ".repeat(30)}on Web`).length).toBeLessThanOrEqual(90);
  });

  it("reconhece a pasta de anotações do próprio agente", () => {
    expect(isInternalRead("File ../../../../../.gemini/antigravity-cli/brain/fa33/.system_generated/steps/2/output.txt")).toBe(true);
    expect(isInternalRead("C:\\Users\\ana\\Documents\\notas.txt")).toBe(false);
  });

  it("reconhece buscas e leituras internas também em execuções antigas", () => {
    expect(isSearchStep(step("x", "Busca"))).toBe(true);
    expect(isSearchStep(step("x", undefined, "search"))).toBe(true);
    expect(isSearchStep(step("Inspect all system drivers"))).toBe(false);
    expect(isInternalStep(step("File ../.gemini/brain/a/output.txt", "Leitura"))).toBe(true);
    expect(isInternalStep(step("File C:\\Users\\ana\\a.txt", "Leitura"))).toBe(false);
  });

  it("erro técnico é o texto em inglês sem acento", () => {
    expect(isTechnicalError("no summary returned from GenerateContent")).toBe(true);
    expect(isTechnicalError("Você não permitiu")).toBe(false);
  });
});

describe("selos de situação", () => {
  it("dá o tom pelas palavras nos três idiomas, sem diferenciar acento e maiúsculas", () => {
    expect(statusTone("Em dia")).toBe("success");
    expect(statusTone("Pode ignorar")).toBe("success");
    expect(statusTone("ATUALIZAR")).toBe("warning");
    expect(statusTone("Al día")).toBe("success");
    expect(statusTone("Corrigir")).toBe("danger");
    expect(statusTone("21/11/2026")).toBeNull();
    expect(statusTone("Placa de vídeo NVIDIA RTX 5070")).toBeNull();
  });

  it("etiqueta de reinício chama atenção; o resto é neutro", () => {
    expect(tagTone("Pede reiniciar")).toBe("warning");
    expect(tagTone("Precisa de administrador")).toBe("neutral");
  });
});

describe("proposta no texto", () => {
  const text = "Achei 2 coisas.\n\n## Mudanças propostas\n- Reiniciar o controle: para ele ligar [Precisa de administrador]\n- Ligar a proteção: bloqueia drivers [Pede reiniciar]";

  it("tira a seção quando ela vira cartão", () => {
    expect(withoutProposal(text)).toBe("Achei 2 coisas.");
    expect(parseProposal(text)).toHaveLength(2);
  });

  it("mantém o que vem depois da lista", () => {
    expect(withoutProposal(`${text}\n\n## Depois\nReinicie o PC.`)).toBe("Achei 2 coisas.\n\n## Depois\nReinicie o PC.");
  });

  it("sem itens, o texto fica como está", () => {
    const empty = "Tudo certo.\n\n## Mudanças propostas\nNenhuma por enquanto.";
    expect(withoutProposal(empty)).toBe(empty);
  });
});

describe("primeira frase", () => {
  it("pega só a primeira frase da descrição", () => {
    expect(firstSentence("Pesquisa na internet pelo DuckDuckGo, sem cadastro. Só devolve títulos.")).toBe("Pesquisa na internet pelo DuckDuckGo, sem cadastro.");
    expect(firstSentence("Sem ponto final")).toBe("Sem ponto final");
  });
});
