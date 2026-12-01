// What a village builds for itself once it has grown: a bell tower of stone, a timber hall, a sauna by the water,
// a barn for the animals (which are in src/stock.js).
// Nobody places these. The people who live here pace out a plot, carry what it needs to it a load at a time, and it
// goes up over several days (src/folk.js has the work; this file has what each one needs and what it looks like).
//
// Each has three forms: `site` (pegged out, with what has been carried so far), `rising` and `built`. An item's `uses`
// is how many loads have gone into it, and the picture follows it load by load.
import { mk, R, hash2, sprite } from './util.js';
import { slope, eaves, stones, chimney, gableRoof, gableEdge, windowAt, doorAt, panes } from './cabins.js';

// loads: how many it takes in all. site: how many are carried before anything stands. needs: what a load is.
export const BARN_LAMP = [45, 42];                         // the lamp by the barn doors, on its sheet (main.js lights the snow under it)
export const WORKS = {
  belfry: { loads: 16, site: 4, needs: 'stone' },
  hall: { loads: 22, site: 5, needs: 'log' },
  sauna: { loads: 12, site: 3, needs: 'log' },
  barn: { loads: 18, site: 4, needs: 'log' }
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

/* ---------- what main.js needs to know about each ---------- */
// wall: the part of the ground it stands on, as [rx, ry, how far above its foot], which nobody can walk through.
// at: where to stand to work on it or go in, from its foot. panes: windows that can be lit. chim: where smoke leaves.
// glow: pixels that shine after dark, as [x, y, colour] (with two more numbers, as on the barn's lamp, they have a halo).
const kept = new Map();
export function workLook(type, form, n = 0) {
  const K = WORKS[type], mid = (K.site + K.loads) >> 1;      // asked for with no count (the field notes): half way up
  const k = form === 'built' ? K.loads : form === 'rising' ? (n >= K.site && n < K.loads ? n : mid) : Math.max(0, Math.min(K.site - 1, n)), key = type + form + k;
  if (kept.has(key)) return kept.get(key);
  let L;
  if (type === 'belfry') {
    L = { img: belfry(form, k), ax: 14, ay: 56, hw: 9, wall: [10, 5, 3], at: [0, 4] };
    if (form === 'built') L.glow = [[9, 16, '#ffd98a'], [9, 17, '#f7b65c'], [18, 16, '#ffd98a'], [18, 17, '#f7b65c'], [13, 32, '#f7b65c'], [14, 33, '#f7b65c']];
  } else if (type === 'hall') {
    L = { img: hall(form, k), ax: 42, ay: 60, hw: 36, wall: [37, 11, 8], at: [0, 5] };
    if (form === 'built') Object.assign(L, { box: { dx: -36, dy: -18, w: 72, d: 18, h: 22 }, panes: HALL_PANES, doorAt: HALL_DOOR, chim: [hallDone().chim[0] - 42, hallDone().chim[1] - 60] });
  } else if (type === 'barn') {
    L = { img: barn(form, k), ax: 32, ay: 59, hw: 25, wall: [25, 10, 7], at: [0, 4] };
    if (form === 'built') Object.assign(L, { box: { dx: -24, dy: -16, w: 48, d: 16, h: 30 }, panes: BARN_PANES, doorAt: BARN_DOOR,
      glow: [[BARN_LAMP[0], BARN_LAMP[1] + 1, '#ffd98a', 0, 0], [BARN_LAMP[0] + 1, BARN_LAMP[1] + 1, '#f7b65c', 0, 1]] });
  } else {
    L = { img: sauna(form, k), ax: 23, ay: 39, hw: 16, wall: [17, 7, 5], at: [-10, 4] };
    if (form === 'built') Object.assign(L, { box: { dx: -17, dy: -12, w: 32, d: 12, h: 15 }, panes: SAUNA_PANES, doorAt: SAUNA_DOOR, chim: [31 - 23, 1 - 39] });
  }
  L.h = L.ay;
  if (form === 'site') { L.small = true; L.wall = null; }
  kept.set(key, L);
  return L;
}
