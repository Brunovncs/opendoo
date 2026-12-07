import { useEffect } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { desktop, errorText } from "@/agent/bridge";
import { texts } from "@/i18n";
import { createSignal } from "@/lib/signal";
import { useAgentInstalling } from "@/agent/useAgents";
import { useStoreSelector } from "@/state/context";
import { isActive } from "@/state/runMachine";
import { storageKeys } from "@/state/storageKeys";

/**
 * Atualização automática como máquina de estados explícita. A tela só lê o estado; quem muda é `send`, que aplica
 * a tabela abaixo. Evento fora da tabela é ignorado (por exemplo, um "verificar" no meio de um download).
 *
 *   idle|upToDate|error --check--> checking --found--> available --download--> downloading --downloaded--> ready
 *   checking --none--> upToDate        ready --install--> installing (o Windows fecha o app e o instalador reabre)
 *   checking|downloading|installing --fail--> error
 *   error (no download ou na instalação) --download--> downloading
 *
 * Todo erro tem saída: verificar de novo vale para qualquer um, e baixar de novo vale para os dois que já têm uma
 * versão. Uma instalação que falha também recomeça pelo download, porque o plugin descarta o pacote baixado ao
 * tentar instalar.
 */
export type UpdateState =
  | { status: "idle" }
  | { status: "checking"; manual: boolean }
  | { status: "upToDate"; checkedAt: number }
  | { status: "available"; version: string; notes?: string }
  | { status: "downloading"; version: string; notes?: string; received: number; total?: number }
  | { status: "ready"; version: string; notes?: string }
  | { status: "installing"; version: string }
  | { status: "error"; during: "check" | "download" | "install"; message: string; version?: string };

type UpdateEvent =
  | { type: "check"; manual: boolean }
  | { type: "found"; version: string; notes?: string }
  | { type: "none" }
  | { type: "download" }
  | { type: "progress"; received: number; total?: number }
  | { type: "downloaded" }
  | { type: "install" }
  | { type: "fail"; message: string };

/** Dá para procurar uma versão agora. Com uma atualização encontrada, baixando ou pronta, a busca não a atropela. */
export const canCheck = (state: UpdateState) => state.status === "idle" || state.status === "upToDate" || state.status === "error";

function transition(state: UpdateState, event: UpdateEvent): UpdateState {
  switch (event.type) {
    case "check":
      return canCheck(state) ? { status: "checking", manual: event.manual } : state;
    case "found":
      return state.status === "checking" ? { status: "available", version: event.version, notes: event.notes } : state;
    case "none":
      return state.status === "checking" ? { status: "upToDate", checkedAt: Date.now() } : state;
    case "download":
      if (state.status === "available") return { status: "downloading", version: state.version, notes: state.notes, received: 0 };
      if (state.status === "error" && state.during !== "check" && state.version) return { status: "downloading", version: state.version, received: 0 };
      return state;
    case "progress":
      return state.status === "downloading" ? { ...state, received: event.received, total: event.total ?? state.total } : state;
    case "downloaded":
      return state.status === "downloading" ? { status: "ready", version: state.version, notes: state.notes } : state;
    case "install":
      return state.status === "ready" ? { status: "installing", version: state.version } : state;
    case "fail": {
      const during = state.status === "checking" ? "check" : state.status === "downloading" ? "download" : state.status === "installing" ? "install" : null;
      if (!during) return state;
      return { status: "error", during, message: event.message, version: "version" in state ? state.version : undefined };
    }
  }
}

const t = texts({
  en: {
    noServer: "the update server didn't respond.",
    badSignature: "the update's signature doesn't match, so it wasn't installed.",
    timeout: "the connection took too long.",
    offline: "no internet connection.",
    runActive: "A conversation is in progress: restart when it finishes.",
    agentInstalling: "An AI is being installed: restart when it finishes.",
  },
  "pt-BR": {
    noServer: "o servidor de atualizações não respondeu.",
    badSignature: "a assinatura da atualização não confere, então ela não foi instalada.",
    timeout: "a conexão demorou demais.",
    offline: "sem conexão com a internet.",
    runActive: "Uma conversa está em andamento: reinicie quando ela terminar.",
    agentInstalling: "Uma IA está sendo instalada: reinicie quando terminar.",
  },
  es: {
    noServer: "el servidor de actualizaciones no respondió.",
    badSignature: "la firma de la actualización no coincide, así que no se instaló.",
    timeout: "la conexión tardó demasiado.",
    offline: "sin conexión a internet.",
    runActive: "Hay una conversación en curso: reinicia cuando termine.",
    agentInstalling: "Se está instalando una IA: reinicia cuando termine.",
  },
});

/** O plugin responde em inglês técnico; os erros que a pessoa pode ver ganham uma frase simples no idioma do app. */
function friendly(error: unknown): string {
  const text = errorText(error);
  if (/valid release JSON|did not respond|404/i.test(text)) return t().noServer;
  if (/signature/i.test(text)) return t().badSignature;
  if (/timed out|timeout/i.test(text)) return t().timeout;
  if (/dns|connect|network|offline/i.test(text)) return t().offline;
  return text;
}

const state = createSignal<UpdateState>({ status: "idle" });
let pending: Update | null = null;
let lastCheck = 0;

function send(event: UpdateEvent) {
  state.set(transition(state.get(), event));
}

export const useUpdateState = state.use;

export async function checkForUpdate(manual = false) {
  if (!desktop) return;
  const before = state.get();
  send({ type: "check", manual });
  if (state.get() === before) return;
  lastCheck = Date.now();
  try {
    const update = await check({ timeout: 20_000 });
    // A busca anterior pode ter deixado um pacote baixado na memória (erro no download ou na instalação).
    void pending?.close().catch(() => undefined);
    pending = update;
    if (update) send({ type: "found", version: update.version, notes: update.body ?? undefined });
    else send({ type: "none" });
  } catch (error) {
    send({ type: "fail", message: friendly(error) });
  }
}

export async function downloadUpdate() {
  if (!pending) return;
  const before = state.get();
  send({ type: "download" });
  if (state.get() === before) return;
  let received = 0;
  let total: number | undefined;
  try {
    await pending.download(event => {
      if (event.event === "Started") total = event.data.contentLength ?? undefined;
      if (event.event === "Progress") received += event.data.chunkLength;
      send({ type: "progress", received, total });
    });
    send({ type: "downloaded" });
  } catch (error) {
    send({ type: "fail", message: friendly(error) });
  }
}

/**
 * Por que reiniciar agora atrapalharia: o instalador fecha o app, e uma conversa trabalhando ou um agente instalando
 * ficariam pela metade. `null`: pode reiniciar.
 */
export function installBlocker(running: boolean, installingAgent: boolean): string | null {
  if (running) return t().runActive;
  if (installingAgent) return t().agentInstalling;
  return null;
}

/** O motivo de agora, para a barra (acompanha as conversas e as instalações). */
export function useInstallBlocker(): string | null {
  const running = useStoreSelector(s => s.runs.some(r => isActive(r.status)));
  return installBlocker(running, useAgentInstalling());
}

/** A atualização que começou a instalar: se o app abrir de novo na versão de antes, ela não terminou. */
interface PendingUpdate {
  from: string;
  to: string;
  at: number;
}

/** Depois de uma semana o registro já não diz nada: a pessoa pode ter voltado de versão de propósito. */
const PENDING_FOR = 7 * 24 * 60 * 60 * 1000;

/** Lê o registro ao abrir: `to` quando a instalação não terminou (ainda na versão `from`). Fora disso, apaga. */
export function unfinishedUpdate(version: string, saved: string | null, now = Date.now()): { to: string; keep: boolean } | null {
  if (!saved) return null;
  let record: Partial<PendingUpdate> | null = null;
  try {
    record = JSON.parse(saved) as Partial<PendingUpdate> | null;
  } catch {
    return { to: "", keep: false };
  }
  const { from, to, at } = record ?? {};
  if (typeof from !== "string" || typeof to !== "string" || typeof at !== "number" || from !== version || now - at > PENDING_FOR) return { to: "", keep: false };
  return { to, keep: true };
}

function markPending(to: string) {
  const from = versionInfo.get().version;
  if (!from) return;
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify({ from, to, at: Date.now() } satisfies PendingUpdate));
  } catch {
    /* sem armazenamento: só não avisa se der errado */
  }
}

/** No Windows o instalador fecha o app sozinho e o reabre no fim; nos outros sistemas, reinicia aqui. */
export async function installUpdate() {
  if (!pending) return;
  const before = state.get();
  send({ type: "install" });
  if (state.get() === before) return;
  if (before.status === "ready") markPending(before.version);
  try {
    await pending.install();
    await relaunch();
  } catch (error) {
    send({ type: "fail", message: friendly(error) });
  }
}

const EVERY = 30 * 60 * 1000;
const ON_FOCUS_AFTER = 10 * 60 * 1000;

/** Procura atualização ao abrir, a cada 30 minutos e ao voltar para a janela se a última busca tiver mais de 10. */
export function useAutoUpdate(enabled: boolean) {
  useEffect(() => {
    if (!desktop || !enabled) return;
    const first = window.setTimeout(() => void checkForUpdate(), 5000);
    const every = window.setInterval(() => void checkForUpdate(), EVERY);
    const onFocus = () => Date.now() - lastCheck > ON_FOCUS_AFTER && void checkForUpdate();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(every);
      window.removeEventListener("focus", onFocus);
    };
  }, [enabled]);
}

const VERSION_KEY = storageKeys.lastVersion;
const PENDING_KEY = storageKeys.updatePending;

interface VersionInfo {
  version: string | null;
  updatedFrom: string | null;
  /** A versão que começou a instalar e não chegou: o app abriu de novo na de antes. */
  unfinished: string | null;
}

/** Versão em uso, a anterior logo depois de uma atualização (para avisar uma vez) e uma atualização que não terminou. */
export const useAppVersion = (): VersionInfo => versionInfo.use();

const versionInfo = createSignal<VersionInfo>({ version: null, updatedFrom: null, unfinished: null });

if (desktop) {
  getVersion()
    .then(version => {
      let previous: string | null = null;
      let unfinished: string | null = null;
      try {
        previous = localStorage.getItem(VERSION_KEY);
        localStorage.setItem(VERSION_KEY, version);
        const record = unfinishedUpdate(version, localStorage.getItem(PENDING_KEY));
        if (record?.keep) unfinished = record.to;
        else if (record) localStorage.removeItem(PENDING_KEY);
      } catch {
        /* sem armazenamento: só não avisa */
      }
      versionInfo.set({ version, updatedFrom: previous && previous !== version ? previous : null, unfinished });
    })
    .catch(() => undefined);
}

/** A pessoa viu o aviso da atualização que não terminou: some daqui e do armazenamento. */
export function dismissUnfinished() {
  versionInfo.set({ ...versionInfo.get(), unfinished: null });
  try {
    localStorage.removeItem(PENDING_KEY);
  } catch {
    /* nada a apagar */
  }
}

/** Onde baixar o instalador à mão, quando a atualização automática não terminou. */
export const RELEASES_URL = "https://github.com/Brunovncs/opendoo/releases/latest";

export function dismissUpdatedNotice() {
  versionInfo.set({ ...versionInfo.get(), updatedFrom: null });
}
