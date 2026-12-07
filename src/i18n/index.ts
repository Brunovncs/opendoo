import { createSignal } from "@/lib/signal";

/**
 * Os idiomas do OpenDoo. O inglês é o padrão: o instalador grava o escolhido no registro e o app abre nele
 * (language.ts). Os textos ficam junto de quem os usa, nos três idiomas, com `texts`.
 */
export type Lang = "en" | "pt-BR" | "es";

export const languages: { value: Lang; label: string }[] = [
  { value: "en", label: "English" },
  { value: "pt-BR", label: "Português (Brasil)" },
  { value: "es", label: "Español" },
];

export const isLang = (value: unknown): value is Lang => value === "en" || value === "pt-BR" || value === "es";

const current = createSignal<Lang>("en");

/** O idioma de agora. Lido na hora de montar cada texto, não na importação do módulo. */
export const lang = (): Lang => current.get();

/** Para Intl e toLocaleString: o inglês formata como nos Estados Unidos (1,234.5; Jan 5). */
export const locale = (): string => (lang() === "en" ? "en-US" : lang());

/** Troca o idioma e avisa quem escuta. Quem chama de fora do i18n é language.ts, que também traduz o catálogo. */
export function setLang(next: Lang) {
  if (next === lang()) return;
  if (typeof document !== "undefined") document.documentElement.lang = next;
  current.set(next);
}

export const useLang = current.use;

type Entry = string | ((...args: never[]) => string);
type Dict = Record<string, Entry>;
/** Os outros idiomas têm exatamente as chaves do inglês, e as funções os mesmos parâmetros. */
type Same<T extends Dict> = { [K in keyof T]: T[K] };

/**
 * Os textos de um módulo nos três idiomas. Devolve uma função que entrega os do idioma de agora: chame dentro da
 * renderização ou da função que monta o texto, nunca guarde o resultado no módulo.
 *
 *   const t = texts({ en: { title: "Settings", runs: (n: number) => `${n} runs` }, "pt-BR": {...}, es: {...} });
 *   t().title; t().runs(3);
 */
export function texts<T extends Dict>(all: { en: T; "pt-BR": Same<T>; es: Same<T> }): () => T {
  const t = () => all[lang()] as T;
  tables.set(t, [all.en, all["pt-BR"] as T, all.es as T]);
  return t;
}

const tables = new WeakMap<() => Dict, Dict[]>();

/**
 * Os textos de `t` nos três idiomas, para reconhecer o que o OpenDoo escreveu antes: o histórico fica salvo e o idioma
 * pode mudar no meio de uma conversa. A tabela de `texts` é a fonte única; ninguém repete as traduções à mão.
 */
export function allLangs<T extends Dict>(t: () => T): T[] {
  const table = tables.get(t);
  if (!table) throw new Error("allLangs só aceita o que texts() devolveu");
  return table as T[];
}

/** Um texto solto nos três idiomas, para listas e constantes pequenas. */
export const tr = (en: string, pt: string, es: string): string => (lang() === "pt-BR" ? pt : lang() === "es" ? es : en);
