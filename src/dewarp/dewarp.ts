import type CV from '@techstark/opencv-js';
import { applyHomography, distance, homography, type Quad } from './geometry';
import { buildMaps, fitPage, layoutPage, type FitResult } from './model';
import { findTextLines, findThinLines, transpose, type Component, type Trace } from './traces';

export type OpenCv = typeof CV;

export interface RgbaImage {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export interface DewarpResult {
  image: RgbaImage;
  /** False if no reliable lines were found and only the perspective was corrected. */
  curved: boolean;
  fit: FitResult | null;
  /** Detected lines in photo coordinates. */
  traces: Trace[];
}

/**
 * Focal length relative to the long image side. Matches the main camera of common phones
 * (about 26 mm equivalent); the correction tolerates deviations.
 */
const DEFAULT_FOCAL_RATIO = 0.75;

const MAX_OUTPUT_SIZE = 4000;

function toRgba(mat: CV.Mat): RgbaImage {
  return { data: new Uint8ClampedArray(mat.data), width: mat.cols, height: mat.rows };
}

function quadSize(q: Quad) {
  return {
    width: Math.max(distance(q[0], q[1]), distance(q[3], q[2])),
    height: Math.max(distance(q[0], q[3]), distance(q[1], q[2])),
  };
}

/** Finds staff lines, barlines and text baselines inside of the page corners. */
export function detectTraces(cv: OpenCv, photo: CV.Mat, quad: Quad): Trace[] {
  // Work on a roughly straightened copy, so that lines run almost horizontally
  const size = quadSize(quad);
  const factor = Math.min(1, 1800 / size.width);
  const w = Math.round(size.width * factor);
  const h = Math.round(size.height * factor);
  // The curved page bulges beyond the straight connections between its corners
  const margin = Math.round(h * 0.06);
  const target: Quad = [
    { x: 0, y: margin },
    { x: w, y: margin },
    { x: w, y: margin + h },
    { x: 0, y: margin + h },
  ];
  const H = homography(quad, target);
  const back = homography(target, quad);

  const gray = new cv.Mat();
  const flat = new cv.Mat();
  const background = new cv.Mat();
  const ink = new cv.Mat();
  const binary = new cv.Mat();
  const labels = new cv.Mat();
  const stats = new cv.Mat();
  const centroids = new cv.Mat();
  const transform = cv.matFromArray(3, 3, cv.CV_64F, H);
  try {
    cv.cvtColor(photo, gray, cv.COLOR_RGBA2GRAY);
    cv.warpPerspective(
      gray,
      flat,
      transform,
      new cv.Size(w, h + 2 * margin),
      cv.INTER_LINEAR,
      cv.BORDER_REPLICATE,
      new cv.Scalar(),
    );
    const block = Math.round(w / 40) * 2 + 1;
    cv.blur(flat, background, new cv.Size(block, block));
    cv.subtract(background, flat, ink);

    // Contrast relative to local brightness, so that shadows do not hide lines
    const data = new Uint8Array(ink.data);
    const light = background.data;
    for (let i = 0; i < data.length; i++) data[i] = Math.min(255, (data[i] * 255) / Math.max(40, light[i]));
    const image = { data, width: w, height: h + 2 * margin };

    const maxThickness = Math.max(5, Math.round(w / 220));
    const staff = findThinLines(image, {
      step: 4,
      span: 5,
      maxThickness,
      minLength: w * 0.08,
      maxGap: w * 0.03,
      maxSlope: 0.6,
      threshold: 25,
    });
    const vertical = findThinLines(transpose(image), {
      step: 3,
      span: 3,
      maxThickness,
      minLength: w / 45,
      maxGap: 0,
      maxSlope: 0.25,
      threshold: 50,
    }).map((line) => line.map((p) => ({ x: p.y, y: p.x })));

    ink.data.set(data);
    cv.threshold(ink, binary, 50, 255, cv.THRESH_BINARY);
    const count = cv.connectedComponentsWithStats(binary, labels, stats, centroids);
    const components: Component[] = [];
    for (let i = 1; i < count; i++) {
      const [left, top, width, height, area] = stats.data32S.subarray(i * 5, i * 5 + 5);
      components.push({ left, top, width, height, area });
    }
    const text = findTextLines(components, w);

    const restore = (kind: Trace['kind'], lines: { x: number; y: number }[][]): Trace[] =>
      lines.map((points) => ({ kind, points: points.map((p) => applyHomography(back, p)) }));
    return [...restore('staff', staff), ...restore('text', text), ...restore('vertical', vertical)];
  } finally {
    for (const m of [gray, flat, background, ink, binary, labels, stats, centroids, transform]) m.delete();
  }
}

/** Corrects the perspective only, based on the four corners. */
export function correctPerspective(cv: OpenCv, photo: CV.Mat, quad: Quad): RgbaImage {
  const size = quadSize(quad);
  const factor = Math.min(1, MAX_OUTPUT_SIZE / Math.max(size.width, size.height));
  const w = Math.round(size.width * factor);
  const h = Math.round(size.height * factor);
  const H = homography(quad, [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y: h },
    { x: 0, y: h },
  ]);
  const transform = cv.matFromArray(3, 3, cv.CV_64F, H);
  const out = new cv.Mat();
  try {
    cv.warpPerspective(
      photo,
      out,
      transform,
      new cv.Size(w, h),
      cv.INTER_CUBIC,
      cv.BORDER_REPLICATE,
      new cv.Scalar(),
    );
    return toRgba(out);
  } finally {
    transform.delete();
    out.delete();
  }
}

/** A wrong correction is worse than none, so the lines must agree well with the model. */
export function isReliable(fit: FitResult): boolean {
  return fit.medianError < 1.5 && fit.inlierRatio > 0.7 && fit.coverage >= 0.5 && fit.support >= 3;
}

export function dewarpPage(cv: OpenCv, image: RgbaImage, quad: Quad): DewarpResult {
  const photo = cv.matFromArray(image.height, image.width, cv.CV_8UC4, image.data as unknown as number[]);
  try {
    const traces = detectTraces(cv, photo, quad);
    const focal = DEFAULT_FOCAL_RATIO * Math.max(image.width, image.height);
    const fit = fitPage(traces, quad, { width: image.width, height: image.height, focal });
    if (!fit || !isReliable(fit)) {
      return { image: correctPerspective(cv, photo, quad), curved: false, fit, traces };
    }

    const layout = layoutPage(fit.model, quad, MAX_OUTPUT_SIZE);
    const { mapX, mapY } = buildMaps(fit.model, layout);
    const mx = new cv.Mat(layout.height, layout.width, cv.CV_32FC1);
    const my = new cv.Mat(layout.height, layout.width, cv.CV_32FC1);
    const out = new cv.Mat();
    try {
      mx.data32F.set(mapX);
      my.data32F.set(mapY);
      cv.remap(photo, out, mx, my, cv.INTER_CUBIC, cv.BORDER_REPLICATE, new cv.Scalar());
      return { image: toRgba(out), curved: true, fit, traces };
    } finally {
      mx.delete();
      my.delete();
      out.delete();
    }
  } finally {
    photo.delete();
  }
}
