import { useState } from 'react';
import { drawImage } from '../scan/photo';
import { COLOR_MODES, type ColorMode } from '../scan/enhance';
import type { ProcessedPage } from '../scan/worker';
import ImageCanvas from './ImageCanvas';

const MODE_NAMES: Record<ColorMode, string> = { bw: 'Schwarz-Weiß', gray: 'Graustufen', color: 'Farbe' };

interface Props {
  page: ProcessedPage;
  mode: ColorMode;
  busy: boolean;
  onMode: (mode: ColorMode) => void;
  onCorners: () => void;
  onNext: () => void;
}

function fileName(date: Date) {
  const two = (n: number) => String(n).padStart(2, '0');
  return `Scan ${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())} ${two(date.getHours())}-${two(date.getMinutes())}.jpg`;
}

export default function ResultScreen({ page, mode, busy, onMode, onCorners, onNext }: Props) {
  const [error, setError] = useState('');

  function save() {
    const canvas = document.createElement('canvas');
    drawImage(canvas, page.image);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError('Das Bild konnte nicht gespeichert werden.');
          return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName(new Date());
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      'image/jpeg',
      0.92,
    );
  }

  return (
    <main className="screen">
      <div className="controls" role="group" aria-label="Farbmodus">
        {COLOR_MODES.map((m) => (
          <button key={m} aria-pressed={m === mode} disabled={busy} onClick={() => onMode(m)}>
            {MODE_NAMES[m]}
          </button>
        ))}
      </div>
      {!page.curved && (
        <p className="hint">Keine verlässlichen Linien gefunden. Nur die Perspektive wurde korrigiert, nicht die Wölbung.</p>
      )}
      <div className="view">
        <ImageCanvas image={page.image} label="Fertige Seite" />
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="controls">
        <button disabled={busy} onClick={onCorners}>
          Ecken ändern
        </button>
        <button disabled={busy} onClick={save}>
          Bild speichern
        </button>
        <button className="primary" disabled={busy} onClick={onNext}>
          Nächste Seite
        </button>
      </div>
    </main>
  );
}
