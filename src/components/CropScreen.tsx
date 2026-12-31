import { useState } from 'react';
import type { RgbaImage } from '../dewarp/dewarp';
import type { Point } from '../dewarp/geometry';
import { FULL_PAGE, handlePosition, isFullPage, moveHandle, type Crop, type CropHandle } from '../scan/crop';
import HandleOverlay from './HandleOverlay';
import ImageCanvas from './ImageCanvas';
import ScreenHeader from './ScreenHeader';

const HANDLES: (CropHandle & { label: string })[] = [
  { x: 0, y: -1, label: 'Rand oben' },
  { x: 1, y: 0, label: 'Rand rechts' },
  { x: 0, y: 1, label: 'Rand unten' },
  { x: -1, y: 0, label: 'Rand links' },
  // Last, so that they stay on top if the rectangle is small
  { x: -1, y: -1, label: 'Ecke oben links' },
  { x: 1, y: -1, label: 'Ecke oben rechts' },
  { x: 1, y: 1, label: 'Ecke unten rechts' },
  { x: -1, y: 1, label: 'Ecke unten links' },
];
const CORNERS = HANDLES.slice(4);

interface Props {
  /** Straightened page without any crop. */
  image: RgbaImage;
  crop: Crop | null;
  onBack: () => void;
  /** Gets null if the whole page is selected. */
  onDone: (crop: Crop | null) => void;
}

export default function CropScreen({ image, crop: initial, onBack, onDone }: Props) {
  const { width, height } = image;
  // Only handed over when confirmed; going back discards it
  const [crop, setCrop] = useState(initial ?? FULL_PAGE);

  function position(handle: CropHandle) {
    const p = handlePosition(crop, handle);
    return { x: p.x * width, y: p.y * height };
  }

  /** Side of the rectangle that belongs to a handle in the center of a border. */
  function line({ x, y }: CropHandle): [Point, Point] | undefined {
    if (x === 0) return [position({ x: -1, y }), position({ x: 1, y })];
    if (y === 0) return [position({ x, y: -1 }), position({ x, y: 1 })];
  }

  return (
    <main className="screen crop">
      <ScreenHeader title="Zuschneiden" onBack={onBack} />
      <p className="hint">Ränder oder Ecken verschieben.</p>
      <div className="view">
        <ImageCanvas image={image} label="Ganze Seite" />
        <HandleOverlay
          image={image}
          outline={CORNERS.map(position)}
          handles={HANDLES.map((h) => ({ ...position(h), label: h.label, line: line(h) }))}
          onMove={(i, to) => setCrop((c) => moveHandle(c, HANDLES[i], { x: to.x / width, y: to.y / height }))}
        />
      </div>
      <div className="controls main">
        <button disabled={isFullPage(crop)} onClick={() => setCrop(FULL_PAGE)}>
          Ganze Seite
        </button>
        <button className="primary" onClick={() => onDone(isFullPage(crop) ? null : crop)}>
          Übernehmen
        </button>
      </div>
    </main>
  );
}
