import type { Quad } from '../dewarp/geometry';
import type { Crop } from '../scan/crop';
import type { ColorMode } from '../scan/enhance';

export interface StoredDocument {
  id: string;
  name: string;
  /** Timestamps in milliseconds. */
  created: number;
  updated: number;
  /** In reading order. */
  pageIds: string[];
}

export interface StoredPage {
  id: string;
  /** Kept as JPEG, so that corners and color mode can be changed later. */
  photo: Blob;
  corners: Quad;
  mode: ColorMode;
  /** Missing or null if the page is not cropped. */
  crop?: Crop | null;
  /** Finished page as JPEG, already cropped. */
  image: Blob;
  width: number;
  height: number;
  curved: boolean;
  thumbnail: Blob;
}

export interface DocumentSummary extends StoredDocument {
  thumbnail: Blob | null;
}

let database: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const opening = indexedDB.open('scanner', 1);
    opening.onupgradeneeded = () => {
      opening.result.createObjectStore('documents', { keyPath: 'id' });
      opening.result.createObjectStore('pages', { keyPath: 'id' });
    };
    opening.onsuccess = () => {
      // The browser can close the connection; the next call opens it again
      opening.result.onclose = () => (database = null);
      resolve(opening.result);
    };
    opening.onerror = () => {
      database = null;
      reject(opening.error);
    };
  });
  return database;
}

const result = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/** Runs the action in one transaction: either all of its changes are stored or none. */
async function transaction<T>(
  mode: IDBTransactionMode,
  action: (documents: IDBObjectStore, pages: IDBObjectStore) => Promise<T>,
): Promise<T> {
  const tx = (await open()).transaction(['documents', 'pages'], mode);
  const done = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
  // Handled below, or replaced by the error of the action
  done.catch(() => {});
  let value: T;
  try {
    value = await action(tx.objectStore('documents'), tx.objectStore('pages'));
  } catch (error) {
    try {
      tx.abort();
    } catch {
      // Already aborted
    }
    throw error;
  }
  await done;
  return value;
}

async function getDocument(documents: IDBObjectStore, id: string): Promise<StoredDocument> {
  const document = await result<StoredDocument | undefined>(documents.get(id));
  if (!document) throw new Error('Document not found');
  return document;
}

/** Last changed document first. */
export function listDocuments(): Promise<DocumentSummary[]> {
  return transaction('readonly', async (documents, pages) => {
    const all = await result<StoredDocument[]>(documents.getAll());
    all.sort((a, b) => b.updated - a.updated);
    return Promise.all(
      all.map(async (d) => {
        const first = d.pageIds.length ? await result<StoredPage | undefined>(pages.get(d.pageIds[0])) : undefined;
        return { ...d, thumbnail: first?.thumbnail ?? null };
      }),
    );
  });
}

export function loadDocument(id: string): Promise<{ document: StoredDocument; pages: StoredPage[] }> {
  return transaction('readonly', async (documents, pages) => {
    const document = await getDocument(documents, id);
    return { document, pages: await Promise.all(document.pageIds.map((p) => result<StoredPage>(pages.get(p)))) };
  });
}

/** Adds the page at the end or replaces the one with the same id. Creates the document with its first page. */
export function savePage(documentId: string, page: StoredPage, now = new Date()): Promise<void> {
  return transaction('readwrite', async (documents, pages) => {
    const document = (await result<StoredDocument | undefined>(documents.get(documentId))) ?? {
      id: documentId,
      name: suggestName(now),
      created: now.getTime(),
      updated: 0,
      pageIds: [],
    };
    document.updated = now.getTime();
    if (!document.pageIds.includes(page.id)) document.pageIds.push(page.id);
    documents.put(document);
    pages.put(page);
  });
}

export function renameDocument(id: string, name: string): Promise<void> {
  return transaction('readwrite', async (documents) => {
    documents.put({ ...(await getDocument(documents, id)), name });
  });
}

export function deleteDocument(id: string): Promise<void> {
  return transaction('readwrite', async (documents, pages) => {
    for (const page of (await getDocument(documents, id)).pageIds) pages.delete(page);
    documents.delete(id);
  });
}

export function deletePage(documentId: string, pageId: string): Promise<void> {
  return transaction('readwrite', async (documents, pages) => {
    const document = await getDocument(documents, documentId);
    documents.put({ ...document, updated: Date.now(), pageIds: document.pageIds.filter((p) => p !== pageId) });
    pages.delete(pageId);
  });
}

/** Swaps the page with its neighbor: -1 moves it forward, 1 backward. */
export function movePage(documentId: string, pageId: string, step: -1 | 1): Promise<void> {
  return transaction('readwrite', async (documents) => {
    const document = await getDocument(documents, documentId);
    const ids = document.pageIds;
    const from = ids.indexOf(pageId);
    const to = from + step;
    if (from < 0 || to < 0 || to >= ids.length) return;
    [ids[from], ids[to]] = [ids[to], ids[from]];
    documents.put({ ...document, updated: Date.now() });
  });
}

export function suggestName(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `Scan ${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())} ${two(date.getHours())}-${two(date.getMinutes())}`;
}
