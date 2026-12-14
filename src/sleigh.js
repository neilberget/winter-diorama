// The horse and sleigh that comes by some afternoons, and takes whoever would like one for a turn round the village.
//
// It is a visitor, like the deer: in from one edge of the world, up to a stop among the houses, a wait while people
// come out to it, a round or two (one long loop above the stop, the next below it, each ending where it began), and
// away off the other edge. Next time it comes back the other way. It keeps to the same lines every time, so the
// runners wear a track of their own.
//
// The passengers are villagers on an ordinary job (sleighRide in src/folk.js). While the sleigh stands it has a `call`
// open: a rider claims a seat in it, walks over, and sits there until the call is `over`. `dead` means it has set
// off, or gone, and anyone still on the way has missed it.
// G is the game's side of things, passed in by main.js.
import { hash2, clamp } from './util.js';
import { horse as horseImg, cutter as cutterImg } from './sprites.js';
import { Snd } from './audio.js';

const BASE = { z: 0, imgF: null, small: true, sh: true, box: null, born: -9 };
const HITCH = 26;                                         // from the middle of the sleigh to the middle of the horse
// Where passengers sit: how far behind the middle of the sleigh, and how high. The last is the gap between the other
// two, which only a child fits.
const SEATS = [[-8, 5], [-2, 5], [-5, 3]];

export function makeSleigh(G) {
  const rand = Math.random;
  let rig = null, last = -9, visits = 0, decided = -1, comes = false, due = 12, forced = false, retry = 2;

  /* ---------- when it comes ---------- */
  // Settled once a day: the first day there is anyone to take out, never two days running, and about three days in
  // five after that, late in the morning or early in the afternoon. Which days follows from the world's own number.
  function wanted() {
    const d = G.day(), h = G.hour();
    if (decided !== d) { decided = d; comes = last < 0 || (d - last >= 2 && hash2(G.world(), d * 7 + 1) < 0.6); due = 10.4 + hash2(G.world(), d * 13 + 5) * 3.2; }
    if (G.people().length < 2 || G.storm() > 0.35) return false;
    return forced || (comes && last !== d && h > due && h < 15.5);
  }
  // Where it pulls up: in the middle of the houses round the one it is calling at (a different one each visit, so in
  // a big village every neighbourhood gets its turn), on ground it can stand on, with room for the horse in front.
  function findStop(d) {
    const all = G.cabins();
    if (!all.length) return null;
    const at = all[visits % all.length], near = all.filter(c => Math.hypot(c.x - at.x, c.y - at.y) < 260);
    const cx = near.reduce((s, c) => s + c.x + c.dx, 0) / near.length, cy = near.reduce((s, c) => s + c.y, 0) / near.length + 20;
    for (let r = 0; r <= 130; r += 8) for (let a = 0; a < 6.2; a += r ? Math.max(0.3, 10 / r) : 7) {
      const x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r * 0.6);
      let ok = y > 30 && y < G.WH - 16;
      for (let k = -18; k <= 40 && ok; k += 4) ok = G.drivable(x + k * d, y - 3) && G.drivable(x + k * d, y + 5);
      if (ok) return { x, y };
    }
    return null;
  }
  function arrive() {
    const d = visits % 2 ? -1 : 1, stop = findStop(d);
    if (!stop) { retry = 20; return; }
    forced = false; last = G.day(); visits++;
    const edge = side => ({ x: side < 0 ? -60 : G.WW + 60, y: stop.y }), from = edge(-d);
    rig = {
      phase: 'in', d, dir: d, stop, halt: { x: stop.x + d * HITCH, y: stop.y }, out: edge(d), hx: from.x, hy: from.y, sx: from.x - d * HITCH, sy: from.y,
      v: 0, vx: 0, route: null, stamp: -1, legs: [], stride: 0, toss: 0, puff: 1, pause: 0, told: false,
      call: null, round: 0, rounds: G.people().length < 5 ? 1 : 2, coat: Math.floor(hash2(G.world(), 41) * 4),
      horse: { ...BASE, x: 0, y: 0, ax: 9, ay: 13, shade: 6 }, cutter: { ...BASE, x: 0, y: 0, ax: 13, ay: 12, shade: 11, lines: [] }
    };
    place(rig);
  }

  /* ---------- getting about ---------- */
  const loud = x => { const v = G.view(); return Math.max(0, 1 - Math.abs(x - v.x - v.w / 2) / 560); };      // bells carry: heard before it is seen
  const nose = r => [r.hx + r.dir * 9, r.hy - 9];
  // The horse takes the way anyone would, at a trot (quicker on a path), and eases off as it comes up to a halt.
  // The sleigh comes along behind on the line the horse took. True once it is there.
  function go(r, to, dt, halting) {
    if (!r.route || r.stamp !== G.stamp()) { r.route = G.routeTo({ x: r.hx, y: r.hy }, to.x, to.y); r.stamp = G.stamp(); }
    const left = Math.hypot(to.x - r.hx, to.y - r.hy), ox = r.hx, oy = r.hy;
    r.v += ((18 + G.pace(r.hx, r.hy) * 1.2) * (halting && left < 44 ? Math.max(0.3, left / 44) : 1) - r.v) * Math.min(1, dt * 1.6);
    let d = r.v * dt;
    while (d > 0 && r.route.length) {
      const [px, py] = r.route[0], l = Math.hypot(px - r.hx, py - r.hy);
      if (l <= d) { r.hx = px; r.hy = py; r.route.shift(); } else { r.hx += (px - r.hx) / l * d; r.hy += (py - r.hy) / l * d; }
      d -= l;
    }
    const moved = Math.hypot(r.hx - ox, r.hy - oy);
    r.vx += ((r.hx - ox) / Math.max(dt, 1e-3) - r.vx) * Math.min(1, dt * 4);
    if (Math.abs(r.vx) > 6) r.dir = r.vx < 0 ? -1 : 1;     // it does not turn about for every step up or down the slope
    G.addWear(r.hx, r.hy, moved * 0.12);
    const dx = r.hx - r.sx, dy = r.hy - r.sy, l = Math.hypot(dx, dy * 1.45);
    if (l > HITCH) { const k = 1 - HITCH / l, px = r.sx, py = r.sy; r.sx += dx * k; r.sy += dy * k; G.addWear(r.sx, r.sy, Math.hypot(r.sx - px, r.sy - py) * 0.25); }
    const was = Math.floor(r.stride / 10);
    r.stride += moved;
    if (Math.floor(r.stride / 10) !== was) {                // every other footfall: the bells, a print, a little snow
      const v = loud(r.hx);
      if (v > 0) Snd.trot(G.pan(r.hx), v);
      G.print(r.hx - r.dir * 4, r.hy, 1); G.print(r.hx + r.dir * 3, r.hy - 1, 1);
      if (rand() < 0.35) G.burst(r.hx - r.dir * 6, r.hy, 1);
    }
    if (!r.told && Math.hypot(r.stop.x - r.hx, r.stop.y - r.hy) < 240) { r.told = true; G.say('Sleigh bells, somewhere close.', 6000); }
    return !r.route.length;
  }
  // One round: out from where it stands, a long loop above the stop or below it, and back to the same spot facing the
  // same way. The loops reach about as far as your land does.
  function loop(r, side) {
    const bb = G.bounds(), rx = clamp((bb.x1 - bb.x0) * 0.46, 110, 250), ry = clamp((bb.y1 - bb.y0) * 0.21, 36, 76), H = r.halt, out = [];
    for (let k = 1; k < 10; k++) {
      const a = k / 10 * 6.283, x = clamp(H.x + Math.sin(a) * rx * r.d, 12, G.WW - 12), y = clamp(H.y + side * ry * (1 - Math.cos(a)), 18, G.WH - 10);
      for (let n = 0, ok = false; n < 33 && !ok; n++) {     // the nearest ground it can cross, if this is a roof or a pond
        const q = n ? (n - 1) % 8 * 0.785 : 0, w = n ? Math.ceil(n / 8) * 8 : 0, px = x + Math.cos(q) * w, py = y + Math.sin(q) * w;
        if ((ok = G.drivable(px, py))) out.push({ x: px, y: py });
      }
    }
    out.push(H);
    return out;
  }
  function breath(r) { const [x, y] = nose(r); G.breath(x, y, r.dir); }
  function pullUp(r) {
    r.v = r.vx = 0; r.route = null;
    if (r.call) { r.call.over = true; r.call = null; }     // everybody out
    Snd.snort(G.pan(r.hx)); breath(r);
    r.phase = 'wait'; r.pause = r.round ? 3 : 1;
  }
  function leave(r) {
    if (r.call) { r.call.dead = r.call.over = true; r.call = null; }
    r.phase = 'out'; r.route = null;
  }
  function wait(r, dt) {
    if ((r.puff -= dt) < 0) { r.puff = 2 + rand() * 2.5; breath(r); if (rand() < 0.3) { r.toss = 0.5; if (loud(r.hx) > 0) Snd.trot(G.pan(r.hx), loud(r.hx) * 0.6); } }
    if (r.pause > 0) {
      if ((r.pause -= dt) > 0) return;
      const h = G.hour();
      if (r.round >= r.rounds || h > 17.8 || h < 6 || G.storm() > 0.5) { leave(r); return; }
      r.call = { visit: visits, stop: r.stop, seats: [null, null, null], on: new Set(), dead: false, over: false, t: 0, asked: 0 };
    }
    const c = r.call, held = c.seats.filter(Boolean).length, on = c.on.size;
    c.t += dt;
    if (c.asked < 2 && c.t > c.asked * 10) { c.asked++; G.callOut(c); }
    // off once everyone who said they were coming is in (after a moment, in case of one more, and a longer one for
    // somebody who would otherwise go round alone), and not kept waiting for ever
    if (on && ((on === held && (held === 3 || c.t > (on < 2 ? 18 : 8))) || c.t > 30)) {
      c.dead = true;
      r.phase = 'round'; r.legs = loop(r, r.round++ % 2 ? 1 : -1); r.route = null;
      G.moment('ride', r.sx, r.sy - 18, 'A sleigh ride, round the village and back.');
    } else if (!on && (c.t > (held ? 34 : 22) || G.storm() > 0.5)) leave(r);
  }
  function place(r) {
    const h = r.horse, c = r.cutter, f = r.v > 2 ? 'trot' + Math.floor(r.stride / 5) % 2 : r.toss > 0 ? 'trot' + Math.floor(r.toss * 9) % 2 : 'stand';
    h.x = Math.round(r.hx); h.y = Math.round(r.hy); h.z = f === 'trot1' ? 1 : 0; h.img = horseImg(r.coat, f, r.dir);
    c.x = Math.round(r.sx); c.y = Math.round(r.sy); c.img = cutterImg(r.dir);
    // a shaft from the sleigh to the horse's flank and, while the horse is out in front, the reins from the driver's hand to its neck
    c.lines = [[c.x + r.dir * 14, c.y - 4, h.x - r.dir * 8, h.y - 6 - h.z, 0]];
    if ((h.x - c.x) * r.dir > 18 && Math.abs(h.y - c.y) < 7) c.lines.push([c.x + r.dir * 8, c.y - 8, h.x - r.dir, h.y - 9 - h.z, 1]);
  }

  /* ---------- each frame ---------- */
  function update(dt) {
    if (!rig) { if ((retry -= dt) <= 0) { retry = 1; if (wanted()) arrive(); } return; }
    const r = rig;
    if (r.toss > 0) r.toss -= dt;
    if (r.phase === 'in') { if (go(r, r.halt, dt, true)) pullUp(r); }
    else if (r.phase === 'wait') wait(r, dt);
    else if (r.phase === 'round') { if (go(r, r.legs[0], dt, r.legs.length === 1)) { r.legs.shift(); r.route = null; if (!r.legs.length) pullUp(r); } }
    else if (go(r, r.out, dt)) { rig = null; return; }
    place(r);
  }
  const over = (e, w, h, x, y) => Math.abs(x - e.x) <= w && y >= e.y - h && y <= e.y + 1;
  // touched: the horse stamps and blows
  function poke(x, y) {
    if (!rig || !over(rig.horse, 9, 13, x, y)) return false;
    if (rig.v < 2) rig.toss = 0.7;
    Snd.snort(G.pan(rig.hx)); breath(rig);
    return true;
  }
  // pointed at: who this is and what they are about, as for a villager
  function who(x, y) {
    if (!rig) return null;
    if (over(rig.horse, 9, 13, x, y)) return { name: 'The horse', doing: rig.phase === 'wait' ? 'glad of a rest' : 'at a trot' };
    if (Math.abs(x - rig.cutter.x - rig.dir * 5) <= 3 && y >= rig.cutter.y - 12 && y <= rig.cutter.y - 5) return { name: 'The driver', doing: { in: 'on the way in', wait: rig.call ? 'waiting for passengers' : 'letting the horse stand', round: 'taking them round', out: 'on the way home' }[rig.phase] };
    return null;
  }
  const seat = k => ({ x: rig.cutter.x + rig.dir * SEATS[k][0], y: rig.cutter.y - (k === 2 ? 0.1 : 0.2), z: SEATS[k][1], dir: rig.dir, moving: rig.v > 2 });
  const room = (call, v) => call.dead ? -1 : v.kid && !call.seats[2] ? 2 : call.seats.findIndex((s, k) => k < 2 && !s);

  return {
    update, poke, who, seat, room,
    team: () => rig,                                    // Walk needs the hitch and the seats as the team turns
    entities: () => rig ? [rig.cutter, rig.horse] : [],
    // the lantern on the dash, once it is dark enough to want one
    lamp: () => rig && G.dark() > 0.3 ? { x: rig.cutter.x + rig.dir * 10, y: rig.cutter.y - 10 } : null,
    // the call that is open, if the sleigh is standing and taking people up
    call: () => rig && rig.call && !rig.call.dead ? rig.call : null,
    claim(call, v) { const k = room(call, v); if (k >= 0) call.seats[k] = v; return k; },
    // where to stand to climb into seat k: on the near side
    side: k => ({ x: rig.cutter.x + rig.dir * SEATS[k][0], y: rig.cutter.y + 4 }),
    // the afternoon takes its time while the sleigh is about
    slow: () => rig ? 0.035 : 0,
    keep: () => ({ last, visits }),
    restore(s) { if (s) { last = s.last ?? last; visits = s.visits | 0; } },
    // for the test drivers
    force() { if (!rig) { forced = true; retry = 0; } },
    info: () => rig ? { phase: rig.phase, round: rig.round, rounds: rig.rounds, horse: [rig.horse.x, rig.horse.y], sleigh: [rig.cutter.x, rig.cutter.y], stop: [rig.stop.x, rig.stop.y], riders: rig.call ? [...rig.call.on].map(v => v.name) : [], coming: rig.call ? rig.call.seats.filter(Boolean).length : 0 } : null
  };
}
