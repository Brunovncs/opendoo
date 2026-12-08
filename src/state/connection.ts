import type { ExecMode } from "@/data/connections";
import type { Connection, LocalConfig } from "./types";

export function isReady(c: Connection, mode: ExecMode): boolean {
  switch (mode) {
    case "openrouter":
      return c.openrouter.connected && c.openrouter.model !== null;
    case "byok":
      return c.byok?.model != null;
    case "external":
      return c.external.connected;
    case "local":
      // O runner procura o programa a cada execução e explica se não achar.
      return Boolean(c.local.model);
  }
}

/** "needsSetup" é de propósito: trocar de agente ou programa local deixa o modo ativo, mas barrado. */
export type ModeStatus = "none" | "ready" | "needsSetup";

export function modeStatus(c: Connection): ModeStatus {
  if (!c.mode) return "none";
  return isReady(c, c.mode) ? "ready" : "needsSetup";
}

export function patchLocal(local: LocalConfig, change: Partial<LocalConfig>): LocalConfig {
  const next = { ...local, ...change };
  if (next.runtime !== local.runtime || next.baseUrl !== local.baseUrl) {
    next.model = change.model ?? null;
    next.modelName = change.modelName ?? null;
  }
  if (next.toolCheck && next.toolCheck.model !== next.model) next.toolCheck = null;
  return next;
}
