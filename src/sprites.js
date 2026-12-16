// Every piece of pixel art in the scene: natural colours, no outlines. Light comes from the left.
import { rng, mk, R, disc, sprite, flip, fbm, bayer, hash2 } from './util.js';
import { house, LIGHT_SETS } from './cabins.js';
import { WORKS, workLook } from './works.js';

const GREENS = ['#12272a', '#1a3632', '#2a4f42', '#3a6650'];
// Keep the variety with its unlit picture so Walk can use the same palette
// and snow cover even when the seed chose the tree instead of the player.
const conifers = new WeakMap();
export const coniferProfile = img => conifers.get(img);
function makeConifer(seed, H, minHW = 5, { greens = GREENS, snow = 0, wide = 0.23 } = {}) {
  const [G0, G1, G2, G3] = greens;
  const rnd = rng(seed), trunk = 3, crown = H - trunk;
  const maxHW = Math.max(minHW, Math.round(H * wide));
  const w = maxHW * 2 + 3, c = mk(w, H), g = c.getContext('2d'), cx = w >> 1;
  conifers.set(c, { seed, greens: greens === GREENS ? null : greens, snow, maxHW });
  R(g, cx - 1, H - trunk - 1, 2, trunk + 1, '#3f2f27'); R(g, cx, H - trunk - 1, 1, trunk + 1, '#2e221d');
  R(g, cx, 0, 1, 2, '#f4f8fd');
  let y = 2;
  while (y < crown) {
    const p = 4 + Math.floor(rnd() * 3) + (y > crown * 0.5 ? 1 : 0);
    const y0 = y, y1 = Math.min(crown, y + p), n = y1 - y0;
    const env = maxHW * Math.pow(y1 / crown, 0.85);
    for (let yy = y0; yy < y1; yy++) {
      const lp = (yy - y0 + 1) / n;
      const hw = env * (0.45 + 0.55 * lp);
      const l = Math.max(1, Math.round(hw + (rnd() - 0.5) * 1.4)), r = Math.max(1, Math.round(hw + (rnd() - 0.5) * 1.4));
      for (let dx = -l; dx <= r; dx++) {
        const side = dx / (hw + 0.5);
        const pSnow = (lp < 0.34 ? 0.92 : lp < 0.6 ? 0.55 : 0.08) + (Math.abs(side) > 0.75 ? 0.15 : 0) - (side > 0.3 ? 0.12 : 0) + snow;
        let col;
        if (rnd() < pSnow) col = side > 0.25 ? '#b4c7e2' : (lp < 0.34 || rnd() < 0.6 ? '#f4f8fd' : '#dbe7f5');
        else if (lp > 0.8) col = side > 0 ? G0 : G1;
        else if (side > 0.2) col = rnd() < 0.3 ? G0 : G1;
        else if (side < -0.5) col = rnd() < 0.5 ? G3 : G2;
        else col = rnd() < 0.25 ? G1 : G2;
        R(g, cx + dx, yy, 1, 1, col);
      }
    }
    y += p;
  }
  return c;
}

const BARK = { a: '#4a3d38', b: '#5a4b44', hi: '#6b5a51' };
function makeBare(seed, len = 10, depth = 3, { pal = BARK, birch = false, berries = false, spread = 1.5 } = {}) {
  const rnd = rng(seed), w = 23, h = 30, c = mk(w, h), g = c.getContext('2d');
  const seg = (x, y, a, len, d) => {
    let px = x, py = y;
    for (let i = 0; i < len; i++) {
      px += Math.cos(a); py -= Math.sin(a);
      const ix = Math.round(px), iy = Math.round(py);
      R(g, ix, iy, d === 0 ? 2 : 1, 1, d === 0 ? pal.a : pal.b);
      if (d === 0) R(g, ix, iy, 1, 1, pal.hi);
      if (birch && d === 0 && rnd() < 0.4) R(g, ix + (rnd() < 0.5 ? 1 : 0), iy, 1, 1, '#3f383d');
      if (berries && d >= 2 && rnd() < 0.4) R(g, ix, iy + 1, 1, 1, rnd() < 0.6 ? '#c2483c' : '#9c3434');
      if (d > 0 && rnd() < 0.45) R(g, ix, iy - 1, 1, 1, '#eef4fb');
    }
    if (d < depth) {
      const kids = d === 0 ? 3 : 2;
      for (let i = 0; i < kids; i++) seg(px, py, a + (rnd() - 0.5) * spread + (i - (kids - 1) / 2) * 0.5, len * (0.55 + rnd() * 0.2), d + 1);
    }
  };
  seg(11, h, Math.PI / 2 + (rnd() - 0.5) * 0.2, len, 0);
  return c;
}

export function makeRock(seed, top = ['#f1f6fc', '#bccbe3']) {
  const rnd = rng(seed), rx = 3 + Math.floor(rnd() * 3), ry = 2 + Math.floor(rnd() * 2);
  const w = rx * 2 + 1, h = ry * 2 + 2, c = mk(w, h), g = c.getContext('2d');
  for (let y = -ry; y <= ry; y++) {
    const hw = Math.floor(rx * Math.sqrt(1 - (y * y) / ((ry + 0.5) * (ry + 0.5))));
    for (let x = -hw; x <= hw; x++) {
      let col;
      if (y < 0 || (y === 0 && rnd() < 0.5)) col = x > hw * 0.3 ? top[1] : top[0];
      else col = x > hw * 0.2 ? '#4f4f5b' : (rnd() < 0.3 ? '#7f7f8a' : '#696974');
      R(g, rx + x, ry + 1 + y, 1, 1, col);
    }
  }
  return c;
}

export const CONIFERS = [];
for (let i = 0; i < 10; i++) { const img = makeConifer(100 + i, 26 + Math.round(i * 2.1)); CONIFERS.push([img, flip(img)]); }
const SPRUCE = ['#14293a', '#1e3a4c', '#335868', '#4d7784'], FIR = ['#1b2a1e', '#2a4029', '#42603a', '#5d7d4b'];
for (let i = 0; i < 3; i++) CONIFERS.push([makeConifer(140 + i, 27 + i * 7, 5, { greens: SPRUCE, wide: 0.27, snow: 0.04 })]);       // 10 to 12: blue spruce
for (let i = 0; i < 3; i++) CONIFERS.push([makeConifer(150 + i, 32 + i * 7, 4, { greens: FIR, wide: 0.17, snow: -0.08 })]);          // 13 to 15: slim firs
for (let i = 0; i < 2; i++) CONIFERS.push([makeConifer(160 + i, 30 + i * 8, 6, { wide: 0.25, snow: 0.28 })]);                         // 16, 17: weighed down with snow
export const BARES = [];
const BIRCH = { a: '#a9a6aa', b: '#7a6c6c', hi: '#d5d4d8' }, ROWAN = { a: '#54484a', b: '#665657', hi: '#77686a' };
for (let i = 0; i < 6; i++) BARES.push([makeBare(40 + i, 10, 3, { spread: i < 3 ? 1.5 : 1.9 })]);                                      // 0 to 5: oaks
for (let i = 0; i < 2; i++) BARES.push([makeBare(60 + i, 12, 3, { pal: BIRCH, birch: true, spread: 1 })]);                             // 6, 7: birches
BARES.push([makeBare(82, 9, 3, { pal: ROWAN, berries: true, spread: 1.7 })]);                                                           // 8: a rowan, still in berry

/* ---------- more kinds of tree, for whoever would like to choose ---------- */
// A Scots pine: a long bare trunk, red toward the top, and its needles in a few flat pads high up.
const SCOTS = ['#16302c', '#21443a', '#34604c', '#4a7a5c'];
function makeScots(seed, H) {
  const rnd = rng(seed), w = (Math.round(H * 0.66) | 1) + 2, c = mk(w, H), g = c.getContext('2d'), cx = w >> 1, lean = rnd() < 0.5 ? -1 : 1, top = Math.round(H * 0.2);
  const tx = y => cx + Math.round(lean * Math.sin((H - 1 - y) / (H - top) * 1.5) * H * 0.045);
  for (let y = H - 1; y >= top; y--) {
    const x = tx(y), red = y < H * 0.62;
    R(g, x - 1, y, 2, 1, red ? '#b06a40' : '#5e4a42'); R(g, x, y, 1, 1, red ? '#8a4c2e' : '#463632');
    if (red && rnd() < 0.2) R(g, x - 1, y, 1, 1, '#c98856');
  }
  R(g, tx(H - 1) - 2, H - 1, 4, 1, '#463632');
  const stub = Math.round(H * 0.56); R(g, tx(stub) - lean * 3, stub, 3, 1, '#5e4a42'); R(g, tx(stub) - lean * 3, stub - 1, 1, 1, '#eef4fb');      // a dead branch, part way up
  const pads = [];
  conifers.set(c, { seed, greens: SCOTS, snow: 0, pads, trunkX: tx(top)-cx });
  const pad = (px, py, rx, ry) => {
    pads.push({ x: px-cx, y: py, rx, ry });
    for (let y = -ry; y <= ry; y++) {
      const hw = Math.round(rx * Math.sqrt(1 - (y * y) / ((ry + 0.5) * (ry + 0.5))) + (rnd() - 0.5) * 1.2);
      for (let x = -hw; x <= hw; x++) {
        const side = x / (hw + 0.5), up = y / ry;
        let col;
        if (up < -0.2 && rnd() < (up < -0.6 ? 0.95 : 0.6)) col = side > 0.3 ? '#b4c7e2' : rnd() < 0.7 ? '#f4f8fd' : '#dbe7f5';
        else if (up > 0.5) col = side > 0 ? SCOTS[0] : SCOTS[1];
        else col = side > 0.25 ? (rnd() < 0.4 ? SCOTS[0] : SCOTS[1]) : side < -0.4 ? (rnd() < 0.5 ? SCOTS[3] : SCOTS[2]) : rnd() < 0.3 ? SCOTS[1] : SCOTS[2];
        R(g, px + x, py + y, 1, 1, col);
      }
    }
  };
  const x0 = tx(top), k = H / 36;
  // the boughs that carry the side pads, then the pads themselves, lowest first so that the crown sits on top
  for (let i = 0; i < Math.round(5 * k); i++) { R(g, x0 - 1 - i, Math.round(H * 0.42) - Math.round(i * 0.7), 1, 1, '#8a4c2e'); R(g, x0 + 1 + i, Math.round(H * 0.36) - Math.round(i * 0.6), 1, 1, '#6d3c26'); }
  pad(x0 - Math.round(7 * k), Math.round(H * 0.34), Math.round(4.5 * k), Math.max(2, Math.round(2.2 * k)));
  pad(x0 + Math.round(7 * k), Math.round(H * 0.29), Math.round(4 * k), Math.max(2, Math.round(2 * k)));
  pad(x0 + lean, Math.round(H * 0.17), Math.round(9 * k), Math.max(3, Math.round(3.6 * k)));
  pad(x0 - lean * Math.round(2 * k), Math.round(H * 0.07), Math.round(5 * k), Math.max(2, Math.round(2.2 * k)));
  return c;
}
// A weeping willow: a short stout trunk, and a dome of long yellow withies hanging almost to the snow.
// (Drawn on the same sheet as the oaks, trunk and all, so that a swing or a nest goes where it would on one of them.)
function makeWillow(seed, small) {
  const rnd = rng(seed), c = mk(23, 30), g = c.getContext('2d'), base = small ? 12 : 0, s = small ? 0.6 : 1;
  const topY = x => Math.round(base + 3 + ((x - 11) / (9.5 * s)) ** 2 * 7 * s);
  // trunk and three limbs
  for (let y = 29; y >= 17 + base * 0.6; y--) { R(g, 10, y, 3, 1, '#5a4b44'); R(g, 12, y, 1, 1, '#463a36'); R(g, 10, y, 1, 1, '#6b5a51'); }
  R(g, 9, 29, 5, 1, '#463a36');
  for (const d of [-1, 0, 1]) {
    let x = 11 + d, y = 17 + base * 0.6;
    for (let i = 0; i < 12 * s; i++) { y -= 1; x += d * (i < 8 * s ? 0.75 : 0.3); R(g, Math.round(x), Math.round(y), 1, 1, d > 0 ? '#463a36' : '#5a4b44'); if (Math.round(y) <= topY(Math.round(x)) + 1) break; }
  }
  const x0 = Math.round(11 - 9 * s), x1 = Math.round(11 + 9 * s);
  for (let x = x0; x <= x1; x++) {
    if (rnd() < 0.14 && x !== x0 && x !== x1) continue;
    const side = (x - 11) / (9.5 * s), y0 = topY(x) + (rnd() < 0.4 ? 1 : 0);
    let len = Math.round(((Math.abs(side) < 0.22 ? 7 : 13) + rnd() * 7 - Math.abs(side) * 2) * s), dx = 0;
    for (let i = 0; i < len; i++) {
      const y = y0 + i;
      if (y > 27) break;
      if (i > 3 && rnd() < 0.12) dx += side < 0 ? -1 : 1;                       // a withy swings out a little as it falls
      const X = Math.max(0, Math.min(22, x + (Math.abs(dx) > 1 ? Math.sign(dx) : dx)));
      const col = i === 0 ? (rnd() < 0.75 ? '#f4f8fd' : '#dbe7f5') : rnd() < 0.1 ? '#eef4fb' : side > 0.3 ? (rnd() < 0.5 ? '#7d7040' : '#93844c') : side < -0.3 ? (rnd() < 0.5 ? '#cdbf80' : '#b3a366') : rnd() < 0.5 ? '#a8985c' : '#93844c';
      R(g, X, y, 1, 1, col);
    }
  }
  return c;
}
// A holly: dark, glossy and green all winter, and full of berries.
function makeHolly(seed, small) {
  const rnd = rng(seed), c = mk(23, 30), g = c.getContext('2d'), cy = small ? 20 : 13, ry = small ? 6 : 11, rx = small ? 5 : 8;
  R(g, 11, cy + ry - 2, 2, 31 - cy - ry, '#4a3d38'); R(g, 12, cy + ry - 2, 1, 31 - cy - ry, '#372d2a'); R(g, 10, 29, 4, 1, '#372d2a');
  for (let y = -ry; y <= ry; y++) {
    const t = (y + ry) / (2 * ry), hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / ((ry + 0.5) * (ry + 0.5)))) * (0.7 + 0.42 * t) + (rnd() - 0.5) * 1.5);
    for (let x = -hw; x <= hw; x++) {
      const side = x / (hw + 0.5);
      let col;
      if (t < 0.16 && rnd() < 0.9) col = side > 0.3 ? '#b4c7e2' : '#f4f8fd';
      else if (t < 0.6 && rnd() < 0.09) col = side > 0.2 ? '#b4c7e2' : '#eef4fb';                                // snow lodged on a bough
      else if (t > 0.86) col = side > 0 ? '#0f2a20' : '#16382a';
      else col = side > 0.3 ? (rnd() < 0.35 ? '#0f2a20' : '#16382a') : side < -0.45 ? (rnd() < 0.4 ? '#3f8058' : '#2f6644') : rnd() < 0.28 ? '#16382a' : '#1f4a34';
      R(g, 11 + x, cy + y, 1, 1, col);
    }
  }
  for (let k = 0; k < (small ? 4 : 11); k++) {             // berries, in twos and threes
    const y = Math.round(cy + (rnd() * 1.5 - 0.62) * ry), t = (y - cy + ry) / (2 * ry), hw = rx * Math.sqrt(Math.max(0, 1 - ((y - cy) / ry) ** 2)) * (0.7 + 0.42 * t) - 1, x = Math.round(11 + (rnd() * 2 - 1) * hw);
    if (hw < 1 || y >= cy + ry) continue;
    R(g, x, y, 1, 1, '#e2574c'); R(g, x + 1, y, 1, 1, '#b8362f'); if (rnd() < 0.5) R(g, x, y + 1, 1, 1, '#b8362f');
  }
  return c;
}
const LARCH = ['#5c3d1c', '#8c6124', '#b98a30', '#dcae4a'];
// How each kind of conifer is drawn at any size, and which of the grown ones are its own.
const CONE = [
  { name: 'Pine', from: 0, n: 10, opts: {} },
  { name: 'Blue spruce', from: 10, n: 3, opts: { greens: SPRUCE, wide: 0.27, snow: 0.04 } },
  { name: 'Slim fir', from: 13, n: 3, opts: { greens: FIR, wide: 0.17, snow: -0.08 }, slim: true },
  { name: 'Snowy pine', from: 16, n: 2, opts: { wide: 0.25, snow: 0.28 } },
  { name: 'Golden larch', from: 18, n: 3, opts: { greens: LARCH, wide: 0.24, snow: -0.1 } },
  { name: 'Scots pine', from: 21, n: 3, opts: { greens: SCOTS, wide: 0.24 }, scots: true }
];
for (let i = 0; i < 3; i++) CONIFERS.push([makeConifer(170 + i, 28 + i * 6, 5, CONE[4].opts)]);                                       // 18 to 20: larches, still gold
for (let i = 0; i < 3; i++) CONIFERS.push([makeScots(180 + i, 34 + i * 5)]);                                                           // 21 to 23: Scots pines
const BROAD = [
  { name: 'Oak', from: 0, n: 6, young: s => makeBare(70 + s % 3, 6, 2) },
  { name: 'Birch', from: 6, n: 2, young: s => makeBare(74 + s % 3, 7, 2, { pal: BIRCH, birch: true, spread: 1 }) },
  { name: 'Rowan', from: 8, n: 1, young: s => makeBare(78 + s % 3, 6, 2, { pal: ROWAN, berries: true, spread: 1.7 }) },
  { name: 'Willow', from: 9, n: 2, young: s => makeWillow(96 + s % 2, true) },
  { name: 'Holly', from: 11, n: 2, young: s => makeHolly(98 + s % 2, true) }
];
for (let i = 0; i < 2; i++) BARES.push([makeWillow(90 + i)]);                                                                           // 9, 10: willows
for (let i = 0; i < 2; i++) BARES.push([makeHolly(93 + i)]);                                                                            // 11, 12: hollies
// What the two planting tools offer, by name, in the order an item's `style` counts them.
export const TREE_KINDS = { pine: CONE.map(k => k.name), oak: BROAD.map(k => k.name) };

export const SNOWMAN = sprite([
  '..WWw..',
  '..WWo..',
  '.rrrrR.',
  't.WWw.t',
  '.tWWwt.',
  '.WWWww.',
  'WWWWwww',
  'WWWWwwd',
  '.WWwwd.'
], { W: '#f8fbff', w: '#cbd9ec', d: '#a9bddb', o: '#d9823f', r: '#a8443f', R: '#86343a', t: '#4a3d38' });

export const LAMP = sprite([
  '.W.',
  'kkk',
  'kgk',
  'kgk',
  'kkk',
  '.k.', '.k.', '.k.', '.k.', '.k.', '.k.',
  'kkk'
], { W: '#f4f8fd', k: '#2b2f3f', g: '#aeb9cc' });

/* ---------- people ---------- */
// Outfits: hat, scarf, jacket (lit side / shade side), hair.
const OUTFITS = [
  { H: '#a8443f', S: '#3d7f86', J: '#c99a45', j: '#a47a33' },
  { H: '#3d6f78', S: '#c9a86a', J: '#44629c', j: '#34497a' },
  { H: '#c99a45', S: '#a8443f', J: '#4d7a5a', j: '#3b6047' },
  { H: '#6d5a8c', S: '#e5dcc8', J: '#a85d3a', j: '#87482c' },
  { H: '#4d7a5a', S: '#c99a45', J: '#a8443f', j: '#86343a' },
  { H: '#e5dcc8', S: '#a8443f', J: '#3d6f78', j: '#2f565d' },
  { H: '#34497a', S: '#c8703a', J: '#8c8377', j: '#6f675d' },
  { H: '#8a4a68', S: '#8fb3c9', J: '#6d5a8c', j: '#56466f' },
  { H: '#c8703a', S: '#34497a', J: '#d8c9a4', j: '#b5a680' },
  { H: '#2f565d', S: '#d8a0a8', J: '#8a4a68', j: '#6c3851' }
];
export const N_PEOPLE = OUTFITS.length;
export const NAMES = ['Maren', 'Ilo', 'Tove', 'Anders', 'Wren', 'Kaisa', 'Birk', 'Petra', 'Oskar', 'Linnea', 'Sable', 'Nils', 'Junia', 'Emmet', 'Runa', 'Hollis', 'Vera', 'Aksel', 'Perrin', 'Solveig', 'Teo', 'Marit', 'Edda', 'Jonas',
  // a second two dozen, for a village grown past six households, so that nobody has to share a name
  'Signe', 'Rasmus', 'Alva', 'Corin', 'Greta', 'Lars', 'Idun', 'Matti', 'Freya', 'Osric', 'Liv', 'Halden', 'Saga', 'Elias', 'Ronja', 'Tobin', 'Astrid', 'Viggo', 'Mila', 'Soren', 'Inka', 'Bram', 'Ylva', 'Otso'];
const HAIR = ['#5a4033', '#33272a', '#a87a45', '#7a4a30', '#8c8a90'], SKIN = [['#e0b592', '#c79a78'], ['#c48f6a', '#a87552'], ['#8f6148', '#754c38'], ['#eac4a4', '#d0a585']];
// Every pose is a 5-wide figure drawn on a 17 x 17 sheet with its feet at (8, 15); children are a couple of pixels shorter.
const ROWS = {
  front: ['.HHH.', '.FFF.', '.FFf.', '.SSS.', 'JJJJj', 'JJJJj', '.JJj.', '.N.N.'],
  back: ['.HHH.', '.HHH.', '.hhh.', '.SSS.', 'JJJJj', 'JJJJj', '.JJj.', '.N.N.'],
  side: ['.HHH.', '.hFF.', '.hFF.', 'SSSS.', '.JJJ.', '.JJj.', '.JJj.', '.NN..'],
  sit: ['.HHH.', '.FFF.', '.FFf.', '.SSS.', 'JJJJj', '.JJj.'],
  up: ['J...j', 'JHHHj', 'JFFFj', '.FFf.', '.SSS.', '.JJj.', '.JJj.', '.JJj.', '.N.N.'],
  upback: ['J...j', 'JHHHj', 'JHHHj', '.hhh.', '.SSS.', '.JJj.', '.JJj.', '.JJj.', '.N.N.'],
  bend: ['......', '......', '...HHH', '.JSFFf', '.JJJ..', '.JJjJ.', '.JJ.J.', '.N.N..', '.N.N..'],
  bath: ['.TTT.', '.FFF.', '.FFf.', 'FFFFf'],
  lie: ['J.....J', '.JHHH.J', '..FFf..', '.JSSSj.', 'J.JJj.j', '..N.N..', '.N...N.']
};
// A calling (src/folk.js), and what goes with it: `wear` changes the outfit's colours, `apron` goes on over the jacket.
export const TRADES = {
  baker: { name: 'the baker', wear: { H: '#f1ece0' }, apron: '#f1ece0' },
  smith: { name: 'the smith', apron: '#4a382c' },
  storekeeper: { name: 'the storekeeper', apron: '#3f6b52' },
  innkeeper: { name: 'the innkeeper', apron: '#8a3a3a' },
  lamplighter: { name: 'the lamplighter', wear: { H: '#2b3148', J: '#3a4468', j: '#2b3350' }, badge: '#ffd98a' }
};
const LEGS = { front: ['.N...', '...N.', '.N.N.'], back: ['.N...', '...N.', '.N.N.'], side: ['N..N.', '.NN..', '.N.N.'] };
export function outfit(who, trade) {
  const T = TRADES[trade], o = { ...OUTFITS[who % OUTFITS.length], ...(T && T.wear) }, s = SKIN[(who * 7 + 3) % 4];
  return { ...o, F: s[0], f: s[1], h: HAIR[(who * 3 + 1) % 5], N: '#2b3148', T: who % 3 ? HAIR[(who * 3 + 1) % 5] : '#f4f8fd' };
}
const poses = new Map();
// pose: front back side (frames 0 and 1 walk, 2 stands), chop (0 axe up, 1 axe down), skate, sit, up, upback, bend, throw, lie
// dir: 1 faces right, -1 left. carry: log, wood, stone, hay, axe, box, sapling, stick, lantern, kettle, hat (and more: below).
// trade: someone with a calling dresses for it (TRADES below): an apron for whoever keeps a shop, a dark coat for the lamplighter.
export function person(who, kid, pose, f, dir, carry, trade) {
  const key = who + (kid ? 'k' : '') + pose + f + dir + (carry || '') + (trade ? '|' + trade : '');
  let c = poses.get(key);
  if (c) return c;
  if (pose.startsWith('ski')) {                          // on skis: the same figure, with a pair of them under it and a pole in each hand
    const base = pose.slice(3), o = OUTFITS[who % OUTFITS.length], sh = kid ? 10 : 9, ski = ['#a8443f', '#3d6f78', '#c99a45'][who % 3], pole = '#3a3640';
    c = mk(17, 17);
    const g = c.getContext('2d');
    if (base === 'side') {
      R(g, 4, 15, 10, 1, ski); R(g, 14, 14, 1, 1, ski);
      g.drawImage(person(who, kid, 'side', f, 1, null, trade), 0, 0);
      const lean = f ? 1 : 0;                              // one pole planted ahead, then behind
      R(g, 10, sh + 1, 1, 1, o.J);
      for (let k = 0; k < 5; k++) R(g, lean ? 11 + (k >> 1) : 10 - (k >> 1), sh + 2 + k, 1, 1, pole);
    } else {
      g.drawImage(person(who, kid, base, 2, 1, null, trade), 0, 0);
      R(g, 7, f === 0 ? 13 : 14, 1, 3, ski); R(g, 9, f === 1 ? 13 : 14, 1, 3, ski);
      R(g, 5, sh + 1, 1, 6, pole); R(g, 11, sh + 1, 1, 6, pole);
    }
    if (dir < 0) c = flip(c);
    poses.set(key, c);
    return c;
  }
  const T = TRADES[trade], pal = outfit(who, trade), o = pal;
  const base = pose === 'chop' || pose === 'throw' || pose === 'scoop' ? 'side' : pose === 'skate' ? 'front' : pose;
  let rows = ROWS[base].slice();
  if (pose === 'skate') rows.push(['.N.N.', 'N...N', '.N.N.'][f]);
  else if (LEGS[base]) rows.push(LEGS[base][pose === 'chop' || pose === 'throw' || pose === 'scoop' ? 2 : f]);
  if (base === 'bath') rows = kid ? rows.slice(0, 3) : rows;
  else if (kid && rows.length > 6 && base !== 'lie') rows.splice(base.startsWith('up') ? 5 : 4, base === 'bend' ? 1 : 2);
  c = mk(17, 17);
  const g = c.getContext('2d'), img = sprite(rows, pal), y0 = 15 - rows.length, x0 = base === 'lie' ? 5 : 6, sh = y0 + (kid ? 3 : 4);
  g.drawImage(img, x0, y0);
  const wood = '#6f5340', light = '#c9a57a', steel = '#aeb9cc';
  if (pose === 'chop') {
    if (f === 0) { R(g, 9, sh, 1, 1, o.J); R(g, 10, sh - 2, 1, 2, o.J); R(g, 9, sh - 4, 1, 2, '#8a6a52'); R(g, 8, sh - 5, 1, 1, '#8a6a52'); R(g, 6, sh - 6, 2, 2, steel); }
    else { R(g, 10, sh + 1, 1, 1, o.J); R(g, 11, sh + 1, 1, 1, '#8a6a52'); R(g, 12, sh + 2, 1, 1, '#8a6a52'); R(g, 13, sh + 2, 2, 2, steel); }
  }
  if (pose === 'throw') { if (f === 0) { R(g, 6, sh - 2, 1, 2, o.J); R(g, 6, sh - 3, 1, 1, '#ffffff'); } else R(g, 10, sh, 2, 1, o.J); }
  if (pose === 'scoop') {
    if (f === 0) { R(g, 10, sh + 1, 1, 1, o.J); R(g, 11, sh + 2, 1, 1, '#8a6a52'); R(g, 12, sh + 3, 1, 1, '#8a6a52'); R(g, 13, sh + 4, 2, 2, steel); R(g, 13, sh + 3, 3, 1, '#f8fbff'); }
    else { R(g, 10, sh, 1, 1, o.J); R(g, 11, sh - 1, 1, 1, '#8a6a52'); R(g, 12, sh - 2, 1, 1, '#8a6a52'); R(g, 13, sh - 4, 2, 2, steel); }
  }
  if (base === 'bath') { R(g, 5, 14, 7, 1, '#bfe0e2'); R(g, 4, 15, 9, 1, '#8fc0c6'); }
  const front = base === 'front' || base === 'sit', side = base === 'side';
  if (T && T.apron && !kid) {                             // over the jacket: all of it from the front, its edge from the side, its strings from behind
    if (front) { R(g, 7, sh + 1, 3, base === 'sit' ? 1 : 2, T.apron); R(g, 8, sh, 1, 1, T.apron); }
    else if (side) R(g, 9, sh + 1, 1, 2, T.apron);
    else if (base === 'back') R(g, 8, sh + 1, 1, 1, T.apron);
  }
  if (T && T.badge && !kid && (front || side)) R(g, front ? 8 : 9, sh, 1, 1, T.badge);
  if (carry === 'log') { R(g, 3, sh - 2, 11, 2, wood); R(g, 3, sh - 2, 11, 1, '#85684f'); R(g, 13, sh - 2, 1, 2, light); R(g, 3, sh - 2, 1, 2, light); }
  if (carry === 'wood' && base !== 'back') { const x = side ? 9 : 6; R(g, x, sh, side ? 4 : 5, 2, wood); R(g, x, sh, side ? 4 : 5, 1, '#85684f'); R(g, x + 1, sh, 1, 1, light); R(g, x + 3, sh + 1, 1, 1, light); }
  if (carry === 'hay') { if (base === 'back') { R(g, 5, sh, 1, 3, '#d9b860'); R(g, 11, sh, 1, 3, '#b9953f'); } else { const x = side ? 9 : 6, w = side ? 4 : 5; R(g, x, sh - 1, w, 4, '#d9b860'); R(g, x, sh - 1, w, 1, '#ecd589'); R(g, x + 1, sh + 2, 2, 1, '#b9953f'); R(g, x + w - 1, sh, 1, 2, '#b9953f'); R(g, x + (side ? 4 : -1), sh + 1, 1, 1, '#ecd589'); } }
  if (carry === 'stone' && base !== 'back') { const x = side ? 9 : 7; R(g, x, sh + 1, 4, 3, '#8c877f'); R(g, x, sh + 1, 4, 1, '#aaa6a8'); R(g, x + 3, sh + 2, 1, 2, '#5f5e68'); }
  if (carry === 'axe' && base !== 'bend') { R(g, 10, sh + 1, 1, 1, '#8a6a52'); R(g, 11, sh, 1, 1, '#8a6a52'); R(g, 12, sh - 2, 1, 2, '#8a6a52'); R(g, 12, sh - 3, 2, 2, steel); }
  if (carry === 'box' && base !== 'back') { const x = side ? 9 : 7; R(g, x, sh, 4, 3, '#8d6743'); R(g, x, sh, 1, 1, '#e2574c'); R(g, x + 1, sh, 1, 1, '#ffd98a'); R(g, x + 2, sh, 1, 1, '#6fb7ff'); R(g, x + 3, sh, 1, 1, '#7fd08a'); }
  if (carry === 'sapling') { R(g, 11, sh + 2, 1, 2, '#3f2f27'); R(g, 10, sh + 1, 3, 1, '#2a4f42'); R(g, 11, sh - 1, 1, 2, '#3a6650'); }
  if (carry === 'stick') { R(g, 11, sh + 1, 1, 1, wood); R(g, 12, sh, 1, 1, wood); R(g, 13, sh - 1, 1, 1, wood); R(g, 14, sh - 2, 1, 1, '#fdf6ea'); }
  if (carry === 'shovel' && base !== 'bend') { R(g, 10, sh - 3, 1, 8, '#8a6a52'); R(g, 10, sh - 5, 2, 2, steel); }
  if (carry === 'book') { if (base === 'back') R(g, 5, sh, 1, 2, '#efe6da'); else { R(g, 7, sh, 3, 2, '#efe6da'); R(g, 8, sh, 1, 2, '#a8443f'); } }
  if (carry === 'fish') { R(g, 11, sh + 1, 1, 3, '#8fa6bd'); R(g, 12, sh + 2, 1, 1, '#c9d7e4'); R(g, 11, sh + 4, 2, 1, '#8fa6bd'); }
  if (carry === 'pike') { R(g, 3, sh, 11, 2, '#6f8a6a'); R(g, 3, sh + 1, 11, 1, '#c5d0b4'); R(g, 14, sh - 1, 2, 4, '#587054'); R(g, 2, sh, 1, 1, '#587054'); R(g, 4, sh, 1, 1, '#1c1a20'); R(g, 9, sh - 1, 2, 1, '#587054'); }
  if (carry === 'loaf' && base !== 'back') { const x = side ? 8 : 6; R(g, x, sh + 1, 6, 1, '#d99a48'); R(g, x + 1, sh + 1, 1, 1, '#f0cf96'); R(g, x + 3, sh + 1, 1, 1, '#f0cf96'); R(g, x, sh + 2, 5, 1, '#b9762e'); }
  if (carry === 'parcel' && base !== 'back') { const x = side ? 9 : 7; R(g, x, sh + 1, 4, 3, '#b89870'); R(g, x, sh + 1, 4, 1, '#cfb28a'); R(g, x + 1, sh + 1, 1, 3, '#efe6da'); R(g, x, sh + 2, 4, 1, '#efe6da'); }
  if (carry === 'pail' && base !== 'bend') { const x = base === 'back' ? 4 : 11; R(g, x, sh + 2, 1, 1, '#3a3640'); R(g, x, sh + 3, 2, 2, '#8f9bb0'); R(g, x, sh + 3, 2, 1, '#c3ccd9'); }
  if (carry === 'kettle' && base !== 'bend') { const x = base === 'back' ? 3 : 11; R(g, x, sh + 1, 2, 1, '#2b2630'); R(g, x - 1, sh + 2, 4, 3, '#4d4958'); R(g, x - 1, sh + 2, 4, 1, '#77728a'); R(g, base === 'back' ? x - 2 : x + 3, sh + 3, 1, 1, '#4d4958'); }
  if (carry === 'hat' && base !== 'back') { const x = side ? 10 : 8; R(g, x, sh, 3, 3, '#2b2630'); R(g, x, sh + 2, 3, 1, '#a8443f'); R(g, x - 1, sh + 3, 5, 1, '#2b2630'); }
  if (carry === 'seed' && base !== 'back') { const x = side ? 10 : 8; R(g, x, sh + 1, 3, 3, '#cdb88a'); R(g, x, sh + 1, 3, 1, '#e6d6ae'); R(g, x + 1, sh, 1, 1, '#8a6a52'); }
  if (carry === 'paper' && base !== 'back') { const x = side ? 10 : 8; R(g, x, sh + 1, 2, 2, '#efe6da'); R(g, x, sh + 2, 2, 1, '#cfc4b2'); }
  if (carry === 'pole' && base !== 'bend') { R(g, 11, sh - 6, 1, 10, '#6f5340'); R(g, 11, sh - 8, 1, 2, '#ffd98a'); R(g, 10, sh - 7, 1, 1, '#f2913a'); }
  if (carry === 'hockey') { for (let k = 0; k < 5; k++) R(g, 10 + (k >> 1), sh + 1 + k, 1, 1, '#8a6a52'); R(g, 12, sh + 6, 3, 1, '#553d2e'); }
  if (carry === 'lantern' && (front || side || base === 'back')) { R(g, 11, sh + 1, 1, 1, '#2b2f3f'); R(g, 11, sh + 2, 2, 2, '#ffd98a'); R(g, 11, sh + 4, 2, 1, '#2b2f3f'); }
  if (dir < 0) c = flip(c);
  poses.set(key, c);
  return c;
}

/* ---------- dogs and deer ---------- */
// Walk reads the same frame as the view from above, including brief poses like a peck or a step.
// Keep that information with the cached picture, so neither view has to infer it from the other's pixels.
const animals = new Map(), frames = new WeakMap();
export const animalFrame = img => frames.get(img);
function animal(type, n, pose, dir, draw) {
  const key = type + ':' + n + ':' + pose, id = key + ':' + dir;
  if (!animals.has(id)) {
    const c = draw(), img = dir < 0 ? flip(c) : c;
    animals.set(id, img);
    frames.set(img, { key, type, n, pose, dir });
  }
  return animals.get(id);
}

const DOGS = [['#8a6a4a', '#6d5238', '#e9dcc6'], ['#3a3640', '#2a2730', '#e9e4da'], ['#c79a58', '#a67d42', '#f0e2c4'], ['#8d8d96', '#6d6d78', '#eef0f4']];
export function dog(kind, pose, dir) {
  return animal('dog', kind, pose, dir, () => {
    const [d, D, w] = DOGS[kind % DOGS.length], rows = {
      walk0: ['......D..', 't....ddd.', 'tddddddwk', '.ddddww..', '.d.D.d.D.'], walk1: ['......D..', 't....ddd.', '.tdddddwk', '.ddddww..', '..dD.dD..'],
      sit: ['....D..', '...ddd.', '...ddwk', 't.dddw.', '.tddw..', '..d.d..'], nap: ['.........', '..dddd...', '.ddddddD.', 'tdddDwwk.']
    }[pose];
    return sprite(rows, { d, D, w, t: D, k: '#1c1a20' });
  });
}
const DEER = { b: '#8f6f54', B: '#5f4838', w: '#e6dccb', l: '#b08e6e', e: '#6f5340', k: '#2a211d', a: '#cdbfa4' };
const deerRows = {
  up: ['..........e...', '..........bbe.', '..........bbbk', '..........bb..', '..bbbbbbbbbb..', 'wbblbblbbbb...', '.bbbblbbbb....', '.bwwwwwwbb....', '.b.b...b.b....', '.B.B...B.B....'],
  step: ['..........e...', '..........bbe.', '..........bbbk', '..........bb..', '..bbbbbbbbbb..', 'wbblbblbbbb...', '.bbbblbbbb....', '.bwwwwwwbb....', '..bb....bb....', '..BB....BB....'],
  sniff: ['..............', '..............', '..........e...', '..........bbe.', '..bbbbbbbbbbbk', 'wbblbblbbbb...', '.bbbblbbbb....', '.bwwwwwwbb....', '.b.b...b.b....', '.B.B...B.B....'],
  graze: ['..............', '..............', '..............', '..............', '..bbbbbbbbb...', 'wbblbblbbbbb..', '.bbbblbbbbbbb.', '.bwwwwwwb.bbe.', '.b.b...b.bbbb.', '.B.B...B.B..k.']
};
export function deer(stag, pose, dir) {
  return animal('deer', stag, pose, dir, () => {
    const c0 = sprite(deerRows[pose], DEER), c = mk(16, 14), g = c.getContext('2d');
    g.drawImage(c0, 1, 4);
    if (stag) {
      if (pose === 'sniff') g.translate(0, 2);
      if (pose === 'graze') { R(g, 13, 8, 1, 2, DEER.a); R(g, 14, 9, 1, 1, DEER.a); }
      else { R(g, 11, 1, 1, 3, DEER.a); R(g, 13, 2, 1, 2, DEER.a); R(g, 10, 1, 1, 1, DEER.a); R(g, 14, 1, 1, 2, DEER.a); R(g, 12, 2, 1, 1, DEER.a); }
    }
    return c;
  });
}

/* ---------- cats, a hare, a squirrel, and something larger ---------- */
const CATS = [['#3a3640', '#2a2730'], ['#c8853f', '#9c6230'], ['#8d8d96', '#6d6d78'], ['#e9e4da', '#c4bcae'], ['#5f4a3c', '#48372c']];
const kept = new Map();
const oneOf = (key, dir, make) => { const k = key + dir; if (!kept.has(k)) kept.set(k, dir < 0 ? flip(make()) : make()); return kept.get(k); };
export function cat(kind, pose, dir) {
  const [c, C] = CATS[kind % CATS.length], rows = {
    walk0: ['t.......', 't....c.c', '.t...ccc', '.ccccccc', '.cCcCcc.', '.c..c.c.'], walk1: ['.t......', 't....c.c', 't....ccc', '.ccccccc', '.cCcCcc.', '..cc.c..'],
    sit: ['c.c...', 'ccc...', 'ccc...', '.ccc..', '.cCcc.', '.c.cct'], loaf: ['.....c.c', '.ccccccc', 'ccCcCccc', 'tccccccc']
  }[pose];
  return animal('cat', kind, pose, dir, () => sprite(rows, { c, C, t: C }));
}
export const hare = (pose, dir) => animal('hare', 0, pose, dir, () => sprite({
  sit: ['...k.k', '...w.w', '...www', '.wwwwe', 'wwwwww', 'WwwWw.'], run: ['....kk.', '...ww..', 'wwwwwww', 'wwwwwe.', 'W....W.']
}[pose], { w: '#f3f6fb', W: '#c3d0e4', k: '#4a4650', e: '#3a3038' }));
export const squirrel = (f, dir) => animal('squirrel', 0, f, dir, () => sprite(f ? ['rr.....', 'rRr..r.', '.rrrrrk', '..r..r.'] : ['.rr....', 'rRr..r.', '.rrrrrk', '.r..r..'], { r: '#a8623a', R: '#7d4528', k: '#2a1c18' }));
const BEAR = { b: '#5f4636', B: '#463226', l: '#77594a', m: '#a98a6c', k: '#1c1512' };
export const bear = (pose, dir) => animal('bear', 0, pose, dir, () => sprite({
  walk0: ['...............b.b..', '....bbbbbb....bbbbb.', '..bbllllbbbbbbbbkbb.', '.bblllbbbbbbbbbbbbmm', '.bbbbbbbbbbbbbbbbbmk', '.bbbbbbbbbbbbbbbbb..', '.bbbbbbbbbbbbbb.....', '.bBBbbbbbBBbbb......', '.bB.bb...bB.bb......', '.BB.BB...BB.BB......'],
  walk1: ['...............b.b..', '....bbbbbb....bbbbb.', '..bbllllbbbbbbbbkbb.', '.bblllbbbbbbbbbbbbmm', '.bbbbbbbbbbbbbbbbbmk', '.bbbbbbbbbbbbbbbbb..', '.bbbbbbbbbbbbbb.....', '.bbbBBbbbbbBBb......', '..bbBb....bBbb......', '..BBB......BBB......'],
  soak: ['..b..b..', '.bbbbbb.', '.bkbbkb.', '.bbmmbb.', '.bbkkbb.', 'lbbmmbbl', 'wWWWWWWw'],
  rear: ['...b..b...', '..bbbbbb..', '..bkbbkb..', '..bbmmbb..', '..bbkkbb..', 'bbbbbbbbbb', 'bBbllllbBb', 'bBbllllbBb', '.bbllllbb.', '.bbllllbb.', '.bbbbbbbb.', '..bbbbbb..', '..bb..bb..', '..BB..BB..']
}[pose], { ...BEAR, w: '#8fc0c6', W: '#bfe0e2' }));
/* ---------- the barn's animals (src/stock.js) ---------- */
// Each is drawn facing right with its feet on the bottom row. pose: stand, walk0, walk1, or eat (head down).
// `n` is which one of its kind: the third sheep is the black one, the first hen is the cock.
const WOOL = [['#f4ecd8', '#cbbd9f', '#453c42'], ['#ece2cc', '#c2b396', '#332d33'], ['#5d525a', '#443b45', '#241f25']];
const SHEEP = {
  up: ['..wwwwww....', '.wwwwwwwwkk.', 'wwwwwwwwwkkk', 'wwwwwwwwWkk.', 'wWwwwwwWW...', '.WWWWWWW....'],
  down: ['..wwwwww....', '.wwwwwwww...', 'wwwwwwwwww..', 'wwwwwwwwWk..', 'wWwwwwwWWkk.', '.WWWWWWW.kkk'],
  stand: ['..k...k.....', '..k...k.....'], walk0: ['..k...k.....', '.k.....k....'], walk1: ['..k...k.....', '...k.k......'], eat: ['..k...k..kk.', '..k...k.....']
};
const GOAT = {
  up: ['........hh..', '.........ggg', 't........ggk', '.ggggggggg.b', '.gggggggg..b', '.gGgggGGg...'],
  down: ['............', '............', 't...........', '.ggggggggg..', '.ggggggggghh', '.gGgggGGgggg'],
  stand: ['.g.g...g.g..', '.g.g...g.g..', '.k.k...k.k..'], walk0: ['.g.g...g.g..', 'g..g...g..g.', 'k..k...k..k.'], walk1: ['.g.g...g.g..', '..gg....gg..', '..kk....kk..'], eat: ['.g.g...g.ggk', '.g.g...g.g.b', '.k.k...k.k..']
};
const COW = {
  up: ['.............h.h.', '............bbbb.', '.bbbbbbbbbbbbbkbb', 'tbbbwwbbbbbbbbbmm', 'tbbwwwwbbbwbbb.mm', 't.bbwwbbbwwwb....', '..bbbbbbbbwbb....', '..BBBBBBBBBBb....'],
  down: ['.................', '.................', '.bbbbbbbbbbbb....', 'tbbbwwbbbbbbbb...', 'tbbwwwwbbbwbbbb..', 't.bbwwbbbwwwbbbh.', '..bbbbbbbbwbbbbbh', '..BBBBBBBBBBbbkb.'],
  stand: ['..b.b...u.b.b....', '..b.b.....b.b....', '..k.k.....k.k....'], walk0: ['..b.b...u.b.b....', '.b..b....b..b....', '.k..k....k..k....'], walk1: ['..b.b...u.b.b....', '...bb......bb....', '...kk......kk....'],
  eat: ['..b.b...u.b.bbbb.', '..b.b.....b.b.mm.', '..k.k.....k.k....']
};
const DONKEY = {
  up: ['..........e.e..', '..........e.e..', '..........dddd.', '.........mddkdd', '.........mdd.ww', '.tddddddmdd....', '.tddddddddd....', '.tdDddddddd....', '..dwwwwwwdd....'],
  down: ['...............', '...............', '...............', '...............', '...............', '.tdddddddd.....', '.tddddddddm....', '.tdDdddddddm.e.', '..dwwwwwwdddde.'],
  stand: ['..d.d....d.d...', '..d.d....d.d...', '..k.k....k.k...'], walk0: ['..d.d....d.d...', '.d..d...d..d...', '.k..k...k..k...'], walk1: ['..d.d....d.d...', '...dd.....dd...', '...kk.....kk...'],
  eat: ['..d.d....d.ddkd', '..d.d....d.d.dw', '..k.k....k.k...']
};
const HEN = {
  stand: ['...r.', 't.hho', 'thhh.', '.y.y.'], walk0: ['...r.', 't.hho', 'thhh.', '.y.y.'], walk1: ['...r.', 't.hho', 'thhh.', '..y..'], eat: ['.....', 't....', 'thhhr', '.y.ho']
};
const COCK = {
  stand: ['....r.', 'T..hho', 'TT.hr.', 'TThhh.', '.hhHh.', '..y.y.'], walk0: ['....r.', 'T..hho', 'TT.hr.', 'TThhh.', '.hhHh.', '..y.y.'], walk1: ['....r.', 'T..hho', 'TT.hr.', 'TThhh.', '.hhHh.', '...y..'],
  eat: ['......', 'T.....', 'TT....', 'TThhh.', '.hhHhr', '..y.ho']
};
const FEATHERS = [['#b0602f', '#8a4724', '#2f4a3c'], ['#a9683a', '#845029', '#845029'], ['#efe7d6', '#c9bea6', '#c9bea6']];
export function stock(kind, n, pose, dir) {
  return animal(kind, n, pose, dir, () => {
    const body = (S, pal) => sprite(S[pose === 'eat' ? 'down' : 'up'].concat(S[pose]), pal);
    if (kind === 'sheep') { const [w, W, k] = WOOL[n % WOOL.length]; return body(SHEEP, { w, W, k }); }
    if (kind === 'goat') return body(GOAT, { g: '#d2b07a', G: '#a98552', h: '#efe6d2', b: '#efe6d2', t: '#a98552', k: '#33282a' });
    if (kind === 'cow') return body(COW, { b: '#9a5b3a', B: '#733f28', w: '#f0e6d4', m: '#e3b9a4', h: '#efe6d2', t: '#733f28', u: '#e3b9a4', k: '#2a1f1c' });
    if (kind === 'donkey') return body(DONKEY, { d: '#8f8b90', D: '#6e6a72', m: '#3d383f', w: '#e6dfd2', e: '#6e6a72', t: '#3d383f', k: '#27232a' });
    const [h, H, T] = FEATHERS[n % FEATHERS.length];
    return sprite((n % FEATHERS.length ? HEN : COCK)[pose], { h, H, T, t: H, r: '#c2403a', o: '#e0a040', y: '#c98a35' });
  });
}
// Hay forked out on the snow: a full heap, half of one, and what is left.
export const hay = k => oneOf('hay' + k, 1, () => sprite([
  ['..yY..', 'yYyyYy'], ['...ylY...', '.yYyyyYy.', 'yyYyylyYy'], ['....yly....', '..yYyyylY..', '.yyylyYyyy.', 'yYyyYyyylYy']
][k], { y: '#d9b860', Y: '#b9953f', l: '#ecd589' }));
// A sled, seen from the side, and the rope goes on when it is drawn.
export const sled = dir => oneOf('sled', dir, () => sprite(['.........r', 'bbbbbbbb.r', '.b....b.r.', 'rrrrrrrrr.'], { b: '#b08a68', r: '#a8443f' }));
// A ball of snow r pixels in radius, lit from the upper left: what somebody out walking rolls up for a snowman.
export const snowBall = r => oneOf('ball' + r, 1, () => {
  const n = r * 2 + 1, c = mk(n, n), g = c.getContext('2d');
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    if (x * x + y * y > (r + 0.4) * (r + 0.4)) continue;
    const k = (-x * 0.5 - y * 0.8) / Math.max(1, r);
    R(g, x + r, y + r, 1, 1, k > -0.15 ? '#f8fbff' : k > -0.62 ? '#cbd9ec' : '#a9bddb');
  }
  return c;
});
// A snowman as far as it has got: the bottom ball, or two of the three. Seven wide, standing on its bottom row.
export const snowPile = n => oneOf('pile' + n, 1, () => sprite(n > 1
  ? ['..WWw..', '.WWWww.', '.WWWwd.', '.WWWww.', 'WWWWwww', 'WWWWwwd', '.WWwwd.']
  : ['.WWWww.', 'WWWWwww', 'WWWWwwd', '.WWwwd.'], { W: '#f8fbff', w: '#cbd9ec', d: '#a9bddb' }));
// The horse that brings the sleigh by, in harness: standing, and two frames of a trot. Each world has its own (bay, black, dun or chestnut).
const COATS = [['#7a4f38', '#5c3a2a', '#2a211d'], ['#45404a', '#2f2b35', '#1c1a20'], ['#b98a52', '#96703f', '#efe2c6'], ['#9a5c3a', '#77442a', '#d9b98a']];
const HORSE = ['.............e.e...', '............mbbb...', '...........mmbkbb..', '..........mmbb.bbb.', '..........mmbb..bn.', '.t.bbbbccbbbcbb....', 'tt.bbbbbhbbbbgb....', 'tt.bbbbbhbbbbc.....', 't..bBBBBhBBBbb.....'];
const HLEGS = {
  stand: ['...bB......bB......', '...b.B.....b.B.....', '...b.B.....b.B.....', '...k.k.....k.k.....'],
  trot0: ['...bB......bB......', '..b..B.....b..B....', '.b....B...b....B...', '.k....k...k....k...'],
  trot1: ['...bB......bB......', '....bB.....bB......', '....Bb.....Bb......', '....kk.....kk......']
};
export const horse = (coat, pose, dir) => animal('horse', coat, pose, dir, () => {
  const [b, B, m] = COATS[coat % COATS.length];
  return sprite(HORSE.concat(HLEGS[pose]), { b, B, m, t: m, e: B, k: '#1c1a20', n: '#3a2a26', c: '#a8443f', g: '#e0b85a', h: '#3a2f2a' });
});
// The sleigh it pulls, with its driver on the box and a lantern on the dash. Passengers are drawn behind it, so its side hides their knees.
export const cutter = dir => oneOf('cutter', dir, () => sprite([
  '.................HHH.......',
  '.................HFF.......',
  '.................wFF...L...',
  'gg..............SSSS...k...',
  'rRg..............CCCq..gg..',
  'rRr..............CCC...rRg.',
  'rggggggggggggggggggggggggr.',
  'rrrrrrrrrrrrrrrrrrrrrrrrrr.',
  '.rrrrrrrrrrrrrrrrrrrrrrrr.k',
  '..dddddddddddddddddddddd..k',
  '...k.........k.......k...k.',
  '.kkkkkkkkkkkkkkkkkkkkkkkk..'
], { r: '#a8443f', R: '#c05a4c', d: '#86343a', g: '#d9b25a', k: '#3a3640', H: '#5a4636', F: '#e0b592', w: '#e9e4da', S: '#c99a45', C: '#2f565d', q: '#8a6a52', L: '#f0e2a8' }));
// A sleigh and eight, as a shadow.
export const SLEIGH = (() => {
  const c = mk(104, 20), g = c.getContext('2d'), d = sprite(['..........x.x.', '..........xx..', 'x........xxxx.', '.xxxxxxxxxxxxx', '.xxxxxxxxxx...', '.xx....xx.....', 'x.......xx....'], { x: '#0b1230' });
  for (let k = 0; k < 4; k++) { g.drawImage(d, 34 + k * 17, 6 + (k % 2)); g.drawImage(d, 37 + k * 17, 4 + (k % 2)); }
  R(g, 26, 11, 70, 1, '#0b1230');
  g.drawImage(sprite(['...xx.................', '..xxxx................', 'x.xxxx..xxx...........', 'xxxxxxxxxxxxx.......xx', 'xxxxxxxxxxxxxx.....xx.', '.xxxxxxxxxxxxxxxxxxxx.', '..xxxxxxxxxxxxxxxxxx..', '...x......x...........', 'xxxxxxxxxxxxxxxxxxxxx.'], { x: '#0b1230' }), 4, 6);
  return c;
})();
// Things found under the snow, as small pictures.
export const FIND_PIC = {
  mitten: sprite(['.rr.r', '.rr.r', 'rrrrr', 'rrrr.', 'wwww.'], { r: '#a8443f', w: '#efe6da' }),
  bell: sprite(['..g..', '.gGg.', '.gGg.', 'ggGgg', '..k..'], { g: '#c99a45', G: '#f0cf86', k: '#4a3d38' }),
  key: sprite(['ggg....', 'g.ggggg', 'ggg.g.g'], { g: '#d4a94e' }),
  box: sprite(['bbbbbbb', 'bBBBBBb', 'kkkgkkk', 'bBBgBBb', 'bbbbbbb'], { b: '#6f5340', B: '#8a6a52', k: '#3f332f', g: '#d4a94e' }),
  tune: sprite(['...gg..', '..g..g.', 'rrrrrrr', 'rRgggRr', 'rrrrrrr'], { r: '#7d4a5c', R: '#a06a7c', g: '#d4a94e' }),
  map: sprite(['ppppppp', 'pxppppp', 'ppqqppp', 'ppppqpp', 'pppppRp', 'ppppppp'], { p: '#e0cfa4', q: '#9c8560', x: '#6f8a6a', R: '#c2483c' }),
  coin: sprite(['.gg.', 'gGGg', 'gGgg', '.gg.'], { g: '#c99a45', G: '#f0cf86' }),
  marble: sprite(['.bb.', 'bWbb', 'bbgb', '.gb.'], { b: '#4d86b8', W: '#eef6ff', g: '#7fd0b8' })
};

const FOX = sprite([
  '.......o.o',
  'wO.....ooo',
  'oOoooooook',
  '.OoooooW..',
  '..k...k...'
], { o: '#c8703a', O: '#9c5230', w: '#efe6da', W: '#efe6da', k: '#3a2a26' });
export const FOXI = [FOX, flip(FOX)];                   // facing right, facing left

FOXI.forEach((img, i) => frames.set(img, { type: 'fox', dir: i ? -1 : 1, key: 'fox' }));
export { DOGS, CATS, DEER, BEAR, WOOL, FEATHERS, COATS };

const BP = { r: '#b8403c', o: '#d9823f' };
const sit = sprite(['.r.', 'rro', 'rr.'], BP);
export const BIRD = {
  sit: [sit, flip(sit)],
  up: sprite(['r.r', '.r.'], BP),
  down: sprite(['.r.', 'r.r'], BP)
};

// The small birds that come to a bird table: a dark cap, a white cheek, a yellow front.
const TP = { k: '#262a36', w: '#f1f4f8', y: '#e3c552', b: '#6c84a6' };
const tsit = sprite(['.kk', 'bwy', 'by.'], TP), tpeck = sprite(['...', 'bb.', 'bykw'], TP);
export const TIT = { sit: [tsit, flip(tsit)], peck: [tpeck, flip(tpeck)], up: sprite(['b.b', '.y.'], TP), down: sprite(['.k.', 'byb'], TP) };
for (const [type, set] of [['cardinal', BIRD], ['tit', TIT]]) {
  for (const [pose, pics] of Object.entries(set)) {
    for (const img of [pics].flat()) frames.set(img, { type, pose, key: type + pose });
  }
}

/* ---------- ponds: an uneven sheet of ice, drawn flat into the ground ---------- */
export const PRX = 38, PRY = 19, PW = 100, PH = 52;
export function pondR(ph, th) {
  return 1 + 0.11 * Math.sin(3 * th + ph[0]) + 0.06 * Math.sin(5 * th + ph[1]) + 0.04 * Math.sin(2 * th + ph[2]);
}
// < 1 is ice, < 1.07 is the trampled bank. p needs { x, y, ph }.
export function pondD(p, x, y) {
  const dx = (x - p.x) / PRX, dy = (y - p.y) / PRY;
  return Math.hypot(dx, dy) / pondR(p.ph, Math.atan2(dy, dx));
}
export function makePond(seed, form = 'fresh') {
  const r = rng(seed * 131 + 7), ph = [r() * 6.283, r() * 6.283, r() * 6.283];
  const c = mk(PW, PH), g = c.getContext('2d'), p = { x: PW / 2, y: PH / 2, ph };
  const ox = seed * 37, oy = seed * 11;
  for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
    const d = pondD(p, x, y);
    if (d >= 1.07) continue;
    let col;
    if (d < 1) {
      const n = fbm((x + ox) / 15 + 20, (y + oy) / 9 + 4), dust = fbm((x + ox) / 9 + 50, (y + oy) / 6 + 31);
      if (d > 0.9 && y < p.y - 3) col = '#7895b8';
      else if (d > 0.93) col = '#c3d8e8';
      else if (dust > (form === 'drifted' ? 0.38 : 0.63) + bayer(x, y) * 0.1) col = '#d5e3f0';
      else if (d < 0.55 && n > 0.42 + bayer(x, y) * 0.2) col = '#7d9dc0';
      else col = n > 0.4 + bayer(x, y) * 0.25 ? '#89a9c9' : '#9fbcd6';
    } else col = y < p.y ? '#cddbee' : '#f8fbff';
    R(g, x, y, 1, 1, col);
  }
  for (let i = 0; i < 3; i++) {                         // hairline cracks
    let x = p.x + (r() - 0.5) * 44, y = p.y + (r() - 0.5) * 18, a = r() * 6.28;
    const len = 12 + r() * 10;
    for (let s = 0; s < len; s++) {
      a += (r() - 0.5) * 0.7; x += Math.cos(a); y += Math.sin(a) * 0.6;
      if (pondD(p, Math.round(x), Math.round(y)) < 0.86) R(g, Math.round(x), Math.round(y), 1, 1, '#cfe2f0');
    }
  }
  if (form === 'rink' || form === 'fishing' || form === 'hockey') {
    // a cleared oval where the skaters go round, and a bench on the far bank
    for (let a = 0; a < 6.283; a += 0.03) {
      const x = Math.round(p.x + Math.cos(a) * 23), y = Math.round(p.y + 1 + Math.sin(a) * 9);
      if (pondD(p, x, y) < 0.9) R(g, x, y, 1, 1, '#d3e5f2');
    }
    let yb = 0;
    while (yb < p.y && pondD(p, p.x, yb) >= 1.07) yb++;
    R(g, p.x - 4, yb - 2, 9, 1, '#8a6a52'); R(g, p.x - 4, yb - 1, 1, 2, '#553d2e'); R(g, p.x + 4, yb - 1, 1, 2, '#553d2e');
  }
  if (form === 'hockey') {                               // a goal at either end: two posts, a bar and a bit of net, and a line across the middle
    for (const s of [-1, 1]) {
      const x = p.x + s * 27, y = p.y + 1;
      R(g, x, y - 4, 1, 8, '#b8483f'); R(g, x + s, y - 4, 2, 1, '#b8483f'); R(g, x + s, y + 3, 2, 1, '#b8483f');
      for (let j = -3; j < 3; j++) R(g, x + s * (1 + ((j + 4) % 2)), y + j, 1, 1, '#eef4fb');
    }
    for (let y = p.y - 7; y < p.y + 10; y += 2) R(g, p.x, y, 1, 1, '#c96a62');
  }
  if (form === 'fishing') {                              // a hole cut through the ice, with a tip-up flag beside it
    R(g, p.x + 11, p.y + 3, 4, 3, '#dbe7f5'); R(g, p.x + 12, p.y + 4, 2, 1, '#22324f');
    R(g, p.x + 15, p.y + 1, 1, 3, '#6f5340'); R(g, p.x + 16, p.y + 1, 1, 1, '#d2483e');
  }
  return { img: c, ph };
}

/* ---------- a hill: a mound of snow seen from the same angle as everything else, painted flat into the ground ---------- */
// The picture is the hill: whoever walks up the screen across it is walking up it, and the top of the mound is HH pixels
// above the middle of its footprint. (hx, hy) from the anchor is a point on the ground; hillAt says how high it stands there.
export const HRX = 36, HRY = 20, HH = 18, HILL_AX = HRX + 2, HILL_AY = HH + HRY + 8;
export const hillD = (p, x, y) => Math.hypot((x - p.x) / HRX, (y - p.y) / HRY);
export const hillAt = (gx, gy) => { const d = Math.hypot(gx / HRX, gy / HRY); return d >= 1 ? 0 : HH * (0.5 + 0.5 * Math.cos(Math.PI * d)); };
// is this pixel part of the picture? (the footprint, and the crown that stands up behind it)
export const onHill = (p, x, y) => hillD(p, x, y) < 1 || hillD(p, x, y + 11) < 0.76;
function makeHill(seed, form) {
  const W = HRX * 2 + 12, H = HILL_AY + HRY + 2, cx = HILL_AX, cy = HILL_AY, c = mk(W, H), g = c.getContext('2d');
  const TONE = ['#ffffff', '#f6f9fe', '#eaf1f9', '#dbe6f4', '#cbd9ee', '#bbcde8', '#a9bedf'], top = new Int16Array(W).fill(H), far = new Int16Array(H).fill(-1);
  // The sun is low in the south-west, as it is for the paths: the near side and the left are bright, the right falls away into shade.
  for (let gy = -HRY; gy <= HRY; gy += 0.25) for (let gx = -HRX; gx <= HRX; gx++) {      // back to front, so the near side hides the far
    const h = hillAt(gx, gy);
    if (h <= 0.05) continue;
    const nx = hillAt(gx - 1, gy) - hillAt(gx + 1, gy), ny = hillAt(gx, gy - 1) - hillAt(gx, gy + 1), l = Math.hypot(nx, ny, 2);
    const lit = (nx * -0.6 + ny * 0.4 + 2 * 0.7) / l - 0.7 + (fbm((gx + seed * 31) / 11, gy / 6 + seed) - 0.5) * 0.06;      // against flat snow
    const X = cx + gx, Y = Math.round(cy + gy - h), k = 2 - lit * (lit > 0 ? 9 : 6.5) + (bayer(X, Y) - 0.5) * 0.9;
    R(g, X, Y, 1, 1, TONE[Math.max(0, Math.min(6, Math.round(k)))]);
    if (Y < top[X]) top[X] = Y;
    if (X > far[Y]) far[Y] = X;
  }
  // and its shadow lies behind it and to the right, which is what gives it an edge against the snow beyond
  for (let x = 0; x < W; x++) if (top[x] < H) for (let d = 1; d <= 7; d++) { const y = top[x] - d; if (y >= 0 && bayer(x, y) < 1.15 - d / 6) R(g, x, y, 1, 1, d < 3 ? '#c4d4ea' : '#d3dfef'); }
  for (let y = 0; y < H; y++) if (far[y] >= 0 && y < cy + HRY - 3) for (let d = 1; d <= 8; d++) { const x = far[y] + d; if (x < W && bayer(x, y) < 1.15 - d / 7) R(g, x, y, 1, 1, d < 3 ? '#c4d4ea' : '#d3dfef'); }
  if (form !== 'fresh') {                                // the run: a groove worn straight down the near side, glazed where the runners go
    for (let gy = -1; gy <= HRY - 1; gy += 0.25) {
      const X = cx + Math.round(Math.sin(gy * 0.3 + seed) * 0.6), Y = Math.round(cy + gy - hillAt(0, gy));
      R(g, X - 2, Y, 1, 1, '#ffffff'); R(g, X - 1, Y, 3, 1, '#c6d6ec'); R(g, X, Y, 1, 1, (Y & 3) === 0 ? '#eef3fa' : '#d6e2f2'); R(g, X + 2, Y, 1, 1, '#b3c6e2');
    }
    R(g, cx - 5, cy - HH - 5, 1, 6, '#6f5340'); R(g, cx - 4, cy - HH - 5, 3, 2, '#c2483c'); R(g, cx - 4, cy - HH - 3, 1, 1, '#9c3434');      // and a flag at the top
  }
  if (form === 'jump') { const y = cy + HRY - 5; R(g, cx - 4, y, 9, 1, '#ffffff'); R(g, cx - 5, y + 1, 11, 2, '#f6f9fe'); R(g, cx - 5, y + 3, 11, 1, '#a9bedf'); R(g, cx - 3, y + 4, 7, 1, '#c4d4ea'); }      // a bump of packed snow at the bottom
  if (form === 'lit') for (const [gx, gy] of HILL_TORCH) { const X = cx + gx, Y = Math.round(cy + gy - hillAt(gx, gy)); R(g, X, Y - 4, 1, 5, '#4a3d38'); R(g, X, Y - 5, 1, 1, '#ffd98a'); R(g, X - 1, Y, 3, 1, '#b9cbe6'); }
  return c;
}
export const HILL_TORCH = [[-6, 2], [7, 7], [-7, 13], [8, 18]];      // torches down a lit run, as ground points from the anchor
export const hillTorch = k => { const [gx, gy] = HILL_TORCH[k]; return [gx, gy - Math.round(hillAt(gx, gy))]; };

/* ---------- the hot spring ---------- */
export const SRX = 23, SRY = 11;
export const springD = (p, x, y) => { const dx = (x - p.x) / SRX, dy = (y - p.y) / SRY; return Math.hypot(dx, dy) / pondR(p.ph, Math.atan2(dy, dx)); };
function makeSpring(seed, form) {
  const r = rng(seed * 57 + 3), ph = [r() * 6.283, r() * 6.283, r() * 6.283], W = 64, H = 36, c = mk(W, H), g = c.getContext('2d'), p = { x: W / 2, y: H / 2, ph };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = springD(p, x, y), b = bayer(x, y), n = fbm((x + seed) / 8, y / 5);
    let col = null;
    if (d < 1) col = d > 0.9 && y < p.y ? '#2f6a70' : d < 0.5 + n * 0.25 ? (n > 0.5 + b * 0.2 ? '#4f9ea0' : '#3f8a90') : d < 0.82 + b * 0.1 ? '#6fb6b4' : '#9fd0c8';
    else if (d < 1.16 + n * 0.08) col = n > 0.5 ? '#7a6f66' : '#63615e';                                     // bare wet ground round the edge
    else if (d < 1.34 + b * 0.1) col = n > 0.48 ? '#8a9a78' : '#b7c3c4';
    if (col) R(g, x, y, 1, 1, col);
  }
  if (form === 'bath') for (let a = 0; a < 26; a++) {    // somebody has set stones round it
    const th = a / 26 * 6.283, rr = pondR(ph, th) * 1.08, x = Math.round(p.x + Math.cos(th) * SRX * rr), y = Math.round(p.y + Math.sin(th) * SRY * rr), w = 2 + Math.floor(r() * 3);
    R(g, x - 1, y - 1, w, 2, r() < 0.5 ? '#7f7f8a' : '#696974'); R(g, x - 1, y - 2, w, 1, '#dfe7f2'); R(g, x - 1, y + 1, w, 1, '#4f4f5b');
  }
  return { img: c, ph };
}
function makeGifts(open) {
  const c = mk(13, 8), g = c.getContext('2d');
  if (open) { for (const [x, y, w, col] of [[0, 6, 4, '#a8443f'], [3, 7, 3, '#efe6da'], [7, 6, 3, '#4d7a5a'], [10, 7, 3, '#d4a94e'], [5, 5, 2, '#86343a']]) R(g, x, y, w, 1, col); return c; }
  for (const [x, y, w, h, a, b, t] of [[0, 3, 5, 5, '#a8443f', '#86343a', '#f0cf86'], [8, 4, 5, 4, '#44629c', '#34497a', '#f4f8fd'], [5, 5, 4, 3, '#4d7a5a', '#3b6047', '#e2574c']]) {
    R(g, x, y, w, h, a); R(g, x + w - 1, y, 1, h, b); R(g, x + (w >> 1), y, 1, h, t); R(g, x + (w >> 1) - 1, y - 1, 1, 1, t); R(g, x + (w >> 1) + 1, y - 1, 1, 1, t);
  }
  return c;
}
// A wall of snow blocks in a shallow curve; n of 8 courses laid. Finished, it gets a flag.
function makeFort(form, n) {
  const c = mk(28, 16), g = c.getContext('2d');
  const block = (x, y, w, k) => { R(g, x, y, w, 3, '#e6eef8'); R(g, x, y, w, 1, '#fbfdff'); R(g, x + w - 1, y, 1, 3, '#b7c9e4'); R(g, x, y + 2, w, 1, k ? '#c6d5ea' : '#b4c7e2'); };
  const at = k => [[1, 11], [7, 13], [13, 13], [19, 11], [2, 8], [8, 10], [14, 10], [19, 8]][k];
  if (form === 'ruin') { for (const k of [0, 1, 3]) block(...at(k), 6 - (k === 1 ? 2 : 0), 1); R(g, 12, 15, 9, 1, '#e6eef8'); return c; }
  for (let k = 0; k < n; k++) block(...at(k), k === 3 || k === 7 ? 7 : 6, k < 4);
  if (form === 'fort') { for (const x of [3, 10, 16, 22]) R(g, x, x === 3 || x === 22 ? 6 : 8, 3, 2, '#f4f8fd'); R(g, 24, 0, 1, 8, '#6f5340'); R(g, 20, 0, 4, 3, '#a8443f'); R(g, 20, 1, 1, 1, '#86343a'); }
  return c;
}

/* ---------- every form a placed thing can take ---------- */
// look(type, form, seed) gives what an item of that type looks like in that form: its sprite and how it sits on the ground.
// glow lists pixels that shine after dark ([x, y, colour, eyes?] from the sprite's top-left); lamps lists lantern flames
// (from the foot of the post).
const cache = new Map();
const memo = (key, make) => { let v = cache.get(key); if (!v) cache.set(key, v = make()); return v; };
const copy = (src, w, h) => { const c = mk(w || src.width, h || src.height); c.getContext('2d').drawImage(src, 0, 0); return c; };
const tree = img => ({ img, imgF: memo(img, () => flip(img)), h: img.height, hw: Math.max(2, (img.width >> 1) - 1) });
const SNOW = { W: '#f8fbff', w: '#cbd9ec', d: '#a9bddb', o: '#d9823f', r: '#a8443f', R: '#86343a', t: '#4a3d38', k: '#2b2f3f', b: '#8a6a52', g: '#4d7a5a', G: '#3b6047' };
const SCARVES = [['#a8443f', '#86343a', '#4d7a5a', '#3b6047'], ['#3d7f86', '#2f656b', '#c99a45', '#a47a33'], ['#c99a45', '#a47a33', '#44629c', '#34497a'], ['#4d7a5a', '#3b6047', '#a8443f', '#86343a'], ['#6d5a8c', '#56466f', '#c8703a', '#9c5230']];
const STONE = { g: '#7f7f8a', G: '#4f4f5b', s: '#f1f6fc' };

function makeSnag(seed) {
  const rnd = rng(seed), c = mk(9, 28), g = c.getContext('2d');
  R(g, 4, 3, 2, 25, '#5a4b44'); R(g, 5, 3, 1, 25, '#4a3d38'); R(g, 4, 2, 1, 1, '#5a4b44'); R(g, 4, 1, 1, 1, '#f4f8fd');
  for (let y = 6; y < 22; y += 3 + Math.floor(rnd() * 3)) {
    const left = rnd() < 0.5, len = 2 + Math.floor(rnd() * 2);
    R(g, left ? 4 - len : 6, y, len, 1, '#5a4b44'); R(g, left ? 4 - len : 6, y - 1, len, 1, '#eef4fb');
  }
  return c;
}
const overlay = (key, base, draw) => memo(key, () => {
  const img = copy(base), glow = [];
  draw(img.getContext('2d'), glow);
  return { img, h: img.height, hw: 4, glow };
});

/* ---------- firewood, felled trees and fires: what people make for themselves ---------- */
// A felled pine: the stump, and the trunk lying beside it with n logs still to carry off.
function makeFelled(n) {
  const len = 5 + n * 7, c = mk(8 + len, 8), g = c.getContext('2d'), rnd = rng(n + 3);
  R(g, 1, 4, 4, 4, '#4a3d38'); R(g, 1, 3, 4, 2, '#c9a57a'); R(g, 2, 3, 2, 1, '#dbbd94'); R(g, 1, 5, 1, 3, '#5a4b44');
  if (n) {
    R(g, 8, 4, len - 5, 3, '#4f4039'); R(g, 8, 4, len - 5, 1, '#6b5a51'); R(g, 8, 6, len - 5, 1, '#3a2f2b'); R(g, 7, 4, 1, 3, '#c9a57a');
    for (let x = 14; x < 8 + len - 5; x += 7) R(g, x, 4, 1, 3, '#2e2522');
    for (let x = 12; x < 8 + len; x++) if (rnd() < 0.55) { const y = 1 + Math.floor(rnd() * 6); R(g, x, y, 1, 1, rnd() < 0.35 ? '#f4f8fd' : rnd() < 0.5 ? '#2a4f42' : '#1a3632'); }
  }
  return c;
}
// A chopping block with a woodpile growing beside it; n is how many split logs are stacked (up to 12).
function makeWoodpile(n) {
  const c = mk(22, 14), g = c.getContext('2d');
  R(g, 1, 10, 5, 4, '#5a4b44'); R(g, 5, 10, 1, 4, '#453833'); R(g, 1, 9, 5, 2, '#c9a57a'); R(g, 2, 9, 3, 1, '#dbbd94');
  R(g, 4, 5, 1, 4, '#8a6a52'); R(g, 2, 7, 2, 2, '#aeb9cc'); R(g, 2, 8, 1, 1, '#8590a6');
  if (!n) return c;
  const top = Math.ceil(n / 4);
  R(g, 8, 13 - top * 3, 1, top * 3 + 1, '#3f2f27'); R(g, 21, 13 - top * 3, 1, top * 3 + 1, '#2e221d');
  for (let k = 0; k < n; k++) {
    const x = 9 + (k % 4) * 3, y = 11 - Math.floor(k / 4) * 3, a = hash2(k, 4);
    R(g, x, y, 3, 3, '#3a2a20'); R(g, x, y, 3, 2, a < 0.5 ? '#a58a6c' : '#b89870'); R(g, x + 1, y + 1, 1, 1, '#7d634a'); R(g, x, y, 1, 1, '#cfb28a');
    if (k + 4 >= n && n > 4 && a < 0.8) R(g, x, y - 1, 2, 1, '#f4f8fd');
  }
  return c;
}
// A ring of stones with log seats either side; n is how many armfuls of wood are laid (up to 3).
function makeFire(form, n) {
  const c = mk(37, 16), g = c.getContext('2d');
  for (const x of [0, 30]) {
    R(g, x, 9, 7, 3, '#5a4b44'); R(g, x, 9, 7, 1, '#efe6da'); R(g, x + 1, 9, 2, 1, '#f8fbff'); R(g, x, 11, 7, 1, '#3f332f'); R(g, x + (x ? 6 : 0), 9, 1, 3, '#c9a57a');
  }
  disc(g, 18, 11, 7, 3, form === 'lit' || form === 'embers' ? '#4a4248' : '#8f93a3'); disc(g, 18, 11, 5, 2, form === 'embers' ? '#33292b' : '#4c4850');
  for (let a = 0; a < 12; a++) {
    const x = 18 + Math.round(Math.cos(a * 0.5236) * 7.4), y = 11 + Math.round(Math.sin(a * 0.5236) * 3.2);
    R(g, x - 1, y, 2, 2, a % 2 ? '#7f7f8a' : '#696974'); if (Math.sin(a * 0.5236) < 0.4) R(g, x - 1, y, 2, 1, '#b7bac6');
  }
  const L = (x, y, w, h, col) => R(g, x, y, w, h, col);
  if (form === 'embers') { L(14, 11, 8, 1, '#2a2022'); L(16, 10, 5, 1, '#3a2a28'); }
  else {
    if (n >= 1) { L(14, 10, 9, 2, '#553d2e'); L(14, 10, 9, 1, '#7d5f48'); L(22, 10, 1, 2, '#c9a57a'); }
    if (n >= 2) for (let k = 0; k < 4; k++) { L(15 + k, 9 - k * 2, 1, 2, '#6f5340'); L(21 - k, 9 - k * 2, 1, 2, '#4a372b'); }
    if (n >= 3) { for (let k = 0; k < 5; k++) { L(16 + (k >> 1), 10 - k * 2, 1, 2, '#8a6a52'); L(20 - (k >> 1), 10 - k * 2, 1, 2, '#553d2e'); } L(18, 2, 1, 9, '#75594a'); L(18, 2, 1, 1, '#c9a57a'); }
  }
  return c;
}
// Flames, drawn straight onto the scene each frame: (x, y) is the middle of the fire.
export function flames(g, x, y, t, k) {
  for (let dx = -4; dx <= 4; dx++) {
    const n = Math.sin(t * 9 + dx * 1.7) * 0.5 + Math.sin(t * 13.3 + dx * 2.9) * 0.5, h = Math.round(((1 - Math.abs(dx) / 5.2) * 11 + n * 2.6) * k);
    if (h < 1) continue;
    R(g, x + dx, y - h, 1, h, '#d9542a');
    if (h > 3) R(g, x + dx, y - Math.round(h * 0.74), 1, Math.round(h * 0.74), '#f2913a');
    if (h > 5) R(g, x + dx, y - Math.round(h * 0.5), 1, Math.round(h * 0.5), '#ffd46e');
    if (h > 8) R(g, x + dx, y - Math.round(h * 0.28), 1, Math.round(h * 0.28), '#fff3c4');
  }
}
// Strings of lights wound round a pine, as glow points, with a star on top. `set` is which colours (one of LIGHT_SETS,
// counted from 1); with none the tree's own seed chooses among the first five, as it always has.
export const lightSet = (seed, set) => LIGHT_SETS[set ? (set - 1) % LIGHT_SETS.length : Math.floor(hash2(seed, 71) * 5)];
export function treeLights(img, seed, set) {
  const d = img.getContext('2d').getImageData(0, 0, img.width, img.height).data, out = [], cols = lightSet(seed, set), cx = img.width >> 1;
  const solid = (x, y) => x >= 0 && x < img.width && d[(y * img.width + x) * 4 + 3] > 0;
  let k = 0, top = 0;
  for (let y = 7; y < img.height - 5; y += 5) for (let dx = -cx; dx <= cx; dx += 2) {
    const yy = y + Math.round(dx * 0.28 + (1 - (dx / cx) ** 2) * 1.6), x = cx + dx;      // each turn sags, and slants round the tree
    if (solid(x, yy) && yy > 3 && yy < img.height - 4) out.push([x, yy, cols[k % cols.length], 0, k++]);
  }
  let sx = cx; while (top < img.height - 1 && !solid(sx, top)) { top++; if (top > 6) break; }      // the star sits on the very top, wherever that is
  if (top > 6) { top = 0; for (let x = 0; x < img.width; x++) if (solid(x, 0) || solid(x, 1)) { sx = x; break; } }
  out.push([sx, top, '#fff0b8', 0, 0], [sx - 1, top + 1, '#ffd98a', 0, 0], [sx + 1, top + 1, '#ffd98a', 0, 0], [sx, top + 1, '#fff6d8', 0, 0], [sx, top + 2, '#ffd98a', 0, 0]);
  return out;
}
// And on a tree with no needles: bulbs dotted along the branches.
function branchLights(img, seed, set) {
  const d = img.getContext('2d').getImageData(0, 0, img.width, img.height).data, out = [], cols = lightSet(seed, set);
  for (let y = 2; y < img.height - 7; y++) for (let x = 1; x < img.width - 1; x++) {
    if (!d[(y * img.width + x) * 4 + 3] || hash2(x * 7 + seed, y * 13 + 5) > 0.2 || out.some(p => Math.abs(p[0] - x) < 3 && Math.abs(p[1] - y) < 3)) continue;
    out.push([x, y, cols[out.length % cols.length], 0, out.length]);
  }
  return out;
}
// The midwinter tree: a fir cut for the purpose and stood in a tub. `k` is how much has been hung on it, 0 to 6, from
// the ground up as far as an arm will reach and then to the top; `lit` is the night itself, with every candle alight
// and the star on top of it shining.
export const BAUBLES = ['#d8453a', '#f0c04e', '#e8eefc', '#d8453a', '#6fb7ff', '#f0c04e'];
const dim = c => '#' + [1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * 0.62).toString(16).padStart(2, '0')).join('');
function yuleTree(k, lit) {
  const fir = memo('yulefir', () => makeConifer(431, 40, 5, { greens: FIR, wide: 0.21, snow: -0.22 }));
  const w = fir.width, h = fir.height + 1, img = mk(w, h), g = img.getContext('2d'), cx = w >> 1, glow = [];
  g.drawImage(fir, 0, 0);
  conifers.set(img, conifers.get(fir));
  R(g, cx - 3, h - 4, 7, 4, '#8a6a52'); R(g, cx - 3, h - 4, 7, 1, '#a58a6c'); R(g, cx + 2, h - 3, 2, 3, '#5e4636'); R(g, cx - 3, h - 2, 7, 1, '#6f5340');      // the tub, hooped
  const d = fir.getContext('2d').getImageData(0, 0, w, fir.height).data, solid = (x, y) => x >= 0 && x < w && y >= 0 && y < fir.height && d[(y * w + x) * 4 + 3] > 0;
  const from = fir.height - 5 - (fir.height - 9) * k / 6;      // everything below this is dressed
  let n = 0;
  // a garland in loops, as a string of lights goes round a pine; baubles between the loops; candles out at the tips
  for (let y = 8; y < fir.height - 6; y += 6) for (let dx = -cx; dx <= cx; dx++) {
    const yy = y + Math.round(dx * 0.2 + (1 - (dx / cx) ** 2) * 2), x = cx + dx;
    if (yy >= from && solid(x, yy) && solid(x - 1, yy) && solid(x + 1, yy) && (dx & 1)) R(g, x, yy, 1, 1, '#d9b860');
  }
  for (let y = 6; y < fir.height - 5; y++) for (let x = 1; x < w - 1; x++) {
    if (!solid(x, y) || !solid(x, y + 1) || hash2(x * 5 + 3, y * 11 + 7) > 0.17) continue;
    const c = BAUBLES[n++ % BAUBLES.length];
    if (y < from) continue;
    if (hash2(x * 3 + 1, y * 7 + 2) < 0.62 || !solid(x, y - 1)) { R(g, x, y, 1, 1, c); if (lit) glow.push([x, y, dim(c)]); }      // a bauble, which catches the light once there is some
    else { R(g, x, y - 1, 1, 1, lit ? '#ffe9a8' : '#efe6da'); R(g, x, y, 1, 1, '#efe6da'); if (lit) glow.push([x, y - 1, '#ffe9a8', 0, n]); }      // a candle
  }
  if (k >= 6) {                                          // and last of all the star
    let top = 0; while (top < 6 && !solid(cx, top)) top++;
    const pts = [[cx, top - 1, '#fff0b8'], [cx - 1, top, '#ffd98a'], [cx + 1, top, '#ffd98a'], [cx, top, '#fff6d8'], [cx, top + 1, '#ffd98a']];
    for (const [x, y, c] of pts) { R(g, x, Math.max(0, y), 1, 1, lit ? c : '#d9b860'); if (lit) glow.push([x, Math.max(0, y), c, 0, 0]); }
  }
  return { img, h, hw: cx - 1, ax: cx, ay: h, glow };
}
// The same tree on its way in, lying on a sled: drawn over the sled somebody is towing.
export const yuleLoad = dir => oneOf('yuleload', dir, () => sprite([
  '....g.g.g.....',
  '..GgggGgggGg..',
  'bbGGgGGGgGGGgg',
  '..GgGgGGgGgG..',
  '....G.G.G.....'
], { g: '#3a6650', G: '#1f4038', b: '#3f2f27' }));
// A tree with a string of lights put on it by hand: the same picture, and the bulbs on top of it.
const strungOf = new Map();
function strung(L, seed, set, pine) {
  const key = (set - 1) % LIGHT_SETS.length + (pine ? '' : '-' + seed % 7);
  let m = strungOf.get(L.img); if (!m) strungOf.set(L.img, m = {});
  if (!m[key]) {
    const img = copy(L.img), g = img.getContext('2d'), bulbs = pine ? treeLights(L.img, seed, set) : branchLights(L.img, seed, set);
    for (const [x, y, c] of bulbs) R(g, x, y, 1, 1, c);
    m[key] = { ...L, img, imgF: null, glow: (L.glow || []).concat(bulbs) };
  }
  return m[key];
}

// n is how many pieces are left or stacked (logs, firewood); style is which house design.
// style is which house design, or which kind of tree (see TREE_KINDS: a tree with none takes what its seed gives it);
// lights is which colours of bulb have been strung on it by hand (0 for none).
export function look(type, form, seed, n, style, lights) {
  const L = plain(type, form, seed, n, style, lights);
  if (!lights) return L;
  if (type === 'pine' && (form === 'young' || form === 'ancient')) return strung(L, seed, lights, true);
  if (type === 'oak' && form !== 'sapling') return strung(L, seed, lights, false);
  return L;
}
function plain(type, form, seed, n, style, lights) {
  const odd = hash2(seed, 53);                           // most pines are plain ones; some are spruces, firs or heavy with snow
  const kind = (type === 'pine' || type === 'oak') && style != null && style >= 0 ? style : -1, K = type === 'pine' && kind >= 0 ? CONE[kind % CONE.length] : null, B = type === 'oak' && kind >= 0 ? BROAD[kind % BROAD.length] : null;
  const pine = Math.floor(hash2(seed, 7) * hash2(seed, 13) * 10 + hash2(seed, 29) * 4) % 10;
  const v = K ? K.from + (K.from ? seed % K.n : pine) : odd < 0.15 ? 10 + seed % 3 : odd < 0.3 ? 13 + seed % 3 : odd < 0.42 ? 16 + seed % 2 : pine;
  const o = B ? B.from + seed % B.n : Math.floor(hash2(seed, 91) * 9);             // which grown oak (or birch, or rowan)
  const sm = seed % 20, sc = SCARVES[seed % 5], snowPal = { ...SNOW, r: sc[0], R: sc[1], g: sc[2], G: sc[3], B: '#553d2e' };
  switch (type + ':' + form) {
    // (a tree of a chosen kind is that kind from a sapling; the rest are plain green until they are grown, as they always were)
    case 'pine:sapling': return tree(K ? memo('ps' + kind + '-' + seed % 4, () => makeConifer(300 + seed % 4, 10, 3, K.opts)) : memo('ps' + seed % 4, () => makeConifer(300 + seed % 4, 10, 3)));
    case 'pine:young': return tree(K ? memo('py' + kind + '-' + seed % 4, () => makeConifer(320 + seed % 4, 18, K.slim ? 3 : 4, K.opts)) : memo('py' + seed % 4, () => makeConifer(320 + seed % 4, 18, 4)));
    case 'pine:grown': return tree(CONIFERS[v][0]);
    case 'pine:ancient': return tree(K ? memo('pa' + kind + '-' + seed % 3, () => K.scots ? makeScots(190 + seed % 3, 56) : makeConifer(340 + seed % 3, 56, 5, K.opts)) : memo('pa' + seed % 3, () => makeConifer(340 + seed % 3, 56)));
    case 'pine:festive': { const set = lights ? (lights - 1) % LIGHT_SETS.length : Math.floor(hash2(seed, 71) * 5); return memo('pf' + v + '-' + set, () => {
      const img = copy(CONIFERS[v][0]), g = img.getContext('2d'), glow = treeLights(CONIFERS[v][0], seed, set + 1);
      for (const [x, y, c] of glow) R(g, x, y, 1, 1, c);
      return { img, h: img.height, hw: (img.width >> 1) - 1, glow };
    }); }
    // the midwinter tree: n is how much has been hung on it so far
    case 'yule:stood': case 'yule:dressed': case 'yule:lit': { const k = form === 'stood' ? Math.max(0, Math.min(5, n | 0)) : 6; return memo('yule' + k + form, () => yuleTree(k, form === 'lit')); }
    case 'pine:felled': return memo('fell' + (n ?? 3) + (seed % 2), () => {
      const c = makeFelled(n ?? 3), left = seed % 2 === 1;
      return { img: left ? flip(c) : c, ax: left ? c.width - 4 : 3, ay: 8, small: true, hw: 4 };
    });
    case 'pine:stump': return { small: true, img: memo('stump', () => sprite(['.ss..', 'cssc.', 'bccB.', 'bbBB.', 'bbBBs'], { s: '#f4f8fd', c: '#c9a57a', b: '#5a4b44', B: '#453833' })) };
    case 'pine:snag': return tree(memo('sn' + seed % 3, () => makeSnag(60 + seed % 3)));
    case 'pine:log': return { small: true, img: memo('log', () => sprite([
      '..ssssssss....', '.sssssssssss..', 'cbbbbbbbbbbbb.', 'cBBBBBBBBBBBB.', '.BBBBBBBBBBB..'
    ], { s: '#f4f8fd', c: '#c9a57a', b: '#6b5a51', B: '#4a3d38' })) };

    case 'oak:sapling': return { h: 7, hw: 2, img: memo('os', () => sprite([
      '..t..', 't.t.t', '.ttt.', '..t..', '..t..', '..T..', '..T..'
    ], { t: '#6b5a51', T: '#4a3d38' })) };
    case 'oak:young': return tree(B ? memo('oy' + kind + '-' + seed % 6, () => B.young(seed)) : memo('oy' + seed % 3, () => makeBare(70 + seed % 3, 6, 2)));
    case 'oak:grown': return tree(BARES[o][0]);
    case 'oak:swing': return overlay('osw' + o, BARES[o][0], g => {
      const d = g.getImageData(16, 0, 1, 22).data;       // hang the ropes from the lowest branch overhead
      let y = 21; while (y > 8 && !d[y * 4 + 3]) y--;
      R(g, 16, y, 1, 26 - y, '#bfae93'); R(g, 15, 26, 3, 1, '#6f5340');
    });
    case 'oak:nest': return overlay('one' + o, BARES[o][0], g => { R(g, 9, 17, 5, 2, '#3a2a20'); R(g, 10, 16, 3, 1, '#6b5a51'); R(g, 10, 15, 3, 1, '#eef4fb'); });
    case 'oak:owl': return overlay('oow' + o, BARES[o][0], (g, glow) => {
      R(g, 11, 13, 3, 4, '#8a7a6a'); R(g, 11, 15, 3, 2, '#b7a996'); R(g, 11, 13, 1, 1, '#6b5d50'); R(g, 13, 13, 1, 1, '#6b5d50');
      R(g, 11, 14, 1, 1, '#2a2028'); R(g, 13, 14, 1, 1, '#2a2028');
      glow.push([11, 14, '#ffd45e', true], [13, 14, '#ffd45e', true]);
    });

    case 'oak:treehouse': return overlay('oth' + o, BARES[o][0], (g, glow) => {
      const d = g.getImageData(16, 0, 1, 22).data;       // the swing stays where it was
      let y = 21; while (y > 8 && !d[y * 4 + 3]) y--;
      R(g, 16, y, 1, 26 - y, '#bfae93'); R(g, 15, 26, 3, 1, '#6f5340');
      R(g, 5, 15, 12, 1, '#8a6a52'); R(g, 5, 16, 12, 1, '#4a372b');                      // the floor
      R(g, 6, 10, 9, 5, '#9a7a58'); R(g, 13, 10, 2, 5, '#7d6248'); for (const x of [8, 11]) R(g, x, 10, 1, 5, '#7d6248');      // board walls
      R(g, 5, 8, 11, 2, '#f4f8fd'); R(g, 12, 9, 4, 1, '#cbd9ec'); R(g, 7, 7, 7, 1, '#f4f8fd'); R(g, 5, 10, 11, 1, '#4e3a2e');   // a roof under snow
      R(g, 9, 12, 2, 2, '#2e3b52'); glow.push([9, 12, '#ffdf8e', 0], [10, 12, '#ffdf8e', 0], [9, 13, '#f7b65c', 0], [10, 13, '#f7b65c', 0]);
      R(g, 6, 17, 1, 13, '#8a6a52'); R(g, 8, 17, 1, 13, '#6f5340'); for (let ly = 18; ly < 30; ly += 3) R(g, 6, ly, 3, 1, '#bfae93');   // and the ladder
    });
    case 'oak:carved': return overlay('oca' + o, BARES[o][0], g => { for (const [x, y] of [[10, 22], [12, 22], [10, 23], [11, 23], [12, 23], [11, 24]]) R(g, x, y, 1, 1, '#d9b48a'); });
    case 'gifts:wrapped': return { small: true, img: memo('gw', () => makeGifts(false)) };
    case 'gifts:opened': return { small: true, img: memo('go', () => makeGifts(true)) };
    case 'fort:wall': case 'fort:fort': case 'fort:ruin': { const k = form === 'wall' ? n || 0 : 8; return { small: true, ax: 14, ay: 15, img: memo('fort' + form + k, () => makeFort(form, k)) }; }
    case 'rock:rock': return { small: true, img: memo('rk' + seed, () => makeRock(seed)) };
    case 'rock:den': return { small: true, img: memo('rd' + seed, () => {
      const img = copy(makeRock(seed)), g = img.getContext('2d'), cx = img.width >> 1;
      R(g, cx - 1, img.height - 2, 3, 2, '#231c22'); R(g, cx - 2, img.height - 1, 1, 1, '#8f8463'); R(g, cx + 2, img.height - 1, 1, 1, '#a89a72');
      return img;
    }) };
    case 'rock:mossy': return { small: true, img: memo('rm' + seed, () => {
      const img = makeRock(seed, ['#86a05c', '#5f7a48']), g = img.getContext('2d'), cx = img.width >> 1;
      R(g, cx - 2, 1, 2, 1, '#a9bf78'); R(g, cx + 1, 2, 1, 1, '#f1f6fc');
      return img;
    }) };
    case 'rock:seat': return { small: true, img: memo('rs' + seed, () => {       // swept off, with a pair of skates left against it
      const base = makeRock(seed, ['#9a9aa6', '#7f7f8a']), img = mk(base.width + 4, base.height), g = img.getContext('2d');
      g.drawImage(base, 0, 0);
      R(g, 1, 1, 2, 1, '#f1f6fc');
      const x = base.width, y = base.height - 3;
      R(g, x, y, 2, 2, '#6f5340'); R(g, x + 2, y + 1, 1, 1, '#6f5340'); R(g, x, y + 2, 4, 1, '#c3ccd9');
      return img;
    }), ax: (makeRock(seed).width >> 1) };
    case 'rock:cairn': return { small: true, img: memo('cairn', () => sprite([
      '...s...', '..gG...', '..ggG..', '.sss...', '.gggG..', '.ggGG..', 'sssss..', 'ggggGG.', 'gggGGG.'
    ], STONE)) };
    case 'rock:mound': return { small: true, img: memo('mound', () => sprite([
      '...sssss...', '.sssssssSS.', 'ssssssssSSS', '.sssssSSSS.'
    ], { s: '#f4f8fd', S: '#c4d4ea' })) };

    case 'snowman:fresh': return { small: true, img: memo('sf0' + sm, () => sprite([
      ...[[], ['..ggg..', '.ggggG.'], ['..bBB..', '..bBB..'], []][seed % 4],
      '..WWw..', '..WWo..', '.rrrrR.', 't.WWw.t', '.tWWwt.', '.WWWww.', 'WWWWwww', 'WWWWwwd', '.WWwwd.'
    ], snowPal)) };
    case 'snowman:dapper': return { small: true, img: memo('sd' + sm, () => sprite([
      ...[['...kkk...', '...kkk...', '..kkkkk..'], ['....W....', '...ggg...', '..gggGG..'], ['...bBB...', '...bBB...', '..bbBBB..'], ['...kkk...', '..kkkkk..']][seed % 4],
      '...WWw..b', '...WWo..b', '..rrrrR.b', '.t.WWw.tb', '..tWWwt.b', '..WWWww.b', '.WWWWwww.', '.WWWWwwd.'
    ], snowPal)) };
    case 'snowman:watchman': return { small: true, glow: [[9, 7, '#ffe9a8', 0], [9, 8, '#ffd98a', 0]], img: memo('sw' + sm, () => sprite([
      '...kkk....', '...kkk....', '..kkkkk...', '...WWw....', '...WWo....', '..rrrrR...', '.t.WWw.t.k.', '..tWWwt.kyk', '..WWWww.kyk', '.WWWWwww.kkk', '.WWWWwwd...'
    ], { ...snowPal, y: '#ffd98a' })), ax: 4 };
    case 'snowman:family': return { small: true, img: memo('sf' + sm, () => sprite([
      '...kkk.........', '...kkk.........', '..kkkkk........', '...WWw..b......', '...WWo..b......', '..rrrrR.b..WWw.',
      '.t.WWw.tb..WWo.', '..tWWwt.b..ggG.', '..WWWww.b.WWWww', '.WWWWwww..WWWwd', '.WWWWwwd...WWd.'
    ], snowPal)) };
    case 'snowman:slumped': return { small: true, img: memo('ss', () => sprite([
      '....WWw.', '....WWo.', '..rrrrR.', '..WWWw..', '.WWWWww.', 'WWWWWwww', 'WWWWWwwd', '.WWWwwd.'
    ], SNOW)) };
    case 'snowman:lump': return { small: true, img: memo('sl', () => sprite([
      '..WWw..', '.WWWrw.', 'WWWWwww', '.WWwwd.'
    ], SNOW)) };

    case 'lantern:new': return { small: true, img: LAMP, lamps: [[0, -10]] };
    case 'lantern:dim': return { small: true, lamps: [[0, -10]], img: memo('ld', () => {
      const img = copy(LAMP); R(img.getContext('2d'), 0, 1, 3, 1, '#f4f8fd'); return img;
    }) };
    case 'lantern:twin': return { small: true, lamps: [[-3, -11], [3, -11]], img: memo('lt', () => sprite([
      '.W.....W.', 'kkk...kkk', 'kgk...kgk', 'kgk...kgk', 'kkkkkkkkk',
      '....k....', '....k....', '....k....', '....k....', '....k....', '....k....', '....k....', '...kkk...'
    ], { W: '#f4f8fd', k: '#2b2f3f', g: '#aeb9cc' })) };

    case 'lantern:post': return { small: true, lamps: [[0, -14]], img: memo('lp', () => sprite([
      '..k..', '.WWW.', 'kkkkk', '.kgk.', '.kgk.', '.kgk.', '..k..', '.kkk.', '..k..', '..k..', '..k..', '..k..', '..k..', '..k..', '..k..', '..k..', '.kkk.'
    ], { W: '#f4f8fd', k: '#2b2f3f', g: '#aeb9cc' })) };

    // (a well with a roof keeps it when a hard frost ices it over: `n` is the buckets drawn, and four gave it the roof)
    case 'well:new': case 'well:frozen': if (form === 'frozen' && n >= 4) return plain(type, 'iced', seed, n, style, lights); return { small: true, ax: 7, ay: 9, img: memo('well' + form, () => {
      const ice = form === 'frozen', img = sprite([
        '....sssssss....',
        '..ssgkkkkkGss..',
        '.sggkkkkkkkGGs.',
        '.ggsssssssssGG.',
        '.gGggGgggGgGGG.',
        '.ggGgggGgggGGG.',
        '.gGggGgggGgGGG.',
        '..ggGgggGgGGG..',
        '...sssssssss...'
      ], { ...STONE, k: ice ? '#cfe2f0' : '#1b2438' }), g = img.getContext('2d');
      if (ice) { R(g, 5, 1, 4, 1, '#eef6ff'); R(g, 4, 2, 3, 1, '#a9c6de'); for (const x of [3, 6, 10]) R(g, x, 4, 1, 2 + (x % 2), '#dcebf7'); R(g, 4, 0, 7, 1, '#f8fbff'); }      // iced over, and icicles down the stones
      else { R(g, 6, 2, 2, 1, '#3f5a86'); R(g, 12, 6, 3, 3, '#8a6a52'); R(g, 12, 6, 3, 1, '#c9a57a'); R(g, 14, 7, 1, 2, '#6f5340'); }                                              // a glint of water, and a bucket
      return img;
    }) };
    case 'well:roofed': case 'well:wishing': case 'well:iced': return { small: true, ax: 7, ay: 20, glow: form === 'wishing' ? [[7, 12, '#ffd98a', 0, 3], [4, 6, '#e2574c', 0, 0], [10, 6, '#ffd98a', 0, 1]] : null, img: memo('well' + form, () => {
      const img = sprite([
        '.....bsssB.....',
        '...bsssssSSB...',
        '.bsssssssSSSSB.',
        'bsssSssssSSSSSB',
        'bbbbbbbbbbbBBBB',
        '..p.........P..',
        '..pwwwwwwwwwPc.',
        '..p....r....Pc.',
        '..p....r....P..',
        '..p....r....P..',
        '..p....u....P..',
        '..p.sssussss.P.',
        '..ssgkkkkkGss..',
        '.sggkkkkkkkGGs.',
        '.ggsssssssssGG.',
        '.gGggGgggGgGGG.',
        '.ggGgggGgggGGG.',
        '.gGggGgggGgGGG.',
        '..ggGgggGgGGG..',
        '...sssssssss...'
      ], { ...STONE, k: form === 'iced' ? '#cfe2f0' : '#1b2438', S: '#c4d4ea', b: '#6f5340', B: '#4a372b', p: '#8a6a52', P: '#5e4636', w: '#9a7a58', r: '#cdbfa4', u: '#8a6a52', c: '#3a3640' }), g = img.getContext('2d');
      R(g, 2, 11, 1, 1, '#8a6a52'); R(g, 12, 11, 1, 1, '#5e4636');
      if (form === 'iced') { R(g, 5, 12, 4, 1, '#eef6ff'); R(g, 4, 13, 3, 1, '#a9c6de'); for (const x of [3, 6, 10]) R(g, x, 15, 1, 2 + (x % 2), '#dcebf7'); for (const x of [1, 5, 9, 13]) R(g, x, 5, 1, 1 + (x % 4 === 1 ? 1 : 0), '#dcebf7'); }      // iced over, and icicles from the eaves
      else R(g, 6, 13, 2, 1, '#3f5a86');
      if (form === 'wishing') { for (let x = 1; x < 14; x += 2) R(g, x, 5 + (x % 4 === 1 ? 0 : 1), 1, 1, '#3a6650'); R(g, 4, 6, 1, 1, '#c2483c'); R(g, 10, 6, 1, 1, '#e0b85a'); R(g, 7, 12, 1, 1, '#e0b85a'); }
      return img;
    }) };
    case 'feeder:bare': case 'feeder:stocked': case 'feeder:capped': return { small: true, ax: 3, ay: 10, roost: [[-2, -9], [2, -9]], img: memo('bt' + form, () => {
      const img = sprite([
        form === 'capped' ? '.sssss.' : '.......',
        form === 'capped' ? 'sssssSS' : form === 'stocked' ? '.o.oo..' : 's.ss.s.',
        'bbbbbbB',
        '...p...', '...p...', '...p...', '...p...', '...p...', '...p...', '..sps..'
      ], { s: '#f4f8fd', S: '#c4d4ea', b: '#9a7a58', B: '#6f5340', p: '#6f5340', o: '#d9b860' });
      return img;
    }) };
    case 'feeder:busy': return { small: true, ax: 4, ay: 13, roost: [[-2, -8], [1, -8], [0, -12]], img: memo('btbusy', () => sprite([
      '...sss...',
      '.sssssSS.',
      'rrrrrrrRR',
      '.p.....P.',
      '.p.o.oo.P',
      'bbbbbbbBB',
      '....p..n.',
      '....p..f.',
      '....p..f.',
      '....p....', '....p....', '....p....', '...sps...'
    ], { s: '#f4f8fd', S: '#c4d4ea', r: '#8a4a3a', R: '#6c3a2e', b: '#9a7a58', B: '#6f5340', p: '#6f5340', P: '#553d2e', o: '#d9b860', n: '#4a4650', f: '#e9e0cc' })) };

    // the notice board: n is how many notices are pinned up on it (three at most)
    case 'board:bare': case 'board:pinned': { const k = Math.max(0, Math.min(3, n | 0)); return { small: true, ax: 6, ay: 13, img: memo('board' + k, () => {
      const img = sprite([
        '..sssssssss..',
        '.rrrrrrrrrrR.',
        '.pbbbbbbbbbP.', '.pbbbbbbbbbP.', '.pbbbbbbbbbP.', '.pbbbbbbbbbP.', '.pbbbbbbbbbP.',
        '.pBBBBBBBBBP.',
        '.p.........P.', '.p.........P.', '.p.........P.', '.p.........P.',
        'sps.......sPs'
      ], { s: '#f4f8fd', r: '#6f5340', R: '#4a372b', p: '#8a6a52', P: '#5e4636', b: '#9a7a58', B: '#7a5f45' }), g = img.getContext('2d');
      [[3, 3], [6, 2], [8, 3]].slice(0, k).forEach(([x, y], i) => { R(g, x, y, 2, 3, '#efe6da'); R(g, x, y + 2, 2, 1, '#cfc4b2'); R(g, x + (i % 2), y, 1, 1, '#c2483c'); });      // a sheet of paper, and its pin
      return img;
    }) }; }
    case 'woodpile:block': case 'woodpile:few': case 'woodpile:stack': case 'woodpile:full': {
      const k = n ?? { block: 0, few: 3, stack: 7, full: 12 }[form];
      return { small: true, img: memo('wp' + k, () => makeWoodpile(k)), ax: 11, ay: 14 };
    }
    case 'fire:ring': case 'fire:laid': case 'fire:lit': case 'fire:embers': {
      const k = form === 'ring' ? n ?? 0 : 3;
      return { small: true, img: memo('fire' + form + k, () => makeFire(form, k)), ax: 18, ay: 13, glow: form === 'embers' ? [[15, 11, '#e2602e', 0, 0], [18, 10, '#f7913c', 0, 1], [20, 11, '#d9482a', 0, 2], [17, 11, '#f7b65c', 0, 1]] : null };
    }
  }
  if (type === 'cabin') return house(style || 0, form, seed, lights);
  if (WORKS[type]) return workLook(type, form, n, lights);
  if (type === 'spring') {
    const p = memo('spring' + seed + form, () => makeSpring(seed, form));
    return { img: p.img, ph: p.ph, ax: 32, ay: 18, flat: true };
  }
  if (type === 'hill') {
    const k = seed % 3;
    return { img: memo('hill' + k + form, () => makeHill(k, form)), ax: HILL_AX, ay: HILL_AY, flat: true };
  }
  if (type === 'pond') {
    const p = memo('pond' + seed + form, () => makePond(seed, form));
    return { img: p.img, ph: p.ph, ax: PW / 2, ay: PH / 2, flat: true };
  }
  throw new Error('no look for ' + type + ':' + form);
}

// A small wooden signpost marking a plot you could claim; the carved snowflake is picked out in gold once you can afford it.
const signRows = [
  '.sssssss.',
  'bbbbbbbbb',
  'bbbbfbbbb',
  'bbfbfbfbb',
  'bbbfffbbb',
  'bbfbfbfbb',
  'bbbbfbbbb',
  'BBBBBBBBB',
  '....p....', '....p....', '....p....', '....p....'
];
const signPal = { s: '#f4f8fd', b: '#8a6a52', B: '#553d2e', p: '#6f5340' };
export const SIGN = sprite(signRows, Object.assign({ f: '#6f5340' }, signPal));
export const SIGN_ON = sprite(signRows, Object.assign({ f: '#ffd98a' }, signPal));

// The snowflake that stands for the game's currency, as a data URL for the page's own controls.
export const FLAKE_URL = sprite(['..#..', '#.#.#', '.###.', '#.#.#', '..#..'], { '#': '#eef3ff' }).toDataURL();

/* ---------- toolbar icons, each drawn to fit a 16 x 16 tile ---------- */
export const ICONS = {
  pine: makeConifer(104, 15),
  oak: sprite([
    '..t...t...t..',
    '...t..t..t...',
    't...t.t.t...t',
    '.t...tTt...t.',
    '..t...T...t..',
    '...tt.T.tt...',
    '.....tTt.....',
    '......T......',
    '......T......',
    '......T......',
    '.....TTT.....'
  ], { t: '#8a766b', T: '#6b5a51' }),
  rock: makeRock(2),
  cabin: sprite([
    '..........ss....',
    '..........kk....',
    '..sssssssskkss..',
    '.ssssssssssssss.',
    'ssssssssssssssss',
    'SSSSSSSSSSSSSSSS',
    '.wwwwwwwwwwwwww.',
    '.wyywwwddwwyyww.',
    '.wyywwwddwwyyww.',
    '.wwwwwwddwwwwww.',
    '.WWWWWWddWWWWWW.'
  ], { s: '#eaf1f9', S: '#b4c7e2', k: '#85858f', w: '#8a6a52', W: '#553d2e', y: '#ffdf8e', d: '#3a2a20' }),
  lantern: sprite([
    '.W.',
    'kkk',
    'kyk',
    'kyk',
    'kkk',
    '.k.', '.k.', '.k.', '.k.', '.k.', '.k.',
    'kkk'
  ], { W: '#f4f8fd', k: '#8f9bb8', y: '#ffdf8e' }),
  snowman: SNOWMAN,
  well: sprite([
    '....bsssB....',
    '..bsssssSSB..',
    'bsssssssSSSSB',
    'bbbbbbbbbbBBB',
    '.p.........P.',
    '.pwwwwwwwwwP.',
    '.p....r....P.',
    '.p....u....P.',
    '.ssgkkkkkGss.',
    'sggkkkkkkkGGs',
    'ggsssssssssGG',
    'gGggGgggGgGGG',
    'ggGgggGgggGGG',
    '.ggGgggGgGGG.'
  ], { s: '#eaf1f9', S: '#b4c7e2', g: '#8f8f9a', G: '#5f5f6b', k: '#1b2438', b: '#8a6a52', B: '#553d2e', p: '#a08060', P: '#6f5340', w: '#b89870', r: '#d9ccb0', u: '#a08060' }),
  feeder: sprite([
    '....sss....',
    '..sssssSS..',
    'rrrrrrrrRRR',
    '..p.....P..',
    '..p.k.y.P..',
    '..p.bwy.P..',
    '.bbbbbbbBB.',
    '.....p.....', '.....p.....', '.....p.....', '.....p.....', '.....p.....', '.....p.....', '....sps....'
  ], { s: '#eaf1f9', S: '#b4c7e2', r: '#a8584a', R: '#86443a', b: '#b89870', B: '#8a6a52', p: '#a08060', P: '#6f5340', k: '#3a4052', w: '#f1f4f8', y: '#e3c552' }),
  hill: sprite([
    '......wwww......',
    '....wwwwWwss....',
    '...wwwwwrWwsss..',
    '..wwwwwwWrwwsss.',
    '.wwwwwwwrWwwwsss',
    'wwwwwwwwWrwwwwss',
    'wwwwwwwwrWwwwwss',
    '.swwwwwwWrwwwss.',
    '..sssswwrWwsss..'
  ], { w: '#f4f8fd', W: '#dbe6f4', r: '#b9cbe6', s: '#b4c7e2' }),
  pond: sprite([
    '....iiiiiii.....',
    '..iiiiIIiiiiii..',
    '.iiiIIiiiiiiiii.',
    'iiiiiiiiiIIiiiii',
    'iiiiiiiiiiiiiiii',
    '.iiiIiiiiiiiiii.',
    '..iiiiiiiiiii...',
    '.....iiiiii.....'
  ], { i: '#9fbcd6', I: '#e3eef8' }),
  lights: sprite([
    'w..............w',
    '.w............w.',
    '.rww........wwg.',
    '.r..ww....ww..g.',
    '...y..wwww..b...',
    '...y...r....b...',
    '.......r........'
  ], { w: '#8f9bb8', r: '#e2574c', y: '#ffd98a', b: '#6fb7ff', g: '#7fd08a' }),
  path: sprite([
    '.....pqp........',
    '....pppq........',
    '....qpppp.......',
    '.....ppqpp......',
    '......ppppq.....',
    '.......qpppp....',
    '.......ppppqp...',
    '......ppqpppp...',
    '.....pppppqp....',
    '....qpppppp.....',
    '...ppppqppp.....',
    '..pppqppppp.....'
  ], { p: '#c9d5e8', q: '#958a82' }),
  move: sprite([
    '......#......',
    '.....###.....',
    '....#.#.#....',
    '......#......',
    '..#...#...#..',
    '.#....#....#.',
    '#############',
    '.#....#....#.',
    '..#...#...#..',
    '......#......',
    '....#.#.#....',
    '.....###.....',
    '......#......'
  ], { '#': '#b6c0d4' }),
  shovel: sprite([
    '......hh.',
    '.....h..h',
    '......hh.',
    '.....h...',
    '.....h...',
    '....h....',
    '....h....',
    '...h.....',
    '..mmm....',
    '.mmmmm...',
    '.mmmmm...',
    '.mmmmm...',
    '..mmm....'
  ], { h: '#b08a68', m: '#b6c0d4' })
};
