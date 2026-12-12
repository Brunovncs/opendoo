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
    comma: ", ",
    sep: ". ",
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
    noAi: "No AI connected",
    noAiText: "The overview of your PC works without AI. To fix what shows up, connect one.",
    seePc: "See my PC",
    connectAi: "Connect an AI",
  },
  "pt-BR": {
    example1: "Meu computador está lento",
    example2: "Recebi uma mensagem pedindo PIX",
    example3: "A internet caiu de novo",
    question: "O que vamos resolver?",
    comma: ", ",
    sep: ". ",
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
    noAi: "Nenhuma IA conectada",
    noAiText: "O panorama do PC funciona sem IA. Para resolver o que aparecer, conecte uma.",
    seePc: "Ver meu PC",
    connectAi: "Conectar uma IA",
  },
  es: {
    example1: "Mi computadora está lenta",
    example2: "Recibí un mensaje pidiendo una transferencia",
    example3: "Se cayó el internet otra vez",
    question: "¿Qué resolvemos?",
    comma: ", ",
    sep: ". ",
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
    noAi: "Ninguna IA conectada",
    noAiText: "El panorama de la PC funciona sin IA. Para resolver lo que aparezca, conecta una.",
    seePc: "Ver mi PC",
    connectAi: "Conectar una IA",
  },
  fr: {
    example1: "Mon ordinateur est lent",
    example2: "J'ai reçu un message qui demande un virement",
    example3: "Internet a encore lâché",
    question: "Qu'est-ce qu'on règle ?",
    comma: ", ",
    sep: ". ",
    placeholder: "Dites-moi ce qui se passe",
    send: "Envoyer",
    examples: "Exemples",
    quick: "Accès rapide",
    allActions: "Toutes vos actions",
    quickEmpty: "Aucune action en accès rapide",
    quickEmptyDetail: "Mettez une étoile à une action pour qu'elle apparaisse ici.",
    seeActions: "Voir mes actions",
    recommended: "Recommandées pour vous",
    seeStore: "Voir la boutique",
    recent: "Récent",
    seeHistory: "Voir l'historique",
    recentEmpty: "Vos conversations apparaissent ici.",
    resume: "Reprendre là où vous en étiez",
    waitingYou: "Vous attend",
    needsInput: "L'IA a besoin d'une information de votre part pour continuer.",
    viewConversation: "Voir la conversation",
    answer: "Répondre",
    allow: "Autoriser",
    working: "En cours",
    more: (n: number) => `et ${n} de plus`,
    noAi: "Aucune IA connectée",
    noAiText: "L'aperçu du PC marche sans IA. Pour régler ce qui apparaît, connectez-en une.",
    seePc: "Voir mon PC",
    connectAi: "Connecter une IA",
  },
  "zh-CN": {
    example1: "我的电脑很慢",
    example2: "我收到一条要我转账的消息",
    example3: "网又断了",
    question: "要解决什么问题？",
    comma: "，",
    sep: "，",
    placeholder: "说说发生了什么",
    send: "发送",
    examples: "示例",
    quick: "快速访问",
    allActions: "全部操作",
    quickEmpty: "快速访问里还没有操作",
    quickEmptyDetail: "给操作加星标，它就会出现在这里。",
    seeActions: "查看我的操作",
    recommended: "为你推荐",
    seeStore: "查看商店",
    recent: "最近",
    seeHistory: "查看历史记录",
    recentEmpty: "你的对话会显示在这里。",
    resume: "从上次中断的地方继续",
    waitingYou: "等你操作",
    needsInput: "AI 需要你提供一些信息才能继续。",
    viewConversation: "查看对话",
    answer: "回答",
    allow: "允许",
    working: "处理中",
    more: (n: number) => `还有 ${n} 个`,
    noAi: "还没连接 AI",
    noAiText: "电脑概况不用 AI 也能看。要解决发现的问题，请连接一个 AI。",
    seePc: "查看我的电脑",
    connectAi: "连接 AI",
  },
  ja: {
    example1: "パソコンが遅い",
    example2: "振り込みを求めるメッセージが届いた",
    example3: "またネットが切れた",
    question: "何を解決しましょう？",
    comma: "、",
    sep: "。",
    placeholder: "どうしたのか教えてください",
    send: "送信",
    examples: "例",
    quick: "クイックアクセス",
    allActions: "すべてのアクション",
    quickEmpty: "クイックアクセスにアクションがありません",
    quickEmptyDetail: "アクションに星を付けると、ここに表示されます。",
    seeActions: "マイアクションを見る",
    recommended: "おすすめ",
    seeStore: "ストアを見る",
    recent: "最近",
    seeHistory: "履歴を見る",
    recentEmpty: "会話はここに表示されます。",
    resume: "中断したところから再開",
    waitingYou: "あなたの操作待ち",
    needsInput: "続けるには、AIがあなたからの情報を必要としています。",
    viewConversation: "会話を見る",
    answer: "回答する",
    allow: "許可",
    working: "作業中",
    more: (n: number) => `ほか${n}件`,
    noAi: "AIがつながっていません",
    noAiText: "PCの概要はAIなしで見られます。見つかった問題を解決するにはAIをつないでください。",
    seePc: "PCを見る",
    connectAi: "AIをつなぐ",
  },
});

const MAX_ITEMS = 3;

const resumeOf = (runs: Run[]) => runs.find(r => r.status === "waiting") ?? runs.find(r => r.status === "running");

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
  const noAi = useStoreSelector(s => s.connection.mode === null);
  const dispatch = useDispatch();
  const { askAgent, runAction } = useCommands();
  const { hour } = useClock();
  const s = t();
  const examples = [
    { label: s.example1, actionId: "analisar-pc" },
    { label: s.example2, actionId: "golpe" },
    { label: s.example3, actionId: "diagnosticar-internet" },
  ];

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
          {name ? `${s.comma}${name}` : ""}
          {s.sep}
          {s.question}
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
              <button key={example.actionId} type="button" className={`${keycap.key} ${styles.example}`} onClick={() => runAction(example.actionId)}>
                {example.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {noAi && (
        <section className={styles.noAi} aria-labelledby="no-ai">
          <h2 id="no-ai" className={styles.noAiTitle}>
            {s.noAi}
          </h2>
          <p className={styles.noAiText}>{s.noAiText}</p>
          <div className={styles.noAiActions}>
            <Button variant="secondary" onClick={() => navigate({ name: "pc" })}>
              {s.seePc}
            </Button>
            <Button variant="secondary" onClick={() => navigate({ name: "connect" })}>
              {s.connectAi}
            </Button>
          </div>
        </section>
      )}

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
