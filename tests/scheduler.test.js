import { describe, expect, test } from 'bun:test';
import { createScheduler } from '../src/search/scheduler.js';

const tick = () => new Promise(resolve => setTimeout(resolve, 0));

describe('createScheduler', () => {
  test('spaces request starts and applies updated spacing', async () => {
    const starts = [];
    const scheduler = createScheduler({ spacingMs: 20, fetchImpl: async () => {
      starts.push(Date.now());
      return new Response('{}');
    } });
    await Promise.all([scheduler.search(new Blob(['a'])), scheduler.search(new Blob(['b']))]);
    expect(starts).toHaveLength(2);
    expect(starts[1] - starts[0]).toBeGreaterThanOrEqual(15);
    scheduler.setSpacing(0);
  });

  test('shares a 429 Retry-After cooldown across callers', async () => {
    const starts = [];
    let calls = 0;
    const scheduler = createScheduler({ spacingMs: 0, random: () => 0, fetchImpl: async () => {
      starts.push(Date.now());
      calls++;
      if (calls === 1) return new Response('', { status: 429, headers: { 'Retry-After': '0.025' } });
      return new Response('{}');
    } });
    const first = scheduler.search(new Blob(['a']));
    await tick();
    const second = scheduler.search(new Blob(['b']));
    await Promise.all([first, second]);
    expect(starts.length).toBeGreaterThanOrEqual(3);
    expect(starts[2] - starts[0]).toBeGreaterThanOrEqual(900);
  });

  test('retries transient server/network failures a bounded number of times', async () => {
    let attempts = 0;
    const scheduler = createScheduler({ spacingMs: 0, random: () => 0, fetchImpl: async () => {
      attempts++;
      return new Response('', { status: 503 });
    } });
    const response = await scheduler.search(new Blob(['x']));
    expect(response.status).toBe(503);
    expect(attempts).toBe(4);
  }, 15_000);

  test('cancels while waiting and stop prevents future dispatch', async () => {
    let calls = 0;
    const scheduler = createScheduler({ spacingMs: 10_000, fetchImpl: async () => {
      calls++;
      return new Response('{}');
    } });
    await scheduler.search(new Blob(['first']));
    const controller = new AbortController();
    const waiting = scheduler.search(new Blob(['second']), { signal: controller.signal });
    controller.abort();
    await expect(waiting).rejects.toMatchObject({ name: 'AbortError' });
    scheduler.stop();
    await expect(scheduler.search(new Blob(['third']))).rejects.toMatchObject({ name: 'AbortError' });
    expect(calls).toBe(1);
  });

  test('does not retry ordinary client errors', async () => {
    let attempts = 0;
    const scheduler = createScheduler({ spacingMs: 0, fetchImpl: async () => {
      attempts++;
      return new Response('', { status: 400 });
    } });
    expect((await scheduler.search(new Blob(['x']))).status).toBe(400);
    expect(attempts).toBe(1);
  });
});
