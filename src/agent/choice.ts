import { mcpById } from "@/data/catalog";
import type { ChoiceVisual } from "@/data/types";
import { texts } from "@/i18n";
import { uid } from "@/lib/uid";
import { canResume, isActive } from "@/state/runMachine";
import { store } from "@/state/storeRef";
import type { Run, RunMessage, ToolTrace } from "@/state/types";
import { mcpCall, type McpCallResult } from "./bridge";
import { append, begin, end, runOf, save, update, type Control } from "./control";
import { friendlyError } from "./errors";
import { startMcp } from "./mcps";
import { mcpVisuals } from "./visuals/fromTools";

const t = texts({
  en: {
    note: (picked: string, result: string) =>
      `[OpenDoo note: in the plan block on screen the person picked ${picked}, and OpenDoo already ran pc_preview and pc_apply with exactly that. Don't apply it again. pc_apply returned: ${result}]`,
    recycleNote: (picked: string, result: string) =>
      `[OpenDoo note: in the files block on screen the person picked ${picked}, and OpenDoo already sent exactly those to the Recycle Bin with files_to_recycle_bin. Don't do it again. It returned: ${result}]`,
    noTool: "This tool isn't in this version of OpenDoo.",
  },
  "pt-BR": {
    note: (picked: string, result: string) =>
      `[Nota do OpenDoo: no bloco do plano na tela a pessoa marcou ${picked}, e o OpenDoo já rodou pc_preview e pc_apply com exatamente isso. Não aplique de novo. O pc_apply devolveu: ${result}]`,
    recycleNote: (picked: string, result: string) =>
      `[Nota do OpenDoo: no bloco de arquivos na tela a pessoa marcou ${picked}, e o OpenDoo já mandou exatamente esses para a Lixeira com files_to_recycle_bin. Não faça de novo. Devolveu: ${result}]`,
    noTool: "Esta ferramenta não está nesta versão do OpenDoo.",
  },
  es: {
    note: (picked: string, result: string) =>
      `[Nota de OpenDoo: en el bloque del plan en pantalla la persona marcó ${picked}, y OpenDoo ya ejecutó pc_preview y pc_apply con exactamente eso. No lo apliques de nuevo. pc_apply devolvió: ${result}]`,
    recycleNote: (picked: string, result: string) =>
      `[Nota de OpenDoo: en el bloque de archivos en pantalla la persona marcó ${picked}, y OpenDoo ya envió exactamente esos a la Papelera con files_to_recycle_bin. No lo hagas de nuevo. Devolvió: ${result}]`,
    noTool: "Esta herramienta no está en esta versión de OpenDoo.",
  },
});

/** O resultado que vai na nota para a IA: o bastante para ela responder perguntas depois. */
const MAX_NOTE_RESULT = 4_000;

/**
 * O que já foi aplicado de um bloco nesta conversa, por quem quer que tenha chamado (o bloco ou a própria IA). O bloco
 * de escolha se fecha com isso, sem estado próprio.
 */
export function appliedFrom(messages: RunMessage[], visual: ChoiceVisual): Applied | null {
  return visual.mcpId === "file-scout" ? recycledFrom(messages, visual) : planApplied(messages, visual.plan);
}

type Applied = { ids: string[]; result: Record<string, unknown> };

/** Os arquivos do bloco que já foram para a Lixeira: os caminhos que o files_to_recycle_bin diz ter movido. */
function recycledFrom(messages: RunMessage[], visual: ChoiceVisual): Applied | null {
  const items = new Set(visual.groups.flatMap(g => g.items.map(i => i.id)));
  for (const m of messages) {
    if (m.kind !== "step" || m.status !== "done" || m.tool?.mcpId !== "file-scout" || m.tool.name !== "files_to_recycle_bin") continue;
    const r = record(m.tool.result);
    const moved = ids(r.movidos).filter(path => items.has(path));
    if (moved.length) return { ids: moved, result: r };
  }
  return null;
}

/** Os ids da prévia de cada pc_apply que deu certo no plano. */
function planApplied(messages: RunMessage[], plan: string): Applied | null {
  const tokens = new Map<string, string[]>();
  let last: string[] = [];
  for (const m of messages) {
    if (m.kind !== "step" || m.status !== "done" || m.tool?.mcpId !== "agenticdisk") continue;
    const { name, args, result } = m.tool;
    const r = record(result);
    // A prévia de um agente chega sem os argumentos: os ids saem das linhas dela.
    const lines = Array.isArray(r.preview) ? r.preview.map(line => str(record(line).id)).filter(Boolean) : [];
    if (name === "pc_preview" && str(r.plan) === plan && str(r.token)) {
      last = lines.length ? lines : ids(record(args).actions);
      tokens.set(str(r.token), last);
    }
    if (name === "pc_apply" && str(r.plan) === plan && str(r.status) === "applied") {
      return { ids: tokens.get(str(record(args).token)) ?? last, result: r };
    }
  }
  return null;
}

/** O bloco pode aplicar: a conversa está parada esperando a pessoa, e não barrada. */
export const canChoose = (run: Run) => !isActive(run.status) && canResume(run.status);

/**
 * Aplica o que a pessoa marcou no bloco, sem passar pela IA: no agenticdisk, prévia e aplicação; no file-scout, a
 * Lixeira. Marcar e clicar é a confirmação; a IA recebe uma nota na próxima mensagem.
 */
export async function applyChoice(runId: string, visual: ChoiceVisual, picked: { id: string; label: string }[]): Promise<void> {
  const run = runOf(runId);
  if (!run || !canChoose(run) || !picked.length) return;
  store().dispatch({ type: "runEvent", runId, event: "resume" });
  const control = begin(runId);
  const mcp = mcpById.get(visual.mcpId);
  try {
    if (!mcp) throw new Error(t().noTool);
    await startMcp(mcp);
    const labels = picked.map(p => p.label).join(", ");
    if (visual.mcpId === "file-scout") {
      const result = await step(control, visual.mcpId, "files_to_recycle_bin", { arquivos: picked.map(p => p.id) });
      save(control, { note: t().recycleNote(labels, clipped(result)) });
    } else {
      const preview = await step(control, visual.mcpId, "pc_preview", { plan: visual.plan, actions: picked.map(p => p.id) });
      const token = str(record(preview).token);
      if (!control.aborted && token) {
        const result = await step(control, visual.mcpId, "pc_apply", { token });
        save(control, { note: t().note(labels, clipped(result)) });
      }
    }
  } catch {
    /* o passo que falhou já está na conversa */
  }
  end(control, "finish");
}

/** O erro já foi gravado no passo. */
class Recorded extends Error {}

function clipped(result: unknown): string {
  const text = JSON.stringify(result);
  return text.length > MAX_NOTE_RESULT ? `${text.slice(0, MAX_NOTE_RESULT)}...` : text;
}

/** Uma chamada ao MCP como passo da conversa, igual às da IA. Falhou: o passo mostra o erro e a promessa rejeita. */
async function step(control: Control, mcpId: string, name: string, args: Record<string, unknown>): Promise<unknown> {
  const mcp = mcpById.get(mcpId);
  const label = mcp?.labels?.[name] ?? name;
  const id = uid("step");
  append(control.runId, { id, kind: "step", label, detail: name, status: "running", tool: { name, args, source: "mcp", mcpId } });
  const t0 = performance.now();
  const trace = (result: unknown): ToolTrace => ({ name, args, source: "mcp", mcpId, result, ms: Math.round(performance.now() - t0) });
  try {
    const out = await mcpCall(mcpId, name, args);
    const parsed = parse(out);
    if (out.isError) {
      update(control.runId, id, { type: "stepFailed", tool: trace(parsed) });
      throw new Recorded(name);
    }
    // A prévia pedida pelo bloco repetiria a lista que a pessoa acabou de marcar: fica só o texto exato (`confirm`).
    const kept = name === "pc_preview" ? withoutLines(parsed) : parsed;
    const visuals = mcpVisuals(mcpId, name, kept);
    update(control.runId, id, { type: "stepDone", tool: { ...trace(kept), ...(visuals.length ? { visuals } : {}) } });
    return parsed;
  } catch (error) {
    if (!(error instanceof Recorded)) update(control.runId, id, { type: "stepFailed", tool: trace({ erro: friendlyError(error) }) });
    throw error;
  }
}

function withoutLines(result: unknown): unknown {
  const { preview: _lines, ...rest } = record(result);
  return rest;
}

function parse(result: McpCallResult): unknown {
  const text = (result.content ?? []).map(c => c.text ?? "").join("\n").trim();
  try {
    return JSON.parse(text);
  } catch {
    return result.structuredContent ?? text;
  }
}

const record = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown) => (typeof v === "string" ? v : "");
const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
