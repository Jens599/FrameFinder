import { describe, expect, test } from 'bun:test';
import { compressImage } from '../src/images/compress.js';

describe('compressImage cancellation', () => {
  test('returns promptly on stop during image decode and closes a bitmap that finishes later', async () => {
    const controller = new AbortController();
    let resolveBitmap;
    let closed = false;
    const pending = compressImage(new Blob(['pixels'], { type: 'image/png' }), {
      documentRef: { createElement: () => { throw new Error('canvas must not be reached'); } },
      createImageBitmapImpl: () => new Promise(resolve => { resolveBitmap = resolve; }),
      signal: controller.signal,
    });
    await Promise.resolve();
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    resolveBitmap({ width: 1, height: 1, close: () => { closed = true; } });
    await Promise.resolve();
    await Promise.resolve();
    expect(closed).toBe(true);
  });
});
