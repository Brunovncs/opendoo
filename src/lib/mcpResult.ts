export interface McpResultLike {
  content?: { type: string; text?: string }[];
  structuredContent?: unknown;
  isError?: boolean;
}

export function parseOr(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/** `text` vai para o modelo; `value` é o que os blocos leem. */
export function decodeMcpResult(result: McpResultLike): { text: string; value: unknown } {
  const joined = (result.content ?? [])
    .map(c => (c.type === "text" ? (c.text ?? "") : `[${c.type}]`))
    .join("\n")
    .trim();
  const structured = result.structuredContent;
  const text = joined || (structured !== undefined ? JSON.stringify(structured) : "");
  const parsed = parseOr(text);
  return { text, value: typeof parsed === "string" && structured !== undefined ? structured : parsed };
}

/** Abre o envelope do MCP quando vier nele. `null`: não é JSON. */
export function decodeMcpOutput(output: string): unknown {
  const parsed = parseOr(output);
  if (typeof parsed === "string") return null;
  const content = (parsed as { content?: unknown } | null)?.content;
  if (!Array.isArray(content)) return parsed;
  const inner = parseOr(content.map(c => (c && typeof c === "object" && typeof (c as { text?: unknown }).text === "string" ? (c as { text: string }).text : "")).join("\n"));
  return typeof inner === "string" ? parsed : inner;
}
