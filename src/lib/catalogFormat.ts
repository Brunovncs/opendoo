import type { Mcp } from "@/data/types";
import { texts } from "@/i18n";

const t = texts({
  en: { downloads: "Downloads", documents: "Documents", desktop: "Desktop", home: "user folder", builtin: "Built into OpenDoo" },
  "pt-BR": { downloads: "Downloads", documents: "Documentos", desktop: "Desktop", home: "pasta do usuário", builtin: "Embutido no OpenDoo" },
  es: { downloads: "Descargas", documents: "Documentos", desktop: "Escritorio", home: "carpeta del usuario", builtin: "Integrado en OpenDoo" },
  fr: { downloads: "Téléchargements", documents: "Documents", desktop: "Bureau", home: "dossier de l'utilisateur", builtin: "Intégré à OpenDoo" },
  "zh-CN": { downloads: "下载", documents: "文档", desktop: "桌面", home: "用户文件夹", builtin: "OpenDoo 内置" },
  ja: { downloads: "ダウンロード", documents: "ドキュメント", desktop: "デスクトップ", home: "ユーザーフォルダー", builtin: "OpenDooに内蔵" },
});

const folderName = (arg: string): string | undefined => {
  const s = t();
  return ({ "{downloads}": s.downloads, "{documents}": s.documents, "{desktop}": s.desktop, "{home}": s.home } as Record<string, string>)[arg];
};

export function installLine(mcp: Mcp): string {
  const r = mcp.runtime;
  if (r.kind === "builtin") return t().builtin;
  const args = (r.args ?? []).map(a => folderName(a) ?? a);
  return ["npx -y", r.package, ...args].join(" ");
}

export function firstSentence(text: string): string {
  const match = /^(.+?(?:[.!?](?:\s|$)|[。！？]))/.exec(text.trim());
  return (match?.[1] ?? text).trim();
}
