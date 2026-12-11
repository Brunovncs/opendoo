import type { Sky, Visual } from "@/data/types";
import { locale, texts } from "@/i18n";
import { capitalize } from "@/lib/text";

const t = texts({
  en: {
    today: "Today",
    tomorrow: "Tomorrow",
    nextDays: (n: number) => `Next ${n} days`,
    rainiest: (day: string) => `Best chance of rain: ${day}`,
  },
  "pt-BR": {
    today: "Hoje",
    tomorrow: "Amanhã",
    nextDays: (n: number) => `Próximos ${n} dias`,
    rainiest: (day: string) => `Mais chance de chuva: ${day.toLowerCase()}`,
  },
  es: {
    today: "Hoy",
    tomorrow: "Mañana",
    nextDays: (n: number) => `Próximos ${n} días`,
    rainiest: (day: string) => `Más probabilidad de lluvia: ${day.toLowerCase()}`,
  },
  fr: {
    today: "Aujourd'hui",
    tomorrow: "Demain",
    nextDays: (n: number) => `${n} prochains jours`,
    rainiest: (day: string) => `Plus de risque de pluie : ${day.toLowerCase()}`,
  },
  "zh-CN": {
    today: "今天",
    tomorrow: "明天",
    nextDays: (n: number) => `未来 ${n} 天`,
    rainiest: (day: string) => `最可能下雨：${day}`,
  },
  ja: {
    today: "今日",
    tomorrow: "明日",
    nextDays: (n: number) => `今後 ${n} 日間`,
    rainiest: (day: string) => `雨の可能性が最も高い日：${day}`,
  },
});

/**
 * A previsão geral e a de cada instituto respondem no mesmo formato (`daily`). A `ensemble_forecast` fica de fora:
 * não traz o `weather_code`, e o dia viraria "sol e nuvens" mesmo com chuva.
 */
export const forecastTools = ["weather_forecast", "metno_forecast", "jma_forecast", "ecmwf_forecast", "gfs_forecast", "dwd_icon_forecast", "gem_forecast", "meteofrance_forecast"];

export function openMeteoVisuals(name: string, result: unknown): Visual[] {
  if (!forecastTools.includes(name)) return [];
  const daily = findDaily(result, 0);
  if (!daily) return [];
  const time = daily.time as string[];
  const max = nums(daily.temperature_2m_max);
  const min = nums(daily.temperature_2m_min);
  if (!max.some(Number.isFinite) || max.length !== min.length) return [];
  const rain = nums(daily.precipitation_probability_max ?? daily.precipitation_probability_mean);
  const mm = nums(daily.precipitation_sum ?? daily.rain_sum);
  const codes = nums(daily.weather_code ?? daily.weathercode);
  const hasRain = rain.some(Number.isFinite);
  const hasMm = mm.some(Number.isFinite);
  // O Open-Meteo manda `null` no fim da janela: o dia fica de fora em vez de virar "NaN°".
  const days = time
    .slice(0, 7)
    .map((iso, i) => ({ label: dayLabel(iso, i), max: max[i], min: min[i], rain: hasRain ? finite(rain[i]) : undefined, rainMm: !hasRain && hasMm ? finite(mm[i]) : undefined, sky: sky(finite(codes[i])) }))
    .filter((d): d is typeof d & { max: number; min: number } => Number.isFinite(d.max) && Number.isFinite(d.min));
  if (!days.length) return [];
  const wettest = days.reduce((a, b) => ((b.rain ?? 0) > (a.rain ?? 0) ? b : a));
  const caption = wettest && (wettest.rain ?? 0) >= 60 ? t().rainiest(wettest.label) : undefined;
  return [{ type: "forecast", title: days.length > 1 ? t().nextDays(days.length) : t().today, caption, days }];
}

function findDaily(v: unknown, depth: number): Record<string, unknown> | null {
  if (!v || typeof v !== "object" || depth > 3) return null;
  const o = v as Record<string, unknown>;
  const d = o.daily as Record<string, unknown> | undefined;
  if (d && Array.isArray(d.time) && d.time.length) return d;
  for (const value of Object.values(o)) {
    const found = findDaily(value, depth + 1);
    if (found) return found;
  }
  return null;
}

/** Um valor ausente vira NaN no lugar dele, sem puxar os dias seguintes. */
const nums = (v: unknown): number[] => (Array.isArray(v) ? v.map(x => (typeof x === "number" ? x : x === null || x === undefined || x === "" ? Number.NaN : Number(x))) : []);

const finite = (x: number | undefined) => (x !== undefined && Number.isFinite(x) ? x : undefined);

function dayLabel(iso: string, i: number): string {
  if (i === 0) return t().today;
  if (i === 1) return t().tomorrow;
  const d = new Date(`${iso.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  const week = d.toLocaleDateString(locale(), { weekday: "short" }).replace(".", "");
  return `${capitalize(week)}, ${d.getDate()}`;
}

/** Códigos de tempo da OMM. */
function sky(code: number | undefined): Sky {
  if (code === undefined) return "partly";
  if (code === 0) return "sun";
  if (code <= 2) return "partly";
  if (code === 3) return "cloud";
  if (code === 45 || code === 48) return "fog";
  if (code >= 51 && code <= 57) return "drizzle";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if (code >= 95) return "storm";
  return "rain";
}
