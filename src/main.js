// The game: a staked-out patch of snow you fill in and slowly grow.
// Things you place bring the scene to life (a cabin brings a villager, pines bring birds, enough trees bring a fox),
// that life earns snowflakes, and snowflakes buy new kinds of things and more land.
import { mk, R, disc, hash2, fbm, bayer, css, mix, clamp, tag, text, textW, blurOf } from './util.js';
import { FOXI, BIRD, TIT, hillD, onHill, hillAt, hillTorch, HILL_TORCH, pondR, springD, SRX, SRY, ICONS, FLAKE_URL, SIGN, SIGN_ON, FIND_PIC, TREE_KINDS, TRADES, NAMES, look, person, dog, deer, cat, hare, bear, squirrel, sled, yuleLoad, horse, flames, stock as stockPic } from './sprites.js';
import { STYLES, STYLE_NAMES, LIGHT_SETS, LIGHT_NAMES, SAIL_N, SAIL_R, sails, panes, openDoor } from './cabins.js';
import { WORKS, workForm, BELL, BARN_LAMP, STALLS, BENCHES, FORGE, stall, bench } from './works.js';
import { makeFolk, FIRE_LOAD } from './folk.js';
import { wildlife } from './wildlife.js';
import { iceLights, wax } from './ice-lights.js';
import { friendships, readRibbon } from './neighbours.js';
import { LIFE, MOMENTS, FINDS, FORM_COUNT, SHOPS } from './life.js';
import { Snd } from './audio.js';
import { makeMemory } from './memory.js';
import { pleasures, favourite, grazing } from './habits.js';
import { findRoute } from './route.js';
import { makeSky, WEATHERS } from './sky.js';
import { makeWonders } from './wonders.js';
import { makeSleigh } from './sleigh.js';
import { makeStock } from './stock.js';
import { makeKiosk } from './kiosk.js';
import { Worlds, makeWorldPanels } from './worlds.js';
import { makeCard } from './card.js';
import { makeIce, BRUSH, BITE, POND_CELLS } from './ice.js';
import { makeLand, SHAPE } from './land.js';
import { PLAN } from './plan.js';

const $ = id => document.getElementById(id);
const stage = $('stage'), cv = $('scene'), ctx = cv.getContext('2d');
const btnPlay = $('btn-play'), btnMusic = $('btn-music'), btnSfx = $('btn-sfx'), btnNotes = $('btn-notes');
const notesEl = $('notes'), notesBody = $('notes-body'), notesCount = $('notes-count');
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
// [how many the starting plots hold, further plots for each one more]. Cabins can grow to fill the whole map.
const LAND = { cabin: [2, 3], pond: [1, 6] };
const landRoom = (t, plots) => LAND[t][0] + Math.floor(Math.max(0, plots - START.length) / LAND[t][1]);
// rx, ry: footprint half-size on the ground; cy: footprint centre relative to the anchor; max: how many fit
const SPEC = {
  pine:    { rx: 6,  ry: 3,  cy: -1, max: 480, drag: true },
  oak:     { rx: 5,  ry: 3,  cy: -1, max: 160, drag: true },
  rock:    { rx: 6,  ry: 3,  cy: -1, max: 120, drag: true },
  cabin:   { rx: 33, ry: 11, cy: -8, max: landRoom('cabin', claimed.length) },
  lantern: { rx: 3,  ry: 2,  cy: -1, max: 16 },
  snowman: { rx: 5,  ry: 3,  cy: -1, max: 16 },
  pond:    { rx: 42, ry: 21, cy: 0,  max: 6 },
  hill:    { rx: 38, ry: 27, cy: -7, max: 3 },
  well:    { rx: 9,  ry: 4,  cy: -2, max: 3 },
  feeder:  { rx: 4,  ry: 2,  cy: -1, max: 8 },
  // made by the people who live here, never placed by you
  woodpile: { rx: 11, ry: 3, cy: -2, max: 12 },
  fire:     { rx: 18, ry: 10, cy: -1, max: 12 },
  fort:     { rx: 14, ry: 5, cy: -2, max: 2 },
  gifts:    { rx: 5,  ry: 2, cy: -1, max: 12 },
  board:    { rx: 7,  ry: 3, cy: -1, max: 1 },                // the notice board
  yule:     { rx: 7,  ry: 3, cy: -1, max: 1 },                // the midwinter tree
  spring:   { rx: 26, ry: 14, cy: 0, max: 1 },
  // built by the village as a whole (src/works.js); the footprint leaves room to work round it
  belfry:   { rx: 16, ry: 8,  cy: -3, max: 1 },
  hall:     { rx: 42, ry: 14, cy: -8, max: 1 },
  sauna:    { rx: 24, ry: 10, cy: -5, max: 1 },
  barn:     { rx: 34, ry: 16, cy: 0,  max: 1 },               // and, in front of the doors, the start of a yard
  bakery:   { rx: 25, ry: 10, cy: -5, max: 1 },               // the shops: each stands beside a path, with its door to it
  smithy:   { rx: 26, ry: 10, cy: -5, max: 1 },
  store:    { rx: 21, ry: 10, cy: -5, max: 1 },
  inn:      { rx: 35, ry: 12, cy: -6, max: 1 },
  square:   { rx: 45, ry: 21, cy: 0,  max: 1 }                // cobbles, with a fountain in the middle: open ground, and nothing else goes on it
};
// What each kind costs to unlock, in snowflakes. Placing is free once it is unlocked.
// (Lights is a tool like the path: it puts nothing down of its own, but strings what is there.)
const COST = { pine: 0, oak: 8, rock: 12, snowman: 20, cabin: 30, path: 35, lantern: 40, lights: 42, feeder: 45, well: 50, pond: 60, hill: 70 };
const NAME = { pine: 'Pine', oak: 'Oak', rock: 'Rock', snowman: 'Snowman', cabin: 'Cabin', path: 'Path', lantern: 'Lantern', lights: 'Lights', feeder: 'Bird table', well: 'Well', pond: 'Pond', hill: 'Hill', move: 'Move', shovel: 'Shovel' };
// Some tools come in kinds, chosen from a row above the tray: which tree, which house, which colour of lights.
// -1 is no choice made: a tree is then whatever its seed makes it and a house a design the village has not got yet.
const KINDS = { pine: TREE_KINDS.pine, oak: TREE_KINDS.oak, cabin: STYLE_NAMES, lights: LIGHT_NAMES };
const kindOf = { pine: -1, oak: -1, cabin: -1, lights: 0 };
const chosen = t => kindOf[t] >= 0 ? kindOf[t] : undefined;
// With no kind chosen, a tree planted now is one of the rarer kinds once in a while (a larch or a Scots pine among the
// pines; a willow or a holly among the rest). Otherwise it has no kind at all and goes by its seed, as every tree did
// before there were kinds: which is why this is settled at planting and kept, and not worked out from the seed.
const wild = (t, seed) => { const r = hash2(seed, 97); return t === 'pine' ? (r < 0.07 ? 4 : r < 0.13 ? 5 : undefined) : t === 'oak' ? (r < 0.09 ? 3 : r < 0.17 ? 4 : undefined) : undefined; };
const landCost = () => 15 + 5 * (nClaimed - START.length);
const cap = t => LAND[t] ? Math.min(SPEC[t].max, landRoom(t, nClaimed)) : SPEC[t].max;
// Ice is not counted but measured, since a pond may be painted any size (src/ice.js): the starting plots hold about one
// and a half of the old round ponds, and every plot after them a quarter of one more. (`cap('pond')` is still how many
// whole round ponds may be put down by whoever does not paint: Watch, and the scripts in tools/.)
const ICE_ROOM = 850, ICE_MORE = 142, ICE_FULL = 'This much land holds no more ice. More land, more room.';
const iceCap = () => ICE_ROOM + ICE_MORE * Math.max(0, nClaimed - START.length);
const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const SHADE = '#bfcfe6', GOLD = '#ffd98a';

// Give an item the sprite and stance of its current form.
function applyLook(it) {
  sceneStamp++;
  const L = look(it.type, it.form, it.seed, it.uses, it.style, it.lights);
  it.img = L.img; it.imgF = L.imgF || null;
  it.ax = L.ax ?? (L.img.width >> 1); it.ay = L.ay ?? L.img.height;
  it.h = L.h ?? L.img.height; it.hw = L.hw ?? 4;
  it.small = !!L.small; it.box = L.box || null; it.flat = !!L.flat;
  it.glow = L.glow && L.glow.length ? L.glow : null; it.glowN = L.glowN; it.lamps = L.lamps || null; it.roost = L.roost || null;
  if (L.ph) it.ph = L.ph;
  if (it.type === 'pond') ice.touch(it);                   // (its picture is the ice itself, which is drawn again when its form changes)
  if (it.type === 'cabin') { it.panes = L.panes; it.doorAt = L.doorAt; it.dx = L.dx; it.chim = L.chim; it.win = null; it.sails = L.sails; it.hang = L.hang; }
  else if (WORKS[it.type]) { it.wall = L.wall || null; it.stand = L.at; it.panes = L.panes || null; it.doorAt = L.doorAt || null; it.chim = L.chim || null; it.ground = L.ground || null; }
}

/* ---------- state ---------- */
let LW = 480, LH = 320, PX = 2.5;                       // viewport in art pixels, CSS px per art pixel
const cam = { x: 0, y: 0 };                             // top-left of the view, in world art pixels
let camX = 0, camY = 0, camSet = false;
const items = [];
let works = [], trees = [], conifers = [], cabins = [], ponds = [], springs = [], cats = [], lanterns = [], snowmen = [], feeders = [], hills = [], LIGHTS = [], birdRoom = 0;
let strings = [];                                        // lights hung from one thing to another (see "lights" below)
const friends = friendships();
let bareSpans = [];                                     // remember where the player took a string down
const unstrung = (a, b) => bareSpans.some(([l,r]) => (l === a && r === b) || (l === b && r === a));
const counts = {};
let seedN = 1, tool = 'pine', ghost = null, housed = 0, stumps = 0;
let clock = 0, time = 9.5, playing = true;
let watching = false;                                    // the scene is building and showing itself (src/kiosk.js)
let showFor = 0, closing = false;                        // a show (#show, src/worlds.js): the seconds it has run, and that it is starting over
let bury = 0;                                            // and how far the snow has buried it, 0 to 1, as it does
// The notice board (see "the notice board" below): what is pinned up, by its key and who signed it; what has been
// provided before now (and so was thanked for); and what has been sent for, each with the day it is for.
let posted = {}, sent = {};
const granted = new Set();
// The village's diary (see "the diary" below): a line for each day that had something in it, oldest first, each
// `[day, [weight, words], ...]`; and what has been put down today, which is a line of its own on a day with no other.
let diary = [], put = { d: -1, n: {} };
// Midwinter (see "midwinter" below): the day the next one falls on, the day the last one was kept, and in a show
// whether this is the one it ends on (`last`) and whether that is over (`spent`).
const MID_FIRST = 9, MID_EVERY = 12;
let mid = { day: MID_FIRST, done: -1, last: false, spent: false };
let worldN = 1 + Math.floor(rand() * 1e6);                // this world's own number: decides what lies under its snow, and which nights are which
let landKind = SHAPE;                                      // and which shape of land it has (src/land.js): 0 in a world from before there was any, which is flat
let planKind = PLAN;                                       // and which kind of plan Watch builds it toward (src/plan.js): 0, the ladder, in a world from before there was another
let flakes = 0, best = 0, dirty = false;
const FIRST_PAID = 10;                                   // how many placements earn a snowflake of their own
const unlocked = new Set(['pine']);
const seen = { bird: false, fox: false, skate: false, seed: false };
const found = new Set();                                // every 'type:form' seen so far, for the field notes
let people = [], dogs = [], falling = [], marks = [], lifeT = 2;
const LIFE_SPEED = location.hash === '#fast' ? 20 : 1;    // #fast runs every lifecycle twenty times quicker, for exploring

let birds = [], fox = null, foxT = 3, birdT = 2;
const trust = wildlife(() => sky.day, () => { dirty = true; });
const wood = grazing(() => { dirty = true; });
let herd = [], herdT = 12, sparks = [], notes = [], splats = [];
const PRINT_LIFE = 45;
let puffs = [], plops = [], bits = [], prints = [], trail = [], tracks = [], flakesFx = [], sparkles = [], pops = [];
let plopT = 3;

const snowC = mk(WW, WH), gndC = mk(WW, WH);
const lmC = mk(8, 8), lm = lmC.getContext('2d');
const shC = mk(8, 8), sh = shC.getContext('2d');
const maskC = mk(8, 8), maskG = maskC.getContext('2d', { willReadFrequently: true });
let mask = null, maskKey = '', sceneStamp = 0, groundStamp = 0;           // shadows of everything that stands still, kept until the sun or the scene changes, or the view moves off them
const PAD = 48;                                          // they are kept for this much more than the view, on every side
let maskX = 0, maskY = 0;                                // the world pixel at their top left
const tmp = mk(112, 80), tc = tmp.getContext('2d');

/* ---------- paths you lay, and trails that wear in on their own ---------- */
// Three grids cover the world. Villagers find their way on a 4 px grid (pathG, blockG). The path itself is laid on
// a finer 2 px grid (pathF) so thin lines stay smooth; pathG is worked out from it. Wear is also 2 px: every footstep
// packs the snow a little, and it slowly drifts back over.
const CELL = 4, GW = WW / CELL, GH = WH / CELL;
const pathG = new Uint8Array(GW * GH);                    // 1 = some path in this cell (what walkers and routes look at)
const PC = 2, PGW = WW / PC, PGH = WH / PC;               // the path itself is laid on a finer 2 px grid, so thin lines stay smooth
const pathF = new Uint8Array(PGW * PGH);
const blockG = new Uint8Array(GW * GH);                   // 1 = cabin (no way through), 2 = pond ice
const pathC = mk(WW, WH), pg = pathC.getContext('2d');
let pathN = 0, lastScuff = 0;
// Ice, on the same fine grid: painted with the Pond tool, and every sheet of it that hangs together a pond (src/ice.js)
const ice = makeIce({
  WW, WH, ponds: () => items.filter(i => i.type === 'pond'),
  born: (x, y) => makeItem('pond', x, y, seedN++, still ? -9 : clock),
  gone(p) { p.dead = true; const i = items.indexOf(p); if (i >= 0) items.splice(i, 1); }
});
const WR = 2, WGW = WW / WR, WGH = WH / WR;
const wear = new Float32Array(WGW * WGH);
const wearC = mk(WW, WH), wearCtx = wearC.getContext('2d');
const TS = 32, TCOLS = WW / TS, TROWS = WH / TS, stale = new Uint8Array(TCOLS * TROWS);      // tiles of the trail layer waiting to be redrawn
let wearT = 4;
const cellOf = (x, y) => clamp(Math.floor(y / CELL), 0, GH - 1) * GW + clamp(Math.floor(x / CELL), 0, GW - 1);
// The lie of the land (src/land.js): how high the ground is everywhere, made from the world's number once that is known.
// The plots a world starts with are level.
const land = makeLand({ WW, WH, CELL, level: [Math.min(...START.map(p => p[0])) * CW, Math.min(...START.map(p => p[1])) * CH, (Math.max(...START.map(p => p[0])) + 1) * CW, (Math.max(...START.map(p => p[1])) + 1) * CH] });
function setWear(i, w) {
  const was = wear[i];
  wear[i] = w;
  if (((was * 7) | 0) === ((w * 7) | 0)) return;         // too small a change to see
  const c = i % WGW, r = (i / WGW) | 0;
  for (const y of [r * WR - 6, r * WR + 7]) for (const x of [c * WR - 6, c * WR + 7])
    stale[clamp(Math.floor(y / TS), 0, TROWS - 1) * TCOLS + clamp(Math.floor(x / TS), 0, TCOLS - 1)] = 1;
}
// Pack the snow under a moving foot, shared between the four nearest cells so a walked line comes out smooth.
function addWear(x, y, amt) {
  const fx = x / WR - 0.5, fy = y / WR - 0.5, cx = Math.floor(fx), cy = Math.floor(fy), u = fx - cx, v = fy - cy;
  const gi = cellOf(x, y);
  if (pathG[gi]) { if (drift[gi] > 0) tramp(gi, amt); return; }
  if (blockG[gi]) return;
  for (const [dx, dy, k] of [[0, 0, (1 - u) * (1 - v)], [1, 0, u * (1 - v)], [0, 1, (1 - u) * v], [1, 1, u * v]]) {
    const c = cx + dx, r = cy + dy;
    if (c < 0 || r < 0 || c >= WGW || r >= WGH) continue;
    const i = r * WGW + c;
    setWear(i, Math.min(2, wear[i] + amt * k));
  }
}
const wearAt = (x, y) => wear[clamp(Math.floor(y / WR), 0, WGH - 1) * WGW + clamp(Math.floor(x / WR), 0, WGW - 1)];
// Trails are drawn the way paths are, but fainter: the wear is sampled smoothly and its edge wanders, so footfalls run
// together into one line that firms up with use. Only tiles that changed are redrawn, a few each frame.
const W1 = [203, 215, 235], W2 = [188, 203, 228], W3 = [175, 191, 219], W4 = [166, 178, 204], WEARTH = [158, 148, 144], WLIP = [243, 248, 254];
function bakeTrail(ti) {
  const tx = (ti % TCOLS) * TS, ty = ((ti / TCOLS) | 0) * TS, im = wearCtx.createImageData(TS, TS), d = im.data;
  const at = (c, r) => c < 0 || r < 0 || c >= WGW || r >= WGH ? 0 : wear[r * WGW + c];
  const smooth = (x, y) => {
    const fx = (x + 0.5) / WR - 0.5, fy = (y + 0.5) / WR - 0.5, c = Math.floor(fx), r = Math.floor(fy), u = fx - c, v = fy - r;
    return (at(c, r) * (1 - u) + at(c + 1, r) * u) * (1 - v) + (at(c, r + 1) * (1 - u) + at(c + 1, r + 1) * u) * v;
  };
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
    const X = tx + x, Y = ty + y;
    // sampled a pixel or two off, by a slow noise, so a line walked dead straight still meanders like a trail
    const sx = X + (fbm(X / 19 + 3, Y / 19 + 8) - 0.5) * 7, sy = Y + (fbm(X / 19 + 60, Y / 19 + 21) - 0.5) * 7, w = smooth(sx, sy);
    let col = null;
    if (w > 0.06) {
      const v = w + (fbm(X / 7 + 9, Y / 7 + 4) - 0.5) * 0.35 * Math.min(1, w * 2), b = bayer(X, Y);
      if (v > 1.45) col = hash2(X * 3, Y * 7) < 0.16 ? WEARTH : W4;
      else if (v > 0.95) col = W3;
      else if (v > 0.55) col = W2;
      else if (v > 0.2 + b * 0.22) col = W1;
    }
    if (!col && w < 0.4 && smooth(sx, sy - 2) > 0.8 && bayer(X, Y) < 0.6) col = WLIP;      // snow pushed up along the near side
    if (!col) continue;
    const o = (y * TS + x) * 4;
    d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
  }
  wearCtx.putImageData(im, tx, ty);
}
function bakeTrails(max) { for (let i = 0, n = 0; i < stale.length && n < max; i++) if (stale[i]) { stale[i] = 0; bakeTrail(i); n++; } }
/* Snow on the paths. Snowfall settles on them (drift, on the 4 px grid, 0 bare to 1 gone), walking on one keeps it half
   open, and people dig out the stretch by their door. Drawn as a layer of the snow underneath, coming through in specks. */
const drift = new Float32Array(GW * GH), pathNear = new Uint8Array(GW * GH), staleD = new Uint8Array(TCOLS * TROWS);
const dustC = mk(WW, WH), dustG = dustC.getContext('2d');
let nearCells = [], snowPx = null, driftT = 4;
function setDrift(i, v) {
  const was = drift[i];
  drift[i] = v;
  if (((was * 9) | 0) === ((v * 9) | 0) && (v > 0) === (was > 0)) return;
  const x = (i % GW) * CELL, y = ((i / GW) | 0) * CELL;
  for (const yy of [y - 3, y + 6]) for (const xx of [x - 3, x + 6]) staleD[clamp(Math.floor(yy / TS), 0, TROWS - 1) * TCOLS + clamp(Math.floor(xx / TS), 0, TCOLS - 1)] = 1;
}
function tramp(i, amt) { for (const [d, k] of [[0, 0.5], [1, 0.25], [-1, 0.25], [GW, 0.25], [-GW, 0.25]]) if (drift[i + d] > 0) setDrift(i + d, Math.max(0, drift[i + d] - amt * k)); }
function settle(amt) { for (const i of nearCells) if (drift[i] < 1) setDrift(i, Math.min(1, drift[i] + amt)); }
// Clear the snow off any path within r of a spot; says how much there was.
function digOut(x, y, r) {
  let n = 0;
  for (let gy = Math.floor((y - r) / CELL); gy <= (y + r) / CELL; gy++) for (let gx = Math.floor((x - r) / CELL); gx <= (x + r) / CELL; gx++) {
    const i = gy * GW + gx;
    if (gx < 0 || gy < 0 || gx >= GW || gy >= GH || !(drift[i] > 0) || Math.hypot(gx * CELL + 2 - x, gy * CELL + 2 - y) > r) continue;
    n += drift[i]; setDrift(i, 0);
  }
  return n;
}
function bakeDust(ti) {
  const tx = (ti % TCOLS) * TS, ty = ((ti / TCOLS) | 0) * TS, im = dustG.createImageData(TS, TS), d = im.data;
  snowPx = snowPx || snowC.getContext('2d').getImageData(0, 0, WW, WH).data;
  const at = (c, r) => c < 0 || r < 0 || c >= GW || r >= GH ? 0 : drift[r * GW + c];
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
    const X = tx + x, Y = ty + y, fx = (X + 0.5) / CELL - 0.5, fy = (Y + 0.5) / CELL - 0.5, c = Math.floor(fx), r = Math.floor(fy), u = fx - c, v = fy - r;
    const w = (at(c, r) * (1 - u) + at(c + 1, r) * u) * (1 - v) + (at(c, r + 1) * (1 - u) + at(c + 1, r + 1) * u) * v;
    if (w < 0.04 || w * 1.25 < 0.2 + fbm(X / 6 + 2, Y / 5 + 9) * 0.7 + bayer(X, Y) * 0.25) continue;
    const o = (y * TS + x) * 4, i = (Y * WW + X) * 4;
    d[o] = snowPx[i]; d[o + 1] = snowPx[i + 1]; d[o + 2] = snowPx[i + 2]; d[o + 3] = 255;
  }
  dustG.putImageData(im, tx, ty);
}
function bakeDusts(max) { for (let i = 0, n = 0; i < staleD.length && n < max; i++) if (staleD[i]) { staleD[i] = 0; bakeDust(i); n++; } }
// how fast someone walks here: quickest on a laid path, then a worn trail, slowest in untrodden snow
function pace(x, y) {
  const i = cellOf(x, y), p = pathG[i] ? 13 - 5 * drift[i] : 8 + 2.8 * Math.min(1, wearAt(x, y) / 1.1);
  return p * (1 - 0.3 * sky.storm) * (1 - 0.3 * Math.min(1, land.slope(x, y) / 0.6));      // and slower up or down a bank
}
// What a step into a cell costs when planning a walk. Paths are cheap. Snow gets cheaper the more it has been walked
// on, so a route people take draws others to it and wears in further. Ice and furniture are avoided; cabins are walls.
const softG = new Uint8Array(GW * GH);                    // 1 = a trunk, a rock, a woodpile: go round it if there is room
function stepCost(i) {
  if (blockG[i] === 1) return 0;
  const up = land.climb[i];                                // a slope costs more the steeper it is: people go round a bank (a laid path up it is steps cut in the snow)
  if (softG[i]) return 9 + up;
  if (pathG[i]) return 1 + 2 * drift[i] + up * 0.12;
  if (blockG[i] === 3) return 0;
  if (blockG[i] === 2) return 6;
  const o = ((i / GW) | 0) * 2 * WGW + (i % GW) * 2, w = Math.max(wear[o], wear[o + 1], wear[o + WGW], wear[o + WGW + 1]);
  return 3.2 - 1.8 * Math.min(1, w / 1.1) + up;
}
// The cost of walking straight from a to b, or Infinity if something is in the way.
function straightCost(a, b, cost = stepCost) {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(d / 2));
  let sum = 0;
  for (let k = 1; k <= n; k++) {
    const c = cost(cellOf(a[0] + (b[0] - a[0]) * (k - 0.5) / n, a[1] + (b[1] - a[1]) * (k - 0.5) / n));
    if (!c) return Infinity;
    sum += c;
  }
  return sum * d / n / CELL;
}
// The sleigh keeps off the ice, and a runner's width clear of trunks and woodpiles, wherever there is another way.
const sleighCost = i => blockG[i] === 2 || softG[i] || softG[i - 1] || softG[i + 1] || softG[i - 2] || softG[i + 2] || softG[i - GW] || softG[i + GW] ? 40 : stepCost(i);
function routeTo(m, tx, ty, cost = stepCost) {
  const cells = findRoute(GW, GH, Math.floor(m.x / CELL), Math.floor(m.y / CELL), Math.floor(tx / CELL), Math.floor(ty / CELL), cost);
  if (!cells) return [[tx, ty]];
  // the grid only knows eight directions; wherever walking straight costs no more, skip the corners in between
  const raw = [[m.x, m.y], ...cells.slice(1, -1).map(c => [c[0] * CELL + 2, c[1] * CELL + 2]), [tx, ty]], pts = [raw[0]];
  for (let i = 0; i < raw.length - 1; ) {
    let best = i + 1, sum = 0;
    for (let j = i + 1; j < raw.length && j <= i + 18; j++) {
      sum += straightCost(raw[j - 1], raw[j], cost);
      if (j > i + 1 && straightCost(raw[i], raw[j], cost) <= sum * 1.01 + 0.05) best = j;
    }
    pts.push(raw[best]); i = best;
  }
  const out = [];
  for (let k = 1; k < pts.length; k++) {                 // and round off the corners that are left
    if (k === pts.length - 1) { out.push(pts[k]); break; }
    const a = pts[k - 1], b = pts[k], c = pts[k + 1], la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), r = Math.min(3, la / 2, lc / 2);
    if (r < 1) { out.push(b); continue; }
    out.push([b[0] + (a[0] - b[0]) * r / la, b[1] + (a[1] - b[1]) * r / la], [b[0] + (c[0] - b[0]) * r / lc, b[1] + (c[1] - b[1]) * r / lc]);
  }
  return out;
}
/* Drawing paths. The grid of path cells is never drawn directly: that would look like a row of blocks.
   Instead the cells are blurred into a smooth field (how much path is near each pixel) and the path's outline
   is wherever that field crosses a threshold, so stair-stepped strokes come out as clean diagonals and curves,
   ends round off, and junctions swell slightly. The same field shades it: its slope says which edge a pixel is on
   (the far edge sits in the snow bank's shadow, the near edge is dusted with snow) and its height picks out
   a worn line down the middle, which is what makes a long path read as one thing. */
const PSIG = 2, PK = 7;                                    // blur width and how far it reaches, in pixels
const blurField = blurOf(PC, PGW, PGH, PSIG, PK);          // (the same blur draws the ice: src/ice.js)
const pathField = (x0, y0, w, h) => blurField(pathF, x0, y0, w, h);
// Bring the coarse grid (and the count) back in line with the fine one after paths change.
function syncPathGrid() {
  pathG.fill(0); pathN = 0;
  for (let r = 0; r < PGH; r++) for (let c = 0; c < PGW; c++) if (pathF[r * PGW + c]) { pathN++; pathG[(r >> 1) * GW + (c >> 1)] = 1; }
  pathNear.fill(0); nearCells = [];
  for (let r = 0; r < GH; r++) for (let c = 0; c < GW; c++) if (pathG[r * GW + c])
    for (let y = Math.max(0, r - 1); y <= Math.min(GH - 1, r + 1); y++) for (let x = Math.max(0, c - 1); x <= Math.min(GW - 1, c + 1); x++)
      if (!pathNear[y * GW + x] && !blockG[y * GW + x]) { pathNear[y * GW + x] = 1; nearCells.push(y * GW + x); }
  for (let i = 0; i < drift.length; i++) if (drift[i] && !pathNear[i]) setDrift(i, 0);
}

// A path here is a thin trench trodden through the snow, not a stripe of dirt. Its floor is packed snow, worn through
// to frozen gravel along the middle in stretches. What makes it read as cut into the snow is the edges: the sun sits
// to the south (toward the viewer), so the near bank throws a shadow into the trench, and the snow thrown up along
// each side stands a little proud of the field.
const P_EDGE = 0.5;                                        // the field value at the path's lip: higher draws a thinner path
const P_BANK = 0.12;                                       // how far the banks reach out past the lip, in field units
const P_KEEP = 0.64;                                       // how worn a spot must be before the ground shows: lower means more bare ground
const PACK = [206, 217, 233], PACK_LIGHT = [220, 229, 241], PACK_DARK = [191, 204, 225], PACK_WORN = [178, 191, 214];
const GRAVEL = [160, 148, 139], GRAVEL_DARK = [142, 130, 121], PEBBLE = [110, 100, 94];
const FROST = [184, 184, 190], FROST_DARK = [166, 163, 166];   // gravel with snow trodden into it
const CUT_DARK = [150, 168, 204], CUT_SHADE = [174, 190, 220], CREST = [249, 252, 255], BANK_SHADE = [203, 216, 236];
// The colour of one path pixel, or null to leave the snow alone.
//   f  the blurred path field here      T  the field value at the path's edge
//   s  which edge: > 0 far (upper), < 0 near (lower)        b, hs  ordered-dither and random values for this pixel
// How worn a spot is changes slowly along the path, and the middle wears before the sides, so the bare stretches
// come and go and taper at their ends instead of running as a stripe.
function pathColour(f, T, s, b, hs, x, y) {
  if (f < T) {                                             // the banks
    const o = (T - f) / P_BANK;
    if (s > 0.3) return o < 0.36 ? CREST : o < 0.72 + (b - 0.5) * 0.3 ? BANK_SHADE : null;
    return o < 0.42 + (b - 0.5) * 0.3 ? CREST : null;
  }
  const dep = f - T;
  if (s < -0.3 && dep < 0.07) return dep < 0.04 ? CUT_DARK : CUT_SHADE;
  if (s > 0.3 && dep < 0.035) return PACK_LIGHT;
  const v = fbm(x / 17 + 40, y / 17 + 7) + Math.min(dep, 0.25) * 1.3 - P_KEEP + (b - 0.5) * 0.07;
  if (v > 0.09) return hs > 0.95 ? PEBBLE : hs < 0.07 ? PACK : fbm(x / 5 + 3, y / 4 + 9) > 0.55 ? GRAVEL_DARK : GRAVEL;
  if (v > 0.03) return FROST_DARK;
  if (v > -0.03) return FROST;
  return dep < 0.05 || fbm(x / 11, y / 6 + 30) > 0.55 ? PACK_DARK : PACK_WORN;
}
// Redraw the path layer inside a pixel rectangle.
function redrawPaths(x0, y0, x1, y1) {
  x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(WW - 1, x1); y1 = Math.min(WH - 1, y1);
  if (x1 < x0 || y1 < y0) return;
  const w = x1 - x0 + 3, h = y1 - y0 + 3, F = pathField(x0 - 1, y0 - 1, w, h);      // one pixel extra all round, to measure slope
  const im = pg.createImageData(x1 - x0 + 1, y1 - y0 + 1), d = im.data;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = (y - y0 + 1) * w + (x - x0 + 1), f = F[i];
    if (f < 0.05) continue;
    const T = P_EDGE + (fbm(x / 13 + 5, y / 13 + 2) - 0.5) * 0.06;         // the edge wanders in and out a little
    if (f < T - P_BANK) continue;
    // which side of the path this pixel is on: s > 0 on the far (upper) edge, s < 0 on the near (lower) edge
    const gy = F[i + w] - F[i - w], gx = F[i + 1] - F[i - 1], s = gy / (Math.hypot(gx, gy) || 1);
    const col = pathColour(f, T, s, bayer(x, y), hash2(x * 3 + 11, y * 5 + 7), x, y);
    if (!col) continue;
    const o = ((y - y0) * (x1 - x0 + 1) + (x - x0)) * 4;
    d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
  }
  pg.putImageData(im, x0, y0);
}
// Lay a thin line of path at a point (a 2 x 2 block of fine cells, 4 px), or dig up a wider block around it.
// Returns how many cells changed.
function paintPath(x, y, erase) {
  const cx = Math.round(x / PC), cy = Math.round(y / PC), k = erase ? 2 : 1;
  let n = 0;
  for (let r = cy - k; r < cy + k; r++) for (let c = cx - k; c < cx + k; c++) {
    if (c < 0 || r < 0 || c >= PGW || r >= PGH) continue;
    const i = r * PGW + c;
    if (erase) { if (pathF[i]) { pathF[i] = 0; n++; } }
    else if (!pathF[i] && !ice.F[i] && !blockG[(r >> 1) * GW + (c >> 1)] && owned(c * PC + 1, r * PC + 1)) { pathF[i] = 1; n++; setWear(i, 0); }
  }
  if (n) redrawPaths((cx - k) * PC - PK - 1, (cy - k) * PC - PK - 1, (cx + k) * PC + PK, (cy + k) * PC + PK);
  return n;
}
function pathsChanged() {
  syncPathGrid();
  composeGround();
  dirty = true;
  for (const v of people) v.route = null;             // anyone out walking thinks again
}
// Lay one stroke of path from one spot to the next, or dig one up. True if anything changed.
function stroke(fx, fy, x, y, erase) {
  const n = Math.max(1, Math.ceil(Math.hypot(x - fx, y - fy)));
  let did = 0;
  for (let k = 1; k <= n; k++) did += paintPath(fx + (x - fx) * k / n, fy + (y - fy) * k / n, erase);
  if (!did) return false;
  pathsChanged();
  const now = performance.now();
  if (now - lastScuff > 90) { lastScuff = now; if (erase) Snd.remove(pan(x)); else Snd.place('path', pan(x)); }
  return true;
}
// Is there no laid path under where one of these would stand? (A cabin or a pond swallows any path it is put on.)
function offPaths(type, x, y) {
  const s = SPEC[type], rx = s.rx + 3, ry = s.ry + 3, cy = y + s.cy;
  for (let gy = Math.max(0, Math.floor((cy - ry) / CELL)); gy <= Math.min(GH - 1, Math.floor((cy + ry) / CELL)); gy++)
    for (let gx = Math.max(0, Math.floor((x - rx) / CELL)); gx <= Math.min(GW - 1, Math.floor((x + rx) / CELL)); gx++)
      if (pathG[gy * GW + gx] && ((gx * CELL + 2 - x) / rx) ** 2 + ((gy * CELL + 2 - cy) / ry) ** 2 < 1) return false;
  return true;
}
// Somewhere on a laid path, picked at random; null if there is none.
function pathSpot() {
  for (let k = 0; k < 24 && nearCells.length; k++) {
    const i = nearCells[Math.floor(rand() * nearCells.length)];
    if (pathG[i]) return { x: (i % GW) * CELL + 2, y: ((i / GW) | 0) * CELL + 2 };
  }
  return null;
}
// The line a new path would take from a to b, as a list of points: over your own land, round houses, ice and trunks,
// along any path that is there already, and never ruler-straight (a slow noise makes some snow dearer than the rest).
// Null if there is no way.
function pathLine(a, b) {
  const cost = i => {
    const x = (i % GW) * CELL + 2, y = ((i / GW) | 0) * CELL + 2;
    if (blockG[i] || !owned(x, y)) return 0;
    return softG[i] ? 14 : pathG[i] ? 1 : 2.4 + 2.2 * fbm(x / 38 + 11, y / 38 + 5);
  };
  const pts = [[a.x, a.y], ...routeTo(a, b.x, b.y, cost)];
  return pts.length === 2 && straightCost(pts[0], pts[1], cost) === Infinity ? null : pts;      // routeTo hands back the bare end when it finds no route
}

// where a world x sits across the screen, 0..1, for placing sounds left to right
const pan = x => clamp((x - camX) / LW, 0, 1);

/* ---------- status line: short announcements, then the next hint ---------- */
let sayUntil = 0, shown = null;
function setStatus(s) { if (s !== shown) { shown = s; statusEl.textContent = s; } }
let sayText = '';
function say(text, ms) { if (closing) return; sayUntil = performance.now() + (ms || 4500); sayText = text; setStatus(text); }
function hint() {
  if (walking) return (!following && walk.hint()) || (matchMedia('(pointer: coarse)').matches
    ? 'Tap the snow to walk, tap things to use them. Drag to look around.'
    : 'W A S D to walk, Shift to run, drag to look around. Click things or press E. C to change, Esc to leave.');
  if (!items.length) return 'Pick the pine below, then tap the snow inside the stakes.';
  if (conifers.length < 3) return counts.pine >= 3 ? 'Saplings take a minute or two to grow. Three grown pines may bring a bird.' : 'Plant three pines. Once they have grown, a bird may find them.';
  const locked = Object.keys(COST).filter(t => !unlocked.has(t));
  const can = locked.find(t => flakes >= COST[t]);
  if (can) return 'You can afford the ' + NAME[can].toLowerCase() + '. Tap it in the tray.';
  if (unlocked.has('cabin') && !cabins.length) return 'Build a cabin and someone will move in.';
  if (cabins.length && trees.length < 6 && !items.some(i => i.type === 'woodpile')) return 'People cut firewood once there are trees to spare. Five or six will do.';
  if (unlocked.has('path') && cabins.length && !pathN) return 'Lay a path from the cabin door. People walk faster on one.';
  // (once there is a notice board, what the village is short of is said there, in its own words)
  const nb = boardOf();
  if (nb && nb.uses && !boardRead) return 'There ' + (nb.uses > 1 ? 'are notices' : 'is a notice') + ' up on the board in the village. Tap it.';
  if (!nb && unlocked.has('pond') && !ponds.length) return 'Paint a pond: drag the Pond tool over the snow. People here like to skate.';
  if (!nb && unlocked.has('hill') && people.some(v => v.kid) && !counts.hill) return 'Children want a hill. Put one where they can find it.';
  if (!nb && unlocked.has('well') && cabins.length > 1 && !counts.well) return 'A well gives the village somewhere to meet of a morning.';
  if (!nb && unlocked.has('feeder') && cabins.length && !counts.feeder) return 'Put a bird table near a house. Somebody will keep it filled.';
  if (unlocked.has('lights') && trees.length && !strings.length && !items.some(i => i.lights)) return 'Lights: tap a tree or a house to string it. Drag from one to another to hang a string across.';
  if (trees.length < 6) return 'Six standing trees is enough cover for a fox.';
  if (locked.length) return 'Birds, foxes and villagers earn snowflakes. The ' + NAME[locked[0]].toLowerCase() + ' costs ' + COST[locked[0]] + '.';
  const today = dayLine();
  if (today) return today;
  if (signs.length && flakes >= landCost()) return 'You can afford more land. Tap a gold signpost past the stakes.';
  if (signs.length && counts.cabin >= cap('cabin') && cap('cabin') < SPEC.cabin.max) return 'A bigger clearing has room for another cabin. The next plot costs ' + landCost() + ' snowflakes.';
  const site = works.find(w => w.form !== 'built');
  if (!nb && site && WORKS[site.type].needs === 'stone' && !items.some(i => i.type === 'rock')) return site.type === 'square' ? 'The square wants cobbles, and there is no boulder to break them from.' : 'The tower wants stone, and there is no boulder to take it from.';
  if (!nb && site && WORKS[site.type].needs !== 'stone' && timberShort()) return 'The builders are short of timber. They only cut where there are trees to spare.';
  if (found.size < FORM_COUNT) return 'Things change with time and company. The field notes keep track: ' + found.size + ' of ' + FORM_COUNT + ' found.';
  if (signs.length) return 'More land costs ' + landCost() + ' snowflakes.';
  return '';
}

// With everything bought, the line says what today has in it: first whatever a hand would help with (see `handFor`),
// then the day itself. Said plainly, as somebody in the village might: what to do about it is left to you.
function dayLine() {
  const gone = folk.lost();
  if (gone) return gone.v.name + ' is not home yet.';
  const dark = lanterns.filter(l => handFor(l)).length;
  if (dark && time >= 16.1 && time < 20.5) return time < 17.6 ? 'Dusk is coming on, and the street lamps are dark.' : dark > 1 ? 'Some of the street lamps are still dark.' : 'A street lamp is still dark.';
  if (items.some(i => i.type === 'well' && i.form === 'frozen')) return 'The well is frozen.';
  const table = feeders.find(f => handFor(f));
  if (table) return table.form === 'bare' ? 'The bird table is empty.' : 'Nobody has filled the bird table yet.';
  if (toMid() === 0 && yuleOf()) return 'It is midwinter tonight.';
  if (marketOn()) return 'It is market day.';
  if (time > 12 && time < 20 && folk.danceNight() && works.some(w => w.type === 'hall' && w.form === 'built')) return 'There is a dance at the hall tonight.';
  return '';
}

/* ---------- snowflakes ---------- */
const earned = {};                                        // how much each source has paid since the page loaded, for tuning (info().earned)
function earn(n, x, y, why = 'other') {
  flakes += n; dirty = true; earned[why] = (earned[why] || 0) + n;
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
function buildSnow(to = snowC, flat = false) {
  const g = to.getContext('2d'), im = g.createImageData(WW, WH), d = im.data;
  const C0 = [234, 241, 249], C1 = [219, 230, 243], C2 = [204, 218, 236], C3 = [248, 251, 255];
  // Where the land has a shape, the snow is shaded by it, in the tones the hill is painted in (TONE[2] is level snow);
  // the drifts' own shading is fainter there, so as not to be taken for it.
  const TONE = [[255, 253, 249], [245, 247, 251], C0, C1, C2, [187, 205, 232], [169, 190, 223]], lit = flat ? null : land.lit();
  for (let y = 0; y < WH; y++) for (let x = 0; x < WW; x++) {
    const n = fbm(x / 46, y / 26), b = bayer(x, y);
    let c = C0;
    if (lit) c = TONE[clamp(Math.floor(2 + lit[y * WW + x] + 0.35 * (clamp((n - 0.42) * 3.2, 0, 1) + clamp((n - 0.62) * 4, 0, 1)) + b), 0, 6)];
    else {
      if ((n - 0.42) * 3.2 > b) c = C1;
      if ((n - 0.62) * 4 > b) c = C2;
    }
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
// (the 3D view has a ground of its own, with real hills in it and the land's real shape: so it asks for this one without
// the pictures of hills, and on snow that is not shaded for the land)
let plainC = null;                                        // the snow with no shading of the land in it: made when the 3D view first asks, which lights its own
function composeGround(g = gndC.getContext('2d'), flat = true) {
  if (flat) groundStamp++;
  if (!flat && land.on && !plainC) buildSnow(plainC = mk(WW, WH), true);
  g.drawImage(flat || !land.on ? snowC : plainC, 0, 0);
  g.drawImage(pathC, 0, 0);
  if (flat) for (const p of hills) g.drawImage(p.img, p.x - p.ax, p.y - p.ay);
  ice.draw(g, flat);
  for (const p of springs) g.drawImage(p.img, p.x - p.ax, p.y - p.ay);
  for (const w of works) if (w.ground) g.drawImage(w.ground, w.x - (w.ground.width >> 1), w.y - (w.ground.height >> 1));      // the square's cobbles
  for (const it of items) {                             // contact shade where things meet the snow
    if (it.flat) continue;
    if (it.type === 'cabin') R(g, it.x + it.box.dx, it.y, it.box.w + 1, 1, SHADE);
    else if (WORKS[it.type]) { if (it.wall) R(g, it.x - it.wall[0] + 1, it.y, it.wall[0] * 2 - 1, 1, SHADE); }
    else if (it.type === 'fire') { R(g, it.x - 18, it.y - 1, 7, 1, SHADE); R(g, it.x + 12, it.y - 1, 7, 1, SHADE); }
    else if (it.type === 'woodpile') R(g, it.x - 10, it.y, 21, 1, SHADE);
    else disc(g, it.x, it.y - 1, it.type === 'oak' || it.type === 'lantern' || it.type === 'feeder' ? 2 : it.type === 'well' ? 7 : 4, 1, SHADE);
  }
  if (posing) return;                                    // a photograph has none of the game in it: no haze, no stakes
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
  sceneStamp++;
  for (const k in SPEC) counts[k] = 0;
  for (const it of items) counts[it.type]++;
  const of = t => items.filter(i => i.type === t);
  works = items.filter(i => WORKS[i.type]);
  cabins = of('cabin'); ponds = of('pond'); springs = of('spring'); lanterns = of('lantern'); snowmen = of('snowman'); feeders = of('feeder'); hills = of('hill');
  for (const c of cabins) folk.settle(c);
  people = cabins.flatMap(c => c.vils);
  dogs = cabins.filter(c => c.dog).map(c => c.dog);
  cats = cabins.filter(c => c.cat).map(c => c.cat);
  // a woodpile or a fire belongs to the nearest cabin, if there is one close by
  for (const c of cabins) { c.pile = null; c.fire = null; }
  for (const it of items) if (it.type === 'woodpile' || it.type === 'fire') {
    let own = null, bd = 130;
    for (const c of cabins) { const d = Math.hypot(c.x - it.x, c.y - it.y), k = it.type === 'fire' ? 'fire' : 'pile'; if (d < bd && !c[k]) { bd = d; own = c; } }
    if (own) own[it.type === 'fire' ? 'fire' : 'pile'] = it;
  }
  for (const c of cabins) if (!c.fire) c.fire = items.filter(i => i.type === 'fire' && Math.hypot(i.x - c.x, i.y - c.y) < 165).sort((p, q) => Math.hypot(p.x - c.x, p.y - c.y) - Math.hypot(q.x - c.x, q.y - c.y))[0] || null;      // neighbours share
  stumps = items.filter(i => i.type === 'pine' && (i.form === 'stump' || i.form === 'felled')).length;
  // conifers: pines tall enough for a bird to perch on. trees: anything standing that gives a fox cover.
  conifers = items.filter(i => i.type === 'pine' && ['grown', 'festive', 'ancient', 'snag'].includes(i.form) && !i.fall);
  trees = items.filter(i => (i.type === 'pine' || i.type === 'oak') && !['sapling', 'log', 'felled', 'stump'].includes(i.form) && !i.fall);
  birdRoom = Math.floor(conifers.length / 3) + items.filter(i => i.form === 'ancient' || (i.type === 'oak' && i.form === 'nest')).length;
  LIGHTS = [];
  for (const l of lanterns) {
    if (l.out) continue;
    if (l.form === 'twin') LIGHTS.push({ x: l.x, y: l.y + 1, up: 10, dz: -2, rx: 46, ry: 23, c: [218, 148, 40] });
    else if (l.form === 'post') LIGHTS.push({ x: l.x, y: l.y + 1, up: 12.5, dz: -2, rx: 48, ry: 24, c: [214, 150, 46] });
    else if (l.form === 'dim') LIGHTS.push({ x: l.x, y: l.y + 1, up: 9, dz: -2, rx: 22, ry: 11, c: [110, 76, 34] });
    else LIGHTS.push({ x: l.x, y: l.y + 1, up: 9, dz: -2, rx: 36, ry: 18, c: [206, 138, 34] });
  }
  for (const it of hills) if (it.form === 'lit') HILL_TORCH.forEach((_, k) => { const [dx, dy] = hillTorch(k); LIGHTS.push({ x: it.x + dx, y: it.y + dy, rx: 24, ry: 12, c: [150, 96, 28] }); });
  for (const it of items) if (it.form === 'festive' && !it.lights) LIGHTS.push({ x: it.x, y: it.y, rx: 20, ry: 10, c: [104, 66, 22] });
  for (const it of items) if (it.lights && canLight(it)) LIGHTS.push(it.box ? { x: it.x, y: it.y + 3, rx: (it.box.w >> 1) + 10, ry: 13, c: bulbGlow(it.lights, 0.3) } : { x: it.x, y: it.y, rx: it.form === 'ancient' ? 28 : 20, ry: it.form === 'ancient' ? 14 : 10, c: bulbGlow(it.lights, 0.36) });
  strings = strings.filter(strand);
  bareSpans = bareSpans.filter(([a,b]) => !a.dead && !b.dead);
  for (const s of strings) LIGHTS.push({ x: s.mx, y: s.my, rx: Math.max(14, s.img.width * 0.5), ry: 9, c: bulbGlow(s.set, 0.26) });
  for (const it of items) if (it.type === 'yule' && it.form === 'lit') LIGHTS.push({ x: it.x, y: it.y + 2, rx: 50, ry: 25, c: [206, 146, 52] });      // the midwinter tree, every candle on it
  for (const it of works) if (it.type === 'belfry' && it.form === 'built') LIGHTS.push({ x: it.x, y: it.y + 2, rx: 26, ry: 13, c: [120, 82, 26] });      // the lamp in the belfry
  for (const it of works) if (it.type === 'square' && it.form === 'built') LIGHTS.push({ x: it.x, y: it.y + 1, rx: 54, ry: 27, c: [200, 138, 40] });      // the lamp on the fountain
  for (const it of works) if (it.form === 'built' && SHOPS.includes(it.type) && it.type !== 'smithy') LIGHTS.push({ x: it.x + it.stand[0], y: it.y + 5, rx: it.type === 'inn' ? 34 : 24, ry: it.type === 'inn' ? 15 : 12, c: [136, 90, 26] });      // the lamp at a shop's door
  for (const it of works) if (it.type === 'barn' && it.form === 'built') LIGHTS.push({ x: it.x - it.ax + BARN_LAMP[0] + 1, y: it.y + 4, rx: 28, ry: 14, c: [132, 88, 26] });      // and the one by the barn doors
  // cabins wall off the routing grid, ponds mark it as ice, and neither keeps a path underneath
  blockG.fill(0);
  const mark = (x0, y0, x1, y1, v, inside) => {
    for (let r = Math.max(0, Math.floor(y0 / CELL)); r <= Math.min(GH - 1, Math.floor(y1 / CELL)); r++)
      for (let c = Math.max(0, Math.floor(x0 / CELL)); c <= Math.min(GW - 1, Math.floor(x1 / CELL)); c++)
        if (inside(c * CELL + 2, r * CELL + 2)) blockG[r * GW + c] = v;
  };
  for (const c of cabins) mark(c.x - 34, c.y - 20, c.x + 34, c.y + 4, 1, (x, y) => ((x - c.x) / 33) ** 2 + ((y - c.y + 8) / 11) ** 2 < 1);
  for (const w of works) if (w.wall) mark(w.x - w.wall[0] - 1, w.y - w.wall[2] - w.wall[1] - 1, w.x + w.wall[0] + 1, w.y + 4, 1, (x, y) => inWall(w, x, y));
  softG.fill(0);
  for (const it of items) {
    if (it.flat || it.type === 'cabin' || it.wall || it.form === 'sapling' || it.form === 'stump') continue;
    const w = it.type === 'fire' || it.type === 'woodpile' ? 9 : it.type === 'fort' ? 11 : it.type === 'square' ? (it.form === 'built' ? 7 : 3) : WORKS[it.type] ? SPEC[it.type].rx - 6 : it.type === 'well' ? 7 : 1;
    for (let dx = -w; dx <= w; dx += 2) softG[cellOf(it.x + dx, it.y - 1)] = 1;
  }
  for (let r = 0; r < GH; r++) for (let c = 0; c < GW; c++) { const i = r * 2 * PGW + c * 2; if (!blockG[r * GW + c] && ice.F[i] + ice.F[i + 1] + ice.F[i + PGW] + ice.F[i + PGW + 1] >= 2) blockG[r * GW + c] = 2; }      // ice, wherever half a cell or more is painted
  for (const p of springs) mark(p.x - 30, p.y - 16, p.x + 30, p.y + 16, 3, (x, y) => springD(p, x, y) < 1.05);
  for (const p of hills) mark(p.x - 40, p.y - 42, p.x + 40, p.y + 22, 4, (x, y) => onHill(p, x, y));      // 4: a hill. Anyone may walk on it, but nothing is laid, worn or built there
  let lost = 0;
  for (let r = 0; r < PGH; r++) for (let c = 0; c < PGW; c++) if (pathF[r * PGW + c] && blockG[(r >> 1) * GW + (c >> 1)]) { pathF[r * PGW + c] = 0; lost++; }
  if (lost) { syncPathGrid(); redrawPaths(0, 0, WW - 1, WH - 1); }
  for (const v of people) v.route = null;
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
  const style = tool === 'cabin' ? chosen('cabin') ?? nextStyle() : chosen(tool) ?? wild(tool, seedN);
  if (!ghost || ghost.type !== tool || ghost.seed !== seedN || ghost.style !== style) ghost = Object.assign({ type: tool, seed: seedN, style }, look(tool, LIFE[tool].start, seedN, 0, style));
  return ghost;
}
// The next cabin takes a design nobody here has yet (the ghost shows which); only once all are used do any repeat.
function styleFor(homes, seed) {
  const used = STYLES.map((_, k) => homes.filter(c => c.style === k).length), least = Math.min(...used);
  const free = STYLES.map((_, k) => k).filter(k => used[k] === least);
  return homes.length ? free[Math.floor(hash2(seed, 47) * free.length)] : 0;
}
const nextStyle = () => styleFor(cabins, seedN);
function makeItem(type, x, y, seed, born, form, age, uses, extra) {
  const it = { type, seed, x, y, z: 0, sh: true, born, dead: false, form: form || LIFE[type].start, age: age || 0, luck: hash2(seed, 5), uses: uses || 0, idle: 0, ...extra };
  if (!LIFE[type].forms[it.form]) it.form = LIFE[type].start;
  if (type === 'cabin' && it.style === undefined) it.style = styleFor(items.filter(i => i.type === 'cabin'), seed);
  applyLook(it);
  if (type === 'cabin') {
    it.door = 0; it.smokeT = 0.4;
  }
  items.push(it);
  discover(it, true);
  return it;
}

/* ---------- lifecycles ---------- */
// The questions life.js may ask about an item's surroundings. Distances count a step up or down the screen as longer
// than a step across, because the ground is seen at an angle.
const isKind = (o, k) => k === 'tree' ? (o.type === 'pine' || o.type === 'oak') && !['log', 'felled', 'stump'].includes(o.form) : k.includes(':') ? o.type + ':' + o.form === k : o.type === k;
const world = {
  count(it, kind, r) {
    let n = 0;
    for (const o of items) {
      if (o === it || !isKind(o, kind)) continue;
      if (o.type === 'pond') { if (ice.gap(o, it.x, it.y) * 0.9 + 34 < r) n++; continue; }      // a pond may be any size: it is as near as its bank is (34: what the old round ones were across)
      const dx = o.x - it.x, dy = (o.y - it.y) * 1.6;
      if (dx * dx + dy * dy < r * r) n++;
    }
    return n;
  },
  near: (it, kind, r) => world.count(it, kind, r) > 0,
  path(it, r) {
    const x = it.type === 'cabin' ? it.x + it.dx : it.x, y = it.type === 'cabin' ? it.y + 5 : it.y;
    for (let gy = Math.max(0, Math.floor((y - r) / CELL)); gy <= Math.min(GH - 1, Math.floor((y + r) / CELL)); gy++)
      for (let gx = Math.max(0, Math.floor((x - r) / CELL)); gx <= Math.min(GW - 1, Math.floor((x + r) / CELL)); gx++)
        if (pathG[gy * GW + gx]) return true;
    return false;
  },
  birds: () => birds.length,
  hour: () => time,
  has: key => found.has(key),
  rink: it => !!(it.ice && it.ice.span)                   // has this pond room for two goals?
};
// Note a form in the field notes the first time it turns up. Finding one that grew on its own is worth a few snowflakes.
function discover(it, quiet) {
  const key = it.type + ':' + it.form;
  if (found.has(key)) return;
  found.add(key); dirty = true; notesStale = true;
  if (quiet) return;
  const name = LIFE[it.type].forms[it.form].name;
  say('New in your field notes: ' + name + '.', 6000);
  if (!WORKS[it.type] && !['cabin', 'board', 'yule'].includes(it.type)) jot(3, 'Seen for the first time: ' + name[0].toLowerCase() + name.slice(1) + '.');      // (what the village builds, and who moves in, have lines of their own)
  Snd.arrive();
  earn(3, it.x, it.y - (it.flat ? 8 : it.ay + 4), 'notes');
  kiosk.note(it.x, it.y - (it.flat ? 0 : it.ay * 0.4), 4);
}
// Something worth noting that happened: goes in the field notes the first time it is seen.
// (`who` is whoever did it, or the two of them, for the diary: see `tell`)
const firstOn = {};
function moment(key, x, y, words, who) {
  if ((key === 'hat' || key === 'sledpair') && who?.me) memory.remember(key, who);
  const M = MOMENTS[key] || {};
  if (found.has('moment:' + key)) { if (M.again && firstOn[key] !== sky.day) tell(M.aw, M.again, who); return; }      // (not "again" on the day it first happened)
  found.add('moment:' + key); dirty = true; notesStale = true; firstOn[key] = sky.day;
  if (M.diary) tell(M.weight || 6, M.diary, who);
  say(words, 6000);
  Snd.arrive();
  earn(3, x, y, 'notes');
  kiosk.note(x, y, 5);
}
function setForm(it, form) {
  if (form === 'grown' && it.type === 'pine' && it.lights) form = 'festive';      // a young pine already strung grows up a decorated one
  it.form = form; it.age = 0;
  if (it.type === 'pine' && form !== 'felled') it.uses = 0;
  if (it.type === 'fire' && form === 'ring') it.uses = 0;
  if (form === 'post') it.out = !lampsDue(time);
  applyLook(it);
  if (!still) it.born = clock;                            // a little pop as it changes
  burst(it.x, it.y, it.flat ? 0 : 5);
  discover(it);
}
// An ancient pine drops a seed now and then; if it lands somewhere free, a wild sapling comes up beside it.
// Seedlings land close in, under the old tree's reach, so they never have the room to turn ancient themselves:
// each old pine gathers a small grove of up to three and the forest does not run away with the clearing.
function sow(it) {
  if (counts.pine >= cap('pine') || world.count(it, 'tree', 20) >= 3) return false;
  const a = rand() * 6.283, d = 13 + rand() * 4, x = Math.round(it.x + Math.cos(a) * d), y = Math.round(it.y + Math.sin(a) * d * 0.6);
  if (!canPlace('pine', x, y) || pathG[cellOf(x, y)]) return false;
  makeItem('pine', x, y, seedN++, still ? -9 : clock);
  counts.pine++;                                         // another seed may fall before changed() recounts at the end of this tick
  if (!seen.seed) { seen.seed = true; say('A seedling has come up on its own, near the old pine.', 6000); }
  return true;
}
function lifeTick(step) {
  let any = false;
  for (const it of items.slice()) {
    it.age += step; it.idle += step;
    if (it.by || it.fall) continue;                       // somebody is busy with it
    const next = LIFE[it.type].forms[it.form].next;
    if (next) for (const n of next) {
      if (it.age < (n.after || 0) || (n.when && !n.when(it, world))) continue;
      setForm(it, n.to); any = true;
      break;
    }
    if (it.type === 'woodpile' && it.uses > 0 && rand() < step / LIFE_SPEED / 75) setWood(it, it.uses - 1);      // the stove gets through it
    if ((it.form === 'opened' && it.age > 80) || (it.type === 'fort' && it.form === 'ruin' && it.age > 160)) { it.dead = true; items.splice(items.indexOf(it), 1); any = true; }
    if (it.form === 'ancient' && rand() < 0.004 * step / 2 && sow(it)) any = true;
  }
  if (any) changed();
}
// A hard frost. About one night in three, towards morning, the well freezes over, however much it is used (one left
// alone long enough freezes anyway: src/life.js). Whoever comes for water first finds it so: they break it open, or
// where there is a bakery they go for the kettle (`thaw` in src/folk.js); or you knock it open before they come.
let frostOn = -1;
function frost(force) {
  if (!force) {
    if (time < 4.6 || time > 6 || frostOn === sky.day) return;
    frostOn = sky.day;
    if (sky.day < 1 || hash2(worldN + 13, sky.day) > 0.32 || sky.storm > 0.3) return;
  }
  let n = 0;
  for (const it of items) if (it.type === 'well' && it.form !== 'frozen' && !it.by) { it.was = it.form; setForm(it, 'frozen'); it.idle = 99; n++; }
  if (!n) return;
  changed(); dirty = true;
  if (cabins.length) jot(3, 'A hard frost in the night. The well froze over.');
}
// open again, and what it was before the frost
function openWell(it) {
  const to = it.was && it.was !== 'frozen' ? it.was : it.uses >= 4 ? 'roofed' : 'new';
  it.was = null; it.idle = 0; it.knocks = 0;
  setForm(it, to); changed(); dirty = true;
}

function onLand(type, x, y) {
  const s = SPEC[type], cy = y + s.cy;
  return owned(x - s.rx, cy) && owned(x + s.rx, cy) && owned(x, cy - s.ry) && owned(x, cy + s.ry);
}
// How steep the ground under a thing may be, rise over run, where the land has a shape (src/land.js). Whatever has walls,
// holds water or is laid level wants level ground; a tree, a rock, a lantern or a snowman stands anywhere.
const LEVEL = { cabin: 0.2, hall: 0.2, sauna: 0.2, barn: 0.2, bakery: 0.2, smithy: 0.2, store: 0.2, inn: 0.2, square: 0.12, pond: 0.12, belfry: 0.2, well: 0.2, hill: 0.3, fire: 0.2, fort: 0.25, woodpile: 0.3, board: 0.3, yule: 0.3 };
const ICE_LEVEL = LEVEL.pond, STEEP = { cabin: 'A house wants level ground. It is too steep just there.', pond: 'Ice wants level ground.', well: 'A well wants level ground.', hill: 'A hill wants leveller ground to stand on.' };
const tooSteep = (type, x, y) => LEVEL[type] !== undefined && land.slopeIn(x, y + SPEC[type].cy, SPEC[type].rx, SPEC[type].ry) > LEVEL[type];
function canPlace(type, x, y, but) {
  if (!onLand(type, x, y) || tooSteep(type, x, y)) return false;
  const s = SPEC[type];
  for (const it of items) {
    if (it === but || it.type === 'pond') continue;        // (ice is asked about by its shape, below)
    const o = SPEC[it.type];
    const dx = (x - it.x) / (s.rx + o.rx), dy = (y + s.cy - it.y - o.cy) / (s.ry + o.ry);
    if (dx * dx + dy * dy < 1) return false;
  }
  return type === 'pond' ? !iceIn(x, y, s.rx + 6, s.ry + 4) : !iceIn(x, y + s.cy, s.rx + 4, s.ry + 2);      // a round pond is put down clear of other ice; anything else, just off the bank
}
// Is there any ice inside an oval of ground?
function iceIn(x, y, rx, ry) {
  for (let r = Math.max(0, Math.floor((y - ry) / PC)); r <= Math.min(PGH - 1, Math.floor((y + ry) / PC)); r++)
    for (let c = Math.max(0, Math.floor((x - rx) / PC)); c <= Math.min(PGW - 1, Math.floor((x + rx) / PC)); c++)
      if (ice.F[r * PGW + c] && ((c * PC + 1 - x) / rx) ** 2 + ((r * PC + 1 - y) / ry) ** 2 < 1) return true;
  return false;
}
/* Ice. After anything has been painted, dug out or put down: which sheet is which pond (src/ice.js), and then
   everything that follows from where the ice is. Says which ponds are new. */
function iceSync() {
  const { made } = ice.sync();
  for (const p of items) if (p.type === 'pond' && p.form === 'hockey' && !p.ice.span) { p.form = 'rink'; p.age = 0; p.puck = null; applyLook(p); }      // no room for the goals any more
  changed();
  candles.sync();
  return made;
}
function newPond(p) {
  putDown('pond');
  Snd.place('pond', pan(p.x));
  if (items.length > best) { best = items.length; if (best <= FIRST_PAID) earn(1, p.x, p.y - 6, 'placing'); }
}
// One stroke of the Pond tool from one spot to the next, or of the shovel through ice. True if anything changed.
// Ice goes on open snow of yours: not over a path, a hill or the spring, not on a slope, and round whatever stands there
// (so a tree may be left on an island).
function strokeIce(fx, fy, x, y, erase) {
  const R0 = BRUSH[0] * 1.3 + 4, near = erase ? [] : items.filter(it => it.type !== 'pond' && Math.abs(it.x - (fx + x) / 2) < Math.abs(x - fx) / 2 + R0 + SPEC[it.type].rx && Math.abs(it.y + SPEC[it.type].cy - (fy + y) / 2) < Math.abs(y - fy) / 2 + R0 + SPEC[it.type].ry);
  const ok = (px, py) => {
    const gi = cellOf(px, py);
    if (!owned(px, py) || pathG[gi] || (blockG[gi] && blockG[gi] !== 2) || land.steep[gi] > ICE_LEVEL) return false;
    for (const it of near) { const s = SPEC[it.type]; if (((px - it.x) / (s.rx + 2)) ** 2 + ((py - it.y - s.cy) / (s.ry + 1.5)) ** 2 < 1) return false; }
    return true;
  };
  if (!ice.paint(fx, fy, x, y, erase, ok, erase ? 0 : iceCap() - ice.cells())) return false;
  const made = iceSync();
  for (const p of made) if (!erase) newPond(p);
  const now = performance.now();
  if (!made.length && now - lastScuff > 110) { lastScuff = now; if (erase) Snd.remove(pan(x)); else Snd.place('path', pan(x)); }
  return true;
}
// One of the old round ponds, put down whole: what Watch does, which does not paint, and the scripts in tools/.
function stampPond(x, y, quiet) {
  if (counts.pond >= cap('pond') || ice.cells() + POND_CELLS > iceCap()) { if (!quiet) { Snd.nope(); say(ICE_FULL); } return false; }
  if (!canPlace('pond', x, y)) { if (!quiet) { Snd.nope(); if (!onLand('pond', x, y)) say('That is past your stakes. A signpost out there sells more land.'); else if (tooSteep('pond', x, y)) say(STEEP.pond); } return false; }
  ice.stamp(x, y, seedN);
  for (const p of iceSync()) newPond(p);
  return true;
}
function burst(x, y, n, colour) {
  if (still) return;
  for (let i = 0; i < n; i++) bits.push({ c: colour, x: x + (rand() - 0.5) * 8, y: y - 1, vx: (rand() - 0.5) * 26, vy: -14 - rand() * 22, end: y + rand() * 2 });
}
function tryPlace(x, y, quiet, type = tool, style) {
  x = Math.round(x); y = Math.round(y);
  if (type === 'pond') return stampPond(x, y, quiet);
  if (counts[type] >= cap(type)) {
    if (!quiet) {
      Snd.nope();
      const n = cap(type), amount = (COUNT[n] || n) + ' ' + NAME[type].toLowerCase() + (n > 1 ? 's' : '');
      if (n < SPEC[type].max) say('This much land has room for ' + amount + '. More land, more room.');
      else if (['cabin', 'pine', 'oak', 'rock'].includes(type)) say('The whole village has room for ' + amount + '.');
      else say('The clearing has no room for more of those.');
    }
    return false;
  }
  if (!canPlace(type, x, y)) {
    if (!quiet) { Snd.nope(); if (!onLand(type, x, y)) say('That is past your stakes. A signpost out there sells more land.'); else if (STEEP[type] && tooSteep(type, x, y)) say(STEEP[type]); }
    return false;
  }
  const first = type === 'cabin' && counts.cabin === 0;
  style ??= wild(type, seedN);
  const it = makeItem(type, x, y, seedN, still ? -9 : clock, undefined, 0, 0, style === undefined ? undefined : { style });
  seedN++;
  if (first) say('Smoke from the chimney. Someone has moved in.');
  putDown(type);
  burst(x, y, it.flat ? 0 : it.type === 'cabin' ? 14 : 6);
  Snd.place(it.type, pan(x));
  if (type === 'pine' && !memory.score) {
    memory.plant(pan(x));
    if (memory.score) {
      Snd.waltz();
      say('The pines have a tune of their own. It’s in the diary.', 6500);
    }
  }
  // a snowflake each for the first few things, to get a new clearing going; after that it is the life they bring that pays.
  // Counted against the clearing's fullest so far, so digging up and replanting earns nothing.
  if (items.length > best) { best = items.length; if (best <= FIRST_PAID) earn(1, x, y - (it.flat ? 6 : it.ay + 4), 'placing'); }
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
  for (const p of springs) if (springD(p, x, y) < 1.1) return p;
  for (const p of hills) if (onHill(p, x, y)) return p;
  return null;
}
function removeItem(it) {
  if (it.type === 'pond') { ice.clear(it); Snd.remove(pan(it.x)); iceSync(); return; }      // a pond goes with its ice
  it.dead = true;
  trust.remove(it);
  items.splice(items.indexOf(it), 1);
  if (it.type === 'cabin') folk.leave(it);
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
  jot(3, 'The clearing grew to ' + nClaimed + ' plots.', 'land');
  hud();
}
// Pay for a kind of thing, if there is the money. True if it is yours now.
function unlock(t) {
  if (flakes < COST[t]) return false;
  flakes -= COST[t]; unlocked.add(t); dirty = true;
  Snd.arrive();
  say(NAME[t] + ' unlocked.');
  return true;
}
function chooseTool(t) {
  if (t in COST && !unlocked.has(t)) {
    if (!unlock(t)) { Snd.nope(); say('The ' + NAME[t].toLowerCase() + ' costs ' + COST[t] + ' snowflakes. You have ' + flakes + '.'); return; }
  } else Snd.tick();
  tool = t; ghost = null; stringing = null;
  setCursor();
  hud();
  showKinds();
}
// The row of kinds above the tray, for the tool in hand if it has any: a picture of each, and for the trees and the
// houses "Any" first, which leaves it to chance as it always was. For the lights, "Off" last, which takes them down.
const kindsEl = $('kinds');
function kindPic(t, k) {
  if (t === 'lights') {
    const c = mk(16, 16), g = c.getContext('2d'), cols = LIGHT_SETS[k];
    for (let x = 0; x < 16; x++) { const y = 4 + Math.round(Math.sin(x / 15 * Math.PI) * 4); R(g, x, y, 1, 1, '#8f9bb8'); if (x % 3 === 1) R(g, x, y + 1, 1, 2, cols[((x - 1) / 3) % cols.length]); }
    c.style.width = c.style.height = '32px';
    return c;
  }
  if (t === 'cabin') {                                   // half size, which is a pixel for a pixel on most screens now
    const L = look('cabin', 'settled', 7, 0, k), c = mk(68, 68), g = c.getContext('2d');
    g.drawImage(L.img, 2, 2);
    if (L.sails) g.drawImage(sails(0), 2 + L.sails[0] - SAIL_R, 2 + L.sails[1] - SAIL_R);
    c.style.width = c.style.height = '34px'; c.className = 'soft';
    return c;
  }
  const img = look(t, 'grown', 3, 0, k).img, c = mk(30, 36), g = c.getContext('2d');
  g.drawImage(img, (30 - img.width) >> 1, 36 - img.height);
  c.style.width = '30px'; c.style.height = '36px';
  return c;
}
function showKinds() {
  const list = KINDS[tool];
  kindsEl.hidden = !list || !unlocked.has(tool) || watching;
  if (kindsEl.hidden) return;
  if (kindsEl.dataset.of !== tool) {
    kindsEl.dataset.of = tool;
    kindsEl.textContent = '';
    kindsEl.setAttribute('aria-label', tool === 'lights' ? 'Which lights' : 'Which kind of ' + NAME[tool].toLowerCase());
    const any = { k: -1, name: tool === 'lights' ? 'Take them down' : 'Any kind', word: tool === 'lights' ? 'Off' : 'Any' }, each = list.map((name, k) => ({ k, name }));
    for (const o of tool === 'lights' ? [...each, any] : [any, ...each]) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'kind'; b.dataset.kind = o.k; b.title = o.name; b.setAttribute('aria-label', o.name);
      if (o.word) b.textContent = o.word; else b.appendChild(kindPic(tool, o.k));
      b.addEventListener('click', () => { kindOf[tool] = o.k; ghost = null; Snd.tick(); say(tool === 'lights' && o.k >= 0 ? o.name + ' lights.' : o.name + '.', 2500); showKinds(); });
      kindsEl.appendChild(b);
    }
  }
  for (const b of kindsEl.children) b.setAttribute('aria-pressed', String(+b.dataset.kind === kindOf[tool]));
}

/* ---------- lights: strung on things by hand, and hung from one thing to another ---------- */
// What the Lights tool will string: a pine past a sapling, any other tree past one, a house, and whatever the village
// has built with a roof on it. An item's `lights` is which colours it wears: one of LIGHT_SETS, counted from 1.
const canLight = it => !it.dead && !it.fall && (it.type === 'pine' ? ['young', 'grown', 'festive', 'ancient'].includes(it.form) : it.type === 'oak' ? it.form !== 'sapling' : it.type === 'cabin' || (!!WORKS[it.type] && it.form === 'built' && it.type !== 'square'));
const rgbOf = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
// the colour a set of bulbs throws on the snow, all told
function bulbGlow(set, k) { const cols = LIGHT_SETS[(set - 1) % LIGHT_SETS.length].map(rgbOf); return [0, 1, 2].map(i => cols.reduce((n, c) => n + c[i], 0) / cols.length * k); }
// Put a set of lights on something (0 takes them down). A grown pine with lights on it is a decorated pine, whoever
// did the decorating, so that is the form it takes, and it goes back to a plain one when they come off.
function lightUp(it, set, neighbours = false) {
  if (!canLight(it)) return false;
  if (neighbours && (it.lights || it.bare || it.form === 'festive')) return false;
  const pine = it.type === 'pine';
  if (!set && !it.lights && !(pine && it.form === 'festive')) return false;      // nothing to take down
  it.lights = set;
  it.bare = !set;
  hungNow(it, !!set && !neighbours);
  if (pine && set && it.form === 'grown') setForm(it, 'festive');
  else if (pine && !set && it.form === 'festive') setForm(it, 'grown');
  else { applyLook(it); if (!still) it.shake = clock; }
  Snd.bead(pan(it.x), set ? set - 1 : 4);
  changed();
  return true;
}
// Where a string ties on to something, on the side toward tx: a point in the world, or null if it will not hold one.
// A tree holds it part way up, a lantern by its top, a building at the corner of its eaves.
function hook(it, tx) {
  if (it.dead || it.fall || it.away) return null;
  if (it.type === 'pine') return ['grown', 'festive', 'ancient', 'snag'].includes(it.form) ? { x: it.x, y: it.y - Math.round(it.h * 0.58) } : null;
  if (it.type === 'oak') return it.form === 'sapling' || it.form === 'young' ? null : { x: it.x, y: it.y - 17 };
  if (it.type === 'lantern') return { x: it.x + (it.lamps.length > 1 ? (tx < it.x ? -3 : 3) : 0), y: it.y - it.ay + 1 };
  if (it.hang) { const [dx, dy] = it.hang[tx < it.x ? 0 : 1]; return { x: it.x + dx, y: it.y + dy }; }
  if (WORKS[it.type] && it.form === 'built' && it.type !== 'square') return it.box ? { x: it.x + it.box.dx + (tx < it.x ? 0 : it.box.w - 1), y: it.y - it.box.h - 1 } : { x: it.x + (tx < it.x ? -9 : 9), y: it.y - 35 };
  return null;
}
const STRING_MAX = 150, STRINGS_MAX = 60;                // how far one will reach, and how many there may be
// Work out where a string hangs and draw it: a wire with a sag in it, and a bulb every few pixels. It is drawn with
// everything else that stands on the snow, as far forward as the nearer of its two ends. False once either end has gone.
function strand(s) {
  const A0 = hook(s.a, s.b.x), B0 = hook(s.b, s.a.x);
  if (!A0 || !B0) return false;
  const [A, B] = A0.x <= B0.x ? [A0, B0] : [B0, A0], key = [A.x, A.y, B.x, B.y, s.set, Math.max(s.a.y, s.b.y)].join();
  if (s.key === key) return true;
  const len = Math.hypot(B.x - A.x, B.y - A.y), sag = Math.round(Math.min(10, 2 + len * 0.07)), top = Math.min(A.y, B.y), w = B.x - A.x + 1, h = Math.abs(B.y - A.y) + sag + (s.paper ? 9 : s.ribbon ? 7 : 3);
  const img = mk(w, h), g = img.getContext('2d'), cols = LIGHT_SETS[(s.set - 1) % LIGHT_SETS.length], glow = [], n = Math.ceil(len * 1.5);
  let lx = -9, ly = -9, k = 0, run = 0;
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = Math.round((B.x - A.x) * t), y = Math.round(A.y + (B.y - A.y) * t + Math.sin(t * Math.PI) * sag) - top;
    if (x === lx && y === ly) continue;
    lx = x; ly = y;
    if (s.ribbon) {
      R(g, x, y, 1, x % 3 ? 2 : 3, '#244f44');
      R(g, x, y - (x % 4 ? 0 : 1), 1, 1, x % 4 ? '#478164' : '#e2eced');
    } else R(g, x, y, 1, 1, '#454a60');
    if (++run % 4 === 2 && i > 1 && i < n - 1) { R(g, x, y + 1, 1, 1, cols[k % cols.length]); glow.push([x, y + 1, cols[k % cols.length], 0, k++]); }
  }
  if (s.ribbon) {
    const x = w >> 1, y = Math.round((A.y + B.y) / 2) - top + sag;
    const name = who => NAMES[who % NAMES.length];
    s.details = [];
    if (s.makers) s.details.push([A.x + x, top + y + 1, s.makers.map(name).join(' and ') + ' tied this bow.']);
    for (const side of [-1,1]) {
      R(g, x + side * 2 - 1, y - 1, 3, 3, '#a13238');
      R(g, x + side * 2, y, 1, 1, '#fa7762');
      R(g, x + side, y + 2, 1, 2, '#ce443c');
      R(g, x + side * 2, y + 4, 1, 1, '#9a3036');
    }
    R(g, x, y, 1, 2, '#ffd57c');
    glow.push([x, y, '#ffd57c', 0, k++]);
    if (s.paper) for (const i of [0,1]) {
      const t = i ? .75 : .25, u = Math.round((w - 1) * t);
      const v = Math.round(A.y + (B.y - A.y) * t + Math.sin(t * Math.PI) * sag) - top + 5;
      const colour = LIGHT_SETS[s.paper.set - 1][i];
      const { by, from, to } = s.paper;
      s.details.push([A.x + u, top + v, name(by) + ' folded these stars for ' + name(to) + ' in ' + name(from) + '’s colours.']);
      R(g, u, v - 4, 1, 3, '#b08b54');
      R(g, u, v - 3, 1, 4, colour);
      R(g, u - 2, v - 1, 5, 1, colour);
      R(g, u - 1, v, 3, 1, colour);
      for (const dx of [-1,1]) R(g, u + dx, v + 1, 1, 1, colour);
      for (const dx of [-1,1]) glow.push([u + dx, v - 1, colour, 0, k]);
      glow.push([u, v, '#fff4d6', 0, k++]);
    }
  }
  const base = Math.max(s.a.y, s.b.y);
  Object.assign(s, { key, type: 'string', x: A.x, y: base, z: 0, ax: 0, ay: base - top, img, imgF: null, glow, small: false, sh: false, box: null, born: -9, mx: (A.x + B.x) / 2, my: (s.a.y + s.b.y) / 2 });
  return true;
}
// Hang a string between two things, or change the colours of the one that is there. Says why not, if not.
function hang(a, b, set, makers) {
  const A = a !== b && hook(a, b.x), B = A && hook(b, a.x);
  if (!A || !B) return 'A string wants something at each end: a tree, a lantern or a building.';
  if (Math.hypot(A.x - B.x, A.y - B.y) > STRING_MAX) return 'That is too far for one string.';
  if (Math.abs(A.x - B.x) < 6) return 'Those two are too close to hang anything between.';
  const old = strings.find(s => (s.a === a && s.b === b) || (s.a === b && s.b === a));
  if (makers && (old || a.bare || b.bare || unstrung(a, b) || strings.some(s => s.a === a || s.b === a || s.a === b || s.b === b))) return 'Someone got there first.';
  if (old) { old.set = set; old.key = ''; delete old.makers; hungNow(old, true); }
  else if (strings.length >= STRINGS_MAX) return 'That is all the string there is.';
  else strings.push(hungNow({ a, b, set, makers, ribbon: !!makers }, !makers));
  bareSpans = bareSpans.filter(([l,r]) => !(l === a && r === b || l === b && r === a));
  Snd.bead(pan((A.x + B.x) / 2), set - 1);
  changed();
  return '';
}
function unhang(s) {
  bareSpans.push([s.a, s.b]);
  strings.splice(strings.indexOf(s), 1); Snd.remove(pan(s.mx)); changed(); dirty = true;
}
// What the Lights tool would take hold of at a spot: the nearest thing forward whose picture is within a pixel or two.
function lightAt(x, y) {
  let hit = null;
  for (const o of items) {
    if (o.flat || o.away || (hit && o.y <= hit.y) || !(canLight(o) || hook(o, x))) continue;
    let on = false;
    for (let dy = -2; dy <= 2 && !on; dy++) for (let dx = -2; dx <= 2 && !on; dx++) on = solidAt(o, x + dx, y + dy);      // (every pixel: a lantern's post is one wide)
    if (on) hit = o;
  }
  return hit;
}
function stringAt(x, y) {
  for (const s of strings) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (solidAt(s, x + dx, y + dy)) return s;
  return null;
}
// Keep the rest of the wire free for building and painting underneath it.
function ribbonStory(x, y) {
  for (const s of strings) if (s.details) for (const [u, v, text] of s.details)
    if (Math.abs(x - u) <= 3 && Math.abs(y - v) <= 3) return text;
}
// The Lights tool in hand: a press takes hold of something, and letting go either strings that thing (it never moved)
// or hangs a string from it to whatever the pointer has reached.
let stringing = null;
function endString() {
  const g = stringing;
  stringing = null;
  if (!g) return;
  const set = kindOf.lights + 1, to = g.far ? lightAt(wx(), wy()) : g.from;
  if (to === g.from) {
    if (!canLight(to)) { Snd.nope(); say('That has a light of its own. Drag from it to a tree or a house to hang a string between them.'); return; }
    const on = !set || to.lights === set ? 0 : set;                              // the same colours again takes them down
    if (lightUp(to, on)) say(on ? LIGHT_NAMES[on - 1] + ' lights.' : 'The lights come down.', 2500); else Snd.nope();
    return;
  }
  const old = to && strings.find(s => (s.a === g.from && s.b === to) || (s.a === to && s.b === g.from));
  if (!set) { if (old) { unhang(old); say('The string comes down.', 2500); } else Snd.nope(); return; }
  const why = to ? hang(g.from, to, set) : 'A string wants something at each end: a tree, a lantern or a building.';
  if (why) { Snd.nope(); say(why); } else say('A string of lights.', 2500);
}

/* They saw the lights. Something strung by hand is news until somebody has said who must have done it: `hung` is when
   it went up (the day, and how far through it), on the item or the string, and saved. Until then whoever walks past
   stops once and looks up, children always and grown-ups now and then (`lightsTick`; folk.js holds them there while
   `v.gaze` runs down). That evening, or the next, one person goes and stands under the newest and makes their guess
   (`tellLights` in folk.js, through `news` and `toldLights`), and that is the end of it. */
const HUNG_WAIT = 0.1, HUNG_KEEP = 2.2;                  // days: before anybody says anything, and before it stops being news
const dayNow = () => sky.day + time / 24;
function hungNow(l, yes) { if (yes) l.hung = Math.round(dayNow() * 100) / 100; else delete l.hung; l.saw = null; l.seen = false; dirty = true; return l; }
const newLights = () => [...items.filter(i => i.hung !== undefined && i.lights), ...strings.filter(s => s.hung !== undefined && s.img)];
// where one is looked at from: in front of it, and this far to either side
const lightSpot = l => l.type === 'string' ? { x: l.mx, y: Math.max(l.a.y, l.b.y), rx: l.img.width / 2 + 8 } : { x: l.x, y: l.y, rx: (l.box ? l.box.w / 2 : l.hw || 8) + 16 };
function news() {
  const now = dayNow();
  let best = null;
  for (const l of newLights()) if (now - l.hung > HUNG_WAIT && (!best || l.hung > best.hung)) best = l;
  return best && { ...lightSpot(best), l: best };
}
const GAZE = { kid: ['Ooh!', 'Lights!', 'Look at that!'], grown: ['Well, now.', 'Those are new.', 'Who did that?'] };
let gazeT = 0;
function lightsTick(dt) {
  if ((gazeT -= dt) > 0) return;
  gazeT = 0.3;
  const now = dayNow();
  for (const l of newLights()) {
    if (now - l.hung > HUNG_KEEP || now < l.hung - 0.02) { hungNow(l, false); continue; }
    const p = lightSpot(l);
    for (const v of people) {
      if (!folk.mayStop(v) || clock < (v.gazed || 0) || Math.abs(v.x - p.x) > p.rx || v.y < p.y - 5 || v.y > p.y + 24) continue;
      if (!l.saw) l.saw = new WeakSet();
      if (l.saw.has(v)) continue;
      l.saw.add(v);
      if (!v.kid && rand() > 0.4) continue;
      v.gaze = watching ? 3.8 : 2.7; v.gazeAt = p; v.gazed = clock + 30;
      const words = called(v) + ' has stopped to look at the lights.';
      if (!found.has('moment:gaze')) moment('gaze', v.x, v.y - 16, words, v);
      else if (!l.seen) { say(words, 3500); kiosk.note(v.x, v.y - 10, 6); }
      if (!l.seen) speak(v, GAZE[v.kid ? 'kid' : 'grown'][Math.floor(rand() * 3)], 2.2, 0.3);      // (the first to see it says so)
      l.seen = true;
    }
  }
  // A handmade bow stays interesting to a child long after the bulbs are old news.
  for (const v of people) {
    if (!v.kid || v.me[9] || v.at || v.carry || v.foe || clock < (v.gazed || 0) || !folk.mayStop(v)) continue;
    for (const s of strings) {
      if (!s.makers || Math.abs(v.x - s.mx) > 18 || v.y < s.my - 4 || v.y > s.my + 14 || !folk.notice(v, s)) continue;
      v.gaze = 2.8; v.gazeAt = { x: s.mx, y: s.my - 8 }; v.gazed = clock + 30;
      break;
    }
  }
}
// somebody has stood under them and made up their mind: said once, and everything up long enough is news no longer
function toldLights(v, n, g) {
  const now = dayNow(), words = called(v) + (g.who ? ' thinks ' + g.who + ' hung the lights.' : ' wonders who hung the lights.');
  for (const l of newLights()) if (now - l.hung > HUNG_WAIT) hungNow(l, false);
  v.bubble = 0;
  speak(v, g.say, 3.2);
  Snd.murmur(pan(v.x), v.who);
  if (!found.has('moment:whodunit')) moment('whodunit', v.x, v.y - 16, words); else { say(words, 5000); kiosk.note(n.x, n.y - 12, 6); }
  tell(5, g.who ? '% thought ' + g.who + ' hung the lights.' : '% wondered who hung the lights.', v);
}

/* Lending a hand. Three things the village does for itself can be done for it, with a touch: a street lamp not yet
   lit at dusk, a bird table nobody has filled this half of the day, a well that has frozen over. `handFor` says what
   a touch on something would do (for the walker's button, and the day's line); `touch` does it and marks the thing
   `yours`; and whoever comes to do it next finds it done, and says so (`done`, from the jobs in folk.js). */
function handFor(it) {
  if (it.dead) return '';
  if (it.type === 'lantern') return it.form === 'post' && it.out && (time >= 16.1 || time < 7.6) ? 'Light the lamp' : '';
  if (it.type === 'feeder') return it.form === 'bare' || (it.form !== 'capped' && it.fedAt !== folk.feedTime() && time > 7.3 && time < 15.6) ? 'Fill the bird table' : '';
  if (it.type === 'well') return it.form === 'frozen' ? 'Break the ice' : '';
  return '';
}
const DONE = {
  lamp: [['Lit already!', 'Somebody has been round.', 'That saves me a match.'], ' found the lamp already lit.'],
  lamps: [['Every one of them!', 'All lit. Well, well.'], ' found every lamp already lit.'],
  table: [['Somebody has fed them.', 'Full already!', 'The birds have a friend.'], ' found the bird table already filled.'],
  well: [['Somebody broke the ice.', 'Open already. Good.'], ' found the well already open.']
};
function done(v, what, it) {
  const [list, line] = DONE[what], words = called(v) + line;
  speak(v, list[Math.floor(rand() * list.length)], 2.8);
  Snd.murmur(pan(v.x), v.who);
  if (!found.has('moment:already')) moment('already', it.x, it.y - 20, words); else { say(words, 4500); kiosk.note(it.x, it.y - 12, 5); }
  tell(4, '%' + line, v);
}

/* ---------- the diary: a line for each day, and what each person is remembered for ---------- */
// The village keeps a diary: a line a day, saved with the world, and read on the second page of the field notes.
// Whatever happens that might be worth the line is offered with a weight (`jot`), and the day keeps the weightiest,
// or the two weightiest where the second would have been worth a day to itself (`SECOND`). What was put down is the
// line only for a day with nothing else in it, and a day with nothing at all gets the weather. As the village goes to
// bed the day's line is said, once. A `%` in the words stands for whoever did it (`tell`), and a line that begins
// with them is also what they are remembered for: the history when you point at somebody (`whoNow`; src/folk.js keeps
// it with the house they live in: `did`, `past`).
// What things are worth: 9 something built, midwinter, the first to move in; 8 a household, a calling; 7 a thing dug
// up; 6 the first time of anything; 5 a plot paced out, a notice answered, a rare night; 4 a storm, a thing found
// done; 3 a market, a dance, the sleigh, a new form in the notes, more land; 2 what was put down; 1 the weather.
const SECOND = 5, DIARY_MAX = 240, BEDTIME = 21.5;
let diaryStale = true, diarySaid = -1, offeredOn = -1, skies = { d: -1 };
const offered = new Set();
const dayWeight = e => Math.max(...e.slice(1).map(g => g[0]));
const diaryLine = e => 'Day ' + (e[0] + 1) + '. ' + e.slice(1).map(g => g[1]).join(' ');
const todays = () => { const e = diary[diary.length - 1]; return e && e[0] === sky.day ? e : null; };
const listed = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0];      // "Maren, Ilo and Tove"
// (`key`: a line that is written again as the day goes on, in place of the one before with that key)
function jot(w, text, key) {
  if (closing || !text) return;
  if (offeredOn !== sky.day) { offeredOn = sky.day; offered.clear(); }
  if (offered.has(text)) return;                          // (some of these are offered every frame while they last)
  offered.add(text);
  let e = todays();
  if (!e) {
    diary.push(e = [sky.day]);
    // an old diary loses its quietest days first, and never any of the last forty
    while (diary.length > DIARY_MAX) { let k = 0; for (let i = 1; i < diary.length - 40; i++) if (dayWeight(diary[i]) < dayWeight(diary[k])) k = i; diary.splice(k, 1); }
  }
  const got = e.slice(1), same = key && got.find(g => g[2] === key);
  if (got.some(g => g[1] === text)) return;
  if (same) { same[1] = text; same[0] = Math.max(same[0], w); }
  else {
    got.push(key ? [w, text, key] : [w, text]);
    // one thing, or two if both are worth a line; and of two alike, the one that came first
    while (got.length > 2 || (got.length > 1 && got.some(g => g[0] < SECOND))) { let k = 0; for (let i = 1; i < got.length; i++) if (got[i][0] <= got[k][0]) k = i; got.splice(k, 1); }
  }
  e.length = 1; e.push(...got);
  dirty = true; diaryStale = true;
}
// A line about somebody, or about two people: "% drew the first water from the well."
function tell(w, text, who) {
  if (text.includes('%')) {
    const vs = !who ? [] : Array.isArray(who) ? who : [who];
    if (vs.length === 1 && text.startsWith('% ')) folk.did(vs[0], text.slice(2, -1), w);
    text = text.replace('%', vs.length ? listed(vs.map(v => v.name)) : 'Somebody');
  }
  jot(w, text);
}
// what has gone in today, the most of anything first: "New today: five pines, an oak and a pond."
function putDown(type) {
  if (put.d !== sky.day) put = { d: sky.day, n: {} };
  put.n[type] = (put.n[type] || 0) + 1;
  const all = Object.entries(put.n).sort((a, b) => b[1] - a[1]);
  const list = all.slice(0, 3).map(([t, n]) => { const name = NAME[t].toLowerCase(); return n > 1 ? (COUNT[n] || n) + ' ' + (t === 'snowman' ? 'snowmen' : name + 's') : (t === 'oak' ? 'an ' : 'a ') + name; });
  if (all.length > 3) list.push('more');
  jot(2, 'New today: ' + listed(list) + '.', 'put');
}
// who has come to live in a house (from folk.js, as they arrive): the first of all, somebody in a new house, or company for whoever was there
function movedIn(c, vs, old) {
  const first = vs.some(v => v.who === 0), house = STYLE_NAMES[c.style] ? 'the ' + STYLE_NAMES[c.style].toLowerCase() : 'a new house';
  const names = listed(vs.map(v => v.name));
  for (const v of vs) folk.did(v, old ? 'came to live with ' + old.name : 'moved into ' + house, 6);
  if (old) jot(7, names + ' came to live with ' + old.name + '.');
  else jot(first ? 9 : 8, names + ' moved into ' + house + (first ? ': the first to live here.' : '.'));
}
const QUIET = {
  clear: ['A clear, cold day.', 'A bright day, and a hard frost.', 'Blue shadows on the snow all day.'], flurry: ['A few flakes, on and off.', 'Grey, with a little snow in the air.'],
  snow: ['It snowed most of the day.', 'Snow, steadily, all day.'], blizzard: ['It blew all day. Nobody went far.'], mist: ['Mist, and not much to be seen.']
};
// Every couple of seconds: keep count of the weather, and at bedtime say the day's line (the weather, if there is no other).
function diaryTick() {
  if (skies.d !== sky.day) skies = { d: sky.day };
  skies[sky.kind] = (skies[sky.kind] || 0) + 1;
  if (time < BEDTIME || time > 23.9 || diarySaid === sky.day) return;
  if (!todays() && diary.length && cabins.length) {
    const kind = Object.keys(QUIET).reduce((a, k) => (skies[k] || 0) > (skies[a] || 0) ? k : a), list = QUIET[kind];
    jot(1, list[Math.min(list.length - 1, Math.floor(hash2(worldN, sky.day) * list.length))]);
  }
  if (performance.now() < sayUntil) return;               // (something is being said: after it, then)
  diarySaid = sky.day;
  const e = todays();
  if (e && (watching || dayWeight(e) >= 3)) say(diaryLine(e), 9000);
}
// Who somebody is, in a line: "Kaisa the baker, fetching water. Lit the lamps yesterday." (`fresh`: the last of it only
// while it is news, for Watch). A favourite fills the gap between news. A greeting still gives their history.
function whoNow(v, fresh) {
  const love = v.me && favourite(v);
  const h = v.me && (folk.past(v, fresh || !!love) || (love ? 'loves ' + pleasures[love][0] : ''));
  return called(v) + (v.doing ? ', ' + v.doing : '') + '.' + (h ? ' ' + h[0].toUpperCase() + h.slice(1) + '.' : '');
}
// and when it is them you have touched: "Kaisa the baker, who lit the lamps yesterday."
function whoIs(v) { const h = v.me ? folk.past(v) : ''; return called(v) + (h ? ', who ' + h : '') + '.'; }

/* ---------- saving ---------- */
// Which save this is, of the several there may be, is up to src/worlds.js.
let saveFails = false;
function save() {
  dirty = false;
  if (closing) return false;                               // a show starting over: its scene is gone, and must stay gone
  try {
    localStorage.setItem(Worlds.key, JSON.stringify({
      memory: memory.keep(), grazing: wood.keep(), wildlife: trust.keep(), friends: friends.keep(), candles: candles.keep(),
      v: 1, flakes, best, seedN, housed, time, seen, world: worldN, land: landKind || undefined, plan: planKind || undefined, shown: Math.round(showFor) || undefined, sky: sky.keep(), wonders: wonders.keep(), sleigh: sleigh.keep(), unlocked: [...unlocked], claimed: [...claimed], posted, granted: [...granted], sent, diary, put: put.d === sky.day ? put : undefined, mid: { day: mid.day, done: mid.done, last: mid.last || undefined, spent: mid.spent || undefined },
      // (a cabin adds which design it is and who lives there; a tree its kind, if one was chosen; anything, the lights strung on it, and when, while they are news)
      items: items.map(i => [i.type, i.x, i.y, i.seed, i.form, Math.round(i.age), i.uses, ...(i.type === 'cabin' ? [{ style: i.style, folk: i.folk, toys: i.toys, lights: i.lights || undefined, hung: i.hung }] : i.style !== undefined || i.lights ? [{ style: i.style, lights: i.lights || undefined, hung: i.hung }] : [])]), found: [...found],
      bare: items.flatMap((it, i) => it.bare ? [i] : []),
      bareSpans: bareSpans.map(([a,b]) => [items.indexOf(a), items.indexOf(b)]),
      strings: strings.map(s => [items.indexOf(s.a), items.indexOf(s.b), s.set, ...(s.ribbon ? [s.hung, 1, s.makers, s.paper] : s.hung === undefined ? [] : [s.hung])]),
      paths2: Array.from(pathF.keys()).filter(i => pathF[i]),
      ice: ice.keep(),                                     // the painted ice, as runs of cells (each pond in `items` is the sheet under it)
      // trails: cells worn enough to matter, each as cell * 32 + how worn (0 to 31)
      drift: nearCells.filter(i => drift[i] > 0.05).map(i => i * 8 + Math.round(drift[i] * 7)),
      wear: Array.from(wear.keys()).filter(i => wear[i] >= 0.12).map(i => i * 32 + Math.round(wear[i] / 2 * 31))
    }));
    saveFails = false;
    return true;
  } catch (e) {                                            // storage is full or switched off; the game still plays
    if (!saveFails) say('This world cannot be saved: the browser has no room for it.', 9000);
    saveFails = true;
    return false;
  }
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(Worlds.key));
    if (!d || d.v !== 1 || d.claimed.length !== claimed.length) return false;
    flakes = d.flakes | 0; best = d.best | 0; seedN = d.seedN | 0 || 1; time = +d.time || 9.5;
    Object.assign(seen, d.seen);
    for (const t of d.unlocked) if (t in COST) unlocked.add(t);
    claimed.set(d.claimed);
    for (const k of d.found || []) found.add(k);
    // things saved before lifecycles existed come back full grown
    const got = [];                                        // each saved item, by where it was in the list (a string of lights names its two ends that way)
    for (const [type, x, y, seed, form, age, uses, extra] of d.items) if (SPEC[type]) {
      const it = makeItem(type, x, y, seed, -9, form || LIFE[type].legacy, age, uses, extra && (type === 'cabin' ? { style: extra.style, folk: extra.folk, toys: extra.toys, lights: extra.lights | 0 } : { style: extra.style, lights: extra.lights | 0 }));
      if (extra && extra.lights && +extra.hung) it.hung = +extra.hung;
      if (type === 'cabin' && it.folk) for (const [who] of it.folk) housed = Math.max(housed, who + 1);
      got.push(it);
    } else got.push(null);
    const residents = new Set(got.flatMap(i => i?.folk?.map(m => m[0]) || []));
    friends.restore(d.friends, residents);
    trust.restore(d.wildlife, residents, got);
    if (Array.isArray(d.bare)) for (const k of d.bare) if (Number.isInteger(k) && got[k]) got[k].bare = true;
    if (Array.isArray(d.bareSpans)) for (const pair of d.bareSpans) {
      if (!Array.isArray(pair) || pair.length !== 2 || !pair.every(i => Number.isInteger(i) && got[i])) continue;
      bareSpans.push(pair.map(i => got[i]));
    }
    for (const [a, b, set, hung, ribbon, makers, paper] of d.strings || []) if (got[a] && got[b] && got[a] !== got[b]) {
      const s = { a: got[a], b: got[b], set: set | 0 || 1, ribbon: ribbon === 1 };
      if (+hung) s.hung = +hung;
      readRibbon(s, makers, paper);
      strings.push(s);
    }
    // ice: as it was painted; or, in a scene from before ice was painted, each pond's old round shape, from its seed
    if (Array.isArray(d.ice)) ice.restore(d.ice); else for (const it of got) if (it && it.type === 'pond') ice.stamp(it.x, it.y, it.seed);
    for (const n of d.wear || []) { const i = (n / 32) | 0; if (i >= 0 && i < wear.length) setWear(i, (n & 31) / 31 * 2); }
    for (const i of d.paths2 || []) if (i >= 0 && i < pathF.length) pathF[i] = 1;
    for (const i of d.paths || []) {                       // paths saved on the old, coarser grid
      if (!(i >= 0 && i < pathG.length)) continue;
      const c = (i % GW) * 2, r = ((i / GW) | 0) * 2;
      pathF[r * PGW + c] = pathF[r * PGW + c + 1] = pathF[(r + 1) * PGW + c] = pathF[(r + 1) * PGW + c + 1] = 1;
    }
    if (d.world) worldN = d.world;
    wood.restore(d.grazing);
    memory.restore(d.memory, items.filter(it => it.type === 'pine').map(it => (it.x - 4 * CW) / (2 * CW)));
    candles.restore(d.candles, items);
    landKind = d.land | 0;                                 // (a scene from before the land had a shape is flat, as it was)
    planKind = d.plan | 0;                                 // (and one from before ways wound is built toward the ladder it was begun under)
    land.shape(worldN, landKind);                          // (before anything that asks where the ground is level: what is buried, for one)
    for (const k in d.posted || {}) if (WISH[k]) posted[k] = String(d.posted[k]);
    for (const k of d.granted || []) granted.add(k);
    for (const k in d.sent || {}) if (SEND[k]) sent[k] = d.sent[k] | 0;
    // (a scene from before there was a diary begins one at the next thing that happens)
    if (Array.isArray(d.diary)) diary = d.diary.filter(e => Array.isArray(e) && e.length > 1 && e.slice(1).every(g => Array.isArray(g) && typeof g[1] === 'string'));
    if (d.put && d.put.n) put = { d: d.put.d | 0, n: d.put.n };
    showFor = +d.shown || 0;
    sky.restore(d.sky); wonders.restore(d.wonders); sleigh.restore(d.sleigh);
    // (a scene from before there was a midwinter has one a few days off)
    if (d.mid) mid = { day: d.mid.day | 0, done: d.mid.done === undefined ? -1 : d.mid.done | 0, last: !!d.mid.last, spent: !!d.mid.spent }; else mid.day = Math.max(MID_FIRST, sky.day + 4);
    syncPathGrid();
    for (const n of d.drift || []) { const i = (n / 8) | 0; if (pathNear[i]) setDrift(i, (n & 7) / 7); }
    return true;
  } catch (e) { return false; }
}

/* ---------- getting around ---------- */
// Only cabins, and what the village has built, block the way; walking behind a tree just looks right.
const inWall = (w, x, y) => ((x - w.x) / w.wall[0]) ** 2 + ((y - w.y + w.wall[2]) / w.wall[1]) ** 2 < 1;
function blocked(x, y) {
  for (const w of works) if (w.wall && inWall(w, x, y)) return true;
  for (const c of cabins) {
    const dx = (x - c.x) / 33, dy = (y - (c.y - 8)) / 11;
    if (dx * dx + dy * dy < 1) return true;
  }
  for (const p of springs) if (springD(p, x, y) < 1.05) return true;
  return false;
}
// open snow: inside the world, with nothing built or growing on it, and not ice
const openSnow = (x, y) => x > 8 && y > 14 && x < WW - 8 && y < WH - 6 && !blockG[cellOf(x, y)] && !softG[cellOf(x, y)];
/* ---------- what the villagers can see and do (src/folk.js has the villagers themselves) ---------- */
function tread(m, ox, oy, k = 1) {
  const d = Math.hypot(m.x - ox, m.y - oy);
  if (!d) return;
  addWear(m.x, m.y, d * 0.15 * k * (m.kid ? 0.6 : 1));
  if (k < 1 || m.kid || (m.walked += d) < 3) return;
  m.walked = 0; m.foot = -m.foot;
  const gi = cellOf(m.x, m.y);
  if (!pathG[gi] || drift[gi] > 0.35) prints.push({ x: Math.round(m.x) + m.foot, y: Math.round(m.y), age: 0 });
  checkTrail(m.x, m.y);
}
function checkTrail(x, y) {
  if (wearAt(x, y) > 1.25) moment('trail', x, y - 12, 'A trail is wearing in where people keep walking.');
}
const onPath = (x, y, r) => world.path({ x, y, type: '' }, r);
// Skis leave a pair of lines, one either side of where the skier went. They last longer than footprints.
function skiTrack(m, ox, oy) {
  const dx = m.x - ox, dy = m.y - oy, x = Math.round(m.x), y = Math.round(m.y), gi = cellOf(x, y);
  if ((!dx && !dy) || (m.tkx === x && m.tky === y)) return;
  m.tkx = x; m.tky = y;
  if (blockG[gi] || (pathG[gi] && drift[gi] < 0.35)) return;
  const px = Math.abs(dx) > Math.abs(dy) ? 0 : 1, py = 1 - px;      // the pair lies across the way they are going
  m.tks = (m.tks || 0) + Math.hypot(dx, dy);
  const w = Math.round(Math.sin(m.tks / 8 + m.who) * 1.2 + Math.sin(m.tks / 23) * 1.3);      // and nobody skis a ruled line
  tracks.push({ x: x - px + px * w, y: y - py + py * w, age: 0 }, { x: x + px + px * w, y: y + py + py * w, age: 0 });
  if (tracks.length > 3000) tracks.splice(0, tracks.length - 3000);
}
// Somewhere in a cabin's yard for something its people want to make; null if there is no room.
function yardSpot(c, type) {
  if (counts[type] >= cap(type)) return null;
  const tries = [], dx = c.x + c.dx, flipIt = hash2(c.seed, 3) < 0.5 ? 1 : -1;
  if (type === 'woodpile') for (const [x, y] of [[46, 2], [-46, 2], [47, 9], [-47, 9], [48, -5], [-48, -5], [54, 4], [-54, 4], [40, 18], [-40, 18], [52, 22], [-52, 22]]) tries.push([c.x + x * flipIt, c.y + y]);
  else for (let k = 0; k < 40; k++) {
    const a = 0.25 + hash2(c.seed + (type === 'fire' ? 0 : seedN), k) * 2.64, r = (type === 'fire' ? 34 : 26) + k * 1.2;
    tries.push([Math.round(dx + Math.cos(a) * r * 1.15), Math.round(c.y + 14 + Math.sin(a) * r * 0.62)]);
  }
  for (const [x, y] of tries) {
    if (!canPlace(type, x, y) || blocked(x, y) || (type !== 'woodpile' && Math.abs(x - dx) < SPEC[type].rx + 6) || onPath(x, y - 1, type === 'snowman' ? 6 : 13)) continue;
    if (type === 'woodpile' && (!owned(x - 16, y) || blocked(x - 15, y + 1))) continue;
    if (type === 'fire' && items.some(o => o.type === 'pine' && Math.hypot(o.x - x, o.y - y) < 22)) continue;
    return { x, y };
  }
  return null;
}
function setWood(p, n) {
  p.uses = n;
  const form = n === 0 ? 'block' : n <= 4 ? 'few' : n <= 9 ? 'stack' : 'full';
  if (form !== p.form) setForm(p, form); else applyLook(p);
  dirty = true;
}
const sky = makeSky({
  hour: () => time, clock: () => clock, world: () => worldN, homes: () => cabins.length, night: () => time > 18.4 || time < 6.2,
  began(kind) {
    if (kind === 'blizzard') moment('storm', camX + LW / 2, camY + LH / 2, 'A blizzard is blowing in.');
    if (kind === 'mist') moment('mist', camX + LW / 2, camY + LH / 2, 'Mist has come down over the snow.');
  }
});
const memory = makeMemory({
  day: () => sky.day, clock: () => clock, world: () => worldN, name: who => NAMES[who % NAMES.length],
  changed(fresh) { dirty = true; if (fresh) diaryStale = true; }
});
Snd.listen(memory);
// the nearest bit of a pond's (or the spring's) edge
function bankOf(p, x, y, out) {
  if (p.type !== 'spring') return ice.bank(p, x, y, out);
  const [rx, ry, k] = [SRX, SRY, 1.3], th = Math.atan2((y - p.y) / ry, (x - p.x) / rx), rr = pondR(p.ph, th) * k;
  return { x: p.x + Math.cos(th) * rx * rr, y: p.y + Math.sin(th) * ry * rr };
}
function addMark(kind, x, y) { marks.push({ kind, x: Math.round(x), y: Math.round(y), age: 0 }); if (marks.length > 24) marks.shift(); }
const candles = iceLights({
  ice, owned, blocked, onPath, wearAt, items: () => items, ponds: () => ponds, world: () => worldN,
  clock: () => clock, hour: () => time, day: () => sky.day, storm: () => sky.storm,
  touched() { dirty = true; },
  gift(b) { Snd.bead(pan(b.x), 4); jot(7, 'You left an ice lantern for the skaters.'); say('A light of your own on the bank.'); }
});
const folk = makeFolk({
  candles, wild:trust,
  scraps(w,v) {
    if (hash2(w.seed,worldN+v.who) < .22) return;
    const x = w.x + w.stand[0], y = w.y + 7;
    if (owned(x,y) && !blocked(x,y) && !ice.at(x,y)) w.scraps = {x,y,at:clock,day:sky.day,who:v.who};
  },
  memory, friends, hook, canLight, wearAt, unstrung, strings: () => strings, lightsOpen: () => unlocked.has('lights'),
  decorate({ ends: [a,b], set }, v, o) { return b ? !hang(a, b, set, [v.who, o.who]) : lightUp(a, set, true); },
  trim(s) { s.key = ''; changed(); dirty = true; Snd.bead(pan(s.mx), s.paper.set - 1); },
  items: () => items, people: () => people, cabins: () => cabins, ponds: () => ponds, trees: () => trees, snowmen: () => snowmen, lanterns: () => lanterns,
  works: () => works, day: () => sky.day, world: () => worldN, pathSpot, street: () => pathN > 0 && lanterns.some(l => onPath(l.x, l.y, 13)), market: () => marketOn(), tables: () => feeders.filter(tableOpen), bounds: () => bb,
  skiTrack, scatter: f => scatter(f, 4), tits: f => tits.filter(b => b.f === f && !b.exit).length,
  gold(x, y) { if (!still) sparks.push({ x, y, vx: (rand() - 0.5) * 4, vy: 10 + rand() * 8, age: 0, life: 0.7 + rand() * 0.5 }); },
  hour: () => time, dark: () => lightNow().L, clock: () => clock, count: t => counts[t], near: (it, kind, r) => world.count(it, kind, r),
  nextPerson: () => housed++, later: fn => setTimeout(fn, 0),
  routeTo: (m, x, y) => walking && m.walking ? walk.route(m, x, y) : routeTo(m, x, y),
  pace, tread, earn: (n, x, y) => earn(n, x, y, 'people'), say, moment, burst, pan, blocked, onPath, yardSpot, setWood, relook: applyLook,
  storm: () => sky.storm, snowing: () => sky.fall, settling: () => sky.settling(), aurora: () => sky.aurora, dogs: () => dogs,
  sleigh: () => sleigh, tonight: () => wonders.tonight('carols') && !(toMid() === 0 && yuleOf()) ? 'carols' : '', earlyBed: () => wonders.earlyBed(), carolled: () => wonders.carolled(),
  notice: () => { const b = boardOf(); return b && b.due ? b : null; }, pin: (b, v) => pin(b, v), sent: k => sent[k] === sky.day, fireworks: () => fw,
  seen: k => found.has('moment:' + k) || found.has(k), buriedNear: (x, y, r) => wonders.buriedNear(x, y, r), unearth: (s, dog) => wonders.unearth(s, dog),
  // midwinter (below): how many days to go, the tree if it is up, whether tonight's has been kept, whether the tree is due to come down
  mid: () => { const y = yuleOf(); return { to: toMid(), tree: y, held: mid.done === sky.day, down: !!y && yuleDown() }; },
  // where the tree goes: in the square beside the fountain, if there is one; or else by the notice board, or the middle of the houses
  yuleSpot() {
    const sq = works.find(w => w.type === 'square' && w.form === 'built'), b = boardOf();
    if (sq) for (const dx of worldN % 2 ? [15, -15] : [-15, 15]) if (canPlace('yule', sq.x + dx, sq.y + 8, sq)) return { x: sq.x + dx, y: sq.y + 8 };
    if (b) return this.siteSpot('yule', clamp(b.x + (worldN % 2 ? 22 : -22), 20, WW - 20), b.y + 5, 120);
    return cabins.length ? this.siteSpot('yule', cabins.reduce((n, c) => n + c.x, 0) / cabins.length, cabins.reduce((n, c) => n + c.y, 0) / cabins.length + 18, 140) : null;
  },
  makeYule(x, y) {
    const sq = works.find(w => w.type === 'square' && w.form === 'built' && Math.abs(x - w.x) < SPEC.square.rx && Math.abs(y - w.y) < SPEC.square.ry);
    if (counts.yule || !canPlace('yule', x, y, sq)) return null;
    const it = makeItem('yule', x, y, seedN++, still ? -9 : clock);
    changed();
    kiosk.note(it.x, it.y - 16, 6);
    return it;
  },
  dress(it) {
    it.uses++; dirty = true;
    if (it.uses >= 6) { setForm(it, 'dressed'); changed(); } else applyLook(it);
  },
  takeYule(it) { it.dead = true; items.splice(items.indexOf(it), 1); burst(it.x, it.y, 8); Snd.remove(pan(it.x)); changed(); },
  riteBegan(r) {
    say('It is midwinter. Lanterns are being lit.', 7000);
    kiosk.note(r.x, r.y - 10, 8);
    if (following) walkOn(false);                        // (Watch, down among them: back up, to where the whole line can be seen)
  },
  // the lanterns have reached the tree: every candle on it, the bell if there is one, and that is midwinter kept
  lightYule(it, n) {
    setForm(it, 'lit'); changed();
    if (!still) for (let k = 0; k < 26; k++) sparks.push({ x: it.x + (rand() - 0.5) * 16, y: it.y - 6 - rand() * 30, vx: (rand() - 0.5) * 10, vy: -4 - rand() * 12, age: 0, life: 0.9 + rand() * 1.4 });
    Snd.glint(pan(it.x));
    const bell = works.find(w => w.type === 'belfry' && w.form === 'built');
    if (bell && !bell.toll) bell.toll = { n: 3, t: 0.8 };
    say('The midwinter tree is lit.', 7000);
    jot(9, 'Midwinter. They walked to the tree with lanterns and it was lit' + (n > 1 ? ', with ' + (COUNT[n] || n) + ' there to see it.' : '.'));
    mid.done = sky.day; mid.day = sky.day + MID_EVERY; dirty = true;
    earn(Math.min(30, 4 + n), it.x, it.y - it.h - 4, 'people');
    kiosk.note(it.x, it.y - 16, 9);
  },
  midOver(kept) { if (mid.last && kept) { mid.spent = true; dirty = true; } },
  // the snowed-up stretches of path near a cabin's door
  drifts(c) {
    const x0 = c.x + c.dx, y0 = c.y + 5, out = [];
    for (let gy = Math.floor((y0 - 60) / CELL); gy <= (y0 + 90) / CELL; gy++) for (let gx = Math.floor((x0 - 110) / CELL); gx <= (x0 + 110) / CELL; gx++) {
      const i = gy * GW + gx;
      if (gx >= 0 && gy >= 0 && gx < GW && gy < GH && pathG[i] && drift[i] > 0.4 && Math.hypot(gx * CELL - x0, (gy * CELL - y0) * 1.3) < 110) out.push({ x: gx * CELL + 2, y: gy * CELL + 2 });
    }
    return out;
  },
  digOut(x, y, r) { dirty = true; return digOut(x, y, r); },
  throwSnow(x, y, dir) { if (!still) for (let i = 0; i < 9; i++) bits.push({ x: x + dir * 3, y, vx: dir * (18 + rand() * 26), vy: -22 - rand() * 20, end: y + 4 + rand() * 4 }); },
  relit: () => changed(),
  news, toldLights, done,                                // new lights, and things found done (both under "lights", above)
  // a word over somebody's head (while the scene is being watched there are no words: the three dots, then)
  speak(v, text, secs, wait) { if (watching) v.bubble = Math.max(v.bubble || 0, 1.5); else speak(v, text, secs, wait); },
  cue: (x, y, s) => kiosk.note(x, y, s), called: v => called(v), openWell,
  // a hat for a snowman that has none (from the child who came to help with yours)
  hat(it) { if (it.form === 'fresh') { setForm(it, 'dapper'); changed(); dirty = true; } },
  jot, tell, movedIn, touched() { dirty = true; },        // the diary, and who is remembered for what (under "the diary", above)
  heart: (x, y) => notes.push({ kind: 'heart', x, y, age: 0, ph: 0 }),
  note: (x, y, ink) => notes.push({ kind: 'note', x: x + (rand() - 0.5) * 6, y, age: 0, ph: rand() * 6, ink }),
  // a child has looked up, and made up their mind
  walker: () => walkerNow(),                             // whoever is out walking in the 3D view, if you are
  atYou(v) { splats.push({ x0: v.x - camX, y0: v.y - 8 - camY, x: cur.x + (rand() - 0.5) * 30, y: cur.y + (rand() - 0.5) * 20 - 14, t: 0, seed: Math.floor(rand() * 999) }); Snd.toss(pan(v.x)); },
  onIce: (x, y) => blockG[cellOf(x, y)] === 2, deep: (x, y) => ice.depth(x, y), lean: (x, y) => ice.lean(x, y), gapTo: (p, x, y) => ice.gap(p, x, y), reach: (x, y) => blockG[cellOf(x, y)] !== 1 && blockG[cellOf(x, y)] !== 3,
  fitX: x => clamp(x, 8, WW - 8), fitY: y => clamp(y, 14, WH - 6),
  setForm(it, form) { setForm(it, form); changed(); },
  make(type, x, y) {
    if (!canPlace(type, x, y) || counts[type] >= cap(type)) return null;
    const it = makeItem(type, x, y, seedN++, still ? -9 : clock);
    changed();
    return it;
  },
  // trees are only cut while there are plenty: at least five standing, and no more than one stump for every four of them
  mayFell: () => trees.length >= 5 && stumps * 4 < trees.length,
  shake(tree) {
    tree.shake = clock;
    if (!still) for (let i = 0; i < 4; i++) plops.push({ x: tree.x + Math.round((rand() - 0.5) * tree.hw * 1.4), y: tree.y - tree.h * (0.3 + rand() * 0.5), vy: rand() * 6, end: tree.y - 1 + rand() * 2 });
    for (const b of birds) if (b.at === tree) { const p = freePerch(tree); fly(b, p, p ? null : away(b)); }
  },
  chips: (x, y) => burst(x, y, 3, [196, 160, 116]), grit: (x, y) => burst(x, y, 3, [150, 148, 158]),
  steam: (x, y) => puffs.push({ x, y, age: 1.5, vx: 1 + rand() * 2, ph: rand() * 6 }),
  // Somewhere for the village to build a `type`, as near (x, y) as there is room: on your land, clear of paths and of
  // everybody's front door, with ground to stand on in front of it. The rings go outward, so the first fit is the nearest.
  siteSpot(type, x, y, reach = 180) {
    if (counts[type] >= cap(type)) return null;
    const s = SPEC[type];
    for (let r = 0; r <= reach; r += 8) for (let a = 0.4; a < 6.68; a += Math.max(0.25, 10 / (r + 1))) {
      const px = Math.round(x + Math.cos(a) * r), py = Math.round(y + Math.sin(a) * r * 0.7);
      if (!canPlace(type, px, py) || blocked(px, py) || blockG[cellOf(px, py + 5)] || (type !== 'square' && onPath(px, py - 3, s.ry + 3))) continue;      // (a square may lie across the paths: that is what makes it one)
      if (blockG[cellOf(px - s.rx + 2, py + 2)] || blockG[cellOf(px + s.rx - 2, py + 2)]) continue;
      if (cabins.some(c => Math.abs(c.x + c.dx - px) < s.rx + 12 && py > c.y && py - c.y < s.ry * 2 + 26)) continue;
      const beside = c => px + s.rx < c.x - c.ax - 4 || px - s.rx > c.x - c.ax + c.img.width + 4;      // clear of its picture, side to side
      if (cabins.concat(works).some(c => !beside(c) && c.y > py && c.y - py < c.ay + 6)) continue;      // not tucked behind a roof
      if (type !== 'square' && cabins.concat(works).some(c => c.type !== 'square' && !beside(c) && c.y < py && py - c.y < 40)) continue;      // nor hard in front of one, where it would hide it
      if (type !== 'square' && trees.filter(t => Math.abs(t.x - px) < s.rx + 6 && t.y > py + 4 && t.y - py < 44).length > 1) continue;      // nor behind a stand of trees
      if (type !== 'square' && (springs.some(p => Math.abs(p.x - px) < s.rx + 40 && py > p.y && py - p.y < 60) || ponds.some(p => px > p.ice.x0 - s.rx - 2 && px < p.ice.x1 + s.rx + 2 && py > p.y && py < p.ice.y1 + 41))) continue;      // nor across the front of a pond
      return { x: px, y: py };
    }
    return null;
  },
  // One more load into something the village is building. The picture follows every load; the last one finishes it.
  addLoad(w, v) {
    w.uses++; dirty = true;
    const form = workForm(w.type, w.uses);
    if (form === w.form) { applyLook(w); return; }
    setForm(w, form); changed();
    if (form === 'built') {
      say({ belfry: 'The bell tower is finished. Listen at noon.', hall: 'The village hall is finished.', bakery: 'The bakery is finished. There will be bread in the morning.', smithy: 'The smithy is finished, and the forge is lit.', store: 'The village store is finished.', inn: 'The inn is finished. Look in of an evening.', square: 'The square is finished. There will be a market in it every third day.', sauna: 'The sauna is finished, and the stove is lit.', barn: 'The barn is finished. It will not stand empty long.' }[w.type], 8000);
      for (let i = 0; i < 24; i++) burst(w.x + (rand() - 0.5) * w.hw * 2, w.y - rand() * w.ay * 0.6, 1);
      earn(10, w.x, w.y - w.ay - 2, 'people');
      const name = BUILT[w.type], last = WORKS[w.type].needs === 'stone' ? 'laid the last stone' : 'nailed the last board';
      jot(9, 'The ' + name + ' was finished.' + (v ? ' ' + v.name + ' ' + last + '.' : ''));
      if (v) folk.did(v, last + ' of the ' + name, 9);
    }
  },
  // How much of an oval of ground is open snow of yours, 0 to 1: nothing built or growing on it, and no ice.
  openAt(x, y, rx, ry) {
    let n = 0, all = 0;
    for (let dy = -ry; dy <= ry; dy += CELL) for (let dx = -rx; dx <= rx; dx += CELL) if ((dx / rx) ** 2 + (dy / ry) ** 2 <= 1) { all++; if (openSnow(x + dx, y + dy) && owned(x + dx, y + dy)) n++; }
    return n / all;
  },
  // the barn's animals (src/stock.js): who is out in the yard, how many there are, and hay for them
  stockOut: b => stock.out(b), stockCount: b => stock.count(b), haySpot: b => stock.haySpot(b), fodder(b, x, y) { stock.fodder(b, x, y); dirty = true; }, fuss: (a, x) => stock.greet(a, x),
  topple(tree, dir) { tree.fall = { t: 0, dir }; tree.sh = false; falling.push(tree); Snd.timber(pan(tree.x)); changed(); },
  takeLog(tree) {
    if (tree.form === 'felled') {
      if (tree.uses < 1) return false;
      tree.uses--;
      if (tree.uses) applyLook(tree); else { setForm(tree, 'stump'); changed(); }
    } else if (tree.form === 'log') { setForm(tree, 'stump'); changed(); }
    else return false;
    dirty = true;
    return true;
  },
  bank: bankOf,
  firstSkate(v) { if (!seen.skate) { seen.skate = true; tell(6, '% was the first out on the ice.', v); say('Someone is out skating.'); Snd.arrive(); earn(5, v.x, v.y - 12, 'notes'); } },
  scratch(x, y) {
    const lx = Math.round(x), ly = Math.round(y), last = trail[trail.length - 1];
    if (!last || last.x !== lx || last.y !== ly) trail.push({ x: lx, y: ly, age: 0 });
  },
  mark: addMark
});
const wonders = makeWonders({
  COLS, ROWS, CW, CH, WW, WH, START, still, slopeIn: (x, y, rx, ry) => land.slopeIn(x, y, rx, ry),
  world: () => worldN, day: () => sky.day, hour: () => time, clock: () => clock, storm: () => sky.storm, aurora: () => sky.aurora,
  items: () => items, cabins: () => cabins, people: () => people, dogs: () => dogs, ponds: () => ponds, trees: () => trees, fox: () => fox,
  found: k => found.has(k), owned, bounds: () => bb, view: () => ({ x: camX, y: camY, w: LW, h: LH }), pointer: () => cur.on ? { x: wx(), y: wy() } : null,
  fitX: x => clamp(x, 8, WW - 8), fitY: y => clamp(y, 14, WH - 6), later: (fn, ms) => setTimeout(fn, ms),
  say, moment, earn: (n, x, y) => earn(n, x, y, 'wonders'), burst, pan, blocked, routeTo, addWear, relook: applyLook, bank: (p, x, y) => bankOf(p, x, y), stamp() { sceneStamp++; },
  mark: addMark, print(x, y, size) { prints.push({ x: Math.round(x), y: Math.round(y), age: 0, size }); },
  gold(x, y) { if (!still) sparks.push({ x, y, vx: (rand() - 0.5) * 5, vy: 8 + rand() * 9, age: 0, life: 1.2 + rand() * 1.4 }); },
  steam(x, y) { puffs.push({ x, y, age: 1.6, vx: 1 + rand() * 2, ph: rand() * 6 }); },
  find(key, words, x, y, n) { found.add('find:' + key); dirty = true; notesStale = true; jot(7, 'Dug out of the snow: ' + FINDS[key].name[0].toLowerCase() + FINDS[key].name.slice(1) + '.'); say(words, 7000); Snd.glint(pan(x)); earn(n, x, y, 'finds'); },
  make(type, x, y, quiet) {
    if (counts[type] >= cap(type) || !canPlace(type, Math.round(x), Math.round(y))) return null;
    const it = makeItem(type, Math.round(x), Math.round(y), seedN++, still ? -9 : clock);
    discover(it, quiet);
    changed();
    return it;
  }
});
const sleigh = makeSleigh({
  WW, WH, world: () => worldN, day: () => sky.day, hour: () => time, storm: () => sky.storm, dark: () => lightNow().L,
  cabins: () => cabins, people: () => people, bounds: () => bb, view: () => ({ x: camX, y: camY, w: LW, h: LH }), stamp: () => sceneStamp,
  routeTo: (m, x, y) => routeTo(m, x, y, sleighCost), pace, addWear, say, moment, burst, pan, callOut: call => folk.sleighCall(call),
  drivable: (x, y) => x > 6 && y > 14 && x < WW - 6 && y < WH - 6 && !blockG[cellOf(x, y)] && !softG[cellOf(x, y)],
  print(x, y, size) { prints.push({ x: Math.round(x), y: Math.round(y), age: 0, size }); },
  breath(x, y, dir) { puffs.push({ x, y, age: 3.3, vx: dir * 4, ph: rand() * 6 }); }
});
// The scene building and showing itself (the Watch button): everything it may see and do. It plays by your rules.
const kiosk = makeKiosk({
  COLS, ROWS, CW, CH, still, land, memory, clock: () => clock, day: () => sky.day,
  world: () => worldN, planKind: () => planKind, hour: () => time, dark: () => lightNow().L, storm: () => sky.storm,
  items: () => items, cabins: () => cabins, ponds: () => ponds, works: () => works, lanterns: () => lanterns, snowmen: () => snowmen, people: () => people, feeders: () => feeders,
  market: () => marketOn(), herd: () => herd, fox: () => fox, visitors: () => wonders.entities(), night: () => wonders.act() === 'walk' || wonders.act() === 'bear', sleigh: () => sleigh.entities()[0] || null,
  bounds: () => bb, view: () => ({ x: cam.x, y: cam.y, w: LW, h: LH }),
  // put the middle of the view on a spot; says where it ended up, since the world has edges
  look(x, y) { cam.x = x - LW / 2; cam.y = y - LH / 2; clampCam(); return { x: cam.x + LW / 2, y: cam.y + LH / 2 }; },
  flakes: () => flakes, has: t => unlocked.has(t), cost: t => COST[t], unlock, count: t => counts[t] || 0, cap,
  plots: () => nClaimed, landCost, signs: () => signs, own, owned, claim,
  arm(s) { armed = s; armedUntil = performance.now() + 2600; },      // a plot's outline and price, as when a sign is pointed at
  canPlace, place: (type, x, y, style) => tryPlace(x, y, true, type, style), offPaths,
  ice: (fx, fy, x, y) => strokeIce(fx, fy, x, y, false), iceRoom: () => iceCap() - ice.cells(),      // painting a pond, as the Pond tool does, and how much more ice the land holds
  canLight, lightUp, unstrung, hang: (a, b, set) => !hang(a, b, set), hook, strings: () => strings, onPath, pathSpot, pathLine, lay: (x0, y0, x1, y1) => stroke(x0, y0, x1, y1, false),
  doorOf: c => ({ x: c.x + c.dx, y: c.y + 6 }), bank: bankOf,
  warm: () => wonders.warm(), hidden: () => wonders.hidden(), lead: () => wonders.lead(), dig: (x, y) => wonders.dig(x, y),
  // going down into 3D to follow somebody about (see walkOn): stroll(v) goes down to them, or over to them if down
  // already; stroll(null) comes back up
  stroll(v) { if (!v) { if (following) walkOn(false); } else if (following) walk.follow(v); else walkOn(true, v); },
  strolling: () => following ? 'on' : walkLoading ? 'loading' : '',
  canStroll: () => !walkBroken && !closing && !fw && !folk.rite(),
  rite: () => folk.rite(),
  called: v => called(v), about: v => whoNow(v, true),
  // the notice board: what can be sent for just now (and afforded), and sending for it
  fireworks: () => fw, sendable: () => !boardOf() ? [] : Object.keys(SEND).filter(k => !(k in sent) && !SEND[k].no() && flakes >= SEND[k].cost).map(k => ({ k, cost: SEND[k].cost })), sendFor: k => !sendFor(k),
  strollFps: () => walk && following ? walk.fps() : 0
});
// The animals that come to live in the barn, once the village has built one.
const stock = makeStock({
  works: () => works, items: () => items, bounds: () => bb, hour: () => time, clock: () => clock, storm: () => sky.storm, stamp: () => sceneStamp,
  free: openSnow, inView: (x, y) => x > camX && x < camX + LW && y > camY && y < camY + LH,
  fitX: x => clamp(x, 8, WW - 8), fitY: y => clamp(y, 14, WH - 6),
  routeTo, addWear, say, moment, jot, burst, pan, cue: (x, y, s) => kiosk.note(x, y, s),
  print(x, y) { prints.push({ x: Math.round(x), y: Math.round(y), age: 0 }); }
});
// Every third day there is a market in the square, from mid-morning to mid-afternoon, weather allowing: two stalls,
// which are simply there while it is on (src/folk.js sends people to them).
// (and whenever one has been sent for, at the notice board)
const marketOn = () => (sky.day % 3 === 2 || sent.market === sky.day) && time > 8.7 && time < 15.3 && sky.storm < 0.5;
function stalls() {
  const sq = works.find(w => w.type === 'square' && w.form === 'built');
  if (!sq) return [];
  const thing = (dx, dy, img, type, index) => ({ type, sq, index, x: sq.x + dx, y: sq.y + dy, z: 0, img, imgF: null, ax: img.width >> 1, ay: img.height, small: true, sh: true, box: null, born: -9 });
  if (!sq.seats) { sq.seats = BENCHES.map(([dx, dy], k) => thing(dx, dy, bench(), 'bench', k)); sq.stalls = STALLS.map(([dx, dy], k) => thing(dx, dy, stall(k), 'stall', k)); }
  return marketOn() ? sq.seats.concat(sq.stalls) : sq.seats;      // the benches are always there
}
/* ---------- the notice board: what the village would like, and what snowflakes will send for ---------- */
// Somebody knocks the board in once there are two households (src/folk.js). From then on the village says on it what
// it is short of. Each entry of WISHES is something you could provide: `want` says when it would be welcome and `got`
// when it is there. A want that is not met is pinned up by whoever is passing, a notice at a time and three at most,
// signed by whoever pinned it (or by one of the children, where it is theirs); met, the notice comes down, and the
// first time that is worth a few snowflakes. The order here is the order they go up in. (`ask` is what the diary says
// was asked for.)
// somebody's name, with their calling if they have one: "Kaisa the baker"
const called = v => v.name + (v.trade ? ' ' + TRADES[v.trade].name : '');
const BUILT = { belfry: 'bell tower', hall: 'village hall', bakery: 'bakery', smithy: 'smithy', store: 'store', inn: 'inn', square: 'square', sauna: 'sauna', barn: 'barn' };      // what the diary calls each thing the village builds
const boardOf = () => counts.board ? items.find(i => i.type === 'board') : null;
const siteWanting = stone => works.some(w => w.form !== 'built' && (WORKS[w.type].needs === 'stone') === stone);
const timberShort = () => (trees.length < 5 || stumps * 4 >= trees.length) && !items.some(i => i.form === 'felled' || i.form === 'log');
const goatBarn = () => works.find(w => w.type === 'barn' && w.form === 'built' && (w.stock || []).some(a => a.kind === 'goat'));
const WISHES = [
  { key: 'wood', ask: 'more pines', want: () => cabins.length > 0, got: () => trees.length >= 6, words: 'Firewood is short. A few more pines, and we will only cut what can be spared.', thanks: 'There are trees to spare again.' },
  { key: 'path', ask: 'a path between the houses', want: () => cabins.length > 1, got: () => cabins.filter(c => world.path(c, 16)).length > 1, words: 'A path from door to door would save our boots.', thanks: 'There is a path between the houses.' },
  { key: 'lamp', ask: 'a lantern by the path', want: () => cabins.length > 1 && pathN > 0, got: () => lanterns.some(l => onPath(l.x, l.y, 13)), words: 'It is dark on the path home of an evening. A lantern beside it?', thanks: 'There is a light on the path.' },
  { key: 'well', ask: 'a well', want: () => cabins.length > 1, got: () => counts.well > 0, words: 'Melting snow for water is slow work. A well would save it.', thanks: 'The village has a well.' },
  { key: 'pond', ask: 'somewhere to skate', want: () => cabins.length > 1, got: () => ponds.length > 0, words: 'Skates in every cupboard, and nowhere to use them.', thanks: 'There is ice to skate on.' },
  { key: 'hill', ask: 'a hill for sleds', kid: true, want: () => people.some(v => v.kid), got: () => counts.hill > 0, words: 'Wanted: a hill, for sleds.', thanks: 'The children have their hill.' },
  { key: 'oak', ask: 'a tree to climb', kid: true, want: () => people.some(v => v.kid), got: () => items.some(i => i.type === 'oak' && world.near(i, 'cabin', 64)), words: 'Wanted: a good tree for climbing, close to a house.', thanks: 'There is an oak by the house. Give it time.' },
  { key: 'table', ask: 'a bird table', want: () => cabins.length > 1, got: () => counts.feeder > 0, words: 'The small birds are going hungry. A bird table near a house?', thanks: 'There is a table for the birds.' },
  { key: 'land', ask: 'more land', want: () => counts.cabin >= cap('cabin') && cap('cabin') < SPEC.cabin.max && signs.length > 0, got: () => counts.cabin < cap('cabin'), words: 'There are people who would come and live here, if there were room. More land?', thanks: 'There is room for another house.' },
  { key: 'stone', ask: 'stone for the builders', want: () => siteWanting(true), got: () => counts.rock > 0, words: 'The builders have no stone. A boulder or two?', thanks: 'The builders have their stone.' },
  { key: 'timber', ask: 'timber for the builders', want: () => siteWanting(false), got: () => !timberShort(), words: 'The builders are short of timber. We only cut where there are trees to spare.', thanks: 'The builders have their timber.' },
  { key: 'goat', ask: 'a boulder for the goat', want: () => !!goatBarn(), got: () => { const b = goatBarn(); return !b || items.some(i => i.type === 'rock' && Math.hypot(i.x - b.x, (i.y - b.y - 20) * 1.4) < 120); }, words: 'The goat would like something to stand on. A boulder, near the barn.', thanks: 'The goat has its boulder.' },
  { key: 'lights', ask: 'a string of lights', want: () => cabins.length > 2, got: () => strings.length > 0 || items.some(i => i.lights), words: 'The evenings are long. A string of lights would cheer the place up.', thanks: 'There are lights up.' }
];
const WISH = Object.fromEntries(WISHES.map(w => [w.key, w]));
let boardRead = false;                                   // the board has been looked at since the last notice went up
function setNotices(b, n) {
  if (b.uses === n) return;
  b.uses = n; dirty = true;
  const form = n ? 'pinned' : 'bare';
  if (form !== b.form) { setForm(b, form); changed(); } else applyLook(b);
}
// Every couple of seconds: take down what has been provided (or is no longer wanted), and say what is waiting to go up.
function noticeTick() {
  const b = boardOf();
  if (!b) return;
  let n = 0;
  for (const w of WISHES) {
    if (!(w.key in posted)) continue;
    if (w.got()) {
      delete posted[w.key];
      const words = w.thanks + ' A notice comes down from the board.';
      if (granted.has(w.key)) continue;                   // (wanted again, and provided again: thanked the once)
      granted.add(w.key);
      jot(5, w.thanks);
      if (found.has('moment:notice')) { say(words, 6000); Snd.arrive(); } else moment('notice', b.x, b.y - 16, words);
      earn(6, b.x, b.y - 16, 'notes');
    } else if (!w.want()) delete posted[w.key];
    else n++;
  }
  b.due = n < 3 && WISHES.find(w => !(w.key in posted) && w.want() && !w.got()) || null;
  setNotices(b, n);
}
// Somebody has reached the board with the next notice (the `pinUp` job in src/folk.js).
function pin(b, v) {
  const w = b.due;
  if (!w || w.key in posted || !w.want() || w.got()) return false;
  const kids = people.filter(o => o.kid);
  posted[w.key] = w.kid && kids.length ? kids[Math.floor(rand() * kids.length)].name : v.name;
  b.due = null; boardRead = false;
  jot(3, posted[w.key] + ' asked on the board for ' + w.ask + '.');
  folk.did(v, 'pinned up a notice');
  setNotices(b, Object.keys(posted).length);
  say('A new notice is up on the board.', 4000);
  kiosk.note(b.x, b.y - 8, 4);
  return true;
}

// What snowflakes will send for, at the board. `day` is the day it would be for, if asked for now; `no` says why it
// cannot be had (nothing, when it can); `eve` that it is an evening's doing. Asked for, it is kept in `sent` with its
// day, and sendTick sees that it happens: the sleigh is sent in, a market or a dance is simply on that day (marketOn,
// and danceNight in src/folk.js), and the fireworks are let off after dark (below).
const today = (before) => time < before ? sky.day : sky.day + 1;
const built = t => works.some(w => w.type === t && w.form === 'built');
const SEND = {
  sleigh: { name: 'The horse and sleigh', words: 'Bells, and a ride round the village for whoever is at home.', cost: 40, day: () => today(14.5),
    no: () => people.length < 2 ? 'It wants two people to call for.' : sleigh.entities().length ? 'It is here.' : '', sent: 'Word has gone out for the horse and sleigh' },
  market: { name: 'A market day', words: 'Stalls in the square, from mid-morning.', cost: 60, day: () => today(12),
    no: () => !built('square') ? 'It wants a square to stand in.' : SEND.market.day() % 3 === 2 ? 'There is one ' + when('market', SEND.market.day()) + ' as it is.' : '', sent: 'Word has gone round: there is to be a market' },
  dance: { name: 'A fiddler', words: 'A dance at the hall, the whole evening.', cost: 50, eve: true, day: () => today(18.6),
    no: () => !built('hall') ? 'It wants a village hall.' : SEND.dance.day() % 3 === 1 ? 'There is a dance ' + when('dance', SEND.dance.day()) + ' as it is.' : '', sent: 'A fiddler is on the way. There will be a dance' },
  fireworks: { name: 'Fireworks', words: 'A box of rockets, to be let off after dark.', cost: 80, eve: true, day: () => today(18.4),
    no: () => !cabins.length ? 'They want somebody to watch them.' : '', sent: 'A box of fireworks is on its way, for' }
};
const when = (k, d) => d <= sky.day ? (SEND[k].eve ? 'tonight' : 'today') : SEND[k].eve ? 'tomorrow night' : 'tomorrow';
// Pay for one of them, if it can be had and there is the money. Says why not, if not.
function sendFor(k) {
  const S = SEND[k];
  if (!S) return 'There is no such thing.';
  if (k in sent) return 'That is on its way.';
  const no = S.no();
  if (no) return no;
  if (flakes < S.cost) return 'That costs ' + S.cost + ' snowflakes. You have ' + flakes + '.';
  flakes -= S.cost; sent[k] = S.day(); dirty = true;
  const b = boardOf() || { x: camX + LW / 2, y: camY + LH / 2 }, words = S.sent + (k === 'sleigh' ? '.' : ' ' + when(k, sent[k]) + '.');
  if (found.has('moment:sent')) { say(words, 7000); Snd.arrive(); } else moment('sent', b.x, b.y - 16, words);
  hud();
  return '';
}
function sendTick() {
  if ('sleigh' in sent) {
    if (sleigh.entities().length) delete sent.sleigh;
    else if (sent.sleigh <= sky.day && time > 9 && time < 15.5 && sky.storm < 0.35 && people.length > 1) sleigh.force();
  }
  for (const k of ['market', 'dance']) if (k in sent) {
    if (sent[k] < sky.day) { delete sent[k]; dirty = true; }
    else if (sent[k] === sky.day && sky.storm > 0.5 && time > (k === 'market' ? 12.5 : 19.4) && (sky.day + 1) % 3 !== (k === 'market' ? 2 : 1)) { sent[k]++; dirty = true; }      // snowed off: it will be tomorrow
  }
  if ('fireworks' in sent && !fw && sent.fireworks <= sky.day && time > FW_AT - 0.7 && time < 21) {
    if (sky.storm > 0.5) { if (time > 20) { sent.fireworks = sky.day + 1; dirty = true; } }      // not in this: tomorrow, then
    else { const at = fireSpot(); fw = { x: at.x, y: at.y, on: false, left: 0, next: 0, shells: [], stars: [], flashes: [], dead: false }; kiosk.note(fw.x, fw.y - 10, 6); }
  }
}

// Fireworks: a couple of dozen rockets one evening, from the front of the square if there is one, and otherwise from
// beside the board. `fw` is the show from the time people start to gather for it (src/folk.js sends them: fireWatch)
// until the last star is out. The clock dawdles while it lasts (fireSlow, in passTime).
const FW_AT = 19.3, FW_COLS = [[255, 122, 110], [255, 214, 120], [140, 220, 255], [168, 255, 176], [240, 164, 255], [255, 250, 236]];
let fw = null;
function fireSpot() {
  const sq = works.find(w => w.type === 'square' && w.form === 'built'), b = boardOf();
  return sq ? { x: sq.x, y: sq.y + 14 } : b ? { x: clamp(b.x + 16, 20, WW - 20), y: b.y + 4 } : { x: (bb.x0 + bb.x1) / 2, y: (bb.y0 + bb.y1) / 2 };
}
const fireSlow = () => fw ? (fw.on ? 0.012 : 0.03) : 0;
function updateFireworks(dt) {
  if (!fw) return;
  if (!fw.on) {
    if (sky.storm > 0.6) { fw.dead = true; fw = null; return; }      // blown in before it began: sendTick will try again, or put it off
    if (time < FW_AT) return;
    fw.on = true; fw.left = 24 + Math.floor(rand() * 8); fw.next = 0.6;
    if (following) walkOn(false);                        // (they are only drawn from above)
    return;
  }
  if (fw.left > 0 && (fw.next -= dt) <= 0) {
    fw.left--; fw.next = fw.left < 6 ? 0.25 + rand() * 0.25 : 0.8 + rand() * 1.5;      // and the last handful all together
    fw.shells.push({ x: fw.x + (rand() - 0.5) * 30, y: fw.y - 2, vx: (rand() - 0.5) * 44, vy: -(112 + rand() * 46), fuse: 0.95 + rand() * 0.3, c: FW_COLS[Math.floor(rand() * FW_COLS.length)] });
    Snd.rocket(pan(fw.x));
  }
  for (const r of fw.shells) {
    r.x += r.vx * dt; r.y += r.vy * dt; r.vy += 30 * dt; r.fuse -= dt;
    if (r.fuse > 0) continue;
    const kind = rand(), n = still ? 18 : 44 + Math.floor(rand() * 28), willow = kind > 0.78, big = 0.8 + rand() * 0.5;
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.283 + rand() * 0.2, v = (kind < 0.4 ? 62 : 22 + rand() * 48) * (willow ? 0.75 : 1) * big;      // a ring, or a ball of them
      fw.stars.push({ x: r.x, y: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.9 - 5, age: 0, life: (willow ? 2.2 : 1.3) + rand() * 0.7, c: willow ? FW_COLS[1] : kind < 0.4 && i % 2 ? FW_COLS[5] : r.c, g: willow ? 26 : 13 });
    }
    fw.flashes.push({ x: r.x, c: r.c, t: 0 });
    Snd.boom(pan(r.x), big > 1.1);
    moment('fireworks', r.x, r.y, 'Fireworks over the village.');
  }
  fw.shells = fw.shells.filter(r => r.fuse > 0);
  for (const p of fw.stars) { const d = Math.max(0, 1 - 1.7 * dt); p.age += dt; p.vx *= d; p.vy = p.vy * d + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
  fw.stars = fw.stars.filter(p => p.age < p.life);
  for (const f of fw.flashes) f.t += dt;
  fw.flashes = fw.flashes.filter(f => f.t < 0.9);
  if (!fw.left && !fw.shells.length && !fw.stars.length) { fw.dead = true; fw = null; delete sent.fireworks; dirty = true; say('That was the last of them.', 5000); }
}
function drawFireworks() {
  if (!fw) return;
  for (const r of fw.shells) { R(ctx, Math.round(r.x), Math.round(r.y), 1, 2, '#ffe9a8'); ctx.globalAlpha = 0.45; R(ctx, Math.round(r.x - r.vx * 0.04), Math.round(r.y) + 2, 1, 3, '#f2a04a'); ctx.globalAlpha = 1; }
  for (const p of fw.stars) {
    const k = 1 - p.age / p.life;
    if (k < 0.3 && Math.sin(p.age * 40 + p.x) < 0) continue;      // they flicker as they go out
    ctx.globalAlpha = Math.min(1, k * 1.8);
    R(ctx, Math.round(p.x), Math.round(p.y), 1, 1, k > 0.82 ? '#ffffff' : css(p.c));
    if (k > 0.35) { const a = ctx.globalAlpha; for (const [back, f] of [[0.05, 0.5], [0.11, 0.25]]) { ctx.globalAlpha = a * f; R(ctx, Math.round(p.x - p.vx * back), Math.round(p.y - p.vy * back), 1, 1, css(p.c)); } }
  }
  ctx.globalAlpha = 1;
}

// The board itself, to read: the notices, each a slip of paper with who signed it, and under them what can be sent for.
const boardEl = $('board'), boardWants = $('board-wants'), boardSends = $('board-sends'), boardSay = $('board-say'), boardMid = $('board-mid');
let wantsKey = null;
const sendBtns = Object.keys(SEND).map(k => {
  const li = document.createElement('li'), b = document.createElement('button'), words = document.createElement('span'), name = document.createElement('b'), line = document.createElement('small'), price = document.createElement('span');
  b.type = 'button'; b.className = 'send'; words.className = 'words'; price.className = 'price';
  name.textContent = SEND[k].name;
  words.append(name, line); b.append(words, price); li.appendChild(b); boardSends.appendChild(li);
  b.addEventListener('click', () => { const no = sendFor(k); if (no) Snd.nope(); boardSay.textContent = no; refreshBoard(); });
  return { k, b, line, price, was: '' };
});
function refreshBoard() {
  const line = midLine();
  if (boardMid.textContent !== line) { boardMid.textContent = line; boardMid.hidden = !line; }
  const key = Object.keys(posted).map(k => k + posted[k]).join('|');
  if (key !== wantsKey) {
    wantsKey = key;
    boardWants.textContent = '';
    for (const w of WISHES) if (w.key in posted) {
      const li = document.createElement('li'), by = document.createElement('small');
      li.className = 'slip'; li.textContent = w.words; by.textContent = posted[w.key];
      li.appendChild(by); boardWants.appendChild(li);
    }
    if (!boardWants.children.length) { const li = document.createElement('li'); li.className = 'board-none'; li.textContent = 'Nothing is wanted just now.'; boardWants.appendChild(li); }
  }
  for (const o of sendBtns) {
    const S = SEND[o.k], due = o.k in sent, no = due ? '' : S.no(), state = due ? 'due' + sent[o.k] + sky.day : no || (flakes >= S.cost ? 'can' : 'dear');
    if (state === o.was) continue;
    o.was = state;
    o.b.disabled = due || !!no || flakes < S.cost;
    o.b.classList.toggle('due', due);
    o.line.textContent = due ? (o.k === 'sleigh' ? 'Sent for.' : 'Sent for: ' + when(o.k, sent[o.k]) + '.') : no || S.words;
    o.price.textContent = '';
    if (!due) { const i = document.createElement('i'); i.className = 'fl'; o.price.append(i, String(S.cost)); }
  }
}
function showBoard(open) {
  if (open === !boardEl.hidden) return;
  if (open) { worldPanels.close(); card.close(); if (!notesEl.hidden) showNotes(false); boardSay.textContent = ''; refreshBoard(); boardRead = true; }
  boardEl.hidden = !open;
  if (open) $('board-close').focus(); else (walking ? walkCv : cv).focus();
}
$('board-close').addEventListener('click', () => { Snd.tick(); showBoard(false); });
window.addEventListener('keydown', ev => { if (ev.key === 'Escape' && !boardEl.hidden) showBoard(false); });

/* midwinter: a count of days to one night, and what the village makes of it */
// One night in twelve is midwinter (the first comes sooner). The board counts the days. Two days before, somebody
// brings in a tree and stands it in the square, or by the board where there is no square; it is dressed by whoever
// is passing; and on the night everyone who is up walks to it in a line with lanterns, and it is lit (src/folk.js
// has all of that: `rite`). It is lit again the next evening, and then it comes down. Nothing is kept but the
// day (`mid`) and the tree, which is an item like the board. A night of storm puts it off until the next.
const toMid = () => mid.day - sky.day;
const yuleOf = () => counts.yule ? items.find(i => i.type === 'yule') : null;
const yuleDown = () => toMid() > 2 && sky.day >= mid.done + 2;      // its night is two days gone (or never came)
function midLine() {
  const n = toMid();
  if (cabins.length < 2 || n > MID_EVERY) return '';
  return mid.done === sky.day ? 'It is midwinter.' : n <= 0 ? 'Midwinter is tonight.' : n === 1 ? 'Midwinter is tomorrow.' : 'Midwinter is in ' + COUNT[n] + ' days.';
}
let midSaid = -1;
function midTick() {
  const y = yuleOf(), n = toMid();
  if (n > MID_EVERY && !Worlds.show) { mid.day = sky.day + MID_EVERY; dirty = true; }
  // the day went by without it (nobody about, or the clock was moved): tomorrow if the tree is up, and otherwise once there has been time to fetch one
  if (n < 0) putOff(y ? 0 : 2);
  else if (n === 0 && mid.done !== sky.day && time > 19.6 && !folk.rite()) { putOff(1); if (y && cabins.length > 1) say('Midwinter is put off until tomorrow.', 6000); }
  if (n === 0 && y && cabins.length > 1 && time > 7 && time < 17 && midSaid !== sky.day) { midSaid = sky.day; say('Midwinter is tonight.', 7000); }
  if (!y) return;
  // while it stands after its night, the candles are lit again each evening; then somebody takes it down (and if nobody does, it goes)
  if (y.form !== 'stood' && mid.done >= 0 && n > 2 && !y.by) {
    const lit = lampsDue(time) && sky.day <= mid.done + 1 && sky.storm < 0.6;
    if (lit !== (y.form === 'lit')) { setForm(y, lit ? 'lit' : 'dressed'); changed(); }
  }
  if (n > 2 && sky.day >= mid.done + 3 && !y.by) { y.dead = true; items.splice(items.indexOf(y), 1); changed(); }
}
function putOff(days) {
  mid.day = sky.day + days; dirty = true;
  if (mid.last && (mid.puts = (mid.puts || 0) + 1) > 2) mid.spent = true;      // (a show does not wait for ever)
}
// A show keeps a midwinter for its last night: at a midnight with about three days left it is set for two days on,
// and from then the show does not end until it is over (see showOn). One that would fall just before that is let go.
const SHOW_DAY = 290;                                     // about how long a day lasts, by the clock on the wall
function showMid() {
  if (!Worlds.show || !watching || mid.last) return;
  const left = Worlds.show * 3600 - showFor, n = toMid();
  if (left < SHOW_DAY * 3.2) { if (n < 0 || n > 2) mid.day = sky.day + 2; mid.last = true; mid.spent = false; dirty = true; }
  else if (left < SHOW_DAY * 9 && n >= 0 && n <= 3 && !yuleOf()) { mid.day = sky.day + 99; dirty = true; }
}

// who the pointer is over, if anyone
const personAt = (x, y) => people.find(v => !v.hide && Math.abs(v.x - x) <= 5 && y >= v.y - 12 && y <= v.y + 2) || null;

/* ---------- the fox: turns up once there are six trees, leaves if the cover goes ---------- */
function fresh(w) { return !w.dead && w.scraps?.day === sky.day; }
function foxGoal() {
  fox.hops = 0; fox.route = null; fox.bakery = null;
  // Try a new doorstep by chance. A familiar oven draws the fox back
  // even before the baker finishes, once each morning.
  const bakeries = works.filter(w => w.type === 'bakery');
  const favourite = w => trust.favourite('bakery',w.seed);
  const known = bakeries.find(w => favourite(w) && fresh(w) && w.scraps.who===favourite(w).who);
  const bakery = known || bakeries.find(w => fresh(w) && (clock-w.scraps.at>24 || rand()<.52)) ||
    bakeries.find(w => w.checked !== sky.day && w.keeper && favourite(w)?.who === w.keeper.who);
  if (bakery) {
    fox.bakery = bakery; fox.nap = false;
    fox.tx = bakery.x + bakery.stand[0]; fox.ty = bakery.y + 7;
    bakery.checked = sky.day;
    return;
  }
  const den = items.find(i => i.type === 'rock' && i.form === 'den');
  fox.nap = !!den && rand() < 0.3;                       // now and then it goes home for a nap
  if (fox.nap) { fox.tx = den.x + 4; fox.ty = den.y + 2; return; }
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
        small: true, sh: true, box: null, born: -9, p: 1, pause: 0, fx: 0, fy: 0, hx: 0, hy: 0, tx: 0, ty: 0, side: 0, hops: 0, leaving: false, nap: false };
      foxGoal();
      if (!seen.fox) { seen.fox = true; jot(6, 'A fox was seen among the trees.'); say('A fox has wandered in.'); Snd.arrive(); earn(5, fox.tx, fox.ty - 10, 'notes'); }
    }
    return;
  }
  if (fox.chase) { fox.bakery = null; fox.tx = fox.chase.x; fox.ty = fox.chase.y; fox.route = null; fox.hops = 0; fox.pause = Math.min(fox.pause, 0); fox.nap = false; }
  if (!want && !fox.leaving) { fox.leaving = true; fox.tx = fox.x < (bb.x0 + bb.x1) / 2 ? bb.x0 - 150 : bb.x1 + 150; fox.ty = fox.y; fox.pause = Math.min(fox.pause, 0.4); }
  else if (want && fox.leaving) { fox.leaving = false; foxGoal(); }
  if (fox.p < 1) {
    fox.p = Math.min(1, fox.p + dt / (fox.chase ? 0.19 : 0.26));
    fox.x = fox.fx + (fox.hx - fox.fx) * fox.p; fox.y = fox.fy + (fox.hy - fox.fy) * fox.p;
    fox.z = Math.sin(Math.PI * fox.p) * 1.2;
    if (fox.p >= 1) { fox.z = 0; fox.pause = 0.06; prints.push({ x: Math.round(fox.x), y: Math.round(fox.y), age: 14 }); for (let k = 0; k < 3; k++) addWear(fox.fx + (fox.x - fox.fx) * k / 3, fox.fy + (fox.y - fox.fy) * k / 3, 0.08); }
    return;
  }
  fox.pause -= dt;
  if (fox.pause > 0) return;
  const d = Math.hypot(fox.tx - fox.x, fox.ty - fox.y);
  if (fox.chase && d < 14) return;                       // never quite
  if (d < 2 || fox.hops > 220 || (d < 7 && blocked(fox.tx, fox.ty))) {
    if (fox.leaving) { fox = null; foxT = 6; return; }
    const napped = fox.nap, w = fox.bakery;
    if (w && fresh(w) && d < 2 && Math.hypot(w.scraps.x-fox.x,w.scraps.y-fox.y)<2) {
      const {who} = w.scraps;
      const learnt = trust.remember('bakery',w.seed,who);
      if (learnt?.score >= 60) jot(6,'The fox came back for ' + NAMES[who % NAMES.length] + '’s crusts.','crusts');
      w.scraps = null;
      burst(fox.x,fox.y-2,3,[217,163,79]);
    }
    if (d < 2) earn(napped ? 2 : 1, fox.x, fox.y - 9, 'fox');
    foxGoal(); fox.pause = napped ? 8 + rand() * 6 : 2 + rand() * 4;                // stops to listen
    return;
  }
  // it picks its way like anyone else, so it takes to trails, and wears its own
  if (!fox.route && !fox.leaving) fox.route = routeTo(fox, fox.tx, fox.ty);
  while (fox.route && fox.route.length > 1 && Math.hypot(fox.route[0][0] - fox.x, fox.route[0][1] - fox.y) < 3) fox.route.shift();
  const to = fox.leaving || !fox.route ? [fox.tx, fox.ty] : fox.route[0], td = Math.hypot(to[0] - fox.x, to[1] - fox.y);
  const a = Math.atan2(to[1] - fox.y, to[0] - fox.x), hop = Math.min(fox.chase ? 9 : 5, td);
  fox.fx = fox.x; fox.fy = fox.y; fox.hx = fox.x + Math.cos(a) * hop; fox.hy = fox.y + Math.sin(a) * hop;
  fox.p = 0; fox.hops++;
  fox.img = FOXI[Math.cos(a) >= 0 ? 0 : 1];
}

/* ---------- deer: early and late in the day, once there are eight trees; always in by the same way, along their own trail ---------- */
function deerGate() {
  // the side of your land with the most trees near it, so they come in under cover
  const n = [0, 0];
  for (const t of trees) n[t.x < (bb.x0 + bb.x1) / 2 ? 0 : 1]++;
  return n[0] >= n[1] ? { x: Math.max(4, bb.x0 - 130), y: (bb.y0 * 2 + bb.y1) / 3 } : { x: Math.min(WW - 4, bb.x1 + 130), y: (bb.y0 * 2 + bb.y1) / 3 };
}
function grazeSpot(gate, not) {
  const wild = trees.filter(t => t !== not && !cabins.some(c => Math.hypot(c.x - t.x, c.y - t.y) < 70));
  const t = wild.length && wood.choose(wild, rand());
  return t && { x: clamp(t.x + (t.x < gate.x ? 9 : -9), 8, WW - 8), y: clamp(t.y + 4, 14, WH - 6), t };
}
// When you stop a little way off, one of them can close the last few steps.
// The first visit takes patience. Back in a familiar clearing the pause is shorter.
function approach(d, me, dt) {
  const dx = me.x - d.x, dy = me.y - d.y, gap = Math.hypot(dx, 2 * dy);
  if (gap < 7 || gap > 38 || me.z > 1 || me.riding || me.sled || me.prop || me.held || !walk.clear(d.x, d.y, me.x, me.y)) return false;
  // Leave the approach to the nearer deer if it stands between you.
  for (const o of herd) if (o !== d && o.lag <= 0 && !o.run) {
    const t = clamp(((o.x - d.x) * dx + 4 * (o.y - d.y) * dy) / (gap * gap), 0, 1);
    if (Math.hypot(o.x - d.x - t * dx, 2 * (o.y - d.y - t * dy)) < 8) return false;
  }
  if (!d.look || Math.hypot(me.x - d.look.x, 2 * (me.y - d.look.y)) > .8) {
    d.look = { x: me.x, y: me.y, time: 0 };
    d.curious = false; d.sniff = 0;
  }
  d.look.time += dt;
  if (d.look.time < .65) return true;
  d.dir = dx < 0 ? -1 : 1;
  d.facing = -Math.atan2(2 * dy, dx);
  d.img = deer(d.stag, 'up', d.dir);
  if (d.look.time < 3 - (d.goal.t ? wood.value(d.goal.t) * .018 : 0)) return true;
  if (!d.curious) {
    d.curious = true;
    if (!d.stayed) { d.stayed = true; d.wait = Math.max(d.wait, 11); }
  }
  if (Math.abs(gap - 11) > .01) {
    const step = clamp(gap - 11, -dt * 6, dt * 6) / gap, ox = d.x, oy = d.y;
    if (step < 0 && !walk.clear(ox, oy, ox + dx * step, oy + dy * step)) return false;
    d.x += dx * step; d.y += dy * step; tread(d, ox, oy, .6);
    d.img = deer(d.stag, Math.floor(clock * 3) % 2 ? 'step' : 'up', d.dir);
  }
  if (Math.abs(gap - 11) < .4) {
    d.mitten = true;
    if (d.sniff > 0) { d.sniff -= dt; d.facing += .18; d.img = deer(d.stag, 'sniff', d.dir); }
  }
  return true;
}
function flee(d) {
  if (!d.run && d.goal.t && Math.hypot(d.goal.t.x - d.x, d.goal.t.y - d.y) < 45) wood.record(d.goal.t, -1);
  d.run = true; d.route = null; d.wait = 0; d.goal = d.gate; d.stops = 0;
  d.mitten = d.curious = false; d.facing = null;
}
let dawnVisit = -1;
function dawnDoor() {
  if (time >= 7 || sky.storm > .5 || dawnVisit === sky.day) return;
  for (const id of [0,1,2]) {
    const tie = trust.favourite('deer',id);
    const friend = tie && people.find(v => v.who === tie.who && v.hide && folk.asleep(v));
    if (!friend) continue;
    const door = folk.doorOf(friend.c);
    for (const dx of [18,-18,24,-24]) {
      const x = door.x+dx, y = door.y+6;
      if (owned(x,y) && !blocked(x,y) && !ice.at(x,y)) return {x,y,friend,id};
    }
  }
}
function recognise(d,dt) {
  const familiar = trust.favourite('deer',d.id)?.who;
  let nearest, gap = 72;
  for (const v of people) if (!v.hide) {
    const dist = Math.hypot(v.x-d.x,v.y-d.y);
    // A doe leaving the doorstep can cross its friend's path of its own accord.
    if (dist < (v.who === familiar ? 5 : 30) && !(v.who === d.visiting && !v.foe && !v.sled)) {
      trust.remember('deer',d.id,v.who,false);
      return true;
    }
    if (dist < gap && !v.foe && !v.ice && !v.sled) { nearest = v; gap = dist; }
  }
  if (dogs.some(v=> !v.hide && Math.hypot(v.x-d.x,v.y-d.y)<30)) return true;
  if (d.near !== nearest) { d.near = nearest; d.calm = 0; }
  if (nearest && d.calm < 1.5 && (d.calm+=dt) >= 1.5) {
    const t = trust.remember('deer',d.id,nearest.who);
    if (t?.score >= 60 && familiar !== nearest.who)
      jot(6,'The ' + (d.stag ? 'stag' : 'doe') + ' knows ' + nearest.name + '’s step now.','deer-friend');
  }
}
function updateDeer(dt) {
  if (!herd.length) {
    herdT -= dt;
    if (herdT > 0) return;
    herdT = time < 7 ? 2 : 20;
    const door = trees.length >= 8 && dawnDoor();
    const right = (time > 6.3 && time < 10) || (time > 15 && time < 18.6);
    if (trees.length < 8 || (!right && !door)) return;
    const gate = deerGate(), n = door ? 1 : 1 + Math.floor(rand() * 2.4), first = door || grazeSpot(gate);
    if (!first) return;
    if (door) {
      dawnVisit = sky.day;
      // On a big map come out of the nearest cover while it is still dark.
      const distance = o => Math.hypot(o.x-door.x,o.y-door.y);
      const tree = trees.filter(t=>distance(t)>65 && distance(t)<210).sort((a,b)=>distance(a)-distance(b))[0];
      if (tree && distance(gate)>220) { gate.x = tree.x; gate.y = tree.y+4; }
    }
    for (let k = 0; k < n; k++) herd.push({ x: gate.x + (k ? (gate.x < WW / 2 ? -1 : 1) * 14 * k : 0), y: gate.y + k * 5, z: 0, imgF: null, small: true, sh: true, box: null, born: -9, ax: 8, ay: 14, dir: 1,
      id: door?.id ?? k, visiting: door?.friend.who, stag: (door?.id ?? k) === 1, gate, lag: k * 2.2, stops: 2 + Math.floor(rand() * 2), goal: door || { x: first.x + k * 12, y: first.y + (k % 2) * 6, t: first.t }, route: null, wait: 0, run: false, img: deer(false, 'up', 1) });
    moment('deer', bb.x0 + 20, gate.y, 'Deer, at the edge of the trees.');
    return;
  }
  const me = walkerNow();
  for (const d of herd) {
    if (d.lag > 0) { d.lag -= dt; continue; }
    const scare = !d.run && recognise(d,dt);
    if (d.goal.friend?.c.dead) flee(d);
    if (scare || (!d.run && me && Math.hypot(d.x - me.x, 2 * (d.y - me.y)) < 7)) {
      for (const o of herd) if (Math.hypot(o.x - d.x, o.y - d.y) < 90) flee(o);
      moment('startle', d.x, d.y - 14, 'Off they go.');
    }
    if (d.wait > 0) {
      d.wait -= dt;
      const up = Math.sin(clock * 0.8 + d.gate.y + d.x) > 0.55;
      d.img = deer(d.stag, up ? 'up' : 'graze', d.dir);
      d.mitten = false; d.facing = null;
      const pal = d.goal.friend;
      if (pal) {
        const x = pal.hide ? pal.c.x : pal.x, y = pal.hide ? pal.c.y : pal.y;
        d.dir = x < d.x ? -1 : 1;
        d.facing = -Math.atan2(2*(y-d.y),x-d.x);
        d.img = deer(d.stag,'up',d.dir);
        if (!pal.hide && !d.welcomed && Math.hypot(x-d.x,y-d.y)<36) {
          d.welcomed = true;
          speak(pal,'Morning, you.',2.5);
          d.wait = 5;
        }
      }
      if (!(me && d.wait > 0 && !herd.some(o => o !== d && o.curious) && approach(d, me, dt))) {
        d.look = null; d.curious = false; d.sniff = 0;
      }
      if (d.wait <= 0) {
        if (!d.greeted && d.goal.t) wood.record(d.goal.t, .65);
        d.stayed = d.greeted = false;
        const next = --d.stops > 0 && grazeSpot(d.gate, d.goal.t);
        d.goal = next ? { x: next.x + rand() * 8, y: next.y + rand() * 4, t: next.t } : d.gate;
        d.route = null;
      }
      continue;
    }
    if (!d.route) d.route = routeTo(d, d.goal.x, d.goal.y);
    const ox = d.x, oy = d.y, [px, py] = d.route[0], l = Math.hypot(px - d.x, py - d.y), sp = (d.run ? 42 : d.goal.friend ? 18 : 9) * dt;
    if (l <= sp) { d.x = px; d.y = py; d.route.shift(); } else { d.x += (px - d.x) / l * sp; d.y += (py - d.y) / l * sp; }
    if (Math.abs(px - ox) > 0.5) d.dir = px < ox ? -1 : 1;
    tread(d, ox, oy, 0.6);
    d.z = d.run ? Math.abs(Math.sin(clock * 9)) * 4 : 0;
    d.img = deer(d.stag, Math.floor(clock * (d.run ? 8 : 4)) % 2 ? 'step' : 'up', d.dir);
    if (!d.route.length) {
      if (d.goal === d.gate) d.gone = true;
      else if (d.goal.friend) {
        const pal = d.goal.friend;
        d.wait = 24;
        if (pal.hide) jot(7,'A ' + (d.stag ? 'stag' : 'doe') + ' waited outside ' + pal.name + '’s door.','dawn-door');
      } else { d.wait = 8 + rand() * 9; earn(1, d.x, d.y - 14, 'deer'); }
    }
  }
  if (herd.some(d => d.gone)) { herd = herd.filter(d => !d.gone); if (!herd.length) herdT = 45 + rand() * 60; }
}

/* ---------- birds: one for every three pines, up to eight; they perch on treetops and chimneys ---------- */
const perchPos = it => it.type === 'cabin' ? [it.x + it.chim[0], it.y + it.chim[1]] : [it.x, it.y - it.h + 1];
function freePerch(not) {
  const all = conifers.concat(cabins).filter(p => p !== not && !birds.some(b => b.at === p || b.to === p));
  return all.length ? all[Math.floor(rand() * all.length)] : null;
}
const away = b => [b.x + (rand() - 0.5) * 200, b.y - 230];
function fly(b, to, exit) {
  b.from = b.at; b.fx = b.x; b.fy = b.y; b.to = to; b.exit = exit || null; b.at = null; b.p = 0;
  const tp = exit || perchPos(to);
  b.dur = Math.max(0.8, Math.hypot(tp[0] - b.x, tp[1] - b.y) / 46);
  b.dir = tp[0] >= b.x ? 1 : -1;
  Snd.chirp(pan(b.x));
}
// A landing is worth a snowflake only now and then: about one a minute for each bird about, however often they hop
// from tree to tree or are shooed off and come back. Paid for every landing, eight birds out-earned six households.
let birdPay = 0;
function updateBirds(dt, t) {
  birdT -= dt;
  if (birdT <= 0) {
    birdT = 1.2;
    const want = Math.min(8, birdRoom);
    if (birds.length < want) {
      const p = freePerch();
      if (p) {
        const pp = perchPos(p);
        const b = { x: pp[0] + (rand() - 0.5) * 320, y: pp[1] - 230, fx: 0, fy: 0, p: 1, dur: 1, pause: 0, dir: 1, at: null, to: null, exit: null, img: BIRD.up, gone: false };
        birds.push(b); fly(b, p);
        if (!seen.bird) { seen.bird = true; jot(6, 'A cardinal found the pines.'); say('A cardinal has found your pines.'); Snd.arrive(); earn(5, pp[0], pp[1] - 8, 'notes'); }
      }
    } else if (birds.length > want) {
      const b = birds.find(o => o.at);
      if (b) fly(b, null, away(b));
    }
  }
  for (const b of birds) {
    if (b.p < 1) {
      if (b.to && (b.to.dead || b.to.fall)) { const p = freePerch(); fly(b, p, p ? null : away(b)); }
      b.p = Math.min(1, b.p + dt / b.dur);
      const e = b.p * b.p * (3 - 2 * b.p), tp = b.exit || perchPos(b.to);
      b.x = b.fx + (tp[0] - b.fx) * e;
      b.y = b.fy + (tp[1] - b.fy) * e - Math.sin(Math.PI * b.p) * 10;
      b.img = Math.floor(t * 9) % 2 ? BIRD.up : BIRD.down;
      if (b.p >= 1) {
        if (b.exit) b.gone = true;
        else { b.at = b.to; b.to = null; b.pause = 3 + rand() * 6; b.img = BIRD.sit[b.dir > 0 ? 0 : 1]; if (clock >= birdPay) { birdPay = clock + (45 + rand() * 30) / birds.length; earn(1, b.x, b.y - 8, 'birds'); } }
      }
    } else if (b.at) {
      if (b.at.dead || b.at.fall || (b.at.type === 'pine' && !conifers.includes(b.at))) { const p = freePerch(b.at); fly(b, p, p ? null : away(b)); continue; }
      const pp = perchPos(b.at);
      b.x = pp[0]; b.y = pp[1];
      b.pause -= dt;
      if (b.pause <= 0) { const p = freePerch(b.at); if (p) fly(b, p); else b.pause = 3; }
    }
  }
  if (birds.some(b => b.gone)) birds = birds.filter(b => !b.gone);
}

/* ---------- small birds: they come to a bird table with seed on it, and to the branches round it ---------- */
// Restless: a peck at the table, down to the snow under it for what was spilled, up into a tree, back again. Anything
// that comes close (a cat, whoever is filling the table, your hand) sends them all up at once, and they keep off for a while.
let tits = [], titT = 3, titPay = 40;
const tableOpen = f => (f.form === 'stocked' || f.form === 'busy') && !f.dead;
function titSpot(f, b, up) {
  const taken = (x, y) => tits.some(o => o !== b && !o.exit && Math.abs(o.tx - x) < 3 && Math.abs(o.ty - y) < 2), r = rand();
  if (!up && clock > (f.shy || 0)) {
    const keeper = trust.favourite('feeder',f.seed);
    if (keeper && !tits.some(o=>o!==b && !o.exit && o.f===f && o.s.following)) {
      const pal = people.find(v=>v.who===keeper.who && !v.hide && v.walking && !v.ice && !v.sled);
      if (pal && Math.hypot(pal.x-f.x,pal.y-f.y)<65) {
        const x = pal.x-7*pal.dir, y = pal.y+2;
        if (!blocked(x,y) && !ice.at(x,y) && owned(x,y) && !taken(x,y) &&
            !cats.concat(dogs).some(c=>!c.hide && Math.hypot(c.x-x,c.y-y)<16))
          return {x,y,on:f,peck:true,following:pal};
      }
    }
    if (r < 0.5) for (const [dx, dy] of f.roost) if (!taken(f.x + dx, f.y + dy)) return { x: f.x + dx, y: f.y + dy, on: f, peck: true };
    if (r < 0.72) { const x = f.x + Math.round((rand() - 0.5) * 18), y = f.y + 2 + Math.round(rand() * 3); if (!taken(x, y) && Math.abs(x - f.x) > 1) return { x, y, on: f, peck: true }; }
  }
  const near = trees.filter(t => Math.hypot(t.x - f.x, t.y - f.y) < 100);
  if (!near.length) return up ? null : { x: f.x + f.roost[0][0], y: f.y + f.roost[0][1], on: f, peck: true };
  const t = near[Math.floor(rand() * near.length)], k = 0.45 + rand() * 0.4;
  return { x: t.x + Math.round((rand() - 0.5) * t.hw * (t.type === 'pine' ? 1.6 * k : 1.3)), y: t.y - Math.round(t.h * (t.type === 'pine' ? 1 - k : k)), on: t };
}
function titTo(b, s) {
  const d = Math.hypot(s.x - b.x, s.y - b.y);
  b.from = b.s; b.fx = b.x; b.fy = b.y; b.tx = s.x; b.ty = s.y; b.s = s; b.exit = false; b.p = 0;
  b.dur = Math.max(0.22, d / 78); b.arc = Math.min(7, d * 0.12);
  if (Math.abs(s.x - b.x) > 0.5) b.dir = s.x > b.x ? 1 : -1;
  if (rand() < 0.25) Snd.cheep(pan(b.x));
}
function titAway(b) { titTo(b, { x: b.x + (rand() - 0.5) * 180, y: b.y - 220 }); b.exit = true; b.dur = 2.2; }
function scatter(f, secs) {
  f.shy = clock + secs;
  let n = 0;
  for (const b of tits) if (b.f === f && !b.exit && b.s.on === f) { const s = titSpot(f, b, true); if (s) titTo(b, s); else titAway(b); n++; }
  if (n) Snd.cheep(pan(f.x));
  return n;
}
function updateTits(dt, t) {
  const open = feeders.filter(tableOpen);
  if ((titT -= dt) <= 0) {
    titT = 1.6;
    const want = time > 7.4 && time < 17.1 && sky.storm < 0.5 ? Math.min(9, open.reduce((n, f) => n + (f.form === 'busy' ? 4 : 2), 0)) : 0;
    if (tits.length < want) {
      const f = open[Math.floor(rand() * open.length)], s = titSpot(f, null);
      const b = { x: s.x + (rand() - 0.5) * 260, y: s.y - 210, tx: 0, ty: 0, p: 1, f, pause: 0, dir: 1, img: TIT.up, gone: false, exit: false };
      tits.push(b); titTo(b, s); b.dur = 2;
    } else if (tits.length > want) { const b = tits.find(o => o.p >= 1); if (b) titAway(b); }
  }
  for (const f of open) {
    if (clock < (f.shy || 0) - 1) continue;
    const puss = cats.find(c => !c.hide && Math.hypot(c.x - f.x, c.y - f.y) < 15), who = puss || people.find(v => !v.hide && Math.hypot(v.x - f.x, v.y - f.y) < 10 && trust.favourite('feeder',f.seed)?.who!==v.who) || dogs.find(d => !d.hide && Math.hypot(d.x - f.x, d.y - f.y) < 14);
    if (who && scatter(f, 3) && puss) moment('stalk', f.x, f.y - 14, 'The cat is under the bird table. The birds have noticed.');
  }
  for (const b of tits) {
    if (b.p < 1) {
      b.p = Math.min(1, b.p + dt / b.dur);
      const e = b.p * b.p * (3 - 2 * b.p);
      b.x = b.fx + (b.tx - b.fx) * e; b.y = b.fy + (b.ty - b.fy) * e - Math.sin(Math.PI * b.p) * b.arc;
      b.img = Math.floor(t * 14) % 2 ? TIT.up : TIT.down;
      if (b.p < 1) continue;
      if (b.exit) { b.gone = true; continue; }
      b.pause = b.s.following ? .45 : (b.s.peck ? 1 : 2.2) + rand() * 3;
      if (b.s.following && !b.s.following.hide && b.f.followDay!==sky.day) {
        b.f.followDay = sky.day;
        jot(5,'A little bird hopped after ' + b.s.following.name + ' in the snow.','following');
      }
      if (b.s.on === b.f) { moment('tits', b.f.x, b.f.y - 16, 'Small birds have found the bird table.'); b.f.idle = 0; if (clock >= titPay) { titPay = clock + 60 + rand() * 40; earn(1, b.x, b.y - 8, 'birds'); } }
    } else if (b.f.dead || !tableOpen(b.f) || (b.s.on.dead || b.s.on.fall)) {
      const f = open[Math.floor(rand() * open.length)];
      if (f) { b.f = f; titTo(b, titSpot(f, b)); } else titAway(b);
    } else {
      b.img = (b.s.peck && Math.sin(t * 10 + b.tx * 3) > 0.25 ? TIT.peck : TIT.sit)[b.dir > 0 ? 0 : 1];
      if ((b.pause -= dt) <= 0) titTo(b, titSpot(b.f, b));
    }
  }
  if (tits.some(b => b.gone)) tits = tits.filter(b => !b.gone);
}

/* ---------- everything else that moves ---------- */
// Street lamps are put out in the morning and lit again at dusk, by hand (the lamplighter, in src/folk.js). When the
// clock is moved by hand, or a scene has just been opened, they are simply as they would be at that hour.
const lampsDue = h => h >= 17.6 || h < 7.6;
function setPosts(lit) {
  let any = false;
  for (const l of lanterns) if (l.form === 'post') { l.yours = false; if (!l.out !== lit) { l.out = !lit; any = true; } }
  if (any) changed();
}
// The bell rings at seven, at noon and at five: three strokes, and at the first of them every bird in the trees goes up.
const TOLLS = [7, 12, 17];
let wasHour = 99;
function ring(w) {
  Snd.toll(pan(w.x));
  if (still) return;
  for (let k = 0; k < 2; k++) notes.push({ kind: 'note', x: w.x + (rand() - 0.5) * 12, y: w.y - 40, age: 0, ph: rand() * 6 });
  for (const b of birds) if (b.at) { const p = freePerch(b.at); fly(b, p, p ? null : away(b)); }
  moment('toll', w.x, w.y - 58, 'The bell rings out, and the birds go up.');
}
let sailA = 0;                                           // how far round the mills' sails have come
function update(dt) {
  clock += dt;
  sailA += dt * (0.25 + Math.min(1.6, sky.wind * 0.05));
  const t = clock;
  for (const c of cabins) {
    c.door = Math.max(0, c.door - dt * 1.2);
    c.smokeT -= dt;
    const home = c.vils.some(v => v.hide);               // a full hearth when someone is in, a wisp when not
    if (c.smokeT <= 0) { c.smokeT = home ? 0.5 : 1.6; puffs.push({ x: c.x + c.chim[0], y: c.y + c.chim[1] - 1, age: 0, vx: 2 + rand() * 3, ph: rand() * 6 }); }
  }
  // what the village has built: a door that swings, lamps and smoke while someone is in, and the bell
  for (const w of works) {
    if (w.form !== 'built') continue;
    w.door = Math.max(0, (w.door || 0) - dt * 1.2);
    w.inside = 0;
    for (const v of people) if (v.guest === w) w.inside++;
    w.lit = (w.lit || 0) + ((w.inside ? 1 : 0) - (w.lit || 0)) * Math.min(1, dt * 2.5);
    // the smith at work: a hammer on the anvil, in threes, and sparks up the stack
    if (w.type === 'smithy' && w.keeper && w.keeper.guest === w && (w.clang = (w.clang ?? 2) - dt) <= 0) {
      w.blows = (w.blows || 0) + 1; w.clang = w.blows % 3 ? 0.5 : 2.5 + rand() * 4;
      if (w.x > camX - 40 && w.x < camX + LW + 40 && w.y > camY && w.y < camY + LH + 60) Snd.anvil(pan(w.x), w.blows % 3 === 1);
      if (!still) for (let k = 0; k < 2; k++) sparks.push({ x: w.x + w.chim[0] + (rand() - 0.5) * 4, y: w.y + w.chim[1] - 1, vx: (rand() - 0.5) * 8, vy: -10 - rand() * 12, age: 0, life: 0.6 + rand() * 0.7 });
    }
    if (w.chim && w.inside && (w.smokeT = (w.smokeT || 0) - dt) <= 0) { w.smokeT = w.type === 'sauna' ? 0.35 : w.type === 'bakery' ? 0.3 : 0.5; puffs.push({ x: w.x + w.chim[0], y: w.y + w.chim[1] - 1, age: 0, vx: 2 + rand() * 3, ph: rand() * 6 }); }
    if (w.type !== 'belfry') continue;
    if (playing && TOLLS.some(h => wasHour < h && time >= h && time - wasHour < 0.5)) w.toll = { n: 3, t: 0 };
    if (w.toll && (w.toll.t -= dt) <= 0) { ring(w); if (--w.toll.n > 0) w.toll.t = 1.9; else w.toll = null; }
  }
  if (wasHour === 99 || (Math.abs(time - wasHour) > 0.5 && Math.abs(time - wasHour) < 23)) setPosts(lampsDue(time));
  else if (wasHour < 7.6 && time >= 7.6) setPosts(false);
  wasHour = time;
  sky.update(dt);
  if (sky.star && sky.star.t < 0.1) { const p = ponds.find(p => p.form !== 'drifted' && p.x > camX && p.x < camX + LW && p.y > camY && p.y < camY + LH); if (p) moment('star', p.x, p.y - 10, 'Something fell, in the ice.'); }
  sleigh.update(dt);                                     // before the people, so that passengers sit where it is now
  folk.update(dt);
  candles.update();
  Snd.skating(candles.all().some(l => l.stage === 'lit') && people.some(v => v.ice && v.at?.candles && candles.active(v.at)));
  stock.update(dt);
  updateFox(dt);
  wonders.update(dt);
  Snd.wind(sky.storm);
  for (const p of springs) if (rand() < dt * 3) puffs.push({ x: p.x + (rand() - 0.5) * 34, y: p.y + (rand() - 0.5) * 12, age: 1.2, vx: 1 + rand() * 2, ph: rand() * 6 });
  if (sky.storm > 0.8) for (const l of lanterns) if (!l.out && rand() < dt / 70) { l.out = true; l.yours = false; puffs.push({ x: l.x, y: l.y - 11, age: 0.2, vx: 8, ph: 0 }); changed(); }      // a gust takes it
  for (const n of notes) { n.age += dt; n.y -= 7 * dt; }
  if (notes.length && notes[0].age > 2.2) notes.shift();
  for (const s of splats) { const was = s.t; s.t += dt; if (was < 0.4 && s.t >= 0.4) Snd.splat(); }
  if (splats.length && splats[0].t > 5) splats.shift();
  updateDeer(dt);
  updateBirds(dt, t);
  updateTits(dt, t);
  lightsTick(dt);
  for (const f of falling) {                             // a cut tree comes down, slowly and then all at once
    f.fall.t += dt / 1.3;
    if (f.fall.t < 1 || f.dead) continue;
    const dir = f.fall.dir, h = f.h;
    f.fall = null; f.sh = true;
    f.uses = h > 36 ? 3 : 2;
    setForm(f, 'felled');
    for (let k = 4; k < h; k += 3) burst(f.x + dir * k, f.y, 2);
    Snd.thud(pan(f.x));
    changed();
  }
  if (falling.length) falling = falling.filter(f => f.fall && !f.dead);
  for (const f of items) if (f.type === 'fire' && f.form === 'lit') {
    if (rand() < dt * 5 && !still) sparks.push({ groundY: f.y-2, x: f.x + (rand() - 0.5) * 5, y: f.y - 8, vx: (rand() - 0.5) * 6, vy: -12 - rand() * 12, age: 0, life: 0.8 + rand() * 1.2 });
    if (rand() < dt * 1.3) puffs.push({ x: f.x + 1, y: f.y - 19, age: 1.1, vx: 2 + rand() * 3, ph: rand() * 6 });
    if (f.x > camX && f.x < camX + LW && f.y > camY && f.y < camY + LH) Snd.crackle(pan(f.x), dt);
  }
  for (const s of sparks) { s.age += dt; s.x += (s.vx + Math.sin(s.age * 6 + s.vx) * 5) * dt; s.y += s.vy * dt; }
  if (sparks.length) sparks = sparks.filter(s => s.age < s.life);
  for (const m of marks) m.age += dt;
  if (marks.length && marks[0].age > 150) marks.shift();
  lifeT -= dt;
  if (lifeT <= 0) { lifeT = 2; lifeTick(2 * LIFE_SPEED); frost(); noticeTick(); sendTick(); midTick(); diaryTick(); }
  updateFireworks(dt);

  for (const p of trail) p.age += dt;
  while (trail.length && trail[0].age > 9) trail.shift();
  for (const p of prints) p.age += dt;
  for (const p of tracks) p.age += dt;
  while (tracks.length && tracks[0].age > 170) tracks.shift();
  if (prints.length && (prints[0].age > PRINT_LIFE || prints.length > 600)) prints = prints.filter((p, i) => p.age <= PRINT_LIFE && i >= prints.length - 600);
  wearT -= dt;
  if (wearT <= 0) {                                      // fresh snow slowly fills trails nobody is using
    wearT = 4;
    const fill = 0.99 - sky.settling() * 2.6;
    for (let i = 0; i < wear.length; i++) if (wear[i] > 0) setWear(i, wear[i] < 0.05 ? 0 : wear[i] * fill);
  }
  driftT -= dt;
  if (driftT <= 0) {
    driftT = 4;
    if (sky.settling()) { settle(sky.settling() * 4); dirty = true; }
    const old = sky.settling() * 3 * 4;                   // and snow blurs footprints early
    if (old) { for (const p of prints) p.age += old * 5; for (const p of tracks) p.age += old * 14; }
  }
  for (const p of pops) p.age += dt;
  if (pops.length && pops[0].age > 1.3) pops = pops.filter(p => p.age <= 1.3);

  for (const p of puffs) { p.age += dt; p.y -= 6 * dt; p.x += (p.vx + Math.sin(p.age * 2 + p.ph) * 2) * dt; }
  if (puffs.some(p => p.age >= 4.4)) puffs = puffs.filter(p => p.age < 4.4);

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
    f.y += f.v * (1 + sky.storm * 1.5) * dt;
    f.x += (1.5 + Math.sin(t * 0.9 + f.ph) * f.amp + (sky.gust - 4) * (0.5 + f.v / 22)) * dt;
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
let lightsNow = [];                                      // LIGHTS, plus the ones that move or go on and off: windows, fires, hand lanterns
function gatherLights(t) {
  lightsNow = LIGHTS.slice();
  for (const l of candles.all()) if (l.stage === 'lit') {
    const c = rgbOf(wax[l.hue]).map(n => n * (.66 + .04*Math.sin(t*5+l.x)));
    lightsNow.push({x:l.x,y:l.y,rx:25,ry:13,up:5,c});
  }
  for (const c of cabins) if (c.win) c.panes.forEach(([x, y, w, h], i) => {
    const k = c.win[i].k;
    if (k < 0.05 || c.y - 66 + y + h < c.y - 16) return;  // upstairs windows do not reach the snow
    lightsNow.push({ x: c.x - c.ax + x + (w >> 1), y: c.y + 7, dz: -10, rx: 18, ry: 9, c: [150 * k, 98 * k, 26 * k] });
  });
  for (const w of works) if (w.panes && w.lit > 0.05) for (const [x, y, pw, ph] of w.panes) if (y + ph > w.ay - 18) lightsNow.push({ x: w.x - w.ax + x + (pw >> 1), y: w.y + 7, dz: -14, rx: 18, ry: 9, c: [150 * w.lit, 98 * w.lit, 26 * w.lit] });
  for (const it of items) if (it.type === 'fire') {
    const f = 0.88 + 0.07 * Math.sin(t * 11 + it.x) + 0.05 * Math.sin(t * 17.3);
    if (it.form === 'lit') lightsNow.push({ x: it.x, y: it.y - 1, rx: 74 + 2 * Math.sin(t * 8), ry: 37 + Math.sin(t * 8), c: [215 * f, 120 * f, 14 * f], n: 11 });
    else if (it.form === 'embers') lightsNow.push({ x: it.x, y: it.y - 1, rx: 26, ry: 13, c: [120 * f, 44 * f, 8] });
  }
  const me = walkerNow();
  if (me?.held === 'lantern') lightsNow.push({carrier:me,x:me.x+me.dir*4,y:me.y,rx:19,ry:10,c:[126,85,31]});
  for (const v of people) if (!v.hide && (v.held === 'lantern' || v.held === 'pole')) lightsNow.push({ carrier: v, x: v.x + v.dir * 4, y: v.y, rx: 22, ry: 11, c: v.ringed ? [36, 24, 7] : [140, 90, 26] });      // (a crowd of them round the midwinter tree would bleach the snow)
  for (const m of snowmen) if (m.form === 'watchman' && !m.away) lightsNow.push({ x: m.x + 5, y: m.y + 1, rx: 22, ry: 11, c: [128, 86, 26] });      // the lantern he was given
  for (const w of works) if (w.type === 'smithy' && w.form === 'built') { const k = 0.3 + 0.7 * (w.lit || 0); lightsNow.push({ x: w.x - w.ax + FORGE[0], y: w.y + 5, rx: 26, ry: 13, c: [170 * k, 84 * k, 18 * k] }); }      // the forge: banked low, until the smith comes in
  const lamp = sleigh.lamp();
  if (lamp) lightsNow.push({ x: lamp.x, y: lamp.y + 10, rx: 26, ry: 13, c: [150, 96, 26] });
  if (fw) for (const f of fw.flashes) { const k = (1 - f.t / 0.9) * 0.5; lightsNow.push({ x: f.x, y: fw.y + 6, rx: 180, ry: 90, c: [f.c[0] * k, f.c[1] * k, f.c[2] * k], n: 5 }); }      // a firework lights the snow under it, in its own colour
}
function poolAt(x, y, k) {
  const out = [0, 0, 0];
  for (const l of lightsNow) {
    const N = l.n || RINGS;
    if (Math.abs(x - l.x) > l.rx || Math.abs(y - l.y) > l.ry) continue;
    for (let i = 0; i < N; i++) {
      const s = 1 - i / N, dx = (x - l.x) / (l.rx * s), dy = (y - l.y) / (l.ry * s);
      if (dx * dx + dy * dy <= 1) { out[0] += l.c[0] * k / N; out[1] += l.c[1] * k / N; out[2] += l.c[2] * k / N; }
    }
  }
  return out;
}

/* ---------- drawing ---------- */
const warmth = v => 'rgba(255,196,110,' + v.toFixed(3) + ')';
const face = (e, fromRight) => (fromRight && e.imgF) ? e.imgF : e.img;

// Shadows are drawn in screen space (the light map is only as big as the view).
function drawShadows(g, list, small, sx, sy, fromRight, ox = camX, oy = camY) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, g.canvas.width, g.canvas.height);
  g.fillStyle = '#000';
  for (const e of list) {
    if (!e.sh || e.small !== small) continue;
    const ex = Math.round(e.x) - ox, ey = Math.round(e.y) - oy;
    if (e.box) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      for (let i = 0; i <= e.box.h; i++) g.fillRect(Math.round(ex + e.box.dx + i * sx), Math.round(ey + e.box.dy + i * sy), e.box.w, e.box.d);
    } else {
      const img = face(e, fromRight);
      g.setTransform(1, 0, -sx, -sy, ex, ey);
      g.drawImage(img, -e.ax, -e.ay);
      g.setTransform(1, 0, -sx, -sy, ex, ey - 1);         // second pass closes gaps in very flat shadows
      g.drawImage(img, -e.ax, -e.ay);
    }
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
}
// Lay the shadows now on shC into the light map, in the colour of the open sky.
function layShadows(ambCss) {
  sh.globalCompositeOperation = 'source-in';
  sh.fillStyle = ambCss; sh.fillRect(0, 0, LW, LH);
  sh.globalCompositeOperation = 'source-over';
  lm.drawImage(shC, 0, 0);
}
// Trees and houses: the same from frame to frame, and costly, so drawn once and kept (with a copy to look points up in).
// They are drawn for a little more than the view (PAD), so a view on the move needs them again every so often and not
// at every pixel: drawing them each frame costs a slow glide its smoothness.
function standingShadows(sx, sy, fromRight, ambCss) {
  const key = [LW, LH, sx, sy, fromRight, sceneStamp].join(), W = maskC.width, H = maskC.height;
  if (key !== maskKey || camX < maskX || camY < maskY || camX + LW > maskX + W || camY + LH > maskY + H) {
    maskKey = key; maskX = camX - PAD; maskY = camY - PAD;
    const M = 130, list = items.filter(e => !e.flat && !e.away && e.x > maskX - M && e.x < maskX + W + M && e.y > maskY - 4 && e.y < maskY + H + M);
    drawShadows(maskG, list, false, sx, sy, fromRight, maskX, maskY);
    mask = maskG.getImageData(0, 0, W, H).data;
  }
  sh.setTransform(1, 0, 0, 1, 0, 0);
  sh.globalCompositeOperation = 'source-over';
  sh.clearRect(0, 0, LW, LH);
  sh.drawImage(maskC, maskX - camX, maskY - camY);
  layShadows(ambCss);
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
// The same for something that stays put: it keeps its tinted copy until the light on it changes enough to see.
function drawKept(e, img, x, y, rgb) {
  const key = Math.round(rgb[0] / 3) * 1e6 + Math.round(rgb[1] / 3) * 1e3 + Math.round(rgb[2] / 3);
  if (e.keptKey !== key || e.keptOf !== img) {
    if (!e.kept || e.kept.width !== img.width || e.kept.height !== img.height) { e.kept = mk(img.width, img.height); e.keptG = e.kept.getContext('2d'); }
    const g = e.keptG;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, img.width, img.height);
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = css(rgb); g.fillRect(0, 0, img.width, img.height);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(img, 0, 0);
    e.keptKey = key; e.keptOf = img;
  }
  ctx.drawImage(e.kept, x, y);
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

// The light now: the hour's, and what the weather lets through.
const lightNow = () => sky.shade(lighting(time));

// Snow closing over the scene, as a show ends (showOn): a veil that thickens in drifts, not evenly, and is fixed to the
// ground so that a view on the move does not swim. k is how far it has come, 0 to 1; rgb its colour.
const VEIL = 64, veilC = mk(VEIL, VEIL), veilG = veilC.getContext('2d');
let veilAt = null;
function snowIn(k, rgb) {
  if (!veilAt) {                                         // when each pixel of the tile goes under: soft noise that wraps, broken up with a dither
    veilAt = new Float32Array(VEIL * VEIL);
    const lat = (x, y) => hash2((x & 7) + 3, (y & 7) * 13 + 5), ease = u => u * u * (3 - 2 * u);
    for (let y = 0; y < VEIL; y++) for (let x = 0; x < VEIL; x++) {
      const gx = x >> 3, gy = y >> 3, u = ease((x & 7) / 8), v = ease((y & 7) / 8);
      const n = (lat(gx, gy) * (1 - u) + lat(gx + 1, gy) * u) * (1 - v) + (lat(gx, gy + 1) * (1 - u) + lat(gx + 1, gy + 1) * u) * v;
      veilAt[y * VEIL + x] = n * 0.55 + bayer(x, y) * 0.45;
    }
  }
  const id = veilG.createImageData(VEIL, VEIL), d = id.data;
  for (let i = 0; i < veilAt.length; i++) if (veilAt[i] < k) { d[i * 4] = rgb[0]; d[i * 4 + 1] = rgb[1]; d[i * 4 + 2] = rgb[2]; d[i * 4 + 3] = 255; }
  veilG.putImageData(id, 0, 0);
  ctx.fillStyle = ctx.createPattern(veilC, 'repeat');
  ctx.fillRect(camX, camY, LW, LH);
}
function render() {
  const t = clock, li = lightNow();
  const d = (Math.round(time * 25) / 25 - SUNRISE) / (SUNSET - SUNRISE);      // the sun moves in steps too small to see
  let sx = 1.5, sy = -0.6, fromRight = false;            // moonlight, unless the sun is up
  if (d > 0 && d < 1) {
    const el = 30 * Math.sin(Math.PI * d) * Math.PI / 180;
    const len = Math.min(2.6, 1 / Math.tan(Math.max(el, 0.02)));
    const az = (-65 + 130 * d) * Math.PI / 180;
    sx = len * Math.sin(az); sy = -len * Math.cos(az) * 0.5; fromRight = az < 0;
  }
  const mn = li.night * li.moon, lit = [0, 1, 2].map(i => li.amb[i] + li.sun[i] + MOON[i] * mn);
  const direct = (lit[0] - li.amb[0]) + (lit[1] - li.amb[1]) + (lit[2] - li.amb[2]) > 6;
  const ambCss = css(li.amb);
  const Lk = li.L * (0.95 + 0.05 * Math.sin(t * 7) * Math.sin(t * 2.3));
  Snd.setNight(li.night > 0.5);
  gatherLights(t);

  // only what is on screen, plus a margin wide enough for the longest shadow to reach in from outside
  const M = 130, x0 = camX - M, x1 = camX + LW + M, y0 = camY - 4, y1 = camY + LH + M;
  const vis = e => e.x > x0 && e.x < x1 && e.y > y0 && e.y < y1;
  const list = [];
  for (const it of items) if (!it.flat && !it.away && vis(it)) list.push(it);
  for (const l of candles.all()) if (vis(l)) list.push(l);
  for (const w of works) if (fresh(w)) {
    const {x,y} = w.scraps;
    R(ctx,x-3,y,3,2,'#ae6235'); R(ctx,x+2,y-1,2,1,'#b7743d'); R(ctx,x,y+2,1,1,'#cb9253');
  }
  for (const s of strings) if (s.x < x1 && s.x + s.img.width > x0 && s.y > y0 && s.y - s.ay < y1) list.push(s);
  for (const e of wonders.entities()) if (vis(e)) list.push(e);
  for (const e of sleigh.entities()) if (vis(e)) list.push(e);
  const yard = stock.entities();
  for (const e of yard) if (vis(e)) list.push(e);
  for (const e of stalls()) if (vis(e)) list.push(e);
  for (const o of cats) if (!o.hide && vis(o)) list.push(o);
  for (const v of people) if (!v.hide && vis(v)) list.push(v);
  for (const o of dogs) if (!o.hide && vis(o)) list.push(o);
  for (const o of herd) if (o.lag <= 0 && vis(o)) list.push(o);
  if (fox && vis(fox)) list.push(fox);
  if (walk && walkedByHand && !posing) {                // whoever went for a walk in 3D, still there, and a snowman they left half built
    if (vis(walk.me)) list.push(walk.me);
    const pl = walk.pile();
    if (pl && vis(pl)) list.push(pl);
  }
  const cost = landCost(), afford = flakes >= cost;
  if (!posing) for (const s of signs) if (vis(s)) { s.img = afford ? SIGN_ON : SIGN; list.push(s); }
  list.sort((p, q) => p.y - q.y);

  // light map: lit colour everywhere, sky-only colour inside cast shadows, lamp and window light added on top
  lm.globalCompositeOperation = 'source-over';
  lm.fillStyle = css(lit); lm.fillRect(0, 0, LW, LH);
  if (direct) standingShadows(sx, sy, fromRight, ambCss);
  const shaded = (x, y) => direct && mask[(clamp(y - maskY, 0, maskC.height - 1) * maskC.width + clamp(x - maskX, 0, maskC.width - 1)) * 4 + 3] > 127;
  if (direct) { drawShadows(sh, list, true, sx, sy, fromRight); layShadows(ambCss); }
  if (Lk > 0.01) {
    lm.globalCompositeOperation = 'lighter';
    for (const l of lightsNow) {
      const N = l.n || RINGS;
      if (l.x < x0 || l.x > x1 || l.y < camY - 30 || l.y > camY + LH + 30) continue;
      const col = css([l.c[0] * Lk / N, l.c[1] * Lk / N, l.c[2] * Lk / N]);
      for (let i = 0; i < N; i++) { const s = 1 - i / N; disc(lm, Math.round(l.x) - camX, Math.round(l.y) - camY, l.rx * s, l.ry * s, col); }
    }
    lm.globalCompositeOperation = 'source-over';
  }
  const au = sky.aurora_(LW, LH, camX, camY);
  if (au) {
    lm.globalCompositeOperation = 'lighter'; lm.imageSmoothingEnabled = false;
    lm.drawImage(au, 0, 0, au.width * 2, au.height * 2);
    lm.globalCompositeOperation = 'source-over';
  }

  // ground, then light it
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  R(ctx, 0, 0, LW, LH, '#cbd6ea');                       // past the edge of the world
  ctx.setTransform(1, 0, 0, 1, -camX, -camY);            // from here on, draw in world coordinates
  ctx.drawImage(gndC, 0, 0);
  bakeTrails(6); bakeDusts(6);
  ctx.drawImage(dustC, 0, 0);
  ctx.drawImage(wearC, 0, 0);
  wonders.ground(ctx);
  for (const m of marks) {                               // snow angels, and holes somebody has dug
    ctx.globalAlpha = m.age < 90 ? 0.9 : 0.9 * (1 - (m.age - 90) / 60);
    if (m.kind === 'hole') { disc(ctx, m.x, m.y, 3, 1, '#a9bddb'); R(ctx, m.x - 2, m.y - 1, 5, 1, '#8fa6cc'); R(ctx, m.x - 3, m.y + 2, 7, 1, '#f8fbff'); continue; }
    for (const [x, y, w, h] of [[-1, -2, 3, 2], [-1, 0, 3, 4], [-4, 0, 3, 2], [2, 0, 3, 2], [-3, 4, 3, 2], [1, 4, 3, 2], [-5, -1, 2, 2], [4, -1, 2, 2]]) R(ctx, m.x + x, m.y + y - 2, w, h, '#b9cae4');
    R(ctx, m.x - 2, m.y + 4, 5, 1, '#f8fbff');
  }
  ctx.globalAlpha = 1;
  for (const p of prints) {
    ctx.fillStyle = 'rgba(168,188,220,' + (p.age < 20 ? 0.85 : p.age < 34 ? 0.5 : 0.25) + ')';
    ctx.fillRect(Math.floor(p.x), Math.floor(p.y), p.size || 1, 1);
    if (p.size > 1) ctx.fillRect(p.x - 1, p.y + 1, 3, 1);
  }
  let faint = -1;                                        // ski tracks: oldest first, so the colour only changes twice
  for (const p of tracks) {
    if (p.x < camX || p.x >= camX + LW || p.y < camY || p.y >= camY + LH) continue;
    const f = p.age < 100 ? 0 : p.age < 140 ? 1 : 2;
    if (f !== faint) { faint = f; ctx.fillStyle = ['rgba(160,182,218,0.8)', 'rgba(160,182,218,0.45)', 'rgba(160,182,218,0.2)'][f]; }
    ctx.fillRect(p.x, p.y, 1, 1);
  }
  for (const p of trail) {
    ctx.fillStyle = 'rgba(226,240,250,' + (p.age < 3 ? 0.85 : p.age < 6 ? 0.5 : 0.22) + ')';
    ctx.fillRect(p.x, p.y, 1, 1);
  }
  for (const p of ponds) if (p.puck) R(ctx, Math.round(p.puck.x), Math.round(p.puck.y), 2, 1, '#1c1a20');
  for (const v of people) if (!v.hide && !v.bath) disc(ctx, Math.round(v.x), Math.round(v.y) - 1, 2, 1, v.ice ? '#7895b8' : SHADE);
  if (walk && walkedByHand && !posing) disc(ctx, Math.round(walk.me.x), Math.round(walk.me.y) - 1, 2, 1, SHADE);
  for (const o of dogs) if (!o.hide) disc(ctx, Math.round(o.x), Math.round(o.y) - 1, 3, 1, SHADE);
  for (const o of herd) if (o.lag <= 0) disc(ctx, Math.round(o.x), Math.round(o.y) - 1, 4, 1, SHADE);
  for (const o of cats) if (!o.hide && !o.z) disc(ctx, Math.round(o.x), Math.round(o.y) - 1, 3, 1, SHADE);
  if (fox) disc(ctx, Math.round(fox.x), Math.round(fox.y) - 1, 3, 1, SHADE);
  for (const o of sleigh.entities()) disc(ctx, o.x, o.y - 1, o.shade, 1, SHADE);
  for (const o of yard) if (!o.z) disc(ctx, Math.round(o.x), Math.round(o.y) - 1, o.shade, 1, SHADE);
  if (bury > 0) snowIn(Math.min(1, bury * 2.2), [244, 248, 253]);      // a show ending: the paths and the tracks go first
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(lmC, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.setTransform(1, 0, 0, 1, -camX, -camY);
  if (li.night > 0) for (const p of ponds) if (p.form !== 'drifted' && p.ice.x1 > x0 && p.ice.x0 < x1 && p.ice.y1 > y0 && p.ice.y0 < y1) sky.drawIce(ctx, p, (x, y) => 1 - Math.min(1, ice.depth(x, y) / 34), li.night, t);

  // glints, only where direct light reaches the snow
  if (direct && !still) {
    ctx.fillStyle = css([lit[0] + 40, lit[1] + 40, lit[2] + 40]);
    for (const s of sparkles) {
      if (s.x < camX || s.x >= camX + LW || s.y < camY || s.y >= camY + LH || Math.sin(t * s.sp + s.ph) < 0.8) continue;
      if (shaded(s.x, s.y)) continue;
      ctx.fillRect(s.x, s.y, 1, 1);
    }
  }

  // Broken streaks of candlelight, clipped to the ice on this side of each bank.
  for (const l of candles.all()) if (l.stage === 'lit' && vis(l)) {
    for (let i=0; i<12; i++) {
      const x=Math.round(l.ix+(l.ix-l.x)*i*.12+Math.sin(i*5+t*2)), y=Math.round(l.iy+(l.iy-l.y)*i*.18);
      if (!ice.at(x,y)) continue;
      ctx.globalAlpha=(1-i/12)*.42;
      R(ctx,x-2,y,i%2 ? 3 : 5,1,wax[l.hue]);
    }
    ctx.globalAlpha=1;
  }
  // everything standing on the snow, back to front
  for (const e of list) {
    let col = lit;
    if (e.small) {                                       // small things take the light at their feet, so they can stand in shade or lamplight
      const px = Math.round(e.x), py = Math.round(e.y) - 1;
      const base = shaded(px, py) ? li.amb : lit, pl = Lk > 0.01 ? poolAt(px, py, Lk) : [0, 0, 0];
      col = [base[0] + pl[0], base[1] + pl[1], base[2] + pl[2]];
    }
    const img = face(e, fromRight);
    if (e.fall) {                                        // turning about its foot as it comes down
      const u = Math.min(1, e.fall.t);
      ctx.save();
      ctx.translate(e.x, e.y - 2);
      ctx.rotate(e.fall.dir * u * u * u * Math.PI / 2);
      drawTinted(ctx, img, -e.ax, -e.ay + 2, col);
      ctx.restore();
      continue;
    }
    const jog = e.shake && clock - e.shake < 0.22 ? (Math.floor((clock - e.shake) * 28) % 2 ? 1 : -1) : 0;
    const size = pop(e);
    if (size === 1 && e.type) drawKept(e, img, Math.round(e.x) - e.ax + jog, e.y - e.ay, col);
    else drawTinted(ctx, img, Math.round(e.x) - e.ax + jog, Math.round(e.y - e.z) - e.ay, col, size);
    if ((e.type === 'cabin' || e.doorAt) && e.door > 0) drawTinted(ctx, openDoor(e.doorAt[2], e.doorAt[3]), e.x - e.ax + e.doorAt[0], e.y - e.ay + e.doorAt[1], lit);
    if (e.sails) drawTinted(ctx, sails(still ? 0 : Math.floor(sailA / (Math.PI / 2) * SAIL_N) + e.seed * 5), e.x - e.ax + e.sails[0] - SAIL_R, Math.round(e.y - e.z) - e.ay + e.sails[1] - SAIL_R, col);      // a mill's sails, turning
    if (e.type === 'fire' && e.form === 'lit') flames(ctx, e.x, e.y - 2, t, Math.min(1, e.age / 2 + 0.35));
    if (e.deco) {                                        // a string of lights on its way up the tree
      const gl = e.lightsAll || [], from = img.height * (1 - e.deco);
      for (const [gx, gy, c] of gl) if (gy >= from) R(ctx, e.x - e.ax + gx, e.y - e.ay + gy, 1, 1, c);
    }
    if (e.tow) {                                         // a sled dragged along behind, up a hill
      const s = e.tow, sx = Math.round(s.x), sy = Math.round(s.y);
      drawTinted(ctx, sled(s.dir), sx - 5, sy - 3, col);
      if (s.load) drawTinted(ctx, yuleLoad(s.dir), sx - 7, sy - 7, col);      // with the midwinter tree on it
      ctx.fillStyle = css([col[0] * 0.45, col[1] * 0.38, col[2] * 0.32]);
      for (let k = 0; k <= 6; k++) ctx.fillRect(Math.round(sx + s.dir * 4 + (e.x - sx - s.dir * 4) * k / 6), Math.round(sy - 2 + (e.y - 5 - sy + 2) * k / 6), 1, 1);
    }
    if (e.sled) {                                        // under the child, with a rope to whoever is pulling
      const o = e.sled.to;
      drawTinted(ctx, sled(e.sled.dir), Math.round(e.x) - 5, Math.round(e.y) - 3, col);
      if (o) { const n = 8, x0 = e.x + e.sled.dir * 5, y0 = e.y - 2; ctx.fillStyle = css([col[0] * 0.45, col[1] * 0.38, col[2] * 0.32]); for (let k = 0; k <= n; k++) ctx.fillRect(Math.round(x0 + (o.x - x0) * k / n), Math.round(y0 + (o.y - 5 - y0) * k / n + Math.sin(k / n * Math.PI) * 2), 1, 1); }
    }
    if (e.lines) {                                       // harness: a shaft and the reins, from the sleigh to the horse
      ctx.fillStyle = css([col[0] * 0.3, col[1] * 0.25, col[2] * 0.22]);
      for (const [ax, ay, bx, by, sag] of e.lines) { const n = Math.max(1, Math.abs(bx - ax), Math.abs(by - ay)); for (let k = 0; k <= n; k++) ctx.fillRect(Math.round(ax + (bx - ax) * k / n), Math.round(ay + (by - ay) * k / n + Math.sin(k / n * Math.PI) * sag), 1, 1); }
    }
    if (e.prop) {
      const r = Math.round(e.prop.r), bx = Math.round(e.prop.x), by = Math.round(e.prop.y) - r;
      disc(ctx, bx, by + 1, r, r, css([col[0] * 0.8, col[1] * 0.86, col[2] * 0.94])); disc(ctx, bx, by, r, Math.max(0, r - 1), css(col));
    }
  }
  ctx.fillStyle = css(lit);
  for (const p of plops) ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
  for (const p of bits) {
    ctx.fillStyle = p.c ? css([p.c[0] * lit[0] / 255, p.c[1] * lit[1] / 255, p.c[2] * lit[2] / 255]) : css(lit);
    ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
  }
  ctx.fillStyle = css(lit);
  for (const b of folk.balls) ctx.fillRect(Math.round(b.x0 + (b.x1 - b.x0) * b.t), Math.round(b.y0 + (b.y1 - b.y0) * b.t - Math.sin(b.t * Math.PI) * 9), 2, 2);
  for (const b of birds) drawTinted(ctx, b.img, Math.round(b.x) - 1, Math.round(b.y) - b.img.height + 1, lit);
  for (const b of tits) drawTinted(ctx, b.img, Math.round(b.x) - 1, Math.round(b.y) - b.img.height + 1, lit);
  const smoke = css([lit[0] * 0.9 + 12, lit[1] * 0.9 + 12, lit[2] * 0.9 + 12]);
  for (const p of puffs) {
    const r = p.age < 0.5 ? 1 : p.age < 1.4 ? 2 : p.age < 3.2 ? 3 : 2;
    ctx.globalAlpha = p.age < 1 ? 0.8 : p.age < 2 ? 0.6 : p.age < 3.2 ? 0.4 : 0.2;
    disc(ctx, Math.round(p.x), Math.round(p.y), r, r, smoke);
  }
  ctx.globalAlpha = 1;

  // mist lies over everything but the lights
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  sky.drawMist(ctx, camX, camY, LW, LH, [lit[0] * 0.82 + 34, lit[1] * 0.82 + 36, lit[2] * 0.84 + 36]);
  ctx.setTransform(1, 0, 0, 1, -camX, -camY);

  // lit windows and lanterns, and their glow
  if (li.L > 0.01) {
    const warm = v => 'rgba(255,196,110,' + (v * Lk).toFixed(3) + ')';
    for (const c of cabins) {
      if (!vis(c)) continue;
      const ox = c.x - c.ax, oy = c.y - c.ay;
      if (c.win) c.panes.forEach((p, i) => {
        const w = c.win[i], k = w.k * Math.min(1, li.L * 1.4);
        if (k < 0.03) return;
        const mx = ox + p[0] + (p[2] >> 1), my = oy + p[1] + (p[3] >> 1);
        disc(ctx, mx, my, p[2], p[3], warm(0.15 * w.k)); disc(ctx, mx, my, Math.ceil(p[2] * 0.7), Math.ceil(p[3] * 0.7), warm(0.16 * w.k));
        ctx.globalAlpha = k;
        panes(ctx, ox, oy, [p], true);
        if (w.shade > -1 && w.k > 0.5) {                 // somebody's shape going by
          const sx = Math.round(p[0] + p[2] / 2 - 1 + w.sdir * w.shade * (p[2] / 2 + 1));
          const l = Math.max(p[0], sx), r = Math.min(p[0] + p[2], sx + 3);
          if (r > l) R(ctx, ox + l, oy + p[1] + 2, r - l, p[3] - 2, '#7a4a2c');
          if (sx + 1 >= p[0] && sx + 1 < p[0] + p[2]) R(ctx, ox + sx + 1, oy + p[1] + 1, 1, 1, '#7a4a2c');
        }
        ctx.globalAlpha = 1;
      });
    }
    for (const w of works) {                             // and of the hall and the sauna, while anyone is in
      if (!w.panes || !(w.lit > 0.03) || !vis(w)) continue;
      const ox = w.x - w.ax, oy = w.y - w.ay;
      w.panes.forEach((p, i) => {
        const mx = ox + p[0] + (p[2] >> 1), my = oy + p[1] + (p[3] >> 1);
        disc(ctx, mx, my, p[2], p[3], warm(0.15 * w.lit)); disc(ctx, mx, my, Math.ceil(p[2] * 0.7), Math.ceil(p[3] * 0.7), warm(0.16 * w.lit));
        ctx.globalAlpha = w.lit * Math.min(1, li.L * 1.4);
        panes(ctx, ox, oy, [p], true);
        const ph = (t * 0.55 + i * 0.37 + w.x) % 1.7;     // with a few in there, shapes keep crossing the light
        if (w.inside > 1 && ph < 1 && p[2] > 3) R(ctx, ox + p[0] + Math.min(p[2] - 2, Math.floor(ph * p[2])), oy + p[1] + 2, 2, p[3] - 2, '#7a4a2c');
        ctx.globalAlpha = 1;
      });
    }
    for (const l of lanterns) if (!l.out) for (const [dx, dy] of l.lamps) {
      const k = l.form === 'dim' ? 0.45 : 1;
      disc(ctx, l.x + dx, l.y + dy + 1, 6, 6, warm(0.14 * k)); disc(ctx, l.x + dx, l.y + dy + 1, 3, 3, warm(0.2 * k));
      ctx.globalAlpha = Math.min(1, li.L * 1.4) * k;
      R(ctx, l.x + dx, l.y + dy, 1, 2, '#ffe9a8');
      ctx.globalAlpha = 1;
    }
    for (const p of hills) if (p.form === 'lit' && vis(p)) HILL_TORCH.forEach((_, k) => { const [dx, dy] = hillTorch(k); disc(ctx, p.x + dx, p.y + dy - 5, 4, 4, warm(0.14)); ctx.globalAlpha = Math.min(1, li.L * 1.4); R(ctx, p.x + dx, p.y + dy - 6, 1, 2, '#ffe9a8'); ctx.globalAlpha = 1; });
    for (const m of snowmen) if (m.form === 'watchman' && !m.away && vis(m)) { disc(ctx, m.x + 5, m.y - 3, 5, 5, warm(0.13)); disc(ctx, m.x + 5, m.y - 3, 2, 2, warm(0.2)); }
    for (const w of works) if (w.form === 'built' && w.glow && SHOPS.includes(w.type) && vis(w)) for (const [gx, gy] of w.glow.slice(0, w.glowN ?? w.glow.length)) { disc(ctx, w.x - w.ax + gx, w.y - w.ay + gy, 4, 4, warm(0.11)); disc(ctx, w.x - w.ax + gx, w.y - w.ay + gy, 2, 2, warm(0.16)); }
  }
  // strings of lights and other small things that shine once the lamps are lit; an owl's eyes only show in full dark
  if (li.L > 0.01) for (const e of list) {
    if (!e.glow) continue;
    for (const [gx, gy, col, eyes, k] of e.glow) {
      const tw = k === undefined ? 1 : 0.78 + 0.22 * Math.sin(t * 1.7 + k * 2.4);      // strings of lights twinkle
      ctx.globalAlpha = eyes ? Math.max(li.night, e.wake && clock - e.wake < 4 ? 1 : 0) * (Math.sin(t * 0.7 + e.x) > -0.9 ? 1 : 0) : Math.min(1, li.L * 1.4) * tw;
      const X = Math.round(e.x) - e.ax + gx, Y = Math.round(e.y) - e.ay + gy;
      R(ctx, X, Y, 1, 1, col);
      if (k !== undefined) { ctx.globalAlpha *= (e.type === 'pine' || e.type === 'yule') && gy < 3 ? 0.5 : 0.26; R(ctx, X - 1, Y, 3, 1, col); R(ctx, X, Y - 1, 1, 3, col); }
    }
  }
  ctx.globalAlpha = 1;

  for (const p of sparks) {
    ctx.globalAlpha = 1 - p.age / p.life;
    R(ctx, Math.round(p.x), Math.round(p.y), 1, 1, p.age < p.life * 0.5 ? '#ffd46e' : '#f2813a');
  }
  ctx.globalAlpha = 1;
  drawFireworks();
  if (li.L > 0.01) for (const v of people) if (!v.hide && v.held === 'lantern') { ctx.globalAlpha = 0.9; disc(ctx, Math.round(v.x) + v.dir * 3, Math.round(v.y) - 5, 3, 3, warmth(0.16 * Lk)); R(ctx, Math.round(v.x) + (v.dir > 0 ? 3 : -4), Math.round(v.y) - 6, 2, 2, '#ffe9a8'); }
  const dash = li.L > 0.01 && sleigh.lamp();
  if (dash) { ctx.globalAlpha = 0.9; disc(ctx, dash.x, dash.y, 3, 3, warmth(0.16 * Lk)); R(ctx, dash.x, dash.y, 1, 1, '#ffe9a8'); }
  ctx.globalAlpha = 1;
  for (const n of notes) {                               // a tune on the air, or something carved on a tree
    const x = Math.round(n.x + Math.sin(n.age * 3 + n.ph) * 2), y = Math.round(n.y);
    ctx.globalAlpha = Math.min(1, (2.2 - n.age) * 1.2) * 0.9;
    if (n.kind === 'heart') { R(ctx, x, y, 2, 1, '#e2574c'); R(ctx, x + 3, y, 2, 1, '#e2574c'); R(ctx, x, y + 1, 5, 1, '#e2574c'); R(ctx, x + 1, y + 2, 3, 1, '#c2483c'); R(ctx, x + 2, y + 3, 1, 1, '#c2483c'); }
    else {
      const ink = n.ink || '#fff0c0';
      R(ctx, x, y + 3, 2, 2, ink); R(ctx, x + 2, y, 1, 4, ink); R(ctx, x + 3, y, 1, 2, ink);
    }
  }
  ctx.globalAlpha = 1;
  wonders.over(ctx);
  for (const v of people) if (!v.hide && v.bubble > 0) {  // talking
    const x = Math.round(v.x) - 3, y = Math.round(v.y - v.z) - (v.kid ? 17 : 19), n = Math.floor(clock * 3) % 4;
    ctx.globalAlpha = Math.min(0.85, v.bubble * 2);
    R(ctx, x, y, 8, 4, '#f4f8fd'); R(ctx, x + 1, y - 1, 6, 6, '#f4f8fd'); R(ctx, x + 2, y + 5, 2, 1, '#f4f8fd');
    for (let k = 0; k < Math.min(3, n + 1); k++) R(ctx, x + 1 + k * 2 + (k ? 0 : 0), y + 1, 1, 1, '#5a6ea6');
  }
  ctx.globalAlpha = 1;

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
  if ((cur.on || (stringing && stringing.far)) && !over && tool !== 'move') {      // (a finger has no pointer, but a string it is dragging out is still shown)
    const x = Math.round(wx()), y = Math.round(wy());
    if (tool === 'shovel') {
      const it = pick(x, y);
      if (it) silhouette(ctx, it.img, it.x - it.ax, it.y - it.ay, 'rgba(232,96,84,0.6)');
      else if (pathG[cellOf(x, y)]) disc(ctx, Math.round(x / PC) * PC, Math.round(y / PC) * PC, 2, 2, 'rgba(232,96,84,0.5)');
      else if (ice.at(x, y)) disc(ctx, x, y, BITE[0], BITE[1], 'rgba(232,96,84,0.4)');      // the bite it would take out of the ice
    } else if (tool === 'pond') {                           // the brush
      disc(ctx, x, y, BRUSH[0], BRUSH[1], owned(x, y) && ice.cells() < iceCap() && land.slope(x, y) <= ICE_LEVEL ? 'rgba(137,169,201,0.5)' : 'rgba(232,96,84,0.4)');
    } else if (tool === 'path') {
      const ok = owned(x, y) && !blockG[cellOf(x, y)];
      disc(ctx, Math.round(x / PC) * PC, Math.round(y / PC) * PC, 2, 2, ok ? 'rgba(150,168,204,0.8)' : 'rgba(232,96,84,0.5)');
    } else if (tool === 'lights') {                      // what the lights would go on, picked out; and a string on its way from one thing to the next
      const from = stringing && stringing.far ? stringing.from : null, it = lightAt(x, y), A = from && hook(from, x);
      if (it && it !== from && (from ? hook(it, from.x) : true)) silhouette(ctx, it.img, it.x - it.ax, it.y - it.ay, 'rgba(255,224,150,0.42)');
      if (A) {
        const B = (it && it !== from && hook(it, from.x)) || { x, y }, d = Math.hypot(B.x - A.x, B.y - A.y), n = Math.max(1, Math.ceil(d / 3));
        ctx.fillStyle = d <= STRING_MAX ? 'rgba(255,224,150,0.9)' : 'rgba(232,96,84,0.7)';
        for (let k = 0; k <= n; k++) ctx.fillRect(Math.round(A.x + (B.x - A.x) * k / n), Math.round(A.y + (B.y - A.y) * k / n + Math.sin(k / n * Math.PI) * Math.min(10, 2 + d * 0.07)), 1, 1);
      }
    } else if (drag || !ribbonStory(x, y)) {
      const g = getGhost(), ax = g.ax ?? (g.img.width >> 1), ay = g.ay ?? g.img.height;
      if (canPlace(tool, x, y) && counts[tool] < cap(tool)) {
        ctx.globalAlpha = 0.62;
        drawTinted(ctx, g.img, x - ax, y - ay, lit);
        if (g.sails) drawTinted(ctx, sails(0), x - ax + g.sails[0] - SAIL_R, y - ay + g.sails[1] - SAIL_R, lit);
        ctx.globalAlpha = 1;
      } else silhouette(ctx, g.img, x - ax, y - ay, 'rgba(232,96,84,0.5)');
    }
  }

  // while the scene builds itself: what is about to be put down, faintly, a moment before it is
  const hand = posing ? null : kiosk.hand();
  if (hand) {
    const x = Math.round(hand.x), y = Math.round(hand.y);
    if (hand.type === 'path' || hand.type === 'ice') disc(ctx, Math.round(x / PC) * PC, Math.round(y / PC) * PC, 2, 2, hand.type === 'ice' ? 'rgba(170,214,232,0.85)' : 'rgba(150,168,204,0.8)');
    else if (hand.type === 'lights') { for (const it of hand.on) if (!it.dead) silhouette(ctx, it.img, it.x - it.ax, it.y - it.ay, 'rgba(255,224,150,' + (0.4 * Math.min(1, hand.t / 0.5)).toFixed(2) + ')'); }
    else {
      const g = look(hand.type, LIFE[hand.type].start, seedN, 0, hand.type === 'cabin' ? nextStyle() : wild(hand.type, seedN));
      ctx.globalAlpha = 0.62 * Math.min(1, hand.t / 0.5);
      drawTinted(ctx, g.img, x - (g.ax ?? (g.img.width >> 1)), y - (g.ay ?? g.img.height), lit);
      ctx.globalAlpha = 1;
    }
  }

  if (bury > 0.25) snowIn((bury - 0.25) / 0.75, [lit[0] * 0.957, lit[1] * 0.973, lit[2] * 0.992]);      // and then everything else, in snow as the light has it

  // falling snow, in front of everything and fixed to the screen
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = css([lit[0] * 0.45 + 140, lit[1] * 0.45 + 140, lit[2] * 0.45 + 140]);
  let shown = bury > 0 ? flakesFx.length : flakesFx.length * Math.min(1, sky.fall * 0.62);
  const streak = Math.round(sky.storm * 3);
  for (const f of flakesFx) {
    if (shown-- <= 0) break;
    ctx.globalAlpha = f.a;
    const s = f.big || bury > 0.15 ? 2 : 1;
    ctx.fillRect(f.x | 0, f.y | 0, s + streak, s);
  }
  ctx.globalAlpha = 1;
  for (const s of splats) {                              // snowballs that were meant for you
    if (s.t < 0.4) { const k = s.t / 0.4, r = Math.round(1 + k * k * 9); disc(ctx, Math.round(s.x0 + (s.x - s.x0) * k), Math.round(s.y0 + (s.y - s.y0) * k - Math.sin(k * Math.PI) * 22), r, r, css([lit[0] * 0.5 + 125, lit[1] * 0.5 + 125, lit[2] * 0.5 + 125])); continue; }
    const t2 = s.t - 0.4;
    ctx.globalAlpha = t2 > 3.2 ? Math.max(0, (4.6 - t2) / 1.4) : 1;
    const c1 = css([lit[0] * 0.4 + 150, lit[1] * 0.4 + 150, lit[2] * 0.4 + 150]), c2 = css([lit[0] * 0.5 + 95, lit[1] * 0.5 + 105, lit[2] * 0.5 + 122]), X = Math.round(s.x), Y = Math.round(s.y);
    const rim = css([lit[0] * 0.4 + 70, lit[1] * 0.42 + 92, lit[2] * 0.36 + 130]);      // a cold edge, or it would be lost against the snow
    disc(ctx, X + 1, Y + 2, 11, 9, rim);
    for (let k = 0; k < 11; k++) {
      const a = k * 0.571, d = 8 + hash2(s.seed, k + 20) * 12, r = 1 + Math.floor(hash2(s.seed, k + 40) * 3);
      disc(ctx, X + 1 + Math.round(Math.cos(a) * d), Y + 1 + Math.round(Math.sin(a) * d * 0.9), r, r, rim);
    }
    for (let k = 0; k < 11; k++) {
      const a = k * 0.571 + hash2(s.seed, k), d = 8 + hash2(s.seed, k + 20) * 12, r = 1 + Math.floor(hash2(s.seed, k + 40) * 3);
      disc(ctx, X + Math.round(Math.cos(a) * d), Y + Math.round(Math.sin(a) * d * 0.9), r, r, c1);
      if (k % 2) { const l = Math.round(Math.min(1, t2 / 3) * (6 + hash2(s.seed, k + 60) * 18)), dx = X + Math.round((hash2(s.seed, k + 80) - 0.5) * 16); R(ctx, dx, Y + 5, 2, l, c1); R(ctx, dx, Y + 5 + l, 2, 2, c2); }
    }
    disc(ctx, X, Y + 1, 10, 9, c2); disc(ctx, X - 1, Y, 10, 8, c1);
  }
  ctx.globalAlpha = 1;
}

/* ---------- camera ---------- */
// The view may slide a little past the world's edge so nothing ends up stuck under the controls. The controls stay the
// same size on the page whatever the zoom, so the margins are scaled by it (at the usual distance they are as they were).
function clampCam() {
  const fit = (v, view, world, lo, hi) => world + lo + hi <= view || world <= view ? (world - view) / 2 : clamp(v, -lo, world - view + hi);    // (zoomed right out, the whole map sits in the middle)
  const z = basePX / PX;
  cam.x = fit(cam.x, LW, WW, 12 * z, 12 * z);
  cam.y = fit(cam.y, LH, WH, 34 * z, 84 * z);
  camX = Math.round(cam.x); camY = Math.round(cam.y);
  // The scene is only ever drawn at whole pixels, which makes a slow glide judder. So while the view moves on its own
  // the canvas itself is slid by the part of a pixel left over, a device pixel at a time (layout gives it one to spare).
  if (slip) {
    const n = Math.round(PX * DPR), s = 'translate(' + Math.round((camX - cam.x) * n) / DPR + 'px,' + Math.round((camY - cam.y) * n) / DPR + 'px)';
    if (s !== slid) cv.style.transform = slid = s;
  }
}
let slip = 0, slid = '', DPR = 1;
function panBy(dx, dy) { cam.x += dx; cam.y += dy; clampCam(); }

// Zoom. `zoomTo` is the CSS px per art pixel the player has asked for (0 until they do); `layout` snaps it to a whole number
// of device pixels, so a pinch moves smoothly through it and the picture only changes when the next step is reached.
// Whatever is under (px, py) on the page stays there; with no point given, the middle of the view.
let zoomTo = 0, zoomLo = 1, zoomHi = 8, basePX = 2.5;
function zoomBy(k, px, py) {
  if (watching || walking) return;
  const st = stage.getBoundingClientRect();
  if (px == null) { px = st.left + st.width / 2; py = st.top + st.height / 2; }
  let r = cv.getBoundingClientRect();
  const ax = cam.x + (px - r.left) / PX, ay = cam.y + (py - r.top) / PX, was = PX;
  const cx = r.left + cur.x * PX, cy = r.top + cur.y * PX;                 // the pointer, on the page
  zoomTo = clamp((zoomTo || PX) * k, zoomLo, zoomHi);
  if (clamp(Math.round(zoomTo * DPR) / DPR, zoomLo, zoomHi) === was) return;      // not yet at the next step
  layout();
  r = cv.getBoundingClientRect();
  cam.x = ax - (px - r.left) / PX; cam.y = ay - (py - r.top) / PX; clampCam();
  cur.x = (cx - r.left) / PX; cur.y = (cy - r.top) / PX;
}
// One step in or out, for the keys: at least a device pixel, and about a quarter when the pixels are big.
function zoomStep(dir, px, py) {
  if (watching || walking) return;
  const n = Math.round(PX * DPR), to = dir > 0 ? Math.max(n + 1, Math.round(n * 1.25)) : Math.min(n - 1, Math.round(n / 1.25));
  zoomTo = PX;
  zoomBy(to / n, px, py);
}

function layout() {
  const r = stage.getBoundingClientRect();
  const vw = r.width > 10 ? r.width : 800, vh = r.height > 10 ? r.height : 600;
  const dpr = window.devicePixelRatio || 1;
  const want = clamp(Math.sqrt(vw * vh) / 400, 2, watching ? 6 : 3);     // about 2.5 CSS px per art pixel on a laptop; closer in on a big screen that is only being watched
  basePX = Math.max(1, Math.round(want * dpr)) / dpr;      // a whole number of device pixels, so the art stays crisp
  // How far the player may zoom: out until the whole map (with the margins clampCam allows) is in view, in to 8 CSS px.
  zoomLo = Math.max(1, Math.floor(Math.min(vw / (WW + 24), vh / (WH + 118)) * dpr)) / dpr;
  zoomHi = Math.max(basePX, Math.round(8 * dpr) / dpr);
  if (zoomTo) zoomTo = clamp(zoomTo, zoomLo, zoomHi);
  PX = watching || !zoomTo ? basePX : clamp(Math.round(zoomTo * dpr) / dpr, zoomLo, zoomHi);    // Watch keeps its own distance
  DPR = dpr;
  const oldW = LW, oldH = LH;
  slip = watching && !still ? 1 : 0;                       // a pixel to spare all round while the view glides (see clampCam)
  LW = Math.ceil(vw / PX) + slip * 2; LH = Math.ceil(vh / PX) + slip * 2;
  for (const c of [cv, lmC, shC]) { c.width = LW; c.height = LH; }
  maskC.width = LW + PAD * 2; maskC.height = LH + PAD * 2; maskKey = '';
  cv.style.width = (LW * PX) + 'px'; cv.style.height = (LH * PX) + 'px';
  cv.style.left = cv.style.top = (-slip * PX) + 'px';
  if (!slip) cv.style.transform = slid = '';
  ctx.imageSmoothingEnabled = false; sh.imageSmoothingEnabled = false; maskG.imageSmoothingEnabled = false;
  if (!camSet) { camSet = true; cam.x = (bb.x0 + bb.x1) / 2 - LW / 2; cam.y = (bb.y0 + bb.y1) / 2 - LH / 2 + 8; }
  else { cam.x += (oldW - LW) / 2; cam.y += (oldH - LH) / 2; }                         // keep the same spot in the middle
  clampCam();
  flakesFx = [];
  const m = still ? 0 : Math.min(1300, Math.round(LW * LH / 190));       // enough for the worst of it; how many are drawn depends on the weather
  for (let i = 0; i < m; i++) flakesFx.push({ x: rand() * LW, y: rand() * LH, v: 6 + rand() * 13, ph: rand() * 6.283, amp: 2 + rand() * 5, big: rand() < 0.1, a: rand() < 0.45 ? 0.55 : 0.95 });
}

/* ---------- touching things ---------- */
// Everything answers. People and animals always do; of things that stand still, only those whose picture is actually under
// the pointer, and (unless `any`) not trees or rocks, which are touched when there is no room to plant another there.
const opaque = new WeakMap();
function solidAt(it, x, y) {
  const px = Math.round(x) - (it.x - it.ax), py = Math.round(y) - (it.y - it.ay), im = it.img;
  if (px < 0 || py < 0 || px >= im.width || py >= im.height) return false;
  if (!opaque.has(im)) opaque.set(im, im.getContext('2d').getImageData(0, 0, im.width, im.height).data);
  return opaque.get(im)[(py * im.width + px) * 4 + 3] > 0;
}
function hello(v) {
  // From above, a grown-up waves and says a word, and a child throws something. Down among them it is a few words
  // each way, a turn at a time (words, in folk.js), and a child only throws now and then.
  const me = walkerNow(), first = !(v.turn > 0) || clock - (v.spoke ?? -999) > 60;
  // (still looking up from the last touch: nothing more, unless it is you they are talking to, and they have had their say)
  if (v.greet > 0 && !(me && v.chat === me && !v.lob && clock - (v.spoke ?? -999) > 0.9)) return true;
  v.lob = v.kid && (!me || (first && rand() < 0.35));
  v.chat = me; v.thrown = false; v.bubble = 0;
  if (v.lob) {
    v.greet = 1.6;
    moment('splat', v.x, v.y - 12, v.name + ' has seen you.');
    if (me) speak(v, 'Catch!', 1.5, 0.45);
    return true;
  }
  const w = folk.words(v);
  v.greet = me ? 2.3 : 1.3; v.waves = w.turn ? 0 : me ? 0.8 : 9;
  Snd.murmur(pan(v.x), v.who);
  const waved = found.has('moment:wave');
  if (!v.kid) moment('wave', v.x, v.y - 16, v.name + ' waves.');
  if (me) { walk.face(v.x - me.x, (v.y - me.y) * 2); speak(me, w.ask, 1.5); speak(v, w.say, 2.8, 0.6); if (w.turn === 1) moment('word', v.x, v.y - 16, 'A word with ' + v.name + '.'); else if (!w.turn) say(whoIs(v), 3600); }
  else { speak(v, w.say, 2.6); if (!w.turn && waved) say(whoIs(v), 3600); }      // (who they are, once the first wave has been noted)
  return true;
}
function patDog(d) { Snd.bark(pan(d.x)); d.zoom = 2.2; d.za = 0; d.zx = d.x - 14; d.zy = d.y; return true; }
function patCat(k) { k.state = k.state === 'pile' ? 'pile' : 'bolt'; k.dir = -k.dir; Snd.boop(pan(k.x)); return true; }
function callFox(x, y) { fox.bakery = null; fox.pause = 1.2; fox.img = FOXI[x < fox.x ? 1 : 0]; const a = Math.atan2(fox.y - y, fox.x - x) || 1; fox.route = null; fox.tx = clamp(fox.x + Math.cos(a) * 70, 6, WW - 6); fox.ty = clamp(fox.y + Math.sin(a) * 30, 12, WH - 4); fox.nap = false; return true; }
function startDeer() { for (const o of herd) flee(o); return true; }
function shoo(b) { const p = freePerch(b.at); fly(b, p, p ? null : away(b)); return true; }
function shooTit(tit) { if (tit.s.on === tit.f) scatter(tit.f, 4); else titTo(tit, titSpot(tit.f, tit, true) || tit.s); return true; }

// Walk already knows exactly which model was picked. Use the same responses as
// the map without picking a second time through overlapping overhead sprites.
function visit(it, role, me) {
  const P = pan(it.x);
  switch (role) {
    case 'person': return hello(it);
    case 'fort':
      if (it.form === 'wall' && !it.by) {
        it.uses++;
        if (it.uses >= 8) setForm(it, 'fort');
        else applyLook(it);
        changed();
      }
      touch(it,it.x,it.y);
      return;
    case 'dog': it.pet = .75; return patDog(it);
    case 'cat': it.pet = 2.5; Snd.boop(P); return;
    case 'fox': return it === fox && callFox(me.x, me.y);
    case 'deer':
      if (!herd.includes(it)) return false;
      if (!it.mitten) return startDeer();
      it.sniff = 1.6;
      if (!it.greeted) {
        it.greeted = true; it.wait = Math.max(it.wait, 3);
        if (it.goal.t) wood.record(it.goal.t, 1);
        moment('nose', it.x, it.y - 14, 'A cold nose against your mitten.');
      }
      return true;
    case 'bird': return it.f ? it.p >= 1 && shooTit(it) : it.at && shoo(it);
    case 'horse': return sleigh.poke(it.x, it.y);
    case 'hare': case 'bear': case 'visitor': return wonders.poke(me.x, me.y, it);
    case 'squirrel': it.pause = 1.6; it.dir = me.x < it.x ? -1 : 1; Snd.chirp(P); return;
    case 'hay': it.n = 1; Snd.stack(P); burst(it.x, it.y, 5, [217, 184, 96]); return;
  }
  if (it.b && it.kind) stock.greet(it, me.x);
  else touch(it, it.x, it.y);
}
function surface(x, y) {
  return ice.pondAt(x, y) || springs.find(p => springD(p, x, y) < 1) || hills.find(p => onHill(p, x, y)) || null;
}
function poke(x, y, any) {
  if (wonders.poke(x, y)) return true;
  const over = (e, w, h) => !e.hide && Math.abs(e.x - x) <= w && y >= e.y - e.z - h && y <= e.y - e.z + 2;
  const v = personAt(x, y);
  if (v) return hello(v);
  const d = dogs.find(o => over(o, 6, 8));
  if (d) return patDog(d);
  const k = cats.find(o => over(o, 5, 8));
  if (k) return patCat(k);
  if (stock.poke(x, y)) return true;
  if (fox && over(fox, 6, 7)) return callFox(x, y);
  if (sleigh.poke(x, y)) return true;
  const deerHit = herd.find(o => o.lag <= 0 && over(o, 8, 13));
  if (deerHit) return startDeer();
  const b = birds.find(o => o.at && Math.abs(o.x - x) < 4 && Math.abs(o.y - 1 - y) < 4);
  if (b) return shoo(b);
  const tit = tits.find(o => o.p >= 1 && Math.abs(o.x - x) < 4 && Math.abs(o.y - 1 - y) < 4);
  if (tit) return shooTit(tit);
  let it = null;
  // (small things are given a pixel either side: a street lamp's post is one pixel wide, and it is there to be touched)
  const on = o => solidAt(o, x, y) || (o.small && (o.type === 'lantern' || o.type === 'feeder') && (solidAt(o, x - 1, y) || solidAt(o, x + 1, y)));
  for (const o of items) if (!o.flat && !o.away && !o.fall && (any || (o.type !== 'pine' && o.type !== 'oak' && o.type !== 'rock')) && on(o) && (!it || o.y > it.y)) it = o;
  if (!it && tool !== 'path' && tool !== 'pond' && tool !== 'lights') {
    const story = ribbonStory(x, y);
    if (story) { say(story, 5000); Snd.bead(pan(x), 2); return true; }
  }
  if (!it && any) it = surface(x, y);
  if (!it) return false;
  touch(it, x, y);
  return true;
}
/* A few words over somebody's head: text on the page, kept over them wherever the view has them. */
const says = [];
function speak(e, text, secs = 2.6, wait = 0) {
  if (!text || posing) return;
  for (const s of says) if (s.e === e) s.till = Math.min(s.till, clock + wait);      // one thing at a time
  says.push({ e, text, from: clock + wait, till: clock + wait + secs, el: null });
}
function hush() { for (const s of says) if (s.el) s.el.remove(); says.length = 0; }
function showSays() {
  if (!says.length) return;
  const sr = stage.getBoundingClientRect();
  for (let i = says.length - 1; i >= 0; i--) {
    const s = says[i], e = s.e;
    if (clock >= s.till || e.hide || e.dead || watching) { if (s.el) s.el.remove(); says.splice(i, 1); continue; }
    if (clock < s.from) continue;
    if (!s.el) { s.el = document.createElement('p'); s.el.className = 'say'; s.el.textContent = s.text; stage.appendChild(s.el); }
    let p;
    if (walking) p = walk.project(e, e.kid ? 9 : 11);
    else { const r = cv.getBoundingClientRect(); p = [r.left + (e.x - camX + 0.5) * PX, r.top + (e.y - (e.z || 0) - (e.kid ? 12 : 14) - camY) * PX]; }
    s.el.hidden = !p;
    if (p) { s.el.style.left = Math.round(p[0] - sr.left) + 'px'; s.el.style.top = Math.round(p[1] - sr.top) + 'px'; s.el.style.filter = 'brightness(' + (1 - 0.3 * lightNow().night).toFixed(2) + ')'; }
  }
}
function touch(it, x, y) {
  const P = pan(it.x);
  switch (it.type) {
    case 'pine': case 'oak': {
      shakeTree(it);
      Snd.plop(P); if (!still) it.shake = clock;
      if (it.form === 'owl') { Snd.hoot(P); it.wake = clock; }
      else if (it.form === 'nest') Snd.chirp(P);
      else if (it.form === 'festive' || it.lights) Snd.bead(P, Math.floor(rand() * 5));
      else if ((it.form === 'grown' || it.form === 'ancient') && time > 7 && time < 18 && rand() < 0.22 && wonders.squirrel(it)) moment('squirrel', it.x, it.y - 12, 'Out came a squirrel.');
      break;
    }
    case 'cabin': {
      Snd.knock(P);
      const r = folk.knock(it);
      if (r === 'out') { say('Nobody is in.', 2500); moment('knock', it.x, it.y - 20, 'Nobody is in.'); if (it.dog && it.dog.hide) Snd.bark(P); }
      else if (r === 'asleep' && (time > 21 || time < 7)) say('A lamp goes on. Perhaps not at this hour.', 3000);
      break;
    }
    // (a street lamp lit by you at the hour for it is on the lamplighter's round still: they come by, and find it done)
    case 'lantern': it.yours = !!handFor(it); it.out = !it.out; if (it.out) puffs.push({ x: it.x, y: it.y - 11, age: 0.3, vx: 2, ph: 0 }); Snd.tap(P); changed(); break;
    case 'snowman': it.born = clock; burst(it.x, it.y, 4); Snd.boop(P); break;
    case 'rock': burst(it.x, it.y, 6); Snd.stack(P); break;
    case 'fire':
      if (it.form === 'lit') { for (let k = 0; k < 16; k++) sparks.push({ groundY: it.y-2, x: it.x + (rand() - 0.5) * 8, y: it.y - 8, vx: (rand() - 0.5) * 16, vy: -14 - rand() * 22, age: 0, life: 0.9 + rand() * 1.3 }); Snd.ignite(P); }
      else Snd.stack(P);
      break;
    case 'woodpile': Snd.stack(P); it.shake = clock; break;
    case 'gifts': Snd.paper(P); it.shake = clock; break;
    case 'board': Snd.tap(P); it.shake = clock; showBoard(true); break;
    case 'yule': Snd.bead(P, Math.floor(rand() * 5)); if (!still) it.shake = clock; say(it.form === 'lit' ? 'The midwinter tree.' : 'The midwinter tree. ' + midLine(), 4000); break;
    case 'fort': burst(it.x, it.y, 5); Snd.plop(P); break;
    case 'belfry': if (it.form === 'built') { if (!it.toll) it.toll = { n: 1, t: 0 }; } else { Snd.stack(P); it.shake = clock; } break;
    case 'hall': case 'sauna': case 'bakery': case 'store': case 'inn': if (it.form === 'built') Snd.knock(P); else { Snd.stack(P); it.shake = clock; } break;
    case 'smithy': if (it.form === 'built') Snd.anvil(P, true); else { Snd.stack(P); it.shake = clock; } break;
    case 'square': if (it.form === 'built') Snd.ice(P); else Snd.stack(P); it.shake = clock; break;
    case 'barn': if (it.form !== 'built') { Snd.stack(P); it.shake = clock; } else if (!stock.rouse(it)) Snd.knock(P); break;
    case 'well':
      it.shake = clock;
      if (it.form === 'frozen') {                         // three knocks, and it is open: whoever comes for water next will see
        Snd.ice(P); burst(it.x, it.y - 6, 3, [150, 148, 158]);
        if ((it.knocks = (it.knocks || 0) + 1) >= 3) { it.yours = true; openWell(it); Snd.splash(P); say('The ice gives. The well is open.', 3000); }
      } else { Snd.drip(P); if (it.form === 'wishing' && !still) for (let k = 0; k < 5; k++) sparks.push({ groundY: it.y-2, x: it.x + (rand() - 0.5) * 6, y: it.y - 8, vx: (rand() - 0.5) * 5, vy: -8 - rand() * 8, age: 0, life: 0.8 + rand() * 0.6 }); }
      break;
    case 'feeder':
      if (handFor(it)) {                                  // nobody has filled it: seed from you, and it counts as a filling
        it.uses++; it.idle = 0; it.fedAt = folk.feedTime(); it.yours = true; dirty = true;
        burst(it.x, it.y - 9, 4, [217, 184, 96]);
        const to = it.form === 'bare' ? 'stocked' : it.form === 'stocked' && it.uses >= 4 ? 'busy' : '';
        if (to) { setForm(it, to); changed(); }
      } else scatter(it, 4);
      Snd.tap(P); it.shake = clock; break;
    case 'pond': {                                        // a crack runs out across the ice
      Snd.ice(P); wonders.startle(it);
      for (let n = 0; n < 3; n++) { let a = rand() * 6.283, px = x, py = y; for (let k = 0; k < 14; k++) { a += (rand() - 0.5) * 0.9; px += Math.cos(a) * 1.4; py += Math.sin(a) * 0.8; if (ice.depth(px, py) > 2.5) trail.push({ x: Math.round(px), y: Math.round(py), age: 0 }); } }
      break;
    }
    case 'hill': burst(x, y, 7); Snd.plop(P); break;
    case 'spring': for (let k = 0; k < 5; k++) puffs.push({ x: x + (rand() - 0.5) * 8, y, age: 1.2, vx: 2, ph: rand() * 6 }); Snd.plop(P); break;
  }
}
function shakeTree(tree) {
  if (!still) for (let i = 0; i < 12; i++) plops.push({ x: tree.x + Math.round((rand() - 0.5) * tree.hw * 1.6), y: tree.y - tree.h * (0.3 + rand() * 0.6), vy: rand() * 6, end: tree.y - 1 + rand() * 2 });
  for (const b of birds) if (b.at === tree) { const p = freePerch(tree); fly(b, p, p ? null : away(b)); }
}

/* ---------- pointer and keyboard ---------- */
function toArt(ev) {
  const r = cv.getBoundingClientRect();
  cur.x = (ev.clientX - r.left) / PX; cur.y = (ev.clientY - r.top) / PX;
}
let drag = null;                                         // { mode: 'plant' | 'pan' | 'pan2' | 'pending' | 'idle', ... }
const touches = new Map();
const centroid = () => { let x = 0, y = 0; for (const p of touches.values()) { x += p[0]; y += p[1]; } return [x / touches.size, y / touches.size]; };
const spread = () => { const [a, b] = touches.values(); return Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])); };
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
  if (tool === 'lights') {
    if (dragging) { if (stringing && Math.hypot(x - stringing.x0, y - stringing.y0) > 7) stringing.far = true; return; }
    const it = lightAt(x, y), s = it ? null : stringAt(x, y), set = kindOf.lights + 1;
    if (it) stringing = { from: it, x0: x, y0: y, far: false };
    else if (s) {                                        // a tap on a string: the colours in hand, or down it comes
      if (!set || s.set === set) { unhang(s); say('The string comes down.', 2500); } else { s.set = set; s.key = ''; delete s.makers; Snd.bead(pan(s.mx), set - 1); changed(); dirty = true; }
    } else if (!poke(x, y, false)) { Snd.nope(); say('Lights go on a tree or a building. Drag from one to another to hang a string between them.'); }
    if (!it) drag = { mode: 'idle' };
    return;
  }
  if (!dragging && tool !== 'shovel' && poke(x, y, false)) { drag = { mode: 'idle' }; return; }
  if (tool === 'shovel' || tool === 'path') {
    const erase = tool === 'shovel';
    if (erase && !dragging) {
      cur.dig = pathG[cellOf(x, y)] ? 'path' : ice.at(x, y) ? 'ice' : '';      // what the shovel bites into first is what the stroke digs: a path along a bank is not taken with the ice, nor the ice with the path
      // what is buried comes first, so reaching for a glint never takes down the house in front of it
      if (wonders.here(Math.round(x), Math.round(y))) { wonders.dig(Math.round(x), Math.round(y)); drag = { mode: 'idle' }; return; }
      const it = pick(Math.round(x), Math.round(y)), s = it && !it.flat ? null : stringAt(x, y);
      if (s) { unhang(s); drag = { mode: 'idle' }; return; }      // a string of lights, where there is nothing standing in front of it
      if (it) { removeItem(it); cur.lx = x; cur.ly = y; return; }
    }
    // paths are laid, and shovelled away, in one continuous stroke
    const fx = dragging ? cur.lx : x, fy = dragging ? cur.ly : y;
    cur.lx = x; cur.ly = y;
    const a = !(erase && cur.dig === 'ice') && stroke(fx, fy, x, y, erase), b = erase && cur.dig !== 'path' && strokeIce(fx, fy, x, y, true);
    if (a || b) return;
    if (!dragging && erase && owned(x, y)) wonders.dig(Math.round(x), Math.round(y));
    else if (!dragging) {
      if (!erase && poke(x, y, true)) return;
      Snd.nope();
      if (!erase && !owned(x, y)) say('That is past your stakes. A signpost out there sells more land.');
    }
    return;
  }
  if (tool === 'pond') {                                   // ice is painted in one stroke, as a path is laid
    const fx = dragging ? cur.lx : x, fy = dragging ? cur.ly : y;
    cur.lx = x; cur.ly = y;
    if (!dragging) cur.full = false;
    if (strokeIce(fx, fy, x, y, false)) return;
    const full = ice.cells() >= iceCap() - 2;
    if (dragging) { if (full && !cur.full) { cur.full = true; say(ICE_FULL); } return; }
    if (ice.at(x, y)) return;                              // (a stroke may begin out on the ice and go on to the snow)
    Snd.nope();
    say(!owned(x, y) ? 'That is past your stakes. A signpost out there sells more land.' : full ? ICE_FULL : land.slope(x, y) > ICE_LEVEL ? STEEP.pond : 'There is no room for ice just there.');
    return;
  }
  if (!dragging && !canPlace(tool, Math.round(x), Math.round(y)) && poke(x, y, true)) { drag = { mode: 'idle' }; return; }
  if (dragging && (!SPEC[tool].drag || Math.hypot(x - cur.lx, y - cur.ly) < 9)) return;
  if (tryPlace(x, y, dragging, tool, chosen(tool))) { cur.lx = x; cur.ly = y; }
}
const capture = ev => { try { cv.setPointerCapture(ev.pointerId); } catch (e) { /* the pointer is already gone */ } };
cv.addEventListener('pointerdown', ev => {
  if (watching) { watch(false); return; }                // a touch on the snow takes the scene back, and does nothing else
  toArt(ev);
  if (ev.pointerType === 'touch') {
    // one finger places (or pans with the Move tool); two fingers always pan
    touches.set(ev.pointerId, [ev.clientX, ev.clientY]);
    cur.on = false;
    if (touches.size >= 2) { drag = { mode: 'pan2', last: centroid(), d: spread() }; return; }
    drag = tool === 'move' ? { mode: 'pan', lx: ev.clientX, ly: ev.clientY } : { mode: 'pending', x0: ev.clientX, y0: ev.clientY, ax: cur.x, ay: cur.y };
    capture(ev);
    return;
  }
  cur.on = true;
  if (ev.button === 1 || ev.button === 2 || (ev.button === 0 && tool === 'move' && !signAt(wx(), wy()))) {
    drag = { mode: 'pan', lx: ev.clientX, ly: ev.clientY, x0: ev.clientX, y0: ev.clientY, tap: ev.button === 0 };
    capture(ev); ev.preventDefault(); setCursor();
    return;
  }
  if (ev.button !== 0) return;
  drag = { mode: 'plant' };
  capture(ev);
  act(false);
});
cv.addEventListener('pointermove', ev => {
  if (watching) return;
  if (ev.pointerType === 'touch') { if (touches.has(ev.pointerId)) touches.set(ev.pointerId, [ev.clientX, ev.clientY]); }
  else cur.on = true;
  if (drag && drag.mode === 'pan2') {
    const c = centroid(), d = spread();
    panBy(-(c[0] - drag.last[0]) / PX, -(c[1] - drag.last[1]) / PX);     // two fingers pan, and pinch to zoom
    if (Math.abs(Math.log(d / drag.d)) > 0.01) { zoomBy(d / drag.d, c[0], c[1]); drag.d = d; }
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
    if (stringing) { if (ev.type === 'pointerup') { toArt(ev); endString(); } else stringing = null; }
    drag = touches.size ? { mode: 'idle' } : null;
    return;
  }
  if (stringing) { if (ev.type === 'pointerup') { toArt(ev); endString(); } else stringing = null; }
  if (drag && drag.tap && ev.type === 'pointerup' && Math.hypot(ev.clientX - drag.x0, ev.clientY - drag.y0) < 5) { toArt(ev); poke(wx(), wy(), true); }      // a click with the Move tool is just a touch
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
  if (watching) return;
  const k = ev.deltaMode === 1 ? 16 : 1;
  // a pinch on a trackpad comes as the wheel with Ctrl held (in Chrome, Firefox and Edge), as does Ctrl or Cmd with a mouse wheel
  if (ev.ctrlKey || ev.metaKey) { zoomBy(Math.exp(-clamp(ev.deltaY * k, -30, 30) * 0.01), ev.clientX, ev.clientY); return; }
  if (ev.shiftKey && !ev.deltaX) panBy(ev.deltaY * k / PX, 0);
  else panBy(ev.deltaX * k / PX, ev.deltaY * k / PX);
}, { passive: false });
// Safari has a pinch of its own, and sends no wheel for it
let pinchWas = 1;
cv.addEventListener('gesturestart', ev => { ev.preventDefault(); pinchWas = 1; });
cv.addEventListener('gesturechange', ev => {
  ev.preventDefault();
  if (watching || !ev.scale) return;
  zoomBy(ev.scale / pinchWas, ev.clientX, ev.clientY); pinchWas = ev.scale;
});
cv.addEventListener('gestureend', ev => ev.preventDefault());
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
    if (cur.on) { act(false); endString(); }               // (with the keys there is no dragging: lights go on the thing itself)
    ev.preventDefault();
  }
});
const held = new Set();
const PANKEY = { w: [0, -1], a: [-1, 0], s: [0, 1], d: [1, 0] };
window.addEventListener('keydown', ev => {
  if (walking || ev.target instanceof HTMLInputElement || ev.metaKey || ev.ctrlKey || ev.altKey) return;
  const k = ev.key.toLowerCase();
  if (k in PANKEY) { held.add(k); return; }
  if (k === '+' || k === '=' || k === '-' || k === '_') { const r = cv.getBoundingClientRect(); zoomStep(k === '+' || k === '=' ? 1 : -1, cur.on ? r.left + cur.x * PX : null, cur.on ? r.top + cur.y * PX : null); return; }
  const n = (parseInt(ev.key, 10) + 9) % 10;              // 1 to 9, then 0 for the tenth
  if (n >= 0 && n < Math.min(10, toolBtns.length)) chooseTool(toolBtns[n].dataset.tool);
});
window.addEventListener('keyup', ev => held.delete(ev.key.toLowerCase()));
window.addEventListener('blur', () => held.clear());

toolBtns.forEach((b, i) => {
  const ic = ICONS[b.dataset.tool], c = b.querySelector('canvas');
  c.getContext('2d').drawImage(ic, (16 - ic.width) >> 1, 16 - ic.height - ((16 - ic.height) >> 2));
  b.title = NAME[b.dataset.tool] + (i < 10 ? ' (' + (i + 1) % 10 + ')' : '');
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

/* ---------- field notes: every form found so far, and a clue for each one still to find ---------- */
let notesStale = true;
const MOMENT_PIC = {
  trail: () => person(5, false, 'side', 0, 1), timber: () => person(0, false, 'chop', 0, 1), bonfire: () => look('fire', 'laid', 1).img, chat: () => person(2, false, 'front', 2, 1),
  plant: () => person(4, false, 'side', 2, 1, 'sapling'), dog: () => dog(0, 'sit', 1), build: () => person(7, true, 'up', 0, 1), angel: () => person(3, true, 'lie', 0, 1),
  snowball: () => person(8, true, 'throw', 0, 1), mist: () => look('pine', 'grown', 3).img, storm: () => look('pine', 'grown', 12).img,
  dugout: () => person(4, false, 'scoop', 0, 1), aurora: () => look('pine', 'young', 2).img, star: () => look('lantern', 'twin', 1).img, carols: () => person(1, false, 'front', 2, 1, 'book'), sleigh: () => look('gifts', 'wrapped', 1).img,
  walk: () => look('snowman', 'dapper', 2).img, together: () => person(6, false, 'side', 0, 1), sled: () => sled(1), cat: () => cat(1, 'sit', 1), bathe: () => person(2, false, 'bath', 0, 1), hare: () => hare('sit', 1), chase: () => FOXI[0],
  bear: () => bear('soak', 1), pike: () => person(3, false, 'front', 2, 1, 'pike'), wave: () => person(9, false, 'up', 0, 1), splat: () => person(2, true, 'throw', 0, 1), knock: () => look('cabin', 'new', 3, 0, 1).img, squirrel: () => squirrel(0, 1), box: () => FIND_PIC.box, deer: () => deer(true, 'up', 1), startle: () => deer(false, 'step', 1), nose: () => deer(false, 'sniff', 1),
  toll: () => BELL, dance: () => person(11, false, 'up', 0, 1), plunge: () => person(6, false, 'lie', 0, 1), ride: () => horse(0, 'stand', 1),
  stock: () => stockPic('sheep', 0, 'stand', 1), feed: () => person(3, false, 'side', 2, 1, 'hay'), perch: () => stockPic('goat', 0, 'stand', 1),
  water: () => person(3, false, 'side', 2, 1, 'pail'), wish: () => look('well', 'wishing', 1).img, tits: () => look('feeder', 'busy', 1).img, stalk: () => cat(0, 'sit', 1), loft: () => look('oak', 'treehouse', 3).img,
  lamps: () => person(10, false, 'side', 2, 1, 'pole'), hockey: () => person(8, true, 'side', 2, 1, 'hockey'), inn: () => look('inn', 'built', 1).img, open: () => look('store', 'built', 1).img, ski: () => person(4, false, 'skiside', 0, 1),
  bread: () => person(2, false, 'side', 2, 1, 'loaf'), forge: () => look('smithy', 'built', 1).img, market: () => stall(0), sledding: () => sled(1), spill: () => person(7, true, 'lie', 0, 1),
  gaze: () => person(7, true, 'upback', 0, 1), whodunit: () => person(2, false, 'back', 2, 1), already: () => person(10, false, 'side', 2, 1, 'pole', 'lamplighter'),
  search: () => person(3, false, 'up', 0, 1, 'lantern'), foundyou: () => person(6, true, 'sit', 0, 1), kettle: () => person(1, false, 'side', 2, 1, 'kettle'), hat: () => person(7, true, 'side', 2, 1, 'hat'), sledpair: () => person(4, true, 'sit', 0, 1),
  word: () => person(5, true, 'side', 2, 1), ownrun: () => sled(-1), ownman: () => look('snowman', 'fresh', 1).img, lenthand: () => person(5, true, 'scoop', 0, 1),
  notice: () => look('board', 'pinned', 1, 2).img, sent: () => person(5, false, 'side', 2, 1, 'paper'), trade: () => person(5, false, 'front', 2, 1, null, 'baker'), midwinter: () => person(3, false, 'side', 2, 1, 'lantern'),
  fireworks: () => { const c = mk(15, 15), g = c.getContext('2d'); for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283; for (const [r, col] of [[3, '#ffffff'], [5, '#ffd678'], [7, '#ff7a6e']]) R(g, 7 + Math.round(Math.cos(a) * r), 7 + Math.round(Math.sin(a) * r), 1, 1, col); } return c; }
};
// The panel has two pages: the notes themselves, and the village's diary (see "the diary", above).
const diaryEl = $('diary-body'), notesPage = $('notes-page'), notesTitle = $('notes-title');
const keepsake = $('keepsake'), replay = $('play-waltz'), grove = $('grove');
let onDiary = false;
function waltzButton() {
  const off = btnMusic.getAttribute('aria-pressed') !== 'true';
  const label = off ? 'Music off' : Snd.queued() ? 'Starting…' : Snd.playing() ? 'Play again' : 'Play waltz';
  if (replay.textContent !== label) replay.textContent = label;
  if (replay.disabled !== off) replay.disabled = off;
  if (!still) {
    const lit = Snd.sounding();
    for (let k = 0; k < grove.children.length; k++) grove.children[k].classList.toggle('lit', k === lit);
  }
}
replay.addEventListener('click', () => { Snd.waltz(); waltzButton(); });
function showMemory() {
  const song = memory.score, line = memory.recall();
  keepsake.hidden = !song && !line;
  $('waltz').hidden = !song;
  $('memory-line').textContent = line || (song ? 'The opening notes came from the pines.' : '');
  if (!song) return;
  $('waltz-name').textContent = Worlds.name() + ' Waltz';
  grove.replaceChildren(...song.pine.map(m => {
    const n = document.createElement('i');
    n.style.bottom = Math.round((m - 62) * 0.8) + 'px';
    return n;
  }));
  waltzButton();
}
function notesHead() {
  notesTitle.textContent = onDiary ? 'Village diary' : 'Field notes';
  notesCount.textContent = onDiary ? 'Day ' + (sky.day + 1) : found.size + ' of ' + FORM_COUNT + ' found';
  notesPage.textContent = onDiary ? 'Notes' : 'Diary';
}
function buildDiary() {
  diaryStale = false;
  notesHead();
  showMemory();
  diaryEl.textContent = '';
  for (const e of diary) {
    const li = document.createElement('li'), day = document.createElement('b'), words = document.createElement('span');
    day.textContent = 'Day ' + (e[0] + 1); words.textContent = e.slice(1).map(g => g[1]).join(' ');
    if (e[0] === sky.day) li.className = 'today';
    li.append(day, words); diaryEl.appendChild(li);
  }
  if (!diary.length) { const li = document.createElement('li'); li.className = 'diary-none'; li.textContent = 'Nothing has been written yet. The village keeps a line for each day that has something in it.'; diaryEl.appendChild(li); }
  diaryEl.scrollTop = diaryEl.scrollHeight;               // (the latest is at the foot, as in any diary)
}
function turnPage(to) {
  onDiary = to;
  keepsake.hidden = true;
  notesBody.hidden = to; diaryEl.hidden = !to;
  if (to) buildDiary(); else { if (notesStale) buildNotes(); notesHead(); }
}
notesPage.addEventListener('click', () => { Snd.tick(); turnPage(!onDiary); });
function buildNotes() {
  notesStale = false;
  notesHead();
  notesBody.textContent = '';
  for (const type in LIFE) {
    const sec = document.createElement('section'), h = document.createElement('h3'), row = document.createElement('div');
    h.textContent = LIFE[type].title; row.className = 'note-row';
    for (const form in LIFE[type].forms) {
      const f = LIFE[type].forms[form], known = found.has(type + ':' + form), card = document.createElement('div');
      card.className = 'note' + (known ? ' known' : '');
      const pic = document.createElement('div'); pic.className = 'note-pic';
      if (known) {
        const img = look(type, form, 3).img, c = mk(img.width, img.height), k = Math.min(2, 44 / Math.max(img.width, img.height));
        c.getContext('2d').drawImage(img, 0, 0);
        c.style.width = Math.round(img.width * k) + 'px'; c.style.height = Math.round(img.height * k) + 'px';
        pic.appendChild(c);
      } else pic.textContent = '?';
      const name = document.createElement('b'); name.textContent = known ? f.name : 'Not found yet';
      const clue = document.createElement('small'); clue.textContent = known ? '' : f.clue || '';
      card.append(pic, name, clue); row.appendChild(card);
    }
    sec.append(h, row); notesBody.appendChild(sec);
  }
  const sec = document.createElement('section'), h = document.createElement('h3'), row = document.createElement('div');
  h.textContent = 'Goings-on'; row.className = 'note-row';
  for (const key in MOMENTS) {
    const m = MOMENTS[key], known = found.has('moment:' + key), card = document.createElement('div');
    card.className = 'note' + (known ? ' known' : '');
    const pic = document.createElement('div'); pic.className = 'note-pic';
    if (known) {
      const img = (MOMENT_PIC[key] || MOMENT_PIC.wave)(), c = mk(img.width, img.height);      // (one with no picture of its own must not keep the notes from opening)
      c.getContext('2d').drawImage(img, 0, 0);
      c.style.width = Math.min(44, img.width * 2) + 'px';
      pic.appendChild(c);
    } else pic.textContent = '?';
    const name = document.createElement('b'); name.textContent = known ? m.name : 'Not seen yet';
    const clue = document.createElement('small'); clue.textContent = known ? '' : m.clue;
    card.append(pic, name, clue); row.appendChild(card);
  }
  sec.append(h, row); notesBody.appendChild(sec);
  const sec2 = document.createElement('section'), h2 = document.createElement('h3'), row2 = document.createElement('div');
  h2.textContent = 'Under the snow'; row2.className = 'note-row';
  for (const key in FINDS) {
    const f = FINDS[key], known = found.has('find:' + key), card = document.createElement('div');
    card.className = 'note' + (known ? ' known' : '');
    const pic = document.createElement('div'); pic.className = 'note-pic';
    if (known) { const img = FIND_PIC[key], c = mk(img.width, img.height); c.getContext('2d').drawImage(img, 0, 0); c.style.width = img.width * 4 + 'px'; pic.appendChild(c); } else pic.textContent = '?';
    const name = document.createElement('b'); name.textContent = known ? f.name : 'Not found yet';
    const clue = document.createElement('small'); clue.textContent = known ? '' : f.clue;
    card.append(pic, name, clue); row2.appendChild(card);
  }
  sec2.append(h2, row2); notesBody.appendChild(sec2);
}
function showNotes(open) {
  if (open) { worldPanels.close(); card.close(); showBoard(false); }
  if (open && notesStale) buildNotes();
  notesEl.hidden = !open;
  if (open && onDiary) buildDiary();                      // (after it is shown, so that it can be scrolled to its foot)
  if (open) $('notes-close').focus(); else btnNotes.focus();
}
btnNotes.addEventListener('click', () => { Snd.tick(); showNotes(notesEl.hidden); });
$('notes-close').addEventListener('click', () => showNotes(false));
window.addEventListener('keydown', ev => { if (ev.key === 'Escape' && !notesEl.hidden) showNotes(false); if (ev.key === 'Escape') card.close(); });

/* ---------- worlds: naming a new one, opening another (src/worlds.js) ---------- */
// A small picture of the busiest corner of the scene, for the list of worlds. The view goes there, is drawn, and comes
// back before anyone sees it.
function picture() {
  const w = Math.min(96, LW), h = Math.min(60, LH);
  let at = { x: (bb.x0 + bb.x1) / 2, y: (bb.y0 + bb.y1) / 2 }, most = 0;
  for (const a of items) {
    // a house makes a better picture than a wall of trees, so trees only count for so much
    let n = a.type === 'cabin' ? 8 : 0, wood = 0, sx = 0, sy = 0, k = 0;
    for (const b of items) if (Math.abs(a.x - b.x) < w * 0.42 && Math.abs(a.y - b.y) < h * 0.4) {
      if (b.type === 'pine' || b.type === 'oak') wood++; else n += b.type === 'cabin' ? 6 : 2;
      sx += b.x; sy += b.y - b.h * 0.4; k++;
    }
    n += Math.min(5, wood);
    if (n > most) { most = n; at = a.type === 'cabin' ? { x: a.x, y: a.y - a.h * 0.4 } : { x: sx / k, y: sy / k }; }
  }
  const was = { x: cam.x, y: cam.y, on: cur.on, pops, splats };
  cam.x = at.x - LW / 2; cam.y = at.y - LH / 2; cur.on = false; pops = []; splats = [];
  clampCam();
  render();
  const c = mk(w, h), x0 = clamp(Math.round(at.x - camX - w / 2), 0, LW - w), y0 = clamp(Math.round(at.y - camY - h / 2), 0, LH - h);
  c.getContext('2d').drawImage(cv, x0, y0, w, h, 0, 0, w, h);
  cam.x = was.x; cam.y = was.y; cur.on = was.on; pops = was.pops; splats = was.splats;
  clampCam();
  render();
  return c.toDataURL();
}
const about = () => ({ day: sky.day + 1, pic: picture() });
// A photograph for a greeting card (src/card.js): w by h art pixels about the middle of the view (or ox, oy away from
// it), with nothing of the game in it (no stakes, signposts, haze or pointer). The view is made that size, drawn, and
// put back, all before anyone sees it; the picture may show a little more than the window does, or a little less.
// It comes back with how far from the middle it really was (`ox`, `oy`), since it stops at the edge of the world.
let posing = false;
function photo(w, h, ox = 0, oy = 0) {
  const vx = cam.x + LW / 2, vy = cam.y + LH / 2, mx = vx + ox, my = vy + oy, was = { LW, LH, on: cur.on, pops, splats, armed };
  posing = true; cur.on = false; pops = []; splats = []; armed = null;
  for (const f of flakesFx) { f.x *= w / LW; f.y *= h / LH; }
  flakesFx.length = Math.min(flakesFx.length, Math.round(w * h / 190));
  LW = w; LH = h;
  for (const c of [cv, lmC, shC]) { c.width = w; c.height = h; }
  maskC.width = w + PAD * 2; maskC.height = h + PAD * 2; maskKey = '';
  ctx.imageSmoothingEnabled = false; sh.imageSmoothingEnabled = false; maskG.imageSmoothingEnabled = false;
  camX = clamp(Math.round(mx - w / 2), 0, WW - w); camY = clamp(Math.round(my - h / 2), 0, WH - h);
  composeGround();
  render();
  const out = mk(w, h);
  out.getContext('2d').drawImage(cv, 0, 0);
  out.ox = camX + w / 2 - vx; out.oy = camY + h / 2 - vy;
  posing = false; cur.on = was.on; pops = was.pops; splats = was.splats; armed = was.armed;
  LW = was.LW; LH = was.LH;
  composeGround();
  layout();                                              // the canvases their own size again, and the view where it was
  render();
  return out;
}
const titled = () => { document.title = Worlds.name() + ' \u2013 Winter Pixel Diorama'; };
// Music and Sound stay as they are from one world to the next
const SOUNDS = 'winter-diorama-sounds';
try {
  const off = sessionStorage.getItem(SOUNDS) || '';
  if (off.includes('m')) btnMusic.click();
  if (off.includes('s')) btnSfx.click();
} catch (e) { /* they start on */ }
for (const b of [btnMusic, btnSfx]) b.addEventListener('click', () => {
  const off = (btnMusic.getAttribute('aria-pressed') === 'true' ? '' : 'm') + (btnSfx.getAttribute('aria-pressed') === 'true' ? '' : 's');
  try { sessionStorage.setItem(SOUNDS, off); } catch (e) { /* only matters for next time */ }
});
const worldPanels = makeWorldPanels({
  save, about, renamed: titled, tick: () => Snd.tick(),
  shut: () => { if (!notesEl.hidden) showNotes(false); card.close(); showBoard(false); }
});
// The greeting card: a photograph of the scene with a few words under it, to keep or send (src/card.js).
const card = makeCard({
  photo, tick: () => Snd.tick(), world: () => Worlds.name(), tall: () => LH > LW * 1.15,
  shut: () => { if (!notesEl.hidden) showNotes(false); worldPanels.close(); showBoard(false); }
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
  if (Worlds.asks(location.hash) && !Worlds.show) { location.reload(); return; }      // a show has a world of its own, which only a fresh page can open
  if (h === 'kiosk' || Worlds.show) watch(true);
}
window.addEventListener('hashchange', fromHash);

/* ---------- watching: the scene builds itself and the view goes looking (src/kiosk.js) ---------- */
// Watch, or #kiosk in the address, hands the clearing over: the controls go, the clock runs, the screen is kept awake.
// A touch on the snow or any key takes it back. Moving the pointer brings the top bar up for a moment, for the sound,
// the time, and Watch itself.
const btnWatch = $('btn-watch'), WATCH = 'winter-diorama-watch';
let wentFull = false, wakeLock = null, stirT = 0;
function keepAwake() {
  if (!watching || wakeLock || document.visibilityState !== 'visible' || !navigator.wakeLock) return;
  navigator.wakeLock.request('screen').then(l => {
    wakeLock = l;
    l.addEventListener('release', () => { if (wakeLock === l) wakeLock = null; });
    if (!watching) l.release();
  }, () => { /* not allowed here; the screen will sleep when it likes */ });
}
function watch(yes, byHand) {
  if (yes === watching) return;
  watching = yes;
  document.body.classList.toggle('watching', yes);
  document.body.classList.remove('stirred');
  btnWatch.setAttribute('aria-pressed', String(yes));
  // (a show is not remembered: the next world opened in this tab is somebody's own, and nobody asked for that to be built on)
  try { if (yes && !Worlds.show) sessionStorage.setItem(WATCH, '1'); else sessionStorage.removeItem(WATCH); } catch (e) { /* only matters for the next world */ }
  layout();
  showKinds();
  if (yes) {
    cur.on = false; drag = null; stringing = null; held.clear(); touches.clear();
    worldPanels.close(); card.close(); showBoard(false);
    if (!notesEl.hidden) showNotes(false);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();      // so that the next key is nobody's in particular
    setPlaying(true);
    kiosk.start();
    keepAwake();
    // the whole screen, when it was asked for by hand (a browser will not allow it otherwise)
    const el = document.documentElement;
    if (byHand && el.requestFullscreen && !document.fullscreenElement) el.requestFullscreen().then(() => { wentFull = true; }, () => { /* refused: it runs in the window */ });
    say('Watching. The clearing looks after itself now.', 5000);
  } else {
    if (following) walkOn(false);                       // down among them: back up to the view you left
    kiosk.stop();
    clearTimeout(stirT);
    if (wakeLock) wakeLock.release();
    if (wentFull && document.fullscreenElement) document.exitFullscreen();
    wentFull = false;
    if (location.hash === '#kiosk') history.replaceState(null, '', location.pathname + location.search);
    setCursor();
    say('Yours again.', 3000);
  }
}
// The pointer has moved: show the top bar, and put it away again once it has been left alone.
function stir() {
  if (!watching) return;
  document.body.classList.add('stirred');
  clearTimeout(stirT);
  stirT = setTimeout(function calm() {
    if (document.querySelector('.bar.top:hover')) stirT = setTimeout(calm, 1500);
    else document.body.classList.remove('stirred');
  }, 3200);
}
btnWatch.addEventListener('click', () => { Snd.tick(); watch(!watching, true); });
window.addEventListener('pointermove', stir, true);
window.addEventListener('keydown', ev => {
  if (!watching || ev.metaKey || ev.ctrlKey || ev.altKey || ['Shift', 'Control', 'Alt', 'Meta'].includes(ev.key)) return;
  if (ev.key === 'Escape' && document.fullscreenElement) return;      // the browser's key for leaving the whole screen, where a browser lets the page see it at all
  // keys pressed on the controls work the controls; anywhere else, and Escape anywhere, they take the scene back
  if (ev.key !== 'Escape' && ev.target instanceof Element && ev.target.closest('.bar, .notes')) { stir(); return; }
  ev.preventDefault(); ev.stopImmediatePropagation();
  watch(false);
}, true);
// A show is for a screen left on all day, which would otherwise come to the end of its village and stay there: once
// it has run its hours the scene is thrown away and the page started again, on fresh snow with a number of its own.
// The hours are counted while it is being watched, and saved, so a page that is loaded again carries on. Taken back,
// it waits: the address still says #show, so Watch, or loading the page again, goes on with it.
// It ends as it says: for the last minute or so the snow comes down heavily, and then it closes over the village, the
// paths first and then the roofs (`bury`, and snowIn in render), until there is only snow; the page behind is the same
// white, and the new clearing arrives out of it.
const END_SNOW = 70;
let endSaid = false, closedAt = 0;
function showOn(dt) {
  if (!Worlds.show) return;
  if (closing) { bury = Math.min(1, (performance.now() - closedAt) / 9000); return; }      // (by the clock on the wall, as the fade and the reload are)
  if (!watching) return;
  showFor += dt;
  const all = Worlds.show * 3600;
  // its last night is midwinter (showMid): the snow waits for the lanterns, and comes when they have gone home
  if (mid.last && !mid.spent) showFor = Math.min(showFor, all - END_SNOW - 6);
  else if (mid.last && !mid.snow) { mid.snow = true; showFor = Math.max(showFor, all - END_SNOW); }
  const left = all - showFor;
  if (left < Math.min(END_SNOW, all / 3)) {
    if (sky.kind !== 'snow' && sky.kind !== 'blizzard') sky.set('snow');
    sky.left = Math.max(sky.left, left + 30);            // and it does not let up
    if (!endSaid) { endSaid = true; Snd.waltz(); say('The snow is coming down thicker.', 6000); }
  }
  if (left > 0) return;
  try { localStorage.removeItem(Worlds.key); } catch (e) { /* storage is switched off: there was nothing kept */ }
  Worlds.touch({ day: 0, pic: '' });
  say('Snowed under. A new clearing begins.', 12000);
  closing = true; closedAt = performance.now();          // nothing more is saved, and nothing else gets a word in (see save and say)
  if (following) walkOn(false);                         // back up to the view from above, which is where it happens
  setTimeout(() => document.body.classList.add('over'), 8000);      // buried; then the last of it goes into the page (style.css)
  setTimeout(() => location.reload(), 11800);
}
// leaving the whole screen (Escape, or the browser's own way out) only gives the window back: it goes on watching there
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) wentFull = false; });
document.addEventListener('visibilitychange', keepAwake);

/* ---------- walking: the same scene in three dimensions, with somebody of your own in it (src/walk/) ---------- */
// Walk swaps the picture from above for a 3D one that follows a figure you steer.
// The scene itself goes on as ever underneath: only the drawing changes. The 3D part (and three.js) is loaded the first
// time it is asked for, so the view from above, which is the game, costs nothing more.
const btnWalk = $('btn-walk'), walkCv = $('walk3d');
let walk = null, walking = false, walkLoading = false;
// following: Watch has come down to follow somebody, and nobody is steering. walkedByHand: somebody has walked, so the
// view from above shows their walker. walkBroken: 3D will not start here (no WebGL), or is too slow to watch.
let following = false, walkedByHand = false, walkBroken = false;
const scene3 = {
  WW, WH, CELL, GW, GH, still, marketOn, stepCost,
  items: () => items, people: () => people, dogs: () => dogs, cats: () => cats, herd: () => herd, fox: () => fox,
  birds: () => birds, tits: () => tits, strings: () => strings, works: () => works, cabins: () => cabins, hills: () => hills, ponds: () => ponds,
  visitors: wonders.entities, yard: stock.entities, team: sleigh.team, stalls,
  ground: { base: gndC, dust: dustC, wear: wearC }, groundStamp: () => groundStamp, sceneStamp: () => sceneStamp,
  groundWithoutHills: g => composeGround(g, false), hillAt, land, spec: t => SPEC[t],
  bake() { bakeTrails(6); bakeDusts(6); },
  marks: () => marks, prints: () => prints, printLife: PRINT_LIFE, tracks: () => tracks,
  light: () => lightNow(), time: () => time, clock: () => clock, sunrise: SUNRISE, sunset: SUNSET, moon: MOON,
  lights(t) { gatherLights(t); return lightsNow; },
  sky,
  hand: it => handFor(it),
  candles, fresh,
  // a child who is being looked for, and where they are (null: nobody is); you have found them; and a child to come
  // and help with the snowman you have begun (src/folk.js: `lost`, `foundByYou`, `lendHat`)
  lost: () => folk.lost(),
  foundThem() {
    const me = walkerNow(), f = me && folk.foundByYou();
    if (!f) return false;
    const v = f.v;
    v.chat = me; v.lob = false; v.thrown = false; v.bubble = 0; v.waves = 0; v.greet = 2.6;
    walk.face(v.x - me.x, (v.y - me.y) * 2);
    Snd.murmur(pan(v.x), v.who);
    speak(me, 'There you are!', 1.6); speak(v, f.reply, 2.6, 0.7);
    const words = 'You have found ' + v.name + ', ' + f.where + '.';
    if (found.has('moment:foundyou')) say(words, 5000); else moment('foundyou', v.x, v.y - 16, words);
    return true;
  },
  wantHat: p => !!folk.lendHat(p),
  cell: (x, y) => cellOf(x, y), block: i => blockG[i], soft: i => softG[i], inWall, onHill: (h, x, y) => onHill(h, x, y),
  visit, toss: folk.toss, surface, springs: () => springs, bankOf, sleigh, person, hook: (it, tx) => hook(it, tx), lightSets: LIGHT_SETS,
  route: (m, x, y) => routeTo(m, x, y),
  owned, say: (t, ms) => say(t, ms), Snd,
  // what whoever is out walking can do besides walk and touch (src/walk/walker.js): sled, roll up a snowman, dig out a path
  speak, moment, earn, pan,
  // A log is only taken from the pile when delivered. Leaving Walk or
  // changing your mind never loses wood, and villagers can still use the pile.
  tendFire(f, pile) {
    if (f.by) { say('Somebody is tending the fire.', 2200); return; }
    if (f.form === 'ring') {
      if (!pile || pile.dead || !pile.uses) { say('Bring a log from the woodpile.', 2800); return; }
      setWood(pile, pile.uses - 1);
      f.uses++; applyLook(f); Snd.stack(pan(f.x));
      if (f.uses >= FIRE_LOAD) setForm(f, 'laid');
      else say(FIRE_LOAD - f.uses === 1 ? 'One more log.' : 'Two more logs.', 2200);
    } else if (f.form === 'laid') {
      setForm(f, 'lit'); Snd.ignite(pan(f.x));
    } else return;
    changed();
    return true;
  },
  bits: () => bits, sparks: () => sparks, plops: () => plops, balls: () => folk.balls,
  burst: (x, y, n) => burst(x, y, n),
  throwSnow(x, y, dx, dy) { if (!still) for (let i = 0; i < 9; i++) bits.push({ x: x + dx * 3, y, vx: dx * (18 + rand() * 26), vy: dy * (9 + rand() * 13) - 22 - rand() * 20, end: y + 4 + rand() * 4 + dy * 8 }); },
  // how much snow lies on the laid path within r of a spot (none, where no path is)
  driftAt(x, y, r) {
    let n = 0;
    for (let gy = Math.floor((y - r) / CELL); gy <= (y + r) / CELL; gy++) for (let gx = Math.floor((x - r) / CELL); gx <= (x + r) / CELL; gx++) {
      const i = gy * GW + gx;
      if (gx >= 0 && gy >= 0 && gx < GW && gy < GH && pathG[i] && drift[i] > 0.25 && Math.hypot(gx * CELL + 2 - x, gy * CELL + 2 - y) <= r) n += drift[i];
    }
    return n;
  },
  digOut(x, y, r) { dirty = true; return digOut(x, y, r); },
  // somebody digging their own path close by stops to say so (now and then: not at every shovelful)
  helped(me) {
    const v = people.find(v => !v.hide && v.c.digger === v && !(v.greet > 0) && Math.hypot(v.x - me.x, (v.y - me.y) * 1.3) < 70);
    if (!v || clock - (v.thanked ?? -999) < 25) return;
    v.thanked = clock; v.chat = me; v.lob = false; v.waves = 0.9; v.greet = 1.7;
    Snd.murmur(pan(v.x), v.who);
    speak(v, ['Many hands.', 'Thank you!', 'That is the worst of it.'][Math.floor(rand() * 3)], 2.4, 0.2);
    moment('lenthand', v.x, v.y - 16, 'You and ' + v.name + ' are digging out the path.');
  },
  // open snow: nothing laid, built, frozen or heaped there
  openSnow: (x, y) => { const i = cellOf(x, y); return x > 6 && y > 8 && x < WW - 6 && y < WH - 4 && !blockG[i] && !pathG[i]; },
  pack(x, y, amt) { addWear(x, y, amt); },
  // Keep the walker's exact footfalls in the same snow as all the other prints.
  // A hill (4) is snow too, even though it can't wear down into a path.
  bootprint(x, y, angle, boot) {
    const i = cellOf(x, y);
    if ((blockG[i] && blockG[i] !== 4) || ice.at(x, y) || (pathG[i] && drift[i] <= .35)) return;
    prints.push({ x, y, age: 0, angle, boot });
    checkTrail(x, y);
  },
  runners: (m, ox, oy) => skiTrack(m, ox, oy),
  ran(hl) { hl.uses++; hl.idle = 0; dirty = true; },
  // a snowman of your own: '' if one could stand there, or why not
  snowmanAt: (x, y) => counts.snowman >= cap('snowman') ? 'The clearing has snowmen enough.' : !onLand('snowman', x, y) ? 'That is past the stakes.' : !canPlace('snowman', x, y) || onPath(x, y - 1, 5) ? 'There is no room just here.' : '',
  makeSnowman(x, y) {
    x = Math.round(x); y = Math.round(y);
    if (counts.snowman >= cap('snowman') || !canPlace('snowman', x, y)) return null;
    const it = makeItem('snowman', x, y, seedN++, still ? -9 : clock);
    burst(x, y, 6); Snd.place('snowman', pan(x));
    changed(); dirty = true;
    return it;
  },
  snowmenFull: () => counts.snowman >= cap('snowman'),
  start: () => ({ x: (bb.x0 + bb.x1) / 2, y: (bb.y0 + bb.y1) / 2 + 30 }),
  view2d: () => ({ x: cam.x + LW / 2, y: cam.y + LH / 2, LW, LH, PX: basePX }),     // (the 3D view's pixels follow the usual size, not the zoom)
  lookAt(x, y) { cam.x = x - LW / 2; cam.y = y - LH / 2; clampCam(); }
};
// whoever is out walking, while you are: so that people can turn to them, and children know where to aim
function walkerNow() { return walking && !following && walk ? walk.me : null; }
// Somebody you pass close by, out on their way somewhere, may say hello first: more readily once you have spoken.
let hailed = -99;
function passingBy() {
  const me = walkerNow();
  if (!me || clock - hailed < 7 || walk.busy() || says.some(s => s.e === me)) return;      // (not while you are in the middle of a word with somebody else)
  for (const v of people) {
    if (!folk.mayStop(v) || Math.hypot(v.x - me.x, (v.y - me.y) * 1.6) > 12 || clock - (v.spoke ?? -999) < (v.met ? 70 : 110) || (!v.met && v.who % 3 === 0)) continue;
    hailed = clock;
    const w = folk.words(v);
    v.chat = me; v.lob = false; v.thrown = false; v.bubble = 0; v.waves = 0.8; v.greet = 1.9; v.turn = 1;
    Snd.murmur(pan(v.x), v.who);
    speak(v, w.say, 2.2); speak(me, 'Hello!', 1.5, 0.7);
    say(whoIs(v), 3600);
    return;
  }
}
// the one thing there is to do where the walker stands, on a button, for a finger (E does the same)
const btnDo = $('walk-do');
let doKey = '';
function showDo() {
  const o = walkerNow() ? walk.offer() : null, key = o ? o.label : '';
  if (key === doKey) return;
  doKey = key;
  btnDo.hidden = !o;
  if (o) btnDo.textContent = o.label;
}
btnDo.addEventListener('click', () => { if (walkerNow()) { walk.act(); walkCv.focus(); } });
// With `follow` (somebody to follow), it is Watch going down for a while: nothing is said, Watch goes on, and nobody
// is steered.
async function walkOn(yes, follow = null) {
  if (yes === walking || walkLoading) return;
  if (yes && !walk) {
    walkLoading = true;
    if (!follow) say('Lacing up boots...', 4000);
    try { const m = await import('./walk/world3d.js'); walk = m.makeWorld3D(scene3, walkCv); }
    catch (e) { console.error(e); walkBroken = true; if (!follow) say('The way in would not open.', 4000); walkLoading = false; return; }
    walkLoading = false;
    if (follow && !watching) return;                    // the scene was taken back while it loaded
  }
  if (yes && watching && !follow) watch(false);
  const was = following;
  following = !!(yes && follow);
  if (yes && !follow) walkedByHand = true;
  walking = yes;
  document.body.classList.toggle('walking', yes);
  btnWalk.setAttribute('aria-pressed', String(yes && !following));
  held.clear(); cur.on = false; drag = null; stringing = null;
  hush();
  if (yes) { walk.enter({ follow }); if (!follow) { walkCv.focus(); say('Out for a walk.', 2500); } }
  else { walk.leave(); cv.focus(); if (!was) say('Back above the clearing.', 3000); }
}
// (while Watch is following somebody, Walk takes the scene back and goes for a walk of your own, there)
btnWalk.addEventListener('click', () => { Snd.tick(); if (following) watch(false); walkOn(!walking); });
// and a touch on the picture takes it back, as a touch on the snow does from above
walkCv.addEventListener('pointerdown', () => { if (watching) watch(false); });
window.addEventListener('keydown', ev => { if (walking && ev.key === 'Escape' && !document.pointerLockElement) { ev.preventDefault(); walkOn(false); } });

/* ---------- go ---------- */
if (!load()) for (const [c, r] of START) claimed[r * COLS + c] = 1;
if (land.n !== worldN || land.kind !== landKind) land.shape(worldN, landKind);
buildSnow();
syncPathGrid();
redrawPaths(0, 0, WW - 1, WH - 1);
iceSync();
dirty = false;
for (let i = 0; i < WW * WH / 1300; i++) sparkles.push({ x: Math.floor(rand() * WW), y: Math.floor(rand() * WH), sp: 0.9 + rand() * 1.6, ph: rand() * 6.283 });
if (still) setPlaying(false);
if (Worlds.show) { document.body.classList.add('show'); Snd.start(); }      // nobody is there to click: the sound starts wherever the browser lets it
fromHash();
try { if (sessionStorage.getItem(WATCH)) watch(true); } catch (e) { /* it starts in your hands */ }      // still watching, after a change of world
showTime();
layout();
hud();
showKinds();
if ('ResizeObserver' in window) new ResizeObserver(layout).observe(stage);
else window.addEventListener('resize', layout);
window.addEventListener('pagehide', () => { if (!closing) { save(); Worlds.touch({ day: sky.day + 1 }); } });
titled();
if (Worlds.many()) say(Worlds.name() + '.', 4000);

// A small handle for the test drivers in tools/. Only there under `npm run dev`; the built game does not have it.
if (import.meta.env.DEV) window.diorama = {
  wildlife: () => ({ties:trust.keep(), crumbs:works.filter(fresh).map(w=>w.scraps),
    fox:fox && {x:fox.x,y:fox.y,bakery:fox.bakery?.seed}, following:tits.flatMap(b=>b.s.following ? [b.s.following.who] : []),
    deer:herd.map(d=>({id:d.id,x:d.x,y:d.y,wait:d.wait,run:d.run,door:d.goal.friend?.who,welcome:d.welcomed}))}),
  music: () => Snd.playingNow(),
  candles: () => candles.all().map(({x,y,stage,who,hue})=>({x,y,stage,who,hue})),
  friends: () => friends.keep().map(p => ({ ...p, names: [p.a,p.b].map(id => NAMES[id % NAMES.length]) })),
  ribbons: () => ({
    patterns: people.filter(v => v.me[9]).map(v => ({ who: v.who, name: v.name, ...v.me[9] })),
    bows: strings.filter(s => s.ribbon).map(s => ({ x: s.mx, y: s.my, set: s.set, makers: s.makers, paper: s.paper, busy: s.by?.who }))
  }),
  habits: () => ({ people: people.map(v => ({ name: v.name, who: v.who, tastes: v.me[6], favourite: favourite(v), snow: v.me[7], lesson: v.me[8] })),
    grazing: wood.keep(), herd: herd.map(d => ({ x: d.x, y: d.y, wait: d.wait, run: d.run, curious: d.curious, mitten: d.mitten, sniff: d.sniff })) }),
  memory: () => ({ ...memory.keep(), score: memory.score, line: memory.recall(), playing: Snd.playing(),
    shot: kiosk.outing(), outings: [...memory.active.values()].map(a => ({ kind: a.kind, who: a.v.name, left: a.due - clock, x: a.place.x, y: a.place.y })) }),
  // walk in 3D (true), come back up (false); with no answer, where the walker is and what the 3D view is doing
  walk: async yes => { if (yes !== undefined) await walkOn(!!yes); return walk && walking ? walk.info() : null; },
  stroll: () => kiosk.strollSoon(),                     // while watching: go down and follow somebody at the next chance
  // out walking, for a script: stop the page's own frames (hold), and run the scene and the walker by hand, every step
  // of it, drawing only the last (so that what a picture shows is what the numbers say, however slowly 3D is drawn)
  hold(yes) { heldStill = !!yes; },
  walkStep(secs) { const dt = 1 / 30; for (let t = 0; t < secs; t += dt) { if (playing) passTime(dt); update(dt); walk.frame(dt, dt, t + dt >= secs); passingBy(); } showSays(); showDo(); hud(); setStatus(performance.now() > sayUntil ? hint() : sayText); },
  get walk3d() { return walk; },
  bootprints: () => prints.filter(p => p.boot),
  // where a world pixel is on the page right now, in CSS pixels
  toPage(x, y) { const r = cv.getBoundingClientRect(); return [r.left + (x - camX + 0.5) * PX, r.top + (y - camY + 0.5) * PX]; },
  zoom: () => ({ PX, base: basePX, lo: zoomLo, hi: zoomHi, to: +zoomTo.toFixed(3) }),
  view2d: () => ({ camX, camY, LW, LH }),
  // centre the view on a world pixel
  lookAt(x, y) { cam.x = x - LW / 2; cam.y = y - LH / 2; clampCam(); },
  info: () => ({ items: items.map(i => i.type + ':' + i.form), flakes, plots: nClaimed, day: sky.day, unlocked: [...unlocked], earned: { ...earned }, villagers: people.length, birds: birds.length, market: marketOn(), tits: tits.length, tracks: tracks.length, lamps: lanterns.filter(l => l.form === 'post').map(l => l.out ? 0 : 1).join(''), fox: !!fox, pathCells: pathN, found: found.size, time: +time.toFixed(2), deer: herd.length, dogs: dogs.filter(d => !d.hide).length,
    folk: people.map(v => v.name + (v.kid ? ' (child)' : '') + ': ' + (v.hide ? 'indoors' : v.doing) + ' @' + Math.round(v.x) + ',' + Math.round(v.y)),
    wood: items.filter(i => i.type === 'woodpile').map(i => i.uses), worn: wear.reduce((n, w) => n + (w > 0.55), 0) }),
  // run the scene for a while without drawing it, so a script does not have to wait for things to happen
  step(secs) { for (let t = 0; t < secs; t += 1 / 30) { if (playing) passTime(1 / 30); update(1 / 30); kiosk.update(1 / 30); showOn(1 / 30); } bakeTrails(9999); showTime(); },
  // hand the scene over to itself (true) or take it back (false); says what the builder and the view are doing
  watch(yes) { if (yes !== undefined) watch(!!yes); return kiosk.info(); },
  wonder: k => k ? wonders.force(k) : wonders.act(), buried: () => wonders.spots(), at: () => ({ act: wonders.act(), cats: cats.filter(c => !c.hide).length, who: wonders.entities().map(e => [Math.round(e.x), Math.round(e.y)]) }),
  ride: go => go ? sleigh.force() : sleigh.info(),
  send: what => folk.send(what),
  // the notice board: what is up on it (and who signed), what is waiting to go up, what has been thanked for and sent for; the fireworks; who has a calling, and who is on the way to one
  board: () => { const b = boardOf(); return { up: !!b, at: b ? [b.x, b.y] : null, notices: Object.entries(posted), due: b && b.due ? b.due.key : null, granted: [...granted], sent: { ...sent }, fireworks: fw ? { on: fw.on, left: fw.left, stars: fw.stars.length, at: [fw.x, fw.y] } : null,
    callings: people.filter(v => v.trade).map(v => v.name + ' ' + v.trade), turns: people.filter(v => v.me[3]).map(v => [v.name, v.me[3]]), bury }; },
  sendFor: k => sendFor(k),
  // midwinter: how it stands; with a number, it is that many days off (0: tonight)
  midwinter(n) {
    if (n !== undefined) { mid.day = sky.day + n; mid.done = Math.min(mid.done, sky.day - 1); dirty = true; }
    const y = yuleOf(), r = folk.rite();
    return { day: mid.day, in: toMid(), done: mid.done, last: mid.last, spent: mid.spent, line: midLine(), tree: y ? { form: y.form, uses: y.uses, at: [y.x, y.y] } : null,
      rite: r ? { stage: r.stage, t: +r.t.toFixed(1), all: r.all.filter(v => v.rite === r).length, line: r.line.length, ringed: r.all.filter(v => v.ringed).length, head: Math.round(r.head), len: Math.round(r.L), from: [r.from.x, r.from.y], at: [Math.round(r.x), Math.round(r.y)], lit: r.lit } : null };
  },
  bury: k => { bury = k; },                              // how a show's ending looks, part of the way under
  stock: () => stock.info(),
  weather(kind) { sky.set(kind); return WEATHERS; },
  sky: () => ({ kind: sky.kind, left: sky.left, day: sky.day, aurora: sky.aurora, drift: nearCells.reduce((n, i) => n + drift[i], 0) / (nearCells.length || 1) }),
  setDay(d, aurora) { sky.day = d; if (aurora !== undefined) sky.force = aurora; },
  saveKey: () => Worlds.key,
  // lights: what is strung and hung; light(i, set) strings the i-th item; hang(i, j, set) hangs a string between two (it says why not, if not)
  lights: () => ({ lit: items.filter(i => i.lights).map(i => i.type + ':' + i.form + ' ' + i.lights), strings: strings.map(s => [items.indexOf(s.a), items.indexOf(s.b), s.set]) }),
  light: (i, set) => lightUp(items[i], set), hang: (i, j, set) => hang(items[i], items[j], set),
  // new lights and helping hands: which lights are still news (and whether anybody has stopped under them), who is looking up
  // just now, what a touch would do for each thing that wants one, what has been done by you and not yet found, and the day's line
  news: () => ({ fresh: newLights().map(l => (l.type === 'string' ? 'string' : l.type + ':' + l.form) + ' ' + l.hung + (l.seen ? ' seen' : '')), due: !!news(), gazing: people.filter(v => v.gaze > 0).map(v => v.name),
    hands: items.map((it, i) => [i, handFor(it)]).filter(h => h[1]), yours: items.filter(i => i.yours).map(i => i.type + ':' + i.form), line: dayLine(), says: says.filter(s => clock >= s.from).map(s => s.e.name + ': ' + s.text) }),
  touch: i => touch(items[i], items[i].x, items[i].y),      // as a click on the i-th item would
  // a child being looked for: who, where they went, the places to be tried, who is looking, and how far it has got
  // (send('lost') has a child wander off now); and a hard frost, now, which freezes the well
  hunt: () => folk.hunt(), frost: () => frost(true),
  item: i => items[i],                                   // the i-th item itself, for a script to set up (never sent back: it holds pictures)
  lightAt: (x, y) => { const it = lightAt(x, y); return it ? items.indexOf(it) : -1; },      // what the Lights tool would take hold of there
  // a photograph, as the greeting card takes it, as a data URL
  photo: (w, h) => photo(w, h).toDataURL(),
  moments: () => [...found].filter(k => k.startsWith('moment:')),
  // the diary: every line of it, today's as it stands with its weights, and what each person is remembered for (the line
  // when you point at them, and the two things kept: the one of most note, and the latest); jot(w, words) writes a line
  diary: () => ({ lines: diary.map(diaryLine), today: todays() ? todays().slice(1) : null, said: diarySaid === sky.day, who: people.map(v => ({ name: v.name, about: whoNow(v), touched: whoIs(v), top: v.me[4] || null, late: v.me[5] || null })) }),
  jot: (w, words) => jot(w, words),
  // ice: how much there is and how much the land holds, and each pond's shape (its box, how far its middle is from the bank, how long a rink it has room for)
  ice: () => ({ cells: ice.cells(), cap: iceCap(), ponds: ponds.map(p => ({ form: p.form, uses: p.uses, x: p.x, y: p.y, n: p.ice.n, box: [p.ice.x0, p.ice.y0, p.ice.x1, p.ice.y1], deep: +p.ice.deep.toFixed(1), ring: +p.ice.ring.toFixed(1), span: p.ice.span, bench: p.ice.bench, hole: p.ice.hole })) }),
  iceAt: (x, y) => ({ ice: ice.at(x, y), deep: +ice.depth(x, y).toFixed(2), block: blockG[cellOf(x, y)] }),
  // whoever is out on the ice just now (and how far out from the bank), where each puck is, and what working out the ice afresh costs, in milliseconds
  skaters: () => people.filter(v => v.ice).map(v => ({ name: v.name, doing: v.doing, x: +v.x.toFixed(1), y: +v.y.toFixed(1), deep: +ice.depth(v.x, v.y).toFixed(1), gap: v.at && v.at.ice ? +ice.gap(v.at, v.x, v.y).toFixed(1) : -1, pond: ponds.indexOf(v.at) })),
  pucks: () => ponds.filter(p => p.puck).map(p => [Math.round(p.puck.x), Math.round(p.puck.y), +ice.depth(p.puck.x, p.puck.y).toFixed(1)]),
  // the land: which shape it has, how low and high it goes, and at a spot how high it is and how steep
  land: (x, y) => x === undefined ? { kind: land.kind, lo: +land.lo.toFixed(1), hi: +land.hi.toFixed(1), world: worldN } : { h: +land.h(x, y).toFixed(1), slope: +land.slope(x, y).toFixed(2) },
  can: (type, x, y) => canPlace(type, x, y), slopeIn: (x, y, rx, ry) => +land.slopeIn(x, y, rx, ry).toFixed(2),
  // the way somebody would walk from one spot to another, as points; and the milliseconds it takes to make the land and to shade it
  route: (x0, y0, x1, y1) => [[x0, y0], ...routeTo({ x: x0, y: y0 }, x1, y1)],
  landCost: () => { const t = performance.now(); land.shape(worldN, landKind); const u = performance.now(); land.lit(); return [+(u - t).toFixed(1), +(performance.now() - u).toFixed(1)]; },             // would one go there? (room, your land, and level enough)
  iceCost: () => { const t = performance.now(); for (let i = 0; i < 10; i++) iceSync(); return +((performance.now() - t) / 10).toFixed(2); },
  items: () => items.map(i => ({ type: i.type, form: i.form, x: i.x, y: i.y, uses: i.uses, style: i.style, lights: i.lights || 0, w: i.img.width, h: i.img.height, ax: i.ax, ay: i.ay }))
};

// The evening takes its time, since that is when people are out round the fire; the small hours hurry by.
function passTime(dt) {
  time += dt * (fireSlow() || wonders.slow() || folk.slow() || sleigh.slow() || (time > 22.6 || time < 6 ? 0.4 : 0.07));      // the night waits while something is going on in it
  if (time >= 24) { time -= 24; sky.day++; showMid(); diaryStale = true; }
}
let last = performance.now(), lastSave = last, heldStill = false;
function frame(now) {
  if (heldStill) { last = now; requestAnimationFrame(frame); return; }
  // (never less than nothing: the first frame after a load can be stamped earlier than the moment the page finished
  // starting, and a clock run backwards below zero gave whoever stepped out of a door just then a walking frame of -1)
  const real = Math.max(0, (now - last) / 1000), dt = Math.min(0.05, real);
  last = now;
  if (playing) {
    passTime(dt);
    showTime();
  }
  if (held.size) {
    let dx = 0, dy = 0;
    for (const k of held) { dx += PANKEY[k][0]; dy += PANKEY[k][1]; }
    panBy(dx * 190 * dt, dy * 190 * dt);
  }
  update(dt);
  kiosk.update(dt);
  showOn(Math.min(1, real));                            // by the clock on the wall: a slow screen starts over no later than a quick one
  if (walking) { walk.frame(dt, real); passingBy(); } else render();
  showSays(); showDo();
  hud();
  const pointing = cur.on && !drag && !watching && !walking;
  const who = pointing && (personAt(wx(), wy()) || sleigh.who(wx(), wy()));
  const detail = pointing && !who && ribbonStory(wx(), wy());
  if (who && who.doing) setStatus(whoNow(who));
  else if (detail) setStatus(detail);
  else if (now > sayUntil) setStatus(watching ? kiosk.caption() : hint());      // nobody to give hints to: say who the view is on
  else if (sayText) setStatus(sayText);
  if (notesStale && !notesEl.hidden) buildNotes();
  if (diaryStale && !notesEl.hidden && onDiary) buildDiary();
  if (!notesEl.hidden && onDiary && memory.score) waltzButton();
  if (!boardEl.hidden) refreshBoard();
  if (dirty && now - lastSave > 2000) { lastSave = now; save(); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
