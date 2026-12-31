import { useState } from 'react';
import { drawImage } from '../scan/photo';
import { COLOR_MODES, type ColorMode } from '../scan/enhance';
import { jpegToPdf } from '../scan/pdf';
import type { ProcessedPage } from '../scan/worker';
import ImageCanvas from './ImageCanvas';

const MODE_NAMES: Record<ColorMode, string> = { bw: 'Schwarz-Weiß', gray: 'Graustufen', color: 'Farbe' };

type Format = 'jpg' | 'pdf';

interface Props {
  page: ProcessedPage;
  mode: ColorMode;
  busy: boolean;
  onMode: (mode: ColorMode) => void;
  onCorners: () => void;
  onNext: () => void;
}

function fileName(date: Date, format: Format) {
  const two = (n: number) => String(n).padStart(2, '0');
  return `Scan ${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())} ${two(date.getHours())}-${two(date.getMinutes())}.${format}`;
}

export default function ResultScreen({ page, mode, busy, onMode, onCorners, onNext }: Props) {
  const [error, setError] = useState('');

  async function save(format: Format) {
    setError('');
    try {
      const canvas = document.createElement('canvas');
      drawImage(canvas, page.image);
      const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
      if (!jpeg) throw new Error('Encoding failed');
      const file =
        format === 'pdf' ? jpegToPdf(new Uint8Array(await jpeg.arrayBuffer()), canvas.width, canvas.height) : jpeg;
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName(new Date(), format);
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      setError('Die Seite konnte nicht gespeichert werden.');
    }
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
        <button disabled={busy} onClick={() => void save('jpg')}>
          JPG speichern
        </button>
        <button disabled={busy} onClick={() => void save('pdf')}>
          PDF speichern
        </button>
        <button className="primary" disabled={busy} onClick={onNext}>
          Nächste Seite
        </button>
      </div>
    </main>
  );
}
