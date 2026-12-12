import { useEffect, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Check, Cloud, Cpu, Download, SquareArrowOutUpRight, KeyRound, LogIn, RefreshCw, ShieldCheck, Bin } from "@keyline-icons/react";
import { Alert } from "@/components/arc/alert/alert";
import { Button } from "@/components/arc/button/button";
import { Select } from "@/components/arc/select/select";
import { TextShimmer } from "@/components/arc/text-shimmer/text-shimmer";
import { openLink, type AgentStatus } from "@/agent/bridge";
import { useAgentScan, useAgentStatus, type RemovalState } from "@/agent/useAgents";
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
import { InstallDialog } from "./InstallDialog";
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
    signInFailed: "Sign-in didn't finish",
    alreadySignedIn: "I've signed in",
    expiredTitle: "Your sign-in expired",
    expiredDetail: "The AI refused the saved sign-in. Sign in again to keep using it.",
    signInNote: "Sign-in opens in your browser. OpenDoo doesn't see your password.",
    prepare: "Set up",
    downloads: (program: string, by: string, account: boolean) => `Downloads ${program}, the official program ${by}${account ? ", to use your account" : ""}.`,
    installYourself: "Install it yourself",
    copyCommand: "Copy command",
    installPage: "Install page",
    alreadyInstalled: "I've installed it",
    installFrom: (from: string) => `Install ${from}`,
    noChecksum: (name: string) => `${name} doesn't publish a code to check the download, so OpenDoo doesn't download it for you. Install it from the website and come back: OpenDoo finds the program on its own.`,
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
    signInFailed: "O login não terminou",
    alreadySignedIn: "Já entrei",
    expiredTitle: "O login venceu",
    expiredDetail: "A IA recusou o login guardado. Entre de novo para continuar usando.",
    signInNote: "O login abre no navegador. O OpenDoo não vê a sua senha.",
    prepare: "Preparar",
    downloads: (program: string, by: string, account: boolean) => `Baixa o ${program}, o programa oficial ${by}${account ? " para usar a sua conta" : ""}.`,
    installYourself: "Instalar por conta própria",
    copyCommand: "Copiar comando",
    installPage: "Página de instalação",
    alreadyInstalled: "Já instalei",
    installFrom: (from: string) => `Instalar ${from}`,
    noChecksum: (name: string) => `${name} não publica um código para conferir o download, então o OpenDoo não baixa por você. Instale pelo site e volte aqui: o OpenDoo encontra o programa sozinho.`,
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
    signInFailed: "El inicio de sesión no terminó",
    alreadySignedIn: "Ya inicié sesión",
    expiredTitle: "El inicio de sesión venció",
    expiredDetail: "La IA rechazó el inicio de sesión guardado. Vuelve a iniciar sesión para seguir usándola.",
    signInNote: "El inicio de sesión se abre en el navegador. OpenDoo no ve tu contraseña.",
    prepare: "Preparar",
    downloads: (program: string, by: string, account: boolean) => `Descarga ${program}, el programa oficial ${by}${account ? " para usar tu cuenta" : ""}.`,
    installYourself: "Instalarlo por tu cuenta",
    copyCommand: "Copiar comando",
    installPage: "Página de instalación",
    alreadyInstalled: "Ya lo instalé",
    installFrom: (from: string) => `Instalar ${from}`,
    noChecksum: (name: string) => `${name} no publica un código para comprobar la descarga, así que OpenDoo no la descarga por ti. Instálalo desde el sitio y vuelve aquí: OpenDoo encuentra el programa solo.`,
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
  fr: {
    question: "Quelle IA utilisez-vous déjà ?",
    noneYet: "Je n'en ai pas",
    moreOptions: "Plus d'options",
    scanFailed: "Je n'ai pas pu vérifier ce qui est déjà sur l'ordinateur",
    via: (program: string) => `via ${program}`,
    inUse: "Utilisée",
    freeTitle: "Vous pouvez commencer gratuitement",
    freeText: "Connectez-vous avec votre compte Google. L'offre gratuite a une limite d'utilisation par semaine, et Google peut utiliser vos conversations pour améliorer ses produits.",
    connectionReady: "Connexion prête",
    prepareConnection: "Préparer la connexion",
    checking: "Vérification…",
    accountConnected: "Compte connecté",
    signIn: "Se connecter",
    use: "Utiliser",
    model: "Modèle",
    chooseModel: "Choisissez un modèle",
    continue: "Continuer",
    activate: (name: string) => `Utiliser ${name}`,
    trust: "Chaque action ne branche que les outils dont elle a besoin, et les changements sur votre ordinateur attendent votre accord.",
    openCodeAccount: "OpenCode utilise le compte que vous y configurez : son offre payante ou la clé d'un fournisseur. Ses modèles gratuits ne marchent que dans OpenCode lui-même.",
    setUpAccount: "Pour configurer le compte :",
    switchToApi: "Passer à un compte API",
    finishSignIn: "Terminez la connexion dans le navigateur…",
    signInFailed: "La connexion n'a pas abouti",
    alreadySignedIn: "Je suis connecté",
    expiredTitle: "Votre connexion a expiré",
    expiredDetail: "L'IA a refusé la connexion enregistrée. Reconnectez-vous pour continuer.",
    signInNote: "La connexion s'ouvre dans le navigateur. OpenDoo ne voit pas votre mot de passe.",
    prepare: "Préparer",
    downloads: (program: string, by: string, account: boolean) => `Télécharge ${program}, le programme officiel ${by}${account ? ", pour utiliser votre compte" : ""}.`,
    installYourself: "L'installer vous-même",
    copyCommand: "Copier la commande",
    installPage: "Page d'installation",
    alreadyInstalled: "Je l'ai installé",
    installFrom: (from: string) => `Installer ${from}`,
    noChecksum: (name: string) => `${name} ne publie pas de code pour vérifier le téléchargement, donc OpenDoo ne le télécharge pas pour vous. Installez-le depuis le site et revenez ici : OpenDoo trouve le programme tout seul.`,
    installedByDoable: "installé par OpenDoo",
    installedByYou: "installé par vous",
    failed: "Ça n'a pas marché",
    latest: "C'est déjà la dernière version.",
    update: "Mettre à jour",
    removeProgram: (program: string) => `Supprimer ${program}`,
    keep: "Garder",
    remove: "Supprimer",
    apiPlan: "Compte API, facturé à l'usage",
  },
  "zh-CN": {
    question: "你已经在用哪个 AI？",
    noneYet: "我还没有",
    moreOptions: "更多选项",
    scanFailed: "我没能检查电脑上已经装了什么",
    via: (program: string) => `通过 ${program}`,
    inUse: "使用中",
    freeTitle: "可以免费开始",
    freeText: "用你的 Google 账号登录。免费方案每周有使用上限，Google 可能会用你的对话来改进它的产品。",
    connectionReady: "连接已就绪",
    prepareConnection: "准备连接",
    checking: "正在检查…",
    accountConnected: "账号已连接",
    signIn: "登录",
    use: "使用",
    model: "模型",
    chooseModel: "选择模型",
    continue: "继续",
    activate: (name: string) => `使用 ${name}`,
    trust: "每个操作只连接它需要的工具，对电脑的改动都要等你确认。",
    openCodeAccount: "OpenCode 使用你在它里面设置的账号：它的付费方案或某个服务商的密钥。它的免费模型只能在 OpenCode 本身里使用。",
    setUpAccount: "设置账号：",
    switchToApi: "改用 API 账号",
    finishSignIn: "请在浏览器里完成登录…",
    signInFailed: "登录没有完成",
    alreadySignedIn: "我已登录",
    expiredTitle: "登录已过期",
    expiredDetail: "AI 拒绝了保存的登录信息。请重新登录以继续使用。",
    signInNote: "登录会在浏览器中打开。OpenDoo 看不到你的密码。",
    prepare: "准备",
    downloads: (program: string, by: string, account: boolean) => `下载 ${program}，${by}的官方程序${account ? "，用来登录你的账号" : ""}。`,
    installYourself: "自己安装",
    copyCommand: "复制命令",
    installPage: "安装页面",
    alreadyInstalled: "我已安装",
    installFrom: (from: string) => `${from}安装`,
    noChecksum: (name: string) => `${name} 没有公布用于核对下载的校验码，所以 OpenDoo 不会替你下载。请从官网安装后回到这里：OpenDoo 会自动找到这个程序。`,
    installedByDoable: "由 OpenDoo 安装",
    installedByYou: "由你安装",
    failed: "没有成功",
    latest: "已经是最新版本。",
    update: "更新",
    removeProgram: (program: string) => `移除 ${program}`,
    keep: "保留",
    remove: "移除",
    apiPlan: "API 账号，按用量计费",
  },
  ja: {
    question: "すでに使っているAIはどれですか？",
    noneYet: "持っていません",
    moreOptions: "その他のオプション",
    scanFailed: "PCにすでにあるものを確認できませんでした",
    via: (program: string) => `${program}経由`,
    inUse: "使用中",
    freeTitle: "無料で始められます",
    freeText: "Googleアカウントでサインインします。無料プランには週ごとの利用上限があり、Googleが製品の改善に会話を使う場合があります。",
    connectionReady: "接続の準備完了",
    prepareConnection: "接続を準備",
    checking: "確認中…",
    accountConnected: "アカウント接続済み",
    signIn: "サインイン",
    use: "使う",
    model: "モデル",
    chooseModel: "モデルを選択",
    continue: "続ける",
    activate: (name: string) => `${name}を使う`,
    trust: "各アクションは必要なツールだけに接続し、PCへの変更はあなたの確認を待ちます。",
    openCodeAccount: "OpenCodeは、OpenCodeで設定したアカウント（有料プランまたはプロバイダーのキー）を使います。無料モデルはOpenCodeの中でしか使えません。",
    setUpAccount: "アカウントの設定方法：",
    switchToApi: "APIアカウントに切り替える",
    finishSignIn: "ブラウザーでサインインを完了してください…",
    signInFailed: "サインインが完了しませんでした",
    alreadySignedIn: "サインインしました",
    expiredTitle: "サインインの期限が切れました",
    expiredDetail: "保存されたサインインをAIが受け付けませんでした。続けて使うには、もう一度サインインしてください。",
    signInNote: "サインインはブラウザーで開きます。OpenDooにはパスワードは見えません。",
    prepare: "準備",
    downloads: (program: string, by: string, account: boolean) => `${by}の公式プログラム、${program}をダウンロードします${account ? "（アカウントを使うため）" : ""}。`,
    installYourself: "自分でインストール",
    copyCommand: "コマンドをコピー",
    installPage: "インストールページ",
    alreadyInstalled: "インストールしました",
    installFrom: (from: string) => `${from}インストール`,
    noChecksum: (name: string) => `${name} はダウンロードを確認するためのコードを公開していないため、OpenDoo は代わりにダウンロードしません。サイトからインストールしてここに戻ってください。OpenDoo が自動でプログラムを見つけます。`,
    installedByDoable: "OpenDooがインストール",
    installedByYou: "自分でインストール",
    failed: "うまくいきませんでした",
    latest: "すでに最新バージョンです。",
    update: "更新",
    removeProgram: (program: string) => `${program}を削除`,
    keep: "残す",
    remove: "削除",
    apiPlan: "APIアカウント（従量課金）",
  },
});

type SetupChoice = { kind: "agent"; id: AgentId } | { kind: "mode"; mode: ProviderMode };

const modeIcons: Record<ProviderMode, ReactNode> = {
  local: <Cpu size={18} strokeWidth={1.75} aria-hidden="true" />,
  openrouter: <Cloud size={18} strokeWidth={1.75} aria-hidden="true" />,
  byok: <KeyRound size={18} strokeWidth={1.75} aria-hidden="true" />,
};

const featured = agents.filter(a => a.featured);
const more = agents.filter(a => !a.featured);

const steps: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** Grupo de rádios: Tab entra e sai de uma vez; setas, Home e End movem o foco e escolhem. */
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

export function AgentSetup({ onDone, extraModes = [] }: { onDone?: () => void; extraModes?: ProviderMode[] }) {
  const [choice, setChoice] = useState<SetupChoice>(() => ({ kind: "agent", id: store().get().connection.external.agent }));
  const selected: string = choice.kind === "agent" ? choice.id : choice.mode;
  const [free, setFree] = useState(false);
  const moreList = useDisclosure(more.some(a => a.id === selected));
  const { found, error } = useAgentScan();
  const agent = choice.kind === "agent" ? agentById.get(choice.id) : undefined;

  const pick = (next: SetupChoice) => {
    setChoice(next);
    setFree(false);
    if (next.kind === "mode" || !featured.some(a => a.id === next.id)) moreList.setOpen(true);
  };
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
  const { status, checking, refresh, signIn, startSignIn, cancelSignIn, install, startInstall, cancelInstall, dismissInstallError, removal, uninstall } = useAgentStatus(agent.id);
  const ext = connection.external;
  const installed = status?.installed ?? false;
  // O login venceu: o programa ainda diz que está conectado, mas só entrar de novo resolve.
  const expired = ext.expired === agent.id;
  const signedIn = agent.signIn === null ? installed : status?.signedIn === true && !expired;
  const ready = installed && signedIn;
  const active = connection.mode === "external" && ext.agent === agent.id && ext.connected;
  const installing = install.phase === "running";
  const chosenModel = ext.models?.[agent.id];

  useEffect(() => {
    if (!status || checking || ext.agent !== agent.id) return;
    if (status.signedIn === null && agent.signIn !== null) return;
    const account = status.account ?? null;
    const plan = status.plan ?? null;
    if (ext.connected !== ready || ext.account !== account || ext.plan !== plan) {
      dispatch({ type: "updateConnection", connection: { external: { ...ext, connected: ready, account, plan } } });
    }
  }, [status, checking, ready, agent.id, agent.signIn, ext, dispatch]);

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
        <Alert tone="info" title={agent.notice.title}>
          {agent.notice.text}
        </Alert>
      )}

      <ol className={styles.steps}>
        <Step n={1} state={step1} title={installed ? s.connectionReady : s.prepareConnection}>
          {!status && checking ? (
            <TextShimmer className={styles.muted}>{s.checking}</TextShimmer>
          ) : installed ? (
            <Installed
              agent={agent}
              version={status?.version ?? null}
              managed={status?.managed ?? false}
              latest={install.phase === "done" && !install.updated}
              removal={removal}
              onUpdate={() => void startInstall(true)}
              onRemove={() => void uninstall()}
            />
          ) : (
            <InstallChoice agent={agent} checking={checking} onInstall={() => void startInstall()} onRefresh={() => void refresh()} />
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

      <InstallDialog agent={agent} install={install} onCancel={cancelInstall} onRetry={() => void startInstall(install.phase === "failed" && install.update)} onClose={dismissInstallError} />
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

function InstallChoice({ agent, checking, onInstall, onRefresh }: { agent: AgentInfo; checking: boolean; onInstall: () => void; onRefresh: () => void }) {
  const s = t();
  // Sem hash para conferir, o Rust não baixa (decisão 35): o caminho que funciona é o site do fabricante.
  const bySite = !agent.download.checked;
  return (
    <div className={styles.install}>
      <div className={setup.actions}>
        {bySite ? (
          <>
            <Button onClick={() => openLink(agent.install.page)}>
              <SquareArrowOutUpRight size={16} strokeWidth={1.75} aria-hidden="true" />
              {s.installFrom(agent.download.from)}
            </Button>
            <Button variant="ghost" size="sm" loading={checking} onClick={onRefresh}>
              <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" />
              {s.alreadyInstalled}
            </Button>
          </>
        ) : (
          <Button onClick={onInstall}>
            <Download size={16} strokeWidth={1.75} aria-hidden="true" />
            {s.prepare}
          </Button>
        )}
      </div>
      <p className={styles.fine}>{bySite ? s.noChecksum(agent.name) : s.downloads(agent.program, agent.by, Boolean(agent.signIn))}</p>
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

function Installed({
  agent,
  version,
  managed,
  latest,
  removal,
  onUpdate,
  onRemove,
}: {
  agent: AgentInfo;
  version: string | null;
  managed: boolean;
  latest: boolean;
  removal: RemovalState;
  onUpdate: () => void;
  onRemove: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const s = t();
  const line = [`${agent.program}${version ? ` ${version}` : ""}`, managed ? s.installedByDoable : s.installedByYou].join(" · ");
  return (
    <div className={styles.install}>
      {removal.error && (
        <Alert tone="danger" title={s.failed}>
          {removal.error}
        </Alert>
      )}
      <TechDetails>
        <p>{line}</p>
        {latest && <p className={styles.fine}>{s.latest}</p>}
        {managed && (
          <div className={setup.actions}>
            <Button variant="ghost" size="sm" disabled={removal.removing} onClick={onUpdate}>
              <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" />
              {s.update}
            </Button>
            {confirming ? (
              <>
                <Button variant="danger" size="sm" loading={removal.removing} onClick={onRemove}>
                  {s.removeProgram(agent.program)}
                </Button>
                <Button variant="ghost" size="sm" disabled={removal.removing} onClick={() => setConfirming(false)}>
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
