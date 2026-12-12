import { mcpById } from "@/data/catalog";
import type { ChoiceFilesKind, ChoiceVisual } from "@/data/types";
import { texts } from "@/i18n";
import { arr, record, str, strings } from "@/lib/json";
import { decodeMcpResult } from "@/lib/mcpResult";
import { uid } from "@/lib/uid";
import { canResume, isActive } from "@/state/runMachine";
import { store } from "@/state/storeRef";
import type { Run, RunMessage, ToolTrace } from "@/state/types";
import type { McpCallResult } from "./bridge";
import { alive, append, runLoop, runOf, save, update, type Control } from "./control";
import { friendlyError } from "./errors";
import { startMcp } from "./mcps";
import { port } from "./port";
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
  fr: {
    note: (picked: string, result: string) =>
      `[Note d'OpenDoo : dans le bloc du plan à l'écran, la personne a coché ${picked}, et OpenDoo a déjà exécuté pc_preview et pc_apply avec exactement cela. Ne l'applique pas à nouveau. pc_apply a renvoyé : ${result}]`,
    recycleNote: (picked: string, result: string) =>
      `[Note d'OpenDoo : dans le bloc des fichiers à l'écran, la personne a coché ${picked}, et OpenDoo a déjà envoyé exactement ceux-là à la Corbeille avec files_to_recycle_bin. Ne le refais pas. Cela a renvoyé : ${result}]`,
    moveNote: (picked: string, result: string) =>
      `[Note d'OpenDoo : dans le bloc des Téléchargements à l'écran, la personne a coché ${picked}, et OpenDoo a déjà déplacé exactement ces fichiers avec files_move. Ne les déplace pas à nouveau. Cela a renvoyé : ${result}]`,
    undoNote: (result: string) => `[Note d'OpenDoo : la personne a cliqué sur Annuler à l'écran, et OpenDoo a déjà remis les fichiers en place avec files_move. Cela a renvoyé : ${result}]`,
    copyNote: (picked: string, dest: string, result: string) =>
      `[Note d'OpenDoo : dans le bloc de la sauvegarde à l'écran, la personne a coché ${picked}, et OpenDoo a déjà copié exactement ces dossiers vers ${dest} avec files_copy. Ne copie pas à nouveau. Cela a renvoyé : ${result}]`,
    noTool: "Cet outil n'est pas dans cette version d'OpenDoo.",
    notStarted: "L'outil n'a pas démarré",
  },
  "zh-CN": {
    note: (picked: string, result: string) =>
      `[OpenDoo 备注：在屏幕上的计划区块中，这个人勾选了 ${picked}，OpenDoo 已经按这些内容运行了 pc_preview 和 pc_apply。不要再次应用。pc_apply 返回：${result}]`,
    recycleNote: (picked: string, result: string) =>
      `[OpenDoo 备注：在屏幕上的文件区块中，这个人勾选了 ${picked}，OpenDoo 已经用 files_to_recycle_bin 把这些文件送到回收站。不要再做一次。返回：${result}]`,
    moveNote: (picked: string, result: string) =>
      `[OpenDoo 备注：在屏幕上的“下载”区块中，这个人勾选了 ${picked}，OpenDoo 已经用 files_move 移动了这些文件。不要再次移动。返回：${result}]`,
    undoNote: (result: string) => `[OpenDoo 备注：这个人在屏幕上点击了“撤销”，OpenDoo 已经用 files_move 把文件移回原处。返回：${result}]`,
    copyNote: (picked: string, dest: string, result: string) =>
      `[OpenDoo 备注：在屏幕上的备份区块中，这个人勾选了 ${picked}，OpenDoo 已经用 files_copy 把这些文件夹复制到 ${dest}。不要再次复制。返回：${result}]`,
    noTool: "这个版本的 OpenDoo 中没有这个工具。",
    notStarted: "工具没有启动",
  },
  ja: {
    note: (picked: string, result: string) =>
      `[OpenDoo からのメモ：画面のプラン ブロックで、その人は ${picked} を選びました。OpenDoo はそのとおりに pc_preview と pc_apply をすでに実行しています。もう一度適用しないでください。pc_apply の結果：${result}]`,
    recycleNote: (picked: string, result: string) =>
      `[OpenDoo からのメモ：画面のファイル ブロックで、その人は ${picked} を選びました。OpenDoo は files_to_recycle_bin でそれらをすでにごみ箱に送っています。もう一度行わないでください。結果：${result}]`,
    moveNote: (picked: string, result: string) =>
      `[OpenDoo からのメモ：画面の「ダウンロード」ブロックで、その人は ${picked} を選びました。OpenDoo は files_move でそれらのファイルをすでに移動しています。もう一度移動しないでください。結果：${result}]`,
    undoNote: (result: string) => `[OpenDoo からのメモ：その人は画面で「元に戻す」をクリックしました。OpenDoo は files_move でファイルをすでに元の場所に戻しています。結果：${result}]`,
    copyNote: (picked: string, dest: string, result: string) =>
      `[OpenDoo からのメモ：画面のバックアップ ブロックで、その人は ${picked} を選びました。OpenDoo は files_copy でそれらのフォルダーをすでに ${dest} にコピーしています。もう一度コピーしないでください。結果：${result}]`,
    noTool: "このツールはこのバージョンの OpenDoo にはありません。",
    notStarted: "ツールが起動しませんでした",
  },
});

const MAX_NOTE_RESULT = 4_000;

export type ChoiceKind = "plan" | ChoiceFilesKind;

export const choiceKind = (visual: ChoiceVisual): ChoiceKind => (visual.source === "agenticdisk" ? "plan" : visual.kind);

const choiceMcp = (visual: ChoiceVisual) => (visual.source === "agenticdisk" ? "agenticdisk" : visual.mcpId);

/** Um bloco sabe que já foi aplicado por estas: o corte do histórico não pode tirá-las. */
export const appliedTools: ReadonlySet<string> = new Set(["pc_preview", "pc_apply", "files_move", "files_copy", "files_to_recycle_bin"]);

export type Applied = { ids: string[]; result: Record<string, unknown>; undone?: boolean };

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

const filesGroup = (mcpId: string | undefined) => {
  const runtime = mcpId ? mcpById.get(mcpId)?.runtime : undefined;
  return runtime?.kind === "builtin" && ["files", "organize", "backup"].includes(runtime.group);
};

const key = (path: string) => path.replace(/^~[\\/]/, "").replace(/\//g, "\\").toLowerCase();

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

function recycledFrom(calls: ToolTrace[], visual: ChoiceVisual): Applied | null {
  const items = new Set(visual.groups.flatMap(g => g.items.map(i => i.id)));
  for (const call of calls) {
    const r = record(call.result);
    const moved = strings(r.movidos).filter(path => items.has(path));
    if (moved.length) return { ids: moved, result: r };
  }
  return null;
}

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

export const canChoose = (run: Run) => !isActive(run.status) && canResume(run.status);

/** Marcar e clicar é a confirmação (decisão 12); a IA só recebe uma nota depois. */
export async function applyChoice(runId: string, visual: ChoiceVisual, picked: { id: string; label: string }[]): Promise<void> {
  if (!picked.length) return;
  const mcpId = choiceMcp(visual);
  const ids = picked.map(p => p.id);
  const labels = picked.map(p => p.label).join(", ");
  await asChoice(runId, mcpId, async control => {
    if (visual.source === "agenticdisk") {
      const token = str(record(await step(control, mcpId, "pc_preview", { plan: visual.planId, actions: ids })).token);
      if (!alive(control) || !token) return null;
      return t().note(labels, clipped(await step(control, mcpId, "pc_apply", { token }, true)));
    }
    switch (visual.kind) {
      case "organize": {
        const chosen = new Set(ids);
        const movimentos = visual.groups
          .flatMap(g => g.items)
          .flatMap(({ id, to, files }) => (to && chosen.has(id) ? (files ?? []).map(arquivo => ({ arquivo, pasta: to })) : []));
        return t().moveNote(labels, clipped(await step(control, mcpId, "files_move", { movimentos }, true)));
      }
      case "backup": {
        const dest = visual.destination?.path ?? "";
        return t().copyNote(labels, dest, clipped(await step(control, mcpId, "files_copy", { arquivos: ids, destino: dest }, true)));
      }
      case "recycle":
        return t().recycleNote(labels, clipped(await step(control, mcpId, "files_to_recycle_bin", { arquivos: ids }, true)));
    }
  });
}

export async function undoMove(runId: string, visual: ChoiceVisual, result: Record<string, unknown>): Promise<void> {
  const movimentos = undoMoves(result);
  if (!movimentos.length) return;
  const mcpId = choiceMcp(visual);
  await asChoice(runId, mcpId, async control => t().undoNote(clipped(await step(control, mcpId, "files_move", { movimentos }, true))));
}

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
    { onError: "finish", quiet: error => error instanceof Recorded },
  );
}

class Recorded extends Error {}

function clipped(result: unknown): string {
  const text = JSON.stringify(result);
  return text.length > MAX_NOTE_RESULT ? `${text.slice(0, MAX_NOTE_RESULT)}...` : text;
}

/** `approved`: a pessoa marcou e confirmou este passo no bloco de escolha; o Rust recebe o bilhete dele. */
async function step(control: Control, mcpId: string, name: string, args: Record<string, unknown>, approved = false): Promise<unknown> {
  const label = mcpById.get(mcpId)?.labels?.[name] ?? name;
  const id = uid("step");
  append(control.runId, { id, kind: "step", label, detail: name, status: "running", tool: { name, args, source: "mcp", mcpId } });
  const t0 = performance.now();
  const trace = (result: unknown): ToolTrace => ({ name, args, source: "mcp", mcpId, result, ms: Math.round(performance.now() - t0) });
  let out: McpCallResult;
  try {
    out = await port().mcpCall(mcpId, name, args, approved ? await port().approvalGrant(mcpId, name, args) : undefined);
  } catch (error) {
    update(control.runId, id, { type: "stepFailed", tool: trace({ erro: friendlyError(error) }) });
    throw new Recorded(name);
  }
  const parsed = decodeMcpResult(out).value;
  if (out.isError) {
    update(control.runId, id, { type: "stepFailed", tool: trace(parsed) });
    throw new Recorded(name);
  }
  const kept = name === "pc_preview" ? withoutLines(parsed) : parsed;
  const visuals = mcpVisuals(mcpId, name, kept);
  update(control.runId, id, { type: "stepDone", tool: { ...trace(kept), ...(visuals.length ? { visuals } : {}) } });
  return parsed;
}

function withoutLines(result: unknown): unknown {
  const { preview: _lines, ...rest } = record(result);
  return rest;
}
