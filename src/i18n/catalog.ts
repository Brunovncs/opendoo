import { actions, categories, collections, mcps, passwordField } from "@/data/catalog";
import type { Action, CategoryId, InputField } from "@/data/types";
import type { Lang } from "./index";

/**
 * O catálogo é escrito em português (data/catalog.ts); o inglês e o espanhol são traduções por id, em
 * data/catalog-text. Trocar de idioma troca os textos nos próprios objetos do catálogo: quem importa `actions`,
 * `actionById` e companhia continua igual, e a árvore do React é montada de novo (LangRoot em main.tsx).
 */
export type InputFieldText = Pick<InputField, "title" | "detail" | "label" | "placeholder" | "submitLabel" | "note">;

export interface ActionText {
  name: string;
  summary: string;
  description: string;
  /** Mesmo número de passos, na mesma ordem, que no português. */
  steps: string[];
  can: string[];
  never: string[];
  tags: string[];
  input?: InputFieldText;
}

interface McpText {
  name: string;
  description: string;
  /** As mesmas chaves das `labels` em português. */
  labels?: Record<string, string>;
}

export interface CatalogText {
  categories: Record<CategoryId, string>;
  passwordField: InputFieldText;
  mcps: Record<string, McpText>;
  actions: Record<string, ActionText>;
  collections: Record<string, { name: string; description: string }>;
}

const inputText = (f: InputField): InputFieldText => ({ title: f.title, detail: f.detail, label: f.label, placeholder: f.placeholder, submitLabel: f.submitLabel, note: f.note });

/** O português original, guardado antes da primeira troca. */
let original: CatalogText | null = null;

function snapshot(): CatalogText {
  return {
    categories: Object.fromEntries(categories.map(c => [c.id, c.name])) as Record<CategoryId, string>,
    passwordField: inputText(passwordField),
    mcps: Object.fromEntries(mcps.map(m => [m.id, { name: m.name, description: m.description, labels: m.labels && { ...m.labels } }])),
    actions: Object.fromEntries(
      actions.map(a => [
        a.id,
        { name: a.name, summary: a.summary, description: a.description, steps: [...a.steps], can: [...a.can], never: [...a.never], tags: [...a.tags], input: a.input && inputText(a.input) },
      ]),
    ),
    collections: Object.fromEntries(collections.map(c => [c.id, { name: c.name, description: c.description }])),
  };
}

function setInput(field: InputField, text: InputFieldText | undefined) {
  if (!text) return;
  Object.assign(field, text);
  if (text.placeholder === undefined) delete field.placeholder;
}

function applyAction(action: Action, text: ActionText | undefined) {
  if (!text) return;
  action.name = text.name;
  action.summary = text.summary;
  action.description = text.description;
  action.steps = [...text.steps];
  action.can = [...text.can];
  action.never = [...text.never];
  action.tags = [...text.tags];
  // A caixa de senha é o mesmo objeto em várias ações: ela muda uma vez, com passwordField.
  if (action.input && action.input !== passwordField) setInput(action.input, text.input);
}

/** Põe os textos do catálogo no idioma pedido. O português volta do original guardado. */
export function applyCatalogLanguage(lang: Lang, translation: CatalogText | null) {
  original ??= snapshot();
  const text = lang === "pt-BR" || !translation ? original : translation;
  for (const c of categories) c.name = text.categories[c.id] || original.categories[c.id] || c.name;
  setInput(passwordField, text.passwordField);
  for (const m of mcps) {
    const t = text.mcps[m.id];
    if (!t) continue;
    m.name = t.name;
    m.description = t.description;
    // Parte sempre do português: trocando de idioma não sobra rótulo do anterior.
    const labels = original.mcps[m.id]?.labels;
    if (labels || t.labels) m.labels = { ...labels, ...t.labels };
  }
  for (const a of actions) applyAction(a, text.actions[a.id]);
  for (const c of collections) {
    const t = text.collections[c.id];
    if (!t) continue;
    c.name = t.name;
    c.description = t.description;
  }
}
