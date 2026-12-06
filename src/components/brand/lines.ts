/**
 * As linhas contínuas em paralelo da marca (docs/decisoes.md, D-020). Uma curva suave passa pelos pontos (Catmull-Rom
 * virada em Bézier) e cada linha paralela é empurrada ao longo da normal da curva: o espaço entre elas fica constante e
 * elas nunca se cruzam, ao contrário de cópias só deslocadas. Sem dependências: o scripts/brand-art.mjs importa daqui.
 */
export type Point = readonly [number, number];

type Segment = readonly [Point, Point, Point, Point];

function spline(points: readonly Point[]): Segment[] {
  return points.slice(0, -1).map((p1, i) => {
    const p0 = points[i - 1] ?? p1;
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    return [p1, [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6], p2];
  });
}

/** Pontos da curva deslocada `offset` unidades para o lado da normal. */
export function parallelPoints(points: readonly Point[], offset: number, steps = 28): Point[] {
  const out: Point[] = [];
  spline(points).forEach(([a, b, c, d], index) => {
    for (let j = index ? 1 : 0; j <= steps; j++) {
      const t = j / steps;
      const u = 1 - t;
      const x = u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0];
      const y = u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1];
      const dx = 3 * u * u * (b[0] - a[0]) + 6 * u * t * (c[0] - b[0]) + 3 * t * t * (d[0] - c[0]);
      const dy = 3 * u * u * (b[1] - a[1]) + 6 * u * t * (c[1] - b[1]) + 3 * t * t * (d[1] - c[1]);
      const length = Math.hypot(dx, dy) || 1;
      out.push([x - (dy / length) * offset, y + (dx / length) * offset]);
    }
  });
  return out;
}

/** A mesma curva como atributo `d` de um path SVG. */
export function parallelPath(points: readonly Point[], offset: number, steps?: number): string {
  return "M" + parallelPoints(points, offset, steps).map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(" L");
}

/** `count` linhas centradas na curva, `gap` unidades uma da outra. */
export function parallelPaths(points: readonly Point[], count: number, gap: number): string[] {
  return Array.from({ length: count }, (_, i) => parallelPath(points, (i - (count - 1) / 2) * gap));
}

/** As curvas desenhadas para uma cena de 600 x 400: três linhas subindo num canto e duas ondulando embaixo. */
export const curves = {
  top: [[-40, 150], [90, 136], [170, 104], [222, 52], [250, -30]],
  bottom: [[-40, 300], [120, 312], [270, 346], [410, 346], [520, 318], [650, 300]],
  /** A linha que corre e vira o visto depois de permitir (cena de 420 x 64). */
  check: [[10, 42], [110, 38], [210, 26], [292, 32], [342, 44], [368, 56], [410, 14]],
} satisfies Record<string, Point[]>;
