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
  },
});

/** Como a IA local aparece em `via`, em cada idioma (execuções antigas guardavam "IA local · modelo"). */
const localLabels = ["IA local", "Local AI"];
const localPrefix = /^(IA local|Local AI)\s*·\s*/;

export function RunPage({ id }: { id: string }) {
  const run = useStoreSelector(s => s.runs.find(r => r.id === id));
  // A conversa cujo cartão de próximo passo começou esta: o caminho de volta, enquanto ela estiver no histórico.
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
  // A posição de antes da mensagem nova chegar: depois de desenhada, ela mesma afasta a tela do fim.
  const away = useRef(false);
  const s = t();

  // Longe do fim, aparece o botão de voltar para ele.
  useEffect(() => {
    const scroller = scrollerRef?.current;
    if (!scroller) return;
    const update = () => {
      away.current = !isNearEnd(scroller);
      setAwayFromEnd(away.current);
    };
    scroller.addEventListener("scroll", update, { passive: true });
    // Uma conversa longa aberta pelo histórico começa no topo, sem rolar: confere já no primeiro quadro.
    const first = requestAnimationFrame(update);
    return () => {
      cancelAnimationFrame(first);
      scroller.removeEventListener("scroll", update);
    };
  }, [id, scrollerRef]);

  // Abre no fim, onde está a última resposta. Espera um quadro: a Shell volta o <main> ao topo a cada troca de página.
  useEffect(() => {
    const frame = requestAnimationFrame(() => end.current?.scrollIntoView({ block: "end" }));
    return () => cancelAnimationFrame(frame);
  }, [id]);

  // Um passo novo só leva ao fim quem já estava perto dele: quem subiu para ler fica onde está, com o botão de voltar.
  // O que a própria pessoa enviou sempre leva ao fim.
  useEffect(() => {
    if (count > 1 && (lastKind === "user" || !away.current)) end.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [count, lastKind, run?.status]);

  // Durante o streaming, acompanha o texto só se a pessoa estava perto do fim antes do trecho novo: um trecho grande
  // não a deixa para trás.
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

      {/* O pedido na conversa já mostra que o agente espera, e a onda em cima do campo mostra que trabalha: esses
          avisos ficam só para o leitor de tela. */}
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
          // Um cartão de confirmação aceita texto no lugar da resposta (vale como "não permitir"); um campo a preencher, não.
          disabled={run.wait?.kind === "input" || run.status === "blocked"}
          labels={{ send: s.send }}
          onSend={draft => {
            const text = draft.text.trim();
            if (text) sendFollowUp(run.id, text);
          }}
        />
        <div className={styles.footer}>
          {run.engine === "agent" && (
            // Vale para as próximas mensagens desta conversa. Fica travado enquanto o agente trabalha: a execução em andamento guarda a própria cópia do estado.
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

/**
 * Quem executou, quanto levou e, na nuvem, quanto custou. Na IA local basta o modelo; execuções antigas guardavam
 * "IA local · modelo".
 */
function metaLine(engine: string, via: string, costNote: string, stats?: RunStats): string[] {
  if (engine === "agent") return [via, duration(stats)].filter(Boolean);
  if (engine === "cloud") return [via, duration(stats), stats?.costUsd ? formatUsd(stats.costUsd) : costNote, memory(stats)].filter(Boolean);
  const model = stats?.model ?? via.replace(localPrefix, "");
  return [model, duration(stats), memory(stats)].filter(p => p && !localLabels.includes(p));
}

/** Quanto da memória do modelo a conversa já ocupa: só aparece da metade para cima, quando começa a importar. */
function memory(stats?: RunStats): string {
  const used = stats?.contextUsed ?? 0;
  return used >= 0.5 ? t().memory(Math.round(used * 100)) : "";
}

function duration(stats?: RunStats): string {
  const seconds = stats ? Math.round(stats.elapsedMs / 1000) : 0;
  return seconds >= 60 ? `${Math.floor(seconds / 60)} min ${seconds % 60} s` : seconds ? `${seconds} s` : "";
}
