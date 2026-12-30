import { describe, expect, it } from 'vitest';
import { applyHomography, homography, type Quad } from '../dewarp/geometry';
import { findTextLines, findThinLines, transpose } from '../dewarp/traces';

const options = { step: 4, span: 5, maxThickness: 5, minLength: 100, maxGap: 30, maxSlope: 0.6, threshold: 25 };

function draw(width: number, height: number, ink: (x: number, y: number) => boolean) {
  const data = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (ink(x, y)) data[y * width + x] = 200;
  return { data, width, height };
}

describe('findThinLines', () => {
  it('follows a bent line across an interruption', () => {
    const curve = (x: number) => 50 + 20 * Math.sin(x / 130);
    const img = draw(400, 100, (x, y) => Math.abs(y - curve(x)) < 1.2 && (x < 200 || x > 220));
    const lines = findThinLines(img, options);
    expect(lines).toHaveLength(1);
    expect(lines[0][lines[0].length - 1].x - lines[0][0].x).toBeGreaterThan(380);
    for (const p of lines[0]) expect(Math.abs(p.y - curve(p.x))).toBeLessThan(1);
  });

  it('ignores thick bars and finds vertical lines in the transposed image', () => {
    const img = draw(300, 300, (x, y) => (y > 100 && y < 112) || x === 150);
    expect(findThinLines(img, options)).toHaveLength(0);
    expect(findThinLines(transpose(img), options)).toHaveLength(1);
  });
});

describe('findTextLines', () => {
  it('separates two text lines and returns their baselines', () => {
    const letters = [100, 140].flatMap((top) =>
      Array.from({ length: 12 }, (_, i) => ({ left: 50 + i * 16, top, width: 11, height: 15, area: 90 })),
    );
    const lines = findTextLines(letters, 1000);
    expect(lines).toHaveLength(2);
    expect(lines.map((l) => l[0].y).sort((a, b) => a - b)).toEqual([115, 155]);
  });
});

describe('homography', () => {
  it('maps the corners', () => {
    const a: Quad = [{ x: 3, y: 5 }, { x: 90, y: 10 }, { x: 100, y: 120 }, { x: -4, y: 99 }];
    const b: Quad = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 20 }, { x: 0, y: 20 }];
    const H = homography(a, b);
    a.forEach((p, i) => {
      const q = applyHomography(H, p);
      expect(q.x).toBeCloseTo(b[i].x, 6);
      expect(q.y).toBeCloseTo(b[i].y, 6);
    });
  });
});
