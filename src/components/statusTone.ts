import type { BadgeTone } from "@/components/arc/badge/badge";
import type { Tone } from "@/data/types";
import { fold } from "@/lib/text";

/** Palavras de situação que a IA escreve nas tabelas e listas de atenção, nos três idiomas, já sem acento. */
const words: Record<Exclude<BadgeTone, "info" | "neutral">, string[]> = {
  success: [
    "em dia", "ok", "pode ignorar", "normal", "tudo certo", "atualizado", "atualizada", "ligado", "ligada", "ativo", "ativa", "seguro", "segura", "bom", "otimo", "resolvido", "feito",
    "up to date", "fine", "can ignore", "ignore", "good", "safe", "on", "enabled", "done", "fixed",
    "al dia", "puede ignorarse", "correcto", "bien", "activado", "activada", "seguro", "hecho", "resuelto",
  ],
  warning: [
    "atualizar", "ligar", "depois", "atencao", "revisar", "verificar", "conferir", "desatualizado", "desatualizada", "antigo", "antiga", "pede reiniciar", "reiniciar", "remover",
    "update", "turn on", "later", "check", "review", "outdated", "old", "needs restart", "restart", "remove",
    "actualizar", "activar", "despues", "cuidado", "desactualizado", "desactualizada", "pide reiniciar", "quitar",
  ],
  danger: [
    "corrigir", "erro", "falha", "perigo", "urgente", "critico", "critica", "infectado", "vulneravel",
    "fix", "error", "broken", "danger", "urgent", "critical", "failed", "vulnerable",
    "corregir", "fallo", "peligro", "critico", "vulnerable",
  ],
};

const key = (text: string) =>
  fold(text)
    .replace(/[.!:]+$/, "")
    .trim();

const lookup = new Map<string, BadgeTone>(Object.entries(words).flatMap(([tone, list]) => list.map(w => [w, tone as BadgeTone] as const)));

/** O tom de uma palavra de situação conhecida ("Em dia", "Atualizar", "Corrigir"), ou `null` se não for uma. */
export function statusTone(text: string): BadgeTone | null {
  const word = key(text);
  if (word.length > 24) return null;
  return lookup.get(word) ?? null;
}

/** Uma etiqueta entre colchetes ("[Pede reiniciar]"): avisos de reinício chamam atenção; o resto é neutro. */
export function tagTone(text: string): BadgeTone {
  return /reinic|restart|reinici/i.test(text) ? "warning" : statusTone(text) ?? "neutral";
}

/** O tom de um item de bloco no selo: o neutro do bloco não tem cor no Badge. */
export const badgeTone = (tone: Tone | undefined) => (tone === "success" || tone === "warning" || tone === "danger" ? tone : "neutral");
