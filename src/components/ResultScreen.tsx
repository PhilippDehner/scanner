import type { RgbaImage } from '../dewarp/dewarp';
import { COLOR_MODES, type ColorMode } from '../scan/enhance';
import Choice from './Choice';
import ImageCanvas from './ImageCanvas';

export const MODE_NAMES: Record<ColorMode, string> = { bw: 'Schwarz-Weiß', gray: 'Graustufen', color: 'Farbe' };

interface Props {
  image: RgbaImage;
  curved: boolean;
  mode: ColorMode;
  busy: boolean;
  /** True if the page is already part of the document. */
  existing: boolean;
  /** False if there is nothing to save. */
  changed: boolean;
  onMode: (mode: ColorMode) => void;
  onCorners: () => void;
  onCrop: () => void;
  /** Missing if the button is turned off in the settings. */
  onLines?: () => void;
  onRetake: () => void;
  onSave: () => void;
  onSaveAndNext: () => void;
}

export default function ResultScreen(props: Props) {
  const { image, curved, mode, busy, existing, changed } = props;
  const { onMode, onCorners, onCrop, onLines, onRetake, onSave, onSaveAndNext } = props;
  return (
    <main className="screen">
      <Choice label="Farbmodus" options={COLOR_MODES} names={MODE_NAMES} value={mode} disabled={busy} onChange={onMode} />
      {!curved && (
        <p className="hint">Keine verlässlichen Linien gefunden. Nur die Perspektive wurde korrigiert, nicht die Wölbung.</p>
      )}
      <div className="view">
        <ImageCanvas image={image} label="Fertige Seite" />
      </div>
      <div className="controls">
        <button disabled={busy} onClick={onCorners}>
          Ecken ändern
        </button>
        <button disabled={busy} onClick={onCrop}>
          Zuschneiden
        </button>
        {onLines && (
          <button disabled={busy} onClick={onLines}>
            Erkannte Linien
          </button>
        )}
        {existing ? (
          <>
            <button disabled={busy} onClick={onRetake}>
              Neu aufnehmen
            </button>
            <button className="primary" disabled={busy || !changed} onClick={onSave}>
              Übernehmen
            </button>
          </>
        ) : (
          <>
            <button disabled={busy} onClick={onSaveAndNext}>
              Nächste Seite
            </button>
            <button className="primary" disabled={busy} onClick={onSave}>
              Fertig
            </button>
          </>
        )}
      </div>
    </main>
  );
}
