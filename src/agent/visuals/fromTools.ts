import { mcpById, mcps } from "@/data/catalog";
import type { Visual } from "@/data/types";
import { agenticdiskDraw } from "./fromAgenticdisk";
import { builtinDraw, builtinShapes } from "./fromBuiltin";
import { forecastTools, openMeteoVisuals } from "./fromOpenMeteo";
import { searchVisuals } from "./fromSearch";

export type Drawer = (result: Record<string, unknown>, mcpId: string) => Visual[];

export type Shape = (result: Record<string, unknown>) => string | null;

interface Entry {
  draw: Map<string, Drawer>;
  anyValue?: boolean;
  /** Para resultados que chegam sem o nome da ferramenta (agentes ACP). */
  recognize?: Shape[];
}

const agenticdiskShape: Shape = r => {
  if (r.tool !== "agenticdisk" || typeof r.command !== "string") return null;
  const tool = `pc_${r.command.replace(/-/g, "_")}`;
  return mcpById.get("agenticdisk")?.tools.includes(tool) ? tool : null;
};

const searchTools = ["duckduckgo_web_search", "duckduckgo_news_search"];

const builtinIds = mcps.filter(m => m.runtime.kind === "builtin").map(m => m.id);

const registry: Record<string, Entry> = {
  agenticdisk: { draw: agenticdiskDraw, recognize: [agenticdiskShape] },
  ...Object.fromEntries(Object.entries(builtinShapes).map(([id, recognize]): [string, Entry] => [id, { draw: builtinDraw, recognize }])),
  ...Object.fromEntries(builtinIds.filter(id => !(id in builtinShapes)).map((id): [string, Entry] => [id, { draw: builtinDraw }])),
  "open-meteo": { draw: new Map(forecastTools.map((tool): [string, Drawer] => [tool, (r: unknown) => openMeteoVisuals(tool, r)])) },
  "web-search": { draw: new Map(searchTools.map((tool): [string, Drawer] => [tool, (r: unknown) => searchVisuals(tool, r)])), anyValue: true },
};

export function drawsVisuals(mcpId: string): boolean {
  const entry = registry[mcpId];
  return Boolean(entry && mcpById.get(mcpId)?.tools.some(tool => entry.draw.has(tool)));
}

export function mcpVisuals(mcpId: string, name: string, result: unknown): Visual[] {
  const entry = registry[mcpId];
  const draw = entry?.draw.get(name);
  if (!entry || !draw) return [];
  if (!entry.anyValue && (!result || typeof result !== "object" || Array.isArray(result))) return [];
  try {
    return draw(result as Record<string, unknown>, mcpId);
  } catch {
    return [];
  }
}

export function recognizeShape(r: Record<string, unknown>): { mcpId: string; tool: string } | null {
  for (const [mcpId, entry] of Object.entries(registry)) {
    for (const shape of entry.recognize ?? []) {
      const tool = shape(r);
      if (tool) return { mcpId, tool };
    }
  }
  return null;
}
