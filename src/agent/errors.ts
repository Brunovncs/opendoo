import type { CloudProvider } from "@/data/connections";
import { lang, texts } from "@/i18n";
import { clockTime } from "@/lib/format";
import type { ErrorFix } from "@/state/types";
import { failureOf, type FailCause, type FailKind } from "./failure";

const t = texts({
  en: {
    context: "The conversation got too big for the model's memory. Start a new conversation; with the local AI, you can also increase the context size in its settings.",
    node: "Couldn't prepare the tools on this computer. OpenDoo tries again on the next action.",
    empty: "Something went wrong, with no more details.",
    refused: "The local AI program didn't respond. Check that LM Studio or Ollama is open, with the server turned on.",
    key: "The access key was refused. Check the key or connect the account again.",
    credits: "The account is out of credits. Add credits and try again.",
    rate: "The usage limit has been reached for now. Wait a moment and try again.",
    timeout: "The response took too long. Try again in a moment.",
    offline: "No internet connection. Check your network and try again.",
    wrong: "Something went wrong: ",
    unrecognized: "OpenDoo didn't recognize the reason. Trying again usually fixes it; if it happens again, use another AI.",
    rateWait: (s: number) => `The provider is limiting requests right now. Try again in ${s} s.`,
    usage: "The plan's usage limit has been reached.",
    usageBack: (time: string) => `The plan's usage limit has been reached. It comes back at ${time}.`,
    down: "The provider is down or overloaded right now. Try again in a few minutes.",
    stalled: "The AI stopped making progress, so OpenDoo stopped it.",
    stalledStep: (step: string) => `The step "${step}" stopped making progress, so OpenDoo stopped it.`,
    noModel: "The chosen model isn't available. Choose another model.",
    noTools: "This model doesn't use tools, which actions need. Choose another model.",
    moderation: "The provider's content filter blocked the answer.",
    cutOff: "The answer was cut off before the end.",
    interrupted: "The connection to the model dropped in the middle of the answer.",
    emptyAnswer: "The model didn't send any answer.",
    notInstalled: "The AI program isn't installed. Set it up again in Connect.",
    blocked: "This version of the AI has a known problem, so OpenDoo won't use it. Update it in Connect.",
    storage: "Couldn't write to this computer's disk.",
    permission: "Windows denied access to this file or folder.",
  },
  "pt-BR": {
    context: "A conversa ficou grande demais para a memória do modelo. Comece uma conversa nova; com a IA local, também dá para aumentar o tamanho do contexto nas configurações dela.",
    node: "Não deu para preparar as ferramentas neste computador. O OpenDoo tenta de novo na próxima ação.",
    empty: "Algo deu errado, sem mais detalhes.",
    refused: "O programa de IA local não respondeu. Confira se o LM Studio ou o Ollama está aberto, com o servidor ligado.",
    key: "A chave de acesso foi recusada. Confira a chave ou conecte a conta de novo.",
    credits: "Acabaram os créditos da conta. Adicione créditos e tente de novo.",
    rate: "O limite de uso foi atingido por agora. Espere alguns instantes e tente de novo.",
    timeout: "A resposta demorou demais. Tente de novo em instantes.",
    offline: "Sem conexão com a internet. Confira a rede e tente de novo.",
    wrong: "Algo deu errado: ",
    unrecognized: "O OpenDoo não reconheceu o motivo. Tentar de novo costuma resolver; se repetir, use outra IA.",
    rateWait: (s: number) => `O provedor está limitando os pedidos agora. Tente de novo em ${s} s.`,
    usage: "O limite de uso do plano foi atingido.",
    usageBack: (time: string) => `O limite de uso do plano foi atingido. Ele volta às ${time}.`,
    down: "O provedor está fora do ar ou sobrecarregado agora. Tente de novo em alguns minutos.",
    stalled: "A IA parou de avançar, então o OpenDoo a interrompeu.",
    stalledStep: (step: string) => `O passo "${step}" ficou sem progresso, então o OpenDoo o interrompeu.`,
    noModel: "O modelo escolhido não está disponível. Escolha outro modelo.",
    noTools: "Este modelo não usa ferramentas, que as ações precisam. Escolha outro modelo.",
    moderation: "O filtro de conteúdo do provedor bloqueou a resposta.",
    cutOff: "A resposta foi cortada antes do fim.",
    interrupted: "A conexão com o modelo caiu no meio da resposta.",
    emptyAnswer: "O modelo não mandou nenhuma resposta.",
    notInstalled: "O programa da IA não está instalado. Prepare de novo em Conectar.",
    blocked: "Esta versão da IA tem um problema conhecido, então o OpenDoo não a usa. Atualize em Conectar.",
    storage: "Não deu para gravar no disco deste computador.",
    permission: "O Windows negou o acesso a este arquivo ou pasta.",
  },
  es: {
    context: "La conversación se volvió demasiado grande para la memoria del modelo. Empieza una conversación nueva; con la IA local, también puedes aumentar el tamaño del contexto en su configuración.",
    node: "No se pudieron preparar las herramientas en esta computadora. OpenDoo lo intenta de nuevo en la próxima acción.",
    empty: "Algo salió mal, sin más detalles.",
    refused: "El programa de IA local no respondió. Revisa que LM Studio u Ollama esté abierto, con el servidor encendido.",
    key: "La clave de acceso fue rechazada. Revisa la clave o vuelve a conectar la cuenta.",
    credits: "La cuenta se quedó sin créditos. Agrega créditos e inténtalo de nuevo.",
    rate: "Se alcanzó el límite de uso por ahora. Espera unos instantes e inténtalo de nuevo.",
    timeout: "La respuesta tardó demasiado. Inténtalo de nuevo en unos instantes.",
    offline: "Sin conexión a internet. Revisa la red e inténtalo de nuevo.",
    wrong: "Algo salió mal: ",
    unrecognized: "OpenDoo no reconoció el motivo. Intentarlo de nuevo suele resolverlo; si se repite, usa otra IA.",
    rateWait: (s: number) => `El proveedor está limitando los pedidos ahora. Inténtalo de nuevo en ${s} s.`,
    usage: "Se alcanzó el límite de uso del plan.",
    usageBack: (time: string) => `Se alcanzó el límite de uso del plan. Vuelve a las ${time}.`,
    down: "El proveedor está caído o sobrecargado ahora. Inténtalo de nuevo en unos minutos.",
    stalled: "La IA dejó de avanzar, así que OpenDoo la detuvo.",
    stalledStep: (step: string) => `El paso "${step}" se quedó sin progreso, así que OpenDoo lo detuvo.`,
    noModel: "El modelo elegido no está disponible. Elige otro modelo.",
    noTools: "Este modelo no usa herramientas, que las acciones necesitan. Elige otro modelo.",
    moderation: "El filtro de contenido del proveedor bloqueó la respuesta.",
    cutOff: "La respuesta quedó cortada antes del final.",
    interrupted: "La conexión con el modelo se cayó en medio de la respuesta.",
    emptyAnswer: "El modelo no envió ninguna respuesta.",
    notInstalled: "El programa de la IA no está instalado. Prepáralo de nuevo en Conectar.",
    blocked: "Esta versión de la IA tiene un problema conocido, así que OpenDoo no la usa. Actualízala en Conectar.",
    storage: "No se pudo escribir en el disco de esta computadora.",
    permission: "Windows negó el acceso a este archivo o carpeta.",
  },
  fr: {
    context: "La conversation est devenue trop grande pour la mémoire du modèle. Commencez une nouvelle conversation ; avec l'IA locale, vous pouvez aussi augmenter la taille du contexte dans ses paramètres.",
    node: "Impossible de préparer les outils sur cet ordinateur. OpenDoo réessaiera à la prochaine action.",
    empty: "Quelque chose s'est mal passé, sans plus de détails.",
    refused: "Le programme d'IA locale n'a pas répondu. Vérifiez que LM Studio ou Ollama est ouvert, avec le serveur activé.",
    key: "La clé d'accès a été refusée. Vérifiez la clé ou reconnectez le compte.",
    credits: "Le compte n'a plus de crédits. Ajoutez des crédits et réessayez.",
    rate: "La limite d'utilisation est atteinte pour l'instant. Attendez un moment et réessayez.",
    timeout: "La réponse a pris trop de temps. Réessayez dans un moment.",
    offline: "Pas de connexion à Internet. Vérifiez le réseau et réessayez.",
    wrong: "Quelque chose s'est mal passé : ",
    unrecognized: "OpenDoo n'a pas reconnu la raison. Réessayer règle souvent le problème ; si ça recommence, utilisez une autre IA.",
    rateWait: (s: number) => `Le fournisseur limite les requêtes en ce moment. Réessayez dans ${s} s.`,
    usage: "La limite d'utilisation du forfait est atteinte.",
    usageBack: (time: string) => `La limite d'utilisation du forfait est atteinte. Elle revient à ${time}.`,
    down: "Le fournisseur est en panne ou surchargé en ce moment. Réessayez dans quelques minutes.",
    stalled: "L'IA n'avançait plus, alors OpenDoo l'a arrêtée.",
    stalledStep: (step: string) => `L'étape "${step}" n'avançait plus, alors OpenDoo l'a arrêtée.`,
    noModel: "Le modèle choisi n'est pas disponible. Choisissez un autre modèle.",
    noTools: "Ce modèle n'utilise pas d'outils, dont les actions ont besoin. Choisissez un autre modèle.",
    moderation: "Le filtre de contenu du fournisseur a bloqué la réponse.",
    cutOff: "La réponse a été coupée avant la fin.",
    interrupted: "La connexion avec le modèle a été coupée au milieu de la réponse.",
    emptyAnswer: "Le modèle n'a envoyé aucune réponse.",
    notInstalled: "Le programme de l'IA n'est pas installé. Préparez-le à nouveau dans Votre IA.",
    blocked: "Cette version de l'IA a un problème connu, donc OpenDoo ne l'utilise pas. Mettez-la à jour dans Votre IA.",
    storage: "Impossible d'écrire sur le disque de cet ordinateur.",
    permission: "Windows a refusé l'accès à ce fichier ou dossier.",
  },
  "zh-CN": {
    context: "对话太长，超出了模型的记忆。请开始新的对话；如果用的是本地 AI，也可以在它的设置中增大上下文大小。",
    node: "无法在这台电脑上准备工具。OpenDoo 会在下一个操作时重试。",
    empty: "出了点问题，没有更多细节。",
    refused: "本地 AI 程序没有响应。请检查 LM Studio 或 Ollama 是否已打开，并且服务器已开启。",
    key: "访问密钥被拒绝。请检查密钥，或重新连接账户。",
    credits: "账户额度已用完。请充值后再试。",
    rate: "暂时达到了使用上限。请稍等片刻再试。",
    timeout: "响应时间太长。请稍后再试。",
    offline: "没有网络连接。请检查网络后再试。",
    wrong: "出了点问题：",
    unrecognized: "OpenDoo 没认出原因。再试一次通常就能解决；如果还出现，换一个 AI。",
    rateWait: (s: number) => `服务商现在正在限制请求。请在 ${s} 秒后再试。`,
    usage: "已达到套餐的使用上限。",
    usageBack: (time: string) => `已达到套餐的使用上限。将在 ${time} 恢复。`,
    down: "服务商现在宕机或过载。请过几分钟再试。",
    stalled: "AI 不再有进展，所以 OpenDoo 停止了它。",
    stalledStep: (step: string) => `步骤“${step}”不再有进展，所以 OpenDoo 停止了它。`,
    noModel: "所选模型不可用。请选择其他模型。",
    noTools: "这个模型不使用工具，而操作需要工具。请选择其他模型。",
    moderation: "服务商的内容过滤器拦截了回答。",
    cutOff: "回答在结束前被截断了。",
    interrupted: "与模型的连接在回答中途断开了。",
    emptyAnswer: "模型没有发送任何回答。",
    notInstalled: "AI 程序没有安装。请在“你的 AI”中重新设置。",
    blocked: "这个版本的 AI 有已知问题，所以 OpenDoo 不会使用它。请在“你的 AI”中更新。",
    storage: "无法写入这台电脑的磁盘。",
    permission: "Windows 拒绝访问这个文件或文件夹。",
  },
  ja: {
    context: "会話が長くなりすぎて、モデルのメモリに収まりません。新しい会話を始めてください。ローカル AI の場合は、その設定でコンテキスト サイズを増やすこともできます。",
    node: "このコンピューターでツールを準備できませんでした。OpenDoo は次のアクションでもう一度試します。",
    empty: "問題が発生しました。詳しい情報はありません。",
    refused: "ローカル AI のプログラムが応答しませんでした。LM Studio または Ollama が開いていて、サーバーがオンになっているか確認してください。",
    key: "アクセス キーが拒否されました。キーを確認するか、アカウントをもう一度接続してください。",
    credits: "アカウントのクレジットがなくなりました。クレジットを追加して、もう一度お試しください。",
    rate: "今は使用量の上限に達しています。少し待ってから、もう一度お試しください。",
    timeout: "応答に時間がかかりすぎました。少ししてから、もう一度お試しください。",
    offline: "インターネットに接続されていません。ネットワークを確認して、もう一度お試しください。",
    wrong: "問題が発生しました：",
    unrecognized: "OpenDooは原因を特定できませんでした。もう一度試すとたいてい直ります。繰り返す場合は別のAIを使ってください。",
    rateWait: (s: number) => `プロバイダーが今リクエストを制限しています。${s} 秒後にもう一度お試しください。`,
    usage: "プランの使用量の上限に達しました。",
    usageBack: (time: string) => `プランの使用量の上限に達しました。${time} に戻ります。`,
    down: "プロバイダーが今ダウンしているか、混み合っています。数分後にもう一度お試しください。",
    stalled: "AI が進まなくなったため、OpenDoo が停止しました。",
    stalledStep: (step: string) => `ステップ「${step}」が進まなくなったため、OpenDoo が停止しました。`,
    noModel: "選んだモデルは利用できません。別のモデルを選んでください。",
    noTools: "このモデルはツールを使いませんが、アクションにはツールが必要です。別のモデルを選んでください。",
    moderation: "プロバイダーのコンテンツ フィルターが回答をブロックしました。",
    cutOff: "回答が最後まで届かずに途切れました。",
    interrupted: "回答の途中でモデルとの接続が切れました。",
    emptyAnswer: "モデルから回答が届きませんでした。",
    notInstalled: "AI のプログラムがインストールされていません。「あなたの AI」でもう一度セットアップしてください。",
    blocked: "このバージョンの AI には既知の問題があるため、OpenDoo は使いません。「あなたの AI」で更新してください。",
    storage: "このコンピューターのディスクに書き込めませんでした。",
    permission: "Windows がこのファイルまたはフォルダーへのアクセスを拒否しました。",
  },
});

export function friendlyError(raw: unknown): string {
  const known = explain(raw);
  return known ?? legible(failureOf(raw).message.trim(), t().wrong);
}

/** A primeira linha legível de um erro que nenhuma regra reconheceu; `null` se alguma reconheceu. */
export function unrecognizedError(raw: unknown): string | null {
  return explain(raw) === null ? legible(failureOf(raw).message.trim(), "") : null;
}

export const unrecognizedText = () => t().unrecognized;

function explain(raw: unknown): string | null {
  const s = t();
  const failure = failureOf(raw);
  const byCause = failure.cause ? causeText(failure.cause) : null;
  if (byCause) return byCause;
  const text = failure.message.trim();
  const low = text.toLowerCase();

  if (contextOverflow(low)) return s.context;
  if (!text) return s.empty;
  if (looksPortuguese(text) || looksSpanish(text) || looksFrench(text) || looksCjk(text)) return plainMcp(text);

  if (/econnrefused|connection refused|actively refused/i.test(text)) return s.refused;
  if (/\b(401|403)\b|unauthori[sz]ed|forbidden|invalid.{0,10}api.?key|incorrect api key/i.test(text)) return s.key;
  if (/\b402\b|insufficient.{0,10}(credit|quota|balance)|payment required/i.test(text)) return s.credits;
  if (/\b429\b|rate.?limit|too many requests/i.test(text)) return s.rate;
  if (/timed? ?out|timeout/i.test(text)) return s.timeout;
  if (/enotfound|getaddrinfo|dns|network is unreachable|enetunreach|offline|no internet|failed to fetch|error sending request/i.test(text)) return s.offline;
  // Em inglês, o texto já traduzido pelo Rust não se distingue pelo idioma: vale a forma de frase.
  if (lang() === "en" && looksLikeSentence(text)) return plainMcp(text);
  return null;
}

export function isContextError(raw: unknown): boolean {
  const failure = failureOf(raw);
  return failure.cause?.kind === "contextTooLong" || contextOverflow(failure.message.toLowerCase());
}

function causeText(cause: FailCause): string | null {
  const s = t();
  switch (cause.kind) {
    case "auth":
      return s.key;
    case "credits":
      return s.credits;
    case "rateLimit":
      return cause.retryAfterS ? s.rateWait(Math.ceil(cause.retryAfterS)) : s.rate;
    case "usageLimit":
      return cause.resetsAt ? s.usageBack(clockTime(cause.resetsAt)) : s.usage;
    case "down":
      return s.down;
    case "network":
      return s.offline;
    case "timeout":
      return s.timeout;
    case "stalled":
      return cause.step ? s.stalledStep(cause.step) : s.stalled;
    case "contextTooLong":
      return s.context;
    case "noModel":
      return s.noModel;
    case "noTools":
      return s.noTools;
    case "moderation":
      return s.moderation;
    case "cutOff":
      return s.cutOff;
    case "interrupted":
      return s.interrupted;
    case "emptyAnswer":
      return s.emptyAnswer;
    case "notInstalled":
      return s.notInstalled;
    case "blocked":
      return s.blocked;
    case "nodeMissing":
      return s.node;
    case "storage":
      return s.storage;
    case "permission":
      return s.permission;
    case "unknown":
      return null;
  }
}

export type FixTarget = { engine: "local" } | { engine: "cloud"; provider: CloudProvider } | { engine: "agent" };

const OPENROUTER_CREDITS = "https://openrouter.ai/settings/credits";

export function fixFor(kind: FailKind | undefined, target: FixTarget): ErrorFix | null {
  switch (kind) {
    case "auth":
    case "notInstalled":
    case "blocked":
      return target.engine === "local" ? null : { kind: "route", to: "connect", label: "reconnect" };
    case "credits":
      return target.engine === "cloud" && target.provider === "openrouter" ? { kind: "link", url: OPENROUTER_CREDITS, label: "credits" } : null;
    case "rateLimit":
    case "down":
    case "network":
    case "timeout":
    case "interrupted":
    case "stalled":
    case "emptyAnswer":
    case "nodeMissing":
      return { kind: "retry" };
    case "cutOff":
      return target.engine === "local" ? { kind: "route", to: "settings", label: "settings" } : { kind: "retry" };
    case "contextTooLong":
      return target.engine === "local" ? { kind: "route", to: "settings", label: "settings" } : null;
    case "noModel":
    case "noTools":
    case "moderation":
      if (target.engine === "local") return { kind: "route", to: "settings", label: "otherModel" };
      return target.engine === "cloud" ? { kind: "route", to: "connect", label: "otherModel" } : null;
    case "usageLimit":
      return { kind: "route", to: "connect", label: "otherAi" };
    default:
      return null;
  }
}

function contextOverflow(low: string): boolean {
  return (
    /context (length|window|size)|maximum context|n_ctx|exceeds? the context|context overflow|prompt is too long|tokens to keep|reduce the length of the messages/.test(low) ||
    /contexto (estourou|cheio|lleno|se llenó)|contexte (plein|saturé)|上下文已满|コンテキストがいっぱい|memória do modelo|memoria del modelo|mémoire du modèle|model's memory|模型的记忆|モデルのメモリ/.test(low)
  );
}

const looksPortuguese = (text: string) => /[ãõçáéíóúâêô]|\b(não|você|erro|falh|conex|tente|modelo)\b/i.test(text);

const looksSpanish = (text: string) => /[ñ¿¡]|\b(no pude|intenta|inténtalo|revisa|conexión|falló)\b/i.test(text);

const looksFrench = (text: string) => /[àèùœ«»]|\b(impossible de|réessayez|vérifiez|connexion|erreur|n'a pas pu)\b/i.test(text);

const looksCjk = (text: string) => /[\u3040-\u30ff\u3400-\u9fff]/.test(text);

const looksLikeSentence = (text: string) => /^[A-Z][^\n{}]*[.!?)]$/.test(text) && !/^[\w:]+:\s/.test(text);

const plainMcp = (text: string) =>
  text
    .replace(/\bEste MCP\b/g, lang() === "es" ? "Esta herramienta" : "Esta ferramenta")
    .replace(/\bThis MCP\b/g, "This tool")
    .replace(/\bCe MCP\b/g, "Cet outil")
    .replace(/此 MCP/g, "此工具")
    .replace(/この MCP/g, "このツール");

function legible(text: string, prefix: string): string {
  const firstLine = text.split(/\r?\n/).find(line => line.trim() && !/^\s*at\s/.test(line)) ?? text;
  const clean = firstLine
    .replace(/^(error|reqwest::error|tauri error):\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();
  const short = clean.length > 240 ? `${clean.slice(0, 237)}...` : clean;
  return `${prefix}${short}`;
}
