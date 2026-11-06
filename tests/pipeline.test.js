import { describe, expect, test } from 'bun:test';
import { runSearchPipeline } from '../src/search/pipeline.js';

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

describe('runSearchPipeline', () => {
  test('prepares the next image during an API request while preserving search order and bounded lookahead', async () => {
    const firstSearchStarted = deferred();
    const releaseFirstSearch = deferred();
    const secondPrepared = deferred();
    const prepareStarted = [];
    const searchStarted = [];
    const items = [{ id: 'one' }, { id: 'two' }, { id: 'three' }];

    const run = runSearchPipeline(items, {
      workerCount: 1,
      prepare: async item => {
        prepareStarted.push(item.id);
        if (item.id === 'two') secondPrepared.resolve();
        return new Blob([item.id]);
      },
      search: async item => {
        searchStarted.push(item.id);
        if (item.id === 'one') {
          firstSearchStarted.resolve();
          await releaseFirstSearch.promise;
        }
      },
    });

    await firstSearchStarted.promise;
    await secondPrepared.promise;
    expect(prepareStarted).toEqual(['one', 'two']);
    expect(searchStarted).toEqual(['one']);
    releaseFirstSearch.resolve();
    await run;
    expect(prepareStarted).toEqual(['one', 'two', 'three']);
    expect(searchStarted).toEqual(['one', 'two', 'three']);
  });

  test('keeps preprocessing and API failures item-local and continues the batch', async () => {
    const searched = [];
    const states = new Map();
    const prepared = [];
    const searchedSettled = [];
    const items = [{ id: 'prepare-fail' }, { id: 'search-fail' }, { id: 'ok' }];

    await runSearchPipeline(items, {
      workerCount: 2,
      prepare: async item => {
        if (item.id === 'prepare-fail') throw new Error('bad image');
        return new Blob([item.id]);
      },
      search: async item => {
        searched.push(item.id);
        if (item.id === 'search-fail') throw new Error('API unavailable');
      },
      onState: (item, state) => states.set(item.id, state),
      onPrepareSettled: (item, result) => prepared.push([item.id, result.ok]),
      onSearchSettled: (item, result) => searchedSettled.push([item.id, result.ok, result.skipped]),
    });

    expect(searched).toEqual(['search-fail', 'ok']);
    expect(states.get('prepare-fail')).toBe('error');
    expect(states.get('search-fail')).toBe('error');
    expect(states.get('ok')).toBe('done');
    expect(prepared).toEqual([['prepare-fail', false], ['search-fail', true], ['ok', true]]);
    expect(searchedSettled.sort((a, b) => a[0].localeCompare(b[0]))).toEqual([
      ['ok', true, false], ['prepare-fail', false, true], ['search-fail', false, false],
    ]);
    expect(items.every(item => !Object.hasOwn(item, 'preparedBlob'))).toBe(true);
  });

  test('aborts preparation and API work and marks all unfinished items stopped', async () => {
    const controller = new AbortController();
    const firstSearchStarted = deferred();
    const secondPrepared = deferred();
    const states = new Map();
    const items = [{ id: 'one' }, { id: 'two' }, { id: 'three' }];

    const run = runSearchPipeline(items, {
      workerCount: 1,
      signal: controller.signal,
      prepare: async item => {
        if (item.id === 'two') secondPrepared.resolve();
        return new Blob([item.id]);
      },
      search: async (_item, _blob, { signal }) => {
        firstSearchStarted.resolve();
        await new Promise((resolve, reject) => {
          signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
        });
      },
      onState: (item, state) => states.set(item.id, state),
    });

    await firstSearchStarted.promise;
    await secondPrepared.promise;
    controller.abort();
    await run;
    expect(items.map(item => states.get(item.id))).toEqual(['stopped', 'stopped', 'stopped']);
  });

  test('settles empty input without invoking either stage', async () => {
    let invoked = false;
    await runSearchPipeline([], {
      workerCount: 1,
      prepare: async () => { invoked = true; },
      search: async () => { invoked = true; },
    });
    expect(invoked).toBe(false);
  });
});
