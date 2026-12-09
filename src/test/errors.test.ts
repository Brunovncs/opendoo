import { afterEach, describe, expect, it } from "vitest";
import { fixFor, friendlyError, isContextError } from "@/agent/errors";
import { setLang } from "@/i18n";

describe("friendlyError", () => {
  it("traduz os casos comuns", () => {
    expect(friendlyError("connect ECONNREFUSED 127.0.0.1:1234")).toMatch(/LM Studio ou o Ollama/);
    expect(friendlyError(new Error("401 Unauthorized"))).toMatch(/chave de acesso foi recusada/);
    expect(friendlyError("HTTP 429 Too Many Requests")).toMatch(/limite de uso/);
    expect(friendlyError("request timed out")).toMatch(/demorou demais/);
  });

  it("o Node.js que faltou é do OpenDoo: ele tenta de novo, sem mandar a pessoa instalar nada", () => {
    const failure = { kind: "failed", message: "O motor das ferramentas não ficou pronto neste computador.", cause: { kind: "nodeMissing" } };
    expect(friendlyError(failure)).toMatch(/O OpenDoo tenta de novo na próxima ação/);
    expect(friendlyError(failure)).not.toMatch(/nodejs\.org|instale/i);
    expect(fixFor("nodeMissing", { engine: "agent" })).toEqual({ kind: "retry" });
  });

  it("deixa como está o que já veio em português", () => {
    expect(friendlyError("Não consegui abrir o arquivo.")).toBe("Não consegui abrir o arquivo.");
  });

  it("reconhece contexto cheio e nunca devolve vazio", () => {
    expect(isContextError("This model's maximum context length is 16384 tokens")).toBe(true);
    expect(friendlyError("")).not.toBe("");
  });
});

describe("friendlyError em outros idiomas", () => {
  afterEach(() => setLang("pt-BR"));

  it("deixa como está a frase que o Rust já traduziu", () => {
    setLang("en");
    expect(friendlyError("No credits on OpenRouter. Add credits to your account and try again.")).toBe("No credits on OpenRouter. Add credits to your account and try again.");
    expect(friendlyError("connect ECONNREFUSED 127.0.0.1:1234")).toMatch(/LM Studio or Ollama/);
    setLang("es");
    expect(friendlyError("Revisa la clave e inténtalo de nuevo.")).toBe("Revisa la clave e inténtalo de nuevo.");
  });
});
