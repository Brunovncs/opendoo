import { describe, expect, it } from "vitest";

// Links relativos e âncoras dos .md do repositório (README, SECURITY, decisões, AGENTS.md...). Lê os arquivos pelo
// node:fs na hora de rodar: o tsconfig do app não carrega os tipos do Node, daí a interface mínima abaixo.
interface Fs {
  existsSync(path: string): boolean;
  readFileSync(path: string, encoding: "utf8"): string;
  readdirSync(path: string, options: { withFileTypes: true }): { name: string; isDirectory(): boolean }[];
}
const fs = (await import("node:fs" as string)) as Fs;
const root = (globalThis as unknown as { process: { cwd(): string } }).process.cwd().replace(/\\/g, "/");

/** Pastas que não são documentação do projeto: geradas, de terceiros ou só locais (docs/privado fica fora do git). */
const SKIP = new Set(["node_modules", "target", "dist", ".git", "privado", ".dev", ".automation", "gen", "arc"]);

function markdownFiles(dir = ""): string[] {
  return fs.readdirSync(`${root}/${dir}`, { withFileTypes: true }).flatMap(entry => {
    const path = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return SKIP.has(entry.name) ? [] : markdownFiles(path);
    return entry.name.endsWith(".md") ? [path] : [];
  });
}

/** O texto fora de blocos de código e de `código`, onde um link não é link. */
const prose = (text: string) => text.replace(/^(```|~~~)[\s\S]*?^\1/gm, "").replace(/`[^`\n]*`/g, "");

/** As âncoras que o GitHub gera para os títulos, com o sufixo -1, -2 dos repetidos. */
function anchors(text: string): Set<string> {
  const seen = new Map<string, number>();
  const out = new Set<string>();
  for (const [, title = ""] of prose(text).matchAll(/^#{1,6}\s+(.+?)\s*#*\s*$/gm)) {
    const base = title
      .replace(/<[^>]+>/g, "")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s_-]/gu, "")
      .replace(/\s/g, "-");
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    out.add(n ? `${base}-${n}` : base);
  }
  return out;
}

function links(text: string): string[] {
  const body = prose(text);
  const md = [...body.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)].map(m => m[1] ?? "");
  const html = [...body.matchAll(/\b(?:href|src|srcset)="([^"]+)"/g)].map(m => m[1] ?? "");
  return [...md, ...html].filter(link => !/^[a-z][a-z0-9+.-]*:/i.test(link));
}

function resolve(from: string, target: string): string {
  const parts = from.split("/").slice(0, -1);
  for (const part of target.split("/")) {
    if (part === "..") parts.pop();
    else if (part && part !== ".") parts.push(part);
  }
  return parts.join("/");
}

const files = markdownFiles();

describe("links dos documentos", () => {
  it("acha os documentos", () => {
    expect(files).toEqual(expect.arrayContaining(["README.md", "SECURITY.md", "CONTRIBUTING.md", "docs/decisions.md"]));
  });

  it.each(files)("%s: links relativos e âncoras existem", file => {
    const text = fs.readFileSync(`${root}/${file}`, "utf8");
    const broken: string[] = [];
    for (const link of links(text)) {
      const [path, hash] = link.split("#");
      const target = path ? resolve(file, decodeURIComponent(path)) : file;
      if (!fs.existsSync(`${root}/${target}`)) {
        broken.push(`${link} (arquivo não existe)`);
        continue;
      }
      if (hash && target.endsWith(".md") && !anchors(fs.readFileSync(`${root}/${target}`, "utf8")).has(decodeURIComponent(hash))) {
        broken.push(`${link} (âncora não existe)`);
      }
    }
    expect(broken).toEqual([]);
  });
});
