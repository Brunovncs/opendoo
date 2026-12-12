import { Channel, invoke, isTauri } from "@tauri-apps/api/core";
import type { AdminScript } from "@/bindings/AdminScript";
import type { AgentEvent } from "@/bindings/AgentEvent";
import type { ChatEvent } from "@/bindings/ChatEvent";
import type { ChatOutcome } from "@/bindings/ChatOutcome";
import type { ChatRequest as RustChatRequest } from "@/bindings/ChatRequest";
import type { CloudChatRequest as RustCloudChatRequest } from "@/bindings/CloudChatRequest";
import type { CloudModel } from "@/bindings/CloudModel";
import type { CmdError } from "@/bindings/CmdError";
import type { Credits } from "@/bindings/Credits";
import type { FailCause } from "@/bindings/FailCause";
import type { Found } from "@/bindings/Found";
import type { Hardware } from "@/bindings/Hardware";
import type { InstallEvent } from "@/bindings/InstallEvent";
import type { InstallOutcome } from "@/bindings/InstallOutcome";
import type { KeyInfo } from "@/bindings/KeyInfo";
import type { LoadResult } from "@/bindings/LoadResult";
import type { LocalModel } from "@/bindings/LocalModel";
import type { McpSpec } from "@/bindings/McpSpec";
import type { ModelOption } from "@/bindings/ModelOption";
import type { OpenRouterSignInEvent } from "@/bindings/OpenRouterSignInEvent";
import type { ProblemReport } from "@/bindings/ProblemReport";
import type { UsageSettings } from "@/bindings/UsageSettings";
import type { Probe } from "@/bindings/Probe";
import type { PublicPrice } from "@/bindings/PublicPrice";
import type { RunOutcome } from "@/bindings/RunOutcome";
import type { RunRequest } from "@/bindings/RunRequest";
import type { SavedKey } from "@/bindings/SavedKey";
import type { SignInEvent } from "@/bindings/SignInEvent";
import type { StartInfo } from "@/bindings/StartInfo";
import type { Status } from "@/bindings/Status";
import type { ToolKind } from "@/bindings/ToolKind";
import type { Usage } from "@/bindings/Usage";
import type { UsageWindow } from "@/bindings/UsageWindow";
import type { AgentId } from "@/data/agents";
import type { CloudProvider, LocalRuntimeId } from "@/data/connections";
import type { ChatMessage } from "@/state/types";

export type {
  AgentEvent,
  ChatEvent,
  ChatOutcome,
  FailCause,
  Hardware,
  InstallEvent,
  InstallOutcome,
  LocalModel,
  McpSpec,
  ModelOption,
  OpenRouterSignInEvent,
  Probe,
  PublicPrice,
  SignInEvent,
  UsageWindow,
};
export type AgentUsage = Usage;
export type AgentFound = Found;
export type AgentStatus = Status;
export type AgentRunRequest = RunRequest;
export type AgentOutcome = RunOutcome;
export type CloudModelInfo = CloudModel;
export type AgentToolKind = ToolKind;

export const desktop = isTauri();

export interface ToolDef {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export interface ChatRequest extends Omit<RustChatRequest, "messages" | "tools"> {
  messages: ChatMessage[];
  tools?: ToolDef[];
}

export interface DownloadJob {
  job_id?: string;
  status: "downloading" | "paused" | "completed" | "failed" | "already_downloaded";
  total_size_bytes?: number;
  downloaded_bytes?: number;
  bytes_per_second?: number;
  estimated_completion?: string;
}

export const probe = (runtime: LocalRuntimeId, baseUrl: string) => invoke<Probe>("local_probe", { runtime, baseUrl });

export const loadModel = (runtime: LocalRuntimeId, baseUrl: string, model: string, contextLength: number) =>
  invoke<LoadResult>("local_load", { runtime, baseUrl, model, contextLength });

export const unloadModel = (runtime: LocalRuntimeId, baseUrl: string, instanceId: string) => invoke<void>("local_unload", { runtime, baseUrl, instanceId });

export const downloadModel = (baseUrl: string, model: string) => invoke<DownloadJob>("local_download", { baseUrl, model, quantization: null });

export const downloadStatus = (baseUrl: string, jobId: string) => invoke<DownloadJob>("local_download_status", { baseUrl, jobId });

export const hardware = () => invoke<Hardware>("system_hardware");

export const cancelChat = (runId: string) => invoke<void>("chat_cancel", { runId });

export interface McpTool {
  name: string;
  title?: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
  annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean; title?: string };
}

export interface McpStart extends Omit<StartInfo, "tools"> {
  tools: McpTool[];
}

export interface McpCallResult {
  content?: { type: string; text?: string }[];
  structuredContent?: unknown;
  isError?: boolean;
}

export const mcpStart = (spec: McpSpec) => invoke<McpStart>("mcp_start", { spec });

/** Sem bilhete, o Rust só roda as leituras do catálogo (src-tauri/src/approval.rs). */
export const mcpCall = (id: string, name: string, args: Record<string, unknown>, approval?: string) => invoke<McpCallResult>("mcp_call", { id, name, arguments: args, approval: approval ?? null });
/** Cada conversa num arquivo (src-tauri/src/history.rs): id -> texto JSON. */
export const historyLoad = () => invoke<Record<string, string>>("history_load");
export const historyWrite = (put: Record<string, string>, remove: string[]) => invoke<void>("history_write", { put, remove });
/** Depois do sim da pessoa: vale uma vez, para esta ferramenta com estes argumentos. */
export const approvalGrant = (id: string, name: string, args: Record<string, unknown>) => invoke<string>("approval_grant", { id, name, arguments: args });

export const mcpStop = (id: string) => invoke<void>("mcp_stop", { id });

export const mcpRunning = () => invoke<string[]>("mcp_running");

export const mcpCached = (spec: McpSpec) => invoke<boolean>("mcp_cached", { spec });

export function chat(request: ChatRequest, onEvent: (event: ChatEvent) => void): Promise<ChatOutcome> {
  const channel = new Channel<ChatEvent>();
  channel.onmessage = onEvent;
  return invoke<ChatOutcome>("local_chat", { request, onEvent: channel });
}

/** As chaves ficam no cofre do Windows; a tela só recebe os 4 últimos caracteres. */
export const cloudKeySave = (provider: CloudProvider, key: string) => invoke<KeyInfo>("cloud_key_save", { provider, key });
export const cloudKeyInfo = (provider: CloudProvider) => invoke<SavedKey>("cloud_key_info", { provider });
export const cloudKeyDelete = (provider: CloudProvider) => invoke<void>("cloud_key_delete", { provider });

export function openRouterSignIn(onEvent: (event: OpenRouterSignInEvent) => void) {
  const channel = new Channel<OpenRouterSignInEvent>();
  channel.onmessage = onEvent;
  return invoke<KeyInfo>("openrouter_sign_in", { onEvent: channel });
}
export const openRouterSignInCancel = () => invoke<void>("openrouter_sign_in_cancel");

/** Em dólares; a chave do login só lê a si mesma (`scope: "key"`, `total` nulo = sem limite). */
export const openRouterCredits = () => invoke<Credits>("openrouter_credits");

export const cloudModels = (provider: CloudProvider) => invoke<CloudModel[]>("cloud_models", { provider });

/** Dólares por token; vazio quando não deu para ler. */
export const publicPrices = () => invoke<PublicPrice[]>("public_prices");

export interface CloudChatRequest extends Omit<RustCloudChatRequest, "messages" | "tools"> {
  messages: ChatMessage[];
  tools?: ToolDef[];
  /** O cloud.rs ignora: existe só para o pedido ser igual ao da IA local. */
  reasoning?: boolean;
}

export function cloudChat(request: CloudChatRequest, onEvent: (event: ChatEvent) => void): Promise<ChatOutcome> {
  const channel = new Channel<ChatEvent>();
  channel.onmessage = onEvent;
  return invoke<ChatOutcome>("cloud_chat", { request, onEvent: channel });
}

export function installAgent(id: AgentId, onEvent: (event: InstallEvent) => void): Promise<InstallOutcome> {
  const channel = new Channel<InstallEvent>();
  channel.onmessage = onEvent;
  return invoke<InstallOutcome>("agent_install", { id, onEvent: channel });
}

export const cancelAgentInstall = (id: AgentId) => invoke<void>("agent_install_cancel", { id });

/** Pronto, volta logo e sem eventos; senão acompanha o download do Node.js, o mesmo para quem pedir junto. */
export function nodePrepare(onEvent: (event: InstallEvent) => void): Promise<void> {
  const channel = new Channel<InstallEvent>();
  channel.onmessage = onEvent;
  return invoke<void>("node_prepare", { onEvent: channel });
}

export const uninstallAgent = (id: AgentId) => invoke<void>("agent_uninstall", { id });

export const scanAgents = () => invoke<AgentFound[]>("agents_scan");

export const agentStatus = (id: AgentId) => invoke<AgentStatus>("agent_status", { id });

export function agentSignIn(id: AgentId, onEvent: (event: SignInEvent) => void, api = false): Promise<void> {
  const channel = new Channel<SignInEvent>();
  channel.onmessage = onEvent;
  return invoke<void>("agent_sign_in", { id, api, onEvent: channel });
}

export const cancelAgentSignIn = (id: AgentId) => invoke<void>("agent_sign_in_cancel", { id });

export const agentUsage = (id: AgentId) => invoke<AgentUsage>("agent_usage", { id });

export function agentRun(request: AgentRunRequest, onEvent: (event: AgentEvent) => void): Promise<AgentOutcome> {
  const channel = new Channel<AgentEvent>();
  channel.onmessage = onEvent;
  return invoke<AgentOutcome>("agent_run", { request, onEvent: channel });
}

export const answerAgentPermission = (runId: string, request: number, allow: boolean) => invoke<void>("agent_permission", { runId, request, allow });

export const cancelAgentRun = (runId: string) => invoke<void>("agent_cancel", { runId });

export function openLink(url: string) {
  if (desktop) void invoke<void>("open_link", { url }).catch(() => undefined);
  else window.open(url, "_blank", "noopener");
}

export const showFile = (path: string, open: boolean) => invoke<void>("file_show", { path, open });

export const diagnosticsReport = () => invoke<string>("diagnostics_report");

/** Só um script do agenticdisk; `run` roda o conteúdo cujo hash a pessoa viu, pelo pedido de administrador do Windows. */
export const adminScriptRead = (path: string) => invoke<AdminScript>("admin_script_read", { path });

export const adminScriptRun = (path: string, sha256: string) => invoke<void>("admin_script_run", { path, sha256 });

export const usageSettings = () => invoke<UsageSettings>("usage_settings");

export const setUsage = (on: boolean) => invoke<void>("usage_set", { on });

/** Conta a ação no sinal diário (`usage.rs`): só se terminou e, se falhou, o tipo da falha. */
export function noteRun(cause: string | null) {
  if (desktop) void invoke<void>("usage_note_run", { cause }).catch(() => undefined);
}

export const reportProblem = (report: ProblemReport) => invoke<void>("usage_report", { report });

export function setLanguage(lang: string): Promise<void> {
  return desktop ? invoke<void>("set_language", { lang }).catch(() => undefined) : Promise.resolve();
}

export function installerLanguage(): Promise<string | null> {
  return desktop ? invoke<string | null>("installer_language").catch(() => null) : Promise.resolve(null);
}

const isCmdError = (error: unknown): error is CmdError =>
  typeof error === "object" && error !== null && ((error as CmdError).kind === "cancelled" || ((error as CmdError).kind === "failed" && typeof (error as { message?: unknown }).message === "string"));

export function errorText(error: unknown): string {
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  if (isCmdError(error)) return error.kind === "cancelled" ? "cancelled" : error.message;
  return JSON.stringify(error) ?? String(error);
}

export interface CmdFailure {
  message: string;
  cause: FailCause | null;
  reference: string | null;
}

export function failureOf(error: unknown): CmdFailure {
  if (isCmdError(error) && error.kind === "failed") return { message: error.message, cause: error.cause ?? null, reference: error.reference ?? null };
  return { message: errorText(error), cause: null, reference: null };
}

export function isCancelled(error: unknown): boolean {
  if (isCmdError(error)) return error.kind === "cancelled";
  const text = typeof error === "string" ? error : error instanceof Error ? error.message : null;
  return text !== null && /^(cancelado|cancell?ed)$/i.test(text.trim());
}
