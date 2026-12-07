import { useState, type CSSProperties } from "react";
import { curves, parallelPaths } from "./lines";
import styles from "./brand.module.css";

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ");
const order = (i: number) => ({ "--i": i }) as CSSProperties;

const TOP = parallelPaths(curves.top, 3, 22);
const BOTTOM = parallelPaths(curves.bottom, 2, 24);

/**
 * As linhas da marca como fundo: três subindo num canto, duas ondulando embaixo. "draw" se desenha uma vez (telas que
 * abrem uma vez), "flow" corre sem parar (esperas), "still" fica parada. A primeira linha é baunilha e as outras
 * grafite; com `tone="quiet"`, todas grafite e bem apagadas, para telas de uso diário.
 */
export function BrandLines({ motion, tone = "mixed", corner = "left", only, className }: { motion: "draw" | "flow" | "still"; tone?: "mixed" | "quiet"; corner?: "left" | "right"; only?: "top"; className?: string }) {
  return (
    <svg
      className={cx(styles.scene, styles[motion], tone === "quiet" && styles.quiet, corner === "right" && styles.mirror, only === "top" && styles.corner, className)}
      viewBox={only === "top" ? "-40 -30 300 200" : "0 0 600 400"}
      preserveAspectRatio={only === "top" ? "xMinYMin slice" : "xMidYMid slice"}
      aria-hidden="true"
      focusable="false"
    >
      <g>{TOP.map((d, i) => <path key={i} d={d} pathLength={1} className={styles[`l${i + 1}`]} style={order(i)} />)}</g>
      {only !== "top" && <g>{BOTTOM.map((d, i) => <path key={i} d={d} pathLength={1} className={styles[`l${i + 1}`]} style={order(i)} />)}</g>}
    </svg>
  );
}

/** O símbolo do OpenDoo, decorativo: o nome vem escrito ao lado. */
export function BrandMark({ className }: { className?: string }) {
  return <span className={cx(styles.mark, className)} aria-hidden="true" />;
}

/** "Trabalhando": o texto parado e, embaixo, duas linhas onduladas correndo. Substitui o texto piscando. */
export function WorkingLine({ label }: { label: string }) {
  return (
    <span className={styles.working}>
      <span>{label}</span>
      <svg className={cx(styles.wave, styles.flow)} viewBox="0 0 300 30" aria-hidden="true" focusable="false">
        {[0, 1].map(i => <path key={i} d="M6 15 C50 4 80 26 130 15 S220 4 294 15" transform={`translate(0 ${i * 8})`} pathLength={1} className={styles[`l${i + 1}`]} style={order(i)} />)}
      </svg>
    </span>
  );
}

const WAVE = { width: 113, height: 18, period: 36, min: 4, max: 14 };

/** Uma senoide em que cada meia onda (um pico ou um vale) tem a sua altura. */
function wavePath(heights: number[]): string {
  const mid = WAVE.height / 2;
  const points: string[] = [];
  for (let x = 0; x <= WAVE.width; x += 1.5) {
    const height = heights[Math.floor(x / (WAVE.period / 2)) % heights.length] ?? 0;
    points.push(`${x.toFixed(1)} ${(mid - (height / 2) * Math.sin((2 * Math.PI * x) / WAVE.period)).toFixed(2)}`);
  }
  return "M" + points.join(" L");
}

const randomWave = () => wavePath(Array.from({ length: Math.ceil(WAVE.width / (WAVE.period / 2)) }, () => WAVE.min + Math.random() * (WAVE.max - WAVE.min)));

/**
 * O agente trabalhando, em cima do campo de texto: uma senoide baunilha fina e curta que se desenha e some. A cada volta
 * os picos e vales ganham alturas novas, sorteadas quando a linha está toda apagada.
 */
export function LoadingWave({ className }: { className?: string }) {
  const [d, setD] = useState(randomWave);
  return (
    <svg className={cx(styles.loadingWave, className)} viewBox={`0 0 ${WAVE.width} ${WAVE.height}`} aria-hidden="true" focusable="false">
      <path d={d} pathLength={1} onAnimationIteration={() => setD(randomWave())} />
    </svg>
  );
}

const KEYS = [14, 13, 12, 11].flatMap((count, row) => Array.from({ length: count }, (_, i) => ({ x: 8 + row * 20 + i * 42, y: 20 + row * 44, signature: row === 1 && i === 11, n: row * 14 + i })));

/** O teclado neutro com uma tecla baunilha, como fundo. A baunilha fica no meio, à direita: é o lado que o recorte mostra. "tap" aperta teclas soltas, como espera; "still" fica parado. */
export function KeyboardPattern({ mode, className }: { mode: "tap" | "still"; className?: string }) {
  return (
    <svg className={cx(styles.keyboard, className)} viewBox="0 0 600 200" preserveAspectRatio="xMaxYMid slice" aria-hidden="true" focusable="false">
      {KEYS.map(k => {
        const tapping = mode === "tap" && (k.n * 7) % 9 === 0;
        return (
          <rect
            key={k.n}
            x={k.x}
            y={k.y}
            width={36}
            height={36}
            rx={9}
            className={cx(k.signature && styles.signatureKey, tapping && styles.tap)}
            style={tapping ? { animationDelay: `${((k.n * 37) % 32) / 10}s` } : undefined}
          />
        );
      })}
    </svg>
  );
}
