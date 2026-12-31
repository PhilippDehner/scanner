import { beforeAll, describe, expect, it } from 'vitest';
import type { OpenCv, RgbaImage } from '../dewarp/dewarp';
import type { Quad } from '../dewarp/geometry';
import { loadOpenCv } from '../dewarp/loadOpenCv';
import { detectPage, largestQuad } from '../scan/detectPage';
import { enhance } from '../scan/enhance';
import { rotateClockwise, rotateCorners } from '../scan/photo';
import { renderPage, sheetMusic } from './syntheticPage';

let cv: OpenCv;
beforeAll(async () => {
  cv = await loadOpenCv();
}, 60_000);

function paint(width: number, height: number, color: (x: number, y: number) => [number, number, number]): RgbaImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set([...color(x, y), 255], (y * width + x) * 4);
  return { data, width, height };
}

describe('detectPage', () => {
  it.each([0, 0.6])('finds the corners of a page with bend %s', (bend) => {
    const { photo, corners } = renderPage(sheetMusic, bend, 0);
    const found = detectPage(cv, photo);
    expect(found).not.toBeNull();
    found!.corners.forEach((p, i) => {
      expect(Math.hypot(p.x - corners[i].x, p.y - corners[i].y)).toBeLessThan(photo.height * 0.05);
    });
  });

  it('finds nothing on an empty table', () => {
    expect(detectPage(cv, paint(400, 600, () => [120, 100, 80]))).toBeNull();
    expect(detectPage(cv, paint(400, 600, (x, y) => [90 + ((x * 7 + y * 13) % 20), 90, 80]))).toBeNull();
  });

  it('keeps the corners of a bulging outline', () => {
    const quad = largestQuad([
      { x: 0, y: 10 },
      { x: 50, y: 0 },
      { x: 100, y: 10 },
      { x: 100, y: 200 },
      { x: 0, y: 200 },
    ]);
    expect(quad).toHaveLength(4);
    expect(quad).not.toContainEqual({ x: 50, y: 0 });
  });
});

describe('enhance', () => {
  // Yellowed paper that gets darker to the left, a thin black line, red print and print shining through
  const page = paint(600, 800, (x, y) => {
    const light = 0.4 + (0.6 * x) / 600;
    const ink: [number, number, number] =
      Math.abs(y - 300) < 1.5
        ? [0.15, 0.15, 0.15]
        : Math.abs(y - 500) < 6
          ? [0.85, 0.2, 0.2]
          : Math.abs(y - 650) < 3
            ? [0.9, 0.9, 0.9]
            : [1, 1, 1];
    return [245 * light * ink[0], 225 * light * ink[1], 180 * light * ink[2]];
  });
  const pixel = (img: RgbaImage, x: number, y: number) => [...img.data.subarray((y * img.width + x) * 4, (y * img.width + x) * 4 + 3)];

  it.each(['bw', 'gray', 'color'] as const)('makes the background white and keeps thin lines in mode %s', (mode) => {
    const out = enhance(cv, page, mode);
    for (const x of [20, 300, 580]) {
      expect(pixel(out, x, 150)).toEqual([255, 255, 255]);
      expect(Math.min(...pixel(out, x, 650))).toBeGreaterThan(215);
      expect(Math.max(...pixel(out, x, 300))).toBeLessThan(90);
    }
  });

  it('keeps red print only in color mode', () => {
    const [r, g, b] = pixel(enhance(cv, page, 'color'), 400, 500);
    expect(r - Math.max(g, b)).toBeGreaterThan(80);
    const [r2, g2, b2] = pixel(enhance(cv, page, 'gray'), 400, 500);
    expect([g2, b2]).toEqual([r2, r2]);
  });
});

describe('rotation', () => {
  it('turns pixels and corners together', () => {
    const image = paint(4, 3, (x, y) => [x * 10, y * 10, 0]);
    const turned = rotateClockwise(image);
    expect([turned.width, turned.height]).toEqual([3, 4]);
    // The former bottom left pixel is now at the top left
    expect([...turned.data.subarray(0, 3)]).toEqual([0, 20, 0]);

    const corners: Quad = [{ x: 1, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 3 }, { x: 0, y: 3 }];
    expect(rotateCorners(corners, 3)).toEqual([{ x: 0, y: 0 }, { x: 3, y: 1 }, { x: 3, y: 4 }, { x: 0, y: 4 }]);
    let back = corners;
    for (const h of [3, 4, 3, 4]) back = rotateCorners(back, h);
    expect(back).toEqual(corners);
  });
});
