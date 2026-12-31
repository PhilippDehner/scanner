import type CV from '@techstark/opencv-js';
import type { OpenCv, RgbaImage } from '../dewarp/dewarp';
import type { Point, Quad } from '../dewarp/geometry';

/** Long side of the image that the detection works on. */
export const DETECTION_SIZE = 480;

const MIN_AREA = 0.12;
const MIN_SCORE = 0.3;

export interface PageDetection {
  corners: Quad;
  /** 0 to 1; how well edges and brightness support the outline. */
  score: number;
}

export function polygonArea(p: Point[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

/**
 * Largest quadrilateral with corners on the convex outline. Unlike an enclosing shape it keeps the
 * true page corners when the upper and lower edges of a book page are bent.
 */
export function largestQuad(hull: Point[]): Quad | null {
  const n = hull.length;
  if (n < 4) return null;
  const twice = (a: Point, b: Point, c: Point) => Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
  let best: Quad | null = null;
  let bestArea = 0;
  for (let i = 0; i < n - 2; i++) {
    for (let k = i + 2; k < n; k++) {
      // For a fixed diagonal the best corners on both sides are independent
      let one = -1;
      let oneArea = 0;
      for (let j = i + 1; j < k; j++) {
        const area = twice(hull[i], hull[j], hull[k]);
        if (area > oneArea) [one, oneArea] = [j, area];
      }
      let two = -1;
      let twoArea = 0;
      for (let step = 1; k + step < n + i; step++) {
        const j = (k + step) % n;
        const area = twice(hull[i], hull[j], hull[k]);
        if (area > twoArea) [two, twoArea] = [j, area];
      }
      if (one >= 0 && two >= 0 && oneArea + twoArea > bestArea) {
        bestArea = oneArea + twoArea;
        best = [hull[i], hull[one], hull[k], hull[two]];
      }
    }
  }
  return best;
}

function isConvexQuad(q: Point[]): boolean {
  for (let i = 0; i < 4; i++) {
    const a = q[i];
    const b = q[(i + 1) % 4];
    const c = q[(i + 2) % 4];
    const u = { x: b.x - a.x, y: b.y - a.y };
    const v = { x: c.x - b.x, y: c.y - b.y };
    const angle = Math.atan2(u.x * v.y - u.y * v.x, u.x * v.x + u.y * v.y);
    if (angle < Math.PI / 4 || angle > (Math.PI * 3) / 4) return false;
  }
  return true;
}

/** Finds the page around the image center. Returns null if nothing looks like a page. */
export function detectPage(cv: OpenCv, image: RgbaImage): PageDetection | null {
  const factor = Math.min(1, DETECTION_SIZE / Math.max(image.width, image.height));
  const w = Math.round(image.width * factor);
  const h = Math.round(image.height * factor);
  const mats: CV.Mat[] = [];
  const mat = () => {
    const m = new cv.Mat();
    mats.push(m);
    return m;
  };
  try {
    const full = cv.matFromArray(image.height, image.width, cv.CV_8UC4, image.data as unknown as number[]);
    mats.push(full);
    const small = mat();
    cv.resize(full, small, new cv.Size(w, h), 0, 0, cv.INTER_AREA);
    const gray = mat();
    cv.cvtColor(small, gray, cv.COLOR_RGBA2GRAY);

    // Closing removes the print, so that only the paper itself remains
    const paper = mat();
    const kernel = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(9, 9));
    mats.push(kernel);
    cv.morphologyEx(gray, paper, cv.MORPH_CLOSE, kernel);
    cv.medianBlur(paper, paper, 5);

    const gx = mat();
    const gy = mat();
    cv.Sobel(paper, gx, cv.CV_16S, 1, 0);
    cv.Sobel(paper, gy, cv.CV_16S, 0, 1);
    const gradient = new Float32Array(w * h);
    for (let i = 0; i < gradient.length; i++) gradient[i] = Math.hypot(gx.data16S[i], gy.data16S[i]) / 4;

    const candidates: Point[][] = [];
    const collect = (mask: CV.Mat) => {
      const contours = new cv.MatVector();
      const hierarchy = new cv.Mat();
      cv.findContours(mask, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
      // The typings wrongly declare size() as a Size object
      const count = contours.size() as unknown as number;
      for (let i = 0; i < count; i++) {
        const contour = contours.get(i);
        const area = cv.contourArea(contour);
        if (area > MIN_AREA * w * h) {
          const hull = new cv.Mat();
          const simple = new cv.Mat();
          cv.convexHull(contour, hull);
          if (area > 0.75 * cv.contourArea(hull)) {
            cv.approxPolyDP(hull, simple, 2, true);
            const points: Point[] = [];
            for (let k = 0; k < simple.rows; k++) points.push({ x: simple.data32S[k * 2], y: simple.data32S[k * 2 + 1] });
            const quad = largestQuad(points);
            if (quad) candidates.push(quad);
          }
          hull.delete();
          simple.delete();
        }
        contour.delete();
      }
      contours.delete();
      hierarchy.delete();
    };

    const mask = mat();
    const opened = mat();
    // The larger size cuts weak bridges to other paper
    const openings = [5, 13].map((size) =>
      cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(size, size)),
    );
    mats.push(...openings);
    const collectOpened = () => {
      for (const open of openings) {
        cv.morphologyEx(mask, opened, cv.MORPH_OPEN, open);
        collect(opened);
      }
    };
    // Bright regions at different thresholds
    for (let t = 50; t <= 230; t += 10) {
      cv.threshold(paper, mask, t, 255, cv.THRESH_BINARY);
      collectOpened();
    }
    // Regions enclosed by edges; finds pages that lie on other paper
    for (const limit of [4, 6, 9, 13, 18, 25]) {
      const data = mask.data;
      for (let i = 0; i < data.length; i++) data[i] = gradient[i] < limit ? 255 : 0;
      collectOpened();
    }

    const ink = new Uint8Array(w * h);
    for (let i = 0; i < ink.length; i++) ink[i] = Math.max(0, paper.data[i] - gray.data[i]);

    // Straight edges complete outlines that are partly hidden or merge with the background
    const edges = mat();
    const segments = mat();
    cv.Canny(paper, edges, 15, 40);
    cv.HoughLinesP(edges, segments, 1, Math.PI / 180, 35, Math.max(w, h) * 0.14, 12);
    const sides: Record<Role, Side[]> = { left: [], top: [], right: [], bottom: [] };
    const context: Context = { gradient, paper: paper.data, ink, w, h };
    const addSide = (a: Point, b: Point) => {
      const role = roleOf(a, b, w, h);
      if (role) sides[role].push({ a, b, support: rateSide(a, b, role, context) });
    };
    for (const c of candidates) for (let i = 0; i < 4; i++) addSide(c[i], c[(i + 1) % 4]);
    for (let i = 0; i < segments.rows; i++) {
      const [x1, y1, x2, y2] = segments.data32S.subarray(i * 4, i * 4 + 4);
      addSide({ x: x1, y: y1 }, { x: x2, y: y2 });
    }
    const [left, top, right, bottom] = (['left', 'top', 'right', 'bottom'] as const).map((r) => distinctSides(sides[r]));

    const best = bestCombination(left, top, right, bottom, context);
    if (!best || best.score < MIN_SCORE) return null;
    return {
      score: best.score,
      corners: best.corners.map((p) => ({
        x: Math.max(0, Math.min(image.width, (p.x + 0.5) / factor)),
        y: Math.max(0, Math.min(image.height, (p.y + 0.5) / factor)),
      })) as Quad,
    };
  } finally {
    for (const m of mats) m.delete();
  }
}

type Role = 'left' | 'top' | 'right' | 'bottom';

interface Side {
  a: Point;
  b: Point;
  support: number;
}

interface Context {
  gradient: Float32Array;
  paper: Uint8Array;
  ink: Uint8Array;
  w: number;
  h: number;
}

const INWARD: Record<Role, Point> = {
  left: { x: 1, y: 0 },
  top: { x: 0, y: 1 },
  right: { x: -1, y: 0 },
  bottom: { x: 0, y: -1 },
};

/** Users aim at the page, so each side lies on its side of the image center. */
function roleOf(a: Point, b: Point, w: number, h: number): Role | null {
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  if (Math.min(dx, dy) > 0.6 * Math.max(dx, dy)) return null;
  const x = (a.x + b.x) / 2 / w;
  const y = (a.y + b.y) / 2 / h;
  if (dy > dx) return x < 0.45 ? 'left' : x > 0.55 ? 'right' : null;
  return y < 0.45 ? 'top' : y > 0.55 ? 'bottom' : null;
}

function intersect(p: Side, q: Side): Point | null {
  const r = { x: p.b.x - p.a.x, y: p.b.y - p.a.y };
  const s = { x: q.b.x - q.a.x, y: q.b.y - q.a.y };
  const den = r.x * s.y - r.y * s.x;
  if (Math.abs(den) < 1e-6) return null;
  const t = ((q.a.x - p.a.x) * s.y - (q.a.y - p.a.y) * s.x) / den;
  return { x: p.a.x + t * r.x, y: p.a.y + t * r.y };
}

const SIDES_PER_ROLE = 9;

/** Best supported sides without near duplicates. */
function distinctSides(sides: Side[]): Side[] {
  const chosen: Side[] = [];
  const length = (s: Side) => Math.hypot(s.a.x - s.b.x, s.a.y - s.b.y);
  const offset = (p: Point, s: Side) =>
    Math.abs((s.b.x - s.a.x) * (p.y - s.a.y) - (s.b.y - s.a.y) * (p.x - s.a.x)) / length(s);
  const value = (s: Side) => s.support * Math.sqrt(length(s));
  for (const s of [...sides].sort((a, b) => value(b) - value(a))) {
    if (chosen.some((c) => offset(s.a, c) < 4 && offset(s.b, c) < 4)) continue;
    chosen.push(s);
    if (chosen.length === SIDES_PER_ROLE) break;
  }
  return chosen;
}

/** Rates one side by the edge along it, the brightness change across it and print under it. */
function rateSide(a: Point, b: Point, role: Role, { gradient, paper, ink, w, h }: Context): number {
  const reach = Math.max(4, Math.round(Math.max(w, h) * 0.018));
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  let nx = -(b.y - a.y) / length;
  let ny = (b.x - a.x) / length;
  if (nx * INWARD[role].x + ny * INWARD[role].y < 0) [nx, ny] = [-nx, -ny];
  const at = (data: ArrayLike<number>, x: number, y: number) => {
    const px = Math.max(1, Math.min(w - 2, Math.round(x)));
    const py = Math.max(1, Math.min(h - 2, Math.round(y)));
    return data[py * w + px];
  };
  const samples = 24;
  let sum = 0;
  for (let i = 0; i < samples; i++) {
    const s = 0.04 + (0.92 * i) / (samples - 1);
    const x = a.x + s * (b.x - a.x);
    const y = a.y + s * (b.y - a.y);
    // Curved pages deviate from the straight side, so an edge nearby counts as well
    let edge = 0;
    for (let d = -reach; d <= reach; d++) {
      const closeness = 1 - (0.6 * Math.abs(d)) / reach;
      edge = Math.max(edge, closeness * Math.min(1, at(gradient, x + nx * d, y + ny * d) / 16));
    }
    const step = at(paper, x + nx * reach, y + ny * reach) - at(paper, x - nx * reach, y - ny * reach);
    const contrast = Math.max(0, Math.min(1, step / 40));
    // At the image border the page is probably cut off
    const cropped = Math.min(x, y, w - 1 - x, h - 1 - y) < 3 ? 0.4 : 1;
    sum += (0.65 * edge + 0.35 * contrast) * cropped;
    // Page edges never run through print
    if (at(ink, x + nx * 3, y + ny * 3) > 14 || at(ink, x - nx * 3, y - ny * 3) > 14) sum -= 0.8;
  }
  return sum / samples;
}

/** Tries all combinations of four sides. A side's rating depends on its two neighbours only, so it is reused. */
function bestCombination(left: Side[], top: Side[], right: Side[], bottom: Side[], c: Context): PageDetection | null {
  const { w, h } = c;
  const grid = (p: Side[], q: Side[]) =>
    p.map((a) =>
      q.map((b) => {
        const x = intersect(a, b);
        return x && x.x > -w * 0.03 && x.y > -h * 0.03 && x.x < w * 1.03 && x.y < h * 1.03 ? x : null;
      }),
    );
  const tls = grid(left, top);
  const trs = grid(right, top);
  const brs = grid(right, bottom);
  const bls = grid(left, bottom);
  const cached = () => {
    const values = new Map<number, number>();
    return (key: number, a: Point, b: Point, role: Role) => {
      let v = values.get(key);
      if (v === undefined) values.set(key, (v = rateSide(a, b, role, c)));
      return v;
    };
  };
  const rateTop = cached();
  const rateRight = cached();
  const rateBottom = cached();
  const rateLeft = cached();
  const key = (i: number, j: number, k: number) => (i * 100 + j) * 100 + k;

  let best: PageDetection | null = null;
  for (let l = 0; l < left.length; l++) {
    for (let t = 0; t < top.length; t++) {
      const tl = tls[l][t];
      if (!tl) continue;
      for (let r = 0; r < right.length; r++) {
        const tr = trs[r][t];
        if (!tr) continue;
        for (let b = 0; b < bottom.length; b++) {
          const br = brs[r][b];
          const bl = bls[l][b];
          if (!br || !bl) continue;
          const corners: Quad = [tl, tr, br, bl];
          const area = polygonArea(corners) / (w * h);
          if (area < MIN_AREA || !isConvexQuad(corners)) continue;
          const support = [
            rateTop(key(l, t, r), tl, tr, 'top'),
            rateRight(key(t, r, b), tr, br, 'right'),
            rateBottom(key(l, b, r), br, bl, 'bottom'),
            rateLeft(key(t, l, b), bl, tl, 'left'),
          ];
          const mean = support.reduce((s, v) => s + v, 0) / 4;
          const score = (0.7 * mean + 0.3 * Math.min(...support)) * (0.75 + 0.25 * Math.min(1, area / 0.6));
          if (!best || score > best.score) best = { corners, score };
        }
      }
    }
  }
  return best;
}
