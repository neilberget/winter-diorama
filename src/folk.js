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
import { pleasures, readTastes, inclination, favourite, example, experience, feintChance, landed } from './habits.js';
import { person, dog as dogSprite, cat as catSprite, NAMES, TRADES, treeLights, HH as HILL_H } from './sprites.js';
import { Snd } from './audio.js';
import { BEAT, skatingTune, friendTune } from './waltz.js';
import { decoration, overPath, readPattern, noticeBow, starGift } from './neighbours.js';
import { WORKS, SEATS, STALLS } from './works.js';
import { SHOPS } from './life.js';

const BASE = { z: 0, imgF: null, small: true, sh: true, box: null, born: -9 };
const PILE_MAX = 12;
export const FIRE_LOAD = 3;

export function makeFolk(W) {
  const rand = Math.random;
  const pick = a => a[Math.floor(rand() * a.length)];
  const dist = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 1.3);
  const balls = [];                                      // snowballs in the air
  const doorOf = c => ({ x: c.x + c.dx, y: c.y + 5 });
  let recent = new Map();                                // pairs who talked lately, so they do not stop every time they pass
  let dancing = false;                                   // somebody is in the hall, and the fiddle is going

  /* ---------- who lives where ---------- */
  // `me` is their entry in the cabin's list of who lives there, which is what is saved: [who, child, calling, turns taken,
  // the thing they are most remembered for, the latest thing worth a mention, tastes, snowball games, skating lesson, paper stars]
  function newPerson(c, me) {
    const [who, kid] = me;
    readTastes(me);
    readPattern(me);
    const v = { ...BASE, c, me, who, kid, trade: me[2] || null, name: NAMES[who % NAMES.length], ax: 8, ay: 15, x: c.x + c.dx, y: c.y + 1, dir: 1, hide: true, doing: '', carry: null, dt: 0,
      route: null, up: false, walked: 0, foot: 1, wait: 0, bubble: 0, stuck: 0, at: null, spot: 0, room: 0, roomT: 0, crumbs: [], gen: null, walking: false };
    pose(v, 'front', 2);
    v.gen = life(v);
    return v;
  }
  // One person in a new cabin; two once it is settled, often with a child; a family of four in a homestead. Some settled cabins have a dog.
  function settle(c) {
    const want = { new: [0], settled: hash2(c.seed, 19) < 0.65 ? [0, 0, 1] : [0, 0], homestead: [0, 0, 1, 1], lodge: hash2(c.seed, 19) < 0.65 ? [0, 0, 1] : [0, 0] }[c.form];
    c.folk = c.folk || [];
    const was = c.folk.length;
    while (c.folk.length < want.length) c.folk.push([W.nextPerson(), want[c.folk.length]]);
    c.vils = c.vils || [];
    while (c.vils.length < c.folk.length) c.vils.push(newPerson(c, c.folk[c.vils.length]));
    if (c.folk.length > was) W.movedIn(c, c.vils.slice(was), was ? c.vils[0] : null);      // (for the diary)
    const dog = c.form !== 'new' && (c.form === 'lodge' || c.luck < 0.55);
    if (dog && !c.dog) c.dog = { ...BASE, c, kind: Math.floor(hash2(c.seed, 33) * 4), x: c.x + c.dx + 12, y: c.y + 6, ax: 4, ay: 5, dir: 1, hide: true, idle: 0, img: dogSprite(0, 'sit', 1) };
    if (!dog && c.form !== 'new' && !c.cat) { c.cat = { ...BASE, c, kind: Math.floor(hash2(c.seed, 35) * 5), x: c.x + c.dx, y: c.y + 5, ax: 4, ay: 6, dir: 1, hide: true, state: 'in', t: 12, sat: 0, img: catSprite(0, 'sit', 1) }; }
    if (dog && !c.dog.told) { c.dog.told = true; W.later(() => W.moment('dog', c.x + c.dx + 12, c.y, 'A dog has moved in.')); }
  }
  function leave(c) {
    for (const v of c.vils || []) { v.gen.return(); W.friends.forget(v.who); W.wild.forget(v.who); }
  }
  // What somebody is remembered for, which is the line of history when you point at them. Two things are kept, each
  // with its day: the one of most note (`w` of 6 or more: the first to do a thing, a calling, the last stone of the
  // tower), and the latest of any note at all (they lit the lamps, they kept the store). Words are a past tense with
  // no subject: "lit the lamps".
  function did(v, what, w = 0) {
    if (!v || !v.me) return;
    const m = v.me, d = W.day();
    if (w >= 6 && (!m[4] || w >= m[4][2])) m[4] = [d, what, w]; else m[5] = [d, what];
    W.touched();
  }
  // "lit the lamps yesterday", "moved into the cottage on day 3": whichever of the two is newer while either is fresh
  // (two days), and otherwise the one of most note. With `fresh`, nothing at all once neither is.
  function past(v, fresh) {
    const m = v.me, d = W.day(), new2 = e => e && d - e[0] >= 0 && d - e[0] <= 2 ? e : null;
    const a = new2(m[4]), b = new2(m[5]), e = a && b ? (b[0] > a[0] ? b : a) : a || b || (fresh ? null : m[4] || m[5]);
    if (!e) return '';
    const n = d - e[0];
    return e[1] + (n === 0 ? ' today' : n === 1 ? ' yesterday' : n === 2 ? ' two days ago' : ' on day ' + (e[0] + 1));
  }

  // A first love takes two different days. Quiet changes of mind later on
  // come out in conversation without taking another line in the diary.
  function enjoyed(v, key, company, outcome) {
    const before = favourite(v);
    experience(v, key, W.day(), company, outcome);
    W.touched();
    if (before || favourite(v) !== key || v.me[6][key][1] !== 2) return;
    const elder = example(v, key), what = pleasures[key][0];
    if (elder) W.jot(7, v.name + ' has taken after ' + elder.name + '. Both love ' + what + '.');
    else W.jot(5, v.name + ' has taken a liking to ' + what + '.', 'favourite');
  }
  const togetherAt = (v, place) => W.people().some(o => o !== v && o.at === place && !o.walking && !o.hide);
  function meet(v, other, reward) {
    if (!other || v.c === other.c || v.c.dead || other.c.dead) return;
    const p = W.friends.meet(v.who, other.who, W.day(), reward);
    if (!p) return;
    W.touched();
    if (p.days >= 2) Snd.phrase(friendTune(W.world(), p.a, p.b));
    if (p.days === 2) {
      did(v, 'made friends with ' + other.name, 6);
      did(other, 'made friends with ' + v.name, 6);
      W.jot(6, v.name + ' and ' + other.name + ' have made friends.', 'friends');
    }
  }
  function friend(v) {
    const p = W.friends.closest(v.who, W.day());
    return p && W.people().find(o => o.who === (p.a === v.who ? p.b : p.a));
  }
  const atHome = o => o.hide && !o.guest && !o.asked && !asleep(o);

  /* ---------- pictures ---------- */
  function pose(v, name, f, sweep) {
    let carry = v.carry;
    if (!carry && !v.kid && v.walking && W.dark() > 0.3) carry = 'lantern';
    v.held = carry; v.sweep = sweep;
    v.pose = name; v.frame = f || 0;                     // (the 3D view turns walkers to face the way they go, as it sees them)
    if (v.ski && (name === 'side' || name === 'front' || name === 'back')) { name = 'ski' + name; carry = null; }
    v.img = person(v.who, v.kid, name, f || 0, v.dir, carry, v.trade);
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
        if (!v.route) return false;   // no room between the buildings to reach this spot
        const ox = v.x, oy = v.y;
        let left = W.pace(v.x, v.y) * (v.kid ? 1.12 : 1) * (v.carry === 'log' ? 0.85 : 1) * (v.haste || 1) * v.dt;
        while (left > 0 && v.route.length) {
          const [px, py] = v.route[0], d = Math.hypot(px - v.x, py - v.y);
          hx = hx * 0.8 + (px - v.x) * 0.2; hy = hy * 0.8 + (py - v.y) * 0.2;
          if (toward(v, px, py, left)) v.route.shift();
          left -= d;
        }
        if (v.ski) { W.tread(v, ox, oy, 0.99); W.skiTrack(v, ox, oy); } else W.tread(v, ox, oy);      // skis pack the snow, and leave their own marks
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
      while (sit > 0 || asleep(v) || v.asked?.waiting) {
        sit -= v.dt;
        if (v.asked && !v.asked.waiting && !asleep(v)) break;
        yield;
      }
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
    return h > (v.kid ? (W.earlyBed() ? 19.6 : 21) : 21.7) + o || h < (v.trade === 'baker' || (v.kid && W.earlyBed()) ? 5.4 : 6.1 + o);      // (a baker is up before anybody)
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
    const c = v.c, h = W.hour(), out = [];
    const add = (w, doing, run, hobby) => out.push([hobby ? w * inclination(v, hobby) : w, doing, run]);
    const day = h > 6.8 && h < 17.4, eve = h > 16.25 && h < 21.6;
    const near = (it, r) => dist(it, c) < (r || 260);
    const items = W.items();

    const gift = v.kid && h > 5 && h < 12 && items.find(i => i.type === 'gifts' && i.form === 'wrapped' && !i.by && near(i, 130));
    if (gift) { out.length = 0; add(1, 'opening presents', () => unwrap(v, gift)); return out; }
    if (W.aurora() > 0.6 && !asleep(v) && rand() < 0.6) { add(1, 'watching the sky', () => skywatch(v)); return out; }
    if (rite && !asleep(v)) { add(1, 'off to the midwinter tree', () => midwinter(v)); return out; }      // midwinter: everybody, and nothing else
    if (W.fireworks() && !asleep(v) && rand() < 0.85) { add(1, 'watching the fireworks', () => fireWatch(v)); return out; }
    const invitation = W.memory.pending().find(a => a.pal === v && !a.coming && a.arrival == null);
    if (invitation && W.storm() < .55) {
      add(1, 'off to see the paper stars', () => discover(v,invitation));
      return out;
    }
    const pal = friend(v);
    if (v.kid && v.me[9] && h > 11 && h < 19.7) {
      const present = starGift(W, v);
      if (present) add(24, 'taking paper stars to ' + present.pal.name, () => giveStars(v, present));
    }
    if (pal && h > 11 && h < 19.7 && atHome(pal) && near(pal.c)) {
      if (plans(v, pal)) add(32, 'putting up lights with ' + pal.name, () => dressTogether(v, pal));
      else if (W.friends.closest(v.who, W.day()).last < W.day()) add(7, 'calling on ' + pal.name, () => call(v, pal.c));
    }
    if (carol ? carol.join && carol.all.length < 7 && near(carol.lead, 300) : W.tonight() === 'carols' && !v.kid && h > 17.5 && h < 20 && W.cabins().length > 1 && W.people().filter(o => !o.hide || !asleep(o)).length > 2)
      add(carol ? 60 : 90, 'out carolling', () => carolling(v));
    const ride = W.sleigh().call();                      // the horse is standing, and there is a seat
    if (ride && v.rode !== ride.visit && near(ride.stop, 240) && W.sleigh().room(ride, v) >= 0) add(v.kid ? 60 : 30, 'off for a sleigh ride', () => sleighRide(v, ride));
    const bath = items.find(i => i.type === 'spring' && near(i, 300));
    if (bath && W.people().filter(o => o.at === bath).length < 4 && h > 9) add(W.snowing() > 0.6 || eve ? 5 : 2, 'off to the hot spring', () => bathe(v, bath), 'spring');

    const fire = items.filter(i => i.type === 'fire' && i.form === 'lit' && near(i, 320)).sort((a, b) => dist(a, c) - dist(b, c))[0];
    if (fire && eve && freeSpot(fire) >= 0) add(14, 'warming up by the fire', () => gather(v, fire), 'fire');

    // (a pond may be any size now: a puddle holds one skater and a mere a crowd, and the bigger it is the more it draws)
    for (const p of W.ponds()) if (near(p) || W.gapTo(p, c.x, c.y) < 200) {
      const on = W.people().filter(o => o !== v && o.at === p).length, room = Math.max(1, Math.min(9, Math.floor(p.ice.n / 130)));
      const job = W.candles.plan(v,p);
      if (job) {
        const invited = pal && p.candles?.some(l => l.who === pal.who);
        const weight = job === 'kindle' ? (p.candles[0].who === v.who ? 120 : 42) : invited ? 36 : 15;
        add(weight, job === 'pail' ? 'leaving a pail to freeze' : 'taking a light to the pond', () => lantern(v,p));
      }
      if (on < room && W.candles.active(p)) add(v.kid ? 16 : 9, 'skating by candlelight', () => skate(v,p), 'ice');
      if (p.form === 'fishing' && !v.kid) add(1.5, 'ice fishing', () => fish(v, p));
      if (day && on + 2 <= room && pupilFor(v, p)) add(v.kid ? 26 : 16, 'giving a skating lesson', () => teach(v, p), 'ice');
      if (h < 20.3 && on < room) add((on ? 1.2 : 3) * (eve ? 0.5 : 1) * Math.min(1, 0.4 + p.ice.n / 500), 'out skating', () => skate(v, p), 'ice');
    }
    for (const p of W.ponds()) if (p.form === 'hockey' && p.ice.span && (near(p) || W.gapTo(p, c.x, c.y) < 200) && h > 7.5 && h < 17.2) {
      const on = W.people().filter(o => o.at === p && o.doing === 'playing hockey').length;
      if (on < 4) add((v.kid ? 6 : 1.1) * (on ? 2 : 1), 'playing hockey', () => hockey(v, p), 'ice');
    }
    for (const o of W.trees()) if ((o.form === 'swing' || o.form === 'treehouse') && near(o) && h < 20) {
      if (!o.by) add(v.kid ? 5 : 1.2, 'on the swing', () => swingRide(v, o), 'swing');
      if (v.kid && o.form === 'treehouse' && !o.loft && day) add(6, 'up in the treehouse', () => loft(v, o));
    }
    const built = t => W.works().find(w => w.type === t && w.form === 'built' && near(w, 420));
    // the shops: bread first thing, once the baker is in (a child may be sent); the store some time in the day; and the smith for anyone with time to stand and watch
    const bakery = built('bakery'), store = built('store'), smithy = built('smithy'), inn = built('inn'), open = w => w && w.keeper && w.keeper.guest === w;
    if (open(bakery) && h > 6.4 && h < 11 && c.bread !== W.day()) add(v.kid ? 5 : 10, 'off to the bakery', () => errand(v, bakery, 'loaf'));
    if (open(store) && h > 9.4 && h < 16.7 && c.stores !== W.day()) add(v.kid ? 2 : 6, 'off to the store', () => errand(v, store, 'parcel'));
    if (open(smithy) && h > 8.8 && h < 16.5) add(v.kid ? 3 : 1, 'off to watch the smith', () => gawp(v, smithy));
    const sq = built('square');
    if (sq && W.market() && v.shopped !== W.day()) add(v.kid ? 5 : 11, 'off to the market', () => marketing(v, sq));
    const hill = items.filter(i => i.type === 'hill' && near(i, 280)).sort((a, b) => dist(a, c) - dist(b, c))[0];
    if (hill && h > 7.5 && h < (hill.form === 'lit' ? 19.6 : 17.4) && W.people().filter(o => o.at === hill).length < 5) add(v.kid ? 8 : 0.8, 'off to the hill', () => sledding(v, hill), 'hill');
    const table = (h > 7.3 && h < 11 || h > 13 && h < 15.6) && items.filter(i => i.type === 'feeder' && i.form !== 'capped' && !i.by && (i.fedAt !== feedTime() || i.yours) && near(i, 190)).sort((a, b) => dist(a, c) - dist(b, c))[0];
    if (table) add(v.kid ? 5 : 7, 'off to fill the bird table', () => fillTable(v, table), 'birds');
    const well = items.filter(i => i.type === 'well' && near(i, 250)).sort((a, b) => dist(a, c) - dist(b, c))[0];
    const skis = Math.floor(hash2(c.seed, 23) * 4) === 0;      // the house with a pair leaning by the door (see `kit` in src/cabins.js)
    const hall = built('hall');
    if (hall && danceNight() && h > 17.9 && h < 20.2) add(v.kid ? 30 : 50, 'off to the dance', () => dance(v, hall));
    const barn = built('barn'), pals = barn && h > 8.6 && h < 16 ? W.stockOut(barn) : [];
    if (pals.length) { const a = pick(pals); add(v.kid ? 4 : 0.9, 'saying hello to the ' + (a.kind === 'hen' ? 'hens' : a.kind), () => pet(v, a)); }

    // midwinter is coming: once the tree is up, anyone passing hangs something on it (and on the day, everyone means to)
    const M = W.mid();
    if (M.tree && M.tree.form === 'stood' && !M.tree.by && M.to <= 1 && day && near(M.tree, 420)) add((v.kid ? 8 : 12) * (M.to < 1 ? 3 : 1), 'dressing the midwinter tree', () => dressYule(v, M.tree));

    if (v.kid) {
      if (h < 19) add(1.4, 'making a snow angel', () => angel(v), 'angel');
      if (day && W.count('snowman') < 9 && items.filter(i => i.type === 'snowman' && near(i, 110)).length < 3) add(4, 'building a snowman', () => buildSnowman(v));
      // other children first: they will throw back. Failing that, any grown-up who happens to be passing.
      const out2 = W.people().filter(o => o !== v && !o.hide && dist(o, v) < (o.kid ? 200 : 110));
      const ready = out2.filter(o => o.kid && !o.foe && !o.at && !o.prop && o.game);
      const pal = ready.find(o => o.who === v.me[7]?.[2]) || (ready.length && pick(ready)), mark = out2.find(o => !o.kid && o.walking);
      if (h > 6.8 && h < 18.5 && pal) add(9, 'in a snowball fight', () => fight(v, pal), 'snow');
      else if (h > 6.8 && h < 18 && mark) add(2.5, 'up to no good', () => snowballs(v, mark));
      add(3, 'out playing', () => play(v));
      if (day) {
        const mine = items.find(i => i.type === 'fort' && near(i, 130)), pals = W.people().filter(o => o.kid && dist(o.c, c) < 220).length;
        if (pals > 1 && (mine ? mine.uses < 8 && mine.form !== 'ruin' && !mine.by : W.count('fort') < 2)) add(mine ? 5 : 2.5, 'building a snow fort', () => buildFort(v, mine));
      }
      const grown = c.toys && c.toys.sled && h > 7.5 && h < 18.5 && c.vils.find(o => !o.kid && o.hide && !o.guest && !o.asked && !asleep(o));
      if (grown) add(8, 'off for a sled ride', () => sledRide(v, grown));
      if (well && well.form === 'wishing' && day) add(2.5, 'making a wish', () => wish(v, well));
      if (skis && h > 9 && h < 15 && W.snowing() < 0.7) add(2.5, 'out skiing', () => ski(v));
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
      const t = strung < 3 && W.trees().filter(o => o.type === 'pine' && o.form === 'grown' && !o.bare && !o.by && near(o, 88)).sort((a, b) => dist(a, c) - dist(b, c))[0];
      if (t) add(strung ? 3 : 9, 'hanging lights on a pine', () => hangLights(v, t));
    }
    // the village's own work: carry on with what is going up, or pace out the next thing; and the sauna, once there is one
    const sites = W.works().filter(w => w.form !== 'built' && near(w, 420)), site = sites[sites.length > 1 && rand() < 0.5 ? 1 : 0];
    if (site && day && h < 16.6 && supply(v, site)) add(12, WORDS[site.type][0], () => build(v, site));
    if (sites.length < 2 && day && h < 16) { const kind = nextWork(); if (kind) add(site ? 3 : 6, 'pacing out a plot', () => stakeOut(v, kind)); }
    const sauna = built('sauna');
    if (sauna && h > 13.5 && h < 21 && W.people().filter(o => o.guest === sauna).length < 3) add(eve ? 6 : 2.5, 'off to the sauna', () => steamBath(v, sauna));
    if (barn && !barn.by && !barn.hay && barn.fedAt !== feedTime() && ((h > 7.9 && h < 10.8) || (h > 13.4 && h < 15.5)) && W.stockCount(barn)) add(18, 'off to feed the animals', () => feed(v, barn));
    // the notice board: put one up, once there are neighbours to read it; pin up what the village is short of; stop to read it
    const board = items.find(i => i.type === 'board');
    if (!board && !boarder && !v.kid && day && W.cabins().length > 1 && !(nowhere.board > W.clock())) add(10, 'putting up a notice board', () => putUpBoard(v));
    if (board && day && !board.by && W.notice() && near(board, 420)) add(16, 'pinning up a notice', () => pinUp(v, board));
    if (board && board.uses && day && near(board, 300)) add(1.2, 'reading the notices', () => visit(v, board, 8, 1));
    // two days before midwinter somebody goes for a tree; two days after, somebody takes it down
    if (!M.tree && M.to >= 0 && M.to <= 2 && !yuler && day && h < 16.4 && W.cabins().length > 1 && !(nowhere.yule > W.clock())) add(40, 'going for the midwinter tree', () => fetchYule(v));
    if (M.tree && M.down && !M.tree.by && day) add(14, 'taking down the midwinter tree', () => takeDown(v, M.tree));
    const stump = day && items.find(i => i.type === 'pine' && i.form === 'stump' && i.age > 45 && near(i) && !i.by);
    if (stump) add(2.5, 'planting a seedling', () => replant(v, stump));

    if (h > 7 && h < 20 && W.settling() < 0.02 && !c.digger) {
      const deep = W.drifts(c);
      if (deep.length > 5) add(Math.min(40, 6 + deep.length * 0.8), 'digging out the path', () => clearPath(v));
    }
    const mate = h > 8 && h < 20.5 && c.vils.find(o => o !== v && !o.kid && o.hide && !o.guest && !o.asked && !asleep(o));
    if (mate) add(eve ? 3 : 1.6, 'out for a walk together', () => together(v, mate), 'stroll');
    // street lamps are the lamplighter's until well after dark; then anyone who sees one out will see to it
    const dark = W.lanterns().find(l => l.out && near(l, 300) && !l.by && (l.form !== 'post' || h > 18 || h < 6));
    if (dark && W.dark() > 0.4) add(14, 'relighting a lantern', () => relight(v, dark));
    // (once somebody is the lamplighter the round is theirs, and anybody else's only if they are late for it)
    if (h > 16.1 && h < 20.5 && !lighter && (v.trade === 'lamplighter' || h > 17.4 || !holder('lamplighter')) && W.lanterns().some(l => l.form === 'post' && (l.out || l.yours) && !l.by && near(l, 420))) add(v.trade === 'lamplighter' ? 200 : 45 * taken(v, 'lamps'), 'lighting the lamps', () => lampRound(v));
    if (well && !well.by && c.drew !== drawTime() && h > 6.9 && h < 17.3) add(h < 10.5 || h > 14.5 ? 10 : 3, 'off to the well', () => fetchWater(v, well));
    if (inn && h > 17.2 && h < 20.6 && W.people().filter(o => o.guest === inn).length < 7) add(danceNight() ? 3 : open(inn) ? 10 : 4, 'off to the inn', () => tavern(v, inn));
    if (h > 8.5 && h < 15.5 && W.snowing() < 0.7) add(skis ? 4 : 0.8, 'out skiing', () => ski(v));
    // somebody has to open up: whoever is free takes a turn behind the counter (or at the anvil)
    // (and whoever has made a shop their own opens it, early; then anyone else does only if they have not turned up)
    for (const w of [bakery, smithy, store, inn]) if (w && !w.keeper && W.storm() < 0.5) {
      const [from, till] = HOURS[w.type], mine = v.trade === TRADE[w.type], theirs = !mine && holder(TRADE[w.type]);
      if (h > from + (mine ? -0.5 : theirs ? 1.2 : 0) && h < till - 0.6) add(mine ? 90 : theirs ? 4 : 22 * taken(v, w.type), KEEPING[w.type][0], () => tend(v, w));
    }
    // lights that went up today: of an evening somebody goes to stand under them, and says who it must have been
    const news = !teller && h > 16.6 && h < 20.6 && W.news();
    if (news && near(news, 420)) add(26, 'off to look at the new lights', () => tellLights(v));
    if (sq && h > 9 && h < 20.8 && W.snowing() < 0.5 && seatAt(sq) >= 0) add(eve ? 4 : 2, 'off to sit in the square', () => sitOut(v, sq));

    if (h > 20.6) { add(1, 'out for some air', () => stroll(v), 'stroll'); return out; }
    for (const s of W.snowmen()) if (near(s)) add(1, 'admiring a snowman', () => visit(v, s, 8, s.form === 'dapper' || s.form === 'family' ? 3 : 2));
    for (const l of W.lanterns()) if (near(l)) add(0.7, 'seeing to a lantern', () => visit(v, l, 5, 2));
    for (const o of W.cabins()) if (o !== c && near(o)) {
      const visiting = pal && pal.c === o && atHome(pal);
      add(visiting ? 3 : 1.2, visiting ? 'calling on ' + pal.name : 'calling on a neighbour', () => call(v, o));
    }
    add(1.5, 'out for a stroll', () => stroll(v), 'stroll');
    return out;
  }

  /* ---------- jobs ---------- */
  function* stroll(v) {
    const d = doorOf(v.c), a = 0.2 + rand() * 2.7, r = 26 + rand() * 60;
    if (yield* walk(v, W.fitX(d.x + Math.cos(a) * r), W.fitY(d.y + 4 + Math.sin(a) * r * 0.6))) {
      yield* rest(v, 3 + rand() * 4);
      enjoyed(v, 'stroll', false, W.storm() > .25 ? -.6 : 0);
      W.earn(1, v.x, v.y - 12);
    }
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
    const pal = friend(v), host = pal && pal.c === o && atHome(pal) ? pal : o.vils.find(atHome);
    if (host) meet(v, host, .85);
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
      W.moment('timber', tree.x, tree.y - 20, 'Timber.', v);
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
      W.moment('plant', stump.x, stump.y - 12, 'Someone has planted a seedling where they cut a tree.', v);
      W.earn(3, v.x, v.y - 12);
    } finally { stump.by = null; }
  }

  /* the village's own work: a bell tower, a hall, a sauna, a barn. One at a time, a load at a time, and anyone near may help */
  const PLOT = { belfry: 'a bell tower', hall: 'a village hall', sauna: 'a sauna', barn: 'a barn', square: 'the square', bakery: 'a bakery', smithy: 'a smithy', store: 'a store', inn: 'an inn' };      // (as the diary has it)
  const WORDS = { belfry: ['fetching stone for the tower', 'laying stone'], hall: ['fetching timber for the hall', 'raising the hall'], sauna: ['fetching logs for the sauna', 'building the sauna'], barn: ['fetching timber for the barn', 'raising the barn'],
    bakery: ['fetching timber for the bakery', 'building the bakery'], smithy: ['fetching stone for the smithy', 'building the forge'], store: ['fetching timber for the store', 'building the store'], inn: ['fetching timber for the inn', 'raising the inn'], square: ['fetching cobbles for the square', 'laying cobbles in the square'] };
  // What to build next, if anything: one thing for every three households, and whichever there is most call for.
  // Boulders make a tower, a wood makes a hall, water makes a sauna, and homesteads (families, with mouths to feed)
  // make a barn; the world's own number settles a close call (TIE: what it is mixed with for each, which for the
  // first three is the length of the name, as it always was, so that no world changes its mind).
  const TIE = { belfry: 6, hall: 4, sauna: 5, barn: 9 };
  // What there was nowhere to put, and when to look again: so that a hall with no room does not keep the village from
  // getting on with its tower, or a shop.
  const nowhere = {};
  function nextWork() {
    const items = W.items(), have = W.works();
    // Two things may be going up at once: one for the street (a shop, or the square) and one of the rest.
    const homes = W.cabins().length, shops = have.filter(w => SHOPS.includes(w.type)), rest = have.filter(w => !SHOPS.includes(w.type) && w.type !== 'square');
    const street = have.some(w => w.form !== 'built' && !rest.includes(w)), other = rest.some(w => w.form !== 'built');
    if (street && other) return null;
    const rocks = items.filter(i => i.type === 'rock').length, trees = W.trees().length, water = W.ponds().length + 2 * items.filter(i => i.type === 'spring').length;
    // a square comes of having shops, and is over and above the rest: two of them, and stone to pave it with
    if (!street && !have.some(w => w.type === 'square') && shops.filter(w => w.form === 'built').length >= 2 && rocks && !(nowhere.square > W.clock())) return 'square';
    const most = (can, want, tie) => {
      let best = null, bs = -1;
      for (const k in can) {
        if (!can[k] || have.some(w => w.type === k) || nowhere[k] > W.clock()) continue;
        const s = want[k] + hash2(W.world(), tie[k]) * 0.4;
        if (s > bs) { bs = s; best = k; }
      }
      return best;
    };
    const farms = W.cabins().filter(c => c.form === 'homestead').length;
    const work = !other && rest.length < Math.floor(homes / 3) && most({ belfry: rocks >= 3, hall: trees >= 12, sauna: water >= 1, barn: farms >= 1 && trees >= 6 }, { belfry: rocks / 4, hall: trees / 25, sauna: water / 1.2, barn: farms / 1.5 }, TIE);
    // A shop for every three households as well, once there is a street for one to stand on (a path with a lamp on it).
    // A well makes a bakery, boulders a smithy, four households an inn, and a store goes up beside whichever came first.
    const wells = items.filter(i => i.type === 'well').length;
    const shop = !street && shops.length < Math.floor(homes / 3) && W.street() && most({ bakery: wells >= 1 && trees >= 5, smithy: rocks >= 2, inn: homes >= 4 && trees >= 5, store: shops.length >= 1 && trees >= 5 }, { bakery: 1.1, smithy: rocks / 4, inn: homes / 5, store: 0.9 }, { bakery: 8, smithy: 7, inn: 3, store: 2 });
    return work && shop ? (shops.length < rest.length ? shop : work) : work || shop || null;      // turn and turn about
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
    const shops = W.works().filter(w => SHOPS.includes(w.type));
    if (kind === 'square') return W.siteSpot(kind, shops.reduce((s, w) => s + w.x, 0) / shops.length, shops.reduce((s, w) => s + w.y, 0) / shops.length + 44);      // out in front of the shops, between them
    if (SHOPS.includes(kind)) {
      // On the street: beside a laid path, near a lamp, and a door or two along from the last shop, which is what makes
      // a row of them. It stands on the far side of the path for choice, so that its door faces it.
      // The best stretch of path may have no room beside it (a tree, a house too close): then the next best, and so on.
      // Only when there is no room facing a path anywhere does it settle for the nearest gap to the best of them.
      const lamps = W.lanterns(), nearest = (list, p) => list.reduce((d, o) => Math.min(d, dist(o, p)), 1e9), tries = [];
      for (let k = 0; k < 60; k++) {
        const p = W.pathSpot();
        if (!p) return null;
        tries.push({ p, s: -Math.min(nearest(lamps, p), 140) / 35 - (shops.length ? Math.abs(nearest(shops, p) - 62) / 26 : dist(mid, p) / 70) - (nearest(cs, p) < 46 ? 2.5 : 0) + rand() * 0.3 });
      }
      tries.sort((a, b) => b.s - a.s);
      for (const { p } of tries) for (const [dx, dy] of [[0, -16], [-12, -16], [12, -16], [-24, -17], [24, -17], [0, -22], [-36, -18], [36, -18]]) { const at = W.siteSpot(kind, p.x + dx, p.y + dy, 0); if (at) return at; }
      return W.siteSpot(kind, tries[0].p.x, tries[0].p.y - 18, 70);
    }
    if (kind !== 'sauna') return W.siteSpot(kind, mid.x, mid.y) || W.siteSpot(kind, mid.x, mid.y, 320);      // out at the edge of the village, if the middle is full
    const p = W.ponds().concat(W.items().filter(i => i.type === 'spring')).sort((a, b) => dist(a, mid) - dist(b, mid))[0];
    if (!p) return null;
    const side = mid.x < p.x ? -1 : 1;
    return W.siteSpot(kind, p.type === 'spring' ? p.x + side * 52 : side < 0 ? p.ice.x0 - 32 : p.ice.x1 + 32, p.y + 4);
  }
  function* stakeOut(v, kind) {
    const mine = nextWork() === kind, s = mine && whereFor(kind);
    if (!s) { if (mine) nowhere[kind] = W.clock() + 120; return; }
    for (const dx of [-9, 9]) {                           // a stake at this end, a stake at that
      if (!(yield* walk(v, s.x + dx, s.y + 3))) return;
      yield* bend(v, 1.6);
      Snd.tap(W.pan(v.x));
    }
    if (nextWork() !== kind) return;                      // somebody else got there first
    const site = W.make(kind, s.x, s.y);
    if (!site) return;
    W.say({ belfry: v.name + ' is pacing out a plot. The village means to build a tower.', hall: v.name + ' is pacing out a plot. The village means to build a hall.', sauna: v.name + ' is pacing out a plot by the water.', barn: v.name + ' is pacing out a plot. The village means to build a barn.', square: v.name + ' is pacing out a plot. The village means to have a square.',
      bakery: v.name + ' is pacing out a plot on the street. The village means to have a bakery.', smithy: v.name + ' is pacing out a plot on the street, for a smithy.', store: v.name + ' is pacing out a plot beside the shop, for a store.', inn: v.name + ' is pacing out a plot on the street. The village means to have an inn.' }[kind], 7000);
    W.earn(5, site.x, site.y - 12);
    W.tell(5, '% paced out a plot for ' + PLOT[kind] + '.', v);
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
      W.addLoad(site, v);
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
    try { for (let t = 0; !w.dead && w.form === 'built' && stay(t) && !summoned(v); t += v.dt) yield; } finally { v.guest = null; v.hide = false; }
    v.x = d.x; v.y = w.y - 1;
    if (w.dead) return false;
    w.door = 1; Snd.door(W.pan(w.x));
    while (!toward(v, d.x, d.y, 8 * v.dt)) { pose(v, 'front', Math.floor(W.clock() * 5) % 2); w.door = 1; yield; }
    return true;
  }
  // Every third evening there is a dance at the hall. The clock dawdles while it lasts (see slow()).
  // (or whenever a fiddler has been sent for, at the notice board)
  const danceNight = () => (W.day() % 3 === 1 || W.sent('dance')) && W.storm() < 0.5;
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
      W.moment('plunge', v.x, v.y - 10, v.name + ' is out of the sauna and into the snow.', v);
      yield* sweepSnow(v,2.6,true);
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
      W.moment('feed', s.x, s.y - 12, 'Hay in the yard, and they all know it.', v); did(v, 'fed the animals');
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
    return SPOTS.findIndex((s, k) => k !== f.walkSeat && !taken.has(k));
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
      let settled = false;
      for (let t = 0, c = 3 + rand() * 6; t < stay && !f.dead && f.form === 'lit' && !asleep(v) && !summoned(v); t += v.dt) {
        pose(v, s[2], 2); if (s[2] === 'sit') v.z = 1;
        if (!settled && t > 8) {
          settled = true; enjoyed(v, 'fire', togetherAt(v, f));
          meet(v, W.people().find(o => o.c !== v.c && o.at === f && o.by && dist(v, o) < 22), .75);
        }
        if ((c -= v.dt) < 0) { c = 6 + rand() * 9; v.bubble = 2; Snd.murmur(W.pan(v.x), v.who); }
        if (W.people().filter(o => o.at === f && o.by).length >= 3) W.moment('bonfire', f.x, f.y - 18, 'Everyone is round the fire.');
        yield;
      }
    } finally { v.by = false; v.at = null; v.z = 0; v.carry = null; }
    W.earn(4, v.x, v.y - 12);
  }

  /* Two neighbours bring out a box of lights. One holds the far end. */
  function plans(v, o) {
    const p = W.friends.closest(v.who, W.day());
    if (!p || !atHome(o) || W.storm() > .5 || ![p.a,p.b].includes(o.who)) return;
    const project = W.friends.project(p, v.c, o.c);
    const plan = decoration(W, project, v.c, o.c);
    if (plan) return { ...plan, project };
  }
  function* dressTogether(v, o) {
    const plan = plans(v, o);
    if (!plan) return;
    const { project: p, ends, kind, set } = plan, [a,b] = ends;
    const start = W.clock(), homes = [v.c, o.c], fixed = [...new Set([...homes, ...ends])].map(it => [it, it.x, it.y]);
    const task = {
      ready: 0, doing: 'putting up lights with ' + v.name, run: () => holdEnd(o, v, true),
      get dead() { return this.off || W.clock() - start > 55 || summoned(v) || summoned(o) ||
        fixed.some(([it,x,y]) => it.dead || it.fall || it.x !== x || it.y !== y) || ends.some(it => it.bare); }
    };
    function* holdEnd(who, mate, helper) {
      const end = helper && b ? b : a, side = b ? (helper ? -1 : 1) : (helper ? 1 : -1);
      const x = end.x + side * (end.type === 'cabin' ? 14 : 6), y = end.y + (end.type === 'cabin' ? 5 : 2);
      who.at = end; who.carry = helper ? null : 'box';
      try {
        if (!(yield* walk(who, x, y, task))) return;
        task.ready++;
        while (task.ready < 2 && !task.dead) { lookAt(who, mate); pose(who, 'side', 2); yield; }
        if (task.dead) return;
        who.carry = null;
        lookAt(who, end);
        if (helper) {
          while (!task.dead) { pose(who, 'upback', 0); yield; }
        } else {
          W.cue((a.x + (b || a).x) / 2, (a.y + (b || a).y) / 2 - 12, 6);
          W.speak(v, b ? 'Hold that end!' : 'A little higher?', 1.8);
          for (let t = 0; t < 4; t += v.dt) {
            if (task.dead) return;
            pose(v, t % 1.3 < .4 ? 'bend' : 'upback', 0); yield;
          }
          if (task.dead || !W.friends.keep().includes(p) || ends.some(it => it.form === 'nest' || it.form === 'owl')) return;
          if ((b && !overPath(W, ends)) || !W.decorate(plan, v, o)) return;
          p.set = set; p.lit = W.day();
          if (kind !== 'home') p[kind] = true;
          meet(v, o, 1);
          const what = b ? 'tied a red bow over the path' : kind === 'tree' ? (a.type === 'oak' ? 'trimmed an oak' : 'trimmed a pine') : 'put lights on the eaves';
          did(v, what + ' with ' + o.name);
          did(o, what + ' with ' + v.name);
          const match = kind === 'home' && homes.every(h => h.lights === set);
          W.jot(b ? 8 : 6, v.name + ' and ' + o.name + (match ? ' now have matching lights on their eaves.' : ' ' + what + '.'));
          W.speak(o, 'There!', 2);
          for (let t = 0; t < 3 && !task.dead; t += v.dt) { pose(v, 'back', 2); yield; }
        }
      } finally { task.off = true; who.carry = null; who.at = null; }
    }
    for (const h of homes) h.decorating = task;
    for (const it of ends) it.by = v;
    o.asked = task;
    try { yield* holdEnd(v, o, false); }
    finally {
      task.off = true;
      if (o.asked === task) o.asked = null;
      for (const h of homes) h.decorating = null;
      for (const it of ends) if (it.by === v) it.by = null;
    }
  }

  /* Paper stars. See a colour on one walk and take it on another. */
  function notice(v, s) {
    const pattern = noticeBow(v, s, W.day());
    if (!pattern) return;
    did(v, 'stopped under ' + NAMES[pattern.from % NAMES.length] + '’s ' + (s.paper ? 'stars' : 'bow'));
    W.speak(v, s.paper ? 'I could fold those!' : 'I know what to make!', 2.3);
    return true;
  }
  function* discover(pal, a) {
    const { place, v } = a;
    if (a.arrival != null || place.dead || a.day !== W.day()) { a.coming = false; return; }
    a.coming = true;
    pal.at = place;
    try {
      if (!(yield* walk(pal,place.x+6,place.y+6,place)) || place.dead || summoned(pal)) return;
      a.arrival = W.clock();
      did(pal, 'found the paper stars ' + v.name + ' made', 5);
      W.speak(pal, 'Those are for me?', 2.5);
      W.heart(place.x,place.y-12);
      if (!v.hide && dist(v,pal)<24) meet(pal,v,1);
      yield* rest(pal, 4, 'upback', 0);
    } finally { a.coming = false; pal.at = null; }
  }

  function* giveStars(v, { s, pal }) {
    const pattern = v.me[9], x = s.mx, y = s.my, wire = s.key;
    if (s.by || !pattern || pattern.to != null) return;
    let hung = false;
    const place = { x, y, get dead() {
      return !s.makers || s.a.bare || s.b.bare || pal.c.dead || !W.strings().includes(s) ||
        (hung ? s.paper?.by !== v.who : s.key !== wire || summoned(v));
    }};
    if (place.dead) return;
    s.by = v; v.at = s; v.carry = 'box';
    const outing = W.memory.begin('stars', v, place, x, y + 5);
    outing.pal = pal;
    // If home, wait for the call. Give up the wait if the child is delayed.
    // Someone already out can come when their errand is finished.
    const invitation = {
      doing: 'off to see the paper stars', run: () => discover(pal,outing),
      get waiting() { return !hung && !this.off; },
      get off() { return place.dead || (!hung && W.clock()-outing.start>25) || (hung && outing.day!==W.day()); }
    };
    if (atHome(pal)) pal.asked = invitation;
    try {
      if (!(yield* walk(v, x, y + 5, place))) return;
      v.carry = null;
      for (let t = 0; t < 3; t += v.dt) {
        if (place.dead) return;
        pose(v, t < 1.3 ? 'bend' : 'upback', 0); yield;
      }
      if (place.dead) return;
      pattern.to = pal.who;
      s.paper = { by: v.who, from: pattern.from, to: pal.who, set: pattern.set, song: pattern.song };
      if (pattern.song) Snd.phrase(friendTune(W.world(), ...pattern.song), true);
      W.memory.finish(v);
      hung = true;
      W.trim(s);
      W.memory.gift(outing, W.hour());
      if (!pal.asked && !asleep(pal) && !pal.rite) pal.asked = invitation;
      const source = NAMES[pattern.from % NAMES.length];
      did(v, 'folded paper stars for ' + pal.name, 7);
      W.jot(8, v.name + ' remembered ' + source + '’s colours from day ' + (pattern.day + 1) + ' and folded two stars for ' + pal.name + '.');
      W.speak(v, 'For ' + pal.name + '!', 2.5);
      W.heart(x, y - 12);
      yield* rest(v, 3, 'back', 2);
    } finally {
      if (!hung && pal.asked === invitation) pal.asked = null;
      W.memory.cancel(v);
      s.by = null; v.at = null; v.carry = null;
    }
  }

  /* lights on a pine: round the tree a turn at a time, from the ground up */
  function* hangLights(v, tree) {
    if (tree.by || tree.bare || tree.dead || tree.form !== 'grown') return;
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
          if (tree.dead || tree.bare || tree.form !== 'grown') return;
          tree.deco = Math.max(tree.deco || 0, (k + t / 1.6) / 5);
          pose(v, k < 2 ? 'side' : 'upback', k < 2 ? 2 : 0); yield;
        }
        Snd.bead(W.pan(tree.x), k);
        v.carry = 'box';
      }
      v.carry = null;
      tree.deco = 0; tree.lightsAll = null;
      if (tree.dead || tree.bare || tree.form !== 'grown') return;
      W.setForm(tree, 'festive');
      W.earn(4, tree.x, tree.y - tree.h - 4);
      if (!(yield* walk(v, tree.x - r - 6, tree.y + 8, tree))) return;      // step back and look at it
      pose(v, 'upback', 0);
      yield* rest(v, 2.5, 'back', 2);
    } finally { tree.by = null; if (tree.form !== 'festive') { tree.deco = 0; tree.lightsAll = null; } }
  }

  /* on the ice */
  // A pond is whatever shape it was painted (src/ice.js), so nobody skates a set figure: a skater steers. They go round
  // with the bank, the distance out from it that suits the pond (`ring`: a wide loop on a mere, a tight turn on a
  // puddle), which takes them into every bay and round every point; they give each other room; and they wander a
  // little either side of the line. `sk` is their heading, on the ground, and which way round they go.
  const turnTo = (a, to, most) => { let d = (to - a) % 6.2832; if (d > 3.1416) d -= 6.2832; else if (d < -3.1416) d += 6.2832; return a + Math.max(-most, Math.min(most, d)); };
  function steer(v, p, sk, to) {
    const I = p.ice, sp = (v.kid ? 15 : 13) * Math.min(1, 0.5 + I.deep / 26);
    let dx, dy;
    if (to) { dx = to.x - v.x; dy = (to.y - v.y) * 2; }
    else {
      // The higher the note, the further in from the edge. Let steering round
      // the corners so the same little weave fits a pond of any shape.
      let ring = I.ring;
      if (sk.notes) {
        const pitch = sk.notes[Math.floor(sk.time / (3 * BEAT)) % 3];
        ring *= 1 + Math.max(-.34, Math.min(.34, (pitch - 75) * .085));
        sk.time += v.dt;
      }
      const [gx, gy] = W.lean(v.x, v.y), k = Math.max(-1, Math.min(1, (ring - W.deep(v.x, v.y)) / 5)) * 1.1;
      if (gx || gy) { dx = -gy * sk.way + gx * k; dy = gx * sk.way + gy * k; } else { dx = Math.cos(sk.a); dy = Math.sin(sk.a); }
      for (const o of W.people()) if (o !== v && o.ice && o.at === p) {
        const ex = v.x - o.x, ey = (v.y - o.y) * 2, l = Math.hypot(ex, ey);
        if (l < 9 && l > 0.01) { dx += ex / l * (9 - l) / 4; dy += ey / l * (9 - l) / 4; }
      }
    }
    sk.a = turnTo(sk.a, Math.atan2(dy, dx) + (to ? 0 : Math.sin(W.clock() * 0.7 + sk.ph) * 0.35), (to ? 5 : 2.4) * v.dt);
    const nx = v.x + Math.cos(sk.a) * sp * v.dt, ny = v.y + Math.sin(sk.a) * sp * v.dt / 2;
    if (to || W.deep(nx, ny) > 1.6) { v.x = nx; v.y = ny; } else sk.a += 3.2 * v.dt * sk.way;      // the bank: turn along it
    if (Math.abs(Math.cos(sk.a)) > 0.3) v.dir = Math.cos(sk.a) < 0 ? -1 : 1;
    glide(v);
  }
  // A grown-up who has enjoyed the ice can bring the first child in the
  // household. Leave the next lesson for that child, on a later day.
  function pupilFor(v, p) {
    const l = v.me[8], ice = v.me[6]?.ice;
    if (p.dead || p.lesson || p.ice.deep < 8 || W.storm() > .5 || asleep(v)) return;
    if (v.kid) {
      if (!l || l.day >= W.day() || l.pond !== p.seed) return;
    } else if (!ice || ice[0] <= 0 || (ice[1] === 1 && ice[2] >= W.day())) return;
    if (W.people().some(o => o.me[8]?.pond === p.seed && o.me[8].day === W.day())) return;
    const free = o => o.kid && !o.me[8] && o.hide && !o.asked && !o.guest && !asleep(o);
    const family = v.c.vils.filter(o => o.kid);
    if (!v.kid) return family.length && free(family[0]) ? family[0] : null;
    return family.find(o => o.who > v.who && free(o)) ||
      W.people().find(o => o.who > v.who && free(o) && dist(o.c, p) < 180);
  }
  function* teach(v, p) {
    const pupil = pupilFor(v, p);
    if (!pupil || W.people().filter(o => o.at === p).length + 2 > Math.min(9, Math.floor(p.ice.n / 130))) return;
    const b = W.bank(p, v.x, v.y), l = v.me[8];
    const pair = p.lesson = {
      lead: v, pupil, b, back: W.bank(p, v.x, v.y, 9), ready: 0, trail: [], length: 0, way: l?.way ?? (v.who % 2 ? 1 : -1),
      notes: l?.notes ?? skatingTune(W.world(), v.who, W.memory.score?.pine),
      sig: p.ice.sig, until: W.clock() + 55, doing: 'learning a turn from ' + v.name,
      get dead() { return this.off || p.dead || p.ice.sig !== this.sig || W.clock() > this.until ||
        v.c.dead || pupil.c.dead || summoned(v) || summoned(pupil); },
      run: () => skate(pupil, p, pair)
    };
    pupil.asked = pair;
    W.memory.begin('lesson', v, p, b.x, b.y, pupil);
    try { yield* skate(v, p, pair); }
    finally {
      pair.off = true;
      if (p.lesson === pair) p.lesson = null;
      if (pupil.asked === pair) pupil.asked = null;
      W.memory.cancel(v);
    }
  }
  function learntTurn(pair, p) {
    const { lead, pupil, way, notes } = pair, l = lead.me[8];
    pair.done = true;
    pupil.me[8] = { day: W.day(), teacher: lead.who, pond: p.seed, way, notes };
    W.memory.finish(lead);
    meet(lead, pupil, 1);
    did(pupil, 'learnt a turn on the ice from ' + lead.name, 7);
    did(lead, 'showed ' + pupil.name + ' a turn on the ice', 7);
    W.jot(l ? 9 : 7, l ? NAMES[l.teacher % NAMES.length] + ' taught ' + lead.name + ' a skating turn on day ' + (l.day + 1) + '. Today ' + lead.name + ' taught it to ' + pupil.name + '.'
      : lead.name + ' showed ' + pupil.name + ' a turn on the ice.');
    W.speak(pupil, 'Look! I can do it!', 2.5);
    W.heart(pupil.x, pupil.y - 14);
  }
  // Leave a short trail on the actual contour of the ice. Follow by distance,
  // so a slow turn at a narrow point doesn't bring the two on top of one another.
  function* lesson(v, p, sk, pair) {
    const { lead, pupil, b, trail } = pair, first = v === lead;
    pair.ready++;
    while (pair.ready < 2) {
      if (pair.dead) return false;
      lookAt(v, first ? pupil : lead); pose(v, 'side', 2); yield;
    }
    if (first) W.speak(v, lead.me[8] ? NAMES[lead.me[8].teacher % NAMES.length] + ' showed me this!' : 'Follow my tracks!', 2);
    let out = false, beat, sung = -1;
    while (!pair.done) {
      if (pair.dead) return false;
      if (first) {
        const x = v.x, y = v.y;
        if (!out && W.deep(x, y) >= 2.2) out = true;
        if ((out && W.deep(x, y) <= 0) || (!out && pair.length > 20)) return false;
        steer(v, p, sk, out ? null : { x: b.ix, y: b.iy });
        const step = Math.hypot(v.x - x, (v.y - y) * 2);
        if (step > 0) {
          pair.length += step;
          trail.push({ x: v.x, y: v.y, a: sk.a, dir: v.dir, s: pair.length, time: sk.time });
        }
      } else if (pair.length < 13) {
        if (!toward(v, b.x, b.y, 9 * v.dt)) walkPose(v, b.x - v.x, b.y - v.y);
        else { lookAt(v, lead); pose(v, 'side', 2); }
      } else {
        while (trail.length > 1 && trail[1].s <= pair.length - 13) trail.shift();
        const q = trail[0];
        v.x = q.x; v.y = q.y; v.dir = q.dir; sk.a = q.a; sk.time = q.time; glide(v);
        if (!out && W.deep(v.x, v.y) > 2) {
          out = true;
          const start = W.clock();
          beat = Snd.lesson(pair.notes) || (() => (W.clock() - start) / BEAT);
        }
        // You can see the handover even with the sound turned off.
        if (beat && sung < 5 && beat() >= sung + 1) {
          const singer = ++sung < 3 ? lead : pupil;
          W.note(singer.x, singer.y - (singer.kid ? 12 : 15), singer === lead ? '#516289' : '#b35941');
          W.gold(singer.x, singer.y);
        }
        if (out && q.s >= 90 && W.deep(v.x, v.y) > 0) learntTurn(pair, p);
      }
      yield;
    }
    v.doing = 'out skating';
    return true;
  }
  function* lantern(v,p) {
    const job = W.candles.start(v,p);
    if (!job) return;
    const { kind, spot } = job, sheet = p.ice, pail = kind === 'pail';
    const bank = { x:spot.x, y:spot.y, get dead() { return p.dead || sheet !== p.ice || summoned(v); } };
    p.lighting = v; v.at = p; v.carry = pail ? 'pail' : 'lantern';
    W.memory.begin('candle', v, bank, bank.x, bank.y);
    try {
      if (!(yield* walk(v,bank.x+4,bank.y+2,bank))) return;
      v.dir=-1;
      yield* rest(v,1.7,'bend',0);
      if (bank.dead || !W.candles.finish(p,job,v.who)) return;
      W.memory.finish(v);
      v.carry=null;
      const words=pail ? 'left a pail to freeze by the pond' : kind==='kindle' ? 'lit the first candle in a shell of ice' : 'brought a light for the skaters';
      did(v,words,kind==='kindle' ? 7 : 4);
      W.jot(kind==='kindle' ? 8 : 5,v.name+' '+words+'.','candle-'+kind);
      W.speak(v,pail ? 'Leave it till tomorrow.' : kind==='kindle' ? 'See it in the ice?' : 'One more.',2);
      if (pail) Snd.plop(W.pan(bank.x)); else Snd.bead(W.pan(bank.x),p.candles.length-1);
      yield* rest(v,2,'back',2);
    } finally { p.lighting=null; v.at=null; v.carry=null; W.memory.cancel(v); }
    if (!pail && !p.dead && W.candles.active(p) && !summoned(v) && !asleep(v)) {
      v.doing='skating by candlelight';
      yield* skate(v,p);
    }
  }
  function* skate(v, p, pair) {
    v.at = p;
    try {
      if (!pair) yield* laceUp(v, p);
      if (p.dead || pair?.off) return;
      const b = pair ? (v === pair.lead ? pair.b : pair.back) : W.bank(p, v.x, v.y);
      if (!(yield* walk(v, b.x, b.y, pair || p))) return;
      W.firstSkate(v);
      p.idle = 0;
      const sk = { a: Math.atan2((b.iy - v.y) * 2, b.ix - v.x), way: (v.who + (p.seed || 0)) % 6 ? 1 : -1, ph: rand() * 6.283 };
      const turn = pair || (v.me[8]?.pond === p.seed && v.me[8]);
      if (turn) { sk.way = turn.way; sk.notes = turn.notes; sk.time = 0; }
      if (pair) {
        if (!(yield* lesson(v, p, sk, pair))) return;
      } else {
        for (let t = 0; t < 2.5 && W.deep(v.x, v.y) < 2.2; t += v.dt) { if (p.dead) return; steer(v, p, sk, { x: b.ix, y: b.iy }); yield; }      // off the bank and onto the ice
      }
      for (let t = 0, len = 19 + rand() * 15, sw = 4; t < len; t += v.dt) {
        if (p.dead || !(W.deep(v.x, v.y) > 0)) return;       // (the ice may be dug out from under them)
        if (W.candles.active(p) && p.skateDay !== W.day() && W.people().some(o => o!==v && o.at===p && o.ice)) {
          p.skateDay=W.day();
          W.jot(8,'They skated together by the light of ' + (p.candles.length===1 ? 'a single candle.' : 'the ice lanterns.'),'skate');
          W.cue(p.x,p.y,8);
        }
        if ((sw -= v.dt) < 0) { sw = 5 + rand() * 2; Snd.swish(W.pan(v.x)); }
        steer(v, p, sk); yield;
      }
      enjoyed(v, 'ice', togetherAt(v, p), pair ? .25 : 0);
      const e = W.bank(p, v.x, v.y);                       // and off at the nearest bank
      for (let t = 0; t < 14 && Math.hypot(e.x - v.x, (e.y - v.y) * 2) > 1.2; t += v.dt) { if (p.dead) return; steer(v, p, sk, e); yield; }
      p.uses++; p.idle = 0;
      W.earn(p.form === 'fresh' || p.form === 'drifted' ? 5 : 7, v.x, v.y - 12);
    } finally {
      if (pair && !pair.done) pair.off = true;
      v.at = null; v.ice = false;
    }
  }
  // If there is a boulder on the bank that people have taken to sitting on, that is where skates go on.
  function* laceUp(v, p) {
    const seat = W.items().find(i => i.type === 'rock' && i.form === 'seat' && !i.sat && W.gapTo(p, i.x, i.y) < 46);
    if (!seat) return;
    seat.sat = v;
    try {
      if (!(yield* walk(v, seat.x, seat.y + 2, seat))) return;
      const was = v.doing;
      v.doing = 'lacing up'; v.dir = p.x < v.x ? -1 : 1;
      for (let t = 0; t < 2.4 && !seat.dead; t += v.dt) { pose(v, t % 0.8 < 0.4 ? 'sit' : 'bend', 0); v.z = t % 0.8 < 0.4 ? 3 : 0; yield; }
      v.z = 0; v.doing = was;
    } finally { seat.sat = null; v.z = 0; }
  }
  /* hockey: whoever turns up, a puck, and a goal at either end. The puck belongs to the pond, and whoever reaches it
     first in a frame moves it on. */
  function* hockey(v, p) {
    v.at = p;
    try {
      yield* laceUp(v, p);
      if (p.dead || !p.ice.span) return;
      const span = () => p.ice.span;                       // how far each goal is from the middle (the pond may be painted bigger while they play)
      const b = W.bank(p, v.x, v.y), side = v.who % 2 ? 1 : -1;      // the goal they are shooting at
      v.carry = 'hockey';
      if (!(yield* walk(v, b.x, b.y, p)) || p.form !== 'hockey') return;
      v.puck = true;
      const fx = v.x, fy = v.y, sx = p.x - side * (6 + rand() * 8), sy = p.y + 1 + (rand() - 0.5) * 8, skating = () => { v.ice = true; pose(v, 'skate', Math.floor(W.clock() * 3) % 2); W.scratch(v.x, v.y); };
      for (let k = 0; k < 1; k = Math.min(1, k + v.dt / 1.4)) { if (p.dead) return; const e = k * k * (3 - 2 * k); v.x = fx + (sx - fx) * e; v.y = fy + (sy - fy) * e; skating(); yield; }
      for (let t = 0, len = 22 + rand() * 14, hold = 0; t < len && W.hour() < 18.3 && !asleep(v); t += v.dt) {
        if (p.dead || p.form !== 'hockey' || !p.ice.span) return;
        const k = p.puck || (p.puck = { x: p.x, y: p.y + 1, vx: 0, vy: 0, at: 0, by: null });
        if (k.at !== W.clock()) {
          k.at = W.clock();
          k.x += k.vx * v.dt; k.y += k.vy * v.dt;
          const f = Math.pow(0.3, v.dt); k.vx *= f; k.vy *= f;
          if (Math.abs(k.x - p.x) > span() - 1 && Math.abs(k.y - p.y - 1) < 4) {      // between the posts
            const who = k.by;
            if (who && Math.sign(k.x - p.x) === (who.who % 2 ? 1 : -1)) { who.scored = 1.4; W.moment('hockey', k.x, k.y - 14, who.walker ? 'You scored!' : who.name + ' has scored.', who); did(who, 'scored on the pond'); Snd.clack(W.pan(k.x)); W.burst(k.x, k.y, 4); }
            k.x = p.x; k.y = p.y + 1; k.vx = k.vy = 0; k.by = null;
          } else if (W.deep(k.x, k.y) < 5 || Math.abs(k.x - p.x) > span()) {    // off the bank, and back toward the middle
            const a = Math.atan2(p.y - k.y, p.x - k.x) + (rand() - 0.5) * 1.2, sp = Math.max(10, Math.hypot(k.vx, k.vy) * 0.6);
            k.vx = Math.cos(a) * sp; k.vy = Math.sin(a) * sp * 0.6;
            k.x += k.vx * 0.05; k.y += k.vy * 0.05;
          }
        }
        if (v.scored > 0) { v.scored -= v.dt; pose(v, 'up', 0); yield; continue; }
        const tx = k.x - side * 3, ty = k.y, dx = tx - v.x, dy = ty - v.y, l = Math.hypot(dx, dy);
        if (hold > 0) hold -= v.dt;
        else if (l < 2.5) {                                // a swing at it, more or less toward the far goal
          const a = Math.atan2(p.y + 1 + (rand() - 0.5) * 12 - k.y, p.x + side * (span() + 2) - k.x) + (rand() - 0.5) * 0.7, sp = 30 + rand() * 22;
          k.vx = Math.cos(a) * sp; k.vy = Math.sin(a) * sp; k.by = v; hold = 0.45 + rand() * 0.4;
          Snd.clack(W.pan(v.x));
        } else {
          const d = Math.min(l, (v.kid ? 25 : 23) * v.dt), nx = v.x + dx / l * d, ny = v.y + dy / l * d;
          if (W.deep(nx, ny) > 2.4) { v.x = nx; v.y = ny; }
          if (Math.abs(dx) > 1.5) v.dir = dx < 0 ? -1 : 1;
        }
        skating(); yield;
      }
      const cx = v.x, cy = v.y;
      for (let k = 0; k < 1; k = Math.min(1, k + v.dt / 1.6)) { if (p.dead) return; const e = k * k * (3 - 2 * k); v.x = cx + (fx - cx) * e; v.y = cy + (fy - cy) * e; skating(); yield; }
      p.uses++; p.idle = 0;
      enjoyed(v, 'ice', togetherAt(v, p));
      W.earn(6, v.x, v.y - 12);
    } finally {
      v.at = null; v.ice = false; v.carry = null; v.puck = false; v.scored = 0;
      if (p.puck && !W.people().some(o => o.puck && o.at === p)) p.puck = null;
    }
  }
  function glide(v) { v.ice = true; pose(v, 'skate', Math.floor(W.clock() * 2.2) % 2); W.scratch(v.x, v.y); }
  function* fish(v, p) {
    v.at = p;
    if (!(yield* walk(v, p.ice.hole[0] + 6, p.ice.hole[1] + 3, p))) return;      // beside the hole, wherever the pond's shape puts it
    v.dir = -1; v.carry = 'stick';
    yield* rest(v, 12 + rand() * 10, 'sit', 0);
    p.idle = 0;
    p.tries = (p.tries || 0) + 1;
    if (rand() < 0.12 * p.tries && !W.seen('pike') || rand() < 0.03) {      // something that has been down there a long time
      W.burst(v.x - 6, v.y - 1, 8);
      yield* rest(v, 1.6, 'up', 0);
      v.carry = 'pike'; v.bubble = 2;
      W.moment('pike', v.x, v.y - 14, v.name + ' has caught the old pike.', v);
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
      if (n > 8) { W.moment('dugout', v.x, v.y - 14, v.name + ' is digging out the path.', v); did(v, 'dug out the path'); W.earn(4, v.x, v.y - 12); }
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
  /* street lamps: one person goes round at dusk with a light on a pole, from each lamp to the nearest still dark.
     A lamp you lit yourself (`yours`) is on the round as well, until they have been by and seen that it is done. */
  let lighter = null;
  function* lampRound(v) {
    if (lighter) return;
    lighter = v; v.carry = 'pole';
    try {
      let lit = 0, done = 0;
      for (let n = 0; n < 14; n++) {
        const l = W.lanterns().filter(o => o.form === 'post' && (o.out || o.yours) && !o.by && !o.dead).sort((a, b) => dist(a, v) - dist(b, v))[0];
        if (!l || asleep(v) || W.storm() > 0.5) break;
        l.by = v;
        W.memory.begin('lamps', v, l, l.x - 5, l.y + 1);
        try {
          if (!(yield* walk(v, l.x - 5, l.y + 1, l))) { l.yours = false; continue; }
          v.dir = 1;
          if (!l.out) {                                    // alight already: yours, or lit while they were on the way to it
            if (!l.yours) continue;
            l.yours = false;
            yield* rest(v, 0.5, 'side', 2);
            if (!done++) W.done(v, 'lamp', l);             // (a word at the first of them; after that, only the look)
            yield* rest(v, 1.2, 'side', 2);
            W.earn(1, l.x, l.y - 22);
            continue;
          }
          yield* rest(v, 1, 'side', 2);
          if (l.dead) continue;
          l.out = false; l.yours = false; W.relit(); Snd.place('lantern', W.pan(l.x));
          W.memory.finish(v);
          if (++lit === 2) W.moment('lamps', l.x, l.y - 22, v.name + ' is going round lighting the lamps.', v);
          W.earn(1, l.x, l.y - 22);
          yield* rest(v, 0.5, 'side', 2);
        } finally { W.memory.cancel(v); l.by = null; }
      }
      if (done > 1 && !lit) W.done(v, 'lamps', v);         // the whole round, and nothing left to do on it
      if (lit > 1) did(v, 'lit the lamps');
      if (lit + done > 1) turn(v, 'lamps');
    } finally { lighter = null; v.carry = null; }
  }
  /* the well: a bucket down, a bucket up, and home with it. A well left alone freezes over, and has to be broken open. */
  const drawTime = () => W.day() * 2 + (W.hour() > 12.5 ? 1 : 0);
  function* fetchWater(v, w) {
    if (w.by || w.dead) return;
    w.by = v; v.carry = 'pail';
    W.memory.begin('water', v, w, w.x - 12, w.y);
    try {
      if (!(yield* walk(v, w.x - 12, w.y, w))) return;
      v.dir = 1;
      if (w.yours) {                                       // it had frozen, and you broke it open
        const open = w.form !== 'frozen';
        w.yours = false;
        if (open) { yield* rest(v, 0.5, 'side', 2); W.done(v, 'well', w); yield* rest(v, 1, 'side', 2); }
      }
      if (w.form === 'frozen') {
        // where there is a bakery there is a kettle on its stove, and nobody takes an axe to the well (see `thaw`)
        const bakery = W.works().find(o => o.type === 'bakery' && o.form === 'built' && dist(o, w) < 420);
        if (bakery) { if (!(yield* thaw(v, w, bakery))) return; }
        else {
          v.doing = 'breaking the ice on the well';
          if (!(yield* swing(v, 3, w, () => { Snd.ice(W.pan(w.x)); W.grit(w.x, w.y - 6); }))) return;
        }
        w.idle = 0;
      }
      v.carry = null; v.doing = 'drawing water';
      for (let k = 0; k < 4; k++) {                       // hand over hand
        if (w.dead) return;
        yield* rest(v, 0.42, 'bend', 0); Snd.winch(W.pan(w.x));
        yield* rest(v, 0.38, 'side', 2);
      }
      if (w.dead) return;
      w.uses++; w.idle = 0; v.c.drew = drawTime();
      Snd.splash(W.pan(w.x)); W.burst(w.x - 5, w.y - 6, 3, [150, 180, 215]);
      W.memory.finish(v);
      W.moment('water', w.x, w.y - 24, v.name + ' is drawing water.', v);
      v.carry = 'pail'; v.doing = 'carrying water home';
    } finally { W.memory.cancel(v); w.by = null; }
    const d = doorOf(v.c);
    if (yield* walk(v, d.x, d.y)) W.earn(2, v.x, v.y - 12);
  }
  /* Opening the well. After a hard frost (main.js: `frost`) the well is frozen in the morning, and where there is a
     bakery whoever came for water goes there for the kettle off the stove, while somebody else comes to stand by with
     the bucket. Steam, a wait, and the bucket goes down again. (The well is `v`'s already: `w.by`, from fetchWater.) */
  function* thaw(v, w, bakery) {
    const free = o => o !== v && !o.kid && o.hide && !o.guest && !o.asked && !asleep(o);
    let mate = null;
    const pact = { off: false, there: false, open: false, drawn: false, doing: 'off to help at the well', run: () => standBy(mate, w, pact) };
    // (asked as soon as there is anybody to ask: at that hour not everybody is up)
    const ask = () => { if (!mate && (mate = v.c.vils.find(free) || W.people().filter(o => free(o) && dist(o.c, w) < 300).sort((a, b) => dist(a.c, w) - dist(b.c, w))[0] || null)) mate.asked = pact; };
    try {
      ask();
      v.carry = null; v.doing = 'off for the kettle';
      yield* rest(v, 1.1, 'side', 2);                    // a look at the ice first
      if (!(yield* goIn(v, bakery, t => t < 3))) return false;
      ask();
      v.carry = 'kettle'; v.doing = 'bringing the kettle';
      const back = walk(v, w.x - 12, w.y, w);
      let got;
      try { while (!(got = back.next()).done) { if (rand() < v.dt * 6) W.steam(v.x + v.dir * 4, v.y - 8); if (rand() < v.dt) ask(); yield; } } finally { back.return(); }      // (stepped by hand: it steams all the way)
      if (!got.value) return false;
      v.dir = 1;
      if (w.form !== 'frozen') {                           // open already: you got there first
        v.carry = null;
        if (w.yours) { w.yours = false; yield* rest(v, 0.5, 'side', 2); W.done(v, 'well', w); yield* rest(v, 1, 'side', 2); }
        return true;
      }
      for (let t = 0; mate && !pact.there && !pact.off && t < 9; t += v.dt) { pose(v, 'side', 2); yield; }      // (not without the bucket)
      v.doing = 'thawing the well'; v.carry = null;
      for (let t = 0; t < 2.8; t += v.dt) {                // the kettle goes over it
        if (w.dead) return false;
        pose(v, 'bend', 0);
        if (rand() < v.dt * 7) W.steam(w.x + (rand() - 0.5) * 7, w.y - 6 - rand() * 5);
        yield;
      }
      Snd.drip(W.pan(w.x));
      for (let t = 0; t < 3.4; t += v.dt) {                // and they wait
        if (w.dead) return false;
        pose(v, 'side', 2);
        if (rand() < v.dt * (4.5 - t)) W.steam(w.x + (rand() - 0.5) * 6, w.y - 7 - rand() * 4);
        yield;
      }
      if (w.form === 'frozen') { Snd.ice(W.pan(w.x)); W.grit(w.x, w.y - 6); W.openWell(w); }
      const both = mate && pact.there ? [v, mate] : v;
      if (W.seen('kettle')) W.say('Out came the kettle, and the well is open.', 5000);
      W.moment('kettle', w.x, w.y - 24, 'The well froze in the night. Out came the kettle.', both);
      did(v, 'thawed the well with a kettle');
      if (mate && pact.there) did(mate, 'helped thaw the well');
      W.cue(w.x, w.y - 12, 5);
      W.earn(3, v.x, v.y - 12);
      pact.open = true;
      for (let t = 0; mate && pact.there && !pact.drawn && t < 7; t += v.dt) { pose(v, 'side', 2); yield; }      // theirs is the first bucket
      return !w.dead;
    } finally { pact.off = true; if (mate && mate.asked === pact) mate.asked = null; if (v.carry === 'kettle') v.carry = null; }
  }
  // the other of the two: over to the far side of the well with the bucket, and the first to draw once it is open
  function* standBy(v, w, pact) {
    v.carry = 'pail';
    if (!(yield* walk(v, w.x + 12, w.y, w)) || pact.off && !pact.open) return;
    v.dir = -1; pact.there = true; v.doing = 'waiting with the bucket';
    while (!pact.open && !pact.off) { if (w.dead) return; pose(v, 'side', 2); yield; }
    if (!pact.open || w.dead) return;
    v.carry = null; v.doing = 'drawing water';
    for (let k = 0; k < 4; k++) {
      if (w.dead) return;
      yield* rest(v, 0.42, 'bend', 0); Snd.winch(W.pan(w.x));
      yield* rest(v, 0.38, 'side', 2);
    }
    if (w.dead) return;
    w.uses++; w.idle = 0; v.c.drew = drawTime(); pact.drawn = true;
    Snd.splash(W.pan(w.x)); W.burst(w.x + 5, w.y - 6, 3, [150, 180, 215]);
    v.carry = 'pail'; v.doing = 'carrying water home';
    const d = doorOf(v.c);
    if (yield* walk(v, d.x, d.y)) W.earn(2, v.x, v.y - 12);
  }
  function* wish(v, w) {
    if (!(yield* walk(v, w.x + (v.x < w.x ? -12 : 12), w.y + 1, w))) return;
    lookAt(v, w);
    yield* rest(v, 1.2, 'side', 2);
    yield* rest(v, 0.5, 'throw', 0);
    if (w.dead) return;
    W.gold(w.x, w.y - 15); Snd.toss(W.pan(v.x));
    yield* rest(v, 0.9, 'throw', 1);
    Snd.drip(W.pan(w.x));
    W.moment('wish', w.x, w.y - 24, v.name + ' has made a wish.', v);
    yield* rest(v, 2.4, 'up', 0);
    W.earn(2, v.x, v.y - 10);
  }
  /* the bird table: seed put out morning and afternoon, and a moment to see who comes for it */
  function* fillTable(v, f) {
    if (f.by || f.dead) return;
    f.by = v; v.carry = 'seed';
    try {
      if (!(yield* walk(v, f.x - 6, f.y + 1, f))) return;
      v.dir = 1;
      if (f.yours && f.fedAt === feedTime()) {            // you got there first: seed on it already
        f.yours = false; v.doing = 'looking at the bird table';
        yield* rest(v, 0.5, 'side', 2);
        W.done(v, 'table', f);
        yield* rest(v, 1.3, 'side', 2);
        v.carry = null;
        W.earn(2, v.x, v.y - 12);
      } else {
        v.carry = null; v.doing = 'filling the bird table';
        yield* rest(v, 1.5, v.kid ? 'up' : 'side', v.kid ? 0 : 2);
        if (f.dead || f.form === 'capped') return;
        f.uses++; f.idle = 0; f.fedAt = feedTime(); f.yours = false;
        W.wild.remember('feeder',f.seed,v.who);
        W.burst(f.x, f.y - 9, 3, [217, 184, 96]); Snd.tap(W.pan(f.x));
        W.earn(2, v.x, v.y - 12);
      }
    } finally { f.by = null; }
    if (yield* walk(v, W.fitX(f.x - 24), W.fitY(f.y + 8), f)) {
      v.dir = 1; v.doing = 'watching the birds'; yield* rest(v, 5 + rand() * 5, 'side', 2);
      if (!f.dead) enjoyed(v, 'birds', false, W.tits(f) ? .4 : -.55);
    }
  }
  /* New lights. Whoever walks past something strung today stops and looks up (main.js sets `v.gaze`, and `update`
     below holds them there). That evening one person goes and stands under the newest of them and says who must have
     put them up. They never guess right: nobody here knows about you. */
  let teller = null;
  function guess(v) {
    const others = W.people().filter(o => o !== v && o.c !== v.c), named = others.filter(o => !o.kid), called = named.filter(o => o.trade);
    const list = [];
    for (const o of called) list.push({ who: TRADES[o.trade].name, say: pick(['%, I expect.', 'That will be %.']).replace('%', TRADES[o.trade].name) });
    if (named.length) { const o = pick(named); list.push({ who: o.name, say: pick([o.name + ' did this. I know it.', o.name + ', was it?']) }); }
    if (W.people().some(o => o.kid && o.c !== v.c)) list.push({ who: 'the children', say: 'The children, I suppose.' });
    if (W.snowmen().length > 1 && rand() < 0.5) list.push({ who: 'the snowmen', say: 'The snowmen. Who else?' });
    if (!list.length) return { who: '', say: 'Now, who did that?' };
    const g = pick(list);
    return { who: g.who, say: g.say[0].toUpperCase() + g.say.slice(1) };
  }
  function* tellLights(v) {
    const n = W.news();
    if (!n || teller) return;
    teller = v;
    try {
      if (!(yield* walk(v, W.fitX(n.x + (v.x < n.x ? -6 : 6)), W.fitY(n.y + 9)))) return;
      if (!W.news()) return;                               // (taken down while they were on the way)
      v.doing = 'looking at the new lights';
      yield* rest(v, 1.5, 'back', 2);
      W.toldLights(v, n, guess(v));
      yield* rest(v, 3.4, 'back', 2);
      W.earn(3, v.x, v.y - 12);
    } finally { teller = null; }
  }
  /* the shops. Somebody has to open up: whoever is free takes a turn inside, and while they are there the lamps are lit,
     the chimney smokes, and (at the smithy) the hammer goes. At first nobody is the baker: it is whoever went in this
     morning. But whoever keeps going in ends up with it (see callings, below). */
  const HOURS = { bakery: [6.1, 10.6], smithy: [8.7, 16.4], store: [9.2, 16.6], inn: [16.8, 21] };
  const KEPT = { bakery: 'baked the bread', smithy: 'worked the forge', store: 'kept the store', inn: 'kept the inn' };      // (what a turn at one is remembered as)
  const KEEPING = { bakery: ['off to light the oven', 'baking'], smithy: ['off to the forge', 'at the anvil'], store: ['off to open the store', 'keeping shop'], inn: ['off to open the inn', 'keeping the inn'] };
  function* tend(v, w) {
    if (w.keeper || w.dead) return;
    w.keeper = v;
    try {
      const [from, till] = HOURS[w.type], stint = v.trade === TRADE[w.type] ? 90 + rand() * 50 : 55 + rand() * 35;      // (its own keeper stays longer)
      if (!(yield* goIn(v, w, t => { v.doing = KEEPING[w.type][1]; if (t > 1) W.moment('open', w.x, w.y - w.ay * 0.6, 'The ' + (w.type === 'store' ? 'store' : w.type) + ' is open.'); return t < stint && W.hour() > from - 0.5 && W.hour() < till && !asleep(v); }))) return;
      W.earn(4, v.x, v.y - 12);
      did(v, KEPT[w.type]);
      if (w.type === 'bakery' && !w.dead) W.scraps(w,v);
      turn(v, w.type);
    } finally { if (w.keeper === v) w.keeper = null; }
    // the baker's habit: on the way home, the heel of a loaf for the bird table
    const table = v.trade === 'baker' && w.type === 'bakery' && !w.dead && W.items().filter(i => i.type === 'feeder' && i.form !== 'capped' && !i.by && dist(i, w) < 260).sort((a, b) => dist(a, v) - dist(b, v))[0];
    if (table) yield* heel(v, table);
  }
  function* heel(v, f) {
    f.by = v; v.carry = 'loaf'; v.doing = 'taking a heel of bread to the birds';
    try {
      if (!(yield* walk(v, f.x - 6, f.y + 1, f))) return;
      v.dir = 1; v.carry = null;
      yield* rest(v, 1.4, 'side', 2);
      if (f.dead || f.form === 'capped') return;
      f.uses++; f.idle = 0;
      W.wild.remember('feeder',f.seed,v.who);
      W.burst(f.x, f.y - 9, 3, [217, 184, 96]); Snd.tap(W.pan(f.x));
      W.earn(2, v.x, v.y - 12);
      yield* rest(v, 2.5, 'side', 2);
    } finally { f.by = null; v.carry = null; }
  }
  /* callings. Three turns keeping the same shop, or three rounds of the lamps, and it is yours: the baker, the smith,
     the storekeeper, the innkeeper, the lamplighter. One person to a calling and one calling to a person. It shows in
     what they wear (TRADES in src/sprites.js) and in what they are called, and from then on the job is theirs first:
     the baker is up before anybody, and the lamps do not wait for whoever happens to be free. Kept in the cabin's
     list of who lives there, so it is saved with the house, and goes with it if the house does. */
  const TRADE = { bakery: 'baker', smithy: 'smith', store: 'storekeeper', inn: 'innkeeper', lamps: 'lamplighter' }, CALLED = 3;
  const holder = t => W.people().find(o => o.trade === t) || null;
  // How much somebody has taken to a job: more with each turn at it, and less if their heart is somewhere else already.
  const taken = (v, what) => v.trade ? 0.4 : 1 + 1.5 * ((v.me[3] || {})[what] || 0);
  function turn(v, what) {
    const t = TRADE[what];
    if (v.kid || v.trade || holder(t)) return;
    const n = v.me[3] = v.me[3] || {};
    n[what] = (n[what] || 0) + 1;
    if (n[what] < CALLED) return;
    v.trade = v.me[2] = t; v.me[3] = null;
    if (t === 'smith') W.memory.remember('smith', v);
    const words = v.name + ' is ' + TRADES[t].name + ' now.';
    W.tell(8, '% became ' + TRADES[t].name + '.', v);
    if (W.seen('trade')) W.say(words, 7000); else W.moment('trade', v.x, v.y - 16, words);
    W.earn(5, v.x, v.y - 14);
  }
  // An errand: in at the door, a moment inside, and out with whatever it was.
  function* errand(v, shop, what) {
    const stay = 4 + rand() * 5;
    if (!(yield* goIn(v, shop, t => t < stay))) return;
    v.carry = what;
    if (what === 'loaf') { v.c.bread = W.day(); v.doing = 'bringing the bread home'; W.moment('bread', v.x, v.y - 16, v.name + ' has been to the bakery.', v); }
    else { v.c.stores = W.day(); v.doing = 'carrying the shopping home'; }
    const d = doorOf(v.c);
    if (yield* walk(v, d.x, d.y)) W.earn(3, v.x, v.y - 12);
  }
  // somebody with nothing better to do, stopped in front of the forge to see the sparks fly
  function* gawp(v, shop) {
    const x = shop.x + shop.stand[0], y = shop.y + shop.stand[1];
    if (!(yield* walk(v, W.fitX(x + (rand() - 0.5) * 22), W.fitY(y + 3 + rand() * 5), shop))) return;
    if (shop.inside) W.moment('forge', shop.x, shop.y - 30, 'The smith is at work, and has an audience.');
    for (let t = 6 + rand() * 6; t > 0 && !shop.dead; t -= v.dt) { pose(v, 'back', 2); yield; }
    W.earn(2, v.x, v.y - 12);
  }
  /* the square: a market in it every third day, and a bench by the fountain the rest of the time */
  function* marketing(v, sq) {
    const [dx, dy] = STALLS[Math.floor(rand() * STALLS.length)];
    v.at = sq;
    try {
      if (!(yield* walk(v, W.fitX(sq.x + dx + (rand() - 0.5) * 12), sq.y + dy + 3 + rand() * 3, sq)) || !W.market()) return;
      v.doing = 'at the market';
      for (let t = 5 + rand() * 6, c = 1 + rand() * 4; t > 0 && !sq.dead && W.market(); t -= v.dt) {
        pose(v, 'back', 2);
        if ((c -= v.dt) < 0) { c = 4 + rand() * 6; v.bubble = 1.4; Snd.murmur(W.pan(v.x), v.who); }
        if (W.people().filter(o => o.at === sq && o.doing === 'at the market').length >= 3) W.moment('market', sq.x, sq.y - 26, 'Market day in the square.');
        yield;
      }
      v.shopped = W.day();
      v.carry = v.kid ? null : rand() < 0.5 ? 'parcel' : rand() < 0.5 ? 'loaf' : 'fish';
      v.doing = 'coming home from the market';
    } finally { v.at = null; }
    const d = doorOf(v.c);
    if (yield* walk(v, d.x, d.y)) W.earn(3, v.x, v.y - 12);
  }
  const seatAt = sq => { const taken = new Set(W.people().filter(o => o.at === sq && o.seat).map(o => o.spot)); return SEATS.findIndex((s, k) => k !== sq.walkSeat && !taken.has(k)); };
  function* sitOut(v, sq) {
    const k = seatAt(sq);
    if (k < 0) return;
    v.at = sq; v.spot = k; v.seat = true;
    try {
      const [dx, dy] = SEATS[k];
      if (!(yield* walk(v, sq.x + dx, sq.y + dy, sq))) return;
      v.doing = 'sitting in the square';
      for (let t = 9 + rand() * 9, c = 3 + rand() * 5; t > 0 && !sq.dead && !asleep(v); t -= v.dt) {
        pose(v, 'back', 2); v.z = 2;                       // seen from behind, over the back of the bench
        if ((c -= v.dt) < 0) { c = 6 + rand() * 8; if (W.people().some(o => o !== v && o.at === sq && o.seat && Math.abs(o.spot - k) === 1)) { v.bubble = 1.6; Snd.murmur(W.pan(v.x), v.who); } }
        yield;
      }
      v.z = 0;
      W.earn(2, v.x, v.y - 12);
    } finally { v.at = null; v.seat = false; v.z = 0; }
  }
  /* the inn: an evening in company */
  function* tavern(v, inn) {
    const stay = 26 + rand() * 30;
    let c = 3 + rand() * 5;
    const ok = yield* goIn(v, inn, t => {
      if (inn.inside >= 3) W.moment('inn', inn.x, inn.y - 44, 'A full house at the inn tonight.');
      if ((c -= v.dt) < 0) { c = 5 + rand() * 9; if (inn.inside > 1) Snd.murmur(W.pan(inn.x), v.who); }
      return t < stay && !asleep(v);
    });
    if (ok) W.earn(4, v.x, v.y - 12);
  }
  /* skis: a loop out from the door, away from the middle of the clearing and often past the stakes, and home again */
  function* ski(v) {
    const d = doorOf(v.c), b = W.bounds();
    let ox = d.x - (b.x0 + b.x1) / 2, oy = (d.y - (b.y0 + b.y1) / 2) * 1.6;
    const ol = Math.hypot(ox, oy), wild = rand() * 6.283;
    if (ol < 30) { ox = Math.cos(wild); oy = Math.sin(wild); } else { ox /= ol; oy /= ol; }
    const rx = 60 + rand() * 50, ry = rx * 0.55, cx = d.x + ox * rx * 0.9, cy = d.y + 10 + oy * ry * 0.9, turn = rand() < 0.5 ? 1 : -1, a0 = Math.atan2(-oy, -ox);
    v.ski = true; v.haste = 1.5;
    try {
      yield* rest(v, 1.2, 'front', 2);                   // stepping into the bindings
      for (let k = 1; k <= 9; k++) {                      // round by short legs, none of them quite on the circle, so the track wanders
        const a = a0 + turn * k * 6.283 / 10, r = 0.86 + rand() * 0.28, x = W.fitX(cx + Math.cos(a) * rx * r), y = W.fitY(cy + Math.sin(a) * ry * r);
        if (W.blocked(x, y) || W.onIce(x, y)) continue;
        if (!(yield* walk(v, x, y))) return;
        if (rand() < 0.4) Snd.swish(W.pan(v.x));
        if (k === 5) { W.moment('ski', v.x, v.y - 14, v.name + ' is out on skis.', v); did(v, 'went out on skis'); yield* rest(v, 1.5 + rand() * 2, 'front', 2); }
      }
      if (yield* walk(v, d.x, d.y + 3)) W.earn(4, v.x, v.y - 12);
    } finally { v.ski = false; v.haste = 0; }
  }
  /* the hill: up the side with the sled dragging behind, down the middle with it underneath, and again.
     A child does not go down alone if you are out walking with a sled on the same hill: they wait at the top, go when
     you go, a little to one side, and have something to say about who was first to the bottom. With `asked` it was
     their idea (see `words`: "Race you to the hill!"), and they wait a good while longer. */
  function* sledding(v, hl, asked) {
    v.at = hl;
    try {
      for (let n = 0, runs = asked ? 4 : 2 + Math.floor(rand() * 2); n < runs && !hl.dead && W.hour() < (hl.form === 'lit' ? 20 : 18) && !asleep(v); n++) {
        const side = rand() < 0.5 ? -1 : 1, tx = hl.x + side * 2, ty = hl.y - HILL_H + 2;
        const drag = () => { const s = v.tow, l = Math.hypot(s.x - v.x, s.y - v.y); if (l > 7) { s.x += (v.x - s.x) * (l - 7) / l; s.y += (v.y - s.y) * (l - 7) / l; if (Math.abs(v.x - s.x) > 2) s.dir = v.x > s.x ? 1 : -1; } };
        v.doing = asked && !n ? 'racing you to the hill' : 'off to the hill';
        W.memory.begin('hill', v, hl, hl.x + side * 34, hl.y + 7);
        v.tow = v.tow || { x: v.x, y: v.y, dir: 1 };      // the sled comes too, on its rope
        const there = walk(v, hl.x + side * 34, hl.y + 7, hl);
        let step;
        try { while (!(step = there.next()).done) { drag(); yield; } } finally { there.return(); }      // (stepped by hand, so that the sled keeps up)
        if (!step.value) return;
        v.doing = 'climbing the hill';
        while (!toward(v, tx, ty, 7.5 * v.dt)) {
          if (hl.dead) return;
          v.walking = true; walkPose(v, tx - v.x, 0); drag();
          yield;
        }
        v.walking = false; v.tow = null;
        // you are on the hill with a sled as well: not without you
        let pal = null;
        const here = m => m && !m.sled && m.tow && m.tow.hl === hl;
        if (v.kid && W.walker() && (asked || here(W.walker()))) {
          v.doing = 'waiting for you at the top';
          if (asked && !n) W.speak(v, 'Come on! Up here!', 2.6);
          for (let t = 0, lim = asked && !n ? 34 : 11; t < lim && !hl.dead; t += v.dt) {
            const m = W.walker();
            if (!m || (!m.sled && t > 3 && !asked && !here(m))) break;      // (gone back up, or off somewhere else)
            if (m.sled) { if (m.sled.hl === hl) pal = m; break; }
            v.dir = m.x < v.x ? -1 : 1; pose(v, 'side', 2);
            yield;
          }
          asked = asked && !!pal;                        // (stood up once, they do not wait so long again)
        }
        while (!pal && W.clock() < (hl.gate || 0)) { if (hl.dead) return; pose(v, 'front', 2); yield; }      // one at a time down the run
        if (!pal) hl.gate = W.clock() + 1.2;
        const dir = rand() < 0.5 ? -1 : 1, x0 = hl.x + (pal ? (pal.x < hl.x ? 6 : -6) : 0), y0 = ty, y1 = hl.y + 20, ex = x0 + dir * (9 + rand() * 13), ey = hl.y + 30 + rand() * 5, jump = hl.form === 'jump';
        v.doing = 'sledding'; v.dir = dir; v.x = x0; v.y = y0; v.sled = { dir, to: null };
        Snd.swish(W.pan(v.x));
        W.moment('sledding', hl.x, hl.y - 24, v.name + ' is off down the hill.', v);
        for (let t = 0; t < 1; t += v.dt / 1.8) {         // faster and faster down the face, then out across the flat until it stops
          if (hl.dead) return;
          const e = t < 0.62 ? (t / 0.62) ** 2 * 0.68 : 0.68 + (1 - (1 - (t - 0.62) / 0.38) ** 2) * 0.32, u = Math.max(0, (e - 0.68) / 0.32);
          v.x = x0 + (ex - x0) * u; v.y = e < 0.68 ? y0 + (y1 - y0) * e / 0.68 : y1 + (ey - y1) * u;
          const air = jump && e > 0.64 && e < 0.9 ? Math.sin(Math.PI * (e - 0.64) / 0.26) * 6 : 0;
          v.z = 2 + air;
          pose(v, air > 2 ? 'up' : 'sit', 0);
          if (!air && rand() < v.dt * 22) W.burst(v.x - dir * 3, v.y, 1);
          yield;
        }
        v.sled = null; v.z = 0;
        hl.uses++; hl.idle = 0;
        W.memory.finish(v);
        if (pal) {                                         // side by side: and who was first to the flat?
          const m = W.walker(), won = !m || m.y < v.y - 2;
          W.speak(v, won ? pick(['I won!', 'First!']) : pick(['You won!', 'You are fast!']), 2.4, 0.3);
          Snd.murmur(W.pan(v.x), v.who);
          W.moment('sledpair', v.x, v.y - 12, 'Down the hill together, you and ' + v.name + '.', v);
          did(v, 'had company on the sledding hill');
          W.earn(2, v.x, v.y - 10);
        }
        const spill = rand() < (jump ? 0.45 : 0.25);
        if (!n) enjoyed(v, 'hill', pal || togetherAt(v, hl), pal ? .9 : spill ? -.65 : .2);
        if (spill) {                                     // over it goes
          W.burst(v.x, v.y, 7); Snd.plop(W.pan(v.x));
          W.moment('spill', v.x, v.y - 10, v.name + ' has come off at the bottom.', v);
          yield* rest(v, 1.1, 'lie', 0);
          v.y += 3;
        }
        yield* rest(v, 0.9, 'up', 0);
        if (pal && n < runs - 1) W.speak(v, 'Again!', 1.8, 1.6);
        v.tow = { x: v.x, y: v.y, dir };
      }
      W.earn(3, v.x, v.y - 10);
    } finally { W.memory.cancel(v); v.at = null; v.sled = null; v.tow = null; v.z = 0; v.walking = false; }
  }
  // "Race you to the hill!": a child you were talking to, off at a run, and waiting for you at the top
  function* hillWith(v, hl) {
    v.haste = 1.35;
    try { yield* sledding(v, hl, true); } finally { v.haste = 0; }
  }
  /* the treehouse: up the ladder, a look round from the top, and a snowball for anyone who walks underneath */
  function* loft(v, o) {
    if (o.loft || o.dead) return;
    o.loft = v;
    try {
      if (!(yield* walk(v, o.x - 4, o.y + 2, o))) return;
      for (let t = 0; t < 1.4; t += v.dt) { if (o.dead) return; v.z = 17 * t / 1.4; pose(v, 'upback', 0); yield; }
      W.moment('loft', o.x, o.y - 30, v.name + ' is up in the treehouse.', v);
      for (let t = 0, len = 11 + rand() * 7, wave = 0, cool = 2; t < len; t += v.dt) {
        if (o.dead || o.form !== 'treehouse') return;
        v.x = o.x + 2; v.y = o.y + 2; v.z = 17;
        const mark = (cool -= v.dt) < 0 && W.people().find(p => p !== v && !p.hide && !p.kid && p.walking && dist(p, o) < 44 && dist(p, o) > 12);
        if (mark) { cool = 5; lookAt(v, mark); toss(v, mark); balls[balls.length - 1].y0 -= 17; wave = -0.5; }
        if (wave > 0) wave -= v.dt; else if (wave < 0) wave = Math.min(0, wave + v.dt); else if (rand() < v.dt * 0.25) wave = 0.9;
        pose(v, wave > 0 ? 'up' : wave < 0 ? 'throw' : 'front', wave < 0 ? 1 : wave > 0 ? 0 : 2); yield;
      }
      v.x = o.x - 4;
      for (let t = 0; t < 1.2; t += v.dt) { if (o.dead) return; v.z = 17 * (1 - t / 1.2); pose(v, 'upback', 0); yield; }
      v.z = 0;
      W.earn(3, v.x, v.y - 10);
    } finally { o.loft = null; v.z = 0; }
  }
  /* Someone is being looked for. Some afternoons a child is not home when they should be: they are on the hill, or
     by the pond, or with the animals, or up in the treehouse, and have forgotten the time. Somebody from their house
     goes round the places a child might be, calling, and finds them at the last of them; and they walk home together.
     The clock dawdles while they are out looking (slow()), so it is over by dark. Out walking, you can be the one who
     finds them (`foundByYou`, from a touch): a word, and home they go, and the search ends there.
     `hunt` is the one going on: { kid, place, tries (the places to look, the right one last), seeker, found, ... }. */
  let hunt = null, huntDay = -1, huntT = 0;
  const huntDue = () => W.day() > 0 && hash2(W.world() + 71, W.day()) < 0.36;
  // The places a child might be, within reach of a house. Each has where they go on foot, where they end up (and how
  // high), where they stand on the ground (which on a hill is not where the picture has them), where to look from,
  // what they are doing there, and what they say for themselves when they are found.
  function haunts(c) {
    const d = doorOf(c), out = [], near = it => dist(it, d) < 330;
    const add = (name, where, it, o) => out.push({ name, where, it, z: 0, pose: ['side', 2], ...o, gx: o.gx ?? o.x, gy: o.gy ?? o.y });
    for (const hl of W.items()) if (hl.type === 'hill' && near(hl)) {
      const side = d.x < hl.x ? -1 : 1;
      add('the hill', 'at the top of the hill', hl, { fx: hl.x + side * 34, fy: hl.y + 7, x: hl.x + side * 5, y: hl.y - HILL_H + 3, gx: hl.x + side * 5, gy: hl.y + 1, lx: hl.x + side * 26, ly: hl.y + 10, pose: ['sit', 0], doing: 'sat at the top of the hill', reply: 'You can see everything from here.', climb: true });
    }
    for (const p of W.ponds()) if (near(p)) {
      const b = W.bank(p, d.x, d.y), ox = b.x < p.x ? -3 : 3;
      add('the pond', 'by the pond', p, { fx: b.x + ox, fy: b.y + 2, x: b.x + ox, y: b.y + 2, lx: b.x + ox * 5, ly: b.y + 4, face: p, doing: 'watching the ice', reply: 'There is a fish under the ice.' });
    }
    for (const b of W.works()) if (b.type === 'barn' && b.form === 'built' && near(b)) {
      const x = W.fitX(b.x + b.stand[0] + 18), y = W.fitY(b.y + b.stand[1] + 5);
      add('the barn', 'with the animals', b, { fx: x, fy: y, x, y, lx: x - 12, ly: y + 3, face: b, doing: 'with the animals', reply: 'The goat was telling me something.' });
    }
    for (const o of W.trees()) if (o.form === 'treehouse' && !o.loft && near(o))
      add('the treehouse', 'up in the treehouse', o, { fx: o.x - 4, fy: o.y + 2, x: o.x + 2, y: o.y + 2, gx: o.x - 4, z: 17, lx: o.x - 13, ly: o.y + 6, pose: ['front', 2], doing: 'up in the treehouse', reply: 'Is it late? I did not hear.', ladder: true });
    for (const o of W.trees()) if (o.form === 'swing' && !o.by && near(o))
      add('the swing', 'on the swing', o, { fx: o.x + 5, fy: o.y + 3, x: o.x + 5, y: o.y + 1, z: 3, lx: o.x - 10, ly: o.y + 5, pose: ['sit', 0], doing: 'sat on the swing', reply: 'One more go. Just one.', swing: true });
    for (const f of W.items()) if (f.type === 'fort' && f.form !== 'ruin' && near(f))
      add('the snow fort', 'in the snow fort', f, { fx: f.x, fy: f.y + 4, x: f.x, y: f.y + 4, lx: f.x - 16, ly: f.y + 6, pose: ['sit', 0], doing: 'holding the fort', reply: 'I was holding the fort.' });
    return out.filter(p => !W.blocked(p.fx, p.fy) && !W.blocked(p.lx, p.ly));
  }
  // A child with somebody at home to miss them, free to wander off, and two places they might have gone. True if one went.
  function startHunt(force) {
    if (hunt) return false;
    const free = v => v.hide ? !v.guest && !v.asked && !asleep(v) : mayStop(v) && !v.carry && !v.at && !v.asked && !v.foe;
    const kids = W.people().filter(v => v.kid && free(v) && v.c.vils.some(o => !o.kid)).sort(() => rand() - 0.5);
    for (const v of kids) {
      const all = haunts(v.c);
      if (all.length < 2) continue;
      const place = pick(all), d = doorOf(v.c), tries = [];
      // whoever looks tries what is nearest first, and then the next nearest to that: three places at most before the right one
      for (let from = d, rest = all.filter(p => p !== place); rest.length && tries.length < 3;) {
        rest.sort((a, b) => dist({ x: a.lx, y: a.ly }, from) - dist({ x: b.lx, y: b.ly }, from));
        const p = rest.shift();
        tries.push(p); from = { x: p.lx, y: p.ly };
      }
      if (force && tries.length > 2) tries.length = 2;
      tries.push(place);
      hunt = { kid: v, place, tries, seeker: null, found: null, there: false, t: 0, down: false, out: false, over: false, home: false, pact: { off: false } };
      huntDay = W.day();
      const h = hunt;
      v.asked = h.ask = { now: true, off: false, doing: 'off to ' + place.name, run: () => stayOut(v, h) };
      return true;
    }
    return false;
  }
  function updateHunt(dt) {
    const h = hunt, hr = W.hour();
    if (!h) {
      if (huntDay === W.day() || hr < 15 || hr > 16.1 || (huntT -= dt) > 0) return;
      huntT = 1.5;
      if (huntDue() && W.storm() < 0.3 && !rite && W.mid().to !== 0 && !W.sent('fireworks')) startHunt();
      return;
    }
    if (h.home && (!h.seeker || h.over)) { hunt = null; return; }      // both of them done with it
    // (called away to something else before they had set out: a few seconds is only the time it takes to get out of the door)
    if (!h.began && h.kid.asked !== h.ask && (h.lag = (h.lag || 0) + dt) > 6) { hunt = null; return; }
    // they have been gone a little while: somebody at home notices (a neighbour, if nobody at home can)
    if (h.there && !h.seeker && !h.found && h.t > 5) {
      const free = o => !o.kid && o.hide && !o.guest && !o.asked && !asleep(o), c = h.kid.c;
      // (whoever is indoors at home; failing that, one of the house who is out on nothing much; then a neighbour)
      const v = c.vils.find(free) || c.vils.find(o => !o.kid && !o.asked && mayStop(o) && !o.carry && !o.at) || (h.t > 14 && W.people().filter(o => free(o) && dist(o.c, c) < 220).sort((a, b) => dist(a.c, c) - dist(b.c, c))[0]);
      if (v) { h.seeker = v; v.asked = { now: true, off: false, doing: 'looking for ' + h.kid.name, run: () => seek(v, h) }; }
    }
  }
  // the child: off to wherever it is, and there until somebody comes
  function* stayOut(v, h) {
    const p = h.place, it = p.it;
    let mine = null;
    h.began = true; v.at = h;                              // (`at`: not to be called away by the sleigh on the way)
    try {
      if (!(yield* walk(v, p.fx, p.fy, it))) return;
      // (somebody else is up there, or on it: then they are waiting for a turn, which takes as long)
      if (p.ladder ? it.loft : p.swing && it.by) Object.assign(p, { y: p.fy, z: 0, pose: ['front', 2], doing: 'waiting for a turn ' + (p.ladder ? 'in the treehouse' : 'on the swing'), where: p.ladder ? 'under the treehouse' : 'by the swing', x: p.fx + (p.swing ? 9 : 0), ladder: false, swing: false });
      if (p.ladder) {
        it.loft = v; mine = 'loft';
        for (let t = 0; t < 1.4; t += v.dt) { if (it.dead) return; v.z = p.z * t / 1.4; pose(v, 'upback', 0); yield; }
      } else if (p.climb) {
        while (!toward(v, p.x, p.y, 7.5 * v.dt)) { if (it.dead) return; v.walking = true; walkPose(v, p.x - v.x, 0); yield; }
        v.walking = false;
      } else if (p.swing) { it.by = v; mine = 'by'; v.swing = 0; }
      h.there = true; v.doing = p.doing;
      while (!h.found && h.t < 150 && !it.dead && W.storm() < 0.5 && W.hour() < 20.4 && !(p.ladder && it.form !== 'treehouse')) {
        h.t += v.dt;
        v.x = p.x; v.y = p.y; v.z = p.z;
        if (p.face) v.dir = p.face.x < v.x ? -1 : 1;
        // (by the pond: now and then a boot on the ice, to see)
        if (p.name === 'the pond' && h.t % 7 > 6.2) pose(v, 'bend', 0); else pose(v, p.pose[0], p.pose[1]);
        yield;
      }
      if (!h.found) { if (!it.dead && W.storm() < 0.5) W.jot(3, v.name + ' was out ' + p.where + ' until all hours.'); return; }
      // found: a word for themselves, down from wherever they were, and home
      const you = h.found === 'you';
      if (!you) { W.speak(v, p.reply, 2.6, 0.9); yield* rest(v, 1.5, p.pose[0], p.pose[1]); }
      if (p.ladder) { v.x = p.fx; for (let t = 0; t < 1.2; t += v.dt) { if (it.dead) break; v.z = p.z * (1 - t / 1.2); pose(v, 'upback', 0); yield; } }
      else if (p.climb) { while (!toward(v, p.lx, p.ly - 2, 15 * v.dt)) { if (it.dead) break; v.walking = true; walkPose(v, p.lx - v.x, 1); yield; } v.walking = false; }
      v.z = 0; v.swing = null; h.down = true;
      if (mine) { it[mine] = null; mine = null; }
      v.doing = you ? 'running home' : 'going home with ' + h.found.name;
      if (you) {
        v.haste = 1.45;
        const d = doorOf(v.c);
        yield* walk(v, d.x, d.y);
      } else yield* alongside(v, h.found, h.pact);
      W.earn(1, v.x, v.y - 10);
    } finally { if (mine && it[mine] === v) it[mine] = null; v.swing = null; v.z = 0; v.haste = 0; v.walking = false; h.home = true; }
  }
  const CALLS = [n => n + '!', n => n + '? Supper!', () => 'Not here either.'];
  // whoever goes looking: round the places in turn, a look about and a call at each, until there they are
  function* seek(v, h) {
    const kid = h.kid, tried = [];
    h.out = true; v.haste = 1.2; v.at = h;                 // (`at`: nothing calls them away from this)
    const words = W.called(v) + ' is out looking for ' + kid.name + '.';
    if (W.seen('search')) { W.say(words, 5500); W.cue(v.x, v.y - 12, 6); } else W.moment('search', v.x, v.y - 16, words);
    // (a walk that stops the moment there is no more need of it)
    const go = function* (x, y, it) {
      const w = walk(v, x, y, it);
      let s;
      try { while (!(s = w.next()).done) { if (h.found || W.storm() > 0.5) return false; yield; } } finally { w.return(); }
      return s.value;
    };
    try {
      for (const p of h.tries) {
        v.doing = 'looking for ' + kid.name;
        if (!(yield* go(W.fitX(p.lx), W.fitY(p.ly), p.it))) { if (h.found || W.storm() > 0.5) break; continue; }
        if (p !== h.place || !h.there || h.home) {         // not here
          for (const dir of [1, -1]) { v.dir = dir; yield* rest(v, 0.7, 'side', 2); if (h.found) break; }
          if (h.found) break;
          W.speak(v, CALLS[Math.min(tried.length, CALLS.length - 1)](kid.name), 2.2); Snd.murmur(W.pan(v.x), v.who);
          tried.push(p.name);
          yield* rest(v, 1.5, 'up', 0);
          continue;
        }
        // there they are
        v.dir = kid.x < v.x ? -1 : 1;
        W.speak(v, 'There you are!', 2.4); Snd.murmur(W.pan(v.x), v.who);
        h.found = v;
        W.say(W.called(v) + ' has found ' + kid.name + ', ' + p.where + '.', 6000);
        W.cue(kid.x, kid.y - 12, 6);
        W.jot(5, kid.name + ' was late home. ' + v.name + ' went looking, and ' + (tried.length ? 'tried ' + (tried.length > 1 ? tried.slice(0, -1).join(', ') + ' and ' : '') + tried[tried.length - 1] + ' before ' + p.name : 'went straight to ' + p.name) + '.');
        did(v, 'went looking for ' + kid.name); did(kid, 'was found ' + p.where);
        for (let t = 0; t < 8 && !h.down && !h.home; t += v.dt) { pose(v, 'side', 2); yield; }
        v.haste = 0; v.doing = 'taking ' + kid.name + ' home';
        const d = doorOf(kid.c);
        if (yield* walk(v, d.x - 6, d.y + 2)) W.earn(3, v.x, v.y - 12);
        return;
      }
      if (h.found === 'you') {                             // you got there first, and they have seen who is coming up the lane
        v.dir = kid.x < v.x ? -1 : 1;
        yield* rest(v, 0.4, 'side', 2);
        W.speak(v, kid.name + '! There you are.', 2.6); Snd.murmur(W.pan(v.x), v.who);
        yield* rest(v, 2, 'up', 0);
        W.earn(2, v.x, v.y - 12);
      }
    } finally { h.pact.off = true; h.over = true; v.haste = 0; }
  }
  // (for whoever is out walking) the child being looked for, once they are wherever they went, and where they stand
  const lost = () => hunt && hunt.there && !hunt.found && !hunt.home ? { v: hunt.kid, x: hunt.place.gx, y: hunt.place.gy, where: hunt.place.where } : null;
  function foundByYou() {
    const h = hunt;
    if (!lost()) return null;
    h.found = 'you';
    W.jot(h.out ? 5 : 4, h.out ? h.kid.name + ' was late home, and came in while ' + h.seeker.name + ' was still out looking.' : h.kid.name + ' stayed out late ' + h.place.where + ', and was home before anybody went looking.');
    did(h.kid, 'stayed out late ' + h.place.where);
    return { v: h.kid, reply: h.place.reply, where: h.place.where };
  }

  /* Out walking, you have stood up the bottom of a snowman (`p`: the walker's pile, which is not an item). A child who
     is about comes over to see, with a hat for him; cheers each ball on; and when he is finished, puts the hat on. */
  function lendHat(p) {
    if (p.helper || p.dead || p.made || W.storm() > 0.5) return null;
    const free = v => v.kid && !v.asked && !asleep(v) && dist(v, p) < 220 && (v.hide ? !v.guest : mayStop(v) && !v.carry && !v.at && !v.foe);
    const v = W.people().filter(free).sort((a, b) => dist(a, p) - dist(b, p))[0];
    if (!v) return null;
    p.helper = v;
    v.asked = { now: true, off: false, doing: 'coming to see your snowman', run: () => snowHelp(v, p) };
    return v;
  }
  function* snowHelp(v, p) {
    v.carry = 'hat'; v.haste = 1.3;
    try {
      const side = v.x < p.x ? -1 : 1;
      if (!(yield* walk(v, W.fitX(p.x + side * 12), W.fitY(p.y + 2), p))) return;
      v.haste = 0; v.dir = -side; v.doing = 'helping with your snowman';
      W.speak(v, 'Can I help? I have a hat.', 3); Snd.murmur(W.pan(v.x), v.who);
      let n = p.n;
      for (let idle = 0; !p.made && !p.dead && idle < 100 && !asleep(v) && W.storm() < 0.5; idle += v.dt) {
        v.dir = p.x < v.x ? -1 : 1;
        if (p.n !== n) {                                   // another ball on: a cheer
          n = p.n; idle = 0;
          W.speak(v, 'Now his head!', 2.2, 0.3);
          for (let t = 0; t < 1.2; t += v.dt) { pose(v, 'up', 0); yield; }
        }
        pose(v, 'side', 2);
        yield;
      }
      const it = p.made;
      if (!it || it.dead) return;
      yield* rest(v, 0.7, 'up', 0);
      if (!(yield* walk(v, W.fitX(it.x + side * 6), it.y + 1, it))) return;
      v.dir = -side; v.carry = null;
      yield* rest(v, 0.9, 'up', 0);                      // up on tiptoe with it
      if (it.dead) return;
      W.hat(it);
      W.speak(v, pick(['There. Now he is somebody.', 'There! He looks grand.']), 2.8); Snd.murmur(W.pan(v.x), v.who);
      W.moment('hat', it.x, it.y - 16, v.name + ' has brought a hat for your snowman.', v);
      did(v, 'gave a snowman its hat');
      W.earn(2, v.x, v.y - 10);
      yield* rest(v, 2.2, 'side', 2);
    } finally { v.carry = null; v.haste = 0; if (p.helper === v) p.helper = null; }
  }

  /* the notice board: somebody knocks one in near the middle of the village, and after that whoever is passing pins up
     what the village is short of (src/main.js works out what, and W.pin puts it up) */
  let boarder = null;                                    // (one person's job: whoever has set out to do it)
  function* putUpBoard(v) {
    if (boarder) return;
    boarder = v;
    try { yield* putUp(v); } finally { if (boarder === v) boarder = null; }
  }
  function* putUp(v) {
    const cs = W.cabins(), s = !W.count('board') && W.siteSpot('board', cs.reduce((n, c) => n + c.x, 0) / cs.length, cs.reduce((n, c) => n + c.y, 0) / cs.length + 14, 140);
    if (!s) { nowhere.board = W.clock() + 120; return; }
    if (!(yield* walk(v, s.x - 8, s.y + 1))) return;
    if (!(yield* swing(v, 3, s, () => Snd.tap(W.pan(s.x))))) return;      // (the back of an axe will do for a mallet)
    const b = !W.count('board') && W.make('board', s.x, s.y);
    if (!b) return;
    W.say(v.name + ' has put up a notice board. Tap it to see what the village would like.', 8000);
    W.tell(6, '% put up the notice board.', v);
    W.earn(3, b.x, b.y - 16);
    yield* rest(v, 1.5, 'side', 2);
  }
  function* pinUp(v, b) {
    if (b.by || b.dead || !W.notice()) return;
    b.by = v; v.carry = 'paper';
    try {
      if (!(yield* walk(v, b.x - 8, b.y + 1, b))) return;
      v.dir = 1; v.carry = null; v.doing = 'pinning up a notice';
      yield* rest(v, 0.7, 'side', 2);
      yield* rest(v, 0.6, 'throw', 1);
      if (b.dead || !W.pin(b, v)) return;
      Snd.tap(W.pan(b.x));
      yield* rest(v, 1.4, 'side', 2);
      W.earn(1, v.x, v.y - 12);
    } finally { b.by = null; v.carry = null; }
  }
  /* midwinter (src/main.js keeps the count of days, and says where the tree goes): two days before, somebody goes for
     a tree and brings it in on a sled; anyone passing dresses it; and on the night everyone who is up goes to the far
     end of the village with a lantern, walks to the tree in a line, and stands round it while it is lit */
  let yuler = null;                                      // (one person's job: whoever has gone for the tree)
  // One of your own pines, if there are trees to spare: a grown one, out of anybody's yard, as near as there is.
  function yuleFir(s) {
    if (!W.mayFell() || W.trees().length < 8) return null;
    const cs = W.cabins();
    return W.trees().filter(o => o.type === 'pine' && o.form === 'grown' && !o.lights && !o.by && !o.fall && W.reach(o.x, o.y) && dist(o, s) < 340 && !cs.some(c => dist(o, c) < 90))
      .sort((a, b) => dist(a, s) - W.near(a, 'tree', 40) * 30 - dist(b, s) + W.near(b, 'tree', 40) * 30)[0] || null;
  }
  const drag = v => { const s = v.tow, l = Math.hypot(s.x - v.x, s.y - v.y); if (l > 7) { s.x += (v.x - s.x) * (l - 7) / l; s.y += (v.y - s.y) * (l - 7) / l; if (Math.abs(v.x - s.x) > 2) s.dir = v.x > s.x ? 1 : -1; } };
  function* fetchYule(v) {
    if (yuler || W.mid().tree) return;
    yuler = v;
    try {
      const s = W.yuleSpot();
      if (!s) { nowhere.yule = W.clock() + 120; return; }
      const tree = yuleFir(s);
      if (tree) {                                        // cut it, and take the whole of it: only the stump stays
        tree.by = v; v.carry = 'axe';
        try {
          const dir = tree.seed % 2 ? -1 : 1;
          if (!(yield* walk(v, tree.x - dir * 7, tree.y + 1, tree))) return;
          v.doing = 'cutting the midwinter tree';
          if (!(yield* swing(v, 7, tree, () => { Snd.chop(W.pan(tree.x)); W.shake(tree); W.chips(tree.x - dir * 2, tree.y - 3); })) || tree.dead) return;
          v.carry = null;
          W.topple(tree, dir);
          for (let t = 0; t < 4 && tree.fall && !tree.dead; t += v.dt) { pose(v, 'side', 2); yield; }
          if (tree.dead || tree.form !== 'felled') return;
          yield* bend(v, 1.2, tree);
          if (tree.dead || tree.form !== 'felled') return;
          W.setForm(tree, 'stump');
        } finally { tree.by = null; v.carry = null; }
      } else {                                           // or from the forest, out past the stakes
        const b = W.bounds(), out = [[b.x0 - 24, s.y], [b.x1 + 24, s.y], [s.x, b.y0 - 20], [s.x, b.y1 + 20]].map(([x, y]) => ({ x: W.fitX(x), y: W.fitY(y) })).sort((p, q) => dist(p, s) - dist(q, s))[0];
        v.carry = 'axe';
        if (!(yield* walk(v, out.x, out.y))) return;
        v.carry = null;
        yield* bend(v, 3.5);
      }
      v.doing = 'bringing in the midwinter tree';
      v.at = s; v.tow = { x: v.x - 6, y: v.y, dir: 1, load: true };      // (and with that in tow, the sleigh can go round without them)
      const back = walk(v, s.x - 9, s.y + 2);
      let step;
      try { while (!(step = back.next()).done) { drag(v); yield; } } finally { back.return(); }
      if (!step.value || W.mid().tree) return;
      v.tow = null; v.at = null;
      if (!(yield* swing(v, 3, s, () => Snd.tap(W.pan(s.x))))) return;
      const y = W.makeYule(s.x, s.y);
      if (!y) { nowhere.yule = W.clock() + 120; return; }
      W.say(v.name + ' has brought in a tree for midwinter.', 7000);
      W.tell(6, '% brought in the tree for midwinter.', v);
      W.earn(4, y.x, y.y - y.h - 4);
      if (yield* walk(v, y.x - 14, y.y + 8, y)) { v.dir = 1; yield* rest(v, 2, 'upback', 0); }      // a step back, to see that it is straight
    } finally { v.tow = null; v.at = null; v.carry = null; if (yuler === v) yuler = null; }
  }
  // A turn at dressing it: out with a box, something hung on either side, a step back to look. Six turns dress it.
  function* dressYule(v, tree) {
    if (!tree || tree.by || tree.dead || tree.form !== 'stood') return;
    tree.by = v; v.carry = 'box';
    try {
      const side = rand() < 0.5 ? -1 : 1, high = tree.uses > 2 && !v.kid;
      if (!(yield* walk(v, tree.x + side * 8, tree.y + 2, tree))) return;
      v.carry = null; v.dir = -side;
      for (let k = 0; k < 2; k++) {
        yield* rest(v, 0.9, high ? 'upback' : 'side', high ? 0 : 2);
        if (tree.dead || tree.form !== 'stood') return;
        Snd.bead(W.pan(tree.x), tree.uses + k);
        yield* rest(v, 0.4, 'side', 2);
      }
      W.dress(tree);
      W.earn(2, tree.x, tree.y - tree.h - 4);
      v.carry = 'box';
      if (yield* walk(v, tree.x + side * 15, tree.y + 8, tree)) { v.carry = null; v.dir = -side; yield* rest(v, 1.6, 'upback', 0); }
    } finally { tree.by = null; v.carry = null; }
  }
  function* takeDown(v, tree) {
    if (!tree || tree.by || tree.dead) return;
    tree.by = v;
    try {
      if (!(yield* walk(v, tree.x - 8, tree.y + 2, tree))) return;
      v.dir = 1;
      yield* rest(v, 1.2, 'upback', 0);
      yield* bend(v, 1.6, tree);
      if (tree.dead || !W.mid().down) return;
      W.takeYule(tree);
      v.carry = 'box';
      W.earn(2, v.x, v.y - 12);
    } finally { tree.by = null; }
  }

  // The night itself. `rite` is the whole of it, from the first lantern to the last carol: where everyone meets
  // (`from`, by the door of the house furthest from the tree), the way from there to the tree (`pts`, as anyone would
  // walk it, so along the paths), how far along it the head of the line has come, and who is in it. Its x and y are
  // where to look. Each person's part is the `midwinter` job; this keeps them in step.
  let rite = null;
  const GAP = 12, MUSTER = [[0, 0], [-9, 3], [9, 3], [-5, 8], [6, 9], [-15, 7], [15, 8], [0, 13], [-11, 13], [11, 14], [-20, 12], [20, 13], [-6, 18], [6, 19], [-16, 18], [16, 19], [0, 23], [-25, 17], [25, 18], [-11, 24], [11, 24]];
  const summoned = v => !!(rite && v.asked && v.asked.must);
  function startRite(tree) {
    const cs = W.cabins(), far = cs.filter(c => dist(c, tree) < 520).sort((a, b) => dist(b, tree) - dist(a, tree))[0] || cs[0], d = doorOf(far);
    const from = { x: W.fitX(d.x), y: W.fitY(d.y + 12) }, pts = [[from.x, from.y], ...W.routeTo(from, tree.x, tree.y + 10)], len = [0];
    for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const r = rite = { tree, from, pts, len, L: len[len.length - 1], head: 0, stage: 'muster', t: 0, all: [], line: [], ring: 0, lit: false, bar: 0, sing: 0, x: from.x, y: from.y, dead: false };
    // everybody who is up is asked: whoever is indoors comes out, whoever is only on the way somewhere turns round,
    // and whoever is in the middle of something comes when it is done (or goes straight to the tree, if that is late)
    for (const v of W.people()) if (!asleep(v) && !v.riding) v.asked = { now: true, must: true, get off() { return r.dead; }, doing: 'off to the midwinter tree', run: () => midwinter(v) };
    W.riteBegan(r);
  }
  function endRite(r) {
    r.dead = true;
    if (rite === r) rite = null;
    for (const v of W.people()) if (v.asked && v.asked.must) v.asked = null;
    W.midOver(r.lit);
  }
  // a point `s` along the way, and which way the way is going there
  function along(r, s) {
    let i = 1;
    while (i < r.len.length - 1 && r.len[i] < s) i++;
    const a = r.pts[i - 1], b = r.pts[i], l = r.len[i] - r.len[i - 1] || 1, u = clamp01((s - r.len[i - 1]) / l);
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, b[0] - a[0], b[1] - a[1]];
  }
  const clamp01 = u => Math.max(0, Math.min(1, u));
  function updateRite(dt) {
    if (!rite) {
      const M = W.mid(), h = W.hour();
      if (M.to === 0 && !M.held && M.tree && !M.tree.dead && h > 17.3 && h < 19.3 && W.storm() < 0.5 && W.people().filter(v => !asleep(v)).length > 2) startRite(M.tree);
      return;
    }
    const r = rite, here = r.all.filter(v => v.rite === r);
    r.t += dt;
    if (r.tree.dead || W.storm() > 0.85) { endRite(r); return; }
    if (r.stage === 'muster') {                          // off once everyone who is coming has come, or it has been long enough
      const ready = here.filter(v => v.there), due = W.people().filter(v => !asleep(v) && (v.rite === r || summoned(v))).length;
      if (r.t > 60 && ready.length < 2) { endRite(r); return; }
      if (ready.length > 1 && (ready.length >= due || r.t > 44)) {
        const cs = W.cabins();                           // the lamplighter in front, with the pole; then house by house
        r.line = ready.sort((a, b) => (b.trade === 'lamplighter') - (a.trade === 'lamplighter') || cs.indexOf(a.c) - cs.indexOf(b.c) || a.kid - b.kid);
        r.stage = 'walk'; r.t = 0;
      }
    } else if (r.stage === 'walk') {
      const [x, y] = along(r, Math.min(r.L, r.head));
      r.head += W.pace(x, y) * 0.8 * dt;
      r.x = x; r.y = y;
      if (r.head > 30) W.moment('midwinter', x, y - 18, 'Midwinter. The whole village is out with lanterns.');
      if (r.line.every(v => v.rite !== r || v.ringed) || r.t > 140) { r.stage = 'ring'; r.t = 0; r.x = r.tree.x; r.y = r.tree.y - 6; }
    } else {
      if (!r.lit && r.t > 2.2) { r.lit = true; W.lightYule(r.tree, here.length); }
      if (r.lit && r.t > 4.5 && r.bar < 8 && r.t > 4.5 + r.bar * 1.957) { r.sing = 1; Snd.sing(r.bar++, W.pan(r.tree.x), Math.min(7, here.length)); }      // eight bars of the tune the scene has been humming all along
      if (r.t > 4.5 + 8 * 1.957 + 2.5 || !here.length) { for (const v of here) v.sung = r; endRite(r); }
    }
  }
  // somewhere to stand round the tree: an arc in front of it, as the scene is seen, a row at a time
  function ringPlace(r) {
    const t = r.tree;
    for (let n = 0; n < 60; n++) {
      const k = r.ring++, row = Math.floor(k / 9), i = (k * 5) % 9, a = Math.PI * (0.04 + 0.92 * (i + 0.5) / 9), R = 16 + row * 9 + (i % 2) * 4;
      const x = W.fitX(Math.round(t.x + Math.cos(a) * R * 1.5)), y = W.fitY(Math.round(t.y + 5 + Math.sin(a) * R * 0.62));
      if (!W.blocked(x, y) && !W.onIce(x, y) && W.reach(x, y)) return { x, y };
    }
    return { x: t.x, y: W.fitY(t.y + 30) };
  }
  function* midwinter(v) {
    const r = rite;
    if (!r || r.dead || v.rite === r) return;
    r.all.push(v); v.rite = r;
    const light = v.trade === 'lamplighter' ? 'pole' : 'lantern';
    v.carry = light;
    try {
      if (r.stage === 'muster') {
        const [px, py] = MUSTER[(r.all.length - 1) % MUSTER.length];
        if (!(yield* walk(v, W.fitX(r.from.x + px), W.fitY(r.from.y + py))) || r.dead) return;
        v.there = true;
        while (r.stage === 'muster' && !r.dead) { lookAt(v, r.tree); pose(v, 'side', 2); yield; }
      }
      // In line: each a few steps behind the one in front. Whoever comes late falls in at the back, unless the head
      // of the line is nearly there, and then they go straight to the tree. `at` is how far along the way they are.
      let i = r.line.indexOf(v), at = 0;
      if (i < 0 && r.stage === 'walk' && r.head < r.L * 0.7 && !r.dead) {
        i = r.line.push(v) - 1;
        at = Math.max(0, r.head - i * GAP);
        const [jx, jy] = along(r, at);
        if (!(yield* walk(v, jx, jy)) || r.dead) return;
      }
      while (i >= 0 && !r.dead && at < r.L - 0.5) {
        const s = Math.min(r.L, r.head - i * GAP), [tx, ty, hx, hy] = along(r, at), ox = v.x, oy = v.y, off = Math.hypot(tx - ox, ty - oy);
        if (s <= at && off < 1.5) { lookAt(v, { x: v.x + hx, y: 0 }); pose(v, 'side', 2); yield; continue; }      // waiting for the ones in front to move off
        if (off >= 1.5) toward(v, tx, ty, W.pace(ox, oy) * 1.5 * v.dt);      // onto the way
        else { at = Math.min(s, at + W.pace(ox, oy) * 1.5 * v.dt); const p = along(r, at); v.x = p[0]; v.y = p[1]; }
        W.tread(v, ox, oy);
        walkPose(v, off >= 1.5 ? tx - ox : hx, off >= 1.5 ? ty - oy : hy);
        yield;
      }
      if (r.dead) return;
      const spot = ringPlace(r);                         // and round the tree (which is where anyone very late comes straight to)
      const there = yield* walk(v, spot.x, spot.y, r.tree);
      v.ringed = true;
      if (!there) return;
      const side = Math.abs(v.x - r.tree.x) > 13 && v.y < r.tree.y + 9;
      while (!r.dead) {
        lookAt(v, r.tree);
        const up = r.lit && r.t < 4.2 && (v.kid || (v.who + Math.floor(r.t * 3)) % 3 === 0);      // it is lit: arms in the air
        pose(v, up ? 'upback' : side ? 'side' : 'back', up ? 0 : 2);
        if (r.sing && rand() < v.dt * 0.4) W.note(v.x, v.y - (v.kid ? 12 : 15));
        yield;
      }
      if (v.sung === r) { W.earn(5, v.x, v.y - 12); did(v, 'carried a lantern to the midwinter tree'); }
    } finally { v.rite = null; v.there = false; v.ringed = false; v.sung = null; v.carry = null; v.walking = false; }
  }

  // Fireworks, sent for at the board: out to where there is a view of them, and stay until the last one.
  function* fireWatch(v) {
    const f = W.fireworks();
    if (!f) return;
    const a = 0.45 + rand() * 2.25, r = 30 + rand() * 44;      // in front of where they go up, as the scene is seen
    if (!(yield* walk(v, W.fitX(f.x + Math.cos(a) * r), W.fitY(f.y + 10 + Math.sin(a) * r * 0.55)))) return;
    for (let t = 0; W.fireworks() && t < 120; t += v.dt) { pose(v, v.kid && Math.floor(W.clock() * 1.5 + v.who) % 4 === 0 ? 'upback' : 'back', 2); yield; }
    W.earn(3, v.x, v.y - 12);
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
      if (!o.hide && dist(v, o) < 16) {
        enjoyed(v, 'stroll', true); enjoyed(o, 'stroll', true);
      }
      W.moment('together', v.x, v.y - 14, v.name + ' and ' + o.name + ' are out for a walk.', [v, o]);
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
        if (k === 1) W.moment('sled', kid.x, kid.y - 12, kid.name + ' is out on the sled.', kid);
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
    // Leave the last place open until the second call if the walker is at
    // the stop. Once aboard, everyone else can take the remaining seats.
    const me = W.walker(), waiting = call.asked === 1 && me && dist(me,call.stop) < 80;
    for (const v of free) {
      if (waiting && call.seats.filter(Boolean).length >= 2) break;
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
      W.moment('bathe', v.x, v.y - 10, 'Warm water, cold air.', v);
      for (let t = 18 + rand() * 18, c = 4 + rand() * 5; t > 0 && !p.dead && !asleep(v); t -= v.dt) {
        pose(v, 'bath', 0);
        if ((c -= v.dt) < 0 && k) { c = 7 + rand() * 8; v.bubble = 1.8; Snd.murmur(W.pan(v.x), v.who); }
        yield;
      }
      for (let t = 0; t < 1; t = Math.min(1, t + v.dt / 1.3)) { if (p.dead) return; v.x = tx + (fx - tx) * t; v.y = ty + (fy - ty) * t; pose(v, 'bath', 0); yield; }
      p.uses++; p.idle = 0;
      enjoyed(v, 'spring', k > 0 || togetherAt(v, p), W.snowing() > .6 ? .25 : 0);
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
    if (o.foe || v.foe || !o.game || o.hide) return;
    v.foe = o; o.foe = v;
    const round = v.round = o.round = new Map([[v, 0], [o, 0]]);
    try {
      const fort = W.items().find(i => i.type === 'fort' && i.form !== 'ruin' && dist(i, o) < 110 && !W.people().some(p => p.inFort === i));
      if (fort) v.inFort = fort;                         // from behind the wall, if there is one
      if (!(yield* walk(v, fort ? fort.x + (rand() - 0.5) * 8 : W.fitX(o.x + (v.x < o.x ? -34 : 34)), fort ? fort.y - 5 : W.fitY(o.y)))) return;
      if (v.me[7]?.[2] === o.who) W.speak(v, 'Another round, ' + o.name + '?', 2);
      yield* brawl(v, o, 6);
      if (round.get(v) + round.get(o) > 0 && !o.hide && o.foe === v) {
        const close = Math.abs(round.get(v) - round.get(o)) <= 1;
        meet(v, o, close ? 1 : .6);
        for (const kid of [v, o]) enjoyed(kid, 'snow', true, close ? .1 : round.get(kid) ? -.2 : -.75);
        if (close) W.speak(o, 'Best of three?', 2.2);
      }
      W.earn(3, v.x, v.y - 12);
    } finally {
      v.round = v.foe = v.inFort = null;
      if (o.foe === v) o.round = o.foe = null;
    }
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
      // A raised mitten can draw an early dodge. Sometimes it's a bluff.
      if (!v.inFort && rand() < (o.pose === 'throw' && !o.frame ? .85 : .3)) {
        const x = W.fitX(v.x + (rand() - 0.5) * 16), y = W.fitY(v.y + (rand() - 0.5) * 18);
        if (!W.blocked(x, y)) yield* walk(v, x, y);
      }
      yield* bend(v, 0.35 + rand() * 0.5, o);
      lookAt(v, o);
      const feint = rand() < feintChance(v.me);
      if (feint) {
        yield* rest(v, .42, 'throw', 0);
        yield* rest(v, .28, 'side', 2);
      }
      yield* rest(v, .24, 'throw', 0);
      if (v.foe !== o || o.hide) break;
      toss(v, o, 2 + rand() * 12, feint);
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
    if (!o || o.by || o.dead) return;
    o.by = v;
    try {
      if (!(yield* walk(v, o.x + 5, o.y + 3, o))) return;
      for (let t = 0; t < 9; t += v.dt) {
        if (o.dead) return;
        const a = Math.sin(t * 2.4) * Math.min(1, t / 2) * Math.min(1, (9 - t) / 2);
        v.swing = a;                                     // the same stroke drives the ropes and rider in Walk
        v.x = o.x + 5 + a * 4; v.y = o.y + 1; v.z = 3 + Math.abs(a) * 2; v.dir = a < 0 ? -1 : 1;
        pose(v, 'sit', 0); yield;
      }
      v.z = 0;
      enjoyed(v, 'swing', !!o.loft);
      W.earn(3, v.x, v.y - 12);
    } finally { o.by = null; v.swing = null; v.z = 0; }
  }
  function* sweepSnow(v, secs, plunge = false) {
    for (let t = 0; t < secs; t += v.dt) {
      if (plunge) v.dir = Math.floor(t / .45) % 2 ? -1 : 1;
      pose(v, 'lie', 0, .5-.5*Math.cos(t*Math.PI/.45));
      if (plunge && rand() < v.dt * 9) W.burst(v.x + (rand() - .5) * 8, v.y, 1);
      yield;
    }
  }
  function* angel(v) {
    const d = doorOf(v.c), x = W.fitX(d.x + (rand() - 0.5) * 110), y = W.fitY(d.y + 16 + rand() * 34);
    if (W.onPath(x, y, 8) || W.onIce(x, y) || !(yield* walk(v, x, y))) return;
    yield* sweepSnow(v,3.6);
    W.mark('angel', v.x, v.y - 3);
    enjoyed(v, 'angel', false, W.snowing() > .25 ? .3 : 0);
    W.moment('angel', v.x, v.y - 10, 'Someone has made a snow angel.', v);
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
    W.moment('build', s.x, s.y - 14, 'A snowman. Not one of yours.', v); did(v, 'built a snowman');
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
  function toss(a, b, wide = 8, feint) {
    Snd.toss(W.pan(a.x));
    if (b.walker) b.returnTo = { child: a, until: W.clock()+5 };
    balls.push({ from: a, feint, round: a.round, x0: a.x, y0: a.y - 6, x1: b.x + (rand() - 0.5) * wide, y1: b.y - 4 + (rand() - 0.5) * wide / 2, to: b, t: 0, dur: 0.35 + Math.hypot(b.x - a.x, b.y - a.y) / 90 });
  }

  /* ---------- dogs: at their person's heels, or asleep by the step ---------- */
  // A little stillness under a mitten before the dog bolts away again.
  function petted(o, dt, sprite) {
    if (!(o.pet > 0)) return false;
    o.pet -= dt;
    const me = W.walker();
    if (!me || o.hide || dist(me,o) > 18) { o.pet = 0; return false; }
    o.dir = me.x < o.x ? -1 : 1;
    o.img = sprite(o.kind, 'sit', o.dir);
    o.ay = 6;
    return true;
  }
  function updateDog(d, dt) {
    if (petted(d,dt,dogSprite)) return;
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
    if (petted(k,dt,catSprite)) return;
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
    if (!k.goal) {
      const tb = k.state === 'prowl' && rand() < 0.5 ? W.tables().find(f => Math.hypot(f.x - door.x, f.y - door.y) < 150) : null;      // the bird table, for choice
      k.goal = k.state === 'pile' && p ? [p.x + 4, p.y + 1] : k.state === 'step' ? [door.x - 13, door.y + 1] : tb ? [tb.x + (door.x < tb.x ? -6 : 6), tb.y + 2] : [W.fitX(door.x + (rand() - 0.5) * 130), W.fitY(door.y + 12 + rand() * 40)];
    }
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

  /* ---------- a word with whoever stops by them ---------- */
  // What somebody says comes a few words at a time, a turn for each touch: hello, then what they are about, then
  // something of the day or of their calling, then goodbye. A minute without a word and it begins again. `ask` is your
  // half of it, for when you are down there to say it (walking, in the 3D view).
  const ABOUT = [
    [/looking for/, ['Have you seen a child about?', 'Not home, and nearly dark.']], [/kettle|thawing|bucket/, ['The well froze in the night.', 'Mind the steam.']],
    [/waiting for you/, ['Come on! Up here!']], [/racing you/, ['Last one up is a snowman!']], [/your snowman/, ['He wants a hat. I have one.']],
    [/watching the ice|top of the hill|treehouse|swing|holding the fort|with the animals/, ['Is it late?', 'I am not cold.']],
    [/well|water/, ['Water first.', 'Mind the pail.']], [/firewood|felling|splitting/, ['Wood for the fire.', 'It burns quicker than it grows.']],
    [/bakery|bread/, ['Bread, while it is warm.', 'You can smell it from here.']], [/the hill|sled/, ['The hill is fast today.', 'Race you down!']],
    [/skat|hockey|lacing/, ['The ice is holding.', 'Watch this.']], [/snowman/, ['He wants a hat.']], [/animals/, ['They will not feed themselves.']],
    [/bird/, ['Seed for the small birds.']], [/lamps|lantern/, ['The lamps want lighting.']], [/midwinter/, ['For midwinter.']], [/digging/, ['It all came down in the night.']],
    [/stroll|some air|walk together/, ['Just out for the air.', 'Nowhere, slowly.']], [/fire/, ['Come and get warm.']], [/home/, ['Home, before my feet go.']],
    [/notice/, ['Have you read the board?']], [/smith/, ['Listen to that hammer.']], [/spring|sauna|cooling/, ['Hot, then cold. Try it.']], [/wish/, ['I am not telling.']],
    [/sky|fireworks/, ['Look up.']], [/carol/, ['We only know the one tune.']], [/market/, ['It is market day.']], [/inn/, ['A warm seat at the inn.']], [/dance/, ['There is a dance tonight.']]
  ];
  const CALLED_TO = { baker: 'I bake. Up at five, every day.', smith: 'I am the smith. Mind the sparks.', storekeeper: 'I keep the store.', innkeeper: 'I keep the inn. Come by.', lamplighter: 'I light the lamps, at dusk.' };
  function words(v) {
    const at = W.clock(), h = W.hour();
    if (at - (v.spoke ?? -999) > 60) v.turn = 0;
    v.spoke = at;
    const turn = v.turn || 0;
    v.turn = (turn + 1) % 4;
    if (turn === 0) {
      v.met = (v.met || 0) + 1;
      return { turn, ask: 'Hello!', say: v.met > 1 ? (v.kid ? 'You again!' : 'Hello again.') : v.kid ? 'Hi!' : h < 11.5 ? 'Morning.' : h < 17 ? 'Afternoon.' : 'Evening.' };
    }
    if (turn === 1) {
      const doing = v.doing || 'out for some air', fit = ABOUT.find(([re]) => re.test(doing));
      const plain = doing[0].toUpperCase() + doing.slice(1) + '.';
      return { turn, ask: v.kid ? 'What are you doing?' : 'Where are you off to?', say: fit && rand() < 0.5 ? pick(fit[1]) : plain };
    }
    if (turn === 2) {
      const mid = W.mid().to;
      if (W.storm() > 0.5) return { turn, ask: 'Some weather!', say: 'No day to be out.' };
      const pattern = v.me[9];
      if (pattern && v.met % 2 === 0) return { turn, ask: 'What are you making?', say: pattern.to != null ?
        'Two stars for ' + NAMES[pattern.to % NAMES.length] + '. Look up!' : 'Paper stars. In ' + NAMES[pattern.from % NAMES.length] + '’s colours.' };
      const pal = friend(v);
      if (pal && v.met % 2 === 0) return { turn, ask: 'Who lives nearby?', say: 'My friend ' + pal.name + '. We look in on each other.' };
      if (mid >= 0 && mid <= 3 && rand() < 0.6) return { turn, ask: 'Is it midwinter yet?', say: mid === 0 ? 'Tonight! Bring a lantern.' : mid === 1 ? 'Tomorrow night.' : mid + ' more days.' };
      if (v.me[8] && v.met % 2 === 1) return { turn, ask: 'Do you skate?', say: NAMES[v.me[8].teacher % NAMES.length] + ' taught me a turn. I still hum the tune.' };
      const love = favourite(v);
      if (love && (v.met || 1) % 2) {
        const elder = example(v, love), [what, line] = pleasures[love];
        return { turn, ask: 'Your favourite thing here?', say: elder ? 'I love ' + what + '. So does ' + elder.name + '!' : line };
      }
      if (v.trade && CALLED_TO[v.trade] && rand() < 0.7) return { turn, ask: 'What do you do?', say: CALLED_TO[v.trade] };
      if (W.snowing() > 0.3) return { turn, ask: 'It is snowing!', say: pick(['More on the way.', 'The paths will want digging.']) };
      if (v.kid) {
        // out walking, with a hill in reach and nothing they have to be doing: they mean it, and are off (see `sledding`)
        const hl = W.walker() && h > 7.5 && h < 17 && v.walking && !v.carry && !v.at && !v.asked && !v.foe && W.items().filter(i => i.type === 'hill' && dist(i, v) < 330).sort((a, b) => dist(a, v) - dist(b, v))[0];
        if (hl && rand() < 0.8) { v.asked = { now: true, off: false, doing: 'racing you to the hill', run: () => hillWith(v, hl) }; return { turn, ask: 'Want to play?', say: 'Race you to the hill!' }; }
        return { turn, ask: 'Want to play?', say: pick(['Bet you cannot catch me.', 'Can you make a snowman?', W.count('hill') ? 'The hill is the best thing here.' : 'I wish we had a hill.']) };
      }
      if (h > 18.4 || h < 6.2) return { turn, ask: 'It is late!', say: pick(['Mind the dark.', 'The lamps help.']) };
      return { turn, ask: 'Cold today!', say: pick(['Cold enough.', 'Good snow, though.', 'It will freeze tonight.']) };
    }
    return { turn, ask: 'Bye!', say: v.kid ? 'Bye!' : pick(['Mind how you go.', 'I must get on.']) };
  }
  // might they stop a moment, if you came by? (not with their hands full, in a hurry, or in the middle of something)
  const mayStop = v => !v.hide && v.walking && !(v.greet > 0) && !(v.gaze > 0) && !v.rite && !v.riding && !v.sled && !v.ski && !v.tow && !v.haste && v.held !== 'log' && !v.bath && !v.ice && !(v.wait > 0);

  /* ---------- each frame ---------- */
  function update(dt) {
    const all = W.people();
    updateRite(dt);
    updateHunt(dt);
    for (const v of all) {
      v.dt = dt;
      if (v.bubble > 0) v.bubble -= dt;
      if (v.steam > 0) { v.steam -= dt; if (!v.hide && rand() < dt * 5) W.steam(v.x + (rand() - 0.5) * 3, v.y - 12); }
      // touched: whatever they were doing waits while they look up and wave (or, being seven, throw something)
      if (v.greet > 0 && !v.hide) {
        v.greet -= dt;
        if (v.bath || v.ice || v.riding || (v.chat && v.swing != null)) v.gen.next();
        else if (v.lob && v.greet > 1.1) pose(v, 'bend', 0);
        else if (v.lob) {                                  // (at whoever is out walking, if you are down there; else at you, up here)
          if (!v.thrown && (!v.chat || v.greet <= .8)) { v.thrown = true; const m = W.walker(); if (m) { lookAt(v, m); toss(v, m, 4); } else W.atYou(v); }
          pose(v, 'throw', v.greet > 0.8 ? 0 : 1);
        } else if (v.chat && !(v.waves > 0)) {             // a word with somebody: stood facing them
          const dx = v.chat.x - v.x, dy = (v.chat.y - v.y) * 2;
          if (Math.abs(dy) > Math.abs(dx) * 1.1) pose(v, dy < 0 ? 'back' : 'front', 2); else { v.dir = dx < 0 ? -1 : 1; pose(v, 'side', 2); }
        } else { v.waves -= dt; pose(v, Math.floor(W.clock() * 5) % 2 ? 'up' : 'front', Math.floor(W.clock() * 5) % 2 ? 0 : 2); }
        continue;
      }
      // new lights overhead: whatever they were on the way to waits while they look. A child points.
      if (v.gaze > 0 && !v.hide && v.walking) {
        v.gaze -= dt;
        const dx = v.gazeAt.x - v.x, up = v.y - v.gazeAt.y > 3 && Math.abs(dx) < 30;
        if (up) pose(v, v.kid && v.gaze > 1 && v.gaze < 1.8 ? 'upback' : 'back', 2); else { v.dir = dx < 0 ? -1 : 1; pose(v, 'side', 2); }
        continue;
      }
      v.gaze = 0;
      v.gen.next();
    }
    for (const c of W.cabins()) { if (c.dog) updateDog(c.dog, dt); if (c.cat) updateCat(c.cat, dt); updateWindows(c, dt); }
    dancing = updateDance(dt);
    // two people who pass close by stop for a word
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j];
      if (!a.walking || !b.walking || a.kid || b.kid || a.wait > 0 || b.wait > 0 || a.held === 'log' || b.held === 'log' || Math.hypot(a.x - b.x, a.y - b.y) > 11) continue;
      const key = Math.min(a.who, b.who) + '|' + Math.max(a.who, b.who), at = W.clock();
      if (at - (recent.get(key) ?? -99) < 75) continue;
      recent.set(key, at);
      meet(a, b, .6);
      a.wait = b.wait = 3.4; a.bubble = 1.5; b.talk = 1.6;
      lookAt(a, b); lookAt(b, a);
      Snd.murmur(W.pan(a.x), a.who);
      W.moment('chat', a.x, a.y - 16, a.name + ' and ' + b.name + ' have stopped to talk.', [a, b]);
    }
    for (const v of all) if (v.talk > 0) { v.talk -= dt; if (v.talk <= 0) { v.bubble = 1.6; Snd.murmur(W.pan(v.x), v.who); } }
    for (let i = balls.length - 1; i >= 0; i--) {
      const b = balls[i];
      b.t += dt / b.dur;
      if (b.t < 1) continue;
      W.burst(b.x1, b.y1 + 3, 5); Snd.plop(W.pan(b.x1));
      const hit = Math.abs(b.to.x - b.x1) < 4 && Math.abs(b.to.y - 4 - b.y1) < 5;
      if (b.to.foe && hit) b.to.hit = 1;
      if (b.feint !== undefined && b.round && b.to.round === b.round && b.from.round === b.round) {
        landed(b.from.me, b.to.who, b.feint, hit);
        if (hit) b.round.set(b.from, b.round.get(b.from) + 1);
        W.touched();
      }
      balls.splice(i, 1);
    }
  }

  // For the test drivers: have somebody who is indoors and awake go out and do one particular thing, if there is the
  // thing to do it with. Says who went, or null.
  function send(what) {
    const items = W.items(), of = (t, f) => items.find(i => i.type === t && (!f || f.includes(i.form))), pond = W.ponds().find(p => p.form === 'hockey'), inn = of('inn', ['built']);
    const JOBS = {
      swing: [1, 'on the swing', v => swingRide(v, of('oak', ['swing','treehouse']))],
      bread: [0, 'off to the bakery', v => errand(v, of('bakery'), 'loaf')], store: [0, 'off to the store', v => errand(v, of('store'), 'parcel')], smith: [1, 'off to watch the smith', v => gawp(v, of('smithy'))],
      open: [0, 'off to open up', v => tend(v, W.works().find(w => SHOPS.includes(w.type) && w.form === 'built' && !w.keeper && W.hour() > HOURS[w.type][0] && W.hour() < HOURS[w.type][1] - 0.6))], market: [0, 'off to the market', v => marketing(v, of('square'))], sit: [0, 'off to sit in the square', v => sitOut(v, of('square'))],
      ski: [0, 'out skiing', v => ski(v)], hill: [1, 'off to the hill', v => sledding(v, of('hill'))], lamps: [0, 'lighting the lamps', v => lampRound(v)],
      water: [0, 'off to the well', v => fetchWater(v, of('well'))], table: [0, 'off to fill the bird table', v => fillTable(v, of('feeder', ['bare', 'stocked', 'busy']))],
      inn: [0, 'off to the inn', v => tavern(v, inn)], hockey: [1, 'playing hockey', v => hockey(v, pond)], loft: [1, 'up in the treehouse', v => loft(v, of('oak', ['treehouse']))],
      wish: [1, 'making a wish', v => wish(v, of('well', ['wishing']))], skate: [0, 'out skating', v => skate(v, W.ponds()[0])],
      yule: [0, 'going for the midwinter tree', v => fetchYule(v)], dress: [0, 'dressing the midwinter tree', v => dressYule(v, of('yule'))], undress: [0, 'taking down the midwinter tree', v => takeDown(v, of('yule'))],
      board: [0, 'putting up a notice board', v => putUpBoard(v)], pin: [0, 'pinning up a notice', v => pinUp(v, of('board'))], read: [0, 'reading the notices', v => visit(v, of('board'), 8, 1)],
      lights: [0, 'off to look at the new lights', v => tellLights(v)], race: [1, 'racing you to the hill', v => hillWith(v, of('hill'))]
    }[what];
    if (what === 'lost') return startHunt(true) ? hunt.kid.name : null;      // (a child wanders off, wherever the clock stands)
    if (what === 'candle') {
      for (const p of W.ponds()) for (const v of W.people()) if (atHome(v) && W.candles.plan(v,p)) {
        v.asked={doing:'off to the pond',run:()=>lantern(v,p)};
        return v.name;
      }
      return null;
    }
    if (what === 'stars') {
      for (const v of W.people()) {
        const gift = atHome(v) && starGift(W, v);
        if (!gift) continue;
        v.asked = { doing: 'taking paper stars to ' + gift.pal.name, run: () => giveStars(v, gift) };
        return v.name;
      }
      return null;
    }
    if (what === 'decorate') {
      for (const v of W.people()) {
        const o = atHome(v) && friend(v);
        if (!o || !plans(v, o)) continue;
        v.asked = { doing: 'putting up lights with ' + o.name, run: () => dressTogether(v, o) };
        return v.name;
      }
      return null;
    }
    if (what === 'lesson') {
      for (const p of W.ponds()) {
        const v = W.people().find(o => o.hide && !o.guest && !o.asked && pupilFor(o, p));
        if (!v) continue;
        v.asked = { doing: 'giving a skating lesson', run: () => teach(v, p) };
        return v.name;
      }
      return null;
    }
    const v = JOBS && W.people().find(o => o.hide && !o.guest && !o.asked && !asleep(o) && !!o.kid === !!JOBS[0]);
    if (!v) return null;
    v.asked = { off: false, doing: JOBS[1], run: () => JOBS[2](v) };
    return v.name;
  }

  // the evening waits for midwinter, for carol singers, for a dance, and for whoever is out looking for a child
  return { update, settle, leave, balls, toss, doorOf, asleep, knock, sleighCall, send, words, mayStop, notice, feedTime, danceNight, did, past, rite: () => rite,
    lost, foundByYou, lendHat,
    hunt: () => hunt && { kid: hunt.kid.name, place: hunt.place.name, tries: hunt.tries.map(p => p.name), seeker: hunt.seeker ? hunt.seeker.name : null, there: hunt.there, out: hunt.out, found: hunt.found ? hunt.found.name || 'you' : null, down: hunt.down, home: hunt.home, over: hunt.over, t: +hunt.t.toFixed(1), at: [Math.round(hunt.kid.x), Math.round(hunt.kid.y)], ground: [hunt.place.gx, hunt.place.gy] },
    slow: () => rite ? (rite.stage === 'muster' ? 0.02 : 0.011) : hunt && hunt.out && !hunt.over ? 0.02 : carol && W.hour() > 17 ? 0.035 : dancing && W.hour() > 17 ? 0.022 : 0 };
}
