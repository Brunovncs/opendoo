import type { ReactNode } from "react";
import { CircleAlert, CircleCheck, Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, ShieldCheck, Sun, TriangleAlert } from "@keyline-icons/react";
import { Badge } from "@/components/arc/badge/badge";
import type { ReadVisual, Sky } from "@/data/types";
import { locale, texts } from "@/i18n";
import conv from "../layout/convCard.module.css";
import { badgeTone } from "../statusTone";
import styles from "./Blocks.module.css";

const skyIcon: Record<Sky, typeof Sun> = { sun: Sun, partly: CloudSun, cloud: Cloud, fog: CloudFog, drizzle: CloudDrizzle, rain: CloudRain, storm: CloudLightning, snow: CloudSnow };

const t = texts({
  en: {
    link_ok: "Responded",
    link_slow: "Slow",
    link_bad: "Failed",
    link_unknown: "Not tested",
    sun: "Sunny",
    partly: "Partly cloudy",
    cloud: "Cloudy",
    fog: "Fog",
    drizzle: "Drizzle",
    rain: "Rain",
    storm: "Storm",
    snow: "Snow",
  },
  "pt-BR": {
    link_ok: "Respondeu",
    link_slow: "Lento",
    link_bad: "Falhou",
    link_unknown: "Não testado",
    sun: "Sol",
    partly: "Sol e nuvens",
    cloud: "Nublado",
    fog: "Neblina",
    drizzle: "Garoa",
    rain: "Chuva",
    storm: "Tempestade",
    snow: "Neve",
  },
  es: {
    link_ok: "Respondió",
    link_slow: "Lento",
    link_bad: "Falló",
    link_unknown: "Sin probar",
    sun: "Sol",
    partly: "Sol y nubes",
    cloud: "Nublado",
    fog: "Niebla",
    drizzle: "Llovizna",
    rain: "Lluvia",
    storm: "Tormenta",
    snow: "Nieve",
  },
  fr: {
    link_ok: "A répondu",
    link_slow: "Lent",
    link_bad: "Échec",
    link_unknown: "Non testé",
    sun: "Soleil",
    partly: "Éclaircies",
    cloud: "Nuageux",
    fog: "Brouillard",
    drizzle: "Bruine",
    rain: "Pluie",
    storm: "Orage",
    snow: "Neige",
  },
  "zh-CN": {
    link_ok: "有响应",
    link_slow: "慢",
    link_bad: "失败",
    link_unknown: "未测试",
    sun: "晴",
    partly: "多云间晴",
    cloud: "多云",
    fog: "雾",
    drizzle: "毛毛雨",
    rain: "雨",
    storm: "雷暴",
    snow: "雪",
  },
  ja: {
    link_ok: "応答あり",
    link_slow: "遅い",
    link_bad: "失敗",
    link_unknown: "未テスト",
    sun: "晴れ",
    partly: "晴れ時々曇り",
    cloud: "曇り",
    fog: "霧",
    drizzle: "霧雨",
    rain: "雨",
    storm: "雷雨",
    snow: "雪",
  },
});

const WIDE_FACT = 12;

export function Card({ title, caption, children }: { title: string; caption?: string; children: ReactNode }) {
  return (
    <section className={`${conv.card} ${styles.card}`} aria-label={title}>
      <div className={styles.head}>
        <h3 className={styles.title}>{title}</h3>
        {caption && <span className={styles.caption}>{caption}</span>}
      </div>
      {children}
    </section>
  );
}

export function VisualView({ visual }: { visual: ReadVisual }) {
  switch (visual.type) {
    case "meters":
      return (
        <Card title={visual.title}>
          <div className={styles.meters}>
            {visual.items.map(item => (
              <div key={item.label} className={styles.meter}>
                <div className={styles.meterHead}>
                  <span className={styles.meterLabel}>{item.label}</span>
                  <span className={styles.meterValue} data-tone={item.tone ?? "neutral"}>
                    {Math.round(item.percent)}%
                  </span>
                </div>
                {/* O Progress do Arc tem uma cor só; aqui a cor diz se o uso preocupa. */}
                <div
                  className={styles.track}
                  role="meter"
                  aria-label={item.label}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(item.percent)}
                  aria-valuetext={`${Math.round(item.percent)}%, ${item.caption}`}
                >
                  <span className={styles.fill} data-tone={item.tone ?? "neutral"} style={{ width: `${Math.max(2, Math.min(100, item.percent))}%` }} />
                </div>
                <span className={styles.caption}>{item.caption}</span>
              </div>
            ))}
          </div>
        </Card>
      );
    case "breakdown": {
      // O UsageMeter do Arc é de cota de plano, com textos fixos em inglês.
      const total = visual.segments.reduce((sum, s) => sum + s.value, 0) || 1;
      const amount = (v: number) => `${v.toLocaleString(locale(), { maximumFractionDigits: v < 10 ? 1 : 0 })} ${visual.unit}`;
      const seen = new Map<string, number>();
      const shade = visual.segments.map(s => {
        const tone = s.tone ?? "neutral";
        const n = seen.get(tone) ?? 0;
        seen.set(tone, n + 1);
        return Math.min(n, 3);
      });
      return (
        <Card title={visual.title} caption={visual.caption}>
          <div className={styles.stack} role="img" aria-label={visual.segments.map(s => `${s.label}: ${amount(s.value)}`).join(", ")}>
            {visual.segments.map((s, i) => (
              <span key={s.label} className={styles.segment} data-tone={s.tone ?? "neutral"} data-shade={shade[i]} style={{ flexGrow: s.value }} />
            ))}
          </div>
          <ul className={styles.legend}>
            {visual.segments.map((s, i) => (
              <li key={s.label} className={styles.legendItem}>
                <span className={styles.swatch} data-tone={s.tone ?? "neutral"} data-shade={shade[i]} aria-hidden="true" />
                <span className={styles.legendText}>
                  <span className={styles.legendLabel} title={s.label}>
                    {s.label}
                  </span>
                  <span className={styles.legendValue}>
                    {amount(s.value)} <span className={styles.caption}>{Math.round((s.value / total) * 100)}%</span>
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      );
    }
    case "list":
      return (
        <Card title={visual.title} caption={visual.caption}>
          <ul className={styles.rows}>
            {visual.items.map((item, i) => (
              <li key={`${item.label}-${i}`} className={styles.row}>
                <span className={styles.rowText}>
                  <span className={styles.rowLabel}>{item.label}</span>
                  {item.meta && <span className={styles.caption}>{item.meta}</span>}
                </span>
                {item.badge && (
                  <Badge tone={badgeTone(item.tone)} size="sm" dot>
                    {item.badge}
                  </Badge>
                )}
              </li>
            ))}
          </ul>
        </Card>
      );
    case "bars": {
      const max = Math.max(1, ...visual.items.map(i => i.value));
      return (
        <Card title={visual.title} caption={visual.caption}>
          <ol className={styles.bars} role="img" aria-label={visual.items.map(i => `${i.label}: ${i.display ?? i.value}`).join(", ")}>
            {visual.items.map((item, i) => (
              <li key={`${item.label}-${i}`} className={styles.bar}>
                <span className={styles.barValue}>{item.value ? (item.display ?? item.value) : ""}</span>
                <span className={styles.barTrack}>
                  <span className={styles.barFill} data-tone={item.tone ?? "neutral"} style={{ height: `${item.value ? Math.max(4, (item.value / max) * 100) : 0}%` }} />
                </span>
                <span className={styles.barLabel}>{item.label}</span>
              </li>
            ))}
          </ol>
        </Card>
      );
    }
    case "forecast": {
      const top = Math.max(...visual.days.map(d => d.max));
      const bottom = Math.min(...visual.days.map(d => d.min));
      const span = Math.max(1, top - bottom);
      return (
        <Card title={visual.title} caption={visual.caption}>
          <ul className={styles.days}>
            {visual.days.map(day => {
              const Icon = skyIcon[day.sky];
              return (
                <li key={day.label} className={styles.day}>
                  <span className={styles.dayName}>{day.label}</span>
                  <span className={styles.daySky}>
                    <Icon size={20} strokeWidth={1.75} className={styles.dayIcon} data-sky={day.sky} aria-hidden="true" />
                    <span className={styles.daySkyText}>{t()[day.sky]}</span>
                  </span>
                  <span className={styles.dayRain} data-high={(day.rain ?? 0) >= 60 || (day.rainMm ?? 0) >= 10 || undefined}>
                    {day.rain !== undefined
                      ? day.rain >= 10
                        ? `${Math.round(day.rain)}%`
                        : ""
                      : day.rainMm !== undefined && day.rainMm >= 0.5
                        ? `${day.rainMm.toLocaleString(locale(), { maximumFractionDigits: day.rainMm < 10 ? 1 : 0 })} mm`
                        : ""}
                  </span>
                  <span className={styles.dayMin}>{Math.round(day.min)}°</span>
                  <span className={styles.dayRange} aria-hidden="true">
                    <span style={{ left: `${((day.min - bottom) / span) * 100}%`, right: `${100 - ((day.max - bottom) / span) * 100}%` }} />
                  </span>
                  <span className={styles.dayMax}>{Math.round(day.max)}°</span>
                </li>
              );
            })}
          </ul>
        </Card>
      );
    }
    case "facts":
      return (
        <Card title={visual.title} caption={visual.caption}>
          <ul className={styles.facts}>
            {visual.items.map((item, i) => (
              <li key={`${item.label}-${i}`} className={styles.fact} data-wide={item.value.length > WIDE_FACT ? "" : undefined}>
                <span className={styles.factValue} data-tone={item.tone ?? "neutral"} title={item.value}>
                  {item.value}
                </span>
                <span className={styles.factLabel}>{item.label}</span>
                {item.detail && <span className={styles.caption}>{item.detail}</span>}
              </li>
            ))}
          </ul>
        </Card>
      );
    case "table": {
      const badges = visual.rows.some(r => r.badge);
      return (
        <Card title={visual.title} caption={visual.caption}>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  {visual.columns.map((c, i) => (
                    <th key={`${c}-${i}`} scope="col">
                      {c}
                    </th>
                  ))}
                  {badges && <th scope="col" aria-hidden="true" />}
                </tr>
              </thead>
              <tbody>
                {visual.rows.map((row, i) => (
                  <tr key={i}>
                    {row.cells.map((cell, j) => (j === 0 ? <th key={j} scope="row">{cell}</th> : <td key={j}>{cell}</td>))}
                    {badges && (
                      <td className={styles.badgeCell}>
                        {row.badge && (
                          <Badge tone={badgeTone(row.tone)} size="sm" dot>
                            {row.badge}
                          </Badge>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      );
    }
    case "timeline":
      return <Timeline visual={visual} />;
    case "path":
      return (
        <Card title={visual.title} caption={visual.caption}>
          <ol className={styles.path}>
            {visual.nodes.map((node, i) => (
              <li key={`${node.label}-${i}`} className={styles.pathStep}>
                {i > 0 && <span className={styles.pathLink} data-state={visual.links[i - 1] ?? "unknown"} aria-label={t()[`link_${visual.links[i - 1] ?? "unknown"}`]} />}
                <span className={styles.pathNode} data-state={i > 0 ? (visual.links[i - 1] ?? "unknown") : "ok"}>
                  <span className={styles.pathLabel}>{node.label}</span>
                  {node.meta && <span className={styles.caption}>{node.meta}</span>}
                </span>
              </li>
            ))}
          </ol>
        </Card>
      );
    case "scale": {
      const max = Math.max(1, ...visual.items.map(i => i.value));
      return (
        <Card title={visual.title} caption={visual.caption}>
          <ul className={styles.scale}>
            {visual.items.map((item, i) => (
              <li key={`${item.label}-${i}`} className={styles.scaleRow}>
                <span className={styles.scaleLabel}>{item.label}</span>
                <span className={styles.scaleTrack}>
                  <span className={styles.fill} data-tone={item.tone ?? "neutral"} style={{ width: `${Math.max(2, Math.min(100, (item.value / max) * 100))}%` }} />
                </span>
                <span className={styles.scaleValue}>{item.display}</span>
              </li>
            ))}
          </ul>
        </Card>
      );
    }
    case "verdict": {
      const Icon = visual.tone === "success" ? CircleCheck : visual.tone === "danger" ? CircleAlert : visual.tone === "warning" ? TriangleAlert : ShieldCheck;
      return (
        <section className={`${conv.card} ${styles.verdict}`} data-tone={visual.tone} aria-label={visual.title}>
          <Icon size={24} strokeWidth={1.75} className={styles.verdictIcon} aria-hidden="true" />
          <div className={styles.verdictText}>
            <h3 className={styles.verdictTitle}>{visual.title}</h3>
            {visual.detail && <p className={styles.verdictDetail}>{visual.detail}</p>}
          </div>
        </section>
      );
    }
  }
}

const DAY = 86_400_000;

function Timeline({ visual }: { visual: Extract<ReadVisual, { type: "timeline" }> }) {
  const end = new Date(`${visual.end}T23:59:59`).getTime();
  const start = end - visual.days * DAY;
  const at = (date: string) => {
    const time = new Date(date.length === 10 ? `${date}T12:00:00` : date).getTime();
    return Number.isFinite(time) && time >= start && time <= end ? ((time - start) / (end - start)) * 100 : null;
  };
  const ticks: { label: string; left: number }[] = [];
  const first = new Date(start);
  for (let m = new Date(first.getFullYear(), first.getMonth() + 1, 1); m.getTime() <= end; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
    ticks.push({ label: m.toLocaleDateString(locale(), { month: "short" }).replace(".", ""), left: ((m.getTime() - start) / (end - start)) * 100 });
  }
  return (
    <Card title={visual.title} caption={visual.caption}>
      <div className={styles.timeline}>
        {visual.series.map(series => {
          const marks = series.dates.map(at).filter((x): x is number => x !== null);
          return (
            <div key={series.label} className={styles.timelineRow}>
              <span className={styles.timelineLabel}>
                {series.label} <span className={styles.caption}>{marks.length}</span>
              </span>
              <span className={styles.timelineTrack} role="img" aria-label={`${series.label}: ${marks.length}`}>
                {marks.map((left, i) => (
                  <span key={i} className={styles.timelineMark} data-tone={series.tone} style={{ left: `${left}%` }} />
                ))}
              </span>
            </div>
          );
        })}
        <div className={styles.timelineRow} aria-hidden="true">
          <span />
          <span className={styles.timelineAxis}>
            {ticks.map(tick => (
              <span key={tick.left} style={{ left: `${tick.left}%` }}>
                {tick.label}
              </span>
            ))}
          </span>
        </div>
      </div>
    </Card>
  );
}
