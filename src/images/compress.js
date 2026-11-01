function abortError() {
  return new DOMException('The operation was aborted', 'AbortError');
}

function throwIfAborted(signal) {
  if (signal?.aborted) throw abortError();
}

function awaitWithAbort(promise, signal) {
  if (!signal) return promise;
  throwIfAborted(signal);
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(abortError());
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
  });
}

export async function compressImage(file, {
  documentRef = globalThis.document,
  createImageBitmapImpl = globalThis.createImageBitmap,
  signal,
  maxDimension = 1280,
  maxBytes = 1024 * 1024,
  qualities = [0.85, 0.72, 0.58, 0.43],
} = {}) {
  if (!documentRef || !createImageBitmapImpl) throw new Error("Image compression is unavailable");
  let bitmap;
  let bitmapPromise;
  try {
    throwIfAborted(signal);
    bitmapPromise = Promise.resolve().then(() => createImageBitmapImpl(file));
    try {
      bitmap = await awaitWithAbort(bitmapPromise, signal);
    } catch (error) {
      if (error.name === 'AbortError') bitmapPromise.then(value => value.close?.(), () => {});
      throw error;
    }
    throwIfAborted(signal);
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size <= maxBytes) return file;
    const canvas = documentRef.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas unavailable");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    let best = null;
    for (const quality of qualities) {
      throwIfAborted(signal);
      const blob = await awaitWithAbort(new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality)), signal);
      throwIfAborted(signal);
      if (!blob) continue;
      if (!best || blob.size < best.size) best = blob;
      if (blob.size <= maxBytes) break;
    }
    if (!best) throw new Error("Browser cannot encode compressed image");
    return best.size < file.size ? best : file;
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new Error(`Image preparation: ${error.message}`, { cause: error });
  } finally {
    bitmap?.close?.();
  }
}
