import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { RgbaImage } from '../dewarp/dewarp';
import type { Point, Quad } from '../dewarp/geometry';
import ImageCanvas from './ImageCanvas';

const CORNER_NAMES = ['oben links', 'oben rechts', 'unten rechts', 'unten links'];

const ARROWS: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

interface Props {
  photo: RgbaImage;
  corners: Quad;
  /** False if the page has to be marked by hand. */
  detected: boolean;
  busy: boolean;
  onChange: (corners: Quad) => void;
  onRotate: () => void;
  onRetake: () => void;
  onDone: () => void;
}

export default function CornerScreen(props: Props) {
  const { photo, corners, detected, busy, onChange, onRotate, onRetake, onDone } = props;
  const svg = useRef<SVGSVGElement>(null);
  // Offset between finger and corner, so that the corner does not jump when touched
  const [drag, setDrag] = useState<{ index: number; dx: number; dy: number } | null>(null);
  const unit = Math.max(photo.width, photo.height) / 100;

  function toPhoto(event: PointerEvent): Point {
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());
    return { x: p.x, y: p.y };
  }

  function move(index: number, p: Point) {
    const next = {
      x: Math.max(0, Math.min(photo.width, p.x)),
      y: Math.max(0, Math.min(photo.height, p.y)),
    };
    onChange(corners.map((c, i) => (i === index ? next : c)) as Quad);
  }

  function onKeyDown(event: KeyboardEvent, index: number) {
    const arrow = ARROWS[event.key];
    if (!arrow) return;
    event.preventDefault();
    const step = event.shiftKey ? unit * 2 : unit / 4;
    move(index, { x: corners[index].x + arrow.x * step, y: corners[index].y + arrow.y * step });
  }

  return (
    <main className="screen">
      <p className="hint">
        {detected
          ? 'Ecken prüfen und bei Bedarf verschieben.'
          : 'Keine Seite erkannt. Ziehe die Punkte auf die Ecken der Seite.'}{' '}
        Die Seite muss aufrecht stehen.
      </p>
      <div className="view">
        <ImageCanvas image={photo} label="Aufgenommenes Foto" />
        <svg
          ref={svg}
          viewBox={`0 0 ${photo.width} ${photo.height}`}
          onPointerMove={(e) => {
            if (!drag) return;
            const p = toPhoto(e);
            move(drag.index, { x: p.x + drag.dx, y: p.y + drag.dy });
          }}
          onPointerUp={() => setDrag(null)}
          onPointerCancel={() => setDrag(null)}
        >
          <polygon points={corners.map((c) => `${c.x},${c.y}`).join(' ')} strokeWidth={unit / 4} />
          {corners.map((c, i) => (
            <circle
              key={i}
              cx={c.x}
              cy={c.y}
              r={unit * 2.4}
              strokeWidth={unit / 3}
              tabIndex={0}
              role="button"
              aria-label={`Ecke ${CORNER_NAMES[i]}, mit Pfeiltasten verschieben`}
              onKeyDown={(e) => onKeyDown(e, i)}
              onPointerDown={(e) => {
                const p = toPhoto(e);
                svg.current!.setPointerCapture(e.pointerId);
                setDrag({ index: i, dx: c.x - p.x, dy: c.y - p.y });
              }}
            />
          ))}
        </svg>
      </div>
      <div className="controls">
        <button disabled={busy} onClick={onRetake}>
          Neu aufnehmen
        </button>
        <button disabled={busy} onClick={onRotate}>
          Drehen
        </button>
        <button className="primary" disabled={busy} onClick={onDone}>
          {busy ? 'Moment …' : 'Weiter'}
        </button>
      </div>
    </main>
  );
}
