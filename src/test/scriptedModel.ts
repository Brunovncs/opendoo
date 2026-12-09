import type { ChatEvent, ChatOutcome, CloudChatRequest, McpCallResult, McpSpec, McpTool } from "@/agent/bridge";
import type { FailCause, RetryingEvent } from "@/agent/failure";
import type { ModelPort } from "@/agent/port";

export interface Turn {
  content?: string;
  calls?: { name: string; args?: Record<string, unknown> }[];
  cause?: FailCause;
  events?: (ChatEvent | RetryingEvent)[];
  costUsd?: number;
  promptTokens?: number;
  during?: () => void;
  cancelled?: boolean;
}

export interface Script {
  port: Partial<ModelPort>;
  requests: CloudChatRequest[];
  calls: { id: string; name: string; args: Record<string, unknown> }[];
}

/** Entra no lugar do Rust pelo `setPort` (src/agent/port.ts), sem `vi.mock`. */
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
      nodePrepare: async () => undefined,
      mcpCached: async () => true,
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
