import { describe, expect, it } from "vitest";
import { parse } from "@/lib/router";
import { canResume, isActive, nextStatus } from "@/state/runMachine";
import { mcpTrace } from "@/agent/agentRunner";
import { openMeteoVisuals } from "@/agent/visuals/fromOpenMeteo";
import { mcpById } from "@/data/catalog";

describe("runMachine", () => {
  it("segue as transições válidas e recusa as outras", () => {
    expect(nextStatus("running", "ask")).toBe("waiting");
    expect(nextStatus("waiting", "answer")).toBe("running");
    expect(nextStatus("running", "finish")).toBe("done");
    expect(nextStatus("done", "finish")).toBeNull();
    expect(isActive("waiting")).toBe(true);
    expect(isActive("done")).toBe(false);
    expect(canResume("interrupted")).toBe(true);
  });
});

describe("router", () => {
  it("não quebra com endereço malformado", () => {
    expect(() => parse("#/acao/%E0")).not.toThrow();
    expect(parse("#/acao/golpe")).toEqual({ name: "action", id: "golpe" });
    expect(parse("#/qualquer")).toEqual({ name: "home" });
  });
});

describe("previsão do tempo", () => {
  it("não mostra NaN quando falta um valor", () => {
    const result = { daily: { time: ["2026-12-04", "2026-12-05"], temperature_2m_max: [30, null], temperature_2m_min: [20, null], precipitation_probability_max: [10, null], weather_code: [1, null] } };
    const shown = JSON.stringify(openMeteoVisuals("weather_forecast", result));
    expect(shown).not.toContain("NaN");
  });

  it("a previsão de um instituto, escolhida pelo agente, vira o mesmo bloco", () => {
    const daily = { time: ["2026-12-09", "2026-12-10", "2026-12-11"], temperature_2m_max: [29.3, 27.8, 29.5], temperature_2m_min: [19.4, 20.4, 20.3], precipitation_probability_max: [88, 95, 93], weather_code: [95, 95, 96] };
    const output = JSON.stringify({ content: [{ type: "text", text: JSON.stringify({ latitude: -22.9, longitude: -47.06, daily }) }] });
    const trace = mcpTrace("mcp_open-meteo_metno_forecast", output);
    expect(trace?.mcpId).toBe("open-meteo");
    expect(trace?.visuals?.[0]).toMatchObject({ type: "forecast", title: "Próximos 3 dias", caption: "Mais chance de chuva: amanhã" });
    expect(mcpById.get("open-meteo")?.readOnly).toContain("metno_forecast");
    expect(mcpTrace("mcp_open-meteo_ensemble_forecast", output)).toBeNull();
  });
});
