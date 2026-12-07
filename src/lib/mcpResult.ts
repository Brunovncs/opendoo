/** O resultado de `tools/call` de um MCP, como o Rust repassa (src/agent/bridge.ts, `McpCallResult`). */
export interface McpResultLike {
  content?: { type: string; text?: string }[];
  structuredContent?: unknown;
  isError?: boolean;
}

/** O JSON de um texto, ou o próprio texto quando não é JSON. */
export function parseOr(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/**
 * O resultado de um MCP em duas formas, um jeito só para a IA local, o bloco de escolha e os agentes:
 *
 * - `text`: o que vai para o modelo. As partes de texto juntas por linha (o que não é texto vira `[tipo]`, como
 *   `[image]`); sem texto nenhum, o `structuredContent` em JSON.
 * - `value`: o que os blocos leem. O JSON do texto; se o texto não for JSON, o `structuredContent` (quando houver)
 *   ou o próprio texto.
 */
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

/**
 * A saída de uma ferramenta que um agente repassou como texto: o JSON dela, aberto do envelope do MCP
 * (`{ content: [{ type: "text", text }] }`) quando ela vier nele. `null`: não é JSON.
 */
export function decodeMcpOutput(output: string): unknown {
  const parsed = parseOr(output);
  if (typeof parsed === "string") return null;
  const content = (parsed as { content?: unknown } | null)?.content;
  if (!Array.isArray(content)) return parsed;
  const inner = parseOr(content.map(c => (c && typeof c === "object" && typeof (c as { text?: unknown }).text === "string" ? (c as { text: string }).text : "")).join("\n"));
  return typeof inner === "string" ? parsed : inner;
}
