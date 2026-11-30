// The game: a staked-out patch of snow you fill in and slowly grow.
// Things you place bring the scene to life (a cabin brings a villager, pines bring birds, enough trees bring a fox),
// that life earns snowflakes, and snowflakes buy new kinds of things and more land.
import { mk, R, disc, hash2, fbm, bayer, css, mix, clamp, tag, text, textW } from './util.js';
import { CONIFERS, BARES, makeRock, CABIN, DOOR, panes, SNOWMAN, LAMP, PEOPLE, FOXI, BIRD, makePond, pondD, pondR, PRX, PRY, PW, PH, ICONS, FLAKE_URL, SIGN, SIGN_ON } from './sprites.js';
import { Snd } from './audio.js';

const $ = id => document.getElementById(id);
const stage = $('stage'), cv = $('scene'), ctx = cv.getContext('2d');
const btnPlay = $('btn-play'), btnMusic = $('btn-music'), btnSfx = $('btn-sfx'), btnNew = $('btn-new');
const slider = $('time'), clockOut = $('clock'), statusEl = $('status'), flakesOut = $('flakes');
const toolBtns = [...document.querySelectorAll('.tool')];
const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const rand = Math.random;
document.documentElement.style.setProperty('--flake', 'url(' + FLAKE_URL + ')');

/* ---------- the world: a grid of plots, most of them unclaimed at first ---------- */
const COLS = 10, ROWS = 8, CW = 112, CH = 80, WW = COLS * CW, WH = ROWS * CH;
const START = [[4, 3], [5, 3], [4, 4], [5, 4]];
const claimed = new Uint8Array(COLS * ROWS);
let nClaimed = 0, signs = [], bb = { x0: 0, y0: 0, x1: WW, y1: WH };
const own = (c, r) => c >= 0 && r >= 0 && c < COLS && r < ROWS && claimed[r * COLS + c] === 1;
const owned = (x, y) => own(Math.floor(x / CW), Math.floor(y / CH));

/* ---------- what can be placed ---------- */
// rx, ry: footprint half-size on the ground; cy: footprint centre relative to the anchor; max: how many fit
const SPEC = {
  pine:    { rx: 6,  ry: 3,  cy: -1, max: 240, drag: true },
  oak:     { rx: 5,  ry: 3,  cy: -1, max: 80,  drag: true },
  rock:    { rx: 6,  ry: 3,  cy: -1, max: 60,  drag: true },
  cabin:   { rx: 33, ry: 11, cy: -8, max: 6 },
  lantern: { rx: 3,  ry: 2,  cy: -1, max: 16 },
  snowman: { rx: 5,  ry: 3,  cy: -1, max: 16 },
  pond:    { rx: 42, ry: 21, cy: 0,  max: 6 }
};
// What each kind costs to unlock, in snowflakes. Placing is free once it is unlocked.
const COST = { pine: 0, oak: 8, rock: 12, snowman: 20, cabin: 30, lantern: 40, pond: 60 };
const NAME = { pine: 'Pine', oak: 'Oak', rock: 'Rock', snowman: 'Snowman', cabin: 'Cabin', lantern: 'Lantern', pond: 'Pond', move: 'Move', shovel: 'Shovel' };
const landCost = () => 15 + 5 * (nClaimed - START.length);
const SHADE = '#bfcfe6', GOLD = '#ffd98a';

function proto(type, seed) {
  switch (type) {
    case 'pine': {
      const v = Math.floor(hash2(seed, 7) * hash2(seed, 13) * 10 + hash2(seed, 29) * 4) % 10, p = CONIFERS[v];
      return { img: p[0], imgF: p[1], h: p[0].height, hw: (p[0].width >> 1) - 1 };
    }
    case 'oak': { const p = BARES[Math.floor(hash2(seed, 91) * 3)]; return { img: p[0], imgF: p[1] }; }
    case 'rock': return { img: makeRock(seed), small: true };
    case 'cabin': return { img: CABIN, ax: 30, ay: 52, box: { dx: -27, dy: -18, w: 54, d: 18, h: 20 } };
    case 'lantern': return { img: LAMP, small: true };
    case 'snowman': return { img: SNOWMAN, small: true };
    case 'pond': { const p = makePond(seed); return { img: p.img, ph: p.ph, ax: PW / 2, ay: PH / 2, flat: true }; }
  }
}

/* ---------- state ---------- */
let LW = 480, LH = 320, PX = 2.5;                       // viewport in art pixels, CSS px per art pixel
const cam = { x: 0, y: 0 };                             // top-left of the view, in world art pixels
let camX = 0, camY = 0, camSet = false;
const items = [];
let trees = [], conifers = [], cabins = [], ponds = [], lanterns = [], snowmen = [], LIGHTS = [];
const counts = {};
let seedN = 1, tool = 'pine', ghost = null, housed = 0;
let clock = 0, time = 9.5, playing = true;
let flakes = 0, best = 0, dirty = false, noSave = false;
const unlocked = new Set(['pine']);
const seen = { bird: false, fox: false, skate: false };

let birds = [], fox = null, foxT = 3, birdT = 2;
let puffs = [], plops = [], bits = [], prints = [], trail = [], flakesFx = [], sparkles = [], pops = [];
let plopT = 3;

const snowC = mk(WW, WH), gndC = mk(WW, WH);
const lmC = mk(8, 8), lm = lmC.getContext('2d', { willReadFrequently: true });
const shC = mk(8, 8), sh = shC.getContext('2d', { willReadFrequently: true });
const tmp = mk(104, 64), tc = tmp.getContext('2d');

// where a world x sits across the screen, 0..1, for placing sounds left to right
const pan = x => clamp((x - camX) / LW, 0, 1);

/* ---------- status line: short announcements, then the next hint ---------- */
let sayUntil = 0, shown = null;
function setStatus(s) { if (s !== shown) { shown = s; statusEl.textContent = s; } }
function say(text, ms) { sayUntil = performance.now() + (ms || 4500); setStatus(text); }
function hint() {
  if (!items.length) return 'Pick the pine below, then tap the snow inside the stakes.';
  if (conifers.length < 3) return 'Plant three pines and a bird may find them.';
  const locked = Object.keys(COST).filter(t => !unlocked.has(t));
  const can = locked.find(t => flakes >= COST[t]);
  if (can) return 'You can afford the ' + NAME[can].toLowerCase() + '. Tap it in the tray.';
  if (unlocked.has('cabin') && !cabins.length) return 'Build a cabin and someone will move in.';
  if (unlocked.has('pond') && !ponds.length) return 'Add a pond. People here like to skate.';
  if (trees.length < 6) return 'Six trees is enough cover for a fox.';
  if (locked.length) return 'Birds, foxes and villagers earn snowflakes. The ' + NAME[locked[0]].toLowerCase() + ' costs ' + COST[locked[0]] + '.';
  if (signs.length && flakes >= landCost()) return 'You can afford more land. Tap a gold signpost past the stakes.';
  if (signs.length) return 'More land costs ' + landCost() + ' snowflakes.';
  return '';
}

/* ---------- snowflakes ---------- */
function earn(n, x, y) {
  flakes += n; dirty = true;
  pops.push({ x: Math.round(x), y: Math.round(y), n, age: 0 });
  Snd.coin(pan(x));
}
let hudKey = '';
function hud() {
  const key = flakes + '|' + unlocked.size + '|' + tool;
  if (key === hudKey) return;
  hudKey = key;
  flakesOut.textContent = String(flakes);
  for (const b of toolBtns) {
    const t = b.dataset.tool, locked = t in COST && !unlocked.has(t), label = b.querySelector('span');
    b.classList.toggle('locked', locked);
    b.classList.toggle('can', locked && flakes >= COST[t]);
    b.setAttribute('aria-pressed', String(t === tool));
    if (locked) {
      label.innerHTML = '<i class="fl"></i>' + COST[t];
      b.setAttribute('aria-label', NAME[t] + ', locked, costs ' + COST[t] + ' snowflakes');
    } else { label.textContent = NAME[t]; b.removeAttribute('aria-label'); }
  }
}

/* ---------- ground ---------- */
function buildSnow() {
  const g = snowC.getContext('2d'), im = g.createImageData(WW, WH), d = im.data;
  const C0 = [234, 241, 249], C1 = [219, 230, 243], C2 = [204, 218, 236], C3 = [248, 251, 255];
  for (let y = 0; y < WH; y++) for (let x = 0; x < WW; x++) {
    const n = fbm(x / 46, y / 26), b = bayer(x, y);
    let c = C0;
    if ((n - 0.42) * 3.2 > b) c = C1;
    if ((n - 0.62) * 4 > b) c = C2;
    if (n < 0.3 && hash2(x, y) < 0.05) c = C3;
    const i = (y * WW + x) * 4;
    d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  for (let cy = 0; cy * 44 < WH; cy++) for (let cx = 0; cx * 44 < WW; cx++) {      // dry grass showing through
    if (hash2(cx * 7 + 1, cy * 13 + 5) > 0.42) continue;
    const x = cx * 44 + Math.floor(hash2(cx, cy + 99) * 40), y = cy * 44 + 4 + Math.floor(hash2(cx + 99, cy) * 38);
    R(g, x - 1, y + 1, 3, 1, '#d3dfef');
    R(g, x, y - 2, 1, 3, '#8f8463'); R(g, x + 1, y - 1, 1, 2, '#a89a72'); R(g, x - 1, y, 1, 1, '#756b52');
  }
}
// Land you have not claimed sits under a faint cool haze: enough to tell it apart, not enough to shout.
const hazeTile = mk(CW, CH);
{
  const g = hazeTile.getContext('2d');
  R(g, 0, 0, CW, CH, 'rgba(118,138,184,0.13)');
}
function post(g, x, y) { R(g, x, y - 3, 1, 4, '#6f5340'); R(g, x, y - 3, 1, 1, '#a58a6c'); R(g, x + 1, y, 1, 1, SHADE); }
function composeGround() {
  const g = gndC.getContext('2d');
  g.drawImage(snowC, 0, 0);
  for (const p of ponds) g.drawImage(p.img, p.x - p.ax, p.y - p.ay);
  for (const it of items) {                             // contact shade where things meet the snow
    if (it.flat) continue;
    if (it.type === 'cabin') R(g, it.x - 27, it.y, 55, 1, SHADE);
    else disc(g, it.x, it.y - 1, it.type === 'oak' || it.type === 'lantern' ? 2 : 4, 1, SHADE);
  }
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (!own(c, r)) g.drawImage(hazeTile, c * CW, r * CH);
  // stakes and twine along every edge of your land that faces unclaimed snow
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (!own(c, r)) continue;
    const x = c * CW, y = r * CH;
    for (const [open, ey] of [[!own(c, r - 1), y], [!own(c, r + 1), y + CH - 1]]) {
      if (!open) continue;
      for (let i = 2; i < CW; i += 3) R(g, x + i, ey - 2, 1, 1, 'rgba(150,126,98,0.4)');
      for (let i = 0; i < CW; i += 28) post(g, x + i, ey);
      if (!own(c + 1, r)) post(g, x + CW - 1, ey);          // a corner post only where the run really ends
    }
    for (const [open, ex] of [[!own(c - 1, r), x], [!own(c + 1, r), x + CW - 1]]) {
      if (!open) continue;
      for (let j = 0; j < CH; j += 20) post(g, ex, y + j);
      if (!own(c, r + 1)) post(g, ex, y + CH - 1);
    }
  }
}

function changed() {
  for (const k in SPEC) counts[k] = 0;
  for (const it of items) counts[it.type]++;
  const of = t => items.filter(i => i.type === t);
  conifers = of('pine'); cabins = of('cabin'); ponds = of('pond'); lanterns = of('lantern'); snowmen = of('snowman');
  trees = items.filter(i => i.type === 'pine' || i.type === 'oak');
  LIGHTS = [];
  for (const l of lanterns) LIGHTS.push({ x: l.x, y: l.y + 1, rx: 36, ry: 18, c: [230, 160, 70] });
  for (const c of cabins) for (const dx of [-17, 16]) LIGHTS.push({ x: c.x + dx, y: c.y + 7, rx: 18, ry: 9, c: [170, 115, 50] });
  // your land's bounding box, and a signpost in every unclaimed plot that touches it
  signs = []; nClaimed = 0; armed = null;
  bb = { x0: WW, y0: WH, x1: 0, y1: 0 };
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (own(c, r)) {
      nClaimed++;
      bb.x0 = Math.min(bb.x0, c * CW); bb.y0 = Math.min(bb.y0, r * CH); bb.x1 = Math.max(bb.x1, (c + 1) * CW); bb.y1 = Math.max(bb.y1, (r + 1) * CH);
    } else if (own(c - 1, r) || own(c + 1, r) || own(c, r - 1) || own(c, r + 1)) signs.push({ c, r, x: c * CW + (CW >> 1), y: r * CH + (CH >> 1) + 6, img: SIGN, imgF: null, ax: 4, ay: 12, z: 0, small: true, sh: true, box: null, born: -9 });
  }
  composeGround();
  dirty = true;
}

/* ---------- placing, removing, claiming ---------- */
function getGhost() {
  if (!ghost || ghost.type !== tool || ghost.seed !== seedN) ghost = Object.assign({ type: tool, seed: seedN }, proto(tool, seedN));
  return ghost;
}
function makeItem(type, x, y, seed, born) {
  const g = ghost && ghost.type === type && ghost.seed === seed ? ghost : Object.assign({ type, seed }, proto(type, seed));
  const it = Object.assign({ imgF: null, ax: g.img.width >> 1, ay: g.img.height, z: 0, small: false, sh: true, box: null, flat: false }, g, { x, y, born, dead: false });
  if (type === 'cabin') { it.door = 0; it.smokeT = 0.4; it.vil = newVillager(it); }
  items.push(it);
  return it;
}
function onLand(type, x, y) {
  const s = SPEC[type], cy = y + s.cy;
  return owned(x - s.rx, cy) && owned(x + s.rx, cy) && owned(x, cy - s.ry) && owned(x, cy + s.ry);
}
function canPlace(type, x, y) {
  if (!onLand(type, x, y)) return false;
  const s = SPEC[type];
  for (const it of items) {
    const o = SPEC[it.type];
    const dx = (x - it.x) / (s.rx + o.rx), dy = (y + s.cy - it.y - o.cy) / (s.ry + o.ry);
    if (dx * dx + dy * dy < 1) return false;
  }
  return true;
}
function burst(x, y, n) {
  if (still) return;
  for (let i = 0; i < n; i++) bits.push({ x: x + (rand() - 0.5) * 8, y: y - 1, vx: (rand() - 0.5) * 26, vy: -14 - rand() * 22, end: y + rand() * 2 });
}
function tryPlace(x, y, quiet) {
  x = Math.round(x); y = Math.round(y);
  if (counts[tool] >= SPEC[tool].max) {
    if (!quiet) { Snd.nope(); say('The clearing has no room for more of those.'); }
    return false;
  }
  if (!canPlace(tool, x, y)) {
    if (!quiet) { Snd.nope(); if (!onLand(tool, x, y)) say('That is past your stakes. A signpost out there sells more land.'); }
    return false;
  }
  const first = tool === 'cabin' && counts.cabin === 0;
  const it = makeItem(tool, x, y, seedN, still ? -9 : clock);
  seedN++;
  if (first) say('Smoke from the chimney. Someone has moved in.');
  burst(x, y, it.flat ? 0 : it.type === 'cabin' ? 14 : 6);
  Snd.place(it.type, pan(x));
  // one snowflake for every thing that takes the clearing past its fullest so far (so digging up and replanting earns nothing)
  if (items.length > best) { best = items.length; earn(1, x, y - (it.flat ? 6 : it.ay + 4)); }
  changed();
  return true;
}
function pick(x, y) {
  let hit = null;
  for (const it of items) {
    if (it.flat) continue;
    const l = it.x - it.ax, t = it.y - it.ay;
    if (x >= l - 1 && x <= l + it.img.width && y >= t - 1 && y <= it.y + 1 && (!hit || it.y > hit.y)) hit = it;
  }
  if (hit) return hit;
  for (const p of ponds) if (pondD(p, x, y) < 1.07) return p;
  return null;
}
function removeItem(it) {
  it.dead = true;
  items.splice(items.indexOf(it), 1);
  burst(it.x, it.y, it.flat ? 0 : 8);
  Snd.remove(pan(it.x));
  changed();
}
const signAt = (x, y) => signs.find(s => Math.abs(x - s.x) <= 10 && y >= s.y - 16 && y <= s.y + 5) || null;
let armed = null, armedUntil = 0;                       // a signpost tapped once on a touch screen, waiting for the confirming tap
function claim(s) {
  const cost = landCost();
  if (flakes < cost) { Snd.nope(); say('This plot costs ' + cost + ' snowflakes. You have ' + flakes + '.'); return; }
  flakes -= cost;
  claimed[s.r * COLS + s.c] = 1;
  for (let i = 0; i < 26; i++) burst(s.c * CW + rand() * CW, s.r * CH + rand() * CH, 1);
  Snd.arrive();
  say('The clearing grows.');
  changed();
  hud();
}
function chooseTool(t) {
  if (t in COST && !unlocked.has(t)) {
    if (flakes < COST[t]) { Snd.nope(); say('The ' + NAME[t].toLowerCase() + ' costs ' + COST[t] + ' snowflakes. You have ' + flakes + '.'); return; }
    flakes -= COST[t]; unlocked.add(t); dirty = true;
    Snd.arrive();
    say(NAME[t] + ' unlocked.');
  } else Snd.tick();
  tool = t; ghost = null;
  setCursor();
  hud();
}

/* ---------- saving ---------- */
const SAVE_KEY = 'winter-diorama-save-v1';
function save() {
  dirty = false;
  if (noSave) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      v: 1, flakes, best, seedN, housed, time, seen, unlocked: [...unlocked], claimed: [...claimed],
      items: items.map(i => [i.type, i.x, i.y, i.seed])
    }));
  } catch (e) { /* storage is full or switched off; the game still plays */ }
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!d || d.v !== 1 || d.claimed.length !== claimed.length) return false;
    flakes = d.flakes | 0; best = d.best | 0; seedN = d.seedN | 0 || 1; time = +d.time || 9.5;
    Object.assign(seen, d.seen);
    for (const t of d.unlocked) if (t in COST) unlocked.add(t);
    claimed.set(d.claimed);
    for (const [type, x, y, seed] of d.items) if (SPEC[type]) makeItem(type, x, y, seed, -9);
    return true;
  } catch (e) { return false; }
}

/* ---------- getting around ---------- */
// Only cabins block the way; walking behind a tree just looks right.
function blocked(x, y) {
  for (const c of cabins) {
    const dx = (x - c.x) / 33, dy = (y - (c.y - 8)) / 11;
    if (dx * dx + dy * dy < 1) return true;
  }
  return false;
}
function heading(m, tx, ty) {
  let a = Math.atan2(ty - m.y, tx - m.x);
  if (blocked(m.x + Math.cos(a) * 5, m.y + Math.sin(a) * 5)) {
    if (!m.side) m.side = rand() < 0.5 ? 1 : -1;
    for (let k = 1; k <= 5; k++) {
      const a2 = a + m.side * k * 0.55;
      if (!blocked(m.x + Math.cos(a2) * 5, m.y + Math.sin(a2) * 5)) { a = a2; break; }
    }
  } else m.side = 0;
  return a;
}
function moveToward(m, tx, ty, dist, steer) {
  const d = Math.hypot(tx - m.x, ty - m.y);
  if (d <= dist || (steer && d < 7 && blocked(tx, ty))) { if (d <= dist) { m.x = tx; m.y = ty; } return true; }
  const a = steer ? heading(m, tx, ty) : Math.atan2(ty - m.y, tx - m.x);
  m.x += Math.cos(a) * dist; m.y += Math.sin(a) * dist;
  m.up = Math.sin(a) < -0.3;
  return false;
}

/* ---------- villagers: one per cabin ---------- */
function newVillager(c) {
  const set = PEOPLE[housed++ % PEOPLE.length];
  return { c, set, img: set.stand, imgF: null, x: c.x, y: c.y + 1, ax: 2, ay: 9, z: 0, small: true, sh: true, box: null, born: -9,
    hide: true, state: 'inside', timer: 2.5 + rand() * 2, dest: null, age: 0, side: 0, up: false, walked: 0, foot: 1, p: 0, a: 0, loops: 0, fx: 0, fy: 0 };
}
function chooseDest(v) {
  const c = v.c, opts = [];
  const near = it => Math.hypot(it.x - c.x, it.y - c.y) < 260;
  const busy = p => cabins.some(o => o.vil !== v && o.vil.dest && o.vil.dest.it === p && !o.vil.hide);
  for (const p of ponds) if (near(p)) opts.push([p, busy(p) ? 1 : 4]);
  for (const s of snowmen) if (near(s)) opts.push([s, 2]);
  for (const l of lanterns) if (near(l)) opts.push([l, 1]);
  for (const o of cabins) if (o !== c && near(o)) opts.push([o, 1]);
  opts.push([null, 1.5]);
  let r = rand() * opts.reduce((s, o) => s + o[1], 0), it = null;
  for (const o of opts) { r -= o[1]; if (r <= 0) { it = o[0]; break; } }
  if (!it) {                                             // a short stroll out front
    const a = 0.3 + rand() * 2.5, d = 26 + rand() * 30;
    return { it: null, x: clamp(c.x + Math.cos(a) * d, 6, WW - 6), y: clamp(c.y + 8 + Math.sin(a) * d * 0.6, 12, WH - 4) };
  }
  if (it.type === 'pond') {                              // the nearest bit of bank
    const th = Math.atan2((c.y + 5 - it.y) / PRY, (c.x - it.x) / PRX), rr = pondR(it.ph, th) * 1.1;
    return { it, x: it.x + Math.cos(th) * PRX * rr, y: it.y + Math.sin(th) * PRY * rr };
  }
  if (it.type === 'snowman') return { it, x: it.x + (c.x < it.x ? -8 : 8), y: it.y + 2 };
  if (it.type === 'lantern') return { it, x: it.x + (c.x < it.x ? -5 : 5), y: it.y + 3 };
  return { it, x: it.x + 9, y: it.y + 7 };               // calling on a neighbour
}
function footprints(v, ox, oy) {
  v.walked += Math.hypot(v.x - ox, v.y - oy);
  if (v.walked >= 3) { v.walked = 0; v.foot = -v.foot; prints.push({ x: Math.round(v.x) + v.foot, y: Math.round(v.y), age: 0 }); }
}
function updateVillager(v, dt, t) {
  const c = v.c, frame = Math.floor(t * 5) % 2, sp = 8 * dt, ox = v.x, oy = v.y;
  const gone = v.dest && v.dest.it && v.dest.it.dead;
  switch (v.state) {
    case 'inside':
      v.timer -= dt;
      if (v.timer <= 0) {
        v.dest = chooseDest(v); v.state = 'exit'; v.hide = false; v.age = 0;
        v.x = c.x; v.y = c.y + 1; c.door = 1; Snd.door(pan(c.x));
      }
      break;
    case 'exit':
      v.img = v.set.front[frame]; c.door = 1;
      if (moveToward(v, c.x, c.y + 5, sp)) v.state = 'go';
      break;
    case 'go': {
      if (gone) { v.state = 'home'; v.age = 0; break; }
      const there = moveToward(v, v.dest.x, v.dest.y, sp, true);
      v.img = (v.up ? v.set.back : v.set.front)[frame];
      footprints(v, ox, oy);
      if (there) {
        if (v.dest.it && v.dest.it.type === 'pond') {
          v.state = 'skateIn'; v.p = 0; v.fx = v.x; v.fy = v.y;
          if (!seen.skate) { seen.skate = true; say('Someone is out skating.'); Snd.arrive(); earn(5, v.x, v.y - 12); }
        } else { v.state = 'stand'; v.timer = 5 + rand() * 5; v.img = v.set.stand; }
      } else if ((v.age += dt) > 50) { v.state = 'home'; v.age = 0; }
      break;
    }
    case 'stand':
      v.timer -= dt;
      if (v.timer <= 0) { v.state = 'home'; v.age = 0; earn(2, v.x, v.y - 12); }      // an outing enjoyed
      break;
    case 'skateIn': case 'skateOut': {
      const p = v.dest.it, inward = v.state === 'skateIn';
      if (gone) { v.state = 'home'; v.age = 0; break; }
      v.p = Math.min(1, v.p + dt / 1.8);
      const e = v.p * v.p * (3 - 2 * v.p), k = inward ? e : 1 - e;
      v.x = v.fx + (p.x - v.fx) * k; v.y = v.fy + (p.y + 1 - v.fy) * k;
      v.img = v.set.skate[Math.floor(t * 2.2) % 2];
      if (v.p >= 1) {
        if (inward) { v.state = 'skate'; v.a = 0; v.loops = (2 + Math.floor(rand() * 2)) * Math.PI * 2; }
        else { v.state = 'home'; v.age = 0; earn(5, v.x, v.y - 12); }                 // a good skate is worth more
      }
      break;
    }
    case 'skate': {
      const p = v.dest.it;
      if (gone) { v.state = 'home'; v.age = 0; break; }
      const half = Math.floor(v.a / Math.PI);
      v.a += dt * 0.55;
      if (Math.floor(v.a / Math.PI) !== half) Snd.swish(pan(v.x));
      v.x = p.x + Math.sin(v.a) * 21; v.y = p.y + 1 + Math.sin(2 * v.a) * 7;
      v.img = v.set.skate[Math.floor(t * 2.2) % 2];
      if (v.a >= v.loops) { v.state = 'skateOut'; v.p = 0; }
      break;
    }
    case 'home': {
      const there = moveToward(v, c.x, c.y + 5, sp, true);
      v.img = (v.up ? v.set.back : v.set.front)[frame];
      footprints(v, ox, oy);
      if (there) { v.state = 'enter'; v.x = c.x; v.y = c.y + 5; c.door = 1; Snd.door(pan(c.x)); }
      else if ((v.age += dt) > 60) { v.state = 'inside'; v.hide = true; v.timer = 5; }
      break;
    }
    case 'enter':
      v.img = v.set.back[frame]; c.door = 1;
      if (moveToward(v, c.x, c.y + 1, sp)) { v.state = 'inside'; v.hide = true; v.timer = 6 + rand() * 8; }
      break;
  }
  if (v.state === 'skateIn' || v.state === 'skate' || v.state === 'skateOut') {
    const lx = Math.round(v.x), ly = Math.round(v.y), last = trail[trail.length - 1];
    if (!last || last.x !== lx || last.y !== ly) trail.push({ x: lx, y: ly, age: 0 });
  }
}

/* ---------- the fox: turns up once there are six trees, leaves if the cover goes ---------- */
function foxGoal() {
  const t = trees[Math.floor(rand() * trees.length)];
  fox.tx = clamp(t.x + (rand() < 0.5 ? -1 : 1) * (7 + rand() * 7), 6, WW - 6);
  fox.ty = clamp(t.y + 2 + rand() * 5, 12, WH - 4);
  fox.hops = 0;
}
function updateFox(dt) {
  const want = trees.length >= 6;
  if (!fox) {
    if (want && (foxT -= dt) <= 0) {
      const left = rand() < 0.5;                         // it comes in from the unclaimed snow beside your land
      fox = { img: FOXI[left ? 0 : 1], imgF: null, x: left ? bb.x0 - 140 : bb.x1 + 140, y: bb.y0 + 10 + rand() * (bb.y1 - bb.y0 - 20), ax: 5, ay: 5, z: 0,
        small: true, sh: true, box: null, born: -9, p: 1, pause: 0, fx: 0, fy: 0, hx: 0, hy: 0, tx: 0, ty: 0, side: 0, hops: 0, leaving: false };
      foxGoal();
      if (!seen.fox) { seen.fox = true; say('A fox has wandered in.'); Snd.arrive(); earn(5, fox.tx, fox.ty - 10); }
    }
    return;
  }
  if (!want && !fox.leaving) { fox.leaving = true; fox.tx = fox.x < (bb.x0 + bb.x1) / 2 ? bb.x0 - 150 : bb.x1 + 150; fox.ty = fox.y; fox.pause = Math.min(fox.pause, 0.4); }
  else if (want && fox.leaving) { fox.leaving = false; foxGoal(); }
  if (fox.p < 1) {
    fox.p = Math.min(1, fox.p + dt / 0.26);
    fox.x = fox.fx + (fox.hx - fox.fx) * fox.p; fox.y = fox.fy + (fox.hy - fox.fy) * fox.p;
    fox.z = Math.sin(Math.PI * fox.p) * 1.2;
    if (fox.p >= 1) { fox.z = 0; fox.pause = 0.06; prints.push({ x: Math.round(fox.x), y: Math.round(fox.y), age: 14 }); }
    return;
  }
  fox.pause -= dt;
  if (fox.pause > 0) return;
  const d = Math.hypot(fox.tx - fox.x, fox.ty - fox.y);
  if (d < 2 || fox.hops > 160 || (d < 7 && blocked(fox.tx, fox.ty))) {
    if (fox.leaving) { fox = null; foxT = 6; return; }
    if (d < 2) earn(1, fox.x, fox.y - 9);
    foxGoal(); fox.pause = 2 + rand() * 4;                // stops to listen
    return;
  }
  const a = fox.leaving ? Math.atan2(fox.ty - fox.y, fox.tx - fox.x) : heading(fox, fox.tx, fox.ty), hop = Math.min(5, d);
  fox.fx = fox.x; fox.fy = fox.y; fox.hx = fox.x + Math.cos(a) * hop; fox.hy = fox.y + Math.sin(a) * hop;
  fox.p = 0; fox.hops++;
  fox.img = FOXI[Math.cos(a) >= 0 ? 0 : 1];
}

/* ---------- birds: one for every three pines, up to six; they perch on treetops and chimneys ---------- */
const perchPos = it => it.type === 'cabin' ? [it.x + 16, it.y - 50] : [it.x, it.y - it.h + 1];
function freePerch(not) {
  const all = conifers.concat(cabins).filter(p => p !== not && !birds.some(b => b.at === p || b.to === p));
  return all.length ? all[Math.floor(rand() * all.length)] : null;
}
const away = b => [b.x + (rand() - 0.5) * 200, b.y - 230];
function fly(b, to, exit) {
  b.fx = b.x; b.fy = b.y; b.to = to; b.exit = exit || null; b.at = null; b.p = 0;
  const tp = exit || perchPos(to);
  b.dur = Math.max(0.8, Math.hypot(tp[0] - b.x, tp[1] - b.y) / 46);
  b.dir = tp[0] >= b.x ? 1 : -1;
  Snd.chirp(pan(b.x));
}
function updateBirds(dt, t) {
  birdT -= dt;
  if (birdT <= 0) {
    birdT = 1.2;
    const want = Math.min(6, Math.floor(conifers.length / 3));
    if (birds.length < want) {
      const p = freePerch();
      if (p) {
        const pp = perchPos(p);
        const b = { x: pp[0] + (rand() - 0.5) * 320, y: pp[1] - 230, fx: 0, fy: 0, p: 1, dur: 1, pause: 0, dir: 1, at: null, to: null, exit: null, img: BIRD.up, gone: false };
        birds.push(b); fly(b, p);
        if (!seen.bird) { seen.bird = true; say('A cardinal has found your pines.'); Snd.arrive(); earn(5, pp[0], pp[1] - 8); }
      }
    } else if (birds.length > want) {
      const b = birds.find(o => o.at);
      if (b) fly(b, null, away(b));
    }
  }
  for (const b of birds) {
    if (b.p < 1) {
      if (b.to && b.to.dead) { const p = freePerch(); fly(b, p, p ? null : away(b)); }
      b.p = Math.min(1, b.p + dt / b.dur);
      const e = b.p * b.p * (3 - 2 * b.p), tp = b.exit || perchPos(b.to);
      b.x = b.fx + (tp[0] - b.fx) * e;
      b.y = b.fy + (tp[1] - b.fy) * e - Math.sin(Math.PI * b.p) * 10;
      b.img = Math.floor(t * 9) % 2 ? BIRD.up : BIRD.down;
      if (b.p >= 1) {
        if (b.exit) b.gone = true;
        else { b.at = b.to; b.to = null; b.pause = 3 + rand() * 6; b.img = BIRD.sit[b.dir > 0 ? 0 : 1]; earn(1, b.x, b.y - 8); }
      }
    } else if (b.at) {
      if (b.at.dead) { const p = freePerch(b.at); fly(b, p, p ? null : away(b)); continue; }
      const pp = perchPos(b.at);
      b.x = pp[0]; b.y = pp[1];
      b.pause -= dt;
      if (b.pause <= 0) { const p = freePerch(b.at); if (p) fly(b, p); else b.pause = 3; }
    }
  }
  if (birds.some(b => b.gone)) birds = birds.filter(b => !b.gone);
}

/* ---------- everything else that moves ---------- */
function update(dt) {
  clock += dt;
  const t = clock;
  for (const c of cabins) {
    c.door = Math.max(0, c.door - dt * 1.2);
    updateVillager(c.vil, dt, t);
    c.smokeT -= dt;
    if (c.smokeT <= 0) { c.smokeT = 0.5; puffs.push({ x: c.x + 16, y: c.y - 51, age: 0, vx: 2 + rand() * 3, ph: rand() * 6 }); }
  }
  updateFox(dt);
  updateBirds(dt, t);

  for (const p of trail) p.age += dt;
  while (trail.length && trail[0].age > 9) trail.shift();
  for (const p of prints) p.age += dt;
  if (prints.length && (prints[0].age > 45 || prints.length > 600)) prints = prints.filter((p, i) => p.age <= 45 && i >= prints.length - 600);
  for (const p of pops) p.age += dt;
  if (pops.length && pops[0].age > 1.3) pops = pops.filter(p => p.age <= 1.3);

  for (const p of puffs) { p.age += dt; p.y -= 6 * dt; p.x += (p.vx + Math.sin(p.age * 2 + p.ph) * 2) * dt; }
  if (puffs.length && puffs[0].age >= 4.4) puffs = puffs.filter(p => p.age < 4.4);

  plopT -= dt;
  if (plopT <= 0) {                                      // a branch lets go of its snow
    plopT = 2.5 + rand() * 4;
    if (conifers.length && !still) {
      const tr = conifers[Math.floor(rand() * conifers.length)];
      for (let i = 0; i < 8; i++) plops.push({ x: tr.x + Math.round((rand() - 0.5) * tr.hw * 1.4), y: tr.y - tr.h * (0.35 + rand() * 0.4), vy: rand() * 6, end: tr.y - 1 + rand() * 2 });
      if (tr.x > camX && tr.x < camX + LW && tr.y > camY && tr.y < camY + LH + 40) Snd.plop(pan(tr.x));
    }
  }
  for (const p of plops) { p.vy += 70 * dt; p.y += p.vy * dt; }
  if (plops.length) plops = plops.filter(p => p.y < p.end);
  for (const p of bits) { p.vy += 90 * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
  if (bits.length) bits = bits.filter(p => p.y < p.end);

  if (!still) for (const f of flakesFx) {
    f.y += f.v * dt;
    f.x += (1.5 + Math.sin(t * 0.9 + f.ph) * f.amp) * dt;
    if (f.y > LH + 2) { f.y = -2; f.x = rand() * LW; }
    if (f.x > LW + 2) f.x = -2; else if (f.x < -2) f.x = LW + 2;
  }
}

/* ---------- light ---------- */
// amb = what the open sky gives everything (and all that shade gets); sun = what direct light adds on top; L = lamps and windows.
const KEYS = [
  { h: 0,    amb: [58, 72, 132],   sun: [0, 0, 0],     L: 1 },
  { h: 6.4,  amb: [58, 72, 132],   sun: [0, 0, 0],     L: 1 },
  { h: 7.2,  amb: [96, 100, 160],  sun: [0, 0, 0],     L: 1 },
  { h: 7.7,  amb: [112, 112, 170], sun: [118, 70, 34], L: 0.4 },
  { h: 9,    amb: [148, 168, 220], sun: [107, 82, 30], L: 0 },
  { h: 12,   amb: [158, 180, 228], sun: [97, 75, 27],  L: 0 },
  { h: 15,   amb: [146, 162, 216], sun: [109, 84, 26], L: 0 },
  { h: 16.2, amb: [126, 136, 196], sun: [129, 86, 4],  L: 0 },
  { h: 16.8, amb: [108, 110, 174], sun: [120, 56, 8],  L: 0.3 },
  { h: 17.5, amb: [90, 98, 164],   sun: [0, 0, 0],     L: 1 },
  { h: 18.4, amb: [58, 72, 132],   sun: [0, 0, 0],     L: 1 },
  { h: 24,   amb: [58, 72, 132],   sun: [0, 0, 0],     L: 1 }
];
const SUNRISE = 7.4, SUNSET = 17.1, MOON = [16, 20, 30];
function lighting(h) {
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1].h <= h) i++;
  const A = KEYS[i], B = KEYS[i + 1], t = clamp((h - A.h) / (B.h - A.h), 0, 1);
  const night = h < 6.4 || h > 18.4 ? 1 : h < 7.2 ? 1 - (h - 6.4) / 0.8 : h > 17.5 ? (h - 17.5) / 0.9 : 0;
  return { amb: mix(A.amb, B.amb, t), sun: mix(A.sun, B.sun, t), L: A.L + (B.L - A.L) * t, night };
}
const RINGS = 6;
function poolAt(x, y, k) {
  const out = [0, 0, 0];
  for (const l of LIGHTS) {
    if (Math.abs(x - l.x) > l.rx || Math.abs(y - l.y) > l.ry) continue;
    for (let i = 0; i < RINGS; i++) {
      const s = 1 - i / RINGS, dx = (x - l.x) / (l.rx * s), dy = (y - l.y) / (l.ry * s);
      if (dx * dx + dy * dy <= 1) { out[0] += l.c[0] * k / RINGS; out[1] += l.c[1] * k / RINGS; out[2] += l.c[2] * k / RINGS; }
    }
  }
  return out;
}

/* ---------- drawing ---------- */
const face = (e, fromRight) => (fromRight && e.imgF) ? e.imgF : e.img;

// Shadows are drawn in screen space (the light map is only as big as the view).
function castShadows(list, small, sx, sy, fromRight, ambCss) {
  sh.setTransform(1, 0, 0, 1, 0, 0);
  sh.globalCompositeOperation = 'source-over';
  sh.clearRect(0, 0, LW, LH);
  sh.fillStyle = '#000';
  for (const e of list) {
    if (!e.sh || e.small !== small) continue;
    const ex = Math.round(e.x) - camX, ey = Math.round(e.y) - camY;
    if (e.box) {
      sh.setTransform(1, 0, 0, 1, 0, 0);
      for (let i = 0; i <= e.box.h; i++) sh.fillRect(Math.round(ex + e.box.dx + i * sx), Math.round(ey + e.box.dy + i * sy), e.box.w, e.box.d);
    } else {
      const img = face(e, fromRight);
      sh.setTransform(1, 0, -sx, -sy, ex, ey);
      sh.drawImage(img, -e.ax, -e.ay);
      sh.setTransform(1, 0, -sx, -sy, ex, ey - 1);        // second pass closes gaps in very flat shadows
      sh.drawImage(img, -e.ax, -e.ay);
    }
  }
  sh.setTransform(1, 0, 0, 1, 0, 0);
  sh.globalCompositeOperation = 'source-in';
  sh.fillStyle = ambCss; sh.fillRect(0, 0, LW, LH);
  sh.globalCompositeOperation = 'source-over';
  lm.drawImage(shC, 0, 0);
}

// Draw a sprite multiplied by a light colour. s < 1 squashes it toward its base (used while it pops out of the snow).
function drawTinted(g, img, x, y, rgb, s) {
  const w = img.width, h = img.height;
  tc.globalCompositeOperation = 'source-over';
  tc.clearRect(0, 0, w, h);
  tc.drawImage(img, 0, 0);
  tc.globalCompositeOperation = 'multiply';
  tc.fillStyle = css(rgb); tc.fillRect(0, 0, w, h);
  tc.globalCompositeOperation = 'destination-in';
  tc.drawImage(img, 0, 0);
  if (s === undefined || s === 1) g.drawImage(tmp, 0, 0, w, h, x, y, w, h);
  else { const hh = Math.max(1, Math.round(h * s)); g.drawImage(tmp, 0, 0, w, h, x, y + h - hh, w, hh); }
}
function silhouette(g, img, x, y, col) {
  const w = img.width, h = img.height;
  tc.globalCompositeOperation = 'source-over';
  tc.clearRect(0, 0, w, h);
  tc.drawImage(img, 0, 0);
  tc.globalCompositeOperation = 'source-in';
  tc.fillStyle = col; tc.fillRect(0, 0, w, h);
  g.drawImage(tmp, 0, 0, w, h, x, y, w, h);
}
function pop(e) {
  const k = (clock - e.born) / 0.24;
  if (k >= 1) return 1;
  const u = k - 1;
  return 1 + 2.2 * u * u * u + 1.2 * u * u;              // overshoots a little, then settles
}

// The pointer, in screen art pixels. wx/wy give where that is in the world.
const cur = { x: 0, y: 0, on: false, lx: -99, ly: -99 };
const wx = () => cur.x + camX, wy = () => cur.y + camY;

function render() {
  const t = clock, li = lighting(time);
  const d = (time - SUNRISE) / (SUNSET - SUNRISE);
  let sx = 1.5, sy = -0.6, fromRight = false;            // moonlight, unless the sun is up
  if (d > 0 && d < 1) {
    const el = 30 * Math.sin(Math.PI * d) * Math.PI / 180;
    const len = Math.min(2.6, 1 / Math.tan(Math.max(el, 0.02)));
    const az = (-65 + 130 * d) * Math.PI / 180;
    sx = len * Math.sin(az); sy = -len * Math.cos(az) * 0.5; fromRight = az < 0;
  }
  const lit = [li.amb[0] + li.sun[0] + MOON[0] * li.night, li.amb[1] + li.sun[1] + MOON[1] * li.night, li.amb[2] + li.sun[2] + MOON[2] * li.night];
  const direct = (lit[0] - li.amb[0]) + (lit[1] - li.amb[1]) + (lit[2] - li.amb[2]) > 6;
  const ambCss = css(li.amb);
  const Lk = li.L * (0.95 + 0.05 * Math.sin(t * 7) * Math.sin(t * 2.3));
  Snd.setNight(li.night > 0.5);

  // only what is on screen, plus a margin wide enough for the longest shadow to reach in from outside
  const M = 130, x0 = camX - M, x1 = camX + LW + M, y0 = camY - 4, y1 = camY + LH + M;
  const vis = e => e.x > x0 && e.x < x1 && e.y > y0 && e.y < y1;
  const list = [];
  for (const it of items) if (!it.flat && vis(it)) list.push(it);
  for (const c of cabins) if (!c.vil.hide && vis(c.vil)) list.push(c.vil);
  if (fox && vis(fox)) list.push(fox);
  const cost = landCost(), afford = flakes >= cost;
  for (const s of signs) if (vis(s)) { s.img = afford ? SIGN_ON : SIGN; list.push(s); }
  list.sort((p, q) => p.y - q.y);

  // light map: lit colour everywhere, sky-only colour inside cast shadows, lamp and window light added on top
  lm.globalCompositeOperation = 'source-over';
  lm.fillStyle = css(lit); lm.fillRect(0, 0, LW, LH);
  if (direct) castShadows(list, false, sx, sy, fromRight, ambCss);
  const L = lm.getImageData(0, 0, LW, LH).data;
  const lightAt = (x, y) => (clamp(y - camY, 0, LH - 1) * LW + clamp(x - camX, 0, LW - 1)) * 4;
  if (direct) castShadows(list, true, sx, sy, fromRight, ambCss);
  if (Lk > 0.01) {
    lm.globalCompositeOperation = 'lighter';
    for (const l of LIGHTS) {
      if (l.x < x0 || l.x > x1 || l.y < camY - 30 || l.y > camY + LH + 30) continue;
      const col = css([l.c[0] * Lk / RINGS, l.c[1] * Lk / RINGS, l.c[2] * Lk / RINGS]);
      for (let i = 0; i < RINGS; i++) { const s = 1 - i / RINGS; disc(lm, l.x - camX, l.y - camY, l.rx * s, l.ry * s, col); }
    }
    lm.globalCompositeOperation = 'source-over';
  }

  // ground, then light it
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  R(ctx, 0, 0, LW, LH, '#cbd6ea');                       // past the edge of the world
  ctx.setTransform(1, 0, 0, 1, -camX, -camY);            // from here on, draw in world coordinates
  ctx.drawImage(gndC, 0, 0);
  for (const p of prints) {
    ctx.fillStyle = 'rgba(168,188,220,' + (p.age < 20 ? 0.85 : p.age < 34 ? 0.5 : 0.25) + ')';
    ctx.fillRect(p.x, p.y, 1, 1);
  }
  for (const p of trail) {
    ctx.fillStyle = 'rgba(226,240,250,' + (p.age < 3 ? 0.85 : p.age < 6 ? 0.5 : 0.22) + ')';
    ctx.fillRect(p.x, p.y, 1, 1);
  }
  for (const c of cabins) {
    const v = c.vil;
    if (!v.hide) disc(ctx, Math.round(v.x), Math.round(v.y) - 1, 2, 1, v.state.startsWith('skate') ? '#7895b8' : SHADE);
  }
  if (fox) disc(ctx, Math.round(fox.x), Math.round(fox.y) - 1, 3, 1, SHADE);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(lmC, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.setTransform(1, 0, 0, 1, -camX, -camY);

  // glints, only where direct light reaches the snow
  if (direct && !still) {
    ctx.fillStyle = css([lit[0] + 40, lit[1] + 40, lit[2] + 40]);
    const thresh = lit[0] + lit[1] + lit[2] - 12;
    for (const s of sparkles) {
      if (s.x < camX || s.x >= camX + LW || s.y < camY || s.y >= camY + LH || Math.sin(t * s.sp + s.ph) < 0.8) continue;
      const i = lightAt(s.x, s.y);
      if (L[i] + L[i + 1] + L[i + 2] < thresh) continue;
      ctx.fillRect(s.x, s.y, 1, 1);
    }
  }

  // everything standing on the snow, back to front
  for (const e of list) {
    let col = lit;
    if (e.small) {                                       // small things take the light at their feet, so they can stand in shade or lamplight
      const px = Math.round(e.x), py = Math.round(e.y) - 1;
      const i = lightAt(px, py), pl = Lk > 0.01 ? poolAt(px, py, Lk) : [0, 0, 0];
      col = [L[i] + pl[0], L[i + 1] + pl[1], L[i + 2] + pl[2]];
    }
    const img = face(e, fromRight);
    drawTinted(ctx, img, Math.round(e.x) - e.ax, Math.round(e.y - e.z) - e.ay, col, pop(e));
    if (e.type === 'cabin' && e.door > 0) drawTinted(ctx, DOOR, e.x - 5, e.y - 15, lit);
  }
  ctx.fillStyle = css(lit);
  for (const p of plops) ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
  for (const p of bits) ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
  for (const b of birds) drawTinted(ctx, b.img, Math.round(b.x) - 1, Math.round(b.y) - b.img.height + 1, lit);
  const smoke = css([lit[0] * 0.9 + 12, lit[1] * 0.9 + 12, lit[2] * 0.9 + 12]);
  for (const p of puffs) {
    const r = p.age < 0.5 ? 1 : p.age < 1.4 ? 2 : p.age < 3.2 ? 3 : 2;
    ctx.globalAlpha = p.age < 1 ? 0.8 : p.age < 2 ? 0.6 : p.age < 3.2 ? 0.4 : 0.2;
    disc(ctx, Math.round(p.x), Math.round(p.y), r, r, smoke);
  }
  ctx.globalAlpha = 1;

  // lit windows and lanterns, and their glow
  if (li.L > 0.01) {
    const warm = v => 'rgba(255,196,110,' + (v * Lk).toFixed(3) + ')';
    for (const c of cabins) {
      if (!vis(c)) continue;
      const cx = c.x - 30, cy = c.y - 52;
      for (const px of [cx + 13, cx + 46]) { disc(ctx, px, cy + 43, 9, 7, warm(0.16)); disc(ctx, px, cy + 43, 6, 5, warm(0.16)); }
      ctx.globalAlpha = Math.min(1, li.L * 1.4);
      panes(ctx, cx, cy, true);
      ctx.globalAlpha = 1;
    }
    for (const l of lanterns) {
      disc(ctx, l.x, l.y - 9, 6, 6, warm(0.14)); disc(ctx, l.x, l.y - 9, 3, 3, warm(0.2));
      ctx.globalAlpha = Math.min(1, li.L * 1.4);
      R(ctx, l.x, l.y - 10, 1, 2, '#ffe9a8');
      ctx.globalAlpha = 1;
    }
  }

  // the signpost under the pointer (or the one just tapped): outline its plot and show the price
  const over = cur.on ? signAt(wx(), wy()) : (armed && performance.now() < armedUntil ? armed : null);
  if (over) {
    ctx.fillStyle = afford ? 'rgba(255,217,138,0.75)' : 'rgba(255,255,255,0.55)';
    const px = over.c * CW, py = over.r * CH;
    for (let i = 0; i < CW; i += 4) { ctx.fillRect(px + i, py, 2, 1); ctx.fillRect(px + i, py + CH - 1, 2, 1); }
    for (let j = 0; j < CH; j += 4) { ctx.fillRect(px, py + j, 1, 2); ctx.fillRect(px + CW - 1, py + j, 1, 2); }
    tag(ctx, '*' + cost, over.x, over.y - 24, afford ? GOLD : '#c5cee6', 'rgba(27,36,68,0.8)');
  }

  // snowflakes just earned: a small number drifting up, dark on day snow and pale at night
  const popCol = li.night > 0.5 ? '#dfe8ff' : '#5a6ea6';
  for (const p of pops) {
    ctx.globalAlpha = p.age < 0.8 ? 0.9 : Math.max(0, 0.9 * (1 - (p.age - 0.8) / 0.5));
    const s = '+' + p.n;
    text(ctx, s, p.x - (textW(s) >> 1), p.y - Math.round(p.age * 9), popCol);
  }
  ctx.globalAlpha = 1;

  // what the pointer would do
  if (cur.on && !over && tool !== 'move') {
    const x = Math.round(wx()), y = Math.round(wy());
    if (tool === 'shovel') {
      const it = pick(x, y);
      if (it) silhouette(ctx, it.img, it.x - it.ax, it.y - it.ay, 'rgba(232,96,84,0.6)');
    } else {
      const g = getGhost(), ax = g.ax ?? (g.img.width >> 1), ay = g.ay ?? g.img.height;
      if (canPlace(tool, x, y) && counts[tool] < SPEC[tool].max) {
        ctx.globalAlpha = 0.62;
        drawTinted(ctx, g.img, x - ax, y - ay, lit);
        ctx.globalAlpha = 1;
      } else silhouette(ctx, g.img, x - ax, y - ay, 'rgba(232,96,84,0.5)');
    }
  }

  // falling snow, in front of everything and fixed to the screen
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = css([lit[0] * 0.45 + 140, lit[1] * 0.45 + 140, lit[2] * 0.45 + 140]);
  for (const f of flakesFx) {
    ctx.globalAlpha = f.a;
    const s = f.big ? 2 : 1;
    ctx.fillRect(f.x | 0, f.y | 0, s, s);
  }
  ctx.globalAlpha = 1;
}

/* ---------- camera ---------- */
// The view may slide a little past the world's edge so nothing ends up stuck under the controls.
function clampCam() {
  const fit = (v, view, world, lo, hi) => world + lo + hi <= view ? (world - view) / 2 : clamp(v, -lo, world - view + hi);
  cam.x = fit(cam.x, LW, WW, 12, 12);
  cam.y = fit(cam.y, LH, WH, 34, 84);
  camX = Math.round(cam.x); camY = Math.round(cam.y);
}
function panBy(dx, dy) { cam.x += dx; cam.y += dy; clampCam(); }

function layout() {
  const r = stage.getBoundingClientRect();
  const vw = r.width > 10 ? r.width : 800, vh = r.height > 10 ? r.height : 600;
  const dpr = window.devicePixelRatio || 1;
  const want = clamp(Math.sqrt(vw * vh) / 400, 2, 3);     // about 2.5 CSS px per art pixel on a laptop
  PX = Math.max(1, Math.round(want * dpr)) / dpr;          // a whole number of device pixels, so the art stays crisp
  const oldW = LW, oldH = LH;
  LW = Math.ceil(vw / PX); LH = Math.ceil(vh / PX);
  for (const c of [cv, lmC, shC]) { c.width = LW; c.height = LH; }
  cv.style.width = (LW * PX) + 'px'; cv.style.height = (LH * PX) + 'px';
  ctx.imageSmoothingEnabled = false; sh.imageSmoothingEnabled = false;
  if (!camSet) { camSet = true; cam.x = (bb.x0 + bb.x1) / 2 - LW / 2; cam.y = (bb.y0 + bb.y1) / 2 - LH / 2 + 8; }
  else { cam.x += (oldW - LW) / 2; cam.y += (oldH - LH) / 2; }                         // keep the same spot in the middle
  clampCam();
  flakesFx = [];
  const m = still ? 0 : Math.min(700, Math.round(LW * LH / 380));
  for (let i = 0; i < m; i++) flakesFx.push({ x: rand() * LW, y: rand() * LH, v: 6 + rand() * 13, ph: rand() * 6.283, amp: 2 + rand() * 5, big: rand() < 0.1, a: rand() < 0.45 ? 0.55 : 0.95 });
}

/* ---------- pointer and keyboard ---------- */
function toArt(ev) {
  const r = cv.getBoundingClientRect();
  cur.x = (ev.clientX - r.left) / PX; cur.y = (ev.clientY - r.top) / PX;
}
let drag = null;                                         // { mode: 'plant' | 'pan' | 'pan2' | 'pending' | 'idle', ... }
const touches = new Map();
const centroid = () => { let x = 0, y = 0; for (const p of touches.values()) { x += p[0]; y += p[1]; } return [x / touches.size, y / touches.size]; };
function setCursor() {
  cv.style.cursor = drag && drag.mode === 'pan' ? 'grabbing' : tool === 'move' ? 'grab' : (tool === 'shovel' || (cur.on && signAt(wx(), wy()))) ? 'pointer' : 'crosshair';
}
function act(dragging) {
  const x = wx(), y = wy();
  if (!dragging) {
    const s = signAt(x, y);
    if (s) {
      // with a mouse the price shows on hover; a finger has no hover, so the first tap shows it and the second buys
      if (!cur.on && (armed !== s || performance.now() > armedUntil)) {
        armed = s; armedUntil = performance.now() + 4000;
        say('This plot costs ' + landCost() + ' snowflakes. Tap the sign again to claim it.', 4000);
        Snd.tick();
      } else claim(s);
      return;
    }
  }
  if (tool === 'move') return;
  if (tool === 'shovel') {
    if (dragging) return;
    const it = pick(Math.round(x), Math.round(y));
    if (it) removeItem(it); else Snd.nope();
    return;
  }
  if (dragging && (!SPEC[tool].drag || Math.hypot(x - cur.lx, y - cur.ly) < 9)) return;
  if (tryPlace(x, y, dragging)) { cur.lx = x; cur.ly = y; }
}
const capture = ev => { try { cv.setPointerCapture(ev.pointerId); } catch (e) { /* the pointer is already gone */ } };
cv.addEventListener('pointerdown', ev => {
  toArt(ev);
  if (ev.pointerType === 'touch') {
    // one finger places (or pans with the Move tool); two fingers always pan
    touches.set(ev.pointerId, [ev.clientX, ev.clientY]);
    cur.on = false;
    if (touches.size >= 2) { drag = { mode: 'pan2', last: centroid() }; return; }
    drag = tool === 'move' ? { mode: 'pan', lx: ev.clientX, ly: ev.clientY } : { mode: 'pending', x0: ev.clientX, y0: ev.clientY, ax: cur.x, ay: cur.y };
    capture(ev);
    return;
  }
  cur.on = true;
  if (ev.button === 1 || ev.button === 2 || (ev.button === 0 && tool === 'move' && !signAt(wx(), wy()))) {
    drag = { mode: 'pan', lx: ev.clientX, ly: ev.clientY };
    capture(ev); ev.preventDefault(); setCursor();
    return;
  }
  if (ev.button !== 0) return;
  drag = { mode: 'plant' };
  capture(ev);
  act(false);
});
cv.addEventListener('pointermove', ev => {
  if (ev.pointerType === 'touch') { if (touches.has(ev.pointerId)) touches.set(ev.pointerId, [ev.clientX, ev.clientY]); }
  else cur.on = true;
  if (drag && drag.mode === 'pan2') {
    const c = centroid();
    panBy(-(c[0] - drag.last[0]) / PX, -(c[1] - drag.last[1]) / PX);
    drag.last = c;
    return;
  }
  toArt(ev);
  if (!drag) { setCursor(); return; }
  if (drag.mode === 'pan') {
    panBy(-(ev.clientX - drag.lx) / PX, -(ev.clientY - drag.ly) / PX);
    drag.lx = ev.clientX; drag.ly = ev.clientY;
  } else if (drag.mode === 'pending') {
    if (Math.hypot(ev.clientX - drag.x0, ev.clientY - drag.y0) > 8) {      // the finger is dragging: plant from where it first touched
      const mx = cur.x, my = cur.y;
      cur.x = drag.ax; cur.y = drag.ay; act(false);
      cur.x = mx; cur.y = my;
      drag = { mode: 'plant' };
      act(true);
    }
  } else if (drag.mode === 'plant') act(true);
});
function lift(ev) {
  if (ev.pointerType === 'touch') {
    touches.delete(ev.pointerId);
    if (drag && drag.mode === 'pending' && ev.type === 'pointerup') { toArt(ev); act(false); }    // a plain tap
    drag = touches.size ? { mode: 'idle' } : null;
    return;
  }
  drag = null;
  setCursor();
}
cv.addEventListener('pointerup', lift);
cv.addEventListener('pointercancel', lift);
cv.addEventListener('pointerleave', () => { if (!drag) cur.on = false; });
cv.addEventListener('contextmenu', ev => ev.preventDefault());
cv.addEventListener('blur', () => { cur.on = false; });
cv.addEventListener('wheel', ev => {
  ev.preventDefault();
  const k = ev.deltaMode === 1 ? 16 : 1;
  if (ev.shiftKey && !ev.deltaX) panBy(ev.deltaY * k / PX, 0);
  else panBy(ev.deltaX * k / PX, ev.deltaY * k / PX);
}, { passive: false });
cv.addEventListener('keydown', ev => {
  const step = ev.shiftKey ? 24 : 6;
  const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[ev.key];
  if (move) {
    if (!cur.on) { cur.x = LW / 2; cur.y = LH / 2; cur.on = true; }
    else {
      // the cursor moves until it nears the edge of the view, then the view moves instead
      const nx = cur.x + move[0], ny = cur.y + move[1];
      if (nx < 30 || nx > LW - 30 || ny < 40 || ny > LH - 90) panBy(move[0], move[1]);
      cur.x = clamp(nx, 30, LW - 30); cur.y = clamp(ny, 40, LH - 90);
    }
    ev.preventDefault();
  } else if (ev.key === 'Enter' || ev.key === ' ') {
    if (cur.on) act(false);
    ev.preventDefault();
  }
});
const held = new Set();
const PANKEY = { w: [0, -1], a: [-1, 0], s: [0, 1], d: [1, 0] };
window.addEventListener('keydown', ev => {
  if (ev.target === slider || ev.metaKey || ev.ctrlKey || ev.altKey) return;
  const k = ev.key.toLowerCase();
  if (k in PANKEY) { held.add(k); return; }
  const n = parseInt(ev.key, 10);
  if (n >= 1 && n <= toolBtns.length) chooseTool(toolBtns[n - 1].dataset.tool);
});
window.addEventListener('keyup', ev => held.delete(ev.key.toLowerCase()));
window.addEventListener('blur', () => held.clear());

toolBtns.forEach((b, i) => {
  const ic = ICONS[b.dataset.tool], c = b.querySelector('canvas');
  c.getContext('2d').drawImage(ic, (16 - ic.width) >> 1, 16 - ic.height - ((16 - ic.height) >> 2));
  b.title = NAME[b.dataset.tool] + ' (' + (i + 1) + ')';
  b.addEventListener('click', () => chooseTool(b.dataset.tool));
});

// Browsers only allow sound after a click or key press, so the audio starts on the first one.
const wake = () => Snd.start();
window.addEventListener('pointerdown', wake, true);
window.addEventListener('keydown', wake, true);
const toggle = (btn, set) => btn.addEventListener('click', () => {
  const on = btn.getAttribute('aria-pressed') !== 'true';
  btn.setAttribute('aria-pressed', String(on));
  set(on);
});
toggle(btnMusic, Snd.setMusic);
toggle(btnSfx, Snd.setSfx);

// New: asks once more before wiping the saved clearing
let newArmed = 0;
btnNew.addEventListener('click', () => {
  if (performance.now() < newArmed) {
    noSave = true;
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* nothing was saved */ }
    location.reload();
    return;
  }
  newArmed = performance.now() + 3000;
  btnNew.textContent = 'Sure?';
  say('Start over with empty snow? Press again to confirm.', 3000);
  setTimeout(() => { btnNew.textContent = 'New'; }, 3000);
});

/* ---------- time of day ---------- */
function fmt(h) {
  const m = Math.round(h * 60) % 1440, hh = Math.floor(m / 60), mm = m % 60;
  return ((hh + 11) % 12 + 1) + ':' + String(mm).padStart(2, '0') + (hh < 12 ? ' am' : ' pm');
}
let shownMin = -1;
function showTime() {
  const m = Math.floor(time * 12);                       // refresh the readout every five minutes of scene time
  if (m === shownMin) return;
  shownMin = m;
  const label = fmt(m / 12);
  clockOut.textContent = label;
  slider.setAttribute('aria-valuetext', label);
  if (document.activeElement !== slider) slider.value = String(time);
}
function setPlaying(p) { playing = p; btnPlay.textContent = p ? 'Pause' : 'Play'; }
btnPlay.addEventListener('click', () => setPlaying(!playing));
slider.addEventListener('input', () => { time = Math.min(23.99, parseFloat(slider.value)); shownMin = -1; showTime(); });
// #dawn, #day, #dusk and #night jump to that light and hold it there
const PRESET = { dawn: 7.8, day: 12, dusk: 16.45, night: 21 };
function fromHash() {
  const h = location.hash.replace('#', '');
  if (h in PRESET) { time = PRESET[h]; setPlaying(false); slider.value = String(time); shownMin = -1; showTime(); }
}
window.addEventListener('hashchange', fromHash);

/* ---------- go ---------- */
buildSnow();
if (!load()) for (const [c, r] of START) claimed[r * COLS + c] = 1;
changed();
dirty = false;
for (let i = 0; i < WW * WH / 1300; i++) sparkles.push({ x: Math.floor(rand() * WW), y: Math.floor(rand() * WH), sp: 0.9 + rand() * 1.6, ph: rand() * 6.283 });
if (still) setPlaying(false);
fromHash();
showTime();
layout();
hud();
if ('ResizeObserver' in window) new ResizeObserver(layout).observe(stage);
else window.addEventListener('resize', layout);
window.addEventListener('pagehide', save);

let last = performance.now(), lastSave = last;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (playing) {
    const dark = time < 6.6 || time > 18.2;
    time = (time + dt * (dark ? 0.4 : 0.07)) % 24;
    showTime();
  }
  if (held.size) {
    let dx = 0, dy = 0;
    for (const k of held) { dx += PANKEY[k][0]; dy += PANKEY[k][1]; }
    panBy(dx * 190 * dt, dy * 190 * dt);
  }
  update(dt);
  render();
  hud();
  if (now > sayUntil) setStatus(hint());
  if (dirty && now - lastSave > 2000) { lastSave = now; save(); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
