// Small things in 3D: rocks, lanterns, snowmen, wells, bird tables, woodpiles, fires, forts, presents, and what stands on
// a hill. Simple honest solids at art-pixel scale, in the sprites' own colours (see look() in sprites.js), with snow on
// top wherever the 2D picture has it. Depth counts double (DZ): a ring 7 across on the map is 7 across here, but a 2D
// offset of 2 rows down the screen is 4 units toward the viewer.
//
// Each shape is one mesh of vertex-coloured boxes and balls, made once for its key and shared by every item that looks
// the same. Only what changes by the hour (a lamp's glass, flames, embers, torches) is a mesh of its own, with a shared
// material whose colour the update sets.
import { THREE, DZ, VERTEX, parts, glowing, lambert, tex, pixels } from './kit.js';
import { flames, hillAt, HH, HILL_TORCH } from '../sprites.js';
import { rng, hash2 } from '../util.js';

const SRGB = THREE.SRGBColorSpace;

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
// Coloured glass around a pale core, with the shade of the cap along the top.
const pane = document.createElement('canvas');
pane.width = 10; pane.height = 14;
const pg = pane.getContext('2d');
for (let i=0; i<4; i++) {
  pg.fillStyle = ['#bf6226','#faaf44','#ffe890','#ffffff'][i];
  pg.fillRect(i,i+1,10-2*i,13-2*i);
}
const glassLit = new THREE.MeshLambertMaterial({ color: 0x45341e, emissiveMap: tex(pane) });
const glassDim = glassLit.clone();
// Turning a lamp on by hand should be visible even in full sun. Only
// the glass is warm then. Light on the surrounding snow waits for dusk.
const glassDay = glassLit.clone();
glassDay.emissive.copy(WARM2).multiplyScalar(.9);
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
  const g = new THREE.BoxGeometry(w + 1.05, h, w + 1.05); g.translate(x, y + h / 2, z);
  const m = new THREE.Mesh(g, glassOut); m.receiveShadow = true;
  return noShadow(m);
}
const corners = (b, x, y, z, w, h) => { const o = (w + 1.38) / 2; for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(x + sx * o, y, z + sz * o, .34, h, .34, COAL); };
// Give a model its heads of glass, and an update that lights them (or not: a lamp blown out, or dim and guttering).
function lamped(model, heads, dim) {
  for (const h of heads) model.add(h);
  model.userData.update = (it, now) => {
    lampsFollow(now);
    const mat = it.out ? glassOut : it.type === 'lantern' && it.out === false && now.L < .9 ? glassDay :
      now.L < .02 ? glassOut : dim ? glassDim : glassLit;
    for (const h of heads) h.material = mat;
  };
  return model;
}

function lantern(it) {
  const tall = it.form === 'post', twin = it.form === 'twin', dim = it.form === 'dim';
  if (!tall && !twin && !dim && it.form !== 'new') return null;
  const heads = twin ? [-3,3] : [0], base = tall ? 11 : twin ? 9 : 8, h = tall ? 3 : 2;
  const m = shared('lantern:' + it.form, () => {
    const b = parts(), iron = { s: COAL, e: '#383c50', t: '#535972' };
    b.box(0,0,0,3,1,3,iron).box(0,1,0,1,base-1,1,iron);
    if (tall) b.box(0,1,0,2,1.5,2,COAL).box(0,9,0,2,1,2,iron);
    if (twin) b.box(0,8,0,9,1,1,COAL);
    for (const x of heads) {
      const y = base+h, w = tall ? 1.5 : 1, cap = tall ? 5 : 3.5;
      b.box(x,base-1,0,w+2,1,w+2,iron);
      corners(b,x,base,0,w,h);
      b.box(x,y,0,cap,1,cap,COAL);
      b.box(x,y+1,0,cap-1,dim ? 1.5 : .75,cap-1,{ s: '#c4d4ea', t: SNOWB });
      if (tall) b.box(x,y+1.75,0,1,1,1,COAL);
    }
    return b;
  });
  return lamped(group(m), heads.map(x => glass(x,base,0,tall ? 1.5 : 1,h)), dim);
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
// Scarf, underside, knit highlight, hat and its two matching shades.
const SCARVES = [
  ['#a8443f', '#86343a', '#ed7853', '#4d7a5a', '#3b6047', '#74ab74'],
  ['#3d7f86', '#2f656b', '#65c1bc', '#c99a45', '#a47a33', '#ffc862'],
  ['#c99a45', '#a47a33', '#ffc862', '#44629c', '#34497a', '#799dd6'],
  ['#326856', '#1f5050', '#65a981', '#c13937', '#892a37', '#f4613e'],
  ['#6d5a8c', '#56466f', '#af92ce', '#c8703a', '#9c5230', '#ffa558']
];
const TWIG = '#65353b', CHARCOAL = '#241d33';
function snowman(b, x, sc, { small = false, lean = false } = {}) {
  const [wool, dark, light, hat] = sc;
  const s = small ? .68 : 1, hx = x + (lean ? 2.2 : 0);
  const y = small ? 5.85*s : lean ? 7.56 : 9.16;
  b.ball(x, 2.94*s, 0, 3.47*s, '#ebf1ff', lean ? [1.08,.78,1.08] : [1,.89,1], 14);
  b.ball(hx, y, 0, 2.12*s, SNOWB, null, 14);
  // The little one in a family has just two balls and a short scarf.
  if (small) {
    b.drum(x, 4.12*s, 0, 2.56*s, 2.56*s, .83*s, hat);
  } else {
    const cx = x + (lean ? 1.2 : 0), sy = lean ? 5.86 : 6.93;
    b.ball(cx, lean ? 5.04 : 5.84, 0, 2.48, SNOWB, [1,.97,1], 14);
    if (!lean) for (const [h,z] of [[5.68,2.48], [4.59,2.25], [3.32,3.45]]) {
      b.box(x, h-.23, z-.03, .53,.54,.38, CHARCOAL);
      b.box(x-.09, h+.1, z+.18, .16,.1,.05, '#8193bd');
    }
    b.drum(cx, sy-.05, 0, 2.51,2.48,.25, dark, 16);
    b.drum(cx, sy+.14, 0, 2.56,2.51,.72, wool, 16);
    b.drum(cx, sy+.8, 0, 2.57,2.52,.2, light, 16);
    for (let i = -6; i <= 6; i++) {
      const a = i*.226;
      b.box(cx+Math.sin(a)*2.55, sy+.25, Math.cos(a)*2.52, .17,.42,.16, light, [0,a,0]);
    }
    // A curved tail, two yellow stripes and loose threads.
    for (let i = 0; i < 14; i++) {
      const u = cx+1.4+.32*Math.sin(i*.2), h = sy-i*.184, z = 2.17-.22*Math.sin(i*.23);
      b.box(u, h, z, .9,.28,.32, i === 11 || i === 8 ? '#ffdc91' : wool);
      if (i === 13) for (const j of [-1,0,1]) b.box(u+j*.3, h-.35, z, .17,.39,.26, light);
    }
    if (!lean) {
      for (const d of [-1,1]) b.box(x+d*1.9, 5.68, .05, .32,3.46,.39, '#3c2231', [0,0,d > 0 ? -1.01 : .86]);
      b.box(x-3.47, 6.98, .08, .26,1.63,.28, TWIG, [0,0,.245]);
      b.box(x-3.9, 7.36, .05, .24,1.39,.25, TWIG, [0,0,1.1]);
    }
  }
  for (const d of [-1,1]) {
    const u = hx+d*.72*s;
    b.ball(u, y+.11*s, 1.99*s, .235*s, CHARCOAL, [1,1.11,1], 7);
    b.box(u-.065*s, y+.18*s, 2.25*s, .125*s,.14*s,.1*s, SNOWB);
    b.box(hx+d*1.31*s, y-.4*s, 1.55*s, .46*s,.21*s,.15*s, '#f79c79');
  }
  for (let i = 0; i < 7; i++) {
    const w = (.53-i*.06)*s;
    b.box(hx-(.065+i*.063)*s, y-(.23-i*.02)*s-w*.5, (1.92+i*.202)*s,
      w,w,.227*s, { s:'#c64623', e:'#ec742d', t:'#ffaf3f' });
  }
  for (let i = -2; i <= 2; i++) {
    const a = i*.192;
    b.ball(hx+2.12*Math.sin(a)*s, y-(.84-.061*i*i)*s, 2.03*Math.cos(a)*s, .1*s, CHARCOAL, null, 5);
  }
  return { hx, top: y+1.5 };
}

function knitHat(b, x, top, sc, pom) {
  const [, , , wool, dark, light] = sc, y = top-.38;
  b.ball(x, y+.38, -.1, 2.05, wool, [1,.81,1], 14);
  b.drum(x, y-.24, 0, 2.08,2.1,.59, dark, 16);
  b.drum(x, y-.12, 0, 2.12,2.12,.42, wool, 16);
  for (let i = -11; i <= 11; i++) {
    const a = i*.139;
    b.box(x+Math.sin(a)*2.12, y-.065, Math.cos(a)*2.12, .105,.28,.1, i%3 ? light : '#ffe4ac', [0,a,0]);
  }
  if (pom) b.ball(x-.56, y+1.97, -.02, .63, SNOWB, null, 8);
}

const HATS = {
  bucket: (b, x, y) => { b.box(x, y + 0.1, 0, 3.2, 2.4, 3.2, { s: '#8a6a52', t: '#6f5340', e: '#8a6a52' }); },
  brownTop: (b, x, y) => { b.box(x, y - 0.3, 0, 5, 1, 5, '#6f5340').box(x, y + 0.7, 0, 3, 2, 3, '#8a6a52'); },
  topHat: (b, x, y) => { b.box(x, y - 0.3, 0, 5, 1, 5, COAL).box(x, y + 0.7, 0, 3, 3, 3, COAL); },
  bowler: (b, x, y) => { b.box(x, y - 0.3, 0, 5, 1, 5, COAL).box(x, y + 0.7, 0, 3, 1.5, 3, COAL); }
};
function broom(b, x) {
  const r = rng(194);
  b.box(x, .4, .16, .36,10.5,.43, TWIG);
  b.box(x-.08, 2.8, .39, .1,7.95,.074, '#dda065');
  for (let i = -5; i <= 5; i++) b.box(x+i*.169, .13+r()*.17, .16, .225,2.34+r()*.38,.73, i%2 ? '#d28d38' : '#dda065', [0,0,i*.037]);
  for (const h of [1.95,2.24]) b.box(x, h, .16, 1.53,.21,.9, '#892a37');
  b.box(x, 10.84, .16, .46,.26,.53, SNOW);
}
function snowmanModel(it) {
  const sc = SCARVES[it.seed % 5], h = it.seed % 4, key = 'sm:' + it.form + ':' + (it.seed % 20);
  switch (it.form) {
    case 'fresh': return shared(key, () => {
      const b = parts(), f = snowman(b, 0, sc);
      if (h === 1) knitHat(b, f.hx, f.top, sc, false);
      if (h === 2) HATS.bucket(b, f.hx, f.top);
      return b;
    });
    case 'dapper': return shared(key, () => {
      const b = parts(), f = snowman(b, 0, sc);
      [HATS.topHat, (b, x, y) => knitHat(b, x, y, sc, true), HATS.brownTop, HATS.bowler][h](b, f.hx, f.top);
      broom(b, 4.68);
      return b;
    });
    case 'family': return shared(key, () => {
      const b = parts(), f = snowman(b, -3, sc);
      HATS.topHat(b, f.hx, f.top); broom(b, 1.68);
      snowman(b, 5, sc, { small: true });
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
    case 'slumped': return shared('sm:slumped:' + (it.seed % 5), () => { const b = parts(); snowman(b, 0, sc, { lean: true }); return b; });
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

/* ---------- small things in the square and the yard ---------- */
function board(it) {
  return shared(it.img, () => {
    const b = parts(), pic = pixels(it.img);
    for (const x of [-5,5]) {
      b.box(x,0,0,1.35,11.5,1.6,'#795338').box(x,0,0,2.88,.77,2.86,SNOW);
      for (const y of [5.74,10.36]) b.box(x,y,.81,.36,.34,.14,'#493937');
    }
    for (let j=0; j<4; j++) b.box(0,5.08+1.5*j,0,9,1.46,1,j%2 ? '#996841' : '#ab7d54');
    b.box(0,11,0,12.57,1.15,2.51,'#563d31').box(0,12.14,0,12.83,.91,2.86,SNOW);
    // Read the three possible pins straight off the board so a new notice
    // or one taken down shows up with the same sheet in the same place.
    for (const [x,y] of [[3,3],[6,2],[8,3]]) {
      const pin = pic.at(x,y) === '#c2483c' ? x : x+1;
      if (pic.at(pin,y) !== '#c2483c') continue;
      const h = 10-y;
      b.box(x-5.5,h,.61,1.95,3,.17,'#efe6da').box(x-5.5,h,.69,1.95,.5,.21,'#cfc4b2');
      b.box(x-5.5,h+1.25,.72,1.27,.19,.08,'#ac8c75').box(pin-6,h+2.34,.81,.49,.49,.27,'#c2483c');
    }
    return b;
  });
}
function bench() {
  return shared('bench', () => {
    const b = parts();
    for (const x of [-5.57,5.57]) {
      b.box(x,0,1,.9,6.1,.94,'#553d2e').box(x,0,-1.38,.9,2.15,.95,'#553d2e');
      b.box(x,1.73,-.36,.95,.47,3.6,'#6f5340');
    }
    for (const z of [-1.76,-.55,.66]) b.box(0,2.16,z,13,.65,1.13,'#996d4e');
    for (const y of [3.48,5]) b.box(0,y,1.11,13,1.19,.99,'#96704e');
    b.box(0,6.17,1.11,13.21,.83,1.33,SNOW);
    return b;
  });
}
function stall(it) {
  return shared(it.img, () => {
    const b = parts(), pic = pixels(it.img);
    for (const x of [-8,8]) for (const z of [-3,3]) b.box(x,0,z,.97,12.41,1.05,'#634332');
    for (let i=0; i<10; i++) {
      const x = i*2-9, c = pic.at(i*2,2);
      for (const s of [-1,1]) {
        b.box(x,12.53,s*4.8,2,5.93,.79,c,[-s*.96,0,0]);
        b.box(x,11.29,s*4.78,1.99,1.36,.6,pic.at(i*2,5));
      }
    }
    b.box(0,15.91,0,20.15,.78,2.09,SNOW);
    b.box(0,1,1.13,16.1,4.05,3.63,'#805437').box(0,4,1.18,17,.44,3.99,'#52372b');
    b.box(0,5,1.2,17.54,.86,4.63,'#ad8054');
    // Five trays, stocked with the colours under this awning.
    for (let i=0; i<5; i++) {
      const x = (i-2)*3.18, col = pic.at(3+i*3,10);
      b.box(x,5.85,1.21,3,.52,3.67,'#744530');
      for (const z of [.39,1.96]) for (const dx of [-.66,.66]) b.box(x+dx,6.31,z,1.22,1+i%2*.8,1.31,col);
      if (i%2) b.box(x,8.1,1.14,2,.45,1.63,'#efcf90');
    }
    return b;
  });
}
function hay(it) {
  return shared(it.img, () => {
    const b = parts(), w = it.img.width;
    for (let i=0; i<it.img.height; i++) {
      const r = (w-i*2.25)/2;
      b.drum(0,i*.78,0,r,r*.75,.82,{s:'#b9953f',t:'#d9b860'},9);
      for (let j=0; j<8; j++) b.box(Math.sin(j*2.4)*r*.88,.28+i*.78,Math.cos(j*2.4)*r*.67,.38,.91,.96,
        j%2 ? '#ecd589' : '#d9b860',[0,j,.65]);
    }
    return b;
  });
}

// The ice and centre line lie in the ground. The bench, goals and flag follow
// the current bank, including when a painted pond has changed shape.
function pond(it) {
  const ice = it.ice;
  if (!ice || !['rink','hockey','fishing'].includes(it.form)) return null;
  const g = new THREE.Group();
  const seat = shared('rinkSeat', () => {
    const b = parts().box(0,2,0,9,.81,2.6,{s:'#714832',t:'#ab7d54'});
    for (const x of [-3.63,3.63]) b.box(x,-.41,0,.91,2.49,1.93,'#553d2e');
    return b;
  });
  seat.userData.part = 'rinkSeat';
  seat.position.set(ice.bench[0]-it.x,0,(ice.bench[1]+1-it.y)*DZ);
  g.add(seat);
  if (it.form === 'hockey' && ice.span) for (const side of [-1,1]) {
    const goal = shared('goal', () => {
      const b = parts(), red = '#b8483f', net = '#e4ecf7';
      for (const z of [-7,7]) {
        b.box(0,0,z,.69,5,.69,red).box(1.47,0,z,3.32,.36,.46,red);
        b.box(2.91,0,z,.39,3.8,.43,red);
        b.box(2.97,3.65,z,.42,3.27,.46,red,[0,0,1.2]);
      }
      b.box(0,4.91,0,.71,.66,14.66,red);
      for (let z=-6; z<=6; z+=2) b.box(2.93,.22,z,.22,3.6,.22,net);
      for (let y=.31; y<4; y+=1.13) b.box(2.93,y,0,.23,.21,14,net);
      return b;
    });
    goal.rotation.y = side < 0 ? Math.PI : 0;
    goal.position.set(side*ice.span,0,DZ);
    g.add(goal);
  }
  if (it.form === 'fishing') {
    const flag = shared('tipUp', () => parts().box(0,0,0,.55,4,.54,'#6f5340').box(.97,2.59,0,1.7,1.29,.33,'#d2483e'));
    flag.position.set(ice.hole[0]+4-it.x,0,(ice.hole[1]+1-it.y)*DZ);
    g.add(flag);
  }
  return g;
}

export const MODELS = {
  rock, lantern, snowman: snowmanModel, well, feeder, woodpile, fire: fireModel, fort, gifts, hill, pond, board, bench, stall, hay
};
