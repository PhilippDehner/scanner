import type { RgbaImage } from '../dewarp/dewarp';
import type { Quad } from '../dewarp/geometry';
import type { Trace } from '../dewarp/traces';
import ImageCanvas from './ImageCanvas';

const KINDS: { kind: Trace['kind']; name: string }[] = [
  { kind: 'staff', name: 'Notenlinien' },
  { kind: 'text', name: 'Textzeilen' },
  { kind: 'vertical', name: 'Senkrechte Linien' },
];

interface Props {
  photo: RgbaImage;
  corners: Quad;
  /** Detected lines in photo coordinates. */
  traces: Trace[];
  onClose: () => void;
}

/** Shows which lines the correction of the curvature is based on. */
export default function LinesScreen({ photo, corners, traces, onClose }: Props) {
  const unit = Math.max(photo.width, photo.height) / 100;
  const points = (list: { x: number; y: number }[]) => list.map((p) => `${p.x},${p.y}`).join(' ');
  return (
    <main className="screen">
      <ul className="legend" aria-label="Erkannte Linien">
        {KINDS.map(({ kind, name }) => (
          <li key={kind} className={kind}>
            {name}: {traces.filter((t) => t.kind === kind).length}
          </li>
        ))}
      </ul>
      <div className="view">
        <ImageCanvas image={photo} label="Foto mit erkannten Linien" />
        <svg className="traces" viewBox={`0 0 ${photo.width} ${photo.height}`} aria-hidden="true">
          <polygon points={points(corners)} strokeWidth={unit / 4} />
          {traces.map((t, i) => (
            <polyline key={i} className={t.kind} points={points(t.points)} strokeWidth={unit / 5} />
          ))}
        </svg>
      </div>
      <div className="controls">
        <button className="primary" onClick={onClose}>
          Zurück
        </button>
      </div>
    </main>
  );
}
