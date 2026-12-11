import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft } from "@keyline-icons/react";
import { RunStatusBadge } from "@/components/RunStatusBadge";
import { ModelPicker } from "@/components/agents/ModelPicker";
import { Transcript } from "@/components/Transcript";
import { Button } from "@/components/arc/button/button";
import { ChatComposer } from "@/components/arc/chat-thread/chat-thread";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { LoadingWave } from "@/components/brand/Brand";
import { isNearEnd, useScrollContainer } from "@/components/scrollContainer";
import { texts } from "@/i18n";
import { formatUsd } from "@/lib/format";
import { href, navigate } from "@/lib/router";
import { useCommands } from "@/state/commands";
import { useDispatch, useStoreSelector } from "@/state/context";
import { useQueuedCount } from "@/state/queue";
import { isActive } from "@/state/runMachine";
import type { RunStats } from "@/state/types";
import page from "@/components/layout/page.module.css";
import rows from "@/components/layout/rows.module.css";
import styles from "./RunPage.module.css";

const t = texts({
  en: {
    notFound: "Conversation not found",
    notFoundDetail: "It may have been deleted from the history.",
    seeHistory: "See history",
    history: "History",
    cameFrom: (title: string) => `Came from ${title}`,
    cancel: "Cancel",
    seeAction: "See action",
    startAgain: "Start again",
    working: "Working",
    waitingInput: "Waiting for you to fill in",
    waitingApproval: "Waiting for your OK",
    cancelled: "You cancelled this conversation.",
    interrupted: "The app was closed during this conversation.",
    jumpToEnd: "Go to the end of the conversation",
    answerAbove: "Answer the request above",
    waitAi: "Write now; it goes when the AI finishes",
    answerOrWrite: "Answer the request above, or write something else",
    queued: (n: number) => (n === 1 ? "1 message goes when the AI finishes." : `${n} messages go when the AI finishes.`),
    memory: (pct: number) => `conversation memory ${pct}%`,
    notStarted: "This conversation didn't start",
    askMore: "Ask for something else",
    send: "Send",
    disclaimer: "AI can make mistakes. Double-check anything important.",
    minSec: (min: number, sec: number) => `${min} min ${sec} s`,
    sec: (sec: number) => `${sec} s`,
  },
  "pt-BR": {
    notFound: "Conversa não encontrada",
    notFoundDetail: "Ela pode ter sido apagada do histórico.",
    seeHistory: "Ver histórico",
    history: "Histórico",
    cameFrom: (title: string) => `Veio de ${title}`,
    cancel: "Cancelar",
    seeAction: "Ver ação",
    startAgain: "Começar de novo",
    working: "Trabalhando",
    waitingInput: "Aguardando você preencher",
    waitingApproval: "Aguardando sua confirmação",
    cancelled: "Você cancelou esta conversa.",
    interrupted: "O app foi fechado durante esta conversa.",
    jumpToEnd: "Ir para o fim da conversa",
    answerAbove: "Responda o pedido acima",
    waitAi: "Escreva agora; vai quando a IA terminar",
    answerOrWrite: "Responda o pedido acima ou escreva outra coisa",
    queued: (n: number) => (n === 1 ? "1 mensagem vai quando a IA terminar." : `${n} mensagens vão quando a IA terminar.`),
    memory: (pct: number) => `memória da conversa ${pct}%`,
    notStarted: "Esta conversa não começou",
    askMore: "Peça mais alguma coisa",
    send: "Enviar",
    disclaimer: "A IA pode cometer erros. Confira o que for importante.",
    minSec: (min: number, sec: number) => `${min} min ${sec} s`,
    sec: (sec: number) => `${sec} s`,
  },
  es: {
    notFound: "No se encontró la conversación",
    notFoundDetail: "Puede que la hayan borrado del historial.",
    seeHistory: "Ver historial",
    history: "Historial",
    cameFrom: (title: string) => `Viene de ${title}`,
    cancel: "Cancelar",
    seeAction: "Ver acción",
    startAgain: "Empezar de nuevo",
    working: "Trabajando",
    waitingInput: "Esperando que completes",
    waitingApproval: "Esperando tu confirmación",
    cancelled: "Cancelaste esta conversación.",
    interrupted: "La app se cerró durante esta conversación.",
    jumpToEnd: "Ir al final de la conversación",
    answerAbove: "Responde la solicitud de arriba",
    waitAi: "Escribe ahora; se envía cuando la IA termine",
    answerOrWrite: "Responde la solicitud de arriba o escribe otra cosa",
    queued: (n: number) => (n === 1 ? "1 mensaje se envía cuando la IA termine." : `${n} mensajes se envían cuando la IA termine.`),
    memory: (pct: number) => `memoria de la conversación ${pct}%`,
    notStarted: "Esta conversación no empezó",
    askMore: "Pide algo más",
    send: "Enviar",
    disclaimer: "La IA puede cometer errores. Revisa lo que sea importante.",
    minSec: (min: number, sec: number) => `${min} min ${sec} s`,
    sec: (sec: number) => `${sec} s`,
  },
  fr: {
    notFound: "Conversation introuvable",
    notFoundDetail: "Elle a peut-être été supprimée de l'historique.",
    seeHistory: "Voir l'historique",
    history: "Historique",
    cameFrom: (title: string) => `Venue de ${title}`,
    cancel: "Annuler",
    seeAction: "Voir l'action",
    startAgain: "Recommencer",
    working: "En cours",
    waitingInput: "Attend que vous remplissiez",
    waitingApproval: "Attend votre accord",
    cancelled: "Vous avez annulé cette conversation.",
    interrupted: "L'application a été fermée pendant cette conversation.",
    jumpToEnd: "Aller à la fin de la conversation",
    answerAbove: "Répondez à la demande ci-dessus",
    waitAi: "Écrivez maintenant, ce sera envoyé quand l'IA aura fini",
    answerOrWrite: "Répondez à la demande ci-dessus, ou écrivez autre chose",
    queued: (n: number) => (n === 1 ? "1 message partira quand l'IA aura fini." : `${n} messages partiront quand l'IA aura fini.`),
    memory: (pct: number) => `mémoire de la conversation ${pct} %`,
    notStarted: "Cette conversation n'a pas démarré",
    askMore: "Demander autre chose",
    send: "Envoyer",
    disclaimer: "L'IA peut se tromper. Vérifiez ce qui est important.",
    minSec: (min: number, sec: number) => `${min} min ${sec} s`,
    sec: (sec: number) => `${sec} s`,
  },
  "zh-CN": {
    notFound: "找不到这个对话",
    notFoundDetail: "它可能已从历史记录中删除。",
    seeHistory: "查看历史记录",
    history: "历史记录",
    cameFrom: (title: string) => `来自 ${title}`,
    cancel: "取消",
    seeAction: "查看操作",
    startAgain: "重新开始",
    working: "处理中",
    waitingInput: "等你填写",
    waitingApproval: "等你确认",
    cancelled: "你取消了这个对话。",
    interrupted: "对话进行时应用被关闭了。",
    jumpToEnd: "跳到对话末尾",
    answerAbove: "请回答上面的请求",
    waitAi: "现在就可以写，AI 完成后会发送",
    answerOrWrite: "回答上面的请求，或者写点别的",
    queued: (n: number) => `AI 完成后会发送 ${n} 条消息。`,
    memory: (pct: number) => `对话记忆 ${pct}%`,
    notStarted: "这个对话没有开始",
    askMore: "提出别的请求",
    send: "发送",
    disclaimer: "AI 可能会出错。重要的事情请再核实一下。",
    minSec: (min: number, sec: number) => `${min} 分 ${sec} 秒`,
    sec: (sec: number) => `${sec} 秒`,
  },
  ja: {
    notFound: "会話が見つかりません",
    notFoundDetail: "履歴から削除された可能性があります。",
    seeHistory: "履歴を見る",
    history: "履歴",
    cameFrom: (title: string) => `${title}から`,
    cancel: "キャンセル",
    seeAction: "アクションを見る",
    startAgain: "もう一度開始",
    working: "作業中",
    waitingInput: "入力を待っています",
    waitingApproval: "あなたの確認待ち",
    cancelled: "この会話はキャンセルされました。",
    interrupted: "この会話の途中でアプリが閉じられました。",
    jumpToEnd: "会話の最後へ移動",
    answerAbove: "上のリクエストに答えてください",
    waitAi: "今書いておけば、AIが終わったら送信されます",
    answerOrWrite: "上のリクエストに答えるか、別のことを書いてください",
    queued: (n: number) => `AIが終わったら${n}件のメッセージが送信されます。`,
    memory: (pct: number) => `会話の記憶 ${pct}%`,
    notStarted: "この会話は始まりませんでした",
    askMore: "別のことを頼む",
    send: "送信",
    disclaimer: "AIは間違えることがあります。大事なことは確認してください。",
    minSec: (min: number, sec: number) => `${min}分${sec}秒`,
    sec: (sec: number) => `${sec}秒`,
  },
});

/** Execuções antigas guardavam "IA local · modelo" em `via`. */
const localLabels = ["IA local", "Local AI", "IA locale", "本地 AI", "ローカルAI"];
const localPrefix = /^(IA local|Local AI|IA locale|本地 AI|ローカルAI)\s*·\s*/;

export function RunPage({ id }: { id: string }) {
  const run = useStoreSelector(s => s.runs.find(r => r.id === id));
  const parent = useStoreSelector(s => (run?.from ? s.runs.find(r => r.id === run.from) : undefined));
  const dispatch = useDispatch();
  const { runAction, sendFollowUp } = useCommands();
  const queued = useQueuedCount(id);
  const end = useRef<HTMLDivElement>(null);
  const scrollerRef = useScrollContainer();
  const count = run?.messages.length ?? 0;
  const lastText = run?.messages.at(-1)?.kind === "agent" ? (run.messages.at(-1) as { text: string }).text.length : 0;
  const lastKind = run?.messages.at(-1)?.kind;
  const [awayFromEnd, setAwayFromEnd] = useState(false);
  const away = useRef(false);
  const s = t();

  useEffect(() => {
    const scroller = scrollerRef?.current;
    if (!scroller) return;
    const update = () => {
      away.current = !isNearEnd(scroller);
      setAwayFromEnd(away.current);
    };
    scroller.addEventListener("scroll", update, { passive: true });
    const first = requestAnimationFrame(update);
    return () => {
      cancelAnimationFrame(first);
      scroller.removeEventListener("scroll", update);
    };
  }, [id, scrollerRef]);

  // Espera um quadro: a Shell volta o <main> ao topo a cada troca de página.
  useEffect(() => {
    const frame = requestAnimationFrame(() => end.current?.scrollIntoView({ block: "end" }));
    return () => cancelAnimationFrame(frame);
  }, [id]);

  useEffect(() => {
    if (count > 1 && (lastKind === "user" || !away.current)) end.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [count, lastKind, run?.status]);

  useEffect(() => {
    if (lastText && !away.current) end.current?.scrollIntoView({ block: "end" });
  }, [lastText]);

  if (!run) {
    return (
      <EmptyState
        title={s.notFound}
        description={s.notFoundDetail}
        action={
          <Button variant="secondary" onClick={() => navigate({ name: "history" })}>
            {s.seeHistory}
          </Button>
        }
      />
    );
  }

  const active = isActive(run.status);

  return (
    <div className={styles.layout}>
      <div className={page.header}>
        {parent ? (
          <a className={page.back} href={href({ name: "run", id: parent.id })}>
            <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
            {s.cameFrom(parent.title)}
          </a>
        ) : (
          <a className={page.back} href={href({ name: "history" })}>
            <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
            {s.history}
          </a>
        )}
        <div className={page.headerRow}>
          <div className={styles.titleBlock}>
            <h1 className={styles.title}>{run.title}</h1>
            <div className={styles.meta}>
              <RunStatusBadge status={run.status} />
              <span>{metaLine(run.engine, run.via, run.costNote, run.stats).join(" · ")}</span>
            </div>
          </div>
          <div className={rows.rowActions}>
            {active ? (
              <Button variant="secondary" onClick={() => dispatch({ type: "cancelRun", runId: run.id })}>
                {s.cancel}
              </Button>
            ) : (
              run.actionId && (
                <>
                  <Button variant="ghost" onClick={() => navigate({ name: "action", id: run.actionId! })}>
                    {s.seeAction}
                  </Button>
                  <Button variant="secondary" onClick={() => runAction(run.actionId!)}>
                    {s.startAgain}
                  </Button>
                </>
              )
            )}
          </div>
        </div>
      </div>

      <Transcript run={run} />

      {/* Os avisos de espera ficam só para o leitor de tela: a conversa e a onda já mostram. */}
      <div ref={end} className={styles.status} aria-live="polite">
        {run.status === "running" && <span className="sr-only">{s.working}</span>}
        {run.status === "waiting" && <span className="sr-only">{run.wait?.kind === "input" ? s.waitingInput : s.waitingApproval}</span>}
        {run.status === "cancelled" && <span className={styles.muted}>{s.cancelled}</span>}
        {run.status === "interrupted" && <span className={styles.muted}>{s.interrupted}</span>}
        {active && queued > 0 && <span className={styles.muted}>{s.queued(queued)}</span>}
      </div>

      <div className={styles.composer} data-working={run.status === "running" || undefined}>
        <button
          type="button"
          className={styles.jump}
          data-hidden={!awayFromEnd}
          tabIndex={awayFromEnd ? 0 : -1}
          aria-hidden={!awayFromEnd}
          aria-label={s.jumpToEnd}
          onClick={() => end.current?.scrollIntoView({ block: "end", behavior: "smooth" })}
        >
          <ArrowDown size={16} strokeWidth={1.75} aria-hidden="true" />
        </button>
        {run.status === "running" && <LoadingWave className={styles.wave} />}
        <ChatComposer
          placeholder={
            run.wait?.kind === "input" ? s.answerAbove : run.status === "waiting" ? s.answerOrWrite : active ? s.waitAi : run.status === "blocked" ? s.notStarted : s.askMore
          }
          allowAttachments={false}
          // Texto num cartão de confirmação vale como "não permitir"; num campo a preencher, não.
          disabled={run.wait?.kind === "input" || run.status === "blocked"}
          labels={{ send: s.send }}
          onSend={draft => {
            const text = draft.text.trim();
            if (text) sendFollowUp(run.id, text);
          }}
        />
        <div className={styles.footer}>
          {run.engine === "agent" && (
            // Travado enquanto o agente trabalha: a execução em andamento guarda a própria cópia do estado.
            <ModelPicker
              agent={run.agent.id}
              value={run.agent.model}
              disabled={active || run.status === "blocked"}
              onChange={model => dispatch({ type: "runPatch", runId: run.id, patch: { agent: { ...run.agent, model } } })}
            />
          )}
          <p className={styles.disclaimer}>{s.disclaimer}</p>
        </div>
      </div>
    </div>
  );
}

function metaLine(engine: string, via: string, costNote: string, stats?: RunStats): string[] {
  if (engine === "agent") return [via, duration(stats)].filter(Boolean);
  if (engine === "cloud") return [via, duration(stats), stats?.costUsd ? formatUsd(stats.costUsd) : costNote, memory(stats)].filter(Boolean);
  const model = stats?.model ?? via.replace(localPrefix, "");
  return [model, duration(stats), memory(stats)].filter(p => p && !localLabels.includes(p));
}

function memory(stats?: RunStats): string {
  const used = stats?.contextUsed ?? 0;
  return used >= 0.5 ? t().memory(Math.round(used * 100)) : "";
}

function duration(stats?: RunStats): string {
  const seconds = stats ? Math.round(stats.elapsedMs / 1000) : 0;
  return seconds >= 60 ? t().minSec(Math.floor(seconds / 60), seconds % 60) : seconds ? t().sec(seconds) : "";
}
