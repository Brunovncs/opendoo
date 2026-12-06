import type { CSSProperties } from "react";
import { curves, parallelPath, parallelPaths } from "./lines";
import styles from "./brand.module.css";

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ");
const order = (i: number) => ({ "--i": i }) as CSSProperties;

const TOP = parallelPaths(curves.top, 3, 22);
const BOTTOM = parallelPaths(curves.bottom, 2, 24);
const CHECK = [parallelPath(curves.check, 0), parallelPath(curves.check.slice(0, 5), 10)];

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

/** Depois de permitir: uma linha desliza e vira o visto em 0,9 s; a paralela acompanha e para antes do visto. */
export function ApprovedLine() {
  return (
    <svg className={cx(styles.check, styles.draw)} viewBox="0 0 420 64" aria-hidden="true" focusable="false">
      {CHECK.map((d, i) => <path key={i} d={d} pathLength={1} className={styles[`l${i + 1}`]} style={order(i)} />)}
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
