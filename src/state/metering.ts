import { agentName } from "@/data/agents";
import { byokProviders } from "@/data/connections";
import { locale, texts } from "@/i18n";
import { clockTime, formatUsd } from "@/lib/format";
import { isReady } from "./connection";
import { currentMonth } from "./reducer";
import type { Connection, RunMessage } from "./types";

type Limit = Omit<Extract<RunMessage, { kind: "limit" }>, "id" | "kind">;
export type Gate = { ok: true } | { ok: false; limit: Limit };

const providerLabel = (id: string) => byokProviders.find(p => p.value === id)?.label ?? id;

const t = texts({
  en: {
    yourOpenRouter: "Your OpenRouter account",
    api: (provider: string) => `${provider} API`,
    yourKey: "Your API key",
    localAi: "Local AI",
    percent: (n: string) => `${n}%`,
    listSep: ", ",
    nothing: "Nothing connected",
    apiKey: "API key",
    connect: "Connect",
    thisMonth: (spent: string) => `${spent} this month`,
    estimated: (spent: string) => `≈ ${spent} this month (estimated)`,
    ofCap: (cap: string) => ` of ${cap}`,
    notConnected: "Not connected",
    keyEnding: (last4: string) => `Key ending in ${last4}`,
    noKey: "No key",
    notSetUp: "Not set up",
    fiveHours: (p: string) => `${p} in the last 5 hours`,
    week: (p: string) => `${p} this week`,
    planUsage: (parts: string) => `Plan usage: ${parts}`,
    planUsedUp: (agent: string) => `${agent} plan used up`,
    planBackAt: (agent: string, time: string) => `Your ${agent} plan is back at ${time}. Until then, you can use another AI.`,
    otherAi: "Use another AI",
    planMaybeFull: (agent: string, time: string) => `The last reading of your ${agent} plan showed it used up until ${time}, so this may not work.`,
    capReached: "Monthly cap reached",
    capReachedDetail: (cap: string) => `You set a cap of ${cap} a month on OpenRouter, and this month's spending has already reached it.`,
    adjustCap: "Adjust cap",
    connectAi: "Connect an AI",
    connectAiDetail: "Actions need an AI to work. Meanwhile, the overview of your PC works without one.",
    stopped: "Stopped: monthly cap reached",
    stoppedDetail: (cap: string, spent: string) =>
      `You set a cap of ${cap} a month on OpenRouter, and this conversation reached it (${spent} spent this month). Nothing else was sent to the model.`,
  },
  "pt-BR": {
    yourOpenRouter: "Sua conta OpenRouter",
    api: (provider: string) => `API ${provider}`,
    yourKey: "Sua chave de API",
    localAi: "IA local",
    percent: (n: string) => `${n}%`,
    listSep: ", ",
    nothing: "Nada conectado",
    apiKey: "Chave de API",
    connect: "Conectar",
    thisMonth: (spent: string) => `${spent} este mês`,
    estimated: (spent: string) => `≈ ${spent} este mês (estimado)`,
    ofCap: (cap: string) => ` de ${cap}`,
    notConnected: "Não conectado",
    keyEnding: (last4: string) => `Chave terminada em ${last4}`,
    noKey: "Sem chave",
    notSetUp: "Não configurada",
    fiveHours: (p: string) => `${p} nas últimas 5 horas`,
    week: (p: string) => `${p} na semana`,
    planUsage: (parts: string) => `Uso do plano: ${parts}`,
    planUsedUp: (agent: string) => `Plano do ${agent} esgotado`,
    planBackAt: (agent: string, time: string) => `Seu plano do ${agent} volta às ${time}. Até lá, dá para usar outra IA.`,
    otherAi: "Usar outra IA",
    planMaybeFull: (agent: string, time: string) => `A última leitura do seu plano do ${agent} mostrou ele esgotado até as ${time}, então pode não dar certo.`,
    capReached: "Teto do mês atingido",
    capReachedDetail: (cap: string) => `Você definiu um teto de ${cap} por mês no OpenRouter, e o gasto deste mês já chegou nele.`,
    adjustCap: "Ajustar teto",
    connectAi: "Conecte uma IA",
    connectAiDetail: "As ações precisam de uma IA para funcionar. Enquanto isso, o panorama do PC funciona sem IA.",
    stopped: "Parei: teto do mês atingido",
    stoppedDetail: (cap: string, spent: string) =>
      `Você definiu um teto de ${cap} por mês no OpenRouter, e esta conversa chegou nele (${spent} gastos este mês). Nada mais foi pedido ao modelo.`,
  },
  es: {
    yourOpenRouter: "Tu cuenta de OpenRouter",
    api: (provider: string) => `API de ${provider}`,
    yourKey: "Tu clave de API",
    localAi: "IA local",
    percent: (n: string) => `${n}%`,
    listSep: ", ",
    nothing: "Nada conectado",
    apiKey: "Clave de API",
    connect: "Conectar",
    thisMonth: (spent: string) => `${spent} este mes`,
    estimated: (spent: string) => `≈ ${spent} este mes (estimado)`,
    ofCap: (cap: string) => ` de ${cap}`,
    notConnected: "No conectado",
    keyEnding: (last4: string) => `Clave que termina en ${last4}`,
    noKey: "Sin clave",
    notSetUp: "Sin configurar",
    fiveHours: (p: string) => `${p} en las últimas 5 horas`,
    week: (p: string) => `${p} en la semana`,
    planUsage: (parts: string) => `Uso del plan: ${parts}`,
    planUsedUp: (agent: string) => `Plan de ${agent} agotado`,
    planBackAt: (agent: string, time: string) => `Tu plan de ${agent} vuelve a las ${time}. Mientras tanto, puedes usar otra IA.`,
    otherAi: "Usar otra IA",
    planMaybeFull: (agent: string, time: string) => `La última lectura de tu plan de ${agent} lo mostró agotado hasta las ${time}, así que puede no funcionar.`,
    capReached: "Se alcanzó el límite del mes",
    capReachedDetail: (cap: string) => `Pusiste un límite de ${cap} por mes en OpenRouter, y el gasto de este mes ya lo alcanzó.`,
    adjustCap: "Ajustar límite",
    connectAi: "Conecta una IA",
    connectAiDetail: "Las acciones necesitan una IA para funcionar. Mientras tanto, el panorama de la PC funciona sin IA.",
    stopped: "Me detuve: se alcanzó el límite del mes",
    stoppedDetail: (cap: string, spent: string) =>
      `Pusiste un límite de ${cap} por mes en OpenRouter, y esta conversación lo alcanzó (${spent} gastados este mes). No se le pidió nada más al modelo.`,
  },
  fr: {
    yourOpenRouter: "Votre compte OpenRouter",
    api: (provider: string) => `API ${provider}`,
    yourKey: "Votre clé d'API",
    localAi: "IA locale",
    percent: (n: string) => `${n} %`,
    listSep: ", ",
    nothing: "Rien de connecté",
    apiKey: "Clé d'API",
    connect: "Connecter",
    thisMonth: (spent: string) => `${spent} ce mois-ci`,
    estimated: (spent: string) => `≈ ${spent} ce mois-ci (estimation)`,
    ofCap: (cap: string) => ` sur ${cap}`,
    notConnected: "Non connecté",
    keyEnding: (last4: string) => `Clé se terminant par ${last4}`,
    noKey: "Pas de clé",
    notSetUp: "Non configurée",
    fiveHours: (p: string) => `${p} sur les 5 dernières heures`,
    week: (p: string) => `${p} cette semaine`,
    planUsage: (parts: string) => `Utilisation de l'offre : ${parts}`,
    planUsedUp: (agent: string) => `Offre ${agent} épuisée`,
    planBackAt: (agent: string, time: string) => `Votre offre ${agent} revient à ${time}. D'ici là, vous pouvez utiliser une autre IA.`,
    otherAi: "Utiliser une autre IA",
    planMaybeFull: (agent: string, time: string) => `Le dernier relevé de votre offre ${agent} la montrait épuisée jusqu'à ${time}, donc ça risque de ne pas marcher.`,
    capReached: "Plafond du mois atteint",
    capReachedDetail: (cap: string) => `Vous avez fixé un plafond de ${cap} par mois sur OpenRouter, et les dépenses de ce mois l'ont déjà atteint.`,
    adjustCap: "Ajuster le plafond",
    connectAi: "Connectez une IA",
    connectAiDetail: "Les actions ont besoin d'une IA pour fonctionner. En attendant, l'aperçu du PC marche sans IA.",
    stopped: "Arrêté : plafond du mois atteint",
    stoppedDetail: (cap: string, spent: string) =>
      `Vous avez fixé un plafond de ${cap} par mois sur OpenRouter, et cette conversation l'a atteint (${spent} dépensés ce mois-ci). Plus rien n'a été envoyé au modèle.`,
  },
  "zh-CN": {
    yourOpenRouter: "你的 OpenRouter 账号",
    api: (provider: string) => `${provider} API`,
    yourKey: "你的 API 密钥",
    localAi: "本地 AI",
    percent: (n: string) => `${n}%`,
    listSep: "，",
    nothing: "未连接任何服务",
    apiKey: "API 密钥",
    connect: "连接",
    thisMonth: (spent: string) => `本月 ${spent}`,
    estimated: (spent: string) => `本月约 ${spent}（估算）`,
    ofCap: (cap: string) => ` / ${cap}`,
    notConnected: "未连接",
    keyEnding: (last4: string) => `密钥尾号 ${last4}`,
    noKey: "没有密钥",
    notSetUp: "未设置",
    fiveHours: (p: string) => `最近 5 小时 ${p}`,
    week: (p: string) => `本周 ${p}`,
    planUsage: (parts: string) => `方案用量：${parts}`,
    planUsedUp: (agent: string) => `${agent} 方案已用完`,
    planBackAt: (agent: string, time: string) => `你的 ${agent} 方案会在 ${time} 恢复。在那之前，可以先用别的 AI。`,
    otherAi: "换个 AI",
    planMaybeFull: (agent: string, time: string) => `上次读取显示你的 ${agent} 方案在 ${time} 之前都已用完，所以可能不行。`,
    capReached: "已达到本月上限",
    capReachedDetail: (cap: string) => `你在 OpenRouter 上设置了每月 ${cap} 的上限，本月的花费已经达到了。`,
    adjustCap: "调整上限",
    connectAi: "连接一个 AI",
    connectAiDetail: "操作需要 AI 才能运行。在此之前，电脑概况不用 AI 也能看。",
    stopped: "已停止：达到本月上限",
    stoppedDetail: (cap: string, spent: string) => `你在 OpenRouter 上设置了每月 ${cap} 的上限，这个对话达到了上限（本月已花费 ${spent}）。没有再向模型发送任何请求。`,
  },
  ja: {
    yourOpenRouter: "あなたのOpenRouterアカウント",
    api: (provider: string) => `${provider} API`,
    yourKey: "あなたのAPIキー",
    localAi: "ローカルAI",
    percent: (n: string) => `${n}%`,
    listSep: "、",
    nothing: "何も接続されていません",
    apiKey: "APIキー",
    connect: "接続",
    thisMonth: (spent: string) => `今月${spent}`,
    estimated: (spent: string) => `今月約${spent}（推定）`,
    ofCap: (cap: string) => ` / ${cap}`,
    notConnected: "未接続",
    keyEnding: (last4: string) => `末尾が${last4}のキー`,
    noKey: "キーなし",
    notSetUp: "未設定",
    fiveHours: (p: string) => `直近5時間で${p}`,
    week: (p: string) => `今週${p}`,
    planUsage: (parts: string) => `プランの使用量：${parts}`,
    planUsedUp: (agent: string) => `${agent}のプランを使い切りました`,
    planBackAt: (agent: string, time: string) => `${agent}のプランは${time}に戻ります。それまでは別のAIを使えます。`,
    otherAi: "別のAIを使う",
    planMaybeFull: (agent: string, time: string) => `前回の確認では、${agent}のプランは${time}まで使い切った状態だったので、うまくいかないかもしれません。`,
    capReached: "今月の上限に達しました",
    capReachedDetail: (cap: string) => `OpenRouterで月${cap}の上限を設定していて、今月の支出がすでに達しています。`,
    adjustCap: "上限を調整",
    connectAi: "AIをつなぐ",
    connectAiDetail: "アクションを動かすにはAIが必要です。それまでのあいだも、PCの概要はAIなしで見られます。",
    stopped: "停止：今月の上限に達しました",
    stoppedDetail: (cap: string, spent: string) => `OpenRouterで月${cap}の上限を設定していて、この会話で達しました（今月の支出：${spent}）。モデルにはこれ以上何も送っていません。`,
  },
});

export function describeVia(c: Connection): string {
  switch (c.mode) {
    case "openrouter":
      return c.openrouter.model ? `OpenRouter · ${c.openrouter.model.name}` : t().yourOpenRouter;
    case "byok":
      return c.byok ? `${t().api(providerLabel(c.byok.provider))}${c.byok.model ? ` · ${c.byok.model.name}` : ""}` : t().yourKey;
    case "local":
      return c.local.model ? `${t().localAi} · ${c.local.modelName ?? c.local.model}` : t().localAi;
    case "external":
      return c.external.account ? `${agentName(c.external.agent)} · ${c.external.account}` : agentName(c.external.agent);
    case null:
      return t().nothing;
  }
}

export function shortVia(c: Connection): string {
  switch (c.mode) {
    case "openrouter":
      return "OpenRouter";
    case "byok":
      return c.byok ? t().api(providerLabel(c.byok.provider)) : t().apiKey;
    case "local":
      return t().localAi;
    case "external":
      return agentName(c.external.agent);
    case null:
      return t().connect;
  }
}

export function usageSummary(c: Connection): string {
  switch (c.mode) {
    case "openrouter":
      return c.openrouter.connected ? `${t().thisMonth(formatUsd(monthSpend(c)))}${c.openrouter.monthlyCap !== null ? t().ofCap(formatUsd(c.openrouter.monthlyCap)) : ""}` : t().notConnected;
    case "byok":
      return c.byok ? [t().keyEnding(c.byok.last4), byokEstimate(c)].filter(Boolean).join(" · ") : t().noKey;
    case "local":
      return isReady(c, "local") ? "" : t().notSetUp;
    case "external":
      return c.external.connected ? limitsSummary(c) : t().notConnected;
    case null:
      return "";
  }
}

function limitsSummary(c: Connection): string {
  const limits = c.external.limits;
  if (!limits || (limits.fiveHour === null && limits.sevenDay === null)) return "";
  const parts: string[] = [];
  if (limits.fiveHour !== null) parts.push(t().fiveHours(formatPercent(limits.fiveHour * 100)));
  if (limits.sevenDay !== null) parts.push(t().week(formatPercent(limits.sevenDay * 100)));
  return t().planUsage(parts.join(t().listSep));
}

const formatPercent = (n: number) => t().percent(n.toLocaleString(locale(), { maximumFractionDigits: 1 }));

function byokEstimate(c: Connection): string {
  const estimate = c.byok?.estimate;
  return estimate && estimate.month === currentMonth() && estimate.usd > 0 ? t().estimated(formatUsd(estimate.usd)) : "";
}

export function monthSpend(c: Connection): number {
  return c.openrouter.spent.month === currentMonth() ? c.openrouter.spent.usd : 0;
}

export function gate(c: Connection): Gate {
  if (!c.mode || !isReady(c, c.mode)) return notConnected();
  const cap = c.openrouter.monthlyCap;
  if (c.mode === "openrouter" && cap !== null && monthSpend(c) >= cap) {
    return blocked(t().capReached, t().capReachedDetail(formatUsd(cap)), "connect", t().adjustCap);
  }
  const plan = c.mode === "external" ? planFull(c, now()) : null;
  if (plan?.fresh) {
    const name = agentName(c.external.agent);
    return blocked(t().planUsedUp(name), t().planBackAt(name, clockTime(plan.resetsAt)), "connect", t().otherAi);
  }
  return { ok: true };
}

const now = () => Date.now();

/** Leitura com menos de 10 minutos barra; mais velha só avisa (o plano pode ter voltado). */
const FRESH_MS = 10 * 60 * 1000;

export function planFull(c: Connection, at: number): { resetsAt: number; fresh: boolean } | null {
  const limits = c.external.limits;
  if (!limits || (limits.agent && limits.agent !== c.external.agent)) return null;
  const windows = [
    [limits.fiveHour, limits.fiveHourResetsAt],
    [limits.sevenDay, limits.sevenDayResetsAt],
  ] as const;
  const resets = windows.filter(([used, resetsAt]) => used !== null && used >= 1 && resetsAt && resetsAt > at).map(([, resetsAt]) => resetsAt!);
  if (!resets.length) return null;
  return { resetsAt: Math.max(...resets), fresh: at - limits.at < FRESH_MS };
}

export function planWarning(c: Connection): string | null {
  const plan = c.mode === "external" ? planFull(c, now()) : null;
  return plan && !plan.fresh ? t().planMaybeFull(agentName(c.external.agent), clockTime(plan.resetsAt)) : null;
}

function notConnected(): Gate {
  return { ok: false, limit: { title: t().connectAi, detail: t().connectAiDetail, cta: "connect", ctaLabel: t().connect, pcNow: true } };
}

function blocked(title: string, detail: string, cta: Limit["cta"], ctaLabel: string): Gate {
  return { ok: false, limit: { title, detail, cta, ctaLabel } };
}

/** `gate` só barra a próxima execução: uma longa podia passar do teto sem parar. */
export function capReachedDuringRun(c: Connection): Limit | null {
  const cap = c.openrouter.monthlyCap;
  if (cap === null || monthSpend(c) < cap) return null;
  return {
    title: t().stopped,
    detail: t().stoppedDetail(formatUsd(cap), formatUsd(monthSpend(c))),
    cta: "connect",
    ctaLabel: t().adjustCap,
  };
}
