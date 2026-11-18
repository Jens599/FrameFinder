import { describe, expect, test } from 'bun:test';
import { readFile } from 'node:fs/promises';

describe('responsive layout rules', () => {
  test('uses intrinsic responsive sizing for the workspace and settings grids', async () => {
    const css = await readFile(new URL('../styles.css', import.meta.url), 'utf8');
    expect(css).toContain('.workspace{grid-template-columns:minmax(min(100%,19rem),24.375rem) minmax(0,1fr)}');
    expect(css).toContain('.settings-grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,10rem),1fr))}');
    expect(css).toContain('@media(max-width:940px){.workspace{grid-template-columns:minmax(0,1fr)}}');
    expect(css).toContain('.result{grid-template-columns:18px minmax(4rem,7rem) minmax(0,1fr)}');
  });

  test('uses a responsive masonry gallery with stable mobile columns', async () => {
    const css = await readFile(new URL('../styles.css', import.meta.url), 'utf8');
    expect(css).toContain('.results.gallery{display:block;column-width:18rem;column-gap:10px}');
    expect(css).toContain('.results.gallery .result{break-inside:avoid;width:100%;margin:0 0 10px}');
    expect(css).toContain('.results.gallery{column-count:2;column-width:auto}');
    expect(css).toContain('.results.gallery{column-count:1}');
    expect(css).not.toContain('grid-auto-flow:dense');
  });

  test('keeps mobile actions reachable and touch targets comfortable', async () => {
    const css = await readFile(new URL('../styles.css', import.meta.url), 'utf8');
    expect(css).toContain('.setup>.actions{');
    expect(css).toContain('.btn.small{min-height:44px}');
    expect(css).toContain('env(safe-area-inset-bottom)');
  });
});
