import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ChevronRight, RefreshCw } from "@keyline-icons/react";
import type { AgentUsage, UsageWindow } from "@/agent/bridge";
import { planUsage } from "@/agent/useAgents";
import { Button } from "@/components/arc/button/button";
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/arc/popover/popover";
import type { AgentId, AgentInfo } from "@/data/agents";
import { locale, texts } from "@/i18n";
import { href } from "@/lib/router";
import { AgentLogo } from "./AgentLogo";
import styles from "./UsageMenu.module.css";
import { friendlyError } from "@/agent/errors";

const t = texts({
  en: {
    triggerLabel: (name: string) => `${name}: plan limits`,
    title: "Plan limits",
    refresh: "Refresh the limits",
    staleNote: "Couldn't refresh right now. These are the earlier numbers.",
    tryAgain: "Try again",
    aiSettings: "AI settings",
    checking: "Checking usage",
    unsupported: (program: string) => `${program} doesn't report plan usage. You can see it on your account's website.`,
    noLimit: "This account has no plan limit: usage is billed separately.",
    meter: (name: string, used: number) => `${name}: ${used}% used`,
    geminiModels: "Gemini models",
    claudeGptModels: "Claude and GPT models",
    session5h: "5-hour session",
    week: "Week",
    limit: "Limit",
    days: (n: number) => (n === 1 ? "1 day" : `${n} days`),
    hours: (n: number) => (n === 1 ? "1 hour" : `${n} hours`),
    renewed: "Already reset",
    today: (time: string) => `Resets today at ${time}`,
    tomorrow: (time: string) => `Resets tomorrow at ${time}`,
    weekday: (day: string, time: string) => `Resets ${day} at ${time}`,
    on: (date: string) => `Resets ${date}`,
  },
  "pt-BR": {
    triggerLabel: (name: string) => `${name}: limites do plano`,
    title: "Limites do plano",
    refresh: "Atualizar os limites",
    staleNote: "Não deu para atualizar agora. Estes são os números de antes.",
    tryAgain: "Tentar de novo",
    aiSettings: "Configurações da IA",
    checking: "Conferindo o uso",
    unsupported: (program: string) => `O ${program} não informa o uso do plano. Ele aparece no site da sua conta.`,
    noLimit: "Esta conta não tem limite de plano: o uso é cobrado à parte.",
    meter: (name: string, used: number) => `${name}: ${used}% usado`,
    geminiModels: "Modelos Gemini",
    claudeGptModels: "Modelos Claude e GPT",
    session5h: "Sessão de 5 horas",
    week: "Semana",
    limit: "Limite",
    days: (n: number) => (n === 1 ? "1 dia" : `${n} dias`),
    hours: (n: number) => (n === 1 ? "1 hora" : `${n} horas`),
    renewed: "Já renovou",
    today: (time: string) => `Zera hoje às ${time}`,
    tomorrow: (time: string) => `Zera amanhã às ${time}`,
    weekday: (day: string, time: string) => `Zera ${day} às ${time}`,
    on: (date: string) => `Zera em ${date}`,
  },
  es: {
    triggerLabel: (name: string) => `${name}: límites del plan`,
    title: "Límites del plan",
    refresh: "Actualizar los límites",
    staleNote: "No se pudo actualizar ahora. Estos son los números de antes.",
    tryAgain: "Intentar de nuevo",
    aiSettings: "Configuración de la IA",
    checking: "Revisando el uso",
    unsupported: (program: string) => `${program} no informa el uso del plan. Puedes verlo en el sitio de tu cuenta.`,
    noLimit: "Esta cuenta no tiene límite de plan: el uso se cobra aparte.",
    meter: (name: string, used: number) => `${name}: ${used}% usado`,
    geminiModels: "Modelos Gemini",
    claudeGptModels: "Modelos Claude y GPT",
    session5h: "Sesión de 5 horas",
    week: "Semana",
    limit: "Límite",
    days: (n: number) => (n === 1 ? "1 día" : `${n} días`),
    hours: (n: number) => (n === 1 ? "1 hora" : `${n} horas`),
    renewed: "Ya se reinició",
    today: (time: string) => `Se reinicia hoy a las ${time}`,
    tomorrow: (time: string) => `Se reinicia mañana a las ${time}`,
    weekday: (day: string, time: string) => `Se reinicia el ${day} a las ${time}`,
    on: (date: string) => `Se reinicia el ${date}`,
  },
  fr: {
    triggerLabel: (name: string) => `${name} : limites de l'offre`,
    title: "Limites de l'offre",
    refresh: "Actualiser les limites",
    staleNote: "Actualisation impossible pour l'instant. Ce sont les chiffres d'avant.",
    tryAgain: "Réessayer",
    aiSettings: "Paramètres de l'IA",
    checking: "Vérification de l'utilisation",
    unsupported: (program: string) => `${program} n'indique pas l'utilisation de l'offre. Vous pouvez la voir sur le site de votre compte.`,
    noLimit: "Ce compte n'a pas de limite d'offre : l'utilisation est facturée à part.",
    meter: (name: string, used: number) => `${name} : ${used} % utilisé`,
    geminiModels: "Modèles Gemini",
    claudeGptModels: "Modèles Claude et GPT",
    session5h: "Session de 5 heures",
    week: "Semaine",
    limit: "Limite",
    days: (n: number) => (n === 1 ? "1 jour" : `${n} jours`),
    hours: (n: number) => (n === 1 ? "1 heure" : `${n} heures`),
    renewed: "Déjà réinitialisé",
    today: (time: string) => `Réinitialisation aujourd'hui à ${time}`,
    tomorrow: (time: string) => `Réinitialisation demain à ${time}`,
    weekday: (day: string, time: string) => `Réinitialisation ${day} à ${time}`,
    on: (date: string) => `Réinitialisation le ${date}`,
  },
  "zh-CN": {
    triggerLabel: (name: string) => `${name}：方案限额`,
    title: "方案限额",
    refresh: "刷新限额",
    staleNote: "暂时无法刷新。这些是之前的数据。",
    tryAgain: "重试",
    aiSettings: "AI 设置",
    checking: "正在查看用量",
    unsupported: (program: string) => `${program} 不提供方案用量。你可以在账号网站上查看。`,
    noLimit: "这个账号没有方案限额：用量单独计费。",
    meter: (name: string, used: number) => `${name}：已用 ${used}%`,
    geminiModels: "Gemini 模型",
    claudeGptModels: "Claude 和 GPT 模型",
    session5h: "5 小时会话",
    week: "每周",
    limit: "限额",
    days: (n: number) => `${n} 天`,
    hours: (n: number) => `${n} 小时`,
    renewed: "已重置",
    today: (time: string) => `今天 ${time} 重置`,
    tomorrow: (time: string) => `明天 ${time} 重置`,
    weekday: (day: string, time: string) => `${day} ${time} 重置`,
    on: (date: string) => `${date}重置`,
  },
  ja: {
    triggerLabel: (name: string) => `${name}：プランの上限`,
    title: "プランの上限",
    refresh: "上限を更新",
    staleNote: "今は更新できませんでした。以前の数値を表示しています。",
    tryAgain: "もう一度",
    aiSettings: "AIの設定",
    checking: "使用量を確認中",
    unsupported: (program: string) => `${program}はプランの使用量を報告しません。アカウントのサイトで確認できます。`,
    noLimit: "このアカウントにはプランの上限がありません。使用量は別に課金されます。",
    meter: (name: string, used: number) => `${name}：${used}%使用`,
    geminiModels: "Geminiモデル",
    claudeGptModels: "ClaudeとGPTのモデル",
    session5h: "5時間のセッション",
    week: "週",
    limit: "上限",
    days: (n: number) => `${n}日`,
    hours: (n: number) => `${n}時間`,
    renewed: "リセット済み",
    today: (time: string) => `今日${time}にリセット`,
    tomorrow: (time: string) => `明日${time}にリセット`,
    weekday: (day: string, time: string) => `${day}${time}にリセット`,
    on: (date: string) => `${date}にリセット`,
  },
});

const cache = new Map<AgentId, { usage: AgentUsage; at: number }>();
const inflight = new Map<AgentId, Promise<AgentUsage>>();
/** A pergunta abre um processo do agente, então não a cada clique. */
const FRESH_MS = 30_000;

function fetchUsage(id: AgentId): Promise<AgentUsage> {
  const running = inflight.get(id);
  if (running) return running;
  const request = planUsage(id)
    .then(usage => {
      cache.set(id, { usage, at: Date.now() });
      return usage;
    })
    .finally(() => inflight.delete(id));
  inflight.set(id, request);
  return request;
}

const stale = (id: AgentId) => Date.now() - (cache.get(id)?.at ?? 0) > FRESH_MS;

type UsageView = { data?: AgentUsage; phase: "idle" | "refreshing"; error?: string };

/** Perguntar o uso não gasta cota: cada agente tem um comando só para isso. */
export function UsageMenu({ agent, className, children }: { agent: AgentInfo; className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<UsageView>(() => ({ data: cache.get(agent.id)?.usage, phase: "idle" }));
  const titleId = useId();
  const alive = useRef(true);

  const load = useCallback(() => {
    fetchUsage(agent.id).then(
      next => {
        if (alive.current) setView({ data: next, phase: "idle" });
      },
      reason => {
        if (alive.current) setView(previous => ({ data: previous.data, phase: "idle", error: friendlyError(reason) }));
      },
    );
  }, [agent.id]);

  const refresh = () => {
    setView(previous => ({ ...previous, phase: "refreshing" }));
    load();
  };

  useEffect(() => {
    alive.current = true;
    if (stale(agent.id)) load();
    return () => {
      alive.current = false;
    };
  }, [agent.id, load]);

  const toggle = (next: boolean) => {
    setOpen(next);
    if (next && stale(agent.id)) refresh();
  };

  const { data: usage, error } = view;
  const refreshing = view.phase === "refreshing";
  const s = t();
  return (
    <Popover open={open} onOpenChange={toggle}>
      <PopoverTrigger className={className} aria-label={s.triggerLabel(agent.name)}>
        {children}
      </PopoverTrigger>
      <PopoverContent side="top" className={styles.panel} aria-labelledby={titleId}>
        <header className={styles.top}>
          <h2 id={titleId} className={styles.title}>
            {s.title}
          </h2>
          <button type="button" className={styles.refresh} onClick={refresh} disabled={refreshing} aria-label={s.refresh}>
            <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" data-spinning={refreshing} />
          </button>
        </header>
        <hr className={styles.rule} />

        <div className={styles.agent}>
          <AgentLogo agent={agent} size={28} />
          <div className={styles.agentText}>
            <span className={styles.name}>{agent.name}</span>
            <span className={styles.program}>{agent.program}</span>
          </div>
        </div>

        <div className={styles.body} aria-live="polite" aria-busy={refreshing}>
          {usage ? (
            <>
              <Windows agent={agent} usage={usage} />
              {error && <p className={styles.note}>{s.staleNote}</p>}
            </>
          ) : error ? (
            <div className={styles.failed}>
              <p className={styles.note}>{error}</p>
              <Button variant="ghost" size="sm" onClick={refresh} disabled={refreshing}>
                <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" />
                {s.tryAgain}
              </Button>
            </div>
          ) : (
            <Placeholder />
          )}
        </div>

        <hr className={styles.rule} />
        <PopoverClose asChild>
          <a className={styles.link} href={href({ name: "connect" })}>
            {s.aiSettings}
            <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />
          </a>
        </PopoverClose>
      </PopoverContent>
    </Popover>
  );
}

function Placeholder() {
  return (
    <ul className={styles.list} aria-label={t().checking}>
      {[0, 1].map(i => (
        <li key={i} className={styles.window} data-placeholder="true">
          <div className={styles.row}>
            <span className={styles.ghost} style={{ width: i ? "48px" : "104px" }} />
            <span className={styles.ghost} style={{ width: "28px" }} />
          </div>
          <div className={styles.bar} />
          <span className={styles.ghost} style={{ width: "120px" }} />
        </li>
      ))}
    </ul>
  );
}

function Windows({ agent, usage }: { agent: AgentInfo; usage: AgentUsage }) {
  const s = t();
  if (!usage.supported) return <p className={styles.note}>{s.unsupported(agent.program)}</p>;
  if (usage.windows.length === 0) return <p className={styles.note}>{s.noLimit}</p>;
  const groups = [...new Set(usage.windows.map(w => w.group))];
  return (
    <div className={styles.groups}>
      {groups.map(group => {
        const windows = usage.windows.filter(w => w.group === group).sort((a, b) => (a.minutes ?? Infinity) - (b.minutes ?? Infinity));
        return (
          <section key={group ?? ""} className={styles.group}>
            {groups.length > 1 && group && <h3 className={styles.groupName}>{groupName(group)}</h3>}
            <ul className={styles.list}>
              {windows.map((w, i) => {
                const name = windowName(w.minutes);
                const reset = resetDate(w);
                const used = Math.round(w.used * 100);
                return (
                  <li key={i} className={styles.window} data-high={w.used >= 0.8}>
                    <div className={styles.row}>
                      <span className={styles.label}>{name}</span>
                      <span className={styles.value}>{percent(w.used)}</span>
                    </div>
                    <div className={styles.bar} role="meter" aria-label={s.meter(name, used)} aria-valuemin={0} aria-valuemax={100} aria-valuenow={used}>
                      <span style={{ width: w.used > 0 ? `max(3px, ${Math.min(w.used, 1) * 100}%)` : 0 }} />
                    </div>
                    {reset && <span className={styles.reset}>{resetLabel(reset)}</span>}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

const groupName = (group: string) => ({ "Gemini Models": t().geminiModels, "Claude and GPT models": t().claudeGptModels })[group] ?? group;

function windowName(minutes: number | null): string {
  const s = t();
  if (minutes === 300) return s.session5h;
  if (minutes === 10080) return s.week;
  if (minutes === null) return s.limit;
  if (minutes % 1440 === 0) return s.days(minutes / 1440);
  return s.hours(Math.round(minutes / 60));
}

function percent(used: number): string {
  if (used > 0 && used < 0.01) return "<1%";
  return `${Math.round(used * 100)}%`;
}

const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function resetDate(w: UsageWindow): Date | null {
  const date = parseReset(w);
  return date && !Number.isNaN(date.getTime()) ? date : null;
}

function parseReset(w: UsageWindow): Date | null {
  if (w.resetsAt) return new Date(w.resetsAt * 1000);
  const text = w.resetsText?.trim();
  if (!text) return null;
  if (/^\d{4}-\d{2}-\d{2}T/.test(text)) return new Date(text);
  const m = /^(?:([A-Za-z]{3}) (\d{1,2}),? )?(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i.exec(text);
  if (!m) return null;
  const now = new Date();
  const month = m[1] ? months.indexOf(m[1].toLowerCase()) : now.getMonth();
  if (month < 0) return null;
  const hour = (Number(m[3]) % 12) + (m[5]?.toLowerCase() === "pm" ? 12 : 0);
  const date = new Date(now.getFullYear(), month, m[2] ? Number(m[2]) : now.getDate(), hour, Number(m[4] ?? 0));
  // Sem ano no texto: "Jan 2" visto em dezembro é do ano que vem; só a hora, já passada, é de amanhã.
  if (m[1] && date.getTime() < now.getTime() - 86_400_000) date.setFullYear(date.getFullYear() + 1);
  else if (!m[1] && date < now) date.setDate(date.getDate() + 1);
  return date;
}

function resetLabel(date: Date): string {
  const s = t();
  const now = new Date();
  const time = date.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
  if (date.getTime() <= now.getTime()) return s.renewed;
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  if (date.toDateString() === now.toDateString()) return s.today(time);
  if (date.toDateString() === tomorrow.toDateString()) return s.tomorrow(time);
  if (date.getTime() - now.getTime() < 6 * 86_400_000) return s.weekday(date.toLocaleDateString(locale(), { weekday: "long" }), time);
  return s.on(date.toLocaleDateString(locale(), { day: "numeric", month: "short" }));
}
