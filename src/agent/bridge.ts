import { Channel, invoke, isTauri } from "@tauri-apps/api/core";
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

// Os tipos que vêm do Rust são gerados em src/bindings (`cargo test --lib bindings`); aqui ficam com os nomes de sempre.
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

/** O OpenDoo só roda no app desktop: no navegador (o preview do Vite) a tela pede para abrir o app. */
export const desktop = isTauri();

export interface ToolDef {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

/** As mensagens e as ferramentas vão como o TS as monta; o Rust só repassa o JSON ao modelo. */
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

/** Cancela uma conversa da IA local ou da nuvem: ela termina com `cancelled: true`. */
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

export const mcpCall = (id: string, name: string, args: Record<string, unknown>) => invoke<McpCallResult>("mcp_call", { id, name, arguments: args });

export const mcpStop = (id: string) => invoke<void>("mcp_stop", { id });

/** Ids dos MCPs cujo processo está vivo agora. */
export const mcpRunning = () => invoke<string[]>("mcp_running");

export function chat(request: ChatRequest, onEvent: (event: ChatEvent) => void): Promise<ChatOutcome> {
  const channel = new Channel<ChatEvent>();
  channel.onmessage = onEvent;
  return invoke<ChatOutcome>("local_chat", { request, onEvent: channel });
}

// ---------- Modelos na nuvem: OpenRouter e chave de API (src-tauri/src/cloud.rs) ----------

/** As chaves ficam no cofre de senhas do Windows; a tela só recebe os 4 últimos caracteres. */
export const cloudKeySave = (provider: CloudProvider, key: string) => invoke<KeyInfo>("cloud_key_save", { provider, key });
export const cloudKeyInfo = (provider: CloudProvider) => invoke<SavedKey>("cloud_key_info", { provider });
export const cloudKeyDelete = (provider: CloudProvider) => invoke<void>("cloud_key_delete", { provider });

/**
 * Login do OpenRouter no navegador (PKCE): o OpenRouter devolve uma chave da conta da pessoa, guardada no cofre.
 * Cancelado, falha com `{ kind: "cancelled" }` (confira com `isCancelled`).
 */
export function openRouterSignIn(onEvent: (event: OpenRouterSignInEvent) => void) {
  const channel = new Channel<OpenRouterSignInEvent>();
  channel.onmessage = onEvent;
  return invoke<KeyInfo>("openrouter_sign_in", { onEvent: channel });
}
export const openRouterSignInCancel = () => invoke<void>("openrouter_sign_in_cancel");

/**
 * Créditos em dólares. A chave do login não lê os créditos da conta: aí vale o que esta chave gastou e o limite
 * dela (`scope: "key"`; `total` nulo é sem limite).
 */
export const openRouterCredits = () => invoke<Credits>("openrouter_credits");

export const cloudModels = (provider: CloudProvider) => invoke<CloudModel[]>("cloud_models", { provider });

/** Preços públicos do OpenRouter em dólares por token, sem conta nem chave; vazio quando não deu para ler. */
export const publicPrices = () => invoke<PublicPrice[]>("public_prices");

export interface CloudChatRequest extends Omit<RustCloudChatRequest, "messages" | "tools"> {
  messages: ChatMessage[];
  tools?: ToolDef[];
  /** O cloud.rs ignora: aceito só para o pedido ser montado igual ao da IA local. */
  reasoning?: boolean;
}

/** Mesmos eventos e resultado da IA local; cancela com `cancelChat`. */
export function cloudChat(request: CloudChatRequest, onEvent: (event: ChatEvent) => void): Promise<ChatOutcome> {
  const channel = new Channel<ChatEvent>();
  channel.onmessage = onEvent;
  return invoke<ChatOutcome>("cloud_chat", { request, onEvent: channel });
}

// ---------- Agentes de IA instalados (src-tauri/src/agents/) ----------

export function installAgent(id: AgentId, onEvent: (event: InstallEvent) => void): Promise<InstallOutcome> {
  const channel = new Channel<InstallEvent>();
  channel.onmessage = onEvent;
  return invoke<InstallOutcome>("agent_install", { id, onEvent: channel });
}

export const cancelAgentInstall = (id: AgentId) => invoke<void>("agent_install_cancel", { id });

export const uninstallAgent = (id: AgentId) => invoke<void>("agent_uninstall", { id });

export const scanAgents = () => invoke<AgentFound[]>("agents_scan");

export const agentStatus = (id: AgentId) => invoke<AgentStatus>("agent_status", { id });

/** `api`: o login com uma conta da API (cobrada por uso), no lugar da assinatura. */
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

/** Abre um endereço https no navegador padrão. */
export function openLink(url: string) {
  if (desktop) void invoke<void>("open_link", { url }).catch(() => undefined);
  else window.open(url, "_blank", "noopener");
}

/** Mostra um arquivo da pessoa no Explorador, ou o abre (só documentos e mídia; o Rust confere). */
export const showFile = (path: string, open: boolean) => invoke<void>("file_show", { path, open });

/** O relatório para pedir ajuda: versões, sistema, agentes encontrados e o fim do log, sem segredos nem caminhos pessoais. */
export const diagnosticsReport = () => invoke<string>("diagnostics_report");

// ---------- Idioma (src-tauri/src/i18n.rs) ----------

/** As ferramentas do OpenDoo (Rust) passam a responder neste idioma. Fora do app, não faz nada. */
export function setLanguage(lang: string): Promise<void> {
  return desktop ? invoke<void>("set_language", { lang }).catch(() => undefined) : Promise.resolve();
}

/** O idioma escolhido no instalador, se houver. */
export function installerLanguage(): Promise<string | null> {
  return desktop ? invoke<string | null>("installer_language").catch(() => null) : Promise.resolve(null);
}

/** O erro tipado dos comandos que a pessoa acompanha e pode cancelar (login, instalação, execução de agente). */
const isCmdError = (error: unknown): error is CmdError =>
  typeof error === "object" && error !== null && ((error as CmdError).kind === "cancelled" || ((error as CmdError).kind === "failed" && typeof (error as { message?: unknown }).message === "string"));

/** Mensagem de erro do Rust (texto ou `CmdError`) ou de qualquer outra coisa, em texto. Cancelado vira "cancelled". */
export function errorText(error: unknown): string {
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  if (isCmdError(error)) return error.kind === "cancelled" ? "cancelled" : error.message;
  return JSON.stringify(error) ?? String(error);
}

/** Uma falha de comando desmontada: o texto, a causa (`null` quando o comando ainda falha só com texto) e a referência
 * curta para os detalhes técnicos (`http/429`, `os/2`, `exit/1`). */
export interface CmdFailure {
  message: string;
  cause: FailCause | null;
  reference: string | null;
}

/** Lê qualquer erro de comando: `CmdError` (`failed` traz a causa), texto ou `Error`. Cancelado vira "cancelled". */
export function failureOf(error: unknown): CmdFailure {
  if (isCmdError(error) && error.kind === "failed") return { message: error.message, cause: error.cause ?? null, reference: error.reference ?? null };
  return { message: errorText(error), cause: null, reference: null };
}

/** A pessoa cancelou: `{ kind: "cancelled" }` do Rust, ou o texto "cancelado" (também em inglês) dos comandos antigos. */
export function isCancelled(error: unknown): boolean {
  if (isCmdError(error)) return error.kind === "cancelled";
  const text = typeof error === "string" ? error : error instanceof Error ? error.message : null;
  return text !== null && /^(cancelado|cancell?ed)$/i.test(text.trim());
}
