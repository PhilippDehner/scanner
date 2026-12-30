/**
 * Runs the correction on local photos and measures the staff lines before and after.
 *
 * Usage: npm run evaluate -- [folder] [name filter]
 * The folder (default: photos) needs a pages.json: [{ name, file, corners: [[x, y] x 4] }]
 * with the corners in reading order: top left, top right, bottom right, bottom left.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { correctPerspective, detectTraces, dewarpPage, type RgbaImage } from '../src/dewarp/dewarp';
import type { Quad } from '../src/dewarp/geometry';
import { loadOpenCv } from '../src/dewarp/loadOpenCv';
import { measureStraightness } from '../src/dewarp/straightness';

interface PageEntry {
  name: string;
  file: string;
  corners: [number, number][];
}

const folder = process.argv[2] ?? 'photos';
const filter = process.argv[3] ?? '';
const outDir = join(folder, 'out');
mkdirSync(outDir, { recursive: true });

const cv = await loadOpenCv();

const save = (img: RgbaImage, name: string) =>
  sharp(Buffer.from(img.data.buffer), { raw: { width: img.width, height: img.height, channels: 4 } })
    .removeAlpha()
    .jpeg({ quality: 90 })
    .toFile(join(outDir, name));

function straightness(img: RgbaImage) {
  const { width: w, height: h } = img;
  const mat = cv.matFromArray(h, w, cv.CV_8UC4, img.data as unknown as number[]);
  const full: Quad = [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y: h },
    { x: 0, y: h },
  ];
  const result = measureStraightness(detectTraces(cv, mat, full), w);
  mat.delete();
  return result;
}

const pages: PageEntry[] = JSON.parse(readFileSync(join(folder, 'pages.json'), 'utf8'));
const table: Record<string, unknown>[] = [];
for (const page of pages.filter((p) => p.name.includes(filter))) {
  const { data, info } = await sharp(join(folder, page.file)).rotate().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const photo: RgbaImage = { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
  const quad = page.corners.map(([x, y]) => ({ x, y })) as Quad;

  const mat = cv.matFromArray(photo.height, photo.width, cv.CV_8UC4, photo.data as unknown as number[]);
  const before = correctPerspective(cv, mat, quad);
  mat.delete();
  const start = performance.now();
  const after = dewarpPage(cv, photo, quad);
  const ms = Math.round(performance.now() - start);

  const colors = { staff: 'red', text: 'blue', vertical: 'lime' };
  const lines = after.traces
    .map((t) => `<polyline fill="none" stroke="${colors[t.kind]}" stroke-width="2" points="${t.points.map((p) => `${p.x},${p.y}`).join(' ')}"/>`)
    .join('');
  const overlay = `<svg xmlns="http://www.w3.org/2000/svg" width="${photo.width}" height="${photo.height}">${lines}</svg>`;
  await sharp(join(folder, page.file)).rotate().composite([{ input: Buffer.from(overlay) }]).jpeg().toFile(join(outDir, `${page.name}-lines.jpg`));
  await save(before, `${page.name}-before.jpg`);
  await save(after.image, `${page.name}-after.jpg`);

  const b = straightness(before);
  const a = straightness(after.image);
  const n = (v: number | undefined) => (v === undefined ? '-' : +v.toFixed(2));
  table.push({
    page: page.name,
    curved: after.curved,
    error: n(after.fit?.medianError),
    inliers: n(after.fit?.inlierRatio),
    coverage: n(after.fit?.coverage),
    support: n(after.fit?.support),
    lines: `${b.lines}>${a.lines}`,
    bend: `${n(b.bendMedian)}>${n(a.bendMedian)}`,
    bend90: `${n(b.bend90)}>${n(a.bend90)}`,
    tilt: `${n(b.tilt)}>${n(a.tilt)}`,
    size: `${after.image.width}x${after.image.height}`,
    ms,
  });
}
console.table(table);
