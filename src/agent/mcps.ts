import type { Mcp } from "@/data/types";
import { texts } from "@/i18n";
import type { McpSpec, McpStart } from "./bridge";
import { port } from "./port";

const t = texts({
  en: { removedWhileStarting: (name: string) => `${name} was removed while it was starting.` },
  "pt-BR": { removedWhileStarting: (name: string) => `O ${name} foi removido enquanto iniciava.` },
  es: { removedWhileStarting: (name: string) => `${name} se quitó mientras se iniciaba.` },
  fr: { removedWhileStarting: (name: string) => `${name} a été retiré pendant son démarrage.` },
  "zh-CN": { removedWhileStarting: (name: string) => `${name} 在启动时被移除了。` },
  ja: { removedWhileStarting: (name: string) => `${name} は起動中に削除されました。` },
});

export function mcpSpec(mcp: Mcp): McpSpec {
  const r = mcp.runtime;
  return r.kind === "builtin" ? { id: mcp.id, builtin: r.group, args: r.args } : { id: mcp.id, package: r.package, node: r.node, args: r.args, env: r.env };
}

/** Só o que roda nesta sessão (instalado é `installedMcps`); um MCP que morreu volta a "stopped". */
type Session = { status: "starting"; start: Promise<McpStart> } | { status: "running"; info: McpStart };

const sessions = new Map<string, Session>();

export function mcpInfo(id: string): McpStart | undefined {
  const session = sessions.get(id);
  return session?.status === "running" ? session.info : undefined;
}

export function startMcp(mcp: Mcp): Promise<McpStart> {
  const current = sessions.get(mcp.id);
  if (current?.status === "running") return Promise.resolve(current.info);
  if (current?.status === "starting") return current.start;
  const session: Session = {
    status: "starting",
    start: port().mcpStart(mcpSpec(mcp)).then(
      info => {
        // Removido enquanto iniciava: o processo que acabou de subir não pode ficar sem dono.
        if (sessions.get(mcp.id) !== session) {
          port().mcpStop(mcp.id).catch(() => undefined);
          throw new Error(t().removedWhileStarting(mcp.name));
        }
        sessions.set(mcp.id, { status: "running", info });
        return info;
      },
      error => {
        if (sessions.get(mcp.id) === session) sessions.delete(mcp.id);
        throw error;
      },
    ),
  };
  sessions.set(mcp.id, session);
  return session.start;
}

export async function stopMcp(id: string): Promise<void> {
  sessions.delete(id);
  await port().mcpStop(id).catch(() => undefined);
}

/** Inclusive os que o Rust ainda tem de uma tela recarregada sem fechar o app. */
export async function stopAllMcps(): Promise<void> {
  const ids = new Set(sessions.keys());
  for (const id of await port().mcpRunning().catch(() => [])) ids.add(id);
  await Promise.all([...ids].map(stopMcp));
}

export async function syncMcps(): Promise<void> {
  const alive = new Set(await port().mcpRunning());
  for (const [id, session] of sessions) {
    if (session.status === "running" && !alive.has(id)) sessions.delete(id);
  }
}
