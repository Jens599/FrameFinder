import { normalizeResponse } from './normalize.js';

export async function searchImage(blob, {
  scheduler,
  signal,
  compress = async value => value,
  ...options
} = {}) {
  if (!scheduler || typeof scheduler.search !== 'function') throw new TypeError('scheduler.search is required');
  if (signal?.aborted) throw new DOMException('The operation was aborted', 'AbortError');
  const upload = await compress(blob, { signal });
  if (signal?.aborted) throw new DOMException('The operation was aborted', 'AbortError');
  return searchPreparedImage(upload, { scheduler, signal, ...options });
}

export async function searchPreparedImage(upload, {
  scheduler,
  signal,
  endpoint = 'https://api.trace.moe/search?anilistInfo&cutBorders',
  timeoutMs = 30_000,
} = {}) {
  if (!scheduler || typeof scheduler.search !== 'function') throw new TypeError('scheduler.search is required');
  if (signal?.aborted) throw new DOMException('The operation was aborted', 'AbortError');
  const controller = new AbortController();
  let timedOut = false;
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  let timer;
  try {
    timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    let response;
    try {
      response = await scheduler.search(upload, { signal: controller.signal, endpoint });
    } catch (error) {
      if (timedOut) throw new Error(`Request timed out after ${timeoutMs}ms`);
      throw error;
    }
    if (response.status === 429) throw new Error('API rate limit exceeded (HTTP 429)');
    if (!response.ok) throw new Error(`API HTTP ${response.status}`);
    let payload;
    try {
      payload = await response.json();
    } catch {
      throw new Error('API returned malformed JSON');
    }
    return { ...normalizeResponse(payload), uploadBytes: upload.size };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
