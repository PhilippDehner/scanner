import type { RgbaImage } from '../dewarp/dewarp';
import type { Point, Quad } from '../dewarp/geometry';

export interface SyntheticPage {
  photo: RgbaImage;
  corners: Quad;
}

/** Paper size in arbitrary units. */
export const PAPER = { width: 1000, height: 1400 };

/** Paper brightness at (u, v): five systems of staff lines with barlines in equal distances. */
export function sheetMusic(u: number, v: number): number {
  if (u < 80 || u > 920) return 235;
  const system = Math.floor((v - 150) / 230);
  const y = v - 150 - system * 230;
  if (system < 0 || system > 4 || y > 60) return 235;
  if (Math.abs(y - Math.round(y / 14) * 14) < 1.2 && y < 58) return 40;
  if (Math.abs(u - 80 - Math.round((u - 80) / 168) * 168) < 1.5 && y < 57) return 40;
  return 235;
}

/**
 * Renders a photo of a page that bends towards the gutter on its left side. This is an independent
 * ray caster; it shares no code with the model under test.
 */
export function renderPage(content: (u: number, v: number) => number, bend: number, pitch: number): SyntheticPage {
  const width = 1200;
  const height = 1600;
  const focal = 1200;
  const samples = 2000;
  // Cross section: slope angle fades out from the gutter to the outer edge
  const X = [-480];
  const Z = [1320 + bend * 90];
  for (let i = 1; i <= samples; i++) {
    const u = ((i - 0.5) / samples) * PAPER.width;
    const angle = bend * Math.exp(-u / 180);
    X.push(X[i - 1] + (Math.cos(angle) * PAPER.width) / samples);
    Z.push(Z[i - 1] - (Math.sin(angle) * PAPER.width) / samples);
  }
  const cos = Math.cos(pitch);
  const sin = Math.sin(pitch);

  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const shade = (px: number, py: number) => {
    const dx = (px - width / 2) / focal;
    const dy0 = (py - height / 2) / focal;
    const dy = dy0 * cos - sin;
    const dz = dy0 * sin + cos;
    const t = dx / dz;
    if (t < X[0] / Z[0] || t > X[samples] / Z[samples]) return 50;
    let a = 0;
    let b = samples;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (X[m] / Z[m] <= t) a = m;
      else b = m;
    }
    const v = (dy / dz) * Z[a] + PAPER.height / 2;
    if (v < 0 || v > PAPER.height) return 50;
    const u = (a / samples) * PAPER.width;
    // Shadow towards the gutter
    return content(u, v) * (1 - 0.45 * Math.exp(-u / 150));
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let s = 0;
      for (const [ox, oy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) s += shade(x + ox, y + oy) / 4;
      const i = (y * width + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = s;
    }
  }

  const corner = (i: number, v: number): Point => {
    const Y = v - PAPER.height / 2;
    const y = Y * cos + Z[i] * sin;
    const z = -Y * sin + Z[i] * cos;
    return { x: (focal * X[i]) / z + width / 2, y: (focal * y) / z + height / 2 };
  };
  return {
    photo: { data, width, height },
    corners: [corner(0, 0), corner(samples, 0), corner(samples, PAPER.height), corner(0, PAPER.height)],
  };
}
