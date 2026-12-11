import { createSignal } from "@/lib/signal";

export type Lang = "en" | "pt-BR" | "es" | "fr" | "zh-CN" | "ja";

export const languages: { value: Lang; label: string }[] = [
  { value: "en", label: "English" },
  { value: "pt-BR", label: "Português (Brasil)" },
  { value: "es", label: "Español" },
  { value: "fr", label: "Français" },
  { value: "zh-CN", label: "简体中文" },
  { value: "ja", label: "日本語" },
];

export const isLang = (value: unknown): value is Lang => languages.some(l => l.value === value);

const current = createSignal<Lang>("en");

export const lang = (): Lang => current.get();

export const locale = (): string => (lang() === "en" ? "en-US" : lang());

export function setLang(next: Lang) {
  if (next === lang()) return;
  if (typeof document !== "undefined") document.documentElement.lang = next;
  current.set(next);
}

export const useLang = current.use;

type Entry = string | ((...args: never[]) => string);
type Dict = Record<string, Entry>;
type Same<T extends Dict> = { [K in keyof T]: T[K] };

/** Chame `t()` dentro da renderização; nunca guarde o resultado no módulo. */
export function texts<T extends Dict>(all: { en: T; "pt-BR": Same<T>; es: Same<T>; fr: Same<T>; "zh-CN": Same<T>; ja: Same<T> }): () => T {
  const t = () => all[lang()] as T;
  tables.set(t, [all.en, all["pt-BR"], all.es, all.fr, all["zh-CN"], all.ja] as T[]);
  return t;
}

const tables = new WeakMap<() => Dict, Dict[]>();

/** Para reconhecer o que o OpenDoo escreveu antes: o idioma pode mudar no meio de uma conversa. */
export function allLangs<T extends Dict>(t: () => T): T[] {
  const table = tables.get(t);
  if (!table) throw new Error("allLangs só aceita o que texts() devolveu");
  return table as T[];
}

export const tr = (all: Record<Lang, string>): string => all[lang()];
