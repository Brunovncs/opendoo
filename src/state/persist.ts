import { appliedTools } from "@/agent/choice";
import { texts } from "@/i18n";
import { createSignal } from "@/lib/signal";
import { isActive } from "./runMachine";
import { runKey, savedRunIds, SCHEMA_VERSION, STORAGE_KEY } from "./storage";
import { storageKeys } from "./storageKeys";
import { clearLoadDamage, loadDamage, loadedNewer, onStoreChange, store } from "./storeRef";
import type { AppState, ChatMessage, Run, RunMessage } from "./types";

const t = texts({
  en: {
    damaged: "OpenDoo couldn't save your changes. What was already saved was kept.",
    trimmed: "The history got too big to save in full: the oldest conversations won't show up when the app opens again.",
    failed: "OpenDoo couldn't save your changes on this computer.",
    full: "There's no space left to save your changes. Clearing the history in History frees up space.",
    newer: "These settings were saved by a newer version of OpenDoo. To protect them, nothing you change now is saved. Update OpenDoo to keep using them.",
    cut: "[cut to fit in storage]",
  },
  "pt-BR": {
    damaged: "O OpenDoo não conseguiu guardar as suas mudanças. O que já estava salvo foi mantido.",
    trimmed: "O histórico ficou grande demais para guardar inteiro: as conversas mais antigas não vão aparecer quando o app abrir de novo.",
    failed: "O OpenDoo não conseguiu guardar as suas mudanças neste computador.",
    full: "Não sobrou espaço para guardar as suas mudanças. Apagar o histórico em Histórico libera espaço.",
    newer: "Estes dados foram gravados por uma versão mais nova do OpenDoo. Para protegê-los, nada do que você mudar agora é guardado. Atualize o OpenDoo para continuar usando.",
    cut: "[cortado para caber no armazenamento]",
  },
  es: {
    damaged: "OpenDoo no pudo guardar tus cambios. Lo que ya estaba guardado se mantuvo.",
    trimmed: "El historial creció demasiado para guardarlo completo: las conversaciones más antiguas no van a aparecer cuando la app se abra de nuevo.",
    failed: "OpenDoo no pudo guardar tus cambios en esta computadora.",
    full: "No queda espacio para guardar tus cambios. Borrar el historial en Historial libera espacio.",
    newer: "Estos datos los guardó una versión más nueva de OpenDoo. Para protegerlos, no se guarda nada de lo que cambies ahora. Actualiza OpenDoo para seguir usándolos.",
    cut: "[recortado para caber en el almacenamiento]",
  },
  fr: {
    damaged: "OpenDoo n'a pas pu enregistrer vos changements. Ce qui était déjà enregistré a été conservé.",
    trimmed: "L'historique est devenu trop gros pour être enregistré en entier : les conversations les plus anciennes n'apparaîtront pas à la prochaine ouverture de l'application.",
    failed: "OpenDoo n'a pas pu enregistrer vos changements sur cet ordinateur.",
    full: "Il n'y a plus de place pour enregistrer vos changements. Effacer l'historique dans Historique libère de la place.",
    newer: "Ces données ont été enregistrées par une version plus récente d'OpenDoo. Pour les protéger, rien de ce que vous changez maintenant n'est enregistré. Mettez OpenDoo à jour pour continuer à les utiliser.",
    cut: "[coupé pour tenir dans le stockage]",
  },
  "zh-CN": {
    damaged: "OpenDoo 没能保存你的更改。已经保存的内容都还在。",
    trimmed: "历史记录太大，无法完整保存：下次打开应用时，最早的对话不会显示。",
    failed: "OpenDoo 没能在这台电脑上保存你的更改。",
    full: "没有空间保存你的更改了。在“历史记录”中清除历史记录可以腾出空间。",
    newer: "这些数据是由更新版本的 OpenDoo 保存的。为了保护它们，你现在做的任何更改都不会保存。请更新 OpenDoo 后继续使用。",
    cut: "[为节省存储空间已截断]",
  },
  ja: {
    damaged: "OpenDooは変更を保存できませんでした。保存済みの内容はそのまま残っています。",
    trimmed: "履歴が大きくなりすぎて全部は保存できません。次にアプリを開いたとき、古い会話は表示されません。",
    failed: "OpenDooはこのPCに変更を保存できませんでした。",
    full: "変更を保存する空き容量がありません。「履歴」で履歴を消去すると空きができます。",
    newer: "このデータはOpenDooの新しいバージョンで保存されました。データを守るため、今の変更は保存されません。引き続き使うにはOpenDooを更新してください。",
    cut: "[保存容量に収めるため省略]",
  },
});

type Warning = "damaged" | "trimmed" | "failed" | "full" | "newer";

const BACKUP_KEY = storageKeys.backup;

/** Durante o streaming o estado muda a cada 60 ms: grava a cada 3 s. */
const IDLE_MS = 500;
const ACTIVE_MS = 3000;

/** O estado lido só é gravado após a 1ª mudança: um salvo danificado vira cópia antes. */
export function startPersisting() {
  const { get } = store();
  let saved = get();
  let timer: number | null = null;
  let due = 0;

  const flush = () => {
    if (timer !== null) window.clearTimeout(timer);
    timer = null;
    const state = get();
    if (state !== saved && write(localStorage, state)) saved = state;
  };

  const schedule = (state: AppState) => {
    const delay = state.runs.some(r => isActive(r.status)) ? ACTIVE_MS : IDLE_MS;
    const at = Date.now() + delay;
    if (timer !== null && due <= at) return;
    if (timer !== null) window.clearTimeout(timer);
    due = at;
    timer = window.setTimeout(flush, delay);
  };

  const unsubscribe = onStoreChange(schedule);
  window.addEventListener("beforeunload", flush);
  return () => {
    unsubscribe();
    window.removeEventListener("beforeunload", flush);
    flush();
  };
}

let lastBase: string | null = null;
const written = new Map<string, Run>();

const levels: { prune: Prune; keepRuns: number }[] = [
  { prune: { recent: 10, limit: 20_000 }, keepRuns: Infinity },
  { prune: { recent: 0, limit: 2_000 }, keepRuns: Infinity },
  { prune: { recent: 0, limit: 2_000 }, keepRuns: 20 },
  { prune: { recent: 0, limit: 2_000 }, keepRuns: 10 },
  { prune: { recent: 0, limit: 2_000 }, keepRuns: 0 },
];

export function write(storage: Storage, state: AppState): boolean {
  // Gravado por um OpenDoo mais novo: não grava por cima.
  if (loadedNewer() !== null) {
    setWarning("newer");
    return false;
  }
  const damage = loadDamage();
  if (damage) {
    if (damage.raw === null || !backup(storage, damage.raw)) {
      setWarning("damaged");
      return false;
    }
    clearLoadDamage();
  }
  try {
    moveOldRuns(storage, state.runs);
  } catch (error) {
    // Sem espaço nem para uma conversa a mais: nada é cortado, o salvo antigo fica inteiro.
    setWarning(isQuota(error) ? "full" : "failed");
    return false;
  }
  for (const [i, level] of levels.entries()) {
    const next = compact(state, level.prune, level.keepRuns);
    try {
      // Um nível que tira conversas libera o espaço delas antes de gravar o resto.
      if (next.runs.length < state.runs.length) removeStale(storage, next.runs);
      writeRuns(storage, next.runs);
      writeBase(storage, next);
      removeStale(storage, next.runs);
      setWarning(level.keepRuns < state.runs.length ? "trimmed" : null);
      if (i > 0) console.warn(`Estado gravado com cortes (nível ${i}).`);
      return true;
    } catch (error) {
      if (!isQuota(error)) {
        setWarning("failed");
        return false;
      }
    }
  }
  setWarning("full");
  return false;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Até a 0.5.5 as conversas ficavam na chave principal: move uma a uma, sem ocupar o dobro da cota. */
function moveOldRuns(storage: Storage, runs: Run[]) {
  const raw = storage.getItem(STORAGE_KEY);
  if (raw === null || raw === lastBase || !raw.includes('"runs"')) return;
  let base: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || !Array.isArray(parsed.runs)) return;
    base = parsed;
  } catch {
    return;
  }
  let left = base.runs as unknown[];
  for (const run of runs) {
    const rest = left.filter(r => !(isRecord(r) && r.id === run.id));
    if (rest.length === left.length) continue;
    storage.setItem(runKey(run.id), JSON.stringify(run));
    written.set(run.id, run);
    left = rest;
    storage.setItem(STORAGE_KEY, JSON.stringify({ ...base, runs: left }));
  }
}

/** Conversas antes da chave principal: o índice nunca aponta para uma que não foi gravada. */
function writeRuns(storage: Storage, runs: Run[]) {
  for (const run of runs) {
    if (written.get(run.id) === run) continue;
    storage.setItem(runKey(run.id), JSON.stringify(run));
    written.set(run.id, run);
  }
}

function writeBase(storage: Storage, state: AppState) {
  const { runs, ...rest } = state;
  const text = JSON.stringify({ schema: SCHEMA_VERSION, ...rest, runIds: runs.map(r => r.id) });
  if (text === lastBase) return;
  storage.setItem(STORAGE_KEY, text);
  lastBase = text;
}

function removeStale(storage: Storage, runs: Run[]) {
  const kept = new Set(runs.map(r => r.id));
  for (const id of savedRunIds(storage)) {
    if (kept.has(id)) continue;
    storage.removeItem(runKey(id));
    written.delete(id);
  }
}

function backup(storage: Storage, raw: string): boolean {
  try {
    storage.setItem(BACKUP_KEY, raw);
    return true;
  } catch {
    return false;
  }
}

const isQuota = (error: unknown) => error instanceof DOMException && (error.name === "QuotaExceededError" || error.name === "NS_ERROR_DOM_QUOTA_REACHED" || error.code === 22);

type Prune = { recent: number; limit: number };

export function compact(state: AppState, prune: Prune, keepRuns: number): AppState {
  const kept = keepRuns >= state.runs.length ? state.runs : state.runs.filter((r, i) => i < keepRuns || isActive(r.status));
  return { ...state, runs: kept.map((run, i) => (i < prune.recent || isActive(run.status) ? run : pruneRun(run, prune.limit))) };
}

const pruned = new Map<number, WeakMap<Run, Run>>();

function pruneRun(run: Run, limit: number): Run {
  let cache = pruned.get(limit);
  if (!cache) pruned.set(limit, (cache = new WeakMap()));
  const hit = cache.get(run);
  if (hit) return hit;
  const messages = run.messages.map(m => pruneMessage(m, limit));
  const next: Run = run.engine === "local" || run.engine === "cloud" ? { ...run, messages, history: run.history.map(h => pruneHistory(h, limit)) } : { ...run, messages };
  cache.set(run, next);
  return next;
}

/** Resultados de mudanças aplicadas ficam inteiros: é por eles que o bloco sabe que já aplicou. */
function pruneMessage(message: RunMessage, limit: number): RunMessage {
  if (message.kind !== "step" || !message.tool || message.tool.result === undefined || appliedTools.has(message.tool.name)) return message;
  const text = typeof message.tool.result === "string" ? message.tool.result : JSON.stringify(message.tool.result);
  if (!text || text.length <= limit) return message;
  return { ...message, tool: { ...message.tool, result: cut(text, limit) } };
}

function pruneHistory(message: ChatMessage, limit: number): ChatMessage {
  if (message.role !== "tool" || message.content.length <= limit) return message;
  return { ...message, content: cut(message.content, limit) };
}

const cut = (text: string, limit: number) => `${text.slice(0, limit)}\n${t().cut}`;

const warning = createSignal<Warning | null>(null);

const setWarning = warning.set;

export function useStorageWarning(): string | null {
  const current = warning.use();
  return current && t()[current];
}
