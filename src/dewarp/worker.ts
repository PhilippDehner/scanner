import { correctPerspective, dewarpPage, type DewarpResult, type RgbaImage } from './dewarp';
import type { Quad } from './geometry';
import { loadOpenCv } from './loadOpenCv';

export interface WorkerRequest {
  image: RgbaImage;
  corners: Quad;
}

export type WorkerResponse =
  | { ok: true; before: RgbaImage; result: DewarpResult; milliseconds: number }
  | { ok: false; message: string };

const ready = loadOpenCv();

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  let response: WorkerResponse;
  try {
    const cv = await ready;
    const { image, corners } = event.data;
    const start = performance.now();
    const result = dewarpPage(cv, image, corners);
    const milliseconds = Math.round(performance.now() - start);
    const photo = cv.matFromArray(image.height, image.width, cv.CV_8UC4, image.data as unknown as number[]);
    const before = correctPerspective(cv, photo, corners);
    photo.delete();
    response = { ok: true, before, result, milliseconds };
  } catch (error) {
    response = { ok: false, message: String(error) };
  }
  self.postMessage(response);
};
