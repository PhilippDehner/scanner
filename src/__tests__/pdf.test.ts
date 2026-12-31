import { describe, expect, it } from 'vitest';
import { createPdf } from '../documents/pdf';

const bytes = new Uint8Array([0xff, 0xd8, 0x00, 0x80, 0xff, 0xd9]);
const image = new Blob([bytes]);

async function pdfText(...sizes: [number, number][]) {
  // latin1 keeps one character per byte, so string positions are file offsets
  const pdf = createPdf(sizes.map(([width, height]) => ({ image, width, height })));
  return Buffer.from(await pdf.arrayBuffer()).toString('latin1');
}

describe('createPdf', () => {
  it('has a cross-reference table that points to the objects', async () => {
    const text = await pdfText([2000, 3000], [3000, 2000]);
    const xref = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(xref, xref + 4)).toBe('xref');
    const offsets = [...text.slice(xref).matchAll(/(\d{10}) 00000 n/g)].map((m) => Number(m[1]));
    expect(offsets).toHaveLength(8);
    offsets.forEach((o, i) => expect(text.slice(o).startsWith(`${i + 1} 0 obj`)).toBe(true));
  });

  it('lists all pages in order', async () => {
    const text = await pdfText([2000, 3000], [3000, 2000], [1000, 1000]);
    expect(text).toContain('/Kids [3 0 R 6 0 R 9 0 R] /Count 3');
    expect([...text.matchAll(/\/Width (\d+)/g)].map((m) => m[1])).toEqual(['2000', '3000', '1000']);
  });

  it('contains the image unchanged', async () => {
    expect(await pdfText([2000, 3000])).toContain(`stream\n${Buffer.from(bytes).toString('latin1')}\nendstream`);
  });

  it('fits the pages on A4 and keeps the aspect ratio', async () => {
    const sizes: [number, number][] = [[2000, 3000], [3000, 2000], [1000, 1000]];
    const boxes = [...(await pdfText(...sizes)).matchAll(/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)];
    expect(boxes).toHaveLength(sizes.length);
    boxes.forEach((box, i) => {
      const [w, h] = [Number(box[1]), Number(box[2])];
      expect(w / h).toBeCloseTo(sizes[i][0] / sizes[i][1], 2);
      expect(Math.max(w, h)).toBeLessThanOrEqual(841.89);
      expect(Math.min(w, h)).toBeLessThanOrEqual(595.28);
    });
  });
});
