import { useLayoutEffect, useRef } from 'react';
import type { RgbaImage } from '../dewarp/dewarp';
import type { Point } from '../dewarp/geometry';

/** Length of the visible section compared to the longer side of the image. */
const SECTION = 0.08;

interface Props {
  image: RgbaImage;
  /** Shown in the center, in pixels of the image. */
  point: Point;
  outline: Point[];
}

/** Enlarged section of the image that is hidden by the finger, on the side away from it. */
export default function Loupe({ image, point, outline }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const size = Math.round(Math.max(image.width, image.height) * SECTION);
  const left = Math.round(point.x - size / 2);
  const top = Math.round(point.y - size / 2);

  useLayoutEffect(() => {
    const context = ref.current!.getContext('2d')!;
    context.clearRect(0, 0, size, size);
    // Shares the memory with the image; only the visible section is drawn
    const pixels = new ImageData(image.data as Uint8ClampedArray<ArrayBuffer>, image.width, image.height);
    context.putImageData(pixels, -left, -top, left, top, size, size);
  }, [image, left, top, size]);

  return (
    <div className={point.x < image.width / 2 ? 'loupe right' : 'loupe'} aria-hidden="true">
      <canvas ref={ref} width={size} height={size} />
      <svg viewBox={`${left} ${top} ${size} ${size}`}>
        <polygon points={outline.map((p) => `${p.x},${p.y}`).join(' ')} strokeWidth={size / 100} />
      </svg>
    </div>
  );
}
