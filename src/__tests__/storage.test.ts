import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import {
  deleteDocument,
  deletePage,
  listDocuments,
  loadDocument,
  movePage,
  renameDocument,
  savePage,
  type StoredPage,
} from '../documents/storage';

const page = (id: string, text = id): StoredPage => ({
  id,
  photo: new Blob([`photo ${text}`]),
  corners: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }],
  mode: 'gray',
  image: new Blob([text]),
  width: 10,
  height: 20,
  curved: true,
  thumbnail: new Blob([`small ${text}`]),
});

const order = async (id: string) => (await loadDocument(id)).pages.map((p) => p.id);

afterEach(async () => {
  for (const d of await listDocuments()) await deleteDocument(d.id);
});

describe('document storage', () => {
  it('creates the document with its first page and suggests a name', async () => {
    await savePage('d', page('a'), new Date(2026, 0, 2, 3, 4));
    await savePage('d', page('b'));
    const { document } = await loadDocument('d');
    expect(document.name).toBe('Scan 2026-01-02 03-04');
    expect(document.pageIds).toEqual(['a', 'b']);
  });

  it('replaces a page in its place', async () => {
    await savePage('d', page('a'));
    await savePage('d', page('b'));
    await savePage('d', page('a', 'new'));
    const { pages } = await loadDocument('d');
    expect(pages.map((p) => p.id)).toEqual(['a', 'b']);
    expect(await pages[0].image.text()).toBe('new');
  });

  it('moves pages only within the document', async () => {
    for (const id of ['a', 'b', 'c']) await savePage('d', page(id));
    await movePage('d', 'c', -1);
    expect(await order('d')).toEqual(['a', 'c', 'b']);
    await movePage('d', 'a', -1);
    await movePage('d', 'b', 1);
    expect(await order('d')).toEqual(['a', 'c', 'b']);
  });

  it('renames documents and deletes pages', async () => {
    await savePage('d', page('a'));
    await savePage('d', page('b'));
    await renameDocument('d', 'Sonate');
    await deletePage('d', 'a');
    expect((await loadDocument('d')).document.name).toBe('Sonate');
    expect(await order('d')).toEqual(['b']);
  });

  it('lists the last changed document first, with its first page', async () => {
    await savePage('old', page('a'), new Date(2026, 0, 1));
    await savePage('new', page('b'), new Date(2026, 0, 2));
    const list = await listDocuments();
    expect(list.map((d) => d.id)).toEqual(['new', 'old']);
    expect(await list[1].thumbnail!.text()).toBe('small a');
  });

  it('deletes a document but no other one', async () => {
    await savePage('d', page('a'));
    await savePage('e', page('b'));
    await deleteDocument('d');
    await expect(loadDocument('d')).rejects.toThrow();
    expect(await order('e')).toEqual(['b']);
  });
});
