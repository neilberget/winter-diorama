// Every piece of pixel art in the scene: natural colours, no outlines. Light comes from the left.
import { rng, mk, R, sprite, flip, fbm, bayer } from './util.js';

function makeConifer(seed, H) {
  const rnd = rng(seed), trunk = 3, crown = H - trunk;
  const maxHW = Math.max(5, Math.round(H * 0.23));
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

function makeBare(seed) {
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
    if (d < 3) {
      const kids = d === 0 ? 3 : 2;
      for (let i = 0; i < kids; i++) seg(px, py, a + (rnd() - 0.5) * 1.5 + (i - (kids - 1) / 2) * 0.5, len * (0.55 + rnd() * 0.2), d + 1);
    }
  };
  seg(11, h, Math.PI / 2 + (rnd() - 0.5) * 0.2, 10, 0);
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
export function makePond(seed) {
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
      else if (dust > 0.63 + bayer(x, y) * 0.1) col = '#d5e3f0';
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
  return { img: c, ph };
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
