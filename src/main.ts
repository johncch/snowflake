import './style.css';
import { BACK, FLAKE, buildScene, centre, flakeCells, frameGrid, isLit, messageTone, type Scene } from './card';
import { S3 } from './flake';
import { encodeGif } from './gif';
import type { Outline } from './outline';
import { saveFile } from './save';
import { DEFAULTS, type Pattern, type Settings } from './settings';
import { traceText } from './text';

const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as T;
const INKS = [['White', '#ffffff'], ['Navy', '#16294a'], ['Ice', '#5d8fc0'], ['Silver', '#a3adb8'], ['Red', '#b3202a'], ['Gold', '#b8933a'], ['Black', '#111111']];
const PAPERS = [['Sky', '#cfe4f7'], ['Navy', '#14284a'], ['Pine', '#1e3a2e'], ['Berry', '#7a1f2b'], ['Charcoal', '#25282c'], ['White', '#ffffff'], ['Snow', '#eef2f6'], ['Kraft', '#c9a77c']];
const PATTERNS: [Pattern, string][] = [['none', 'None'], ['snow', 'Snowfall'], ['drift', 'Drift'], ['rings', 'Rings'], ['lattice', 'Lattice']];
const LOOP = 6.3, FPS = 20, KEY = 'snowflake-v3';

const st: Settings = { ...DEFAULTS, play: !matchMedia('(prefers-reduced-motion: reduce)').matches };
try { Object.assign(st, JSON.parse(localStorage.getItem(KEY) ?? localStorage.getItem('snowflake-v2') ?? '{}')); } catch { /* storage unavailable */ }
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* storage unavailable */ } };

// ---------- controls ----------
const NUMS = ['res', 'wt', 'gap', 'dither', 'shade', 'fade', 'dens', 'clear', 'pos'] as const;
for (const id of ['seed', 'greet', 'from', 'message', 'fmt', 'mm', ...NUMS] as const) $(id).value = String(st[id]);
$('bleed').checked = st.bleed; $('play').checked = st.play;
const swatches = (box: string, list: string[][], key: 'ink' | 'paper') => {
  const el = $(box);
  el.innerHTML = list.map(([n, c]) => `<button type="button" aria-label="${n}" title="${n}" data-c="${c}" style="background:${c}"></button>`).join('') + `<input type="color" id="${key}c" aria-label="Custom ${key} color">`;
  const custom = $(key + 'c');
  custom.value = st[key];
  el.addEventListener('click', e => { const b = (e.target as Element).closest('button'); if (!b) return; st[key] = custom.value = b.dataset.c!; changed(); renderThumbs(); });
  custom.addEventListener('input', () => { st[key] = custom.value; changed(); });
  custom.addEventListener('change', () => renderThumbs());
};
$('pats').innerHTML = PATTERNS.map(([k, n]) => `<button type="button" data-p="${k}">${n}</button>`).join('');

// ---------- drawing ----------
function paint(ctx: CanvasRenderingContext2D, s: Scene, t: number | null, scale: number, paper: string | null) {
  const grid = frameGrid(s, t), rho = ((s.p * (1 - st.gap / 100)) / S3) * scale, hx = hexagon(rho);
  if (paper) { ctx.fillStyle = paper; ctx.fillRect(0, 0, s.W * scale, s.H * scale); }
  ctx.fillStyle = st.ink; ctx.beginPath();
  for (let k = 0; k < grid.length; k++) if (isLit(grid[k])) {
    const [mx, my] = centre(s, k), x = mx * scale, y = my * scale;
    ctx.moveTo(x + hx[0][0], y + hx[0][1]);
    for (let j = 1; j < 6; j++) ctx.lineTo(x + hx[j][0], y + hx[j][1]);
    ctx.closePath();
  }
  addOutline(ctx, s.letters, scale);
  ctx.fill();
  const tone = messageTone(s, t);
  if (tone > 0) { ctx.globalAlpha = tone; ctx.beginPath(); addOutline(ctx, s.message, scale); ctx.fill(); ctx.globalAlpha = 1; }
}
function addOutline(ctx: CanvasRenderingContext2D, outline: Outline, scale: number) {
  for (const loop of outline) {
    loop.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x * scale, y * scale));
    ctx.closePath();
  }
}
const hexagon = (rho: number) => Array.from({ length: 6 }, (_, j) => { const a = Math.PI / 6 + (j * Math.PI) / 3; return [rho * Math.cos(a), rho * Math.sin(a)]; });

let scene: Scene, lastFrame = -1, dirty = true, clock0 = performance.now();
function draw(t: number | null) {
  const cv = $<HTMLCanvasElement>('cv'), dpr = Math.min(2, devicePixelRatio || 1), pw = Math.round(cv.clientWidth * dpr), ph = Math.round(cv.clientHeight * dpr);
  if (!pw || !ph) return;
  if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
  paint(cv.getContext('2d')!, scene, t, pw / scene.W, st.paper);
}
function refresh() {
  const only = st.fmt === 'only', [w, h] = only ? [1, 1] : st.fmt.split('x').map(Number), sheet = $('sheet');
  sheet.style.setProperty('--ar', String(w / h)); sheet.style.background = st.paper;
  $('cardctl').classList.toggle('dim', only); $('bleedrow').classList.toggle('dim', only);
  scene = buildScene(st, false, traceText);
  const grid = frameGrid(scene, null), nf = grid.filter(v => v === FLAKE).length, nb = grid.filter(v => v === BACK).length;
  $('stat').innerHTML = `<b>${nf.toLocaleString()}</b>&nbsp;flake + <b>${nb.toLocaleString()}</b>&nbsp;background hexagons`;
  const hm = $('hexmm'), fine = scene.p < 0.3;
  hm.textContent = `Each hexagon ≈ ${scene.p.toFixed(2)} mm printed` + (fine ? ' (too fine to read as pixels)' : ''); hm.className = fine ? 'warn' : '';
  const pct = (v: number) => Math.round(v * 100) + '%';
  const out: Record<string, string> = { res: String(st.res), wt: st.wt.toFixed(2), gap: st.gap + '%', dither: st.dither.toFixed(1) + ' hex', shade: pct(st.shade), fade: pct(st.fade), dens: pct(st.dens), clear: st.clear + ' hex', pos: pct(st.pos) + ' down' };
  for (const k in out) $(k + 'v').textContent = out[k];
  for (const [box, key] of [['sw', 'ink'], ['paper', 'paper']] as const) $(box).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.c === st[key].toLowerCase())));
  $('pats').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.p === st.pat)));
  document.querySelectorAll<HTMLElement>('.th').forEach(t => t.setAttribute('aria-current', String(t.dataset.s === st.seed)));
}
function changed() { dirty = true; }
function tick(now: number) {
  requestAnimationFrame(tick);
  if (dirty) { dirty = false; lastFrame = -1; refresh(); persist(); if (!st.play) draw(null); }
  if (!st.play) return;
  const n = LOOP * FPS, f = Math.floor(((now - clock0) / 1000) * FPS) % n;
  if (f !== lastFrame && f >= 0) { lastFrame = f; draw(f / n); }
}

$('seed').addEventListener('input', () => { st.seed = $('seed').value; changed(); });
$('greet').addEventListener('input', () => { st.greet = $('greet').value; changed(); });
$('from').addEventListener('input', () => { st.from = $('from').value; changed(); });
$('message').addEventListener('input', () => { st.message = $('message').value; changed(); });
for (const id of NUMS) $(id).addEventListener('input', () => { st[id] = +$(id).value; changed(); });
for (const id of ['dither', 'shade', 'fade', 'wt', 'res']) $(id).addEventListener('change', () => renderThumbs());
$('mm').addEventListener('input', () => { const v = +$('mm').value; if (v >= 20 && v <= 400) { st.mm = v; changed(); } });
$('fmt').addEventListener('change', () => { st.fmt = $('fmt').value; changed(); });
$('bleed').addEventListener('change', () => { st.bleed = $('bleed').checked; persist(); });
$('play').addEventListener('change', () => { st.play = $('play').checked; clock0 = performance.now(); changed(); });
$('pats').addEventListener('click', e => { const b = (e.target as Element).closest('button'); if (b) { st.pat = b.dataset.p as Pattern; changed(); } });
swatches('sw', INKS, 'ink'); swatches('paper', PAPERS, 'paper');
const randomSeed = () => Math.random().toString(36).slice(2, 8);
const setSeed = (s: string) => { st.seed = $('seed').value = s; changed(); };
$('shuf').addEventListener('click', () => setSeed(randomSeed()));

// ---------- gallery ----------
let seeds: string[] = [], run = 0;
function renderThumbs() {
  const box = $('thumbs'), mine = ++run;
  box.innerHTML = seeds.map((_, i) => `<button class="th" type="button" data-i="${i}"><canvas width="240" height="240"></canvas><span></span></button>`).join('');
  const items = [...box.querySelectorAll<HTMLElement>('.th')];
  items.forEach((b, i) => { b.dataset.s = seeds[i]; b.querySelector('span')!.textContent = seeds[i]; b.setAttribute('aria-label', 'Load ' + seeds[i]); });
  let i = 0;
  const step = () => {
    if (mine !== run || i >= items.length) return;
    const ctx = items[i].querySelector('canvas')!.getContext('2d')!, R = Math.min(80, st.res), p = 240 / (2 * R + 3), hx = hexagon((p * 0.92) / S3);
    ctx.fillStyle = st.paper; ctx.fillRect(0, 0, 240, 240); ctx.fillStyle = st.ink; ctx.beginPath();
    for (const [q, r] of flakeCells(seeds[i], R, st)) hx.forEach(([x, y], j) => ctx[j ? 'lineTo' : 'moveTo'](120 + (q + r / 2) * p + x, 120 + ((r * S3) / 2) * p + y));
    ctx.fill(); i++; setTimeout(step, 0);
  };
  step(); changed();
}
$('thumbs').addEventListener('click', e => { const b = (e.target as Element).closest<HTMLElement>('.th'); if (b) { setSeed(seeds[+b.dataset.i!]); $('sheet').scrollIntoView({ behavior: 'smooth', block: 'center' }); } });
const useNames = () => { seeds = $('names').value.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 60); if (!seeds.length) seeds = [st.seed]; renderThumbs(); };
$('usenames').addEventListener('click', useNames);
$('rand9').addEventListener('click', () => { seeds = Array.from({ length: 9 }, randomSeed); renderThumbs(); });

// ---------- saving ----------
const slug = () => (st.seed || 'flake').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 40) || 'flake';
const printName = (ext: string) => `snowflake-${slug()}-${st.fmt === 'only' ? 'flake' : st.fmt + (st.bleed ? '-bleed' : '')}.${ext}`;

function svgText(s: Scene): string {
  const f = (n: number) => +n.toFixed(3), hx = hexagon((s.p * (1 - st.gap / 100)) / S3), grid = frameGrid(s, null);
  const tail = 'l' + hx.slice(1).map((v, j) => f(v[0] - hx[j][0]) + ' ' + f(v[1] - hx[j][1])).join(' ') + 'z';
  let d = '';
  for (let k = 0; k < grid.length; k++) if (isLit(grid[k])) { const [x, y] = centre(s, k); d += `M${f(x + hx[0][0])} ${f(y + hx[0][1])}${tail}`; }
  for (const loop of s.letters) d += 'M' + loop.map(([x, y]) => f(x) + ' ' + f(y)).join('L') + 'z';
  const paper = st.fmt === 'only' ? '' : `<rect width="${f(s.W)}" height="${f(s.H)}" fill="${st.paper}"/>`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${f(s.W)}mm" height="${f(s.H)}mm" viewBox="0 0 ${f(s.W)} ${f(s.H)}">${paper}<path fill="${st.ink}" d="${d}"/></svg>\n`;
}
$('dsvg').addEventListener('click', async () => { $('dlnote').textContent = await saveFile(printName('svg'), svgText(buildScene(st, st.bleed, traceText))); });
$('dpng').addEventListener('click', async () => {
  const s = buildScene(st, st.bleed, traceText), k = 300 / 25.4, c = document.createElement('canvas');
  c.width = Math.round(s.W * k); c.height = Math.round(s.H * k);
  paint(c.getContext('2d')!, s, null, k, st.fmt === 'only' ? null : st.paper);
  const blob = await new Promise<Blob | null>(r => c.toBlob(r, 'image/png'));
  $('dlnote').textContent = blob ? await saveFile(printName('png'), blob) : "Couldn't make the PNG.";
});
$('dgif').addEventListener('click', async () => {
  const btn = $('dgif'), note = $('gifnote');
  if (btn.getAttribute('aria-busy') === 'true') return;
  btn.setAttribute('aria-busy', 'true');
  const wasPlaying = st.play, name = `snowflake-${slug()}.gif`;
  st.play = false;
  try {
    const data = await encodeGif(buildScene({ ...st }, false, traceText), { fps: FPS, seconds: LOOP, onProgress: v => { btn.textContent = `Making GIF ${Math.round(v * 100)}%`; } });
    const msg = await saveFile(name, new Blob([data], { type: 'image/gif' }));
    note.textContent = `${msg} ${(data.length / 1e6).toFixed(1)} MB`;
  } catch { note.textContent = "Couldn't make the GIF. Try a lower resolution."; }
  btn.textContent = 'Save GIF'; btn.removeAttribute('aria-busy'); st.play = wasPlaying; clock0 = performance.now(); lastFrame = -1;
});

new ResizeObserver(changed).observe($('cv'));
document.fonts.load('600 40px "Inter Tight"').then(changed, () => {});
useNames();
requestAnimationFrame(tick);
