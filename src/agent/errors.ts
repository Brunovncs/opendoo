import type { CloudProvider } from "@/data/connections";
import { lang, texts } from "@/i18n";
import { clockTime } from "@/lib/format";
import type { ErrorFix } from "@/state/types";
import { failureOf, type FailCause, type FailKind } from "./failure";

const t = texts({
  en: {
    context: "The conversation got too big for the model's memory. Start a new conversation; with the local AI, you can also increase the context size in its settings.",
    node: "Node.js isn't installed on this computer, and this tool needs it. Install the LTS version from nodejs.org and try again.",
    empty: "Something went wrong, with no more details.",
    refused: "The local AI program didn't respond. Check that LM Studio or Ollama is open, with the server turned on.",
    key: "The access key was refused. Check the key or connect the account again.",
    credits: "The account is out of credits. Add credits and try again.",
    rate: "The usage limit has been reached for now. Wait a moment and try again.",
    timeout: "The response took too long. Try again in a moment.",
    offline: "No internet connection. Check your network and try again.",
    wrong: "Something went wrong: ",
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
    storage: "Couldn't write to this computer's disk.",
    permission: "Windows denied access to this file or folder.",
  },
  "pt-BR": {
    context: "A conversa ficou grande demais para a memória do modelo. Comece uma conversa nova; com a IA local, também dá para aumentar o tamanho do contexto nas configurações dela.",
    node: "O Node.js não está instalado neste computador, e esta ferramenta precisa dele. Instale a versão LTS em nodejs.org e tente de novo.",
    empty: "Algo deu errado, sem mais detalhes.",
    refused: "O programa de IA local não respondeu. Confira se o LM Studio ou o Ollama está aberto, com o servidor ligado.",
    key: "A chave de acesso foi recusada. Confira a chave ou conecte a conta de novo.",
    credits: "Acabaram os créditos da conta. Adicione créditos e tente de novo.",
    rate: "O limite de uso foi atingido por agora. Espere alguns instantes e tente de novo.",
    timeout: "A resposta demorou demais. Tente de novo em instantes.",
    offline: "Sem conexão com a internet. Confira a rede e tente de novo.",
    wrong: "Algo deu errado: ",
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
    storage: "Não deu para gravar no disco deste computador.",
    permission: "O Windows negou o acesso a este arquivo ou pasta.",
  },
  es: {
    context: "La conversación se volvió demasiado grande para la memoria del modelo. Empieza una conversación nueva; con la IA local, también puedes aumentar el tamaño del contexto en su configuración.",
    node: "Node.js no está instalado en esta computadora, y esta herramienta lo necesita. Instala la versión LTS desde nodejs.org e inténtalo de nuevo.",
    empty: "Algo salió mal, sin más detalles.",
    refused: "El programa de IA local no respondió. Revisa que LM Studio u Ollama esté abierto, con el servidor encendido.",
    key: "La clave de acceso fue rechazada. Revisa la clave o vuelve a conectar la cuenta.",
    credits: "La cuenta se quedó sin créditos. Agrega créditos e inténtalo de nuevo.",
    rate: "Se alcanzó el límite de uso por ahora. Espera unos instantes e inténtalo de nuevo.",
    timeout: "La respuesta tardó demasiado. Inténtalo de nuevo en unos instantes.",
    offline: "Sin conexión a internet. Revisa la red e inténtalo de nuevo.",
    wrong: "Algo salió mal: ",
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
    storage: "No se pudo escribir en el disco de esta computadora.",
    permission: "Windows negó el acceso a este archivo o carpeta.",
  },
});

/**
 * O erro que vai para a tela, em linguagem de leigo e no idioma do app. O Rust já traduz boa parte
 * (src-tauri/src/cloud.rs, `http_error`), mas o que vem cru do programa de IA, do Node ou da rede chega em inglês e
 * com código. Mensagem que o Rust já traduziu passa como veio; o resto fica legível, sem pilha nem JSON.
 */
export function friendlyError(raw: unknown): string {
  const s = t();
  const failure = failureOf(raw);
  // A causa que o Rust classificou vale mais que o texto; o texto cru (CLI, MCP, Node) ainda passa pelas regras abaixo.
  const byCause = failure.cause ? causeText(failure.cause) : null;
  if (byCause) return byCause;
  const text = failure.message.trim();
  const low = text.toLowerCase();

  if (contextOverflow(low)) return s.context;
  if (
    /não achei o node|o node\.js está instalado\?|is node\.js installed\?|está instalado node\.js\?|node(\.js)? (was )?not found|'(node|npx)' is not recognized|spawn npx|enoent.*\bnpx\b|\bnpx\b[\s\S]*\bnode\.js\b/i.test(text)
  )
    return s.node;
  if (!text) return s.empty;
  // O que o Rust já traduziu traz o nome do programa ou do provedor; fica como está, sem a sigla técnica.
  if (looksPortuguese(text) || looksSpanish(text)) return plainMcp(text);

  if (/econnrefused|connection refused|actively refused/i.test(text)) return s.refused;
  if (/\b(401|403)\b|unauthori[sz]ed|forbidden|invalid.{0,10}api.?key|incorrect api key/i.test(text)) return s.key;
  if (/\b402\b|insufficient.{0,10}(credit|quota|balance)|payment required/i.test(text)) return s.credits;
  if (/\b429\b|rate.?limit|too many requests/i.test(text)) return s.rate;
  if (/timed? ?out|timeout/i.test(text)) return s.timeout;
  if (/enotfound|getaddrinfo|dns|network is unreachable|enetunreach|offline|no internet|failed to fetch|error sending request/i.test(text)) return s.offline;
  // Em inglês, uma frase pronta (o Rust traduzido) não distingue do erro cru pelo idioma: vale a forma de frase.
  if (lang() === "en" && looksLikeSentence(text)) return plainMcp(text);
  return legible(text, s.wrong);
}

/** O pedido não coube no contexto do modelo. O runner tenta de novo com o histórico resumido antes de desistir. */
export function isContextError(raw: unknown): boolean {
  const failure = failureOf(raw);
  return failure.cause?.kind === "contextTooLong" || contextOverflow(failure.message.toLowerCase());
}

/** A hora em que um limite volta, no relógio da pessoa ("14:30"). */
/** A frase de cada causa. `unknown` não tem: aí vale o texto. */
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

/** Onde a execução rodou, para escolher a ação certa depois de um erro. */
export type FixTarget = { engine: "local" } | { engine: "cloud"; provider: CloudProvider } | { engine: "agent" };

const NODE_URL = "https://nodejs.org/en/download";
const OPENROUTER_CREDITS = "https://openrouter.ai/settings/credits";

/** A ação de cada causa, com botões e rotas que já existem. Sem ação boa, nenhum botão. */
export function fixFor(kind: FailKind | undefined, target: FixTarget): ErrorFix | null {
  switch (kind) {
    case "auth":
    case "notInstalled":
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
    case "nodeMissing":
      return { kind: "link", url: NODE_URL, label: "node" };
    default:
      return null;
  }
}

/** LM Studio, llama.cpp, Ollama e os provedores avisam o contexto cheio cada um de um jeito. */
function contextOverflow(low: string): boolean {
  return (
    /context (length|window|size)|maximum context|n_ctx|exceeds? the context|context overflow|prompt is too long|tokens to keep|reduce the length of the messages/.test(low) ||
    /contexto (estourou|cheio|lleno|se llenó)|memória do modelo|memoria del modelo|model's memory/.test(low)
  );
}

const looksPortuguese = (text: string) => /[ãõçáéíóúâêô]|\b(não|você|erro|falh|conex|tente|modelo)\b/i.test(text);

const looksSpanish = (text: string) => /[ñ¿¡]|\b(no pude|intenta|inténtalo|revisa|conexión|falló)\b/i.test(text);

/** Uma linha só, com maiúscula no começo e pontuação no fim, sem JSON nem prefixo de biblioteca ("Error: "). */
const looksLikeSentence = (text: string) => /^[A-Z][^\n{}]*[.!?)]$/.test(text) && !/^[\w:]+:\s/.test(text);

/** "Este MCP" das mensagens do Rust vira o nome que a pessoa conhece. */
const plainMcp = (text: string) => text.replace(/\bEste MCP\b/g, lang() === "es" ? "Esta herramienta" : "Esta ferramenta").replace(/\bThis MCP\b/g, "This tool");

/** Tira o que não ajuda a pessoa (JSON, pilha, prefixos de biblioteca) e deixa uma frase curta. */
function legible(text: string, prefix: string): string {
  const firstLine = text.split(/\r?\n/).find(line => line.trim() && !/^\s*at\s/.test(line)) ?? text;
  const clean = firstLine
    .replace(/^(error|reqwest::error|tauri error):\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();
  const short = clean.length > 240 ? `${clean.slice(0, 237)}...` : clean;
  return `${prefix}${short}`;
}
