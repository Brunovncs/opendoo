import { agentById, agentName, type AgentInfo } from "@/data/agents";
import { actionById, mcpById, mcpsOf } from "@/data/catalog";
import type { Action, Mcp } from "@/data/types";
import { allLangs, lang, texts } from "@/i18n";
import { decodeMcpOutput } from "@/lib/mcpResult";
import { uid } from "@/lib/uid";
import { isActive } from "@/state/runMachine";
import { store } from "@/state/storeRef";
import type { AgentRunState, ApprovalScope, RunMessage, ToolTrace } from "@/state/types";
import { mcpVisuals, recognizeShape } from "./visuals/fromTools";
import { agentRun, agentUsage, answerAgentPermission, type AgentEvent, type AgentOutcome, type AgentToolKind } from "./bridge";
import { addTurnStats, alive, append, askApproval, askCommunityConsent, askInput, askText, errorEntry, runLoop, runOf, save, takeTyped, trackStats, trust, trustOf, update, type Control } from "./control";
import { cleanSearch, isInternalRead, isTechnicalError } from "./agentSteps";
import { causeOf } from "./failure";
import { withHandoff } from "./handoff";
import { mcpSpec } from "./mcps";
import { agentPrompt, pastedText } from "./prompts";
import { parseProposal } from "./proposal";
import { TranscriptWriter } from "./transcript";

const t = texts({
  en: {
    noAgent: "This AI is no longer in OpenDoo.",
    signInAgain: "Sign in again",
    noAction: "This action no longer exists in OpenDoo.",
    failed: (name: string) => `${name} couldn't continue`,
    aiFailed: "The AI couldn't continue",
    notUsed: (name: string) => `${name} wasn't used`,
    noPassword: "All right, I didn't check any password. Whenever you want, just run it again.",
    hibpFailed: (error: string | undefined) => `The Have I Been Pwned check failed: ${error ?? "no response"}.`,
    hibpCount: (count: number) => `OpenDoo checked the password on Have I Been Pwned using k-anonymity. It appeared ${count} times in known data leaks.`,
    hibpRules: (result: string) => `${result} You did not receive the password and must not ask for it. Explain the result and what the person should do.`,
    wants: (name: string, what: string) => `${name} wants to ${what}`,
    scopeEdit: "change files",
    scopeDelete: "delete files",
    scopeMove: "move files",
    scopeFetch: "open web pages",
    scopeCommand: (command: string) => `run the command ${command}`,
    scopeTool: (tool: string) => `use the tool ${tool}`,
    verbExecute: "run a command",
    verbEdit: "change a file",
    verbDelete: "delete a file",
    verbMove: "move a file",
    verbFetch: "open a page",
    verbTool: "use a tool",
    verbRead: "read a file",
    verbSearch: "search the web",
    noAnswer: "didn't respond",
    failedPlain: "didn't work",
    changesTitle: (n: number) => (n === 1 ? "Make this change?" : `Make these ${n} changes?`),
    needsPermission: (name: string) => `${name} needs your permission to continue`,
    ifAllowed: (name: string, listed: boolean) => `${name} does only ${listed ? "what's on the list" : "this"} and then tells you how it went.`,
    nothingChanged: "All right, I didn't change anything. If you want something else, just ask.",
    confirmed: (list: string) => `The person confirmed in OpenDoo. You may do it now, exactly this and nothing more:\n${list}\n\nThen say in a few sentences what was done and whether everything went well.`,
    blocked: "Blocked: needs your permission",
    denied: "You didn't allow it",
    write: (target: string) => `Write ${target}`,
    use: (target: string) => `Use ${target}`,
    runCommand: "Run a command on the computer",
    changeFile: "Change a file",
    useTool: (tool: string) => `Use the tool ${tool}`,
    kindCommand: "Command",
    kindFile: "File",
    kindRead: "Read",
    kindSearch: "Search",
    kindPage: "Page",
  },
  "pt-BR": {
    noAgent: "Esta IA não está mais no OpenDoo.",
    signInAgain: "Entrar de novo",
    noAction: "Esta ação não existe mais no OpenDoo.",
    failed: (name: string) => `O ${name} não conseguiu continuar`,
    aiFailed: "A IA não conseguiu continuar",
    notUsed: (name: string) => `${name} não foi usado`,
    noPassword: "Tudo bem, não conferi nenhuma senha. Quando quiser, é só rodar de novo.",
    hibpFailed: (error: string | undefined) => `A consulta ao Have I Been Pwned falhou: ${error ?? "sem resposta"}.`,
    hibpCount: (count: number) => `O OpenDoo conferiu a senha no Have I Been Pwned por k-anonimato. Ela apareceu ${count} vezes em vazamentos conhecidos.`,
    hibpRules: (result: string) => `${result} Você não recebeu a senha e não deve pedi-la. Explique o resultado e o que a pessoa deve fazer.`,
    wants: (name: string, what: string) => `O ${name} quer ${what}`,
    scopeEdit: "mudar arquivos",
    scopeDelete: "apagar arquivos",
    scopeMove: "mover arquivos",
    scopeFetch: "abrir páginas da internet",
    scopeCommand: (command: string) => `rodar o comando ${command}`,
    scopeTool: (tool: string) => `usar a ferramenta ${tool}`,
    verbExecute: "rodar um comando",
    verbEdit: "mudar um arquivo",
    verbDelete: "apagar um arquivo",
    verbMove: "mover um arquivo",
    verbFetch: "abrir uma página",
    verbTool: "usar uma ferramenta",
    verbRead: "ler um arquivo",
    verbSearch: "pesquisar na web",
    noAnswer: "não respondeu",
    failedPlain: "não deu certo",
    changesTitle: (n: number) => `Fazer ${n === 1 ? "esta mudança" : `estas ${n} mudanças`}?`,
    needsPermission: (name: string) => `O ${name} precisa da sua permissão para continuar`,
    ifAllowed: (name: string, listed: boolean) => `O ${name} faz só ${listed ? "o que está na lista" : "isso"} e depois conta como foi.`,
    nothingChanged: "Tudo bem, não mudei nada. Se quiser outra coisa, é só pedir.",
    confirmed: (list: string) => `A pessoa confirmou no OpenDoo. Pode fazer agora, exatamente isto e nada além:\n${list}\n\nDepois diga em poucas frases o que foi feito e se deu tudo certo.`,
    blocked: "Barrado: precisa da sua permissão",
    denied: "Você não permitiu",
    write: (target: string) => `Gravar ${target}`,
    use: (target: string) => `Usar ${target}`,
    runCommand: "Rodar um comando no computador",
    changeFile: "Mudar um arquivo",
    useTool: (tool: string) => `Usar a ferramenta ${tool}`,
    kindCommand: "Comando",
    kindFile: "Arquivo",
    kindRead: "Leitura",
    kindSearch: "Busca",
    kindPage: "Página",
  },
  es: {
    noAgent: "Esta IA ya no está en OpenDoo.",
    signInAgain: "Iniciar sesión de nuevo",
    noAction: "Esta acción ya no existe en OpenDoo.",
    failed: (name: string) => `${name} no pudo continuar`,
    aiFailed: "La IA no pudo continuar",
    notUsed: (name: string) => `${name} no se usó`,
    noPassword: "Está bien, no revisé ninguna contraseña. Cuando quieras, solo vuelve a ejecutarla.",
    hibpFailed: (error: string | undefined) => `La consulta a Have I Been Pwned falló: ${error ?? "sin respuesta"}.`,
    hibpCount: (count: number) => `OpenDoo revisó la contraseña en Have I Been Pwned con k-anonimato. Apareció ${count} veces en filtraciones conocidas.`,
    hibpRules: (result: string) => `${result} No recibiste la contraseña y no debes pedirla. Explica el resultado y lo que la persona debe hacer.`,
    wants: (name: string, what: string) => `${name} quiere ${what}`,
    scopeEdit: "cambiar archivos",
    scopeDelete: "borrar archivos",
    scopeMove: "mover archivos",
    scopeFetch: "abrir páginas de internet",
    scopeCommand: (command: string) => `ejecutar el comando ${command}`,
    scopeTool: (tool: string) => `usar la herramienta ${tool}`,
    verbExecute: "ejecutar un comando",
    verbEdit: "cambiar un archivo",
    verbDelete: "borrar un archivo",
    verbMove: "mover un archivo",
    verbFetch: "abrir una página",
    verbTool: "usar una herramienta",
    verbRead: "leer un archivo",
    verbSearch: "buscar en la web",
    noAnswer: "no respondió",
    failedPlain: "no funcionó",
    changesTitle: (n: number) => (n === 1 ? "¿Hacer este cambio?" : `¿Hacer estos ${n} cambios?`),
    needsPermission: (name: string) => `${name} necesita tu permiso para continuar`,
    ifAllowed: (name: string, listed: boolean) => `${name} hace solo ${listed ? "lo que está en la lista" : "eso"} y después cuenta cómo le fue.`,
    nothingChanged: "Está bien, no cambié nada. Si quieres otra cosa, solo pídela.",
    confirmed: (list: string) => `La persona confirmó en OpenDoo. Puedes hacerlo ahora, exactamente esto y nada más:\n${list}\n\nDespués di en pocas frases qué se hizo y si todo salió bien.`,
    blocked: "Bloqueado: necesita tu permiso",
    denied: "No lo permitiste",
    write: (target: string) => `Guardar ${target}`,
    use: (target: string) => `Usar ${target}`,
    runCommand: "Ejecutar un comando en la computadora",
    changeFile: "Cambiar un archivo",
    useTool: (tool: string) => `Usar la herramienta ${tool}`,
    kindCommand: "Comando",
    kindFile: "Archivo",
    kindRead: "Lectura",
    kindSearch: "Búsqueda",
    kindPage: "Página",
  },
});

/**
 * Uma execução num agente instalado (Antigravity, Claude Code, Codex...). O agente roda o próprio loop com as
 * próprias ferramentas; o OpenDoo entrega a tarefa, mostra cada passo e pede a confirmação da pessoa:
 *
 * - ACP (Antigravity, Copilot, OpenCode, Cursor): cada comando ou mudança chega como pedido e vira um cartão.
 * - Claude Code: o que não é leitura é barrado pelo próprio Claude Code. No fim, o OpenDoo pede a confirmação e
 *   retoma a sessão com a permissão dada.
 * - Codex: o sandbox fica sempre só de leitura. Se precisar mudar algo, propõe; confirmado, volta com as ferramentas
 *   de escrita dos MCPs ligadas (os comandos do próprio Codex continuam sem poder gravar).
 *
 * Em qualquer agente, quando a resposta termina com "## Mudanças propostas" (ou o título no idioma do app), a lista
 * vira um pedido de confirmação.
 */

/** Uma conversa com um agente não passa disso em voltas de confirmação: evita um laço de pedidos. */
const MAX_CONFIRM_ROUNDS = 5;

export type AgentTurn = { kind: "action" } | { kind: "text"; text: string };

export async function driveAgentRun(runId: string, first: AgentTurn): Promise<void> {
  const run = runOf(runId);
  if (run?.engine !== "agent" || !isActive(run.status)) return;
  const info = agentById.get(run.agent.id);
  const name = agentName(run.agent.id);
  const { stats, snapshot } = trackStats(run.stats, run.agent.model ? `${name} · ${run.agent.model}` : name);
  let state: AgentRunState = { ...run.agent };
  let persist: (() => void) | null = null;

  await runLoop(
    runId,
    info ? t().failed(info.name) : t().aiFailed,
    async control => {
      persist = () => save(control, { stats: snapshot(), agent: { ...state } });
      if (!info) throw new Error(t().noAgent);
      const action = run.actionId ? actionById.get(run.actionId) : undefined;
      if (first.kind === "action" && !action) throw new Error(t().noAction);
      const provided = action ? await communityConsent(control, mcpsOf(action)) : [];
      let prompt: string | null = null;
      if (first.kind === "text") prompt = first.text;
      else if (action && alive(control)) prompt = await actionPrompt(control, action, provided);
      for (let round = 0; prompt !== null && round < MAX_CONFIRM_ROUNDS && alive(control); round++) {
        // A sessão anterior se perdeu numa volta passada: esta leva o histórico da conversa, uma vez.
        const sent = state.lost ? withHandoff(earlier(runId), prompt) : prompt;
        const resumed = Boolean(state.session);
        const result = await runTurn(control, info, state, sent, provided);
        addTurnStats(stats, { ms: result.outcome.ms, promptTokens: result.outcome.inputTokens, completionTokens: result.outcome.outputTokens });
        state = { ...state, session: result.outcome.session ?? state.session, lost: resumed && result.outcome.sessionLost ? true : undefined };
        persist?.();
        if (!alive(control) || result.outcome.cancelled) break;
        if (result.outcome.signInAgain) {
          expireSignIn(info);
          append(runId, { id: uid("limit"), kind: "limit", title: t().failed(info.name), detail: result.outcome.error ?? "", cta: "connect", ctaLabel: t().signInAgain });
          return "fail";
        }
        if (result.outcome.error) {
          const cause = causeOf(result.outcome);
          if (cause?.kind === "usageLimit") await refreshLimits(info);
          append(runId, errorEntry(runId, t().failed(info.name), result.outcome.error, cause));
          return "fail";
        }
        const next = await afterTurn(control, info, state, result, provided);
        state = next.state;
        prompt = next.prompt;
        persist?.();
      }
      return "finish";
    },
    { settle: () => persist?.() },
  );
}

/** As mensagens de antes da volta atual: sem a mensagem nova da pessoa, que já vai no próprio pedido. */
function earlier(runId: string): RunMessage[] {
  const messages = runOf(runId)?.messages ?? [];
  return messages.at(-1)?.kind === "user" ? messages.slice(0, -1) : messages;
}

/**
 * O agente recusou o login guardado. A conferência do programa (`codex login status`) pode continuar dizendo que está
 * conectado, então a marca `expired` segura a conexão desligada até a pessoa entrar de novo pelo OpenDoo.
 */
function expireSignIn(info: AgentInfo) {
  const { get, dispatch } = store();
  const ext = get().connection.external;
  if (ext.agent !== info.id) return;
  dispatch({ type: "updateConnection", connection: { external: { ...ext, connected: false, expired: info.id } } });
}

/**
 * Os MCPs da ação, entregues ao agente. Os da comunidade passam pela mesma pergunta do loop do modelo; o "sim" fica
 * guardado como instalado, que é o que o loop do modelo confere para não perguntar de novo. Sem o "sim", o agente
 * segue sem eles.
 */
async function communityConsent(control: Control, provided: Mcp[]): Promise<Mcp[]> {
  const installed = store().get().installedMcps;
  const unknown = provided.filter(mcp => !mcp.verified && !installed.includes(mcp.id));
  if (!unknown.length) return provided;
  const approved = await askCommunityConsent(control, unknown);
  if (!alive(control)) return [];
  if (approved) {
    for (const mcp of unknown) store().dispatch({ type: "mcpInstalled", id: mcp.id });
    return provided;
  }
  for (const mcp of unknown) append(control.runId, { id: uid("step"), kind: "step", label: t().notUsed(mcp.name), status: "done" });
  return provided.filter(mcp => !unknown.includes(mcp));
}

/**
 * O prompt da ação. Um texto que a ação pede (link, mensagem suspeita) entra marcado como dado. Uma senha nunca vai
 * para o agente: o OpenDoo confere no Have I Been Pwned (só os 5 primeiros caracteres do hash saem do computador) e
 * entrega só o resultado.
 */
async function actionPrompt(control: Control, action: Action, provided: Mcp[]): Promise<string | null> {
  const field = action.input;
  if (!field) return agentPrompt(action, provided);
  if (field.kind === "secret") {
    const answer = await askInput(control, field);
    if (!alive(control)) return null;
    if (!answer) return stop(control, t().noPassword);
    const result = answer.count === undefined ? t().hibpFailed(answer.error) : t().hibpCount(answer.count);
    return agentPrompt(action, provided, t().hibpRules(result));
  }
  const text = await askText(control, field);
  if (!text) return null;
  return agentPrompt(action, provided, pastedText(field.label, text, "person"));
}

function stop(control: Control, text: string): null {
  append(control.runId, { id: uid("agent"), kind: "agent", text });
  return null;
}

interface TurnResult {
  outcome: AgentOutcome;
  /** Tudo o que o agente escreveu nesta volta. */
  text: string;
  /** O que o Claude Code barrou por falta de permissão. */
  denied: { tool: string; detail: string }[];
}

/** Uma volta no agente: manda o prompt e transforma cada evento em mensagem, passo ou pedido de confirmação. */
async function runTurn(control: Control, info: AgentInfo, state: AgentRunState, prompt: string, provided: Mcp[]): Promise<TurnResult> {
  const { runId } = control;
  const view = new TurnView(runId);
  const denied: TurnResult["denied"] = [];
  const pending: Promise<void>[] = [];

  const onEvent = (event: AgentEvent) => {
    if (!alive(control)) return;
    switch (event.type) {
      case "session":
        save(control, { agent: { ...state, session: event.id } });
        break;
      case "text":
        view.text(event.text);
        break;
      case "thought":
        view.thought(event.text);
        break;
      case "tool":
        view.tool(event.id, event.title, event.kind, event.status, event.status === "failed" ? friendlyFailure(event.detail, event.kind) : null, mcpTrace(event.name, event.output));
        break;
      case "permission":
        view.pause();
        pending.push(permission(control, info, event, provided));
        break;
      case "denied":
        denied.push({ tool: event.tool, detail: event.detail });
        break;
      case "limits":
        noteLimits(info, event);
        break;
      case "notice":
        view.note(event.text);
        break;
    }
  };

  const outcome = await agentRun(
    {
      runId,
      agent: info.id,
      prompt,
      session: state.session ?? null,
      mcps: provided.map(mcpSpec),
      grant: [...readOnlyGrants(provided), ...(state.grant ?? [])],
      elevated: state.elevated ?? false,
      model: state.model ?? null,
    },
    onEvent,
  );
  await Promise.all(pending);
  view.finish(outcome.text);
  return { outcome, text: view.written || outcome.text, denied };
}

/**
 * As ferramentas de leitura dos MCPs entregues, liberadas no Claude Code sem perguntar. Só a lista `readOnly` do
 * catálogo: a `offer` também tem ferramentas que mudam algo (mover, criar pasta).
 */
function readOnlyGrants(provided: Mcp[]): string[] {
  return provided.flatMap(m => (m.readOnly ?? []).map(tool => `mcp__${m.id}__${tool}`));
}

/** As ferramentas que mudam algo nos MCPs entregues: liberadas no Claude Code quando a pessoa confirma a lista. */
function writeGrants(provided: Mcp[]): string[] {
  return provided.flatMap(m => (m.runtime.offer ?? m.tools).filter(tool => !m.readOnly?.includes(tool)).map(tool => `mcp__${m.id}__${tool}`));
}

type PermissionEvent = Extract<AgentEvent, { type: "permission" }>;

/**
 * Um pedido ao vivo de um agente ACP. Passa sem cartão o que bate com um item de uma lista que a pessoa já confirmou
 * e o que ela liberou no próprio cartão ("tudo" ou "os próximos iguais", conferidos em `askApproval`).
 */
async function permission(control: Control, info: AgentInfo, event: PermissionEvent, provided: Mcp[]) {
  const allowed =
    matchesApproved(trustOf(control.runId).approved ?? [], event) ||
    (await askApproval(control, t().wants(info.name, verbPhrase(event.kind)), permissionTitle(event, provided), {
      ...permissionExtra(event),
      readOnly: readsOnly(event, provided),
      allowAll: true,
      same: sameScope(event),
    }));
  await answerAgentPermission(control.runId, event.request, allowed && alive(control)).catch(() => undefined);
}

/** A ferramenta de um MCP da ação citada no pedido ("pc_overview", "agenticdisk/pc_overview"), quando dá para saber. */
function catalogTool(event: PermissionEvent, provided: Mcp[]): { mcp: Mcp; tool: string } | null {
  const text = `${event.title}\n${event.detail ?? ""}`;
  for (const mcp of provided) {
    const tool = mcp.tools.find(name => new RegExp(`(?:^|[^\\w])${name}(?:$|[^\\w])`).test(text));
    if (tool) return { mcp, tool };
  }
  return null;
}

/** O título do pedido: o rótulo do catálogo, em português, quando o agente mandou o nome de uma ferramenta conhecida. */
function permissionTitle(event: PermissionEvent, provided: Mcp[]): string {
  const known = catalogTool(event, provided);
  const label = known && known.mcp.labels?.[known.tool];
  return label ?? (event.kind === "search" ? cleanSearch(event.title) : event.title);
}

/** Só lê: o tipo do pedido diz, ou a ferramenta está na lista de leitura do catálogo. */
function readsOnly(event: PermissionEvent, provided: Mcp[]): boolean {
  if (event.kind === "read" || event.kind === "search" || event.kind === "think") return true;
  const known = catalogTool(event, provided);
  return Boolean(known && known.mcp.readOnly?.includes(known.tool));
}

/**
 * O que vai abaixo do título: o arquivo ou a pasta como item; um comando por trás de uma descrição vai para os
 * detalhes técnicos. Um comando que é o próprio título continua à vista, porque é o que a pessoa vai liberar.
 */
function permissionExtra(event: PermissionEvent): { items?: { label: string }[]; tech?: string } {
  if (!event.detail || event.detail === event.title) return {};
  if (event.kind === "execute") return { tech: event.detail };
  return { items: [{ label: event.detail }] };
}

/** O que conta como "pedido igual" a este: o mesmo tipo de mudança, o mesmo comando ou a mesma ferramenta. */
function sameScope(event: PermissionEvent): ApprovalScope | undefined {
  const s = t();
  switch (event.kind) {
    case "edit":
      return { key: "agent:edit", label: s.scopeEdit };
    case "delete":
      return { key: "agent:delete", label: s.scopeDelete };
    case "move":
      return { key: "agent:move", label: s.scopeMove };
    case "fetch":
      return { key: "agent:fetch", label: s.scopeFetch };
    case "execute": {
      const command = commandName(event.detail ?? event.title);
      return command ? { key: `agent:execute:${command.toLowerCase()}`, label: s.scopeCommand(command) } : undefined;
    }
    default: {
      // Só um nome de ferramenta de verdade ("move_file", "arquivos/move_file"); um título em frase não vira escopo.
      const tool = event.title.trim().split(/[\s(]/)[0] ?? "";
      return /^[a-z][\w.-]*[_/-][\w./-]*$/i.test(tool) ? { key: `agent:tool:${tool.toLowerCase()}`, label: s.scopeTool(tool) } : undefined;
    }
  }
}

/**
 * O programa de um comando simples ("Move-Item", "mkdir"). Nada de escopo para comandos encadeados, com
 * redirecionamento ou que só abrem outro interpretador: por trás deles pode vir qualquer coisa.
 */
function commandName(command: string): string | null {
  const text = command.trim().replace(/^[`"']+|[`"']+$/g, "");
  if (/[;|&<>`\n]|\$\(/.test(text)) return null;
  const first = text.split(/\s+/)[0] ?? "";
  if (!/^[a-z][\w.-]{0,40}$/i.test(first)) return null;
  if (/^(?:powershell|pwsh|cmd|bash|sh|wsl|start|iex|invoke-expression|invoke-command|start-process|node|python3?|py|npx|npm|winget|choco|scoop)(?:\.exe)?$/i.test(first)) return null;
  return first;
}

// ---------- Itens já confirmados ----------

type Verb = "move" | "delete" | "write" | "copy";

/** As raízes dos verbos de cada tipo de mudança, como alternativas de uma expressão regular. */
const verbWords = texts({
  en: {
    move: "mov\\w*|transfer\\w*|rename\\w*",
    delete: "delet\\w*|remov\\w*|trash\\w*|recycl\\w*",
    write: "edit\\w*|sav\\w*|updat\\w*|replac\\w*|chang\\w*|write\\w*|create\\w*",
    copy: "copy\\w*|duplic\\w*",
  },
  "pt-BR": {
    move: "mov\\w*|transfer\\w*|renome\\w*",
    delete: "apag\\w*|exclu\\w*|remov\\w*|delet\\w*|elimin\\w*|lixeira",
    write: "cri\\w*|grav\\w*|escrev\\w*|salv\\w*|edit\\w*|alter\\w*|atualiz\\w*|substitu\\w*",
    copy: "copi\\w*|duplic\\w*",
  },
  es: {
    move: "mov\\w*|transfer\\w*|renombr\\w*|traslad\\w*",
    delete: "borr\\w*|elimin\\w*|remov\\w*|papelera",
    write: "crea\\w*|guard\\w*|escrib\\w*|cambi\\w*|actualiz\\w*|reemplaz\\w*|modific\\w*|edit\\w*",
    copy: "copi\\w*|duplic\\w*",
  },
});

/** Os comandos de cada tipo de mudança (PowerShell, cmd e Unix), iguais em qualquer idioma. */
const verbCommands: Record<Verb, string> = {
  move: "move-item|rename-item|mv|ren",
  delete: "remove-item|rm|rmdir|rd|del|erase",
  write: "new-item|mkdir|md|set-content|add-content|out-file",
  copy: "copy-item|cp|xcopy|robocopy",
};

let patterns: [Verb, RegExp][] | null = null;

/** Os itens da lista vêm no idioma do app (a proposta do agente, `deniedLabel`): os verbos dos três idiomas contam. */
function verbPatterns(): [Verb, RegExp][] {
  patterns ??= (Object.keys(verbCommands) as Verb[]).map(verb => {
    const words = new Set(allLangs(verbWords).flatMap(w => w[verb].split("|")));
    return [verb, new RegExp(`\\b(?:${[...words, verbCommands[verb]].join("|")})\\b`, "i")];
  });
  return patterns;
}

const verbsIn = (text: string) => new Set(verbPatterns().filter(([, re]) => re.test(text)).map(([verb]) => verb));

/** Palavras de um item que nunca contam como nome de pasta. */
const stopWords = new Set([
  "para",
  "pasta",
  "pastas",
  "arquivo",
  "arquivos",
  "com",
  "dos",
  "das",
  "que",
  "uma",
  "nos",
  "nas",
  "the",
  "and",
  "from",
  "into",
  "folder",
  "folders",
  "file",
  "files",
  "with",
  "carpeta",
  "carpetas",
  "archivo",
  "archivos",
  "con",
  "los",
  "las",
  "del",
  "una",
]);

/** Caminho comparável: sem aspas nem pontuação em volta, barras do Windows, sem barra no fim, em minúsculas. */
function normPath(raw: string): string {
  return raw
    .trim()
    .replace(/^["'`(]+|["'`),;:.]+$/g, "")
    .replace(/\//g, "\\")
    .replace(/(?<!^)\\{2,}/g, "\\")
    .replace(/^\.\\/, "")
    .replace(/\\$/, "")
    .toLowerCase();
}

const pathLike = (word: string) => word.length > 1 && (word.includes("\\") || /\.[a-z0-9]{1,8}$/i.test(word));

/** Os caminhos e nomes de arquivo de um texto. Uma linha que é só um caminho conta inteira (com espaços). */
function targetsOf(text: string): string[] {
  const found: string[] = [];
  const rest = text.replace(/"([^"\n]+)"|'([^'\n]+)'/g, (_m, a?: string, b?: string) => {
    found.push(a ?? b ?? "");
    return " ";
  });
  for (const line of rest.split("\n")) {
    const trimmed = line.trim();
    if (/^(?:[a-z]:[\\/]|\\\\|~[\\/])/i.test(trimmed) && !/\s-{1,2}[a-z]/i.test(trimmed)) found.push(trimmed);
    else found.push(...trimmed.split(/[\s,]+/));
  }
  return found.map(normPath).filter(pathLike);
}

/** O mesmo caminho, ou o mesmo nome no fim do caminho (um lado completo e o outro só com o nome). */
const covers = (a: string, p: string) => a === p || p.endsWith(`\\${a}`) || a.endsWith(`\\${p}`);

/**
 * Um pedido do agente bate com a lista confirmada quando é o mesmo tipo de mudança de um item e cada caminho que ele
 * toca está nos itens. Um nome solto do item ("Imagens") só cobre o destino de um arquivo que está na lista, nunca
 * uma pasta inteira sozinha. Curingas, comandos encadeados e pedidos sem caminho sempre perguntam.
 */
export function matchesApproved(labels: string[], event: PermissionEvent): boolean {
  if (!labels.length) return false;
  const text = event.kind === "execute" ? (event.detail ?? event.title) : [event.title, event.detail].filter(Boolean).join("\n");
  if (/[*?|;&<>]|\$\(/.test(text)) return false;
  const verb = requestVerb(event.kind, text);
  const targets = targetsOf(text);
  if (!verb || !targets.length) return false;
  const items = labels
    .map(label => ({ verbs: verbsIn(label), paths: targetsOf(label), words: label.split(/[\s,;:()"'`]+/).map(normPath).filter(w => w.length >= 3 && !pathLike(w) && !stopWords.has(w)) }))
    .filter(item => item.verbs.has(verb));
  const byPath = (p: string) => items.some(item => item.paths.some(a => covers(a, p)));
  const byWord = (p: string) => items.some(item => item.words.some(a => covers(a, p)));
  return targets.some(byPath) && targets.every(p => byPath(p) || byWord(p));
}

function requestVerb(kind: AgentToolKind, text: string): Verb | null {
  switch (kind) {
    case "move":
      return "move";
    case "delete":
      return "delete";
    case "edit":
      return "write";
    case "execute": {
      const command = commandName(text);
      const verbs = command ? verbsIn(command) : new Set<Verb>();
      return verbs.size === 1 ? ([...verbs][0] ?? null) : null;
    }
    default:
      return null;
  }
}

function verbPhrase(kind: AgentToolKind): string {
  const s = t();
  switch (kind) {
    case "execute":
      return s.verbExecute;
    case "edit":
      return s.verbEdit;
    case "delete":
      return s.verbDelete;
    case "move":
      return s.verbMove;
    case "fetch":
      return s.verbFetch;
    case "read":
      return s.verbRead;
    case "search":
      return s.verbSearch;
    default:
      return s.verbTool;
  }
}

function noteLimits(info: AgentInfo, event: Extract<AgentEvent, { type: "limits" }>) {
  const { get, dispatch } = store();
  const ext = get().connection.external;
  if (ext.agent !== info.id) return;
  const limits = {
    fiveHour: event.fiveHour,
    sevenDay: event.sevenDay,
    at: Date.now(),
    fiveHourResetsAt: event.fiveHourResetsAt ?? null,
    sevenDayResetsAt: event.sevenDayResetsAt ?? null,
    agent: info.id,
  };
  dispatch({ type: "updateConnection", connection: { external: { ...ext, limits } } });
}

/**
 * O agente disse que o plano esgotou: lê o uso de novo, para a próxima conversa já saber quando ele volta (o `gate`
 * barra com o horário). As janelas de 5 horas e da semana são as que o Claude Code informa; outras ficam de fora.
 */
async function refreshLimits(info: AgentInfo) {
  try {
    const usage = await agentUsage(info.id);
    const window = (minutes: number) => usage.windows.find(w => w.minutes === minutes && !w.group);
    const five = window(300);
    const week = window(10080);
    if (!five && !week) return;
    noteLimits(info, {
      type: "limits",
      fiveHour: five?.used ?? null,
      sevenDay: week?.used ?? null,
      ...(five?.resetsAt ? { fiveHourResetsAt: five.resetsAt * 1000 } : {}),
      ...(week?.resetsAt ? { sevenDayResetsAt: week.resetsAt * 1000 } : {}),
    });
  } catch {
    /* sem leitura: fica a que havia */
  }
}

/**
 * Depois de uma volta: se o agente foi barrado ou propôs mudanças, pede a confirmação. Confirmado, a próxima volta
 * retoma a sessão com a permissão. Sem nada a confirmar, a conversa termina (`prompt: null`).
 */
async function afterTurn(control: Control, info: AgentInfo, state: AgentRunState, result: TurnResult, provided: Mcp[]): Promise<{ state: AgentRunState; prompt: string | null }> {
  const proposal = parseProposal(result.text);
  const blocked = [...new Map(result.denied.map(d => [d.detail, d])).values()];
  // Quem escreveu no lugar de um cartão durante a volta segue a conversa com o que escreveu.
  if (!proposal.length && !blocked.length) return { state, prompt: takeTyped(control) };

  // Tudo o que vai ser liberado aparece no cartão: as mudanças propostas e também o que o agente tentou e foi barrado.
  const labels = [...new Set([...proposal, ...blocked.map(d => deniedLabel(d.tool, d.detail))])];
  const items = labels.map(label => ({ label }));
  const approved = await askApproval(
    control,
    proposal.length ? t().changesTitle(labels.length) : t().needsPermission(info.name),
    t().ifAllowed(info.name, proposal.length > 0),
    { items },
  );
  if (!alive(control)) return { state, prompt: null };
  if (!approved) {
    const typed = takeTyped(control);
    if (typed) return { state, prompt: typed };
    append(control.runId, { id: uid("agent"), kind: "agent", text: t().nothingChanged });
    return { state, prompt: null };
  }

  // A pessoa confirmou: cada agente recebe a permissão do jeito dele, e só para o que estava no cartão.
  const grant = new Set(state.grant ?? []);
  if (info.approvals === "allowedTools") {
    // As ferramentas que mudam algo nos MCPs desta ação e as que o Claude Code barrou (itens da lista). Escrever
    // arquivos ou rodar comandos por conta própria só depois de barrado e confirmado num cartão.
    for (const d of blocked) grant.add(d.tool);
    if (proposal.length) for (const tool of writeGrants(provided)) grant.add(tool);
  }
  // ACP: os pedidos seguintes que batem com a lista passam sem cartão; o resto continua perguntando.
  if (info.approvals === "live") trust(control.runId, { approved: labels });
  // Codex e ACP recebem os MCPs embutidos só de leitura até aqui; confirmado o cartão, as ferramentas que escrevem voltam.
  const next: AgentRunState = { ...state, grant: [...grant], elevated: info.approvals === "elevate" || info.approvals === "live" ? true : state.elevated };
  const list = items.map(i => `- ${i.label}`).join("\n");
  return {
    state: next,
    prompt: t().confirmed(list),
  };
}

/**
 * O que uma volta mostra na conversa. O texto chega aos pedaços e é juntado num balão (TranscriptWriter); uma
 * ferramenta fecha o balão aberto, e o texto seguinte começa outro depois do passo.
 */
class TurnView {
  private readonly writer: TranscriptWriter;
  private readonly runId: string;
  private steps = new Map<string, { id: string; title: string }>();
  private hidden = new Set<string>();

  constructor(runId: string) {
    this.runId = runId;
    this.writer = new TranscriptWriter(runId, { trimThinking: true });
  }

  /** Tudo o que o agente escreveu nesta volta. */
  get written(): string {
    return this.writer.written;
  }

  text(chunk: string) {
    this.writer.text(chunk);
  }

  thought(chunk: string) {
    this.writer.thought(chunk);
  }

  /** O início abre um passo; o fim fecha o mesmo passo (pelo id do agente), ou abre e fecha um que não foi visto. */
  tool(id: string, title: string, kind: AgentToolKind, status: "running" | "done" | "failed", detail: string | null, trace: ToolTrace | null = null): void {
    this.writer.pause();
    if (this.hidden.has(id)) return;
    // Ler as anotações que o próprio agente guardou é bastidor: nem aparece.
    if (kind === "read" && isInternalRead(title)) {
      this.hidden.add(id);
      return;
    }
    let known = this.steps.get(id);
    if (!known) {
      const label = kind === "search" ? cleanSearch(title) : title;
      known = { id: uid("step"), title: label };
      this.steps.set(id, known);
      append(this.runId, { id: known.id, kind: "step", label, detail: kindLabel(kind), agentKind: kind, status: "running" });
    }
    if (status === "running") return;
    update(this.runId, known.id, status === "done" ? { type: "stepDone", ...(trace ? { tool: trace } : {}) } : { type: "stepFailed", detail: detail ?? undefined });
  }

  note(text: string) {
    this.writer.closeBubble();
    append(this.runId, { id: uid("step"), kind: "step", label: text, status: "done" });
  }

  /** Antes de um pedido de confirmação: o texto e o raciocínio até ali ficam fechados na tela. */
  pause() {
    this.writer.pause();
  }

  finish(finalText: string) {
    this.writer.pause();
    for (const step of this.steps.values()) update(this.runId, step.id, { type: "close", stepOutcome: "done" });
    this.writer.finish(finalText);
  }
}

/**
 * Os agentes explicam em inglês por que uma ferramenta falhou. Os casos de permissão viram uma frase simples; uma busca
 * ou página que falhou "não respondeu"; fora do inglês, um erro técnico vira "não deu certo".
 */
function friendlyFailure(detail: string | null, kind: AgentToolKind): string | null {
  if (!detail) return null;
  if (/haven't granted|requested permissions/i.test(detail)) return t().blocked;
  if (/user denied|declined this tool call|denied permission/i.test(detail)) return t().denied;
  if (kind === "search" || kind === "fetch") return t().noAnswer;
  if (lang() !== "en" && isTechnicalError(detail)) return t().failedPlain;
  return detail;
}

/** O que o Claude Code barrou, como item do pedido de confirmação. */
function deniedLabel(tool: string, detail: string): string {
  const s = t();
  const write = /permissions? to write to (.+?), but/i.exec(detail)?.[1];
  if (write) return s.write(write);
  const run = /permissions? to (?:use|run) (.+?), but/i.exec(detail)?.[1];
  if (run) return s.use(run);
  switch (tool) {
    case "PowerShell":
    case "Bash":
      return s.runCommand;
    case "Write":
    case "Edit":
    case "MultiEdit":
      return s.changeFile;
    default:
      return s.useTool(tool.replace(/^mcp__\w+?__/, "").replace(/_/g, " "));
  }
}

function kindLabel(kind: AgentToolKind): string | undefined {
  const s = t();
  switch (kind) {
    case "execute":
      return s.kindCommand;
    case "edit":
      return s.kindFile;
    case "read":
      return s.kindRead;
    case "search":
      return s.kindSearch;
    case "fetch":
      return s.kindPage;
    default:
      return undefined;
  }
}

// ---------- Resultados de MCP vindos do agente ----------

/** Maior resultado de MCP guardado inteiro no passo. Acima disso, ficam só os blocos montados dele. */
const MAX_KEPT_RESULT = 64_000;

/**
 * O MCP e a ferramenta de uma chamada do agente: "mcp__agenticdisk__pc_plan" (Claude Code e Codex) ou, nos agentes
 * ACP, o nome de uma ferramenta conhecida dentro do título ("pc_plan (agenticdisk MCP Server)").
 */
export function mcpToolOf(name: string): { mcpId: string; tool: string } | null {
  const qualified = /^mcp__(.+?)__(.+)$/.exec(name);
  if (qualified) {
    const [, mcpId = "", tool = ""] = qualified;
    return mcpById.has(mcpId) ? { mcpId, tool } : null;
  }
  // O Antigravity escreve "mcp_file-scout_files_scan".
  for (const mcp of mcpById.values()) {
    const found = mcp.tools.find(tool => name === `mcp_${mcp.id}_${tool}`);
    if (found) return { mcpId: mcp.id, tool: found };
  }
  for (const mcp of mcpById.values()) {
    const found = mcp.tools.find(tool => new RegExp(`(?:^|[^\\w])${tool}(?:$|[^\\w])`).test(name));
    if (found) return { mcpId: mcp.id, tool: found };
  }
  return null;
}

/** O resultado de MCP de uma chamada do agente como passo com blocos, igual aos da IA local. `null`: nada a desenhar. */
export function mcpTrace(name: string | undefined, output: string | undefined): ToolTrace | null {
  if (!output) return null;
  const known = name ? mcpToolOf(name) : null;
  const parsed = decodeMcpOutput(output);
  const found = known && parsed && typeof parsed === "object" ? { ...known, result: parsed } : recognize(output);
  if (!found) return null;
  const visuals = mcpVisuals(found.mcpId, found.tool, found.result);
  if (!visuals.length) return null;
  const small = output.length <= MAX_KEPT_RESULT;
  return { name: found.tool, args: {}, source: "mcp", mcpId: found.mcpId, ...(small ? { result: found.result } : {}), visuals };
}

/**
 * Nos agentes ACP o título da chamada é uma frase do próprio agente ("Análise de espaço das pastas") e o resultado
 * pode vir dentro de outro envelope: ele se reconhece pelo formato. O agenticdisk diz quem é (`tool`, `command`).
 */
function recognize(value: unknown, depth = 0): { mcpId: string; tool: string; result: Record<string, unknown> } | null {
  if (depth > 8 || !value) return null;
  if (typeof value === "string") {
    const text = value.trim();
    return text.startsWith("{") || text.startsWith("[") ? recognize(decodeMcpOutput(text), depth + 1) : null;
  }
  if (typeof value !== "object") return null;
  if (!Array.isArray(value)) {
    const r = value as Record<string, unknown>;
    const hit = recognizeShape(r);
    if (hit) return { ...hit, result: r };
  }
  for (const child of Object.values(value)) {
    const hit = recognize(child, depth + 1);
    if (hit) return hit;
  }
  return null;
}
