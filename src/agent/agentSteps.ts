import type { RunMessage } from "@/state/types";

/** A pasta onde o próprio agente guarda anotações e resultados (`.gemini/.../brain`, `.claude`): ler dali é bastidor. */
const behindTheScenes = /(?:^|[\\/])(?:\.gemini|\.claude|\.codex|\.system_generated|brain)[\\/]/i;

export const isInternalRead = (title: string) => behindTheScenes.test(title);

/**
 * O título de uma busca como a pessoa escreveria: sem o "on Web" que o agente acrescenta, sem aspas (nem escapadas) e
 * sem os OR da sintaxe de busca.
 */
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

/** O rótulo "Busca" que execuções antigas guardaram no detalhe, em qualquer idioma. */
const searchWords = new Set(["Busca", "Search", "Búsqueda"]);
const readWords = new Set(["Leitura", "Read", "Lectura"]);

export const isSearchStep = (m: RunMessage): boolean => m.kind === "step" && !m.tool && (m.agentKind === "search" || (!m.agentKind && (searchWords.has(m.detail ?? "") || / on web$/i.test(m.label))));

/** Um passo de agente que só lê as anotações do próprio agente. Execuções antigas não têm `agentKind`. */
export const isInternalStep = (m: RunMessage) =>
  m.kind === "step" && !m.tool && (m.agentKind === "read" || (!m.agentKind && readWords.has(m.detail ?? ""))) && isInternalRead(m.label);

/** Um erro técnico em inglês ("no summary returned from GenerateContent"): só letras sem acento. Vale fora do inglês. */
export const isTechnicalError = (text: string) => /^[\x20-\x7e\n]+$/.test(text) && /[a-z]{3,}/i.test(text);
