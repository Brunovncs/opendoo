import { afterEach, describe, expect, it } from "vitest";
import { setLang } from "@/i18n";
import { changelogs, releasesBetween } from "@/update/changelog";

/** Título e número de itens de cada seção "## ", na ordem. A seção sem versão ("Não lançado") vira "unreleased". */
function shape(text: string) {
  return text
    .replace(/\r/g, "")
    .split(/^## /m)
    .slice(1)
    .map(section => {
      const [head = "", ...body] = section.split("\n");
      const title = head.trim();
      return {
        version: /^\d+\.\d+\.\d+/.test(title) ? title : "unreleased",
        items: body.filter(line => /^\s*- /.test(line)).length,
        // Item em negrito terminado em ponto: algo que a pessoa precisa fazer depois de atualizar.
        actions: body.filter(line => /^\s*- \*\*[^*]+\.\*\*/.test(line)).length,
      };
    });
}

afterEach(() => setLang("pt-BR"));

describe("novidades traduzidas", () => {
  const source = shape(changelogs["pt-BR"]);

  it.each(["en", "es"] as const)("%s tem as mesmas versões e o mesmo número de itens do CHANGELOG.md", lang => {
    expect(shape(changelogs[lang])).toEqual(source);
  });

  it("as novidades saem no idioma da tela", () => {
    setLang("en");
    expect(releasesBetween("0.5.4", "0.5.5")[0]?.notes).toMatch(/^- "Free up space in my folders"/);
    setLang("es");
    expect(releasesBetween("0.5.4", "0.5.5")[0]?.notes).toMatch(/^- "Liberar espacio en mis carpetas"/);
    setLang("pt-BR");
    expect(releasesBetween("0.5.4", "0.5.5")[0]?.notes).toMatch(/^- "Liberar espaço nas minhas pastas"/);
  });
});
