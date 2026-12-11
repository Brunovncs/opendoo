import { texts } from "@/i18n";
import type { AgentId } from "./agents";

export type ExecMode = "external" | "local" | "openrouter" | "byok";
export type ByokProvider = "anthropic" | "openai" | "google";
export type CloudProvider = ByokProvider | "openrouter";
export type LocalRuntimeId = "lmstudio" | "ollama";

export interface ModeInfo {
  id: ExecMode;
  name: string;
  summary: string;
}

const t = texts({
  en: {
    externalName: "The AI you already use",
    externalSummary: "ChatGPT, Gemini, Claude and others",
    localName: "Local AI",
    localSummary: "Runs on your PC",
    openrouterSummary: "Hundreds of models, pay as you go",
    byokName: "API key",
    byokSummary: "Anthropic, OpenAI or Google",
  },
  "pt-BR": {
    externalName: "A IA que você já usa",
    externalSummary: "ChatGPT, Gemini, Claude e outras",
    localName: "IA local",
    localSummary: "Roda no seu PC",
    openrouterSummary: "Centenas de modelos, paga por uso",
    byokName: "Chave de API",
    byokSummary: "Anthropic, OpenAI ou Google",
  },
  es: {
    externalName: "La IA que ya usas",
    externalSummary: "ChatGPT, Gemini, Claude y otras",
    localName: "IA local",
    localSummary: "Funciona en tu PC",
    openrouterSummary: "Cientos de modelos, pagas por uso",
    byokName: "Clave de API",
    byokSummary: "Anthropic, OpenAI o Google",
  },
  fr: {
    externalName: "L'IA que vous utilisez déjà",
    externalSummary: "ChatGPT, Gemini, Claude et d'autres",
    localName: "IA locale",
    localSummary: "Tourne sur votre PC",
    openrouterSummary: "Des centaines de modèles, paiement à l'usage",
    byokName: "Clé d'API",
    byokSummary: "Anthropic, OpenAI ou Google",
  },
  "zh-CN": {
    externalName: "你已经在用的 AI",
    externalSummary: "ChatGPT、Gemini、Claude 等",
    localName: "本地 AI",
    localSummary: "在你的电脑上运行",
    openrouterSummary: "数百个模型，按用量付费",
    byokName: "API 密钥",
    byokSummary: "Anthropic、OpenAI 或 Google",
  },
  ja: {
    externalName: "すでに使っているAI",
    externalSummary: "ChatGPT、Gemini、Claudeなど",
    localName: "ローカルAI",
    localSummary: "あなたのPCで動作",
    openrouterSummary: "数百のモデル、従量課金",
    byokName: "APIキー",
    byokSummary: "Anthropic、OpenAI、Google",
  },
});

/** O primeiro é o padrão. Textos em getters, no idioma de cada leitura. */
export const modes: ModeInfo[] = [
  {
    id: "external",
    get name() {
      return t().externalName;
    },
    get summary() {
      return t().externalSummary;
    },
  },
  {
    id: "local",
    get name() {
      return t().localName;
    },
    get summary() {
      return t().localSummary;
    },
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    get summary() {
      return t().openrouterSummary;
    },
  },
  {
    id: "byok",
    get name() {
      return t().byokName;
    },
    get summary() {
      return t().byokSummary;
    },
  },
];

export const modeById = new Map(modes.map(m => [m.id, m]));

export const byokProviders: { value: ByokProvider; label: string; prefix: string }[] = [
  { value: "anthropic", label: "Anthropic", prefix: "sk-ant-" },
  { value: "openai", label: "OpenAI", prefix: "sk-" },
  { value: "google", label: "Google", prefix: "AIza" },
];

export type { AgentId };
