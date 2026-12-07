import { describe, expect, it } from "vitest";
import { coerceArgs, hasSchemaLoop, normalizeSchema } from "@/lib/jsonSchema";

describe("coerceArgs", () => {
  const schema = {
    type: "object",
    properties: {
      abrir: { type: "boolean" },
      limite: { type: "integer" },
      nota: { type: "number" },
      nome: { type: "string" },
      lista: { type: "array", items: { type: "integer" } },
      talvez: { anyOf: [{ type: "integer" }, { type: "null" }] },
    },
  };

  it("converte texto que é exatamente do tipo pedido", () => {
    expect(coerceArgs({ abrir: "false", limite: "5", nota: "2.5", lista: "[1,2]", talvez: "null" }, schema)).toEqual({ abrir: false, limite: 5, nota: 2.5, lista: [1, 2], talvez: null });
  });

  it("não mexe onde o esquema aceita texto, nem em texto de outro tipo", () => {
    expect(coerceArgs({ nome: "5", limite: "cinco", abrir: "sim", nota: "1e999" }, schema)).toEqual({ nome: "5", limite: "cinco", abrir: "sim", nota: "1e999" });
  });

  it("converte dentro de listas", () => {
    expect(coerceArgs({ lista: ["1", "2"] }, schema)).toEqual({ lista: [1, 2] });
  });
});

describe("esquemas de MCPs de fora", () => {
  it("expande $ref locais e tira $defs", () => {
    const schema = { type: "object", properties: { item: { $ref: "#/$defs/Item" } }, $defs: { Item: { type: "object", properties: { id: { type: "string" } } } } };
    expect(hasSchemaLoop(schema)).toBe(false);
    expect(normalizeSchema(schema)).toEqual({ type: "object", properties: { item: { type: "object", properties: { id: { type: "string" } } } } });
  });

  it("achata anyOf aninhado, tira repetidos e junta o de um ramo só", () => {
    const schema = { type: "object", properties: { a: { anyOf: [{ anyOf: [{ type: "string" }, { type: "string" }] }] }, b: { anyOf: [{ type: "string" }, { anyOf: [{ type: "null" }] }] } } };
    expect(normalizeSchema(schema)).toEqual({ type: "object", properties: { a: { type: "string" }, b: { anyOf: [{ type: "string" }, { type: "null" }] } } });
  });

  it("reconhece $ref recursivo", () => {
    expect(hasSchemaLoop({ type: "object", properties: { filhos: { type: "array", items: { $ref: "#" } } } })).toBe(true);
    expect(hasSchemaLoop({ $defs: { No: { properties: { prox: { $ref: "#/$defs/No" } } } }, properties: { raiz: { $ref: "#/$defs/No" } } })).toBe(true);
  });
});
