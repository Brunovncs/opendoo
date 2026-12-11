import type { CatalogText } from "@/i18n/catalog";
import type { Lang } from "@/i18n";

type Translated = Exclude<Lang, "pt-BR">;

type Half = Partial<CatalogText> & Pick<CatalogText, "actions">;

/** Cada idioma vem em duas metades; juntas, têm tudo o que `CatalogText` pede (o teste do catálogo confere). */
const join = ([{ part: a }, { part: b }]: [{ part: Half }, { part: Half }]): CatalogText => ({ ...a, ...b, actions: { ...a.actions, ...b.actions } }) as CatalogText;

/** Carregadas só quando pedidas: quem abre em português não baixa nenhuma. */
const loaders: Record<Translated, () => Promise<CatalogText>> = {
  en: async () => join(await Promise.all([import("./en-a"), import("./en-b")])),
  es: async () => join(await Promise.all([import("./es-a"), import("./es-b")])),
  fr: async () => join(await Promise.all([import("./fr-a"), import("./fr-b")])),
  "zh-CN": async () => join(await Promise.all([import("./zh-a"), import("./zh-b")])),
  ja: async () => join(await Promise.all([import("./ja-a"), import("./ja-b")])),
};

const loaded = new Map<Translated, Promise<CatalogText>>();

export function loadCatalogText(lang: Translated): Promise<CatalogText> {
  let pending = loaded.get(lang);
  if (!pending) {
    pending = loaders[lang]();
    loaded.set(lang, pending);
    // Falhou (arquivo não veio): a próxima troca tenta de novo.
    pending.catch(() => loaded.delete(lang));
  }
  return pending;
}
