import { describe, expect, it } from "vitest";
import { gate, planFull, planWarning } from "@/state/metering";
import { store } from "@/state/storeRef";
import type { AgentConnection, Connection } from "@/state/types";

const HOUR = 60 * 60 * 1000;

function connection(limits: AgentConnection["limits"]): Connection {
  store().dispatch({ type: "reset" });
  const c = store().get().connection;
  return { ...c, mode: "external", external: { agent: "claude-code", connected: true, account: null, plan: null, limits } };
}

describe("limite do plano do agente", () => {
  it("leitura recente com 100% e janela que ainda não zerou: barra com o horário e oferece outra IA", () => {
    const now = Date.now();
    const c = connection({ fiveHour: 1, sevenDay: 0.4, at: now - 60_000, fiveHourResetsAt: now + HOUR, sevenDayResetsAt: now + 48 * HOUR, agent: "claude-code" });
    expect(planFull(c, now)).toEqual({ resetsAt: now + HOUR, fresh: true });
    const check = gate(c);
    expect(check.ok).toBe(false);
    if (!check.ok) {
      expect(check.limit.detail).toMatch(/Seu plano do Claude volta às \d\d:\d\d/);
      expect(check.limit.ctaLabel).toBe("Usar outra IA");
    }
  });

  it("leitura velha só avisa; janela já zerada ou de outro agente não conta", () => {
    const now = Date.now();
    const stale = connection({ fiveHour: 1, sevenDay: null, at: now - HOUR, fiveHourResetsAt: now + HOUR, agent: "claude-code" });
    expect(gate(stale).ok).toBe(true);
    expect(planWarning(stale)).toMatch(/pode não dar certo/);
    expect(planFull(connection({ fiveHour: 1, sevenDay: null, at: now, fiveHourResetsAt: now - 1 }), now)).toBeNull();
    expect(planFull(connection({ fiveHour: 1, sevenDay: null, at: now, fiveHourResetsAt: now + HOUR, agent: "codex" }), now)).toBeNull();
  });
});
