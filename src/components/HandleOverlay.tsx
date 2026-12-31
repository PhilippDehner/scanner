import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { RgbaImage } from '../dewarp/dewarp';
import type { Point } from '../dewarp/geometry';
import Loupe from './Loupe';

const ARROWS: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

export interface Handle extends Point {
  label: string;
  /** Makes the whole line movable, not only the handle in its center. */
  line?: [Point, Point];
}

/** Point of the line that is closest to p. */
function closest([a, b]: [Point, Point], p: Point): Point {
  const d = { x: b.x - a.x, y: b.y - a.y };
  const t = ((p.x - a.x) * d.x + (p.y - a.y) * d.y) / (d.x ** 2 + d.y ** 2 || 1);
  const share = Math.max(0, Math.min(1, t));
  return { x: a.x + d.x * share, y: a.y + d.y * share };
}

interface Props {
  /** Image below. All points are in its pixels. */
  image: RgbaImage;
  outline: Point[];
  handles: Handle[];
  /** The point can be outside of the image. */
  onMove: (index: number, to: Point) => void;
}

/** Outline on an image with handles and lines that can be moved by touch, mouse or arrow keys. */
export default function HandleOverlay({ image, outline, handles, onMove }: Props) {
  const { width, height } = image;
  const svg = useRef<SVGSVGElement>(null);
  // Offset between finger and handle, so that the handle does not jump when touched
  const [drag, setDrag] = useState<{ index: number; dx: number; dy: number; finger: Point } | null>(null);
  const unit = Math.max(width, height) / 100;

  function toImage(event: PointerEvent): Point {
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());
    return { x: p.x, y: p.y };
  }

  function startDrag(event: PointerEvent, index: number) {
    const p = toImage(event);
    svg.current!.setPointerCapture(event.pointerId);
    setDrag({ index, dx: handles[index].x - p.x, dy: handles[index].y - p.y, finger: p });
  }

  function loupePoint({ index, finger }: { index: number; finger: Point }): Point {
    const { line } = handles[index];
    return line ? closest(line, finger) : handles[index];
  }

  function onKeyDown(event: KeyboardEvent, index: number) {
    const arrow = ARROWS[event.key];
    if (!arrow) return;
    event.preventDefault();
    const step = event.shiftKey ? unit * 2 : unit / 4;
    onMove(index, { x: handles[index].x + arrow.x * step, y: handles[index].y + arrow.y * step });
  }

  return (
    <>
      <svg
        ref={svg}
        className="handles"
        viewBox={`0 0 ${width} ${height}`}
        onPointerMove={(e) => {
          if (!drag) return;
          const p = toImage(e);
          onMove(drag.index, { x: p.x + drag.dx, y: p.y + drag.dy });
          setDrag({ ...drag, finger: p });
        }}
        onPointerUp={() => setDrag(null)}
        onPointerCancel={() => setDrag(null)}
      >
        <polygon points={outline.map((p) => `${p.x},${p.y}`).join(' ')} strokeWidth={unit / 4} />
        {handles.map(
          ({ line }, i) =>
            line && (
              <line
                key={i}
                x1={line[0].x}
                y1={line[0].y}
                x2={line[1].x}
                y2={line[1].y}
                strokeWidth={unit * 8}
                onPointerDown={(e) => startDrag(e, i)}
              />
            ),
        )}
        {handles.map((h, i) => (
          <g key={i} onPointerDown={(e) => startDrag(e, i)}>
            <circle className="touch" cx={h.x} cy={h.y} r={unit * 5} />
            <circle
              cx={h.x}
              cy={h.y}
              r={unit * 2.4}
              strokeWidth={unit / 3}
              tabIndex={0}
              role="button"
              aria-label={`${h.label}, mit Pfeiltasten verschieben`}
              onKeyDown={(e) => onKeyDown(e, i)}
            />
          </g>
        ))}
      </svg>
      {drag && <Loupe image={image} point={loupePoint(drag)} outline={outline} />}
    </>
  );
}
