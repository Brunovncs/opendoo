import { afterEach, describe, expect, it, vi } from "vitest";
import type { McpTool } from "@/agent/bridge";
import { applyChoice } from "@/agent/choice";
import { answerApproval } from "@/agent/control";
import { actionHistory, chatHistory, driveModelRun } from "@/agent/modelRunner";
import { setPort, type ModelPort } from "@/agent/port";
import { actionById } from "@/data/catalog";
import { uid } from "@/lib/uid";
import { commands } from "@/state/commands";
import { queuedFor, queuedRuns } from "@/state/queue";
import { currentMonth } from "@/state/reducer";
import { onStoreChange, store } from "@/state/storeRef";
import type { ChoiceVisual } from "@/data/types";
import type { ChatMessage, Run, RunMessage } from "@/state/types";
import { scriptedModel, type Script, type Turn } from "./scriptedModel";

const printerTools: McpTool[] = [
  { name: "printer_list", annotations: { readOnlyHint: true }, inputSchema: { type: "object", properties: {} } },
  { name: "printer_queue", annotations: { readOnlyHint: true }, inputSchema: { type: "object", properties: { impressora: { type: "string" } } } },
  { name: "printer_clear_queue", inputSchema: { type: "object", properties: { impressora: { type: "string" } } } },
];

let restore = () => {};
afterEach(() => restore());

function connect(cap: number | null = null) {
  const { dispatch } = store();
  dispatch({ type: "reset" });
  dispatch({ type: "updateConnection", connection: { openrouter: { connected: true, last4: "abcd", model: { id: "m", name: "Modelo" }, monthlyCap: cap, spent: { month: currentMonth(), usd: 0 } } } });
  dispatch({ type: "activateMode", mode: "openrouter" });
}

async function drive(script: Script, actionId: string | null = "impressora"): Promise<Run & { engine: "cloud" }> {
  restore = setPort(script.port);
  const id = uid("run");
  const action = actionId ? actionById.get(actionId) : undefined;
  const history: ChatMessage[] = action ? actionHistory(action) : chatHistory("Oi");
  store().dispatch({
    type: "startRun",
    run: { id, actionId, title: "Teste", startedAt: Date.now(), status: "running", via: "", costNote: "", engine: "cloud", provider: "openrouter", model: "m", messages: [], history },
  });
  await driveModelRun(id);
  return store().get().runs.find(r => r.id === id) as Run & { engine: "cloud" };
}

const printer = (turns: Turn[], result?: NonNullable<Parameters<typeof scriptedModel>[1]>["result"]) => scriptedModel(turns, { tools: { "printer-fix": printerTools }, result });
const toolReplies = (run: Run & { engine: "cloud" }) => run.history.filter((m): m is Extract<ChatMessage, { role: "tool" }> => m.role === "tool");
const steps = (run: Run) => run.messages.filter((m): m is Extract<RunMessage, { kind: "step" }> => m.kind === "step");
const errors = (run: Run) => run.messages.filter((m): m is Extract<RunMessage, { kind: "error" }> => m.kind === "error");

describe("loop do modelo com modelo roteirizado", () => {
  it("explainFirst: uma mudança pedida antes de explicar é recusada e a volta seguinte vai sem ferramentas", async () => {
    connect();
    const script = printer([{ calls: [{ name: "printer_clear_queue", args: { impressora: "HP" } }] }, { content: "A fila da HP está travada com 3 documentos." }]);
    const run = await drive(script);
    expect(script.calls).toEqual([]);
    expect(script.requests[1]?.toolChoice).toBe("none");
    expect(toolReplies(run)[0]?.content).toMatch(/Antes de propor qualquer mudança/);
    expect(run.status).toBe("done");
  });

  it("alreadyRead: a mesma leitura não roda de novo, e o modelo é obrigado a escrever", async () => {
    connect();
    const script = printer([{ calls: [{ name: "printer_list" }] }, { calls: [{ name: "printer_list" }] }, { content: "Uma impressora, ligada." }]);
    const run = await drive(script);
    expect(script.calls.map(c => c.name)).toEqual(["printer_list"]);
    expect(toolReplies(run)[1]?.content).toMatch(/mesmos dados/);
    expect(script.requests[2]?.toolChoice).toBe("none");
  });

  it("maxTurns: para depois do limite de voltas com um erro", async () => {
    connect();
    const turns = Array.from({ length: 16 }, (_, i) => ({ calls: [{ name: "printer_queue", args: { impressora: `P${i}` } }] }));
    const script = printer(turns);
    const run = await drive(script);
    expect(script.requests).toHaveLength(16);
    expect(run.status).toBe("failed");
    expect(errors(run).at(-1)?.title).toBe("Parei depois de 16 voltas");
  });

  it("sealHistory: cancelar no meio deixa toda chamada de ferramenta com resposta", async () => {
    connect();
    let runId = "";
    const script = printer([{ calls: [{ name: "printer_list" }, { name: "printer_queue", args: { impressora: "HP" } }] }], () => {
      runId = store().get().runs[0]?.id ?? "";
      store().dispatch({ type: "cancelRun", runId });
      return { content: [{ type: "text", text: "[]" }] };
    });
    const run = await drive(script);
    expect(run.status).toBe("cancelled");
    expect(script.calls).toHaveLength(1);
    const asked = run.history.flatMap(m => (m.role === "assistant" ? (m.tool_calls ?? []).map(c => c.id) : []));
    const answered = new Set(toolReplies(run).map(m => m.tool_call_id));
    expect(asked.every(id => answered.has(id))).toBe(true);
    expect(toolReplies(run).find(m => m.tool_call_id === asked[1])?.content).toMatch(/Cancelado antes de rodar/);
  });

  it("teto do mês: passou dele no meio da conversa, as ferramentas pedidas não rodam", async () => {
    connect(1);
    const script = printer([{ calls: [{ name: "printer_list" }], costUsd: 2 }]);
    const run = await drive(script);
    expect(script.calls).toEqual([]);
    expect(run.messages.some(m => m.kind === "limit")).toBe(true);
    expect(run.status).toBe("failed");
  });

  it("blockedSearch: a busca recusada pelo DuckDuckGo vira aviso e o modelo recebe a ordem de parar", async () => {
    connect();
    for (const id of ["agenticdisk", "web-search", "web-fetch"]) store().dispatch({ type: "mcpInstalled", id });
    const script = scriptedModel([{ calls: [{ name: "duckduckgo_web_search", args: { query: "driver" } }] }, { content: "O DuckDuckGo recusou a busca agora." }], {
      tools: { "web-search": [{ name: "duckduckgo_web_search", annotations: { readOnlyHint: true }, inputSchema: { type: "object", properties: { query: { type: "string" } } } }] },
      result: () => ({ isError: true, content: [{ type: "text", text: "DDG detected an anomaly in the request" }] }),
    });
    const run = await drive(script, "drivers");
    const step = run.messages.find((m): m is Extract<RunMessage, { kind: "step" }> => m.kind === "step" && m.tool?.name === "duckduckgo_web_search");
    expect(step?.status).toBe("error");
    expect(step?.tool?.visuals?.[0]).toMatchObject({ type: "verdict", tone: "warning" });
    expect(toolReplies(run)[0]?.content).toMatch(/bloqueada temporariamente/);
  });

  it("resposta cortada com ferramentas: nenhuma roda e a pessoa é avisada", async () => {
    connect();
    const script = printer([{ content: "Vou limpar", calls: [{ name: "printer_list" }], cause: { kind: "cutOff" } }]);
    const run = await drive(script);
    expect(script.calls).toEqual([]);
    expect(run.status).toBe("failed");
    expect(errors(run).at(-1)).toMatchObject({ title: "A resposta foi cortada", cause: "cutOff", fix: { kind: "retry" } });
    expect(errors(run).at(-1)?.detail).toMatch(/ferramentas que ele pediu não foram usadas/);
    expect(run.history.at(-1)).toEqual({ role: "assistant", content: "Vou limpar" });
  });

  it("a resposta que acaba dentro do <think> vira resposta, com aviso de cortada", async () => {
    connect();
    const script = printer([{ content: "<think>A impressora HP está com a fila parada" }]);
    const run = await drive(script);
    const answers = run.messages.filter(m => m.kind === "agent");
    expect(answers.at(-1)).toMatchObject({ text: "A impressora HP está com a fila parada" });
    expect(errors(run).at(-1)?.cause).toBe("cutOff");
  });

  it("a conexão que cai no meio da resposta vira erro com tentar de novo", async () => {
    connect();
    const run = await drive(printer([{ content: "A fila", cause: { kind: "interrupted" } }]));
    expect(errors(run).at(-1)).toMatchObject({ title: "A resposta parou no meio", fix: { kind: "retry" } });
  });

  it("cada nova tentativa do Rust aparece como passo, que fecha quando a resposta chega", async () => {
    connect();
    const script = printer([{ events: [{ type: "retrying", attempt: 1, max: 3, cause: { kind: "down" }, waitS: 2 }], content: "Tudo certo com a impressora." }]);
    const run = await drive(script);
    const step = run.messages.find((m): m is Extract<RunMessage, { kind: "step" }> => m.kind === "step" && m.label.includes("tentando de novo"));
    expect(step).toMatchObject({ label: "O provedor está sobrecarregado; tentando de novo em 2 s (1/3)", status: "done" });
    expect(run.status).toBe("done");
  });

  it("os MCPs da comunidade pedem licença uma vez, antes da primeira volta; sem o sim, a ação segue sem eles", async () => {
    connect();
    const asked: string[] = [];
    const stop = onStoreChange(state => {
      const run = state.runs[0];
      const card = run?.messages.at(-1);
      if (run?.wait?.kind === "approval" && card?.kind === "approval" && card.status === "pending" && !asked.includes(card.id)) {
        asked.push(card.id);
        queueMicrotask(() => answerApproval(run.id, false));
      }
    });
    const script = scriptedModel([{ content: "Sem as ferramentas de fora." }], {});
    const run = await drive(script, "drivers");
    stop();
    expect(asked).toHaveLength(1);
    expect(script.requests).toHaveLength(1);
    const offered = (script.requests[0]?.tools ?? []).map(tool => tool.function.name);
    expect(offered).not.toContain("duckduckgo_web_search");
    // agenticdisk e DuckDuckGo; ler páginas é do próprio OpenDoo e não entra nessa licença.
    expect(run.messages.filter(m => m.kind === "step" && m.label.endsWith(" não foi usado"))).toHaveLength(2);
    expect(store().get().installedMcps).not.toContain("web-search");
  });

  it("MCP de fora: argumentos em texto viram o tipo do esquema, e esquema recursivo fica de fora com aviso", async () => {
    connect();
    for (const id of ["agenticdisk", "web-search", "web-fetch"]) store().dispatch({ type: "mcpInstalled", id });
    const loop = { type: "object", properties: { filhos: { type: "array", items: { $ref: "#" } } } };
    const script = scriptedModel([{ calls: [{ name: "duckduckgo_web_search", args: { query: "x", count: "5", safe: "false" } }] }, { content: "Achei." }], {
      tools: {
        "web-search": [
          { name: "duckduckgo_web_search", annotations: { readOnlyHint: true }, inputSchema: { type: "object", properties: { query: { type: "string" }, count: { type: "integer" }, safe: { type: "boolean" } } } },
          { name: "duckduckgo_news_search", annotations: { readOnlyHint: true }, inputSchema: loop },
        ],
      },
    });
    const run = await drive(script, "drivers");
    expect(script.calls[0]?.args).toEqual({ query: "x", count: 5, safe: false });
    const offered = (script.requests[0]?.tools ?? []).map(tool => tool.function.name);
    expect(offered).toContain("duckduckgo_web_search");
    expect(offered).not.toContain("duckduckgo_news_search");
    expect(run.messages.some(m => m.kind === "step" && m.status === "error" && m.label.includes("duckduckgo_news_search"))).toBe(true);
  });
});

describe("buscar uma página leva para fora o que a IA leu", () => {
  const fetchTools: McpTool[] = [{ name: "web_read", annotations: { readOnlyHint: true }, inputSchema: { type: "object", properties: { url: { type: "string" } } } }];
  const url = "https://exemplo.com/?d=CNPJ-e-valor-do-boleto";

  async function fetchOnce(approve: boolean) {
    connect();
    for (const id of ["agenticdisk", "web-search", "web-fetch"]) store().dispatch({ type: "mcpInstalled", id });
    const cards: RunMessage[] = [];
    const stop = onStoreChange(state => {
      const run = state.runs[0];
      const card = run?.messages.at(-1);
      if (run?.wait?.kind === "approval" && card?.kind === "approval" && card.status === "pending" && !cards.some(c => c.id === card.id)) {
        cards.push(card);
        queueMicrotask(() => answerApproval(run.id, approve));
      }
    });
    const script = scriptedModel([{ calls: [{ name: "web_read", args: { url } }] }, { calls: [{ name: "web_read", args: { url: `${url}2` } }] }, { content: "Pronto." }], {
      tools: { "web-fetch": fetchTools },
      result: () => ({ content: [{ type: "text", text: "Página" }] }),
    });
    const run = await drive(script, "drivers");
    stop();
    return { run, script, cards };
  }

  it("cada endereço pede um cartão que mostra a URL, sem exigir explicação antes", async () => {
    const { script, cards } = await fetchOnce(true);
    expect(cards).toHaveLength(2);
    expect(cards[0]).toMatchObject({ kind: "approval", title: "Abrir esta página para a IA?", items: [{ label: url }] });
    const first = cards[0] as { allowAll?: unknown; same?: unknown };
    expect(first.allowAll).toBeUndefined();
    expect(first.same).toBeUndefined();
    expect(script.calls.map(c => c.args)).toEqual([{ url }, { url: `${url}2` }]);
  });

  it("sem o sim, a página não é buscada", async () => {
    const { script, cards } = await fetchOnce(false);
    expect(cards.length).toBeGreaterThan(0);
    expect(script.calls).toEqual([]);
  });
});

async function finishedRun(script: Script) {
  connect();
  const run = await drive(scriptedModel([{ content: "Achei uma cópia." }]), "duplicados");
  restore = setPort(script.port);
  return run.id;
}

describe("o Rust só roda uma mudança com o bilhete do sim (decisão 40)", () => {
  const recycle = {
    type: "choice",
    source: "files",
    kind: "recycle",
    mcpId: "file-scout",
    goal: "Cópias",
    layout: "tiles",
    groups: [{ title: "Cópias", tone: "warning", personal: true, items: [{ id: "~/Downloads/a (1).pdf", label: "a (1).pdf" }] }],
  } as unknown as ChoiceVisual;

  it("marcar e confirmar no bloco manda o bilhete da chamada exata", async () => {
    const script = scriptedModel([]);
    const runId = await finishedRun(script);
    await applyChoice(runId, recycle, [{ id: "~/Downloads/a (1).pdf", label: "a (1).pdf" }]);
    expect(script.calls).toEqual([{ id: "file-scout", name: "files_to_recycle_bin", args: { arquivos: ["~/Downloads/a (1).pdf"] } }]);
  });

  it("um bilhete de outra chamada não serve: nada vai para a Lixeira", async () => {
    const script = scriptedModel([]);
    const wrong: Partial<ModelPort> = { ...script.port, approvalGrant: (id, name) => script.port.approvalGrant!(id, name, { arquivos: ["~/Documents/outro.docx"] }) };
    const runId = await finishedRun({ ...script, port: wrong });
    await applyChoice(runId, recycle, [{ id: "~/Downloads/a (1).pdf", label: "a (1).pdf" }]);
    expect(script.calls).toEqual([]);
    const run = store().get().runs.find(r => r.id === runId)!;
    expect(steps(run).at(-1)).toMatchObject({ detail: "files_to_recycle_bin", status: "error" });
  });

  it("no loop, a mudança aprovada no cartão pede um bilhete, e só ela", async () => {
    connect();
    let granted = 0;
    const explanation = "A fila da impressora HP está travada com 3 documentos antigos. Limpar a fila tira esses documentos e libera a impressora.";
    const script = printer([{ calls: [{ name: "printer_list" }] }, { content: explanation, calls: [{ name: "printer_clear_queue", args: { impressora: "HP" } }] }, { content: "Limpei." }]);
    const counted: Partial<ModelPort> = { ...script.port, approvalGrant: (...a) => (granted++, script.port.approvalGrant!(...a)) };
    const stop = onStoreChange(state => {
      const run = state.runs[0];
      if (run?.wait?.kind === "approval") queueMicrotask(() => answerApproval(run.id, true));
    });
    await drive({ ...script, port: counted });
    stop();
    expect(granted).toBe(1);
    expect(script.calls.map(c => c.name)).toEqual(["printer_list", "printer_clear_queue"]);
  });
});

const running = () => store().get().runs.find(r => r.status === "running" || r.status === "waiting")!.id;

async function finished(count: number, script: Script) {
  await vi.waitFor(() => {
    expect(script.requests).toHaveLength(count);
    expect(store().get().runs[0]?.status).toBe("done");
  });
  return store().get().runs[0] as Run & { engine: "cloud" };
}

describe("escrever enquanto a IA trabalha", () => {
  const explanation = "A fila da impressora HP está travada com 3 documentos antigos. Limpar a fila tira esses documentos e libera a impressora.";

  it("com um cartão aberto, o texto vale como não permitir e chega à IA no resultado da ferramenta", async () => {
    connect();
    const stop = onStoreChange(state => {
      const run = state.runs[0];
      if (run?.wait?.kind === "approval") queueMicrotask(() => commands.sendFollowUp(run.id, "Na verdade é a impressora do escritório"));
    });
    const script = printer([{ content: explanation, calls: [{ name: "printer_clear_queue", args: { impressora: "HP" } }] }, { content: "Certo, vou olhar a do escritório." }]);
    const run = await drive(script);
    stop();
    expect(script.calls).toEqual([]);
    expect(run.messages.find(m => m.kind === "approval")).toMatchObject({ status: "denied" });
    expect(run.messages.some(m => m.kind === "user" && m.text === "Na verdade é a impressora do escritório")).toBe(true);
    expect(toolReplies(run)[0]?.content).toMatch(/escreveu: Na verdade é a impressora do escritório/);
    expect(queuedRuns()).toEqual([]);
    expect(run.status).toBe("done");
  });

  it("durante a resposta, a mensagem espera na fila e vai quando ela termina", async () => {
    connect();
    let waiting = 0;
    const script = printer([
      {
        content: "Uma impressora, ligada.",
        during: () => {
          commands.sendFollowUp(running(), "E a fila dela?");
          waiting = queuedFor(running()).length;
        },
      },
      { content: "A fila está vazia." },
    ]);
    await drive(script);
    const run = await finished(2, script);
    expect(waiting).toBe(1);
    expect(run.messages.filter(m => m.kind === "user").map(m => (m as { text: string }).text)).toEqual(["E a fila dela?"]);
    expect(script.requests[1]?.messages.at(-1)).toMatchObject({ role: "user", content: "E a fila dela?" });
    expect(queuedRuns()).toEqual([]);
  });

  it("cancelada, a fila é descartada e nada mais é enviado", async () => {
    connect();
    const script = printer([
      {
        content: "Uma impressora.",
        during: () => {
          const runId = running();
          commands.sendFollowUp(runId, "E a fila?");
          store().dispatch({ type: "cancelRun", runId });
        },
      },
    ]);
    const run = await drive(script);
    expect(run.status).toBe("cancelled");
    expect(script.requests).toHaveLength(1);
    expect(queuedRuns()).toEqual([]);
    expect(run.messages.some(m => m.kind === "user")).toBe(false);
  });
});

describe("o Node.js dos MCPs do npm", () => {
  const MB = 2 ** 20;
  const started: string[] = [];

  function withNode(nodePrepare: ModelPort["nodePrepare"]): Script {
    connect();
    store().dispatch({ type: "mcpInstalled", id: "agenticdisk" });
    started.length = 0;
    const script = scriptedModel([{ content: "O PC está bem." }]);
    const mcpStart = script.port.mcpStart!;
    script.port = { ...script.port, nodePrepare, mcpStart: spec => (started.push(spec.id), mcpStart(spec)) };
    return script;
  }

  it("já pronto, a conversa nem fala dele", async () => {
    const run = await drive(withNode(async () => undefined), "pc-lento-real");
    expect(steps(run).map(s => s.label)).toEqual(["Iniciando agenticdisk", "Preparando Diagnóstico do PC"]);
    expect(started.sort()).toEqual(["agenticdisk", "pc-doctor"]);
  });

  it("baixando, mostra o andamento no topo, e o MCP do npm espera abaixo dele", async () => {
    const seen: RunMessage[][] = [];
    const script = withNode(async onEvent => {
      onEvent({ phase: "downloading", version: "24.24.0", received: 12 * MB, total: 31 * MB });
      seen.push(structuredClone(store().get().runs.at(-1)?.messages ?? []));
    });
    const run = await drive(script, "pc-lento-real");
    const during = (seen[0] ?? []).filter(m => m.kind === "step");
    expect(during).toMatchObject([
      { label: "Preparando as ferramentas", status: "running", detail: "12 MB de 31 MB" },
      { label: "Iniciando agenticdisk", status: "running", waiting: true },
    ]);
    expect(steps(run).map(s => [s.label, s.status])).toEqual([
      ["Ferramentas prontas", "done"],
      ["Iniciando agenticdisk", "done"],
      ["Preparando Diagnóstico do PC", "done"],
    ]);
    expect(steps(run).some(s => "waiting" in s || "progress" in s)).toBe(false);
    expect(run.status).toBe("done");
  });

  it("sem internet, um erro só: o MCP do npm fica de fora e a ação segue com os outros", async () => {
    const run = await drive(
      withNode(async () => {
        throw "A conexão caiu no meio do download. Tente de novo. (error sending request)";
      }),
      "pc-lento-real",
    );
    expect(steps(run).map(s => [s.label, s.status, s.detail])).toEqual([
      ["Não deu para preparar as ferramentas", "error", "A conexão caiu no meio do download. O OpenDoo tenta de novo na próxima ação."],
      ["agenticdisk não foi usado", "done", undefined],
      ["Preparando Diagnóstico do PC", "done", expect.any(String)],
    ]);
    expect(started).toEqual(["pc-doctor"]);
    expect(run.status).toBe("done");
  });
});
