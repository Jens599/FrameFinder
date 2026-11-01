import { describe, expect, test } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { UPLOAD_LIMITS, uploadLimitAt, uploadLimitIndex, formatUploadLimit, formatSpacing } from '../src/settings.js';

describe('settings range mappings', () => {
  test('maps upload range stops to byte limits and back', () => {
    expect(UPLOAD_LIMITS).toEqual([524288, 1048576, 2097152, 4194304]);
    expect(UPLOAD_LIMITS.map((_, index) => uploadLimitAt(index))).toEqual(UPLOAD_LIMITS);
    expect(UPLOAD_LIMITS.map(uploadLimitIndex)).toEqual([0, 1, 2, 3]);
  });

  test('uses the one-megabyte default for unsupported values', () => {
    expect(uploadLimitAt(99)).toBe(1048576);
    expect(uploadLimitIndex(1500000)).toBe(1);
  });

  test('formats upload limits and pacing values for live outputs', () => {
    expect(formatUploadLimit(524288)).toBe('512 KB');
    expect(formatUploadLimit(4194304)).toBe('4 MB');
    expect(formatSpacing(2500)).toBe('2.5 seconds');
    expect(formatSpacing(10000)).toBe('10 seconds');
  });

  test('the settings markup uses radio groups and ranges instead of dropdowns', async () => {
    const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
    expect(html).not.toContain('<select');
    for (const group of ['candidates', 'matchmode', 'nsfw', 'viewmode']) {
      expect(html).toContain(`type="radio" name="${group}"`);
    }
    for (const range of ['parallel', 'spacing', 'adultmin', 'maxupload', 'maxdimension']) {
      expect(html).toContain(`id="${range}" type="range"`);
    }
  });
});
