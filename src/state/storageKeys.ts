/**
 * Todas as chaves que o OpenDoo usa no localStorage, num lugar só. Quem lê ou grava uma delas importa daqui; uma chave
 * nova entra nesta lista (e o teste de storage confere que ninguém escreve o nome à mão).
 */
export const storageKeys = {
  /** Configurações, favoritos, conexões e a ordem das conversas (`runIds`), com o número do formato (`schema`). */
  state: "opendoo:v2",
  /** Cada conversa na sua chave: `opendoo:v2:run:<id>`. */
  runPrefix: "opendoo:v2:run:",
  /** O salvo que não deu para ler inteiro, guardado antes de o app gravar por cima. */
  backup: "opendoo:v2:copia-de-seguranca",
  /** O modelo escolhido para cada agente na tela de conexão. */
  agentModels: "opendoo:agent-models",
  /** O idioma escolhido no app. */
  language: "opendoo:idioma",
  /** O idioma que o instalador passou na primeira abertura. */
  installerLanguage: "opendoo:idioma-instalador",
  /** A versão do app na última abertura, para mostrar as novidades depois de atualizar. */
  lastVersion: "opendoo:lastVersion",
  /** Uma atualização começou a instalar: de que versão, para qual e quando. */
  updatePending: "opendoo:update-pending",
} as const;

/** O prefixo das chaves do nome antigo (Doable, até a 0.3.0), trocado ao abrir (legacy.ts). */
export const LEGACY_PREFIX = "doable:";
