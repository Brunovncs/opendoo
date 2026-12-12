import { mcpById } from "@/data/catalog";
import type { ReadVisual, Visual } from "@/data/types";
import { decodeMcpResult } from "@/lib/mcpResult";
import { friendlyError } from "./errors";
import { startMcp } from "./mcps";
import { port } from "./port";
import { mcpVisuals } from "./visuals/fromTools";

const MCP_ID = "pc-doctor";
const TOOLS = ["pc_overview", "pc_startup", "pc_stability"] as const;
const USE_TYPES: ReadonlySet<Visual["type"]> = new Set(["steps", "next", "found", "choice"]);

export interface PcNowPart {
  tool: (typeof TOOLS)[number];
  label: string;
  visuals: ReadVisual[];
  error?: string;
}

/** O panorama sem IA: só as leituras do próprio OpenDoo. As teclas de próxima ação ficam de fora, porque pediriam uma IA. */
export async function readPcNow(): Promise<PcNowPart[]> {
  const mcp = mcpById.get(MCP_ID);
  if (!mcp) throw new Error(MCP_ID);
  await startMcp(mcp);
  return Promise.all(
    TOOLS.map(async (tool): Promise<PcNowPart> => {
      const label = mcp.labels?.[tool] ?? tool;
      try {
        const out = await port().mcpCall(MCP_ID, tool, {});
        const value = decodeMcpResult(out).value;
        const failed = out.isError ? value : value && typeof value === "object" && "erro" in value ? (value as { erro: unknown }).erro : null;
        if (failed) return { tool, label, visuals: [], error: friendlyError(typeof failed === "string" ? failed : JSON.stringify(failed)) };
        return { tool, label, visuals: mcpVisuals(MCP_ID, tool, value).filter((v): v is ReadVisual => !USE_TYPES.has(v.type)) };
      } catch (error) {
        return { tool, label, visuals: [], error: friendlyError(error) };
      }
    }),
  );
}
