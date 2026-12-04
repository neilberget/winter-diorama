// What a village builds for itself once it has grown: a bell tower of stone, a timber hall, a sauna by the water,
// a barn for the animals (which are in src/stock.js).
// Nobody places these. The people who live here pace out a plot, carry what it needs to it a load at a time, and it
// goes up over several days (src/folk.js has the work; this file has what each one needs and what it looks like).
//
// Each has three forms: `site` (pegged out, with what has been carried so far), `rising` and `built`. An item's `uses`
// is how many loads have gone into it, and the picture follows it load by load.
import { mk, R, hash2, sprite } from './util.js';
import { slope, eaves, stones, chimney, gableRoof, gableEdge, windowAt, doorAt, panes, line, LIGHT_SETS } from './cabins.js';

// loads: how many it takes in all. site: how many are carried before anything stands. needs: what a load is.
export const BARN_LAMP = [45, 42];                         // the lamp by the barn doors, on its sheet (main.js lights the snow under it)
export const WORKS = {
  belfry: { loads: 16, site: 4, needs: 'stone' },
  hall: { loads: 22, site: 5, needs: 'log' },
  sauna: { loads: 12, site: 3, needs: 'log' },
  barn: { loads: 18, site: 4, needs: 'log' },
  square: { loads: 12, site: 3, needs: 'stone' },     // not a building: cobbles laid flat (`ground`), and a fountain in the middle of them
  // the shops (SHOPS in src/life.js)
  bakery: { loads: 9, site: 3, needs: 'log' },
  smithy: { loads: 10, site: 3, needs: 'stone' },
  store: { loads: 9, site: 3, needs: 'log' },
  inn: { loads: 14, site: 4, needs: 'log' }
};
export const workForm = (type, n) => n >= WORKS[type].loads ? 'built' : n >= WORKS[type].site ? 'rising' : 'site';

const SN = '#eaf1f9', SS = '#c4d4ea', S2 = '#d7e3f2', S3 = '#b4c7e2', SW = '#f6f9fe';
const W1 = '#8a6a52', W2 = '#6f5340', W3 = '#553d2e', W4 = '#3a2a20', BARE = '#7b5d48';

// the bell on its own, for the field notes
export const BELL = sprite(['..w..', '..g..', '.ggG.', '.ggG.', '.ggG.', 'gggGG', '..k..'], { w: '#6f5340', g: '#d4a94e', G: '#a47a33', k: '#3a302b' });

/* ---------- parts ---------- */
// A plot pegged out with stakes and string, between two rows of the sheet.
function stakes(g, x0, x1, y0, y1) {
  for (let x = x0 + 2; x < x1; x += 2) { R(g, x, y0 - 2, 1, 1, '#b9a892'); R(g, x, y1 - 2, 1, 1, '#b9a892'); }
  for (let y = y0 + 1; y < y1 - 2; y += 2) { R(g, x0, y - 1, 1, 1, '#b9a892'); R(g, x1, y - 1, 1, 1, '#b9a892'); }
  for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) { R(g, x, y - 4, 1, 4, W2); R(g, x, y - 4, 1, 1, '#c9a57a'); }
}
// n logs stacked where they were set down.
function logPile(g, x, y, n) {
  for (let k = 0; k < n; k++) {
    const row = Math.floor(k / 2), X = x + (k % 2) * 3 + (row % 2), Y = y - 2 - row * 2;
    R(g, X, Y, 11, 2, W2); R(g, X, Y, 11, 1, '#85684f'); R(g, X + 10, Y, 1, 2, '#c9a57a'); R(g, X, Y, 1, 2, '#c9a57a');
  }
  if (n) R(g, x + 2, y - 3 - Math.floor((n - 1) / 2) * 2, 4, 1, SN);
}
// n stones in a heap.
function stonePile(g, x, y, n) {
  [[0, 0], [5, 0], [10, 0], [2, -2], [7, -2], [5, -4]].slice(0, n).forEach(([dx, dy], k) => {
    R(g, x + dx, y + dy - 2, 4, 2, k % 2 ? '#82808a' : '#8c877f'); R(g, x + dx, y + dy - 2, 4, 1, '#aaa6a8'); R(g, x + dx + 3, y + dy - 1, 1, 1, '#5f5e68');
  });
}
// Scaffolding either side of something going up: two poles and a plank across at working height.
function scaffold(g, x0, x1, top, base) {
  for (const x of [x0, x1]) { R(g, x, top - 4, 1, base - top + 4, W1); R(g, x, top - 4, 1, 1, '#c9a57a'); }
  R(g, x0 - 1, top + 3, x1 - x0 + 3, 1, '#a58a6c'); R(g, x0 - 1, top + 4, x1 - x0 + 3, 1, W3);
}
// The bottom `rows` rows of part of a finished picture: how a wall looks when it is only that high.
const raise = (g, src, x, w, base, rows) => { if (rows > 0) g.drawImage(src, x, base - rows + 1, w, rows, x, base - rows + 1, w, rows); };
const planks = (g, x, y, w, h) => { R(g, x, y, w, h, BARE); for (let j = y + 3; j < y + h; j += 4) R(g, x, j, w, 1, W3); R(g, x, y, w, 1, '#a58a6c'); };

/* ---------- the bell tower ---------- */
const BW = 28, BH = 57;                                    // its foot is row 55
function belfryDone() {
  const c = mk(BW, BH), g = c.getContext('2d');
  stones(g, 5, 22, 18, 34, 5);
  R(g, 5, 22, 1, 34, '#aaa6a8'); R(g, 19, 22, 4, 34, 'rgba(28,26,44,0.3)');
  R(g, 11, 47, 6, 9, '#3a302b'); R(g, 12, 46, 4, 1, '#3a302b'); R(g, 12, 48, 4, 8, '#5e4a3a'); R(g, 14, 48, 1, 8, '#4a392d'); R(g, 15, 52, 1, 1, '#c9a86a');
  R(g, 13, 31, 2, 6, '#2e3b52'); R(g, 13, 31, 2, 1, '#394861');
  // the belfry: an opening on every side, the bell in the middle of it
  R(g, 5, 13, 18, 8, '#2a3147');
  for (const x of [5, 20]) { R(g, x, 13, 3, 8, x === 5 ? '#989299' : '#6f6c78'); R(g, x, 13, 1, 8, x === 5 ? '#b3afb2' : '#82808a'); }
  R(g, 4, 21, 20, 1, '#b3afb2'); R(g, 4, 22, 20, 1, '#5f5e68');
  R(g, 11, 14, 6, 1, W2); R(g, 13, 15, 2, 1, '#d4a94e'); R(g, 12, 16, 4, 3, '#d4a94e'); R(g, 15, 16, 1, 3, '#a47a33'); R(g, 11, 19, 6, 1, '#e8c56a'); R(g, 13, 20, 1, 1, '#3a302b');
  // a steep cap of snow
  for (let j = 0; j < 10; j++) { const hw = 2 + j; R(g, 14 - hw, 1 + j, hw, 1, j % 3 === 2 ? S2 : SW); R(g, 14, 1 + j, hw, 1, j % 3 === 1 ? S3 : SS); }
  R(g, 3, 11, 22, 1, S2); R(g, 14, 11, 11, 1, S3); R(g, 3, 12, 22, 1, '#4e3a2e'); R(g, 13, 0, 2, 1, W4);
  return c;
}
function belfry(form, n) {
  const done = belfryDone();
  if (form === 'built') return done;
  const c = mk(BW, BH), g = c.getContext('2d');
  if (form === 'site') { stakes(g, 3, 24, 50, 56); stonePile(g, 7, 55, Math.min(6, 1 + n)); return c; }
  const p = (n - WORKS.belfry.site) / (WORKS.belfry.loads - WORKS.belfry.site), rows = 8 + Math.round(p * 25), top = 56 - rows;
  scaffold(g, 2, 25, top, 56);
  raise(g, done, 4, 20, 55, rows);
  for (let x = 5; x < 23; x++) if (hash2(x, rows) < 0.45) g.clearRect(x, top, 1, hash2(x, 7) < 0.4 ? 2 : 1);      // the top course is never even
  R(g, 1, top + 3, 26, 1, '#a58a6c'); R(g, 1, top + 4, 26, 1, W3);
  stonePile(g, 20, 56, 2);
  return c;
}

/* ---------- the village hall ---------- */
const HWD = 84, HHT = 62;                                  // its foot is row 59
const HALL_PANES = [[12, 45, 5, 9], [22, 45, 5, 9], [57, 45, 5, 9], [67, 45, 5, 9], [41, 32, 3, 3]], HALL_DOOR = [36, 44, 12, 16];
function hallWalls(g) {
  R(g, 6, 40, 72, 20, W2);
  for (let x = 6; x < 78; x += 4) { R(g, x, 42, 1, 16, W3); R(g, x + 1, 42, 1, 16, W1); }
  R(g, 6, 40, 72, 2, W4); R(g, 6, 58, 72, 2, W4);
  for (const x of [6, 75]) { R(g, x, 40, 3, 20, W3); R(g, x + 1, 42, 1, 16, W1); }
  R(g, 62, 40, 16, 20, 'rgba(30,22,20,0.2)');
  doorAt(g, HALL_DOOR, '#8a4038', W4, '#6c2f2a'); R(g, 41, 45, 2, 15, W4); R(g, 40, 52, 1, 2, '#c9a86a'); R(g, 43, 52, 1, 2, '#c9a86a');
  for (const p of HALL_PANES.slice(0, 4)) windowAt(g, p, '#8f7a60', false);
  panes(g, 0, 0, HALL_PANES.slice(0, 4), false);
}
function hallDone() {
  const c = mk(HWD, HHT), g = c.getContext('2d');
  hallWalls(g);
  R(g, 4, 13, 76, 1, SS); R(g, 3, 14, 78, 1, S3); R(g, 2, 15, 80, 3, S3); R(g, 2, 18, 80, 1, '#ffffff');
  slope(g, 2, 19, 80, 19, 2); R(g, 2, 19, 1, 19, S2); R(g, 80, 19, 2, 19, S3);
  eaves(g, 2, 38, 80);
  // carved ends to the ridge, as on an old hall
  for (const [x, d] of [[2, -1], [81, 1]]) { R(g, x, 10, 1, 4, W3); R(g, x + d, 8, 1, 3, W3); R(g, x + d * 2, 7, 1, 2, W2); R(g, x + d, 7, 1, 1, SN); }
  // a gable over the doors, with a round window in it
  gableRoof(g, 42, 27, 12, 11, 7, 3);
  for (let j = 0; j < 11; j++) { const w = Math.max(0, Math.round(12 * (j + 1) / 11) - 2); R(g, 42 - w, 27 + j, w * 2, 1, j % 4 === 3 ? W3 : W2); }
  gableEdge(g, 42, 27, 12, 11, W1, W3);
  R(g, 40, 31, 5, 5, '#8f7a60'); panes(g, 0, 0, [HALL_PANES[4]], false);
  const chim = chimney(g, 63, 9, 9, false);
  R(g, 31, 60, 22, 1, '#9a9aa6'); R(g, 31, 61, 22, 1, '#6f6f7a');
  return { img: c, chim };
}
function hall(form, n) {
  if (form === 'built') return hallDone().img;
  const c = mk(HWD, HHT), g = c.getContext('2d');
  if (form === 'site') { stakes(g, 5, 78, 46, 60); logPile(g, 12, 59, Math.min(6, 1 + n)); return c; }
  const p = (n - WORKS.hall.site) / (WORKS.hall.loads - WORKS.hall.site), walls = mk(HWD, HHT);
  hallWalls(walls.getContext('2d'));
  // rafters and ridge first, so that the posts and walls stand in front of them
  const raft = Math.ceil(Math.max(0, Math.min(1, (p - 0.3) / 0.25)) * 9);
  for (let k = 0; k < raft; k++) { const x = 6 + k * 9 - (k === 8 ? 1 : 0); R(g, x, 17, 1, 23, W2); R(g, x + 1, 17, 1, 23, W4); }
  if (raft === 9) { R(g, 4, 15, 76, 2, W3); R(g, 4, 15, 76, 1, W1); }
  if (p > 0.85) planks(g, 3, 17, 78, 23);
  R(g, 6, 58, 72, 2, W4);
  const posts = Math.ceil(Math.min(1, (p + 0.04) / 0.25) * 7);
  for (let k = 0; k < posts; k++) { const x = 6 + k * 12 - (k === 6 ? 2 : 0); R(g, x, 40, 3, 18, W3); R(g, x + 1, 40, 1, 18, W1); }
  if (p > 0.25) { R(g, 6, 40, 72, 2, W4); R(g, 6, 40, 72, 1, W2); }
  const rows = Math.round(Math.max(0, Math.min(1, (p - 0.5) / 0.32)) * 18);
  raise(g, walls, 6, 30, 59, rows + 2); raise(g, walls, 48, 30, 59, rows + 2);      // either side of the doorway, which stays open
  if (rows >= 18) raise(g, walls, 6, 72, 59, 20);
  logPile(g, 2, 61, 3);
  return c;
}

/* ---------- the sauna ---------- */
const SWD = 46, SHT = 41;                                  // its foot is row 38
const SAUNA_PANES = [[24, 29, 6, 5]], SAUNA_DOOR = [10, 27, 6, 12];
function saunaWalls(g) {
  R(g, 6, 24, 32, 15, W2);
  for (let y = 25; y < 38; y += 4) { R(g, 6, y, 32, 1, W1); R(g, 6, y + 3, 32, 1, W3); }
  R(g, 6, 38, 32, 1, W4);
  for (const x of [6, 35]) { R(g, x, 24, 3, 15, W3); for (let y = 25; y < 38; y += 4) R(g, x + 1, y + 1, 1, 2, W1); }
  R(g, 28, 24, 10, 15, 'rgba(30,22,20,0.2)');
  doorAt(g, SAUNA_DOOR, '#5e4a3a', W4, '#4a392d');
  windowAt(g, SAUNA_PANES[0], '#8f7a60', false); panes(g, 0, 0, SAUNA_PANES, false);
}
function saunaDone() {
  const c = mk(SWD, SHT), g = c.getContext('2d');
  saunaWalls(g);
  R(g, 5, 9, 34, 1, SS); R(g, 4, 10, 36, 2, S3); R(g, 4, 12, 36, 1, '#ffffff');
  slope(g, 4, 13, 36, 9, 4); R(g, 4, 13, 1, 9, S2); R(g, 39, 13, 1, 9, S3);
  eaves(g, 4, 22, 36);
  R(g, 30, 3, 2, 9, '#3a3a44'); R(g, 30, 3, 1, 9, '#5c5c68'); R(g, 29, 2, 4, 1, '#4a4a55'); R(g, 29, 1, 4, 1, SN);      // the stovepipe
  R(g, 39, 32, 7, 1, SN); R(g, 39, 33, 7, 1, '#9a7a58'); R(g, 40, 34, 1, 5, W2); R(g, 44, 34, 1, 5, W2);                // a bench to cool off on
  R(g, 1, 35, 4, 4, '#8d6743'); R(g, 1, 36, 4, 1, '#4f4f5b'); R(g, 4, 35, 1, 4, '#6a4a30'); R(g, 1, 34, 4, 1, '#bfe0e2');    // and a bucket
  R(g, 9, 39, 8, 1, '#9a9aa6'); R(g, 9, 40, 8, 1, '#6f6f7a');
  return c;
}
function sauna(form, n) {
  const done = saunaDone();
  if (form === 'built') return done;
  const c = mk(SWD, SHT), g = c.getContext('2d');
  if (form === 'site') { stakes(g, 5, 39, 30, 39); logPile(g, 9, 38, Math.min(4, 1 + n)); return c; }
  const p = (n - WORKS.sauna.site) / (WORKS.sauna.loads - WORKS.sauna.site), rows = Math.min(15, 3 + Math.round(p / 0.75 * 12));
  const walls = mk(SWD, SHT); saunaWalls(walls.getContext('2d'));
  if (p > 0.8) { planks(g, 4, 11, 36, 13); R(g, 4, 23, 36, 1, W4); }
  raise(g, walls, 6, 32, 38, rows);
  if (rows < 15) g.clearRect(SAUNA_DOOR[0] - 1, 0, SAUNA_DOOR[2] + 2, 38);                   // no door hung yet
  logPile(g, 30, 40, 2);
  return c;
}

/* ---------- the barn ---------- */
// Its gable end faces the village: red boards, white trim, two big doors and a hayloft over them.
const BNW = 64, BNH = 61;                                  // its foot is row 58
const BARN_DOOR = [22, 40, 20, 19], BARN_PANES = [[12, 47, 5, 5], [47, 47, 5, 5]];
const RED = ['#a5483f', '#8f3a33', '#74302b'], TRIM = '#e9e4da', TRIM2 = '#c4bfb6';
const B_TOP = 14, B_ROWS = 20, B_HW = 30;                   // the gable: where it starts, how many rows, how far the roof reaches at the eaves
function barnWalls(g) {
  for (let j = 0; j < 45; j++) {
    const w = Math.min(24, Math.max(0, Math.round(B_HW * (j + 1) / B_ROWS) - 3));
    for (let i = -w; i < w; i++) R(g, 32 + i, B_TOP + j, 1, 1, (i + 64) % 4 === 0 ? RED[2] : (i + 64) % 4 === 2 && hash2(i, j >> 3) < 0.3 ? RED[0] : RED[1]);
  }
  R(g, 46, 32, 10, 27, 'rgba(30,16,20,0.2)');              // the far end of the wall falls away from the light
  for (const x of [8, 54]) { R(g, x, 33, 2, 26, TRIM); R(g, x + 1, 33, 1, 26, TRIM2); }
  // the hayloft: an open hatch with hay in it, and the beam the bales go up on
  R(g, 27, 21, 10, 10, TRIM); R(g, 28, 22, 8, 8, '#3b2422'); R(g, 28, 26, 8, 4, '#d9b860'); R(g, 29, 25, 4, 1, '#ecd589'); R(g, 34, 26, 2, 1, '#b9953f'); R(g, 30, 28, 3, 1, '#b9953f');
  R(g, 31, 17, 2, 2, W4); R(g, 32, 19, 1, 2, '#bfae93');
  // the doors, each braced with a cross
  R(g, 21, 39, 22, 20, TRIM); R(g, 22, 40, 20, 19, RED[1]); R(g, 31, 40, 2, 19, RED[2]);
  for (const x0 of [22, 33]) {
    for (let k = 0; k < 19; k++) { const d = Math.round(k * 8 / 18); R(g, x0 + d, 40 + k, 1, 1, TRIM); R(g, x0 + 8 - d, 40 + k, 1, 1, TRIM2); }
    R(g, x0, 40, 9, 1, TRIM); R(g, x0, 58, 9, 1, TRIM2);
  }
  R(g, 30, 49, 1, 2, '#3a302b'); R(g, 33, 49, 1, 2, '#3a302b');
  for (const p of BARN_PANES) windowAt(g, p, TRIM, false);
  panes(g, 0, 0, BARN_PANES, false);
  // a lamp on its bracket by the door
  R(g, BARN_LAMP[0] - 1, BARN_LAMP[1] - 1, 3, 1, '#2b2f3f'); R(g, BARN_LAMP[0], BARN_LAMP[1], 2, 3, '#2b2f3f'); R(g, BARN_LAMP[0], BARN_LAMP[1] + 1, 2, 1, '#aeb9cc');
}
function barnDone() {
  const c = mk(BNW, BNH), g = c.getContext('2d');
  gableRoof(g, 32, B_TOP, B_HW, B_ROWS, 10, 5);
  barnWalls(g);
  gableEdge(g, 32, B_TOP, B_HW, B_ROWS, TRIM, TRIM2);
  R(g, 27, 20, 10, 1, SN); R(g, 44, 40, 3, 1, SN); R(g, 11, 53, 7, 1, SN); R(g, 46, 53, 7, 1, SS);
  for (let x = 9; x < 55; x++) {                           // snow blown up against the foot of the wall, but not in the doorway
    if (x > 19 && x < 44) continue;
    const n = Math.sin(x * 0.7) + Math.sin(x * 0.23 + 2);
    if (n > 0.1) R(g, x, 58, 1, 1, SN);
    if (n > 0.9) R(g, x, 57, 1, 1, SN);
  }
  R(g, 21, 59, 22, 1, '#9a7a58'); R(g, 21, 60, 22, 1, '#6f5340');                      // a ramp of planks up to the doors
  for (const [x, y, l] of [[18, 59, 2], [44, 59, 3], [46, 60, 2], [16, 60, 1]]) R(g, x, y, l, 1, '#d9b860');      // and wisps of hay about
  return c;
}
function barn(form, n) {
  if (form === 'built') return barnDone();
  const c = mk(BNW, BNH), g = c.getContext('2d');
  if (form === 'site') { stakes(g, 7, 56, 44, 59); logPile(g, 14, 58, Math.min(6, 1 + n)); return c; }
  const p = (n - WORKS.barn.site) / (WORKS.barn.loads - WORKS.barn.site), walls = mk(BNW, BNH), wg = walls.getContext('2d');
  barnWalls(wg);
  wg.clearRect(BARN_DOOR[0] - 1, BARN_DOOR[1] - 1, BARN_DOOR[2] + 2, BARN_DOOR[3] + 1);      // no doors hung yet
  // the frame first: posts, a beam across their heads, then a pair of rafters and the post under the ridge
  const raft = Math.max(0, Math.min(1, (p - 0.22) / 0.2));
  if (raft >= 1) { R(g, 31, B_TOP + 2, 2, 19, W3); R(g, 31, B_TOP + 2, 1, 19, W1); }
  if (p > 0.88) for (let d = 10; d >= 1; d--) for (let j = 0; j < B_ROWS; j++) {            // and last the roof boards, bare until it snows
    const w = Math.round(B_HW * (j + 1) / B_ROWS), y = B_TOP + j - d;
    for (let i = -w; i < w; i++) if (d === 10 || j === B_ROWS - 1 || Math.abs(i) >= w - 3) R(g, 32 + i, y, 1, 1, i < 0 ? ((i + 64) % 4 ? BARE : W3) : (i + 64) % 4 ? W2 : W3);
  }
  for (let j = B_ROWS - 1; j >= B_ROWS * (1 - raft); j--) { const w = Math.round(B_HW * (j + 1) / B_ROWS) - 3; R(g, 32 - w - 2, B_TOP + j, 3, 1, W1); R(g, 32 + w - 1, B_TOP + j, 3, 1, W3); }
  const posts = Math.ceil(Math.min(1, (p + 0.04) / 0.18) * 4);
  [8, 54, 20, 42].slice(0, posts).forEach(x => { R(g, x, 34, 2, 25, W3); R(g, x, 34, 1, 25, W1); });
  if (p > 0.18) { R(g, 8, 33, 48, 2, W4); R(g, 8, 33, 48, 1, W2); }
  const rows = Math.round(Math.max(0, Math.min(1, (p - 0.42) / 0.42)) * 45);
  raise(g, walls, 8, 48, 58, rows);
  if (rows > 2 && rows < 45) for (let x = 8; x < 56; x++) if (hash2(x, rows) < 0.4) g.clearRect(x, 59 - rows, 1, 1);      // the top board is never even
  logPile(g, 1, 60, 3);
  return c;
}

/* ---------- the shops ---------- */
// Four buildings that are nothing like the houses, so that a street of them reads as a street: a plastered bakery
// with a great brick oven chimney, a low stone smithy with its forge open to the weather, a tall false-fronted store
// under a striped awning, and a two-storey inn, stone below and timber and plaster above.
const CREAM = ['#eadfc6', '#d9ccae', '#bfb293'], TRIM_W = '#e9e4da', TRIM_D = '#c4bfb6', IRON = '#2b2f3f', LAMP = '#ffd98a';
const footSnow = (g, x0, x1, y, gap0 = 0, gap1 = -1) => { for (let x = x0; x < x1; x++) { if (x >= gap0 && x <= gap1) continue; const n = Math.sin(x * 0.7) + Math.sin(x * 0.23 + 2); if (n > 0.1) R(g, x, y, 1, 1, SN); if (n > 0.9) R(g, x, y - 1, 1, 1, SN); } };

// The bakery. Its foot is row 50.
const BK_PANES = [[11, 36, 12, 8]], BK_DOOR = [30, 36, 8, 15];
function bakeryWalls(g) {
  R(g, 8, 30, 38, 21, CREAM[0]);
  for (let y = 33; y < 50; y += 4) for (let x = 10 + (y & 4); x < 45; x += 8) R(g, x, y, 2, 1, CREAM[1]);      // the trowel shows in the plaster
  R(g, 36, 30, 10, 21, 'rgba(70,48,30,0.16)');
  R(g, 8, 30, 38, 1, W3); R(g, 8, 49, 38, 2, W4); R(g, 8, 49, 38, 1, W2);
  for (const x of [8, 26, 44]) { R(g, x, 30, 2, 21, W2); R(g, x, 30, 1, 21, W1); }
  windowAt(g, BK_PANES[0], W3, false); panes(g, 0, 0, BK_PANES, false);
  R(g, 9, 46, 16, 1, W1); R(g, 9, 47, 16, 1, W3);                                                              // a shelf under the window, and the morning's loaves on it
  for (let i = 0; i < 4; i++) { R(g, 10 + i * 4, 44, 3, 2, '#d99a48'); R(g, 10 + i * 4, 44, 3, 1, '#f0cf96'); R(g, 12 + i * 4, 45, 1, 1, '#b9762e'); }
  doorAt(g, BK_DOOR, '#4d7a5a', W4, '#3b6047'); R(g, 32, 38, 4, 3, '#394861'); R(g, 32, 38, 2, 1, '#8ea3c4');   // a green door with a pane in it
}
function bakeryDone() {
  const c = mk(54, 54), g = c.getContext('2d');
  bakeryWalls(g);
  R(g, 8, 13, 38, 1, SS); R(g, 6, 14, 42, 2, S3); R(g, 6, 16, 42, 1, '#ffffff');
  slope(g, 6, 17, 42, 11, 6); R(g, 6, 17, 1, 11, S2); R(g, 47, 17, 1, 11, S3);
  eaves(g, 6, 28, 42);
  const chim = chimney(g, 35, 6, 13, true, 9);                                                                  // the oven's chimney: broad, brick, and always going
  R(g, 2, 31, 7, 1, IRON); R(g, 4, 32, 1, 2, IRON);                                                             // a gilt pretzel, out on an iron arm
  R(g, 3, 34, 3, 1, '#d99a48'); R(g, 2, 35, 1, 3, '#d99a48'); R(g, 6, 35, 1, 3, '#b9762e'); R(g, 3, 38, 3, 1, '#b9762e'); R(g, 4, 36, 1, 1, '#f0cf96'); R(g, 3, 35, 1, 1, '#f0cf96');
  R(g, 33, 32, 3, 1, IRON); R(g, 34, 33, 1, 2, LAMP);                                                           // and a lamp over the door
  footSnow(g, 9, 45, 50, 28, 39);
  R(g, 28, 51, 12, 1, '#9a9aa6'); R(g, 28, 52, 12, 1, '#6f6f7a');
  return { img: c, chim };
}

// The smithy. Its foot is row 44. The forge is an open arch: there is no door to hang.
const SM_PANES = [[39, 31, 4, 5]], SM_ARCH = [13, 28, 18, 17];
export const FORGE = [24, 35];                           // where the fire is, on its sheet
function smithyWalls(g, cold) {
  const [x, y, w, h] = SM_ARCH;
  stones(g, 8, 24, 40, 21, 9);
  R(g, 8, 24, 1, 21, '#aaa6a8'); R(g, 38, 24, 10, 21, 'rgba(28,26,44,0.25)');
  R(g, x, y + 2, w, h - 2, '#221a20'); R(g, x + 1, y + 1, w - 2, 1, '#221a20'); R(g, x + 3, y, w - 6, 1, '#221a20');
  R(g, x - 1, y + 2, 1, h - 2, '#aaa6a8'); R(g, x + w, y + 2, 1, h - 2, '#4a4852');
  for (let i = 0; i < w; i += 3) R(g, x + i, y - 1 + (i < 3 || i > w - 4 ? 2 : i < 6 || i > w - 7 ? 1 : 0), 2, 1, '#b3afb2');      // the stones of the arch
  R(g, x + 8, y + 9, 8, 8, '#3d3640'); R(g, x + 8, y + 8, 8, 1, '#5a5460'); if (!cold) { R(g, x + 9, y + 7, 6, 1, '#e2602e'); R(g, x + 10, y + 6, 4, 1, '#f7913c'); R(g, x + 11, y + 7, 2, 1, '#ffd46e'); }      // the hearth, banked
  R(g, x + 2, y + 11, 4, 3, '#6f5340'); R(g, x + 2, y + 11, 4, 1, '#8a6a52'); R(g, x + 6, y + 12, 2, 1, '#3a3640');                                                                             // and the bellows
  windowAt(g, SM_PANES[0], '#4a4852', true); panes(g, 0, 0, SM_PANES, false);
}
function smithyDone() {
  const c = mk(58, 48), g = c.getContext('2d');
  smithyWalls(g);
  R(g, 8, 9, 40, 1, SS); R(g, 6, 10, 44, 2, S3); R(g, 6, 12, 44, 1, '#ffffff');
  slope(g, 6, 13, 44, 9, 8); R(g, 6, 13, 1, 9, S2); R(g, 49, 13, 1, 9, S3);
  eaves(g, 6, 22, 44, '#33313a', '#55525e');
  stones(g, 36, 2, 10, 14, 3); R(g, 44, 2, 2, 14, 'rgba(28,26,44,0.3)'); R(g, 35, 1, 12, 1, '#5f5e68'); R(g, 35, 0, 12, 1, SN); R(g, 35, 16, 12, 1, SS);      // the stack: square, stone, and tall
  R(g, 20, 24, 1, 3, '#d7dae2'); R(g, 24, 24, 1, 3, '#b7bac6'); R(g, 21, 26, 3, 1, '#b7bac6');                                                                   // a horseshoe over the arch, for luck
  R(g, 33, 39, 7, 1, '#3a3640'); R(g, 32, 39, 1, 1, '#5a5866'); R(g, 35, 40, 3, 1, IRON); R(g, 34, 41, 5, 4, '#5a4636'); R(g, 38, 41, 1, 4, '#453833'); R(g, 34, 38, 5, 1, SN);      // the anvil on its block
  R(g, 50, 39, 6, 6, '#8d6743'); R(g, 50, 41, 6, 1, '#4f4f5b'); R(g, 55, 39, 1, 6, '#6a4a30'); R(g, 50, 38, 6, 1, '#bfe0e2');                                                           // and the quenching tub
  footSnow(g, 9, 47, 44, 12, 40);
  return { img: c, chim: [41, -1] };
}

// The store. Its foot is row 60. All front: the roof is somewhere behind the cornice.
const ST_PANES = [[10, 46, 8, 9], [28, 46, 8, 9], [14, 30, 4, 6], [28, 30, 4, 6]], ST_DOOR = [20, 46, 6, 15];
const TEAL = ['#6f9d9a', '#598683', '#446b6a'];
function storeWalls(g) {
  R(g, 8, 16, 30, 45, TEAL[1]);
  for (let y = 16; y < 61; y += 3) { R(g, 8, y, 30, 1, TEAL[0]); R(g, 8, y + 2, 30, 1, TEAL[2]); }
  R(g, 31, 16, 7, 45, 'rgba(20,30,44,0.18)');
  for (const x of [8, 36]) { R(g, x, 16, 2, 45, TRIM_W); R(g, x + 1, 16, 1, 45, TRIM_D); }
  R(g, 11, 20, 24, 7, '#3a4a66'); R(g, 12, 21, 22, 5, '#e5dcc8'); for (const [x, w] of [[14, 3], [18, 2], [21, 4], [26, 2], [29, 3]]) R(g, x, 23, w, 1, '#3a4a66');      // the name, over the door
  for (const p of ST_PANES.slice(2)) windowAt(g, p, TRIM_W, true);
  for (const p of ST_PANES.slice(0, 2)) windowAt(g, p, TRIM_W, false);
  panes(g, 0, 0, ST_PANES, false);
  doorAt(g, ST_DOOR, '#8a4038', TRIM_W, '#6c2f2a'); R(g, 21, 48, 4, 4, '#394861'); R(g, 21, 48, 2, 1, '#8ea3c4');
  for (const [x, col] of [[10, '#c2483c'], [13, '#d4a94e'], [16, '#e5dcc8'], [28, '#4d7a5a'], [31, '#d99a48'], [34, '#c2483c']]) R(g, x, 55, 2, 2, col);      // things on the sills, for sale
  R(g, 9, 57, 10, 1, TRIM_W); R(g, 27, 57, 10, 1, TRIM_D);
}
function storeDone() {
  const c = mk(48, 64), g = c.getContext('2d');
  slope(g, 10, 6, 26, 8, 13); R(g, 10, 5, 26, 1, SS); R(g, 35, 6, 1, 8, S3);                                    // what can be seen of the roof
  R(g, 31, 0, 2, 8, '#3a3a44'); R(g, 31, 0, 1, 8, '#5c5c68'); R(g, 30, 0, 4, 1, SN);                             // and of the stovepipe
  storeWalls(g);
  R(g, 6, 12, 34, 2, SN); R(g, 30, 12, 10, 2, SS); R(g, 6, 11, 30, 1, '#f8fbff'); R(g, 6, 14, 34, 1, TRIM_W); R(g, 7, 15, 32, 1, TRIM_D); R(g, 6, 16, 34, 1, '#35504f');      // the cornice, with snow along it
  R(g, 6, 39, 34, 1, SN);                                                                                       // the awning
  for (let x = 6; x < 40; x++) { const on = ((x - 6) >> 1) & 1; R(g, x, 40, 1, 3, on ? '#e5dcc8' : '#a8443f'); R(g, x, 43, 1, 1, on ? '#bfb49c' : '#86343a'); if (x % 4 === 2) R(g, x, 44, 1, 1, on ? '#bfb49c' : '#86343a'); }
  R(g, 6, 44, 1, 17, TRIM_W); R(g, 39, 44, 1, 17, TRIM_D);
  R(g, 23, 44, 1, 1, IRON); R(g, 23, 45, 1, 1, LAMP);                                                           // a lamp hung under it
  R(g, 4, 61, 38, 1, '#9a7a58'); R(g, 4, 62, 38, 1, '#6f5340');                                                 // the boardwalk
  R(g, 41, 53, 5, 8, '#8d6743'); R(g, 41, 55, 5, 1, '#4f4f5b'); R(g, 41, 59, 5, 1, '#4f4f5b'); R(g, 45, 53, 1, 8, '#6a4a30'); R(g, 41, 52, 5, 1, SN);      // a barrel, and a couple of crates
  R(g, 0, 56, 5, 5, '#b89870'); R(g, 0, 56, 5, 1, '#cfb28a'); R(g, 4, 56, 1, 5, '#8a6a52'); R(g, 1, 52, 4, 4, '#a58a6c'); R(g, 1, 52, 4, 1, SN);
  return { img: c, chim: [32, -2] };
}

// The inn. Its foot is row 62.
const INN_PANES = [[12, 51, 7, 6], [22, 51, 7, 6], [45, 51, 7, 6], [55, 51, 7, 6], [11, 34, 4, 7], [22, 34, 4, 7], [33, 34, 4, 7], [44, 34, 4, 7], [55, 34, 4, 7]], INN_DOOR = [33, 48, 8, 15];
function innWalls(g) {
  stones(g, 8, 46, 56, 17, 12); R(g, 8, 46, 1, 17, '#aaa6a8'); R(g, 52, 46, 12, 17, 'rgba(28,26,44,0.25)');
  R(g, 6, 30, 60, 15, CREAM[0]); R(g, 52, 30, 14, 15, 'rgba(70,48,30,0.16)');
  for (let x = 6; x <= 61; x += 11) { R(g, x, 30, 2, 15, W2); R(g, x, 30, 1, 15, W1); }
  R(g, 64, 30, 2, 15, W3);
  for (let k = 0; k < 5; k++) { R(g, 8 + k, 42 - k * 2, 1, 2, W2); R(g, 63 - k, 42 - k * 2, 1, 2, W3); }        // braces in the end bays
  R(g, 6, 30, 60, 1, W3); R(g, 6, 44, 60, 2, W4); R(g, 6, 44, 60, 1, W2);                                       // the upper floor oversails on a beam
  for (let x = 9; x < 64; x += 5) R(g, x, 46, 2, 1, W4);
  for (const p of INN_PANES.slice(4)) windowAt(g, p, W3, true);
  for (const p of INN_PANES.slice(0, 4)) windowAt(g, p, '#4a4852', true);
  panes(g, 0, 0, INN_PANES, false);
  doorAt(g, INN_DOOR, '#7a4a34', W4, '#5a3424');
}
function innDone() {
  const c = mk(74, 66), g = c.getContext('2d');
  innWalls(g);
  R(g, 6, 9, 60, 1, SS); R(g, 4, 10, 64, 2, S3); R(g, 4, 12, 64, 1, '#ffffff');
  slope(g, 4, 13, 64, 15, 11); R(g, 4, 13, 1, 15, S2); R(g, 67, 13, 1, 15, S3);
  eaves(g, 4, 28, 64);
  chimney(g, 13, 4, 9, false);
  const chim = chimney(g, 51, 3, 10, true);
  R(g, 64, 33, 9, 1, IRON); R(g, 66, 34, 1, 1, IRON); R(g, 71, 34, 1, 1, IRON); R(g, 65, 32, 1, 1, IRON);          // the sign, out on its iron arm
  R(g, 65, 35, 8, 8, '#c9a86a'); R(g, 65, 42, 8, 1, '#8f7a4a'); R(g, 72, 35, 1, 8, '#a88a52');
  R(g, 67, 38, 3, 4, '#7a3a34'); R(g, 70, 39, 1, 2, '#7a3a34'); R(g, 67, 37, 3, 1, '#f4f8fd');                    // a tankard, with a head on it
  for (const x of [30, 43]) { R(g, x, 50, 1, 1, IRON); R(g, x, 51, 1, 2, LAMP); R(g, x, 53, 1, 1, IRON); }        // a lamp either side of the door
  R(g, 44, 59, 11, 1, SN); R(g, 44, 60, 11, 1, '#9a7a58'); R(g, 45, 61, 1, 2, W2); R(g, 53, 61, 1, 2, W2);        // a bench under the windows
  R(g, 66, 55, 5, 8, '#8d6743'); R(g, 66, 57, 5, 1, '#4f4f5b'); R(g, 66, 61, 5, 1, '#4f4f5b'); R(g, 70, 55, 1, 8, '#6a4a30'); R(g, 66, 54, 5, 1, SN);
  footSnow(g, 9, 63, 62, 30, 44);
  R(g, 31, 63, 12, 1, '#9a9aa6'); R(g, 31, 64, 12, 1, '#6f6f7a');
  return { img: c, chim };
}

// What main.js and the builders need to know about each: its sheet, where its wall stands on it ([left, right, top row]),
// the roof (for the boards that go on before the snow does), and the rest as for any building (see workLook).
const SHOP = {
  bakery: { w: 54, h: 54, foot: 50, wall: [8, 45, 30], roof: [6, 15, 42, 14], walls: bakeryWalls, done: bakeryDone, door: BK_DOOR, panes: BK_PANES, ax: 27, block: [19, 8, 5], at: [7, 4],
    box: { dx: -19, dy: -14, w: 38, d: 14, h: 20 }, glow: [[34, 33, '#ffe9a8', 0], [34, 34, LAMP, 0]] },
  smithy: { w: 58, h: 48, foot: 44, wall: [8, 47, 24], roof: [6, 11, 44, 12], walls: smithyWalls, done: smithyDone, door: null, panes: SM_PANES, ax: 28, block: [20, 8, 5], at: [-6, 4], stone: true,
    box: { dx: -20, dy: -14, w: 40, d: 14, h: 20 }, glow: [[FORGE[0] - 1, FORGE[1], '#f7913c', 0, 1], [FORGE[0], FORGE[1] - 1, '#ffd46e', 0, 2], [FORGE[0] + 1, FORGE[1], '#e2602e', 0, 0]] },
  store: { w: 48, h: 64, foot: 60, wall: [8, 37, 16], roof: [8, 12, 30, 4], walls: storeWalls, done: storeDone, door: ST_DOOR, panes: ST_PANES, ax: 23, block: [15, 8, 5], at: [0, 5],
    box: { dx: -15, dy: -14, w: 30, d: 14, h: 44 }, glow: [[23, 45, '#ffe9a8', 0]] },
  inn: { w: 74, h: 66, foot: 62, wall: [6, 65, 30], roof: [4, 11, 64, 18], walls: innWalls, done: innDone, door: INN_DOOR, panes: INN_PANES, ax: 36, block: [29, 9, 6], at: [1, 5],
    box: { dx: -28, dy: -16, w: 56, d: 16, h: 34 }, glow: [[30, 51, '#ffe9a8', 0], [30, 52, LAMP, 0], [43, 51, '#ffe9a8', 0], [43, 52, LAMP, 0]] }
};
function shop(type, form, n) {
  const A = SHOP[type], K = WORKS[type];
  if (form === 'built') return A.done();
  const c = mk(A.w, A.h), g = c.getContext('2d'), [x0, x1, top] = A.wall;
  if (form === 'site') { stakes(g, x0 - 1, x1 + 1, A.foot - 13, A.foot + 1); (A.stone ? stonePile : logPile)(g, x0 + 5, A.foot, Math.min(A.stone ? 6 : 5, 1 + n)); return { img: c }; }
  const p = (n - K.site) / (K.loads - K.site), all = A.foot - top + 1, rows = Math.max(4, Math.round(Math.min(1, p / 0.78) * all)), walls = mk(A.w, A.h);
  A.walls(walls.getContext('2d'), true);               // (no fire in the forge until there is a roof over it)
  scaffold(g, x0 - 3, x1 + 3, A.foot - rows, A.foot + 1);
  if (p > 0.8) { planks(g, ...A.roof); R(g, A.roof[0], A.roof[1] + A.roof[3], A.roof[2], 1, W4); }      // the roof boarded, and bare until it snows
  raise(g, walls, x0, x1 - x0 + 1, A.foot, rows);
  if (rows < all) {
    for (let x = x0; x <= x1; x++) if (hash2(x, rows) < 0.4) g.clearRect(x, A.foot - rows + 1, 1, hash2(x, 7) < 0.4 ? 2 : 1);      // the top course is never even
    if (A.door) g.clearRect(A.door[0] - 1, 0, A.door[2] + 2, A.foot + 1);                                                              // and no door is hung yet
  }
  (A.stone ? stonePile : logPile)(g, A.stone ? x1 - 12 : x1 - 14, A.foot + 2, 3);
  return { img: c };
}

/* ---------- what main.js needs to know about each ---------- */
// wall: the part of the ground it stands on, as [rx, ry, how far above its foot], which nobody can walk through.
/* ---------- the square: cobbles under trodden snow, a fountain with a lamp on it, a bench either side ---------- */
export const SQW = 86, SQH = 40, SEATS = [[-25, 14], [-20, 14], [20, 14], [25, 14]], STALLS = [[-27, -6], [27, -6]], BENCHES = [[-22, 16], [22, 16]];
// How much of the oblong is laid follows the loads: p from 0 to 1, from the middle outward.
function cobbles(p) {
  const c = mk(SQW, SQH), g = c.getContext('2d');
  for (let y = 0; y < SQH; y++) for (let x = 0; x < SQW; x++) {
    const dx = (x - SQW / 2 + 0.5) / (SQW / 2), dy = (y - SQH / 2 + 0.5) / (SQH / 2), d = Math.pow(Math.abs(dx), 2.8) + Math.pow(Math.abs(dy), 2.8);      // a rounded oblong
    if (d > 1 || Math.hypot(dx, dy) > p * 1.5 + hash2(x >> 2, y >> 1) * 0.12) continue;
    const row = y >> 1, joint = (y & 1) === 1 || ((x + (row & 1) * 2) & 3) === 3, n = hash2(x >> 2, row * 7 + (row & 1)), edge = d > 0.8 + hash2(x, y) * 0.25, snow = hash2(x * 3, y * 5) < 0.1;
    R(g, x, y, 1, 1, edge || snow ? '#dfe7f2' : joint ? '#939cb2' : n < 0.3 ? '#a9b2c6' : n < 0.7 ? '#b6bed0' : '#c4cbda');
  }
  return c;
}
function squareMid(form, n) {
  if (form !== 'built') {                                // stakes at the corners and a heap of setts, bigger as the work goes on
    const c = mk(27, 12), g = c.getContext('2d'), k = Math.min(6, 1 + (n >> 1));
    for (const x of [0, 26]) { R(g, x, 6, 1, 6, '#6f5340'); R(g, x, 6, 1, 1, '#a58a6c'); }
    for (let i = 0; i < k; i++) { const x = 9 + (i % 3) * 3 + (i > 2 ? 1 : 0), y = 9 - (i > 2 ? 3 : 0); R(g, x, y, 3, 3, i & 1 ? '#7f7f8a' : '#696974'); R(g, x, y, 3, 1, '#b7bac6'); }
    if (form === 'rising') { R(g, 20, 3, 1, 8, '#8a6a52'); R(g, 19, 10, 3, 2, '#5f5e68'); }      // and a rammer stood in it
    return { img: c, ax: 13, ay: 12, hw: 12 };
  }
  const c = mk(23, 27), g = c.getContext('2d'), S = '#8f8f9a', D = '#5f5f6b', L = '#b7bac6', cx = 11;
  for (let y = -4; y <= 4; y++) { const hw = Math.floor(10.5 * Math.sqrt(1 - y * y / 20.25)); R(g, cx - hw, 22 + y, hw * 2 + 1, 1, y < -2 ? L : y > 1 ? D : S); }      // the basin
  for (let y = -3; y <= 0; y++) { const hw = Math.floor(8.5 * Math.sqrt(1 - y * y / 12.25)); R(g, cx - hw, 21 + y, hw * 2 + 1, 1, y < -1 ? '#e6f1fa' : '#c2d8ea'); }      // frozen over
  R(g, cx - 1, 10, 3, 11, S); R(g, cx + 1, 10, 1, 11, D); R(g, cx - 1, 10, 1, 11, L);                                                                                    // the column
  R(g, cx - 5, 8, 11, 1, '#f4f8fd'); R(g, cx - 5, 9, 11, 1, L); R(g, cx - 4, 10, 9, 1, D); for (const x of [cx - 5, cx - 2, cx + 3, cx + 5]) R(g, x, 10, 1, 2 + (x & 1), '#dcebf7');      // its bowl, snow in it and icicles under it
  R(g, cx, 6, 1, 2, D); R(g, cx - 1, 1, 3, 1, '#2b2f3f'); R(g, cx - 1, 2, 1, 3, '#2b2f3f'); R(g, cx + 1, 2, 1, 3, '#2b2f3f'); R(g, cx, 2, 1, 3, '#aeb9cc'); R(g, cx - 1, 5, 3, 1, '#2b2f3f'); R(g, cx - 1, 0, 3, 1, '#f4f8fd');      // and the lamp on top
  return { img: c, ax: cx, ay: 27, hw: 11, glow: [[cx, 2, '#ffe9a8', 0], [cx, 3, '#ffd98a', 0]] };
}
// A bench at the near edge of the square, seen from behind: whoever sits on it is looking at the fountain.
export const bench = () => {
  if (!kept.has('bench')) kept.set('bench', sprite(['sssssssssssss', 'bbbbbbbbbbbbB', 'p...........P', 'bbbbbbbbbbbbB', 'wwwwwwwwwwwwW', 'p...........P', 'p...........P'], { s: '#f4f8fd', b: '#9a7a58', B: '#6f5340', w: '#8a6a52', W: '#5e4636', p: '#553d2e', P: '#453833' }));
  return kept.get('bench');
};
// A market stall, for the days there is one: an awning in one of two colours, and a board of things to buy.
export const stall = k => {
  const key = 'stall' + k;
  if (!kept.has(key)) {
    const a = k ? ['#3d6f78', '#2f565d'] : ['#a8443f', '#86343a'], c = mk(19, 17), g = c.getContext('2d');
    for (let x = 0; x < 19; x++) { const on = (x >> 1) & 1; R(g, x, 1, 1, 4, on ? '#e5dcc8' : a[0]); R(g, x, 5, 1, 1, on ? '#bfb49c' : a[1]); }
    R(g, 0, 0, 19, 1, '#f4f8fd'); R(g, 1, 6, 1, 11, '#6f5340'); R(g, 17, 6, 1, 11, '#553d2e');
    R(g, 1, 11, 17, 2, '#9a7a58'); R(g, 1, 13, 17, 3, '#6f5340'); R(g, 1, 13, 17, 1, '#553d2e');
    [['#d99a48', 3], ['#c2483c', 6], ['#e5dcc8', 9], ['#4d7a5a', 12], ['#d4a94e', 15]].forEach(([col, x], i) => R(g, x - (k ? 1 : 0), 10 - (i & 1), 2, 1 + (i & 1), col));
    kept.set(key, c);
  }
  return kept.get(key);
};

// at: where to stand to work on it or go in, from its foot. panes: windows that can be lit. chim: where smoke leaves.
// glow: pixels that shine after dark, as [x, y, colour] (with two more numbers, as on the barn's lamp, they have a halo).
// Where a string of lights goes on each, once it is built and somebody hangs one (the Lights tool): under the eaves,
// up the barn's gable, along the store's cornice and its awning.
const STRUNG = {
  belfry: [[4, 23], [9, 23], [14, 23], [19, 23], [23, 23], [4, 13], [9, 13], [14, 13], [19, 13], [23, 13]], hall: line(3, 81, 41), sauna: line(4, 40, 25),
  barn: [2, 5, 8, 11, 14, 17].flatMap(j => { const w = Math.round(B_HW * (j + 1) / B_ROWS); return [[32 - w + 1, B_TOP + j + 1], [32 + w - 2, B_TOP + j + 1]]; }),
  bakery: line(8, 47, 31), smithy: line(6, 50, 25), store: line(6, 40, 17).concat([[7, 45], [12, 45], [17, 45], [29, 45], [34, 45], [39, 45]]), inn: line(4, 68, 31)
};
const kept = new Map();
export function workLook(type, form, n = 0, lights = 0) {
  const K = WORKS[type], mid = (K.site + K.loads) >> 1;      // asked for with no count (the field notes): half way up
  const set = lights && form === 'built' && STRUNG[type] ? (lights - 1) % LIGHT_SETS.length + 1 : 0;
  const k = form === 'built' ? K.loads : form === 'rising' ? (n >= K.site && n < K.loads ? n : mid) : Math.max(0, Math.min(K.site - 1, n)), key = type + form + k + (set ? 'L' + set : '');
  if (kept.has(key)) return kept.get(key);
  if (set) {
    const P = workLook(type, form, n), img = mk(P.img.width, P.img.height), g = img.getContext('2d'), cols = LIGHT_SETS[set - 1], glow = (P.glow || []).slice();
    g.drawImage(P.img, 0, 0);
    STRUNG[type].forEach(([x, y], i) => { R(g, x, y, 1, 1, cols[i % cols.length]); glow.push([x, y, cols[i % cols.length], 0, i]); });
    const lit = { ...P, img, glow, glowN: (P.glow || []).length };      // (glowN: how many of them are its own lamps, which have a halo the bulbs do not)
    kept.set(key, lit);
    return lit;
  }
  let L;
  if (type === 'belfry') {
    L = { img: belfry(form, k), ax: 14, ay: 56, hw: 9, wall: [10, 5, 3], at: [0, 4] };
    if (form === 'built') L.glow = [[9, 16, '#ffd98a'], [9, 17, '#f7b65c'], [18, 16, '#ffd98a'], [18, 17, '#f7b65c'], [13, 32, '#f7b65c'], [14, 33, '#f7b65c']];
  } else if (type === 'hall') {
    L = { img: hall(form, k), ax: 42, ay: 60, hw: 36, wall: [37, 11, 8], at: [0, 5] };
    if (form === 'built') Object.assign(L, { box: { dx: -36, dy: -18, w: 72, d: 18, h: 22 }, panes: HALL_PANES, doorAt: HALL_DOOR, chim: [hallDone().chim[0] - 42, hallDone().chim[1] - 60] });
  } else if (SHOP[type]) {
    const A = SHOP[type], D = shop(type, form, k);
    L = { img: D.img, ax: A.ax, ay: A.foot + 1, hw: A.block[0] - 2, wall: A.block, at: A.at };
    if (form === 'built') Object.assign(L, { box: A.box, panes: A.panes, doorAt: A.door, chim: [D.chim[0] - A.ax, D.chim[1] - A.foot - 1], glow: A.glow });
  } else if (type === 'square') {
    L = { ...squareMid(form, k), wall: null, at: [0, 6], small: true, ground: cobbles(form === 'built' ? 1 : form === 'rising' ? 0.12 + 0.8 * (k - K.site) / (K.loads - K.site) : 0) };
  } else if (type === 'barn') {
    L = { img: barn(form, k), ax: 32, ay: 59, hw: 25, wall: [25, 10, 7], at: [0, 4] };
    if (form === 'built') Object.assign(L, { box: { dx: -24, dy: -16, w: 48, d: 16, h: 30 }, panes: BARN_PANES, doorAt: BARN_DOOR,
      glow: [[BARN_LAMP[0], BARN_LAMP[1] + 1, '#ffd98a', 0, 0], [BARN_LAMP[0] + 1, BARN_LAMP[1] + 1, '#f7b65c', 0, 1]] });
  } else {
    L = { img: sauna(form, k), ax: 23, ay: 39, hw: 16, wall: [17, 7, 5], at: [-10, 4] };
    if (form === 'built') Object.assign(L, { box: { dx: -17, dy: -12, w: 32, d: 12, h: 15 }, panes: SAUNA_PANES, doorAt: SAUNA_DOOR, chim: [31 - 23, 1 - 39] });
  }
  L.h = L.ay;
  if (form === 'site' || type === 'square') { L.small = true; L.wall = null; }
  kept.set(key, L);
  return L;
}
