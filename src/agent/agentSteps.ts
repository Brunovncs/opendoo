import type { RunMessage } from "@/state/types";

const behindTheScenes = /(?:^|[\\/])(?:\.gemini|\.claude|\.codex|\.system_generated|brain)[\\/]/i;

export const isInternalRead = (title: string) => behindTheScenes.test(title);

export function cleanSearch(title: string): string {
  const text = title
    .replace(/\s+on (?:the )?web\s*$/i, "")
    .replace(/\\+"/g, '"')
    .replace(/["“”]/g, "")
    .replace(/\s+OR\s+/g, ", ")
    .replace(/…$/, "")
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s,]+|[\s,]+$/g, "");
  return text.length > 90 ? `${text.slice(0, 88).trimEnd()}…` : text || title;
}

const searchWords = new Set(["Busca", "Search", "Búsqueda"]);
const readWords = new Set(["Leitura", "Read", "Lectura"]);

export const isSearchStep = (m: RunMessage): boolean => m.kind === "step" && !m.tool && (m.agentKind === "search" || (!m.agentKind && (searchWords.has(m.detail ?? "") || / on web$/i.test(m.label))));

export const isInternalStep = (m: RunMessage) =>
  m.kind === "step" && !m.tool && (m.agentKind === "read" || (!m.agentKind && readWords.has(m.detail ?? ""))) && isInternalRead(m.label);

export const isTechnicalError = (text: string) => /^[\x20-\x7e\n]+$/.test(text) && /[a-z]{3,}/i.test(text);
