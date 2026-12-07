import { describe, expect, it } from "vitest";
import baseline from "../../tools/typescript/type-baseline.json";

/**
 * Catraca do `exactOptionalPropertyTypes`: ligar a opção de uma vez daria ~160 erros, parte deles no Arc vendorizado
 * (src/components/arc, que não se edita) e nos tipos gerados pelo Rust. Então o tsc roda com ela só aqui e conta os
 * erros por arquivo. Subiu ou apareceu arquivo novo: o teste falha (escreva `prop?: T | undefined` ou não passe
 * `undefined`). Desceu: também falha, para gravar o ganho. A mensagem traz o JSON novo inteiro.
 */
interface ChildProcess {
  spawnSync(command: string, args: string[], options: { encoding: "utf8"; cwd: string }): { stdout: string; stderr: string; status: number | null };
}
const { spawnSync } = (await import("node:child_process" as string)) as ChildProcess;
const node = (globalThis as unknown as { process: { execPath: string; cwd(): string } }).process;

function count(flag: string): Record<string, number> {
  const out = spawnSync(node.execPath, ["node_modules/typescript/bin/tsc", "-p", "tsconfig.app.json", "--noEmit", "--pretty", "false", `--${flag}`], { encoding: "utf8", cwd: node.cwd() });
  const errors: Record<string, number> = {};
  for (const [, file = ""] of `${out.stdout}${out.stderr}`.matchAll(/^(.+?)\(\d+,\d+\): error TS\d+/gm)) {
    const path = file.replace(/\\/g, "/");
    errors[path] = (errors[path] ?? 0) + 1;
  }
  return errors;
}

describe("catraca de tipos", () => {
  it("exactOptionalPropertyTypes: nenhum arquivo ganha erro, e o que sai fica gravado", () => {
    const now = count(baseline.flag);
    const saved: Record<string, number> = baseline.files;
    const files = [...new Set([...Object.keys(now), ...Object.keys(saved)])].sort();
    const grew = files.filter(f => (now[f] ?? 0) > (saved[f] ?? 0));
    const shrank = files.filter(f => (now[f] ?? 0) < (saved[f] ?? 0));
    const json = JSON.stringify({ flag: baseline.flag, files: Object.fromEntries(Object.keys(now).sort().map(f => [f, now[f]])) }, null, 2);
    expect(grew, `Mais erros com --${baseline.flag} em: ${grew.join(", ")}`).toEqual([]);
    expect(shrank, `Menos erros com --${baseline.flag} em: ${shrank.join(", ")}. Grave em tools/typescript/type-baseline.json:\n${json}`).toEqual([]);
  });
});
