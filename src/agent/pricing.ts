import type { ByokProvider } from "@/data/connections";
import { desktop, publicPrices, type PublicPrice } from "./bridge";

/** Sempre "estimado" na tela (decisão 2): o provedor da chave própria não informa o custo. */
const prefixes: Record<ByokProvider, string> = { anthropic: "anthropic", openai: "openai", google: "google" };

export function publicIds(provider: ByokProvider, model: string): string[] {
  const base = model.replace(/^models\//, "").toLowerCase();
  const undated = base.replace(/-\d{8}$/, "").replace(/-latest$/, "");
  const dotted = undated.replace(/(\d)-(\d)(?=$|-)/g, "$1.$2");
  return [...new Set([base, undated, dotted])].map(id => `${prefixes[provider]}/${id}`);
}

/** Em dólar; `null` sem o modelo no catálogo ou sem os tokens. */
export function estimateCost(prices: readonly PublicPrice[], provider: ByokProvider, model: string, promptTokens: number | null, completionTokens: number | null): number | null {
  if (promptTokens === null && completionTokens === null) return null;
  const ids = publicIds(provider, model);
  const price = prices.find(p => ids.includes(p.id));
  if (!price) return null;
  return (promptTokens ?? 0) * price.priceIn + (completionTokens ?? 0) * price.priceOut;
}

let loaded: { prices: PublicPrice[]; at: number } | null = null;
let loading: Promise<void> | null = null;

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
