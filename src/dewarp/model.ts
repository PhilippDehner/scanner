/**
 * Geometric model of a curved page.
 *
 * A book page bends like a cylinder: it is curved from left to right, but every vertical line on the
 * paper ("ruling") stays straight. Seen by a camera turned so that its y axis is parallel to the
 * rulings, a paper point at height v appears at
 *
 *     x' = f X(s) / Z(s),   y' = v * g(x')   with g = f / Z
 *
 * All printed horizontal lines therefore share one curve g and differ only in their height v. The fit
 * searches for the ruling direction (2 angles) and for g (a cubic spline). Depth and paper width
 * follow from g, which also undoes the horizontal compression near the gutter. A flat page seen in
 * perspective is the special case of a linear g.
 */
import { cross, dot, normalize, solveLinear, type Point, type Quad, type Vec3 } from './geometry';
import type { Trace } from './traces';

const INTERVALS = 12;
const COEFFICIENTS = INTERVALS + 3;
const PARAMETERS = 2 + COEFFICIENTS;

export interface CameraInfo {
  width: number;
  height: number;
  /** Focal length in pixels. */
  focal: number;
}

export interface PageModel {
  camera: CameraInfo;
  /** Axes of the rotated camera in the original camera frame; `down` is the ruling direction. */
  right: Vec3;
  down: Vec3;
  forward: Vec3;
  /** Range of x' that the spline covers. */
  xMin: number;
  xMax: number;
  coefficients: Float64Array;
}

export interface FitResult {
  model: PageModel;
  /** Median distance between horizontal lines and model, in photo pixels. */
  medianError: number;
  /** Share of horizontal line points that lie within the inlier tolerance. */
  inlierRatio: number;
  /** Share of the page width that is covered by inlier points. */
  coverage: number;
  /** Total length of the horizontal inlier lines divided by the page width. */
  support: number;
  /** Area covered by horizontal lines that match the model: x' and paper height v. */
  content: { left: number; right: number; top: number; bottom: number };
}

function toRay(cam: CameraInfo, p: Point): Vec3 {
  return [p.x - cam.width / 2, p.y - cam.height / 2, cam.focal];
}

function project(m: Pick<PageModel, 'camera' | 'right' | 'down' | 'forward'>, ray: Vec3): Point {
  const z = dot(ray, m.forward);
  return { x: (m.camera.focal * dot(ray, m.right)) / z, y: (m.camera.focal * dot(ray, m.down)) / z };
}

export function photoToPlane(m: PageModel, p: Point): Point {
  return project(m, toRay(m.camera, p));
}

export function planeToPhoto(m: PageModel, p: Point): Point {
  const { focal, width, height } = m.camera;
  const { right: r, down: d, forward: w } = m;
  const z = p.x * r[2] + p.y * d[2] + focal * w[2];
  return {
    x: (focal * (p.x * r[0] + p.y * d[0] + focal * w[0])) / z + width / 2,
    y: (focal * (p.x * r[1] + p.y * d[1] + focal * w[1])) / z + height / 2,
  };
}

function basis(down: Vec3, center: Vec3) {
  const k = dot(center, down);
  const forward = normalize([center[0] - k * down[0], center[1] - k * down[1], center[2] - k * down[2]]);
  return { down, forward, right: cross(down, forward) };
}

/** Uniform cubic B-spline; continues linearly outside of [0, 1]. */
function splineAt(c: ArrayLike<number>, offset: number, t: number): number {
  const eps = 1e-3;
  if (t < 0) {
    const a = splineAt(c, offset, 0);
    return a + ((splineAt(c, offset, eps) - a) / eps) * t;
  }
  if (t > 1) {
    const a = splineAt(c, offset, 1);
    return a + ((a - splineAt(c, offset, 1 - eps)) / eps) * (t - 1);
  }
  const s = t * INTERVALS;
  const i = Math.min(INTERVALS - 1, Math.floor(s));
  const u = s - i;
  const w = 1 - u;
  const o = offset + i;
  return (
    (w * w * w * c[o] +
      (3 * u * u * u - 6 * u * u + 4) * c[o + 1] +
      (3 * w * w * w - 6 * w * w + 4) * c[o + 2] +
      u * u * u * c[o + 3]) /
    6
  );
}

/** Magnification g of the paper at x'. */
export function magnification(m: PageModel, x: number): number {
  return splineAt(m.coefficients, 0, (x - m.xMin) / (m.xMax - m.xMin));
}

interface PreparedTrace {
  horizontal: boolean;
  rays: Vec3[];
  weight: number;
  length: number;
}

const INLIER_TOLERANCE = 3;

/** Fits the page model to traces given in photo coordinates. Returns null without usable lines. */
export function fitPage(traces: Trace[], quad: Quad, camera: CameraInfo): FitResult | null {
  const [tl, tr, br, bl] = quad.map((p) => toRay(camera, p));
  const center = normalize([0, 1, 2].map((i) => tl[i] + tr[i] + br[i] + bl[i]) as Vec3);

  // Both side edges are rulings, so their direction is where the two viewing planes intersect
  let down0 = normalize(cross(cross(tl, bl), cross(tr, br)));
  const downward: Vec3 = [bl[0] + br[0] - tl[0] - tr[0], bl[1] + br[1] - tl[1] - tr[1], 0];
  if (dot(down0, downward) < 0) down0 = [-down0[0], -down0[1], -down0[2]];
  const base = basis(down0, center);

  const corners = [tl, tr, br, bl].map((r) => project({ camera, ...base }, r));
  const xs = corners.map((c) => c.x);
  const xMin = Math.min(...xs);
  const xMax = Math.max(...xs);
  const pageWidth = xMax - xMin;

  const prepared: PreparedTrace[] = traces.map((t) => {
    const step = Math.max(1, Math.ceil(t.points.length / 60));
    const kept = t.points.filter((_, i) => i % step === 0);
    const a = t.points[0];
    const b = t.points[t.points.length - 1];
    const length = Math.hypot(a.x - b.x, a.y - b.y);
    const share = t.kind === 'text' ? 0.5 : 1;
    return {
      horizontal: t.kind !== 'vertical',
      rays: kept.map((p) => toRay(camera, p)),
      weight: (share * length) / kept.length / pageWidth,
      length,
    };
  });
  const horizontal = prepared.filter((t) => t.horizontal);
  if (horizontal.length < 3) return null;
  const pointCount = prepared.reduce((s, t) => s + t.rays.length, 0);

  const unpack = (p: Float64Array): PageModel => {
    const { right: r, forward: w, down: d } = base;
    const down = normalize([0, 1, 2].map((i) => d[i] + p[0] * r[i] + p[1] * w[i]) as Vec3);
    return { camera, ...basis(down, center), xMin, xMax, coefficients: p.slice(2) };
  };

  /** Raw line residuals in pixels, one per point. */
  const lineResiduals = (p: Float64Array, robust: Float64Array, out: Float64Array) => {
    const m = unpack(p);
    let k = 0;
    for (const t of prepared) {
      const start = k;
      let a = 0;
      let b = 0;
      const ys = new Float64Array(t.rays.length);
      const gs = new Float64Array(t.rays.length);
      for (let i = 0; i < t.rays.length; i++) {
        const q = project(m, t.rays[i]);
        // A horizontal line is y' = v g(x'), a vertical one x' = const; v or const is eliminated here
        ys[i] = t.horizontal ? q.y : q.x;
        gs[i] = t.horizontal ? magnification(m, q.x) : 1;
        a += robust[start + i] * ys[i] * gs[i];
        b += robust[start + i] * gs[i] * gs[i];
      }
      const v = a / (b || 1);
      for (let i = 0; i < t.rays.length; i++) out[k++] = ys[i] - v * gs[i];
    }
  };

  const PRIORS = COEFFICIENTS - 2 + 1 + 4;
  const priorResiduals = (p: Float64Array, out: Float64Array, o: number) => {
    // Smooth bend; without lines the page continues straight
    for (let i = 0; i < COEFFICIENTS - 2; i++) out[o++] = 3 * (p[2 + i] - 2 * p[3 + i] + p[4 + i]);
    // Fixes the free overall scale: g = 1 in the middle of the page
    out[o++] = 1000 * (splineAt(p, 2, 0.5) - 1);
    // Weak hints from the page corners
    const m = unpack(p);
    const c = [tl, tr, br, bl].map((r) => project(m, r));
    const v = c.map((q) => q.y / magnification(m, q.x));
    const w = 0.15 / pageWidth;
    out[o++] = w * 10 * (c[0].x - c[3].x);
    out[o++] = w * 10 * (c[1].x - c[2].x);
    out[o++] = w * (v[0] - v[1]);
    out[o++] = w * (v[3] - v[2]);
  };

  const pointWeights = new Float64Array(pointCount);
  {
    let k = 0;
    for (const t of prepared) for (let i = 0; i < t.rays.length; i++) pointWeights[k++] = Math.sqrt(t.weight);
  }

  const total = pointCount + PRIORS;
  let params = new Float64Array(PARAMETERS).fill(1);
  params[0] = params[1] = 0;
  const robust = new Float64Array(pointCount).fill(1);
  const raw = new Float64Array(pointCount);

  const weighted = (p: Float64Array): Float64Array => {
    const out = new Float64Array(total);
    lineResiduals(p, robust, out);
    for (let i = 0; i < pointCount; i++) out[i] *= pointWeights[i] * Math.sqrt(robust[i]);
    priorResiduals(p, out, pointCount);
    return out;
  };
  const cost = (r: Float64Array) => r.reduce((s, v) => s + v * v, 0);

  // Levenberg-Marquardt inside of iteratively reweighted least squares with a shrinking scale
  for (const scale of [40, 20, 10, 5, 3, 2, 1.5, 1.5]) {
    lineResiduals(params, robust, raw);
    for (let i = 0; i < pointCount; i++) robust[i] = 1 / (1 + (raw[i] / scale) ** 2) ** 2;
    let current = weighted(params);
    let lambda = 1e-4;
    for (let iteration = 0; iteration < 6; iteration++) {
      const J: Float64Array[] = [];
      for (let j = 0; j < PARAMETERS; j++) {
        const h = 1e-5;
        const q = params.slice();
        q[j] += h;
        const r = weighted(q);
        for (let i = 0; i < total; i++) r[i] = (r[i] - current[i]) / h;
        J.push(r);
      }
      const N = new Float64Array(PARAMETERS * PARAMETERS);
      const rhs = new Float64Array(PARAMETERS);
      for (let a = 0; a < PARAMETERS; a++) {
        for (let b = a; b < PARAMETERS; b++) {
          let s = 0;
          for (let i = 0; i < total; i++) s += J[a][i] * J[b][i];
          N[a * PARAMETERS + b] = N[b * PARAMETERS + a] = s;
        }
        let s = 0;
        for (let i = 0; i < total; i++) s -= J[a][i] * current[i];
        rhs[a] = s;
      }
      let improved = false;
      const before = cost(current);
      for (let attempt = 0; attempt < 6 && !improved; attempt++) {
        const A = N.slice();
        for (let a = 0; a < PARAMETERS; a++) A[a * PARAMETERS + a] *= 1 + lambda;
        const delta = solveLinear(A, rhs.slice());
        const q = params.map((v, i) => v + delta[i]);
        const r = weighted(q);
        if (cost(r) < before) {
          params = q;
          current = r;
          lambda /= 5;
          improved = true;
        } else {
          lambda *= 10;
        }
      }
      if (!improved || before - cost(current) < before * 1e-5) break;
    }
  }

  lineResiduals(params, robust, raw);
  const model = unpack(params);
  const errors: number[] = [];
  const bins = new Uint8Array(20);
  let support = 0;
  const content = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
  let k = 0;
  for (const t of prepared) {
    let inliers = 0;
    for (const ray of t.rays) {
      const e = Math.abs(raw[k++]);
      if (!t.horizontal) continue;
      errors.push(e);
      if (e > INLIER_TOLERANCE) continue;
      inliers++;
      const bin = Math.floor(((project(model, ray).x - xMin) / pageWidth) * bins.length);
      if (bin >= 0 && bin < bins.length) bins[bin] = 1;
    }
    if (t.horizontal && inliers > 0.9 * t.rays.length) {
      for (const ray of t.rays) {
        const p = project(model, ray);
        const v = p.y / magnification(model, p.x);
        content.left = Math.min(content.left, p.x);
        content.right = Math.max(content.right, p.x);
        content.top = Math.min(content.top, v);
        content.bottom = Math.max(content.bottom, v);
      }
    }
    if (t.horizontal) support += (t.length * inliers) / t.rays.length / pageWidth;
  }
  errors.sort((a, b) => a - b);
  return {
    model,
    medianError: errors[errors.length >> 1],
    inlierRatio: errors.filter((e) => e <= INLIER_TOLERANCE).length / errors.length,
    coverage: bins.reduce((s, b) => s + b, 0) / bins.length,
    support,
    content,
  };
}

export interface FlatLayout {
  width: number;
  height: number;
  /** x' for each output column. */
  columnX: Float64Array;
  /** Paper height v of the first output row. */
  top: number;
  /** Output pixels per model unit. */
  scale: number;
}

/** Unrolls the page: output columns are equally spaced along the paper, not along the photo. */
export function layoutPage({ model: m, content }: FitResult, quad: Quad, maxSize: number): FlatLayout {
  const c = quad.map((p) => photoToPlane(m, p));
  const v = c.map((p) => p.y / magnification(m, p.x));

  // An outline around a curved page leaves background at one end of the upper and lower edge. The
  // tighter corner cuts it off, but never through print.
  const height0 = Math.min(v[2], v[3]) - Math.max(v[0], v[1]);
  const top = Math.max(Math.min(v[0], v[1]), Math.min(Math.max(v[0], v[1]), content.top - 0.03 * height0));
  const bottom = Math.min(Math.max(v[2], v[3]), Math.max(Math.min(v[2], v[3]), content.bottom + 0.03 * height0));

  // Print that reaches slightly beyond the side edges is kept as well
  const left0 = (c[0].x + c[3].x) / 2;
  const right0 = (c[1].x + c[2].x) / 2;
  const width0 = right0 - left0;
  const left = Math.min(left0, Math.max(content.left - 0.01 * width0, left0 - 0.03 * width0));
  const right = Math.max(right0, Math.min(content.right + 0.01 * width0, right0 + 0.03 * width0));

  const samples = 1000;
  const x = new Float64Array(samples + 1);
  const arc = new Float64Array(samples + 1);
  let previousX = 0;
  let previousZ = 0;
  let maxG = 0;
  for (let i = 0; i <= samples; i++) {
    x[i] = left + ((right - left) * i) / samples;
    const g = magnification(m, x[i]);
    maxG = Math.max(maxG, g);
    const X = x[i] / g;
    const Z = m.camera.focal / g;
    if (i > 0) arc[i] = arc[i - 1] + Math.hypot(X - previousX, Z - previousZ);
    previousX = X;
    previousZ = Z;
  }

  const scale = Math.min(maxG, maxSize / Math.max(arc[samples], bottom - top));
  const width = Math.round(arc[samples] * scale);
  const height = Math.round((bottom - top) * scale);
  const columnX = new Float64Array(width);
  let j = 1;
  for (let u = 0; u < width; u++) {
    const s = (u + 0.5) / scale;
    while (j < samples && arc[j] < s) j++;
    const t = (s - arc[j - 1]) / (arc[j] - arc[j - 1]);
    columnX[u] = x[j - 1] + t * (x[j] - x[j - 1]);
  }
  return { width, height, columnX, top, scale };
}

/** Lookup tables with the photo position of every output pixel. */
export function buildMaps(m: PageModel, l: FlatLayout): { mapX: Float32Array; mapY: Float32Array } {
  const mapX = new Float32Array(l.width * l.height);
  const mapY = new Float32Array(l.width * l.height);
  for (let u = 0; u < l.width; u++) {
    const x = l.columnX[u];
    const g = magnification(m, x);
    for (let r = 0; r < l.height; r++) {
      const p = planeToPhoto(m, { x, y: (l.top + (r + 0.5) / l.scale) * g });
      mapX[r * l.width + u] = p.x;
      mapY[r * l.width + u] = p.y;
    }
  }
  return { mapX, mapY };
}
