import { beforeAll, describe, expect, it } from 'vitest';
import { correctPerspective, detectTraces, dewarpPage, type OpenCv, type RgbaImage } from '../dewarp/dewarp';
import type { Quad } from '../dewarp/geometry';
import { loadOpenCv } from '../dewarp/loadOpenCv';
import { measureStraightness } from '../dewarp/straightness';
import { PAPER, renderPage, sheetMusic } from './syntheticPage';

let cv: OpenCv;
beforeAll(async () => {
  cv = await loadOpenCv();
}, 60_000);

function analyse(image: RgbaImage) {
  const { width: w, height: h } = image;
  const mat = cv.matFromArray(h, w, cv.CV_8UC4, image.data as unknown as number[]);
  const full: Quad = [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y: h },
    { x: 0, y: h },
  ];
  const traces = detectTraces(cv, mat, full);
  mat.delete();
  return { traces, straightness: measureStraightness(traces, w) };
}

describe('dewarpPage', () => {
  it('straightens a curved page and restores its proportions', () => {
    const { photo, corners } = renderPage(sheetMusic, 0.9, 0.15);

    const mat = cv.matFromArray(photo.height, photo.width, cv.CV_8UC4, photo.data as unknown as number[]);
    const before = analyse(correctPerspective(cv, mat, corners)).straightness;
    mat.delete();
    expect(before.bendMedian).toBeGreaterThan(5);

    const result = dewarpPage(cv, photo, corners);
    expect(result.curved).toBe(true);
    const { width, height } = result.image;
    const after = analyse(result.image);
    expect(after.straightness.lines).toBeGreaterThanOrEqual(25);
    expect(after.straightness.bend90).toBeLessThan(2);
    expect(after.straightness.tilt).toBeLessThan(0.1);
    expect(Math.abs(height / width / (PAPER.height / PAPER.width) - 1)).toBeLessThan(0.05);

    // Barlines are equally spaced on the paper, also near the gutter. The tolerance covers the blank
    // margin, whose bend can only be extrapolated; without unrolling the first one is off by 0.037.
    const xs = after.traces
      .filter((t) => t.kind === 'vertical')
      .map((t) => t.points.reduce((s, p) => s + p.x, 0) / t.points.length / width)
      .sort((a, b) => a - b);
    for (let i = 0; i <= 5; i++) {
      const expected = 0.08 + i * 0.168;
      const nearest = Math.min(...xs.map((x) => Math.abs(x - expected)));
      expect(nearest).toBeLessThan(0.02);
    }
  }, 60_000);

  it('keeps a flat page straight', () => {
    const { photo, corners } = renderPage(sheetMusic, 0, 0.2);
    const { straightness } = analyse(dewarpPage(cv, photo, corners).image);
    expect(straightness.lines).toBeGreaterThanOrEqual(25);
    expect(straightness.bend90).toBeLessThan(1.5);
    expect(straightness.tilt).toBeLessThan(0.1);
  }, 60_000);

  it('only corrects the perspective without reliable lines', () => {
    const { photo, corners } = renderPage(() => 235, 0.9, 0.15);
    expect(dewarpPage(cv, photo, corners).curved).toBe(false);
  }, 60_000);

  it('rejects lines that do not fit a curved page', () => {
    // Every line is bent in another way, as in a drawing
    const waves = (u: number, v: number) => {
      const i = Math.round((v - 100) / 80);
      return i >= 0 && i <= 15 && Math.abs(v - 100 - i * 80 - 30 * Math.sin(u / (60 + 9 * i) + i * 2)) < 1.8 ? 40 : 235;
    };
    const { photo, corners } = renderPage(waves, 0, 0);
    expect(dewarpPage(cv, photo, corners).curved).toBe(false);
  }, 60_000);
});
