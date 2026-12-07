import { mcpById, mcps } from "@/data/catalog";
import type { Visual } from "@/data/types";
import { agenticdiskDraw } from "./fromAgenticdisk";
import { builtinDraw, builtinShapes } from "./fromBuiltin";
import { openMeteoVisuals } from "./fromOpenMeteo";
import { searchVisuals } from "./fromSearch";

/** Monta os blocos de um resultado. `mcpId`: o MCP que respondeu (os embutidos dividem os desenhistas). */
export type Drawer = (result: Record<string, unknown>, mcpId: string) => Visual[];

/** Reconhece um resultado pelo formato e diz de que ferramenta ele veio. */
export type Shape = (result: Record<string, unknown>) => string | null;

interface Entry {
  draw: Map<string, Drawer>;
  /** Os desenhistas recebem qualquer valor, e não só objetos (a busca devolve uma lista ou um texto). */
  anyValue?: boolean;
  /** Conferidos na ordem do registro, para resultados que chegam sem o nome da ferramenta (agentes ACP). */
  recognize?: Shape[];
}

/** O agenticdisk diz quem é no próprio resultado (`tool`, `command`). */
const agenticdiskShape: Shape = r => {
  if (r.tool !== "agenticdisk" || typeof r.command !== "string") return null;
  const tool = `pc_${r.command.replace(/-/g, "_")}`;
  return mcpById.get("agenticdisk")?.tools.includes(tool) ? tool : null;
};

const searchTools = ["duckduckgo_web_search", "duckduckgo_news_search"];

const builtinIds = mcps.filter(m => m.runtime.kind === "builtin").map(m => m.id);

/** Os MCPs que o OpenDoo sabe desenhar, cada um com os desenhistas por ferramenta e os formatos que reconhece. */
const registry: Record<string, Entry> = {
  agenticdisk: { draw: agenticdiskDraw, recognize: [agenticdiskShape] },
  ...Object.fromEntries(Object.entries(builtinShapes).map(([id, recognize]): [string, Entry] => [id, { draw: builtinDraw, recognize }])),
  ...Object.fromEntries(builtinIds.filter(id => !(id in builtinShapes)).map((id): [string, Entry] => [id, { draw: builtinDraw }])),
  "open-meteo": { draw: new Map([["weather_forecast", (r: unknown) => openMeteoVisuals("weather_forecast", r)]]) },
  "web-search": { draw: new Map(searchTools.map((tool): [string, Drawer] => [tool, (r: unknown) => searchVisuals(tool, r)])), anyValue: true },
};

/** Os resultados deste MCP viram blocos na conversa: alguma ferramenta dele no catálogo tem desenhista. */
export function drawsVisuals(mcpId: string): boolean {
  const entry = registry[mcpId];
  return Boolean(entry && mcpById.get(mcpId)?.tools.some(tool => entry.draw.has(tool)));
}

/** Blocos visuais do resultado de um MCP de verdade, para os MCPs que o OpenDoo sabe desenhar. */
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

/** A ferramenta que devolveu este resultado, reconhecida pelo formato. */
export function recognizeShape(r: Record<string, unknown>): { mcpId: string; tool: string } | null {
  for (const [mcpId, entry] of Object.entries(registry)) {
    for (const shape of entry.recognize ?? []) {
      const tool = shape(r);
      if (tool) return { mcpId, tool };
    }
  }
  return null;
}
