import type { RgbaImage } from '../dewarp/dewarp';
import type { Point, Quad } from '../dewarp/geometry';

/** Larger photos are scaled down to keep memory use on phones in check. */
const MAX_PHOTO_SIZE = 4000;

/** Reads pixels at most `maxSize` long. */
export function readPixels(
  source: CanvasImageSource,
  width: number,
  height: number,
  maxSize = MAX_PHOTO_SIZE,
): RgbaImage {
  const factor = Math.min(1, maxSize / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * factor);
  canvas.height = Math.round(height * factor);
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  return { data, width: canvas.width, height: canvas.height };
}

export async function decodePhoto(blob: Blob): Promise<RgbaImage> {
  const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  try {
    return readPixels(bitmap, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}

export function rotateClockwise({ data, width, height }: RgbaImage): RgbaImage {
  const from = new Uint32Array(data.buffer, data.byteOffset, width * height);
  const out = new Uint8ClampedArray(data.length);
  const to = new Uint32Array(out.buffer);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) to[x * height + (height - 1 - y)] = from[y * width + x];
  }
  return { data: out, width: height, height: width };
}

/** Corner positions after turning the photo clockwise; the first one stays the top left corner. */
export function rotateCorners([tl, tr, br, bl]: Quad, height: number): Quad {
  const turn = (p: Point): Point => ({ x: height - p.y, y: p.x });
  return [turn(bl), turn(tl), turn(tr), turn(br)];
}

/** Used if no page was found. */
export function defaultCorners({ width: w, height: h }: RgbaImage): Quad {
  return [
    { x: w * 0.1, y: h * 0.1 },
    { x: w * 0.9, y: h * 0.1 },
    { x: w * 0.9, y: h * 0.9 },
    { x: w * 0.1, y: h * 0.9 },
  ];
}

export function drawImage(canvas: HTMLCanvasElement, image: RgbaImage) {
  canvas.width = image.width;
  canvas.height = image.height;
  const pixels = new ImageData(image.width, image.height);
  pixels.data.set(image.data);
  canvas.getContext('2d')!.putImageData(pixels, 0, 0);
}

/** Encodes the image as JPEG, scaled down if it is longer than `maxSize`. */
export async function encodeJpeg(image: RgbaImage, maxSize = Infinity): Promise<Blob> {
  let canvas = document.createElement('canvas');
  drawImage(canvas, image);
  const factor = maxSize / Math.max(image.width, image.height);
  if (factor < 1) {
    const small = document.createElement('canvas');
    small.width = Math.max(1, Math.round(image.width * factor));
    small.height = Math.max(1, Math.round(image.height * factor));
    const context = small.getContext('2d')!;
    context.imageSmoothingQuality = 'high';
    context.drawImage(canvas, 0, 0, small.width, small.height);
    canvas = small;
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
  if (!blob) throw new Error('Encoding failed');
  return blob;
}
