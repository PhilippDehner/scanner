import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { RgbaImage } from './dewarp/dewarp';
import type { Point, Quad } from './dewarp/geometry';
import type { WorkerRequest, WorkerResponse } from './dewarp/worker';

/** Larger photos are scaled down to keep memory use on phones in check. */
const MAX_PHOTO_SIZE = 4000;

type Success = Extract<WorkerResponse, { ok: true }>;
type View = 'after' | 'before' | 'lines';

const CORNER_NAMES = ['oben links', 'oben rechts', 'unten rechts', 'unten links'];
const TRACE_COLORS = { staff: 'red', text: 'dodgerblue', vertical: 'limegreen' };

const defaultCorners = (w: number, h: number): Quad => [
  { x: w * 0.1, y: h * 0.1 },
  { x: w * 0.9, y: h * 0.1 },
  { x: w * 0.9, y: h * 0.9 },
  { x: w * 0.1, y: h * 0.9 },
];

async function readPhoto(file: File, quarterTurns: number): Promise<RgbaImage> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const factor = Math.min(1, MAX_PHOTO_SIZE / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * factor);
  const h = Math.round(bitmap.height * factor);
  const canvas = document.createElement('canvas');
  canvas.width = quarterTurns % 2 ? h : w;
  canvas.height = quarterTurns % 2 ? w : h;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate((quarterTurns * Math.PI) / 2);
  context.drawImage(bitmap, -w / 2, -h / 2, w, h);
  bitmap.close();
  const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
  return { data, width, height };
}

function ImageCanvas({ image, label }: { image: RgbaImage; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    canvas.width = image.width;
    canvas.height = image.height;
    const pixels = new ImageData(image.width, image.height);
    pixels.data.set(image.data);
    canvas.getContext('2d')!.putImageData(pixels, 0, 0);
  }, [image]);
  return <canvas ref={ref} role="img" aria-label={label} />;
}

export default function App() {
  const worker = useRef<Worker | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [turns, setTurns] = useState(0);
  const [photo, setPhoto] = useState<RgbaImage | null>(null);
  const [corners, setCorners] = useState<Quad | null>(null);
  const [dragged, setDragged] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [output, setOutput] = useState<Success | null>(null);
  const [view, setView] = useState<View>('after');

  useEffect(() => {
    const w = new Worker(new URL('./dewarp/worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (event: MessageEvent<WorkerResponse>) => {
      setBusy(false);
      if (event.data.ok) {
        setOutput(event.data);
        setView('after');
      } else {
        setError(`Verarbeitung fehlgeschlagen: ${event.data.message}`);
      }
    };
    w.onerror = () => {
      setBusy(false);
      setError('Die Bildverarbeitung konnte nicht geladen werden.');
    };
    worker.current = w;
    return () => w.terminate();
  }, []);

  async function open(next: File, quarterTurns: number) {
    setError('');
    setOutput(null);
    try {
      const image = await readPhoto(next, quarterTurns);
      setFile(next);
      setTurns(quarterTurns);
      setPhoto(image);
      setCorners(defaultCorners(image.width, image.height));
    } catch {
      setError('Das Foto konnte nicht gelesen werden.');
    }
  }

  function moveCorner(event: PointerEvent) {
    if (dragged === null || !photo || !corners) return;
    const box = svg.current!.getBoundingClientRect();
    const clamp = (v: number, max: number) => Math.max(0, Math.min(max, v));
    const p: Point = {
      x: clamp(((event.clientX - box.left) / box.width) * photo.width, photo.width),
      y: clamp(((event.clientY - box.top) / box.height) * photo.height, photo.height),
    };
    setCorners(corners.map((c, i) => (i === dragged ? p : c)) as Quad);
  }

  function run() {
    if (!photo || !corners) return;
    setBusy(true);
    setError('');
    const request: WorkerRequest = { image: photo, corners };
    worker.current!.postMessage(request);
  }

  const fit = output?.result.fit;
  const unit = photo ? Math.max(photo.width, photo.height) / 100 : 1;

  return (
    <main>
      <h1>Scanner – Prototyp Entzerrung</h1>
      <div className="toolbar">
        <label className="button">
          Foto wählen
          <input
            type="file"
            accept="image/*"
            onChange={(e) => {
              const next = e.target.files?.[0];
              e.target.value = '';
              if (next) void open(next, 0);
            }}
          />
        </label>
        <button disabled={!file || busy} onClick={() => file && void open(file, (turns + 1) % 4)}>
          Drehen
        </button>
        <button className="primary" disabled={!photo || busy} onClick={run}>
          {busy ? 'Wird entzerrt …' : 'Entzerren'}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {!photo && <p>Das Foto bleibt auf dem Gerät. Es wird nichts hochgeladen.</p>}

      <div className="panes">
        {photo && corners && (
          <section>
            <h2>Foto</h2>
            <p>Foto so drehen, dass die Seite aufrecht steht. Dann die vier Punkte auf die Ecken einer einzelnen Seite ziehen.</p>
            <div className="stage">
              <ImageCanvas image={photo} label="Foto" />
              <svg
                ref={svg}
                viewBox={`0 0 ${photo.width} ${photo.height}`}
                onPointerMove={moveCorner}
                onPointerUp={() => setDragged(null)}
                onPointerCancel={() => setDragged(null)}
              >
                {view === 'lines' &&
                  output?.result.traces.map((t, i) => (
                    <polyline
                      key={i}
                      fill="none"
                      stroke={TRACE_COLORS[t.kind]}
                      strokeWidth={unit / 10}
                      points={t.points.map((p) => `${p.x},${p.y}`).join(' ')}
                    />
                  ))}
                <polygon points={corners.map((c) => `${c.x},${c.y}`).join(' ')} strokeWidth={unit / 4} />
                {corners.map((c, i) => (
                  <circle
                    key={i}
                    cx={c.x}
                    cy={c.y}
                    r={unit * 2}
                    strokeWidth={unit / 3}
                    onPointerDown={(e) => {
                      svg.current!.setPointerCapture(e.pointerId);
                      setDragged(i);
                    }}
                  >
                    <title>Ecke {CORNER_NAMES[i]}</title>
                  </circle>
                ))}
              </svg>
            </div>
          </section>
        )}

        {output && (
          <section>
            <h2>Ergebnis</h2>
            <p>
              {output.result.curved
                ? 'Wölbung korrigiert.'
                : 'Keine verlässlichen Linien gefunden, nur die Perspektive wurde korrigiert.'}{' '}
              {output.milliseconds} ms
              {fit && `, mittlere Abweichung ${fit.medianError.toFixed(2).replace('.', ',')} px`}
            </p>
            <div className="toolbar" role="group" aria-label="Ansicht">
              {(
                [
                  ['after', 'Entzerrt'],
                  ['before', 'Nur Perspektive'],
                  ['lines', 'Linien im Foto'],
                ] as const
              ).map(([key, label]) => (
                <button key={key} aria-pressed={view === key} onClick={() => setView(key)}>
                  {label}
                </button>
              ))}
            </div>
            <div className="stage">
              {view === 'before' ? (
                <ImageCanvas image={output.before} label="Nur Perspektive korrigiert" />
              ) : (
                <ImageCanvas image={output.result.image} label="Entzerrte Seite" />
              )}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
