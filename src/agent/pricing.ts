import type { ByokProvider } from "@/data/connections";
import { desktop, publicPrices, type PublicPrice } from "./bridge";

/**
 * Gasto estimado com a chave de API própria: o provedor não informa o custo na resposta, então a conta usa o preço
 * público do OpenRouter para o mesmo modelo. Sempre "estimado" na tela (decisão 2). Sem o modelo no catálogo, nada.
 */
const prefixes: Record<ByokProvider, string> = { anthropic: "anthropic", openai: "openai", google: "google" };

/** Os ids do catálogo do OpenRouter que podem ser este modelo: sem a data no fim e com a versão em ponto ("4-5" → "4.5"). */
export function publicIds(provider: ByokProvider, model: string): string[] {
  const base = model.replace(/^models\//, "").toLowerCase();
  const undated = base.replace(/-\d{8}$/, "").replace(/-latest$/, "");
  const dotted = undated.replace(/(\d)-(\d)(?=$|-)/g, "$1.$2");
  return [...new Set([base, undated, dotted])].map(id => `${prefixes[provider]}/${id}`);
}

/** O custo estimado de uma resposta, em dólar. `null`: o modelo não está no catálogo ou faltam os tokens. */
export function estimateCost(prices: readonly PublicPrice[], provider: ByokProvider, model: string, promptTokens: number | null, completionTokens: number | null): number | null {
  if (promptTokens === null && completionTokens === null) return null;
  const ids = publicIds(provider, model);
  const price = prices.find(p => ids.includes(p.id));
  if (!price) return null;
  return (promptTokens ?? 0) * price.priceIn + (completionTokens ?? 0) * price.priceOut;
}

let loaded: { prices: PublicPrice[]; at: number } | null = null;
let loading: Promise<void> | null = null;

/** Os preços, lidos uma vez por sessão do app (o Rust guarda por 24 h). Até chegarem, a estimativa fica de fora. */
export function pricesNow(): { prices: PublicPrice[]; at: number } | null {
  if (!desktop) return null;
  loading ??= publicPrices()
    .catch(() => [] as PublicPrice[])
    .then(prices => {
      loaded = prices.length ? { prices, at: Date.now() } : null;
      if (!prices.length) loading = null;
    });
  return loaded;
}
