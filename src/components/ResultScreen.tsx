import type { RgbaImage } from '../dewarp/dewarp';
import { COLOR_MODES, type ColorMode } from '../scan/enhance';
import Choice from './Choice';
import ImageCanvas from './ImageCanvas';
import ScreenHeader from './ScreenHeader';

export const MODE_NAMES: Record<ColorMode, string> = { bw: 'Schwarz-Weiß', gray: 'Graustufen', color: 'Farbe' };

interface Props {
  title: string;
  image: RgbaImage;
  curved: boolean;
  mode: ColorMode;
  busy: boolean;
  /** True if the page is already part of the document. */
  existing: boolean;
  /** False if there is nothing to save. */
  changed: boolean;
  onBack: () => void;
  onMode: (mode: ColorMode) => void;
  onCorners: () => void;
  onCrop: () => void;
  /** Missing if the button is turned off in the settings. */
  onLines?: () => void;
  onRetake: () => void;
  onSave: () => void;
  onSaveAndNext: () => void;
  /** True if more chosen photos are waiting. */
  morePhotos: boolean;
}

export default function ResultScreen(props: Props) {
  const { title, image, curved, mode, busy, existing, changed, morePhotos } = props;
  const { onBack, onMode, onCorners, onCrop, onLines, onRetake, onSave, onSaveAndNext } = props;
  return (
    <main className="screen">
      <ScreenHeader title={title} onBack={onBack} />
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
      </div>
      <div className="controls main">
        {existing ? (
          <>
            <button disabled={busy} onClick={onRetake}>
              Neu aufnehmen
            </button>
            <button className="primary" disabled={busy || !changed} onClick={onSave}>
              Übernehmen
            </button>
          </>
        ) : morePhotos ? (
          <button className="primary" disabled={busy} onClick={onSaveAndNext}>
            Nächstes Bild
          </button>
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
