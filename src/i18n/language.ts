import { installerLanguage, setLanguage } from "@/agent/bridge";
import { loadCatalogText } from "@/data/catalog-text";
import { storageKeys } from "@/state/storageKeys";
import { applyCatalogLanguage } from "./catalog";
import { isLang, lang, setLang, type Lang } from "./index";

/** O idioma escolhido no app, fora do estado: "Recomeçar do zero" não muda o idioma. */
const LANG_KEY = storageKeys.language;
/** O último idioma do instalador que o app viu. Uma instalação nova com outro idioma vale mais que a escolha antiga. */
const INSTALLER_KEY = storageKeys.installerLanguage;

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Sem armazenamento o idioma vale só até fechar.
  }
}

/** O catálogo traduzido entra antes do idioma: a tela montada de novo já nasce com os textos certos. */
async function apply(next: Lang) {
  const translation = next === "pt-BR" ? null : await loadCatalogText(next).catch(() => null);
  applyCatalogLanguage(next, translation);
  setLang(next);
  // As ferramentas do OpenDoo (Rust) também respondem neste idioma.
  void setLanguage(next);
}

/**
 * O idioma ao abrir. Na ordem: o do instalador, se mudou desde a última vez (instalar de novo escolhendo outro
 * idioma); o escolhido no app; o do instalador; inglês.
 */
export async function initLanguage(): Promise<Lang> {
  const installer = await installerLanguage();
  const saved = read(LANG_KEY);
  const seen = read(INSTALLER_KEY);
  let next: Lang = "en";
  if (isLang(installer) && installer !== seen) {
    next = installer;
    write(INSTALLER_KEY, installer);
    write(LANG_KEY, installer);
  } else if (isLang(saved)) next = saved;
  else if (isLang(installer)) next = installer;
  await apply(next);
  if (typeof document !== "undefined") document.documentElement.lang = next;
  return next;
}

/** Troca o idioma pelo app (Configurações). A tela inteira é montada de novo no idioma novo. */
export async function chooseLanguage(next: Lang): Promise<void> {
  write(LANG_KEY, next);
  if (next !== lang()) await apply(next);
}
