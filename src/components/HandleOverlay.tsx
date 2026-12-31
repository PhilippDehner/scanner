import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { Point } from '../dewarp/geometry';

const ARROWS: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

interface Props {
  /** Size of the image below. All points are in its pixels. */
  width: number;
  height: number;
  outline: Point[];
  handles: (Point & { label: string })[];
  /** The point can be outside of the image. */
  onMove: (index: number, to: Point) => void;
}

/** Outline on an image with handles that can be moved by touch, mouse or arrow keys. */
export default function HandleOverlay({ width, height, outline, handles, onMove }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  // Offset between finger and handle, so that the handle does not jump when touched
  const [drag, setDrag] = useState<{ index: number; dx: number; dy: number } | null>(null);
  const unit = Math.max(width, height) / 100;

  function toImage(event: PointerEvent): Point {
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());
    return { x: p.x, y: p.y };
  }

  function onKeyDown(event: KeyboardEvent, index: number) {
    const arrow = ARROWS[event.key];
    if (!arrow) return;
    event.preventDefault();
    const step = event.shiftKey ? unit * 2 : unit / 4;
    onMove(index, { x: handles[index].x + arrow.x * step, y: handles[index].y + arrow.y * step });
  }

  return (
    <svg
      ref={svg}
      viewBox={`0 0 ${width} ${height}`}
      onPointerMove={(e) => {
        if (!drag) return;
        const p = toImage(e);
        onMove(drag.index, { x: p.x + drag.dx, y: p.y + drag.dy });
      }}
      onPointerUp={() => setDrag(null)}
      onPointerCancel={() => setDrag(null)}
    >
      <polygon points={outline.map((p) => `${p.x},${p.y}`).join(' ')} strokeWidth={unit / 4} />
      {handles.map((h, i) => (
        <circle
          key={i}
          cx={h.x}
          cy={h.y}
          r={unit * 2.4}
          strokeWidth={unit / 3}
          tabIndex={0}
          role="button"
          aria-label={`${h.label}, mit Pfeiltasten verschieben`}
          onKeyDown={(e) => onKeyDown(e, i)}
          onPointerDown={(e) => {
            const p = toImage(e);
            svg.current!.setPointerCapture(e.pointerId);
            setDrag({ index: i, dx: h.x - p.x, dy: h.y - p.y });
          }}
        />
      ))}
    </svg>
  );
}
