import { mcpById } from "@/data/catalog";
import type { ChoiceFilesKind, ChoiceVisual } from "@/data/types";
import { texts } from "@/i18n";
import { arr, record, str, strings } from "@/lib/json";
import { decodeMcpResult } from "@/lib/mcpResult";
import { uid } from "@/lib/uid";
import { canResume, isActive } from "@/state/runMachine";
import { store } from "@/state/storeRef";
import type { Run, RunMessage, ToolTrace } from "@/state/types";
import { mcpCall, type McpCallResult } from "./bridge";
import { alive, append, runLoop, runOf, save, update, type Control } from "./control";
import { friendlyError } from "./errors";
import { startMcp } from "./mcps";
import { undoMoves } from "./visuals/fromBuiltin";
import { mcpVisuals } from "./visuals/fromTools";

const t = texts({
  en: {
    note: (picked: string, result: string) =>
      `[OpenDoo note: in the plan block on screen the person picked ${picked}, and OpenDoo already ran pc_preview and pc_apply with exactly that. Don't apply it again. pc_apply returned: ${result}]`,
    recycleNote: (picked: string, result: string) =>
      `[OpenDoo note: in the files block on screen the person picked ${picked}, and OpenDoo already sent exactly those to the Recycle Bin with files_to_recycle_bin. Don't do it again. It returned: ${result}]`,
    moveNote: (picked: string, result: string) =>
      `[OpenDoo note: in the Downloads block on screen the person picked ${picked}, and OpenDoo already moved exactly those files with files_move. Don't move them again. It returned: ${result}]`,
    undoNote: (result: string) => `[OpenDoo note: the person clicked Undo on screen, and OpenDoo already moved the files back with files_move. It returned: ${result}]`,
    copyNote: (picked: string, dest: string, result: string) =>
      `[OpenDoo note: in the backup block on screen the person picked ${picked}, and OpenDoo already copied exactly those folders to ${dest} with files_copy. Don't copy again. It returned: ${result}]`,
    noTool: "This tool isn't in this version of OpenDoo.",
    notStarted: "The tool didn't start",
  },
  "pt-BR": {
    note: (picked: string, result: string) =>
      `[Nota do OpenDoo: no bloco do plano na tela a pessoa marcou ${picked}, e o OpenDoo já rodou pc_preview e pc_apply com exatamente isso. Não aplique de novo. O pc_apply devolveu: ${result}]`,
    recycleNote: (picked: string, result: string) =>
      `[Nota do OpenDoo: no bloco de arquivos na tela a pessoa marcou ${picked}, e o OpenDoo já mandou exatamente esses para a Lixeira com files_to_recycle_bin. Não faça de novo. Devolveu: ${result}]`,
    moveNote: (picked: string, result: string) =>
      `[Nota do OpenDoo: no bloco de Downloads na tela a pessoa marcou ${picked}, e o OpenDoo já moveu exatamente esses arquivos com files_move. Não mova de novo. Devolveu: ${result}]`,
    undoNote: (result: string) => `[Nota do OpenDoo: a pessoa clicou em Desfazer na tela, e o OpenDoo já moveu os arquivos de volta com files_move. Devolveu: ${result}]`,
    copyNote: (picked: string, dest: string, result: string) =>
      `[Nota do OpenDoo: no bloco do backup na tela a pessoa marcou ${picked}, e o OpenDoo já copiou exatamente essas pastas para ${dest} com files_copy. Não copie de novo. Devolveu: ${result}]`,
    noTool: "Esta ferramenta não está nesta versão do OpenDoo.",
    notStarted: "A ferramenta não iniciou",
  },
  es: {
    note: (picked: string, result: string) =>
      `[Nota de OpenDoo: en el bloque del plan en pantalla la persona marcó ${picked}, y OpenDoo ya ejecutó pc_preview y pc_apply con exactamente eso. No lo apliques de nuevo. pc_apply devolvió: ${result}]`,
    recycleNote: (picked: string, result: string) =>
      `[Nota de OpenDoo: en el bloque de archivos en pantalla la persona marcó ${picked}, y OpenDoo ya envió exactamente esos a la Papelera con files_to_recycle_bin. No lo hagas de nuevo. Devolvió: ${result}]`,
    moveNote: (picked: string, result: string) =>
      `[Nota de OpenDoo: en el bloque de Descargas en pantalla la persona marcó ${picked}, y OpenDoo ya movió exactamente esos archivos con files_move. No los muevas de nuevo. Devolvió: ${result}]`,
    undoNote: (result: string) => `[Nota de OpenDoo: la persona hizo clic en Deshacer en pantalla, y OpenDoo ya movió los archivos de vuelta con files_move. Devolvió: ${result}]`,
    copyNote: (picked: string, dest: string, result: string) =>
      `[Nota de OpenDoo: en el bloque de la copia en pantalla la persona marcó ${picked}, y OpenDoo ya copió exactamente esas carpetas a ${dest} con files_copy. No copies de nuevo. Devolvió: ${result}]`,
    noTool: "Esta herramienta no está en esta versión de OpenDoo.",
    notStarted: "La herramienta no se inició",
  },
});

/** O resultado que vai na nota para a IA: o bastante para ela responder perguntas depois. */
const MAX_NOTE_RESULT = 4_000;

/**
 * O que o botão do bloco faz: no agenticdisk, aplicar o plano; nas ferramentas de arquivos, o que fazer com o marcado
 * depende da ferramenta que montou o bloco (Lixeira, arrumar Downloads, backup).
 */
export type ChoiceKind = "plan" | ChoiceFilesKind;

export const choiceKind = (visual: ChoiceVisual): ChoiceKind => (visual.source === "agenticdisk" ? "plan" : visual.kind);

/** O MCP que aplica o bloco: o agenticdisk, ou o MCP de arquivos que o montou (um estreito nunca sobe a Lixeira). */
const choiceMcp = (visual: ChoiceVisual) => (visual.source === "agenticdisk" ? "agenticdisk" : visual.mcpId);

/**
 * As ferramentas cujo resultado registra uma mudança feita por um bloco (e a prévia que diz quais itens o pc_apply
 * aplicou). É por elas que um bloco sabe que já foi aplicado: quem guarda o histórico não pode cortá-las.
 */
export const appliedTools: ReadonlySet<string> = new Set(["pc_preview", "pc_apply", "files_move", "files_copy", "files_to_recycle_bin"]);

export type Applied = { ids: string[]; result: Record<string, unknown>; undone?: boolean };

/**
 * As mudanças já feitas numa conversa, lidas uma vez por versão das mensagens e divididas por todos os blocos dela.
 * Cada atualização da conversa troca o array `messages`, e o índice novo só é montado quando algum bloco pede.
 */
interface AppliedIndex {
  moves: ToolTrace[];
  copies: ToolTrace[];
  recycles: ToolTrace[];
  agenticdisk: ToolTrace[];
  byVisual: WeakMap<ChoiceVisual, Applied | null>;
}

const indexes = new WeakMap<RunMessage[], AppliedIndex>();

function indexOf(messages: RunMessage[]): AppliedIndex {
  let index = indexes.get(messages);
  if (index) return index;
  index = { moves: [], copies: [], recycles: [], agenticdisk: [], byVisual: new WeakMap() };
  for (const m of messages) {
    if (m.kind !== "step" || m.status !== "done" || !m.tool) continue;
    const tool = m.tool;
    if (tool.mcpId === "agenticdisk") index.agenticdisk.push(tool);
    else if (filesGroup(tool.mcpId)) {
      if (tool.name === "files_move") index.moves.push(tool);
      else if (tool.name === "files_copy") index.copies.push(tool);
      else if (tool.name === "files_to_recycle_bin") index.recycles.push(tool);
    }
  }
  indexes.set(messages, index);
  return index;
}

/**
 * O que já foi aplicado de um bloco nesta conversa, por quem quer que tenha chamado (o bloco ou a própria IA). O bloco
 * de escolha se fecha com isso, sem estado próprio.
 */
export function appliedFrom(messages: RunMessage[], visual: ChoiceVisual): Applied | null {
  const index = indexOf(messages);
  const cached = index.byVisual.get(visual);
  if (cached !== undefined) return cached;
  const applied = visual.source === "agenticdisk" ? planApplied(index.agenticdisk, visual.planId) : filesApplied(index, visual);
  index.byVisual.set(visual, applied);
  return applied;
}

function filesApplied(index: AppliedIndex, visual: ChoiceVisual & { source: "files" }): Applied | null {
  switch (visual.kind) {
    case "organize":
      return movedFrom(index.moves, visual);
    case "backup":
      return copiedFrom(index.copies, visual);
    case "recycle":
      return recycledFrom(index.recycles, visual);
  }
}

/** O file-scout e os MCPs estreitos de arquivos (arrumar, backup): o mesmo grupo de ferramentas no Rust. */
const filesGroup = (mcpId: string | undefined) => {
  const runtime = mcpId ? mcpById.get(mcpId)?.runtime : undefined;
  return runtime?.kind === "builtin" && ["files", "organize", "backup"].includes(runtime.group);
};

const key = (path: string) => path.replace(/^~[\\/]/, "").replace(/\//g, "\\").toLowerCase();

/** Os tipos do bloco de Downloads que já foram movidos, e se um files_move depois os levou de volta. */
function movedFrom(calls: ToolTrace[], visual: ChoiceVisual): Applied | null {
  const moves = calls.map(call => record(call.result));
  for (const [i, r] of moves.entries()) {
    const from = new Set(arr(r.movidos).map(m => key(str(m.de))));
    const picked = visual.groups.flatMap(g => g.items).filter(item => item.files?.some(f => from.has(key(f))));
    if (!picked.length) continue;
    const to = new Set(arr(r.movidos).map(m => key(str(m.para))));
    const undone = moves.slice(i + 1).some(later => arr(later.movidos).some(m => to.has(key(str(m.de)))));
    return { ids: picked.map(p => p.id), result: r, ...(undone ? { undone } : {}) };
  }
  return null;
}

/** As pastas do backup já copiadas para o destino do bloco. Sem os argumentos (agentes), vale o que veio marcado. */
function copiedFrom(calls: ToolTrace[], visual: ChoiceVisual): Applied | null {
  const dest = visual.destination?.path;
  if (!dest) return null;
  for (const call of calls) {
    const r = record(call.result);
    if (key(str(r.destino)).replace(/\\+$/, "") !== key(dest).replace(/\\+$/, "")) continue;
    const sent = new Set(strings(record(call.args).arquivos).map(key));
    const all = visual.groups.flatMap(g => g.items);
    const picked = sent.size ? all.filter(i => sent.has(key(i.id))) : all.filter(i => i.checked);
    return { ids: picked.map(i => i.id), result: r };
  }
  return null;
}

/** Os arquivos do bloco que já foram para a Lixeira: os caminhos que o files_to_recycle_bin diz ter movido. */
function recycledFrom(calls: ToolTrace[], visual: ChoiceVisual): Applied | null {
  const items = new Set(visual.groups.flatMap(g => g.items.map(i => i.id)));
  for (const call of calls) {
    const r = record(call.result);
    const moved = strings(r.movidos).filter(path => items.has(path));
    if (moved.length) return { ids: moved, result: r };
  }
  return null;
}

/** Os ids da prévia de cada pc_apply que deu certo no plano. */
function planApplied(calls: ToolTrace[], plan: string): Applied | null {
  const tokens = new Map<string, string[]>();
  let last: string[] = [];
  for (const { name, args, result } of calls) {
    const r = record(result);
    // A prévia de um agente chega sem os argumentos: os ids saem das linhas dela.
    const lines = Array.isArray(r.preview) ? r.preview.map(line => str(record(line).id)).filter(Boolean) : [];
    if (name === "pc_preview" && str(r.plan) === plan && str(r.token)) {
      last = lines.length ? lines : strings(record(args).actions);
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
 * Aplica o que a pessoa marcou no bloco, sem passar pela IA: no agenticdisk, prévia e aplicação; nas ferramentas de
 * arquivos, a Lixeira, a arrumação ou a cópia, no MCP que montou o bloco. Marcar e clicar é a confirmação; a IA recebe
 * uma nota na próxima mensagem.
 */
export async function applyChoice(runId: string, visual: ChoiceVisual, picked: { id: string; label: string }[]): Promise<void> {
  if (!picked.length) return;
  const mcpId = choiceMcp(visual);
  const ids = picked.map(p => p.id);
  const labels = picked.map(p => p.label).join(", ");
  await asChoice(runId, mcpId, async control => {
    if (visual.source === "agenticdisk") {
      const token = str(record(await step(control, mcpId, "pc_preview", { plan: visual.planId, actions: ids })).token);
      if (!alive(control) || !token) return null;
      return t().note(labels, clipped(await step(control, mcpId, "pc_apply", { token })));
    }
    switch (visual.kind) {
      case "organize": {
        const chosen = new Set(ids);
        const movimentos = visual.groups
          .flatMap(g => g.items)
          .flatMap(({ id, to, files }) => (to && chosen.has(id) ? (files ?? []).map(arquivo => ({ arquivo, pasta: to })) : []));
        return t().moveNote(labels, clipped(await step(control, mcpId, "files_move", { movimentos })));
      }
      case "backup": {
        const dest = visual.destination?.path ?? "";
        return t().copyNote(labels, dest, clipped(await step(control, mcpId, "files_copy", { arquivos: ids, destino: dest })));
      }
      case "recycle":
        return t().recycleNote(labels, clipped(await step(control, mcpId, "files_to_recycle_bin", { arquivos: ids })));
    }
  });
}

/**
 * Desfaz a arrumação de Downloads: cada arquivo movido volta para a pasta de onde saiu, sem sobrescrever nada. Pelo
 * mesmo MCP que arrumou.
 */
export async function undoMove(runId: string, visual: ChoiceVisual, result: Record<string, unknown>): Promise<void> {
  const movimentos = undoMoves(result);
  if (!movimentos.length) return;
  const mcpId = choiceMcp(visual);
  await asChoice(runId, mcpId, async control => t().undoNote(clipped(await step(control, mcpId, "files_move", { movimentos }))));
}

/**
 * Roda o pedido do bloco como uma volta da conversa sem a IA: a execução retoma, cada chamada vira um passo e o que
 * foi feito vira nota. Duas escolhas antes da próxima mensagem da pessoa somam as notas: a IA fica sabendo das duas.
 */
async function asChoice(runId: string, mcpId: string, work: (control: Control) => Promise<string | null>): Promise<void> {
  const run = runOf(runId);
  if (!run || !canChoose(run)) return;
  store().dispatch({ type: "runEvent", runId, event: "resume" });
  await runLoop(
    runId,
    t().notStarted,
    async control => {
      const mcp = mcpById.get(mcpId);
      if (!mcp) throw new Error(t().noTool);
      await startMcp(mcp);
      const note = await work(control);
      const before = runOf(runId)?.note;
      if (note) save(control, { note: before ? `${before}\n\n${note}` : note });
      return "finish";
    },
    // Uma chamada que falhou já aparece no passo dela; um MCP que nem iniciou ainda não está na conversa.
    { onError: "finish", quiet: error => error instanceof Recorded },
  );
}

/** O erro já foi gravado no passo. */
class Recorded extends Error {}

function clipped(result: unknown): string {
  const text = JSON.stringify(result);
  return text.length > MAX_NOTE_RESULT ? `${text.slice(0, MAX_NOTE_RESULT)}...` : text;
}

/** Uma chamada ao MCP como passo da conversa, igual às da IA. Falhou: o passo mostra o erro e a promessa rejeita. */
async function step(control: Control, mcpId: string, name: string, args: Record<string, unknown>): Promise<unknown> {
  const label = mcpById.get(mcpId)?.labels?.[name] ?? name;
  const id = uid("step");
  append(control.runId, { id, kind: "step", label, detail: name, status: "running", tool: { name, args, source: "mcp", mcpId } });
  const t0 = performance.now();
  const trace = (result: unknown): ToolTrace => ({ name, args, source: "mcp", mcpId, result, ms: Math.round(performance.now() - t0) });
  let out: McpCallResult;
  try {
    out = await mcpCall(mcpId, name, args);
  } catch (error) {
    update(control.runId, id, { type: "stepFailed", tool: trace({ erro: friendlyError(error) }) });
    throw new Recorded(name);
  }
  const parsed = decodeMcpResult(out).value;
  if (out.isError) {
    update(control.runId, id, { type: "stepFailed", tool: trace(parsed) });
    throw new Recorded(name);
  }
  // A prévia pedida pelo bloco repetiria a lista que a pessoa acabou de marcar: fica só o texto exato (`confirm`).
  const kept = name === "pc_preview" ? withoutLines(parsed) : parsed;
  const visuals = mcpVisuals(mcpId, name, kept);
  update(control.runId, id, { type: "stepDone", tool: { ...trace(kept), ...(visuals.length ? { visuals } : {}) } });
  return parsed;
}

function withoutLines(result: unknown): unknown {
  const { preview: _lines, ...rest } = record(result);
  return rest;
}
