import { describe, expect, it } from 'vitest';
import type { Point, Quad } from '../dewarp/geometry';
import { edgeCenter, moveEdge } from '../scan/edges';

const page: Quad = [{ x: 20, y: 10 }, { x: 80, y: 20 }, { x: 90, y: 90 }, { x: 10, y: 80 }];
const cross = (a: Point, b: Point, c: Point, d: Point) => (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x);

describe('moveEdge', () => {
  it('keeps the direction of all lines and runs through the given point', () => {
    for (let edge = 0; edge < 4; edge++) {
      const center = edgeCenter(page, edge);
      const to = { x: center.x * 0.9 + 5, y: center.y * 0.9 + 5 };
      const moved = moveEdge(page, edge, to, 100, 100);
      expect(moved).not.toEqual(page);
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        expect(cross(page[i], page[j], moved[i], moved[j])).toBeCloseTo(0);
      }
      const j = (edge + 1) % 4;
      expect(cross(moved[edge], moved[j], moved[edge], to)).toBeCloseTo(0);
      // The opposite edge does not move
      expect(moved[(edge + 2) % 4]).toEqual(page[(edge + 2) % 4]);
      expect(moved[(edge + 3) % 4]).toEqual(page[(edge + 3) % 4]);
    }
  });

  it('stops at the border of the photo', () => {
    const moved = moveEdge(page, 0, { x: 50, y: -500 }, 100, 100);
    expect(Math.min(...moved.map((p) => p.y))).toBeCloseTo(0);
    expect(cross(page[0], page[1], moved[0], moved[1])).toBeCloseTo(0);
  });

  it('does not cross the opposite edge', () => {
    const moved = moveEdge(page, 0, { x: 50, y: 500 }, 100, 100);
    expect(moved[0].y).toBeLessThan(moved[3].y);
    expect(moved[1].y).toBeLessThan(moved[2].y);
  });

  it('stops before neighboring lines meet', () => {
    const roof: Quad = [{ x: 40, y: 50 }, { x: 60, y: 50 }, { x: 90, y: 90 }, { x: 10, y: 90 }];
    const moved = moveEdge(roof, 0, { x: 50, y: 0 }, 100, 100);
    expect(moved[0].x).toBeLessThan(moved[1].x);
  });
});
