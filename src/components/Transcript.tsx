import { memo, useEffect, useId, useRef, type ReactNode } from "react";
import { Bot, Brain, Check, CircleAlert, CircleMinus, Eye, Globe, LoaderCircle, ShieldCheck, X } from "@keyline-icons/react";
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
    allowSame: "Allow the next identical ones",
    allowAll: "Allow everything",
    readOnly: "Only looks",
    deny: "Don't allow",
    sameHint: (label: string) => `Identical requests here: ${label}. Everything else still asks for your confirmation.`,
    allHint: '"Allow everything" is for this conversation only.',
    allowed: "You allowed it",
    denied: "You didn't allow it",
    thinking: "Thinking",
    reasoning: "Reasoning",
    notAllowed: "(not allowed)",
    running: "In progress",
    failed: "Failed",
    stopped: "Interrupted",
    done: "Done",
    request: "What the model asked for",
    result: "What came back",
    searched: (n: number) => (n === 1 ? "Searched the web once" : `Searched the web ${n} times`),
    searching: (n: number) => `Searching the web (${n})`,
    noAnswer: "didn't respond",
    failedPlain: "didn't work",
    fix: (label: FixLabel) => ({ retry: "Try again", reconnect: "Connect again", otherModel: "Choose another model", otherAi: "Use another AI", settings: "Open settings", credits: "Add credits", node: "Download Node.js" })[label],
    reference: (code: string) => `Error reference: ${code}`,
    copyDiagnostics: "Copy diagnostics",
    diagnosticsNote: "The diagnostics only go to your clipboard: nothing leaves your computer unless you paste it somewhere.",
  },
  "pt-BR": {
    conversation: "Conversa com o agente",
    agent: "Agente",
    actionInstructions: "Instruções da ação",
    approvalRole: "pedido de confirmação",
    allow: "Permitir",
    allowSame: "Permitir os próximos iguais",
    allowAll: "Permitir tudo",
    readOnly: "Só olha",
    deny: "Não permitir",
    sameHint: (label: string) => `Pedidos iguais aqui: ${label}. O resto continua pedindo a sua confirmação.`,
    allHint: '"Permitir tudo" vale só para esta conversa.',
    allowed: "Você permitiu",
    denied: "Você não permitiu",
    thinking: "Pensando",
    reasoning: "Raciocínio",
    notAllowed: "(não permitido)",
    running: "Em andamento",
    failed: "Falhou",
    stopped: "Interrompido",
    done: "Concluído",
    request: "Pedido do modelo",
    result: "O que voltou",
    searched: (n: number) => (n === 1 ? "Pesquisou na web 1 vez" : `Pesquisou na web ${n} vezes`),
    searching: (n: number) => `Pesquisando na web (${n})`,
    noAnswer: "não respondeu",
    failedPlain: "não deu certo",
    fix: (label: FixLabel) => ({ retry: "Tentar de novo", reconnect: "Conectar de novo", otherModel: "Escolher outro modelo", otherAi: "Usar outra IA", settings: "Abrir configurações", credits: "Adicionar créditos", node: "Baixar o Node.js" })[label],
    reference: (code: string) => `Referência do erro: ${code}`,
    copyDiagnostics: "Copiar diagnóstico",
    diagnosticsNote: "O diagnóstico vai só para a área de transferência: nada sai do computador, a não ser que você cole em algum lugar.",
  },
  es: {
    conversation: "Conversación con el agente",
    agent: "Agente",
    actionInstructions: "Instrucciones de la acción",
    approvalRole: "solicitud de confirmación",
    allow: "Permitir",
    allowSame: "Permitir las próximas iguales",
    allowAll: "Permitir todo",
    readOnly: "Solo mira",
    deny: "No permitir",
    sameHint: (label: string) => `Solicitudes iguales aquí: ${label}. Lo demás sigue pidiendo tu confirmación.`,
    allHint: '"Permitir todo" vale solo para esta conversación.',
    allowed: "Lo permitiste",
    denied: "No lo permitiste",
    thinking: "Pensando",
    reasoning: "Razonamiento",
    notAllowed: "(no permitido)",
    running: "En curso",
    failed: "Falló",
    stopped: "Interrumpido",
    done: "Completado",
    request: "Lo que pidió el modelo",
    result: "Lo que volvió",
    searched: (n: number) => (n === 1 ? "Buscó en la web 1 vez" : `Buscó en la web ${n} veces`),
    searching: (n: number) => `Buscando en la web (${n})`,
    noAnswer: "no respondió",
    failedPlain: "no funcionó",
    fix: (label: FixLabel) => ({ retry: "Intentar de nuevo", reconnect: "Conectar de nuevo", otherModel: "Elegir otro modelo", otherAi: "Usar otra IA", settings: "Abrir la configuración", credits: "Agregar créditos", node: "Descargar Node.js" })[label],
    reference: (code: string) => `Referencia del error: ${code}`,
    copyDiagnostics: "Copiar diagnóstico",
    diagnosticsNote: "El diagnóstico solo va al portapapeles: nada sale de tu computadora a menos que lo pegues en algún lugar.",
  },
});

/** O sufixo de um passo recusado, em qualquer idioma: a execução pode ter sido gravada em outro. */
const notAllowedSuffixes = ["(não permitido)", "(not allowed)", "(no permitido)"];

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

/** Buscas seguidas de um agente viram um grupo só ("Pesquisou na web 10 vezes"); uma busca sozinha fica como passo. */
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

/**
 * Passos internos do OpenDoo que não dizem nada à pessoa: conferir a lista de MCPs e a recusa que obriga o modelo a
 * explicar antes de mudar algo (execuções antigas ainda guardam essa recusa como passo).
 */
const internal = (m: RunMessage) =>
  (m.kind === "step" && m.tool?.source === "opendoo" && (m.tool.name === "mcp_list_installed" || m.label.startsWith("Pedi para explicar"))) || isInternalStep(m);

/** O começo de uma narração de passo: "Vou...", "Agora vou...", "Deixa eu...", "Primeiro, vou...", "Now let me...", "Ahora voy a...". */
const narrationStart =
  /^(?:(?:agora|primeiro|antes|depois|em seguida|então|certo|ok|beleza|perfeito|ótimo|now|first|next|then|okay|alright|great|ahora|primero|luego|después|entonces|bien|vale|perfecto|genial)[,!.]?\s+)?(?:vou|irei|deixa eu|deixe-me|deixe eu|vamos|estou indo|let me|let's|i'll|i will|i'm going to|voy a|déjame)\b/i;

const isNarration = (text: string) => {
  const line = text.trim();
  return line.length < 180 && !line.includes("\n") && narrationStart.test(line);
};

/**
 * Some também a frase curta que o modelo escreve logo antes de chamar uma ferramenta ("Agora vou montar o plano:"):
 * o passo já aparece na tela, e modelos locais narram mesmo com a instrução de não narrar. Só some o que tem cara de
 * narração; uma resposta curta de verdade ("Não achei nenhum duplicado") fica, e a última mensagem sempre fica.
 */
function shown(messages: RunMessage[]): RunMessage[] {
  const kept = messages.filter(m => !internal(m));
  return kept.filter((m, i) => !(m.kind === "agent" && !m.streaming && i < kept.length - 1 && kept[i + 1]?.kind === "step" && isNarration(m.text)));
}

/** Memorizada: durante o streaming só a última mensagem muda, e as anteriores (Markdown, blocos) não renderizam de novo. */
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
      // Mensagens antigas, de antes dos blocos ficarem no passo: só os de ler; um de usar precisa do passo que o montou.
      return isUseVisual(message.visual) ? null : <VisualView visual={message.visual} />;
    case "suggestions":
      return <SuggestionsView actionIds={message.actionIds} />;
    case "limit":
      return (
        <div className={styles.limit}>
          <Alert tone="warning" title={message.title}>
            {message.detail}
          </Alert>
          <div>
            <Button onClick={() => navigate(ctaRoute[message.cta])}>{message.ctaLabel}</Button>
          </div>
        </div>
      );
  }
});

/**
 * Um erro com a ação que resolve (só no último, com a conversa parada: um botão velho no meio da conversa confunde) e,
 * nos detalhes técnicos, a referência do erro e o diagnóstico para copiar.
 */
function ErrorView({ message, runId }: { message: Extract<RunMessage, { kind: "error" }>; runId: string }) {
  const last = useStoreSelector(state => {
    const run = state.runs.find(r => r.id === runId);
    return Boolean(run && canResume(run.status) && run.messages.at(-1)?.id === message.id);
  });
  const { retryRun } = useCommands();
  const diagnostics = desktop ? diagnosticsReport : null;
  const fix = message.fix;
  const s = t();
  const apply = () => {
    if (!fix) return;
    if (fix.kind === "retry") retryRun(runId);
    else if (fix.kind === "route") navigate(ctaRoute[fix.to]);
    else openLink(fix.url);
  };
  return (
    <div className={styles.limit}>
      <Alert tone="danger" title={message.title}>
        {message.detail}
      </Alert>
      {last && fix && (
        <div>
          <Button onClick={apply}>{s.fix(fix.kind === "retry" ? "retry" : fix.label)}</Button>
        </div>
      )}
      {(message.reference || diagnostics) && (
        <TechDetails>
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

/** Para onde leva o botão de um aviso de limite: conectar uma IA, ou as configurações. */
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

/** A pessoa está escrevendo em algum campo: um cartão novo não tira o cursor de lá. */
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
            {message.same && (
              <Button variant="secondary" onClick={() => resolve(true, "same")}>
                {s.allowSame}
              </Button>
            )}
            {message.allowAll && (
              <Button variant="secondary" onClick={() => resolve(true, "all")}>
                {s.allowAll}
              </Button>
            )}
            <Button variant="secondary" onClick={() => resolve(false)}>
              {s.deny}
            </Button>
          </div>
          {(message.allowAll || message.same) && (
            <p className={styles.approvalHint}>{[message.allowAll ? s.allHint : "", message.same ? s.sameHint(message.same.label) : ""].filter(Boolean).join(" ")}</p>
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

/**
 * Um item do cartão. "Título curto: efeito [Pede reiniciar]" (o formato pedido ao agente) vira título, efeito numa
 * linha e selos; um item sem esse formato aparece inteiro. Caminhos ("C:\Users") não são cortados nos dois-pontos.
 */
function approvalItemParts(label: string): { title: string; effect?: string; tags: string[] } {
  const tags: string[] = [];
  const text = label.replace(/\s*\[([^\]]{2,32})\]/g, (_, tag: string) => {
    tags.push(tag.trim());
    return "";
  }).trim();
  const [, title, effect] = /^([^:]{3,70}?):\s+(.+)$/.exec(text) ?? [];
  if (title && effect && !/[\\/]/.test(title)) return { title, effect, tags };
  return { title: text || label, tags };
}

function ApprovalItem({ label, meta }: { label: string; meta?: string }) {
  const parts = approvalItemParts(label);
  const { title, tags } = parts;
  // Uma descrição longa (para que serve cada ferramenta) fica embaixo do nome, não espremida à direita.
  const below = meta && meta.length > 40 ? meta : undefined;
  const side = below ? undefined : meta;
  const effectText = [parts.effect, below].filter(Boolean).join(" ");
  const effect = effectText ? capitalize(effectText) : undefined;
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

/** Execuções antigas guardaram o título em inglês que o MCP anuncia; o rótulo traduzido do catálogo vale mais. */
function stepLabel(label: string, tool?: ToolTrace): string {
  if (tool?.source !== "mcp") return label;
  const known = argLabel(tool.name, tool.args) ?? mcps.find(m => m.labels?.[tool.name])?.labels?.[tool.name];
  if (!known || label.startsWith(known)) return label;
  return notAllowedSuffixes.some(suffix => label.endsWith(suffix)) ? `${known} ${t().notAllowed}` : known;
}

function StepView({ message, runId }: { message: StepMessage; runId: string }) {
  const tool = message.tool;
  const s = t();
  const icon =
    message.status === "running" ? (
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
      <div className={styles.step} data-status={message.status}>
        {icon}
        <span className={styles.stepLabel}>{search ? cleanSearch(message.label) : message.label}</span>
        {detail && <span className={styles.stepMs}>{detail}</span>}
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

/** Execuções antigas guardaram o erro cru do agente, em inglês; uma busca que falhou "não respondeu". */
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

/** A linha do passo abre o pedido e a resposta da ferramenta; abrir não desenha de novo os blocos que vêm embaixo. */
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
