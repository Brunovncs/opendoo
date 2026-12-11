import { useState } from "react";
import { cloudModels, type CloudModelInfo } from "@/agent/bridge";
import { friendlyError } from "@/agent/errors";
import { Alert } from "@/components/arc/alert/alert";
import { SearchField } from "@/components/arc/search-field/search-field";
import { Select } from "@/components/arc/select/select";
import { TextShimmer } from "@/components/arc/text-shimmer/text-shimmer";
import type { CloudProvider } from "@/data/connections";
import { useAsync } from "@/hooks/useAsync";
import { formatUsd } from "@/lib/format";
import { texts } from "@/i18n";
import type { CloudModel } from "@/state/types";
import setup from "./setup.module.css";

const t = texts({
  en: {
    perMillion: (input: string, output: string) => ` · ${input} / ${output} per million tokens`,
    loadingModels: "Looking up the models…",
    modelsFailed: "Couldn't list the models",
    searchModel: "Search models",
    searchPlaceholder: "E.g. claude, gpt, gemini, qwen",
    model: "Model",
    chooseModel: "Choose a model",
    modelDetail: "Only models that use tools show up, since actions need them.",
  },
  "pt-BR": {
    perMillion: (input: string, output: string) => ` · ${input} / ${output} por milhão de tokens`,
    loadingModels: "Buscando os modelos…",
    modelsFailed: "Não deu para listar os modelos",
    searchModel: "Buscar modelo",
    searchPlaceholder: "Ex.: claude, gpt, gemini, qwen",
    model: "Modelo",
    chooseModel: "Escolha um modelo",
    modelDetail: "Só aparecem os que usam ferramentas, que as ações precisam.",
  },
  es: {
    perMillion: (input: string, output: string) => ` · ${input} / ${output} por millón de tokens`,
    loadingModels: "Buscando los modelos…",
    modelsFailed: "No se pudieron listar los modelos",
    searchModel: "Buscar modelo",
    searchPlaceholder: "Ej.: claude, gpt, gemini, qwen",
    model: "Modelo",
    chooseModel: "Elige un modelo",
    modelDetail: "Solo aparecen los que usan herramientas, que las acciones necesitan.",
  },
  fr: {
    perMillion: (input: string, output: string) => ` · ${input} / ${output} par million de tokens`,
    loadingModels: "Recherche des modèles…",
    modelsFailed: "Impossible de lister les modèles",
    searchModel: "Chercher un modèle",
    searchPlaceholder: "Ex. : claude, gpt, gemini, qwen",
    model: "Modèle",
    chooseModel: "Choisissez un modèle",
    modelDetail: "Seuls les modèles qui utilisent des outils apparaissent, car les actions en ont besoin.",
  },
  "zh-CN": {
    perMillion: (input: string, output: string) => ` · 每百万 token ${input} / ${output}`,
    loadingModels: "正在查找模型…",
    modelsFailed: "无法列出模型",
    searchModel: "搜索模型",
    searchPlaceholder: "例如 claude、gpt、gemini、qwen",
    model: "模型",
    chooseModel: "选择模型",
    modelDetail: "只显示会使用工具的模型，因为操作需要用到工具。",
  },
  ja: {
    perMillion: (input: string, output: string) => ` · 100万トークンあたり${input} / ${output}`,
    loadingModels: "モデルを探しています…",
    modelsFailed: "モデルの一覧を取得できませんでした",
    searchModel: "モデルを検索",
    searchPlaceholder: "例：claude、gpt、gemini、qwen",
    model: "モデル",
    chooseModel: "モデルを選択",
    modelDetail: "アクションにはツールが必要なため、ツールを使うモデルだけを表示しています。",
  },
});

const preferred = [/claude-sonnet/i, /gpt-5(\.\d+)?-mini/i, /gemini-[\d.]+-flash(?!-lite)/i, /claude-haiku/i, /gpt-5(\.\d+)?$/i, /gemini-[\d.]+-pro/i, /qwen3/i, /deepseek/i];
const rank = (m: CloudModelInfo) => {
  const i = preferred.findIndex(re => re.test(m.id));
  return i < 0 ? preferred.length : i;
};

const price = (m: { priceIn?: number | null; priceOut?: number | null }) =>
  m.priceIn != null && m.priceOut != null ? t().perMillion(formatUsd(m.priceIn), formatUsd(m.priceOut)) : "";

/** Só entram os que aceitam ferramentas: sem elas as ações não funcionam. */
export function CloudModelPicker({ provider, value, onChange }: { provider: CloudProvider; value: CloudModel | null; onChange: (model: CloudModel) => void }) {
  const list = useAsync(() => cloudModels(provider).then(models => models.filter(m => m.tools).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))), [provider]);
  const [query, setQuery] = useState("");

  const s = t();
  if (list.status === "loading") return <TextShimmer className={setup.note}>{s.loadingModels}</TextShimmer>;
  if (list.status === "failed") return <Alert tone="danger" title={s.modelsFailed}>{friendlyError(list.error)}</Alert>;

  const models = list.value;
  const q = query.trim().toLowerCase();
  const matches = (q ? models.filter(m => `${m.name} ${m.id}`.toLowerCase().includes(q)) : models).slice(0, 60);
  const options: { id: string; name: string; priceIn?: number | null; priceOut?: number | null }[] = value && !matches.some(m => m.id === value.id) ? [{ id: value.id, name: value.name }, ...matches] : matches;
  return (
    <div className={setup.form}>
      {models.length > 12 && <SearchField label={s.searchModel} placeholder={s.searchPlaceholder} value={query} onValueChange={setQuery} />}
      <Select
        label={s.model}
        placeholder={s.chooseModel}
        description={s.modelDetail}
        options={options.map(m => ({ value: m.id, label: `${m.name}${price(m)}` }))}
        value={value?.id}
        onValueChange={id => {
          const found = models.find(m => m.id === id);
          if (found) onChange({ id: found.id, name: found.name, contextLength: found.contextLength });
        }}
      />
    </div>
  );
}
