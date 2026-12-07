import { describe, expect, it } from "vitest";
import { compareVersions, parseChangelog, releasesBetween } from "@/update/changelog";

const text = `# Changelog

## Não lançado

- Ainda não saiu.

## 0.5.10

- Dez.

## 0.5.2

- Dois.

## 0.5.1

- Um.
`;

describe("novidades do CHANGELOG", () => {
  it("compara versões número a número", () => {
    expect(compareVersions("0.5.10", "0.5.9")).toBeGreaterThan(0);
    expect(compareVersions("0.5.2", "0.5.2")).toBe(0);
    expect(compareVersions("0.4.9", "0.5.0")).toBeLessThan(0);
  });

  it("lê as seções de versão e ignora o que não foi lançado", () => {
    expect(parseChangelog(text).map(r => r.version)).toEqual(["0.5.10", "0.5.2", "0.5.1"]);
    expect(parseChangelog(text)[1]?.notes).toBe("- Dois.");
  });

  it("mostra todas as versões puladas, sem a anterior", () => {
    expect(releasesBetween("0.5.1", "0.5.10", text).map(r => r.version)).toEqual(["0.5.10", "0.5.2"]);
    expect(releasesBetween("0.5.2", "0.5.2", text)).toEqual([]);
  });

  it("o CHANGELOG do app tem as notas da 0.5.2", () => {
    expect(releasesBetween("0.5.1", "0.5.2").map(r => r.version)).toEqual(["0.5.2"]);
  });
});
