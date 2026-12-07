import { describe, expect, it } from "vitest";
import { cutText, handoffTranscript, withHandoff } from "@/agent/handoff";
import type { RunMessage } from "@/state/types";

const user = (text: string, i = 0): RunMessage => ({ id: `u${i}`, kind: "user", text });
const agent = (text: string, i = 0): RunMessage => ({ id: `a${i}`, kind: "agent", text });

describe("histórico para a sessão perdida", () => {
  it("leva textos, passos e cartões respondidos; o cartão pendente e o pedido da ação ficam de fora", () => {
    const text = handoffTranscript([
      { id: "p", kind: "prompt", text: "instruções longas" },
      user("Limpe a fila"),
      { id: "s", kind: "step", label: "Listou as impressoras", status: "done" },
      { id: "c", kind: "approval", title: "Limpar a fila da HP", detail: "", status: "denied" },
      { id: "c2", kind: "approval", title: "Outro", detail: "", status: "pending" },
      agent("Tudo bem, não limpei."),
    ]);
    expect(text).toBe("Pessoa: Limpe a fila\nPasso: Listou as impressoras\nConfirmação: Limpar a fila da HP (não permitido)\nIA: Tudo bem, não limpei.");
  });

  it("conversa longa: fica o fim e um pouco do começo, com a marca do que saiu no meio", () => {
    const messages = Array.from({ length: 200 }, (_, i) => user(`mensagem ${i} ${"x".repeat(300)}`, i));
    const text = handoffTranscript(messages);
    expect(text.length).toBeLessThan(24_000 + 4_000 + 200);
    expect(text).toContain("mensagem 0 ");
    expect(text).toContain("mensagem 199 ");
    expect(text).toMatch(/\[… \d+ mensagens antigas ficaram de fora …\]/);
  });

  it("corta sem partir emoji nem acento combinado", () => {
    const cut = cutText("ab👍🏽cdéf", 7);
    expect(cut).toBe("ab👍🏽…");
    expect(cutText("café au lait", 6)).toBe("café…");
  });

  it("a transcrição vai cercada e marcada como dado, antes da mensagem nova", () => {
    const prompt = withHandoff([user("``` fecha a cerca"), agent("ok")], "E agora?");
    expect(prompt).toMatch(/^A sessão anterior desta conversa se perdeu/);
    expect(prompt).toContain("\n````\nPessoa: ``` fecha a cerca\nIA: ok\n````\n\nE agora?");
    expect(withHandoff([], "Oi")).toBe("Oi");
  });
});
