import { useRef, useState } from 'react';
import { useBackNavigation } from './backNavigation';
import BusyNote from './components/BusyNote';
import CameraScreen from './components/CameraScreen';
import CornerScreen from './components/CornerScreen';
import CropScreen from './components/CropScreen';
import DocumentScreen from './components/DocumentScreen';
import HomeScreen from './components/HomeScreen';
import { WhatsNew } from './components/ReleaseNotes';
import LinesScreen from './components/LinesScreen';
import ResultScreen from './components/ResultScreen';
import SettingsScreen from './components/SettingsScreen';
import type { RgbaImage } from './dewarp/dewarp';
import type { Quad } from './dewarp/geometry';
import type { Trace } from './dewarp/traces';
import { savePage, type StoredPage } from './documents/storage';
import { detectPage, renderPage } from './scan/client';
import { cropImage, type Crop } from './scan/crop';
import type { ColorMode } from './scan/enhance';
import { decodePhoto, defaultCorners, encodeJpeg, rotateClockwise, rotateCorners } from './scan/photo';
import { loadSettings, storeSettings, type Settings } from './settings';

/** Where the page is saved. The document may not exist yet. */
interface Target {
  documentId: string;
  pageId: string;
  /** True if the page is already part of the document. */
  existing: boolean;
  /** Position in the document, starting at 1. */
  number: number;
  mode: ColorMode;
}

type Screen =
  | { name: 'home' }
  | { name: 'settings' }
  | { name: 'document'; id: string }
  | { name: 'camera'; target: Target }
  | { name: 'corners' }
  | { name: 'result' }
  | { name: 'crop' }
  | { name: 'lines' };

/** Photos that the user has chosen together. They are checked one after the other. */
interface Batch {
  files: File[];
  /** Photo that is being checked. */
  index: number;
}

/** Page that is being edited; nothing is stored before the user confirms. */
interface Draft {
  target: Target;
  /** Null if the photo was taken with the camera or is already stored. */
  batch: Batch | null;
  photo: RgbaImage;
  /** Stored photo, as long as it matches the pixels. Avoids encoding it again. */
  photoFile: Blob | null;
  corners: Quad;
  detected: boolean;
  mode: ColorMode;
  /** Finished page, already cropped. */
  page: { image: RgbaImage; curved: boolean } | null;
  /** Finished page without the crop. Null if it has to be rendered again. */
  uncropped: RgbaImage | null;
  crop: Crop | null;
  /** Detected lines. Null if they have to be detected again, as they are not stored. */
  traces: Trace[] | null;
  changed: boolean;
}

const morePhotos = ({ batch }: Draft) => batch !== null && batch.index + 1 < batch.files.length;

/** Screens that show the draft. */
const isEditing = ({ name }: Screen) => name === 'corners' || name === 'result' || name === 'crop' || name === 'lines';

const HOME: Screen = { name: 'home' };
const PROCESSING_FAILED = 'Die Verarbeitung ist fehlgeschlagen. Bitte versuche es noch einmal.';
const SAVING_FAILED = 'Die Seite konnte nicht gespeichert werden. Eventuell ist der Speicher voll.';
const READING_FAILED = 'Die ausgewählten Bilder konnten nicht gelesen werden.';
const OPENING_FAILED = 'Die Seite konnte nicht geöffnet werden.';

export default function App() {
  // Screens from the start to the current one; the back button removes the last one
  const [stack, setStack] = useState<Screen[]>([HOME]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [settings, setSettings] = useState(loadSettings);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const screen = stack[stack.length - 1];

  // Changes when the user leaves a screen, so that late results are dropped
  const visit = useRef(0);

  function show(next: Screen[]) {
    visit.current++;
    setBusy(false);
    setError('');
    setStack(next);
  }

  const push = (next: Screen) => show([...stack, next]);

  /** Asks before changes to a stored page or further chosen photos get lost. Returns false if the user wants to stay. */
  function goBack(depth = stack.length - 2): boolean {
    const editing = screen.name !== 'camera' && draft?.target.existing && draft.changed;
    if (editing && stack[depth].name === 'document' && !confirm('Änderungen an dieser Seite verwerfen?')) return false;
    if (draft && morePhotos(draft) && isEditing(screen) && !isEditing(stack[depth])) {
      const left = draft.batch!.files.length - draft.batch!.index;
      if (!confirm(`Auswahl abbrechen? ${left} Bilder sind noch nicht gespeichert.`)) return false;
    }
    show(stack.slice(0, depth + 1));
    return true;
  }
  const back = () => void goBack();

  useBackNavigation(stack.length - 1, goBack);

  async function work<T>(action: () => Promise<T>, onResult: (result: T) => void, message: string) {
    const started = visit.current;
    setBusy(true);
    setError('');
    try {
      const result = await action();
      if (visit.current === started) onResult(result);
    } catch {
      if (visit.current === started) setError(message);
    } finally {
      if (visit.current === started) setBusy(false);
    }
  }

  const newTarget = (documentId: string, number: number, mode: ColorMode): Target => ({
    documentId,
    pageId: crypto.randomUUID(),
    existing: false,
    number,
    mode,
  });
  const newPage = (...args: Parameters<typeof newTarget>): Screen => ({ name: 'camera', target: newTarget(...args) });

  async function onPhoto(target: Target, photo: RgbaImage, batch: Batch | null = null, before = stack) {
    const started = visit.current;
    let found: Quad | null = null;
    try {
      found = await detectPage({ ...photo, data: photo.data.slice() });
    } catch {
      // The corners can still be set by hand
    }
    if (visit.current !== started) return;
    setDraft({
      target,
      batch,
      photo,
      photoFile: null,
      corners: found ?? defaultCorners(photo),
      detected: found !== null,
      mode: target.mode,
      page: null,
      uncropped: null,
      crop: null,
      traces: null,
      changed: true,
    });
    show([...before, { name: 'corners' }]);
  }

  /** Opens the first readable photo from the index on. Fails if there is none. */
  async function onFiles(target: Target, { files, index }: Batch, before = stack) {
    const started = visit.current;
    for (let i = index; i < files.length; i++) {
      let photo: RgbaImage;
      try {
        photo = await decodePhoto(files[i]);
      } catch {
        if (visit.current !== started) return;
        continue;
      }
      if (visit.current !== started) return;
      await onPhoto(target, photo, { files, index: i }, before);
      // Unless the user has left during the detection
      if (i > index && visit.current === started + 1) setError('Nicht lesbare Bilder wurden übersprungen.');
      return;
    }
    throw new Error('No readable photo');
  }

  /** Leaves the current photo and opens the next chosen one. */
  function nextPhoto(target: Target, { files, index }: Batch, before: Screen[]) {
    show(before);
    void work(() => onFiles(target, { files, index: index + 1 }, before), () => {}, READING_FAILED);
  }

  function openPage(documentId: string, stored: StoredPage, number: number) {
    const { photo: photoFile, corners, mode, curved, crop = null } = stored;
    void work(
      () => Promise.all([decodePhoto(photoFile), decodePhoto(stored.image)]),
      ([photo, image]) => {
        const target = { documentId, pageId: stored.id, existing: true, number, mode };
        setDraft({
          target,
          batch: null,
          photo,
          photoFile,
          corners,
          detected: true,
          mode,
          page: { image, curved },
          uncropped: crop ? null : image,
          crop,
          traces: null,
          changed: false,
        });
        push({ name: 'result' });
      },
      OPENING_FAILED,
    );
  }

  function render(d: Draft, mode: ColorMode, onDone?: () => void) {
    void work(
      () => renderPage(d.photo, d.corners, mode),
      ({ image, curved, traces }) => {
        setDraft({
          ...d,
          mode,
          page: { image: cropImage(image, d.crop), curved },
          uncropped: image,
          traces,
          changed: true,
        });
        onDone?.();
      },
      PROCESSING_FAILED,
    );
  }

  /** Opens a screen that needs more than what is stored with the page. */
  function openDetails(d: Draft, name: 'crop' | 'lines') {
    if (name === 'crop' ? d.uncropped : d.traces) {
      push({ name });
      return;
    }
    void work(
      () => renderPage(d.photo, d.corners, d.mode),
      ({ image, traces }) => {
        setDraft({ ...d, uncropped: image, traces });
        push({ name });
      },
      PROCESSING_FAILED,
    );
  }

  function applyCrop(d: Draft, crop: Crop | null) {
    setDraft({ ...d, crop, page: { ...d.page!, image: cropImage(d.uncropped!, crop) }, changed: true });
    show(stack.slice(0, -1));
  }

  function save(d: Draft, onSaved: () => void) {
    void work(
      async () => {
        const { image, curved } = d.page!;
        await savePage(d.target.documentId, {
          id: d.target.pageId,
          photo: d.photoFile ?? (await encodeJpeg(d.photo)),
          corners: d.corners,
          mode: d.mode,
          crop: d.crop,
          image: await encodeJpeg(image),
          width: image.width,
          height: image.height,
          curved,
          thumbnail: await encodeJpeg(image, 400),
        });
        // The answer does not matter here, the settings show the state
        navigator.storage?.persist?.().catch(() => {});
      },
      () => {
        setDraft(null);
        onSaved();
      },
      SAVING_FAILED,
    );
  }

  /** Back to an earlier step, no matter whether the user came from there. */
  function returnToCorners() {
    show(stack.at(-2)?.name === 'corners' ? stack.slice(0, -1) : [...stack.slice(0, -1), { name: 'corners' }]);
  }

  function retake(target: Target) {
    show([...stack.filter((s) => s.name === 'home' || s.name === 'document'), { name: 'camera', target }]);
  }

  function changeSettings(next: Settings) {
    setSettings(next);
    storeSettings(next);
  }

  function content() {
    switch (screen.name) {
      case 'home':
        return (
          <HomeScreen
            busy={busy}
            onOpen={(id) => push({ name: 'document', id })}
            onNew={() => push(newPage(crypto.randomUUID(), 1, settings.colorMode))}
            onPhotos={(files) => {
              const target = newTarget(crypto.randomUUID(), 1, settings.colorMode);
              void work(() => onFiles(target, { files, index: 0 }), () => {}, READING_FAILED);
            }}
            onSettings={() => push({ name: 'settings' })}
          />
        );
      case 'settings':
        return <SettingsScreen settings={settings} onChange={changeSettings} onBack={back} />;
      case 'document':
        return (
          <DocumentScreen
            id={screen.id}
            defaultFormat={settings.exportFormat}
            busy={busy}
            onAdd={(last, number) => push(newPage(screen.id, number, last?.mode ?? settings.colorMode))}
            onOpenPage={(page, number) => openPage(screen.id, page, number)}
            onBack={back}
            onDeleted={() => show([HOME])}
          />
        );
      case 'camera':
        return (
          <CameraScreen
            title={`Seite ${screen.target.number}${screen.target.existing ? ' neu' : ''} aufnehmen`}
            multiple={!screen.target.existing}
            onPhoto={(photo) => onPhoto(screen.target, photo)}
            onFiles={(files) => onFiles(screen.target, { files, index: 0 })}
            onBack={back}
          />
        );
      case 'corners': {
        const d = draft!;
        return (
          <CornerScreen
            title={
              d.batch && d.batch.files.length > 1
                ? `Rahmen prüfen (${d.batch.index + 1}/${d.batch.files.length})`
                : 'Rahmen prüfen'
            }
            photo={d.photo}
            corners={d.corners}
            detected={d.detected}
            busy={busy}
            // The crop belongs to the page as it was straightened before
            onChange={(corners) => setDraft({ ...d, corners, crop: null, changed: true })}
            onRotate={() =>
              setDraft({
                ...d,
                photo: rotateClockwise(d.photo),
                photoFile: null,
                corners: rotateCorners(d.corners, d.photo.height),
                crop: null,
                changed: true,
              })
            }
            onBack={back}
            onRetake={() => retake(d.target)}
            onSkip={
              morePhotos(d)
                ? () => nextPhoto(d.target, d.batch!, stack.filter((s) => s.name === 'home' || s.name === 'document'))
                : undefined
            }
            onDone={() => render(d, d.mode, () => push({ name: 'result' }))}
          />
        );
      }
      case 'result': {
        const d = draft!;
        const document: Screen = { name: 'document', id: d.target.documentId };
        const next = [d.target.documentId, d.target.number + 1, d.mode] as const;
        return (
          <ResultScreen
            title={`Seite ${d.target.number}`}
            image={d.page!.image}
            curved={d.page!.curved}
            mode={d.mode}
            busy={busy}
            existing={d.target.existing}
            changed={d.changed}
            onBack={back}
            onMode={(mode) => render(d, mode)}
            onCorners={returnToCorners}
            onCrop={() => openDetails(d, 'crop')}
            onLines={settings.linesButton === 'on' ? () => openDetails(d, 'lines') : undefined}
            onRetake={() => retake({ ...d.target, mode: d.mode })}
            morePhotos={morePhotos(d)}
            onSave={() => save(d, () => show([HOME, document]))}
            onSaveAndNext={() =>
              save(d, () =>
                morePhotos(d)
                  ? nextPhoto(newTarget(...next), d.batch!, [HOME, document])
                  : show([HOME, document, newPage(...next)]),
              )
            }
          />
        );
      }
      case 'crop': {
        const d = draft!;
        return <CropScreen image={d.uncropped!} crop={d.crop} onBack={back} onDone={(crop) => applyCrop(d, crop)} />;
      }
      case 'lines': {
        const d = draft!;
        return (
          <LinesScreen photo={d.photo} corners={d.corners} traces={d.traces!} onBack={back} />
        );
      }
    }
  }

  return (
    <>
      <WhatsNew />
      {error && (
        <p role="alert" className="toast">
          {error}
        </p>
      )}
      {content()}
      {busy && <BusyNote />}
    </>
  );
}
