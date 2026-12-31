/** A4 in PDF points. */
const A4_SHORT = 595.28;
const A4_LONG = 841.89;

/** PDF with one page that is filled by the JPEG image and fits on A4. */
export function jpegToPdf(jpeg: Uint8Array<ArrayBuffer>, width: number, height: number): Blob {
  const scale = Math.min(A4_LONG / Math.max(width, height), A4_SHORT / Math.min(width, height));
  const w = (width * scale).toFixed(2);
  const h = (height * scale).toFixed(2);
  const content = `q ${w} 0 0 ${h} 0 0 cm /Image Do Q`;

  const encoder = new TextEncoder();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const offsets: number[] = [];
  let length = 0;
  function add(part: string | Uint8Array<ArrayBuffer>) {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part;
    parts.push(bytes);
    length += bytes.length;
  }
  function addObject(...body: (string | Uint8Array<ArrayBuffer>)[]) {
    offsets.push(length);
    add(`${offsets.length} 0 obj\n`);
    body.forEach(add);
    add('\nendobj\n');
  }

  add('%PDF-1.4\n');
  // Marks the file as binary
  add(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  addObject('<< /Type /Catalog /Pages 2 0 R >>');
  addObject('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  addObject(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Image 4 0 R >> >> /Contents 5 0 R >>`,
  );
  addObject(
    `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
    jpeg,
    '\nendstream',
  );
  addObject(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);

  const xref = length;
  const entries = offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  add(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${entries}`);
  add(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
