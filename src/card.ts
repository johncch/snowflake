// Card composition: flake and background share one hexagon grid; the greeting is smooth type that masks the cells under it.
import { designMin, growth, hash, render, rng, thresh, S3, type Axial, type Design } from './flake';
import { spansAt, type Outline } from './outline';
import { greetingLines, typedLines, type Settings } from './settings';

const HY = S3 / 2;
export const EMPTY = 0, FLAKE = 1, TEXT = 2, BACK = 3, CLEAR = 4;
export const isLit = (cell: number) => cell === FLAKE || cell === BACK;

export const LINE_HEIGHT = 1.25;

/** Loop timeline as fractions of the loop. It starts and ends on the finished card. */
export const TIMELINE = { shimmer: 0.083, bare: 0.31, message: 0.389, grow: 0.611, done: 0.913 };
const TIMELINE_WITHOUT_MESSAGE = { shimmer: 0.134, bare: 0.361, message: 0.44, grow: 0.44, done: 0.74 };
const MESSAGE_FADE = 0.04;

interface Sprite { c: number; row: number; cells: Axial[] }
interface Speck { c: number; row: number; copies: number; sway: number; phase: number }
export interface TextLayout { lines: string[]; anchor: 'top-left' | 'bottom-right' | 'center'; /** the anchored point, mm, measured from the top of the first capitals to the last baseline */ x: number; y: number; maxW: number; maxH: number; /** type size cap, mm */ maxSize: number }
/** Lettering outlines in mm on the card. */
export type TextTracer = (layout: TextLayout) => Outline;

export interface Scene {
  st: Settings; W: number; H: number; b: number; Wc: number; Hc: number;
  /** cell pitch and row height, mm */ p: number; hy: number; cx: number; cy: number;
  r1: number; c1: number; rows: number; cols: number;
  flake: Axial[]; birth: Float32Array;
  letters: Outline; /** cells the letters touch */ text: Axial[]; message: Outline; messageCells: Axial[]; stillSprites: Sprite[]; fallSprites: Sprite[]; specks: Speck[];
  /** rows after which falling snow repeats */ wrap: number;
  ph: number; ph2: number;
}

const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const mod = (a: number, n: number) => ((a % n) + n) % n;
const hexDist = (q: number, r: number) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const noise = (q: number, r: number) => {
  let h = Math.imul((q * 73856093) ^ (r * 19349663) ^ 0x5bd1e995, 0x27d4eb2d);
  h ^= h >>> 13; h = Math.imul(h, 0x165667b1); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
};

const designs = new Map<string, Design>();
const designFor = (s: string) => {
  let d = designs.get(s);
  if (!d) designs.set(s, (d = designMin(s)));
  return d;
};
const cellCache = new Map<string, Axial[]>();
export function flakeCells(seed: string, R: number, st: Settings): Axial[] {
  const k = [seed, R, st.wt, st.dither, st.shade, st.fade].join('|');
  let c = cellCache.get(k);
  if (!c) {
    c = render(designFor(seed), R, st.wt, { dither: st.dither, shade: st.shade, fade: st.fade, tone: 1 - 0.5 * st.shade });
    if (cellCache.size > 60) cellCache.delete(cellCache.keys().next().value!);
    cellCache.set(k, c);
  }
  return c;
}

// Small pixel snowflake: six spokes on the lattice axes with seeded side branches.
const DIRS: Axial[] = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
function sprite(rnd: () => number, Rm: number): Axial[] {
  const out = new Map<string, Axial>(), add = (q: number, r: number) => out.set(q + ',' + r, [q, r]);
  add(0, 0);
  const nb = Rm < 5 ? 1 : Rm < 9 ? 1 + Math.floor(rnd() * 2) : 2 + Math.floor(rnd() * 2), br: [number, number][] = [];
  for (let i = 0; i < nb; i++) br.push([Math.max(1, Math.round(Rm * (0.35 + (0.5 * (i + rnd() * 0.6)) / nb))), Math.max(1, Math.round(Rm * (0.18 + rnd() * 0.22) * (1 - i * 0.25)))]);
  const ring = Rm >= 6 && rnd() < 0.4 ? Math.max(1, Math.round(Rm * 0.22)) : 0, tipY = rnd() < 0.5;
  for (let d = 0; d < 6; d++) {
    const [a, c] = DIRS[d], L = DIRS[(d + 1) % 6], Q = DIRS[(d + 5) % 6];
    for (let k = 1; k <= Rm; k++) add(a * k, c * k);
    for (const [pos, len] of br) {
      if (pos >= Rm) continue;
      for (let j = 1; j <= len; j++) { add(a * pos + L[0] * j, c * pos + L[1] * j); add(a * pos + Q[0] * j, c * pos + Q[1] * j); }
    }
    if (tipY && Rm >= 5) { add(a * Rm + L[0], c * Rm + L[1]); add(a * Rm + Q[0], c * Rm + Q[1]); }
    for (let j = 0; j < ring; j++) add(a * ring + L[0] * j, c * ring + L[1] * j);
  }
  return [...out.values()];
}

function cellsTouching(outline: Outline, cx: number, cy: number, p: number, hy: number): Axial[] {
  const cells = new Map<string, Axial>();
  const add = (x: number, r: number) => { const q = Math.round((x - cx) / p - r / 2); cells.set(q + ',' + r, [q, r]); };
  let top = Infinity, bottom = -Infinity;
  for (const loop of outline) loop.forEach(([ax, ay], i) => {
    const [bx, by] = loop[(i + 1) % loop.length], steps = Math.ceil(Math.hypot(bx - ax, by - ay) / (p / 3));
    for (let j = 0; j < steps; j++) add(ax + ((bx - ax) * j) / steps, Math.round((ay + ((by - ay) * j) / steps - cy) / hy));
    top = Math.min(top, ay); bottom = Math.max(bottom, ay);
  });
  for (let r = Math.ceil((top - cy) / hy); r <= (bottom - cy) / hy; r++) {
    for (const [left, right] of spansAt(outline, cy + r * hy)) for (let x = left; x <= right; x += p / 2) add(x, r);
  }
  return [...cells.values()];
}

export function buildScene(st: Settings, bleed: boolean, tracer?: TextTracer): Scene {
  const R = st.res, p = st.mm / (2 * R + 3), hy = p * HY, seed = st.seed || ' ', only = st.fmt === 'only';
  const [Wc, Hc] = only ? [st.mm, st.mm] : st.fmt.split('x').map(Number);
  const b = bleed && !only ? 3 : 0, W = Wc + 2 * b, H = Hc + 2 * b, cx = W / 2, cy = b + Hc * (only ? 0.5 : st.pos);
  const r1 = Math.floor(-cy / hy) - 1, rows = Math.ceil((H - cy) / hy) + 2 - r1;
  const c1 = Math.floor(-cx / p) - 1, cols = Math.ceil((W - cx) / p) + 2 - c1;
  const flake = flakeCells(seed, R, st);
  const birth = growth(designFor(seed), R, st.wt, st.dither, flake);

  const letters: Outline = [], greeting = only ? [] : greetingLines(st), from = only ? [] : typedLines(st.from);
  if (tracer) {
    const reach = (st.mm / 2) * HY, side = Wc * 0.07, topEdge = 11, bottomEdge = 9, maxW = Wc - 2 * side;
    if (greeting.length) {
      const y = b + topEdge;
      letters.push(...tracer({ lines: greeting, anchor: 'top-left', x: b + side, y, maxW, maxH: Math.max(cy - reach - y, 8), maxSize: 11 }));
    }
    if (from.length) {
      const y = b + Hc - bottomEdge;
      letters.push(...tracer({ lines: from, anchor: 'bottom-right', x: b + Wc - side, y, maxW, maxH: Math.max(y - cy - reach, 8), maxSize: 6 }));
    }
  }
  const text = cellsTouching(letters, cx, cy, p, hy);
  const messageLines = only ? [] : typedLines(st.message);
  const message = tracer && messageLines.length
    ? tracer({ lines: messageLines, anchor: 'center', x: cx, y: cy - 2, maxW: Math.min(st.mm, Wc) * 0.8, maxH: st.mm * 0.5, maxSize: 5 })
    : [];
  const messageCells = cellsTouching(message, cx, cy, p, hy);

  const rnd = rng(hash(seed + '|bg')), stillSprites: Sprite[] = [], fallSprites: Sprite[] = [], specks: Speck[] = [];
  const maxRm = Math.ceil(8.2 / p), wrap = Math.ceil((rows + 2 * maxRm + 2) / 12) * 12;
  if (!only && st.pat === 'snow') {
    const target = Math.round(((Wc * Hc) / 900) * st.dens), placed: [number, number, number][] = [];
    for (let t = 0; t < target * 40 && placed.length < target; t++) {
      const rad = 1.6 + Math.pow(rnd(), 1.8) * 6.5, x = b + rnd() * Wc, y = b + rnd() * Hc;
      if (Math.hypot(x - cx, y - cy) < R * p + rad + 3 + st.clear * p) continue;
      if (placed.some(o => Math.hypot(o[0] - x, o[1] - y) < o[2] + rad + 2.5)) continue;
      placed.push([x, y, rad]);
      const row = Math.round((y - cy) / hy);
      stillSprites.push({ row, c: Math.round((x - cx) / p - row / 2) + (row >> 1), cells: sprite(rng(hash(seed + '·' + placed.length)), Math.max(3, Math.round(rad / p))) });
    }
    // Falling set: every flake has a twin half a wrap away, so the loop closes after half a wrap of travel.
    const fr = rng(hash(seed + '|fall')), half = wrap / 2, put: [number, number, number][] = [], want = Math.max(1, Math.round(target * 0.5));
    for (let t = 0; t < want * 60 && put.length < want; t++) {
      const Rm = Math.max(3, Math.round((1.6 + Math.pow(fr(), 1.8) * 5.5) / p)), c = c1 + Math.floor(fr() * cols), row = Math.floor(fr() * half);
      if (put.some(o => { const dr = Math.abs(o[1] - row); return Math.hypot(o[0] - c, Math.min(dr, half - dr) * HY) < o[2] + Rm + 2.5 / p; })) continue;
      put.push([c, row, Rm]);
      fallSprites.push({ c, row, cells: sprite(fr, Rm) });
    }
  }
  if (!only && (st.pat === 'snow' || st.pat === 'drift')) {
    const sr = rng(hash(seed + '|specks')), n = Math.round(0.011 * st.dens * wrap * cols);
    for (let have = 0; have < n;) {
      const copies = 2 + Math.floor(sr() * 3);
      specks.push({ c: c1 + Math.floor(sr() * cols), row: Math.floor((sr() * wrap) / copies), copies, sway: Math.floor(sr() * 3), phase: sr() });
      have += copies;
    }
  }
  return { st, W, H, b, Wc, Hc, p, hy, cx, cy, r1, c1, rows, cols, flake, birth, letters, text, message, messageCells, stillSprites, fallSprites, specks, wrap, ph: rnd() * 6.283, ph2: rnd() * 6.283 };
}

const timeline = (s: Scene) => (s.message.length ? TIMELINE : TIMELINE_WITHOUT_MESSAGE);
/** Strength of the message, 0..1. It fades in once the flake is gone and out before the flake regrows. */
export function messageTone(s: Scene, t: number | null): number {
  const T = timeline(s);
  return t === null || !s.message.length ? 0 : clamp(Math.min(t - T.message, T.grow - t) / MESSAGE_FADE);
}

/** Each cell starts twinkling at its own random moment, then spends more and more time dark until it is gone. */
function twinkling(s: Scene, i: number, t: number, progress: number): boolean {
  const FADE = 1.2, TWINKLES_PER_LOOP = 38, [q, r] = s.flake[i];
  const gone = (progress * (1 + FADE) - noise(q, r)) / FADE, step = Math.floor(t * TWINKLES_PER_LOOP);
  return gone <= 0 || noise(q + step * 101, r - step * 57) > gone;
}

/** Is flake cell i lit at loop position t? */
function alive(s: Scene, i: number, t: number): boolean {
  const T = timeline(s);
  if (t < T.shimmer || t >= T.done) return true;
  if (t < T.bare) return twinkling(s, i, t, (t - T.shimmer) / (T.bare - T.shimmer));
  if (t < T.grow) return false;
  return s.birth[i] < ((t - T.grow) / (T.done - T.grow)) * 1.001;
}

/** Which cells are inked. t = null is the still card for print; 0..1 is a position in the loop. */
export function frameGrid(s: Scene, t: number | null): Uint8Array {
  const { st, rows, cols, r1, c1 } = s, g = new Uint8Array(rows * cols), R = st.res;
  const at = (q: number, r: number) => {
    const y = r - r1, x = q + (r >> 1) - c1;
    return y < 0 || y >= rows || x < 0 || x >= cols ? -1 : y * cols + x;
  };
  const front: Axial[] = [];
  s.flake.forEach((c, i) => { if (t === null || alive(s, i, t)) front.push(c); });
  const nFlake = front.length;
  front.push(...s.text);
  if (messageTone(s, t) > 0) front.push(...s.messageCells);
  if (st.pat !== 'none') {
    const m = st.clear;
    for (const [q, r] of front) for (let dr = -m; dr <= m; dr++) for (let dq = Math.max(-m, -m - dr); dq <= Math.min(m, m - dr); dq++) {
      const k = at(q + dq, r + dr);
      if (k >= 0) g[k] = CLEAR;
    }
  }
  front.forEach(([q, r], i) => { const k = at(q, r); if (k >= 0) g[k] = i < nFlake ? FLAKE : TEXT; });
  if (st.fmt === 'only' || st.pat === 'none') return g;

  const back = (k: number) => { if (k >= 0 && g[k] === EMPTY) g[k] = BACK; };
  const T = t ?? 0, D = st.dens, top = r1 - Math.floor((s.wrap - rows) / 2);
  // A background sprite dissolves as the flake or text covers it, so no loose fragments show at the edges.
  const drift = (sp: Sprite, row: number) => {
    const q0 = sp.c - (row >> 1), ks = sp.cells.map(([q, r]) => at(q0 + q, row + r));
    const tone = 1 - (4 * ks.filter(k => k >= 0 && (g[k] === CLEAR || g[k] === FLAKE || g[k] === TEXT)).length) / ks.length;
    sp.cells.forEach(([q, r], i) => { if (tone > thresh(q, r)) back(ks[i]); });
  };
  if (t === null) for (const sp of s.stillSprites) drift(sp, sp.row);
  else {
    for (const sp of s.fallSprites) for (let j = 0; j < 2; j++) drift(sp, top + mod(sp.row + Math.floor(((T + j) * s.wrap) / 2), s.wrap));
    for (const f of s.specks) {
      const c = f.c + Math.round(f.sway * Math.sin(2 * Math.PI * (T + f.phase)));
      for (let j = 0; j < f.copies; j++) {
        const row = top + mod(f.row + Math.floor(((T + j) * s.wrap) / f.copies), s.wrap);
        back(at(c - (row >> 1), row));
      }
    }
  }

  const P = Math.max(5, Math.round(R * 0.22)), LP = Math.max(4, Math.round(R / 6));
  for (let y0 = 0; y0 < rows; y0++) for (let x0 = 0; x0 < cols; x0++) {
    const k = y0 * cols + x0;
    if (g[k] !== EMPTY) continue;
    const r = y0 + r1, q = x0 + c1 - (r >> 1), v = (s.cy + r * s.hy - s.b) / s.Hc, u = (s.cx + (q + r / 2) * s.p - s.b) / s.Wc;
    let tone = 0, dust = 0;
    if (st.pat === 'snow') dust = 0.012 * D;
    else if (st.pat === 'drift') {
      const hill = 0.8 + 0.045 * Math.sin(6.283 * 1.2 * u + s.ph) + 0.025 * Math.sin(6.283 * 2.7 * u + s.ph2);
      tone = clamp((v - hill) / 0.16) * 0.95 * Math.min(1, D);
      dust = 0.009 * D * (0.4 + v);
    } else if (st.pat === 'rings') {
      const d = hexDist(q, r) - R;
      if (d > 0) { const w = 0.5 + 0.5 * Math.cos(2 * Math.PI * (d / P - 3 * T)); tone = 0.42 * D * w * w * Math.exp(-d / (R * 1.6)); }
    } else {
      const n = +(mod(q, LP) === 0) + +(mod(r, LP) === 0) + +(mod(q + r, LP) === 0);
      const pulse = t === null ? 1 : 0.65 + 0.6 * Math.cos(2 * Math.PI * (hexDist(q, r) / (R * 0.8) - 2 * T));
      tone = n >= 2 ? 1 : n ? 0.5 * D * pulse : 0;
    }
    if (tone > thresh(q, r) || (t === null && dust && noise(q, r) < dust)) g[k] = BACK;
  }
  return g;
}

/** Centre in mm of a grid cell. */
export function centre(s: Scene, k: number): [number, number] {
  const r = Math.floor(k / s.cols) + s.r1, c = (k % s.cols) + s.c1;
  return [s.cx + (c - (r >> 1) + r / 2) * s.p, s.cy + r * s.hy];
}

