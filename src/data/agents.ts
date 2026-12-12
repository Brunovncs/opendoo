import antigravityLogo from "@/assets/agents/antigravity.svg";
import claudeLogo from "@/assets/agents/claude.svg";
import claudeCodeLogo from "@/assets/agents/claude-code.svg";
import codexLogo from "@/assets/agents/codex.svg";
import copilotLogo from "@/assets/agents/copilot.svg";
import cursorLogo from "@/assets/agents/cursor.svg";
import geminiLogo from "@/assets/agents/gemini.svg";
import openaiLogo from "@/assets/agents/openai.svg";
import opencodeLogo from "@/assets/agents/opencode.svg";
import { texts } from "@/i18n";

/** Roda o programa oficial com o login da própria pessoa; nunca pega o token da assinatura. */
export type AgentId = "antigravity" | "claude-code" | "codex" | "copilot" | "opencode" | "cursor";

export interface AgentInfo {
  id: AgentId;
  name: string;
  program: string;
  by: string;
  plan: string;
  logo: string;
  programLogo?: string;
  tint: string;
  /** `null`: a conta se configura no agente (OpenCode; os modelos grátis dele recusam outros apps). */
  signIn: { label: string; api?: string } | null;
  notice?: { title: string; text: string };
  modelHint?: string;
  install: { page: string; command?: string };
  /** `checked`: a fonte publica um hash para conferir. Sem ele o OpenDoo não baixa (decisão 35) e manda para o site. */
  download: { from: string; checked: boolean };
  approvals: "live" | "allowedTools" | "elevate";
  featured?: boolean;
}

const t = texts({
  en: {
    codexBy: "from OpenAI",
    codexPlan: "ChatGPT account",
    codexSignIn: "Sign in with ChatGPT",
    codexFrom: "from OpenAI's npm",
    antigravityBy: "from Google",
    antigravityPlan: "Google account, with a free plan",
    antigravitySignIn: "Sign in with Google",
    antigravityFrom: "from Google's GitHub",
    claudeBy: "from Anthropic",
    claudePlan: "Claude Pro, Max or API",
    claudeSignIn: "Sign in with Claude",
    claudeApi: "Use an API account",
    claudeNoticeTitle: "Subscription or API account",
    claudeNoticeText:
      "You can use your Claude subscription here. Anthropic may change the rules for that use outside its own app, as it already changed the billing in 2026. With an API account, you pay only for what you use and that question goes away.",
    claudeFrom: "from Anthropic's npm",
    copilotBy: "from GitHub",
    copilotPlan: "GitHub account",
    copilotSignIn: "Sign in with GitHub",
    copilotFrom: "from GitHub's npm",
    cursorBy: "from Cursor",
    cursorPlan: "Cursor account",
    cursorSignIn: "Sign in with Cursor",
    cursorFrom: "from Cursor's website",
    opencodeBy: "from the OpenCode project",
    opencodePlan: "OpenCode paid plan or your own key",
    opencodeFrom: "from OpenCode's npm",
    ai: "AI",
  },
  "pt-BR": {
    codexBy: "da OpenAI",
    codexPlan: "Conta do ChatGPT",
    codexSignIn: "Entrar com ChatGPT",
    codexFrom: "do npm da OpenAI",
    antigravityBy: "do Google",
    antigravityPlan: "Conta Google, com plano grátis",
    antigravitySignIn: "Entrar com Google",
    antigravityFrom: "do GitHub do Google",
    claudeBy: "da Anthropic",
    claudePlan: "Claude Pro, Max ou API",
    claudeSignIn: "Entrar com Claude",
    claudeApi: "Usar uma conta da API",
    claudeNoticeTitle: "Assinatura ou conta da API",
    claudeNoticeText:
      "Dá para usar a sua assinatura do Claude aqui. A Anthropic pode mudar as regras desse uso fora do app dela, como já mudou a cobrança em 2026. Com uma conta da API, você paga só o que usar e essa dúvida não existe.",
    claudeFrom: "do npm da Anthropic",
    copilotBy: "do GitHub",
    copilotPlan: "Conta GitHub",
    copilotSignIn: "Entrar com GitHub",
    copilotFrom: "do npm do GitHub",
    cursorBy: "da Cursor",
    cursorPlan: "Conta Cursor",
    cursorSignIn: "Entrar com Cursor",
    cursorFrom: "do site da Cursor",
    opencodeBy: "do projeto OpenCode",
    opencodePlan: "Plano pago do OpenCode ou chave própria",
    opencodeFrom: "do npm do OpenCode",
    ai: "IA",
  },
  es: {
    codexBy: "de OpenAI",
    codexPlan: "Cuenta de ChatGPT",
    codexSignIn: "Iniciar sesión con ChatGPT",
    codexFrom: "del npm de OpenAI",
    antigravityBy: "de Google",
    antigravityPlan: "Cuenta de Google, con plan gratis",
    antigravitySignIn: "Iniciar sesión con Google",
    antigravityFrom: "del GitHub de Google",
    claudeBy: "de Anthropic",
    claudePlan: "Claude Pro, Max o API",
    claudeSignIn: "Iniciar sesión con Claude",
    claudeApi: "Usar una cuenta de la API",
    claudeNoticeTitle: "Suscripción o cuenta de la API",
    claudeNoticeText:
      "Puedes usar tu suscripción de Claude aquí. Anthropic puede cambiar las reglas de ese uso fuera de su propia app, como ya cambió el cobro en 2026. Con una cuenta de la API, pagas solo lo que uses y esa duda desaparece.",
    claudeFrom: "del npm de Anthropic",
    copilotBy: "de GitHub",
    copilotPlan: "Cuenta de GitHub",
    copilotSignIn: "Iniciar sesión con GitHub",
    copilotFrom: "del npm de GitHub",
    cursorBy: "de Cursor",
    cursorPlan: "Cuenta de Cursor",
    cursorSignIn: "Iniciar sesión con Cursor",
    cursorFrom: "del sitio de Cursor",
    opencodeBy: "del proyecto OpenCode",
    opencodePlan: "Plan pago de OpenCode o clave propia",
    opencodeFrom: "del npm de OpenCode",
    ai: "IA",
  },
  fr: {
    codexBy: "d'OpenAI",
    codexPlan: "Compte ChatGPT",
    codexSignIn: "Se connecter avec ChatGPT",
    codexFrom: "depuis le npm d'OpenAI",
    antigravityBy: "de Google",
    antigravityPlan: "Compte Google, avec une offre gratuite",
    antigravitySignIn: "Se connecter avec Google",
    antigravityFrom: "depuis le GitHub de Google",
    claudeBy: "d'Anthropic",
    claudePlan: "Claude Pro, Max ou API",
    claudeSignIn: "Se connecter avec Claude",
    claudeApi: "Utiliser un compte API",
    claudeNoticeTitle: "Abonnement ou compte API",
    claudeNoticeText:
      "Vous pouvez utiliser votre abonnement Claude ici. Anthropic peut changer les règles de cet usage en dehors de sa propre application, comme elle a déjà changé la facturation en 2026. Avec un compte API, vous ne payez que ce que vous utilisez et la question ne se pose plus.",
    claudeFrom: "depuis le npm d'Anthropic",
    copilotBy: "de GitHub",
    copilotPlan: "Compte GitHub",
    copilotSignIn: "Se connecter avec GitHub",
    copilotFrom: "depuis le npm de GitHub",
    cursorBy: "de Cursor",
    cursorPlan: "Compte Cursor",
    cursorSignIn: "Se connecter avec Cursor",
    cursorFrom: "depuis le site de Cursor",
    opencodeBy: "du projet OpenCode",
    opencodePlan: "Offre payante OpenCode ou votre propre clé",
    opencodeFrom: "depuis le npm d'OpenCode",
    ai: "IA",
  },
  "zh-CN": {
    codexBy: "OpenAI 出品",
    codexPlan: "ChatGPT 账号",
    codexSignIn: "用 ChatGPT 登录",
    codexFrom: "来自 OpenAI 的 npm",
    antigravityBy: "Google 出品",
    antigravityPlan: "Google 账号，有免费方案",
    antigravitySignIn: "用 Google 登录",
    antigravityFrom: "来自 Google 的 GitHub",
    claudeBy: "Anthropic 出品",
    claudePlan: "Claude Pro、Max 或 API",
    claudeSignIn: "用 Claude 登录",
    claudeApi: "使用 API 账号",
    claudeNoticeTitle: "订阅还是 API 账号",
    claudeNoticeText:
      "这里可以用你的 Claude 订阅。Anthropic 可能会改变在它自己应用之外使用订阅的规则，2026 年它已经改过一次计费方式。用 API 账号的话，你只为实际用量付费，也就没有这个疑问。",
    claudeFrom: "来自 Anthropic 的 npm",
    copilotBy: "GitHub 出品",
    copilotPlan: "GitHub 账号",
    copilotSignIn: "用 GitHub 登录",
    copilotFrom: "来自 GitHub 的 npm",
    cursorBy: "Cursor 出品",
    cursorPlan: "Cursor 账号",
    cursorSignIn: "用 Cursor 登录",
    cursorFrom: "来自 Cursor 官网",
    opencodeBy: "OpenCode 项目出品",
    opencodePlan: "OpenCode 付费方案或你自己的密钥",
    opencodeFrom: "来自 OpenCode 的 npm",
    ai: "AI",
  },
  ja: {
    codexBy: "OpenAI",
    codexPlan: "ChatGPTアカウント",
    codexSignIn: "ChatGPTでサインイン",
    codexFrom: "OpenAIのnpmから",
    antigravityBy: "Google",
    antigravityPlan: "Googleアカウント（無料プランあり）",
    antigravitySignIn: "Googleでサインイン",
    antigravityFrom: "GoogleのGitHubから",
    claudeBy: "Anthropic",
    claudePlan: "Claude Pro、Max、API",
    claudeSignIn: "Claudeでサインイン",
    claudeApi: "APIアカウントを使う",
    claudeNoticeTitle: "サブスクリプションかAPIアカウントか",
    claudeNoticeText:
      "ここではClaudeのサブスクリプションを使えます。ただしAnthropicは、自社アプリ以外での利用ルールを変えることがあり、2026年には料金のしくみをすでに変えています。APIアカウントなら使った分だけの支払いで、この心配はありません。",
    claudeFrom: "Anthropicのnpmから",
    copilotBy: "GitHub",
    copilotPlan: "GitHubアカウント",
    copilotSignIn: "GitHubでサインイン",
    copilotFrom: "GitHubのnpmから",
    cursorBy: "Cursor",
    cursorPlan: "Cursorアカウント",
    cursorSignIn: "Cursorでサインイン",
    cursorFrom: "Cursorのサイトから",
    opencodeBy: "OpenCodeプロジェクト",
    opencodePlan: "OpenCodeの有料プランまたは自分のキー",
    opencodeFrom: "OpenCodeのnpmから",
    ai: "AI",
  },
});

/** Textos em getters: cada leitura sai no idioma de agora. */
export const agents: AgentInfo[] = [
  {
    id: "codex",
    name: "ChatGPT",
    program: "Codex",
    get by() {
      return t().codexBy;
    },
    get plan() {
      return t().codexPlan;
    },
    logo: openaiLogo,
    programLogo: codexLogo,
    tint: "#7a5af8",
    signIn: {
      get label() {
        return t().codexSignIn;
      },
    },
    modelHint: "luna",
    install: { page: "https://learn.chatgpt.com/docs/codex/cli", command: "npm install -g @openai/codex" },
    download: {
      get from() {
        return t().codexFrom;
      },
      checked: true,
    },
    approvals: "elevate",
    featured: true,
  },
  {
    id: "antigravity",
    name: "Gemini",
    program: "Antigravity",
    get by() {
      return t().antigravityBy;
    },
    get plan() {
      return t().antigravityPlan;
    },
    logo: geminiLogo,
    programLogo: antigravityLogo,
    tint: "#4285f4",
    signIn: {
      get label() {
        return t().antigravitySignIn;
      },
    },
    modelHint: "hydrogen",
    install: { page: "https://antigravity.google/download" },
    download: {
      get from() {
        return t().antigravityFrom;
      },
      checked: true,
    },
    approvals: "live",
    featured: true,
  },
  {
    id: "claude-code",
    name: "Claude",
    program: "Claude Code",
    get by() {
      return t().claudeBy;
    },
    get plan() {
      return t().claudePlan;
    },
    logo: claudeLogo,
    programLogo: claudeCodeLogo,
    tint: "#d97757",
    signIn: {
      get label() {
        return t().claudeSignIn;
      },
      get api() {
        return t().claudeApi;
      },
    },
    // Ver docs/decisions.md: o uso da assinatura por outros apps não está confirmado.
    notice: {
      get title() {
        return t().claudeNoticeTitle;
      },
      get text() {
        return t().claudeNoticeText;
      },
    },
    modelHint: "sonnet",
    install: { page: "https://code.claude.com/docs", command: "irm https://claude.ai/install.ps1 | iex" },
    download: {
      get from() {
        return t().claudeFrom;
      },
      checked: true,
    },
    approvals: "allowedTools",
    featured: true,
  },
  {
    // "GitHub Copilot": o Copilot que vem no Windows é outro produto, da Microsoft.
    id: "copilot",
    name: "GitHub Copilot",
    program: "Copilot CLI",
    get by() {
      return t().copilotBy;
    },
    get plan() {
      return t().copilotPlan;
    },
    logo: copilotLogo,
    tint: "#8b5cf6",
    signIn: {
      get label() {
        return t().copilotSignIn;
      },
    },
    install: { page: "https://docs.github.com/en/copilot/how-tos/set-up/install-copilot-cli", command: "npm install -g @github/copilot" },
    download: {
      get from() {
        return t().copilotFrom;
      },
      checked: true,
    },
    approvals: "live",
    featured: true,
  },
  {
    id: "cursor",
    name: "Cursor",
    program: "Cursor CLI",
    get by() {
      return t().cursorBy;
    },
    get plan() {
      return t().cursorPlan;
    },
    logo: cursorLogo,
    tint: "#0ea5e9",
    signIn: {
      get label() {
        return t().cursorSignIn;
      },
    },
    install: { page: "https://cursor.com/cli" },
    download: {
      get from() {
        return t().cursorFrom;
      },
      checked: false,
    },
    approvals: "live",
  },
  {
    id: "opencode",
    name: "OpenCode",
    program: "OpenCode",
    get by() {
      return t().opencodeBy;
    },
    get plan() {
      return t().opencodePlan;
    },
    logo: opencodeLogo,
    tint: "#64748b",
    signIn: null,
    install: { page: "https://opencode.ai/download", command: "npm install -g opencode-ai" },
    download: {
      get from() {
        return t().opencodeFrom;
      },
      checked: true,
    },
    approvals: "live",
  },
];

export const agentById = new Map(agents.map(a => [a.id, a]));

export function suggestedModel(agent: AgentInfo, models: { id: string }[], agentDefault: string | null): string | null {
  const hint = agent.modelHint;
  const hinted = hint ? models.find(m => m.id.toLowerCase().includes(hint)) : undefined;
  return hinted?.id ?? agentDefault ?? models[0]?.id ?? null;
}

export const agentName = (id: AgentId) => agentById.get(id)?.name ?? t().ai;
