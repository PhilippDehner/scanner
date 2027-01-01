import { describe, expect, it } from 'vitest';
import { createFiles, downloadable, safeFileName } from '../documents/export';

const pages = (n: number) => Array.from({ length: n }, () => ({ image: new Blob(['x']), width: 10, height: 20 }));
const names = (name: string, n: number, format: 'pdf' | 'jpg') => createFiles(name, pages(n), format).map((f) => f.name);

describe('export', () => {
  it('creates one PDF for all pages', () => {
    expect(names('Sonate', 3, 'pdf')).toEqual(['Sonate.pdf']);
  });

  it('numbers the images so that they sort correctly', () => {
    expect(names('Sonate', 1, 'jpg')).toEqual(['Sonate.jpg']);
    expect(names('Sonate', 2, 'jpg')).toEqual(['Sonate 1.jpg', 'Sonate 2.jpg']);
    expect(names('Sonate', 10, 'jpg')[0]).toBe('Sonate 01.jpg');
  });

  it('replaces characters that are not allowed in file names', () => {
    expect(safeFileName('Bach: Suite 1/2?')).toBe('Bach- Suite 1-2-');
    expect(safeFileName('...')).toBe('Scan');
  });

  it('downloads PDFs with a type that no browser opens in its viewer', async () => {
    const [pdf] = createFiles('Sonate', pages(1), 'pdf');
    expect(downloadable(pdf).type).toBe('binary/octet-stream');
    expect(await downloadable(pdf).arrayBuffer()).toEqual(await pdf.arrayBuffer());
    const [jpg] = createFiles('Sonate', pages(1), 'jpg');
    expect(downloadable(jpg)).toBe(jpg);
  });
});
