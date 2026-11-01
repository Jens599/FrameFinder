import { describe, expect, test } from 'bun:test';
import { adjacentResultId, parseResultHash, resultHash } from '../src/results/navigation.js';

describe('result hash navigation', () => {
  test('encodes and parses IDs', () => {
    expect(resultHash('a /?#')).toBe('#result/a%20%2F%3F%23');
    expect(parseResultHash(resultHash('a /?#'))).toBe('a /?#');
  });
  test('rejects unrelated, empty, and malformed hashes', () => {
    for (const hash of ['', '#home', '#result/', '#result/%E0%A4%A']) expect(parseResultHash(hash)).toBeNull();
  });
  test('adjacent IDs stop at both boundaries without wrapping', () => {
    const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    expect(adjacentResultId(items, 'a', -1)).toBeNull();
    expect(adjacentResultId(items, 'a', 1)).toBe('b');
    expect(adjacentResultId(items, 'c', 1)).toBeNull();
    expect(adjacentResultId(items, 'c', -1)).toBe('b');
  });
});
