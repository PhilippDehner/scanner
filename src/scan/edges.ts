import type { Point, Quad } from '../dewarp/geometry';

/** Smallest remaining share of a side when an edge is moved. */
const MIN_SHARE = 0.05;

export const edgeCenter = (corners: Quad, edge: number): Point => {
  const a = corners[edge];
  const b = corners[(edge + 1) % 4];
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
};

/**
 * Moves the edge between corner `edge` and the next one parallel, so that its line runs through `to`.
 * Both corners slide along the neighboring edges, so the other three lines stay where they are.
 * Stops at the border of the photo and before the page collapses.
 */
export function moveEdge(corners: Quad, edge: number, to: Point, width: number, height: number): Quad {
  const [i, j] = [edge, (edge + 1) % 4];
  const [a, b] = [corners[i], corners[j]];
  const before = corners[(edge + 3) % 4];
  const after = corners[(edge + 2) % 4];
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (length === 0) return corners;
  const along = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
  // Points out of the page, as the corners are in clockwise order
  const normal = { x: along.y, y: -along.x };

  // Path of each corner per pixel that the edge moves outwards
  const u = { x: a.x - before.x, y: a.y - before.y };
  const v = { x: b.x - after.x, y: b.y - after.y };
  const depthA = u.x * normal.x + u.y * normal.y;
  const depthB = v.x * normal.x + v.y * normal.y;
  if (depthA < 1 || depthB < 1) return corners;
  const stepA = { x: u.x / depthA, y: u.y / depthA };
  const stepB = { x: v.x / depthB, y: v.y / depthB };

  let min = -(1 - MIN_SHARE) * Math.min(depthA, depthB);
  let max = Infinity;
  /** Keeps value + distance * step above the limit. */
  function keepAbove(value: number, step: number, limit: number) {
    if (step < 0) max = Math.min(max, (limit - value) / step);
    if (step > 0) min = Math.max(min, (limit - value) / step);
  }
  for (const [p, step] of [[a, stepA], [b, stepB]]) {
    keepAbove(p.x, step.x, 0);
    keepAbove(-p.x, -step.x, -width);
    keepAbove(p.y, step.y, 0);
    keepAbove(-p.y, -step.y, -height);
  }
  const growth = (stepB.x - stepA.x) * along.x + (stepB.y - stepA.y) * along.y;
  keepAbove(length, growth, length * MIN_SHARE);

  const wanted = (to.x - a.x) * normal.x + (to.y - a.y) * normal.y;
  const distance = Math.max(Math.min(min, 0), Math.min(Math.max(max, 0), wanted));
  // Rounding must not push a corner out of the photo
  const slide = (p: Point, step: Point): Point => ({
    x: Math.max(0, Math.min(width, p.x + step.x * distance)),
    y: Math.max(0, Math.min(height, p.y + step.y * distance)),
  });
  const next = [...corners] as Quad;
  next[i] = slide(a, stepA);
  next[j] = slide(b, stepB);
  return next;
}
