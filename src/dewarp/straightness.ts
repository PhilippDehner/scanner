import type { Trace } from './traces';

export interface Straightness {
  /** Number of evaluated staff lines. */
  lines: number;
  /** Median and 90th percentile of the largest deviation from a straight line, in per mille of the page width. */
  bendMedian: number;
  bend90: number;
  /** Median absolute tilt in degrees. */
  tilt: number;
}

const quantile = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? NaN;

/** Measures how straight and level long staff lines are in a finished page. */
export function measureStraightness(traces: Trace[], pageWidth: number): Straightness {
  const bends: number[] = [];
  const tilts: number[] = [];
  for (const { kind, points } of traces) {
    if (kind !== 'staff' || points[points.length - 1].x - points[0].x < pageWidth * 0.25) continue;
    const n = points.length;
    const mx = points.reduce((s, p) => s + p.x, 0) / n;
    const my = points.reduce((s, p) => s + p.y, 0) / n;
    const slope =
      points.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0) / points.reduce((s, p) => s + (p.x - mx) ** 2, 0);
    const deviation = points.map((p) => Math.abs(p.y - my - slope * (p.x - mx)));
    bends.push((Math.max(...deviation) / pageWidth) * 1000);
    tilts.push(Math.abs((Math.atan(slope) * 180) / Math.PI));
  }
  bends.sort((a, b) => a - b);
  tilts.sort((a, b) => a - b);
  return {
    lines: bends.length,
    bendMedian: quantile(bends, 0.5),
    bend90: quantile(bends, 0.9),
    tilt: quantile(tilts, 0.5),
  };
}
