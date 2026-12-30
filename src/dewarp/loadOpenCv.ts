import './openCvGlobal';
import cvModule from '@techstark/opencv-js';
import type { OpenCv } from './dewarp';

type Loading = OpenCv & { onRuntimeInitialized?: () => void };

/** Resolves once the WebAssembly runtime is ready. */
export async function loadOpenCv(): Promise<OpenCv> {
  const loaded = cvModule as unknown as Loading | Promise<OpenCv>;
  if (loaded instanceof Promise) return loaded;
  if (!loaded.Mat) await new Promise<void>((resolve) => (loaded.onRuntimeInitialized = resolve));
  // The module object may be a thenable, so it must not be returned from an async function directly
  return new Proxy(loaded, { get: (t, k) => (k === 'then' ? undefined : Reflect.get(t, k)) });
}
