// Whoever is out walking: you. A figure drawn as the villagers are, steered with the keys (or sent somewhere with a tap),
// who leaves footprints and wears trails as they do, cannot walk through walls or trunks, and slides on the ice.
import { N_PEOPLE } from '../sprites.js';

const WALK = 30, RUN = 58;                               // art pixels a second (villagers walk at about 20)

// (everything here is in the map's own coordinates; the 3D view counts depth double, DZ, so steps are worked out there)
export function makeWalker(G, { DZ }) {
  const me = { who: 5, kid: true, x: 0, y: 0, dir: 1, pose: 'front', frame: 2, img: null, ax: 8, ay: 15, z: 0, held: null, walked: 0, foot: 1, walker: true,
    imgF: null, small: true, sh: true, box: null, born: -9, name: 'You', doing: 'out for a walk' };
  let goal = null, vx = 0, vy = 0;
  me.img = G.person(me.who, me.kid, 'front', 2, 1, null);

  const solid = (x, y) => {
    if (x < 4 || y < 6 || x > G.WW - 4 || y > G.WH - 3) return true;
    const i = G.cell(x, y), b = G.block(i);
    return b === 1 || b === 3 || G.soft(i) === 1 && solidTrunk(x, y);
  };
  // trunks and rocks are only soft to the villagers' route-finder; you bump into them, but only near their middle
  const solidTrunk = (x, y) => {
    for (const it of G.items()) {
      if (Math.abs(it.x - x) > 6 || Math.abs(it.y - 1 - y) > 3) continue;
      if (it.type === 'pine' || it.type === 'oak' || it.type === 'rock' || it.type === 'woodpile') return Math.abs(it.x - x) < (it.type === 'rock' ? 5 : 2.5) && Math.abs(it.y - 1 - y) < 2.5;
    }
    return false;
  };
  const onIce = (x, y) => G.block(G.cell(x, y)) === 2;

  function free(x, y) {
    for (let r = 0; r < 200; r += 4) for (let a = 0; a < 16; a++) {
      const px = x + Math.cos(a / 16 * 6.283) * r, py = y + Math.sin(a / 16 * 6.283) * r;
      if (!solid(px, py) && !solid(px - 3, py) && !solid(px + 3, py)) return [px, py];
      if (!r) break;
    }
    return [x, y];
  }
  function step(dx, dy) {
    const nx = me.x + dx, ny = me.y + dy;
    if (!solid(nx, ny)) { me.x = nx; me.y = ny; return true; }
    if (dx && !solid(nx, me.y)) { me.x = nx; return true; }      // slide along whatever is in the way
    if (dy && !solid(me.x, ny)) { me.y = ny; return true; }
    return false;
  }

  const api = {
    me,
    get x() { return me.x; }, get y() { return me.y; },
    moving: false, ahead: null,
    arrive(view) { [me.x, me.y] = free(view.x, view.y + 20); goal = null; vx = vy = 0; },
    put(x, y) { [me.x, me.y] = free(x, y); },
    // a tap on the snow (or on something: then, once there, touch it)
    goTo(x, y, what) { goal = { x, y, what, t: 0 }; },
    doing: () => goal ? (goal.what ? 'going over to something' : 'walking over there') : api.moving ? 'walking' : 'standing',
    dress() {
      me.who = (me.who + 1) % N_PEOPLE;
      if (me.who % 3 === 0) me.kid = !me.kid;
      G.Snd.tick();
    },
    // touch whatever is just in front: as a click on it would from above
    touch() {
      const fx = me.pose === 'side' ? me.dir : 0, fy = me.pose === 'front' ? 1 : me.pose === 'back' ? -1 : 0;
      for (const d of [5, 9, 14, 20]) for (const h of [2, 6, 10, 15, 22, 30]) {
        if (G.poke(me.x + fx * d, me.y + fy * d - h)) return true;
      }
      return false;
    },
    update(dt, keys, yaw) {
      // which way the keys say, as the camera sees it
      const fwd = (keys.has('f') ? 1 : 0) - (keys.has('b') ? 1 : 0), side = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0);
      let mx = 0, my = 0;
      if (fwd || side) {
        goal = null;
        mx = -Math.sin(yaw) * fwd + Math.cos(yaw) * side; my = -Math.cos(yaw) * fwd - Math.sin(yaw) * side;
      } else if (goal) {
        const dx = goal.x - me.x, dy = (goal.y - me.y) * DZ, d = Math.hypot(dx, dy);
        goal.t += dt;
        if (d < (goal.what ? 9 : 2) || goal.t > 20) {
          const what = goal.what; goal = null;
          if (what) { me.dir = what.x < me.x ? -1 : 1; me.pose = 'side'; if (!G.poke(what.x, what.y - 4) && !G.poke(what.x, what.y - 10)) G.poke(what.x, what.y - (what.h || 16) / 2); }
        } else { mx = dx / d; my = dy / d; }
      }
      const l = Math.hypot(mx, my), ice = onIce(me.x, me.y);
      const sp = (keys.has('run') ? RUN : WALK) * (ice ? 1.15 : 1);
      const ox = me.x, oy = me.y;
      if (ice) {                                          // on the ice you keep going, and turn slowly
        const k = Math.min(1, dt * 1.6);
        vx += ((l ? mx / l * sp : 0) - vx) * k; vy += ((l ? my / l * sp : 0) - vy) * k;
      } else { vx = l ? mx / l * sp : 0; vy = l ? my / l * sp : 0; }
      const moved = (vx || vy) && step(vx * dt, vy * dt / DZ);      // (vx, vy are on the 3D ground)
      if (!moved) { vx = vy = 0; if (goal && !goal.what) goal = null; }
      api.moving = Math.hypot(me.x - ox, (me.y - oy) * DZ) > 0.01;
      if (api.moving) {
        const dx = me.x - ox, dy = me.y - oy;
        if (l) api.ahead = Math.atan2(-mx, -my);
        if (Math.abs(dy) > Math.abs(dx) * 1.1) me.pose = dy < 0 ? 'back' : 'front';
        else { me.pose = 'side'; me.dir = dx < 0 ? -1 : 1; }
        me.frame = Math.floor(G.clock() * (me.kid ? 6.5 : 5) * (sp > WALK * 1.2 ? 1.5 : 1)) % 2;
        if (ice && l < 0.1) me.frame = 2;
        G.tread(me, ox, oy);
      } else me.frame = 2;
      me.held = !me.kid && G.light().night > 0.3 ? 'lantern' : null;
      me.img = G.person(me.who, me.kid, me.pose, me.frame, me.dir, me.held);
      me.z = 0;
    }
  };
  return api;
}
