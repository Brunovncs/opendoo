import { agentById, agentName, type AgentInfo } from "@/data/agents";
import { actionById, mcpById, mcpsOf } from "@/data/catalog";
import type { Action, Mcp } from "@/data/types";
import { allLangs, lang, locale, texts } from "@/i18n";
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
import { friendlyError } from "./errors";
import { mcpInfo, mcpSpec, startMcp, stopMcp } from "./mcps";
import { ensureNode, needsNode } from "./nodeRuntime";
import { port } from "./port";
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
    preparing: (name: string) => `Setting up ${name}`,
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
    preparing: (name: string) => `Preparando ${name}`,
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
    preparing: (name: string) => `Preparando ${name}`,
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
  fr: {
    noAgent: "Cette IA n'est plus dans OpenDoo.",
    signInAgain: "Se reconnecter",
    noAction: "Cette action n'existe plus dans OpenDoo.",
    failed: (name: string) => `${name} n'a pas pu continuer`,
    aiFailed: "L'IA n'a pas pu continuer",
    notUsed: (name: string) => `${name} n'a pas été utilisé`,
    preparing: (name: string) => `Préparation de ${name}`,
    noPassword: "D'accord, je n'ai vérifié aucun mot de passe. Quand vous voulez, relancez-la.",
    hibpFailed: (error: string | undefined) => `La vérification sur Have I Been Pwned a échoué : ${error ?? "pas de réponse"}.`,
    hibpCount: (count: number) => `OpenDoo a vérifié le mot de passe sur Have I Been Pwned par k-anonymat. Il apparaît ${count} fois dans des fuites de données connues.`,
    hibpRules: (result: string) => `${result} Tu n'as pas reçu le mot de passe et tu ne dois pas le demander. Explique le résultat et ce que la personne doit faire.`,
    wants: (name: string, what: string) => `${name} veut ${what}`,
    scopeEdit: "modifier des fichiers",
    scopeDelete: "supprimer des fichiers",
    scopeMove: "déplacer des fichiers",
    scopeFetch: "ouvrir des pages web",
    scopeCommand: (command: string) => `exécuter la commande ${command}`,
    scopeTool: (tool: string) => `utiliser l'outil ${tool}`,
    verbExecute: "exécuter une commande",
    verbEdit: "modifier un fichier",
    verbDelete: "supprimer un fichier",
    verbMove: "déplacer un fichier",
    verbFetch: "ouvrir une page",
    verbTool: "utiliser un outil",
    verbRead: "lire un fichier",
    verbSearch: "chercher sur le web",
    noAnswer: "n'a pas répondu",
    failedPlain: "n'a pas marché",
    changesTitle: (n: number) => (n === 1 ? "Faire cette modification ?" : `Faire ces ${n} modifications ?`),
    needsPermission: (name: string) => `${name} a besoin de votre autorisation pour continuer`,
    ifAllowed: (name: string, listed: boolean) => `${name} fait seulement ${listed ? "ce qui est sur la liste" : "cela"} puis vous dit comment ça s'est passé.`,
    nothingChanged: "D'accord, je n'ai rien modifié. Si vous voulez autre chose, demandez simplement.",
    confirmed: (list: string) => `La personne a confirmé dans OpenDoo. Tu peux le faire maintenant, exactement ceci et rien de plus :\n${list}\n\nEnsuite, dis en quelques phrases ce qui a été fait et si tout s'est bien passé.`,
    blocked: "Bloqué : a besoin de votre autorisation",
    denied: "Vous ne l'avez pas autorisé",
    write: (target: string) => `Écrire ${target}`,
    use: (target: string) => `Utiliser ${target}`,
    runCommand: "Exécuter une commande sur l'ordinateur",
    changeFile: "Modifier un fichier",
    useTool: (tool: string) => `Utiliser l'outil ${tool}`,
    kindCommand: "Commande",
    kindFile: "Fichier",
    kindRead: "Lecture",
    kindSearch: "Recherche",
    kindPage: "Page",
  },
  "zh-CN": {
    noAgent: "这个 AI 已不在 OpenDoo 中。",
    signInAgain: "重新登录",
    noAction: "这个操作在 OpenDoo 中已不存在。",
    failed: (name: string) => `${name} 无法继续`,
    aiFailed: "AI 无法继续",
    notUsed: (name: string) => `没有使用 ${name}`,
    preparing: (name: string) => `正在准备 ${name}`,
    noPassword: "好的，我没有检查任何密码。想检查时，再运行一次就行。",
    hibpFailed: (error: string | undefined) => `在 Have I Been Pwned 上的检查失败：${error ?? "没有响应"}。`,
    hibpCount: (count: number) => `OpenDoo 通过 k-匿名在 Have I Been Pwned 上检查了这个密码。它在已知的数据泄露中出现了 ${count} 次。`,
    hibpRules: (result: string) => `${result} 你没有收到密码，也不能索要密码。请说明结果以及这个人应该怎么做。`,
    wants: (name: string, what: string) => `${name} 想要${what}`,
    scopeEdit: "修改文件",
    scopeDelete: "删除文件",
    scopeMove: "移动文件",
    scopeFetch: "打开网页",
    scopeCommand: (command: string) => `运行命令 ${command}`,
    scopeTool: (tool: string) => `使用工具 ${tool}`,
    verbExecute: "运行一个命令",
    verbEdit: "修改一个文件",
    verbDelete: "删除一个文件",
    verbMove: "移动一个文件",
    verbFetch: "打开一个网页",
    verbTool: "使用一个工具",
    verbRead: "读取一个文件",
    verbSearch: "在网上搜索",
    noAnswer: "没有响应",
    failedPlain: "没有成功",
    changesTitle: (n: number) => (n === 1 ? "要做这项更改吗？" : `要做这 ${n} 项更改吗？`),
    needsPermission: (name: string) => `${name} 需要你的许可才能继续`,
    ifAllowed: (name: string, listed: boolean) => `${name} 只会做${listed ? "列表上的事" : "这件事"}，然后告诉你结果。`,
    nothingChanged: "好的，我什么都没改。想做别的，直接说就行。",
    confirmed: (list: string) => `这个人已在 OpenDoo 中确认。你现在可以做，只做以下内容，不多做任何事：\n${list}\n\n然后用几句话说明做了什么，以及是否一切顺利。`,
    blocked: "已拦截：需要你的许可",
    denied: "你没有允许",
    write: (target: string) => `写入 ${target}`,
    use: (target: string) => `使用 ${target}`,
    runCommand: "在电脑上运行命令",
    changeFile: "修改文件",
    useTool: (tool: string) => `使用工具 ${tool}`,
    kindCommand: "命令",
    kindFile: "文件",
    kindRead: "读取",
    kindSearch: "搜索",
    kindPage: "网页",
  },
  ja: {
    noAgent: "この AI はもう OpenDoo にありません。",
    signInAgain: "もう一度サインイン",
    noAction: "このアクションはもう OpenDoo にありません。",
    failed: (name: string) => `${name} は続行できませんでした`,
    aiFailed: "AI は続行できませんでした",
    notUsed: (name: string) => `${name} は使われませんでした`,
    preparing: (name: string) => `${name} を準備しています`,
    noPassword: "わかりました。パスワードは何も確認していません。必要なときに、もう一度実行してください。",
    hibpFailed: (error: string | undefined) => `Have I Been Pwned での確認に失敗しました：${error ?? "応答なし"}。`,
    hibpCount: (count: number) => `OpenDoo は k-匿名性を使って Have I Been Pwned でパスワードを確認しました。既知のデータ漏えいに ${count} 回出てきています。`,
    hibpRules: (result: string) => `${result} あなたはパスワードを受け取っておらず、尋ねてもいけません。結果と、その人がすべきことを説明してください。`,
    wants: (name: string, what: string) => `${name} が${what}ことを求めています`,
    scopeEdit: "ファイルを変更する",
    scopeDelete: "ファイルを削除する",
    scopeMove: "ファイルを移動する",
    scopeFetch: "Web ページを開く",
    scopeCommand: (command: string) => `コマンド ${command} を実行する`,
    scopeTool: (tool: string) => `ツール ${tool} を使う`,
    verbExecute: "コマンドを実行する",
    verbEdit: "ファイルを変更する",
    verbDelete: "ファイルを削除する",
    verbMove: "ファイルを移動する",
    verbFetch: "ページを開く",
    verbTool: "ツールを使う",
    verbRead: "ファイルを読む",
    verbSearch: "Web を検索する",
    noAnswer: "応答がありませんでした",
    failedPlain: "うまくいきませんでした",
    changesTitle: (n: number) => (n === 1 ? "この変更を行いますか？" : `この ${n} 件の変更を行いますか？`),
    needsPermission: (name: string) => `${name} が続行するにはあなたの許可が必要です`,
    ifAllowed: (name: string, listed: boolean) => `${name} は${listed ? "リストにあること" : "これ"}だけを行い、結果をお知らせします。`,
    nothingChanged: "わかりました。何も変更していません。ほかに必要なことがあれば、言ってください。",
    confirmed: (list: string) => `その人が OpenDoo で確認しました。今すぐ実行してかまいません。次の内容だけを、それ以上は何もせずに行ってください：\n${list}\n\nその後、何をしたか、すべてうまくいったかを数文で伝えてください。`,
    blocked: "ブロック：あなたの許可が必要です",
    denied: "許可されませんでした",
    write: (target: string) => `${target} に書き込む`,
    use: (target: string) => `${target} を使う`,
    runCommand: "コンピューターでコマンドを実行する",
    changeFile: "ファイルを変更する",
    useTool: (tool: string) => `ツール ${tool} を使う`,
    kindCommand: "コマンド",
    kindFile: "ファイル",
    kindRead: "読み取り",
    kindSearch: "検索",
    kindPage: "ページ",
  },
});

const MAX_CONFIRM_ROUNDS = 5;

export type AgentTurn = { kind: "action" } | { kind: "text"; text: string };

export async function driveAgentRun(runId: string, first: AgentTurn): Promise<void> {
  const run = runOf(runId);
  if (run?.engine !== "agent" || !isActive(run.status)) return;
  const info = agentById.get(run.agent.id);
  const name = agentName(run.agent.id);
  const { stats, snapshot } = trackStats(run.stats, run.agent.model ? `${name} · ${run.agent.model}` : name);
  let state: AgentRunState = readOnlyAgain(run.agent);
  let persist: (() => void) | null = null;

  await runLoop(
    runId,
    info ? t().failed(info.name) : t().aiFailed,
    async control => {
      persist = () => save(control, { stats: snapshot(), agent: { ...state } });
      if (!info) throw new Error(t().noAgent);
      const action = run.actionId ? actionById.get(run.actionId) : undefined;
      if (first.kind === "action" && !action) throw new Error(t().noAction);
      const provided = action ? await prepareTools(control, await communityConsent(control, mcpsOf(action))) : [];
      let prompt: string | null = null;
      if (first.kind === "text") prompt = first.text;
      else if (action && alive(control)) prompt = await actionPrompt(control, action, provided);
      for (let round = 0; prompt !== null && round < MAX_CONFIRM_ROUNDS && alive(control); round++) {
        const sent = state.lost ? withHandoff(earlier(runId), prompt) : prompt;
        const resumed = Boolean(state.session);
        const result = await runTurn(control, info, state, sent, provided);
        addTurnStats(stats, { ms: result.outcome.ms, promptTokens: result.outcome.inputTokens, completionTokens: result.outcome.outputTokens });
        // A permissão do cartão vale só para o turno que ele aprovou.
        state = { ...readOnlyAgain(state), session: result.outcome.session ?? state.session, lost: resumed && result.outcome.sessionLost ? true : undefined };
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

/** Sem `grant` nem `elevated`: uma conversa salva de uma versão antiga também volta só para leitura. */
export function readOnlyAgain(state: AgentRunState): AgentRunState {
  const { grant: _grant, elevated: _elevated, ...rest } = state;
  return rest;
}

function earlier(runId: string): RunMessage[] {
  const messages = runOf(runId)?.messages ?? [];
  return messages.at(-1)?.kind === "user" ? messages.slice(0, -1) : messages;
}

/** `codex login status` pode seguir dizendo conectado: `expired` segura até a pessoa entrar de novo. */
function expireSignIn(info: AgentInfo) {
  const { get, dispatch } = store();
  const ext = get().connection.external;
  if (ext.agent !== info.id) return;
  dispatch({ type: "updateConnection", connection: { external: { ...ext, connected: false, expired: info.id } } });
}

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
 * O agente abre os MCPs sozinho e espera poucos segundos por eles (o Antigravity, 10): sem o pacote no cache, ele
 * começa sem a ferramenta. O Node.js e o primeiro download de cada pacote ficam aqui, à vista; o que falhou fica de fora.
 */
async function prepareTools(control: Control, provided: Mcp[]): Promise<Mcp[]> {
  const packaged = provided.filter(needsNode);
  if (!packaged.length) return provided;
  if (!(await ensureNode(control))) {
    if (!alive(control)) return [];
    for (const mcp of packaged) append(control.runId, { id: uid("step"), kind: "step", label: t().notUsed(mcp.name), status: "done" });
    return provided.filter(mcp => !needsNode(mcp));
  }
  const failed = new Set<string>();
  await Promise.all(packaged.map(mcp => warmPackage(control, mcp).catch(() => failed.add(mcp.id))));
  if (!alive(control)) return [];
  return provided.filter(mcp => !failed.has(mcp.id));
}

/** Abre uma vez pelo OpenDoo só para o npx baixar o pacote; quem usa de verdade é o processo do agente. */
async function warmPackage(control: Control, mcp: Mcp): Promise<void> {
  if (mcpInfo(mcp.id) || (await port().mcpCached(mcpSpec(mcp)).catch(() => false)) || !alive(control)) return;
  const stepId = uid("step");
  append(control.runId, { id: stepId, kind: "step", label: t().preparing(mcp.name), status: "running" });
  try {
    const info = await startMcp(mcp);
    update(control.runId, stepId, { type: "stepDone", detail: `${(info.ms / 1000).toLocaleString(locale(), { maximumFractionDigits: 1 })} s` });
  } catch (error) {
    update(control.runId, stepId, { type: "stepFailed", detail: friendlyError(error) });
    throw error;
  }
  await stopMcp(mcp.id);
}

/** A senha nunca vai ao agente: só o resultado do HIBP (k-anonimato, 5 chars do hash). */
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
  text: string;
  denied: Denial[];
}

interface Denial {
  tool: string;
  detail: string;
  target?: string;
}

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
        denied.push({ tool: event.tool, detail: event.detail, ...(event.target ? { target: event.target } : {}) });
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

/** Só a lista `readOnly`: a `offer` também tem ferramentas que mudam algo. */
function readOnlyGrants(provided: Mcp[]): string[] {
  return provided.flatMap(m => (m.readOnly ?? []).map(tool => `mcp__${m.id}__${tool}`));
}

function writeGrants(provided: Mcp[]): string[] {
  return provided.flatMap(m => (m.runtime.offer ?? m.tools).filter(tool => !m.readOnly?.includes(tool)).map(tool => `mcp__${m.id}__${tool}`));
}

type PermissionEvent = Extract<AgentEvent, { type: "permission" }>;

async function permission(control: Control, info: AgentInfo, event: PermissionEvent, provided: Mcp[]) {
  const approved = trustOf(control.runId).approved ?? [];
  // Buscar um endereço nunca entra em "permitir tudo" nem "o mesmo de novo": cada endereço é visto antes.
  const fetch = fetchesUrl(event, provided);
  const allowed =
    (fetch ? matchesApprovedUrls(approved, event) : matchesApproved(approved, event)) ||
    (await askApproval(control, t().wants(info.name, verbPhrase(event.kind)), permissionTitle(event, provided), {
      ...permissionExtra(event),
      readOnly: readsOnly(event, provided),
      ...(fetch ? {} : { allowAll: true, same: sameScope(event) }),
    }));
  await answerAgentPermission(control.runId, event.request, allowed && alive(control)).catch(() => undefined);
}

function fetchesUrl(event: PermissionEvent, provided: Mcp[]): boolean {
  if (event.kind === "fetch") return true;
  const known = catalogTool(event, provided);
  return Boolean(known && known.mcp.asks?.includes(known.tool));
}

const URL_PATTERN = /https?:\/\/[^\s`'"<>]+/gi;
const urlsIn = (text: string) => [...text.matchAll(URL_PATTERN)].map(m => m[0].replace(/[),.;:]+$/, ""));

/** Só endereços que a pessoa viu, inteiros e entre crases, num item que ela confirmou. */
export function matchesApprovedUrls(labels: string[], event: PermissionEvent): boolean {
  const asked = urlsIn([event.title, event.detail].filter(Boolean).join("\n"));
  if (!asked.length) return false;
  const seen = new Set(labels.flatMap(backticked).flatMap(urlsIn));
  return asked.every(url => seen.has(url));
}

function catalogTool(event: PermissionEvent, provided: Mcp[]): { mcp: Mcp; tool: string } | null {
  const text = `${event.title}\n${event.detail ?? ""}`;
  for (const mcp of provided) {
    const tool = mcp.tools.find(name => new RegExp(`(?:^|[^\\w])${name}(?:$|[^\\w])`).test(text));
    if (tool) return { mcp, tool };
  }
  return null;
}

function permissionTitle(event: PermissionEvent, provided: Mcp[]): string {
  const known = catalogTool(event, provided);
  const label = known && known.mcp.labels?.[known.tool];
  return label ?? (event.kind === "search" ? cleanSearch(event.title) : event.title);
}

function readsOnly(event: PermissionEvent, provided: Mcp[]): boolean {
  if (event.kind === "read" || event.kind === "search" || event.kind === "think") return true;
  const known = catalogTool(event, provided);
  return Boolean(known && known.mcp.readOnly?.includes(known.tool));
}

function permissionExtra(event: PermissionEvent): { items?: { label: string }[]; tech?: string } {
  if (!event.detail || event.detail === event.title) return {};
  if (event.kind === "execute") return { tech: event.detail };
  return { items: [{ label: event.detail }] };
}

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
      const tool = event.title.trim().split(/[\s(]/)[0] ?? "";
      return /^[a-z][\w.-]*[_/-][\w./-]*$/i.test(tool) ? { key: `agent:tool:${tool.toLowerCase()}`, label: s.scopeTool(tool) } : undefined;
    }
  }
}

/** Comando encadeado, com redirecionamento ou outro interpretador não vira escopo: esconde qualquer coisa. */
function commandName(command: string): string | null {
  const text = command.trim().replace(/^[`"']+|[`"']+$/g, "");
  if (/[;|&<>`\n]|\$\(/.test(text)) return null;
  const first = text.split(/\s+/)[0] ?? "";
  if (!/^[a-z][\w.-]{0,40}$/i.test(first)) return null;
  if (/^(?:powershell|pwsh|cmd|bash|sh|wsl|start|iex|invoke-expression|invoke-command|start-process|node|python3?|py|npx|npm|winget|choco|scoop)(?:\.exe)?$/i.test(first)) return null;
  return first;
}

type Verb = "move" | "delete" | "write" | "copy";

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
  fr: {
    move: "déplac\\w*|transf[ée]r\\w*|renomm\\w*",
    delete: "supprim\\w*|effac\\w*|retir\\w*|corbeille",
    write: "cr[ée]\\w*|enregistr\\w*|sauvegard\\w*|modifi\\w*|chang\\w*|actualis\\w*|remplac\\w*",
    copy: "copi\\w*|dupliqu\\w*",
  },
  "zh-CN": {
    move: "移动|移到|移至|转移|重命名",
    delete: "删除|移除|清除|回收站",
    write: "创建|新建|保存|写入|编辑|修改|更改|更新|替换",
    copy: "复制|拷贝",
  },
  ja: {
    move: "移動|名前を変更|名前の変更|リネーム",
    delete: "削除|消去|除去|ごみ箱",
    write: "作成|保存|書き込|編集|変更|更新|置き換|置換|修正",
    copy: "コピー|複製",
  },
});

const verbCommands: Record<Verb, string> = {
  move: "move-item|rename-item|mv|ren",
  delete: "remove-item|rm|rmdir|rd|del|erase",
  write: "new-item|mkdir|md|set-content|add-content|out-file",
  copy: "copy-item|cp|xcopy|robocopy",
};

let patterns: [Verb, RegExp][] | null = null;

function verbPatterns(): [Verb, RegExp][] {
  patterns ??= (Object.keys(verbCommands) as Verb[]).map(verb => {
    const words = [...new Set(allLangs(verbWords).flatMap(w => w[verb].split("|")))];
    const latin = words.filter(w => /^\w/.test(w));
    const cjk = words.filter(w => !/^\w/.test(w));
    return [verb, new RegExp(`\\b(?:${[...latin, verbCommands[verb]].join("|")})\\b${cjk.length ? `|${cjk.join("|")}` : ""}`, "i")];
  });
  return patterns;
}

const verbsIn = (text: string) => new Set(verbPatterns().filter(([, re]) => re.test(text)).map(([verb]) => verb));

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

/** Só um caminho escrito entre crases libera algo. */
const backticked = (label: string) => [...label.matchAll(/`([^`\n]+)`/g)].map(m => m[1] ?? "").filter(Boolean);
const declaredPaths = (label: string) => backticked(label).map(normPath).filter(Boolean);

const nameOf = (path: string) => path.slice(path.lastIndexOf("\\") + 1);
const parentOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf("\\")));

/** Mesmo tipo de mudança e cada caminho entre crases no item; curingas e encadeados sempre perguntam. */
export function matchesApproved(labels: string[], event: PermissionEvent): boolean {
  if (!labels.length) return false;
  const text = event.kind === "execute" ? (event.detail ?? event.title) : [event.title, event.detail].filter(Boolean).join("\n");
  if (/[*?|;&<>]|\$\(/.test(text)) return false;
  const verb = requestVerb(event.kind, text);
  const targets = targetsOf(text);
  if (!verb || !targets.length) return false;
  return labels.some(label => {
    if (!verbsIn(label.replace(/`[^`\n]*`/g, " ")).has(verb)) return false;
    const paths = declaredPaths(label);
    const names = new Set(paths.map(nameOf));
    return targets.every(p => paths.includes(p) || (paths.includes(parentOf(p)) && names.has(nameOf(p))));
  });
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

async function afterTurn(control: Control, info: AgentInfo, state: AgentRunState, result: TurnResult, provided: Mcp[]): Promise<{ state: AgentRunState; prompt: string | null }> {
  const proposal = parseProposal(result.text);
  // O que não dá para liberar com escopo nem entra no cartão: aprovar não mudaria nada.
  const blocked = [...new Map(result.denied.filter(d => scopedGrant(d)).map(d => [`${d.detail}\n${d.target ?? ""}`, d])).values()];
  if (!proposal.length && !blocked.length) return { state, prompt: takeTyped(control) };

  const labels = [...new Set([...proposal, ...blocked.map(deniedLabel)])];
  const items = labels.map(label => ({ label }));
  const paths = [...new Set(labels.flatMap(backticked))];
  const approved = await askApproval(
    control,
    proposal.length ? t().changesTitle(labels.length) : t().needsPermission(info.name),
    t().ifAllowed(info.name, proposal.length > 0),
    { items, ...(paths.length ? { tech: paths.join("\n") } : {}) },
  );
  if (!alive(control)) return { state, prompt: null };
  if (!approved) {
    const typed = takeTyped(control);
    if (typed) return { state, prompt: typed };
    append(control.runId, { id: uid("agent"), kind: "agent", text: t().nothingChanged });
    return { state, prompt: null };
  }

  const grant = new Set<string>();
  if (info.approvals === "allowedTools") {
    for (const d of blocked) {
      const rule = scopedGrant(d);
      if (rule) grant.add(rule);
    }
    if (proposal.length) for (const tool of writeGrants(provided)) grant.add(tool);
  }
  if (info.approvals === "live") trust(control.runId, { approved: labels });
  const next: AgentRunState = { ...state, grant: [...grant], elevated: info.approvals === "elevate" || info.approvals === "live" };
  const list = items.map(i => `- ${i.label}`).join("\n");
  return {
    state: next,
    prompt: t().confirmed(list),
  };
}

class TurnView {
  private readonly writer: TranscriptWriter;
  private readonly runId: string;
  private steps = new Map<string, { id: string; title: string }>();
  private hidden = new Set<string>();

  constructor(runId: string) {
    this.runId = runId;
    this.writer = new TranscriptWriter(runId, { trimThinking: true });
  }

  get written(): string {
    return this.writer.written;
  }

  text(chunk: string) {
    this.writer.text(chunk);
  }

  thought(chunk: string) {
    this.writer.thought(chunk);
  }

  tool(id: string, title: string, kind: AgentToolKind, status: "running" | "done" | "failed", detail: string | null, trace: ToolTrace | null = null): void {
    this.writer.pause();
    if (this.hidden.has(id)) return;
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

  pause() {
    this.writer.pause();
  }

  finish(finalText: string) {
    this.writer.pause();
    for (const step of this.steps.values()) update(this.runId, step.id, { type: "close", stepOutcome: "done" });
    this.writer.finish(finalText);
  }
}

function friendlyFailure(detail: string | null, kind: AgentToolKind): string | null {
  if (!detail) return null;
  if (/haven't granted|requested permissions/i.test(detail)) return t().blocked;
  if (/user denied|declined this tool call|denied permission/i.test(detail)) return t().denied;
  if (kind === "search" || kind === "fetch") return t().noAnswer;
  if (lang() !== "en" && isTechnicalError(detail)) return t().failedPlain;
  return detail;
}

const NEVER_WHOLE = new Set(["bash", "powershell", "write", "edit", "multiedit", "notebookedit", "webfetch"]);

/** Claude Code: `--allowedTools` só com o comando ou o arquivo exato que foi negado; nunca a ferramenta inteira. */
export function scopedGrant(d: Denial): string | null {
  const { tool, target } = d;
  if (/^mcp__[\w-]+__\w+$/.test(tool)) return tool;
  if (!NEVER_WHOLE.has(tool.toLowerCase())) return /^[A-Za-z][\w-]{0,60}$/.test(tool) ? tool : null;
  if (!target) return null;
  if (tool === "Bash" || tool === "PowerShell") return `${tool}(${target.trim()})`;
  if (tool === "WebFetch") return null;
  const drive = /^([a-z]):[\\/]+(.+)$/i.exec(target.trim());
  if (!drive?.[1] || !drive[2]) return null;
  return `Edit(//${drive[1].toLowerCase()}/${drive[2].replace(/[\\/]+/g, "/")})`;
}

function deniedLabel({ tool, detail, target }: Denial): string {
  const s = t();
  if (target && (tool === "Bash" || tool === "PowerShell")) return `${s.runCommand}: ${target}`;
  if (target) return s.write(`\`${target}\``);
  const write = /permissions? to write to (.+?), but/i.exec(detail)?.[1];
  if (write) return s.write(`\`${write}\``);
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

const MAX_KEPT_RESULT = 64_000;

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
