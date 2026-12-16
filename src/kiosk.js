// Watching: the clearing builds itself, and the view goes looking for whatever is worth seeing. A screensaver.
//
// Two things run side by side while it is on.
//
// The builder is a player in no hurry. It has the same purse and the same rules as you: it unlocks what it can afford,
// puts things down a few at a time, lays a street and the lanes off it, buys the next plot once the land it has is full,
// and digs where something is buried. It only ever adds, so it works toward a plan of the whole map (src/plan.js) and
// what it puts down early is still in the right place hours later. It works by day, and stands back while something is
// going on. Everything it does is a "job", a generator that yields once a frame, as in src/folk.js: ask the view over,
// wait for it, show faintly what is about to be put down, put it down.
//
// The director moves the view. It keeps a "shot": someone or something to look at, for a while. Shots are chosen by
// weight from what is about (the sleigh, deer, a bonfire, somebody skating, a lit window) and the view glides from one to
// the next and drifts a little while it holds. Something far more interesting cuts in; so does anything noted in the
// field notes for the first time (note). The builder gets the view for what it is doing when the view is free, and
// otherwise works unseen.
//
// Now and then the director goes down into the clearing in 3D (src/walk/) and follows one of the villagers about for a
// minute (stroll), then comes back up to the view from above. The builder carries on meanwhile, unseen.
//
// G is the game's side of things, passed in by main.js.
import { clamp } from './util.js';
import { approach, glideStep, probability, shotFeatures } from './director.js';
import { framing } from './framing.js';
import { makePlan } from './plan.js';

// How much someone out of doors is worth watching, by what they are doing (the first that their label contains).
const KEEN = [['looking for', 7.5], ['home with', 6.5], ['kettle', 6.5], ['thawing', 7], ['bucket', 6], ['midwinter', 7], ['carolling', 8], ['presents', 7], ['bonfire', 6.5], ['snowball', 6], ['by the fire', 6], ['sled', 6], ['skating', 5.5], ['dance', 5], ['fort', 5], ['snowman', 5],
  ['angel', 5], ['tower', 5], ['hall', 5], ['plot', 5], ['lights', 5], ['hot spring', 5], ['swing', 4.5], ['fishing', 4.5], ['firewood', 4.5], ['sauna', 4.5], ['fire', 4.5], ['barn', 5], ['animals', 5.5], ['hello', 5],
  ['market', 6], ['square', 4.5], ['cobbles', 5], ['bakery', 4.5], ['smith', 5], ['forge', 5], ['store', 4.5], ['bread', 4.5], ['shopping', 4], ['sledding', 7], ['hill', 6], ['hockey', 6.5], ['lamps', 6.5], ['skiing', 5.5], ['treehouse', 5.5], ['wish', 5], ['well', 4.5], ['water', 4.5], ['bird', 4.5], ['inn', 4],
  ['fireworks', 7.5], ['notice', 5],
  ['no good', 4.5], ['together', 4], ['digging', 4], ['seedling', 4], ['sky', 4], ['playing', 3.5]];
// How long the builder waits between one thing and the next, in seconds: at least, at most. This is what sets how fast
// a clearing grows once it has an income; the purse is rarely what holds it back after the first quarter of an hour.
const PACE = [6, 12];
// How long the view stays on something before anything may cut in.
const HOLD = 8;
// Going down to follow somebody: the first time after this many seconds of watching, then every so often after
// coming back up, for so long down there (each at least, at most).
const STROLL_FIRST = [150, 260], STROLL_EVERY = [300, 600], STROLL_LEN = [45, 80];
// Sending for something at the notice board (the sleigh, a market, a fiddler, fireworks): how long between one and the
// next, once there are snowflakes to spare.
const SEND_EVERY = [420, 900];
// What is unlocked first. A cabin before the rest: people are the life of the place, and its income.
// (Lights last of all: they are for a village that is already there.)
const ORDER = ['oak', 'cabin', 'rock', 'snowman', 'path', 'lantern', 'feeder', 'well', 'pond', 'hill', 'lights'];

export function makeKiosk(G) {
  const rand = Math.random;
  const pick = a => a[Math.floor(rand() * a.length)];
  const span = (a, b) => a + rand() * (b - a);
  // distances the way src/life.js measures them: a step up or down the screen counts for more than one across
  const far = (o, x, y) => Math.hypot(o.x - x, (o.y - y) * 1.6);
  const nearest = (list, x, y) => { let d = 1e9; for (const o of list) d = Math.min(d, far(o, x, y)); return d; };
  const around = (list, x, y, r) => { let n = 0; for (const o of list) if (far(o, x, y) < r) n++; return n; };
  const middle = list => ({ x: list.reduce((s, o) => s + o.x, 0) / list.length, y: list.reduce((s, o) => s + o.y, 0) / list.length });
  const isTree = i => i.type === 'pine' || i.type === 'oak';
  let on = false, dt = 0, now = 0;

  /* ---------- the builder: where things go ---------- */
  // Everything is put down toward a plan of the whole map (src/plan.js): a street, two lanes and the lots along them,
  // ground kept open for what the village builds, and where the woods are to be. It is this world's own, and made the
  // first time it is wanted. What is there already is worked round, so a scene you began is carried on with as it is.
  let planOf = null, planFor = null;
  const plan = () => { if (planFor !== G.world()) { planFor = G.world(); planOf = makePlan(planFor, G.COLS, G.ROWS, G.CW, G.CH, G.land, G.planKind()); woodN = -1; } return planOf; };
  const landMid = () => { const b = G.bounds(); return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }; };
  function plots() {
    const out = [];
    for (let r = 0; r < G.ROWS; r++) for (let c = 0; c < G.COLS; c++) if (G.own(c, r)) out.push([c, r]);
    return out;
  }
  let mine = [];                                         // the plots that are yours, as of the job in hand
  let woodOf = [], woodN = -1;                           // the planned wood on them
  const myWood = () => { if (woodN !== G.plots()) { woodN = G.plots(); woodOf = plan().cells.filter(c => G.owned(c.x, c.y)); } return woodOf; };
  // one of a list, and more likely one near where the view is
  const handy = list => list.slice().sort((a, b) => Math.hypot(a.x - cam.x, a.y - cam.y) - Math.hypot(b.x - cam.x, b.y - cam.y))[Math.floor(rand() * rand() * list.length)];
  const anywhere = () => { const [c, r] = pick(mine); return { x: c * G.CW + rand() * G.CW, y: r * G.CH + rand() * G.CH }; };
  const ring = (o, r0, r1) => () => { const a = rand() * 6.283, d = span(r0, r1); return { x: o.x + Math.cos(a) * d, y: o.y + Math.sin(a) * d * 0.62 }; };
  // Has a lot a house on it (or been found to have no room for one, for the time being)?
  const taken = l => l.dead > now || G.cabins().some(c => Math.abs(c.x - l.x) < 44 && Math.abs(c.y - l.y) < 34);
  // What would hide what. Each tall thing: how far up the screen it stands once grown, and half its width. Each thing
  // that lies flat, drawn into the ground: half its width, and how far its picture goes above its middle and below.
  const TALL = { pine: [38, 10], oak: [36, 13], cabin: [68, 38] }, FLAT = { pond: [50, 26, 26], hill: [44, 46, 22], spring: [32, 18, 18], square: [46, 22, 22] };
  // (a pond may be any size and shape now: it goes by the box its ice lies in)
  const flatOf = it => it.type === 'pond' && it.ice ? [Math.max(it.x - it.ice.x0, it.ice.x1 - it.x) + 12, it.y - it.ice.y0 + 7, it.ice.y1 - it.y + 7] : FLAT[it.type];
  const covers = (x, y, t, fx, fy, f) => Math.abs(x - fx) < f[0] + t[1] - 4 && y - t[0] < fy + f[2] - 3 && y > fy - f[1] + 3;
  // the footprints of the big things, a little over: half width, half depth, and how far the middle is from the anchor
  const FOOT = { pond: [46, 25, 0], hill: [42, 31, -7], cabin: [36, 14, -8] };
  // Is this a fair place for one, beyond there being room? Doors are left clear, and so is the yard in front of each
  // house (people stack wood and lay fires there, and the house should stay in view), any path, and the one patch of
  // snow that is warm underneath. Nothing tall goes in front of a pond or a hill, where it would stand across it. And
  // the plan is kept to: the green and the ground along the street are left for the village, a lot for its house, and
  // the line of a lane for the lane. `planned` is for the few things the plan itself has a place for.
  function fair(type, x, y, planned) {
    const big = type === 'cabin' || type === 'pond' || type === 'hill', tall = type === 'pine' || type === 'oak' || type === 'rock';
    const small = type === 'lantern' || type === 'snowman' || type === 'feeder' || type === 'well';
    if (!G.offPaths(type, x, y)) return false;
    const w = G.warm();
    if (w && Math.abs(x - w.x) < (big ? 78 : 36) && Math.abs(y - w.y) < (big ? 40 : 21)) return false;
    if (big) for (const s of G.hidden()) if (Math.abs(x - s.x) < 46 && Math.abs(y - s.y) < 28) return false;
    const P = plan(), foot = FOOT[type];
    if (!planned) {
      const z = P.keep(x, y);
      if (z === 'civic' || z === 'green' || (z === 'verge' && !small)) return false;
      if (foot) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) if (P.keep(x + dx * foot[0], y + foot[2] + dy * foot[1])) return false;
      if (foot ? P.ways.some(k => k.pts.some(p => ((p.x - x) / foot[0]) ** 2 + ((p.y - y - foot[2]) / foot[1]) ** 2 < 1)) : small ? P.onWay(x, y, 5, 4) : P.onWay(x, y)) return false;
      if (!G.ponds().length && ((x - P.pond.x) / 50) ** 2 + ((y - P.pond.y) / 27) ** 2 < 1) return false;      // where the first pond is to go
      for (const l of P.lots) {
        if (taken(l)) continue;
        const dx = Math.abs(x - l.x), dy = y - l.y;
        if (foot ? dx < 40 + foot[0] && dy > -30 - foot[1] && dy < 24 + foot[1] : (dx < 42 && dy > -26 && dy < 20) || (tall && dx < 58 && dy > -5 && dy < 46)) return false;
      }
    }
    if (TALL[type]) for (const it of G.items()) if (FLAT[it.type] && covers(x, y, TALL[type], it.x, it.y, flatOf(it))) return false;
    if (FLAT[type]) for (const it of G.items()) {
      const t = TALL[it.type] || (it.type !== 'square' && G.works().includes(it) ? [48, 28] : null);
      if (t && covers(it.x, it.y, t, x, y, FLAT[type])) return false;
    }
    const homes = G.cabins();
    for (const c of homes) {
      const dx = x - c.x, dy = y - c.y;
      if (Math.abs(dx - c.dx) < 9 && dy > -2 && dy < 34) return false;
      if (tall && Math.abs(dx) < (type === 'oak' ? 50 : 60) && dy > -5 && dy < 46) return false;
      if ((type === 'pond' || type === 'hill') && !planned && Math.abs(dx) < 84 && dy > -14 && dy < 58) return false;
      if (type === 'hill' && Math.abs(dx) < 70 && dy > -64 && dy < 0) return false;                  // nor with a house hard behind it
      if (type === 'cabin' && Math.abs(dx) < 74 && Math.abs(dy) < 62) return false;      // not in front of a neighbour, nor behind one
    }
    for (const k of G.works()) if ((tall || big) && Math.abs(x - k.x) < 62 && y - k.y > -8 && y - k.y < 56) return false;
    if (type === 'cabin') {                              // and a yard of its own
      if (!planned && !G.owned(x, y + 30)) return false;
      for (const it of G.items()) {
        const dx = it.x - x, dy = it.y - y;
        if (it.type === 'pond' ? !planned && x > it.ice.x0 - 46 && x < it.ice.x1 + 46 && y > it.ice.y0 - 39 && y < it.ice.y1 + 8 : (isTree(it) || it.type === 'rock') && Math.abs(dx) < 56 && dy > -5 && dy < 44) return false;
      }
    }
    return true;
  }
  // The best of a number of tries: `from` gives somewhere to try each time it is asked, `score` says how good a spot is
  // (null for no good at all).
  function best(type, from, score, n = 90) {
    let b = null, bs = -1e9;
    for (let k = 0; k < n; k++) {
      const p = from();
      if (!p) continue;
      const x = Math.round(p.x), y = Math.round(p.y);
      if (!G.canPlace(type, x, y) || !fair(type, x, y)) continue;
      let s = score(x, y);
      if (s === null) continue;
      s -= Math.hypot(x - cam.x, y - cam.y) / 260;         // other things equal, where the view already is: less to-ing and fro-ing
      if (s > bs) { bs = s; b = { x, y }; }
    }
    return b;
  }
  // Pines go where the plan has wood: the bands behind the houses first, then the groves, each grown outward from the
  // trees that are there so that it comes up as one mass and not a scatter. Now and then one is put out on the open
  // snow on its own, which is how a pine gets old.
  let alone = [];
  const wood = () => G.items().filter(isTree);
  function beside(t) {
    const all = wood(), P = plan(), old = alone.concat(all.filter(i => i.form === 'ancient'));
    if (!P.wood(t.x, t.y)) return null;
    return best('pine', ring(t, 11, 20), (x, y) => !P.wood(x, y) || nearest(old, x, y) < 38 || around(all, x, y, 24) > 4 ? null : -Math.abs(nearest(all, x, y) - 15) / 8 + rand() * 0.8, 40);
  }
  function pineSpot() {
    const all = wood(), homes = G.cabins(), P = plan(), cells = myWood(), old = alone.concat(all.filter(i => i.form === 'ancient'));
    if (all.length > 4 && alone.length < 1 + G.plots() / 10 && rand() < 0.1) {
      const s = best('pine', anywhere, (x, y) => !P.meadow(x, y) || P.onWay(x, y - 18, 12, 24) || nearest(all, x, y) < 40 || nearest(homes, x, y) < 60 ? null : rand());
      if (s) return { ...s, alone: true };
    }
    if (homes.length && nearest(all, P.tree.x, P.tree.y) > 24 && G.canPlace('pine', P.tree.x, P.tree.y) && fair('pine', P.tree.x, P.tree.y, true)) return { ...P.tree, one: true };
    if (!cells.length) return null;
    return best('pine', () => { const c = pick(cells); return { x: c.x + span(-4, 4), y: c.y + span(-4, 4) }; }, (x, y) => {
      const k = P.wood(x, y), d = nearest(all, x, y);
      if (!k || d < 9 || around(all, x, y, 24) > 4 || nearest(old, x, y) < 38) return null;
      return (k > 1 ? 2.2 : 0) + (d < 26 ? 1.6 - Math.abs(d - 15) / 9 : 0) + rand() * 0.7;
    }, 120);
  }
  // The first oak stands between the first two houses. After that, one beside a house gets a swing; one at the edge of
  // a wood or out on the open snow, where people leave it alone, gets an owl, or a nest.
  function oakSpot() {
    const all = wood(), homes = G.cabins(), oaks = all.filter(i => i.type === 'oak'), lamps = G.lanterns(), P = plan(), cells = myWood();
    if (nearest(oaks, P.oak.x, P.oak.y) > 40 && G.canPlace('oak', P.oak.x, P.oak.y) && fair('oak', P.oak.x, P.oak.y, true)) return P.oak;
    const bare = homes.filter(c => nearest(oaks, c.x, c.y) > 70);
    if (bare.length && rand() < 0.6) {
      const c = handy(bare), s = best('oak', () => ({ x: c.x + (rand() < 0.5 ? -1 : 1) * span(52, 60), y: c.y + span(-7, 6) }), () => rand(), 24);
      if (s) return s;
    }
    return best('oak', cells.length && rand() < 0.6 ? () => ring(pick(cells), 12, 34)() : anywhere,
      (x, y) => !P.meadow(x, y) || P.onWay(x, y - 18, 12, 24) || nearest(homes, x, y) < 96 || nearest(lamps, x, y) < 76 || nearest(oaks, x, y) < 38 ? null : -Math.abs(nearest(all, x, y) - 24) / 40 + rand());
  }
  // A boulder by a path becomes a cairn, one among trees a den, one out in the open a mound.
  function rockSpot() {
    const trees = wood(), homes = G.cabins(), rocks = G.items().filter(i => i.type === 'rock'), r = rand(), P = plan();
    const lone = (x, y) => nearest(rocks, x, y) < 44;
    if (r < 0.4) {
      const s = best('rock', () => { const p = G.pathSpot(); return p && ring(p, 9, 12)(); }, (x, y) => G.onPath(x, y, 5) || lone(x, y) || nearest(homes, x, y) > 190 ? null : rand(), 40);
      if (s) return s;
    }
    if (r < 0.75 && trees.length > 3) {
      const s = best('rock', () => ring(pick(trees), 10, 22)(), (x, y) => around(trees, x, y, 36) < 3 || nearest(homes, x, y) < 88 || lone(x, y) ? null : rand(), 60);
      if (s) return s;
    }
    return best('rock', anywhere, (x, y) => !P.meadow(x, y) || nearest(homes, x, y) < 64 || lone(x, y) ? null : Math.min(60, nearest(trees, x, y)) / 30 + rand());
  }
  // Snowmen want neighbours to look after them, and do best between two houses.
  function snowmanSpot() {
    const homes = G.cabins(), men = G.snowmen(), mid = landMid();
    if (!homes.length) return best('snowman', anywhere, (x, y) => nearest(men, x, y) < 40 ? null : -far(mid, x, y) / 40 + rand());
    return best('snowman', anywhere, (x, y) => {
      const d = nearest(homes, x, y);
      return d < 40 || d > 96 || nearest(men, x, y) < 34 ? null : around(homes, x, y, 135) * 1.2 + rand();
    }, 160);
  }
  // A lantern by a path near a house is kept burning, and the street is lit before the lanes (a lit street is what
  // brings shops); failing a path, one goes beside a door.
  function lanternSpot() {
    const homes = G.cabins(), lamps = G.lanterns(), P = plan();
    const s = best('lantern', () => { const p = G.pathSpot(); return p && ring(p, 7, 10)(); },
      (x, y) => G.onPath(x, y, 5) || nearest(lamps, x, y) < 60 ? null : (nearest(homes, x, y) < 125 ? 2 : 0) + (P.high(x, y) ? 1.5 : 0) + rand(), 60);
    if (s) return s;
    const bare = homes.filter(c => nearest(lamps, c.x, c.y) > 70);
    if (!bare.length) return null;
    const c = handy(bare);
    return best('lantern', () => ({ x: c.x + c.dx + (rand() < 0.5 ? -1 : 1) * span(12, 16), y: c.y + span(7, 11) }), () => rand(), 14);
  }
  // A house goes on the next of the plan's lots that there is the land for, which is what makes rows of them. Only
  // when there is no lot left (a scene somebody else began, say) is one found a place the old way: near the others,
  // with a yard of its own.
  // (Where the land has a shape, a lot may lie across a bank: then the house goes as near it as the ground is level
  // enough, up to a house's width along the way.)
  const NUDGE = [[0, 0], [-3, 0], [3, 0], [0, -3], [-6, -2], [6, -2]];
  for (const dx of [8, 16, 24, 32]) for (const dy of [0, -6, 6, -12, 12]) NUDGE.push([-dx, dy], [dx, dy]);
  function cabinSpot() {
    const P = plan();
    let wait = false;
    for (const l of P.lots) {
      if (taken(l)) continue;
      for (const [dx, dy] of G.land.on ? NUDGE : NUDGE.slice(0, 6)) if (G.canPlace('cabin', l.x + dx, l.y + dy) && fair('cabin', l.x + dx, l.y + dy, true)) return { x: l.x + dx, y: l.y + dy };
      if ([[-33, -8], [33, -8], [0, -19], [0, 3]].every(([dx, dy]) => G.owned(l.x + dx, l.y + dy))) l.dead = now + 600;      // the land is yours, and something is in the way
      else wait = true;                                  // it wants more land first
    }
    if (wait) return null;
    const homes = G.cabins(), mid = homes.length ? middle(homes) : landMid();
    return best('cabin', anywhere, (x, y) => {
      let s = -far(mid, x, y) / 70 + rand() * 0.6;
      if (homes.length) { const d = nearest(homes, x, y); s += d < 100 ? -1.5 : d < 190 ? 1 : -(d - 190) / 60; }
      return s;
    }, 240);
  }
  // The first pond is the village's, on the green. The rest lie out on the open snow beyond the houses, well apart,
  // each with a wood behind it for choice.
  function pondSpot() {
    const homes = G.cabins(), ponds = G.ponds(), P = plan();
    if (!ponds.length && G.canPlace('pond', P.pond.x, P.pond.y) && fair('pond', P.pond.x, P.pond.y, true)) return P.pond;
    return best('pond', anywhere, (x, y) => {
      if (nearest(ponds, x, y) < 180) return null;
      for (const [dx, dy] of [[0, 0], [-40, 0], [40, 0], [0, -20], [0, 20], [-28, 30], [28, 30]]) if (!P.meadow(x + dx, y + dy)) return null;
      return (homes.length ? -Math.abs(nearest(homes, x, y) - 170) / 80 : 0) + (P.wood(x, y - 36) ? 0.7 : 0) - G.land.h(x, y) / 14 + rand() * 0.8;      // (and water lies in the low ground)
    }, G.land.on ? 700 : 300);      // (level ground wide enough for one is harder to come by where the land has a shape)
  }
  // A pond is painted, as you would paint one, and no two come out alike: a middle, and up to three more lobes strung
  // out from it to one side or both, more across the picture than up it, each only where a pond could go. So a pond
  // with nothing round it is a long mere with a bay or two, and one in a tight spot is small and round. How big goes by
  // how much ice the land still holds.
  function mereSpot() {
    const c = pondSpot(), room = G.iceRoom();
    if (!c || room < 260) return null;
    const P = plan(), green = P.keep(c.x, c.y) === 'green', size = clamp(room / 900, 0.62, 1) * span(0.8, 1.12);
    const lobes = [{ x: c.x, y: c.y, rx: span(30, 43) * size, ry: span(15, 21) * size }];
    let last = lobes[0], dir = rand() < 0.5 ? -1 : 1, area = lobes[0].rx * lobes[0].ry * 0.785;
    const lean = span(-0.5, 0.5);
    for (let k = Math.floor(rand() * rand() * 4.6); k > 0; k--) {
      const rx = span(17, 31) * size, ry = span(9.5, 16) * size, a = lean + span(-0.35, 0.35), d = (last.rx + rx) * span(0.5, 0.74);
      const x = Math.round(last.x + dir * Math.cos(a) * d), y = Math.round(last.y + Math.sin(a) * d * 0.5);
      if (area + rx * ry * 0.785 < room * 0.9 && G.canPlace('pond', x, y) && fair('pond', x, y, green) && (!green || P.keep(x, y) === 'green')) { last = { x, y, rx, ry }; lobes.push(last); area += rx * ry * 0.785; }
      else { dir = -dir; last = lobes[0]; }
      if (rand() < 0.3) { dir = -dir; last = lobes[0]; }      // a bay on the other side
    }
    return { x: c.x, y: c.y, lobes };
  }
  // A well goes where several doors can reach it, beside a path, and for choice where two ways meet: it is the
  // village's, not one house's.
  function wellSpot() {
    const homes = G.cabins(), wells = G.items().filter(i => i.type === 'well'), mid = homes.length ? middle(homes) : landMid(), P = plan();
    return best('well', () => rand() < 0.6 ? ring(pick(P.meets), 8, 22)() : ring(mid, 20, 120)(), (x, y) => {
      const d = nearest(homes, x, y);
      return d < 46 || d > 150 || nearest(wells, x, y) < 260 || G.onPath(x, y, 6) ? null : around(homes, x, y, 200) * 0.8 + (G.onPath(x, y, 16) ? 1 : 0) + (nearest(P.meets, x, y) < 30 ? 1.5 : 0) - far(mid, x, y) / 120 + rand() * 0.5;
    }, 140);
  }
  // A bird table goes within sight of a house (someone has to fill it), with a tree or two close by for the birds to wait in.
  function feederSpot() {
    const homes = G.cabins(), trees = wood(), tables = G.feeders();
    const bare = homes.filter(c => nearest(tables, c.x, c.y) > 110);
    if (!bare.length) return null;
    const c = handy(bare);
    return best('feeder', ring({ x: c.x, y: c.y + 16 }, 44, 80), (x, y) => y < c.y + 4 || nearest(tables, x, y) < 120 || G.onPath(x, y, 6) ? null : Math.min(3, around(trees, x, y, 80)) * 0.7 + rand(), 80);
  }
  // A hill goes out past the houses, where the children can get to it, with flat snow at the bottom to run out on and,
  // for choice, a wood behind it: white on white, it wants something dark to stand against.
  function hillSpot() {
    const homes = G.cabins(), hills = G.items().filter(i => i.type === 'hill'), big = G.items().filter(i => i.type === 'pond' || i.type === 'cabin' || G.works().includes(i)), P = plan();
    return best('hill', anywhere, (x, y) => {
      const d = nearest(homes, x, y);
      if (d < 90 || d > 260 || nearest(hills, x, y) < 300 || !G.owned(x, y + 40) || nearest(big, x, y + 34) < 44 || G.onPath(x, y + 30, 8) || P.onWay(x, y + 34, 30, 12)) return null;
      for (const [dx, dy] of [[0, -4], [-36, -4], [36, -4], [0, -30], [0, 18], [0, 40], [-24, 34], [24, 34]]) if (!P.meadow(x + dx, y + dy)) return null;
      return -Math.abs(d - 150) / 70 + (P.wood(x, y - 44) ? 1 : 0) + (P.wood(x - 30, y - 40) ? 0.4 : 0) + (P.wood(x + 30, y - 40) ? 0.4 : 0) + rand() * 0.8;
    }, G.land.on ? 700 : 300);
  }
  const SPOT = { hill: hillSpot, oak: oakSpot, rock: rockSpot, snowman: snowmanSpot, lantern: lanternSpot, cabin: cabinSpot, pond: pondSpot, well: wellSpot, feeder: feederSpot };

  // The next stretch of a planned way to lay, as a list of points. The plan says which stretches there is a use for
  // yet (as far along each way as anything stands beside it, and all of them once all the land is yours). Null when
  // all that is wanted is down.
  let epoch = 1;                                         // a stretch that would not go down is not tried again until there is more land
  function wantedWay() {
    const P = plan(), homes = G.cabins();
    if (!homes.length) return null;
    const use = P.wanted(homes, G.works().concat(G.ponds()), !G.signs().length);
    let pickOf = null, bd = 1e9;
    for (let k = 0; k < P.ways.length; k++) {
      const way = P.ways[k], wanted = use[k];
      const open = i => wanted(way.pts[i], i) && way.pts[i].tried !== epoch && G.owned(way.pts[i].x, way.pts[i].y) && !G.onPath(way.pts[i].x, way.pts[i].y, 3);
      for (let i = 0; i < way.pts.length; i++) {
        if (!open(i)) continue;
        let j = i;
        while (j + 1 < way.pts.length && j - i < 40 && open(j + 1)) j++;
        let run = way.pts.slice(i, j + 1);
        const before = way.pts[i - 1], after = way.pts[j + 1], laid = p => p && G.onPath(p.x, p.y, 3);
        // begun from where there is path already, so that it is one line; failing that, from the end nearer the middle
        if (laid(before)) run.unshift(before);
        else if (laid(after)) { run.push(after); run.reverse(); }
        else if (Math.hypot(run[run.length - 1].x - P.tree.x, run[run.length - 1].y - P.tree.y) < Math.hypot(run[0].x - P.tree.x, run[0].y - P.tree.y)) run.reverse();
        const d = Math.hypot(run[0].x - cam.x, run[0].y - cam.y) + (laid(before) || laid(after) ? 0 : 300);
        if (d < bd) { bd = d; pickOf = run; }
        i = j;
      }
      if (pickOf) return pickOf;                         // the street before the lanes
    }
    return null;
  }
  // Two spots that ought to have a path between them, once the ways are down: a door with none, to the nearest way (or
  // failing that the nearest door); the bank of a pond; the front of anything the village has built.
  let dead = new Set();                                  // links that could not be laid, so as not to keep trying
  function wantedLink() {
    const homes = G.cabins(), gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const ok = (a, b) => a && b && gap(a, b) > 5 && gap(a, b) < 340 && !dead.has(key(a, b));
    const laid = plan().ways.flatMap(w => w.pts.filter(p => G.onPath(p.x, p.y, 3)));
    const onto = p => laid.reduce((b, q) => !b || gap(q, p) < gap(b, p) ? q : b, null);
    for (const c of homes.slice().sort(() => rand() - 0.5)) {
      const d = G.doorOf(c);
      if (G.onPath(d.x, d.y, 7)) continue;
      const q = onto(d);
      if (q && gap(q, d) < 90 && ok(d, q)) return [d, q];
      const doors = homes.filter(o => o !== c).map(G.doorOf).sort((p, q) => gap(p, d) - gap(q, d));
      const to = doors.find(p => G.onPath(p.x, p.y, 7) && gap(p, d) < 260) || doors[0];
      if (ok(d, to)) return [d, to];
    }
    const from = p => onto(p) || homes.map(G.doorOf).sort((a, b) => gap(a, p) - gap(b, p))[0];
    for (const p of G.ponds()) {
      const d = from(p);
      if (!d) continue;
      const b = G.bank(p, d.x, d.y, 9);
      if (!G.onPath(b.x, b.y, 12) && ok(d, b)) return [d, b];
    }
    for (const k of G.works()) {
      const e = { x: k.x, y: k.y + 6 }, d = from(e);
      if (k.form === 'built' && k.type !== 'square' && d && !G.onPath(e.x, e.y, 12) && ok(d, e)) return [d, e];
    }
    return null;
  }
  const key = (a, b) => [a.x, a.y, b.x, b.y].map(Math.round).join();
  // The plot to buy: the next the plan has a use for, of those on offer; and the plot with the warm patch in it
  // sooner than the rest.
  function plotToBuy() {
    const w = G.warm(), P = plan();
    let pickOf = null, bs = -1e9;
    for (const s of G.signs()) {
      const v = -P.rank(s.c, s.r) + (w && Math.floor(w.x / G.CW) === s.c && Math.floor(w.y / G.CH) === s.r ? 4 : 0);
      if (v > bs) { bs = v; pickOf = s; }
    }
    return pickOf;
  }

  /* ---------- the builder: what it does ---------- */
  let gen = null, hand = null, lead = null, doing = '', dugAt = -150, sendAt = 240, stuck = {}, did = {};
  function* pause(s) { for (let t = s; t > 0; t -= dt) yield; }
  // Ask the view over, and give it a while to come. It may be busy with something better (see direct), in which case
  // the work goes ahead unseen, to be come across later.
  function* show(at) {
    if (stroll) { yield* pause(0.4); return; }      // down in 3D with somebody: the work goes ahead unseen
    lead = at;
    for (let t = 0; t < 12 && !inFrame(at) && !stroll; t += dt) yield;
    yield* pause(0.4);
  }
  // Put one thing down: the view comes over, a faint picture of it stands there for a moment, and then it is real.
  function* put(type, s, secs = 1.3) {
    if (!s) return null;
    yield* show(s);
    hand = { type, x: s.x, y: s.y, t: 0 };
    yield* pause(secs);
    hand = null;
    if (!G.place(type, s.x, s.y)) return null;
    did[type] = (did[type] || 0) + 1;
    return G.items()[G.items().length - 1];
  }
  function* stand(n) {
    let at = pineSpot(), any = false;
    for (let k = 0; k < n && at; k++) {
      const it = yield* put('pine', at, k ? 0.8 : 1.3);
      if (!it) break;
      any = true;
      if (at.alone) alone.push({ x: it.x, y: it.y });
      if (at.alone || at.one) break;
      yield* pause(span(0.5, 1.1));
      at = beside(it);
    }
    return any;
  }
  // A path is drawn the way you would draw one, from one end to the other, with the view following the pen. The
  // planned ways come first, a stretch at a time, and are drawn just as planned; then whatever wants joining to them,
  // which finds its own way there.
  function* lane() {
    const run = wantedWay();
    if (run) {
      yield* draw(run.map(p => [p.x, p.y]));
      for (const p of run) p.tried = epoch;
      did.path = (did.path || 0) + 1;
      return true;
    }
    const link = wantedLink();
    if (!link) return false;
    const pts = G.pathLine(link[0], link[1]);
    if (!pts) { dead.add(key(link[0], link[1])); return false; }
    if (!(yield* draw(pts))) dead.add(key(link[0], link[1]));           // it was there already, or there was nowhere to put it
    did.path = (did.path || 0) + 1;
    return true;
  }
  function* draw(pts) {
    const pen = { x: pts[0][0], y: pts[0][1] };
    yield* show(pen);
    hand = { type: 'path', x: pen.x, y: pen.y, t: 0 };
    yield* pause(0.8);
    let fx = pen.x, fy = pen.y, since = 0, laid = 0;
    for (let k = 1; k < pts.length; k++) for (;;) {
      const [px, py] = pts[k], l = Math.hypot(px - pen.x, py - pen.y), d = 22 * dt, there = l <= d;
      if (there) { pen.x = px; pen.y = py; } else { pen.x += (px - pen.x) / l * d; pen.y += (py - pen.y) / l * d; }
      hand.x = pen.x; hand.y = pen.y;
      if (there || (since += dt) > 0.12) { since = 0; if (G.lay(fx, fy, pen.x, pen.y)) laid++; fx = pen.x; fy = pen.y; }
      if (there) break;
      yield;
    }
    hand = null;
    return laid;
  }
  // A pond is painted a lobe at a time, the brush going round it just inside where the bank is to be, a little in and
  // a little out as it goes so that no bank is ruled, and then round again inside that until the middle is filled.
  function* mere() {
    const m = mereSpot();
    if (!m) return false;
    yield* show(m);
    const had = G.ponds().length, pen = { x: m.lobes[0].x, y: m.lobes[0].y };
    hand = { type: 'ice', x: pen.x, y: pen.y, t: 0 };
    yield* pause(0.9);
    let since = 0, fx = pen.x, fy = pen.y;
    const to = function* (px, py, wet) {
      for (;;) {
        const l = Math.hypot(px - pen.x, py - pen.y), d = 58 * dt, there = l <= d;
        if (there) { pen.x = px; pen.y = py; } else { pen.x += (px - pen.x) / l * d; pen.y += (py - pen.y) / l * d; }
        hand.x = pen.x; hand.y = pen.y;
        if (wet && (there || (since += dt) > 0.1)) { since = 0; G.ice(fx, fy, pen.x, pen.y); }
        fx = pen.x; fy = pen.y;
        if (there) return;
        yield;
      }
    };
    for (const l of m.lobes) {
      const p1 = rand() * 6.283, p2 = rand() * 6.283, a0 = rand() * 6.283;
      for (let k = 0; ; k++) {
        const rx = l.rx - 11 - k * 13, ry = l.ry - 5.5 - k * 6.5;
        if (ry < 1.5 || rx < 3) {                          // what is left of the middle: one stroke along it
          if (!k || ry > -3) { const half = Math.max(2, l.rx - 11 - k * 13 + 6); yield* to(l.x - half, l.y, false); G.ice(pen.x, pen.y, pen.x, pen.y); yield* to(l.x + half, l.y, true); }
          break;
        }
        for (let n = 0; n <= 20; n++) {
          const a = a0 + n / 20 * 6.283, w = k ? 1 : 1 + 0.13 * Math.sin(a * 2 + p1) + 0.08 * Math.sin(a * 3 + p2);
          yield* to(l.x + Math.cos(a) * rx * w, l.y + Math.sin(a) * ry * w, n > 0);
          if (!n) G.ice(pen.x, pen.y, pen.x, pen.y);
        }
      }
    }
    hand = null;
    if (G.ponds().length <= had) return false;
    did.pond = (did.pond || 0) + 1;
    return true;
  }
  function* buy() {
    const s = plotToBuy();
    if (!s) return false;
    yield* show({ x: s.c * G.CW + G.CW / 2, y: s.r * G.CH + G.CH / 2 });
    G.arm(s);                                              // its outline and its price, as when you point at the sign
    yield* pause(2.2);
    if (G.flakes() < G.landCost() || G.own(s.c, s.r)) return false;
    G.claim(s);
    did.land = (did.land || 0) + 1; dead = new Set(); stuck = {}; epoch++;
    yield* pause(2);
    return true;
  }
  const dud = new Set();
  function* digUp(s) {
    yield* show(s);
    yield* pause(1.4);
    // (a find with something standing over it does not come up: left alone from then on, or it would be dug at for ever)
    if (!G.dig(s.x, s.y) && s.key) dud.add(s.key);
    dugAt = now; did.dig = (did.dig || 0) + 1;
    yield* pause(3);
    return true;
  }
  // How much of each the land should hold before it is time for more land. Pines: what the plan's wood comes to on
  // the plots that are yours, and one on its own here and there. Cabins and ponds: all there is room for.
  function want(t) {
    const n = G.plots(), homes = G.count('cabin');
    switch (t) {
      case 'pine': return Math.min(232, Math.round(mine.reduce((k, [c, r]) => k + plan().room(c, r), 0)) + Math.floor(1 + n / 10));
      case 'oak': return Math.min(56, Math.round(n * 0.7));
      case 'rock': return Math.min(30, Math.round(n * 0.3) + 1);
      case 'snowman': return Math.min(12, homes + 1);
      case 'lantern': return Math.min(16, Math.ceil(homes * 1.2));
      case 'hill': return homes < 2 ? 0 : Math.min(G.cap('hill'), Math.ceil(homes / 5));
      case 'well': return homes < 2 ? 0 : Math.min(G.cap('well'), Math.ceil(homes / 5));
      case 'feeder': return Math.min(G.cap('feeder'), Math.ceil(homes * 0.6));
      default: return G.cap(t);
    }
  }
  // Something there was no room for is left alone until there is more land or another house (or a good while has
  // gone by): it does not count as wanted meanwhile, so that it cannot hold up the buying of land it is waiting for.
  const state = () => G.plots() + '/' + G.count('cabin');
  const held = t => stuck[t] && stuck[t].until > now && stuck[t].state === state();
  const short = t => G.has(t) && !held(t) ? Math.max(0, Math.min(want(t), G.cap(t)) - G.count(t)) : 0;
  // What next: something to buy, if there is the money for it; otherwise something to put down, chosen by how much
  // the land is still short of it. Null when there is nothing to do but wait.
  // Lights (the Lights tool, as you have it): each thing the village has built, a house in three, and a string from one
  // street lamp to the next. Sparingly: a village lit from end to end is a fairground. Which colours goes by the thing.
  function wantedLights() {
    if (!G.has('lights')) return null;
    const hue = it => 1 + it.seed % 6, homes = G.cabins(), S = G.strings(), ends = l => S.filter(s => s.a === l || s.b === l).length;
    const work = G.works().find(w => !w.lights && !w.bare && G.canLight(w));
    if (work) return { on: [work], set: hue(work) };
    const dark = homes.find(c => !c.lights && !c.bare && !c.decorating);
    if (dark && homes.filter(c => c.lights).length < Math.ceil(homes.length / 3)) return { on: [dark], set: hue(dark) };
    const posts = G.lanterns().filter(l => l.form === 'post' && !l.by && ends(l) < 2 && !S.some(s => s.ribbon && (s.a === l || s.b === l)));
    if (S.length < 14) for (const a of posts) for (const b of posts) {
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (a.x < b.x && d > 34 && d < 120 && Math.abs(a.y - b.y) < 40 && !G.unstrung(a, b) && !S.some(s => (s.a === a && s.b === b) || (s.a === b && s.b === a))) return { on: [a, b], set: hue(a) };
    }
    return null;
  }
  function* festoon() {
    const w = wantedLights();
    if (!w) return false;
    const at = w.on.length > 1 ? { x: (w.on[0].x + w.on[1].x) / 2, y: (w.on[0].y + w.on[1].y) / 2 } : { x: w.on[0].x, y: w.on[0].y - 20 };
    yield* show(at);
    hand = { type: 'lights', x: at.x, y: at.y, on: w.on, t: 0 };
    yield* pause(1.6);
    hand = null;
    if (w.on.some(i => i.dead || i.bare || i.decorating || i.by || i.lights)) return false;
    if (w.on.length > 1 && (G.unstrung(...w.on) || G.strings().some(s => s.ribbon && (w.on.includes(s.a) || w.on.includes(s.b))))) return false;
    if (!(w.on.length > 1 ? G.hang(w.on[0], w.on[1], w.set) : G.lightUp(w.on[0], w.set))) return false;
    did.lights = (did.lights || 0) + 1;
    return true;
  }
  function choose() {
    mine = plots();
    const flakes = G.flakes(), next = ORDER.find(t => !G.has(t)), land = G.landCost();
    const home = short('cabin') ? cabinSpot() : null;      // a house waits for the land its lot is on
    const gap = ['pine', 'oak', 'rock', 'snowman', 'lantern', 'pond', 'well', 'feeder', 'hill'].reduce((n, t) => n + short(t), home ? short('cabin') : 0);
    const open = G.has('cabin') && G.signs().length > 0 && gap <= 3 + Math.floor(G.plots() / 8);      // the land is as good as full (and the more of it there is, the less a few gaps matter)
    if (next && flakes >= G.cost(next) && (!open || G.cost(next) <= land)) return ['unlock ' + next, function* () { G.unlock(next); did.unlock = (did.unlock || 0) + 1; yield* pause(2); return true; }];
    if (open && flakes >= land && (!next || land < G.cost(next))) return ['land', buy];
    const jobs = [], add = (w, name, run) => jobs.push([w, name, run]);
    if (home) add(7, 'cabin', function* () { return !!(yield* put('cabin', home)); });
    if (short('pond')) add(4, 'pond', mere);
    if (short('pine')) add(Math.min(6, 1 + short('pine') / 3), 'pine', () => stand(Math.min(short('pine'), 3 + Math.floor(rand() * 4))));
    if (short('oak')) add(2, 'oak', null);
    if (short('rock')) add(1.5, 'rock', null);
    if (short('snowman')) add(2, 'snowman', null);
    if (short('lantern')) add(2, 'lantern', null);
    if (short('well')) add(3, 'well', null);
    if (short('hill')) add(3, 'hill', null);
    if (short('feeder')) add(2, 'feeder', null);
    if (!held('lights') && wantedLights()) add(2.5, 'lights', festoon);
    if (G.has('path') && !held('path')) { if (wantedWay()) add(7, 'path', lane); else if (wantedLink()) add(4, 'path', lane); }
    const s = now - dugAt > 240 && !held('dig') && G.lead();
    if (s && (!s.spring || G.canPlace('spring', s.x, s.y))) add(1.2, 'dig', () => digUp(s));
    // and whatever lies under the next house, or under the pond, comes up first: nothing big goes down on top of a find
    const under = !held('dig') && G.hidden().find(f => !dud.has(f.key) && G.owned(f.x, f.y) && [...plan().lots.filter(l => !G.cabins().some(c => Math.abs(c.x - l.x) < 44 && Math.abs(c.y - l.y) < 34)), ...(G.ponds().length ? [] : [plan().pond])].some(l => Math.abs(l.x - f.x) < 46 && Math.abs(l.y - f.y) < 28));
    if (under) add(8, 'dig', () => digUp(under));
    // with snowflakes to spare (the next plot's price, and more), it sends for something at the notice board now and then
    const treats = now > sendAt ? G.sendable().filter(o => flakes >= o.cost + land + 60) : [];
    if (treats.length) add(3, 'send', function* () { const o = pick(treats); if (!G.sendFor(o.k)) return false; did.sent = (did.sent || 0) + 1; sendAt = now + span(SEND_EVERY[0], SEND_EVERY[1]); yield* pause(2); return true; });
    if (!jobs.length) return null;
    let r = rand() * jobs.reduce((n, j) => n + j[0], 0);
    const [, name, run] = jobs.find(j => (r -= j[0]) <= 0) || jobs[0];
    return [name, run || function* () { return !!(yield* put(name, SPOT[name]())); }];
  }
  const resting = () => { const h = G.hour(); return h > 20.5 || h < 6.8 || G.storm() > 0.6 || (shot && shot.s >= 6 && shot.age < 25); };
  function* builder() {
    yield* pause(3);
    for (;;) {
      while (resting()) yield* pause(1);
      const job = choose();
      if (!job) { doing = ''; yield* pause(span(4, 8)); continue; }
      doing = job[0];
      const done = yield* job[1]();
      hand = null; lead = null; doing = '';
      if (!done) stuck[job[0]] = { until: now + (job[0] === 'path' || job[0] === 'dig' ? 90 : 420), state: state() };      // no room for one of those just now; try something else
      yield* pause(done ? span(PACE[0], PACE[1]) : 1);
    }
  }

  /* ---------- the director ---------- */
  const cam = { x: 0, y: 0, vx: 0, vy: 0 };              // the middle of the view, and how fast it is moving
  let shot = null, cue = null, linger = 0, top = 60, aim = null, seen = [], peek = 0, led = null;
  // Where the view should sit to show a spot. It keeps over your land, with a little of the wild round it: on a small
  // clearing that means hardly moving at all.
  function frameOn(x, y) {
    const b = G.bounds(), v = G.view(), M = 60;
    const fit = (p, lo, hi, size) => { const a = lo - M + size / 2, z = hi + M - size / 2, m = (lo + hi) / 2; return a >= z ? m + clamp((p - m) * 0.3, -24, 24) : clamp(p, a, z); };
    return { x: fit(x, b.x0, b.x1, v.w), y: fit(y, b.y0, b.y1, v.h) };
  }
  // Would a spot be comfortably in view, with the middle of the view at c?
  const seenFrom = (c, at, m) => { const v = G.view(); return Math.abs(at.x - c.x) < v.w / 2 - m && at.y - c.y > m - v.h / 2 && at.y - c.y < v.h / 2 - m - 16; };
  function inFrame(at) {
    const v = G.view();
    return at.x > v.x + 44 && at.x < v.x + v.w - 44 && at.y > v.y + 44 && at.y < v.y + v.h - 40 && Math.hypot(cam.vx, cam.vy) < 16;
  }
  // Ease toward a spot, never faster than `max`: quick to set off, slow to arrive.
  function glide(tx, ty, T, max) {
    const { x:nx, y:ny } = glideStep(cam,tx,ty,T,max,dt), at = G.look(nx,ny);
    if (Math.abs(at.x - nx) > 0.01) cam.vx = 0;           // up against the edge of the world
    if (Math.abs(at.y - ny) > 0.01) cam.vy = 0;
    cam.x = at.x; cam.y = at.y;
  }
  const keen = v => { const k = KEEN.find(k => v.doing.includes(k[0])); return k ? k[1] : 2.8; };
  // Everything there is to look at just now, each with how much it is worth: s. `o` is the thing itself (anything with
  // an x and a y), `up` how far above its feet to look.
  function subjects() {
    const out = [], dark = G.dark() > 0.5, add = (s, what, o, up) => out.push({ s, what, o, up });
    const rig = G.sleigh(), night = G.night(), folk = G.people().filter(v => !v.hide), fox = G.fox();
    if (rig) add(9, 'sleigh', rig, 8);
    const fwk = G.fireworks();
    if (fwk) add(fwk.on ? 10 : 5, 'fireworks', fwk, 70);      // (looked at from where the rockets burst, well above where they are lit)
    const rite = G.rite();
    if (rite) add(10, 'rite', rite, 10);                 // midwinter: where they are meeting, then the head of the line, then the tree
    for (const e of G.visitors()) add(night ? 10 : 4, 'visitor', e, 6);
    const deer = G.herd().find(d => d.lag <= 0);
    if (deer) add(deer.goal.friend ? 8 : 6, 'deer', deer, 8);
    if (fox) add(fox.chase || fox.bakery ? 7 : 3, 'fox', fox, 3);
    for (const v of folk) if (!v.riding && v.doing) add(keen(v) + Math.min(2.4, 0.8 * (around(folk, v.x, v.y, 50) - 1)), 'person', v, 8);
    for (const it of G.items()) {
      const f = it.form, up = (it.h || 12) * 0.4;
      if (it.type === 'fire' && f === 'lit') add(6 + Math.min(3, around(folk, it.x, it.y, 40)), 'fire', it, 8);
      else if (it.type === 'cabin') add(dark ? 2.2 : 1.6, 'cabin', it, 18);
      else if (it.type === 'bakery' || it.type === 'smithy' || it.type === 'store' || it.type === 'inn') add(f !== 'built' ? 3.2 : it.inside ? 4.2 + Math.min(2, it.inside * 0.5) : 2.4, 'work', it, 16);
      else if (it.type === 'square') add(f !== 'built' ? 3 : G.market() ? 5.5 : 2.6, 'work', it, 6);
      else if (it.type === 'belfry' || it.type === 'hall' || it.type === 'sauna' || it.type === 'barn') add(f !== 'built' ? 3 : it.inside ? 5.5 : it.hay ? 5 : it.out ? 2.5 + Math.min(1.5, it.out * 0.25) : 2.5, 'work', it, it.out ? 4 : 16);      // a barn's yard, when its animals are out in it
      else if (it.type === 'pond') add(f === 'fresh' || f === 'drifted' ? 1.4 : 2, 'pond', it, 0);
      else if (it.type === 'spring') add(2.5, 'spring', it, 0);
      else if (it.type === 'hill') add(f === 'lit' && dark ? 2.6 : 1.8, 'hill', it, 4);
      else if (f === 'festive') add(dark ? 2.6 : 1.6, 'tree', it, up);
      else if (f === 'ancient' || f === 'swing' || f === 'nest' || (f === 'owl' && dark)) add(1.8, 'tree', it, up);
      else if (it.type === 'snowman' && (f === 'dapper' || f === 'family') && !it.away) add(1.6, 'snowman', it, 6);
      else if (it.type === 'lantern' && dark && !it.out) add(f === 'post' ? 1.9 : 1.5, 'lantern', it, 6);
      else if (it.type === 'feeder' && (f === 'stocked' || f === 'busy') && !dark) add(2.4, 'thing', it, 6);
      else if (it.type === 'well') add(f === 'frozen' ? 1.2 : 1.8, 'thing', it, 8);
      else if (it.type === 'board') add(f === 'pinned' ? 1.8 : 1.3, 'thing', it, 6);
      else if (it.type === 'yule') add(f === 'lit' ? 4.5 : it.by ? 4 : 2.4, 'tree', it, up);
      else if (f === 'treehouse' || (f === 'watchman' && dark)) add(2, 'thing', it, up);
      else if (it.type === 'fort' || f === 'den' || f === 'cairn') add(1.6, 'thing', it, 4);
    }
    return out;
  }
  const still = s => !['person', 'sleigh', 'visitor', 'deer', 'fox', 'rite'].includes(s.what);
  const gone = s => s.what === 'person' ? s.o.hide : s.what === 'sleigh' ? G.sleigh() !== s.o : s.what === 'visitor' ? !G.visitors().includes(s.o) : s.what === 'deer' ? !G.herd().includes(s.o)
    : s.what === 'fox' ? G.fox() !== s.o : s.what === 'spot' ? false : !!s.o.dead || !!s.o.away;
  function take(s) {
    const a = rand() * 6.283;
    shot = { ...s, age: 0, late: 0, met: false, len: still(s) ? 11 + s.s * 1.3 + rand() * 7 : s.what === 'person' ? 28 : 40, ax: Math.cos(a), ay: Math.sin(a) * 0.5 };
    // something that stays put and is in view already is looked at from here: the view only travels when it has to
    shot.from = still(s) && aim && seenFrom(aim, s.o, 80) ? { x: aim.x, y: aim.y } : null;
    top = clamp(Math.hypot(s.o.x - cam.x, s.o.y - cam.y) / 5.5, 14, 60);
    seen.push({ x: s.o.x, y: s.o.y });
    if (seen.length > 4) seen.shift();
  }
  // The next thing to look at: by weight, but not what has just been looked at, and sooner near than far.
  function nextShot() {
    const list = subjects();
    if (!list.length) return;
    let sum = 0;
    for (const s of list) {
      let w = s.s * s.s / (1 + (Math.hypot(s.o.x - cam.x, s.o.y - cam.y) / 180) ** 2);      // so the view works its way round a neighbourhood, and now and then crosses the village
      seen.forEach((p, k) => { if (Math.hypot(s.o.x - p.x, s.o.y - p.y) < 70) w *= k === seen.length - 1 ? 0.12 : 0.45; });
      sum += s.w = w;
    }
    let r = rand() * sum;
    take(list.find(s => (r -= s.w) <= 0) || list[0]);
  }
  // Get there before the bucket comes up or the sled sets off. Only take an outing
  // if there is time to get the destination into frame at our usual speed.
  let scout = 0, lastOuting = '';
  function upcoming() {
    // While the 3D view loads the overhead view still has a job to do.
    if (shot?.outing || lead || cue || (shot && (shot.age < HOLD || (shot.s >= 7 && shot.age < 16)))) return;
    if (G.rite() || G.fireworks() || G.sleigh() || G.night()) return;
    // A friend may have been out when the gift was made. Pick up the story
    // again on their actual walk, or return once when the lights come on.
    for (const a of G.memory.pending()) {
      const revisit = a.evening && a.arrival != null && G.hour() >= 18.4 && !a.revisited && G.clock()-a.end>15;
      const coming = a.coming && !a.pal.hide && a.arrival == null && !a.followed;
      if (!coming && !revisit) continue;
      if (coming) a.followed = true;
      else a.revisited = true;
      take({s:7, what:'outing', o:a.focus, up:0, outing:a, since:now, revisit:!coming});
      return;
    }
    if (!G.memory.active.size) return;
    const resting = now < scout;
    if (!resting) scout = now + .5;
    let best = null, high = -Infinity;
    for (const a of G.memory.active.values()) {
      if (a.v.hide || a.place.dead || (resting && a.kind !== 'stars')) continue;
      const left = a.due - G.clock();
      if (left < 1.5 || left > 15) continue;
      const odds = probability(shotFeatures(cam,a.focus,a.v,G.view(),left),framing);
      if (odds < .4) continue;
      const story = a.pal ? 10 : a.pupil ? 8 : a.kind === 'candle' ? 7 : a.kind === 'water' ? 2 : 4;
      const weight = odds * story - Math.abs(left-7)/5 - (a.kind === lastOuting ? 3 : 0);
      if (weight > high) { high = weight; best = a; }
    }
    if (!best) return;
    take({ s: 7, what: 'outing', o: best.focus, up: 0, outing: best, since: now });
    shot.len = 40;
    lastOuting = best.kind;
    scout = now + 55;
  }
  function followOuting() {
    const a = shot.outing, next = G.memory.active.get(a.v);
    if (a.place.dead || G.rite() || G.fireworks()?.on || G.night() || now - shot.since > 40) return false;
    if (shot.revisit) {
      if (shot.age > 8) return false;
      aim = frameOn(a.focus.x,a.focus.y-10);
      return true;
    }
    if (a.end !== undefined && a.pal) {
      if (a.arrival != null) {
        shot.phase = 'discovery';
        aim = frameOn(a.focus.x,a.focus.y-8);
        return G.clock()-a.arrival < 4;
      }
      if (!a.coming || a.pal.hide) return G.clock()-a.end < 3;
      shot.phase = 'recipient';
      a.followed = true;
    } else if (a.end !== undefined) {
      // Keep going along the street while the same person is lighting it.
      if (a.kind === 'lamps' && next?.kind === 'lamps' && next.due - G.clock() < 15 && now - shot.since < 25) {
        shot.outing = next; shot.o = next.place;
      } else return G.clock() - a.end < 3;
    } else if (a.v.hide || next !== a || G.clock() > a.due + 10) return false;
    // Frame the approach, then let the last few steps play out in a still shot.
    const { v, focus: place, kind, pupil } = shot.outing;
    if (pupil && !pupil.hide && v.ice) {
      aim = frameOn((v.x + pupil.x) / 2, (v.y + pupil.y) / 2 - 8);
      top = 25;
      return true;
    }
    const actor = shot.phase === 'recipient' ? a.pal : v;
    const offset = approach(actor.x-place.x, actor.y-place.y);
    aim = frameOn(place.x + offset.x, place.y + offset.y - (kind === 'hill' ? 0 : 10));
    top = 60;
    return true;
  }
  function outingCaption(a) {
    if (shot.revisit) return 'After dark, the stars ' + a.v.name + ' made for ' + a.pal.name + ' catch the light.';
    if (shot.phase === 'recipient') return a.pal.name + ' is coming down the lane.';
    if (shot.phase === 'discovery') return a.pal.name + ' has found the stars ' + a.v.name + ' made.';
    if (a.end !== undefined) return G.memory.story(a.kind);
    if (a.pupil) return a.v.name + ' is showing ' + a.pupil.name + ' a turn on the ice.';
    const earlier = G.memory.past[a.kind];
    if (earlier && earlier.first[0] < G.day() && shot.age > 4) return G.memory.story(a.kind);
    return G.about(a.v);
  }
  // Down into 3D to follow somebody about, and back up. True while down there (the view from above is not being drawn,
  // so the director leaves it alone). While three.js is still loading, the view from above goes on as before.
  let stroll = null, strollAt = 0, noStroll = false;
  function strollStep() {
    const st = G.strolling();
    if (!stroll) {
      if (noStroll || now < strollAt || lead || shot?.outing || G.still || !G.canStroll()) return false;
      const v = strollee();
      if (!v) { strollAt = now + 20; return false; }
      stroll = { v, t: 0, len: span(STROLL_LEN[0], STROLL_LEN[1]), down: false, lost: 0 };
      G.stroll(v);
      return st === 'on';
    }
    stroll.t += dt;
    if (!stroll.down) {
      if (st === 'on') { stroll.down = true; stroll.t = 0; }
      else if (st !== 'loading' && stroll.t > 1) { noStroll = true; stroll = null; }      // 3D would not start here: stay up
      return !!stroll && stroll.down;
    }
    if (st !== 'on') { upAgain(false); return false; }                   // ended some other way
    // too slow to be worth watching here (a television's own little computer, say): back up, and stay up
    if (!stroll.timed && stroll.t > 10) { stroll.timed = true; if (G.strollFps() < 15) { noStroll = true; upAgain(); return false; } }
    // gone indoors, or out of the scene: somebody else near, or back up
    const v = stroll.v;
    if (v.hide || !v.doing || !G.people().includes(v)) stroll.lost += dt; else stroll.lost = 0;
    if (stroll.lost > 2.5) {
      const w = strollee(v);
      if (w && stroll.t < stroll.len - 10) { stroll.v = w; stroll.lost = 0; G.stroll(w); }
      else { upAgain(); return false; }
    }
    if (stroll.t > stroll.len) { upAgain(); return false; }
    return true;
  }
  // somebody worth following: out of doors and busy, by how much they are worth watching (near `by`, if given)
  function strollee(by) {
    const list = subjects().filter(s => s.what === 'person' && s.o !== by && (!by || Math.hypot(s.o.x - by.x, s.o.y - by.y) < 220));
    if (!list.length) return null;
    let sum = 0;
    for (const s of list) sum += s.w = s.s * s.s;
    let r = rand() * sum;
    return (list.find(s => (r -= s.w) <= 0) || list[0]).o;
  }
  function upAgain(ask = true) {
    if (ask) G.stroll(null);
    stroll = null; strollAt = now + span(STROLL_EVERY[0], STROLL_EVERY[1]);
    // the view from above is wherever the walk left it (over whoever was followed): carry on from there
    const v = G.view();
    cam.x = v.x + v.w / 2; cam.y = v.y + v.h / 2; cam.vx = cam.vy = 0;
    shot = aim = null; linger = 1.5; seen = [];
  }
  function direct() {
    if (G.still) { const m = landMid(), at = frameOn(m.x, m.y); cam.x = at.x; cam.y = at.y; G.look(at.x, at.y); return; }      // no gliding about for anyone who has asked for less motion
    if (cue && (cue.t -= dt) <= 0) cue = null;
    // The builder has something to show. It waits its turn: the view goes over between shots, or from one that is
    // only scenery, and not at all if the spot is in view from where it is.
    if (lead && (lead === led || !shot || (shot.age > HOLD && shot.s < 4))) {
      if (lead !== led) top = clamp(Math.hypot(lead.x - cam.x, lead.y - cam.y) / 6, 16, 60);
      led = lead; shot = null; linger = 2.5;
      if (!aim || !seenFrom(aim, lead, 64)) aim = frameOn(lead.x, lead.y);
    } else if (linger > 0) linger -= dt;
    else {
      // a shot's time runs from when the view gets there (and if it cannot, the shot is dropped)
      if (shot && !shot.met && !(shot.met = seenFrom(cam, shot.o, 50)) && (shot.late += dt) > 14) shot = null;
      if (shot && shot.met) shot.age += dt;
      if (shot && (shot.age > shot.len || gone(shot))) { if (shot.what === 'spot') cue = null; shot = null; }      // one note at a time: after it, a look round
      upcoming();
      if (shot?.outing) {
        if (followOuting()) { glide(aim.x, aim.y, 2, top); return; }
        shot = null;
      }
      if (cue && Math.hypot(cue.x - cam.x, cue.y - cam.y) > 280) cue = null;      // too far off to get to in time
      if (cue && (!shot || (shot.age > HOLD && cue.s > shot.s))) { take({ s: cue.s, what: 'spot', o: { x: cue.x, y: cue.y }, up: 0 }); shot.len = 10; cue = null; }
      // now and then, a look at whether something much better has come along
      if (shot && shot.age > HOLD && (peek -= dt) <= 0) {
        peek = 1.5;
        const b = subjects().sort((p, q) => q.s - p.s)[0];
        if (b && b.s >= shot.s + 3 && b.o !== shot.o) take(b);
      }
      if (!shot) nextShot();
      if (shot) {
        // something that stays put is held with a slow push across it; anything that moves is followed
        const k = still(shot) ? Math.min(1, shot.age / shot.len) * 30 : 0, c = shot.from || { x: shot.o.x - shot.ax * 15, y: shot.o.y - shot.up - shot.ay * 15 };
        aim = frameOn(c.x + shot.ax * k, c.y + shot.ay * k);
      }
    }
    if (!lead) led = null;
    if (!aim) { const m = landMid(); aim = frameOn(m.x, m.y); }
    glide(aim.x, aim.y, 2, top);
  }

  return {
    on: () => on,
    start() {
      if (on) return;
      const v = G.view();
      on = true; gen = builder();
      scout = now; lastOuting = '';
      cam.x = v.x + v.w / 2; cam.y = v.y + v.h / 2; cam.vx = cam.vy = 0;
      shot = cue = lead = led = hand = aim = null; linger = 1.5; seen = []; stuck = {}; dead = new Set(); epoch++; woodN = -1;
      stroll = null; strollAt = now + span(STROLL_FIRST[0], STROLL_FIRST[1]); sendAt = now + 240;
    },
    stop() { if (gen) gen.return(); if (stroll) G.stroll(null); on = false; gen = hand = lead = shot = cue = stroll = null; doing = ''; },
    update(step) {
      if (!on) return;
      dt = step; now += step;
      if (hand) hand.t += step;
      gen.next();
      if (!strollStep()) direct();
    },
    // for the test drivers: go down at the next chance
    strollSoon() { strollAt = now; noStroll = false; },
    // Something has happened at a spot, worth `s`: have a look, unless what is on is better.
    note(x, y, s) { if (on && !lead && !stroll && (!cue || s >= cue.s)) cue = { x, y, s, t: 10 }; },
    // what is about to be put down, and where: { type, x, y, t: how long it has been showing }
    hand: () => hand,
    // who the view is on, and what they are up to, in the words used when you point at someone (with the latest thing
    // they are remembered for, while that is news)
    caption() {
      if (!on) return '';
      if (stroll?.down) return stroll.v.doing ? G.about(stroll.v) : '';
      if (!shot || shot.age < 2.5) return '';
      if (shot.outing) return outingCaption(shot.outing);
      return shot.what === 'person' && !shot.o.hide && shot.o.doing ? G.about(shot.o) : '';
    },
    outing: () => shot?.outing && { kind: shot.outing.kind, phase: shot.revisit ? 'night' : shot.phase || 'approach', who: shot.outing.v.name, inFrame: seenFrom(cam, shot.o, 48), complete: shot.outing.end !== undefined },
    // for the test drivers
    info: () => ({ on, doing, stroll: stroll ? stroll.v.name + (stroll.down ? '' : ' (going down)') : '', did: { ...did }, short: on && mine.length ? Object.fromEntries(['pine', 'oak', 'rock', 'snowman', 'lantern', 'cabin', 'pond', 'well', 'feeder', 'hill'].map(t => [t, (held(t) ? '~' : '') + Math.max(0, Math.min(want(t), G.cap(t)) - G.count(t))]).filter(e => e[1] !== '0')) : {}, shot: shot ? shot.what + (shot.o.name ? ' ' + shot.o.name : shot.o.type ? ' ' + shot.o.type + ':' + shot.o.form : '') : lead ? 'builder' : '', at: [Math.round(cam.x), Math.round(cam.y)], speed: +Math.hypot(cam.vx, cam.vy).toFixed(1) })
  };
}
