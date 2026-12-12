import { describe, expect, it } from "vitest";
import { collectionLink, readCollection } from "@/lib/collectionLink";

const known = new Set(["golpe", "senha-vazada", "analisar-pc"]);
const isAction = (id: string) => known.has(id);
const oldCode = (prefix: string, data: unknown) =>
  prefix + btoa(Array.from(new TextEncoder().encode(JSON.stringify(data)), b => String.fromCharCode(b)).join(""));

describe("collection link", () => {
  it("is a site link in the app's language that reads back the same", () => {
    const link = collectionLink("pt-BR", "Ajuda da vovó ✓", ["golpe", "senha-vazada"]);
    expect(link).toMatch(/^https:\/\/opendoo\.app\/pt\/c\/#[A-Za-z0-9_-]+$/);
    expect(readCollection(`Olha isso: ${link} abre no OpenDoo`, isAction)).toEqual({ name: "Ajuda da vovó ✓", actionIds: ["golpe", "senha-vazada"] });
  });

  it("still reads a link from the old workers.dev address", () => {
    const link = collectionLink("en", "Casa", ["analisar-pc"]).replace("https://opendoo.app", "https://opendoo.brunovncs.workers.dev");
    expect(readCollection(link, isAction)).toEqual({ name: "Casa", actionIds: ["analisar-pc"] });
  });

  it("still reads the old codes", () => {
    const data = { name: "Casa", actions: ["analisar-pc"] };
    expect(readCollection(oldCode("opendoo-colecao:", data), isAction)).toEqual({ name: "Casa", actionIds: ["analisar-pc"] });
    expect(readCollection(oldCode("doable-colecao:", data), isAction)?.actionIds).toEqual(["analisar-pc"]);
  });

  it("drops unknown actions and refuses a link with none left", () => {
    expect(readCollection(collectionLink("en", "", ["golpe", "sumiu", "golpe"]), isAction)).toEqual({ name: null, actionIds: ["golpe"] });
    expect(readCollection(collectionLink("en", "X", ["sumiu"]), isAction)).toBeNull();
    expect(readCollection("https://opendoo.brunovncs.workers.dev/c/#%%%", isAction)).toBeNull();
    expect(readCollection("opendoo-colecao:não-é-base64", isAction)).toBeNull();
    expect(readCollection("oi", isAction)).toBeNull();
  });
});
