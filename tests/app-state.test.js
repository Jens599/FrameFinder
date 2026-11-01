import { describe, expect, test } from 'bun:test';
import { createAppState } from '../src/app.js';

function harness({ load = async () => ({ items: [], preferences: {}, interruptedIds: [] }), failSave = false, failDelete = false, failClear = false } = {}) {
  const deleted = [], saved = [], cleared = [], revoked = [];
  const store = { load, saveItem: async item => { if (failSave) throw Error('quota exceeded'); saved.push(item); }, deleteItem: async id => { if (failDelete) throw Error('delete failed'); deleted.push(id); }, clear: async () => { if (failClear) throw Error('clear failed'); cleared.push(true); }, savePreferences: async () => {}, close() {} };
  const app = createAppState({ store, urlApi: { createObjectURL: () => 'blob:restored', revokeObjectURL: value => revoked.push(value) } });
  return { app, deleted, saved, cleared, revoked };
}

describe('application session state', () => {
  test('restores blobs and converts interrupted searches into retryable stopped items', async () => {
    const { app } = harness({ load: async () => ({ items: [{ id: 'a', blob: new Blob(['x']), name: 'frame.png', state: 'interrupted', matches: [] }], preferences: {}, interruptedIds: ['a'] }) });
    await app.restore();
    expect(app.state.items[0]).toMatchObject({ id: 'a', file: app.state.items[0].blob, url: 'blob:restored', state: 'stopped' });
  });
  test('remove and clear revoke owned preview URLs and update in-memory items', async () => {
    const { app, deleted, cleared, revoked } = harness();
    app.state.items = [{ id: 'one', url: 'blob:one' }, { id: 'two', url: 'blob:two' }];
    await app.remove(app.state.items[0]);
    expect(app.state.items.map(item => item.id)).toEqual(['two']); expect(deleted).toEqual(['one']); expect(revoked).toEqual(['blob:one']);
    await app.clear(); expect(app.state.items).toEqual([]); expect(cleared).toHaveLength(1); expect(revoked).toContain('blob:two');
  });
  test('storage failure preserves the in-memory record and exposes a persistent warning', async () => {
    const { app } = harness({ failSave: true }); const item = { id: 'kept', name: 'frame.png' };
    app.state.items.push(item); await app.save(item);
    expect(app.state.items).toContain(item); expect(app.state.warning).toContain('quota exceeded');
  });

  test('failed item deletion keeps the item and preview so saved data cannot silently return after reload', async () => {
    const { app, revoked } = harness({ failDelete: true });
    const item = { id: 'kept', url: 'blob:kept' };
    app.state.items.push(item);
    expect(await app.remove(item)).toBe(false);
    expect(app.state.items).toContain(item);
    expect(revoked).toEqual([]);
    expect(app.state.warning).toContain('delete failed');
  });

  test('failed clear keeps the batch and reports that saved records remain', async () => {
    const { app, revoked } = harness({ failClear: true });
    const item = { id: 'kept', url: 'blob:kept' };
    app.state.items.push(item);
    expect(await app.clear()).toBe(false);
    expect(app.state.items).toContain(item);
    expect(revoked).toEqual([]);
    expect(app.state.warning).toContain('clear failed');
  });
});
