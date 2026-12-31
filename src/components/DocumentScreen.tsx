import { useEffect, useState } from 'react';
import {
  canShareFiles,
  createFiles,
  download,
  EXPORT_FORMATS,
  FORMAT_NAMES,
  share,
  type ExportFormat,
} from '../documents/export';
import {
  deleteDocument,
  deletePage,
  loadDocument,
  movePage,
  renameDocument,
  type StoredDocument,
  type StoredPage,
} from '../documents/storage';
import BlobImage from './BlobImage';
import Choice from './Choice';

interface Props {
  id: string;
  defaultFormat: ExportFormat;
  /** The page is being opened. */
  busy: boolean;
  /** Gets the last page, whose color mode is used for the next one. */
  onAdd: (last: StoredPage | undefined) => void;
  onOpenPage: (page: StoredPage) => void;
  onClose: () => void;
}

export default function DocumentScreen({ id, defaultFormat, busy: opening, onAdd, onOpenPage, onClose }: Props) {
  const [content, setContent] = useState<{ document: StoredDocument; pages: StoredPage[] } | null>(null);
  const [name, setName] = useState('');
  const [format, setFormat] = useState(defaultFormat);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const busy = opening || working;

  useEffect(() => {
    let active = true;
    loadDocument(id).then(
      (loaded) => {
        if (!active) return;
        setContent(loaded);
        setName(loaded.document.name);
      },
      () => active && setError('Das Dokument konnte nicht geladen werden.'),
    );
    return () => {
      active = false;
    };
  }, [id]);

  async function work(action: () => Promise<void>, message: string) {
    setWorking(true);
    setError('');
    try {
      await action();
    } catch {
      setError(message);
    } finally {
      setWorking(false);
    }
  }

  function rename(next: string) {
    setName(next);
    const trimmed = next.trim();
    if (!trimmed || !content) return;
    setContent({ ...content, document: { ...content.document, name: trimmed } });
    renameDocument(id, trimmed).catch(() => setError('Der Name konnte nicht gespeichert werden.'));
  }

  const change = (action: () => Promise<void>) =>
    void work(async () => {
      await action();
      setContent(await loadDocument(id));
    }, 'Die Änderung konnte nicht gespeichert werden.');

  function remove() {
    if (!confirm(`„${content!.document.name}“ mit allen Seiten löschen?`)) return;
    void work(async () => {
      await deleteDocument(id);
      onClose();
    }, 'Das Dokument konnte nicht gelöscht werden.');
  }

  const files = () => createFiles(content!.document.name, content!.pages, format);
  const pages = content?.pages ?? [];

  return (
    <main className="screen">
      <header className="bar">
        <input
          aria-label="Name des Dokuments"
          value={name}
          disabled={!content}
          onChange={(e) => rename(e.target.value)}
          onBlur={() => content && setName(content.document.name)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
        <button disabled={busy || !content} onClick={remove}>
          Löschen
        </button>
      </header>
      {error && <p role="alert">{error}</p>}
      <div className="scroll">
        {content && pages.length === 0 && <p className="hint">Dieses Dokument hat keine Seiten.</p>}
        <ol className="pages">
          {pages.map((page, i) => (
            <li key={page.id}>
              <button className="thumbnail" disabled={busy} onClick={() => onOpenPage(page)}>
                <BlobImage blob={page.thumbnail} alt={`Seite ${i + 1} bearbeiten`} />
              </button>
              <div className="controls">
                <button
                  aria-label={`Seite ${i + 1} nach vorne`}
                  disabled={busy || i === 0}
                  onClick={() => change(() => movePage(id, page.id, -1))}
                >
                  ←
                </button>
                <span>{i + 1}</span>
                <button
                  aria-label={`Seite ${i + 1} nach hinten`}
                  disabled={busy || i === pages.length - 1}
                  onClick={() => change(() => movePage(id, page.id, 1))}
                >
                  →
                </button>
                <button
                  aria-label={`Seite ${i + 1} löschen`}
                  disabled={busy}
                  onClick={() => confirm(`Seite ${i + 1} löschen?`) && change(() => deletePage(id, page.id))}
                >
                  ✕
                </button>
              </div>
            </li>
          ))}
        </ol>
      </div>
      {pages.length > 0 && (
        <div className="controls">
          <Choice label="Exportformat" options={EXPORT_FORMATS} names={FORMAT_NAMES} value={format} onChange={setFormat} />
          {canShareFiles() && (
            <button
              disabled={busy}
              onClick={() =>
                void work(() => share(files()), 'Das Teilen ist nicht möglich, eventuell sind es zu viele Seiten. Nutze „Speichern“.')
              }
            >
              Teilen
            </button>
          )}
          <button
            disabled={busy}
            onClick={() => void work(() => download(files()), 'Das Dokument konnte nicht gespeichert werden.')}
          >
            Speichern
          </button>
        </div>
      )}
      <div className="controls">
        <button className="primary" disabled={busy || !content} onClick={() => onAdd(pages.at(-1))}>
          Seite aufnehmen
        </button>
      </div>
    </main>
  );
}
