import type { AgentId, ByokProvider, CloudProvider, ExecMode, LocalRuntimeId } from "@/data/connections";
import type { AgentToolKind } from "@/agent/bridge";
import type { FailKind } from "@/agent/failure";
import type { InputField, Tone, Visual } from "@/data/types";

export type LimitCta = "connect" | "settings";

export type ErrorFix =
  | { kind: "retry" }
  | { kind: "route"; to: LimitCta; label: "reconnect" | "otherModel" | "otherAi" | "settings" }
  | { kind: "link"; url: string; label: "credits" };

export interface ToolTrace {
  name: string;
  args: Record<string, unknown>;
  result?: unknown;
  source: "opendoo" | "mcp";
  /** Dois MCPs podem ter ferramentas com o mesmo nome (pc_overview). */
  mcpId?: string;
  ms?: number;
  visuals?: Visual[];
}

export type StepStatus = "running" | "done" | "error" | "stopped";

export type RunMessage =
  | { id: string; kind: "user"; text: string }
  | { id: string; kind: "prompt"; text: string }
  | { id: string; kind: "agent"; text: string; streaming?: boolean }
  | { id: string; kind: "thinking"; text: string; status: "running" | "done"; ms?: number }
  | {
      id: string;
      kind: "step";
      label: string;
      detail?: string;
      status: StepStatus;
      tool?: ToolTrace;
      agentKind?: AgentToolKind;
      /** 0 a 100, enquanto roda: um download, por exemplo. */
      progress?: number;
      /** Na fila, esperando outro passo terminar. */
      waiting?: boolean;
    }
  | {
      id: string;
      kind: "approval";
      title: string;
      detail: string;
      items?: { label: string; meta?: string }[];
      allowAll?: boolean;
      same?: ApprovalScope;
      readOnly?: boolean;
      tech?: string;
      status: "pending" | "approved" | "denied";
    }
  | { id: string; kind: "input"; field: InputField; status: "pending" | "done" | "cancelled"; shown?: string; outcome?: { tone: Tone; text: string } }
  | { id: string; kind: "visual"; visual: Visual }
  | { id: string; kind: "suggestions"; actionIds: string[] }
  | { id: string; kind: "error"; title: string; detail: string; cause?: FailKind; reference?: string; fix?: ErrorFix; /** O erro como veio, quando nenhuma regra o reconheceu. */ raw?: string }
  | { id: string; kind: "limit"; title: string; detail: string; cta: LimitCta; ctaLabel: string; /** Sem IA: oferece o panorama do PC, que não precisa dela. */ pcNow?: boolean };

export interface ApprovalScope {
  key: string;
  label: string;
}

/** Fica na execução, não no loop: as mensagens seguintes da conversa herdam. */
export interface RunTrust {
  all?: boolean;
  same?: string[];
  approved?: string[];
}

export type ApprovalMessage = Extract<RunMessage, { kind: "approval" }>;
export type InputMessage = Extract<RunMessage, { kind: "input" }>;

export type RunStatus = "running" | "waiting" | "done" | "cancelled" | "interrupted" | "blocked" | "failed";

/** Existe se, e só se, `status` é "waiting". */
export type RunWait = { kind: "approval" | "input"; messageId: string };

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
  modelMs: number;
  generationMs: number;
  elapsedMs: number;
  firstTokenMs?: number;
  costUsd?: number;
  /** De 0 a 1. */
  contextUsed?: number;
}

interface RunBase {
  id: string;
  actionId: string | null;
  title: string;
  from?: string;
  startedAt: number;
  status: RunStatus;
  messages: RunMessage[];
  stats?: RunStats;
  via: string;
  costNote: string;
  wait?: RunWait;
  trust?: RunTrust;
  note?: string;
}

export type RunEngine =
  | { engine: "local"; history: ChatMessage[] }
  | { engine: "cloud"; history: ChatMessage[]; provider: CloudProvider; model: string }
  | { engine: "agent"; agent: AgentRunState }
  | { engine: "none" };


export type Run = RunBase & RunEngine;

export interface AgentRunState {
  id: AgentId;
  session?: string;
  grant?: string[];
  /** Codex e ACP: escrita dos MCPs embutidos liberada; o sandbox do Codex segue só de leitura. */
  elevated?: boolean;
  model?: string;
  /** A sessão não pôde ser retomada: a próxima mensagem leva o histórico (`handoff.ts`). */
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
  modelName: string | null;
  reasoning: boolean;
  showReasoning: boolean;
  temperature: number;
  contextLength: number;
  maxTurns: number;
  toolCheck: { model: string; ok: boolean; ms: number; at: number } | null;
}

/** Se o modo está pronto é sempre calculado por `isReady`, nunca guardado. */
export interface Connection {
  mode: ExecMode | null;
  openrouter: OpenRouterConfig;
  /** A chave fica no cofre de senhas do Windows; aqui só os 4 últimos caracteres. */
  byok: { provider: ByokProvider; last4: string; model: CloudModel | null; estimate?: ByokEstimate } | null;
  external: AgentConnection;
  local: LocalConfig;
}

export interface ByokEstimate {
  month: string;
  usd: number;
  basis: number;
}

export interface AgentConnection {
  agent: AgentId;
  connected: boolean;
  account: string | null;
  plan: string | null;
  /** Uso de 0 a 1; `*ResetsAt` em ms desde 1970. */
  limits?: { fiveHour: number | null; sevenDay: number | null; at: number; fiveHourResetsAt?: number | null; sevenDayResetsAt?: number | null; agent?: AgentId };
  models?: Partial<Record<AgentId, string>>;
  expired?: AgentId;
}

export interface CloudModel {
  id: string;
  name: string;
  contextLength?: number | null;
}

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
  keySound: boolean;
  notify: boolean;
  sidebarCollapsed: boolean;
}

export interface AppState {
  installed: Record<string, { enabled: boolean }>;
  favorites: string[];
  customCategories: CustomCategory[];
  installedMcps: string[];
  runs: Run[];
  /** Separado de `connection.mode` para desconectar não voltar ao começo. */
  onboarded: boolean;
  settings: Settings;
  connection: Connection;
}
