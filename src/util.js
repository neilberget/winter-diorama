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

const ch = v => Math.max(0, Math.min(255, Math.round(v)));
export const css = c => 'rgb(' + ch(c[0]) + ',' + ch(c[1]) + ',' + ch(c[2]) + ')';
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
