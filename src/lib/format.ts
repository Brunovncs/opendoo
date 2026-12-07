import type { Tone } from "@/data/types";
import { locale, texts } from "@/i18n";

const t = texts({
  en: { now: "now", night: "Good evening", morning: "Good morning", afternoon: "Good afternoon", usd: (n: string) => `$${n}` },
  "pt-BR": { now: "agora", night: "Boa noite", morning: "Bom dia", afternoon: "Boa tarde", usd: (n: string) => `US$ ${n}` },
  es: { now: "ahora", night: "Buenas noches", morning: "Buenos días", afternoon: "Buenas tardes", usd: (n: string) => `US$ ${n}` },
});

/** A hora do dia no idioma do app ("14:30", "2:30 PM"). */
export const clockTime = (ms: number) => new Date(ms).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });

/** Valores pequenos (frações de centavo) ganham mais casas decimais. */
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

/** O dia local como AAAA-MM-DD. */
export const isoDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Um tamanho em GB (de 1024), do jeito que toda a tela mostra: uma casa decimal em GB, MB inteiros abaixo de 1 GB. */
export function formatGb(gb: number): string {
  if (gb >= 1) return `${gb.toLocaleString(locale(), { maximumFractionDigits: 1 })} GB`;
  const mb = gb * 1024;
  if (mb >= 1) return `${Math.round(mb).toLocaleString(locale())} MB`;
  return gb > 0 ? "< 1 MB" : "0 MB";
}

/** Um tamanho em bytes. `base` 1000: GB decimais, como o LM Studio e o Explorer mostram downloads. */
export const formatSize = (bytes: number, base: 1000 | 1024 = 1024) => formatGb(bytes / base ** 3);

/** O tom de um disco ou da memória pelo quanto está em uso. */
export const usedTone = (pct: number): Tone => (pct >= 90 ? "danger" : pct >= 75 ? "warning" : "success");
