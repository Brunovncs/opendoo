import { memo, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Bot, Brain, Check, ChevronDown, CircleAlert, CircleDashed, CircleMinus, Eye, Globe, LoaderCircle, ShieldCheck, X } from "@keyline-icons/react";
import { desktop, diagnosticsReport, openLink } from "@/agent/bridge";
import { answerApproval, answerInput, type InputAnswer } from "@/agent/control";
import { cleanSearch, isInternalStep, isSearchStep, isTechnicalError } from "@/agent/agentSteps";
import { argLabel } from "@/agent/tools";
import { BlockView } from "./blocks";
import { VisualView } from "./blocks/Blocks";
import { isUseVisual } from "./blocks/visualKind";
import { Alert } from "@/components/arc/alert/alert";
import { Badge } from "@/components/arc/badge/badge";
import { useDisclosure } from "@/hooks/useDisclosure";
import { pressKeySound } from "@/components/keySound";
import { navigate, type Route } from "@/lib/router";
import { capitalize } from "@/lib/text";
import { Button } from "@/components/arc/button/button";
import { actionById, mcps } from "@/data/catalog";
import { withoutProposal } from "@/agent/proposal";
import { lang, locale, texts } from "@/i18n";
import { useCommands } from "@/state/commands";
import { ReportDialog } from "./ReportDialog";
import { useStoreSelector } from "@/state/context";
import { canResume } from "@/state/runMachine";
import type { ErrorFix, LimitCta, Run, RunMessage, ToolTrace } from "@/state/types";
import { TextShimmer } from "@/components/arc/text-shimmer/text-shimmer";
import { Chevron } from "./Chevron";
import { CopyButton } from "./CopyButton";
import { InputMessage } from "./InputMessage";
import conv from "./layout/convCard.module.css";
import { Markdown } from "./Markdown";
import { PromptBlock } from "./PromptBlock";
import { StartCard } from "./StartCard";
import { stepVisuals } from "./stepVisuals";
import { tagTone } from "./statusTone";
import { TechDetails } from "./TechDetails";
import styles from "./Transcript.module.css";

const t = texts({
  en: {
    conversation: "Conversation with the agent",
    agent: "Agent",
    actionInstructions: "Action instructions",
    approvalRole: "confirmation request",
    allow: "Allow",
    allowSame: "Allow this and the next identical ones",
    allowAll: "Allow everything in this conversation",
    readOnly: "Only looks",
    deny: "Don't allow",
    moreOptions: "More options",
    sameHint: (label: string) => `Identical requests: ${label}. Only in this conversation.`,
    allHint: "The next requests in this conversation won't ask again. Opening a page still asks.",
    allowed: "You allowed it",
    denied: "You didn't allow it",
    thinking: "Thinking",
    reasoning: "Reasoning",
    notAllowed: "(not allowed)",
    running: "In progress",
    waiting: "Waiting",
    failed: "Failed",
    stopped: "Interrupted",
    done: "Done",
    request: "What the model asked for",
    result: "What came back",
    searched: (n: number) => (n === 1 ? "Searched the web once" : `Searched the web ${n} times`),
    searching: (n: number) => `Searching the web (${n})`,
    noAnswer: "didn't respond",
    failedPlain: "didn't work",
    fix: (label: FixLabel) => ({ retry: "Try again", reconnect: "Connect again", otherModel: "Choose another model", otherAi: "Use another AI", settings: "Open settings", credits: "Add credits" })[label],
    reference: (code: string) => `Error reference: ${code}`,
    copyDiagnostics: "Copy diagnostics",
    diagnosticsNote: "The diagnostics only go to your clipboard: nothing leaves your computer unless you paste it somewhere.",
    reportProblem: "Report this problem",
    pcNow: "See my PC without AI",
    copyDetails: "Copy details",
  },
  "pt-BR": {
    conversation: "Conversa com o agente",
    agent: "Agente",
    actionInstructions: "Instruções da ação",
    approvalRole: "pedido de confirmação",
    allow: "Permitir",
    allowSame: "Permitir este e os próximos iguais",
    allowAll: "Permitir tudo nesta conversa",
    readOnly: "Só olha",
    deny: "Não permitir",
    moreOptions: "Mais opções",
    sameHint: (label: string) => `Pedidos iguais: ${label}. Só nesta conversa.`,
    allHint: "Os próximos pedidos desta conversa não perguntam mais. Abrir uma página continua perguntando.",
    allowed: "Você permitiu",
    denied: "Você não permitiu",
    thinking: "Pensando",
    reasoning: "Raciocínio",
    notAllowed: "(não permitido)",
    running: "Em andamento",
    waiting: "Esperando",
    failed: "Falhou",
    stopped: "Interrompido",
    done: "Concluído",
    request: "Pedido do modelo",
    result: "O que voltou",
    searched: (n: number) => (n === 1 ? "Pesquisou na web 1 vez" : `Pesquisou na web ${n} vezes`),
    searching: (n: number) => `Pesquisando na web (${n})`,
    noAnswer: "não respondeu",
    failedPlain: "não deu certo",
    fix: (label: FixLabel) => ({ retry: "Tentar de novo", reconnect: "Conectar de novo", otherModel: "Escolher outro modelo", otherAi: "Usar outra IA", settings: "Abrir configurações", credits: "Adicionar créditos" })[label],
    reference: (code: string) => `Referência do erro: ${code}`,
    copyDiagnostics: "Copiar diagnóstico",
    diagnosticsNote: "O diagnóstico vai só para a área de transferência: nada sai do computador, a não ser que você cole em algum lugar.",
    reportProblem: "Relatar este problema",
    pcNow: "Ver meu PC sem IA",
    copyDetails: "Copiar detalhes",
  },
  es: {
    conversation: "Conversación con el agente",
    agent: "Agente",
    actionInstructions: "Instrucciones de la acción",
    approvalRole: "solicitud de confirmación",
    allow: "Permitir",
    allowSame: "Permitir esta y las próximas iguales",
    allowAll: "Permitir todo en esta conversación",
    readOnly: "Solo mira",
    deny: "No permitir",
    moreOptions: "Más opciones",
    sameHint: (label: string) => `Solicitudes iguales: ${label}. Solo en esta conversación.`,
    allHint: "Las próximas solicitudes de esta conversación ya no preguntan. Abrir una página sigue preguntando.",
    allowed: "Lo permitiste",
    denied: "No lo permitiste",
    thinking: "Pensando",
    reasoning: "Razonamiento",
    notAllowed: "(no permitido)",
    running: "En curso",
    waiting: "Esperando",
    failed: "Falló",
    stopped: "Interrumpido",
    done: "Completado",
    request: "Lo que pidió el modelo",
    result: "Lo que volvió",
    searched: (n: number) => (n === 1 ? "Buscó en la web 1 vez" : `Buscó en la web ${n} veces`),
    searching: (n: number) => `Buscando en la web (${n})`,
    noAnswer: "no respondió",
    failedPlain: "no funcionó",
    fix: (label: FixLabel) => ({ retry: "Intentar de nuevo", reconnect: "Conectar de nuevo", otherModel: "Elegir otro modelo", otherAi: "Usar otra IA", settings: "Abrir la configuración", credits: "Agregar créditos" })[label],
    reference: (code: string) => `Referencia del error: ${code}`,
    copyDiagnostics: "Copiar diagnóstico",
    diagnosticsNote: "El diagnóstico solo va al portapapeles: nada sale de tu computadora a menos que lo pegues en algún lugar.",
    reportProblem: "Informar este problema",
    pcNow: "Ver mi PC sin IA",
    copyDetails: "Copiar detalles",
  },
  fr: {
    conversation: "Conversation avec l'agent",
    agent: "Agent",
    actionInstructions: "Instructions de l'action",
    approvalRole: "demande de confirmation",
    allow: "Autoriser",
    allowSame: "Autoriser celle-ci et les suivantes identiques",
    allowAll: "Tout autoriser dans cette conversation",
    readOnly: "Regarde seulement",
    deny: "Refuser",
    moreOptions: "Plus d'options",
    sameHint: (label: string) => `Demandes identiques : ${label}. Seulement dans cette conversation.`,
    allHint: "Les prochaines demandes de cette conversation ne demandent plus. Ouvrir une page demande toujours.",
    allowed: "Vous avez autorisé",
    denied: "Vous avez refusé",
    thinking: "Réflexion",
    reasoning: "Raisonnement",
    notAllowed: "(non autorisé)",
    running: "En cours",
    waiting: "En attente",
    failed: "Échec",
    stopped: "Interrompu",
    done: "Terminé",
    request: "Ce que le modèle a demandé",
    result: "Ce qui est revenu",
    searched: (n: number) => (n === 1 ? "A cherché sur le web 1 fois" : `A cherché sur le web ${n} fois`),
    searching: (n: number) => `Recherche sur le web (${n})`,
    noAnswer: "n'a pas répondu",
    failedPlain: "n'a pas marché",
    fix: (label: FixLabel) => ({ retry: "Réessayer", reconnect: "Se reconnecter", otherModel: "Choisir un autre modèle", otherAi: "Utiliser une autre IA", settings: "Ouvrir les paramètres", credits: "Ajouter des crédits" })[label],
    reference: (code: string) => `Référence de l'erreur : ${code}`,
    copyDiagnostics: "Copier le diagnostic",
    diagnosticsNote: "Le diagnostic va seulement dans le presse-papiers : rien ne quitte votre ordinateur, sauf si vous le collez quelque part.",
    reportProblem: "Signaler ce problème",
    pcNow: "Voir mon PC sans IA",
    copyDetails: "Copier les détails",
  },
  "zh-CN": {
    conversation: "与智能体的对话",
    agent: "智能体",
    actionInstructions: "操作说明",
    approvalRole: "确认请求",
    allow: "允许",
    allowSame: "允许这次和以后相同的请求",
    allowAll: "本次对话中全部允许",
    readOnly: "只查看",
    deny: "不允许",
    moreOptions: "更多选项",
    sameHint: (label: string) => `相同的请求：${label}。仅限本次对话。`,
    allHint: "本次对话后面的请求不再询问。打开网页仍会询问。",
    allowed: "你已允许",
    denied: "你没有允许",
    thinking: "思考中",
    reasoning: "推理过程",
    notAllowed: "（未允许）",
    running: "进行中",
    waiting: "等待中",
    failed: "失败",
    stopped: "已中断",
    done: "完成",
    request: "模型的请求",
    result: "返回的结果",
    searched: (n: number) => `搜索了网页 ${n} 次`,
    searching: (n: number) => `正在搜索网页（${n}）`,
    noAnswer: "没有响应",
    failedPlain: "没有成功",
    fix: (label: FixLabel) => ({ retry: "重试", reconnect: "重新连接", otherModel: "换个模型", otherAi: "换个 AI", settings: "打开设置", credits: "充值额度" })[label],
    reference: (code: string) => `错误编号：${code}`,
    copyDiagnostics: "复制诊断信息",
    diagnosticsNote: "诊断信息只会复制到剪贴板：除非你把它粘贴到别处，否则什么都不会离开你的电脑。",
    reportProblem: "报告这个问题",
    pcNow: "不用 AI 查看电脑",
    copyDetails: "复制详情",
  },
  ja: {
    conversation: "エージェントとの会話",
    agent: "エージェント",
    actionInstructions: "アクションの指示",
    approvalRole: "確認のリクエスト",
    allow: "許可",
    allowSame: "今回と同じものは次からも許可",
    allowAll: "この会話ではすべて許可",
    readOnly: "見るだけ",
    deny: "許可しない",
    moreOptions: "その他のオプション",
    sameHint: (label: string) => `同じリクエスト：${label}。この会話の中だけです。`,
    allHint: "この会話の次からのリクエストは確認しません。ページを開くときは引き続き確認します。",
    allowed: "許可しました",
    denied: "許可しませんでした",
    thinking: "考え中",
    reasoning: "推論",
    notAllowed: "（許可なし）",
    running: "実行中",
    waiting: "待機中",
    failed: "失敗",
    stopped: "中断",
    done: "完了",
    request: "モデルのリクエスト",
    result: "返ってきた結果",
    searched: (n: number) => `Webを${n}回検索しました`,
    searching: (n: number) => `Webを検索中（${n}）`,
    noAnswer: "応答がありません",
    failedPlain: "うまくいきませんでした",
    fix: (label: FixLabel) => ({ retry: "もう一度", reconnect: "再接続", otherModel: "別のモデルを選ぶ", otherAi: "別のAIを使う", settings: "設定を開く", credits: "クレジットを追加" })[label],
    reference: (code: string) => `エラー参照：${code}`,
    copyDiagnostics: "診断情報をコピー",
    diagnosticsNote: "診断情報はクリップボードにコピーされるだけです。どこかに貼り付けない限り、PCの外には出ません。",
    reportProblem: "この問題を報告",
    pcNow: "AIなしでPCを見る",
    copyDetails: "詳細をコピー",
  },
});

/** Em qualquer idioma: a execução pode ter sido gravada em outro. */
const notAllowedSuffixes = ["(não permitido)", "(not allowed)", "(no permitido)", "(non autorisé)", "（未允许）", "（許可なし）"];

export function Transcript({ run }: { run: Run }) {
  return (
    <ol className={styles.list} aria-label={t().conversation}>
      {grouped(shown(run.messages)).map(entry =>
        Array.isArray(entry) ? (
          <li key={entry[0].id} className={styles.item} data-kind="step">
            <SearchGroup steps={entry} />
          </li>
        ) : (
          <li key={entry.id} className={styles.item} data-kind={entry.kind}>
            <MessageView message={entry} runId={run.id} />
          </li>
        ),
      )}
    </ol>
  );
}

type StepMessage = Extract<RunMessage, { kind: "step" }>;

function grouped(messages: RunMessage[]): (RunMessage | [StepMessage, ...StepMessage[]])[] {
  const out: (RunMessage | [StepMessage, ...StepMessage[]])[] = [];
  for (const m of messages) {
    const last = out[out.length - 1];
    if (isSearchStep(m) && Array.isArray(last)) last.push(m as StepMessage);
    else if (isSearchStep(m) && last && !Array.isArray(last) && isSearchStep(last)) out[out.length - 1] = [last as StepMessage, m as StepMessage];
    else out.push(m);
  }
  return out;
}

const internal = (m: RunMessage) =>
  (m.kind === "step" && m.tool?.source === "opendoo" && (m.tool.name === "mcp_list_installed" || m.label.startsWith("Pedi para explicar"))) || isInternalStep(m);

const narrationStart =
  /^(?:(?:agora|primeiro|antes|depois|em seguida|então|certo|ok|beleza|perfeito|ótimo|now|first|next|then|okay|alright|great|ahora|primero|luego|después|entonces|bien|vale|perfecto|genial)[,!.]?\s+)?(?:vou|irei|deixa eu|deixe-me|deixe eu|vamos|estou indo|let me|let's|i'll|i will|i'm going to|voy a|déjame)\b/i;

const narrationStartFr = /^(?:(?:maintenant|d'abord|ensuite|puis|alors|bon|ok|d'accord|parfait|très bien|super)[,!.]?\s+)?(?:je vais|laissez-moi|laisse-moi|allons|on va)\b/i;

/** Sem \b: em chinês e japonês não há fronteira de palavra. */
const narrationStartCjk = /^(?:(?:现在|首先|接下来|然后|好的|好)[，,！!。]?\s*)?(?:我来|我先|我将|我会|让我|我要|我去)|^(?:(?:まず|次に|では|それでは|さて|続いて)[、,]?\s*)?[^。\n]{0,60}(?:します|しましょう|してみます|いたします)[。.]?$/;

const isNarration = (text: string) => {
  const line = text.trim();
  return line.length < 180 && !line.includes("\n") && (narrationStart.test(line) || narrationStartFr.test(line) || narrationStartCjk.test(line));
};

/** Modelos locais narram mesmo instruídos a não narrar; a última mensagem sempre fica. */
function shown(messages: RunMessage[]): RunMessage[] {
  const kept = messages.filter(m => !internal(m));
  return kept.filter((m, i) => !(m.kind === "agent" && !m.streaming && i < kept.length - 1 && kept[i + 1]?.kind === "step" && isNarration(m.text)));
}

const MessageView = memo(function MessageView({ message, runId }: { message: RunMessage; runId: string }) {
  switch (message.kind) {
    case "prompt":
      return <PromptView text={message.text} />;
    case "user":
      return <p className={styles.user}>{message.text}</p>;
    case "agent":
      return (
        <div className={styles.agent}>
          <Bot size={20} strokeWidth={1.75} className={styles.agentIcon} aria-label={t().agent} />
          <div className={styles.agentText} data-streaming={message.streaming || undefined}>
            <Markdown text={message.streaming ? message.text : withoutProposal(message.text)} />
          </div>
        </div>
      );
    case "thinking":
      return <ThinkingView message={message} />;
    case "step":
      return <StepView message={message} runId={runId} />;
    case "error":
      return <ErrorView message={message} runId={runId} />;
    case "approval":
      return <ApprovalView message={message} runId={runId} />;
    case "input":
      return <InputMessageView message={message} runId={runId} />;
    case "visual":
      // Mensagens antigas: só os blocos de ler; um de usar precisa do passo que o montou.
      return isUseVisual(message.visual) ? null : <VisualView visual={message.visual} />;
    case "suggestions":
      return <SuggestionsView actionIds={message.actionIds} />;
    case "limit":
      return (
        <div className={styles.limit}>
          <Alert tone="warning" title={message.title}>
            {message.detail}
          </Alert>
          <div className={styles.errorActions}>
            <Button onClick={() => navigate(ctaRoute[message.cta])}>{message.ctaLabel}</Button>
            {message.pcNow && (
              <Button variant="secondary" onClick={() => navigate({ name: "pc" })}>
                {t().pcNow}
              </Button>
            )}
          </div>
        </div>
      );
  }
});

function ErrorView({ message, runId }: { message: Extract<RunMessage, { kind: "error" }>; runId: string }) {
  const last = useStoreSelector(state => {
    const run = state.runs.find(r => r.id === runId);
    return Boolean(run && canResume(run.status) && run.messages.at(-1)?.id === message.id);
  });
  const actionId = useStoreSelector(state => state.runs.find(r => r.id === runId)?.actionId ?? null);
  const title = useStoreSelector(state => state.runs.find(r => r.id === runId)?.title ?? "");
  const about = title ? { id: actionId ?? title, name: title } : undefined;
  const [reporting, setReporting] = useState(false);
  const { retryRun } = useCommands();
  const diagnostics = desktop ? diagnosticsReport : null;
  const fix = message.fix;
  const s = t();
  // Uma conversa salva antes da 0.6.3 pode trazer o botão "Instalar o Node.js", que não existe mais: fica sem botão.
  const fixLabel: string | undefined = fix && s.fix(fix.kind === "retry" ? "retry" : fix.label);
  const apply = () => {
    if (!fix) return;
    if (fix.kind === "retry") retryRun(runId);
    else if (fix.kind === "route") navigate(ctaRoute[fix.to]);
    else openLink(fix.url);
  };
  const raw = message.raw;
  const details = raw ? async () => (diagnostics ? `${raw}\n\n${await diagnostics()}` : raw) : null;
  return (
    <div className={styles.limit}>
      <Alert tone="danger" title={message.title}>
        {message.detail}
      </Alert>
      {((last && fixLabel) || desktop || details) && (
        <div className={styles.errorActions}>
          {last && fixLabel && <Button onClick={apply}>{fixLabel}</Button>}
          {last && raw && (
            <Button variant="secondary" onClick={() => navigate({ name: "connect" })}>
              {s.fix("otherAi")}
            </Button>
          )}
          {details && <CopyButton value={details} label={s.copyDetails} variant="ghost" />}
          {desktop && (
            <Button variant="ghost" onClick={() => setReporting(true)}>
              {s.reportProblem}
            </Button>
          )}
        </div>
      )}
      {desktop && <ReportDialog open={reporting} onClose={() => setReporting(false)} about={about} />}
      {(message.reference || diagnostics || raw) && (
        <TechDetails>
          {raw && <pre className={styles.approvalTech}>{raw}</pre>}
          {message.reference && <pre className={styles.approvalTech}>{s.reference(message.reference)}</pre>}
          {diagnostics && (
            <>
              <p className={styles.approvalDetail}>{s.diagnosticsNote}</p>
              <div>
                <CopyButton value={diagnostics} label={s.copyDiagnostics} />
              </div>
            </>
          )}
        </TechDetails>
      )}
    </div>
  );
}

type FixLabel = "retry" | Exclude<ErrorFix, { kind: "retry" }>["label"];

const ctaRoute: Record<LimitCta, Route> = { connect: { name: "connect" }, settings: { name: "settings" } };

function PromptView({ text }: { text: string }) {
  const { open, buttonProps, panelProps } = useDisclosure();
  return (
    <div className={styles.prompt}>
      <button type="button" className={styles.promptToggle} {...buttonProps}>
        <span className={styles.promptTitle}>{t().actionInstructions}</span>
        <Chevron open={open} className={styles.chevron} />
      </button>
      {open && <PromptBlock text={text} {...panelProps} />}
    </div>
  );
}

function typingElsewhere(): boolean {
  const el = document.activeElement;
  if (!(el instanceof HTMLElement) || el === document.body) return false;
  return el.isContentEditable || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el instanceof HTMLInputElement && !["button", "checkbox", "radio", "submit"].includes(el.type));
}

function ApprovalView({ message, runId }: { message: Extract<RunMessage, { kind: "approval" }>; runId: string }) {
  const resolve = (approved: boolean, remember?: "all" | "same") => answerApproval(runId, approved, remember);
  const ref = useRef<HTMLElement>(null);
  const titleId = useId();
  const detailId = useId();
  const pending = message.status === "pending";
  const [more, setMore] = useState(false);
  const moreId = useId();
  const s = t();
  // O foco vai para o cartão inteiro, não para o "Permitir": um Enter perdido não pode virar um sim.
  useEffect(() => {
    if (pending && !typingElsewhere()) ref.current?.focus();
  }, [pending]);
  return (
    <section
      ref={ref}
      tabIndex={-1}
      className={`${conv.card} ${styles.approval}`}
      data-status={message.status}
      role="group"
      aria-roledescription={s.approvalRole}
      aria-labelledby={titleId}
      aria-describedby={message.detail ? detailId : undefined}
    >
      <div className={styles.approvalHead}>
        <ShieldCheck size={20} strokeWidth={1.75} className={styles.approvalIcon} aria-hidden="true" />
        <div className={styles.approvalText}>
          <div className={styles.approvalTitleRow}>
            <h3 id={titleId} className={styles.approvalTitle}>
              {message.title}
            </h3>
            {message.readOnly && (
              <Badge tone="success" size="sm" icon={<Eye size={12} strokeWidth={2} />}>
                {s.readOnly}
              </Badge>
            )}
          </div>
          {message.detail && (
            <p id={detailId} className={styles.approvalDetail}>
              {message.detail}
            </p>
          )}
        </div>
      </div>
      {message.items && message.items.length > 0 && (
        <ul className={styles.approvalItems}>
          {message.items.map(item => (
            <ApprovalItem key={item.label} label={item.label} meta={item.meta} />
          ))}
        </ul>
      )}
      {message.tech && (
        <TechDetails>
          <pre className={styles.approvalTech}>{message.tech}</pre>
        </TechDetails>
      )}
      {pending ? (
        <div className={styles.approvalFoot}>
          <div className={styles.approvalActions}>
            <Button
              variant="key"
              onClick={() => {
                pressKeySound();
                resolve(true);
              }}
            >
              {s.allow}
            </Button>
            <Button variant="secondary" onClick={() => resolve(false)}>
              {s.deny}
            </Button>
            {(message.allowAll || message.same) && (
              <Button variant="ghost" aria-expanded={more} aria-controls={moreId} onClick={() => setMore(open => !open)}>
                {s.moreOptions}
                <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" className={styles.moreChevron} data-open={more || undefined} />
              </Button>
            )}
          </div>
          {more && (
            <div id={moreId} className={styles.moreOptions}>
              {message.same && (
                <button type="button" className={styles.moreOption} onClick={() => resolve(true, "same")}>
                  <span>{s.allowSame}</span>
                  <span className={styles.approvalHint}>{s.sameHint(message.same.label)}</span>
                </button>
              )}
              {message.allowAll && (
                <button type="button" className={styles.moreOption} onClick={() => resolve(true, "all")}>
                  <span>{s.allowAll}</span>
                  <span className={styles.approvalHint}>{s.allHint}</span>
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className={styles.approvalDone}>
          <Badge tone={message.status === "approved" ? "success" : "neutral"} size="sm" icon={message.status === "approved" ? <Check size={12} strokeWidth={2} /> : <X size={12} strokeWidth={2} />}>
            {message.status === "approved" ? s.allowed : s.denied}
          </Badge>
        </div>
      )}
    </section>
  );
}

const isUrl = (text: string) => /^https?:\/\//i.test(text.trim());

function approvalItemParts(label: string): { title: string; effect?: string; tags: string[] } {
  const tags: string[] = [];
  // Um endereço aparece inteiro: é ele que a pessoa está liberando.
  const named = label.replace(/`([^`\n]+)`/g, (_, path: string) => (isUrl(path) ? path : (path.split(/[\\/]/).filter(Boolean).pop() ?? path)));
  const text = named.replace(/\s*\[([^\]]{2,32})\]/g, (_, tag: string) => {
    tags.push(tag.trim());
    return "";
  }).trim();
  const [, title, effect] = /^([^:]{3,70}?):\s+(.+)$/.exec(text) ?? /^([^:：]{2,40}?)：\s*(.+)$/.exec(text) ?? [];
  if (title && effect && !/[\\/]/.test(title)) return { title, effect, tags };
  return { title: text || label, tags };
}

function ApprovalItem({ label, meta }: { label: string; meta?: string }) {
  const parts = approvalItemParts(label);
  const { title, tags } = parts;
  const below = meta && meta.length > 40 ? meta : undefined;
  const side = below ? undefined : meta;
  const effectText = [parts.effect, below].filter(Boolean).join(" ");
  const effect = effectText ? (isUrl(effectText) ? effectText : capitalize(effectText)) : undefined;
  return (
    <li className={styles.approvalItem}>
      <span className={styles.approvalItemText}>
        <span>{title}</span>
        {effect && <span className={styles.approvalEffect}>{effect}</span>}
        {tags.length > 0 && (
          <span className={styles.approvalTags}>
            {tags.map(tag => (
              <Badge key={tag} tone={tagTone(tag)} size="sm">
                {tag}
              </Badge>
            ))}
          </span>
        )}
      </span>
      {side && <span className={styles.approvalMeta}>{side}</span>}
    </li>
  );
}

function InputMessageView({ message, runId }: { message: Extract<RunMessage, { kind: "input" }>; runId: string }) {
  return <InputMessage message={message} onAnswer={(value: InputAnswer | null) => answerInput(runId, value)} />;
}

function ThinkingView({ message }: { message: Extract<RunMessage, { kind: "thinking" }> }) {
  const { open, buttonProps, panelProps } = useDisclosure();
  const running = message.status === "running";
  const seconds = message.ms ? `${(message.ms / 1000).toLocaleString(locale(), { maximumFractionDigits: 1 })} s` : null;
  return (
    <div className={styles.thinking}>
      <button type="button" className={styles.thinkingToggle} {...buttonProps}>
        <Brain size={16} strokeWidth={1.75} className={styles.thinkingIcon} aria-hidden="true" />
        {running ? <TextShimmer>{t().thinking}</TextShimmer> : <span>{t().reasoning}{seconds ? ` · ${seconds}` : ""}</span>}
        <Chevron open={open} className={styles.chevron} />
      </button>
      {open && (
        <p className={styles.thinkingText} {...panelProps}>
          {message.text}
        </p>
      )}
    </div>
  );
}

/** Execuções antigas guardaram o título em inglês do MCP; o rótulo do catálogo vale mais. */
function stepLabel(label: string, tool?: ToolTrace): string {
  if (tool?.source !== "mcp") return label;
  const known = argLabel(tool.name, tool.args) ?? mcps.find(m => m.labels?.[tool.name])?.labels?.[tool.name];
  if (!known || label.startsWith(known)) return label;
  return notAllowedSuffixes.some(suffix => label.endsWith(suffix)) ? `${known} ${t().notAllowed}` : known;
}

function StepView({ message, runId }: { message: StepMessage; runId: string }) {
  const tool = message.tool;
  const s = t();
  const icon = message.waiting ? (
    <CircleDashed size={16} strokeWidth={1.75} className={styles.stopped} aria-label={s.waiting} />
  ) : message.status === "running" ? (
      <LoaderCircle size={16} strokeWidth={1.75} className={styles.spinner} aria-label={s.running} />
    ) : message.status === "error" ? (
      <CircleAlert size={16} strokeWidth={1.75} className={styles.failed} aria-label={s.failed} />
    ) : message.status === "stopped" ? (
      <CircleMinus size={16} strokeWidth={1.75} className={styles.stopped} aria-label={s.stopped} />
    ) : (
      <Check size={16} strokeWidth={2} className={styles.done} aria-label={s.done} />
    );
  if (!tool) {
    const search = isSearchStep(message);
    const detail = message.status === "error" && message.detail ? failureText(message.detail, search) : message.detail;
    return (
      <div className={styles.step} data-status={message.status} data-waiting={message.waiting || undefined}>
        {icon}
        <span className={styles.stepLabel}>{search ? cleanSearch(message.label) : message.label}</span>
        {detail && <span className={styles.stepMs}>{detail}</span>}
        {message.status === "running" && message.progress !== undefined && (
          <span className={styles.stepBar} role="progressbar" aria-label={message.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(message.progress)}>
            <span style={{ width: `${message.progress}%` }} />
          </span>
        )}
      </div>
    );
  }
  const visuals = message.status === "done" ? stepVisuals(tool) : message.status === "error" ? (tool.visuals ?? []) : [];
  return (
    <div className={styles.toolBlock}>
      <ToolStepRow message={message} tool={tool} icon={icon} />
      {visuals.map((visual, i) => (
        <BlockView key={i} visual={visual} runId={runId} stepId={message.id} />
      ))}
    </div>
  );
}

function failureText(detail: string, search: boolean): string {
  if (search && isTechnicalError(detail)) return t().noAnswer;
  return lang() !== "en" && isTechnicalError(detail) ? t().failedPlain : detail;
}

function SearchGroup({ steps }: { steps: StepMessage[] }) {
  const { open, buttonProps, panelProps } = useDisclosure();
  const s = t();
  const running = steps.some(step => step.status === "running");
  return (
    <div className={styles.toolStep}>
      <button type="button" className={styles.step} data-status={running ? "running" : "done"} {...buttonProps}>
        {running ? (
          <LoaderCircle size={16} strokeWidth={1.75} className={styles.spinner} aria-label={s.running} />
        ) : (
          <Globe size={16} strokeWidth={1.75} className={styles.done} aria-hidden="true" />
        )}
        <span className={styles.stepLabel}>{running ? s.searching(steps.length) : s.searched(steps.length)}</span>
        <Chevron open={open} size={14} className={styles.chevron} />
      </button>
      {open && (
        <ul className={styles.searchList} {...panelProps}>
          {steps.map(step => (
            <li key={step.id} data-status={step.status}>
              {cleanSearch(step.label)}
              {step.status === "error" && <span className={styles.stepMs}>{` · ${step.detail ? failureText(step.detail, true) : s.noAnswer}`}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ToolStepRow({ message, tool, icon }: { message: StepMessage; tool: ToolTrace; icon: ReactNode }) {
  const { open, buttonProps, panelProps } = useDisclosure();
  const hasArgs = Boolean(tool.args && typeof tool.args === "object" && Object.keys(tool.args).length > 0);
  return (
    <div className={styles.toolStep}>
      <button type="button" className={styles.step} data-status={message.status} {...buttonProps}>
        {icon}
        <span className={styles.stepLabel}>{stepLabel(message.label, tool)}</span>
        {tool.ms !== undefined && tool.ms >= 2000 && <span className={styles.stepMs}>{`${Math.round(tool.ms / 1000).toLocaleString(locale())} s`}</span>}
        <Chevron open={open} size={14} className={styles.chevron} />
      </button>
      {open && (
        <div className={styles.toolDetail} {...panelProps}>
          <p className={styles.toolName}>{tool.name}</p>
          {hasArgs && <JsonBox title={t().request} value={tool.args} />}
          {tool.result !== undefined && <JsonBox title={t().result} value={tool.result} />}
        </div>
      )}
    </div>
  );
}

const clip = (text: string) => (text.length > 6000 ? `${text.slice(0, 6000)}\n...` : text);

function JsonBox({ title, value }: { title: string; value: unknown }) {
  return (
    <figure className={styles.json}>
      <figcaption className={styles.jsonTitle}>{title}</figcaption>
      <pre className={styles.jsonBody}>{clip(JSON.stringify(value, null, 2))}</pre>
    </figure>
  );
}

function SuggestionsView({ actionIds }: { actionIds: string[] }) {
  const installedById = useStoreSelector(s => s.installed);
  return (
    <div className={styles.suggestions}>
      {actionIds.map(id => {
        const action = actionById.get(id);
        if (!action || installedById[id]?.enabled === false) return null;
        return <StartCard key={id} actionId={id} caption={action.summary} />;
      })}
    </div>
  );
}
