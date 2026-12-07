import type { ChatEvent, ChatOutcome, CloudChatRequest, McpCallResult, McpSpec, McpTool } from "@/agent/bridge";
import type { FailCause, RetryingEvent } from "@/agent/failure";
import type { ModelPort } from "@/agent/port";

/** Uma volta do modelo roteirizado: o que ele transmite e o que devolve no fim. */
export interface Turn {
  content?: string;
  calls?: { name: string; args?: Record<string, unknown> }[];
  /** A causa que o Rust põe no resultado (resposta cortada, filtro, conexão que caiu). */
  cause?: FailCause;
  /** Eventos antes do texto (por exemplo, o Rust tentando de novo). */
  events?: (ChatEvent | RetryingEvent)[];
  costUsd?: number;
  promptTokens?: number;
  /** Roda durante a volta, antes de ela terminar (cancelar a conversa, mudar o estado). */
  during?: () => void;
  cancelled?: boolean;
}

export interface Script {
  port: Partial<ModelPort>;
  /** Os pedidos que o loop mandou ao modelo, em ordem. */
  requests: CloudChatRequest[];
  /** As chamadas de ferramenta que chegaram aos MCPs. */
  calls: { id: string; name: string; args: Record<string, unknown> }[];
}

/**
 * Um modelo de mentira que responde as voltas na ordem dada, e MCPs que anunciam `tools` e respondem com `result`.
 * Entra no lugar do Rust pelo `setPort` (src/agent/port.ts), sem `vi.mock`.
 */
export function scriptedModel(
  turns: Turn[],
  { tools = {}, result = () => ({ content: [{ type: "text", text: "{\"ok\":true}" }] }) }: { tools?: Record<string, McpTool[]>; result?: (name: string, args: Record<string, unknown>) => McpCallResult } = {},
): Script {
  const requests: CloudChatRequest[] = [];
  const calls: Script["calls"] = [];
  const running = new Set<string>();
  let n = 0;

  const answer = async (request: CloudChatRequest, onEvent: (event: ChatEvent) => void): Promise<ChatOutcome> => {
    requests.push(structuredClone(request));
    const turn = turns[n++];
    if (!turn) throw new Error(`O roteiro acabou na volta ${n}.`);
    for (const event of turn.events ?? []) onEvent(event as ChatEvent);
    if (turn.content) onEvent({ type: "content", text: turn.content });
    turn.during?.();
    const outcome: ChatOutcome & { cause?: FailCause } = {
      content: turn.content ?? "",
      reasoning: "",
      toolCalls: (turn.calls ?? []).map((c, i) => ({ id: `call-${n}-${i}`, name: c.name, arguments: JSON.stringify(c.args ?? {}) })),
      finishReason: turn.cause?.kind === "cutOff" ? "length" : "stop",
      promptTokens: turn.promptTokens ?? null,
      completionTokens: null,
      reasoningTokens: null,
      ttftMs: null,
      elapsedMs: 10,
      cancelled: turn.cancelled ?? false,
      costUsd: turn.costUsd ?? null,
      ...(turn.cause ? { cause: turn.cause } : {}),
    };
    return outcome;
  };

  return {
    requests,
    calls,
    port: {
      cloudChat: answer,
      chat: (request, onEvent) => answer(request as unknown as CloudChatRequest, onEvent),
      cancelChat: async () => undefined,
      mcpStart: async (spec: McpSpec) => {
        running.add(spec.id);
        return { tools: tools[spec.id] ?? [], instructions: null, serverName: spec.id, serverVersion: "1", ms: 1, firstRun: false };
      },
      mcpRunning: async () => [...running],
      mcpStop: async (id: string) => {
        running.delete(id);
      },
      mcpCall: async (id: string, name: string, args: Record<string, unknown>) => {
        calls.push({ id, name, args });
        return result(name, args);
      },
    },
  };
}
