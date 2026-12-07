import { useEffect, useMemo } from "react";
import { ActionCard } from "@/components/ActionCard";
import { ActionIcon } from "@/components/ActionIcon";
import { ModelPicker } from "@/components/agents/ModelPicker";
import { RunStatusBadge } from "@/components/RunStatusBadge";
import { sameSummaries, summarize } from "@/components/runSummary";
import { Button } from "@/components/arc/button/button";
import { BrandLines, WorkingLine } from "@/components/brand/Brand";
import keycap from "@/components/brand/keycap.module.css";
import { ChatComposer } from "@/components/arc/chat-thread/chat-thread";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { answerApproval } from "@/agent/control";
import { actionById, rankedActions } from "@/data/catalog";
import type { Action } from "@/data/types";
import { texts } from "@/i18n";
import { formatWhen, greeting } from "@/lib/format";
import { useClock } from "@/lib/clock";
import { pressKeySound } from "@/components/keySound";
import { href, navigate } from "@/lib/router";
import { useCommands } from "@/state/commands";
import { useDispatch, useStoreSelector } from "@/state/context";
import type { ApprovalMessage, Run } from "@/state/types";
import page from "@/components/layout/page.module.css";
import styles from "./Home.module.css";

const t = texts({
  en: {
    example1: "My computer is slow",
    example2: "I got a message asking for a bank transfer",
    example3: "The internet went down again",
    question: "What should we fix?",
    placeholder: "Tell me what's going on",
    send: "Send",
    examples: "Examples",
    quick: "Quick access",
    allActions: "All your actions",
    quickEmpty: "No actions in quick access",
    quickEmptyDetail: "Star an action to make it show up here.",
    seeActions: "See my actions",
    recommended: "Recommended for you",
    seeStore: "See the store",
    recent: "Recent",
    seeHistory: "See history",
    recentEmpty: "Your conversations show up here.",
    resume: "Pick up where you left off",
    waitingYou: "Waiting for you",
    needsInput: "The AI needs some information from you to continue.",
    viewConversation: "View conversation",
    answer: "Answer",
    allow: "Allow",
    working: "Working",
    more: (n: number) => `and ${n} more`,
  },
  "pt-BR": {
    example1: "Meu computador está lento",
    example2: "Recebi uma mensagem pedindo PIX",
    example3: "A internet caiu de novo",
    question: "O que vamos resolver?",
    placeholder: "Conte o que está acontecendo",
    send: "Enviar",
    examples: "Exemplos",
    quick: "Acesso rápido",
    allActions: "Todas as suas ações",
    quickEmpty: "Nenhuma ação no acesso rápido",
    quickEmptyDetail: "Marque a estrela de uma ação para ela aparecer aqui.",
    seeActions: "Ver minhas ações",
    recommended: "Recomendadas para você",
    seeStore: "Ver a loja",
    recent: "Recentes",
    seeHistory: "Ver histórico",
    recentEmpty: "Suas conversas aparecem aqui.",
    resume: "Continuar de onde parou",
    waitingYou: "Esperando você",
    needsInput: "A IA precisa de uma informação sua para seguir.",
    viewConversation: "Ver conversa",
    answer: "Responder",
    allow: "Permitir",
    working: "Trabalhando",
    more: (n: number) => `e mais ${n}`,
  },
  es: {
    example1: "Mi computadora está lenta",
    example2: "Recibí un mensaje pidiendo una transferencia",
    example3: "Se cayó el internet otra vez",
    question: "¿Qué resolvemos?",
    placeholder: "Cuéntame qué está pasando",
    send: "Enviar",
    examples: "Ejemplos",
    quick: "Acceso rápido",
    allActions: "Todas tus acciones",
    quickEmpty: "Ninguna acción en el acceso rápido",
    quickEmptyDetail: "Marca la estrella de una acción para que aparezca aquí.",
    seeActions: "Ver mis acciones",
    recommended: "Recomendadas para ti",
    seeStore: "Ver la tienda",
    recent: "Recientes",
    seeHistory: "Ver historial",
    recentEmpty: "Tus conversaciones aparecen aquí.",
    resume: "Seguir donde lo dejaste",
    waitingYou: "Esperándote",
    needsInput: "La IA necesita un dato tuyo para seguir.",
    viewConversation: "Ver conversación",
    answer: "Responder",
    allow: "Permitir",
    working: "Trabajando",
    more: (n: number) => `y ${n} más`,
  },
});

/** Até quantos itens de uma confirmação cabem no cartão. Com mais, só dá para permitir abrindo a conversa. */
const MAX_ITEMS = 3;

/** A conversa que parou esperando a pessoa ou, sem nenhuma, a que está rodando. */
const resumeOf = (runs: Run[]) => runs.find(r => r.status === "waiting") ?? runs.find(r => r.status === "running");

/** As teclas 1 a 9 rodam as ações do acesso rápido, na ordem, quando ninguém está digitando. */
function useNumberKeys(quick: Action[], run: (id: string) => void) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable], [role='dialog'], [role='menu']")) return;
      const n = Number(event.key);
      if (!Number.isInteger(n) || n < 1 || n > 9) return;
      const action = quick[n - 1];
      if (!action) return;
      event.preventDefault();
      run(action.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [quick, run]);
}

export function Home() {
  const favorites = useStoreSelector(s => s.favorites);
  const installedById = useStoreSelector(s => s.installed);
  const name = useStoreSelector(s => s.settings.name).trim();
  const external = useStoreSelector(s => (s.connection.mode === "external" ? s.connection.external : null));
  const dispatch = useDispatch();
  const { askAgent, runAction } = useCommands();
  const { hour } = useClock();
  const s = t();
  const examples = [s.example1, s.example2, s.example3];

  // Estável entre os trechos de uma execução ao vivo (que renderizam a home de novo): o atalho das teclas não é refeito.
  const quick = useMemo(() => favorites.map(id => actionById.get(id)).filter((a): a is Action => Boolean(a && installedById[a.id]?.enabled)), [favorites, installedById]);
  useNumberKeys(quick, runAction);

  const recommended = rankedActions.filter(a => !installedById[a.id]).slice(0, 3);

  return (
    <div className={page.stack}>
      <header className={styles.hero}>
        <div className={styles.heroLines}>
          <BrandLines motion="still" tone="quiet" corner="right" only="top" />
        </div>
        <h1 className={page.title}>
          {greeting(hour)}
          {name ? `, ${name}` : ""}. {s.question}
        </h1>
        <ChatComposer
          className={styles.composer}
          placeholder={s.placeholder}
          allowAttachments={false}
          labels={{ send: s.send }}
          onSend={draft => {
            const text = draft.text.trim();
            if (text) askAgent(text);
          }}
        />
        <div className={styles.below}>
          {external && (
            <ModelPicker
              agent={external.agent}
              value={external.models?.[external.agent]}
              onChange={model => dispatch({ type: "setAgentModel", agent: external.agent, model })}
            />
          )}
          <div className={styles.examples} role="group" aria-label={s.examples}>
            {examples.map(example => (
              <button key={example} type="button" className={`${keycap.key} ${styles.example}`} onClick={() => askAgent(example)}>
                {example}
              </button>
            ))}
          </div>
        </div>
      </header>

      <ResumeCard />

      <section className={page.section} aria-labelledby="quick">
        <div className={page.sectionHead}>
          <h2 id="quick" className={page.sectionTitle}>
            {s.quick}
          </h2>
          <a className={page.link} href={href({ name: "library" })}>
            {s.allActions}
          </a>
        </div>
        {quick.length ? (
          <div className={styles.quickGrid}>
            {quick.map((action, i) => (
              <button key={action.id} type="button" className={`${keycap.key} ${styles.quickKey}`} title={action.summary} onClick={() => runAction(action.id)}>
                <ActionIcon name={action.icon} size={26} />
                <span className={styles.quickName}>{action.name}</span>
                {i < 9 && (
                  <kbd className={styles.quickNumber} aria-hidden="true">
                    {i + 1}
                  </kbd>
                )}
              </button>
            ))}
          </div>
        ) : (
          <EmptyState
            title={s.quickEmpty}
            description={s.quickEmptyDetail}
            action={
              <Button variant="secondary" onClick={() => navigate({ name: "library" })}>
                {s.seeActions}
              </Button>
            }
          />
        )}
      </section>

      {recommended.length > 0 && (
        <section className={page.section} aria-labelledby="recommended">
          <div className={page.sectionHead}>
            <h2 id="recommended" className={page.sectionTitle}>
              {s.recommended}
            </h2>
            <a className={page.link} href={href({ name: "marketplace", tab: "acoes" })}>
              {s.seeStore}
            </a>
          </div>
          <div className={styles.cards}>
            {recommended.map(action => (
              <ActionCard key={action.id} action={action} />
            ))}
          </div>
        </section>
      )}

      <RecentRuns />
    </div>
  );
}

/** As últimas conversas, fora a do cartão de continuar. Assina só o resumo delas, não as mensagens. */
function RecentRuns() {
  const s = t();
  const { now } = useClock();
  const hasRuns = useStoreSelector(state => state.runs.length > 0);
  const recent = useStoreSelector(state => {
    const resume = resumeOf(state.runs);
    return state.runs
      .filter(r => r !== resume)
      .slice(0, 4)
      .map(summarize);
  }, sameSummaries);
  return (
    <section className={page.section} aria-labelledby="recent">
      <div className={page.sectionHead}>
        <h2 id="recent" className={page.sectionTitle}>
          {s.recent}
        </h2>
        {hasRuns && (
          <a className={page.link} href={href({ name: "history" })}>
            {s.seeHistory}
          </a>
        )}
      </div>
      {recent.length ? (
        <ol className={styles.timeline}>
          {recent.map(run => (
            <li key={run.id} className={styles.timelineItem} data-status={run.status}>
              <a className={styles.timelineLink} href={href({ name: "run", id: run.id })}>
                <span className={styles.timelineTitle}>{run.title}</span>
                <RunStatusBadge status={run.status} />
                <span className={styles.timelineWhen}>{formatWhen(run.startedAt, now)}</span>
              </a>
            </li>
          ))}
        </ol>
      ) : (
        <p className={page.sectionHint}>{s.recentEmpty}</p>
      )}
    </section>
  );
}

/**
 * A conversa que parou esperando a pessoa (ou, sem nenhuma, a que está rodando). Uma confirmação curta pode ser
 * permitida dali mesmo, com a lista inteira à vista; uma longa, ou um pedido de informação, abre a conversa. Só este
 * cartão assina a conversa inteira: os trechos do streaming não desenham a home de novo.
 */
function ResumeCard() {
  const run = useStoreSelector(state => resumeOf(state.runs));
  const s = t();
  if (!run) return null;
  const open = run.wait ? run.messages.find(m => m.id === run.wait!.messageId) : undefined;
  const approval = open?.kind === "approval" && open.status === "pending" ? (open as ApprovalMessage) : undefined;
  const items = approval?.items ?? [];
  const canAllow = Boolean(approval) && items.length <= MAX_ITEMS;
  const lastText = run.messages.findLast(m => m.kind === "agent" && m.text.trim());
  const excerpt = lastText?.kind === "agent" ? lastText.text.replace(/\s+/g, " ").trim() : "";

  return (
    <section className={page.section} aria-labelledby="resume">
      <h2 id="resume" className={page.sectionTitle}>
        {s.resume}
      </h2>
      <article className={styles.resume} data-waiting={run.status === "waiting" || undefined}>
        <div className={styles.resumeMain}>
          <div className={styles.resumeHead}>
            <span className={styles.resumeTitle}>{run.title}</span>
            {run.status === "waiting" ? <span className={styles.waiting}>{s.waitingYou}</span> : <WorkingLine label={s.working} />}
          </div>
          {approval ? (
            <>
              <p className={styles.resumeText}>
                <strong>{approval.title}</strong> {approval.detail}
              </p>
              {items.length > 0 && (
                <ul className={styles.resumeItems}>
                  {items.slice(0, MAX_ITEMS).map(item => (
                    <li key={item.label}>
                      {item.label}
                      {item.meta && <span className={styles.resumeMeta}> · {item.meta}</span>}
                    </li>
                  ))}
                  {items.length > MAX_ITEMS && <li className={styles.resumeMeta}>{s.more(items.length - MAX_ITEMS)}</li>}
                </ul>
              )}
            </>
          ) : run.wait?.kind === "input" ? (
            <p className={styles.resumeText}>{s.needsInput}</p>
          ) : (
            excerpt && <p className={`${styles.resumeText} ${styles.clamp}`}>{excerpt}</p>
          )}
        </div>
        <div className={styles.resumeActions}>
          <Button variant="secondary" onClick={() => navigate({ name: "run", id: run.id })}>
            {run.wait?.kind === "input" ? s.answer : s.viewConversation}
          </Button>
          {canAllow && (
            <Button
              variant="key"
              onClick={() => {
                pressKeySound();
                answerApproval(run.id, true);
              }}
            >
              {s.allow}
            </Button>
          )}
        </div>
      </article>
    </section>
  );
}
