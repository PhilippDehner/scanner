import { useEffect, useState } from 'react';
import { listDocuments, type DocumentSummary } from '../documents/storage';
import BlobImage from './BlobImage';
import PhotoPicker from './PhotoPicker';

interface Props {
  /** Chosen photos are being opened. */
  busy: boolean;
  onOpen: (id: string) => void;
  onNew: () => void;
  onPhotos: (files: File[]) => void;
  onSettings: () => void;
}

export const pageCount = (n: number) => (n === 1 ? '1 Seite' : `${n} Seiten`);

export default function HomeScreen({ busy, onOpen, onNew, onPhotos, onSettings }: Props) {
  const [documents, setDocuments] = useState<DocumentSummary[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    listDocuments().then(
      (list) => active && setDocuments(list),
      () => active && setError(true),
    );
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="screen">
      <header className="bar">
        <h1>Scanner</h1>
        <button disabled={busy} onClick={onSettings}>Einstellungen</button>
      </header>
      {error && <p role="alert">Die Dokumente konnten nicht geladen werden.</p>}
      <div className="scroll">
        {documents?.length === 0 && <p className="hint">Noch keine Dokumente. Nimm die erste Seite auf oder wähle Bilder aus.</p>}
        <ul className="documents">
          {documents?.map((d) => (
            <li key={d.id}>
              <button disabled={busy} onClick={() => onOpen(d.id)}>
                <span className="thumbnail">{d.thumbnail && <BlobImage blob={d.thumbnail} alt="" />}</span>
                <span>
                  <strong>{d.name}</strong>
                  <small>
                    {pageCount(d.pageIds.length)} · {new Date(d.updated).toLocaleDateString('de-DE')}
                  </small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="controls main">
        <PhotoPicker label="Bilder auswählen" multiple disabled={busy} onPick={onPhotos} />
        <button className="primary" disabled={busy} onClick={onNew}>
          Neues Dokument
        </button>
      </div>
    </main>
  );
}
