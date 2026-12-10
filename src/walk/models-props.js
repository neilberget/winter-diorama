// Small things in 3D: rocks, lanterns, snowmen, wells, bird tables, woodpiles, fires, forts, presents, and what stands on
// a hill. Simple honest solids at art-pixel scale, in the sprites' own colours (see look() in sprites.js), with snow on
// top wherever the 2D picture has it. Depth counts double (DZ): a ring 7 across on the map is 7 across here, but a 2D
// offset of 2 rows down the screen is 4 units toward the viewer.
//
// Each shape is one mesh of vertex-coloured boxes and balls, made once for its key and shared by every item that looks
// the same. Only what changes by the hour (a lamp's glass, flames, embers, torches) is a mesh of its own, with a shared
// material whose colour the update sets.
import { THREE, DZ, VERTEX, glowing, lambert, tex } from './kit.js';
import { flames, hillAt, HH, HILL_TORCH } from '../sprites.js';
import { rng, hash2 } from '../util.js';

const SRGB = THREE.SRGBColorSpace;

/* ---------- a builder: boxes and balls with a colour per face, merged into one geometry ---------- */
// cols is '#hex' for every face, or { t: top, s: sides, e: ends (the faces toward +Z and -Z), b: bottom }.
function parts() {
  const pos = [], nor = [], col = [], c = new THREE.Color(), rgb = new Map(), v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
  const C = hex => { let k = rgb.get(hex); if (!k) { c.setStyle(hex, SRGB); rgb.set(hex, k = [c.r, c.g, c.b]); } return k; };
  function add(geo, cols, m) {
    const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal;
    nm.getNormalMatrix(m);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m); n.fromBufferAttribute(N, i);
      // which face is it on, before it is turned: so a tilted box keeps its snow on what was its top
      const hex = typeof cols === 'string' ? cols : n.y > 0.5 ? cols.t || cols.s : n.y < -0.5 ? cols.b || cols.s : Math.abs(n.z) > 0.5 ? cols.e || cols.s : cols.s;
      n.applyMatrix3(nm).normalize();
      pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); col.push(...C(hex));
    }
    g.dispose(); if (g !== geo) geo.dispose();
  }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), T = new THREE.Vector3();
  const at = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => M.compose(T.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz));
  const api = {
    // a box w by h by d, standing on y, centred on x and z; r turns it [rx, ry, rz] about the middle of its base
    box(x, y, z, w, h, d, cols, r) {
      const g = new THREE.BoxGeometry(w, h, d); g.translate(0, h / 2, 0);
      add(g, cols, at(x, y, z, ...(r || [0, 0, 0]))); return api;
    },
    // a ball of radius r centred at (x, y, z), squashed by s = [sx, sy, sz]
    ball(x, y, z, r, cols, s, seg = 9) {
      add(new THREE.SphereGeometry(r, seg, Math.max(5, seg - 3)), cols, at(x, y, z, 0, 0, 0, ...(s || [1, 1, 1]))); return api;
    },
    // a short upright cylinder (a disc on the ground, a ring of stone), rx across and rz deep
    drum(x, y, z, rx, rz, h, cols, seg = 12) {
      const g = new THREE.CylinderGeometry(1, 1, h, seg); g.translate(0, h / 2, 0);
      add(g, cols, at(x, y, z, 0, 0, 0, rx, 1, rz)); return api;
    },
    geometry() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.computeBoundingSphere();
      return g;
    }
  };
  return api;
}

// Geometry made once per key, a fresh mesh of it for every item.
const geos = new Map();
function shared(key, make) {
  let g = geos.get(key);
  if (!g) { const b = make(); g = b.geometry ? b.geometry() : b; geos.set(key, g); }
  const m = new THREE.Mesh(g, VERTEX); m.castShadow = true; m.receiveShadow = true;
  return m;
}
// Voxels with a colour per cell, x and z centred on whole numbers (a voxel at 0 runs from -0.5 to 0.5).
function vox(key, fill) {
  return shared(key, () => {
    const cells = new Map(), k = (x, y, z) => x + ',' + y + ',' + z;
    fill((x, y, z, hex) => { if (hex) cells.set(k(x, y, z), hex); else cells.delete(k(x, y, z)); }, (x, y, z) => cells.has(k(x, y, z)));
    const F = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    const pos = [], nor = [], col = [], c = new THREE.Color();
    for (const [key2, hex] of cells) {
      const [x, y, z] = key2.split(',').map(Number);
      c.setStyle(hex, SRGB);
      for (const [a, bb, d] of F) {
        if (cells.has(k(x + a, y + bb, z + d))) continue;
        // the face's four corners, from the unit cube centred on (x, y + 0.5, z)
        const u = a ? [0, 1, 0] : [1, 0, 0], w = d ? [0, 1, 0] : bb ? [0, 0, 1] : [0, 0, 1];
        const cx = x + a / 2, cy = y + 0.5 + bb / 2, cz = z + d / 2;
        const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => [cx + (u[0] * s + w[0] * t) / 2, cy + (u[1] * s + w[1] * t) / 2, cz + (u[2] * s + w[2] * t) / 2]);
        // wind them to face outward
        const e1 = [q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]], e2 = [q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2]];
        const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        const ord = cr[0] * a + cr[1] * bb + cr[2] * d > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
        for (const i of ord) { pos.push(...q[i]); nor.push(a, bb, d); col.push(c.r, c.g, c.b); }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeBoundingSphere();
    return geo;
  });
}
const group = (...kids) => { const g = new THREE.Group(); for (const k of kids) if (k) g.add(k); return g; };
// Something that gives light should not throw a shadow (the world turns shadows on for every mesh it is given).
function noShadow(m) { Object.defineProperty(m, 'castShadow', { get: () => false, set() {} }); return m; }

const SNOW = '#f4f8fd', SNOWB = '#f8fbff', COAL = '#2b2f3f';

/* ---------- lamps: glass that is lit at night unless the lamp is out ---------- */
// The glass is lit by the light like anything else by day, and gives its own as the lamps come on (now.L).
const GLASS = '#aeb9cc', WARM = new THREE.Color().setStyle('#ffd98a', SRGB), WARM2 = new THREE.Color().setStyle('#ffe9a8', SRGB);
const glassLit = new THREE.MeshLambertMaterial({ color: new THREE.Color().setStyle(GLASS, SRGB) });
const glassDim = new THREE.MeshLambertMaterial({ color: new THREE.Color().setStyle(GLASS, SRGB) });
const glassOut = lambert(GLASS);
let lampT = -1;
function lampsFollow(now) {
  if (now.t === lampT) return;
  lampT = now.t;
  glassLit.emissive.copy(WARM2).multiplyScalar(now.L);
  glassDim.emissive.copy(WARM).multiplyScalar(now.L * (0.45 + 0.15 * Math.sin(now.t * 7.3) * Math.sin(now.t * 3.1)));
}
// one head of a lamp: a box of glass w across between four dark corner bars, h tall, standing on y
function glass(x, y, z, w, h) {
  const g = new THREE.BoxGeometry(w + 0.2, h, w + 0.2); g.translate(x, y + h / 2, z);
  const m = new THREE.Mesh(g, glassOut); m.receiveShadow = true;
  return noShadow(m);
}
const corners = (b, x, y, z, w, h) => { const o = (w + 1) / 2; for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(x + sx * o, y, z + sz * o, 1, h, 1, COAL); };
// Give a model its heads of glass, and an update that lights them (or not: a lamp blown out, or dim and guttering).
function lamped(model, heads, dim) {
  for (const h of heads) model.add(h);
  model.userData.update = (it, now) => {
    lampsFollow(now);
    const mat = it.out || now.L < 0.02 ? glassOut : dim ? glassDim : glassLit;
    for (const h of heads) h.material = mat;
  };
  return model;
}

function lantern(it) {
  switch (it.form) {
    case 'new': case 'dim': {
      // the LAMP sprite: a foot, a post six high, a head of glass two high under a cap, and snow on the cap
      const m = shared('lantern:' + it.form, () => {
        const b = parts();
        b.box(0, 0, 0, 3, 1, 3, COAL).box(0, 1, 0, 1, 6, 1, COAL).box(0, 7, 0, 3, 1, 3, COAL);
        corners(b, 0, 8, 0, 1, 2);
        b.box(0, 10, 0, 3, 1, 3, COAL);
        if (it.form === 'dim') b.box(0, 11, 0, 3.4, 1, 3.4, SNOW).box(0, 12, 0, 1.6, 0.6, 1.6, SNOW);      // snowed up: nobody tends it
        else b.box(0, 11, 0, 2, 0.7, 2, SNOW);
        return b;
      });
      return lamped(group(m), [glass(0, 8, 0, 1, 2)], it.form === 'dim');
    }
    case 'twin': {
      const m = shared('lantern:twin', () => {
        const b = parts();
        b.box(0, 0, 0, 3, 1, 3, COAL).box(0, 1, 0, 1, 7, 1, COAL).box(0, 8, 0, 9, 1, 1, COAL);
        for (const x of [-3, 3]) { b.box(x, 8, 0, 3, 1, 3, COAL); corners(b, x, 9, 0, 1, 2); b.box(x, 11, 0, 3, 1, 3, COAL).box(x, 12, 0, 2, 0.7, 2, SNOW); }
        return b;
      });
      return lamped(group(m), [glass(-3, 9, 0, 1, 2), glass(3, 9, 0, 1, 2)]);
    }
    case 'post': {
      // the street lamp: taller, with a collar, a head of glass three high, a wide cap with snow on it, and a finial
      const m = shared('lantern:post', () => {
        const b = parts();
        b.box(0, 0, 0, 3, 1, 3, COAL).box(0, 1, 0, 1, 9, 1, COAL).box(0, 9, 0, 3, 1, 3, COAL).box(0, 10, 0, 1, 1, 1, COAL);
        b.box(0, 10.6, 0, 3, 0.4, 3, COAL); corners(b, 0, 11, 0, 1, 3);
        b.box(0, 14, 0, 5, 1, 5, COAL).box(0, 15, 0, 3.4, 0.8, 3.4, SNOW).box(0, 15.8, 0, 1, 1, 1, COAL);
        return b;
      });
      return lamped(group(m), [glass(0, 11, 0, 1, 3)]);
    }
  }
  return null;
}

/* ---------- rocks ---------- */
const GREY = ['#7f7f8a', '#696974', '#696974'];
// A boulder of voxels the size makeRock gives this seed: rx across each way, a little deeper than wide, ry + 2 high,
// grey with a cap of snow on every column (or moss, or bare stone for a skaters' rock).
function boulder(seed, form) {
  const r = rng(seed), rx = 3 + Math.floor(r() * 3), ry = 2 + Math.floor(r() * 2);
  const a = rx + 0.6, c = rx * 0.95 + 0.4, H = ry + 2.2;
  return vox('rock:' + form + ':' + seed, (put) => {
    for (let x = -rx; x <= rx; x++) for (let z = -Math.ceil(c); z <= Math.ceil(c); z++) {
      const d = (x / a) ** 2 + (z / c) ** 2;
      if (d >= 1) continue;
      const h = Math.max(1, Math.round(H * Math.sqrt(1 - d) * (0.88 + 0.24 * hash2(x * 7 + seed, z * 5))));
      for (let y = 0; y < h; y++) {
        let col = GREY[Math.floor(hash2(x + y * 13 + seed, z * 3 + y) * 3)];
        if (y === h - 1) {
          if (form === 'mossy') col = hash2(x, z + seed) < 0.15 ? '#f1f6fc' : hash2(x + 3, z) < 0.35 ? '#5f7a48' : '#86a05c';
          else if (form === 'seat') col = hash2(x, z + seed) < 0.12 ? '#f1f6fc' : '#9a9aa6';
          else col = '#f1f6fc';
        } else if (form === 'mossy' && y === h - 2 && hash2(x, z) < 0.4) col = '#5f7a48';
        put(x, y, z, col);
      }
    }
    if (form === 'den') {      // a dark way in at the foot of the front, with straw at the mouth
      const front = x => { let z = Math.ceil(c); while (z > -c && !((x / a) ** 2 + (z / c) ** 2 < 1)) z--; return z; };
      for (let x = -1; x <= 1; x++) { const z = front(x); for (let y = 0; y < 2; y++) { put(x, y, z, null); put(x, y, z - 1, '#231c22'); } }
      put(-2, 0, front(-2) + 1, '#8f8463'); put(2, 0, front(2) + 1, '#a89a72');
    }
  });
}
function rock(it) {
  switch (it.form) {
    case 'rock': case 'den': case 'mossy': return boulder(it.seed, it.form);
    case 'seat': {
      const r = rng(it.seed), rx = 3 + Math.floor(r() * 3);
      // and a pair of skates left against it, on the right
      const sk = shared('skates', () => {
        const b = parts();
        for (const z of [-1, 1.2]) b.box(0, 0.6, z, 3, 0.5, 1, '#c3ccd9').box(-0.5, 1.1, z, 2, 2, 1, '#6f5340').box(0.8, 1.1, z, 1, 1, 1, '#6f5340');
        return b;
      });
      sk.position.set(rx + 2.5, 0, 2);
      return group(boulder(it.seed, 'seat'), sk);
    }
    case 'cairn': return shared('cairn', () => {
      const b = parts(), st = { t: '#7f7f8a', s: '#7f7f8a' };
      b.box(0, 0, 0, 6, 2, 7, st).box(0, 2, 0, 5, 1, 6, SNOW);
      b.box(0.3, 3, 0, 4, 2, 5, { s: '#696974' }, [0, 0.3, 0]).box(0.3, 5, 0, 3, 1, 4, SNOW, [0, 0.3, 0]);
      b.box(0.5, 6, -0.2, 3, 2, 3, st, [0, -0.2, 0]).box(0.5, 8, -0.2, 1.4, 0.8, 1.4, SNOW);
      return b;
    });
    case 'mound': return vox('mound', put => {
      for (let x = -5; x <= 5; x++) for (let z = -5; z <= 5; z++) {
        const d = (x / 5.6) ** 2 + (z / 5.4) ** 2;
        if (d >= 1) continue;
        const h = Math.max(1, Math.round(4.2 * Math.sqrt(1 - d)));
        for (let y = 0; y < h; y++) put(x, y, z, SNOW);
      }
    });
  }
  return null;
}

/* ---------- snowmen ---------- */
const SCARVES = [['#a8443f', '#86343a', '#4d7a5a', '#3b6047'], ['#3d7f86', '#2f656b', '#c99a45', '#a47a33'], ['#c99a45', '#a47a33', '#44629c', '#34497a'], ['#4d7a5a', '#3b6047', '#a8443f', '#86343a'], ['#6d5a8c', '#56466f', '#c8703a', '#9c5230']];
const STICK = '#4a3d38', CARROT = '#d9823f';
// A snowman of three balls, centred on x, with a face, two buttons, stick arms and a scarf, all toward +Z.
// s scales him (the little one of a family), lean tips him over to the right (slumped).
function snowman(b, x, sc, o = {}) {
  const s = o.s || 1, lean = o.lean || 0, arms = o.arms !== false;
  const r1 = 3.5 * s, r2 = 2.4 * s, r3 = 1.8 * s, y1 = 3.1 * s, y2 = y1 + 3.4 * s, y3 = y2 + 2.7 * s;
  const lx = lean * 1.2, hx = lean * 2.2, hy = y3 - lean * 1.6;
  b.ball(x, y1, 0, r1, SNOWB, lean ? [1.08, 0.78, 1.08] : null);
  if (o.small) {      // the little one: two balls and a scarf
    b.ball(x, y1 + 2.6 * s, 0, r3 * 1.15, SNOWB);
    b.box(x, y1 + 1.2 * s, 0, 3.4 * s, 1, 3.4 * s, { s: sc[2], t: sc[2], e: sc[2] });
    b.box(x + 0.6, y1 + 2.8 * s, r3 * 1.15 - 0.1, 1, 1, 1.6, CARROT);
    b.box(x - 0.6, y1 + 3.3 * s, r3 * 1.15 - 0.3, 0.8, 0.8, 0.8, COAL).box(x + 0.7, y1 + 3.3 * s, r3 * 1.15 - 0.3, 0.8, 0.8, 0.8, COAL);
    return;
  }
  b.ball(x + lx, y2 - lean * 0.8, 0, r2, SNOWB);
  b.ball(x + hx, hy, 0, r3, SNOWB);
  // the scarf, round the neck, and its end hanging down the front on the right
  b.box(x + lx * 1.3, y2 + r2 - 1.2 - lean, 0, 4.2, 1.2, 4.2, sc[0], [0, 0, -lean * 0.4]);
  b.box(x + lx + 1.1, y2 - 0.6 - lean, r2 - 0.1, 1, 2.2, 1, sc[1]);
  // face: a carrot, two coals for eyes; two coals down the front
  b.box(x + hx + 0.5, hy - 0.5, r3 - 0.1, 1, 1, 2, CARROT);
  b.box(x + hx - 0.6, hy + 0.3, r3 - 0.45, 0.8, 0.8, 0.8, COAL).box(x + hx + 0.9, hy + 0.3, r3 - 0.45, 0.8, 0.8, 0.8, COAL);
  if (!lean) b.box(x, y2 - 1.2, r2 - 0.35, 0.8, 0.8, 0.8, COAL).box(x, y1 + r1 * 0.55, r1 * 0.85, 0.8, 0.8, 0.8, COAL);
  if (arms) for (const d of [-1, 1]) b.box(x + lx + d * (r2 - 0.2), y2 - 0.5, 0, 1, 3.6, 1, STICK, [0, 0, -d * 0.85]);
  return { hx: x + hx, top: hy + r3 - 0.3 };
}
// hats, sitting on the top of the head at (x, y)
const HATS = {
  beanie: (b, x, y, c) => { b.ball(x, y - 0.6, 0, 1.95, c, [1, 0.7, 1]); },
  bobble: (b, x, y, c) => { b.ball(x, y - 0.4, 0, 2.1, c, [1.05, 0.8, 1.05]); b.ball(x, y + 1.4, 0, 0.8, SNOWB, null, 6); },
  bucket: (b, x, y) => { b.box(x, y - 0.6, 0, 3.2, 2.4, 3.2, { s: '#8a6a52', t: '#6f5340', e: '#8a6a52' }); },
  brownTop: (b, x, y) => { b.box(x, y - 0.3, 0, 5, 1, 5, '#6f5340').box(x, y + 0.7, 0, 3, 2, 3, '#8a6a52'); },
  topHat: (b, x, y) => { b.box(x, y - 0.3, 0, 5, 1, 5, COAL).box(x, y + 0.7, 0, 3, 3, 3, COAL); },
  bowler: (b, x, y) => { b.box(x, y - 0.3, 0, 5, 1, 5, COAL).box(x, y + 0.7, 0, 3, 1.5, 3, COAL); }
};
const BROOM = (b, x) => { b.box(x, 0, 1, 1, 11, 1, '#8a6a52').box(x, 0, 1, 2, 2, 2, '#bfae93'); };
function snowmanModel(it) {
  const sc = SCARVES[it.seed % 5], h = it.seed % 4, key = 'sm:' + it.form + ':' + (it.seed % 20);
  switch (it.form) {
    case 'fresh': return shared(key, () => {
      const b = parts(), f = snowman(b, 0, sc);
      if (h === 1) HATS.beanie(b, f.hx, f.top, sc[2]);
      if (h === 2) HATS.bucket(b, f.hx, f.top);
      return b;
    });
    case 'dapper': return shared(key, () => {
      const b = parts(), f = snowman(b, 0, sc);
      [HATS.topHat, (b, x, y) => HATS.bobble(b, x, y, sc[2]), HATS.brownTop, HATS.bowler][h](b, f.hx, f.top);
      BROOM(b, 4.5);
      return b;
    });
    case 'family': return shared(key, () => {
      const b = parts(), f = snowman(b, -3, sc);
      HATS.topHat(b, f.hx, f.top); BROOM(b, 1.5);
      snowman(b, 5, sc, { s: 0.68, small: true });
      return b;
    });
    case 'watchman': {
      const m = shared(key, () => {
        const b = parts(), f = snowman(b, 0, sc);
        HATS.topHat(b, f.hx, f.top);
        // his lantern, held out on the right
        b.box(5, 2, 1, 3, 1, 3, COAL); corners(b, 5, 3, 1, 1, 2); b.box(5, 5, 1, 3, 1, 3, COAL).box(5, 6, 1, 1, 1, 1, COAL);
        return b;
      });
      return lamped(group(m), [glass(5, 3, 1, 1, 2)]);
    }
    case 'slumped': return shared('sm:slumped:' + (it.seed % 5), () => { const b = parts(); snowman(b, 0, sc, { lean: 1, arms: false }); return b; });
    case 'lump': return shared('sm:lump', () => {
      const b = parts();
      b.ball(0, 1.2, 0, 3.6, SNOWB, [1, 0.62, 1]).ball(0.3, 3, 0, 1.8, SNOWB, [1, 0.8, 1]);
      b.box(0.8, 2.4, 2.6, 1.4, 1, 1, '#a8443f');
      return b;
    });
  }
  return null;
}

/* ---------- wells ---------- */
const WCX = 0, WCZ = -5, WR = 6.4, WIN = 4.3, WALL = 5;      // the ring: centre, outer and inner radius, height of the stones
function ring(put, ice) {
  for (let x = -7; x <= 7; x++) for (let z = -7; z <= 7; z++) {
    const dd = Math.hypot(x - WCX, z);
    if (dd > WR) continue;
    if (dd >= WIN) {
      for (let y = 0; y < WALL; y++) put(x, y, z + WCZ, hash2(x * 3 + y, z + y * 7) < 0.55 ? '#7f7f8a' : hash2(x, y * 5 + z) < 0.5 ? '#6f6f7a' : '#5f5f6b');
      put(x, WALL, z + WCZ, '#f1f6fc');
    } else if (ice) put(x, WALL - 1, z + WCZ, dd < 2 && hash2(x, z) < 0.5 ? '#eef6ff' : '#cfe2f0');
    else put(x, 1, z + WCZ, x === 0 && z === -1 ? '#3f5a86' : '#1b2438');
  }
  if (ice) for (const x of [-4, -1, 3]) { put(x, WALL - 1, WCZ + Math.round(Math.sqrt(WR * WR - x * x)) + 1, '#dcebf7'); if (x !== -1) put(x, WALL - 2, WCZ + Math.round(Math.sqrt(WR * WR - x * x)) + 1, '#dcebf7'); }
}
function well(it) {
  // (a well that had its roof when the frost came keeps it: four buckets drawn gave it one)
  const iced = it.form === 'frozen' && it.uses >= 4;
  switch (iced ? 'roofed' : it.form) {
    case 'new': case 'frozen': {
      const m = vox('well:' + it.form, put => ring(put, it.form === 'frozen'));
      if (it.form === 'frozen') return m;
      const bk = shared('bucket', () => parts().box(0, 0, 0, 3, 3, 3, { s: '#8a6a52', t: '#c9a57a', e: '#8a6a52' }).box(1.4, 0.5, 0, 0.4, 2, 3, '#6f5340'));
      bk.position.set(8.5, 0, 0);
      return group(m, bk);
    }
    case 'roofed': case 'wishing': {
      const wish = it.form === 'wishing';
      const m = iced ? vox('well:frozen', put => ring(put, true)) : vox('well:roofless', put => ring(put, false));
      const top = shared('well:top:' + it.form, () => {
        const b = parts(), P = '#8a6a52';
        // two posts either side, a windlass across with a crank on the right, the rope and a bucket
        for (const x of [-5.5, 5.5]) b.box(x, WALL, WCZ, 1, 11, 1, P);
        b.box(0, 13.5, WCZ, 10, 1.2, 1.2, '#9a7a58').box(6.5, 12.5, WCZ, 1, 2.2, 1, '#3a3640');
        b.box(0, 10.5, WCZ, 0.8, 3, 0.8, '#cdbfa4').box(0, 8.6, WCZ, 2, 2, 2, { s: P, t: '#c9a57a', e: P });
        // the roof: a gable to the front, boards under a thick coat of snow that overhangs
        const L = 15;
        for (let k = 0; k < 4; k++) {
          const w = 15 - k * 3.2;
          b.box(0, 16 + k, WCZ, w, 1, L, k === 0 ? { s: '#6f5340', t: SNOW, e: '#6f5340' } : { s: SNOW, t: SNOW, e: k === 3 ? SNOW : '#6f5340' });
        }
        b.box(0, 15.5, WCZ, 16, 0.6, L + 1, '#4a372b');      // the eave boards
        if (wish) {
          for (let x = -7; x <= 7; x += 2) b.box(x, 14.6 + (x % 4 === 1 || x % 4 === -3 ? 0.4 : 0), WCZ + L / 2 + 0.3, 1, 1, 0.6, '#3a6650');      // a garland along the front
          b.box(0, 1.3, WCZ - 1, 1, 0.4, 1, '#e0b85a');                      // and a coin at the bottom
        }
        return b;
      });
      const g = group(m, top);
      if (wish) {
        // the two baubles on the garland and the coin catch the light after dark
        const red = noShadow(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(-3, 14.3, WCZ + 7.9), BAUBLE_R));
        const gold = noShadow(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(3, 14.3, WCZ + 7.9), BAUBLE_G));
        g.add(red, gold);
        g.userData.update = (_, now) => baubles(now);
      }
      return g;
    }
  }
  return null;
}
const BAUBLE_R = new THREE.MeshLambertMaterial({ color: new THREE.Color().setStyle('#c2483c', SRGB) });
const BAUBLE_G = new THREE.MeshLambertMaterial({ color: new THREE.Color().setStyle('#e0b85a', SRGB) });
const B_R = new THREE.Color().setStyle('#e2574c', SRGB), B_G = new THREE.Color().setStyle('#ffd98a', SRGB);
let baubleT = -1;
function baubles(now) {
  if (now.t === baubleT) return;
  baubleT = now.t;
  BAUBLE_R.emissive.copy(B_R).multiplyScalar(now.L * 0.8); BAUBLE_G.emissive.copy(B_G).multiplyScalar(now.L * 0.8);
}

/* ---------- bird tables ---------- */
function feeder(it) {
  const f = it.form;
  if (f === 'busy') return shared('feeder:busy', () => {
    const b = parts(), P = '#6f5340';
    b.box(0, 0, 0, 1, 7, 1, P).box(0, 0, 0, 3, 0.5, 2, SNOW);
    b.box(0, 7, 0, 9, 1, 8, { s: '#9a7a58', t: '#9a7a58', e: '#9a7a58' });
    for (const x of [-4, 4]) for (const z of [-3.5, 3.5]) b.box(x, 8, z, 1, 2, 1, P);
    for (const [x, z] of [[-1, 1], [1, -1], [2, 1], [-2, -2]]) b.box(x, 8, z, 1, 0.6, 1, '#d9b860');
    b.box(0, 10, 0, 10, 1, 9, '#8a4a3a').box(0, 11, 0, 9, 1, 8, SNOW).box(0, 12, 0, 5, 0.8, 4.4, SNOW);      // a little roof, under snow
    b.box(3, 5.6, 2.5, 0.5, 1.4, 0.5, '#4a4650').box(3, 4, 2.5, 1.2, 1.8, 1.2, '#e9e0cc');                     // and a fat ball hung below
    return b;
  });
  return shared('feeder:' + f, () => {
    const b = parts();
    b.box(0, 0, 0, 1, 7, 1, '#6f5340').box(0, 0, 0, 3, 0.5, 2, SNOW);
    b.box(0, 7, 0, 7, 1, 6, { s: '#9a7a58', t: '#9a7a58', e: '#9a7a58' });
    if (f === 'capped') b.box(0, 8, 0, 7, 1, 6, SNOW).box(0, 9, 0, 5, 1, 4.4, SNOW);
    if (f === 'bare') for (const [x, z] of [[-3, 1], [-1, -1], [0, 2], [2, 0]]) b.box(x, 8, z, 1, 0.6, 1, SNOW);
    if (f === 'stocked') for (const [x, z] of [[-2, 1], [0, -1], [1, 1], [2, -2]]) b.box(x, 8, z, 1, 0.6, 1, '#d9b860');
    return b;
  });
}

/* ---------- firewood ---------- */
// A chopping block with an axe in it on the left, and on the right a stack of split logs, ends to the front, between
// posts; n logs, four to a row. Snow on the top row once there are more than four.
function woodpile(it) {
  const n = Math.max(0, Math.min(12, it.uses ?? { block: 0, few: 3, stack: 7, full: 12 }[it.form] ?? 0));
  return shared('wood:' + n, () => {
    const b = parts(), D = 8, Z = -3;
    b.box(-8, 0, 0, 5, 4, 5, { s: '#5a4b44', t: '#c9a57a', e: '#5a4b44' });
    b.box(-7.5, 4, 0, 1, 4, 1, '#8a6a52').box(-8.8, 4, 0, 2, 2, 1, '#aeb9cc');
    if (!n) return b;
    const rows = Math.ceil(n / 4);
    for (const x of [-3.5, 9.5]) for (const z of [Z - D / 2 + 0.5, Z + D / 2 - 0.5]) b.box(x, 0, z, 1, rows * 3 + 1, 1, '#3f2f27');
    // a dark heart to the stack, so that each log's end shows on its own against it, as in the sprite
    b.box(3 + (Math.min(4, n) - 4) * 1.5, 0, Z, Math.min(4, n) * 3, Math.floor((n - 1) / 4) * 3 + 2.6, D - 0.6, '#3a2a20');
    for (let k = 0; k < n; k++) {
      const x = -1.5 + (k % 4) * 3, y = Math.floor(k / 4) * 3, a = hash2(k, 4);
      b.box(x, y, Z, 2.6, 2.6, D, { s: '#5a4436', t: '#5a4436', e: a < 0.5 ? '#a58a6c' : '#b89870' });
      b.box(x + 0.2, y + 0.8, Z, 0.9, 0.9, D + 0.1, { s: '#7d634a', e: '#7d634a' });
      if (k + 4 >= n && n > 4 && a < 0.8) b.box(x, y + 3, Z, 3, 0.6, D - 1, SNOW);
    }
    return b;
  });
}

/* ---------- bonfires ---------- */
const FIREZ = -4;      // the middle of the ring, behind the anchor
function fireBase(form, n) {
  return shared('fire:' + form + ':' + n, () => {
    const b = parts(), burnt = form === 'lit' || form === 'embers';
    // log seats either side, snow on top, cut ends showing
    for (const x of [-15, 15]) b.box(x, 0, FIREZ, 7, 3, 3, { s: '#5a4b44', t: '#efe6da', e: '#5a4b44' }).box(x + (x < 0 ? -3.45 : 3.45), 0.2, FIREZ, 0.2, 2.6, 2.6, '#c9a57a');
    // the hearth, and a ring of stones round it
    b.drum(0, 0, FIREZ, 7, 6, 0.2, burnt ? '#4a4248' : '#8f93a3').drum(0, 0.05, FIREZ, 5, 4, 0.2, form === 'embers' ? '#33292b' : '#4c4850');
    for (let a = 0; a < 12; a++) {
      const th = a * Math.PI / 6;
      b.box(Math.cos(th) * 7.4, 0, FIREZ + Math.sin(th) * 6.4, 2, 1.6, 2, { s: a % 2 ? '#7f7f8a' : '#696974', t: '#b7bac6' }, [0, -th, 0]);
    }
    if (form === 'embers') { b.box(0, 0.2, FIREZ, 8, 0.8, 2, '#2a2022').box(0.5, 0.2, FIREZ - 1, 5, 1.2, 2, '#3a2a28'); return b; }
    if (n >= 1) b.box(0.5, 0.2, FIREZ, 9, 2, 2, { s: '#553d2e', t: '#7d5f48', e: '#553d2e' }).box(5, 0.3, FIREZ, 0.2, 1.8, 1.8, '#c9a57a');
    // sticks leaning together: four, then a full stack of six round a middle one
    const k = n >= 3 ? 6 : n >= 2 ? 4 : 0, top = n >= 3 ? 10 : 8, rad = 3.2;
    for (let i = 0; i < k; i++) {
      const th = i / k * Math.PI * 2 + 0.4, x = Math.cos(th) * rad, z = Math.sin(th) * rad, len = Math.hypot(top, rad);
      const tilt = Math.atan2(rad, top);
      b.box(x, 0.2, FIREZ + z, 1, len, 1, i % 2 ? '#553d2e' : '#8a6a52', [Math.sin(th) * -tilt, 0, Math.cos(th) * tilt]);
    }
    if (n >= 3) b.box(0, 0.2, FIREZ, 1, 9, 1, '#75594a').box(0, 9.2, FIREZ, 1, 1, 1, '#c9a57a');
    return b;
  });
}
// Flames: the 2D flames, drawn once a frame onto one small canvas that every fire shares, shown on three cards crossed
// through the middle of the fire. They light themselves and throw no shadow.
const FW = 11, FH = 16, flameC = document.createElement('canvas');
flameC.width = FW; flameC.height = FH;
const flameMat = new THREE.MeshBasicMaterial({ map: tex(flameC), transparent: false, alphaTest: 0.5, side: THREE.DoubleSide });
let flameT = -1;
function drawFlames(t) {
  if (t === flameT) return;
  flameT = t;
  const g = flameC.getContext('2d');
  g.clearRect(0, 0, FW, FH);
  flames(g, 5, FH, t, 1);
  flameMat.map.needsUpdate = true;
}
const flameGeo = (() => {
  const g = new THREE.PlaneGeometry(FW, FH);
  g.translate(0, FH / 2 + 0.6, 0);
  return g;
})();
function fireModel(it) {
  const n = it.form === 'ring' ? Math.min(3, it.uses || 0) : 3;
  const base = fireBase(it.form, n);
  if (it.form === 'lit') {
    const g = group(base);
    for (let k = 0; k < 3; k++) {
      const f = noShadow(new THREE.Mesh(flameGeo, flameMat));
      f.position.set(0, 0, FIREZ); f.rotation.y = k * Math.PI / 3;
      g.add(f);
    }
    g.userData.update = (e, now) => {
      drawFlames(now.t);
      const s = Math.min(1, (e.age || 0) / 2 + 0.35);
      for (let k = 1; k < 4; k++) g.children[k].scale.set(1, s, 1);
    };
    return g;
  }
  if (it.form === 'embers') {
    const g = group(base);
    const pts = [[-3, 0, '#e2602e'], [0, -1, '#f7913c'], [2, 0.6, '#d9482a'], [-1, 0.8, '#f7b65c']];
    for (const [x, z, c] of pts) {
      const m = noShadow(new THREE.Mesh(new THREE.BoxGeometry(1, 0.6, 1).translate(x, 1.1, FIREZ + z), glowing(c)));
      m.userData.c = new THREE.Color().setStyle(c, SRGB);
      g.add(m);
    }
    g.userData.update = (_, now) => {
      for (let k = 1; k < g.children.length; k++) {
        const m = g.children[k], p = 0.55 + 0.45 * Math.sin(now.t * (1.7 + k * 0.6) + k * 2);
        m.material.color.copy(m.userData.c).multiplyScalar(0.35 + 0.65 * Math.max(now.dark, 0.25) * p);
      }
    };
    return g;
  }
  return base;
}

/* ---------- snow forts ---------- */
// Blocks of snow in a shallow curve bowed toward the front, two courses of four; n laid.
const FORT = [[1, 11], [7, 13], [13, 13], [19, 11], [2, 8], [8, 10], [14, 10], [19, 8]];
const BLOCK = { s: '#e6eef8', t: '#fbfdff', e: '#e6eef8' }, LINE = '#b4c7e2';
function fort(it) {
  const n = it.form === 'wall' ? Math.max(0, Math.min(8, it.uses || 0)) : 8;
  return shared('fort:' + it.form + ':' + n, () => {
    const b = parts();
    const put = (k, w) => {
      const [x, y] = FORT[k], course = k >= 4 ? 1 : 0, bottom = y + 2 + course * 3;      // the row its foot stands on, in the sprite
      const r = [0, (k % 4 === 0 ? 0.35 : k % 4 === 3 ? -0.35 : 0), 0], X = x + w / 2 - 14, Z = (bottom - 15) * DZ - 2;
      b.box(X, course * 3, Z, w - 0.2, 0.6, 3.8, LINE, r).box(X, course * 3 + 0.6, Z, w, 2.4, 4, BLOCK, r);      // each block with its shadowed foot
    };
    if (it.form === 'ruin') {
      put(0, 6); put(1, 4); put(3, 6);
      b.box(2.5, 0, 0, 9, 1, 5, BLOCK).box(-1, 0, -2, 4, 1.6, 3, BLOCK, [0.3, 0.5, 0.2]);
      return b;
    }
    for (let k = 0; k < n; k++) put(k, k === 3 || k === 7 ? 7 : 6);
    if (it.form === 'fort') {
      for (const [x, z] of [[3, -4], [10, -2], [16, -2], [22, -4]]) b.box(x + 1.5 - 14, 6, z - 2, 3, 2, 3, BLOCK);
      b.box(24.5 - 14, 6, -6, 1, 9, 1, '#6f5340').box(22 - 14, 12, -6, 4, 3, 0.6, '#a8443f');
    }
    return b;
  });
}

/* ---------- presents ---------- */
function gifts(it) {
  if (it.form === 'opened') return shared('gifts:opened', () => {
    const b = parts();
    for (const [x, z, w, d, c, r] of [[-4.5, 0, 4, 3, '#a8443f', 0.3], [-1.5, 2, 3, 2, '#efe6da', -0.4], [2.5, -1, 3, 3, '#4d7a5a', 0.1], [5.5, 1.5, 3, 2, '#d4a94e', 0.7], [0, -2, 2, 2, '#86343a', 0]])
      b.box(x, 0, z, w, 0.5, d, c, [0, r, 0]);
    return b;
  });
  return shared('gifts:wrapped', () => {
    const b = parts();
    for (const [x, z, w, h, d, c, t] of [[-4, -2, 5, 5, 5, '#a8443f', '#f0cf86'], [4, -1.5, 5, 4, 4, '#44629c', '#f4f8fd'], [0.5, 2.5, 4, 3, 4, '#4d7a5a', '#e2574c']]) {
      b.box(x, 0, z, w, h, d, c);
      b.box(x, 0, z, 1, h + 0.1, d + 0.2, t).box(x, 0, z, w + 0.2, h + 0.1, 1, t);      // ribbon both ways round
      b.box(x - 1, h, z, 1, 1, 1, t).box(x + 1, h, z, 1, 1, 1, t);                     // and a bow
    }
    return b;
  });
}

/* ---------- on a hill: the flag at the top of a run, and the torches down a lit one ---------- */
// The model stands at the hill's anchor, which in 3D is the top of the mound (HH up): so a point on the hill is
// hillAt() - HH above the model's origin.
const TORCH_MAT = glowing('#ffd98a'), TORCH_C = new THREE.Color().setStyle('#ffd98a', SRGB), TORCH_D = new THREE.Color().setStyle('#c9a067', SRGB);
function hill(it) {
  if (it.form === 'fresh') return null;
  const m = shared('hill:' + (it.form === 'lit' ? 'lit' : it.form === 'jump' ? 'jump' : 'run'), () => {
    const b = parts(), hy = (gx, gy) => hillAt(gx, gy) - HH;
    b.box(-5, hy(-5, -1) - 0.5, -2, 1, 6.5, 1, '#6f5340').box(-3, hy(-5, -1) + 3.5, -2, 3, 2, 0.6, '#c2483c').box(-3.5, hy(-5, -1) + 3, -2, 1, 0.6, 0.6, '#9c3434');
    if (it.form === 'lit') for (const [gx, gy] of HILL_TORCH) b.box(gx, hy(gx, gy) - 0.5, gy * DZ, 1, 5, 1, '#4a3d38');
    // a jump: a bump of packed snow across the foot of the near side, stepped up toward its lip
    if (it.form === 'jump') b.box(0, hy(0, 14.5) - 0.4, 14.5 * DZ, 12, 1.4, 3, { s: '#c4d4ea', t: '#f6f9fe' }).box(0, hy(0, 16) - 0.4, 16 * DZ, 13, 2.6, 3, { s: '#b9cbe6', t: '#ffffff' });
    return b;
  });
  if (it.form !== 'lit') return m;
  const g = group(m);
  for (const [gx, gy] of HILL_TORCH) {
    const f = noShadow(new THREE.Mesh(new THREE.BoxGeometry(1, 1.6, 1).translate(0, 0.8, 0), TORCH_MAT));
    f.position.set(gx, hillAt(gx, gy) - HH + 4.5, gy * DZ);
    g.add(f);
  }
  g.userData.update = (_, now) => {
    TORCH_MAT.color.copy(TORCH_D).lerp(TORCH_C, Math.min(1, now.L + 0.2));
    for (let k = 1; k < g.children.length; k++) g.children[k].scale.y = 0.75 + 0.35 * Math.abs(Math.sin(now.t * (5 + k) + k));
  };
  return g;
}

export const MODELS = {
  rock, lantern, snowman: snowmanModel, well, feeder, woodpile, fire: fireModel, fort, gifts, hill
};
