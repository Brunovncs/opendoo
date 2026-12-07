import { describe, expect, it } from "vitest";
import { DEFAULT_PORT, outputPath, parseCommand, routeHash, UsageError } from "./automation.mjs";

describe("automação do app (linha de comando)", () => {
  it("lê comando, porta e alvo", () => {
    expect(parseCommand(["snapshot"])).toMatchObject({ command: "snapshot", port: DEFAULT_PORT });
    expect(parseCommand(["goto", "configuracoes", "--port=9444"])).toMatchObject({ command: "goto", arg: "configuracoes", port: 9444 });
    expect(parseCommand(["axe"], { OPENDOO_CDP_PORT: "9555" }).port).toBe(9555);
  });

  it("recusa comando, porta e opções erradas", () => {
    expect(() => parseCommand([])).toThrow(UsageError);
    expect(() => parseCommand(["eval", "1"])).toThrow(UsageError);
    expect(() => parseCommand(["snapshot", "--port=80"])).toThrow(/porta/);
    expect(() => parseCommand(["snapshot", "--porta=9333"])).toThrow();
    expect(() => parseCommand(["goto"])).toThrow(/rota/);
  });

  it("clique e digitação só com --allow-mutations", () => {
    expect(() => parseCommand(["click", "--role=button", "--name=Permitir"])).toThrow(/allow-mutations/);
    expect(() => parseCommand(["type", "--role=textbox", "--name=Mensagem", "--text=oi"])).toThrow(/allow-mutations/);
    expect(parseCommand(["click", "--role=button", "--name=Permitir", "--allow-mutations"])).toMatchObject({ role: "button", name: "Permitir" });
    expect(() => parseCommand(["click", "--allow-mutations"])).toThrow(/--role e --name/);
    expect(() => parseCommand(["type", "--role=textbox", "--name=Mensagem", "--allow-mutations"])).toThrow(/--text/);
  });

  it("rotas e saídas", () => {
    expect(["configuracoes", "/configuracoes", "#/configuracoes"].map(routeHash)).toEqual(Array(3).fill("#/configuracoes"));
    expect(outputPath(undefined, "snapshot.yml").replace(/\\/g, "/")).toMatch(/\/\.automation\/snapshot\.yml$/);
    expect(() => outputPath("../../fora.png", "x.png")).toThrow(/fora do repositório/);
  });
});
