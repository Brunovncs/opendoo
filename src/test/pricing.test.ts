import { describe, expect, it } from "vitest";
import { estimateCost, publicIds } from "@/agent/pricing";
import { usageSummary } from "@/state/metering";
import { store } from "@/state/storeRef";

const prices = [
  { id: "anthropic/claude-sonnet-4.5", priceIn: 0.000003, priceOut: 0.000015 },
  { id: "openai/gpt-4o", priceIn: 0.0000025, priceOut: 0.00001 },
];

describe("gasto estimado com a chave própria", () => {
  it("acha o modelo no catálogo público sem a data e com a versão em ponto", () => {
    expect(publicIds("anthropic", "claude-sonnet-4-5-20250929")).toContain("anthropic/claude-sonnet-4.5");
    expect(publicIds("google", "models/gemini-2.5-pro")).toContain("google/gemini-2.5-pro");
    expect(estimateCost(prices, "anthropic", "claude-sonnet-4-5-20250929", 1000, 100)).toBeCloseTo(0.0045);
    expect(estimateCost(prices, "openai", "gpt-4o", 1000, null)).toBeCloseTo(0.0025);
  });

  it("sem o modelo no catálogo ou sem tokens, não estima", () => {
    expect(estimateCost(prices, "openai", "o9-secreto", 1000, 100)).toBeNull();
    expect(estimateCost(prices, "openai", "gpt-4o", null, null)).toBeNull();
  });

  it("soma no mês e aparece sempre como estimado", () => {
    const { dispatch, get } = store();
    dispatch({ type: "reset" });
    dispatch({ type: "activateMode", mode: "byok", connection: { byok: { provider: "openai", last4: "abcd", model: { id: "gpt-4o", name: "GPT-4o" } } } });
    expect(usageSummary(get().connection)).toBe("Chave terminada em abcd");
    dispatch({ type: "addEstimate", usd: 0.3, basis: 1 });
    dispatch({ type: "addEstimate", usd: 0.12, basis: 2 });
    expect(get().connection.byok?.estimate).toMatchObject({ usd: 0.42, basis: 2 });
    expect(usageSummary(get().connection)).toBe("Chave terminada em abcd · ≈ US$ 0,42 este mês (estimado)");
  });
});
