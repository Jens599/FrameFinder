export function parseResultHash(hash) {
  if (typeof hash !== 'string' || !hash.startsWith('#result/')) return null;
  const value = hash.slice(8);
  if (!value) return null;
  try { const id = decodeURIComponent(value); return id || null; } catch { return null; }
}

export function resultHash(itemId) {
  return `#result/${encodeURIComponent(String(itemId))}`;
}

export function adjacentResultId(items, currentId, direction) {
  const index = items.findIndex(item => item.id === currentId);
  const next = index + Math.sign(direction);
  return index < 0 || next < 0 || next >= items.length ? null : items[next].id;
}
