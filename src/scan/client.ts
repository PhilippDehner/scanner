import type { RgbaImage } from '../dewarp/dewarp';
import type { Quad } from '../dewarp/geometry';
import type { ColorMode } from './enhance';
import type { ProcessedPage, Task, WorkerRequest, WorkerResponse } from './worker';

interface Pending {
  resolve: (value: never) => void;
  reject: (error: Error) => void;
}

let worker: Worker | null = null;
/** Page that the worker has straightened last. */
let straightened: { photo: RgbaImage; corners: Quad } | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();

function start(): Worker {
  const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  w.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
    const request = pending.get(data.id);
    pending.delete(data.id);
    if (data.ok) request?.resolve(data.value as never);
    else request?.reject(new Error(data.message));
  };
  w.onerror = () => {
    // The next call starts a new worker
    worker = null;
    straightened = null;
    w.terminate();
    for (const p of pending.values()) p.reject(new Error('Image processing failed to load'));
    pending.clear();
  };
  return w;
}

function run<T>(task: Task, transfer: Transferable[] = []): Promise<T> {
  worker ??= start();
  const request: WorkerRequest = { ...task, id: nextId++ };
  return new Promise<T>((resolve, reject) => {
    pending.set(request.id, { resolve, reject });
    worker!.postMessage(request, transfer);
  });
}

export const detectPage = (image: RgbaImage) => run<Quad | null>({ type: 'detect', image }, [image.data.buffer]);

/** Straightens the page and applies the color mode. Only the latter is repeated if photo and corners are the same. */
export async function renderPage(photo: RgbaImage, corners: Quad, mode: ColorMode): Promise<ProcessedPage> {
  const known = straightened?.photo === photo && straightened.corners === corners;
  straightened = { photo, corners };
  try {
    return await run<ProcessedPage>(known ? { type: 'enhance', mode } : { type: 'process', image: photo, corners, mode });
  } catch (error) {
    straightened = null;
    throw error;
  }
}
