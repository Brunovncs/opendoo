import { useMemo } from "react";
import { LoaderCircle, Play } from "@keyline-icons/react";
import { Button } from "@/components/arc/button/button";
import { actionById } from "@/data/catalog";
import { texts } from "@/i18n";
import { clockTime } from "@/lib/format";
import { navigate } from "@/lib/router";
import { useCommands } from "@/state/commands";
import { useStoreSelector } from "@/state/context";
import { isActive } from "@/state/runMachine";
import { store } from "@/state/storeRef";
import { ActionIcon } from "../ActionIcon";
import { runOutcome } from "../stepVisuals";
import conv from "../layout/convCard.module.css";
import styles from "./NextCard.module.css";

const t = texts({
  en: {
    deeper: "To go deeper",
    start: "Start now",
    addAndStart: "Add and start",
    running: "Running",
    waiting: "Waiting for you",
    follow: "Follow",
    finished: (time: string) => `Finished at ${time}`,
    finishedNow: "Finished",
    open: "Open the conversation",
    stopped: "Stopped before finishing",
    failed: "Ran into an error",
    again: "Start again",
    stepsThere: (n: number) => (n === 1 ? "1 step to check off there" : `${n} steps to check off there`),
  },
  "pt-BR": {
    deeper: "Para ir mais fundo",
    start: "Começar agora",
    addAndStart: "Adicionar e começar",
    running: "Rodando",
    waiting: "Esperando você",
    follow: "Acompanhar",
    finished: (time: string) => `Terminou às ${time}`,
    finishedNow: "Terminou",
    open: "Abrir a conversa",
    stopped: "Parou antes de terminar",
    failed: "Deu erro",
    again: "Começar de novo",
    stepsThere: (n: number) => (n === 1 ? "1 passo para marcar lá" : `${n} passos para marcar lá`),
  },
  es: {
    deeper: "Para ir más a fondo",
    start: "Empezar ahora",
    addAndStart: "Agregar y empezar",
    running: "En curso",
    waiting: "Esperándote",
    follow: "Seguir",
    finished: (time: string) => `Terminó a las ${time}`,
    finishedNow: "Terminó",
    open: "Abrir la conversación",
    stopped: "Se detuvo antes de terminar",
    failed: "Hubo un error",
    again: "Empezar de nuevo",
    stepsThere: (n: number) => (n === 1 ? "1 paso para marcar allí" : `${n} pasos para marcar allí`),
  },
  fr: {
    deeper: "Pour aller plus loin",
    start: "Commencer",
    addAndStart: "Ajouter et lancer",
    running: "En cours",
    waiting: "Vous attend",
    follow: "Suivre",
    finished: (time: string) => `Terminé à ${time}`,
    finishedNow: "Terminé",
    open: "Ouvrir la conversation",
    stopped: "Arrêté avant la fin",
    failed: "Une erreur est survenue",
    again: "Recommencer",
    stepsThere: (n: number) => (n === 1 ? "1 étape à cocher là-bas" : `${n} étapes à cocher là-bas`),
  },
  "zh-CN": {
    deeper: "深入一步",
    start: "立即开始",
    addAndStart: "添加并开始",
    running: "运行中",
    waiting: "等你操作",
    follow: "查看进度",
    finished: (time: string) => `${time} 完成`,
    finishedNow: "已完成",
    open: "打开对话",
    stopped: "没做完就停了",
    failed: "出错了",
    again: "重新开始",
    stepsThere: (n: number) => `那里有 ${n} 个步骤要勾选`,
  },
  ja: {
    deeper: "さらに詳しく",
    start: "今すぐ開始",
    addAndStart: "追加して開始",
    running: "実行中",
    waiting: "あなたの操作待ち",
    follow: "進行を見る",
    finished: (time: string) => `${time}に完了`,
    finishedNow: "完了",
    open: "会話を開く",
    stopped: "完了前に止まりました",
    failed: "エラーが起きました",
    again: "もう一度開始",
    stepsThere: (n: number) => `そちらでチェックする手順が${n}個あります`,
  },
});

export function NextCard({ actionId, reason, runId }: { actionId: string; reason: string; runId: string }) {
  const { runAction } = useCommands();
  const isInstalled = useStoreSelector(state => Boolean(state.installed[actionId]));
  const child = useStoreSelector(state => state.runs.find(r => r.from === runId && r.actionId === actionId));
  const done = child?.status === "done";
  const result = useMemo(() => (child && done ? runOutcome(child) : null), [child, done]);
  const action = actionById.get(actionId);
  if (!action) return null;
  const s = t();
  const start = () => {
    if (!isInstalled) store().dispatch({ type: "install", ids: [actionId] });
    runAction(actionId, runId);
  };
  const open = () => child && navigate({ name: "run", id: child.id });

  if (!child) {
    return (
      <section className={`${conv.card} ${styles.card}`} aria-label={action.name}>
        <div className={styles.head}>
          <span className={styles.icon}>
            <ActionIcon name={action.icon} size={18} />
          </span>
          <span className={styles.names}>
            <span className={styles.over}>{s.deeper}</span>
            <span className={styles.name}>{action.name}</span>
          </span>
        </div>
        {reason && <p className={styles.reason}>{reason}</p>}
        <div className={styles.keys}>
          <Button variant="key" onClick={start}>
            <Play size={14} strokeWidth={2} aria-hidden="true" />
            {isInstalled ? s.start : s.addAndStart}
          </Button>
        </div>
      </section>
    );
  }

  const active = isActive(child.status);
  const ended = child.stats ? child.startedAt + child.stats.elapsedMs : undefined;
  const status = active
    ? child.status === "waiting"
      ? s.waiting
      : s.running
    : done
      ? ended
        ? s.finished(clockTime(ended))
        : s.finishedNow
      : child.status === "failed"
        ? s.failed
        : s.stopped;
  return (
    <section className={`${conv.card} ${styles.card}`} aria-label={action.name}>
      <div className={styles.head}>
        <span className={styles.icon}>
          <ActionIcon name={action.icon} size={18} />
        </span>
        <span className={styles.names}>
          <span className={styles.name}>{action.name}</span>
          <span className={styles.status} role="status">
            {active && <LoaderCircle size={14} strokeWidth={1.75} className={styles.spinner} aria-hidden="true" />}
            {status}
          </span>
        </span>
      </div>
      {result?.verdict && (
        <div className={styles.verdict} data-tone={result.verdict.tone}>
          <span className={styles.dot} aria-hidden="true" />
          <span className={styles.verdictText}>
            <strong className={styles.verdictTitle}>{result.verdict.title}</strong>
            {result.verdict.detail && <span className={styles.verdictDetail}>{result.verdict.detail}</span>}
          </span>
        </div>
      )}
      <div className={styles.keys}>
        <Button variant="secondary" size="sm" onClick={open}>
          {active ? s.follow : s.open}
        </Button>
        {!active && !done && (
          <Button variant="ghost" size="sm" onClick={start}>
            {s.again}
          </Button>
        )}
        {result && result.steps > 0 && <span className={styles.over}>{s.stepsThere(result.steps)}</span>}
      </div>
    </section>
  );
}
