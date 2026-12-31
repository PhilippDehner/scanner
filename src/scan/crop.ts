import type { RgbaImage } from '../dewarp/dewarp';
import type { Point } from '../dewarp/geometry';

/** Rectangle on the straightened page. All values are fractions of its width or height. */
export interface Crop {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export const FULL_PAGE: Crop = { left: 0, top: 0, right: 1, bottom: 1 };

/** Smallest width and height that can be selected. */
const MIN_SIZE = 0.05;

/** Position of a handle on the rectangle: -1 left or top, 0 center, 1 right or bottom. */
export interface CropHandle {
  x: -1 | 0 | 1;
  y: -1 | 0 | 1;
}

export function handlePosition({ left, top, right, bottom }: Crop, { x, y }: CropHandle): Point {
  const at = (start: number, end: number, side: number) => (side < 0 ? start : side > 0 ? end : (start + end) / 2);
  return { x: at(left, right, x), y: at(top, bottom, y) };
}

/** Moves the sides that belong to the handle. The result stays a rectangle inside the page. */
export function moveHandle(crop: Crop, handle: CropHandle, to: Point): Crop {
  const next = { ...crop };
  if (handle.x < 0) next.left = Math.max(0, Math.min(crop.right - MIN_SIZE, to.x));
  if (handle.x > 0) next.right = Math.min(1, Math.max(crop.left + MIN_SIZE, to.x));
  if (handle.y < 0) next.top = Math.max(0, Math.min(crop.bottom - MIN_SIZE, to.y));
  if (handle.y > 0) next.bottom = Math.min(1, Math.max(crop.top + MIN_SIZE, to.y));
  return next;
}

export const isFullPage = (c: Crop) => c.left === 0 && c.top === 0 && c.right === 1 && c.bottom === 1;

export function cropImage(image: RgbaImage, crop: Crop | null): RgbaImage {
  if (!crop) return image;
  const left = Math.min(image.width - 1, Math.round(crop.left * image.width));
  const top = Math.min(image.height - 1, Math.round(crop.top * image.height));
  const width = Math.max(1, Math.round(crop.right * image.width) - left);
  const height = Math.max(1, Math.round(crop.bottom * image.height) - top);
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    const start = ((top + y) * image.width + left) * 4;
    data.set(image.data.subarray(start, start + width * 4), y * width * 4);
  }
  return { data, width, height };
}
