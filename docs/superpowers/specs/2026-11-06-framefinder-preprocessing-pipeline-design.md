# FrameFinder staged image preprocessing and search

## Goal

Overlap image compression with trace.moe requests by separating batch preparation from API search. The API stage should begin each image as soon as its compressed payload is ready, without waiting for the whole batch to finish preprocessing.

## User experience

- Starting a batch starts both stages: one preparation producer and the configured number of API consumers.
- Images move through `ready` (not prepared), `preparing`, `prepared` (queued for an API worker), `searching`, and a terminal result state (`done`, `error`, or `stopped`).
- The first prepared image is dispatched immediately when an API worker and scheduler slot are available. While an API request is pending, preprocessing can prepare the next image.
- Show separate preparation and search progress so users can distinguish images compressed from images with completed API searches.
- Stop aborts active compression, API requests, and queued waits. Already completed results remain saved; unfinished images can be retried.
- A compression failure marks only that image as an error and does not block remaining images from being prepared or searched.

## Pipeline architecture

1. **Preparation producer:** Sequentially visits target images in the existing order. It calls the existing `compressImage` logic with the selected maximum dimension and upload-size preferences.
2. **Bounded ready queue:** Holds temporary compressed blobs and item IDs in memory only. Bound total prepared-but-not-completed blobs to `API worker count + 1`, allowing one-image lookahead beyond API work while preventing batch-sized memory growth. Apply backpressure to the producer when full.
3. **API consumers:** The existing configured parallel workers dequeue prepared blobs and call `searchImage`. The existing scheduler remains responsible for request spacing, HTTP 429 cooldowns, retries, timeouts, and network-error retry behavior. Scheduler retries reuse the already-prepared blob; they do not recompress it.
4. **Persistence:** Continue storing original images, preferences, statuses, and results in IndexedDB as today. Do not persist compressed blobs. On reload, any persisted `preparing`, `prepared`, or `searching` work is marked interrupted/retryable because its temporary compressed payload and active queues are gone.

## State, cancellation, and failures

- Keep a run-local queue and preparation abort controller; do not attach compressed blobs to persisted item records.
- Count preparation progress when each image either finishes preprocessing or fails preprocessing. Count search progress only when an API item reaches a terminal state.
- Stop signals close the ready queue, abort the producer and all API workers, and mark unstarted or in-flight items stopped while retaining completed matches.
- Retry starts a new per-item pipeline: prepare that original image again, then submit its new compressed blob to the scheduler.
- API errors remain per-item errors and do not terminate either stage for other images.

## Compatibility and constraints

- Preserve the existing API request spacing, worker limit, cooldown, retry, timeout, ordering, and normalization behavior.
- Preserve the existing compression thresholds and return-original-when-no-compression-needed behavior.
- Keep compressed copies transient in memory; do not add IndexedDB schema changes, build steps, or runtime dependencies.
- Keep service-worker behavior and app branding unchanged.

## Verification

- Unit-test the bounded async queue for order, backpressure, producer/consumer overlap, close, and abort behavior.
- Test the app pipeline with controlled compression and fetch promises: API submission begins after the first image is prepared and before later images finish preparation; at most `workerCount + 1` prepared payloads are retained; failures and Stop do not strand workers.
- Retain scheduler tests for spacing, cooldown, retries, and abort handling; run the full `bun test` suite.
- Manually verify separate progress indicators and interruption/retry behavior in the app.
