import { useEffect, useRef, useState } from 'react';
import type { RgbaImage } from '../dewarp/dewarp';
import type { Quad } from '../dewarp/geometry';
import { detectPage } from '../scan/client';
import { decodePhoto, readPixels } from '../scan/photo';
import PhotoPicker from './PhotoPicker';
import ScreenHeader from './ScreenHeader';

/** Not yet part of the TypeScript DOM library. */
interface ImageCaptureLike {
  takePhoto(): Promise<Blob>;
}
type ImageCaptureConstructor = new (track: MediaStreamTrack) => ImageCaptureLike;

const FRAME_SIZE = 480;
/** The outline disappears after this many frames without a page, so that it does not flicker. */
const MISSES_TO_HIDE = 3;
const PAUSE_BETWEEN_FRAMES = 80;

type CameraState = 'starting' | 'running' | 'denied' | 'unavailable';

const HINTS: Record<Exclude<CameraState, 'running'>, string> = {
  starting: 'Kamera wird gestartet …',
  denied: 'Der Zugriff auf die Kamera ist nicht erlaubt. Erlaube ihn in den Browser-Einstellungen oder wähle ein Foto aus.',
  unavailable: 'Es ist keine Kamera verfügbar. Du kannst stattdessen ein Foto auswählen.',
};

async function takePhoto(video: HTMLVideoElement): Promise<RgbaImage> {
  const track = (video.srcObject as MediaStream).getVideoTracks()[0];
  const Capture = (window as unknown as { ImageCapture?: ImageCaptureConstructor }).ImageCapture;
  if (Capture) {
    try {
      // Photos have a higher resolution than the video stream
      return await decodePhoto(await new Capture(track).takePhoto());
    } catch {
      // Some devices support the interface but not the photo; use the video frame
    }
  }
  return readPixels(video, video.videoWidth, video.videoHeight);
}

interface Props {
  title: string;
  /** True if several photos can be chosen at once. */
  multiple: boolean;
  onPhoto: (photo: RgbaImage) => Promise<void>;
  onFiles: (files: File[]) => Promise<void>;
  onBack: () => void;
}

export default function CameraScreen({ title, multiple, onPhoto, onFiles, onBack }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<CameraState>('starting');
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [outline, setOutline] = useState<Quad | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    let stream: MediaStream | null = null;
    async function open() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setState('unavailable');
        return;
      }
      try {
        const opened = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: 'environment', width: { ideal: 3840 }, height: { ideal: 2160 } },
        });
        if (!active) {
          opened.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = opened;
        video.current!.srcObject = opened;
        await video.current!.play();
        setState('running');
      } catch (e) {
        if (active) setState(e instanceof DOMException && e.name === 'NotAllowedError' ? 'denied' : 'unavailable');
      }
    }
    void open();
    return () => {
      active = false;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // Live detection; the next frame is only read when the previous one is done
  useEffect(() => {
    if (state !== 'running' || busy) return;
    let active = true;
    let timer = 0;
    let misses = 0;
    async function next() {
      const v = video.current;
      if (!active || !v) return;
      if (v.videoWidth && !document.hidden) {
        try {
          const frame = readPixels(v, v.videoWidth, v.videoHeight, FRAME_SIZE);
          const scale = v.videoWidth / frame.width;
          const found = await detectPage(frame);
          if (!active) return;
          setSize({ width: v.videoWidth, height: v.videoHeight });
          if (found) {
            misses = 0;
            setOutline(found.map((p) => ({ x: p.x * scale, y: p.y * scale })) as Quad);
          } else if (++misses >= MISSES_TO_HIDE) {
            setOutline(null);
          }
        } catch {
          if (active) setError('Die Bildverarbeitung konnte nicht geladen werden.');
          return;
        }
      }
      timer = window.setTimeout(next, PAUSE_BETWEEN_FRAMES);
    }
    void next();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [state, busy]);

  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function use(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    // The frozen picture shows that the photo was taken
    video.current?.pause();
    try {
      await action();
    } catch {
      setError('Das Foto konnte nicht gelesen werden.');
      setBusy(false);
      video.current?.play().catch(() => {});
    }
  }

  async function capture() {
    const photo = await takePhoto(video.current!);
    // The user may have gone back in the meantime
    if (mounted.current) await onPhoto(photo);
  }

  return (
    <main className="screen camera">
      <ScreenHeader title={title} onBack={onBack} />
      <div className="view">
        <video ref={video} playsInline muted aria-label="Kamerabild" />
        {outline && size && (
          <svg viewBox={`0 0 ${size.width} ${size.height}`} aria-hidden="true">
            <polygon points={outline.map((p) => `${p.x},${p.y}`).join(' ')} strokeWidth={size.width / 150} />
          </svg>
        )}
        {state !== 'running' && <p className="hint">{HINTS[state]}</p>}
      </div>
      {error && <p role="alert">{error}</p>}
      {(busy || state === 'running') && (
        <p className="hint" role="status">
          {busy ? 'Foto wird verarbeitet …' : outline ? 'Seite erkannt' : 'Halte die Kamera über die ganze Seite.'}
        </p>
      )}
      <div className="controls">
        <PhotoPicker
          label={multiple ? 'Fotos wählen' : 'Foto wählen'}
          multiple={multiple}
          disabled={busy}
          onPick={(files) => void use(() => onFiles(files))}
        />
        <button
          className="shutter"
          aria-label="Auslösen"
          disabled={state !== 'running' || busy}
          onClick={() => void use(capture)}
        />
      </div>
    </main>
  );
}
