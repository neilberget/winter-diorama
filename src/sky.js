// The sky, which is never in view: the weather, the moon, and whatever of the night finds its way down onto the snow
// (an aurora's light) and into the ice (stars, the moon, now and then something falling).
//
// Weather is one of five kinds, each a set of amounts that everything else reads off the sky object. The amounts ease from
// one kind to the next, so nothing ever switches on.
//   fall   how much snow is in the air         wind   how hard it blows, in pixels a second
//   mist   how thick the air is                over   how far cloud covers the sun or moon
//   storm  1 in a blizzard: lamps are lit at noon and people stay in
import { mk, disc, hash2, vnoise, bayer, css } from './util.js';

const KINDS = {
  clear:    { fall: 0.05, wind: 2,  mist: 0,    over: 0,    storm: 0, secs: [70, 150] },
  flurry:   { fall: 0.42, wind: 4,  mist: 0,    over: 0.12, storm: 0, secs: [60, 120] },
  snow:     { fall: 1,    wind: 8,  mist: 0.16, over: 0.75, storm: 0, secs: [55, 100] },
  blizzard: { fall: 1.75, wind: 92, mist: 0.6,  over: 1,    storm: 1, secs: [30, 46] },
  mist:     { fall: 0.03, wind: 1,  mist: 0.95, over: 0.62,  storm: 0, secs: [40, 70] }
};
const PARTS = ['fall', 'wind', 'mist', 'over', 'storm'];
export const WEATHERS = Object.keys(KINDS);
// The moon takes eight days to come round: new on day 0, full on day 4.
export const moonAt = day => 1 - Math.abs((day % 8) - 4) / 4;

const FW = 256, FH = 160;
function fogTile(seed) {
  const a = new Uint8Array(FW * FH);
  // noise that wraps, so the tile repeats without a seam
  const n = (x, y, px, py) => {
    const u = x / FW, v = y / FH, f = (a, b) => vnoise(a + seed, b + seed * 3);
    return (f(u * px, v * py) * (1 - u) + f((u + 1) * px, v * py) * u) * (1 - v) + (f(u * px, (v + 1) * py) * (1 - u) + f((u + 1) * px, (v + 1) * py) * u) * v;
  };
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
    const w = n(x, y, 3, 5) * 0.65 + n(x, y, 8, 13) * 0.35, k = (w - 0.3) * 2.1;
    a[y * FW + x] = Math.max(0, Math.min(4, Math.floor(k * 4 + bayer(x, y)))) * 34;
  }
  return a;
}

export function makeSky(W) {
  const rand = Math.random;
  const sky = { kind: 'flurry', left: 80, ...pickParts(KINDS.flurry), day: 0, aurora: 0, star: null, gust: 0 };
  function pickParts(k) { const o = {}; for (const p of PARTS) o[p] = k[p]; return o; }

  /* ---------- weather ---------- */
  function next() {
    const h = W.hour(), out = [], add = (k, w) => out.push([k, w]);
    if (sky.kind === 'clear') { add('flurry', 4); add('snow', 2.4); add('clear', 1); if (h > 3 && h < 8.5) add('mist', 5); }
    else if (sky.kind === 'flurry') { add('clear', 4); add('snow', 4); if (h > 3 && h < 8.5) add('mist', 2); }
    else if (sky.kind === 'snow') { add('flurry', 3.5); add('clear', 3); if (W.homes() > 0) add('blizzard', 1.7); }
    else if (sky.kind === 'blizzard') { add('clear', 5); add('flurry', 2); }
    else { add('clear', 5); add('flurry', 1.5); }
    let r = rand() * out.reduce((s, o) => s + o[1], 0);
    for (const [k, w] of out) if ((r -= w) <= 0) return k;
    return 'clear';
  }
  function set(kind) {
    const k = KINDS[kind];
    if (!k) return;
    sky.kind = kind;
    sky.left = k.secs[0] + rand() * (k.secs[1] - k.secs[0]);
    W.began(kind);
  }
  function update(dt) {
    sky.left -= dt;
    if (sky.kind === 'mist' && W.hour() > 10 && W.hour() < 20) sky.left = Math.min(sky.left, 4);      // the sun burns it off
    if (sky.left <= 0) set(next());
    const to = KINDS[sky.kind], k = Math.min(1, dt / 7);
    for (const p of PARTS) sky[p] += (to[p] - sky[p]) * k;
    sky.gust = sky.wind * (1 + 0.35 * Math.sin(W.clock() * 0.7) + 0.2 * Math.sin(W.clock() * 1.9));
    // an aurora, on some clear nights: up after the supper things are put away, gone before dawn
    const h = W.hour(), want = sky.force || (hash2(W.world(), sky.day * 7 + 3) < 0.4 && sky.over < 0.35 && sky.mist < 0.4 && (h > 19.2 || h < 3)) ? 1 : 0;
    sky.aurora += (want - sky.aurora) * Math.min(1, dt / 5);
    if (sky.aurora < 0.004) sky.aurora = 0;
    if (sky.star) { sky.star.t += dt / 0.75; if (sky.star.t > 1) sky.star = null; }
    else if (W.night() && sky.over < 0.3 && rand() < dt / 55) sky.star = { t: 0, a: rand() };
  }
  // how fast snow builds up on a path, from 0 (bare) to 1 (gone) per second
  const settling = () => sky.kind === 'blizzard' ? 1 / 38 : sky.kind === 'snow' ? 1 / 115 : 0;
  // What the weather does to the light of the hour.
  function shade(li) {
    const o = sky.over, keep = 1 - 0.88 * o, d = 1 - 0.1 * o;
    li.amb = li.amb.map((a, i) => a * d + li.sun[i] * (0.5 + (i === 2 ? 0.2 : 0)) * o);
    li.sun = li.sun.map(s => s * keep);
    li.L = Math.max(li.L, sky.storm * 0.75);
    const m = moonAt(sky.day + (W.hour() < 12 ? -1 : 0));
    li.moon = (0.12 + 1.15 * m) * keep;
    if (sky.aurora) li.amb = [li.amb[0] + 2 * sky.aurora, li.amb[1] + 14 * sky.aurora, li.amb[2] + 6 * sky.aurora];
    return li;
  }

  /* ---------- mist ---------- */
  const tiles = [fogTile(3), fogTile(11)].map(a => {
    const c = mk(FW, FH), g = c.getContext('2d'), im = g.createImageData(FW, FH);
    for (let i = 0; i < a.length; i++) { im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = 255; im.data[i * 4 + 3] = a[i]; }
    g.putImageData(im, 0, 0);
    return { c, g };
  });
  let fogKey = '';
  function drawMist(g, camX, camY, w, h, rgb) {
    if (sky.mist < 0.03) return;
    const key = rgb.map(v => Math.round(v / 6)).join();
    if (key !== fogKey) {
      fogKey = key;
      for (const t of tiles) { t.g.globalCompositeOperation = 'source-in'; t.g.fillStyle = css(rgb); t.g.fillRect(0, 0, FW, FH); }
    }
    const t = W.clock(), speed = 3 + sky.wind * 0.9;
    tiles.forEach((tile, i) => {
      sky['fx' + i] = (sky['fx' + i] || 0) + speed * (i ? 1.5 : 1) * (t - (sky['ft' + i] || t)); sky['ft' + i] = t;
      const k = i ? 1.15 : 1;                              // the nearer layer slides over the farther one as the view moves
      let ox = Math.round(sky['fx' + i] - camX * k) % FW, oy = Math.round(-camY * k + Math.sin(t * 0.1 + i) * 4) % FH;
      if (ox > 0) ox -= FW;
      if (oy > 0) oy -= FH;
      g.globalAlpha = Math.min(1, sky.mist * (i ? 0.75 : 0.9));
      for (let y = oy; y < h; y += FH) for (let x = ox; x < w; x += FW) g.drawImage(tile.c, x, y);
    });
    g.globalAlpha = 1;
  }

  /* ---------- the aurora, as light on the snow ---------- */
  let auC = mk(8, 8), auG = auC.getContext('2d'), auIm = null, auN = 0;
  function aurora(lw, lh, camX, camY) {
    if (!sky.aurora) return null;
    const w = lw >> 1, h = lh >> 1;
    if (auC.width !== w || auC.height !== h) { auC.width = w; auC.height = h; auIm = auG.createImageData(w, h); auN = 0; }
    if (auN++ % 4) return auC;                             // it moves slowly: one frame in four is plenty
    const t = W.clock(), d = auIm.data;
    for (let y = 0; y < h; y++) {
      const wy = (y * 2 + camY) * 1.6, a = 1.5 * Math.sin(wy * 0.009 + t * 0.11) + 0.55 * Math.sin(wy * 0.026 - t * 0.19) - t * 0.09, fb = wy * 0.013 + t * 0.9;
      for (let x = 0; x < w; x++) {
        const X = x * 2 + camX, u = X * 0.0125 + a, r = Math.sin(u), o = (y * w + x) * 4;
        if (r < 0.05) { d[o + 3] = 0; continue; }
        // a curtain: a sharp leading edge, a long soft fall, and fine rays running through it
        const s = Math.cos(u) > 0 ? r * r * r : r * r * 0.9, v = s * (0.74 + 0.26 * Math.sin(X * 0.12 + fb + 3 * r)), q = Math.floor(v * 5 + bayer(x, y) * 0.9) / 5;
        if (q <= 0) { d[o + 3] = 0; continue; }
        const viol = Math.cos(u) > 0 ? 0 : Math.min(1, (1 - r) * 1.5);      // and violet where it trails off
        d[o] = 20 + 100 * viol; d[o + 1] = 190 - 130 * viol; d[o + 2] = 58 + 62 * viol; d[o + 3] = 255 * Math.min(1, q * 0.4) * sky.aurora;
      }
    }
    auG.putImageData(auIm, 0, 0);
    return auC;
  }

  /* ---------- what the ice gives back at night ---------- */
  // pond: { x, y, seed, ice }; depth(x, y) is how far out on the ice a point is, 0 in the middle to 1 at the bank.
  function drawIce(g, pond, depth, night, t) {
    const k = night * (1 - Math.min(1, sky.over * 1.6));
    if (k < 0.05) return;
    // (stars over the whole of it, whatever its size and shape: scattered over the box it lies in, and kept where they fall on ice)
    const I = pond.ice, bw = I.x1 - I.x0, bh = I.y1 - I.y0, cx = (I.x0 + I.x1) >> 1, cy = (I.y0 + I.y1) >> 1, hw = Math.min(20, I.deep * 0.6);
    for (let i = 0, n = Math.min(140, Math.round(bw * bh / 111)); i < n; i++) {
      const x = cx + Math.round((hash2(pond.seed, i) - 0.5) * bw), y = cy + Math.round((hash2(pond.seed + 9, i) - 0.5) * bh);
      if (depth(x, y) > 0.86) continue;
      g.globalAlpha = k * (0.35 + 0.5 * hash2(i, 3)) * (0.72 + 0.28 * Math.sin(t * (0.8 + hash2(i, 8)) + i * 2));
      g.fillStyle = i % 5 === 0 ? '#ffe9c4' : '#f2f7ff';
      g.fillRect(x, y, 1, 1);
    }
    const day = sky.day + (W.hour() < 12 ? -1 : 0), ph = ((day % 8) + 8) % 8, m = moonAt(ph);
    if (m > 0.1) {                                         // the moon slides across the ice through the night
      const h = W.hour(), through = ((h > 12 ? h - 17 : h + 7) / 14), mx = Math.round(pond.x - hw + through * hw * 2), my = pond.y - Math.round(hw / 4) + Math.round(Math.abs(through - 0.5) * hw * 0.4);
      if (depth(mx, my) < 0.8) {
        g.globalAlpha = k * 0.16; disc(g, mx, my, 6, 5, '#dfe9ff');
        g.globalAlpha = k * 0.92; g.fillStyle = '#fbf6e4';
        for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
          const hw = Math.sqrt(12 - y * y);
          if (Math.abs(x) > hw) continue;
          const lit = ph <= 4 ? x >= hw * (1 - ph / 2) - 0.2 : x <= -hw * (1 - (8 - ph) / 2) + 0.2;      // waxing from the right, waning to the left
          if (lit) g.fillRect(mx + x, my + y, 1, 1);
        }
        g.globalAlpha = k * 0.4;                           // and shivers, where the ice is uneven
        if (Math.sin(t * 1.3) > 0) g.fillRect(mx - 2, my + 5, 4, 1);
        g.fillRect(mx - 1 + (Math.sin(t * 2.1) > 0 ? 1 : 0), my + 7, 2, 1);
      }
    }
    if (sky.star) {
      const s = sky.star, x0 = pond.x - 24 + s.a * 20, y0 = pond.y - 9 + s.a * 5;
      for (let i = 0; i < 9; i++) {
        const p = s.t * 1.3 - i * 0.035, x = Math.round(x0 + p * 34), y = Math.round(y0 + p * 13);
        if (p < 0 || p > 1 || depth(x, y) > 0.9) continue;
        g.globalAlpha = k * (1 - i / 9); g.fillStyle = '#ffffff'; g.fillRect(x, y, 1, 1);
      }
    }
    g.globalAlpha = 1;
  }

  const keep = () => ({ kind: sky.kind, left: Math.round(sky.left), day: sky.day });
  function restore(s) {
    if (!s) return;
    sky.day = s.day | 0;
    if (KINDS[s.kind]) { sky.kind = s.kind; sky.left = +s.left || 60; Object.assign(sky, pickParts(KINDS[s.kind])); }
  }
  return Object.assign(sky, { update, set, shade, settling, drawMist, aurora_: aurora, drawIce, keep, restore });
}
