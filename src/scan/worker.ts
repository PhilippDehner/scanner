import { dewarpPage, type RgbaImage } from '../dewarp/dewarp';
import type { Quad } from '../dewarp/geometry';
import { loadOpenCv } from '../dewarp/loadOpenCv';
import type { Trace } from '../dewarp/traces';
import { detectPage } from './detectPage';
import { enhance, type ColorMode } from './enhance';

export type Task =
  | { type: 'detect'; image: RgbaImage }
  /** Straightens the page and keeps it for later color mode changes. */
  | { type: 'process'; image: RgbaImage; corners: Quad; mode: ColorMode }
  | { type: 'enhance'; mode: ColorMode };

export interface ProcessedPage {
  image: RgbaImage;
  /** False if only the perspective was corrected. */
  curved: boolean;
  /** Detected lines in photo coordinates. */
  traces: Trace[];
}

export type WorkerRequest = Task & { id: number };

export type WorkerResponse =
  | { id: number; ok: true; value: Quad | null | ProcessedPage }
  | { id: number; ok: false; message: string };

const ready = loadOpenCv();
let page: ProcessedPage | null = null;

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const { id, ...task } = event.data;
  try {
    const cv = await ready;
    if (task.type === 'detect') {
      reply({ id, ok: true, value: detectPage(cv, task.image)?.corners ?? null });
      return;
    }
    if (task.type === 'process') {
      // Never enhance the previous page if this one fails
      page = null;
      const { image, curved, traces } = dewarpPage(cv, task.image, task.corners);
      page = { image, curved, traces };
    }
    if (!page) throw new Error('No page to enhance');
    const image = enhance(cv, page.image, task.mode);
    reply({ id, ok: true, value: { ...page, image } }, [image.data.buffer as ArrayBuffer]);
  } catch (error) {
    reply({ id, ok: false, message: String(error) });
  }
};

function reply(response: WorkerResponse, transfer: Transferable[] = []) {
  self.postMessage(response, { transfer });
}
