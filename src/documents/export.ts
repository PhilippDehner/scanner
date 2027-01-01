import { createPdf } from './pdf';
import type { StoredPage } from './storage';

export const EXPORT_FORMATS = ['pdf', 'jpg'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];
export const FORMAT_NAMES: Record<ExportFormat, string> = { pdf: 'PDF', jpg: 'JPG' };

/** Replaces characters that are not allowed in file names. */
export function safeFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/^\.+/, '').trim() || 'Scan';
}

/** One PDF with all pages or one image per page. */
export function createFiles(
  name: string,
  pages: Pick<StoredPage, 'image' | 'width' | 'height'>[],
  format: ExportFormat,
): File[] {
  const base = safeFileName(name);
  if (format === 'pdf') return [new File([createPdf(pages)], `${base}.pdf`, { type: 'application/pdf' })];
  const digits = String(pages.length).length;
  return pages.map(({ image }, i) => {
    const suffix = pages.length > 1 ? ` ${String(i + 1).padStart(digits, '0')}` : '';
    return new File([image], `${base}${suffix}.jpg`, { type: 'image/jpeg' });
  });
}

/**
 * Firefox on Android opens PDFs in its own viewer instead of saving them, even with the download attribute.
 * In the installed app this only leads to an empty page (about:blank). The neutral type avoids the viewer;
 * application/octet-stream is not enough, because Firefox recognizes the file name then.
 */
export function downloadable(file: File): Blob {
  return file.type === 'application/pdf' ? new Blob([file], { type: 'binary/octet-stream' }) : file;
}

export async function download(files: File[]) {
  for (const [i, file] of files.entries()) {
    // Browsers drop downloads that start at the same moment
    if (i > 0) await new Promise((resolve) => setTimeout(resolve, 300));
    const url = URL.createObjectURL(downloadable(file));
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}

export function canShareFiles(): boolean {
  return navigator.canShare?.({ files: [new File([''], 'test.pdf', { type: 'application/pdf' })] }) ?? false;
}

/** Opens the share menu. Closing it without a choice is not an error. */
export async function share(files: File[]) {
  try {
    await navigator.share({ files });
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'AbortError')) throw error;
  }
}
