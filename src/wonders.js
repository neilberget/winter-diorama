// The things nobody placed: what is buried, what lives under the ice, who comes by when the village is asleep.
//
// Once a day (see plan) it is decided what the coming night will bring, from what the scene has in it. A wonder that is
// under way is the `act`: it has the stage to itself, and slow() holds the small hours back so it can be seen.
// G is the game's side of things, passed in by main.js.
import { mk, R, disc, hash2 } from './util.js';
import { hare as hareImg, squirrel as squirrelImg, bear as bearImg, SLEIGH, FIND_PIC } from './sprites.js';
import { FINDS } from './life.js';
import { moonAt } from './sky.js';
import { Snd } from './audio.js';

const BASE = { z: 0, imgF: null, small: true, sh: true, box: null, born: -9 };

export function makeWonders(G) {
  const rand = Math.random;
  const last = { sleigh: -9, walk: -9, carols: -9, bear: -9 };
  let planned = -1, tonight = {}, act = null;
  let hare = null, hareT = 20, squirrels = [], squirrelT = 30, fish = [], fishT = 8, floats = [], glintT = 2, glint = null, shimmerT = 2, seenAu = 0;

  /* ---------- under the snow ---------- */
  // The same world number always hides the same things in the same places: three on the land you start with, the rest
  // on plots still to be claimed.
  let spots = null, spring = null;
  function bury() {
    const W = G.world(), keys = Object.keys(FINDS).sort((a, b) => hash2(W, a.length * 31 + a.charCodeAt(0)) - hash2(W, b.length * 31 + b.charCodeAt(0)));
    const far = [];
    for (let r = 1; r < G.ROWS - 1; r++) for (let c = 1; c < G.COLS - 1; c++) if (!G.START.some(s => s[0] === c && s[1] === r)) far.push([c, r]);
    // plots nearer the middle come first, so claiming a little land is enough to start finding things
    far.sort((a, b) => Math.hypot(a[0] - 4.5, (a[1] - 3.5) * 0.8) + hash2(W, a[0] * 13 + a[1]) * 1.6 - Math.hypot(b[0] - 4.5, (b[1] - 3.5) * 0.8) - hash2(W, b[0] * 13 + b[1]) * 1.6);
    spots = keys.map((key, k) => {
      const [c, r] = k < 3 ? G.START[(k + (W % 4)) % 4] : far[(k - 3) * 2 + 1];
      return { key, x: Math.round(c * G.CW + 16 + hash2(W + k, 5) * (G.CW - 32)), y: Math.round(r * G.CH + 14 + hash2(W + k, 9) * (G.CH - 28)) };
    });
    const [c, r] = [[3, 3], [6, 3], [3, 4], [6, 4], [4, 2], [5, 2], [4, 5], [5, 5]][Math.floor(hash2(W, 77) * 8)];
    spring = { x: Math.round(c * G.CW + G.CW / 2 + (hash2(W, 78) - 0.5) * 40), y: Math.round(r * G.CH + G.CH / 2 + (hash2(W, 79) - 0.5) * 30) };
    // (water lies level: where the land has a shape, the spring is at the most level spot round about there)
    let flat = G.slopeIn(spring.x, spring.y, 28, 15);
    const { x, y } = spring;
    if (flat > 0.08) for (const [dx, dy] of [[-16, 0], [16, 0], [0, -10], [0, 10], [-32, 0], [32, 0], [-24, -12], [24, -12], [-24, 12], [24, 12], [0, -20], [0, 20]]) {
      const s = G.slopeIn(x + dx, y + dy, 28, 15);
      if (s < flat - 0.03) { flat = s; spring = { x: x + dx, y: y + dy }; }
    }
  }
  const left = () => spots.filter(s => !G.found('find:' + s.key) && G.owned(s.x, s.y));
  // nothing standing on it, and nothing tall standing in front of it
  const clear = s => !G.items().some(i => i.away ? false : i.flat ? Math.abs(i.x - s.x) < 42 && Math.abs(i.y - s.y) < 22 : Math.abs(i.x - s.x) < (i.type === 'cabin' ? 38 : 9) && s.y > i.y - i.ay - 3 && s.y < i.y + (i.type === 'cabin' ? 6 : 4));
  const buriedNear = (x, y, r) => left().find(s => clear(s) && Math.hypot(s.x - x, s.y - y) < r) || null;
  function unearth(s, dog) {
    if (G.found('find:' + s.key)) return;
    const F = FINDS[s.key];
    G.burst(s.x, s.y, 12); G.mark('hole', s.x, s.y);
    floats.push({ img: FIND_PIC[s.key], x: s.x, y: s.y - 6, t: 0 });
    G.find(s.key, (dog ? 'The dog has dug something up. ' : '') + F.words, s.x, s.y - 14, s.key === 'coin' ? 20 : 6);
    if (G.found('find:key') && G.found('find:box') && !G.found('moment:box')) G.later(() => {
      G.moment('box', s.x, s.y - 22, 'The brass key fits the box. Inside: a letter, unsigned, and thirty snowflakes.');
      G.earn(30, s.x, s.y - 26);
    }, 5200);
    effects();
  }
  const overSpring = (x, y) => !G.items().some(i => i.type === 'spring') && Math.hypot(x - spring.x, (y - spring.y) * 1.5) < 15 && G.owned(spring.x, spring.y);
  const here = (x, y) => !!spots && (!!buriedNear(x, y, 7) || overSpring(x, y));
  function effects() { Snd.bell(G.found('find:bell')); Snd.tunes(G.found('find:tune') ? 2 : 1); }
  // The shovel, on bare snow. True if there was something there.
  function dig(x, y) {
    const s = buriedNear(x, y, 9);
    if (s) { unearth(s); return true; }
    if (overSpring(x, y)) {
      if (!G.make('spring', spring.x, spring.y)) { G.say('It is warm down there, but there is no room to dig.'); return true; }
      for (let k = 0; k < 24; k++) G.burst(spring.x + (rand() - 0.5) * 40, spring.y + (rand() - 0.5) * 18, 1);
      G.say('Warm water. A hot spring, under the snow all this time.', 7000);
      Snd.glint(G.pan(x)); G.earn(10, spring.x, spring.y - 14);
      return true;
    }
    G.burst(x, y, 5); G.mark('hole', x, y); Snd.scoop(G.pan(x));
    return false;
  }

  /* ---------- what tonight will bring ---------- */
  function plan() {
    planned = G.day();
    const d = G.day(), homes = G.cabins(), people = G.people(), trees = G.items().filter(i => i.form === 'festive');
    const withKids = homes.filter(c => c.vils.some(v => v.kid) && trees.some(t => Math.hypot(t.x - c.x, t.y - c.y) < 130));
    tonight = {
      carols: homes.length > 1 && people.filter(v => !v.kid).length > 2 && d - last.carols >= 2 && !(d - last.carols < 4 && rand() < 0.4),
      sleigh: d >= 1 && withKids.length > 0 && d - last.sleigh >= 5,
      walk: moonAt(d) >= 0.7 && d - last.walk >= 4 && standing().length >= 3,
      bear: G.items().some(i => i.type === 'spring') && d - last.bear >= 3 && rand() < 0.6
    };
    if (tonight.sleigh) { tonight.walk = tonight.bear = false; G.later(() => G.say('The children are to be in bed early tonight.', 6000), 0); }
    if (tonight.walk) tonight.bear = false;                // one thing at a time
  }
  const standing = () => G.items().filter(i => i.type === 'snowman' && i.form !== 'lump' && !i.dead);
  const nobody = () => G.people().every(v => v.hide);
  function nights() {
    const h = G.hour();
    if (planned !== G.day() && h > 14 && h < 18) plan();
    if (act || G.storm() > 0.5) return;
    if (tonight.sleigh && h > 23.1 && h < 24) startSleigh();
    else if (tonight.walk && h > 0.8 && h < 2.5 && nobody()) startWalk();
    else if (tonight.bear && h > 1.6 && h < 3.2 && nobody()) startBear();
  }

  /* ---------- a shadow goes over ---------- */
  function startSleigh() {
    tonight.sleigh = false; last.sleigh = G.day();
    const stops = [];
    for (const c of G.cabins()) {
      if (!c.vils.some(v => v.kid)) continue;
      const t = G.items().filter(i => i.form === 'festive' && Math.hypot(i.x - c.x, i.y - c.y) < 130).sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0];
      if (t && !stops.includes(t)) stops.push(t);
    }
    if (!stops.length) return;
    stops.sort((a, b) => a.x - b.x);
    act = { kind: 'sleigh', x: Math.min(stops[0].x - 230, G.view().x - 120), y: stops[0].y - 40, stops, k: 0, bell: 0, end: Math.max(stops[stops.length - 1].x + 240, G.view().x + G.view().w + 130) };
  }
  function runSleigh(a, dt) {
    const to = a.stops[a.k], sp = 62;
    a.x += sp * dt;
    const ty = (to || a.stops[a.stops.length - 1]).y + 16;
    a.y += (ty - a.y) * Math.min(1, dt * 1.1);
    if ((a.bell -= dt) < 0) { a.bell = 0.3; Snd.sleigh(G.pan(a.x), Math.max(0.15, 1 - Math.abs(a.x - G.view().x - G.view().w / 2) / 420)); }
    if (rand() < dt * 14) G.gold(a.x - 46 + rand() * 60, a.y - 6 + rand() * 10);
    if (to && a.x > to.x - 4) {
      a.k++;
      for (let k = 0; k < 18; k++) G.gold(to.x + (rand() - 0.5) * 18, to.y - 24 + rand() * 22);
      if (!to.dead) for (const [dx, dy] of [[-11, 4], [11, 4], [-13, 8], [13, 8], [0, 9], [-18, 5], [18, 5]]) if (G.make('gifts', to.x + dx, to.y + dy, true)) break;
      Snd.glint(G.pan(to.x));
    }
    if (a.x > G.view().x + G.view().w * 0.4) G.moment('sleigh', a.x, a.y - 14, 'Did something go over?');
    if (a.x > a.end) act = null;
  }

  /* ---------- the snowmen walk ---------- */
  function startWalk() {
    tonight.walk = false; last.walk = G.day();
    const men = standing().slice(0, 8);
    if (men.length < 3) return;
    const mx = men.reduce((s, m) => s + m.x, 0) / men.length, my = men.reduce((s, m) => s + m.y, 0) / men.length;
    const pond = G.ponds().filter(p => p.ice.deep >= 27 && Math.hypot(p.x - mx, p.y - my) < 230).sort((p, q) => Math.hypot(p.x - mx, p.y - my) - Math.hypot(q.x - mx, q.y - my))[0];
    let c = pond ? { x: pond.x, y: pond.y + 1 } : { x: mx, y: my };
    if (!pond && G.blocked(c.x, c.y)) c = { x: men[0].x + 20, y: men[0].y + 12 };
    act = { kind: 'walk', c, ice: !!pond, t: 0, still: 0, n: 0, men: men.map((it, k) => ({ ...BASE, type: '', it, img: it.img, ax: it.ax, ay: it.ay, x: it.x, y: it.y, ring: k / men.length * 6.283, phase: 'wake', t: 0.6 + k * 0.5, hop: 0, route: null })) };
    for (const m of act.men) m.it.away = true;
    G.stamp();
  }
  function endWalk(a) {
    for (const m of a.men) m.it.away = false;
    // by morning everyone is back, though not quite everyone has the right hat
    const same = a.men.filter(m => !m.it.dead);
    const p = same.find(m => same.some(o => o !== m && o.it.form === m.it.form));
    if (p) { const q = same.find(o => o !== p && o.it.form === p.it.form), s = p.it.seed; p.it.seed = q.it.seed; q.it.seed = s; G.relook(p.it); G.relook(q.it); }
    G.stamp();
    act = null;
  }
  function runWalk(a, dt) {
    a.t += dt;
    a.men = a.men.filter(m => !m.it.dead);
    const eye = G.pointer(), watched = eye && a.men.some(m => Math.hypot(m.x - eye.x, m.y - 5 - eye.y) < 40);
    if (watched || !nobody()) a.still = 1.1;             // they know when they are being looked at
    if (a.still > 0) { a.still -= dt; for (const m of a.men) m.z = 0; if (G.hour() > 5.4) endWalk(a); return; }
    const go = (m, x, y, sp) => {
      if (!m.route) m.route = G.routeTo(m, x, y);
      const ox = m.x, oy = m.y;
      let d = sp * dt;
      while (d > 0 && m.route.length) {
        const [px, py] = m.route[0], l = Math.hypot(px - m.x, py - m.y);
        if (l <= d) { m.x = px; m.y = py; m.route.shift(); } else { m.x += (px - m.x) / l * d; m.y += (py - m.y) / l * d; }
        d -= l;
      }
      hop(m, Math.hypot(m.x - ox, m.y - oy));
      return !m.route.length;
    };
    const hop = (m, d) => {
      const was = Math.floor(m.hop / 7);
      m.hop += d;
      m.z = Math.abs(Math.sin(m.hop / 7 * Math.PI)) * 3;
      if (Math.floor(m.hop / 7) !== was) { G.addWear(m.x, m.y, 0.1); if (a.n++ % 2 === 0) Snd.tiptoe(G.pan(m.x), a.n >> 1); if (rand() < 0.3) G.burst(m.x, m.y, 1); }
    };
    for (const m of a.men) {
      m.t -= dt;
      if (m.phase === 'wake') {
        if (m.t < 0.5 && m.t > 0) m.x = m.it.x + (Math.floor(m.t * 16) % 2);      // a shake, to get the snow off
        else if (m.t <= 0) { m.phase = 'go'; m.x = m.it.x; G.burst(m.x, m.y, 6); G.moment('walk', m.x, m.y - 14, 'Did that snowman just move?'); }
      } else if (m.phase === 'go') {
        if (go(m, a.c.x + Math.cos(m.ring) * 22, a.c.y + Math.sin(m.ring) * 9, 24)) { m.phase = 'wait'; m.z = 0; }
      } else if (m.phase === 'dance') {
        m.ring += dt * 0.75;
        const ox = m.x, oy = m.y;
        m.x = a.c.x + Math.cos(m.ring) * 22; m.y = a.c.y + Math.sin(m.ring) * 9;
        hop(m, Math.hypot(m.x - ox, m.y - oy));
        if (m.t <= 0) { m.phase = 'home'; m.route = null; }
      } else if (m.phase === 'home') { if (go(m, m.it.x, m.it.y, 26)) { m.phase = 'done'; m.x = m.it.x; m.y = m.it.y; m.z = 0; } }
    }
    if (a.men.every(m => m.phase === 'wait') || (a.t > 22 && a.men.some(m => m.phase === 'wait'))) for (const m of a.men) if (m.phase === 'wait') { m.phase = 'dance'; m.t = 13 + rand() * 2; }
    if (!a.men.length || a.men.every(m => m.phase === 'done') || G.hour() > 5.6 && G.hour() < 12 || a.t > 110) endWalk(a);
  }

  /* ---------- a late bather ---------- */
  function startBear() {
    tonight.bear = false; last.bear = G.day();
    const sp = G.items().find(i => i.type === 'spring');
    if (!sp) return;
    const bb = G.bounds(), fromLeft = sp.x - bb.x0 < bb.x1 - sp.x, gate = { x: fromLeft ? Math.max(6, bb.x0 - 60) : Math.min(G.WW - 6, bb.x1 + 60), y: sp.y - 10 };
    act = { kind: 'bear', sp, gate, phase: 'in', t: 0, b: { ...BASE, x: gate.x, y: gate.y, ax: 10, ay: 10, dir: fromLeft ? 1 : -1, route: null, img: bearImg('walk0', 1), step: 0 } };
  }
  function runBear(a, dt) {
    const b = a.b, sp = a.sp;
    a.t += dt;
    const go = (x, y, s) => {
      if (!b.route) b.route = G.routeTo(b, x, y);
      let d = s * dt;
      const ox = b.x, oy = b.y;
      while (d > 0 && b.route.length) {
        const [px, py] = b.route[0], l = Math.hypot(px - b.x, py - b.y);
        if (Math.abs(px - b.x) > 0.6) b.dir = px < b.x ? -1 : 1;
        if (l <= d) { b.x = px; b.y = py; b.route.shift(); } else { b.x += (px - b.x) / l * d; b.y += (py - b.y) / l * d; }
        d -= l;
      }
      b.step += Math.hypot(b.x - ox, b.y - oy);
      if (b.step > 5) { b.step = 0; G.print(b.x, b.y - 1, 2); G.addWear(b.x, b.y, 0.12); }
      b.img = bearImg('walk' + (Math.floor(G.clock() * 4) % 2), b.dir); b.ax = 10; b.ay = 10;
      return !b.route.length;
    };
    if (sp.dead && a.phase !== 'out') { a.phase = 'out'; b.route = null; }
    if (b.rear > 0) { b.rear -= dt; b.img = bearImg('rear', 1); b.ax = 5; b.ay = 14; if (b.rear <= 0) { a.phase = 'out'; b.route = null; } return; }
    if (a.phase === 'in') {
      const e = G.bank(sp, b.x, b.y);
      if (go(e.x, e.y, 17)) { a.phase = 'soak'; a.t = 0; a.e = e; }
    } else if (a.phase === 'soak') {
      const k = Math.min(1, a.t / 2);
      b.x = a.e.x + (sp.x - a.e.x) * k; b.y = a.e.y + (sp.y + 3 - a.e.y) * k;
      if (k === 1) {
        b.img = bearImg('soak', 1); b.ax = 4; b.ay = 7; b.sh = false;
        G.moment('bear', b.x, b.y - 14, 'There is somebody in the hot spring.');
        if (rand() < dt * 0.4) Snd.huff(G.pan(b.x));
      }
      if (a.t > 17) { a.phase = 'out'; b.route = null; b.sh = true; b.x = a.e.x; b.y = a.e.y; }
    } else if (go(a.gate.x, a.gate.y, 17)) act = null;
    if (act && G.people().some(v => !v.hide && Math.hypot(v.x - b.x, v.y - b.y) < 60) && a.phase !== 'out') { a.phase = 'out'; b.route = null; b.sh = true; }
  }

  /* ---------- a hare, a squirrel, a fish ---------- */
  function updateHare(dt) {
    const trees = G.trees(), bb = G.bounds();
    if (!hare) {
      if ((hareT -= dt) > 0) return;
      hareT = 14;
      if (trees.length < 3 || G.storm() > 0.5) return;
      const l = rand() < 0.5;
      hare = { ...BASE, x: l ? bb.x0 - 50 : bb.x1 + 50, y: bb.y0 + 20 + rand() * (bb.y1 - bb.y0 - 40), ax: 3, ay: 6, dir: l ? 1 : -1, wait: 0, stops: 6 + Math.floor(rand() * 6), img: hareImg('run', 1), p: 1, home: null };
      return;
    }
    const k = hare, fox = G.fox();
    const spook = G.people().concat(G.dogs()).find(v => !v.hide && Math.hypot(v.x - k.x, v.y - k.y) < 30);
    // Leave time to get back under cover between chases, and to eat if the baker has left a crust.
    if (fox && !fox.chase && !fox.bakery && !(G.clock() < fox.restUntil) && !k.flee && Math.hypot(fox.x - k.x, fox.y - k.y) < 78 && rand() < dt * 0.6) { fox.chase = k; k.flee = 9; G.moment('chase', k.x, k.y - 10, 'The fox has seen the hare.'); }
    if (spook && !k.flee) { k.flee = 3; k.from = spook; }
    if (k.flee > 0) {
      k.flee -= dt;
      if (k.flee <= 0) { k.flee = 0; k.wait = 2; if (fox && fox.chase === k) { fox.chase = null; fox.restUntil = G.clock()+28; } k.from = null; }
    }
    const run = k.flee > 0;
    if (k.p >= 1) {                                       // between bounds
      if (!run && (k.wait -= dt) > 0) { k.img = hareImg('sit', k.dir); k.ay = 6; k.z = 0; if (k.wait < 3) G.moment('hare', k.x, k.y - 10, 'A white hare, sitting quite still.'); return; }
      if (!run && (!k.goal || Math.hypot(k.goal.x - k.x, k.goal.y - k.y) < 6)) {
        if (k.goal) { k.wait = 3 + rand() * 6; k.goal = null; if (--k.stops <= 0) k.home = { x: k.x < (bb.x0 + bb.x1) / 2 ? bb.x0 - 60 : bb.x1 + 60, y: k.y }; return; }
        if (k.home && Math.hypot(k.home.x - k.x, k.home.y - k.y) < 8) { hare = null; hareT = 50 + rand() * 60; return; }
        const t = trees[Math.floor(rand() * trees.length)];
        k.goal = k.home || (t ? { x: G.fitX(t.x + (rand() - 0.5) * 30), y: G.fitY(t.y + 6 + rand() * 10) } : { x: k.x, y: k.y });
      }
      const o = run ? (fox && fox.chase === k ? fox : k.from) : null;
      let a = o ? Math.atan2(k.y - o.y, k.x - o.x) + (rand() - 0.5) * 1.9 : Math.atan2(k.goal.y - k.y, k.goal.x - k.x) + (rand() - 0.5) * 0.5;
      const len = run ? 12 : Math.min(7, Math.hypot((k.goal || k).x - k.x, (k.goal || k).y - k.y) + 1);
      for (let n = 0; n < 6 && G.blocked(k.x + Math.cos(a) * len, k.y + Math.sin(a) * len); n++) a += 1;
      k.fx = k.x; k.fy = k.y; k.tx = Math.max(4, Math.min(G.WW - 4, k.x + Math.cos(a) * len)); k.ty = Math.max(12, Math.min(G.WH - 4, k.y + Math.sin(a) * len * 0.75));
      k.p = 0; k.dur = run ? 0.2 : 0.3; k.dir = k.tx < k.fx ? -1 : 1;
      G.print(k.x, k.y, 1);
    }
    k.p = Math.min(1, k.p + dt / k.dur);
    k.x = k.fx + (k.tx - k.fx) * k.p; k.y = k.fy + (k.ty - k.fy) * k.p; k.z = Math.sin(k.p * Math.PI) * (run ? 4 : 2.4);
    k.img = hareImg('run', k.dir); k.ay = 5;
    if (k.p >= 1) { G.addWear(k.x, k.y, 0.03); if (!run) k.wait = rand() < 0.3 ? 0.8 + rand() : 0.1; }
  }
  // Out of one tree, across the snow, up another.
  function squirrel(tree) {
    const to = G.trees().filter(t => t !== tree && Math.hypot(t.x - tree.x, t.y - tree.y) < 110 && Math.hypot(t.x - tree.x, t.y - tree.y) > 20);
    if (!to.length || squirrels.length > 1) return false;
    const t = to[Math.floor(rand() * to.length)];
    squirrels.push({ ...BASE, x: tree.x + 2, y: tree.y + 1, z: 14, ax: 3, ay: 4, to: t, phase: 'down', dir: t.x < tree.x ? -1 : 1, img: squirrelImg(0, 1), pause: 0 });
    return true;
  }
  function updateSquirrels(dt) {
    if ((squirrelT -= dt) < 0) { squirrelT = 25 + rand() * 40; const t = G.trees(); if (t.length > 4 && G.hour() > 7.5 && G.hour() < 17) squirrel(t[Math.floor(rand() * t.length)]); }
    for (const s of squirrels) {
      s.img = squirrelImg(Math.floor(G.clock() * 10) % 2, s.dir);
      if (s.phase === 'down') { if ((s.z -= 22 * dt) <= 0) { s.z = 0; s.phase = 'run'; } } else if (s.phase === 'run') {
        if (s.pause > 0) { s.pause -= dt; s.img = squirrelImg(0, s.dir); continue; }
        if (rand() < dt * 0.9) { s.pause = 0.5 + rand() * 0.7; continue; }
        const dx = s.to.x - s.x, dy = s.to.y + 1 - s.y, l = Math.hypot(dx, dy), d = 34 * dt;
        if (l < d + 1 || s.to.dead) { s.phase = 'up'; if (s.to.dead) s.z = 40; } else { s.x += dx / l * d; s.y += dy / l * d; }
      } else if ((s.z += 26 * dt) > (s.to.h || 20) * 0.7) s.gone = true;
    }
    if (squirrels.some(s => s.gone)) squirrels = squirrels.filter(s => !s.gone);
  }
  function updateFish(dt) {
    if ((fishT -= dt) < 0) {
      fishT = 14 + rand() * 26;
      const p = G.ponds().filter(p => p.form !== 'drifted' && p.ice.deep >= 14);      // (ice with room for something to turn under it)
      if (p.length && fish.length < 2) fish.push({ p: p[Math.floor(rand() * p.length)], t: 0, a: rand() * 6.283, w: rand() < 0.5 ? 1 : -1, dur: 9 + rand() * 5, k: 1 });
    }
    for (const f of fish) { f.t += dt * f.k; f.a += dt * f.w * 0.42 * f.k; }
    if (fish.some(f => f.t > f.dur || f.p.dead)) fish = fish.filter(f => f.t <= f.dur && !f.p.dead);
  }

  /* ---------- each frame ---------- */
  function update(dt) {
    if (!spots) { bury(); effects(); }
    nights();
    if (act) ({ sleigh: runSleigh, walk: runWalk, bear: runBear })[act.kind](act, dt);
    updateHare(dt); updateSquirrels(dt); updateFish(dt);
    for (const f of floats) f.t += dt;
    if (floats.length && floats[0].t > 3) floats.shift();
    if ((glintT -= dt) < 0) {                              // now and then something catches the light
      glintT = 4 + rand() * 5;
      const g = left().filter(clear);
      if (g.length && !G.still) glint = { s: g[Math.floor(rand() * g.length)], t: 0 };
    }
    if (glint && (glint.t += dt) > 1.1) glint = null;
    if (!G.items().some(i => i.type === 'spring') && rand() < dt * (G.found('find:map') ? 2.6 : 0.75) && G.storm() < 0.3) G.steam(spring.x + (rand() - 0.5) * 14, spring.y - 1);
    const au = G.aurora();
    if (au > 0.5) { if (!seenAu) { seenAu = 1; G.moment('aurora', G.view().x + G.view().w / 2, G.view().y + G.view().h / 2, 'The northern lights, all over the snow.'); } if ((shimmerT -= dt) < 0) { shimmerT = 1.6 + rand() * 2; Snd.shimmer(); } } else if (au < 0.1) seenAu = 0;
  }
  // everything here that stands on the snow
  function entities() {
    const out = squirrels.slice();
    if (hare) out.push(hare);
    if (act && act.kind === 'walk') out.push(...act.men);
    if (act && act.kind === 'bear') out.push(act.b);
    return out;
  }
  // drawn on the ground, before it is lit
  function ground(g) {
    if (!spots) return;
    if (!G.items().some(i => i.type === 'spring')) {       // thin snow over the spring, with the ground showing
      for (let y = -6; y <= 6; y++) for (let x = -12; x <= 12; x++) {
        const d = Math.hypot(x / 12, y / 6) + hash2(x + spring.x, y + spring.y) * 0.5;
        if (d < 0.72) R(g, spring.x + x, spring.y + y, 1, 1, d < 0.34 ? '#b9b8a8' : d < 0.52 ? '#cfd6d2' : '#d9e4ee');
      }
    }
    for (const f of fish) {
      const k = Math.min(1, f.t, f.dur - f.t);
      if (k <= 0) continue;
      const fr = Math.max(4, Math.min(23, f.p.ice.deep - 10)), x = f.p.x + Math.cos(f.a) * fr, y = f.p.y + Math.sin(f.a) * fr * 0.39, vx = -Math.sin(f.a) * f.w, n = vx < 0 ? -1 : 1, wig = Math.round(Math.sin(G.clock() * 5));
      g.globalAlpha = 0.34 * k;
      disc(g, Math.round(x), Math.round(y), 5, 1, '#1c3354'); R(g, Math.round(x) - n * 7 - (n > 0 ? 1 : 0), Math.round(y) - 1 + wig, 2, 3, '#1c3354'); R(g, Math.round(x) - n * 5, Math.round(y), 2, 1, '#1c3354');
      g.globalAlpha = 1;
    }
  }
  // drawn over everything: the shadow passing, what has just been found, a glint in the snow
  function over(g, bright) {
    if (act && act.kind === 'sleigh') {
      g.globalAlpha = 0.6;
      g.drawImage(SLEIGH, Math.round(act.x - 52), Math.round(act.y - 10 + Math.sin(G.clock() * 2.2) * 2));
      g.globalAlpha = 1;
    }
    if (glint) {
      const k = Math.sin(glint.t / 1.1 * Math.PI), { x, y } = glint.s;
      g.globalAlpha = k * 0.9; R(g, x, y, 1, 1, '#fffbe8');
      if (k > 0.45) { g.globalAlpha = k * 0.65; R(g, x - 1, y, 3, 1, '#ffe9a8'); R(g, x, y - 1, 1, 3, '#ffe9a8'); }
      if (k > 0.85) { g.globalAlpha = 0.4; R(g, x - 2, y, 5, 1, '#ffe9a8'); R(g, x, y - 2, 1, 5, '#ffe9a8'); }
      g.globalAlpha = 1;
    }
    for (const f of floats) {
      const y = f.y - Math.min(1, f.t * 2) * 9 - Math.sin(f.t * 3), x = f.x - (f.img.width >> 1);
      g.globalAlpha = f.t > 2.4 ? (3 - f.t) / 0.6 : 1;
      disc(g, f.x, Math.round(y) + (f.img.height >> 1), 7, 6, 'rgba(255,240,190,0.35)');
      g.drawImage(f.img, x, Math.round(y));
      g.globalAlpha = 1;
    }
  }
  // touched: is one of ours here, and what does it do about it
  function poke(x, y, target) {
    const at = (e, w, h) => target ? e === target : Math.abs(e.x - x) <= w && y >= e.y - h && y <= e.y + 2;
    if (act && act.kind === 'walk') { const m = act.men.find(m => at(m, 5, 13)); if (m) { act.still = 2.5; m.born = G.clock(); Snd.boop(G.pan(m.x)); return true; } }
    if (act && act.kind === 'bear' && at(act.b, 10, 10)) { if (!(act.b.rear > 0)) { act.b.rear = 2; act.b.sh = true; Snd.huff(G.pan(act.b.x)); } return true; }
    if (hare && at(hare, 4, 7)) { hare.flee = 3; hare.from = { x, y }; return true; }
    return false;
  }
  function startle(p) { for (const f of fish) if (f.p === p) { f.k = 4; f.dur = Math.min(f.dur, f.t + 3); } }

  const keep = () => ({ last });
  function restore(s) { if (s && s.last) Object.assign(last, s.last); }
  return {
    update, entities, ground, over, dig, here, unearth, buriedNear, poke, squirrel, startle, keep, restore,
    tonight: k => !!tonight[k], carolled() { tonight.carols = false; last.carols = G.day(); },
    earlyBed: () => !!tonight.sleigh || (act && act.kind === 'sleigh') || (last.sleigh === G.day() - 1 && G.hour() < 8),
    act: () => act && act.kind,
    // For whoever builds without being told where anything is (src/kiosk.js): something the shovel would turn up, on
    // your land and in the open; the warm patch, until it has been dug; and everything still under the snow.
    lead() {
      if (!spots) return null;
      const s = left().find(clear);
      return s ? { x: s.x, y: s.y } : overSpring(spring.x, spring.y) ? { x: spring.x, y: spring.y, spring: true } : null;
    },
    warm: () => spots && !G.items().some(i => i.type === 'spring') ? spring : null,
    hidden: () => spots ? spots.filter(s => !G.found('find:' + s.key)) : [],
    // while something is going on the small hours all but stop; and they wait for the last person to get home to bed
    slow: () => !act && (tonight.walk || tonight.bear) && G.hour() > 0.9 && G.hour() < 2.6 && G.storm() < 0.5 && !nobody() ? 0.03 : act ? { sleigh: 0.03, walk: 0.05, bear: 0.04 }[act.kind] : 0,
    // for the test drivers
    force(k) { planned = G.day(); tonight = { [k]: true }; }, spots: () => { if (!spots) bury(); return { spots, spring }; }
  };
}
