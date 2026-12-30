import type { Point } from './geometry';

/** Points along one printed line (staff line, text baseline or barline), in image pixels. */
export interface Trace {
  kind: 'staff' | 'text' | 'vertical';
  points: Point[];
}

/** Single-channel image; bright values mean ink. */
export interface InkImage {
  data: Uint8Array | Uint8ClampedArray;
  width: number;
  height: number;
}

export interface Component {
  left: number;
  top: number;
  width: number;
  height: number;
  area: number;
}

interface ThinLineOptions {
  /** Distance between sampled columns. */
  step: number;
  /** Columns averaged per sample; suppresses paper grain. */
  span: number;
  /** Lines thicker than this (beams, note heads) are ignored. */
  maxThickness: number;
  minLength: number;
  /** Longest interruption to bridge, e.g. a note head on the line. */
  maxGap: number;
  /** Largest accepted |dy/dx|. */
  maxSlope: number;
  threshold: number;
}

interface Track {
  xs: number[];
  ys: number[];
}

/** Predicts the track position at x from a line fitted through its latest points. */
function predict(t: Track, x: number): { y: number; slope: number } {
  const n = t.xs.length;
  const from = Math.max(0, n - 12);
  const count = n - from;
  if (count < 4) return { y: t.ys[n - 1], slope: 0 };
  let mx = 0;
  let my = 0;
  for (let i = from; i < n; i++) {
    mx += t.xs[i] / count;
    my += t.ys[i] / count;
  }
  let sxy = 0;
  let sxx = 0;
  for (let i = from; i < n; i++) {
    sxy += (t.xs[i] - mx) * (t.ys[i] - my);
    sxx += (t.xs[i] - mx) ** 2;
  }
  const slope = sxy / sxx;
  return { y: my + slope * (x - mx), slope };
}

/** Follows thin, roughly horizontal dark lines from left to right with subpixel accuracy. */
export function findThinLines(img: InkImage, o: ThinLineOptions): Point[][] {
  const { data, width, height } = img;
  const profile = new Float32Array(height);
  const finished: Track[] = [];
  let active: Track[] = [];

  for (let x0 = 0; x0 + o.span <= width; x0 += o.step) {
    for (let y = 0; y < height; y++) {
      let s = 0;
      const row = y * width + x0;
      for (let k = 0; k < o.span; k++) s += data[row + k];
      profile[y] = s / o.span;
    }

    const peaks: number[] = [];
    for (let y = 2; y < height - 2; y++) {
      const v = profile[y];
      if (v < o.threshold || v < profile[y - 1] || v <= profile[y + 1]) continue;
      let a = y;
      let b = y;
      while (a > 0 && profile[a - 1] > v / 2) a--;
      while (b < height - 1 && profile[b + 1] > v / 2) b++;
      if (b - a + 1 > o.maxThickness) continue;
      let sum = 0;
      let moment = 0;
      for (let k = a; k <= b; k++) {
        sum += profile[k];
        moment += profile[k] * k;
      }
      peaks.push(moment / sum);
    }

    const x = x0 + (o.span - 1) / 2;
    const taken = new Uint8Array(peaks.length);
    const next: Track[] = [];
    // Long tracks choose first, so that a slur cannot hijack a staff line
    active.sort((a, b) => b.xs.length - a.xs.length);
    for (const t of active) {
      const gap = x - t.xs[t.xs.length - 1];
      const p = predict(t, x);
      const tolerance = 1.2 + 0.04 * gap;
      let best = -1;
      let bestDistance = tolerance;
      for (let i = 0; i < peaks.length; i++) {
        const d = Math.abs(peaks[i] - p.y);
        if (!taken[i] && d < bestDistance) {
          best = i;
          bestDistance = d;
        }
      }
      if (best >= 0 && Math.abs(p.slope) <= o.maxSlope) {
        taken[best] = 1;
        t.xs.push(x);
        t.ys.push(peaks[best]);
        next.push(t);
      } else if (gap <= o.maxGap && t.xs.length >= 4) {
        next.push(t);
      } else {
        finished.push(t);
      }
    }
    for (let i = 0; i < peaks.length; i++) if (!taken[i]) next.push({ xs: [x], ys: [peaks[i]] });
    active = next;
  }

  return [...finished, ...active]
    .filter((t) => {
      const length = t.xs[t.xs.length - 1] - t.xs[0];
      return length >= o.minLength && t.xs.length * o.step >= length * 0.5;
    })
    .map((t) => t.xs.map((x, i) => ({ x, y: t.ys[i] })));
}

export function transpose(img: InkImage): InkImage {
  const { data, width, height } = img;
  const out = new Uint8Array(data.length);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) out[x * height + y] = data[y * width + x];
  return { data: out, width: height, height: width };
}

/** Chains letter-sized components to text lines and returns points on their baselines. */
export function findTextLines(components: Component[], pageWidth: number): Point[][] {
  const letters = components
    .filter(
      (c) =>
        c.height >= pageWidth / 160 &&
        c.height <= pageWidth / 25 &&
        c.width <= pageWidth / 20 &&
        c.width >= c.height * 0.15 &&
        c.width <= c.height * 4 &&
        c.area >= c.width * c.height * 0.15,
    )
    .sort((a, b) => a.left - b.left);

  const hasPredecessor = new Uint8Array(letters.length);
  const successor = new Int32Array(letters.length).fill(-1);
  for (let i = 0; i < letters.length; i++) {
    const a = letters[i];
    let bestCost = Infinity;
    for (let j = i + 1; j < letters.length; j++) {
      const b = letters[j];
      const gap = b.left - (a.left + a.width);
      if (gap > a.height * 2.5) {
        if (b.left > a.left + pageWidth / 10) break;
        continue;
      }
      if (gap < -a.width * 0.3 || hasPredecessor[j]) continue;
      const drop = Math.abs(b.top + b.height - a.top - a.height);
      const ratio = b.height / a.height;
      if (drop > a.height * 0.45 || ratio > 2.2 || ratio < 0.45) continue;
      const cost = Math.max(0, gap) + 2 * drop;
      if (cost < bestCost) {
        bestCost = cost;
        successor[i] = j;
      }
    }
    if (successor[i] >= 0) hasPredecessor[successor[i]] = 1;
  }

  const lines: Point[][] = [];
  for (let i = 0; i < letters.length; i++) {
    if (hasPredecessor[i]) continue;
    const line: Point[] = [];
    for (let j = i; j >= 0; j = successor[j]) {
      const c = letters[j];
      line.push({ x: c.left + c.width / 2, y: c.top + c.height });
    }
    if (line.length >= 6 && line[line.length - 1].x - line[0].x >= pageWidth * 0.06) lines.push(line);
  }
  return lines;
}
