// The houses. Nine designs, each with a few colourways, so no two in a scene need look alike.
// Every one is drawn on the same 64 x 70 sheet: the middle of the front wall is at x 32 and the snow line at y 66.
// house(style, form, seed) returns the sprite plus where its working parts are, in sheet pixels:
//   panes   window glass [x, y, w, h], lit after dark        door   [x, y, w, h]
//   chim    where smoke leaves the chimney                   eave   where a string of lights hangs
//   box     the block its shadow is cast from, relative to the anchor
//   ridge   where a second string goes, when the lights are put up by hand
//   sails   the hub the mill's sails turn about (they are drawn by main.js, a frame at a time: see `sails` below)
//   hang    where a string of lights hung from the house to something else ties on, left and right
import { mk, R, rng, fbm, bayer, hash2 } from './util.js';

export const HW = 64, HH = 70, AX = 32, AY = 66;
export const STYLES = ['log', 'cottage', 'aframe', 'stone', 'chalet', 'porch', 'ginger', 'tall', 'mill'];
export const STYLE_NAMES = ['Log cabin', 'Cottage', 'A-frame', 'Stone house', 'Chalet', 'Porch house', 'Gingerbread house', 'Townhouse', 'Windmill'];
// The colours a string of lights comes in, wherever it is hung: on a tree, along a roof, or from one thing to another.
// Counted from 1 where something remembers which it has (0 is none). A tap with the Lights tool goes on to the next.
export const LIGHT_SETS = [['#ffd98a', '#ffe9b8'], ['#e2574c', '#ffd98a', '#6fb7ff', '#7fd08a'], ['#8fc4ff', '#eef6ff'], ['#e2574c', '#ffd98a'], ['#ffb37a', '#f58fa0', '#ffe9b8'], ['#e2574c', '#7fd08a']];
export const LIGHT_NAMES = ['Warm white', 'Every colour', 'Ice blue', 'Red and gold', 'Pink and peach', 'Red and green'];
const SN = '#eaf1f9', SS = '#c4d4ea', S2 = '#d7e3f2', S3 = '#b4c7e2', SW = '#f6f9fe';

/* ---------- shared parts ---------- */
// (exported because the things a village builds for itself, in works.js, are made of the same parts)
// A slope of roof under snow: bright, with drifts picked out in dither, darker toward the right.
export function slope(g, x, y, w, h, seed, span) {
  R(g, x, y, w, h, SW);
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) snowAt(g, i, j, x, span || w, seed);
}
function snowAt(g, i, j, x, span, seed) {
  const n = fbm(i / 13 + 3 + seed * 7, j / 7 + 5) + ((i - x) / span) * 0.22;
  if (n > 0.72 + bayer(i, j) * 0.1) R(g, i, j, 1, 1, SS);
  else if (n > 0.5 + bayer(i, j) * 0.22) R(g, i, j, 1, 1, S2);
}
export function eaves(g, x, y, w, dark = '#2f221b', mid = '#4e3a2e') {      // the roof's lower edge, with snow hanging over it
  R(g, x, y, w, 2, mid); R(g, x, y + 2, w, 1, dark);
  for (let i = 0; i < w; i++) {
    const d = Math.max(0, Math.min(2, Math.round(1.1 + Math.sin(i * 0.9 + x) * 0.7 + Math.sin(i * 0.37 + 1) * 0.6)));
    if (d > 1) R(g, x + i, y, 1, d - 1, SN);
    R(g, x + i, y - 1 + d, 1, 1, SS);
  }
}
function drift(g, x0, x1, gap0, gap1) {                  // snow blown up against the foot of a wall
  for (let x = x0; x < x1; x++) {
    if (x >= gap0 && x <= gap1) continue;
    const n = Math.sin(x * 0.7) + Math.sin(x * 0.23 + 2);
    if (n > 0.1) R(g, x, 65, 1, 1, SN);
    if (n > 0.9) R(g, x, 64, 1, 1, SN);
    if (n > 1.5) R(g, x, 63, 1, 1, '#f8fbff');
  }
}
function step(g, x, w) { R(g, x, 66, w, 2, '#6f6f7a'); R(g, x, 66, w, 1, '#9a9aa6'); }
export function windowAt(g, p, frame, sill = true) {
  const [x, y, w, h] = p;
  R(g, x - 1, y - 1, w + 2, h + 2, frame);
  if (sill) { R(g, x - 2, y + h + 1, w + 4, 1, SN); R(g, x - 2, y + h + 2, w + 4, 1, SS); }
}
export function doorAt(g, d, c, edge, dark, knob = '#c9a86a') {
  const [x, y, w, h] = d;
  R(g, x - 1, y - 1, w + 2, h + 1, edge);
  R(g, x, y, w, h, c);
  for (let i = 3; i < w; i += 3) R(g, x + i, y + 1, 1, h - 1, dark);
  R(g, x + w - 2, y + (h >> 1) + 1, 1, 2, knob);
}
function wreath(g, cx, y) {
  R(g, cx - 1, y, 3, 1, '#3a6650'); R(g, cx - 2, y + 1, 1, 2, '#3a6650'); R(g, cx + 2, y + 1, 1, 2, '#2a4f42'); R(g, cx - 1, y + 3, 3, 1, '#2a4f42');
  R(g, cx, y + 3, 1, 1, '#a8443f');
}
function boards(g, x, y, w, h, c, gap = 3) {             // clapboard: light lip, dark line
  R(g, x, y, w, h, c[1]);
  for (let j = y; j < y + h; j += gap) { R(g, x, j, w, 1, c[0]); R(g, x, j + gap - 1, w, 1, c[2]); }
}
export function stones(g, x, y, w, h, seed) {
  R(g, x, y, w, h, '#6b6a72');
  for (let j = 0, row = 0; j < h; j += 4, row++) for (let i = (row % 2) * -3; i < w; ) {
    const len = 5 + Math.floor(hash2(i + seed * 31, j + 7) * 4), k = hash2(i + 5, j * 3 + seed);
    const x0 = Math.max(0, i), x1 = Math.min(w, i + len - 1), hh = Math.min(3, h - j);
    if (x1 > x0 && hh > 0) {
      R(g, x + x0, y + j, x1 - x0, hh, k < 0.3 ? '#8c877f' : k < 0.65 ? '#989299' : '#82808a');
      R(g, x + x0, y + j, x1 - x0, 1, k < 0.5 ? '#aaa6a8' : '#a19b92');
    }
    i += len;
  }
}
export function chimney(g, x, y, h, brick, w = 7) {
  const a = brick ? '#9a5a48' : '#85858f', b = brick ? '#7a4438' : '#63636e';
  R(g, x - 1, y + h, w + 2, 1, SS);
  R(g, x, y, w, h, a); R(g, x + w - 2, y, 2, h, b);
  for (let j = 2; j < h; j += brick ? 2 : 4) R(g, x, y + j, w - 2, 1, b);
  if (brick) for (let j = 0; j < h; j += 4) { R(g, x + 1, y + j + 1, 1, 1, '#b27260'); R(g, x + 3, y + j + 3, 1, 1, '#b27260'); }
  else { R(g, x + 2, y + 1, 1, 2, b); R(g, x + 3, y + 4, 1, 2, b); }
  R(g, x + 1, y - 4, w - 2, 1, '#f8fbff'); R(g, x - 1, y - 3, w + 2, 2, SN); R(g, x + w - 1, y - 3, 2, 2, SS); R(g, x - 1, y - 1, w + 2, 1, SS);
  return [x + (w >> 1), y - 5];
}
// A roof whose gable end faces us, running back (up the screen) by `depth`: lit on the left, in shade on the right.
export function gableRoof(g, cx, top, hw, rows, depth, seed) {
  for (let d = depth; d >= 1; d--) for (let j = 0; j < rows; j++) {
    const w = Math.round(hw * (j + 1) / rows), y = top + j - d;
    for (let i = -w; i < w; i++) {
      if (d < depth && j < rows - 1 && Math.abs(i) < w - 3) continue;         // the front will cover it
      const left = i < 0, n = fbm((cx + i) / 9 + seed, y / 7 + 2);
      R(g, cx + i, y, 1, 1, i <= 1 - w ? S3 : left ? (n > 0.56 + bayer(i + 64, y) * 0.2 ? '#d0deef' : '#e4ecf7') : (n > 0.5 + bayer(i + 64, y) * 0.3 ? '#a6bbdb' : S3));
    }
  }
  for (let d = 1; d < depth; d++) R(g, cx - 1, top - d, 1, 1, '#ffffff');
}
export function gableEdge(g, cx, top, hw, rows, wood, woodDark) {      // bargeboards along the front, with the snow's thickness on top
  for (let j = 0; j < rows; j++) {
    const w = Math.round(hw * (j + 1) / rows), y = top + j;
    R(g, cx - w, y - 2, 3, 2, SN); R(g, cx + w - 3, y - 2, 3, 2, SS);
    R(g, cx - w, y, 3, 1, wood); R(g, cx + w - 3, y, 3, 1, woodDark);
  }
  const lw = hw;
  for (const x of [cx - lw, cx + lw - 3]) { R(g, x, top + rows, 3, 1, woodDark); }
}

/* ---------- the six designs ---------- */
const C = {
  red: ['#a5483f', '#8f3a33', '#74302b'], mustard: ['#cda459', '#b98a3e', '#966c2e'], sage: ['#728f76', '#5d7a63', '#48604d'],
  blue: ['#7189a3', '#5c748f', '#475c75'], plum: ['#86687f', '#70536b', '#594056'], teal: ['#5c8a8a', '#487474', '#385c5d']
};
const DRAW = {
  log(g, seed) {
    const rnd = rng(21), W1 = '#8a6a52', W2 = '#6f5340', W3 = '#553d2e', W4 = '#3a2a20';
    R(g, 5, 46, 54, 20, W2); R(g, 5, 48, 54, 2, W4);
    for (let y = 50; y < 65; y += 4) { R(g, 5, y, 54, 1, W1); R(g, 5, y + 3, 54, 1, W3); }
    R(g, 5, 65, 54, 1, W4);
    for (let i = 0; i < 26; i++) {
      const x = 9 + Math.floor(rnd() * 44), y = 51 + Math.floor(rnd() * 13);
      R(g, x, y, 1 + Math.floor(rnd() * 3), 1, rnd() < 0.5 ? W3 : '#7b5d48');
    }
    for (const x of [5, 56]) { R(g, x, 48, 3, 18, W3); for (let y = 50; y < 65; y += 4) R(g, x + 1, y + 1, 1, 2, W1); }
    R(g, 47, 48, 12, 18, 'rgba(30,22,20,0.22)');         // far end of the wall falls away from the light
    const door = [27, 51, 10, 15], panes = [[11, 53, 9, 7], [44, 53, 9, 7]];
    doorAt(g, door, '#5e4a3a', W4, '#4a392d');
    for (const p of panes) windowAt(g, p, '#8f7a60');
    drift(g, 7, 58, 25, 38); step(g, 26, 12);
    R(g, 4, 20, 56, 1, SS); R(g, 3, 21, 58, 1, S3); R(g, 2, 22, 60, 3, S3); R(g, 2, 25, 60, 1, '#ffffff');
    slope(g, 2, 26, 60, 18, seed % 3); R(g, 2, 26, 1, 18, S2); R(g, 60, 26, 2, 18, S3);
    eaves(g, 2, 44, 60);
    return { panes, door, chim: chimney(g, 45, 19, 12, false), eave: line(5, 59, 48), ridge: line(4, 44, 19).concat([[55, 19]]), box: { dx: -27, dy: -18, w: 54, d: 18, h: 20 }, wreath: [32, 53] };
  },
  cottage(g, seed) {
    const c = [C.red, C.mustard, C.sage][seed % 3], T = '#e9e4da', T2 = '#c9c6c2';
    boards(g, 6, 46, 52, 20, c);
    R(g, 46, 46, 12, 20, 'rgba(40,20,30,0.18)');
    for (const x of [6, 56]) { R(g, x, 46, 2, 20, T); R(g, x + 1, 46, 1, 20, T2); }
    R(g, 6, 47, 52, 1, c[2]); R(g, 6, 46, 52, 1, '#4a3030');
    const door = [28, 53, 8, 13], panes = [[12, 52, 8, 8], [44, 52, 8, 8]];
    doorAt(g, door, '#3f6a6c', T, '#335658');
    for (const p of panes) windowAt(g, p, T);
    drift(g, 8, 56, 25, 38); step(g, 27, 10);
    R(g, 5, 18, 54, 1, SS); R(g, 4, 19, 56, 5, S3); R(g, 4, 24, 56, 1, '#ffffff');
    slope(g, 4, 25, 56, 19, seed % 5 + 2); R(g, 4, 25, 1, 19, S2); R(g, 58, 25, 2, 19, S3);
    eaves(g, 4, 44, 56, '#3a2a2c', '#6a4a44');
    // a small gable over the door
    gableRoof(g, 32, 41, 11, 9, 8, seed); for (let j = 0; j < 9; j++) { const w = Math.max(0, Math.round(11 * (j + 1) / 9) - 2); R(g, 32 - w, 41 + j, w * 2, 1, c[j % 3 === 2 ? 2 : 1]); }
    gableEdge(g, 32, 41, 11, 9, T, T2);
    R(g, 31, 45, 2, 2, '#ffe1a0'); R(g, 23, 50, 1, 2, T2); R(g, 40, 50, 1, 2, T2);
    R(g, 24, 51, 2, 15, T); R(g, 38, 51, 2, 15, T2);
    return { panes, door, chim: chimney(g, 14, 17, 13, true), eave: line(6, 22, 48).concat(line(43, 58, 48)), ridge: [[7, 17]].concat(line(22, 58, 17)), box: { dx: -26, dy: -18, w: 52, d: 18, h: 21 }, wreath: [32, 55] };
  },
  aframe(g, seed) {
    const c = [['#a47a52', '#8d6743', '#6d4e33'], ['#8c5a4a', '#75493c', '#59372e'], ['#6f7a6a', '#5c6758', '#465044']][seed % 3];
    const top = 19, rows = 47, hw = 27;
    gableRoof(g, 32, top, hw, rows, 13, seed);
    const chim = chimney(g, 41, 14, 16, false, 5);
    for (let j = 0; j < rows; j++) {
      const w = Math.max(0, Math.round(hw * (j + 1) / rows) - 2);
      for (let i = -w; i < w; i++) R(g, 32 + i, top + j, 1, 1, (i + 64) % 4 === 0 ? c[2] : i > w * 0.45 ? c[1] : (i + 64) % 4 === 1 ? c[0] : c[1]);
    }
    R(g, 14, 49, 36, 1, c[2]); R(g, 14, 48, 36, 1, c[0]);
    gableEdge(g, 32, top, hw, rows, '#5a4234', '#3d2c23');
    const door = [28, 53, 8, 13], panes = [[28, 37, 8, 8], [18, 54, 6, 6], [40, 54, 6, 6]];
    doorAt(g, door, '#a8443f', '#4a3429', '#8d3834');
    for (const p of panes) windowAt(g, p, '#d8c7a8');
    drift(g, 10, 55, 25, 38); step(g, 26, 12);
    const eave = [];
    for (let j = 8; j < rows - 2; j += 5) { const w = Math.round(hw * (j + 1) / rows); eave.push([32 - w + 1, top + j], [32 + w - 2, top + j]); }
    return { panes, door, chim, eave, hang: [[13, 52], [50, 52]], box: { dx: -20, dy: -18, w: 40, d: 18, h: 22 }, wreath: [32, 55] };
  },
  stone(g, seed) {
    const sh = ['#4d7a5a', '#7a4d52', '#4d6a86'][seed % 3], shd = ['#3b6047', '#5f3a3f', '#3b526a'][seed % 3];
    stones(g, 5, 46, 54, 20, seed % 7);
    R(g, 5, 46, 54, 2, '#3b3a44'); R(g, 46, 48, 13, 18, 'rgba(30,30,50,0.2)');
    const door = [28, 52, 8, 14], panes = [[13, 53, 7, 7], [44, 53, 7, 7]];
    R(g, 26, 51, 12, 15, '#55545c'); R(g, 27, 50, 10, 1, '#55545c');
    doorAt(g, door, sh, '#55545c', shd); R(g, 28, 52, 1, 1, '#55545c'); R(g, 35, 52, 1, 1, '#55545c');
    for (const p of panes) {
      windowAt(g, p, '#cfc7b8');
      for (const x of [p[0] - 4, p[0] + p[2] + 1]) { R(g, x, p[1] - 1, 3, p[3] + 2, sh); R(g, x, p[1] + 2, 3, 1, shd); R(g, x + 2, p[1] - 1, 1, p[3] + 2, shd); }
    }
    drift(g, 7, 58, 24, 39); step(g, 26, 12);
    // a hipped roof, heavy with snow, its ends falling away
    for (let j = 0; j < 26; j++) {
      const in0 = Math.round(13 * (1 - j / 25) + 2), y = 19 + j, hip = Math.round(8 * (j / 25)) + in0;
      for (let x = in0; x < 64 - in0; x++) R(g, x, y, 1, 1, x < hip ? '#e6eef8' : x >= 64 - hip ? S3 : SW);
      for (let x = hip; x < 64 - hip; x++) snowAt(g, x, y, 8, 48, seed % 5 + 4);
    }
    R(g, 15, 18, 34, 1, '#ffffff'); R(g, 16, 17, 32, 1, S2);
    eaves(g, 2, 44, 60, '#33313a', '#57515a');
    return { panes, door, chim: chimney(g, 13, 13, 15, false, 9), eave: line(5, 59, 48), ridge: line(22, 50, 16), box: { dx: -27, dy: -18, w: 54, d: 18, h: 18 }, wreath: [32, 54] };
  },
  chalet(g, seed) {
    const c = [['#a5764c', '#8c613d', '#694629'], ['#80604e', '#6b4e3f', '#4f382d'], ['#b08a5c', '#987349', '#725434']][seed % 3];
    const top = 19, rows = 20, hw = 30;
    gableRoof(g, 32, top, hw, rows, 13, seed);
    const chim = chimney(g, 15, 14, 14, false);
    for (let j = 0; j < rows + 13; j++) {
      const w = Math.min(24, Math.max(0, Math.round(hw * (j + 1) / rows) - 3));
      for (let i = -w; i < w; i++) R(g, 32 + i, top + j, 1, 1, j % 4 === 3 ? c[2] : j % 4 === 0 ? c[0] : c[1]);
    }
    R(g, 46, 36, 10, 16, 'rgba(30,16,20,0.18)');
    stones(g, 8, 53, 48, 13, seed % 5 + 2); R(g, 46, 53, 10, 13, 'rgba(30,30,50,0.2)');
    const door = [28, 54, 8, 12], panes = [[14, 56, 7, 6], [43, 56, 7, 6], [17, 38, 6, 7], [29, 38, 6, 7], [41, 38, 6, 7], [30, 28, 4, 4]];
    doorAt(g, door, '#6b4a34', '#3f2d23', '#543828');
    for (const p of panes) windowAt(g, p, '#dcc9a6', p[1] > 50);
    // the balcony
    R(g, 6, 46, 52, 1, SN); R(g, 6, 47, 52, 1, c[0]);
    for (let x = 6; x < 58; x += 3) { R(g, x, 48, 2, 4, c[1]); R(g, x + 2, 48, 1, 4, 'rgba(40,26,22,0.75)'); }
    R(g, 6, 52, 52, 1, c[2]); R(g, 6, 53, 52, 1, 'rgba(30,20,20,0.5)');
    gableEdge(g, 32, top, hw, rows, c[2], '#3f2c20');
    drift(g, 10, 55, 25, 38); step(g, 26, 12);
    const eave = [];
    for (let j = 1; j < rows; j += 3) { const w = Math.round(hw * (j + 1) / rows); eave.push([32 - w + 1, top + j + 1], [32 + w - 2, top + j + 1]); }
    return { panes, door, chim, eave, box: { dx: -24, dy: -18, w: 48, d: 18, h: 24 }, wreath: [32, 56] };
  },
  porch(g, seed) {
    const c = [C.blue, C.plum, C.teal][seed % 3], T = '#e4e2dc', T2 = '#bfbfc2';
    boards(g, 6, 46, 52, 18, c);
    R(g, 6, 46, 52, 18, 'rgba(22,24,44,0.28)');          // the wall stands back, in the porch's shade
    const door = [16, 50, 8, 13], panes = [[31, 51, 8, 8], [45, 51, 8, 8], [39, 31, 6, 6]];
    doorAt(g, door, '#c9a045', T2, '#a98436', '#4a392d');
    for (const p of panes.slice(0, 2)) windowAt(g, p, T, false);
    R(g, 4, 63, 56, 1, '#a08a70'); R(g, 4, 64, 56, 2, '#75614d');
    R(g, 4, 18, 56, 1, SS); R(g, 3, 19, 58, 5, S3); R(g, 3, 24, 58, 1, '#ffffff');
    slope(g, 3, 25, 58, 21, seed % 5 + 8); R(g, 3, 25, 1, 21, S2); R(g, 59, 25, 2, 21, S3);
    R(g, 3, 38, 58, 1, S2);
    eaves(g, 3, 46, 58, '#33313a', T2);
    for (const x of [5, 26, 41, 57]) { R(g, x, 49, 2, 15, T); R(g, x + 1, 49, 1, 15, T2); }
    for (const [x0, x1] of [[28, 41], [43, 57]]) { R(g, x0, 58, x1 - x0, 1, T); for (let x = x0 + 1; x < x1; x += 3) R(g, x, 59, 1, 4, T2); }
    // a dormer
    gableRoof(g, 42, 24, 7, 6, 4, seed); R(g, 37, 29, 10, 10, c[1]); R(g, 45, 29, 2, 10, c[2]);
    for (let j = 0; j < 6; j++) { const w = Math.max(0, Math.round(7 * (j + 1) / 6) - 2); R(g, 42 - w, 24 + j, w * 2, 1, c[1]); }
    gableEdge(g, 42, 24, 7, 6, T, T2);
    windowAt(g, panes[2], T, false); R(g, 37, 38, 10, 2, SN);
    R(g, 14, 66, 12, 2, '#75614d'); R(g, 14, 66, 12, 1, '#a08a70');
    drift(g, 4, 60, 12, 27);
    return { panes, door, chim: chimney(g, 48, 15, 12, true, 6), eave: line(5, 59, 50), ridge: line(4, 47, 17).concat([[56, 17]]), box: { dx: -27, dy: -18, w: 54, d: 18, h: 21 }, wreath: [20, 52] };
  },
  // Gingerbread: brown as a biscuit, with everything picked out in white, and sweets along the front.
  ginger(g, seed) {
    const c = [['#b98652', '#9e6e40', '#7a522e'], ['#a9703f', '#8f5a32', '#6b4124'], ['#c2925c', '#a87a48', '#825a34']][seed % 3], I = '#fbf6ee', I2 = '#d6cfc6';
    const top = 17, rows = 27, hw = 29;
    gableRoof(g, 32, top, hw, rows, 12, seed);
    const chim = chimney(g, 44, 12, 16, true, 6);
    for (let j = 0; j < 49; j++) {
      const w = Math.min(23, Math.max(0, Math.round(hw * (j + 1) / rows) - 3));
      for (let i = -w; i < w; i++) R(g, 32 + i, top + j, 1, 1, hash2(i + 40, j * 3 + seed) < 0.07 ? c[0] : c[1]);
    }
    R(g, 45, 40, 10, 26, 'rgba(50,24,12,0.2)'); R(g, 9, 65, 46, 1, c[2]);
    for (let x = 9; x < 55; x++) R(g, x, 46 + (((x - 9) >> 1) & 1), 1, 1, x > 44 ? I2 : I);      // icing, piped in scallops where the gable meets the wall
    const door = [28, 52, 8, 14], panes = [[14, 53, 7, 7], [43, 53, 7, 7], [29, 31, 6, 6]];
    doorAt(g, door, '#b8403a', I, '#93302c', '#ffd98a');
    R(g, 29, 50, 6, 1, I); R(g, 30, 49, 4, 1, I);
    for (const p of panes) windowAt(g, p, I, p[1] > 50);
    [['#d2483e', 12], ['#4d9a6a', 17], ['#e0b85a', 22], ['#d2483e', 40], ['#4d9a6a', 45], ['#e0b85a', 50]].forEach(([col, x]) => R(g, x, 49, 2, 2, col));      // gumdrops
    for (const x of [25, 38]) for (let y = 51; y < 66; y++) R(g, x, y, 1, 1, ((y - 51) >> 1) & 1 ? '#d2483e' : I);                                                // and a striped post either side of the door
    gableEdge(g, 32, top, hw, rows, I, I2);
    for (let j = 2; j < rows - 1; j += 3) { const w = Math.round(hw * (j + 1) / rows); R(g, 32 - w + 3, top + j + 1, 1, 1, I); R(g, 32 + w - 4, top + j + 1, 1, 1, I2); }      // it drips from the bargeboards
    drift(g, 10, 55, 24, 39); step(g, 26, 12);
    const eave = [];
    for (let j = 5; j < rows - 1; j += 4) { const w = Math.round(hw * (j + 1) / rows); eave.push([32 - w + 1, top + j + 1], [32 + w - 2, top + j + 1]); }
    return { panes, door, chim, eave, kit: 57, box: { dx: -23, dy: -18, w: 46, d: 18, h: 22 }, wreath: [32, 55] };
  },
  // A town house: narrow, three floors and an attic, plastered in one strong colour with white at the corners.
  tall(g, seed) {
    const c = [['#dcb86c', '#c99e4e', '#a47c38'], ['#b85a4c', '#9e463b', '#7c342e'], ['#83a0b6', '#6c88a0', '#536c82']][seed % 3], T = '#e9e4da', T2 = '#c4bfb6';
    const top = 11, rows = 18, hw = 19;
    gableRoof(g, 32, top, hw, rows, 10, seed);
    const chim = chimney(g, 39, 5, 14, true, 5);
    for (let j = 0; j < 55; j++) {
      const w = Math.min(16, Math.max(0, Math.round(hw * (j + 1) / rows) - 2));
      for (let i = -w; i < w; i++) R(g, 32 + i, top + j, 1, 1, hash2(i + 40, (j >> 1) + seed * 5) < 0.06 ? c[0] : c[1]);
    }
    R(g, 41, 24, 7, 42, 'rgba(30,20,40,0.2)');
    for (const y of [40, 52]) { R(g, 16, y, 32, 1, T); R(g, 16, y + 1, 32, 1, c[2]); R(g, 41, y, 7, 1, T2); }      // a band at each floor
    for (const x of [16, 46]) { R(g, x, 29, 2, 37, T); R(g, x + 1, 29, 1, 37, T2); }
    R(g, 16, 65, 32, 1, c[2]);
    const door = [28, 54, 8, 12], panes = [[19, 56, 5, 6], [40, 56, 5, 6], [19, 43, 5, 7], [30, 43, 5, 7], [40, 43, 5, 7], [19, 31, 5, 7], [30, 31, 5, 7], [40, 31, 5, 7], [30, 20, 4, 5]];
    doorAt(g, door, '#3f6a6c', T, '#335658');
    for (const p of panes) windowAt(g, p, T, p[1] > 50);
    gableEdge(g, 32, top, hw, rows, T, T2);
    drift(g, 17, 47, 25, 38); step(g, 26, 12);
    const eave = [];
    for (let j = 3; j < rows; j += 3) { const w = Math.round(hw * (j + 1) / rows); eave.push([32 - w + 1, top + j + 1], [32 + w - 2, top + j + 1]); }
    // (the block its shadow is cast from is kept inside the outline of the house, here and on the mill: at midday the
    // shadow lies straight up the picture, and a block as tall and wide as the walls would show round the roof)
    return { panes, door, chim, eave, kit: 50, hang: [[15, 30], [48, 30]], box: { dx: -13, dy: -18, w: 26, d: 18, h: 26 }, wreath: [32, 56] };
  },
  // A windmill somebody lives in: an eight-sided tower with a gallery round it, a cap under snow, and four sails.
  mill(g, seed) {
    const white = seed % 3 === 0, c = [['#ece6d8', '#d8cfbc', '#b5ab93'], ['#94735a', '#775a45', '#5a4132'], ['#ab4f45', '#923f37', '#74302b']][seed % 3];
    for (let y = 21; y < 66; y++) {
      const w = Math.round(9 + 6 * (y - 21) / 44);
      for (let i = -w; i < w; i++) { const f = i < -w * 0.42 ? 0 : i < w * 0.4 ? 1 : 2; R(g, 32 + i, y, 1, 1, !white && y % 4 === 1 ? c[Math.min(2, f + 1)] : c[f]); }      // three of its faces show
    }
    R(g, 17, 65, 30, 1, c[2]);
    const door = [28, 53, 8, 13], panes = [[21, 55, 4, 6], [39, 55, 4, 6], [30, 28, 4, 6]];
    doorAt(g, door, white ? '#44629c' : '#4d7a5a', '#e9e4da', white ? '#34497a' : '#3b6047');
    for (const p of panes) windowAt(g, p, '#e9e4da', p[1] > 50);
    // the gallery: a walk of planks right round, on struts, with a rail
    for (const [x, d] of [[17, 1], [46, -1]]) for (let k = 0; k < 4; k++) R(g, x + d * k, 49 - k, 1, 1, '#553d2e');
    R(g, 13, 43, 38, 1, SN); R(g, 13, 44, 38, 1, '#9a7a58'); R(g, 13, 45, 38, 1, '#553d2e'); R(g, 43, 44, 8, 1, '#7d6248');
    for (let x = 13; x <= 50; x += 4) R(g, x + (x > 30 ? 1 : 0), 39, 1, 4, x > 30 ? '#6f5340' : '#8a6a52');
    R(g, 13, 38, 38, 1, SN); R(g, 13, 39, 38, 1, '#8a6a52'); R(g, 40, 38, 11, 1, SS);
    // the cap, round as an upturned boat, and the stovepipe out of the back of it
    R(g, 38, 8, 2, 6, '#3a3a44'); R(g, 38, 8, 1, 6, '#5c5c68'); R(g, 37, 7, 4, 1, SN);
    for (let j = 0; j < 9; j++) {
      const w = Math.round(11 * Math.sqrt(1 - ((8 - j) / 9.3) ** 2));
      R(g, 32 - w, 12 + j, w, 1, j < 4 ? SW : '#e4ecf7'); R(g, 32, 12 + j, w, 1, j < 2 ? S2 : S3); R(g, 32 - w, 12 + j, 1, 1, S2);
    }
    R(g, 21, 21, 22, 1, '#3d2c23'); R(g, 21, 20, 22, 1, '#6f5340'); R(g, 32, 20, 11, 1, '#553d2e');
    R(g, 30, 16, 4, 4, '#3a2a20'); R(g, 31, 17, 2, 2, '#8a6a52');                      // the boss the sails are hung on
    drift(g, 18, 46, 25, 38); step(g, 26, 12);
    return { panes, door, chim: [39, 6], eave: line(12, 51, 46), kit: 49, sails: [32, 18], hang: [[13, 38], [50, 38]], box: { dx: -9, dy: -12, w: 18, d: 12, h: 36 }, wreath: [32, 55] };
  }
};
export function line(x0, x1, y) { const out = []; for (let x = x0 + 1; x < x1; x += 5) out.push([x, y]); return out; }

// The mill's sails, a frame at a time: four lattice arms on a stock, turned through a quarter of a circle in SAIL_N steps
// (after which they look as they did at the start). The middle of each picture goes on the hub.
export const SAIL_N = 16, SAIL_R = 22;
const sailPics = [];
export function sails(k) {
  k = ((k % SAIL_N) + SAIL_N) % SAIL_N;
  if (!sailPics[k]) {
    const c = mk(SAIL_R * 2 + 1, SAIL_R * 2 + 1), g = c.getContext('2d');
    for (let arm = 0; arm < 4; arm++) {
      const a = 0.5 + k / SAIL_N * Math.PI / 2 + arm * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
      for (let r = 6; r <= 21; r += 0.5) for (let q = 0.5; q <= 4.5; q += 0.5) {          // the lattice, on the trailing side of the stock
        const rung = Math.abs(r % 3) < 0.5, edge = q >= 4, x = Math.round(SAIL_R + r * ca + q * sa), y = Math.round(SAIL_R - r * sa + q * ca);
        if (rung || edge || r >= 20.5) R(g, x, y, 1, 1, sa > 0.3 ? '#e4dccb' : sa < -0.3 ? '#a8997f' : '#c9bda4');
      }
      for (let r = 1; r <= 21; r += 0.5) R(g, Math.round(SAIL_R + r * ca), Math.round(SAIL_R - r * sa), 1, 1, '#3a2a20');
    }
    sailPics[k] = c;
  }
  return sailPics[k];
}

const BULBS = [['#ffd98a', '#e2574c', '#ffd98a', '#6fb7ff'], ['#ffe6b0', '#ffd98a'], ['#e2574c', '#7fd08a', '#ffd98a'], ['#9fd0ff', '#eef6ff']];
export const bulbs = seed => BULBS[Math.floor(hash2(seed, 61) * BULBS.length)];

const cache = new Map();
// lights: which colours of bulb have been put up by hand (one of LIGHT_SETS, counted from 1; 0 for none).
export function house(style, form, seed, lights) {
  const name = STYLES[style] || 'log', tint = Math.floor(hash2(seed, 17) * 3), kit = Math.floor(hash2(seed, 23) * 4), set = lights ? (lights - 1) % LIGHT_SETS.length + 1 : 0;
  const key = name + form + tint + kit + (set ? 'L' + set : form === 'homestead' ? bulbs(seed)[0] + bulbs(seed).length : '');
  if (cache.has(key)) return cache.get(key);
  const img = mk(HW + 14, HH), g = img.getContext('2d'), glow = [], h = DRAW[name](g, tint + 3);
  const dx = h.door[0] + (h.door[2] >> 1);
  panes(g, 0, 0, h.panes, false);
  if (form !== 'new') {                                  // lived in: a wreath, and things left leaning by the wall
    wreath(g, h.wreath[0], h.wreath[1]);
    const x = h.kit || (name === 'aframe' || name === 'chalet' ? 53 : 60);
    const shovel = X => { R(g, X + 1, 56, 1, 8, '#8a6a52'); R(g, X, 63, 3, 3, '#aeb9cc'); };
    if (kit === 0) { const c = ['#b8483f', '#3d6f78', '#c99a45'][tint]; R(g, x, 54, 1, 12, c); R(g, x + 2, 53, 1, 13, c); R(g, x, 53, 1, 1, '#efe6da'); R(g, x + 2, 52, 1, 1, '#efe6da'); shovel(x + 4); }      // skis
    if (kit === 1) { R(g, x, 58, 5, 8, '#8d6743'); R(g, x, 59, 5, 1, '#4f4f5b'); R(g, x, 64, 5, 1, '#4f4f5b'); R(g, x + 4, 58, 1, 8, '#6a4a30'); R(g, x, 57, 5, 1, '#f4f8fd'); shovel(x + 6); }                 // a barrel
    if (kit === 2) { R(g, x, 63, 10, 1, '#a8443f'); R(g, x + 1, 64, 1, 1, '#6f5340'); R(g, x + 7, 64, 1, 1, '#6f5340'); R(g, x, 65, 11, 1, '#4f4f5b'); R(g, x + 10, 64, 1, 1, '#4f4f5b'); R(g, x + 1, 62, 8, 1, '#f4f8fd'); }      // a sled
    if (kit === 3) { R(g, x, 61, 11, 1, '#9a7a58'); R(g, x, 60, 11, 1, '#f4f8fd'); R(g, x + 1, 62, 1, 4, '#6f5340'); R(g, x + 9, 62, 1, 4, '#6f5340'); R(g, x, 63, 11, 1, '#7d6248'); }                                       // a bench
  }
  if (form === 'homestead' || set) {                      // a family strings the eaves themselves; lights put up by hand go along the ridge as well
    const cols = set ? LIGHT_SETS[set - 1] : bulbs(seed);
    (set && h.ridge ? h.eave.concat(h.ridge) : h.eave).forEach(([x, y], k) => { R(g, x, y, 1, 1, cols[k % cols.length]); glow.push([x, y, cols[k % cols.length], 0, k]); });
  }
  if (form === 'lodge') {                                // antlers over the door
    const y = h.door[1] - 3;
    R(g, dx - 1, y + 1, 3, 1, '#d9ccb0'); R(g, dx - 3, y - 1, 1, 2, '#d9ccb0'); R(g, dx - 2, y + 1, 1, 1, '#d9ccb0'); R(g, dx + 3, y - 1, 1, 2, '#d9ccb0'); R(g, dx + 2, y + 1, 1, 1, '#d9ccb0');
    R(g, dx - 4, y - 2, 1, 1, '#d9ccb0'); R(g, dx + 4, y - 2, 1, 1, '#d9ccb0');
  }
  const out = { img, ax: AX, ay: AY, h: AY, box: h.box, glow, panes: h.panes, doorAt: h.door, dx: dx - AX, chim: [h.chim[0] - AX, h.chim[1] - AY], sails: h.sails || null,
    hang: (h.hang || [[AX + h.box.dx, AY - h.box.h - 1], [AX + h.box.dx + h.box.w - 1, AY - h.box.h - 1]]).map(([x, y]) => [x - AX, y - AY]) };      // where a string of lights ties on, left and right
  cache.set(key, out);
  return out;
}

// Window glass, for a house whose sheet's top-left is at (ox, oy): dark by day, glowing when lit.
export function panes(g, ox, oy, list, lit) {
  for (const [x, y, w, h] of list) {
    const X = ox + x, Y = oy + y, m = Math.ceil(h * 0.55);
    R(g, X, Y, w, h, lit ? '#ffdf8e' : '#394861');
    R(g, X, Y + m, w, h - m, lit ? '#f7b65c' : '#2e3b52');
    if (lit) R(g, X, Y, 2, 1, '#fff4cf');
    else { R(g, X + 1, Y + 1, 2, 1, '#8ea3c4'); if (w > 5) R(g, X + w - 3, Y + h - 2, 2, 1, '#52648a'); }
    if (w > 4) { R(g, X + (w >> 1), Y, 1, h, '#8f7a60'); R(g, X, Y + (h >> 1) - 1, w, 1, '#8f7a60'); }
  }
}
const doors = new Map();
export function openDoor(w, h) {
  const k = w + 'x' + h;
  if (!doors.has(k)) {
    const c = mk(w, h), g = c.getContext('2d');
    R(g, 0, 0, w, h, '#9a6a3c'); R(g, 0, 0, w, 5, '#5e3f28'); R(g, 0, 0, 3, h, '#4a392d'); R(g, 2, 0, 1, h, '#2f221b');
    doors.set(k, c);
  }
  return doors.get(k);
}
