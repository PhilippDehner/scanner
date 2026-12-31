/** A4 in PDF points. */
const A4_SHORT = 595.28;
const A4_LONG = 841.89;

export interface PdfImage {
  /** RGB image in JPEG format. */
  image: Blob;
  width: number;
  height: number;
}

/** PDF with one page per image. Each page is filled by its image and fits on A4. */
export function createPdf(images: PdfImage[]): Blob {
  const encoder = new TextEncoder();
  const parts: (Uint8Array<ArrayBuffer> | Blob)[] = [];
  const offsets: number[] = [];
  let length = 0;
  function add(part: string | Uint8Array<ArrayBuffer> | Blob) {
    const data = typeof part === 'string' ? encoder.encode(part) : part;
    parts.push(data);
    length += data instanceof Blob ? data.size : data.length;
  }
  function addObject(...body: (string | Blob)[]) {
    offsets.push(length);
    add(`${offsets.length} 0 obj\n`);
    body.forEach(add);
    add('\nendobj\n');
  }

  // Objects 1 and 2 are followed by three objects for each page
  const pageNumber = (i: number) => 3 + i * 3;

  add('%PDF-1.4\n');
  // Marks the file as binary
  add(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  addObject('<< /Type /Catalog /Pages 2 0 R >>');
  addObject(
    `<< /Type /Pages /Kids [${images.map((_, i) => `${pageNumber(i)} 0 R`).join(' ')}] /Count ${images.length} >>`,
  );
  images.forEach(({ image, width, height }, i) => {
    const scale = Math.min(A4_LONG / Math.max(width, height), A4_SHORT / Math.min(width, height));
    const w = (width * scale).toFixed(2);
    const h = (height * scale).toFixed(2);
    const content = `q ${w} 0 0 ${h} 0 0 cm /Image Do Q`;
    const n = pageNumber(i);
    addObject(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Image ${n + 1} 0 R >> >> /Contents ${n + 2} 0 R >>`,
    );
    addObject(
      `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.size} >>\nstream\n`,
      image,
      '\nendstream',
    );
    addObject(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  });

  const xref = length;
  const entries = offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  add(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${entries}`);
  add(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
