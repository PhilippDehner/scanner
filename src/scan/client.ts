import type { RgbaImage } from '../dewarp/dewarp';
import type { Quad } from '../dewarp/geometry';
import type { ColorMode } from './enhance';
import type { ProcessedPage, Task, WorkerRequest, WorkerResponse } from './worker';

interface Pending {
  resolve: (value: never) => void;
  reject: (error: Error) => void;
}

let worker: Worker | null = null;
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

export const processPage = (image: RgbaImage, corners: Quad, mode: ColorMode) =>
  run<ProcessedPage>({ type: 'process', image, corners, mode });

export const changeColorMode = (mode: ColorMode) => run<ProcessedPage>({ type: 'enhance', mode });
