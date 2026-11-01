const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function titleFor(anilist) {
  const title = anilist?.title;
  for (const key of ["english", "romaji", "native"]) {
    if (typeof title?.[key] === "string" && title[key].trim()) return title[key].trim();
  }
  return null;
}

function anilistIdFor(value) {
  const id = value && typeof value === "object" ? value.id : value;
  return typeof id === "number" && Number.isFinite(id) || typeof id === "string" && id.trim()
    ? id
    : null;
}

export function normalizeResponse(payload) {
  if (!payload || typeof payload !== "object" || !Array.isArray(payload.result)) {
    throw new Error("Malformed API response");
  }
  if (!payload.result.length) throw new Error("No matching scenes returned");

  const matches = payload.result.flatMap((entry, rank) => {
    if (!entry || typeof entry !== "object") return [];
    const title = titleFor(entry.anilist);
    if (!title) return [];
    const rawSimilarity = Number(entry.similarity);
    const similarity = Number.isFinite(rawSimilarity) ? clamp(rawSimilarity, 0, 1) : 0;
    return [{
      original: rank,
      rank: rank + 1,
      preview: typeof entry.image === "string" && /^https:\/\//i.test(entry.image) ? entry.image : null,
      anilistId: anilistIdFor(entry.anilist),
      title,
      episode: entry.episode ?? null,
      seconds: Number.isFinite(Number(entry.from)) ? Number(entry.from) : null,
      similarity,
      adult: typeof entry.anilist?.isAdult === "boolean" ? entry.anilist.isAdult : null,
    }];
  });
  if (!matches.length) throw new Error("API returned scenes without usable anime titles");
  return { matches };
}

export function orderMatches(matches, { mode = "similarity", unique = false, adultThreshold = 0.85 } = {}) {
  const threshold = Number.isFinite(Number(adultThreshold)) ? Number(adultThreshold) : 0.85;
  const ordered = [...matches].sort((a, b) => {
    if (mode === "adult") {
      const adultA = a.adult === true && a.similarity >= threshold;
      const adultB = b.adult === true && b.similarity >= threshold;
      if (adultA !== adultB) return adultB - adultA;
    }
    return (b.similarity - a.similarity) || ((a.rank ?? a.original ?? 0) - (b.rank ?? b.original ?? 0));
  });
  if (!unique) return ordered;
  const seen = new Set();
  return ordered.filter((match) => {
    const key = match.anilistId != null ? `id:${String(match.anilistId).toLocaleLowerCase()}` : `title:${match.title.trim().toLocaleLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
