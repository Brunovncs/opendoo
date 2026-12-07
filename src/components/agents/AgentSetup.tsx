import { useEffect, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Check, Cloud, Cpu, Download, SquareArrowOutUpRight, KeyRound, LogIn, RefreshCw, ShieldCheck, Bin } from "@keyline-icons/react";
import { Alert } from "@/components/arc/alert/alert";
import { Button } from "@/components/arc/button/button";
import { Progress } from "@/components/arc/progress/progress";
import { Select } from "@/components/arc/select/select";
import { TextShimmer } from "@/components/arc/text-shimmer/text-shimmer";
import { openLink, type AgentStatus, type InstallEvent } from "@/agent/bridge";
import { useAgentScan, useAgentStatus, type InstallState } from "@/agent/useAgents";
import { agentById, agents, suggestedModel, type AgentId, type AgentInfo } from "@/data/agents";
import { modeById } from "@/data/connections";
import { useDisclosure } from "@/hooks/useDisclosure";
import type { SignInState } from "@/hooks/useBrowserSignIn";
import { texts } from "@/i18n";
import { useDispatch, useStoreSelector } from "@/state/context";
import { store } from "@/state/storeRef";
import { Chevron } from "../Chevron";
import { ActiveNote } from "../connect/SetupParts";
import { SignInWaiting } from "../connect/SignInWaiting";
import { ProviderSetup, type ProviderMode } from "../connect/ProviderSetup";
import { useActivateMode } from "../connect/useActivateMode";
import setup from "../connect/setup.module.css";
import { CopyButton } from "../CopyButton";
import { TechDetails } from "../TechDetails";
import { AgentLogo } from "./AgentLogo";
import styles from "./AgentSetup.module.css";

const t = texts({
  en: {
    question: "Which AI do you already use?",
    noneYet: "I don't have one",
    moreOptions: "More options",
    scanFailed: "I couldn't check what's already on the computer",
    via: (program: string) => `via ${program}`,
    inUse: "In use",
    freeTitle: "You can start for free",
    freeText: "Sign in with your Google account. The free plan has a weekly usage limit, and Google may use your conversations to improve its products.",
    connectionReady: "Connection ready",
    prepareConnection: "Set up the connection",
    checking: "Checking…",
    accountConnected: "Account connected",
    signIn: "Sign in",
    use: "Use",
    model: "Model",
    chooseModel: "Choose a model",
    continue: "Continue",
    activate: (name: string) => `Use ${name}`,
    trust: "Each action connects only the tools it needs, and changes to your computer wait for your OK.",
    openCodeAccount: "OpenCode uses the account you set up in it: its paid plan or a provider's key. Its free models only work inside OpenCode itself.",
    setUpAccount: "To set up the account:",
    switchToApi: "Switch to an API account",
    finishSignIn: "Finish signing in in your browser…",
    cancel: "Cancel",
    signInFailed: "Sign-in didn't finish",
    alreadySignedIn: "I've signed in",
    expiredTitle: "Your sign-in expired",
    expiredDetail: "The AI refused the saved sign-in. Sign in again to keep using it.",
    signInNote: "Sign-in opens in your browser. OpenDoo doesn't see your password.",
    setupFailed: "Setup didn't finish",
    tryAgain: "Try again",
    prepare: "Set up",
    downloads: (program: string, by: string, account: boolean) => `Downloads ${program}, the official program ${by}${account ? ", to use your account" : ""}.`,
    installYourself: "Install it yourself",
    copyCommand: "Copy command",
    installPage: "Install page",
    alreadyInstalled: "I've installed it",
    preparing: (name: string) => `Setting up the connection to ${name}…`,
    installedByDoable: "installed by OpenDoo",
    installedByYou: "installed by you",
    failed: "That didn't work",
    latest: "It's already the latest version.",
    update: "Update",
    removeProgram: (program: string) => `Remove ${program}`,
    keep: "Keep",
    remove: "Remove",
    apiPlan: "API account, billed by usage",
  },
  "pt-BR": {
    question: "Qual IA você já usa?",
    noneYet: "Não tenho nenhuma",
    moreOptions: "Mais opções",
    scanFailed: "Não consegui conferir o que já está no computador",
    via: (program: string) => `via ${program}`,
    inUse: "Em uso",
    freeTitle: "Dá para começar de graça",
    freeText: "Entre com a sua conta Google. O plano grátis tem um limite de uso por semana, e o Google pode usar as conversas para melhorar os produtos dele.",
    connectionReady: "Conexão preparada",
    prepareConnection: "Preparar a conexão",
    checking: "Conferindo…",
    accountConnected: "Conta conectada",
    signIn: "Entrar",
    use: "Usar",
    model: "Modelo",
    chooseModel: "Escolha um modelo",
    continue: "Continuar",
    activate: (name: string) => `Usar o ${name}`,
    trust: "Cada ação conecta só as ferramentas de que precisa, e mudanças no seu computador esperam a sua confirmação.",
    openCodeAccount: "O OpenCode usa a conta que você configurar nele: o plano pago dele ou a chave de um provedor. Os modelos grátis dele só valem dentro do próprio OpenCode.",
    setUpAccount: "Para configurar a conta:",
    switchToApi: "Trocar para uma conta da API",
    finishSignIn: "Termine o login no navegador…",
    cancel: "Cancelar",
    signInFailed: "O login não terminou",
    alreadySignedIn: "Já entrei",
    expiredTitle: "O login venceu",
    expiredDetail: "A IA recusou o login guardado. Entre de novo para continuar usando.",
    signInNote: "O login abre no navegador. O OpenDoo não vê a sua senha.",
    setupFailed: "A preparação não terminou",
    tryAgain: "Tentar de novo",
    prepare: "Preparar",
    downloads: (program: string, by: string, account: boolean) => `Baixa o ${program}, o programa oficial ${by}${account ? " para usar a sua conta" : ""}.`,
    installYourself: "Instalar por conta própria",
    copyCommand: "Copiar comando",
    installPage: "Página de instalação",
    alreadyInstalled: "Já instalei",
    preparing: (name: string) => `Preparando a conexão com o ${name}…`,
    installedByDoable: "instalado pelo OpenDoo",
    installedByYou: "instalado por você",
    failed: "Não deu certo",
    latest: "Já é a versão mais nova.",
    update: "Atualizar",
    removeProgram: (program: string) => `Remover o ${program}`,
    keep: "Manter",
    remove: "Remover",
    apiPlan: "Conta da API, cobrada por uso",
  },
  es: {
    question: "¿Qué IA ya usas?",
    noneYet: "No tengo ninguna",
    moreOptions: "Más opciones",
    scanFailed: "No pude revisar lo que ya está en la computadora",
    via: (program: string) => `vía ${program}`,
    inUse: "En uso",
    freeTitle: "Puedes empezar gratis",
    freeText: "Entra con tu cuenta de Google. El plan gratis tiene un límite de uso por semana, y Google puede usar las conversaciones para mejorar sus productos.",
    connectionReady: "Conexión preparada",
    prepareConnection: "Preparar la conexión",
    checking: "Revisando…",
    accountConnected: "Cuenta conectada",
    signIn: "Iniciar sesión",
    use: "Usar",
    model: "Modelo",
    chooseModel: "Elige un modelo",
    continue: "Continuar",
    activate: (name: string) => `Usar ${name}`,
    trust: "Cada acción conecta solo las herramientas que necesita, y los cambios en tu computadora esperan tu confirmación.",
    openCodeAccount: "OpenCode usa la cuenta que configures en él: su plan de pago o la clave de un proveedor. Sus modelos gratis solo sirven dentro del propio OpenCode.",
    setUpAccount: "Para configurar la cuenta:",
    switchToApi: "Cambiar a una cuenta de la API",
    finishSignIn: "Termina de iniciar sesión en el navegador…",
    cancel: "Cancelar",
    signInFailed: "El inicio de sesión no terminó",
    alreadySignedIn: "Ya inicié sesión",
    expiredTitle: "El inicio de sesión venció",
    expiredDetail: "La IA rechazó el inicio de sesión guardado. Vuelve a iniciar sesión para seguir usándola.",
    signInNote: "El inicio de sesión se abre en el navegador. OpenDoo no ve tu contraseña.",
    setupFailed: "La preparación no terminó",
    tryAgain: "Intentar de nuevo",
    prepare: "Preparar",
    downloads: (program: string, by: string, account: boolean) => `Descarga ${program}, el programa oficial ${by}${account ? " para usar tu cuenta" : ""}.`,
    installYourself: "Instalarlo por tu cuenta",
    copyCommand: "Copiar comando",
    installPage: "Página de instalación",
    alreadyInstalled: "Ya lo instalé",
    preparing: (name: string) => `Preparando la conexión con ${name}…`,
    installedByDoable: "instalado por OpenDoo",
    installedByYou: "instalado por ti",
    failed: "No funcionó",
    latest: "Ya es la versión más reciente.",
    update: "Actualizar",
    removeProgram: (program: string) => `Quitar ${program}`,
    keep: "Conservar",
    remove: "Quitar",
    apiPlan: "Cuenta de la API, con cobro por uso",
  },
});

/** O que está marcado: uma IA de conta, ou outro jeito de rodar (IA local, OpenRouter, chave de API). */
type SetupChoice = { kind: "agent"; id: AgentId } | { kind: "mode"; mode: ProviderMode };

const modeIcons: Record<ProviderMode, ReactNode> = {
  local: <Cpu size={18} strokeWidth={1.75} aria-hidden="true" />,
  openrouter: <Cloud size={18} strokeWidth={1.75} aria-hidden="true" />,
  byok: <KeyRound size={18} strokeWidth={1.75} aria-hidden="true" />,
};

const featured = agents.filter(a => a.featured);
const more = agents.filter(a => !a.featured);

const steps: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/**
 * Como num grupo de rádios nativo: Tab entra e sai do grupo de uma vez (só o cartão marcado é parada), e as setas,
 * Home e End movem o foco e já escolhem.
 */
function radioKeys(event: KeyboardEvent<HTMLDivElement>) {
  const radios = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]'));
  const at = radios.indexOf(document.activeElement as HTMLElement);
  if (at < 0) return;
  const step = steps[event.key];
  const next = event.key === "Home" ? 0 : event.key === "End" ? radios.length - 1 : step ? (at + step + radios.length) % radios.length : -1;
  if (next < 0) return;
  event.preventDefault();
  radios[next]!.focus();
  radios[next]!.click();
}

/**
 * Escolher e conectar a IA que vai rodar as ações. A pergunta é pela conta que a pessoa já tem (ChatGPT, Gemini,
 * Claude); o programa que roda por trás aparece pequeno, como "via Codex". Embaixo, os passos da escolhida.
 * `extraModes` põe outros jeitos de rodar em "Mais opções" (a tela de configuração usa; as opções têm o próprio
 * seletor).
 */
export function AgentSetup({ onDone, extraModes = [] }: { onDone?: () => void; extraModes?: ProviderMode[] }) {
  // Só a escolha inicial: a tela não precisa renderizar de novo a cada mudança da conexão.
  const [choice, setChoice] = useState<SetupChoice>(() => ({ kind: "agent", id: store().get().connection.external.agent }));
  const selected: string = choice.kind === "agent" ? choice.id : choice.mode;
  // "Não tenho nenhuma": o Gemini, com a explicação do plano grátis no painel.
  const [free, setFree] = useState(false);
  const moreList = useDisclosure(more.some(a => a.id === selected));
  const { found, error } = useAgentScan();
  const agent = choice.kind === "agent" ? agentById.get(choice.id) : undefined;

  const pick = (next: SetupChoice) => {
    setChoice(next);
    setFree(false);
    // Quem chega a um de "Mais opções" por um link (o "sem conta nenhuma") vê o cartão marcado.
    if (next.kind === "mode" || !featured.some(a => a.id === next.id)) moreList.setOpen(true);
  };
  // A parada do Tab de cada grupo: o cartão marcado, ou o primeiro se a escolha está no outro grupo.
  const moreIds: string[] = [...more.map(a => a.id), ...extraModes];
  const tabStop = (ids: string[], id: string) => (ids.includes(selected) ? selected === id : ids[0] === id);
  const card = (a: AgentInfo, index: number, big = false) => (
    <AgentCard
      key={a.id}
      agent={a}
      index={index}
      big={big}
      tabStop={tabStop(big ? featured.map(f => f.id) : moreIds, a.id)}
      selected={selected === a.id}
      installed={found?.get(a.id)?.path != null}
      onSelect={id => pick({ kind: "agent", id })}
    />
  );

  const s = t();
  return (
    <div className={styles.setup}>
      <h2 className={styles.question}>{s.question}</h2>
      <div className={styles.featured} role="radiogroup" aria-label={s.question} onKeyDown={radioKeys}>
        {featured.map((a, i) => card(a, i, true))}
      </div>

      <div className={styles.alt}>
        <Button
          variant="secondary"
          size="sm"
          aria-pressed={free}
          onClick={() => {
            setChoice({ kind: "agent", id: "antigravity" });
            setFree(true);
          }}
        >
          {s.noneYet}
        </Button>
        <button type="button" className={styles.moreToggle} {...moreList.buttonProps}>
          {s.moreOptions}
          <Chevron open={moreList.open} />
        </button>
      </div>

      {moreList.open && (
        <div {...moreList.panelProps} className={styles.more} role="radiogroup" aria-label={s.moreOptions} onKeyDown={radioKeys}>
          {more.map((a, i) => card(a, i))}
          {extraModes.map((mode, i) => {
            const info = modeById.get(mode)!;
            return (
              <OptionCard key={mode} index={more.length + i} tabStop={tabStop(moreIds, mode)} selected={selected === mode} name={info.name} detail={info.summary} logo={<span className={styles.otherIcon}>{modeIcons[mode]}</span>} onSelect={() => pick({ kind: "mode", mode })} />
            );
          })}
        </div>
      )}

      {error && (
        <Alert tone="danger" title={s.scanFailed}>
          {error}
        </Alert>
      )}
      {agent ? <AgentConnect key={agent.id} agent={agent} free={free} onDone={onDone} /> : choice.kind === "mode" && <ProviderSetup key={choice.mode} mode={choice.mode} onDone={onDone} />}
    </div>
  );
}

function OptionCard({
  index,
  big = false,
  tabStop,
  selected,
  name,
  detail,
  via,
  logo,
  tint,
  badge,
  onSelect,
}: {
  index: number;
  big?: boolean;
  tabStop: boolean;
  selected: boolean;
  name: string;
  detail: string;
  via?: string;
  logo: ReactNode;
  tint?: string;
  badge?: string;
  onSelect: () => void;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.button
      type="button"
      role="radio"
      aria-checked={selected}
      tabIndex={tabStop ? 0 : -1}
      className={styles.card}
      data-big={big}
      data-selected={selected}
      style={tint ? ({ "--tint": tint } as CSSProperties) : undefined}
      initial={reduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: index * 0.05, ease: [0.16, 1, 0.3, 1] }}
      onClick={onSelect}
    >
      {logo}
      <span className={styles.cardText}>
        <span className={styles.cardName}>{name}</span>
        <span className={styles.cardDetail}>{detail}</span>
        {via && <span className={styles.via}>{t().via(via)}</span>}
      </span>
      {badge && (
        <span className={styles.pill}>
          <span className={styles.dot} aria-hidden="true" />
          {badge}
        </span>
      )}
    </motion.button>
  );
}

function AgentCard({
  agent,
  index,
  big,
  tabStop,
  selected,
  installed,
  onSelect,
}: {
  agent: AgentInfo;
  index: number;
  big: boolean;
  tabStop: boolean;
  selected: boolean;
  installed: boolean;
  onSelect: (id: AgentId) => void;
}) {
  const inUse = useStoreSelector(s => s.connection.mode === "external" && s.connection.external.agent === agent.id && s.connection.external.connected);
  return (
    <OptionCard
      index={index}
      big={big}
      tabStop={tabStop}
      selected={selected}
      name={agent.name}
      detail={agent.plan}
      via={agent.program === agent.name ? undefined : agent.program}
      tint={agent.tint}
      badge={inUse ? t().inUse : undefined}
      logo={<AgentLogo agent={agent} live={inUse || (selected && installed)} />}
      onSelect={() => onSelect(agent.id)}
    />
  );
}

type StepState = "done" | "current" | "todo";

function Step({ n, state, title, children }: { n: number; state: StepState; title: string; children?: ReactNode }) {
  return (
    <li className={styles.step} data-state={state}>
      <span className={styles.stepMark} aria-hidden="true">
        {state === "done" ? <Check size={14} strokeWidth={2.5} /> : n}
      </span>
      <div className={styles.stepBody}>
        <h4 className={styles.stepTitle}>{title}</h4>
        {children}
      </div>
    </li>
  );
}

function AgentConnect({ agent, free, onDone }: { agent: AgentInfo; free: boolean; onDone?: () => void }) {
  const connection = useStoreSelector(s => s.connection);
  const dispatch = useDispatch();
  const { status, checking, refresh, signIn, startSignIn, cancelSignIn, install, startInstall, cancelInstall, uninstall } = useAgentStatus(agent.id);
  const ext = connection.external;
  const installed = status?.installed ?? false;
  // O login venceu numa execução: o programa ainda diz que está conectado, mas só entrar de novo resolve.
  const expired = ext.expired === agent.id;
  const signedIn = agent.signIn === null ? installed : status?.signedIn === true && !expired;
  const ready = installed && signedIn;
  const active = connection.mode === "external" && ext.agent === agent.id && ext.connected;
  const installing = install.phase === "running";
  const chosenModel = ext.models?.[agent.id];

  // A IA ativa saiu da conta (ou o programa foi removido) desde a última conferência: as conversas ficam barradas até
  // a pessoa entrar de novo. E quem entrou de novo volta a valer.
  useEffect(() => {
    if (!status || checking || ext.agent !== agent.id) return;
    if (status.signedIn === null && agent.signIn !== null) return;
    const account = status.account ?? null;
    const plan = status.plan ?? null;
    if (ext.connected !== ready || ext.account !== account || ext.plan !== plan) {
      dispatch({ type: "updateConnection", connection: { external: { ...ext, connected: ready, account, plan } } });
    }
  }, [status, checking, ready, agent.id, agent.signIn, ext, dispatch]);

  // Primeira vez com a lista de modelos: fica o sugerido. Um escolhido que a conta não oferece mais também troca.
  useEffect(() => {
    if (!status?.models.length) return;
    if (chosenModel && status.models.some(m => m.id === chosenModel)) return;
    const model = suggestedModel(agent, status.models, status.defaultModel);
    if (model) dispatch({ type: "setAgentModel", agent: agent.id, model });
  }, [status, chosenModel, agent, dispatch]);

  const clearExpired = () => {
    const current = store().get().connection.external;
    if (current.expired === agent.id) dispatch({ type: "updateConnection", connection: { external: { ...current, expired: undefined } } });
  };
  const signInAgain = async (api?: boolean) => {
    if (await startSignIn(api)) clearExpired();
  };
  // "Já entrei": quem entrou pelo próprio programa também volta a valer. Se não entrou, a próxima execução avisa de novo.
  const refreshAfterSignIn = () => {
    clearExpired();
    void refresh();
  };

  const { activate } = useActivateMode("external", onDone);
  const use = () => activate({ external: { ...ext, agent: agent.id, connected: true, account: status?.account ?? null, plan: status?.plan ?? null } });

  const step1: StepState = installed ? "done" : "current";
  const step2: StepState = !installed ? "todo" : signedIn ? "done" : "current";
  const step3: StepState = ready ? (active ? "done" : "current") : "todo";

  const s = t();
  return (
    <section className={styles.panel} style={{ "--tint": agent.tint } as CSSProperties} aria-label={agent.name}>
      <header className={styles.panelHead}>
        <AgentLogo agent={agent} size={56} live={ready} busy={checking || signIn.phase === "waiting" || installing} />
        <div className={styles.panelText}>
          <h3 className={styles.panelTitle}>{agent.name}</h3>
          <p className={styles.panelPlan}>{agent.program === agent.name ? agent.plan : `${agent.plan} · ${s.via(agent.program)}`}</p>
        </div>
      </header>

      {free && (
        <Alert tone="info" title={s.freeTitle}>
          {s.freeText}
        </Alert>
      )}

      {agent.notice && status?.plan !== "api" && (
        <Alert tone="warning" title={agent.notice.title}>
          {agent.notice.text}
        </Alert>
      )}

      <ol className={styles.steps}>
        <Step n={1} state={step1} title={installed ? s.connectionReady : s.prepareConnection}>
          {installing ? (
            <InstallProgress agent={agent} install={install} onCancel={cancelInstall} />
          ) : !status && checking ? (
            <TextShimmer className={styles.muted}>{s.checking}</TextShimmer>
          ) : installed ? (
            <Installed agent={agent} version={status?.version ?? null} managed={status?.managed ?? false} install={install} onUpdate={() => void startInstall()} onRemove={() => void uninstall()} />
          ) : (
            <InstallChoice agent={agent} install={install} checking={checking} onInstall={() => void startInstall()} onRefresh={() => void refresh()} />
          )}
        </Step>

        <Step n={2} state={step2} title={signedIn ? s.accountConnected : s.signIn}>
          {installed && <SignIn agent={agent} status={status} signedIn={signedIn} checking={checking} signIn={signIn} onSignIn={api => void signInAgain(api)} onCancel={cancelSignIn} onRefresh={refreshAfterSignIn} expired={expired} />}
        </Step>

        <Step n={3} state={step3} title={s.use}>
          {ready && (
            <div className={styles.install}>
              {status && status.models.length > 0 && (
                <Select
                  className={styles.model}
                  label={s.model}
                  placeholder={s.chooseModel}
                  value={chosenModel ?? ""}
                  onValueChange={model => dispatch({ type: "setAgentModel", agent: agent.id, model })}
                  options={status.models.map(m => ({ value: m.id, label: m.name }))}
                />
              )}
              {active && onDone ? (
                <div className={setup.actions}>
                  <Button onClick={onDone}>{s.continue}</Button>
                </div>
              ) : active ? (
                <ActiveNote>{s.inUse}</ActiveNote>
              ) : (
                <div className={setup.actions}>
                  <Button onClick={use}>{s.activate(agent.name)}</Button>
                </div>
              )}
            </div>
          )}
        </Step>
      </ol>

      <p className={styles.trust}>
        <ShieldCheck size={16} strokeWidth={1.75} aria-hidden="true" />
        {s.trust}
      </p>
    </section>
  );
}

function SignIn({
  agent,
  status,
  signedIn,
  checking,
  signIn,
  onSignIn,
  onCancel,
  onRefresh,
  expired = false,
}: {
  agent: AgentInfo;
  status: AgentStatus | null;
  signedIn: boolean;
  expired?: boolean;
  checking: boolean;
  signIn: SignInState;
  onSignIn: (api?: boolean) => void;
  onCancel: () => void;
  onRefresh: () => void;
}) {
  const s = t();
  if (agent.signIn === null) {
    return (
      <>
        <p className={styles.muted}>{s.openCodeAccount}</p>
        <TechDetails>
          <p>
            {s.setUpAccount} <code>opencode auth login</code>
          </p>
        </TechDetails>
      </>
    );
  }
  if (signedIn) {
    const line = [status?.account, status?.plan && planLabel(status.plan)].filter(Boolean).join(" · ");
    const canSwitch = agent.signIn.api && status?.plan !== "api";
    if (!line && !canSwitch) return null;
    return (
      <div className={styles.install}>
        {line && <p className={styles.muted}>{line}</p>}
        {canSwitch && (
          <div className={setup.actions}>
            <Button variant="ghost" size="sm" onClick={() => onSignIn(true)}>
              {s.switchToApi}
            </Button>
          </div>
        )}
      </div>
    );
  }
  if (signIn.phase === "waiting") {
    return <SignInWaiting size="sm" className={styles.install} textClassName={styles.muted} text={s.finishSignIn} url={signIn.url} onCancel={onCancel} />;
  }
  return (
    <div className={styles.install}>
      {expired && signIn.phase !== "failed" && (
        <Alert tone="warning" title={s.expiredTitle}>
          {s.expiredDetail}
        </Alert>
      )}
      {status?.signedIn === null && status.detail && <p className={styles.muted}>{status.detail}</p>}
      {signIn.phase === "failed" && (
        <Alert tone="danger" title={s.signInFailed}>
          {signIn.error}
        </Alert>
      )}
      <div className={setup.actions}>
        <Button onClick={() => onSignIn()}>
          <LogIn size={16} strokeWidth={1.75} aria-hidden="true" />
          {agent.signIn.label}
        </Button>
        {agent.signIn.api && (
          <Button variant="secondary" onClick={() => onSignIn(true)}>
            {agent.signIn.api}
          </Button>
        )}
        <Button variant="ghost" size="sm" loading={checking} onClick={onRefresh}>
          <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" />
          {s.alreadySignedIn}
        </Button>
      </div>
      <p className={styles.fine}>{s.signInNote}</p>
    </div>
  );
}

/** Ainda não preparado: o OpenDoo baixa o programa oficial. Instalar por conta própria fica nos detalhes técnicos. */
function InstallChoice({ agent, install, checking, onInstall, onRefresh }: { agent: AgentInfo; install: InstallState; checking: boolean; onInstall: () => void; onRefresh: () => void }) {
  const failed = install.phase === "failed";
  const s = t();
  return (
    <div className={styles.install}>
      {failed && (
        <Alert tone="danger" title={s.setupFailed}>
          {install.error}
        </Alert>
      )}
      <div className={setup.actions}>
        <Button onClick={onInstall}>
          <Download size={16} strokeWidth={1.75} aria-hidden="true" />
          {failed ? s.tryAgain : s.prepare}
        </Button>
      </div>
      <p className={styles.fine}>{s.downloads(agent.program, agent.by, Boolean(agent.signIn))}</p>
      <TechDetails label={s.installYourself}>
        {agent.install.command && (
          <div className={styles.command}>
            <code>{agent.install.command}</code>
            <CopyButton value={agent.install.command} label={s.copyCommand} iconOnly variant="ghost" />
          </div>
        )}
        <div className={setup.actions}>
          <Button variant="secondary" size="sm" onClick={() => openLink(agent.install.page)}>
            <SquareArrowOutUpRight size={14} strokeWidth={1.75} aria-hidden="true" />
            {s.installPage}
          </Button>
          <Button variant="ghost" size="sm" loading={checking} onClick={onRefresh}>
            <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" />
            {s.alreadyInstalled}
          </Button>
        </div>
      </TechDetails>
    </div>
  );
}

/** Quanto falta, sem megabytes nem fases: para a pessoa, é uma conexão sendo preparada. */
function installProgress(event: InstallEvent | null): number {
  switch (event?.phase) {
    case undefined:
    case "resolving":
      return 0;
    case "downloading":
      return event.total ? (event.received / event.total) * 90 : 45;
    case "verifying":
    case "extracting":
      return 95;
    case "checking":
      return 99;
  }
}

function InstallProgress({ agent, install, onCancel }: { agent: AgentInfo; install: InstallState; onCancel: () => void }) {
  const value = installProgress(install.phase === "running" ? install.event : null);
  return (
    <div className={styles.install}>
      <Progress className={styles.progress} value={value} label={t().preparing(agent.name)} />
      <div className={setup.actions}>
        <Button variant="ghost" size="sm" onClick={onCancel}>
          {t().cancel}
        </Button>
      </div>
    </div>
  );
}

/** Já preparado. Versão, atualizar e remover a cópia do OpenDoo ficam nos detalhes técnicos; a cópia da pessoa, o OpenDoo não mexe. */
function Installed({ agent, version, managed, install, onUpdate, onRemove }: { agent: AgentInfo; version: string | null; managed: boolean; install: InstallState; onUpdate: () => void; onRemove: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const s = t();
  const line = [`${agent.program}${version ? ` ${version}` : ""}`, managed ? s.installedByDoable : s.installedByYou].join(" · ");
  return (
    <div className={styles.install}>
      {install.phase === "failed" && (
        <Alert tone="danger" title={s.failed}>
          {install.error}
        </Alert>
      )}
      <TechDetails>
        <p>{line}</p>
        {install.phase === "done" && !install.updated && <p className={styles.fine}>{s.latest}</p>}
        {managed && (
          <div className={setup.actions}>
            <Button variant="ghost" size="sm" onClick={onUpdate}>
              <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" />
              {s.update}
            </Button>
            {confirming ? (
              <>
                <Button variant="danger" size="sm" onClick={onRemove}>
                  {s.removeProgram(agent.program)}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
                  {s.keep}
                </Button>
              </>
            ) : (
              <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>
                <Bin size={14} strokeWidth={1.75} aria-hidden="true" />
                {s.remove}
              </Button>
            )}
          </div>
        )}
      </TechDetails>
    </div>
  );
}

function planLabel(plan: string): string {
  const names: Record<string, string> = { pro: "Claude Pro", max: "Claude Max", team: "Claude Team", enterprise: "Claude Enterprise", api: t().apiPlan };
  return names[plan] ?? plan;
}
