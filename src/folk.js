// The people: who lives in each cabin, what they decide to do, and how they go about it. Also their dogs.
//
// Everything a person does is a "job": a generator that yields once per frame and reads the frame's length from v.dt.
// So a job reads as a plain list of steps (walk there, swing the axe, carry the log home) and can be dropped at any
// point; whatever it has reserved is let go in its `finally`. options() lists the jobs open to someone right now, with
// a weight for each, and life() is the loop that goes indoors, comes out, picks one and carries it through.
//
// A household's unfinished work is kept in the scene itself, not in the person: a felled tree with logs still on it,
// a half-stacked woodpile, a laid fire. Whoever is free next takes it up, and it survives a reload.
//
// What the village builds together works the same way: the site is an item, and `uses` is how many loads have gone
// into it (see "the village's own work" below, and src/works.js).
//
// W is the game's side of things, passed in by main.js (see "what the villagers can see and do" there).
import { hash2 } from './util.js';
import { person, dog as dogSprite, cat as catSprite, NAMES, treeLights } from './sprites.js';
import { Snd } from './audio.js';
import { WORKS } from './works.js';

const BASE = { z: 0, imgF: null, small: true, sh: true, box: null, born: -9 };
const PILE_MAX = 12, FIRE_LOAD = 3;

export function makeFolk(W) {
  const rand = Math.random;
  const pick = a => a[Math.floor(rand() * a.length)];
  const dist = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 1.3);
  const balls = [];                                      // snowballs in the air
  const doorOf = c => ({ x: c.x + c.dx, y: c.y + 5 });
  let recent = new Map();                                // pairs who talked lately, so they do not stop every time they pass
  let dancing = false;                                   // somebody is in the hall, and the fiddle is going

  /* ---------- who lives where ---------- */
  function newPerson(c, who, kid) {
    const v = { ...BASE, c, who, kid, name: NAMES[who % NAMES.length], ax: 8, ay: 15, x: c.x + c.dx, y: c.y + 1, dir: 1, hide: true, doing: '', carry: null, dt: 0,
      route: null, up: false, walked: 0, foot: 1, wait: 0, bubble: 0, stuck: 0, at: null, spot: 0, room: 0, roomT: 0, crumbs: [], gen: null, walking: false };
    pose(v, 'front', 2);
    v.gen = life(v);
    return v;
  }
  // One person in a new cabin; two once it is settled, often with a child; a family of four in a homestead. Some settled cabins have a dog.
  function settle(c) {
    const want = { new: [0], settled: hash2(c.seed, 19) < 0.65 ? [0, 0, 1] : [0, 0], homestead: [0, 0, 1, 1], lodge: hash2(c.seed, 19) < 0.65 ? [0, 0, 1] : [0, 0] }[c.form];
    c.folk = c.folk || [];
    while (c.folk.length < want.length) c.folk.push([W.nextPerson(), want[c.folk.length]]);
    c.vils = c.vils || [];
    while (c.vils.length < c.folk.length) c.vils.push(newPerson(c, c.folk[c.vils.length][0], c.folk[c.vils.length][1]));
    const dog = c.form !== 'new' && (c.form === 'lodge' || c.luck < 0.55);
    if (dog && !c.dog) c.dog = { ...BASE, c, kind: Math.floor(hash2(c.seed, 33) * 4), x: c.x + c.dx + 12, y: c.y + 6, ax: 4, ay: 5, dir: 1, hide: true, idle: 0, img: dogSprite(0, 'sit', 1) };
    if (!dog && c.form !== 'new' && !c.cat) { c.cat = { ...BASE, c, kind: Math.floor(hash2(c.seed, 35) * 5), x: c.x + c.dx, y: c.y + 5, ax: 4, ay: 6, dir: 1, hide: true, state: 'in', t: 12, sat: 0, img: catSprite(0, 'sit', 1) }; }
    if (dog && !c.dog.told) { c.dog.told = true; W.later(() => W.moment('dog', c.x + c.dx + 12, c.y, 'A dog has moved in.')); }
  }
  function leave(c) { for (const v of c.vils || []) v.gen.return(); }          // the cabin is gone: let go of anything reserved

  /* ---------- pictures ---------- */
  function pose(v, name, f) {
    let carry = v.carry;
    if (!carry && !v.kid && v.walking && W.dark() > 0.3) carry = 'lantern';
    v.held = carry;
    v.img = person(v.who, v.kid, name, f || 0, v.dir, carry);
  }
  function walkPose(v, dx, dy) {
    const f = Math.floor(W.clock() * (v.kid ? 6.5 : 5) * (v.haste || 1)) % 2;
    if (Math.abs(dy) > Math.abs(dx) * 1.1) pose(v, dy < 0 ? 'back' : 'front', f);
    else { v.dir = dx < 0 ? -1 : 1; pose(v, 'side', f); }
  }
  const lookAt = (v, o) => { v.dir = o.x < v.x ? -1 : 1; };

  /* ---------- steps that jobs are made of ---------- */
  function toward(v, tx, ty, d) {
    const dx = tx - v.x, dy = ty - v.y, l = Math.hypot(dx, dy);
    if (l <= d) { v.x = tx; v.y = ty; return true; }
    v.x += dx / l * d; v.y += dy / l * d;
    return false;
  }
  function* rest(v, secs, name, f) {
    for (let t = secs; t > 0; t -= v.dt) { pose(v, name || 'front', f === undefined ? 2 : f); yield; }
  }
  // Walk to a spot by the cheapest way. False if it could not be reached, or if what it was for has gone.
  function* walk(v, x, y, target) {
    v.route = null; v.walking = true;
    let t = 0, hx = 0, hy = 1;
    try {
      for (;;) {
        if (target && target.dead) return false;
        if (v.wait > 0) { v.wait -= v.dt; pose(v, 'front', 2); yield; continue; }
        if (!v.route) v.route = W.routeTo(v, x, y);
        const ox = v.x, oy = v.y;
        let left = W.pace(v.x, v.y) * (v.kid ? 1.12 : 1) * (v.carry === 'log' ? 0.85 : 1) * (v.haste || 1) * v.dt;
        while (left > 0 && v.route.length) {
          const [px, py] = v.route[0], d = Math.hypot(px - v.x, py - v.y);
          hx = hx * 0.8 + (px - v.x) * 0.2; hy = hy * 0.8 + (py - v.y) * 0.2;
          if (toward(v, px, py, left)) v.route.shift();
          left -= d;
        }
        W.tread(v, ox, oy);
        const l = v.crumbs[v.crumbs.length - 1];
        if (!l || Math.hypot(l[0] - v.x, l[1] - v.y) > 4) { v.crumbs.push([v.x, v.y]); if (v.crumbs.length > 4) v.crumbs.shift(); }
        walkPose(v, hx, hy);
        if (!v.route.length) return true;
        if ((t += v.dt) > 150 || (!v.homeward && W.hour() > 23 && W.hour() < 24)) return false;
        yield;
      }
    } finally { v.walking = false; v.route = null; v.wait = 0; }
  }
  // A few strokes of the axe, calling hit(k) as each one lands.
  function* swing(v, n, at, hit) {
    const was = v.carry;
    v.carry = null; lookAt(v, at);
    try {
      for (let k = 0; k < n; k++) {
        for (let t = 0; t < 0.55; t += v.dt) { pose(v, 'chop', 0); yield; }
        hit(k);
        for (let t = 0; t < 0.4; t += v.dt) { pose(v, 'chop', 1); yield; }
        if (at.dead) return false;
      }
      return true;
    } finally { v.carry = was; }
  }
  function* bend(v, secs, at) { if (at) lookAt(v, at); yield* rest(v, secs, 'bend', 0); }

  /* ---------- a day: indoors, out on something, home again ---------- */
  function* life(v) {
    const c = v.c;
    let sit = 1.5 + rand() * 3;
    for (;;) {
      v.hide = true; v.doing = ''; v.carry = null; v.at = null; v.steam = 0; v.crumbs.length = 0;
      v.room = Math.floor(rand() * c.panes.length); v.roomT = 2 + rand() * 4;
      while (sit > 0 || asleep(v)) { sit -= v.dt; if (v.asked && !asleep(v)) break; yield; }
      let job = v.asked && !v.asked.off ? v.asked : choose(v);
      v.asked = null;
      if (!job) { sit = 5 + rand() * 6; continue; }
      const d = doorOf(c);
      v.x = d.x; v.y = c.y + 1; v.hide = false; c.door = 1; Snd.door(W.pan(c.x));
      while (!toward(v, d.x, d.y, 8 * v.dt)) { pose(v, 'front', Math.floor(W.clock() * 5) % 2); c.door = 1; yield; }
      for (let k = 0; job && k < 4; k++) {               // one thing often leads to another before going in
        v.doing = job.doing;
        // carried through, unless called away while still on the way there with empty hands (see sleighCall)
        const run = job.run();
        try { for (let s = run.next(); !s.done; s = run.next()) { if (v.asked && v.asked.now && v.walking && !v.carry && !v.at) break; yield; } } finally { run.return(); }
        v.carry = null; v.at = null; v.z = 0;
        job = v.asked && !v.asked.off ? v.asked : rand() < 0.45 && !asleep(v) && W.storm() < 0.5 ? choose(v) : null;
        v.asked = null;
      }
      v.doing = 'heading home'; v.homeward = true;
      yield* walk(v, d.x, d.y);
      v.homeward = false;
      c.door = 1; Snd.door(W.pan(c.x));
      v.x = d.x; v.y = d.y;
      while (!toward(v, d.x, c.y + 1, 8 * v.dt)) { pose(v, 'back', Math.floor(W.clock() * 5) % 2); c.door = 1; yield; }
      sit = 4 + rand() * 8;
    }
  }
  // Each person keeps their own hours; children turn in earlier.
  function asleep(v) {
    const h = W.hour(), o = hash2(v.who, v.c.seed) * 0.9;
    return h > (v.kid ? (W.earlyBed() ? 19.6 : 21) : 21.7) + o || h < (v.kid && W.earlyBed() ? 5.4 : 6.1 + o);
  }
  function choose(v) {
    if (W.storm() > 0.5 && !(v.kid ? false : rand() < 0.02)) return null;      // nobody goes out in that
    const list = options(v);
    let r = rand() * list.reduce((s, o) => s + o[0], 0);
    for (const o of list) { r -= o[0]; if (r <= 0) return { doing: o[1], run: o[2] }; }
    return null;
  }

  /* ---------- what there is to do ---------- */
  function options(v) {
    const c = v.c, h = W.hour(), out = [], add = (w, doing, run) => out.push([w, doing, run]);
    const day = h > 6.8 && h < 17.4, eve = h > 16.25 && h < 21.6;
    const near = (it, r) => dist(it, c) < (r || 260);
    const items = W.items();

    const gift = v.kid && h > 5 && h < 12 && items.find(i => i.type === 'gifts' && i.form === 'wrapped' && !i.by && near(i, 130));
    if (gift) { out.length = 0; add(1, 'opening presents', () => unwrap(v, gift)); return out; }
    if (W.aurora() > 0.6 && !asleep(v) && rand() < 0.6) { add(1, 'watching the sky', () => skywatch(v)); return out; }
    if (carol ? carol.join && carol.all.length < 7 && near(carol.lead, 300) : W.tonight() === 'carols' && !v.kid && h > 17.5 && h < 20 && W.cabins().length > 1 && W.people().filter(o => !o.hide || !asleep(o)).length > 2)
      add(carol ? 60 : 90, 'out carolling', () => carolling(v));
    const ride = W.sleigh().call();                      // the horse is standing, and there is a seat
    if (ride && v.rode !== ride.visit && near(ride.stop, 240) && W.sleigh().room(ride, v) >= 0) add(v.kid ? 60 : 30, 'off for a sleigh ride', () => sleighRide(v, ride));
    const bath = items.find(i => i.type === 'spring' && near(i, 300));
    if (bath && W.people().filter(o => o.at === bath).length < 4 && h > 9) add(W.snowing() > 0.6 || eve ? 5 : 2, 'off to the hot spring', () => bathe(v, bath));

    const fire = items.filter(i => i.type === 'fire' && i.form === 'lit' && near(i, 320)).sort((a, b) => dist(a, c) - dist(b, c))[0];
    if (fire && eve && freeSpot(fire) >= 0) add(14, 'warming up by the fire', () => gather(v, fire));

    for (const p of W.ponds()) if (near(p)) {
      const busy = W.people().some(o => o !== v && o.at === p);
      if (p.form === 'fishing' && !v.kid) add(1.5, 'ice fishing', () => fish(v, p));
      if (h < 20.3) add((busy ? 1.2 : 3) * (eve ? 0.5 : 1), 'out skating', () => skate(v, p));
    }
    for (const o of W.trees()) if (o.form === 'swing' && near(o) && !o.by && h < 20) add(v.kid ? 5 : 1.2, 'on the swing', () => swingRide(v, o));
    const built = t => W.works().find(w => w.type === t && w.form === 'built' && near(w, 420));
    const hall = built('hall');
    if (hall && danceNight() && h > 17.9 && h < 20.2) add(v.kid ? 30 : 50, 'off to the dance', () => dance(v, hall));
    const barn = built('barn'), pals = barn && h > 8.6 && h < 16 ? W.stockOut(barn) : [];
    if (pals.length) { const a = pick(pals); add(v.kid ? 4 : 0.9, 'saying hello to the ' + (a.kind === 'hen' ? 'hens' : a.kind), () => pet(v, a)); }

    if (v.kid) {
      if (h < 19) add(1.4, 'making a snow angel', () => angel(v));
      if (day && W.count('snowman') < 9 && items.filter(i => i.type === 'snowman' && near(i, 110)).length < 3) add(4, 'building a snowman', () => buildSnowman(v));
      // other children first: they will throw back. Failing that, any grown-up who happens to be passing.
      const out2 = W.people().filter(o => o !== v && !o.hide && dist(o, v) < (o.kid ? 200 : 110));
      const pal = out2.filter(o => o.kid && !o.foe && !o.at && !o.prop && o.game)[0], mark = out2.find(o => !o.kid && o.walking);
      if (h > 6.8 && h < 18.5 && pal) add(9, 'in a snowball fight', () => fight(v, pal));
      else if (h > 6.8 && h < 18 && mark) add(2.5, 'up to no good', () => snowballs(v, mark));
      add(3, 'out playing', () => play(v));
      if (day) {
        const mine = items.find(i => i.type === 'fort' && near(i, 130)), pals = W.people().filter(o => o.kid && dist(o.c, c) < 220).length;
        if (pals > 1 && (mine ? mine.uses < 8 && mine.form !== 'ruin' && !mine.by : W.count('fort') < 2)) add(mine ? 5 : 2.5, 'building a snow fort', () => buildFort(v, mine));
      }
      const grown = c.toys && c.toys.sled && h > 7.5 && h < 18.5 && c.vils.find(o => !o.kid && o.hide && !o.guest && !o.asked && !asleep(o));
      if (grown) add(8, 'off for a sled ride', () => sledRide(v, grown));
      return out;
    }

    const pile = c.pile && !c.pile.dead ? c.pile : null, wood = pile ? pile.uses : 0, keen = c.form === 'lodge' ? 1.8 : 1;
    if (day && (!pile || wood <= PILE_MAX - 3)) {
      const down = items.filter(i => i.type === 'pine' && (i.form === 'felled' || i.form === 'log') && near(i, 220) && (i.form === 'log' || i.uses > W.people().filter(o => o.at === i).length)).sort((a, b) => dist(a, c) - dist(b, c))[0];
      if (down) add(11 * keen, 'bringing firewood home', () => haul(v, down));
      else if (wood < 9 && W.mayFell()) { const t = toFell(c); if (t) add((wood < 4 ? 8 : 4) * keen, 'off to cut firewood', () => fell(v, t)); }
    }
    const f = c.fire && !c.fire.dead ? c.fire : null;
    if (h > 11.5 && h < 21 && wood >= (f ? 1 : FIRE_LOAD) && (!f || f.form === 'ring') && !(f && f.by)) add(h > 14 ? 20 : 9, f ? 'laying the fire' : 'making a fire ring', () => layFire(v));
    if (f && f.form === 'laid' && eve && !f.by) add(60, 'lighting the bonfire', () => lightFire(v, f));
    if (h > 8 && h < 20) {
      const strung = items.filter(i => i.type === 'pine' && i.form === 'festive' && near(i, 95)).length;
      const t = strung < 3 && W.trees().filter(o => o.type === 'pine' && o.form === 'grown' && !o.by && near(o, 88)).sort((a, b) => dist(a, c) - dist(b, c))[0];
      if (t) add(strung ? 3 : 9, 'hanging lights on a pine', () => hangLights(v, t));
    }
    // the village's own work: carry on with what is going up, or pace out the next thing; and the sauna, once there is one
    const site = W.works().find(w => w.form !== 'built' && near(w, 420));
    if (site && day && h < 16.6 && supply(v, site)) add(12, WORDS[site.type][0], () => build(v, site));
    else if (!site && day && h < 16) { const kind = nextWork(); if (kind) add(6, 'pacing out a plot', () => stakeOut(v, kind)); }
    const sauna = built('sauna');
    if (sauna && h > 13.5 && h < 21 && W.people().filter(o => o.guest === sauna).length < 3) add(eve ? 6 : 2.5, 'off to the sauna', () => steamBath(v, sauna));
    if (barn && !barn.by && !barn.hay && barn.fedAt !== feedTime() && ((h > 7.9 && h < 10.8) || (h > 13.4 && h < 15.5)) && W.stockCount(barn)) add(18, 'off to feed the animals', () => feed(v, barn));
    const stump = day && items.find(i => i.type === 'pine' && i.form === 'stump' && i.age > 45 && near(i) && !i.by);
    if (stump) add(2.5, 'planting a seedling', () => replant(v, stump));

    if (h > 7 && h < 20 && W.settling() < 0.02 && !c.digger) {
      const deep = W.drifts(c);
      if (deep.length > 5) add(Math.min(40, 6 + deep.length * 0.8), 'digging out the path', () => clearPath(v));
    }
    const mate = h > 8 && h < 20.5 && c.vils.find(o => o !== v && !o.kid && o.hide && !o.guest && !o.asked && !asleep(o));
    if (mate) add(eve ? 3 : 1.6, 'out for a walk together', () => together(v, mate));
    const dark = W.lanterns().find(l => l.out && near(l, 300) && !l.by);
    if (dark && W.dark() > 0.4) add(14, 'relighting a lantern', () => relight(v, dark));

    if (h > 20.6) { add(1, 'out for some air', () => stroll(v)); return out; }
    for (const s of W.snowmen()) if (near(s)) add(1, 'admiring a snowman', () => visit(v, s, 8, s.form === 'dapper' || s.form === 'family' ? 3 : 2));
    for (const l of W.lanterns()) if (near(l)) add(0.7, 'seeing to a lantern', () => visit(v, l, 5, 2));
    for (const o of W.cabins()) if (o !== c && near(o)) add(1.2, 'calling on a neighbour', () => call(v, o));
    add(1.5, 'out for a stroll', () => stroll(v));
    return out;
  }

  /* ---------- jobs ---------- */
  function* stroll(v) {
    const d = doorOf(v.c), a = 0.2 + rand() * 2.7, r = 26 + rand() * 60;
    if (yield* walk(v, W.fitX(d.x + Math.cos(a) * r), W.fitY(d.y + 4 + Math.sin(a) * r * 0.6))) { yield* rest(v, 3 + rand() * 4); W.earn(1, v.x, v.y - 12); }
  }
  function* visit(v, it, off, pay) {
    if (!(yield* walk(v, it.x + (v.x < it.x ? -off : off), it.y + 2, it))) return;
    lookAt(v, it);
    yield* rest(v, 4 + rand() * 4, 'side', 2);
    it.idle = 0;
    W.earn(pay, v.x, v.y - 12);
  }
  function* call(v, o) {
    const d = doorOf(o);
    if (!(yield* walk(v, d.x, d.y, o))) return;
    o.door = 1; Snd.door(W.pan(o.x));
    while (!toward(v, d.x, o.y + 1, 8 * v.dt)) { pose(v, 'back', Math.floor(W.clock() * 5) % 2); o.door = 1; yield; }
    v.hide = true; v.guest = o;                          // in for a while
    v.room = Math.floor(rand() * o.panes.length); v.roomT = 3;
    try { for (let t = 8 + rand() * 8; t > 0 && !o.dead; t -= v.dt) yield; } finally { v.guest = null; }
    v.hide = false; o.door = 1; Snd.door(W.pan(o.x));
    while (!toward(v, d.x, d.y, 8 * v.dt)) { pose(v, 'front', Math.floor(W.clock() * 5) % 2); yield; }
    W.earn(3, v.x, v.y - 12);
  }

  /* firewood: cut a tree, carry it home a log at a time, split it, stack it */
  function toFell(c) {                                   // snags first, then whatever stands in the thickest company; never a tree with a story
    const near = W.trees().filter(o => o.type === 'pine' && (o.form === 'grown' || o.form === 'snag') && !o.by && !o.fall && dist(o, c) < 250 && W.reach(o.x, o.y));
    let best = null, bs = -1e9;
    for (const o of near) {
      const yard = dist(o, c) < 88, s = (o.form === 'snag' ? 90 : 0) + W.near(o, 'tree', 40) * 14 - dist(o, c) * 0.5 - (yard ? 60 : 0);
      if (s > bs) { bs = s; best = o; }
    }
    return best;
  }
  // (every job that claims something checks first: between deciding and setting out, someone else may have taken it)
  function* fell(v, tree, leave) {
    if (tree.by || tree.dead || tree.fall || (tree.form !== 'grown' && tree.form !== 'snag')) return;
    tree.by = v; v.carry = 'axe';
    try {
      const dir = tree.seed % 2 ? -1 : 1;                // the way it will fall; stand on the other side
      if (!(yield* walk(v, tree.x - dir * 7, tree.y + 1, tree))) return;
      v.doing = 'felling a tree';
      const ok = yield* swing(v, 7, tree, () => { Snd.chop(W.pan(tree.x)); W.shake(tree); W.chips(tree.x - dir * 2, tree.y - 3); });
      if (!ok || tree.dead) return;
      v.carry = null;
      W.topple(tree, dir);
      W.moment('timber', tree.x, tree.y - 20, 'Timber.');
      yield* rest(v, 2, 'side', 2);
    } finally { tree.by = null; }
    if (!tree.dead && !leave) { v.doing = 'bringing firewood home'; yield* haul(v, tree); }
  }
  function* haul(v, tree) {
    while (!tree.dead && (tree.form === 'felled' ? tree.uses > 0 : tree.form === 'log')) {
      if (W.hour() > 18.5 || W.hour() < 6) return;
      const pile = v.c.pile;
      if (pile && !pile.dead && pile.uses > PILE_MAX - 3) return;
      const side = tree.seed % 2 ? -1 : 1;
      v.at = tree;
      if (!(yield* walk(v, tree.x + (tree.form === 'felled' ? side * (6 + tree.uses * 5) : 9), tree.y + 2, tree))) return;
      v.at = null;
      if (!W.takeLog(tree)) return;                      // somebody else had the last one
      yield* bend(v, 0.9, tree);
      v.carry = 'log';
      let p = v.c.pile && !v.c.pile.dead ? v.c.pile : W.yardSpot(v.c, 'woodpile');
      if (!p || !(yield* walk(v, p.x - 14, p.y + 1, p.type ? p : null))) return;
      // the first log home makes the chopping block; someone else may have set one up while this one was on its way
      if (!p.type) p = v.c.pile && !v.c.pile.dead ? v.c.pile : W.make('woodpile', p.x, p.y);
      if (!p) return;
      v.carry = null;
      yield* bend(v, 0.6, p);
      v.doing = 'splitting firewood';
      if (!(yield* swing(v, 4, p, k => { Snd.split(W.pan(p.x)); W.chips(p.x - 7, p.y - 4); }))) return;
      for (let k = 0; k < 3; k++) {                      // and stack the pieces
        v.carry = 'wood'; v.dir = 1;
        for (let t = 0; t < 0.9; t += v.dt) { v.x = p.x - 14 + 12 * Math.min(1, t / 0.6); v.y = p.y + 3; pose(v, 'side', Math.floor(W.clock() * 5) % 2); yield; }
        v.carry = null;
        yield* bend(v, 0.4, p);
        W.setWood(p, Math.min(PILE_MAX, p.uses + 1)); Snd.stack(W.pan(p.x));
        for (let t = 0; t < 0.6 && k < 2; t += v.dt) { v.x = p.x - 2 - 12 * Math.min(1, t / 0.6); v.dir = -1; pose(v, 'side', Math.floor(W.clock() * 5) % 2); yield; }
      }
      W.earn(1, v.x, v.y - 12);
      v.doing = 'bringing firewood home';
    }
  }
  function* replant(v, stump) {
    if (stump.by || stump.dead) return;
    stump.by = v; v.carry = 'sapling';
    try {
      if (!(yield* walk(v, stump.x - 6, stump.y + 1, stump)) || stump.form !== 'stump') return;
      v.carry = null;
      yield* bend(v, 3, stump);
      if (stump.dead || stump.form !== 'stump') return;
      W.setForm(stump, 'sapling'); Snd.place('pine', W.pan(stump.x));
      W.moment('plant', stump.x, stump.y - 12, 'Someone has planted a seedling where they cut a tree.');
      W.earn(3, v.x, v.y - 12);
    } finally { stump.by = null; }
  }

  /* the village's own work: a bell tower, a hall, a sauna, a barn. One at a time, a load at a time, and anyone near may help */
  const WORDS = { belfry: ['fetching stone for the tower', 'laying stone'], hall: ['fetching timber for the hall', 'raising the hall'], sauna: ['fetching logs for the sauna', 'building the sauna'], barn: ['fetching timber for the barn', 'raising the barn'] };
  // What to build next, if anything: one thing for every three households, and whichever there is most call for.
  // Boulders make a tower, a wood makes a hall, water makes a sauna, and homesteads (families, with mouths to feed)
  // make a barn; the world's own number settles a close call (TIE: what it is mixed with for each, which for the
  // first three is the length of the name, as it always was, so that no world changes its mind).
  const TIE = { belfry: 6, hall: 4, sauna: 5, barn: 9 };
  function nextWork() {
    const items = W.items(), have = W.works();
    if (have.some(w => w.form !== 'built') || have.length >= Math.floor(W.cabins().length / 3)) return null;
    const rocks = items.filter(i => i.type === 'rock').length, trees = W.trees().length, water = W.ponds().length + 2 * items.filter(i => i.type === 'spring').length;
    const farms = W.cabins().filter(c => c.form === 'homestead').length;
    const can = { belfry: rocks >= 3, hall: trees >= 12, sauna: water >= 1, barn: farms >= 1 && trees >= 6 }, want = { belfry: rocks / 4, hall: trees / 25, sauna: water / 1.2, barn: farms / 1.5 };
    let best = null, bs = -1;
    for (const k in WORKS) {
      if (!can[k] || have.some(w => w.type === k)) continue;
      const s = want[k] + hash2(W.world(), TIE[k]) * 0.4;
      if (s > bs) { bs = s; best = k; }
    }
    return best;
  }
  // Where it would go: the middle of the village, or for a sauna the bank of the nearest water on the village's side.
  // A barn goes out at the edge of the houses, on whichever side has the most open snow in front of it for a yard.
  function whereFor(kind) {
    const cs = W.cabins(), mid = { x: cs.reduce((s, c) => s + c.x, 0) / cs.length, y: cs.reduce((s, c) => s + c.y, 0) / cs.length + 12 };
    if (kind === 'barn') {
      let best = null, bs = 0.5;                          // at least half a yard, or it waits for you to clear one
      for (let k = 0; k < 8; k++) {
        const a = 0.4 + k * 0.785, s = W.siteSpot(kind, mid.x + Math.cos(a) * 130, mid.y + Math.sin(a) * 70);
        const open = s ? W.openAt(s.x, s.y + 24, 52, 16) - Math.hypot(s.x - mid.x, (s.y - mid.y) * 1.6) / 1500 : 0;
        if (open > bs) { bs = open; best = s; }
      }
      return best;
    }
    if (kind !== 'sauna') return W.siteSpot(kind, mid.x, mid.y);
    const p = W.ponds().concat(W.items().filter(i => i.type === 'spring')).sort((a, b) => dist(a, mid) - dist(b, mid))[0];
    if (!p) return null;
    const side = mid.x < p.x ? -1 : 1;
    return W.siteSpot(kind, p.x + side * (p.type === 'spring' ? 52 : 70), p.y + 4);
  }
  function* stakeOut(v, kind) {
    const s = nextWork() === kind && whereFor(kind);
    if (!s) return;
    for (const dx of [-9, 9]) {                           // a stake at this end, a stake at that
      if (!(yield* walk(v, s.x + dx, s.y + 3))) return;
      yield* bend(v, 1.6);
      Snd.tap(W.pan(v.x));
    }
    if (nextWork() !== kind) return;                      // somebody else got there first
    const site = W.make(kind, s.x, s.y);
    if (!site) return;
    W.say({ belfry: v.name + ' is pacing out a plot. The village means to build a tower.', hall: v.name + ' is pacing out a plot. The village means to build a hall.', sauna: v.name + ' is pacing out a plot by the water.', barn: v.name + ' is pacing out a plot. The village means to build a barn.' }[kind], 7000);
    W.earn(5, site.x, site.y - 12);
    yield* rest(v, 1.5, 'side', 2);
  }
  // Fetch a load and build it in, up to three times an outing. Stone is broken off the nearest boulder (which is none
  // the worse for it); timber is a log from a tree already down, or a tree felled for the purpose while there are plenty.
  // Where the next load would come from: a boulder, a tree that is down, or one to fell. Nothing, and the work waits.
  function supply(v, site) {
    if (WORKS[site.type].needs === 'stone') return W.items().filter(i => i.type === 'rock' && !i.dead && dist(i, site) < 420).sort((a, b) => dist(a, site) - dist(b, site))[0] || null;
    return W.items().filter(i => i.type === 'pine' && (i.form === 'felled' || i.form === 'log') && (dist(i, site) < 300 || dist(i, v.c) < 220) && (i.form === 'log' || i.uses > W.people().filter(o => o.at === i).length)).sort((a, b) => dist(a, site) - dist(b, site))[0]
      || (W.mayFell() && toFell(v.c)) || null;
  }
  function* build(v, site) {
    const K = WORKS[site.type], open = () => !site.dead && site.form !== 'built';
    for (let n = 0; n < 3 && open(); n++) {
      if (W.hour() > 17.2 || W.hour() < 6.5 || W.storm() > 0.5) return;
      v.doing = WORDS[site.type][0];
      if (K.needs === 'stone') {
        const rock = supply(v, site);
        if (!rock) return;
        if (!(yield* walk(v, rock.x + (v.x < rock.x ? -7 : 7), rock.y + 2, rock))) return;
        v.carry = 'axe';
        if (!(yield* swing(v, 3, rock, () => { Snd.tap(W.pan(rock.x)); W.grit(rock.x, rock.y - 4); }))) return;
        v.carry = 'stone';
      } else {
        const down = supply(v, site);
        if (!down) return;                                // no trees to spare: the work waits
        if (down.form !== 'felled' && down.form !== 'log') { yield* fell(v, down, true); n--; continue; }
        v.at = down;
        if (!(yield* walk(v, down.x + (down.form === 'felled' ? (down.seed % 2 ? -1 : 1) * (6 + down.uses * 5) : 9), down.y + 2, down))) return;
        v.at = null;
        if (!W.takeLog(down)) continue;                   // somebody else had the last one
        yield* bend(v, 0.9, down);
        v.carry = 'log';
      }
      if (!open()) return;
      const side = rand() < 0.5 ? -1 : 1;
      if (!(yield* walk(v, site.x + side * (site.hw + 5), site.y + 2, site))) return;
      v.carry = null;
      yield* bend(v, 0.8, site);
      if (!open()) return;
      v.doing = WORDS[site.type][1];
      if (!(yield* swing(v, 3, site, () => { if (K.needs === 'stone') { Snd.stack(W.pan(site.x)); W.grit(v.x - side * 5, site.y - 5); } else { Snd.split(W.pan(site.x)); W.chips(v.x - side * 5, site.y - 5); } }))) return;
      if (!open()) return;
      W.addLoad(site);
      W.earn(2, v.x, v.y - 12);
    }
  }
  // In at a door of something the village has built, and out of sight for as long as stay() says.
  function* goIn(v, w, stay) {
    const d = { x: w.x + w.stand[0], y: w.y + w.stand[1] };
    if (!(yield* walk(v, d.x + (rand() - 0.5) * 4, d.y + 1, w))) return false;
    w.door = 1; Snd.door(W.pan(w.x));
    while (!toward(v, d.x, w.y - 1, 8 * v.dt)) { pose(v, 'back', Math.floor(W.clock() * 5) % 2); w.door = 1; yield; }
    v.hide = true; v.guest = w;
    try { for (let t = 0; !w.dead && w.form === 'built' && stay(t); t += v.dt) yield; } finally { v.guest = null; v.hide = false; }
    v.x = d.x; v.y = w.y - 1;
    if (w.dead) return false;
    w.door = 1; Snd.door(W.pan(w.x));
    while (!toward(v, d.x, d.y, 8 * v.dt)) { pose(v, 'front', Math.floor(W.clock() * 5) % 2); w.door = 1; yield; }
    return true;
  }
  // Every third evening there is a dance at the hall. The clock dawdles while it lasts (see slow()).
  const danceNight = () => W.day() % 3 === 1 && W.storm() < 0.5;
  function* dance(v, hall) {
    const stay = 40 + rand() * 40;
    if (yield* goIn(v, hall, t => t < stay && W.hour() > 17.5 && W.hour() < 20.8 && !asleep(v))) W.earn(4, v.x, v.y - 12);
  }
  let reel = { t: 0, bar: 0 };
  function updateDance(dt) {
    const hall = W.works().find(w => w.type === 'hall' && w.form === 'built' && w.inside > 1);
    if (!hall) { reel.t = 0; return false; }
    if ((reel.t -= dt) <= 0) { reel.t = 1.957; Snd.reel(reel.bar++, W.pan(hall.x)); }
    if (rand() < dt * 1.2) W.note(hall.x + (rand() - 0.5) * 40, hall.y - 22 - rand() * 8);
    if (hall.inside > 2) W.moment('dance', hall.x, hall.y - 44, 'There is a dance at the hall tonight.');
    return true;
  }
  // The sauna: in for a while, then out in a cloud of steam, and for the brave a roll in the snow.
  function* steamBath(v, sa) {
    if (W.people().filter(o => o.guest === sa).length >= 3) return;
    const stay = 14 + rand() * 10;
    if (!(yield* goIn(v, sa, t => t < stay && !asleep(v)))) return;
    v.steam = 10;
    const x = W.fitX(v.x + (rand() < 0.5 ? -1 : 1) * (16 + rand() * 12)), y = W.fitY(v.y + 7 + rand() * 7);
    if (rand() < 0.6 && W.storm() < 0.5 && W.reach(x, y) && !W.onIce(x, y) && !W.blocked(x, y)) {
      v.doing = 'cooling off in the snow';
      while (!toward(v, x, y, 34 * v.dt)) { walkPose(v, x - v.x, y - v.y); yield; }
      W.moment('plunge', v.x, v.y - 10, v.name + ' is out of the sauna and into the snow.');
      for (let t = 0; t < 2.6; t += v.dt) { v.dir = Math.floor(t / 0.45) % 2 ? -1 : 1; pose(v, 'lie', 0); if (rand() < v.dt * 9) W.burst(v.x + (rand() - 0.5) * 8, v.y, 1); yield; }
      W.mark('angel', v.x, v.y);
      yield* rest(v, 1.4, 'front', 2);
    } else {
      v.doing = 'cooling off';
      if (yield* walk(v, sa.x + 20, sa.y + 3, sa)) { v.dir = -1; for (let t = 6 + rand() * 5; t > 0 && !sa.dead; t -= v.dt) { pose(v, 'sit', 2); v.z = 1; yield; } v.z = 0; }
    }
    W.earn(5, v.x, v.y - 12);
  }

  // The barn: its animals are fed first thing and again before dark. In for an armful of hay, out to the yard with it,
  // and a minute to watch them eat. (The animals themselves are in src/stock.js.)
  const feedTime = () => W.day() * 2 + (W.hour() > 12 ? 1 : 0);
  function* feed(v, barn) {
    if (barn.by || barn.dead || barn.hay) return;
    barn.by = v;
    try {
      if (!(yield* goIn(v, barn, t => t < 2.5))) return;
      const s = W.haySpot(barn);
      if (!s) return;
      v.carry = 'hay'; v.doing = 'feeding the animals';
      if (!(yield* walk(v, s.x - 8, s.y + 1, barn))) return;
      v.dir = 1; v.carry = null;
      yield* bend(v, 1);
      if (barn.dead || barn.hay) return;
      W.fodder(barn, s.x, s.y); barn.fedAt = feedTime();
      Snd.plop(W.pan(s.x)); W.burst(s.x, s.y - 2, 4, [217, 184, 96]);
      const back = [[-30, 5], [30, 5], [-26, 12], [26, 12]].map(([dx, dy]) => [W.fitX(s.x + dx), W.fitY(s.y + dy)]).find(([x, y]) => !W.blocked(x, y) && !W.onIce(x, y));
      if (back && (yield* walk(v, back[0], back[1], barn))) lookAt(v, s);      // out of their way, and round to watch
      W.moment('feed', s.x, s.y - 12, 'Hay in the yard, and they all know it.');
      W.earn(4, v.x, v.y - 12);
    } finally { barn.by = null; }
  }
  // Saying hello to one of them: over to it, a hand held out, and whatever it has to say back. It waits (a.with).
  function* pet(v, a) {
    if (a.with || a.hide || a.state !== 'out') return;
    a.with = v;
    try {
      if (!(yield* walk(v, W.fitX(a.x + (v.x < a.x ? -8 : 8)), a.y + 1, a.b)) || a.hide || a.state !== 'out') return;
      lookAt(v, a);
      yield* bend(v, 1.1, a);
      W.fuss(a, v.x);
      yield* rest(v, 2 + rand() * 2, v.kid ? 'up' : 'side', v.kid ? 0 : 2);
      W.earn(2, v.x, v.y - 12);
    } finally { if (a.with === v) a.with = null; }
  }

  /* the bonfire: ring the spot with stones, carry wood over, light it at dusk, sit round it */
  function* layFire(v) {
    const c = v.c;
    let f = c.fire && !c.fire.dead ? c.fire : null;
    if (!f) {
      const s = W.yardSpot(c, 'fire');
      if (!s || !(yield* walk(v, s.x - 10, s.y + 2))) return;
      yield* bend(v, 3);
      if (c.fire && !c.fire.dead) return;
      if (!(f = W.make('fire', s.x, s.y))) return;
    }
    if (f.by || f.dead) return;
    f.by = v;
    try {
      v.doing = 'laying the fire';
      while (!f.dead && f.form === 'ring' && f.uses < FIRE_LOAD) {
        const p = c.pile;
        if (!p || p.dead || p.uses < 1) return;
        if (!(yield* walk(v, p.x + 2, p.y + 4, p))) return;
        yield* bend(v, 0.8, p);
        if (p.uses < 1) return;
        W.setWood(p, p.uses - 1); Snd.stack(W.pan(p.x));
        v.carry = 'wood';
        if (!(yield* walk(v, f.x - 10, f.y + 2, f))) return;
        v.carry = null;
        yield* bend(v, 1.2, f);
        if (f.dead) return;
        f.uses++; W.relook(f); Snd.stack(W.pan(f.x));
        if (f.uses >= FIRE_LOAD) { W.setForm(f, 'laid'); W.earn(4, f.x, f.y - 14); }
      }
    } finally { f.by = null; }
    if (f.form === 'laid' && W.hour() > 16.25 && W.hour() < 21.5) { v.doing = 'lighting the bonfire'; yield* lightFire(v, f); }
  }
  function* lightFire(v, f) {
    if (f.by || f.dead) return;
    f.by = v;
    try {
      if (!(yield* walk(v, f.x - 10, f.y + 2, f)) || f.form !== 'laid') return;
      yield* bend(v, 2.2, f);
      if (f.dead || f.form !== 'laid') return;
      W.setForm(f, 'lit'); Snd.ignite(W.pan(f.x));
      W.say('The bonfire is lit.');
      W.earn(5, f.x, f.y - 16);
    } finally { f.by = null; }
    yield* gather(v, f);
  }
  // places round a fire: the two log seats first, then standing room
  const SPOTS = [[-15, 0, 'sit', 1], [15, 0, 'sit', -1], [-9, 6, 'back', 1], [9, 6, 'back', -1], [-10, -5, 'front', 1], [10, -5, 'front', -1], [0, 8, 'back', 1], [-18, 1, 'side', 1], [18, 1, 'side', -1]];
  function freeSpot(f) {
    const taken = new Set(W.people().filter(o => o.at === f).map(o => o.spot));
    return SPOTS.findIndex((s, k) => !taken.has(k));
  }
  function* gather(v, f) {
    const k = freeSpot(f);
    if (k < 0) return;
    v.at = f; v.spot = k;
    const s = SPOTS[k];
    if (!(yield* walk(v, f.x + s[0], f.y + s[1], f))) return;
    v.doing = 'by the fire'; v.dir = s[3]; v.by = true;
    if (!v.kid && rand() < 0.3 || v.kid && rand() < 0.8) v.carry = 'stick';
    try {
      const stay = 22 + rand() * 30;
      for (let t = 0, c = 3 + rand() * 6; t < stay && !f.dead && f.form === 'lit' && !asleep(v); t += v.dt) {
        pose(v, s[2], 2); if (s[2] === 'sit') v.z = 1;
        if ((c -= v.dt) < 0) { c = 6 + rand() * 9; v.bubble = 2; Snd.murmur(W.pan(v.x), v.who); }
        if (W.people().filter(o => o.at === f && o.by).length >= 3) W.moment('bonfire', f.x, f.y - 18, 'Everyone is round the fire.');
        yield;
      }
    } finally { v.by = false; v.at = null; v.z = 0; v.carry = null; }
    W.earn(4, v.x, v.y - 12);
  }

  /* lights on a pine: round the tree a turn at a time, from the ground up */
  function* hangLights(v, tree) {
    if (tree.by || tree.dead || tree.form !== 'grown') return;
    tree.by = v; v.carry = 'box';
    try {
      const r = Math.max(6, tree.hw - 2);
      if (!(yield* walk(v, tree.x - r, tree.y + 2, tree))) return;
      for (let k = 0; k < 5; k++) {
        const side = k % 2 ? 1 : -1;
        while (!toward(v, tree.x + side * r, tree.y + 2, 10 * v.dt)) { if (tree.dead) return; walkPose(v, side, 0); yield; }
        v.carry = null; v.dir = -side;
        tree.lightsAll = tree.lightsAll || treeLights(tree.img, tree.seed);
        for (let t = 0; t < 1.6; t += v.dt) {
          if (tree.dead || tree.form !== 'grown') return;
          tree.deco = Math.max(tree.deco || 0, (k + t / 1.6) / 5);
          pose(v, k < 2 ? 'side' : 'upback', k < 2 ? 2 : 0); yield;
        }
        Snd.bead(W.pan(tree.x), k);
        v.carry = 'box';
      }
      v.carry = null;
      tree.deco = 0; tree.lightsAll = null;
      W.setForm(tree, 'festive');
      W.earn(4, tree.x, tree.y - tree.h - 4);
      if (!(yield* walk(v, tree.x - r - 6, tree.y + 8, tree))) return;      // step back and look at it
      pose(v, 'upback', 0);
      yield* rest(v, 2.5, 'back', 2);
    } finally { tree.by = null; if (tree.form !== 'festive') { tree.deco = 0; tree.lightsAll = null; } }
  }

  /* on the ice */
  function* skate(v, p) {
    const d = doorOf(v.c), b = W.bank(p, v.x, v.y);
    v.at = p;
    try {
      if (!(yield* walk(v, b.x, b.y, p))) return;
      W.firstSkate(v);
      const fx = v.x, fy = v.y;
      for (let k = 0; k < 1; k = Math.min(1, k + v.dt / 1.8)) {
        if (p.dead) return;
        const e = k * k * (3 - 2 * k); v.x = fx + (p.x - fx) * e; v.y = fy + (p.y + 1 - fy) * e; glide(v); yield;
      }
      p.idle = 0;
      const turns = (2 + Math.floor(rand() * 2)) * Math.PI * 2;
      for (let a = 0, half = 0; a < turns; a += v.dt * (v.kid ? 0.65 : 0.55)) {
        if (p.dead) return;
        if (Math.floor(a / Math.PI) !== half) { half = Math.floor(a / Math.PI); Snd.swish(W.pan(v.x)); }
        v.x = p.x + Math.sin(a) * 21; v.y = p.y + 1 + Math.sin(2 * a) * 7; glide(v); yield;
      }
      const cx = v.x, cy = v.y;
      for (let k = 0; k < 1; k = Math.min(1, k + v.dt / 1.8)) {
        if (p.dead) return;
        const e = k * k * (3 - 2 * k); v.x = cx + (fx - cx) * e; v.y = cy + (fy - cy) * e; glide(v); yield;
      }
      p.uses++; p.idle = 0;
      W.earn(p.form === 'rink' || p.form === 'fishing' ? 7 : 5, v.x, v.y - 12);
    } finally { v.at = null; v.ice = false; }
  }
  function glide(v) { v.ice = true; pose(v, 'skate', Math.floor(W.clock() * 2.2) % 2); W.scratch(v.x, v.y); }
  function* fish(v, p) {
    v.at = p;
    if (!(yield* walk(v, p.x + 17, p.y + 6, p))) return;
    v.dir = -1; v.carry = 'stick';
    yield* rest(v, 12 + rand() * 10, 'sit', 0);
    p.idle = 0;
    p.tries = (p.tries || 0) + 1;
    if (rand() < 0.12 * p.tries && !W.seen('pike') || rand() < 0.03) {      // something that has been down there a long time
      W.burst(v.x - 6, v.y - 1, 8);
      yield* rest(v, 1.6, 'up', 0);
      v.carry = 'pike'; v.bubble = 2;
      W.moment('pike', v.x, v.y - 14, v.name + ' has caught the old pike.');
      W.earn(12, v.x, v.y - 12);
      yield* rest(v, 3, 'front', 2);
      v.carry = null;                                     // and puts it back
      yield* bend(v, 1.2, { x: v.x - 6 });
      W.burst(v.x - 6, v.y, 4); Snd.plop(W.pan(v.x));
      return;
    }
    W.earn(4, v.x, v.y - 12);
    v.carry = rand() < 0.6 ? 'fish' : null;
    const d = doorOf(v.c);
    yield* walk(v, d.x, d.y);
  }

  /* digging out after snow: along the path from the door, a shovelful at a time */
  function* clearPath(v) {
    const c = v.c;
    if (c.digger) return;
    c.digger = v; v.carry = 'shovel';
    try {
      let n = 0;
      for (let k = 0; k < 26; k++) {
        if (W.storm() > 0.5 || asleep(v)) return;
        const d = doorOf(c), todo = W.drifts(c);
        if (todo.length < 2) break;
        // start by the door, then keep to whatever is next along
        const from = k ? v : d;
        let best = null, bd = 1e9;
        for (const s of todo) { const q = Math.hypot(s.x - from.x, s.y - from.y) + Math.hypot(s.x - d.x, s.y - d.y) * 0.25; if (q < bd) { bd = q; best = s; } }
        v.carry = 'shovel';
        if (!(yield* walk(v, best.x, best.y))) return;
        v.dir = k % 2 ? 1 : -1; v.carry = null;
        yield* rest(v, 0.55, 'scoop', 0);
        n += W.digOut(best.x, best.y, 8);
        Snd.scoop(W.pan(v.x));
        W.throwSnow(v.x, v.y - 3, v.dir);
        yield* rest(v, 0.45, 'scoop', 1);
      }
      if (n > 8) { W.moment('dugout', v.x, v.y - 14, v.name + ' is digging out the path.'); W.earn(4, v.x, v.y - 12); }
    } finally { c.digger = null; v.carry = null; }
  }
  function* relight(v, l) {
    if (l.by) return;
    l.by = v;
    try {
      if (!(yield* walk(v, l.x - 4, l.y + 1, l))) return;
      v.dir = 1;
      yield* rest(v, 1.6, 'upback', 0);
      l.out = false; W.relit(); Snd.place('lantern', W.pan(l.x));
      W.earn(2, l.x, l.y - 14);
    } finally { l.by = null; }
  }
  function* skywatch(v) {
    const d = doorOf(v.c);
    if (!(yield* walk(v, W.fitX(d.x + (rand() - 0.5) * 46), W.fitY(d.y + 10 + rand() * 16)))) return;
    v.bubble = 1.5;
    for (let t = 0; t < 14 + rand() * 12 && W.aurora() > 0.3; t += v.dt) { pose(v, v.kid && t < 3 ? 'upback' : 'back', 2); yield; }
    W.earn(2, v.x, v.y - 12);
  }

  // someone knocked: out on the step, a look about, back in
  function* answerDoor(v) {
    const d = doorOf(v.c);
    yield* rest(v, 0.5, 'front', 2);
    v.bubble = 1.6; Snd.murmur(W.pan(v.x), v.who);
    for (const dir of [1, -1, 1]) { v.dir = dir; yield* rest(v, 0.7, 'side', 2); }
    yield* rest(v, 0.6, 'up', 0);
  }
  function knock(c) {
    const v = c.vils.find(o => o.hide && !o.guest && !o.asked && !asleep(o) && !o.kid) || c.vils.find(o => o.hide && !o.guest && !o.asked && !asleep(o));
    if (v && W.storm() < 0.5) { v.asked = { off: false, doing: 'answering the door', run: () => answerDoor(v) }; return 'answer'; }
    const inside = c.vils.filter(o => o.hide && !o.guest);
    for (const o of inside) { o.room = Math.floor(rand() * c.panes.length); o.roomT = 4; }
    return inside.length ? 'asleep' : 'out';
  }

  /* two from one house out for a walk: one leads, the other keeps alongside; now and then they end up at an oak with a knife */
  function* together(v, o) {
    const pact = { off: false, doing: 'out for a walk together', run: () => alongside(o, v, pact) };
    o.asked = pact;
    try {
      const d = doorOf(v.c);
      yield* rest(v, 2.2, 'front', 2);
      const oak = !W.seen('oak:carved') || rand() < 0.25 ? W.trees().filter(t => t.type === 'oak' && t.form === 'grown' && !t.by && dist(t, v.c) < 260).sort((a, b) => dist(a, v.c) - dist(b, v.c))[0] : null;
      const pond = W.ponds().filter(p => dist(p, v.c) < 240)[0], stops = [];
      if (pond) { const b = W.bank(pond, d.x, d.y); stops.push([b.x, b.y]); }
      for (let k = 0; k < 2; k++) { const a = 0.2 + rand() * 2.7, r = 50 + rand() * 60; stops.push([W.fitX(d.x + Math.cos(a) * r), W.fitY(d.y + Math.sin(a) * r * 0.6)]); }
      for (const [x, y] of stops.slice(0, 2)) { if (W.blocked(x, y) || !(yield* walk(v, x, y))) break; yield* rest(v, 4 + rand() * 4, 'front', 2); v.bubble = 1.4; }
      if (oak && !oak.by && !oak.dead) {
        oak.by = v;
        try {
          if (!(yield* walk(v, oak.x - 5, oak.y + 2, oak))) return;
          v.dir = 1;
          for (let k = 0; k < 4; k++) { yield* rest(v, 0.8, 'side', 2); Snd.tap(W.pan(oak.x)); W.chips(oak.x - 1, oak.y - 4); }
          if (!oak.dead && oak.form === 'grown') { W.setForm(oak, 'carved'); W.heart(oak.x - 3, oak.y - 18); W.earn(5, oak.x, oak.y - 24); }
          yield* rest(v, 3, 'side', 2);
        } finally { oak.by = null; }
      }
      W.moment('together', v.x, v.y - 14, v.name + ' and ' + o.name + ' are out for a walk.');
    } finally { pact.off = true; if (o.asked === pact) o.asked = null; }
  }
  function* alongside(v, o, pact) {
    while (!pact.off && !o.hide) {
      const tx = o.x - (o.walking ? o.dir * 2 : 0) + (o.at ? 6 : o.dir > 0 ? -6 : 6), ty = o.y + 0.6, l = Math.hypot(tx - v.x, ty - v.y);
      const ox = v.x, oy = v.y;
      if (l > 60) yield* walk(v, o.x, o.y);
      else if (l > 0.6) { v.walking = true; const dx = tx - v.x, dy = ty - v.y; toward(v, tx, ty, Math.min(l, W.pace(v.x, v.y) * (l > 8 ? 1.4 : 1) * v.dt)); if (!W.blocked(v.x, v.y)) W.tread(v, ox, oy); walkPose(v, l < 4 && o.walking ? o.x - v.x : dx, l < 4 && o.walking ? 0 : dy); }
      else { v.walking = false; v.dir = o.x < v.x ? -1 : 1; pose(v, o.walking ? 'side' : 'front', 2); }
      yield;
    }
    v.walking = false;
  }
  /* a child on a sled, behind whichever grown-up said yes */
  function* sledRide(v, o) {
    const pact = { off: false, doing: 'pulling a sled', run: () => pull(o, v, pact) };
    o.asked = pact;
    const d = doorOf(v.c);
    try {
      for (let t = 0; t < 7 && o.hide; t += v.dt) { pose(v, 'up', 0); yield; }
      if (o.hide) return;
      v.sled = { x: v.x, y: v.y, dir: 1 }; pact.ready = true;
      while (!pact.off) {
        const dx = o.x - v.x, dy = o.y - v.y, l = Math.hypot(dx, dy), ox = v.x, oy = v.y;
        if (l > 13) { v.x += dx / l * (l - 13); v.y += dy / l * (l - 13); W.tread(v, ox, oy, 0.5); }
        if (Math.abs(dx) > 2) v.dir = dx < 0 ? -1 : 1;
        v.sled.dir = v.dir; v.sled.to = o; v.z = 2;
        pose(v, 'sit', 0); yield;
      }
      v.sled = null; v.z = 0;
      yield* rest(v, 1, 'up', 0);
      W.earn(4, v.x, v.y - 10);
    } finally { pact.off = true; v.sled = null; v.z = 0; if (o.asked === pact) o.asked = null; }
  }
  function* pull(v, kid, pact) {
    try {
      for (let t = 0; t < 4 && !pact.ready; t += v.dt) { lookAt(v, kid); pose(v, 'side', 2); yield; }
      const d = doorOf(v.c);
      for (let k = 0; k < 4 && pact.ready && !pact.off; k++) {
        const a = 0.15 + rand() * 2.8, r = 45 + rand() * 55, x = W.fitX(d.x + Math.cos(a) * r), y = W.fitY(d.y + 8 + Math.sin(a) * r * 0.55);
        if (W.blocked(x, y)) continue;
        if (!(yield* walk(v, x, y))) return;
        if (k === 1) W.moment('sled', kid.x, kid.y - 12, kid.name + ' is out on the sled.');
        yield* rest(v, 1 + rand(), 'front', 2);
      }
      if (pact.ready && !pact.off) yield* walk(v, d.x - 6, d.y + 3);
    } finally { pact.off = true; }
  }

  /* a turn in the sleigh, when the horse comes by (src/sleigh.js has the horse): out to it, up over the side, round and back */
  function* sleighRide(v, call, k = W.sleigh().claim(call, v)) {
    if (k < 0) return;                                   // full, or gone, since they made up their mind
    const S = W.sleigh();
    try {
      const at = S.side(k);
      v.haste = 1.7;                                     // at a run: nobody wants to be the one it left without
      if (!(yield* walk(v, at.x, at.y, call))) return;
      v.haste = 0;
      for (let t = 0; t < 0.35; t += v.dt) { const s = S.seat(k), u = t / 0.35; v.x = s.x; v.y = at.y + (s.y - at.y) * u; v.z = s.z * u; pose(v, 'back', 2); yield; }
      call.on.add(v); v.riding = true; v.rode = call.visit;
      let cheer = 0;
      while (!call.over) {                               // sitting tight, and now and then both arms in the air
        const s = S.seat(k);
        if (cheer > 0) cheer -= v.dt; else if (s.moving && rand() < v.dt * (v.kid ? 0.3 : 0.07)) cheer = 0.9;
        const up = cheer > 0 || v.greet > 0;
        v.x = s.x; v.y = s.y; v.dir = s.dir; v.z = s.z - (v.kid && k < 2 ? 1 : 0) - (up ? (v.kid ? 1 : 2) : 0);
        pose(v, up ? 'up' : 'sit', 0); yield;
      }
      v.riding = false;                                  // and down again on the near side, a step clear of the runners
      for (let t = 0, y = Math.round(v.y), z = v.z; t < 0.35; t += v.dt) { const u = t / 0.35; v.y = y + 7 * u; v.z = z * (1 - u); pose(v, 'front', 2); yield; }
      v.z = 0;
      W.earn(5, v.x, v.y - 12);
      yield* rest(v, 1 + rand() * 1.5, v.kid ? 'up' : 'front', v.kid ? 0 : 2);
    } finally { if (call.seats[k] === v) call.seats[k] = null; call.on.delete(v); v.riding = false; v.haste = 0; v.z = 0; }
  }
  // The sleigh has pulled up: whoever is nearby and has not been round yet is asked over to it. That is anyone indoors
  // and awake, and anyone out of doors who is only on the way somewhere, with nothing in their hands: whatever it was
  // can wait (life() drops it). Nearest first, and children before their parents. Each has a seat kept from the
  // moment of asking.
  function sleighCall(call) {
    const idle = v => v.hide ? !v.guest : v.walking && !v.homeward && !v.carry && !v.at && !v.foe && !v.prop && !v.caroller && !v.riding && v.doing !== 'off for a sleigh ride';
    const free = W.people().filter(v => idle(v) && !v.asked && !asleep(v) && v.rode !== call.visit && dist(v, call.stop) < 240);
    free.sort((a, b) => dist(a, call.stop) - dist(b, call.stop) || b.kid - a.kid);
    for (const v of free) {
      const k = W.sleigh().claim(call, v);
      if (k >= 0) v.asked = { now: true, get off() { return call.dead; }, doing: 'off for a sleigh ride', run: () => sleighRide(v, call, k) };
    }
  }

  /* carols: whoever starts it waits for company, and they go from door to door */
  let carol = null;
  const PLACES = [[0, 9], [-7, 11], [7, 11], [-13, 9], [13, 9], [-4, 15], [5, 15]];
  function* carolling(v) {
    if (!carol) {
      const homes = W.cabins().filter(o => o !== v.c && dist(o, v.c) < 420).sort((a, b) => dist(a, v.c) - dist(b, v.c)).slice(0, 3);
      if (!homes.length) return;
      carol = { lead: v, all: [], stop: v.c, join: true, sing: 0, bar: 0, homes };
      W.carolled();
      W.say('Someone is getting up a party of carol singers.');
    }
    const me = carol;
    if (me.all.length >= 7) return;
    me.all.push(v); v.caroller = me;
    try {
      if (me.lead === v) yield* leadCarols(v, me);
      else {
        let at = null;
        while (carol === me && !me.off) {
          if (at !== me.stop) { at = me.stop; v.there = false; yield* rest(v, 0.2 + rand() * 1.6); if (!(yield* toPlace(v, me, me.all.indexOf(v)))) return; }
          singPose(v, me); yield;
        }
      }
    } finally {
      v.caroller = null; v.there = false;
      const k = me.all.indexOf(v);
      if (k >= 0) me.all[k] = { gone: true };
      if (me.lead === v) { me.off = true; if (carol === me) carol = null; }
    }
    W.earn(3, v.x, v.y - 12);
  }
  function* toPlace(v, me, k) {
    const c = me.stop, d = doorOf(c), [px, py] = PLACES[k] || [0, 18];
    if (!(yield* walk(v, W.fitX(d.x + px), W.fitY(d.y + py), c))) return false;
    v.there = true;
    return true;
  }
  function singPose(v, me) {
    v.carry = me.lead === v || me.all.indexOf(v) % 2 ? 'lantern' : 'book';
    pose(v, 'back', 2);
    if (me.sing > 0 && rand() < v.dt * 0.5) W.note(v.x, v.y - (v.kid ? 12 : 15));
  }
  function* leadCarols(v, me) {
    yield* toPlace(v, me, 0);
    for (let t = 0; t < 16 && me.all.length < 5; t += v.dt) { singPose(v, me); yield; }
    if (me.all.length < 2) return;
    for (const home of me.homes) {
      if (home.dead) continue;
      if (W.hour() > 21.3 || W.storm() > 0.5) break;
      me.stop = home; me.join = false;
      if (!(yield* toPlace(v, me, 0))) continue;
      for (let t = 0; t < 9 && me.all.some(o => !o.gone && !o.there); t += v.dt) { singPose(v, me); yield; }
      home.door = 1; Snd.door(W.pan(home.x));
      for (const o of home.vils) if (o.hide && !asleep(o)) { o.room = 0; o.roomT = 14; }
      W.moment('carols', v.x, v.y - 18, 'Carol singers at the door.');
      for (let t = 0, b = 0; t < 11.8; t += v.dt) {       // six bars of the tune the scene has been humming all along
        me.sing = 1;
        if (t >= b * 1.957) { Snd.sing(me.bar++, W.pan(v.x), me.all.filter(o => !o.gone).length); b++; }
        home.door = Math.max(home.door, 0.6);
        singPose(v, me); yield;
      }
      me.sing = 0;
      W.earn(5, home.x, home.y - 30);
      if (home.vils.some(o => o.hide && !asleep(o))) yield* rest(v, 1.5, 'back', 2);
    }
  }

  /* the hot spring: wade in, sit a while with only your head out */
  function* bathe(v, p) {
    const b = W.bank(p, v.x, v.y);
    v.at = p;
    try {
      if (!(yield* walk(v, b.x, b.y, p))) return;
      yield* bend(v, 1.4, p);
      const k = W.people().filter(o => o !== v && o.at === p && o.bath).length, a = k * 1.7 + rand() * 0.6, tx = p.x + Math.cos(a) * 11, ty = p.y + Math.sin(a) * 4 + 2, fx = v.x, fy = v.y;
      v.bath = true;
      for (let t = 0; t < 1; t = Math.min(1, t + v.dt / 1.6)) { if (p.dead) return; v.x = fx + (tx - fx) * t; v.y = fy + (ty - fy) * t; pose(v, 'bath', 0); yield; }
      v.doing = 'in the hot spring';
      W.moment('bathe', v.x, v.y - 10, 'Warm water, cold air.');
      for (let t = 18 + rand() * 18, c = 4 + rand() * 5; t > 0 && !p.dead && !asleep(v); t -= v.dt) {
        pose(v, 'bath', 0);
        if ((c -= v.dt) < 0 && k) { c = 7 + rand() * 8; v.bubble = 1.8; Snd.murmur(W.pan(v.x), v.who); }
        yield;
      }
      for (let t = 0; t < 1; t = Math.min(1, t + v.dt / 1.3)) { if (p.dead) return; v.x = tx + (fx - tx) * t; v.y = ty + (fy - ty) * t; pose(v, 'bath', 0); yield; }
      p.uses++; p.idle = 0;
      W.earn(5, v.x, v.y - 12);
    } finally { v.at = null; v.bath = false; }
  }

  /* small people */
  function* unwrap(v, g) {
    if (g.by || g.dead) return;
    g.by = v;
    try {
      if (!(yield* walk(v, g.x - 8, g.y + 1, g))) return;
      yield* rest(v, 1.2, 'up', 0);
      for (let k = 0; k < 3; k++) { yield* bend(v, 0.7, g); W.burst(g.x, g.y - 2, 4, [[200, 80, 70], [90, 150, 110], [230, 190, 110]][k]); Snd.paper(W.pan(g.x)); }
      if (g.dead) return;
      W.setForm(g, 'opened');
      v.c.toys = v.c.toys || {};
      const what = v.c.toys.sled ? 'skates' : 'sled';
      v.c.toys[what] = true;
      W.say(v.name + (what === 'sled' ? ' has a new sled.' : ' has new skates.'));
      W.earn(10, g.x, g.y - 12);
      yield* rest(v, 2.4, 'up', 0);
    } finally { g.by = null; }
  }
  function* buildFort(v, f) {
    if (f && (f.by || f.dead)) return;
    const s = f || W.yardSpot(v.c, 'fort');
    if (!s || !(yield* walk(v, s.x - 10, s.y + 4, f))) return;
    if (!f) { f = W.make('fort', s.x, s.y); if (!f) return; }
    if (f.by || f.dead) return;
    f.by = v;
    try {
      for (let k = 0; k < 4 && f.uses < 8 && !f.dead; k++) {
        const side = (k + f.uses) % 2 ? 1 : -1;
        if (!(yield* walk(v, f.x + side * (5 + rand() * 6), f.y + 5, f))) return;
        v.dir = -side;
        yield* bend(v, 1.5, f);
        if (f.dead) return;
        f.uses++; W.relook(f); Snd.plop(W.pan(f.x)); W.burst(f.x + side * 6, f.y - 3, 4);
      }
      if (f.uses >= 8 && f.form === 'wall') { W.setForm(f, 'fort'); yield* rest(v, 1.6, 'up', 0); }
      W.earn(2, v.x, v.y - 10);
    } finally { f.by = null; }
  }
  // Two children square up: each keeps moving, ducks, scoops and throws. The other is drawn in through `foe` (see answer).
  function* fight(v, o) {
    if (o.foe || v.foe) return;
    v.foe = o; o.foe = v;
    try {
      const fort = W.items().find(i => i.type === 'fort' && i.form !== 'ruin' && dist(i, o) < 110 && !W.people().some(p => p.inFort === i));
      if (fort) v.inFort = fort;                         // from behind the wall, if there is one
      if (!(yield* walk(v, fort ? fort.x + (rand() - 0.5) * 8 : W.fitX(o.x + (v.x < o.x ? -34 : 34)), fort ? fort.y - 5 : W.fitY(o.y)))) return;
      yield* brawl(v, o, 6);
      W.earn(3, v.x, v.y - 12);
    } finally { v.foe = null; v.inFort = null; if (o.foe === v) o.foe = null; }
  }
  function* answer(v) {                                  // being drawn into a fight someone else started
    const o = v.foe, was = v.doing;
    v.doing = 'in a snowball fight';
    for (let t = 0; t < 12 && v.foe === o && dist(v, o) > 48; t += v.dt) { lookAt(v, o); pose(v, 'side', 2); yield; }
    if (v.foe === o) yield* brawl(v, o, 6);
    v.doing = was;
  }
  function* brawl(v, o, n) {
    for (let k = 0; k < n && v.foe === o && !o.hide; k++) {
      if (rand() < 0.45 && !v.inFort) {                  // dodge a few steps
        const x = W.fitX(v.x + (rand() - 0.5) * 16), y = W.fitY(v.y + (rand() - 0.5) * 18);
        if (!W.blocked(x, y)) yield* walk(v, x, y);
      }
      yield* bend(v, 0.35 + rand() * 0.5, o);
      lookAt(v, o);
      yield* rest(v, 0.35, 'throw', 0);
      toss(v, o, 2 + rand() * 12);
      yield* rest(v, 0.4 + rand() * 0.4, 'throw', 1);
      if (k === 1) W.moment('snowball', v.x, v.y - 10, 'Snowball fight.');
      if (v.hit > 0) { v.hit = 0; yield* rest(v, 0.7, 'up', 0); }
    }
    yield* rest(v, 0.8, 'up', 0);
  }
  function* play(v) {
    v.game = true;
    try { yield* romp(v); } finally { v.game = false; }
  }
  function* romp(v) {
    const d = doorOf(v.c), cx = W.fitX(d.x + (rand() - 0.5) * 60), cy = W.fitY(d.y + 14 + rand() * 24);
    for (let k = 0; k < 6; k++) {
      if (!(yield* walk(v, W.fitX(cx + (rand() - 0.5) * 44), W.fitY(cy + (rand() - 0.5) * 22)))) return;
      if (v.foe) { yield* answer(v); return; }
      if (rand() < 0.5) yield* rest(v, 0.8, 'up', 0);
      if (v.foe) { yield* answer(v); return; }
    }
    W.earn(1, v.x, v.y - 10);
  }
  function* swingRide(v, o) {
    if (o.by || o.dead) return;
    o.by = v;
    try {
      if (!(yield* walk(v, o.x + 5, o.y + 3, o))) return;
      for (let t = 0; t < 9; t += v.dt) {
        if (o.dead) return;
        const a = Math.sin(t * 2.4) * Math.min(1, t / 2) * Math.min(1, (9 - t) / 2);
        v.x = o.x + 5 + a * 4; v.y = o.y + 1; v.z = 3 + Math.abs(a) * 2; v.dir = a < 0 ? -1 : 1;
        pose(v, 'sit', 0); yield;
      }
      v.z = 0;
      W.earn(3, v.x, v.y - 12);
    } finally { o.by = null; v.z = 0; }
  }
  function* angel(v) {
    const d = doorOf(v.c), x = W.fitX(d.x + (rand() - 0.5) * 110), y = W.fitY(d.y + 16 + rand() * 34);
    if (W.onPath(x, y, 8) || W.onIce(x, y) || !(yield* walk(v, x, y))) return;
    yield* rest(v, 3.6, 'lie', 0);
    W.mark('angel', v.x, v.y - 3);
    W.moment('angel', v.x, v.y - 10, 'Someone has made a snow angel.');
    v.y += 4;
    yield* rest(v, 1.6, 'up', 0);
    W.earn(1, v.x, v.y - 10);
  }
  function* buildSnowman(v) {
    const s = W.yardSpot(v.c, 'snowman');
    if (!s || !(yield* walk(v, s.x - 12, s.y))) return;
    v.prop = { x: v.x + 5, y: v.y, r: 1 };               // roll a ball round in a widening loop
    try {
      for (let a = Math.PI; a < Math.PI * 5; a += v.dt * 1.1) {
        const x = s.x + Math.cos(a) * 12, y = s.y + Math.sin(a) * 6, dx = -Math.sin(a), dy = Math.cos(a) * 0.5;
        const ox = v.x, oy = v.y;
        v.x = x; v.y = y; W.tread(v, ox, oy); walkPose(v, dx, dy);
        v.prop.x = x + dx * 7; v.prop.y = y + dy * 7; v.prop.r = 1 + Math.min(3, (a - Math.PI) / 3.6);
        yield;
      }
      if (!(yield* walk(v, s.x - 7, s.y + 1))) return;
      v.prop.x = s.x; v.prop.y = s.y; v.prop.r = 4;
      yield* bend(v, 3, s);
    } finally { v.prop = null; }
    const it = W.make('snowman', s.x, s.y);
    if (!it) return;
    Snd.place('snowman', W.pan(s.x));
    W.moment('build', s.x, s.y - 14, 'A snowman. Not one of yours.');
    yield* rest(v, 1.5, 'up', 0);
    W.earn(3, v.x, v.y - 10);
  }
  function* snowballs(v, t) {
    for (let k = 0; k < 4 && t && !t.hide; k++) {
      if (dist(v, t) > 46 && !(yield* walk(v, W.fitX(t.x + (v.x < t.x ? -30 : 30)), W.fitY(t.y + 6)))) return;
      if (t.hide) return;
      yield* bend(v, 0.6, t);
      lookAt(v, t);
      yield* rest(v, 0.5, 'throw', 0);
      toss(v, t);
      yield* rest(v, 0.9, 'throw', 1);
      if (!t.hide && t.walking) { t.wait = 1.6; lookAt(t, v); if (k > 0) toss(t, v); }
      if (k === 1) W.moment('snowball', v.x, v.y - 10, 'Snowball fight.');
    }
    W.earn(2, v.x, v.y - 10);
  }
  function toss(a, b, wide = 8) {
    Snd.toss(W.pan(a.x));
    balls.push({ x0: a.x, y0: a.y - 6, x1: b.x + (rand() - 0.5) * wide, y1: b.y - 4 + (rand() - 0.5) * wide / 2, to: b, t: 0, dur: 0.35 + Math.hypot(b.x - a.x, b.y - a.y) / 90 });
  }

  /* ---------- dogs: at their person's heels, or asleep by the step ---------- */
  function updateDog(d, dt) {
    const c = d.c, out = c.vils.filter(v => !v.hide);
    const owner = out.find(v => v === d.owner) || out[0];
    if (d.owner !== owner) { d.owner = owner; }
    const speed = 17, door = doorOf(c);
    const go = (x, y, sp) => {
      const dx = x - d.x, dy = y - d.y;
      if (Math.abs(dx) > 0.4) d.dir = dx < 0 ? -1 : 1;
      const ox = d.x, oy = d.y, there = toward(d, x, y, sp * dt);
      W.tread(d, ox, oy, 0.25);
      d.img = dogSprite(d.kind, 'walk' + (Math.floor(W.clock() * 7) % 2), d.dir); d.ax = 4; d.ay = 5;
      return there;
    };
    if (owner) {
      d.hide = false; d.idle = 0;
      const crumb = owner.crumbs[0], far = Math.hypot(owner.x - d.x, owner.y - d.y);
      if (far > 150) { d.x = owner.x; d.y = owner.y; }
      if (d.zoom > 0) {                                  // a mad dash in a circle, for no reason at all
        d.zoom -= dt; d.za += dt * 4.2;
        if (!W.blocked(d.zx + Math.cos(d.za) * 14, d.zy + Math.sin(d.za) * 7)) go(d.zx + Math.cos(d.za) * 14, d.zy + Math.sin(d.za) * 7, 46);
        return;
      }
      if (far > 13 && crumb) { go(owner.walking ? crumb[0] : owner.x - owner.dir * 9, owner.walking ? crumb[1] : owner.y + 2, far > 30 ? speed * 1.6 : speed); d.still = 0; }
      else {
        d.still = (d.still || 0) + dt;
        d.img = dogSprite(d.kind, d.still > 9 ? 'nap' : 'sit', d.dir); d.ax = 4; d.ay = d.still > 9 ? 4 : 6;
        const buried = d.still > 1 && W.buriedNear(d.x, d.y, 46);
        if (buried && rand() < dt * 0.12) d.nose = buried;
        if (d.nose) {                                     // it has found something
          if (go(d.nose.x, d.nose.y + 1, 22)) { d.dig = (d.dig || 0) + dt; d.img = dogSprite(d.kind, 'walk' + (Math.floor(W.clock() * 14) % 2), d.dir); if (rand() < dt * 10) W.burst(d.x - d.dir * 4, d.y, 2); if (d.dig > 2.4) { W.unearth(d.nose, true); d.nose = null; d.dig = 0; Snd.bark(W.pan(d.x)); } }
          return;
        }
        if (d.still > 1 && rand() < dt * 0.05 && !owner.at) { d.zoom = 2.6; d.za = 0; d.zx = d.x - 14; d.zy = d.y; Snd.bark(W.pan(d.x)); d.still = 0; }
      }
      return;
    }
    // nobody out: in at night, otherwise curled up beside the step
    if (d.hide) { if (W.hour() > 8.5 && W.hour() < 18 && rand() < dt * 0.03) { d.hide = false; d.x = door.x; d.y = door.y; c.door = 1; d.idle = 0; } return; }
    d.idle += dt;
    const home = W.hour() > 20 || W.hour() < 6 || d.idle > 90;
    if (home) { if (d.idle > 400 || Math.hypot(door.x - d.x, door.y - d.y) > 160 || go(door.x, door.y - 2, speed)) { d.hide = true; c.door = 1; d.idle = 0; } return; }
    if (d.idle > 0.2 && Math.hypot(door.x + 14 - d.x, door.y + 1 - d.y) > 1) { go(door.x + 14, door.y + 1, speed); return; }
    d.img = dogSprite(d.kind, 'nap', 1); d.ax = 4; d.ay = 4;
  }

  /* ---------- cats: in the window, on the woodpile, or on business of their own ---------- */
  function updateCat(k, dt) {
    const c = k.c, door = doorOf(c), p = c.pile && !c.pile.dead ? c.pile : null;
    const go = (x, y, sp) => {
      const dx = x - k.x, ox = k.x, oy = k.y, there = toward(k, x, y, sp * dt);
      if (Math.abs(dx) > 0.4) k.dir = dx < 0 ? -1 : 1;
      W.tread(k, ox, oy, 0.1);
      k.img = catSprite(k.kind, 'walk' + (Math.floor(W.clock() * (sp > 25 ? 11 : 6)) % 2), k.dir); k.ax = 4; k.ay = 6; k.z = 0;
      return there;
    };
    k.t -= dt;
    if (k.state !== 'in' && k.state !== 'bolt') {
      const d = W.dogs().find(d => !d.hide && Math.hypot(d.x - k.x, d.y - k.y) < 26);
      if (d || W.storm() > 0.4) { if (d) { Snd.bark(W.pan(d.x)); W.moment('cat', k.x, k.y - 10, 'The cat has seen the dog. The dog has seen the cat.'); } k.state = 'bolt'; }
    }
    if (k.state === 'in') {
      k.hide = true;
      if (k.t <= 0) {
        if (W.hour() > 7 && W.hour() < 21 && W.snowing() < 0.7 && rand() < 0.5) { k.state = p && p.uses > 2 && rand() < 0.5 ? 'pile' : rand() < 0.4 ? 'step' : 'prowl'; k.hide = false; k.x = door.x; k.y = door.y; k.t = 18 + rand() * 22; k.goal = null; c.door = 1; }
        else k.t = 14 + rand() * 20;
      }
      return;
    }
    if (k.state === 'bolt' || k.t <= 0) {
      if (Math.hypot(door.x - k.x, door.y - k.y) > 200 || go(door.x, door.y - 1, k.state === 'bolt' ? 46 : 13)) { k.state = 'in'; k.t = 15 + rand() * 25; c.door = 1; k.hide = true; }
      return;
    }
    if (!k.goal) k.goal = k.state === 'pile' && p ? [p.x + 4, p.y + 1] : k.state === 'step' ? [door.x - 13, door.y + 1] : [W.fitX(door.x + (rand() - 0.5) * 130), W.fitY(door.y + 12 + rand() * 40)];
    if (Math.hypot(k.goal[0] - k.x, k.goal[1] - k.y) > 1 && !k.sat) { if (W.blocked(k.x, k.y + 1) || go(k.goal[0], k.goal[1], 12)) k.sat = 6 + rand() * 9; return; }
    k.sat = (k.sat || 5) - dt;
    if (k.state === 'pile' && p) { k.z = Math.ceil(p.uses / 4) * 3 + 1; k.img = catSprite(k.kind, 'loaf', k.dir); k.ay = 4; k.ax = 4; }
    else { k.img = catSprite(k.kind, 'sit', k.dir); k.ax = 3; k.ay = 6; if (rand() < dt * 0.3) k.dir = -k.dir; }
    if (k.sat <= 0 && k.state === 'prowl') { k.goal = null; k.sat = 0; } else if (k.sat <= 0) k.sat = 5;
  }

  /* ---------- windows: lamps go on and off as people move about inside ---------- */
  function updateWindows(c, dt) {
    const n = c.panes.length;
    if (!c.win) c.win = c.panes.map((_, i) => ({ k: 0, hold: 0, on: false, shade: -9, sdir: 1, dly: 0 }));
    const inside = W.people().filter(v => (v.c === c && v.hide && !v.guest) || v.guest === c);
    for (const v of inside) {
      if (asleep(v)) { if (v.room >= 0 && rand() < dt * 0.25) v.room = -1; else if (v.room < 0 && rand() < dt * 0.02) { v.room = Math.floor(rand() * n); v.roomT = 3; } }
      else {
        v.roomT -= dt;
        if (v.room < 0 || v.roomT <= 0) {
          const next = Math.floor(rand() * n);
          if (next !== v.room && v.room >= 0) { const w = c.win[next]; w.shade = 0; w.sdir = rand() < 0.5 ? 1 : -1; }        // a shape crosses the light
          else if (v.room >= 0) { const w = c.win[v.room]; w.shade = 0; w.sdir = rand() < 0.5 ? 1 : -1; }
          v.room = next; v.roomT = 5 + rand() * 12;
        }
      }
    }
    const lateHour = W.hour() > 22.2 || W.hour() < 6;
    c.win.forEach((w, i) => {
      const used = inside.some(v => v.room === i), hearth = i === 0 && inside.length > 0 && !lateHour;
      if (used || hearth) { w.dly += dt; if (w.dly > 0.4) { w.on = true; w.hold = 2 + hash2(c.seed + i, Math.floor(W.clock())) * 6; } }
      else { w.dly = 0; w.hold -= dt; if (w.hold <= 0) w.on = false; }      // somebody turns it off a little after leaving
      w.k += ((w.on ? 1 : 0) - w.k) * Math.min(1, dt * 9);
      if (w.shade > -1) { w.shade += dt * 0.8; if (w.shade > 1) w.shade = -9; }
    });
  }

  /* ---------- each frame ---------- */
  function update(dt) {
    const all = W.people();
    for (const v of all) {
      v.dt = dt;
      if (v.bubble > 0) v.bubble -= dt;
      if (v.steam > 0) { v.steam -= dt; if (!v.hide && rand() < dt * 5) W.steam(v.x + (rand() - 0.5) * 3, v.y - 12); }
      // touched: whatever they were doing waits while they look up and wave (or, being seven, throw something)
      if (v.greet > 0 && !v.hide) {
        v.greet -= dt;
        if (v.bath || v.ice || v.riding) v.gen.next();
        else if (v.kid && v.greet > 1.1) pose(v, 'bend', 0);
        else if (v.kid) { if (!v.thrown) { v.thrown = true; W.atYou(v); } pose(v, 'throw', v.greet > 0.8 ? 0 : 1); }
        else pose(v, Math.floor(W.clock() * 5) % 2 ? 'up' : 'front', Math.floor(W.clock() * 5) % 2 ? 0 : 2);
        continue;
      }
      v.gen.next();
    }
    for (const c of W.cabins()) { if (c.dog) updateDog(c.dog, dt); if (c.cat) updateCat(c.cat, dt); updateWindows(c, dt); }
    dancing = updateDance(dt);
    // two people who pass close by stop for a word
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j];
      if (!a.walking || !b.walking || a.kid || b.kid || a.wait > 0 || b.wait > 0 || a.held === 'log' || b.held === 'log' || Math.hypot(a.x - b.x, a.y - b.y) > 11) continue;
      const key = a.name + '|' + b.name, at = W.clock();
      if (at - (recent.get(key) ?? -99) < 75) continue;
      recent.set(key, at);
      a.wait = b.wait = 3.4; a.bubble = 1.5; b.talk = 1.6;
      lookAt(a, b); lookAt(b, a);
      Snd.murmur(W.pan(a.x), a.who);
      W.moment('chat', a.x, a.y - 16, a.name + ' and ' + b.name + ' have stopped to talk.');
    }
    for (const v of all) if (v.talk > 0) { v.talk -= dt; if (v.talk <= 0) { v.bubble = 1.6; Snd.murmur(W.pan(v.x), v.who); } }
    for (let i = balls.length - 1; i >= 0; i--) {
      const b = balls[i];
      b.t += dt / b.dur;
      if (b.t >= 1) { W.burst(b.x1, b.y1 + 3, 5); Snd.plop(W.pan(b.x1)); if (b.to.foe && Math.abs(b.to.x - b.x1) < 4 && Math.abs(b.to.y - 4 - b.y1) < 5) b.to.hit = 1; balls.splice(i, 1); }
    }
  }

  // the evening waits for carol singers, and for a dance
  return { update, settle, leave, balls, doorOf, asleep, knock, sleighCall, slow: () => carol && W.hour() > 17 ? 0.035 : dancing && W.hour() > 17 ? 0.022 : 0 };
}
