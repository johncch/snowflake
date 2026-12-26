import { expect, test } from 'vitest';
import { MAX, MIN, PACE, designMin, growth, hash, render } from '../src/flake';
import { FLAKE, buildScene, frameGrid, messageTone } from '../src/card';
import { encodeGif } from '../src/gif';
import { rasterizeOutline, traceAlpha } from '../src/outline';
import { DEFAULTS, greetingLines, type Pattern } from '../src/settings';

const print = (seed: string) => hash(render(designMin(seed), 56, 0.7, { dither: 0.8, shade: 1, fade: 0.6, tone: 0.5 }).map(c => c.join()).join(';'));

test('names keep their snowflakes', () => {
  expect(['Aunt May', 'Grandma', 'Uncle Ben', 'Merry Christmas'].map(print)).toMatchInlineSnapshot(`
    [
      4275418979,
      3990119693,
      2309379845,
      3653716301,
    ]
  `);
});

test('a branch starts growing when its parent reaches it', () => {
  for (const seed of ['Aunt May', 'Grandma', 'Uncle Ben']) {
    const { segs } = designMin(seed);
    for (const [x, y, , , , start] of segs.slice(1)) {
      const parent = segs.some(([x1, y1, x2, y2, level, s]) => {
        const length = Math.hypot(x2 - x1, y2 - y1);
        return Math.abs(s + Math.hypot(x - x1, y - y1) * PACE[level] - start) < 1e-9 && Math.abs(Math.hypot(x - x1, y - y1) + Math.hypot(x2 - x, y2 - y) - length) < 1e-9;
      });
      expect(parent).toBe(true);
    }
  }
});

test('every lit cell has a growth time', () => {
  for (let i = 0; i < 40; i++) {
    const D = designMin('s' + i), cells = render(D, 56, 0.7, { dither: 0.8, shade: 1, fade: 0.6, tone: 0.5 });
    expect(growth(D, 56, 0.7, 0.8, cells).every(v => v >= 0 && v <= 1)).toBe(true);
  }
});

test('flakes stay within the density range', () => {
  const out = Array.from({ length: 200 }, (_, i) => designMin('s' + i).ink).filter(v => v < MIN * 0.95 || v > MAX * 1.05);
  expect(out).toEqual([]);
});

test.each<Pattern>(['none', 'snow', 'drift', 'rings', 'lattice'])('%s loops without a seam', pat => {
  const s = buildScene({ ...DEFAULTS, res: 30, pat }, false);
  expect(frameGrid(s, 1)).toEqual(frameGrid(s, 0));
});

test('greeting is kept as typed', () => {
  expect(greetingLines({ ...DEFAULTS, seed: 'Kai', greet: 'Dear {name},\n\nMerry Christmas,\n  love, \nus' })).toEqual(['Dear Kai,', '', 'Merry Christmas,', '  love, ', 'us']);
  expect(greetingLines({ ...DEFAULTS, seed: 'Merry Christmas' })).toEqual(['Merry Christmas', 'Merry Christmas']);
  expect(greetingLines({ ...DEFAULTS, greet: ' \n' })).toEqual([]);
});

test('traced letters keep their holes and mask the background', () => {
  const w = 30, h = 30, alpha = new Uint8Array(w * h);
  for (let y = 5; y < 25; y++) for (let x = 5; x < 25; x++) if (x < 11 || x >= 19 || y < 11 || y >= 19) alpha[y * w + x] = 255;
  const ring = traceAlpha(alpha, w, h), area = (l: number[][]) => l.reduce((a, [x, y], i) => { const [u, v] = l[(i + 1) % l.length]; return a + x * v - u * y; }, 0);
  expect(ring).toHaveLength(2);
  expect(area(ring[0]) * area(ring[1])).toBeLessThan(0);
  const filled = rasterizeOutline(ring, 1, w, h);
  expect([filled[8 * w + 8], filled[15 * w + 15], filled[2 * w + 2]]).toEqual([255, 0, 0]);
  const s = buildScene({ ...DEFAULTS, res: 30, clear: 0 }, false, () => ring);
  expect(s.text.length).toBeGreaterThan(0);
});

test('the message shows only while the flake is gone', () => {
  const s = buildScene({ ...DEFAULTS, res: 30, greet: '' }, false, () => [[[60, 80], [66, 80], [66, 84], [60, 84]]]);
  const shown = Array.from({ length: 121 }, (_, i) => ({ tone: messageTone(s, i / 120), flake: frameGrid(s, i / 120).includes(FLAKE) }));
  expect(Math.max(...shown.map(f => f.tone))).toBe(1);
  expect(shown.some(f => f.tone > 0 && f.flake)).toBe(false);
  expect([shown[0].tone, shown[120].tone, messageTone(s, null)]).toEqual([0, 0, 0]);
});

test('writes a GIF', async () => {
  const g = await encodeGif(buildScene({ ...DEFAULTS, res: 30 }, false), { seconds: 0.5, maxW: 200 });
  expect(String.fromCharCode(...g.slice(0, 6))).toBe('GIF89a');
  expect(g[g.length - 1]).toBe(0x3b);
});
