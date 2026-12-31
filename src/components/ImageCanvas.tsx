import { useLayoutEffect, useRef } from 'react';
import type { RgbaImage } from '../dewarp/dewarp';
import { drawImage } from '../scan/photo';

export default function ImageCanvas({ image, label }: { image: RgbaImage; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => drawImage(ref.current!, image), [image]);
  return <canvas ref={ref} role="img" aria-label={label} />;
}
