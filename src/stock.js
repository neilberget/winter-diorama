// The animals that come to live in a barn, once the village has built one (the barn itself is in src/works.js, and
// the people who build it and feed them are in src/folk.js).
//
// Nobody places them and nobody owns them. They turn up over the barn's first couple of days, a kind at a time, walking
// in from the edge of your land: hens and a cock, three sheep, a goat, a cow, a donkey. By day they mill about the yard
// in front of the doors, each in its own way; when hay is forked out they gather round it; at dusk, and in a blizzard,
// they take themselves indoors. The goat will stand on a boulder if there is one near.
//
// Nothing about them is saved. Who has come follows from how long the barn has stood (its `age`), and where each one
// is follows from the hour, so a reload finds them where they would have been.
//
// G is the game's side of things, passed in by main.js.
import { hash2 } from './util.js';
import { stock as pic, hay as hayPic } from './sprites.js';
import { Snd } from './audio.js';

const BASE = { z: 0, imgF: null, small: true, sh: true, box: null, born: -9 };
// Who comes, in order: [kind, which one of its kind, how many seconds the barn must have stood].
const ROLL = [['hen', 0, 12], ['hen', 1, 12], ['hen', 2, 12], ['sheep', 0, 100], ['sheep', 1, 100], ['sheep', 2, 100], ['goat', 0, 210], ['cow', 0, 330], ['donkey', 0, 460]];
// (and as the village's diary has it)
const WAS = { hen: 'Hens came to the barn, and a cock with them.', sheep: 'Three sheep came to the barn.', goat: 'A goat came to live at the barn.', cow: 'A cow came to the barn.', donkey: 'A donkey came to the barn.' };
const CAME = { hen: 'Hens have found the barn, and a cock with them.', sheep: 'Three sheep are on their way to the barn.', goat: 'A goat has come to live at the barn.', cow: 'A cow has come to the barn.', donkey: 'A donkey has come to the barn.' };
// sp: walking pace. gait: steps a second. out, home: the hours it keeps. wear: how much it packs the snow.
// shade: half the width of the dark under it. yard: how far from the doors it strays, across and down. room: how
// close it stands to the hay.
const KIND = {
  hen:    { sp: 7, gait: 9,   out: 8.2, home: 16.1, wear: 0.03, shade: 1, yard: [30, 8, 12], room: 6 },
  sheep:  { sp: 5, gait: 4,   out: 7.7, home: 16.9, wear: 0.1,  shade: 4, yard: [52, 15, 24], room: 10 },
  goat:   { sp: 7, gait: 5,   out: 7.8, home: 17,   wear: 0.1,  shade: 4, yard: [58, 17, 24], room: 10 },
  cow:    { sp: 4, gait: 3,   out: 8.4, home: 16.6, wear: 0.16, shade: 6, yard: [48, 13, 26], room: 14 },
  donkey: { sp: 5, gait: 3.5, out: 8,   home: 16.8, wear: 0.14, shade: 5, yard: [54, 15, 26], room: 13 }
};

// Where each stands at the hay, in turn: [how far to one side, as so many of its `room`, and how far up or down the screen].
const PLACES = [[-1, 0], [1, 0], [-0.8, -6], [0.8, -6], [-0.8, 6], [0.8, 6]];

export function makeStock(G) {
  const rand = Math.random;
  let callT = 20, wasHour = 99;

  const barns = () => G.works().filter(b => b.type === 'barn' && b.form === 'built');
  const doorOf = b => ({ x: b.x + b.stand[0], y: b.y + b.stand[1] });
  function draw(a, pose) {
    a.img = pic(a.kind, a.n, pose, a.dir);
    a.ax = a.img.width >> 1; a.ay = a.img.height;
  }
  // Somewhere in the yard for this one to wander to: in front of the doors, on open snow. Sheep keep together.
  function spot(a, b) {
    const [rx, ry, down] = KIND[a.kind].yard, mate = a.kind === 'sheep' && rand() < 0.6 && b.stock.find(o => o !== a && o.kind === 'sheep' && !o.hide && o.state === 'out');
    for (let k = 0; k < 14; k++) {
      const u = rand() * 6.283, r = Math.sqrt(rand());
      const x = Math.round(mate ? mate.x + (rand() - 0.5) * 30 : b.x + Math.cos(u) * rx * r), y = Math.round(mate ? mate.y + (rand() - 0.5) * 12 : b.y + down + Math.sin(u) * ry * r);
      if (G.free(x, y) && G.free(x - 5, y) && G.free(x + 5, y) && !(b.hay && Math.abs(x - b.hay.x) < 8 && Math.abs(y - b.hay.y) < 4)) return { x, y };
    }
    return null;
  }
  // Walk toward a spot, round whatever is in the way. True once there.
  function go(a, to, sp, dt) {
    if (!a.route || a.stamp !== G.stamp() || a.tx !== to.x || a.ty !== to.y) { a.route = G.routeTo(a, to.x, to.y); a.stamp = G.stamp(); a.tx = to.x; a.ty = to.y; }      // (a new place to go, or the scene has changed)
    const K = KIND[a.kind], ox = a.x, oy = a.y;
    let left = sp * dt;
    while (left > 0 && a.route.length) {
      const [px, py] = a.route[0], d = Math.hypot(px - a.x, py - a.y);
      if (d <= left) { a.x = px; a.y = py; a.route.shift(); } else { a.x += (px - a.x) / d * left; a.y += (py - a.y) / d * left; }
      left -= d;
    }
    const d = Math.hypot(a.x - ox, a.y - oy);
    if (Math.abs(a.x - ox) > 0.02) a.dir = a.x < ox ? -1 : 1;
    G.addWear(a.x, a.y, d * K.wear);
    if (a.kind !== 'hen' && (a.walked += d) > 4) { a.walked = 0; a.foot = -a.foot; G.print(a.x + a.foot, a.y); }
    draw(a, 'walk' + (Math.floor(G.clock() * K.gait + a.n) % 2));
    if (a.route.length) return false;
    a.route = null;
    return true;
  }
  function voice(a, v) {
    const x = G.pan(a.x);
    if (a.kind === 'sheep') Snd.baa(x, v, a.n);
    else if (a.kind === 'goat') Snd.bleat(x, v);
    else if (a.kind === 'cow') Snd.moo(x, v);
    else if (a.kind === 'donkey') Snd.bray(x, v);
    else Snd.cluck(x, v);
  }
  // Touched, or made a fuss of: it looks round, gives a little start, and says what it has to say.
  function greet(a, from) {
    if (a.hide || a.hop > 0) return;
    a.hop = a.kind === 'hen' ? 0.5 : 0.36; a.shy = 2;
    if (from !== undefined && Math.abs(from - a.x) > 1 && !a.perch) a.dir = from < a.x ? -1 : 1;
    voice(a, 1);
    if (a.kind === 'hen') { a.wait = 0; a.goal = null; a.eats = null; G.burst(a.x, a.y, 2); }      // hens do not wait to find out (and one on its way to the hay sets off for it afresh)
  }

  function make(b, kind, n) {
    return { ...BASE, b, kind, n, x: b.x, y: b.y, dir: n % 2 ? -1 : 1, hide: true, state: 'in', wait: 0, goal: null, route: null, stamp: -1, walked: 0, foot: 1, hop: 0, shy: 0, lag: 0, graze: false, perch: null, with: null,
      late: hash2(b.seed + n * 7, kind.length) * 0.5, shade: KIND[kind].shade, img: pic(kind, n, 'stand', 1), ax: 0, ay: 0 };
  }
  const daytime = a => { const h = G.hour(), K = KIND[a.kind]; return h > K.out + a.late && h < K.home + a.late && G.storm() < 0.4; };
  // Bring the barn's company up to date with how long it has stood. On a barn just loaded they are simply there; after
  // that newcomers arrive by day, on foot, from the nearer edge of your land.
  function muster(b, quiet) {
    const due = ROLL.filter(r => b.age >= r[2]).length, h = G.hour();
    if (b.stock.length >= due || (!quiet && (h < 8.6 || h > 15.2 || G.storm() > 0.4))) return;
    const kind = ROLL[b.stock.length][0], bb = G.bounds(), left = b.x < (bb.x0 + bb.x1) / 2;
    let first = null;
    for (let k = 0; b.stock.length < due && (quiet || ROLL[b.stock.length][0] === kind); k++) {
      const [kd, n] = ROLL[b.stock.length], a = make(b, kd, n);
      b.stock.push(a);
      if (quiet) {
        if (!daytime(a)) continue;
        const s = spot(a, b);
        if (!s) continue;
        a.x = s.x; a.y = s.y; a.hide = false; a.state = 'out'; a.wait = rand() * 6; a.graze = rand() < 0.5; draw(a, 'stand');
        continue;
      }
      a.state = 'come'; a.hide = false; a.lag = k * 1.6; a.dir = left ? 1 : -1;
      a.x = G.fitX(left ? bb.x0 - 36 - k * 7 : bb.x1 + 36 + k * 7); a.y = G.fitY(b.y + 22 + (k % 2) * 6);
      draw(a, 'stand');
      first = first || a;
    }
    if (first) { G.say(CAME[kind], 7000); G.moment('stock', first.x, first.y - 8, CAME[kind]); G.jot(5, WAS[kind]); G.cue(first.x, first.y - 6, 5); }
  }

  function step(a, b, dt) {
    const K = KIND[a.kind], door = doorOf(b), day = daytime(a);
    if (a.hop > 0) { a.hop -= dt; a.z = (a.perch && a.up ? a.perch.ay - 3 : 0) + Math.max(0, Math.sin(Math.PI * Math.max(0, a.hop) / 0.4)) * (a.kind === 'hen' ? 3 : 1.6); if (a.hop <= 0) a.z = a.perch && a.up ? a.perch.ay - 3 : 0; }
    if (a.shy > 0) a.shy -= dt;
    switch (a.state) {
      case 'in':
        a.hide = true;
        if (day && rand() < dt * 0.28) { a.hide = false; a.x = door.x + (rand() - 0.5) * 8; a.y = door.y; a.dir = rand() < 0.5 ? -1 : 1; b.door = 1; a.state = 'out'; a.goal = null; a.wait = 0; draw(a, 'stand'); }
        return;
      case 'come':
        if (a.lag > 0) { a.lag -= dt; return; }
        if (!a.goal) a.goal = spot(a, b) || { x: door.x, y: door.y + 8 };
        if (go(a, a.goal, K.sp * 1.7, dt)) { a.state = 'out'; a.goal = null; a.wait = 2 + rand() * 3; a.graze = false; }
        return;
      case 'home':
        if (go(a, door, K.sp * 1.7, dt) || (a.wait += dt) > 90) { a.hide = true; a.state = 'in'; a.z = 0; b.door = 1; }      // (if it cannot find the way, it is in anyway)
        return;
    }
    // out in the yard
    if (!day) { a.state = 'home'; a.wait = 0; a.route = null; a.goal = null; a.eats = null; a.perch = null; a.up = false; a.z = 0; return; }
    if (a.with) {                                        // somebody has come over to say hello: it stays where it is
      if (a.with.hide) a.with = null;
      else { if (Math.abs(a.with.x - a.x) > 2 && Math.hypot(a.with.x - a.x, a.with.y - a.y) < 14) a.dir = a.with.x < a.x ? -1 : 1; draw(a, 'stand'); return; }
    }
    if (a.shy > 0 && a.kind !== 'hen') { draw(a, 'stand'); return; }
    if (a.perch) {                                       // the goat, and its boulder
      const r = a.perch;
      if (r.dead || r.type !== 'rock') { a.perch = null; a.up = false; a.z = 0; return; }
      if (!a.up) { if (go(a, { x: r.x + (a.x < r.x ? -7 : 7), y: r.y + 1 }, K.sp, dt)) { a.up = true; a.x = r.x; a.y = r.y + 0.6; a.z = r.ay - 3; a.wait = 9 + rand() * 12; a.hop = 0.3; G.moment('perch', r.x, r.y - r.ay - 8, 'The goat has found something to stand on.'); } return; }
      a.wait -= dt;
      if (rand() < dt * 0.12) a.dir = -a.dir;
      draw(a, 'stand');
      if (a.wait <= 0) { a.up = false; a.perch = null; a.z = 0; a.x = r.x + a.dir * 7; a.y = r.y + 2; a.hop = 0.3; a.wait = 1; }
      return;
    }
    const hay = b.hay;
    if (hay && a.kind === 'hen' && a.n) {                // hay: the hens see to whatever falls from it
      if (!a.eats || (a.at && (a.wait -= dt) <= 0)) { a.eats = hay; a.at = false; a.wait = 2 + rand() * 4; a.goal = { x: Math.round(hay.x + (rand() < 0.5 ? -1 : 1) * (7 + rand() * 11)), y: Math.round(hay.y + (rand() - 0.5) * 16) }; if (!G.free(a.goal.x, a.goal.y)) a.goal = { x: a.x, y: a.y }; }
      if (!a.at) { if (go(a, a.goal, K.sp, dt)) a.at = true; return; }
      if (rand() < dt * 0.6) a.graze = !a.graze;
      draw(a, a.graze ? 'eat' : 'stand');
      return;
    }
    if (hay && a.kind !== 'hen') {                       // and everyone else has a place round it
      if (!a.eats) {
        const taken = b.stock.filter(o => o.eats === hay).map(o => o.place);
        let k = 0; while (taken.includes(k)) k++;
        const [sx, dy] = PLACES[k % PLACES.length];
        a.eats = hay; a.place = k; a.goal = { x: Math.round(hay.x + sx * K.room), y: hay.y + dy + 1 }; a.at = false;
      }
      if (!a.at) { if (go(a, a.goal, K.sp * 1.5, dt)) { a.at = true; a.dir = hay.x < a.x ? -1 : 1; } return; }
      a.wait -= dt;
      if (a.wait <= 0) { a.wait = 1.5 + rand() * 4; a.graze = rand() < 0.8; }
      draw(a, a.graze ? 'eat' : 'stand');
      if (a.graze) hay.n -= dt / (a.kind === 'cow' ? 110 : 190);      // between them, an armful lasts half a minute
      return;
    }
    a.eats = null;
    if (a.goal) { if (go(a, a.goal, K.sp, dt)) { a.goal = null; a.wait = a.kind === 'hen' ? 1 + rand() * 3 : 4 + rand() * 9; a.graze = rand() < (a.kind === 'hen' ? 0.7 : 0.55); } return; }
    a.wait -= dt;
    if (a.kind === 'hen' && rand() < dt * 0.6) { a.graze = !a.graze; if (rand() < 0.3) a.dir = -a.dir; }
    draw(a, a.graze ? 'eat' : 'stand');
    if (a.wait > 0) return;
    if (a.kind === 'goat' && rand() < 0.4) {
      const r = G.items().filter(i => i.type === 'rock' && i.form === 'rock' && Math.hypot(i.x - b.x, (i.y - b.y - 20) * 1.4) < 120).sort((p, q) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(q.x - a.x, q.y - a.y))[0];
      if (r) { a.perch = r; a.up = false; a.route = null; return; }
    }
    a.goal = spot(a, b);
    if (!a.goal) a.wait = 3;
  }

  function update(dt) {
    const h = G.hour(), all = barns();
    for (const b of all) {
      if (!b.stock) { b.stock = []; b.rollT = 3; muster(b, true); }
      else if ((b.rollT -= dt) <= 0) { b.rollT = 3; muster(b, false); }
      let out = 0;
      for (const a of b.stock) { step(a, b, dt); if (!a.hide) out++; }
      b.out = out;
      const hay = b.hay;
      if (hay) {
        if (!out) hay.n -= dt / 40;                      // what nobody is out to eat is soon snowed on
        if (hay.n <= 0) { b.hay = null; for (const a of b.stock) { a.eats = null; a.at = false; a.wait = 1 + rand() * 4; } }
        else { hay.img = hayPic(hay.n > 0.6 ? 2 : hay.n > 0.28 ? 1 : 0); hay.ax = hay.img.width >> 1; hay.ay = hay.img.height; }
      }
      // the cock, at first light, whether or not anyone is up to hear it
      if (wasHour < 7.3 && h >= 7.3 && h - wasHour < 0.5 && b.stock.length && G.storm() < 0.4) Snd.crow(G.pan(b.x), G.inView(b.x, b.y) ? 1 : 0.4);
    }
    wasHour = h;
    if ((callT -= dt) <= 0) {                            // and now and then one of them has something to say
      callT = 14 + rand() * 30;
      const out = all.flatMap(b => b.stock).filter(a => !a.hide && a.state === 'out' && G.inView(a.x, a.y));
      if (out.length) voice(out[Math.floor(rand() * out.length)], 0.4);
    }
  }

  return {
    update,
    // everything of theirs that stands on the snow, for drawing: whoever is out, and any hay
    entities() {
      const out = [];
      for (const b of barns()) { if (b.hay) out.push(b.hay); for (const a of b.stock || []) if (!a.hide && a.lag <= 0) out.push(a); }
      return out;
    },
    // whoever of a barn's animals is out in the yard, with nobody making a fuss of it
    out: b => (b.stock || []).filter(a => !a.hide && a.state === 'out' && !a.with && !a.perch && !a.eats),
    count: b => (b.stock || []).length,
    // An armful of hay is put down in the yard: where it would go, and putting it there.
    // Out in the open if it can be: not where a tree or a roof standing in front would hide whoever comes to eat.
    haySpot(b) {
      const hid = (x, y) => G.items().some(i => !i.flat && i !== b && Math.abs(i.x - x) < (i.hw || 4) + 16 && i.y > y - 5 && i.y - (i.h || 10) < y + 8);
      for (let k = 0; k < 40; k++) {
        const x = Math.round(b.x + (rand() - 0.5) * 56), y = Math.round(b.y + 19 + rand() * 13);
        if ([[0, 0], [-14, 0], [14, 0], [0, -6], [0, 6]].every(([dx, dy]) => G.free(x + dx, y + dy)) && (k > 28 || !hid(x, y))) return { x, y };
      }
      return null;
    },
    fodder(b, x, y) { b.hay = { ...BASE, type: 'hay', x, y, n: 1, img: hayPic(2), ax: 5, ay: 4, shade: 4, hay: true }; for (const a of b.stock || []) { a.eats = null; a.goal = null; a.perch = a.up ? a.perch : null; } },
    greet,
    // the pointer: whoever is under it answers
    poke(x, y) {
      let hit = null;
      for (const b of barns()) for (const a of b.stock || []) if (!a.hide && a.lag <= 0 && Math.abs(a.x - x) <= a.ax + 1 && y >= a.y - a.z - a.ay - 1 && y <= a.y - a.z + 2 && (!hit || a.y > hit.y)) hit = a;
      if (!hit) return false;
      greet(hit, x);
      return true;
    },
    // a knock on the barn itself: somebody inside answers, if anybody is inside
    rouse(b) {
      const inside = (b.stock || []).filter(a => a.hide);
      if (!inside.length) return false;
      voice(inside[Math.floor(rand() * inside.length)], 0.6);
      return true;
    },
    // for the test drivers: each barn's animals, and what they are up to
    info: () => barns().map(b => ({ age: Math.round(b.age), hay: b.hay ? +b.hay.n.toFixed(2) : 0, stock: (b.stock || []).map(a => a.kind + (a.hide ? ' indoors' : ' ' + (a.perch && a.up ? 'on a boulder' : a.eats && a.at ? 'at the hay' : a.state) + ' @' + Math.round(a.x) + ',' + Math.round(a.y))) }))
  };
}
