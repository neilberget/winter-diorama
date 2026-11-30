// Every piece of pixel art in the scene: natural colours, no outlines. Light comes from the left.
import { rng, mk, R, sprite, flip, fbm, bayer, hash2 } from './util.js';

function makeConifer(seed, H, minHW = 5) {
  const rnd = rng(seed), trunk = 3, crown = H - trunk;
  const maxHW = Math.max(minHW, Math.round(H * 0.23));
  const w = maxHW * 2 + 3, c = mk(w, H), g = c.getContext('2d'), cx = w >> 1;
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
        const pSnow = (lp < 0.34 ? 0.92 : lp < 0.6 ? 0.55 : 0.08) + (Math.abs(side) > 0.75 ? 0.15 : 0) - (side > 0.3 ? 0.12 : 0);
        let col;
        if (rnd() < pSnow) col = side > 0.25 ? '#b4c7e2' : (lp < 0.34 || rnd() < 0.6 ? '#f4f8fd' : '#dbe7f5');
        else if (lp > 0.8) col = side > 0 ? '#12272a' : '#1a3632';
        else if (side > 0.2) col = rnd() < 0.3 ? '#12272a' : '#1a3632';
        else if (side < -0.5) col = rnd() < 0.5 ? '#3a6650' : '#2a4f42';
        else col = rnd() < 0.25 ? '#1a3632' : '#2a4f42';
        R(g, cx + dx, yy, 1, 1, col);
      }
    }
    y += p;
  }
  return c;
}

function makeBare(seed, len = 10, depth = 3) {
  const rnd = rng(seed), w = 23, h = 30, c = mk(w, h), g = c.getContext('2d');
  const seg = (x, y, a, len, d) => {
    let px = x, py = y;
    for (let i = 0; i < len; i++) {
      px += Math.cos(a); py -= Math.sin(a);
      const ix = Math.round(px), iy = Math.round(py);
      R(g, ix, iy, d === 0 ? 2 : 1, 1, d === 0 ? '#4a3d38' : '#5a4b44');
      if (d === 0) R(g, ix, iy, 1, 1, '#6b5a51');
      if (d > 0 && rnd() < 0.45) R(g, ix, iy - 1, 1, 1, '#eef4fb');
    }
    if (d < depth) {
      const kids = d === 0 ? 3 : 2;
      for (let i = 0; i < kids; i++) seg(px, py, a + (rnd() - 0.5) * 1.5 + (i - (kids - 1) / 2) * 0.5, len * (0.55 + rnd() * 0.2), d + 1);
    }
  };
  seg(11, h, Math.PI / 2 + (rnd() - 0.5) * 0.2, len, 0);
  return c;
}

export function makeRock(seed) {
  const rnd = rng(seed), rx = 3 + Math.floor(rnd() * 3), ry = 2 + Math.floor(rnd() * 2);
  const w = rx * 2 + 1, h = ry * 2 + 2, c = mk(w, h), g = c.getContext('2d');
  for (let y = -ry; y <= ry; y++) {
    const hw = Math.floor(rx * Math.sqrt(1 - (y * y) / ((ry + 0.5) * (ry + 0.5))));
    for (let x = -hw; x <= hw; x++) {
      let col;
      if (y < 0 || (y === 0 && rnd() < 0.5)) col = x > hw * 0.3 ? '#bccbe3' : '#f1f6fc';
      else col = x > hw * 0.2 ? '#4f4f5b' : (rnd() < 0.3 ? '#7f7f8a' : '#696974');
      R(g, rx + x, ry + 1 + y, 1, 1, col);
    }
  }
  return c;
}

// Cabin window glass at (ox, oy) = the cabin sprite's top-left: dark by day, glowing when lit.
export function panes(g, ox, oy, lit) {
  for (const x of [9, 42]) {
    R(g, ox + x, oy + 39, 9, 7, lit ? '#ffdf8e' : '#394861');
    R(g, ox + x, oy + 43, 9, 3, lit ? '#f7b65c' : '#2e3b52');
    if (!lit) { R(g, ox + x + 1, oy + 40, 2, 1, '#8ea3c4'); R(g, ox + x + 6, oy + 44, 2, 1, '#52648a'); }
    else R(g, ox + x, oy + 39, 2, 1, '#fff4cf');
    R(g, ox + x + 4, oy + 39, 1, 7, '#8f7a60');
    R(g, ox + x, oy + 42, 9, 1, '#8f7a60');
  }
}

function makeCabin() {
  const c = mk(60, 54), g = c.getContext('2d'), rnd = rng(21);
  const W1 = '#8a6a52', W2 = '#6f5340', W3 = '#553d2e', W4 = '#3a2a20', SN = '#eaf1f9', SS = '#c4d4ea';
  R(g, 3, 32, 54, 20, W2);
  R(g, 3, 34, 54, 2, W4);
  for (let y = 36; y < 51; y += 4) { R(g, 3, y, 54, 1, W1); R(g, 3, y + 3, 54, 1, W3); }
  R(g, 3, 51, 54, 1, W4);
  for (let i = 0; i < 26; i++) {
    const x = 7 + Math.floor(rnd() * 44), y = 37 + Math.floor(rnd() * 13);
    R(g, x, y, 1 + Math.floor(rnd() * 3), 1, rnd() < 0.5 ? W3 : '#7b5d48');
  }
  for (const x of [3, 54]) {
    R(g, x, 34, 3, 18, W3);
    for (let y = 36; y < 51; y += 4) R(g, x + 1, y + 1, 1, 2, W1);
  }
  R(g, 45, 34, 12, 18, 'rgba(30,22,20,0.22)');          // far end of the wall falls away from the light
  // plank door with a wreath
  R(g, 24, 36, 12, 16, W4);
  R(g, 25, 37, 10, 15, '#5e4a3a');
  R(g, 28, 37, 1, 15, '#4a392d'); R(g, 31, 37, 1, 15, '#4a392d'); R(g, 34, 37, 1, 15, '#4a392d');
  R(g, 25, 37, 10, 1, '#74604c');
  R(g, 33, 45, 1, 2, '#c9a86a');
  R(g, 28, 39, 3, 1, '#3a6650'); R(g, 27, 40, 1, 2, '#3a6650'); R(g, 31, 40, 1, 2, '#2a4f42'); R(g, 28, 42, 3, 1, '#2a4f42');
  R(g, 29, 42, 1, 1, '#a8443f');
  // windows
  for (const x of [8, 41]) {
    R(g, x, 38, 11, 9, '#8f7a60');
    R(g, x - 1, 47, 13, 1, SN); R(g, x - 1, 48, 13, 1, SS);
  }
  panes(g, 0, 0, false);
  // drifted snow against the wall, stone step
  for (let x = 5; x < 56; x++) {
    if (x >= 23 && x <= 36) continue;
    const n = Math.sin(x * 0.7) + Math.sin(x * 0.23 + 2);
    if (n > 0.1) R(g, x, 51, 1, 1, SN);
    if (n > 0.9) R(g, x, 50, 1, 1, SN);
    if (n > 1.5) R(g, x, 49, 1, 1, '#f8fbff');
  }
  R(g, 24, 52, 12, 2, '#6f6f7a'); R(g, 24, 52, 12, 1, '#9a9aa6');
  // roof under a thick load of snow
  // (the far slope faces away from the sun; the near slope is brighter than the ground so the roof reads against it)
  R(g, 2, 6, 56, 1, SS); R(g, 1, 7, 58, 1, '#b4c7e2'); R(g, 0, 8, 60, 3, '#b4c7e2');
  R(g, 0, 11, 60, 1, '#ffffff');
  R(g, 0, 12, 60, 18, '#f6f9fe');
  for (let y = 12; y < 30; y++) for (let x = 0; x < 60; x++) {
    const n = fbm(x / 13 + 3, y / 7 + 5) + (x / 60) * 0.22;
    if (n > 0.5 + bayer(x, y) * 0.22) R(g, x, y, 1, 1, '#d7e3f2');
    if (n > 0.72 + bayer(x, y) * 0.1) R(g, x, y, 1, 1, SS);
  }
  R(g, 0, 12, 1, 18, '#d7e3f2'); R(g, 58, 12, 2, 18, '#b4c7e2');
  R(g, 0, 30, 60, 3, '#4e3a2e'); R(g, 0, 33, 60, 1, '#2f221b');
  for (let x = 0; x < 60; x++) {
    const d = Math.max(0, Math.min(2, Math.round(1.1 + Math.sin(x * 0.9) * 0.7 + Math.sin(x * 0.37 + 1) * 0.6)));
    if (d > 1) R(g, x, 30, 1, d - 1, SN);
    R(g, x, 29 + d, 1, 1, SS);
  }
  // stone chimney
  R(g, 44, 17, 9, 1, SS); R(g, 45, 18, 7, 1, '#d7e3f2');
  R(g, 43, 5, 7, 12, '#85858f'); R(g, 48, 5, 2, 12, '#63636e');
  R(g, 43, 8, 5, 1, '#63636e'); R(g, 43, 12, 5, 1, '#63636e');
  R(g, 45, 6, 1, 2, '#63636e'); R(g, 46, 9, 1, 3, '#63636e'); R(g, 44, 13, 1, 3, '#63636e');
  R(g, 44, 1, 5, 1, '#f8fbff'); R(g, 42, 2, 9, 2, SN); R(g, 49, 2, 2, 2, SS); R(g, 42, 4, 9, 1, SS);
  return c;
}

function makeDoor() {
  const c = mk(10, 15), g = c.getContext('2d');
  R(g, 0, 0, 10, 15, '#9a6a3c'); R(g, 0, 0, 10, 5, '#5e3f28');
  R(g, 0, 0, 3, 15, '#4a392d'); R(g, 2, 0, 1, 15, '#2f221b');
  return c;
}

export const CONIFERS = [];
for (let i = 0; i < 10; i++) { const img = makeConifer(100 + i, 26 + Math.round(i * 2.1)); CONIFERS.push([img, flip(img)]); }
export const BARES = [];
for (let i = 0; i < 3; i++) { const img = makeBare(40 + i); BARES.push([img, flip(img)]); }
export const CABIN = makeCabin();
export const DOOR = makeDoor();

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

const mkPerson = (pal, face, legs) => sprite([
  '.HHH.',
  face ? '.FFF.' : '.HHH.',
  face ? '.FFf.' : '.hhh.',
  '.SSS.',
  'JJJJj',
  'JJJJj',
  '.JJj.',
  '.N.N.',
  legs
], pal);
const skin = { h: '#5a4033', F: '#e0b592', f: '#c79a78', N: '#2b3148' };
const personSet = pal => {
  const p = Object.assign({}, skin, pal);
  return {
    front: [mkPerson(p, true, '.N...'), mkPerson(p, true, '...N.')],
    back: [mkPerson(p, false, '.N...'), mkPerson(p, false, '...N.')],
    stand: mkPerson(p, true, '.N.N.'),
    skate: [mkPerson(p, true, '.N.N.'), mkPerson(p, true, 'N...N')]
  };
};
// hat, scarf, jacket (lit side / shade side)
export const PEOPLE = [
  personSet({ H: '#a8443f', S: '#3d7f86', J: '#c99a45', j: '#a47a33' }),
  personSet({ H: '#3d6f78', S: '#c9a86a', J: '#44629c', j: '#34497a' }),
  personSet({ H: '#c99a45', S: '#a8443f', J: '#4d7a5a', j: '#3b6047' }),
  personSet({ H: '#6d5a8c', S: '#e5dcc8', J: '#a85d3a', j: '#87482c' })
];

const FOX = sprite([
  '.......o.o',
  'wO.....ooo',
  'oOoooooook',
  '.OoooooW..',
  '..k...k...'
], { o: '#c8703a', O: '#9c5230', w: '#efe6da', W: '#efe6da', k: '#3a2a26' });
export const FOXI = [FOX, flip(FOX)];                   // facing right, facing left

const BP = { r: '#b8403c', o: '#d9823f' };
const sit = sprite(['.r.', 'rro', 'rr.'], BP);
export const BIRD = {
  sit: [sit, flip(sit)],
  up: sprite(['r.r', '.r.'], BP),
  down: sprite(['.r.', 'r.r'], BP)
};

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
  if (form === 'rink' || form === 'fishing') {
    // a cleared oval where the skaters go round, and a bench on the far bank
    for (let a = 0; a < 6.283; a += 0.03) {
      const x = Math.round(p.x + Math.cos(a) * 23), y = Math.round(p.y + 1 + Math.sin(a) * 9);
      if (pondD(p, x, y) < 0.9) R(g, x, y, 1, 1, '#d3e5f2');
    }
    let yb = 0;
    while (yb < p.y && pondD(p, p.x, yb) >= 1.07) yb++;
    R(g, p.x - 4, yb - 2, 9, 1, '#8a6a52'); R(g, p.x - 4, yb - 1, 1, 2, '#553d2e'); R(g, p.x + 4, yb - 1, 1, 2, '#553d2e');
  }
  if (form === 'fishing') {                              // a hole cut through the ice, with a tip-up flag beside it
    R(g, p.x + 11, p.y + 3, 4, 3, '#dbe7f5'); R(g, p.x + 12, p.y + 4, 2, 1, '#22324f');
    R(g, p.x + 15, p.y + 1, 1, 3, '#6f5340'); R(g, p.x + 16, p.y + 1, 1, 1, '#d2483e');
  }
  return { img: c, ph };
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
const CABIN_BOX = { dx: -27, dy: -18, w: 54, d: 18, h: 20 };
function stack(g, x, y, cols, rows) {                     // split logs stacked against the wall
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    R(g, x + i * 3, y - j * 3 - 3, 3, 3, '#3a2a20'); R(g, x + i * 3, y - j * 3 - 3, 2, 2, '#6f5340'); R(g, x + i * 3, y - j * 3 - 3, 1, 1, '#a58a6c');
  }
  R(g, x, y - rows * 3 - 1, cols * 3, 1, '#f4f8fd');
}
const cabin = (key, w, extra) => memo(key, () => {
  const img = copy(CABIN, w, 54), glow = [];
  extra(img.getContext('2d'), glow);
  return { img, ax: 30, ay: 52, box: CABIN_BOX, glow };
});
const overlay = (key, base, draw) => memo(key, () => {
  const img = copy(base), glow = [];
  draw(img.getContext('2d'), glow);
  return { img, h: img.height, hw: 4, glow };
});

export function look(type, form, seed) {
  const v = Math.floor(hash2(seed, 7) * hash2(seed, 13) * 10 + hash2(seed, 29) * 4) % 10;     // which grown pine
  const o = Math.floor(hash2(seed, 91) * 3);                                                   // which grown oak
  switch (type + ':' + form) {
    case 'pine:sapling': return tree(memo('ps' + seed % 4, () => makeConifer(300 + seed % 4, 10, 3)));
    case 'pine:young': return tree(memo('py' + seed % 4, () => makeConifer(320 + seed % 4, 18, 4)));
    case 'pine:grown': return tree(CONIFERS[v][0]);
    case 'pine:ancient': return tree(memo('pa' + seed % 3, () => makeConifer(340 + seed % 3, 56)));
    case 'pine:festive': return memo('pf' + v, () => {
      const img = copy(CONIFERS[v][0]), g = img.getContext('2d'), d = g.getImageData(0, 0, img.width, img.height).data, glow = [];
      const cols = ['#e2574c', '#ffd98a', '#6fb7ff'];
      for (let y = 4; y < img.height - 5; y++) for (let x = 0; x < img.width; x++) {
        const i = (y * img.width + x) * 4;
        if (d[i + 3] && d[i + 1] < 120 && hash2(x * 7 + v, y * 3) < 0.075) { const c = cols[(x + y) % 3]; R(g, x, y, 1, 1, c); glow.push([x, y, c]); }
      }
      return { img, h: img.height, hw: (img.width >> 1) - 1, glow };
    });
    case 'pine:snag': return tree(memo('sn' + seed % 3, () => makeSnag(60 + seed % 3)));
    case 'pine:log': return { small: true, img: memo('log', () => sprite([
      '..ssssssss....', '.sssssssssss..', 'cbbbbbbbbbbbb.', 'cBBBBBBBBBBBB.', '.BBBBBBBBBBB..'
    ], { s: '#f4f8fd', c: '#c9a57a', b: '#6b5a51', B: '#4a3d38' })) };

    case 'oak:sapling': return { h: 7, hw: 2, img: memo('os', () => sprite([
      '..t..', 't.t.t', '.ttt.', '..t..', '..t..', '..T..', '..T..'
    ], { t: '#6b5a51', T: '#4a3d38' })) };
    case 'oak:young': return tree(memo('oy' + seed % 3, () => makeBare(70 + seed % 3, 6, 2)));
    case 'oak:grown': return tree(BARES[o][0]);
    case 'oak:swing': return overlay('osw' + o, BARES[o][0], g => { R(g, 16, 15, 1, 11, '#bfae93'); R(g, 15, 26, 3, 1, '#6f5340'); });
    case 'oak:nest': return overlay('one' + o, BARES[o][0], g => { R(g, 9, 17, 5, 2, '#3a2a20'); R(g, 10, 16, 3, 1, '#6b5a51'); R(g, 10, 15, 3, 1, '#eef4fb'); });
    case 'oak:owl': return overlay('oow' + o, BARES[o][0], (g, glow) => {
      R(g, 11, 13, 3, 4, '#8a7a6a'); R(g, 11, 15, 3, 2, '#b7a996'); R(g, 11, 13, 1, 1, '#6b5d50'); R(g, 13, 13, 1, 1, '#6b5d50');
      R(g, 11, 14, 1, 1, '#2a2028'); R(g, 13, 14, 1, 1, '#2a2028');
      glow.push([11, 14, '#ffd45e', true], [13, 14, '#ffd45e', true]);
    });

    case 'rock:rock': return { small: true, img: memo('rk' + seed, () => makeRock(seed)) };
    case 'rock:den': return { small: true, img: memo('rd' + seed, () => {
      const img = copy(makeRock(seed)), g = img.getContext('2d'), cx = img.width >> 1;
      R(g, cx - 1, img.height - 2, 3, 2, '#231c22'); R(g, cx - 2, img.height - 1, 1, 1, '#8f8463'); R(g, cx + 2, img.height - 1, 1, 1, '#a89a72');
      return img;
    }) };
    case 'rock:cairn': return { small: true, img: memo('cairn', () => sprite([
      '...s...', '..gG...', '..ggG..', '.sss...', '.gggG..', '.ggGG..', 'sssss..', 'ggggGG.', 'gggGGG.'
    ], STONE)) };
    case 'rock:mound': return { small: true, img: memo('mound', () => sprite([
      '...sssss...', '.sssssssSS.', 'ssssssssSSS', '.sssssSSSS.'
    ], { s: '#f4f8fd', S: '#c4d4ea' })) };

    case 'snowman:fresh': return { small: true, img: SNOWMAN };
    case 'snowman:dapper': return { small: true, img: memo('sd', () => sprite([
      '...kkk...', '...kkk...', '..kkkkk..', '...WWw..b', '...WWo..b', '..rrrrR.b', '.t.WWw.tb', '..tWWwt.b', '..WWWww.b', '.WWWWwww.', '.WWWWwwd.'
    ], SNOW)) };
    case 'snowman:family': return { small: true, img: memo('sf', () => sprite([
      '...kkk.........', '...kkk.........', '..kkkkk........', '...WWw..b......', '...WWo..b......', '..rrrrR.b..WWw.',
      '.t.WWw.tb..WWo.', '..tWWwt.b..ggG.', '..WWWww.b.WWWww', '.WWWWwww..WWWwd', '.WWWWwwd...WWd.'
    ], SNOW)) };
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

    case 'cabin:new': return { img: CABIN, ax: 30, ay: 52, box: CABIN_BOX };
    case 'cabin:settled': return cabin('cs', 72, g => stack(g, 61, 52, 3, 2));
    case 'cabin:homestead': return cabin('ch', 72, (g, glow) => {
      stack(g, 61, 52, 3, 2);
      const cols = ['#ffd98a', '#e2574c', '#ffd98a', '#6fb7ff'];
      for (let x = 3, k = 0; x < 58; x += 6, k++) { R(g, x, 34, 1, 1, cols[k % 4]); glow.push([x, 34, cols[k % 4]]); }
    });
    case 'cabin:lodge': return cabin('cl', 80, g => {
      stack(g, 61, 52, 3, 4);
      R(g, 72, 49, 5, 3, '#6f5340'); R(g, 72, 48, 5, 1, '#c9a57a'); R(g, 74, 43, 1, 5, '#8a6a52'); R(g, 73, 43, 2, 2, '#aeb9cc');
    });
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
