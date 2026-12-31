import { describe, expect, it } from 'vitest';
import { jpegToPdf } from '../scan/pdf';

const jpeg = new Uint8Array([0xff, 0xd8, 0x00, 0x80, 0xff, 0xd9]);

async function pdfText(width: number, height: number) {
  // latin1 keeps one character per byte, so string positions are file offsets
  return Buffer.from(await jpegToPdf(jpeg, width, height).arrayBuffer()).toString('latin1');
}

describe('jpegToPdf', () => {
  it('has a cross-reference table that points to the objects', async () => {
    const text = await pdfText(2000, 3000);
    const xref = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(xref, xref + 4)).toBe('xref');
    const offsets = [...text.slice(xref).matchAll(/(\d{10}) 00000 n/g)].map((m) => Number(m[1]));
    expect(offsets).toHaveLength(5);
    offsets.forEach((o, i) => expect(text.slice(o).startsWith(`${i + 1} 0 obj`)).toBe(true));
  });

  it('contains the image unchanged', async () => {
    expect(await pdfText(2000, 3000)).toContain(`stream\n${Buffer.from(jpeg).toString('latin1')}\nendstream`);
  });

  it('fits the page on A4 and keeps the aspect ratio', async () => {
    for (const [width, height] of [[2000, 3000], [3000, 2000], [1000, 1000]]) {
      const box = /MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(await pdfText(width, height))!;
      const [w, h] = [Number(box[1]), Number(box[2])];
      expect(w / h).toBeCloseTo(width / height, 2);
      expect(Math.max(w, h)).toBeLessThanOrEqual(841.89);
      expect(Math.min(w, h)).toBeLessThanOrEqual(595.28);
    }
  });
});
