export type Point = [number, number];
/** Closed loops in mm. Holes wind the opposite way to their letters, so a nonzero fill leaves them open. */
export type Outline = Point[][];

/** Left and right edges of each filled stretch along a horizontal line. */
export function spansAt(outline: Outline, y: number): Point[] {
  const crossings: number[] = [];
  for (const loop of outline) for (let i = 0; i < loop.length; i++) {
    const [ax, ay] = loop[i], [bx, by] = loop[(i + 1) % loop.length];
    if (ay <= y !== by <= y) crossings.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
  }
  crossings.sort((a, b) => a - b);
  const spans: Point[] = [];
  for (let i = 0; i + 1 < crossings.length; i += 2) spans.push([crossings[i], crossings[i + 1]]);
  return spans;
}

/** Antialiased coverage, 0..255 per pixel. */
export function rasterizeOutline(outline: Outline, scale: number, w: number, h: number): Uint8ClampedArray {
  const SUBROWS = 5, sum = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let j = 0; j < SUBROWS; j++) {
    for (const [left, right] of spansAt(outline, (y + (j + 0.5) / SUBROWS) / scale)) {
      const x0 = Math.max(0, left * scale), x1 = Math.min(w, right * scale);
      for (let x = Math.floor(x0); x < x1; x++) sum[y * w + x] += (Math.min(x + 1, x1) - Math.max(x, x0)) / SUBROWS;
    }
  }
  return Uint8ClampedArray.from(sum, v => v * 255);
}

/** Traces the half-opaque contour of an alpha image, in pixels. The image border must be transparent. */
export function traceAlpha(alpha: Uint8Array, w: number, h: number): Outline {
  const HALF = 127.5, next = new Map<number, number>();
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const k = y * w + x;
    const corners = [alpha[k] > HALF, alpha[k + 1] > HALF, alpha[k + w + 1] > HALF, alpha[k + w] > HALF];
    if (corners[0] === corners[1] && corners[1] === corners[2] && corners[2] === corners[3]) continue;
    const edges = [2 * k, 2 * (k + 1) + 1, 2 * (k + w), 2 * k + 1];
    for (let i = 0; i < 4; i++) {
      if (!corners[i] || corners[(i + 1) % 4]) continue;
      let j = (i + 1) % 4;
      while (corners[j] || !corners[(j + 1) % 4]) j = (j + 1) % 4;
      next.set(edges[i], edges[j]);
    }
  }
  const crossing = (edge: number): Point => {
    const k = edge >> 1, vertical = edge & 1, a = alpha[k], b = alpha[vertical ? k + w : k + 1], t = (HALF - a) / (b - a);
    const x = (k % w) + 0.5, y = Math.floor(k / w) + 0.5;
    return vertical ? [x, y + t] : [x + t, y];
  };
  const loops: Outline = [];
  while (next.size) {
    const loop: Point[] = [];
    let edge: number | undefined = next.keys().next().value;
    while (edge !== undefined && next.has(edge)) {
      loop.push(crossing(edge));
      const following: number = next.get(edge)!;
      next.delete(edge);
      edge = following;
    }
    const simple = simplifyLoop(loop, 0.12);
    if (simple.length > 2) loops.push(simple);
  }
  return loops;
}

function simplifyLoop(loop: Point[], tolerance: number): Point[] {
  const points = [...loop, loop[0]], keep = new Set([0]);
  let far = 0, farthest = 0;
  loop.forEach(([x, y], i) => { const d = Math.hypot(x - loop[0][0], y - loop[0][1]); if (d > farthest) { farthest = d; far = i; } });
  keep.add(far);
  const stack: Point[] = [[0, far], [far, loop.length]];
  while (stack.length) {
    const [from, to] = stack.pop()!, [ax, ay] = points[from], [bx, by] = points[to], length = Math.hypot(bx - ax, by - ay) || 1;
    let worst = tolerance, split = -1;
    for (let i = from + 1; i < to; i++) {
      const d = Math.abs((bx - ax) * (points[i][1] - ay) - (by - ay) * (points[i][0] - ax)) / length;
      if (d > worst) { worst = d; split = i; }
    }
    if (split > 0) { keep.add(split); stack.push([from, split], [split, to]); }
  }
  return loop.filter((_, i) => keep.has(i));
}
