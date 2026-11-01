const DEFAULT_RETRY_AFTER_MS = 30_000;
const MAX_RETRY_AFTER_MS = 120_000;
const MAX_RETRIES = 3;

function abortError() {
  return new DOMException('The operation was aborted', 'AbortError');
}

function retryAfterMs(response, now) {
  const value = response.headers?.get?.('Retry-After');
  if (!value) return DEFAULT_RETRY_AFTER_MS;
  const seconds = Number(value);
  const parsed = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(value) - now;
  return Number.isFinite(parsed)
    ? Math.max(1_000, Math.min(MAX_RETRY_AFTER_MS, parsed))
    : DEFAULT_RETRY_AFTER_MS;
}

export function createScheduler({
  spacingMs = 10_000,
  fetchImpl = globalThis.fetch,
  now = Date.now,
  random = Math.random,
} = {}) {
  if (typeof fetchImpl !== 'function') throw new TypeError('fetchImpl must be a function');
  let spacing = Math.max(0, Number(spacingMs) || 0);
  let nextStart = 0;
  let cooldownUntil = 0;
  let stopped = false;
  let gate = Promise.resolve();
  const waiters = new Set();
  const activeControllers = new Set();

  function wait(ms, signal) {
    if (signal?.aborted || stopped) return Promise.reject(abortError());
    return new Promise((resolve, reject) => {
      const finish = (error) => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        waiters.delete(onStop);
        error ? reject(error) : resolve();
      };
      const onAbort = () => finish(abortError());
      const onStop = () => finish(abortError());
      const timer = setTimeout(() => finish(), Math.max(0, ms));
      waiters.add(onStop);
      signal?.addEventListener('abort', onAbort, { once: true });
    });
  }

  async function dispatch(blob, signal, endpoint) {
    const previous = gate;
    let release;
    gate = new Promise(resolve => { release = resolve; });
    await previous;
    let controller;
    let onAbort;
    let request;
    try {
      while (true) {
        if (stopped || signal?.aborted) throw abortError();
        const delay = Math.max(0, nextStart - now(), cooldownUntil - now());
        if (delay) {
          await wait(delay, signal);
          continue;
        }
        nextStart = now() + spacing;
        controller = new AbortController();
        onAbort = () => controller.abort();
        signal?.addEventListener('abort', onAbort, { once: true });
        activeControllers.add(controller);
        request = fetchImpl(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': blob.type || 'application/octet-stream' },
          body: blob,
          signal: controller.signal,
        });
        break;
      }
    } finally {
      release();
    }
    try {
      return await request;
    } finally {
      activeControllers.delete(controller);
      signal?.removeEventListener('abort', onAbort);
    }
  }

  async function search(blob, { signal, endpoint } = {}) {
    for (let attempt = 0; ; attempt++) {
      if (stopped || signal?.aborted) throw abortError();
      try {
        const response = await dispatch(blob, signal, endpoint);
        if (response.status === 429) {
          const delay = retryAfterMs(response, now()) + Math.floor(random() * 1_200);
          cooldownUntil = Math.max(cooldownUntil, now() + delay);
          if (attempt >= MAX_RETRIES) return response;
          await wait(delay, signal);
          continue;
        }
        if (response.status >= 500 && attempt < MAX_RETRIES) {
          await wait(Math.min(30_000, 1_500 * 2 ** attempt) + Math.floor(random() * 1_200), signal);
          continue;
        }
        return response;
      } catch (error) {
        if (stopped || signal?.aborted || error?.name === 'AbortError') throw abortError();
        if (attempt >= MAX_RETRIES) throw error;
        await wait(Math.min(30_000, 1_500 * 2 ** attempt) + Math.floor(random() * 1_200), signal);
      }
    }
  }

  return {
    search,
    stop() {
      stopped = true;
      for (const cancel of [...waiters]) cancel();
      for (const controller of activeControllers) controller.abort();
    },
    resume() {
      stopped = false;
    },
    cooldownRemaining() {
      return Math.max(0, cooldownUntil - now());
    },
    setSpacing(ms) {
      const value = Number(ms);
      if (!Number.isFinite(value) || value < 0) throw new RangeError('spacing must be a non-negative number');
      spacing = value;
    },
  };
}
