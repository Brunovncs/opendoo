import { describe, expect, it } from "vitest";
import { splitThink, ThinkSplitter } from "@/agent/thinkSplitter";

const feedAll = (chunks: string[]) => {
  const splitter = new ThinkSplitter();
  let thought = "";
  let answer = "";
  for (const chunk of chunks) {
    const piece = splitter.feed(chunk);
    thought += piece.thought;
    answer += piece.answer;
  }
  const end = splitter.end();
  return { thought, answer: answer + end.answer, cut: end.cut };
};

describe("ThinkSplitter", () => {
  it("aceita <think> e <thinking>, com a tag partida entre pedaços", () => {
    expect(feedAll(["<thi", "nk>pensa", "ndo</th", "ink>\n\nOi"])).toEqual({ thought: "pensando", answer: "Oi", cut: false });
    expect(feedAll(["  <thinking>a", "</thinking> b"])).toEqual({ thought: "a", answer: "b", cut: false });
  });

  it("texto sem tag passa direto, e um <think> no meio é texto", () => {
    expect(feedAll(["Olá ", "<think>x</think>"])).toEqual({ thought: "", answer: "Olá <think>x</think>", cut: false });
    expect(feedAll(["<b>negrito</b>"])).toEqual({ thought: "", answer: "<b>negrito</b>", cut: false });
  });

  it("acabou dentro do pensamento: o texto vira resposta e conta como cortada", () => {
    expect(feedAll(["<think>quase", " lá"])).toEqual({ thought: "quase lá", answer: "quase lá", cut: true });
    expect(splitThink("<think>quase lá")).toEqual({ reasoning: "", content: "quase lá", cut: true });
  });

  it("splitThink no texto inteiro", () => {
    expect(splitThink("<think> a </think>  resposta")).toEqual({ reasoning: "a", content: "resposta", cut: false });
    expect(splitThink("só resposta")).toEqual({ reasoning: "", content: "só resposta", cut: false });
  });
});
