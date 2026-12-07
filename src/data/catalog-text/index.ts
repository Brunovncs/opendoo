import type { CatalogText } from "@/i18n/catalog";

/**
 * As traduções do catálogo, por idioma, carregadas só quando pedidas: quem abre em português não baixa nenhuma.
 * O português é o próprio data/catalog.ts.
 */
const loaders: Record<"en" | "es", () => Promise<CatalogText>> = {
  en: async () => {
    const [{ part: a }, { part: b }] = await Promise.all([import("./en-a"), import("./en-b")]);
    return { ...a, ...b, actions: { ...a.actions, ...b.actions } };
  },
  es: async () => {
    const [{ part: a }, { part: b }] = await Promise.all([import("./es-a"), import("./es-b")]);
    return { ...a, ...b, actions: { ...a.actions, ...b.actions } };
  },
};

const loaded = new Map<"en" | "es", Promise<CatalogText>>();

export function loadCatalogText(lang: "en" | "es"): Promise<CatalogText> {
  let pending = loaded.get(lang);
  if (!pending) {
    pending = loaders[lang]();
    loaded.set(lang, pending);
    // Falhou (arquivo não veio): a próxima troca tenta de novo.
    pending.catch(() => loaded.delete(lang));
  }
  return pending;
}
