import { useEffect, useRef, useState } from 'react';
import { CHANGELOG, changesSince, type ChangelogEntry } from '../changelog';

const KEY = 'scanner:lastSeenVersion';

function readLastSeen(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function writeLastSeen() {
  try {
    localStorage.setItem(KEY, __APP_VERSION__);
  } catch {
    // Storage full or blocked: the notes appear again next time
  }
}

const formatDate = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('de-DE');

function ReleaseNotesDialog({ entries, title, onClose }: { entries: ChangelogEntry[]; title: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    if (!element.open) element.showModal();
    // Focusing the button at the end would otherwise scroll past the beginning
    element.scrollTop = 0;
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby="release-notes-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && dialog.current!.close()}
    >
      <div className="notes">
        <h2 id="release-notes-title">{title}</h2>
        {entries.map((e) => (
          <section key={e.version}>
            <h3>
              Version {e.version} <small>· {formatDate(e.date)}</small>
            </h3>
            <ul>
              {e.changes.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </section>
        ))}
        <button className="primary" onClick={() => dialog.current!.close()}>
          Schließen
        </button>
      </div>
    </dialog>
  );
}

/** Shown once when a version is opened for the first time, also to new users. */
export function WhatsNew() {
  const [entries, setEntries] = useState(() => changesSince(readLastSeen()));
  if (entries.length === 0) return null;
  return (
    <ReleaseNotesDialog
      entries={entries}
      title="Neu in Scanner"
      onClose={() => {
        writeLastSeen();
        setEntries([]);
      }}
    />
  );
}

/** Version number that opens all release notes. */
export function VersionButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="version" onClick={() => setOpen(true)}>
        Version {__APP_VERSION__}
      </button>
      {open && <ReleaseNotesDialog entries={CHANGELOG} title="Neuigkeiten" onClose={() => setOpen(false)} />}
    </>
  );
}
