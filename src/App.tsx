import { useRef, useState } from 'react';
import { useBackNavigation } from './backNavigation';
import CameraScreen from './components/CameraScreen';
import CornerScreen from './components/CornerScreen';
import { WhatsNew } from './components/ReleaseNotes';
import ResultScreen from './components/ResultScreen';
import type { RgbaImage } from './dewarp/dewarp';
import type { Quad } from './dewarp/geometry';
import { changeColorMode, detectPage, processPage } from './scan/client';
import { COLOR_MODES, type ColorMode } from './scan/enhance';
import { defaultCorners, rotateClockwise, rotateCorners } from './scan/photo';
import type { ProcessedPage } from './scan/worker';

const MODE_KEY = 'scanner:colorMode';

function storedMode(): ColorMode {
  try {
    const value = localStorage.getItem(MODE_KEY);
    return COLOR_MODES.find((m) => m === value) ?? 'gray';
  } catch {
    return 'gray';
  }
}

interface Shot {
  photo: RgbaImage;
  corners: Quad;
  detected: boolean;
}

export default function App() {
  const [shot, setShot] = useState<Shot | null>(null);
  const [page, setPage] = useState<ProcessedPage | null>(null);
  const [mode, setMode] = useState(storedMode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Changes when the user leaves a screen, so that late results are dropped
  const visit = useRef(0);

  async function work<T>(action: () => Promise<T>, onResult: (result: T) => void) {
    const started = visit.current;
    setBusy(true);
    setError('');
    try {
      const result = await action();
      if (visit.current === started) onResult(result);
    } catch {
      if (visit.current === started) setError('Die Verarbeitung ist fehlgeschlagen. Bitte versuche es noch einmal.');
    } finally {
      if (visit.current === started) setBusy(false);
    }
  }

  function backToCorners() {
    visit.current++;
    setPage(null);
    setBusy(false);
    setError('');
  }

  async function onPhoto(photo: RgbaImage) {
    let found: Quad | null = null;
    try {
      found = await detectPage({ ...photo, data: photo.data.slice() });
    } catch {
      // The corners can still be set by hand
    }
    setShot({ photo, corners: found ?? defaultCorners(photo), detected: found !== null });
  }

  function reset() {
    backToCorners();
    setShot(null);
  }

  useBackNavigation(!shot ? 0 : !page ? 1 : 2, (depth) => (depth === 0 ? reset() : backToCorners()));

  function onMode(next: ColorMode) {
    void work(() => changeColorMode(next), (result) => {
      setPage(result);
      setMode(next);
      try {
        localStorage.setItem(MODE_KEY, next);
      } catch {
        // Only the preference gets lost
      }
    });
  }

  return (
    <>
      <WhatsNew />
      {error && (
        <p role="alert" className="toast">
          {error}
        </p>
      )}
      {!shot ? (
        <CameraScreen onPhoto={onPhoto} />
      ) : !page ? (
        <CornerScreen
          {...shot}
          busy={busy}
          onChange={(corners) => setShot({ ...shot, corners })}
          onRotate={() =>
            setShot({
              ...shot,
              photo: rotateClockwise(shot.photo),
              corners: rotateCorners(shot.corners, shot.photo.height),
            })
          }
          onRetake={reset}
          onDone={() => void work(() => processPage(shot.photo, shot.corners, mode), setPage)}
        />
      ) : (
        <ResultScreen page={page} mode={mode} busy={busy} onMode={onMode} onCorners={backToCorners} onNext={reset} />
      )}
    </>
  );
}
