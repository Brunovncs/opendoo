/** Toda chave do localStorage fica aqui; o teste de storage confere que ninguém escreve o nome à mão. */
export const storageKeys = {
  state: "opendoo:v2",
  runPrefix: "opendoo:v2:run:",
  backup: "opendoo:v2:copia-de-seguranca",
  agentModels: "opendoo:agent-models",
  language: "opendoo:idioma",
  installerLanguage: "opendoo:idioma-instalador",
  lastVersion: "opendoo:lastVersion",
  updatePending: "opendoo:update-pending",
} as const;

/** Prefixo do nome antigo (Doable, até a 0.3.0), trocado ao abrir (legacy.ts). */
export const LEGACY_PREFIX = "doable:";
