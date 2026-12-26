// Minimal animated GIF writer for two-colour art: antialiased hexagons blend paper to ink in 8 steps.
// Frames after the first store only changed pixels, which keeps falling snow small.
import { frameGrid, centre, isLit, messageTone, type Scene } from './card';
import { S3 } from './flake';
import { rasterizeOutline } from './outline';

const LEVELS = 8, CLEAR_IDX = 8, BITS = 4, PH = 4;

type Rgb = [number, number, number];
const rgb = (h: string): Rgb => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) as Rgb;

/** Hexagon coverage masks at PH x PH subpixel offsets. */
function stamps(rho: number) {
  const half = Math.ceil(rho) + 1, n = 2 * half + 1, SS = 6, out: Uint8Array[] = [], ap = (rho * S3) / 2;
  for (let py = 0; py < PH; py++) for (let px = 0; px < PH; px++) {
    const m = new Uint8Array(n * n), ox = half + px / PH, oy = half + py / PH;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let hit = 0;
      for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) {
        const dx = Math.abs(x + (i + 0.5) / SS - ox), dy = Math.abs(y + (j + 0.5) / SS - oy);
        if (dx <= ap && dx / 2 + (dy * S3) / 2 <= ap) hit++;
      }
      m[y * n + x] = Math.round((255 * hit) / (SS * SS));
    }
    out.push(m);
  }
  return { half, n, out };
}

function rasterizer(s: Scene, scale: number, w: number, h: number) {
  const st = stamps(((s.p * (1 - s.st.gap / 100)) / S3) * scale), cov = new Uint8ClampedArray(w * h), lettering = rasterizeOutline(s.letters, scale, w, h), message = rasterizeOutline(s.message, scale, w, h);
  return (grid: Uint8Array, tone: number): Uint8Array => {
    cov.set(lettering);
    if (tone > 0) for (let i = 0; i < cov.length; i++) if (message[i]) cov[i] += message[i] * tone;
    for (let k = 0; k < grid.length; k++) {
      if (!isLit(grid[k])) continue;
      const [mx, my] = centre(s, k), X = Math.round(mx * scale * PH), Y = Math.round(my * scale * PH);
      const m = st.out[(((Y % PH) + PH) % PH) * PH + (((X % PH) + PH) % PH)], x0 = Math.floor(X / PH) - st.half, y0 = Math.floor(Y / PH) - st.half;
      for (let y = 0; y < st.n; y++) {
        const yy = y0 + y;
        if (yy < 0 || yy >= h) continue;
        for (let x = 0; x < st.n; x++) { const xx = x0 + x, v = m[y * st.n + x]; if (v && xx >= 0 && xx < w) cov[yy * w + xx] += v; }
      }
    }
    const px = new Uint8Array(w * h);
    for (let i = 0; i < px.length; i++) px[i] = Math.round((cov[i] * (LEVELS - 1)) / 255);
    return px;
  };
}

class Bytes {
  buf = new Uint8Array(1 << 18); n = 0;
  byte(v: number) { if (this.n === this.buf.length) { const b = new Uint8Array(this.n * 2); b.set(this.buf); this.buf = b; } this.buf[this.n++] = v; }
  bytes(...v: number[]) { for (const x of v) this.byte(x); }
  u16(v: number) { this.bytes(v & 255, v >> 8); }
  str(v: string) { for (const c of v) this.byte(c.charCodeAt(0)); }
}

function lzw(o: Bytes, px: Uint8Array) {
  const clear = 1 << BITS, end = clear + 1, next = new Uint16Array(4096 << BITS);
  let size = BITS + 1, free = end + 1, acc = 0, nb = 0, block: number[] = [];
  const flush = () => { if (block.length) { o.byte(block.length); for (const v of block) o.byte(v); block = []; } };
  const emit = (code: number) => { acc |= code << nb; nb += size; while (nb >= 8) { block.push(acc & 255); acc >>>= 8; nb -= 8; if (block.length === 255) flush(); } };
  o.byte(BITS); emit(clear);
  let cur = px[0];
  for (let i = 1; i < px.length; i++) {
    const slot = (cur << BITS) | px[i];
    if (next[slot]) { cur = next[slot]; continue; }
    emit(cur);
    if (free < 4096) { next[slot] = free++; if (free - 1 === 1 << size && size < 12) size++; }
    else { emit(clear); next.fill(0); size = BITS + 1; free = end + 1; }
    cur = px[i];
  }
  emit(cur); emit(end);
  if (nb) block.push(acc & 255);
  flush(); o.byte(0);
}

export interface GifOptions { fps?: number; seconds?: number; maxW?: number; maxH?: number; onProgress?: (f: number) => void }

export async function encodeGif(s: Scene, opts: GifOptions = {}): Promise<Uint8Array<ArrayBuffer>> {
  const { fps = 20, seconds = 5, maxW = 800, maxH = 1120, onProgress } = opts;
  const scale = Math.min(maxW / s.W, maxH / s.H), w = Math.round(s.W * scale), h = Math.round(s.H * scale);
  const n = Math.round(fps * seconds), delay = Math.round(100 / fps), draw = rasterizer(s, scale, w, h), o = new Bytes();
  const A = rgb(s.st.paper), B = rgb(s.st.ink);
  o.str('GIF89a'); o.u16(w); o.u16(h); o.bytes(0x80 | (7 << 4) | (BITS - 1), 0, 0);
  for (let i = 0; i < 1 << BITS; i++) { const f = Math.min(i, LEVELS - 1) / (LEVELS - 1); for (let c = 0; c < 3; c++) o.byte(Math.round(A[c] + (B[c] - A[c]) * f)); }
  o.bytes(0x21, 0xff, 11); o.str('NETSCAPE2.0'); o.bytes(3, 1, 0, 0, 0);
  let prev: Uint8Array | null = null;
  for (let f = 0; f < n; f++) {
    const cur = draw(frameGrid(s, f / n), messageTone(s, f / n));
    let x0 = 0, y0 = 0, x1 = w - 1, y1 = h - 1, sub = cur;
    if (prev) {
      x0 = w; y0 = h; x1 = -1; y1 = -1;
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (cur[i] !== prev[i]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
      if (x1 < 0) x0 = y0 = x1 = y1 = 0;
      const bw = x1 - x0 + 1; sub = new Uint8Array(bw * (y1 - y0 + 1));
      for (let y = y0, j = 0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * w + x; sub[j++] = cur[i] === prev[i] ? CLEAR_IDX : cur[i]; }
    }
    o.bytes(0x21, 0xf9, 4, (1 << 2) | (prev ? 1 : 0)); o.u16(delay); o.bytes(prev ? CLEAR_IDX : 0, 0);
    o.byte(0x2c); o.u16(x0); o.u16(y0); o.u16(x1 - x0 + 1); o.u16(y1 - y0 + 1); o.byte(0);
    lzw(o, sub);
    prev = cur;
    if (onProgress && f % 4 === 3) { onProgress((f + 1) / n); await new Promise(r => setTimeout(r, 0)); }
  }
  o.byte(0x3b);
  return o.buf.slice(0, o.n);
}
