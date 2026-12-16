// Whoever is out walking: you. A figure drawn as the villagers are, steered with the keys (or sent somewhere with a tap),
// who leaves footprints and wears trails as they do, cannot walk through walls or trunks, and slides on the ice.
//
// And who can do what the children of the village do, with the one touch (E, or the button): take the sled that is on
// its rope behind them on a hill to the top and ride it down; roll a ball of snow about until it is big enough to be the
// bottom of a snowman, then two more for the rest; and, after snow, dig out a drifted path a shovelful at a time.
// The village's children join in (src/folk.js): one waits at the top of the hill and goes down when you do, one comes
// over to a snowman you have begun with a hat for him, and one who has stayed out late can be found by you.
import { interactions } from './interactions.js';
import { N_PEOPLE, snowPile } from '../sprites.js';

const WALK = 30, RUN = 58;                               // art pixels a second (villagers walk at about 20)
const GRAV = 120;                                        // how hard a slope pulls a sled: pixels a second, each second, on a slope of one in one
const PARTS = [3.5, 2.4, 1.8];                           // a snowman's three balls, bottom first, as the models have them (models-props.js)
const GROW = 0.05;                                       // what a ball gains across for every pixel it is rolled through open snow
// (everything here is in the map's own coordinates; the 3D view counts depth double, DZ, so steps are worked out there)
export function makeWalker(G, { DZ, ground, recs }) {
  const me = { who: 5, kid: true, x: 0, y: 0, dir: 1, pose: 'front', frame: 2, img: null, ax: 8, ay: 15, z: 0, held: null, walker: true,
    imgF: null, small: true, sh: true, box: null, born: -9, name: 'You', doing: 'out for a walk', tow: null, sled: null, prop: null };
  let goal = null, vx = 0, vy = 0, now = 0;
  const face = { x: 0, y: 1 };                           // the way they are facing, on the 3D ground
  let ride = null;                                       // on the sled, going down: { hl, vx, vz, air, up, peak, slow, t }
  let ball = null;                                       // a ball of snow being rolled: { x, y, s (its radius), r (as the view from above draws it) }
  let pile = null;                                       // a snowman begun, and how many of its three balls are on
  let busy = null;                                       // a moment in which nothing else can be done: a shovelful, a pat, a cheer, a spill
  let shovel = -9, nagged = -9, offer = null, offered = -9, hatAsked = -9;
  me.img = G.person(me.who, me.kid, 'front', 2, 1, null);

  const { solid, free } = ground;
  const play = interactions(G, { DZ, ground, recs }, me, face);
  const onIce = (x, y) => G.block(G.cell(x, y)) === 2;
  // how high the ground is, and which hill that is
  const high = (x, y) => { let h = 0; for (const p of G.hills()) h = Math.max(h, G.hillAt(x - p.x, y - p.y)); return h; };
  const hillBy = (x, y, r) => G.hills().find(p => Math.hypot((x - p.x) / 36, (y - p.y) / 20) < r) || null;
  const ahead = d => [me.x + face.x * d, me.y + face.y * d / DZ];

  function step(dx, dy) {
    // Check the whole stride even at a run on a slow frame. Slide along a wall
    // without taking the unchecked part of a diagonal step through its corner.
    const n = Math.ceil(Math.hypot(dx, dy * DZ) / 1.5);
    let moved = false;
    for (let i = 0; i < n; i++) {
      const x = me.x + dx / n, y = me.y + dy / n;
      if (!solid(x, y)) { me.x = x; me.y = y; }
      else if (dx && !solid(x, me.y)) me.x = x;
      else if (dy && !solid(me.x, y)) me.y = y;
      else break;
      moved = true;
    }
    return moved;
  }
  // Measure strides on the ground, after collisions. The planted boot and the
  // walking frame switch together, even when turning or changing speed.
  let nextStep = 1, foot = 1;
  function tread(ox, oy, running) {
    const dx = me.x - ox, dz = (me.y - oy) * DZ, d = Math.hypot(dx, dz);
    G.pack(me.x, me.y, Math.hypot(dx, me.y - oy) * .15 * (me.kid ? .6 : 1));
    const stride = (me.kid ? 4.6 : 5.8) * (running ? 1.28 : 1);
    while (nextStep <= d) {
      foot = -foot;
      const offset = foot * (me.kid ? .92 : 1.04);
      const x = ox + (dx * nextStep - dz * offset) / d;
      const y = oy + (dz * nextStep + dx * offset) / (d * DZ);
      G.bootprint(x, y, Math.atan2(dx, -dz) + foot * .1, foot * (me.kid ? .88 : 1));
      nextStep += stride;
    }
    nextStep -= d;
    me.frame = foot < 0 ? 1 : 0;
    me.stride = foot * Math.cos(Math.PI * Math.min(1,nextStep/stride));
  }
  const draw = () => { me.img = G.person(me.who, me.kid, me.pose, me.frame, me.dir, me.held); };
  function strike(name, f, dir) { me.pose = name; me.frame = f; if (dir) me.dir = dir; }

  /* ---------- the sled ---------- */
  // On a hill there is a sled on a rope behind you, as there is behind any child who sets out for one. It stays until
  // you have gone some way off.
  function haul() {
    const hl = hillBy(me.x, me.y, 1.1);
    if (hl && !me.tow) me.tow = { x: me.x - face.x * 6, y: me.y - face.y * 3, dir: 1, hl };
    const s = me.tow;
    if (!s) return;
    if (hl) s.hl = hl;
    if (s.hl.dead || Math.hypot(me.x - s.hl.x, (me.y - s.hl.y) * DZ) > 95) { me.tow = null; return; }
    const dx = me.x - s.x, dy = (me.y - s.y) * DZ, l = Math.hypot(dx, dy);
    if (l > 8) { s.x += dx * (l - 8) / l; s.y += dy * (l - 8) / l / DZ; }
  }
  function push() {
    const hl = me.tow.hl;
    ride = { hl, vx: face.x * 15, vz: face.y * 15, air: 0, up: 0, peak: 0, slow: 0, t: 0 };
    me.tow = null; goal = null;
    hl.gate = G.clock() + 1.4;                             // (the village's children wait their turn behind you)
    G.Snd.swish(G.pan(me.x));
  }
  // Down it goes: pulled by the slope under it, steered a little, slowing on the flat (hardly at all on ice) until it stops.
  function slide(dt, keys) {
    const r = ride, ox = me.x, oy = me.y;
    // (the slope under it is the hill's and the land's own: a run that comes off the hill onto falling ground goes on down it)
    const lie = G.land.grad(me.x, me.y), gx = (high(me.x + 1, me.y) - high(me.x - 1, me.y)) / 2 + lie[0], gz = (high(me.x, me.y + 0.5) - high(me.x, me.y - 0.5)) / 2 + lie[1];
    const onHill = high(me.x, me.y) > 0.05 || Math.hypot(lie[0], lie[1]) > 0.2, ice = onIce(me.x, me.y);
    if (!r.air) {
      r.vx -= gx * GRAV * dt; r.vz -= gz * GRAV * dt;
      const turn = ((keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0)) * 1.5 * dt;
      if (turn) { const c = Math.cos(turn), s = Math.sin(turn); [r.vx, r.vz] = [r.vx * c - r.vz * s, r.vx * s + r.vz * c]; }
      const k = Math.exp(-(ice ? 0.12 : onHill ? 0.2 : 0.95) * dt - (keys.has('b') ? 2.2 * dt : 0));
      r.vx *= k; r.vz *= k;
      const sp = Math.hypot(r.vx, r.vz), drop = onHill || ice ? 0 : 7 * dt;
      if (sp <= drop) r.vx = r.vz = 0; else if (drop) { r.vx *= (sp - drop) / sp; r.vz *= (sp - drop) / sp; }
    }
    const sp = Math.hypot(r.vx, r.vz);
    r.peak = Math.max(r.peak, sp); r.t += dt;
    const nx = me.x + r.vx * dt, ny = me.y + r.vz * dt / DZ;
    if (!ground.clear(ox, oy, nx, ny)) { tumble(); return; }
    me.x = nx; me.y = ny;
    // a jump has a lip of packed snow at the foot of its near side
    if (!r.air && r.hl.form === 'jump' && sp > 28 && Math.abs(me.x - r.hl.x) < 9 && oy - r.hl.y < 15.5 && me.y - r.hl.y >= 15.5) { r.air = 0.01; r.up = 10 + sp * 0.3; G.Snd.swish(G.pan(me.x)); }
    if (r.air) {
      r.air += r.up * dt; r.up -= 60 * dt;
      if (r.air <= 0) { r.air = 0; r.up = 0; G.burst(me.x, me.y, 5); G.Snd.plop(G.pan(me.x)); }
    } else if (sp > 18 && Math.random() < dt * 20) G.burst(me.x - r.vx / sp * 3, me.y - r.vz / sp * 1.5, 1);
    if (!onHill && !r.air) G.runners(me, ox, oy);
    if (sp > 3) { face.x = r.vx / sp; face.y = r.vz / sp; }
    strike(r.air > 2 ? 'up' : 'sit', 0, face.x < 0 ? -1 : 1);
    me.z = 2 + r.air;
    me.sled = { dir: me.dir, fx: face.x, fz: face.y, lift: r.air, hl: r.hl };      // a waiting child goes when you do
    api.moving = sp > 1;
    r.slow = sp < 5 && Math.hypot(gx, gz) < 0.12 ? r.slow + dt : 0;
    if (r.slow > 0.3 || r.t > 30) alight();
  }
  function alight(spilt) {
    const r = ride;
    ride = null; me.sled = null; me.z = 0; me.pose = 'front'; me.frame = 2;
    me.tow = { x: me.x, y: me.y, dir: 1, hl: r.hl };
    if (r.peak > 32 && !r.hl.dead) {
      G.ran(r.hl);
      G.moment('ownrun', me.x, me.y - 14, 'Down the hill, on a sled of your own.');
    }
    busy = spilt ? { kind: 'spill', t: 0, len: 1.2 } : r.peak > 32 ? { kind: 'cheer', t: 0, len: 0.7 } : null;
  }
  function tumble() {
    G.burst(me.x, me.y, 7); G.Snd.plop(G.pan(me.x));
    G.say('Over you go.', 2200);
    alight(true);
  }

  /* ---------- a snowman, a ball at a time ---------- */
  const partWanted = () => PARTS[pile ? pile.n : 0];
  const ripe = () => ball && ball.s >= partWanted() - 0.01;
  const mayRoll = () => !high(me.x, me.y) && G.openSnow(me.x, me.y) && G.openSnow(...ahead(5)) && (pile || !G.snowmenFull());
  function begin() {
    const [x, y] = ahead(3.5);
    ball = { x, y, s: 0.9, r: 1 };
    G.Snd.plop(G.pan(me.x));
  }
  function letGo() { G.burst(ball.x, ball.y, 3 + Math.round(ball.s)); ball = null; }
  // pushed along in front; it grows as it goes, in open snow, and packs down what it rolls over
  function roll(dt) {
    const b = ball, want = partWanted(), [tx, ty] = ahead(2.5 + b.s), px = b.x, py = b.y, k = Math.min(1, dt * 14);
    b.x += (tx - b.x) * k; b.y += (ty - b.y) * k;
    const d = Math.hypot(b.x - px, (b.y - py) * DZ);
    if (d > 0.001 && api.moving) {
      if (b.s < want && G.openSnow(b.x, b.y)) {
        b.s = Math.min(want, b.s + d * GROW);
        if (b.s >= want) { G.Snd.tick(); G.say(pile ? 'Big enough. Roll it up to the rest.' : 'Big enough. Find it a place to stand.', 4000); }
      }
      const w = b.s * 0.45;
      for (const o of b.s > 2 ? [-w, 0, w] : [0]) G.pack(b.x - face.y * o, b.y + face.x * o / DZ, d * 0.07 * b.s);
    }
    b.r = Math.max(1, Math.round(b.s * 0.85));
    if (pile && Math.hypot(b.x - pile.x, (b.y - pile.y) * DZ) < 5 + b.s) {      // up against the rest of him
      if (ripe()) stack();
      else if (now - nagged > 5) { nagged = now; G.say('It wants to be bigger than that. Keep rolling.', 3200); }
    }
  }
  function standIt() {
    const x = Math.round(ball.x), y = Math.round(ball.y), why = G.snowmanAt(x, y);
    if (why) { G.Snd.nope(); G.say(why, 3000); return; }
    goal = null;
    pile = { x, y, z: 0, n: 1, img: snowPile(1), ax: 3, ay: 4, small: true, sh: true, box: null, born: -9, imgF: null, walker: true };
    ball = null;
    G.burst(x, y, 4); G.Snd.plop(G.pan(x));
    G.say('That is the bottom of him. Two more, each smaller.', 4500);
    busy = { kind: 'pat', t: 0, len: 0.6 };
  }
  function stack() {
    const p = pile;
    ball = null; goal = null;   // the spot we were heading for now belongs to the snowman
    G.burst(p.x, p.y - 3 * p.n, 4); G.Snd.plop(G.pan(p.x));
    busy = { kind: 'pat', t: 0, len: 0.7 };
    if (p.n < 2) { p.n = 2; p.img = snowPile(2); p.ay = 7; G.say('And one more, for his head.', 3500); return; }
    pile = null;
    const it = G.makeSnowman(p.x, p.y);
    if (!it) { p.dead = true; G.say('There is no room for him here after all.', 3500); return; }
    p.made = it;                                           // (a child who came over to help has a hat for him)
    G.moment('ownman', it.x, it.y - 14, 'A snowman. One of yours, this time.');
    G.earn(3, it.x, it.y - 14, 'walking');
  }

  /* ---------- a shovel, after snow ---------- */
  const deep = () => { const [x, y] = ahead(4); return G.driftAt(x, y, 9) > 0.8; };
  function scoop() {
    const [x, y] = ahead(4);
    busy = { kind: 'scoop', t: 0, len: 0.95, x, y, done: false };
    goal = null;
  }

  // a moment that has to finish before anything else: no walking meanwhile
  function during(dt) {
    const b = busy;
    b.t += dt;
    if (b.kind === 'scoop') {
      strike('scoop', b.done ? 1 : 0, face.x < 0 ? -1 : 1);
      me.held = null;
      if (!b.done && b.t > 0.5) {
        b.done = true;
        const n = G.digOut(b.x, b.y, 10);
        G.Snd.scoop(G.pan(me.x));
        G.throwSnow(me.x, me.y - 3, -face.y, face.x / DZ);      // off to one side of the path
        shovel = now + 6;
        if (n > 0) G.helped(me);
      }
    } else if (b.kind === 'return') {
      me.held = null;
      if (b.t < .2) strike('bend',0);
      else strike('throw',b.t < .48 ? 0 : 1);
      if (b.t >= .48 && !b.done) {
        b.done = true;
        if (!b.child.hide) G.toss(me,b.child,4);
      }
    } else if (b.kind === 'pat') strike('bend', 0, face.x < 0 ? -1 : 1);
    else if (b.kind === 'cheer') strike('up', 0);
    else if (b.kind === 'spill') strike('lie', 0);
    if (b.t >= b.len) { busy = null; me.pose = 'front'; me.frame = 2; }
  }

  const lostHere = () => { const l = !ball && G.lost(); return l && Math.hypot(l.x - me.x, (l.y - me.y) * DZ) < 20 ? l : null; };
  // The label and the action are one choice. A tap that names a particular
  // object takes precedence over other things we happen to pass on the way.
  function choice() {
    if (busy || ride) return null;
    if (play.resting) return play.exit && { label: play.exit, act: play.stop };
    if (lostHere()) return { label: 'Found you!', act: G.foundThem };
    if (ball) return !pile && ripe() ? { label: 'Stand it here', act: standIt } : { label: 'Let it go', act: letGo };
    if (goal?.what) return { label: 'Stop walking', act: () => { goal = null; } };
    if (shovel > now && deep()) return { label: 'Shovel', act: scoop };
    if (me.tow && high(me.x, me.y) > 2.5) return { label: 'Sled down', act: push };
    const child = play.replyTo();
    if (child) return { label: 'Throw one back', act: () => throwBack(child) };
    const lantern = !play.carry && !me.tow && G.candles.offer(me);
    if (lantern) return lantern;
    const target = play.nearby();
    if (target) return { label: target.label, target };
    if (deep()) return { label: 'Shovel', act: scoop };
    if (me.tow && !goal && hillBy(me.x,me.y,1.1)) return { label: 'Pull sled uphill', act: api.takeSled };
    if (mayRoll()) return { label: pile ? (pile.n > 1 ? 'Roll his head' : 'Roll his middle') : 'Roll a snowball', act: begin };
    return null;
  }
  function throwBack(child) {
    me.returnTo = null;
    api.turn(child.x-me.x,(child.y-me.y)*DZ);
    busy = { kind: 'return', t: 0, len: .8, child };
  }
  function use(t) {
    goal = null; offered = -9; vx = vy = 0;
    if (t.d > .1) api.turn(t.x-me.x,(t.y-me.y)*DZ);
    if (t.item === lostHere()?.v && G.foundThem()) return;
    if (t.item === play.replyTo()) { throwBack(t.item); return; }
    play.use(t);
    draw();
  }
  function approach(t) {
    const gap = t.role === 'pond' || t.role === 'spring' ? 0 : Math.min(.85,5/(t.d || 1));
    return ground.route(me, t.x+(me.x-t.x)*gap, t.y+(me.y-t.y)*gap);
  }
  function arrived(t) {
    if (t.item === play.replyTo()) return true;
    return play.inReach(t,t.role === 'pond' ? 1.5 : ['dog','cat'].includes(t.role) ? 5.5 : 8);
  }
  function followPath(dt) {
    goal.t += dt;
    if (goal.t > 45) { goal = null; return; }
    const t = goal.what && play.resolve(goal.what);
    if (goal.what && !t) { goal = null; return; }
    if (t && arrived(t)) { use(t); return; }
    const end = goal.path.at(-1);
    if (t && goal.t >= goal.check && Math.hypot(t.x-end[0],(t.y-end[1])*DZ) > 8) {
      goal.check = goal.t+.3;
      const path = approach(t);
      if (!path) { goal = null; return; }
      goal.path = path;
    }
    const path = goal.path;
    while (path.length > 1 && Math.hypot(path[0][0]-me.x,(path[0][1]-me.y)*DZ) < 1.5
      && ground.clear(me.x,me.y,...path[1])) path.shift();
    const [x,y] = path[0], dx = x-me.x, dy = (y-me.y)*DZ, d = Math.hypot(dx,dy);
    if (path.length === 1 && d < 1.45) {
      if (t && play.inReach(t)) use(t);
      else { goal = null; vx = vy = 0; if (t) G.say('Out of reach.',1800); }
    } else if (d) return [dx/d,dy/d,d];
  }

  const api = {
    me, face,
    get x() { return me.x; }, get y() { return me.y; },
    moving: false, ahead: null,
    arrive(view) { api.put(view.x, view.y + 20); },
    put(x, y) { play.clear(); offered = -9; ground.refresh(); [me.x, me.y] = free(x, y); goal = null; vx = vy = 0; nextStep = 1; },
    // a tap on the snow (or on something: then, once there, touch it)
    preview(what) {
      if (busy || ride || ball) return null;
      if (what.part === 'sled') return high(me.x,me.y) > 2.5 ? 'Sled down' : 'Pull sled uphill';
      if (what.item === me) return api.offer()?.label;
      if (play.here(what)) return play.exit;
      if (what.item?.type === 'pond' && !what.part && play.skating) return null;
      return play.resolve(what)?.label;
    },
    takeSled() {
      if (!me.tow || busy || ride || ball) return;
      const hill = me.tow.hl;
      if (high(me.x,me.y) > 2.5) push();
      else api.goTo(hill.x,hill.y);
    },
    goTo(x, y, what) {
      if (busy || ride) return;
      offered = -9;
      if (play.here(what)) { play.stop(); goal = null; return; }
      if (play.resting) play.stop();
      const t = what && !ball && !(what.item.type === 'pond' && !what.part && play.skating) && play.resolve(what);
      if (t && !play.resting && arrived(t)) { use(t); return; }
      const path = t ? approach(t) : ground.route(me,x,y);
      goal = path ? { path, what: t ? what : null, t: 0, check: .3 } : null;
      if (!path) G.say('No path from here.', 1800);
    },
    doing: () => ride ? 'sledding' : busy ? busy.kind : ball ? 'rolling a ball of snow' : play.doing || (goal ? (goal.what ? 'going over to something' : 'walking over there') : api.moving ? 'walking' : 'standing'),
    resting: () => play.resting,
    busy: () => !!(busy || ride || ball || play.resting),
    pile: () => pile,
    // (for the test scripts) how things stand
    state: () => ({ doing: api.doing(), tow: !!me.tow, high: +high(me.x, me.y).toFixed(1), speed: ride ? Math.round(Math.hypot(ride.vx, ride.vz)) : 0, ball: ball ? +ball.s.toFixed(2) : null, pile: pile ? pile.n : 0, offer: (choice() || {}).label || null, z: +me.z.toFixed(1), balls: G.balls().length, face: [+face.x.toFixed(2), +face.y.toFixed(2)] }),
    // face that way (on the 3D ground), as the picture of somebody standing shows it too
    turn(x, y) {
      const l = Math.hypot(x, y) || 1;
      face.x = x / l; face.y = y / l;
      if (Math.abs(y) > Math.abs(x) * 1.1) me.pose = y < 0 ? 'back' : 'front'; else { me.pose = 'side'; me.dir = x < 0 ? -1 : 1; }
    },
    dress() {
      me.who = (me.who + 1) % N_PEOPLE;
      if (me.who % 3 === 0) me.kid = !me.kid;
      G.Snd.tick();
    },
    offer() {
      if (now - offered > .1) { offered = now; offer = choice(); }
      return offer ? { label: offer.label } : null;
    },
    hint() {
      if (ride) return 'A and D to steer.';
      if (play.resting) return '';
      if (play.carry === 'wood') return 'Carry the log to a fire ring.';
      if (me.held === 'lantern' && G.candles.carrying(me)) return 'Find a clear stretch of bank to leave your light.';
      if (ball) return ripe() ? (pile ? 'Big enough. Roll it up to the rest.' : 'Big enough. E to stand it here.') : 'Roll it about in open snow until it is big enough.';
      if (lostHere()) return 'Somebody is out looking for ' + lostHere().v.name + '. E to say so.';
      if (me.tow) return high(me.x, me.y) > 2.5 ? 'E to sled down.' : 'There is a sled on the rope behind you. Pull it up the hill.';
      return '';
    },
    touch() {
      if (busy || ride) return false;
      const o = choice(), recent = now-offered <= .1;
      if (!o) return false;
      offered = -9;
      if (o.target) {
        // A moving target can cross paths with a neighbour between the last
        // button paint and the keypress. Honour the displayed choice.
        const picked = recent && offer?.target && play.resolve(offer.target);
        const t = picked && play.inReach(picked) ? picked : o.target;
        if (t.d > 7 && ['cat','dog','swing','loft','bench','rinkSeat','fireside'].includes(t.role)) api.goTo(t.x,t.y,t);
        else use(t);
      } else { goal = null; o.act(); }
      return true;
    },
    // back up to the view from above: whatever was in hand is put down
    leave() {
      play.clear(); offered = shovel = -9;
      if (ride) { ride = null; me.sled = null; }
      if (ball) ball = null;
      busy = null; goal = null; me.tow = null; me.prop = null; me.z = 0; me.held = null;
      me.pose = 'front'; me.frame = 2; draw();
    },
    update(dt, keys, yaw) {
      now += dt;
      const fwd = +keys.has('f') - +keys.has('b'), side = +keys.has('r') - +keys.has('l');
      play.update(dt, fwd || side || goal, onIce(me.x,me.y));
      if (play.resting) { api.moving = false; vx = vy = 0; draw(); return; }
      // A snowman can be finished, or a tree grow, where someone stood.
      if (solid(me.x, me.y)) [me.x, me.y] = free(me.x, me.y);
      me.prop = null; me.stride = null;
      if (pile && G.items().some(it => !it.flat && Math.abs(it.x - pile.x) < 5 && Math.abs(it.y - pile.y) < 3)) { pile.dead = true; pile = null; }      // something has been put where it stood
      // a snowman begun: a child who is about comes over to see (asked for now and then, until one is free to)
      if (pile && !pile.helper && now - hatAsked > 2.5) { hatAsked = now; G.wantHat(pile); }
      if (ride) { slide(dt, keys); if (ride || busy) { draw(); return; } }
      if (busy) { api.moving = false; vx = vy = 0; during(dt); haul(); draw(); return; }
      // which way the keys say, as the camera sees it
      let mx = 0, my = 0, travel = Infinity;
      if (fwd || side) {
        goal = null;
        mx = -Math.sin(yaw) * fwd + Math.cos(yaw) * side; my = -Math.cos(yaw) * fwd - Math.sin(yaw) * side;
      } else if (goal) {
        const next = followPath(dt);
        if (next) [mx,my,travel] = next;
        else if (play.resting) { api.moving = false; draw(); return; }
      }
      const l = Math.hypot(mx, my), ice = onIce(me.x, me.y);
      // (a ball of snow is slow going, the bigger the slower; and so is a sled, uphill)
      const sp = (keys.has('run') && !ball ? RUN : WALK) * (ice ? play.skating ? 1.6 : 1.15 : 1) * (ball ? 1 - 0.09 * ball.s : me.tow && high(me.x, me.y) > 1 ? 0.8 : 1);
      const ox = me.x, oy = me.y;
      if (ice && !goal) {                                 // on the ice you keep going, and turn slowly
        const k = Math.min(1, dt * (play.skating && l ? 3 : 1.6));
        vx += ((l ? mx / l * sp : 0) - vx) * k; vy += ((l ? my / l * sp : 0) - vy) * k;
      } else {
        const speed = dt > 0 ? Math.min(sp, travel/dt) : sp;
        vx = l ? mx / l * speed : 0; vy = l ? my / l * speed : 0;
      }
      const moved = (vx || vy) && step(vx * dt, vy * dt / DZ);      // (vx, vy are on the 3D ground)
      if (!moved) { vx = vy = 0; if (goal && l) goal = null; }
      api.moving = Math.hypot(me.x - ox, (me.y - oy) * DZ) > 0.01;
      if (api.moving) {
        const dx = me.x - ox, dy = me.y - oy;
        if (l) { api.ahead = Math.atan2(-mx, -my); api.turn(mx, my); }
        if (Math.abs(dy) > Math.abs(dx) * 1.1) me.pose = dy < 0 ? 'back' : 'front';
        else { me.pose = 'side'; me.dir = dx < 0 ? -1 : 1; }
        if (ice) {
          me.frame = l < .1 ? 2 : Math.floor(now * (me.kid ? 6.5 : 5) * (sp > WALK * 1.2 ? 1.5 : 1)) % 2;
          nextStep = 1;
        } else tread(ox, oy, sp > WALK * 1.2);
      } else me.frame = 2;
      haul();
      if (ball) { roll(dt); me.prop = ball; }
      if (play.skating) me.pose = 'skate';
      else if (me.pose === 'skate') api.turn(face.x,face.y);
      me.held = play.carry || (shovel > now ? 'shovel' : (!me.kid && G.light().night > .3 || !ball && !me.tow && G.candles.carrying(me)) ? 'lantern' : null);
      draw();
      me.z = 0;
    }
  };
  return api;
}
