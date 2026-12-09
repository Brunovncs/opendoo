import { describe, expect, it } from "vitest";
import { installAmount, installLine, installProgress } from "@/agent/installProgress";

describe("progresso da instalação de uma IA", () => {
  it("o download vai até 90% e a barra nunca enche antes do programa testado", () => {
    expect(installProgress(null)).toBe(0);
    expect(installProgress({ phase: "resolving" })).toBe(0);
    expect(installProgress({ phase: "downloading", version: "1", received: 46_000_000, total: 92_000_000 })).toBe(45);
    expect(installProgress({ phase: "downloading", version: "1", received: 120_000_000, total: 92_000_000 })).toBe(90);
    expect(installProgress({ phase: "downloading", version: "1", received: 10, total: null })).toBe(45);
    expect(installProgress({ phase: "extracting" })).toBe(95);
    expect(installProgress({ phase: "checking" })).toBeLessThan(100);
  });

  it("o rótulo diz a fase e, cancelando, que está parando", () => {
    expect(installLine(null, false)).toBe("Procurando a versão mais nova…");
    expect(installLine({ phase: "downloading", version: "1", received: 1, total: 2 }, false)).toBe("Baixando…");
    expect(installLine({ phase: "checking" }, false)).toBe("Testando o programa…");
    expect(installLine({ phase: "checking" }, true)).toBe("Parando…");
  });

  it("quanto já baixou aparece só durante o download", () => {
    const downloading = { phase: "downloading", version: "1", received: 38 * 2 ** 20, total: 92 * 2 ** 20 } as const;
    expect(installAmount(downloading)).toBe("38 MB de 92 MB");
    expect(installAmount({ ...downloading, total: null })).toBe("38 MB");
    expect(installAmount({ phase: "extracting" })).toBeNull();
    expect(installAmount(null)).toBeNull();
  });
});
