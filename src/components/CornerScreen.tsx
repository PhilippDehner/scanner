import type { RgbaImage } from '../dewarp/dewarp';
import type { Point, Quad } from '../dewarp/geometry';
import { edgeCenter, moveEdge } from '../scan/edges';
import HandleOverlay, { type Handle } from './HandleOverlay';
import ImageCanvas from './ImageCanvas';
import ScreenHeader from './ScreenHeader';

const CORNER_NAMES = ['oben links', 'oben rechts', 'unten rechts', 'unten links'];
const EDGE_NAMES = ['oben', 'rechts', 'unten', 'links'];

interface Props {
  title: string;
  photo: RgbaImage;
  corners: Quad;
  /** False if the page has to be marked by hand. */
  detected: boolean;
  busy: boolean;
  onChange: (corners: Quad) => void;
  onBack: () => void;
  onRotate: () => void;
  onRetake: () => void;
  /** Replaces taking the photo again while more chosen photos are waiting. */
  onSkip?: () => void;
  onDone: () => void;
}

export default function CornerScreen(props: Props) {
  const { title, photo, corners, detected, busy, onChange, onBack, onRotate, onRetake, onSkip, onDone } = props;

  // Edges first, so that the corners stay on top
  const handles: Handle[] = [
    ...EDGE_NAMES.map((name, i) => ({
      ...edgeCenter(corners, i),
      label: `Linie ${name}`,
      line: [corners[i], corners[(i + 1) % 4]] as [Point, Point],
    })),
    ...corners.map((c, i) => ({ ...c, label: `Ecke ${CORNER_NAMES[i]}` })),
  ];

  function move(handle: number, p: Point) {
    if (handle < 4) {
      onChange(moveEdge(corners, handle, p, photo.width, photo.height));
      return;
    }
    const index = handle - 4;
    const next = {
      x: Math.max(0, Math.min(photo.width, p.x)),
      y: Math.max(0, Math.min(photo.height, p.y)),
    };
    onChange(corners.map((c, i) => (i === index ? next : c)) as Quad);
  }

  return (
    <main className="screen">
      <ScreenHeader title={title} onBack={onBack} />
      <p className="hint">
        {detected
          ? 'Bei Bedarf Ecken oder Linien verschieben.'
          : 'Keine Seite erkannt. Ziehe die Punkte auf die Ecken der Seite.'}{' '}
        Die Seite muss aufrecht stehen.
      </p>
      <div className="view">
        <ImageCanvas image={photo} label="Aufgenommenes Foto" />
        <HandleOverlay
          image={photo}
          outline={corners}
          handles={handles}
          onMove={move}
        />
      </div>
      <div className="controls main">
        <button disabled={busy} onClick={onSkip ?? onRetake}>
          {onSkip ? 'Überspringen' : 'Neu aufnehmen'}
        </button>
        <button disabled={busy} onClick={onRotate}>
          Drehen
        </button>
        <button className="primary" disabled={busy} onClick={onDone}>
          Weiter
        </button>
      </div>
    </main>
  );
}
