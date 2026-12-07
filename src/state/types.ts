import type { AgentId, ByokProvider, CloudProvider, ExecMode, LocalRuntimeId } from "@/data/connections";
import type { AgentToolKind } from "@/agent/bridge";
import type { FailKind } from "@/agent/failure";
import type { InputField, Tone, Visual } from "@/data/types";

export type LimitCta = "connect" | "settings";

/**
 * O que a pessoa pode fazer depois de um erro, com botões e rotas que já existem: tentar de novo, ir a uma tela
 * (conectar de novo, escolher outro modelo, usar outra IA) ou abrir uma página (créditos do provedor, Node.js). O
 * texto do botão sai na hora de mostrar, no idioma de agora.
 */
export type ErrorFix =
  | { kind: "retry" }
  | { kind: "route"; to: LimitCta; label: "reconnect" | "otherModel" | "otherAi" | "settings" }
  | { kind: "link"; url: string; label: "credits" | "node" };

/** Uma chamada de ferramenta feita pelo modelo, com o que entrou e o que voltou. */
export interface ToolTrace {
  name: string;
  args: Record<string, unknown>;
  result?: unknown;
  /** De onde veio o resultado: um MCP, ou uma ferramenta interna do OpenDoo (instalar MCP, conferir senha...). */
  source: "opendoo" | "mcp";
  /** O MCP que respondeu. Dois MCPs podem ter ferramentas com o mesmo nome (pc_overview). */
  mcpId?: string;
  ms?: number;
  /** Blocos montados do resultado inteiro de um MCP, antes do corte do que vai para o modelo. */
  visuals?: Visual[];
}

/** `stopped`: a execução foi cancelada (ou o app fechou) com o passo ainda em andamento. */
export type StepStatus = "running" | "done" | "error" | "stopped";

export type RunMessage =
  | { id: string; kind: "user"; text: string }
  | { id: string; kind: "prompt"; text: string }
  | { id: string; kind: "agent"; text: string; streaming?: boolean }
  | { id: string; kind: "thinking"; text: string; status: "running" | "done"; ms?: number }
  /** `agentKind`: o tipo de ferramenta que o agente informou (read, search, fetch...), para agrupar e traduzir os passos. */
  | { id: string; kind: "step"; label: string; detail?: string; status: StepStatus; tool?: ToolTrace; agentKind?: AgentToolKind }
  /**
   * `allowAll` oferece também "Permitir tudo nesta conversa" (pedidos de um agente instalado); `same`, "Permitir os
   * próximos pedidos iguais", valendo só para os pedidos com a mesma chave (a mesma ferramenta ou o mesmo tipo).
   */
  | {
      id: string;
      kind: "approval";
      title: string;
      detail: string;
      items?: { label: string; meta?: string }[];
      allowAll?: boolean;
      same?: ApprovalScope;
      /** O pedido só lê: o cartão mostra o selo "Só olha". */
      readOnly?: boolean;
      /** Comandos e nomes técnicos, guardados em "Detalhes técnicos". */
      tech?: string;
      status: "pending" | "approved" | "denied";
    }
  /** `shown` é o que fica na tela depois de enviar (a senha vira pontos); `outcome`, o resultado da conferência. */
  | { id: string; kind: "input"; field: InputField; status: "pending" | "done" | "cancelled"; shown?: string; outcome?: { tone: Tone; text: string } }
  | { id: string; kind: "visual"; visual: Visual }
  | { id: string; kind: "suggestions"; actionIds: string[] }
  /** `cause` e `reference` (curta e segura: `http/429`) vêm do Rust; `fix`, o que a pessoa pode fazer. */
  | { id: string; kind: "error"; title: string; detail: string; cause?: FailKind; reference?: string; fix?: ErrorFix }
  | { id: string; kind: "limit"; title: string; detail: string; cta: LimitCta; ctaLabel: string };

/** O que conta como "pedido igual": a chave compara, o rótulo explica na tela ("mover arquivos"). */
export interface ApprovalScope {
  key: string;
  label: string;
}

/**
 * O que a pessoa já liberou na conversa. Fica na execução, e não no loop: as mensagens seguintes da mesma conversa
 * herdam. `approved` são os itens de listas confirmadas; um pedido que bate com um deles passa sem novo cartão.
 */
export interface RunTrust {
  all?: boolean;
  same?: string[];
  approved?: string[];
}

export type ApprovalMessage = Extract<RunMessage, { kind: "approval" }>;
export type InputMessage = Extract<RunMessage, { kind: "input" }>;

export type RunStatus = "running" | "waiting" | "done" | "cancelled" | "interrupted" | "blocked" | "failed";

/**
 * O que a execução espera da pessoa: uma confirmação ou um pedido preenchido. Existe se, e só se, `status` é
 * "waiting", e aponta a mensagem que está aberta. Quem segue depois da resposta é o runner.
 */
export type RunWait = { kind: "approval" | "input"; messageId: string };

/** Mensagem no formato da API de chat (compatível com OpenAI), guardada para continuar a conversa. */
export type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string; tool_calls?: { id: string; type: "function"; function: { name: string; arguments: string }; extra_content?: unknown }[] }
  | { role: "tool"; tool_call_id: string; content: string };

export interface RunStats {
  model: string;
  turns: number;
  promptTokens: number;
  completionTokens: number;
  reasoningTokens: number;
  /** Tempo total de geração, sem contar as ferramentas. */
  modelMs: number;
  /** Tempo gerando tokens (sem o processamento do prompt), para calcular tokens por segundo. */
  generationMs: number;
  /** Do início ao fim da execução. */
  elapsedMs: number;
  firstTokenMs?: number;
  /** O que a execução custou, como o provedor informou (OpenRouter). */
  costUsd?: number;
  /** Quanto do contexto do modelo a última volta ocupou, de 0 a 1, pela conta de tokens do provedor. */
  contextUsed?: number;
}

interface RunBase {
  id: string;
  actionId: string | null;
  title: string;
  /** A conversa em que a pessoa começou esta, pelo cartão de próximo passo: ela mostra o andamento e o veredito daqui. */
  from?: string;
  startedAt: number;
  status: RunStatus;
  messages: RunMessage[];
  stats?: RunStats;
  /** Quem executou, como texto para a tela ("IA local · Qwen3.6", "Claude Code · voce@exemplo.com"...). */
  via: string;
  /** Quanto a execução custou ou consumiu, como texto. */
  costNote: string;
  wait?: RunWait;
  trust?: RunTrust;
  /**
   * O que o OpenDoo fez fora da IA (a escolha aplicada num bloco) e ela ainda não sabe. Vai junto com a próxima
   * mensagem da pessoa e some.
   */
  note?: string;
}

/**
 * O motor da execução e o que só ele guarda: `local` é um modelo rodando neste computador e `cloud` um modelo de um
 * provedor (OpenRouter ou a chave da pessoa), os dois com o histórico da conversa no formato da API; `agent` é um
 * agente instalado, com a sessão dele. `none`: a execução foi barrada antes de começar e não tem motor.
 */
export type RunEngine =
  | { engine: "local"; history: ChatMessage[] }
  | { engine: "cloud"; history: ChatMessage[]; provider: CloudProvider; model: string }
  | { engine: "agent"; agent: AgentRunState }
  | { engine: "none" };


export type Run = RunBase & RunEngine;

export interface AgentRunState {
  id: AgentId;
  session?: string;
  /** Claude Code: ferramentas que a pessoa já liberou nesta conversa. */
  grant?: string[];
  /** Codex e ACP: a pessoa confirmou as mudanças, e as ferramentas de escrita dos MCPs embutidos ficam ligadas (o sandbox do Codex segue só de leitura). */
  elevated?: boolean;
  /** O modelo das próximas mensagens: o escolhido ao começar ou trocado no chat. Sem ele, o padrão do próprio agente. */
  model?: string;
  /** A sessão não pôde ser retomada e o agente começou outra: a próxima mensagem leva o histórico (`handoff.ts`). */
  lost?: boolean;
}

export interface CustomCategory {
  id: string;
  name: string;
  actionIds: string[];
}

export interface LocalConfig {
  runtime: LocalRuntimeId;
  baseUrl: string;
  model: string | null;
  /** Nome amigável do modelo escolhido, para a tela. */
  modelName: string | null;
  reasoning: boolean;
  showReasoning: boolean;
  temperature: number;
  contextLength: number;
  maxTurns: number;
  toolCheck: { model: string; ok: boolean; ms: number; at: number } | null;
}

/**
 * `mode` é o jeito ativo de rodar as ações; o resto são os dados de cada jeito. Se o modo ativo está pronto para
 * rodar é sempre calculado por `isReady` (connection.ts), nunca guardado.
 */
export interface Connection {
  /** `null`: nada conectado ainda (a tela de configuração aparece ao abrir o app). */
  mode: ExecMode | null;
  openrouter: OpenRouterConfig;
  /** A chave fica no cofre de senhas do Windows; aqui só os 4 últimos caracteres, para a tela. */
  byok: { provider: ByokProvider; last4: string; model: CloudModel | null; estimate?: ByokEstimate } | null;
  external: AgentConnection;
  local: LocalConfig;
}

/**
 * Gasto estimado do mês com a chave de API própria, pelo preço público do OpenRouter (`agent/pricing.ts`). `basis`:
 * quando esses preços foram lidos. Zera na virada do mês.
 */
export interface ByokEstimate {
  month: string;
  usd: number;
  basis: number;
}

/**
 * O agente escolhido. `connected` é o que a última conferência achou (instalado e com login); no app desktop cada
 * execução confere de novo, porque a pessoa pode ter saído da conta no próprio agente.
 */
export interface AgentConnection {
  agent: AgentId;
  connected: boolean;
  account: string | null;
  plan: string | null;
  /**
   * Uso da janela do plano que o agente informou na última execução (o Claude Code informa), de 0 a 1, e quando cada
   * janela zera (ms desde 1970), se ele disse.
   */
  limits?: { fiveHour: number | null; sevenDay: number | null; at: number; fiveHourResetsAt?: number | null; sevenDayResetsAt?: number | null; agent?: AgentId };
  /** O modelo escolhido para cada agente (id do próprio agente). Sem escolha, o OpenDoo sugere um ao conectar. */
  models?: Partial<Record<AgentId, string>>;
  /** Uma execução deste agente teve o login recusado. Fica desconectado até a pessoa entrar de novo. */
  expired?: AgentId;
}

export interface CloudModel {
  id: string;
  name: string;
  /** O contexto do modelo em tokens, como o provedor informou ao escolher. Modelos escolhidos antes não têm. */
  contextLength?: number | null;
}

/**
 * A conta do OpenRouter, conectada pelo login dele (a chave fica no cofre de senhas do Windows). O teto é do OpenDoo:
 * soma o custo que o OpenRouter informa em cada resposta e para de rodar quando o gasto do mês chega nele.
 */
export interface OpenRouterConfig {
  connected: boolean;
  last4: string | null;
  model: CloudModel | null;
  monthlyCap: number | null;
  spent: { month: string; usd: number };
}

export interface Settings {
  name: string;
  theme: "light" | "dark";
  accent: "neutral" | "violet" | "blue" | "green" | "coral";
  checkUpdates: boolean;
  /** Um clique de tecla ao permitir uma mudança. Desligado por padrão. */
  keySound: boolean;
  /** Avisos do Windows quando a janela está sem foco (pedido de confirmação, fim de uma conversa). Ligado por padrão. */
  notify: boolean;
  /** A barra lateral só com os ícones (Ctrl+B). Aberta por padrão; no celular não muda nada. */
  sidebarCollapsed: boolean;
}

export interface AppState {
  installed: Record<string, { enabled: boolean }>;
  favorites: string[];
  customCategories: CustomCategory[];
  installedMcps: string[];
  runs: Run[];
  /** Já passou pela tela de boas-vindas. Separado de `connection.mode` para desconectar não voltar ao começo. */
  onboarded: boolean;
  settings: Settings;
  connection: Connection;
}
