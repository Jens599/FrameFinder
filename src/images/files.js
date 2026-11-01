export const ACCEPTED_IMAGE_TYPES = Object.freeze(["image/jpeg", "image/png", "image/webp"]);

export function isAcceptedImage(file) {
  return Boolean(file && ACCEPTED_IMAGE_TYPES.includes(String(file.type).toLowerCase()));
}

export function imagesFromClipboard(clipboardData) {
  const items = clipboardData?.items;
  if (!items) return [];
  return Array.from(items)
    .filter(item => item?.kind === 'file' && ACCEPTED_IMAGE_TYPES.includes(String(item.type).toLowerCase()))
    .map(item => item.getAsFile?.())
    .filter(isAcceptedImage);
}

export async function readBytes(blob) {
  return new Uint8Array(await blob.arrayBuffer());
}

export async function sameBytes(left, right) {
  if (!left || !right || left.size !== right.size) return false;
  const [a, b] = await Promise.all([readBytes(left), readBytes(right)]);
  return a.every((value, index) => value === b[index]);
}

export async function fingerprint(blob, { cryptoImpl = globalThis.crypto } = {}) {
  const bytes = await readBytes(blob);
  if (cryptoImpl?.subtle?.digest) {
    try {
      const digest = new Uint8Array(await cryptoImpl.subtle.digest("SHA-256", bytes));
      return `sha256:${Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
    } catch { /* Exact bytes remain available when hashing is unavailable. */ }
  }
  return `bytes:${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

export async function findDuplicate(file, existing, { fingerprintImpl = fingerprint } = {}) {
  const hash = await fingerprintImpl(file);
  for (const item of existing) {
    const candidate = item.file ?? item.blob ?? item;
    if (candidate.size !== file.size) continue;
    const candidateHash = item.hash ?? await fingerprintImpl(candidate);
    if (candidateHash === hash && await sameBytes(candidate, file)) return item;
  }
  return null;
}
