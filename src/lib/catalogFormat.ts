import type { Mcp } from "@/data/types";
import { texts } from "@/i18n";

const t = texts({
  en: { downloads: "Downloads", documents: "Documents", desktop: "Desktop", home: "user folder", builtin: "Built into OpenDoo" },
  "pt-BR": { downloads: "Downloads", documents: "Documentos", desktop: "Desktop", home: "pasta do usuário", builtin: "Embutido no OpenDoo" },
  es: { downloads: "Descargas", documents: "Documentos", desktop: "Escritorio", home: "carpeta del usuario", builtin: "Integrado en OpenDoo" },
});

const folderName = (arg: string): string | undefined => {
  const s = t();
  return ({ "{downloads}": s.downloads, "{documents}": s.documents, "{desktop}": s.desktop, "{home}": s.home } as Record<string, string>)[arg];
};

/** Como o MCP roda, para mostrar na tela: o comando do npx, ou "embutido" para as ferramentas do próprio OpenDoo. */
export function installLine(mcp: Mcp): string {
  const r = mcp.runtime;
  if (r.kind === "builtin") return t().builtin;
  const args = (r.args ?? []).map(a => folderName(a) ?? a);
  return ["npx -y", r.package, ...args].join(" ");
}

/** A primeira frase de uma descrição do catálogo, para uma linha curta num cartão. */
export function firstSentence(text: string): string {
  const match = /^(.+?[.!?])(?:\s|$)/.exec(text.trim());
  return (match?.[1] ?? text).trim();
}
