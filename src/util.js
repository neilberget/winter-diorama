// Small drawing and noise helpers shared by the sprites and the scene.

export function rng(seed) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

export function mk(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

export function R(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }

export function disc(g, cx, cy, rx, ry, c) {
  g.fillStyle = c;
  ry = Math.round(ry);
  for (let y = -ry; y <= ry; y++) {
    const hw = Math.floor(rx * Math.sqrt(1 - (y * y) / ((ry + 0.5) * (ry + 0.5))));
    g.fillRect(cx - hw, cy + y, hw * 2 + 1, 1);
  }
}

// Build a sprite from rows of characters and a palette; '.' (or any unmapped character) is transparent.
export function sprite(rows, pal) {
  const w = Math.max(...rows.map(r => r.length));
  const c = mk(w, rows.length), g = c.getContext('2d');
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const col = pal[row[x]];
      if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); }
    }
  });
  return c;
}

export function flip(src) {
  const o = mk(src.width, src.height), g = o.getContext('2d');
  g.translate(src.width, 0); g.scale(-1, 1); g.drawImage(src, 0, 0);
  return o;
}

export function hash2(x, y) {
  let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm(x, y) {
  return vnoise(x, y) * 0.6 + vnoise(x * 2.1 + 7, y * 2.1 + 3) * 0.3 + vnoise(x * 4.3 + 1, y * 4.3 + 9) * 0.1;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const bayer = (x, y) => (BAYER[(x & 3) + (y & 3) * 4] + 0.5) / 16;

/* ---------- a tiny pixel font: digits, '+', and '*' for the snowflake ---------- */
const GLYPH = {
  0: ['###', '#.#', '#.#', '#.#', '###'],
  1: ['.#.', '##.', '.#.', '.#.', '###'],
  2: ['###', '..#', '###', '#..', '###'],
  3: ['###', '..#', '.##', '..#', '###'],
  4: ['#.#', '#.#', '###', '..#', '..#'],
  5: ['###', '#..', '###', '..#', '###'],
  6: ['###', '#..', '###', '#.#', '###'],
  7: ['###', '..#', '..#', '.#.', '.#.'],
  8: ['###', '#.#', '###', '#.#', '###'],
  9: ['###', '#.#', '###', '..#', '###'],
  '+': ['...', '.#.', '###', '.#.', '...'],
  '*': ['..#..', '#.#.#', '.###.', '#.#.#', '..#..']
};
export function textW(s) {
  let w = 0;
  for (const c of s) w += GLYPH[c][0].length + 1;
  return w - 1;
}
export function text(g, s, x, y, col) {
  g.fillStyle = col;
  for (const c of s) {
    const rows = GLYPH[c];
    for (let j = 0; j < 5; j++) for (let i = 0; i < rows[j].length; i++) if (rows[j][i] === '#') g.fillRect(x + i, y + j, 1, 1);
    x += rows[0].length + 1;
  }
}
// Text on a dark plate, centred on cx, so it reads on snow by day and by night. Returns the plate width.
export function tag(g, s, cx, y, fg, bg) {
  const w = textW(s) + 4, x = cx - (w >> 1);
  R(g, x, y, w, 9, bg);
  text(g, s, x + 2, y + 2, fg);
  return w;
}

const ch = v => Math.max(0, Math.min(255, Math.round(v)));
export const css = c => 'rgb(' + ch(c[0]) + ',' + ch(c[1]) + ',' + ch(c[2]) + ')';
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/* A grid of cells blurred into a smooth field: how much of what is painted on the grid is near each pixel. Paths and
   ice are both drawn from one (src/main.js, src/ice.js), so that a stair-stepped stroke comes out as clean curves.
   PC is a cell's size in pixels, SIG the blur's width and K how far it reaches, in pixels. */
export function blurOf(PC, GW, GH, SIG, K) {
  const G1 = new Float32Array(K * 2 + PC);                // share of a blur centred on a pixel that lands on a cell, by offset
  const ncdf = z => {
    const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2);
    const q = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
    return z > 0 ? 1 - q : q;
  };
  for (let d = -K; d < PC + K; d++) G1[d + K] = ncdf((PC - d - 0.5) / SIG) - ncdf((-d - 0.5) / SIG);
  // The field over a pixel rectangle: across each row of cells first, then down.
  return (grid, x0, y0, w, h) => {
    const r0 = Math.max(0, Math.floor((y0 - K) / PC)), r1 = Math.min(GH - 1, Math.floor((y0 + h - 1 + K) / PC));
    const c0 = Math.max(0, Math.floor((x0 - K) / PC)), c1 = Math.min(GW - 1, Math.floor((x0 + w - 1 + K) / PC));
    const H = new Float32Array(w), F = new Float32Array(w * h);
    for (let r = r0; r <= r1; r++) {
      let any = false;
      for (let c = c0; c <= c1; c++) {
        if (!grid[r * GW + c]) continue;
        if (!any) { any = true; H.fill(0); }
        const cx = c * PC, xa = Math.max(x0, cx - K), xb = Math.min(x0 + w - 1, cx + PC - 1 + K);
        for (let x = xa; x <= xb; x++) H[x - x0] += G1[x - cx + K];
      }
      if (!any) continue;
      const cy = r * PC, ya = Math.max(y0, cy - K), yb = Math.min(y0 + h - 1, cy + PC - 1 + K);
      for (let y = ya; y <= yb; y++) {
        const gy = G1[y - cy + K], o = (y - y0) * w;
        for (let x = 0; x < w; x++) if (H[x]) F[o + x] += H[x] * gy;
      }
    }
    return F;
  };
}
