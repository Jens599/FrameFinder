function abortError() {
  return new DOMException('The operation was aborted', 'AbortError');
}

function createQueue() {
  const values = [];
  const waiters = [];
  let closed = false;

  return {
    push(value) {
      if (closed) throw new Error('Cannot push to a closed queue');
      const waiter = waiters.shift();
      if (waiter) waiter(value);
      else values.push(value);
    },
    take() {
      if (values.length) return Promise.resolve(values.shift());
      if (closed) return Promise.resolve(null);
      return new Promise(resolve => waiters.push(resolve));
    },
    close() {
      if (closed) return;
      closed = true;
      for (const waiter of waiters.splice(0)) waiter(null);
    },
  };
}

function createPermitPool(limit) {
  let available = limit;
  const waiters = [];

  const makeRelease = () => {
    let released = false;
    return () => {
      if (released) return;
      released = true;
      let waiter;
      while ((waiter = waiters.shift())) {
        waiter.signal?.removeEventListener('abort', waiter.onAbort);
        if (waiter.signal?.aborted) {
          waiter.reject(abortError());
          continue;
        }
        waiter.resolve(makeRelease());
        return;
      }
      available += 1;
    };
  };

  return {
    acquire(signal) {
      if (signal?.aborted) return Promise.reject(abortError());
      if (available > 0) {
        available -= 1;
        return Promise.resolve(makeRelease());
      }
      return new Promise((resolve, reject) => {
        const waiter = { resolve, reject, signal, onAbort: null };
        waiter.onAbort = () => {
          const index = waiters.indexOf(waiter);
          if (index !== -1) waiters.splice(index, 1);
          signal.removeEventListener('abort', waiter.onAbort);
          reject(abortError());
        };
        waiters.push(waiter);
        signal?.addEventListener('abort', waiter.onAbort, { once: true });
      });
    },
  };
}

export async function runSearchPipeline(items, {
  workerCount = 1,
  signal = new AbortController().signal,
  prepare,
  search,
  onState = () => {},
  onResult = () => {},
  onPrepareSettled = () => {},
  onSearchSettled = () => {},
} = {}) {
  if (!Array.isArray(items)) throw new TypeError('items must be an array');
  if (!Number.isInteger(workerCount) || workerCount < 1) throw new RangeError('workerCount must be a positive integer');
  if (typeof prepare !== 'function') throw new TypeError('prepare must be a function');
  if (typeof search !== 'function') throw new TypeError('search must be a function');
  if (!items.length) return;

  const queue = createQueue();
  const permits = createPermitPool(workerCount + 1);

  const markStopped = async item => {
    await onState(item, 'stopped', 'Stopped · retry available');
    await onPrepareSettled(item, { ok: false, stopped: true });
    await onSearchSettled(item, { ok: false, skipped: true, stopped: true });
  };

  const producer = (async () => {
    let index = 0;
    try {
      for (; index < items.length; index += 1) {
        const item = items[index];
        if (signal.aborted) {
          await markStopped(item);
          continue;
        }

        let release;
        try {
          release = await permits.acquire(signal);
        } catch (error) {
          if (signal.aborted || error.name === 'AbortError') {
            await markStopped(item);
            continue;
          }
          throw error;
        }

        try {
          await onState(item, 'preparing', 'Preparing image…');
          const blob = await prepare(item, { signal });
          if (signal.aborted) throw abortError();
          await onState(item, 'prepared', 'Waiting for API worker…');
          await onPrepareSettled(item, { ok: true });
          queue.push({ item, blob, release });
          release = null;
        } catch (error) {
          release?.();
          const stopped = signal.aborted || error.name === 'AbortError';
          await onState(item, stopped ? 'stopped' : 'error', stopped ? 'Stopped · retry available' : error.message);
          await onPrepareSettled(item, { ok: false, stopped });
          await onSearchSettled(item, { ok: false, skipped: true, stopped });
          if (stopped) {
            index += 1;
            for (; index < items.length; index += 1) await markStopped(items[index]);
            break;
          }
        }
      }
    } finally {
      queue.close();
    }
  })();

  const consumer = async () => {
    while (true) {
      const task = await queue.take();
      if (task === null) return;
      try {
        if (signal.aborted) {
          await onState(task.item, 'stopped', 'Stopped · retry available');
          await onSearchSettled(task.item, { ok: false, skipped: true, stopped: true });
          continue;
        }
        await onState(task.item, 'searching', 'Searching…');
        const result = await search(task.item, task.blob, { signal });
        await onResult(task.item, result);
        await onState(task.item, 'done', task.item.message || 'Search complete');
        await onSearchSettled(task.item, { ok: true, skipped: false });
      } catch (error) {
        const stopped = signal.aborted || error.name === 'AbortError';
        await onState(task.item, stopped ? 'stopped' : 'error', stopped ? 'Stopped · retry available' : error.message);
        await onSearchSettled(task.item, { ok: false, skipped: stopped, stopped });
      } finally {
        task.release();
      }
    }
  };

  await Promise.all([producer, ...Array.from({ length: workerCount }, consumer)]);
}
