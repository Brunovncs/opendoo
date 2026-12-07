import { describe, expect, it } from "vitest";
import { installBlocker, unfinishedUpdate } from "@/update/updater";

const DAY = 24 * 60 * 60 * 1000;

describe("atualização", () => {
  it("não reinicia no meio de uma conversa ou de uma instalação de agente, e diz por quê", () => {
    expect(installBlocker(false, false)).toBeNull();
    expect(installBlocker(true, false)).toBe("Uma conversa está em andamento: reinicie quando ela terminar.");
    expect(installBlocker(false, true)).toBe("Uma IA está sendo instalada: reinicie quando terminar.");
  });

  it("abrir ainda na versão de antes avisa que a atualização não terminou", () => {
    const now = Date.now();
    const saved = JSON.stringify({ from: "0.5.5", to: "0.6.0", at: now - 60_000 });
    expect(unfinishedUpdate("0.5.5", saved, now)).toEqual({ to: "0.6.0", keep: true });
  });

  it("instalada, velha ou estragada: o registro é apagado sem aviso", () => {
    const now = Date.now();
    expect(unfinishedUpdate("0.6.0", JSON.stringify({ from: "0.5.5", to: "0.6.0", at: now }), now)).toEqual({ to: "", keep: false });
    expect(unfinishedUpdate("0.5.5", JSON.stringify({ from: "0.5.5", to: "0.6.0", at: now - 8 * DAY }), now)).toEqual({ to: "", keep: false });
    expect(unfinishedUpdate("0.5.5", "{quebrado", now)).toEqual({ to: "", keep: false });
    expect(unfinishedUpdate("0.5.5", "null", now)).toEqual({ to: "", keep: false });
    expect(unfinishedUpdate("0.5.5", null, now)).toBeNull();
  });
});
