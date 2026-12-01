// Watching: the clearing builds itself, and the view goes looking for whatever is worth seeing. A screensaver.
//
// Two things run side by side while it is on.
//
// The builder is a player in no hurry. It has the same purse and the same rules as you: it unlocks what it can afford,
// puts things down a few at a time, lays paths between doors, buys the next plot once the land it has is full, and digs
// where something is buried. It only ever adds. It works by day, and stands back while something is going on. Everything
// it does is a "job", a generator that yields once a frame, as in src/folk.js: ask the view over, wait for it, show
// faintly what is about to be put down, put it down.
//
// The director moves the view. It keeps a "shot": someone or something to look at, for a while. Shots are chosen by
// weight from what is about (the sleigh, deer, a bonfire, somebody skating, a lit window) and the view glides from one to
// the next and drifts a little while it holds. Something far more interesting cuts in; so does anything noted in the
// field notes for the first time (note). The builder gets the view for what it is doing when the view is free, and
// otherwise works unseen.
//
// G is the game's side of things, passed in by main.js.
import { clamp, hash2 } from './util.js';

// How much someone out of doors is worth watching, by what they are doing (the first that their label contains).
const KEEN = [['carolling', 8], ['presents', 7], ['bonfire', 6.5], ['snowball', 6], ['by the fire', 6], ['sled', 6], ['skating', 5.5], ['dance', 5], ['fort', 5], ['snowman', 5],
  ['angel', 5], ['tower', 5], ['hall', 5], ['plot', 5], ['lights', 5], ['hot spring', 5], ['swing', 4.5], ['fishing', 4.5], ['firewood', 4.5], ['sauna', 4.5], ['fire', 4.5], ['barn', 5], ['animals', 5.5], ['hello', 5],
  ['market', 6], ['square', 4.5], ['cobbles', 5], ['bakery', 4.5], ['smith', 5], ['forge', 5], ['store', 4.5], ['bread', 4.5], ['shopping', 4], ['sledding', 7], ['hill', 6], ['hockey', 6.5], ['lamps', 6.5], ['skiing', 5.5], ['treehouse', 5.5], ['wish', 5], ['well', 4.5], ['water', 4.5], ['bird', 4.5], ['inn', 4],
  ['no good', 4.5], ['together', 4], ['digging', 4], ['seedling', 4], ['sky', 4], ['playing', 3.5]];
// How long the builder waits between one thing and the next, in seconds: at least, at most. This is what sets how fast
// a clearing grows once it has an income; the purse is rarely what holds it back after the first quarter of an hour.
const PACE = [6, 12];
// How long the view stays on something before anything may cut in.
const HOLD = 8;
// What is unlocked first. A cabin before the rest: people are the life of the place, and its income.
const ORDER = ['oak', 'cabin', 'rock', 'snowman', 'path', 'lantern', 'feeder', 'well', 'pond', 'hill'];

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
  const landMid = () => { const b = G.bounds(); return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }; };
  function plots() {
    const out = [];
    for (let r = 0; r < G.ROWS; r++) for (let c = 0; c < G.COLS; c++) if (G.own(c, r)) out.push([c, r]);
    return out;
  }
  let mine = [];                                         // the plots that are yours, as of the job in hand
  // one of a list, and more likely one near where the view is
  const handy = list => list.slice().sort((a, b) => Math.hypot(a.x - cam.x, a.y - cam.y) - Math.hypot(b.x - cam.x, b.y - cam.y))[Math.floor(rand() * rand() * list.length)];
  const anywhere = () => { const [c, r] = pick(mine); return { x: c * G.CW + rand() * G.CW, y: r * G.CH + rand() * G.CH }; };
  const ring = (o, r0, r1) => () => { const a = rand() * 6.283, d = span(r0, r1); return { x: o.x + Math.cos(a) * d, y: o.y + Math.sin(a) * d * 0.62 }; };
  // Is this a fair place for one, beyond there being room? Doors are left clear, and so is the yard in front of each
  // house (people stack wood and lay fires there, and the house should stay in view), the middle of the village (which
  // it will want to build on), any path, and the one patch of snow that is warm underneath.
  function fair(type, x, y) {
    const big = type === 'cabin' || type === 'pond' || type === 'hill', tall = type === 'pine' || type === 'oak' || type === 'rock';
    if (!G.offPaths(type, x, y)) return false;
    const w = G.warm();
    if (w && Math.abs(x - w.x) < (big ? 78 : 36) && Math.abs(y - w.y) < (big ? 40 : 21)) return false;
    if (big) for (const s of G.hidden()) if (Math.abs(x - s.x) < 46 && Math.abs(y - s.y) < 28) return false;
    const homes = G.cabins();
    for (const c of homes) {
      const dx = x - c.x, dy = y - c.y;
      if (Math.abs(dx - c.dx) < 9 && dy > -2 && dy < 34) return false;
      if (tall && Math.abs(dx) < (type === 'oak' ? 50 : 60) && dy > -5 && dy < 46) return false;
      if ((type === 'pond' || type === 'hill') && Math.abs(dx) < 84 && dy > -14 && dy < 58) return false;
      if (type === 'hill' && Math.abs(dx) < 70 && dy > -64 && dy < 0) return false;                  // nor with a house hard behind it
      if (type === 'cabin' && Math.abs(dx) < 74 && Math.abs(dy) < 62) return false;      // not in front of a neighbour, nor behind one
    }
    for (const k of G.works()) if ((tall || big) && Math.abs(x - k.x) < 62 && y - k.y > -8 && y - k.y < 42) return false;
    if (type === 'cabin') {                              // and a yard of its own
      if (!G.owned(x, y + 30)) return false;
      for (const it of G.items()) {
        const dx = it.x - x, dy = it.y - y;
        if (it.type === 'pond' ? Math.abs(dx) < 84 && dy > -14 && dy < 58 : (isTree(it) || it.type === 'rock') && Math.abs(dx) < 56 && dy > -5 && dy < 44) return false;
      }
    } else if ((tall || type === 'pond' || type === 'hill') && homes.length > 1) {
      const g = middle(homes);
      if (far(g, x, y - 12) < (tall ? 52 : 84)) return false;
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
  // Pines go in stands, out toward the edge of the land, a few at a time. Now and then one is put by a house, where
  // somebody will hang lights on it, or out on its own, which is how a pine gets old.
  let alone = [];
  const wood = () => G.items().filter(isTree);
  function beside(t) {
    const all = wood(), homes = G.cabins(), old = alone.concat(all.filter(i => i.form === 'ancient'));
    return best('pine', ring(t, 11, 20), (x, y) => {
      if (nearest(old, x, y) < 38 || around(all, x, y, 24) > 4) return null;
      return Math.min(nearest(homes, x, y), 140) / 70 - Math.abs(nearest(all, x, y) - 15) / 8 + rand() * 0.8;
    }, 40);
  }
  function pineSpot() {
    const all = wood(), homes = G.cabins(), mid = landMid(), r = rand();
    if (all.length > 4 && r < 0.12) {
      const s = best('pine', anywhere, (x, y) => nearest(all, x, y) < 40 || nearest(homes, x, y) < 60 ? null : rand());
      if (s) return { ...s, alone: true };
    }
    if (r < 0.34) {
      const bare = homes.filter(c => around(all.filter(i => i.type === 'pine'), c.x, c.y, 100) < 2);
      if (bare.length) {
        const c = handy(bare), s = best('pine', () => ({ x: c.x + (rand() < 0.5 ? -1 : 1) * span(62, 80), y: c.y + span(-12, 12) }), () => rand(), 30);
        if (s) return { ...s, one: true };
      }
    }
    if (all.length && r > 0.42) {
      for (let k = 0; k < 4; k++) { const s = beside(handy(all)); if (s) return s; }
    }
    return best('pine', anywhere, (x, y) => all.length && nearest(all, x, y) < 30 ? null : Math.min(nearest(homes, x, y), 150) / 60 + far(mid, x, y) / 120 + rand());
  }
  // An oak beside a house gets a swing; one that people leave alone gets an owl, or a nest.
  function oakSpot() {
    const all = wood(), homes = G.cabins(), oaks = all.filter(i => i.type === 'oak'), lamps = G.lanterns();
    const bare = homes.filter(c => nearest(oaks, c.x, c.y) > 70);
    if (bare.length && rand() < 0.6) {
      const c = handy(bare), s = best('oak', () => ({ x: c.x + (rand() < 0.5 ? -1 : 1) * span(52, 60), y: c.y + span(-7, 6) }), () => rand(), 24);
      if (s) return s;
    }
    return best('oak', anywhere, (x, y) => nearest(homes, x, y) < 96 || nearest(lamps, x, y) < 76 || nearest(oaks, x, y) < 26 ? null : -Math.abs(nearest(all, x, y) - 22) / 20 + rand());
  }
  // A boulder by a path becomes a cairn, one among trees a den, one out in the open a mound.
  function rockSpot() {
    const trees = wood(), homes = G.cabins(), rocks = G.items().filter(i => i.type === 'rock'), r = rand();
    const lone = (x, y) => nearest(rocks, x, y) < 44;
    if (r < 0.4) {
      const s = best('rock', () => { const p = G.pathSpot(); return p && ring(p, 9, 12)(); }, (x, y) => G.onPath(x, y, 5) || lone(x, y) || nearest(homes, x, y) > 190 ? null : rand(), 40);
      if (s) return s;
    }
    if (r < 0.75 && trees.length > 3) {
      const s = best('rock', () => ring(pick(trees), 10, 22)(), (x, y) => around(trees, x, y, 36) < 3 || nearest(homes, x, y) < 88 || lone(x, y) ? null : rand(), 60);
      if (s) return s;
    }
    return best('rock', anywhere, (x, y) => nearest(homes, x, y) < 64 || lone(x, y) ? null : Math.min(60, nearest(trees, x, y)) / 30 + rand());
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
  // A lantern by a path near a house is kept burning; failing a path, one goes beside a door.
  function lanternSpot() {
    const homes = G.cabins(), lamps = G.lanterns();
    const s = best('lantern', () => { const p = G.pathSpot(); return p && ring(p, 7, 10)(); }, (x, y) => G.onPath(x, y, 5) || nearest(lamps, x, y) < 60 ? null : (nearest(homes, x, y) < 125 ? 2 : 0) + rand(), 60);
    if (s) return s;
    const bare = homes.filter(c => nearest(lamps, c.x, c.y) > 70);
    if (!bare.length) return null;
    const c = handy(bare);
    return best('lantern', () => ({ x: c.x + c.dx + (rand() < 0.5 ? -1 : 1) * span(12, 16), y: c.y + span(7, 11) }), () => rand(), 14);
  }
  // Houses keep together, with a yard each. Most like a pond or a snowman in reach (a family moves in); one in three
  // or four goes in among the trees, away from water, and turns to timber.
  function cabinSpot() {
    const homes = G.cabins(), trees = wood(), ponds = G.ponds(), men = G.snowmen(), mid = homes.length ? middle(homes) : landMid();
    const woods = homes.length > 1 && rand() < 0.3;
    return best('cabin', anywhere, (x, y) => {
      let s = -far(mid, x, y) / 70 + rand() * 0.6;
      if (homes.length) { const d = nearest(homes, x, y); s += d < 100 ? -1.5 : d < 190 ? 1 : -(d - 190) / 60; }
      if (woods) s += Math.min(10, around(trees, x, y, 110)) * 0.25 - (nearest(ponds, x, y) < 140 ? 3 : 0);
      else s += (nearest(ponds, x, y) < 135 ? 0.8 : 0) + (nearest(men, x, y) < 95 ? 0.5 : 0);
      return s;
    }, 240);
  }
  function pondSpot() {
    const homes = G.cabins(), ponds = G.ponds();
    return best('pond', anywhere, (x, y) => {
      if (nearest(ponds, x, y) < 170) return null;
      const d = nearest(homes, x, y);
      return (homes.length ? d < 80 ? -1 : d < 132 ? 2 : -(d - 132) / 50 : 0) + rand() * 0.8;
    }, 240);
  }
  // A well goes where several doors can reach it, beside a path for choice: it is the village's, not one house's.
  function wellSpot() {
    const homes = G.cabins(), wells = G.items().filter(i => i.type === 'well'), mid = homes.length ? middle(homes) : landMid();
    return best('well', ring(mid, 20, 120), (x, y) => {
      const d = nearest(homes, x, y);
      return d < 46 || d > 150 || nearest(wells, x, y) < 260 || G.onPath(x, y, 6) ? null : around(homes, x, y, 200) * 0.8 + (G.onPath(x, y, 16) ? 1 : 0) - far(mid, x, y) / 120 + rand() * 0.5;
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
  // A hill goes at the edge of the houses, where the children can get to it, with flat snow at the bottom to run out on.
  function hillSpot() {
    const homes = G.cabins(), hills = G.items().filter(i => i.type === 'hill'), big = G.items().filter(i => i.type === 'pond' || i.type === 'cabin' || G.works().includes(i));
    return best('hill', anywhere, (x, y) => {
      const d = nearest(homes, x, y);
      if (d < 90 || d > 230 || nearest(hills, x, y) < 300 || !G.owned(x, y + 40) || nearest(big, x, y + 34) < 44 || G.onPath(x, y + 30, 8)) return null;
      return -Math.abs(d - 130) / 60 + rand() * 0.8;
    }, 240);
  }
  const SPOT = { hill: hillSpot, oak: oakSpot, rock: rockSpot, snowman: snowmanSpot, lantern: lanternSpot, cabin: cabinSpot, pond: pondSpot, well: wellSpot, feeder: feederSpot };

  // Two spots that ought to have a path between them: a door with none, to the nearest door (one that has a path, for
  // choice); the bank of a pond, from the nearest door; the front of anything the village has built.
  let dead = new Set();                                  // links that could not be laid, so as not to keep trying
  function wantedLink() {
    const homes = G.cabins(), gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const ok = (a, b) => a && b && gap(a, b) > 16 && gap(a, b) < 340 && !dead.has(key(a, b));
    for (const c of homes.slice().sort(() => rand() - 0.5)) {
      const d = G.doorOf(c);
      if (G.onPath(d.x, d.y, 7)) continue;
      const doors = homes.filter(o => o !== c).map(G.doorOf).sort((p, q) => gap(p, d) - gap(q, d));
      const to = doors.find(p => G.onPath(p.x, p.y, 7) && gap(p, d) < 260) || doors[0];
      if (ok(d, to)) return [d, to];
    }
    const from = p => homes.map(G.doorOf).sort((a, b) => gap(a, p) - gap(b, p))[0];
    for (const p of G.ponds()) {
      const d = from(p);
      if (!d) continue;
      const e = G.bank(p, d.x, d.y), b = { x: p.x + (e.x - p.x) * 1.18, y: p.y + (e.y - p.y) * 1.18 };
      if (!G.onPath(b.x, b.y, 12) && ok(d, b)) return [d, b];
    }
    for (const k of G.works()) {
      const e = { x: k.x, y: k.y + 6 }, d = from(e);
      if (k.form === 'built' && d && !G.onPath(e.x, e.y, 12) && ok(d, e)) return [d, e];
    }
    return null;
  }
  const key = (a, b) => [a.x, a.y, b.x, b.y].map(Math.round).join();
  // The plot to buy: one that keeps the land in one piece, not far from the middle of the map; and the plot with the
  // warm patch in it sooner than the rest.
  function plotToBuy() {
    const w = G.warm();
    let pickOf = null, bs = -1e9;
    for (const s of G.signs()) {
      let n = 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if ((dr || dc) && G.own(s.c + dc, s.r + dr)) n += dr && dc ? 0.4 : 1.5;
      const v = n - Math.hypot(s.c - 4.5, (s.r - 3.5) * 1.25) * 0.5 + hash2(G.world(), s.c * 13 + s.r) * 1.4 + (w && Math.floor(w.x / G.CW) === s.c && Math.floor(w.y / G.CH) === s.r ? 1.5 : 0);
      if (v > bs) { bs = v; pickOf = s; }
    }
    return pickOf;
  }

  /* ---------- the builder: what it does ---------- */
  let gen = null, hand = null, lead = null, doing = '', dugAt = -150, stuck = {}, did = {};
  function* pause(s) { for (let t = s; t > 0; t -= dt) yield; }
  // Ask the view over, and give it a while to come. It may be busy with something better (see direct), in which case
  // the work goes ahead unseen, to be come across later.
  function* show(at) {
    lead = at;
    for (let t = 0; t < 12 && !inFrame(at); t += dt) yield;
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
  // A path is drawn the way you would draw one, from one end to the other, with the view following the pen.
  function* lane() {
    const link = wantedLink();
    if (!link) return false;
    const pts = G.pathLine(link[0], link[1]);
    if (!pts) { dead.add(key(link[0], link[1])); return false; }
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
    if (!laid) dead.add(key(link[0], link[1]));           // it was there already, or there was nowhere to put it
    did.path = (did.path || 0) + 1;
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
    did.land = (did.land || 0) + 1; dead = new Set(); stuck = {};
    yield* pause(2);
    return true;
  }
  function* digUp(s) {
    yield* show(s);
    yield* pause(1.4);
    G.dig(s.x, s.y);
    dugAt = now; did.dig = (did.dig || 0) + 1;
    yield* pause(3);
    return true;
  }
  // How much of each the land should hold before it is time for more land. Cabins and ponds: all there is room for.
  function want(t) {
    const n = G.plots(), homes = G.count('cabin');
    switch (t) {
      case 'pine': return Math.min(200, n * 3);
      case 'oak': return Math.min(44, Math.round(n * 0.55));
      case 'rock': return Math.min(30, Math.round(n * 0.3) + 1);
      case 'snowman': return Math.min(12, homes + 1);
      case 'lantern': return Math.min(16, Math.ceil(homes * 1.2));
      case 'hill': return homes < 2 ? 0 : Math.min(G.cap('hill'), Math.ceil(homes / 5));
      case 'well': return homes < 2 ? 0 : Math.min(G.cap('well'), Math.ceil(homes / 5));
      case 'feeder': return Math.min(G.cap('feeder'), Math.ceil(homes * 0.6));
      default: return G.cap(t);
    }
  }
  const short = t => G.has(t) && !(stuck[t] > now) ? Math.max(0, Math.min(want(t), G.cap(t)) - G.count(t)) : 0;
  // What next: something to buy, if there is the money for it; otherwise something to put down, chosen by how much
  // the land is still short of it. Null when there is nothing to do but wait.
  function choose() {
    mine = plots();
    const flakes = G.flakes(), next = ORDER.find(t => !G.has(t)), land = G.landCost();
    const gap = ['pine', 'oak', 'rock', 'snowman', 'lantern', 'cabin', 'pond', 'well', 'feeder', 'hill'].reduce((n, t) => n + short(t), 0);
    const open = G.has('cabin') && G.signs().length > 0 && gap <= 3;      // the land is as good as full
    if (next && flakes >= G.cost(next) && (!open || G.cost(next) <= land)) return ['unlock ' + next, function* () { G.unlock(next); did.unlock = (did.unlock || 0) + 1; yield* pause(2); return true; }];
    if (open && flakes >= land && (!next || land < G.cost(next))) return ['land', buy];
    const jobs = [], add = (w, name, run) => jobs.push([w, name, run]);
    if (short('cabin')) add(7, 'cabin', null);
    if (short('pond')) add(4, 'pond', null);
    if (short('pine')) add(Math.min(5, 1 + short('pine') / 3), 'pine', () => stand(Math.min(short('pine'), 2 + Math.floor(rand() * 3))));
    if (short('oak')) add(2, 'oak', null);
    if (short('rock')) add(1.5, 'rock', null);
    if (short('snowman')) add(2, 'snowman', null);
    if (short('lantern')) add(2, 'lantern', null);
    if (short('well')) add(3, 'well', null);
    if (short('hill')) add(3, 'hill', null);
    if (short('feeder')) add(2, 'feeder', null);
    if (G.has('path') && !(stuck.path > now) && wantedLink()) add(4, 'path', lane);
    const s = now - dugAt > 240 && !(stuck.dig > now) && G.lead();
    if (s && (!s.spring || G.canPlace('spring', s.x, s.y))) add(1.2, 'dig', () => digUp(s));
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
      if (!done) stuck[job[0]] = now + 90;                // no room for one of those just now; try something else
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
    const w = 2 / T, k = w * dt, e = 1 / (1 + k + 0.48 * k * k + 0.235 * k * k * k);
    let cx = cam.x - tx, cy = cam.y - ty;
    const l = Math.hypot(cx, cy), lim = max * T;
    if (l > lim) { cx *= lim / l; cy *= lim / l; }
    const ax = (cam.vx + w * cx) * dt, ay = (cam.vy + w * cy) * dt, gx = cam.x - cx, gy = cam.y - cy;
    cam.vx = (cam.vx - w * ax) * e; cam.vy = (cam.vy - w * ay) * e;
    const nx = gx + (cx + ax) * e, ny = gy + (cy + ay) * e, at = G.look(nx, ny);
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
    for (const e of G.visitors()) add(night ? 10 : 4, 'visitor', e, 6);
    const deer = G.herd().find(d => d.lag <= 0);
    if (deer) add(6, 'deer', deer, 8);
    if (fox) add(fox.chase ? 7 : 3, 'fox', fox, 3);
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
      else if (f === 'treehouse' || (f === 'watchman' && dark)) add(2, 'thing', it, up);
      else if (it.type === 'fort' || f === 'den' || f === 'cairn') add(1.6, 'thing', it, 4);
    }
    return out;
  }
  const still = s => !['person', 'sleigh', 'visitor', 'deer', 'fox'].includes(s.what);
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
      cam.x = v.x + v.w / 2; cam.y = v.y + v.h / 2; cam.vx = cam.vy = 0;
      shot = cue = lead = led = hand = aim = null; linger = 1.5; seen = []; stuck = {}; dead = new Set();
    },
    stop() { if (gen) gen.return(); on = false; gen = hand = lead = shot = cue = null; doing = ''; },
    update(step) {
      if (!on) return;
      dt = step; now += step;
      if (hand) hand.t += step;
      gen.next();
      direct();
    },
    // Something has happened at a spot, worth `s`: have a look, unless what is on is better.
    note(x, y, s) { if (on && !lead && (!cue || s >= cue.s)) cue = { x, y, s, t: 10 }; },
    // what is about to be put down, and where: { type, x, y, t: how long it has been showing }
    hand: () => hand,
    // who the view is on, and what they are up to, in the words used when you point at someone
    caption: () => on && shot && shot.what === 'person' && shot.age > 2.5 && !shot.o.hide && shot.o.doing ? shot.o.name + ', ' + shot.o.doing + '.' : '',
    // for the test drivers
    info: () => ({ on, doing, did: { ...did }, shot: shot ? shot.what + (shot.o.name ? ' ' + shot.o.name : shot.o.type ? ' ' + shot.o.type + ':' + shot.o.form : '') : lead ? 'builder' : '', at: [Math.round(cam.x), Math.round(cam.y)], speed: +Math.hypot(cam.vx, cam.vy).toFixed(1) })
  };
}
