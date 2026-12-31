import type { RgbaImage } from '../dewarp/dewarp';
import type { Point, Quad } from '../dewarp/geometry';
import HandleOverlay from './HandleOverlay';
import ImageCanvas from './ImageCanvas';

const CORNER_NAMES = ['oben links', 'oben rechts', 'unten rechts', 'unten links'];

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

  function move(index: number, p: Point) {
    const next = {
      x: Math.max(0, Math.min(photo.width, p.x)),
      y: Math.max(0, Math.min(photo.height, p.y)),
    };
    onChange(corners.map((c, i) => (i === index ? next : c)) as Quad);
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
        <HandleOverlay
          width={photo.width}
          height={photo.height}
          outline={corners}
          handles={corners.map((c, i) => ({ ...c, label: `Ecke ${CORNER_NAMES[i]}` }))}
          onMove={move}
        />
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
