import { getCurrentWindow, UserAttentionType } from "@tauri-apps/api/window";
import { isPermissionGranted, onAction, requestPermission, sendNotification } from "@tauri-apps/plugin-notification";
import { texts } from "@/i18n";
import { navigate } from "@/lib/router";
import { isActive } from "@/state/runMachine";
import { onStoreChange, store } from "@/state/storeRef";
import type { AppState, Run } from "@/state/types";
import { desktop } from "./bridge";

const t = texts({
  en: { approval: "OpenDoo is waiting for your OK", input: "OpenDoo is waiting for you to fill in", done: "Finished", failed: "Didn't finish" },
  "pt-BR": { approval: "O OpenDoo espera a sua confirmação", input: "O OpenDoo espera você preencher", done: "Terminou", failed: "Não terminou" },
  es: { approval: "OpenDoo espera tu confirmación", input: "OpenDoo espera que completes", done: "Terminó", failed: "No terminó" },
  fr: { approval: "OpenDoo attend votre accord", input: "OpenDoo attend que vous remplissiez", done: "Terminé", failed: "Pas terminé" },
  "zh-CN": { approval: "OpenDoo 正在等你确认", input: "OpenDoo 正在等你填写", done: "已完成", failed: "未完成" },
  ja: { approval: "OpenDoo があなたの確認を待っています", input: "OpenDoo があなたの入力を待っています", done: "完了しました", failed: "完了しませんでした" },
});

/** O corpo é uma frase fixa: nunca o conteúdo de arquivo ou resultado. */
export interface Notice {
  runId: string;
  title: string;
  body: string;
}

export function noticesBetween(before: AppState | null, after: AppState, seen: Set<string>): Notice[] {
  const out: Notice[] = [];
  for (const run of after.runs) {
    const old = before?.runs.find(r => r.id === run.id);
    if (run.wait && !seen.has(run.wait.messageId)) {
      seen.add(run.wait.messageId);
      out.push({ runId: run.id, title: waitTitle(run), body: run.wait.kind === "approval" ? t().approval : t().input });
    }
    if (old && isActive(old.status) && (run.status === "done" || run.status === "failed")) {
      out.push({ runId: run.id, title: run.title, body: run.status === "done" ? t().done : t().failed });
    }
  }
  return out;
}

function waitTitle(run: Run): string {
  const id = run.wait?.messageId;
  const message = run.messages.find(m => m.id === id);
  return message?.kind === "approval" ? message.title : run.title;
}

const shown = new Map<number, string>();
let nextId = 1;

async function windowFocused(): Promise<boolean> {
  try {
    return await getCurrentWindow().isFocused();
  } catch {
    return document.hasFocus();
  }
}

async function allowed(): Promise<boolean> {
  try {
    return (await isPermissionGranted()) || (await requestPermission()) === "granted";
  } catch {
    return false;
  }
}

async function show(notice: Notice) {
  if (await allowed()) {
    try {
      const id = nextId++;
      shown.set(id, notice.runId);
      sendNotification({ id, title: notice.title, body: notice.body, extra: { runId: notice.runId } });
      return;
    } catch {
      /* cai para a barra de tarefas */
    }
  }
  await getCurrentWindow()
    .requestUserAttention(UserAttentionType.Informational)
    .catch(() => undefined);
}

async function open(runId: string) {
  const win = getCurrentWindow();
  await win.unminimize().catch(() => undefined);
  await win.show().catch(() => undefined);
  await win.setFocus().catch(() => undefined);
  navigate({ name: "run", id: runId });
}

/** Só com a janela sem foco: com ela na frente, a conversa já mostra tudo. */
export function startNotifications(): () => void {
  if (!desktop) return () => undefined;
  const seen = new Set<string>();
  let before: AppState | null = store().get();
  for (const run of before.runs) if (run.wait) seen.add(run.wait.messageId);
  const stop = onStoreChange(state => {
    const notices = noticesBetween(before, state, seen);
    before = state;
    if (!notices.length || !state.settings.notify) return;
    void windowFocused().then(focused => {
      if (!focused) for (const notice of notices) void show(notice);
    });
  });
  const listener = onAction(event => {
    const extra = event.notification?.extra?.runId;
    const runId = typeof extra === "string" ? extra : event.notification ? shown.get(event.notification.id) : undefined;
    if (event.actionId === "tap" && runId) void open(runId);
  }).catch(() => null);
  return () => {
    stop();
    void listener.then(l => l?.unregister());
  };
}
