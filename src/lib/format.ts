import type { Tone } from "@/data/types";
import { locale, texts } from "@/i18n";

const t = texts({
  en: { now: "now", night: "Good evening", morning: "Good morning", afternoon: "Good afternoon", usd: (n: string) => `$${n}`, gb: "GB", mb: "MB" },
  "pt-BR": { now: "agora", night: "Boa noite", morning: "Bom dia", afternoon: "Boa tarde", usd: (n: string) => `US$ ${n}`, gb: "GB", mb: "MB" },
  es: { now: "ahora", night: "Buenas noches", morning: "Buenos días", afternoon: "Buenas tardes", usd: (n: string) => `US$ ${n}`, gb: "GB", mb: "MB" },
  fr: { now: "maintenant", night: "Bonsoir", morning: "Bonjour", afternoon: "Bon après-midi", usd: (n: string) => `${n} $ US`, gb: "Go", mb: "Mo" },
  "zh-CN": { now: "刚刚", night: "晚上好", morning: "早上好", afternoon: "下午好", usd: (n: string) => `${n} 美元`, gb: "GB", mb: "MB" },
  ja: { now: "たった今", night: "こんばんは", morning: "おはようございます", afternoon: "こんにちは", usd: (n: string) => `${n}ドル`, gb: "GB", mb: "MB" },
});

export const clockTime = (ms: number) => new Date(ms).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });

export function formatUsd(n: number): string {
  const digits = n !== 0 && Math.abs(n) < 0.1 ? 4 : 2;
  return t().usd(n.toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: digits }));
}

export function formatWhen(timestamp: number, now: number): string {
  const relative = new Intl.RelativeTimeFormat(locale(), { numeric: "auto" });
  const minutes = Math.round((timestamp - now) / 60_000);
  if (Math.abs(minutes) < 1) return t().now;
  if (Math.abs(minutes) < 60) return relative.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return relative.format(hours, "hour");
  return relative.format(Math.round(hours / 24), "day");
}

export function greeting(hour: number) {
  if (hour < 5) return t().night;
  if (hour < 12) return t().morning;
  if (hour < 18) return t().afternoon;
  return t().night;
}

/** O dia local (não UTC) como AAAA-MM-DD. */
export const isoDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function formatGb(gb: number): string {
  const { gb: gbUnit, mb: mbUnit } = t();
  if (gb >= 1) return `${gb.toLocaleString(locale(), { maximumFractionDigits: 1 })} ${gbUnit}`;
  const mb = gb * 1024;
  if (mb >= 1) return `${Math.round(mb).toLocaleString(locale())} ${mbUnit}`;
  return gb > 0 ? `< 1 ${mbUnit}` : `0 ${mbUnit}`;
}

/** `base` 1000: GB decimais, como o LM Studio e o Explorer mostram downloads. */
export const formatSize = (bytes: number, base: 1000 | 1024 = 1024) => formatGb(bytes / base ** 3);

export const usedTone = (pct: number): Tone => (pct >= 90 ? "danger" : pct >= 75 ? "warning" : "success");
