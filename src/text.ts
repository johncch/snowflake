// Greeting text: drawn once with the browser's own type, then traced to outlines so every export shares the same letters.
import { LINE_HEIGHT, type TextTracer } from './card';
import { traceAlpha } from './outline';

export const traceText: TextTracer = L => {
  const FONT = '600 100px "Inter Tight", Inter, system-ui, sans-serif';
  const cv = document.createElement('canvas'), ctx = cv.getContext('2d', { willReadFrequently: true })!;
  ctx.font = FONT;
  const widest = Math.max(...L.lines.map(l => ctx.measureText(l).width)) / 100;
  const CAP = 0.72, DESCENDER = 0.23;
  const size = Math.min(L.maxSize, L.maxH / ((L.lines.length - 1) * LINE_HEIGHT + CAP + DESCENDER), L.maxW / widest);
  const h = L.lines.length * size * LINE_HEIGHT, w = widest * size, margin = size * 0.3;
  const k = Math.min(16, 3000 / w); // canvas px per mm
  cv.width = Math.ceil((w + 2 * margin) * k); cv.height = Math.ceil((h + 2 * margin) * k);
  ctx.font = FONT.replace('100px', size * k + 'px'); ctx.textAlign = { 'top-left': 'left', 'bottom-right': 'right', center: 'center' }[L.anchor] as CanvasTextAlign; ctx.textBaseline = 'alphabetic';
  const edge = margin + { 'top-left': 0, 'bottom-right': w, center: w / 2 }[L.anchor], firstBaseline = margin + size * ((LINE_HEIGHT + CAP) / 2);
  L.lines.forEach((l, i) => ctx.fillText(l, edge * k, (firstBaseline + i * size * LINE_HEIGHT) * k));
  const rgba = ctx.getImageData(0, 0, cv.width, cv.height).data, alpha = new Uint8Array(cv.width * cv.height);
  for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3];
  const top = firstBaseline - CAP * size, bottom = firstBaseline + (L.lines.length - 1) * size * LINE_HEIGHT;
  const x0 = L.x - edge, y0 = L.y - { 'top-left': top, 'bottom-right': bottom, center: (top + bottom) / 2 }[L.anchor];
  return traceAlpha(alpha, cv.width, cv.height).map(loop => loop.map(([x, y]) => [x0 + x / k, y0 + y / k]));
};
