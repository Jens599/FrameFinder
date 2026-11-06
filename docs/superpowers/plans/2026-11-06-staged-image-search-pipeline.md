# Staged Image Search Pipeline Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Overlap image preparation with trace.moe searches using a bounded, memory-only producer/consumer pipeline.

**Architecture:** A single producer compresses each target image and enqueues it as soon as it is prepared. Configured API consumers dequeue prepared blobs immediately and pass them to the existing request scheduler. An outstanding-work semaphore limits prepared-but-unfinished blobs to `workerCount + 1`; stop and reload preserve the current retryable-session behavior without persisting compressed data.

**Tech Stack:** Native JavaScript modules, Bun tests, IndexedDB, browser AbortController and DOM progress UI. No new runtime or build dependencies.

## Global Constraints

- Preserve the existing API request spacing, worker limit, cooldown, retry, timeout, ordering, and normalization behavior.
- Preserve the existing compression thresholds and return-original-when-no-compression-needed behavior.
- Keep compressed copies transient in memory; do not add IndexedDB schema changes, build steps, or runtime dependencies.
- Keep service-worker behavior and app branding unchanged.

---

## File map

- Create `src/search/pipeline.js`: async queue, abort-aware outstanding-work semaphore, and `runSearchPipeline` producer/consumer orchestration.
- Modify `src/search/client.js`: expose `searchPreparedImage(blob, options)` for already-compressed input; keep `searchImage`'s existing compression-first public behavior for current callers/tests.
- Modify `src/app.js`: run preprocessing and API stages concurrently, track progress, handle stop/retry, and keep transient blobs out of persisted item records.
- Modify `index.html` and `styles.css`: add separate accessible preparation and search progress rows without changing the app's established visual language.
- Modify `src/storage/session-store.js`: convert `preparing` and `prepared` records, as well as `searching`, into interrupted records after reload.
- Create `tests/pipeline.test.js`; modify `tests/client.test.js`, `tests/storage.test.js`, and `tests/smoke.test.js` for overlap, concurrency bounds, API client, recovery, and progress markup.

### Task 1: Implement and test the bounded producer/consumer pipeline

**Files:**
- Create: `src/search/pipeline.js`
- Create: `tests/pipeline.test.js`

**Interfaces:**
- `runSearchPipeline(items, options)` consumes an ordered array of items and options `{ workerCount, signal, prepare, search, onState, onResult, onPrepareSettled, onSearchSettled }`.
- `prepare(item, { signal })` returns a compressed `Blob`.
- `search(item, preparedBlob, { signal })` returns the search result.
- `onState(item, state, message)` reports `preparing`, `prepared`, `searching`, and terminal states.
- `onResult(item, result)` receives the successful search result before the item enters `done`.
- `onPrepareSettled(item, { ok })` fires once for each item after preparation succeeds or fails.
- `onSearchSettled(item, { ok, skipped })` fires once for each item after API search finishes or preparation failure makes it ineligible for search.
- Errors are item-local; an error in `prepare` or `search` does not reject the complete batch. `AbortError` stops active work and the pipeline drains queued items to `stopped`.

- [ ] **Step 1: Write tests proving overlap and order**

In `tests/pipeline.test.js`, add a `deferred()` helper returning `{ promise, resolve, reject }`. Test three items with one API worker: let preparation of item one resolve immediately, pause item one's `search`, and allow preparation of item two. Assert item two's preparation begins before item one's search resolves, searches remain in input order, and item three does not start out of order.

- [ ] **Step 2: Run the focused test and verify it fails**

Run: `bun test tests/pipeline.test.js`

Expected: FAIL because `src/search/pipeline.js` does not yet export `runSearchPipeline`.

- [ ] **Step 3: Add the FIFO async queue and abort-aware permit pool**

Implement private helpers in `src/search/pipeline.js`:

```js
const permits = createPermitPool(workerCount + 1);
const queue = createQueue();
const producer = (async () => {
  try {
    for (const item of items) {
      const release = await permits.acquire(signal);
      try {
        const blob = await prepare(item, { signal });
        onState(item, 'prepared', 'Waiting for API worker…');
        onPrepareSettled(item, { ok: true });
        queue.push({ item, blob, release });
      } catch (error) {
        release();
        const stopped = signal.aborted || error.name === 'AbortError';
        onState(item, stopped ? 'stopped' : 'error', error.message);
        onPrepareSettled(item, { ok: false });
        onSearchSettled(item, { ok: false, skipped: true });
      }
    }
  } finally {
    queue.close();
  }
})();
const consumers = Array.from({ length: workerCount }, () => (async () => {
  while (true) {
    const task = await queue.take();
    if (task === null) return;
    try {
      if (signal.aborted) {
        onState(task.item, 'stopped', 'Stopped');
        onSearchSettled(task.item, { ok: false, skipped: true });
        continue;
      }
      onState(task.item, 'searching', 'Searching…');
      const result = await search(task.item, task.blob, { signal });
      onResult(task.item, result);
      onState(task.item, 'done', 'Search complete');
      onSearchSettled(task.item, { ok: true, skipped: false });
    } catch (error) {
      const stopped = signal.aborted || error.name === 'AbortError';
      onState(task.item, stopped ? 'stopped' : 'error', error.message);
      onSearchSettled(task.item, { ok: false, skipped: stopped });
    } finally {
      task.release();
    }
  }
})());
await Promise.all([producer, ...consumers]);
```

`createQueue` provides FIFO `push(value)`, asynchronous `take()` returning the next value or `null` when closed and drained, and `close()` that wakes waiting consumers after buffered tasks drain. `createPermitPool(limit)` provides `acquire(signal)` returning an idempotent release callback; it transfers released permits directly to the oldest live waiter, removes abort listeners on resolution/rejection, and rejects waiting acquisitions with `AbortError` when the run signal aborts. Consumers release each task's permit in `finally` after its API attempt reaches a terminal state. On abort, consumers drain remaining tasks as stopped without calling `search`.

- [ ] **Step 4: Implement `runSearchPipeline` with bounded lookahead**

Before each preparation, acquire a permit from `createPermitPool(workerCount + 1)`. Release immediately if preparation fails or after its API attempt reaches a terminal state. Push successful prepared tasks to the FIFO queue; start exactly `workerCount` consumers; close the queue when the producer ends. Call `prepare` once per image and allow `search` to reuse the same prepared blob through all scheduler retries.

- [ ] **Step 5: Add failure, cancellation, and memory-bound tests**

Add deterministic tests asserting: a prepare failure marks one item error and later items still run; an API failure is item-local; with `workerCount: 1`, no more than two prepared-but-unfinished blobs exist; abort cancels a blocked producer and search, marks queued/active unfinished items stopped, and resolves the pipeline without hanging; an empty input resolves immediately.

- [ ] **Step 6: Run focused pipeline tests**

Run: `bun test tests/pipeline.test.js`

Expected: all overlap, order, capacity, failure, and abort cases pass.

### Task 2: Send prepared blobs through the existing search client

**Files:**
- Modify: `src/search/client.js`
- Modify: `tests/client.test.js`

**Interfaces:**
- `searchPreparedImage(upload, options)` validates the scheduler, applies the existing timeout/cancellation/request/JSON/normalization behavior to an already-prepared blob, and returns `{ ...normalizedResult, uploadBytes }`.
- Existing `searchImage(blob, options)` continues to call `options.compress` once and then delegates to `searchPreparedImage`.

- [ ] **Step 1: Add tests for precompressed input**

Import `searchPreparedImage` in `tests/client.test.js`. Assert it sends the exact provided Blob to `scheduler.search` and returns the expected normalized match and byte count. Add abort and timeout coverage for the prepared path using the existing scheduler stubs.

- [ ] **Step 2: Run focused client tests and verify the new export fails**

Run: `bun test tests/client.test.js`

Expected: FAIL because `searchPreparedImage` is not exported yet.

- [ ] **Step 3: Extract request handling without changing `searchImage` behavior**

Move the current post-compression timeout, scheduler call, HTTP status handling, JSON parsing, and normalization into `searchPreparedImage`. Make `searchImage` call the compression function once with the same signal and delegate its resulting Blob. Keep compression outside the request timeout, matching current behavior.

- [ ] **Step 4: Run client and scheduler tests**

Run: `bun test tests/client.test.js tests/scheduler.test.js`

Expected: both suites pass, including current spacing, cooldown, retry, timeout, and cancellation tests.

### Task 3: Connect app state, recovery, cancellation, and dual progress

**Files:**
- Modify: `src/app.js`
- Modify: `index.html`
- Modify: `styles.css`
- Modify: `src/storage/session-store.js`
- Modify: `tests/storage.test.js`
- Modify: `tests/smoke.test.js`
- Test: `tests/pipeline.test.js`

**Interfaces:**
- `initializeApp` starts `runSearchPipeline` with the selected target, `workerCount` from the existing parallel setting, `prepare` calling `compressImage`, `search` calling `searchPreparedImage`, and `onResult` storing normalized matches and upload-byte metadata on the item.
- Compressed blobs stay in the pipeline's temporary queue and are never attached to item records passed to `app.save`.
- Preparation and search counters update `#prepare-progress-label`, `#prepare-progress-bar`, `#search-progress-label`, and `#bar`.

- [ ] **Step 1: Add progress elements and smoke assertions**

Add a preparation progress label/bar and a separately labeled search progress label/bar to the batch readout in `index.html`. Give each bar `role="progressbar"`, `aria-valuemin="0"`, `aria-valuemax="100"`, and an accessible label. Keep `#bar` as the search progress bar to avoid breaking existing code. In `tests/smoke.test.js`, import `readFile` from `node:fs/promises` and read `index.html`; assert both stage-label IDs and both progress-bar IDs are present.

- [ ] **Step 2: Add minimal dual-progress styling**

In `styles.css`, reuse `.progress` for both rows, add a small grid/gap rule for the two stage rows, and preserve current colors and responsive layout. Avoid new animations beyond the existing progress transition.

- [ ] **Step 3: Extend interrupted recovery tests and implementation**

In `tests/storage.test.js`, save records in `preparing`, `prepared`, and `searching` states and assert `load()` returns all as `interrupted`, lists every ID in `interruptedIds`, and preserves completed results. Update `createSessionStore.load()` to convert exactly those transient states and leave ordinary `ready`, `done`, `error`, and `stopped` records unchanged.

- [ ] **Step 4: Add app pipeline progress and persistence assertions**

Extend pipeline tests with callbacks that count preparation settlements and search settlements. Assert progress reaches the total after mixed success/failure, compressed Blobs are not attached to the original item objects, and a failed preprocessing item is excluded from API search but still reaches a terminal error state.

- [ ] **Step 5: Wire app search to the two-stage pipeline**

In `src/app.js`, replace the per-worker `compressImage`-inside-`searchImage` loop with `runSearchPipeline`. Snapshot `parallel`, `maxdimension`, and `maxupload` at batch start. The producer calls `compressImage` with those values; API consumers call `searchPreparedImage` with the existing shared scheduler. Persist state/result changes, but do not persist prepared Blobs.

- [ ] **Step 6: Wire stop, retry, and progress rendering**

Use one run-level AbortController for preprocessing and consumers. On Stop, abort it and call `scheduler.stop()`. Mark all unfinished target items stopped after workers settle, preserving completed matches. Retry calls `run([item])`, which prepares that item's original Blob again. Render preparation settled/total and search terminal/total independently, updating numeric ARIA progress values on every change. Keep scheduler cooldown, request-spacing, and API worker settings intact.

- [ ] **Step 7: Run focused integration-related tests**

Run: `bun test tests/pipeline.test.js tests/client.test.js tests/storage.test.js tests/smoke.test.js`

Expected: all focused tests pass.

### Task 4: Full verification

**Files:**
- Verify: `src/search/pipeline.js`, `src/search/client.js`, `src/app.js`, `src/storage/session-store.js`, `index.html`, `styles.css`, and affected tests.

- [ ] **Step 1: Run the complete suite**

Run: `bun test`

Expected: all tests pass.

- [ ] **Step 2: Check whitespace and review the diff**

Run: `git diff --check && git status --short && git diff --stat`.

Expected: no whitespace errors; only the staged search pipeline, progress UI, recovery handling, and their tests/docs are modified. Existing API scheduler behavior and app branding remain unchanged.
