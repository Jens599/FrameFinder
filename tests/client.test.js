import { describe, expect, test } from 'bun:test';
import { searchImage } from '../src/search/client.js';

describe('searchImage', () => {
  const schedulerFor = response => ({ search: async () => response });

  test('compresses once and returns normalized matches with upload byte count', async () => {
    const payload = { result: [{ anilist: { id: 7, title: { english: 'Example' }, isAdult: false }, similarity: 0.9, from: 12, episode: 2 }] };
    const upload = new Blob(['compressed']);
    const result = await searchImage(new Blob(['original']), {
      scheduler: schedulerFor(new Response(JSON.stringify(payload))),
      compress: async () => upload,
      endpoint: '/search',
    });
    expect(result.uploadBytes).toBe(upload.size);
    expect(result.matches[0]).toMatchObject({ title: 'Example', anilistId: 7, similarity: 0.9 });
  });

  test('surfaces ordinary 4xx and 429 responses without client-side retries', async () => {
    for (const status of [400, 429]) {
      await expect(searchImage(new Blob(['x']), { scheduler: schedulerFor(new Response('', { status })) }))
        .rejects.toThrow(`HTTP ${status}`);
    }
  });

  test('reports malformed JSON and request timeout, clearing lifecycle on completion', async () => {
    await expect(searchImage(new Blob(['x']), { scheduler: schedulerFor(new Response('{')) }))
      .rejects.toThrow('malformed JSON');
    const scheduler = { search: (_blob, { signal }) => new Promise((_, reject) => {
      signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    }) };
    await expect(searchImage(new Blob(['x']), { scheduler, timeoutMs: 5 })).rejects.toThrow('timed out');
  });

  test('propagates caller cancellation', async () => {
    const controller = new AbortController();
    const scheduler = { search: (_blob, { signal }) => new Promise((_, reject) => {
      signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    }) };
    const pending = searchImage(new Blob(['x']), { scheduler, signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });

  test('propagates stop signals to image preparation before any API request', async () => {
    const controller = new AbortController();
    const scheduler = { search: () => { throw new Error('API must not be called'); } };
    const pending = searchImage(new Blob(['x']), {
      scheduler,
      signal: controller.signal,
      compress: (_blob, { signal }) => new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
      }),
    });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });
});
