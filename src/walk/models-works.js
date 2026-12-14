// What the village builds for itself, in three dimensions: the bell tower, the hall, the sauna, the barn, the four shops,
// and the fountain in the middle of the square (its cobbles are in the ground already; its benches and stalls are in
// models-props.js). The pictures they are made from are workLook's, in src/works.js.
//
// Each building is a box with a roof on it, and the 2D picture laid back onto it: the picture's front wall is the front
// wall (and any windows, signs and bulbs in it are in the same places), its roof is the front slope's snow, its eaves are
// the edge of the roof. Sides, backs and the far slope are painted from the same parts the picture is made of (planks,
// logs, red boards, teal clapboard, plaster and timber, stones), so whoever walks round the back finds the same building.
// Anything that stands out from the wall (a step, a sign on its arm, an awning, a bench, a barrel, the bell) is a small
// piece of its own. Depth counts double here (kit.js), so a building whose shadow block is d deep is 2d deep.
//
// While a work is going up, the picture of it standing is a card at its front, and its side and back walls rise round it
// load by load; before that, its plot is pegged out with what has been carried so far.
import { THREE, DZ, tex, lambert, pixels, parts } from './kit.js';
import { doorway, eave, sash, trim, windowLight } from './joinery.js';
import { mk, R, hash2 } from '../util.js';
import { slope, eaves, stones, chimney } from '../cabins.js';
import { WORKS } from '../works.js';

const SN = '#eaf1f9', SS = '#c4d4ea', S2 = '#d7e3f2', SW = '#f6f9fe';
const W1 = '#8a6a52', W2 = '#6f5340', W3 = '#553d2e', W4 = '#3a2a20';
const RED = ['#a5483f', '#8f3a33', '#74302b'], TRIM = '#e9e4da', TRIM2 = '#c4bfb6';
const CREAM = ['#eadfc6', '#d9ccae', '#bfb293'], TEAL = ['#6f9d9a', '#598683', '#446b6a'], IRON = '#2b2f3f';
const T = 3;                                            // how thick the snow lies on a roof, eaves and all

/* ---------- materials and textures, made once ---------- */
const spriteMats = new WeakMap();
function spriteMat(img) {                                 // a picture laid on a face: see-through where the picture is
  let m = spriteMats.get(img);
  if (!m) { m = new THREE.MeshLambertMaterial({ map: tex(img), alphaTest: 0.5 }); spriteMats.set(img, m); }
  return m;
}
const canvasMats = new WeakMap();
const matOf = c => {
  if (typeof c === 'string') return lambert(c);
  let m = canvasMats.get(c);
  if (!m) { m = new THREE.MeshLambertMaterial({ map: tex(c) }); canvasMats.set(c, m); }
  return m;
};
const painted = new Map();
function paint(key, w, h, fn) {                           // a canvas painted once and kept, by what it is and its size
  const k = key + ':' + w + 'x' + h;
  let c = painted.get(k);
  if (!c) { c = mk(Math.max(1, w), Math.max(1, h)); fn(c.getContext('2d'), c.width, c.height); painted.set(k, c); }
  return c;
}
const crops = new WeakMap();
function cropOf(img, x, y, w, h) {                        // part of a picture, kept with the picture
  let m = crops.get(img);
  if (!m) crops.set(img, m = new Map());
  const k = x + ',' + y + ',' + w + ',' + h;
  if (!m.has(k)) { const c = mk(w, h); c.getContext('2d').drawImage(img, x, y, w, h, 0, 0, w, h); m.set(k, c); }
  return m.get(k);
}
const flatLambert = new Map();
function faceted(hex) {
  let m = flatLambert.get(hex);
  if (!m) { m = new THREE.MeshLambertMaterial({ color: new THREE.Color().setStyle(hex, THREE.SRGBColorSpace), flatShading: true }); flatLambert.set(hex, m); }
  return m;
}

/* ---------- the walls' own patterns ---------- */
// Each paints a face w wide and h high, whose wall is H high from the bottom (above that is a gable).
const PAINT = {
  planks(g, w, h, H) {                                   // the hall: upright boards between a plate and a sill
    R(g, 0, 0, w, h, W2);
    for (let x = 0; x < w; x += 4) { R(g, x, 0, 1, h, W3); R(g, x + 1, 0, 1, h, W1); }
    R(g, 0, h - H, w, 2, W4); R(g, 0, h - 2, w, 2, W4);
    R(g, 0, h - H, 3, H, W3); R(g, w - 3, h - H, 3, H, W3);
  },
  logs(g, w, h, H) {                                     // the sauna: logs laid flat, notched at the corners
    for (let y = 0; y < h; y++) { const k = h - 1 - y; R(g, 0, y, w, 1, k === 0 ? W4 : k % 4 === 1 ? W1 : k % 4 === 2 ? W3 : W2); }
    for (const x of [0, w - 3]) { R(g, x, h - H, 3, H, W3); for (let y = h - 3; y > h - H; y -= 4) R(g, x + 1, y - 1, 1, 2, W1); }
  },
  red(g, w, h, H) {                                      // the barn: red boards, white boards at the corners
    for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) R(g, x, y, 1, 1, x % 4 === 0 ? RED[2] : x % 4 === 2 && hash2(x, y >> 3) < 0.3 ? RED[0] : RED[1]);
    for (const x of [0, w - 2]) { R(g, x, h - H, 2, H, TRIM); R(g, x + 1, h - H, 1, H, TRIM2); }
  },
  teal(g, w, h, H) {                                     // the store: clapboard, white at the corners
    for (let y = 0; y < h; y++) R(g, 0, y, w, 1, y % 3 === 0 ? TEAL[0] : y % 3 === 2 ? TEAL[2] : TEAL[1]);
    for (const x of [0, w - 2]) { R(g, x, h - H, 2, H, TRIM); R(g, x + 1, h - H, 1, H, TRIM2); }
  },
  plaster(g, w, h, H, every = 0) {                       // the bakery and the inn's upper floor: plaster between timbers
    R(g, 0, 0, w, h, CREAM[0]);
    for (let y = 3; y < h; y += 4) for (let x = 2 + (y & 4); x < w; x += 8) R(g, x, y, 2, 1, CREAM[1]);
    const posts = every ? Array.from({ length: Math.floor((w - 2) / every) + 1 }, (_, i) => i * every).concat([w - 2]) : [0, (w >> 1) - 1, w - 2];
    for (const x of posts) { R(g, x, h - H, 2, H, W2); R(g, x, h - H, 1, H, W1); }
    R(g, 0, h - H, w, 1, W3);
    R(g, 0, h - 2, w, 2, W4); R(g, 0, h - 2, w, 1, W2);
    if (h > H + 3) R(g, (w >> 1) - 1, 2, 2, h - H - 2, W2);          // a king post up the gable
  },
  timber(g, w, h, H) { PAINT.plaster(g, w, h, H, 11); },
  stone(g, w, h) { stones(g, 0, 0, w, h, 3); }
};
const wallTex = (kind, w, h, H) => paint(kind + H, w, h, (g, W, Hh) => PAINT[kind](g, W, Hh, Math.min(H, Hh)));
const snowTex = (w, h, seed) => paint('snow' + seed, w, h, (g, W, Hh) => slope(g, 0, 0, W, Hh, seed));
// the edge of a roof: the eaves as the 2D picture has them, snow hanging over the wood
const fasciaTex = (w, dark, mid) => paint('eave' + dark + mid, w, 3, (g, W) => eaves(g, 0, 0, W, dark, mid));
const edgeTex = (w, wood) => paint('edge' + wood, w, 3, (g, W) => { R(g, 0, 0, W, 2, SN); R(g, 0, 0, W, 1, SW); R(g, 0, 2, W, 1, wood); });

/* ---------- shapes ---------- */
// A box standing on its base, with a material (a colour, a canvas, or a material) for each side.
function box(w, h, d, faces, x = 0, y = 0, z = 0) {
  const o = typeof faces === 'string' || faces instanceof HTMLCanvasElement || faces.isMaterial ? { all: faces } : faces;
  const pick = k => o[k] ?? (k === 'py' || k === 'ny' ? o.all ?? o.side : o.side ?? o.all) ?? '#ffffff';
  const mats = ['px', 'nx', 'py', 'ny', 'pz', 'nz'].map(k => { const v = pick(k); return v.isMaterial ? v : matOf(v); });
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(0, h / 2, 0);
  const m = new THREE.Mesh(g, mats);
  m.position.set(x, y, z);
  return m;
}
// A flat face from a 2D outline: to3 puts a point of the outline in the model, uvOf finds it on the texture, and n is
// the way the face looks.
const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
function poly(pts, to3, uvOf, n, mat) {
  const tri = THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p[0], p[1])), []);
  const pos = [], uv = [], nor = [];
  for (let [i, j, k] of tri) {
    va.fromArray(to3(...pts[i])); vb.fromArray(to3(...pts[j])); vc.fromArray(to3(...pts[k]));
    vb.sub(va); vc.sub(va);
    if (vb.cross(vc).dot(n) < 0) [j, k] = [k, j];
    for (const q of [i, j, k]) { pos.push(...to3(...pts[q])); uv.push(...uvOf(...pts[q])); nor.push(n.x, n.y, n.z); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return new THREE.Mesh(g, mat);
}
const FRONT = new THREE.Vector3(0, 0, 1), BACK = new THREE.Vector3(0, 0, -1), EAST = new THREE.Vector3(1, 0, 0), WEST = new THREE.Vector3(-1, 0, 0), DOWN = new THREE.Vector3(0, -1, 0);
// Part of the picture, as a face looking forward at depth z: pts is its outline in the picture's pixels.
function front(S, pts, z = 0, img = S.img) {
  const W = img.width, H = img.height;
  return poly(pts, (sx, sy) => [sx - S.ax, S.ay - sy, z], (sx, sy) => [sx / W, 1 - sy / H], FRONT, spriteMat(img));
}
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
// A wall end standing at x, from zf back to zb: H high, and up to hr at its middle if it has a gable.
function endWall(x, zf, zb, y0, H, hr, mat, n) {
  const D = zf - zb, top = hr || H;
  const pts = hr ? [[0, 0], [D, 0], [D, H], [D / 2, hr], [0, H]] : [[0, 0], [D, 0], [D, H], [0, H]];
  return poly(pts, (u, v) => [x, y0 + v, zf - u], (u, v) => [n.x > 0 ? 1 - u / D : u / D, v / top], n, mat);
}
function backWall(x0, x1, z, y0, H, mat) {
  return poly(rect(0, 0, x1 - x0, H), (u, v) => [x1 - u, y0 + v, z], (u, v) => [u / (x1 - x0), v / H], BACK, mat);
}
// A slab of roof, its top surface from (z1, y1) to (z2, y2), z1 the nearer: running across, w wide, centred on cx.
function slabX(w, cx, z1, y1, z2, y2, mats) {
  const a = Math.atan2(y2 - y1, z1 - z2), L = Math.hypot(z1 - z2, y2 - y1);
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, T, L), mats);
  m.rotation.x = a;
  m.position.set(cx, (y1 + y2) / 2 - Math.cos(a) * T / 2, (z1 + z2) / 2 - Math.sin(a) * T / 2);
  return m;
}
// The same, running back: its top from (x1, y1) to (x2, y2), x1 the further east, from zf back to zb.
function slabZ(x1, y1, x2, y2, zf, zb, mats) {
  const a = Math.atan2(y1 - y2, x1 - x2), L = Math.hypot(x1 - x2, y1 - y2);
  const m = new THREE.Mesh(new THREE.BoxGeometry(L, T, zf - zb), mats);
  m.rotation.z = a;
  m.position.set((x1 + x2) / 2 + Math.sin(a) * T / 2, (y1 + y2) / 2 - Math.cos(a) * T / 2, (zf + zb) / 2);
  return m;
}

/* ---------- a building: walls, gable ends and a roof whose ridge runs across ---------- */
// o: x0, x1 (its walls, east and west), zf, zb (front and back), y0 (where its walls start), H (their top), hr (the
// ridge's snow), ox, oz (how far the roof reaches past the walls), side (its walls' pattern), dark, mid (the eaves' wood),
// ozf (the overhang at the front, if not oz). Returns the height of the roof's snow at a depth, for chimneys.
function block(grp, o) {
  const { x0, x1, zf, zb, y0 = 0, H, hr, ox = 2, oz = 2, side, dark, mid } = o, ozf = o.ozf ?? oz;
  const zm = (zf + zb) / 2, run = zf - zm;
  // the slope: its underside meets the top of the front wall
  let a = Math.atan2(hr - H - T, run);
  for (let i = 0; i < 3; i++) a = Math.atan2(hr - H - T / Math.cos(a), run);
  const tn = Math.tan(a), at = z => hr - tn * Math.abs(z - zm);
  const W = x1 - x0, wh = H - y0, apex = at(zm) - y0 - T / Math.cos(a);
  const sideMat = matOf(wallTex(side, Math.round(zf - zb), Math.round(apex), Math.round(wh)));
  grp.add(endWall(x0, zf, zb, y0, wh, apex, sideMat, WEST));
  grp.add(endWall(x1, zf, zb, y0, wh, apex, sideMat, EAST));
  grp.add(backWall(x0, x1, zb, y0, wh, matOf(wallTex(side, Math.round(W), Math.round(wh), Math.round(wh)))));
  const RW = W + ox * 2, L = Math.ceil(Math.hypot(run + oz, (run + oz) * tn));
  const fas = fasciaTex(RW, dark, mid), under = lambert(dark || '#2f221b');
  const frontMats = [SN, SN, snowTex(RW, L, 2), under, fas, SN].map(c => c.isMaterial ? c : matOf(c));
  const backMats = [SN, SN, snowTex(RW, L, 5), under, SN, fas].map(c => c.isMaterial ? c : matOf(c));
  grp.add(slabX(RW, (x0 + x1) / 2, zf + ozf, at(zf + ozf), zm, hr, frontMats));
  grp.add(slabX(RW, (x0 + x1) / 2, zm, hr, zb - oz, at(zb - oz), backMats));
  const edge = parts();
  eave(edge, x0-ox, x1+ox, at(zf+ozf)-1.45, zf+ozf-.45);
  grp.add(trim(edge));
  return at;
}
// A chimney out of the roof, as cabins.js draws one: x its middle, z its middle, top the top of its cap, w how wide.
function stack(grp, x, z, base, top, w, brick, stone) {
  const h = Math.max(2, Math.round(top - 3 - base));
  const body = stone ? paint('stack', w, h, g => { stones(g, 0, 0, w, h, 3); R(g, w - 2, 0, 2, h, 'rgba(28,26,44,0.3)'); })
    : paint('chim' + brick + w, w, h, g => { const c = mk(w + 2, h + 6); chimney(c.getContext('2d'), 1, 5, h, brick, w); g.drawImage(c, 1, 5, w, h, 0, 0, w, h); });
  grp.add(box(w, h, w, { side: body, py: SN, ny: SN }, x, base, z));
  grp.add(box(w + 2, 2, w + 2, { all: SN, py: SW }, x, base + h, z));
  if (!stone) grp.add(box(w - 2, 1, w - 2, '#f8fbff', x, base + h + 2, z));
  return h;
}
const barrel = (x, z, h, w = 5) => {                    // a barrel by the wall, snow on its lid
  const g = new THREE.Group();
  g.add(box(w, h, w, { side: paint('barrel' + h, w, h, (c, W, Hh) => { R(c, 0, 0, W, Hh, '#8d6743'); R(c, W - 1, 0, 1, Hh, '#6a4a30'); R(c, 0, 2, W, 1, '#4f4f5b'); R(c, 0, Hh - 2, W, 1, '#4f4f5b'); }), py: SN }, x, 0, z));
  return g;
};
const bench = (x, z, w, y = 2) => {                     // a plank on two legs, with snow on it
  const g = new THREE.Group();
  g.add(box(w, 1, 3, { side: '#9a7a58', py: SN }, x, y, z));
  for (const dx of [-w / 2 + 1.5, w / 2 - 1.5]) g.add(box(1, y, 1, W2, x + dx, 0, z));
  return g;
};
// a flat picture hung in the air, to be seen from either side (a sign on its arm)
const cutouts = new WeakMap();
function cutout(c, x, y, z) {
  let m = cutouts.get(c);
  if (!m) { m = new THREE.MeshLambertMaterial({ map: tex(c), alphaTest: 0.5, side: THREE.DoubleSide }); cutouts.set(c, m); }
  const q = new THREE.Mesh(new THREE.PlaneGeometry(c.width, c.height).translate(c.width / 2, c.height / 2, 0), m);
  q.position.set(x, y, z);
  return q;
}
const step = (x, z, w) => box(w, 1, 4, { side: '#6f6f7a', py: '#9a9aa6' }, x, 0, z);

/* ---------- what shines: lit windows, the building's own lamps, strings of lights ---------- */
// Lit windows follow whoever is inside (it.lit), lamps and bulbs the dusk (now.L), as the 2D view has them.
// zAt(sx, sy, bulb) is how far forward the face is at a point of the picture (bulb: a string of lights hung on it).
function shine(grp, it, S, zAt = () => 0) {
  const mats = [], glass = new THREE.Group(), detail = parts();
  if (it.doorAt && it.type !== 'barn' && it.type !== 'hall') doorway(detail, it, W3);
  for (const [x, y, w, h] of it.panes || []) {
    const m = new THREE.MeshBasicMaterial({ map: windowLight(w, h), transparent: true, opacity: 0, depthWrite: false });
    mats.push(m);
    const z = zAt(x + (w >> 1), y + (h >> 1)) + 0.12;
    sash(detail,x-S.ax,S.ay-y-h,z-.12,w,h,it.type === 'store' ? TRIM : W2);
    const q = poly(rect(x, y, x + w, y + h), (sx, sy) => [sx - S.ax, S.ay - sy, z], (sx, sy) => [(sx - x) / w, 1 - (sy - y) / h], FRONT, m);
    q.userData.noShadow = true;
    glass.add(q);
  }
  if (mats.length) grp.add(trim(detail));
  glass.visible = false;
  grp.add(glass);
  const G = it.glow || [], n = G.length, own = it.glowN ?? n;
  let spots = null, col = null, base = null, hue = null;
  if (n) {
    const pos = [], pix = pixels(it.img), c = new THREE.Color();
    base = new Float32Array(n * 3); hue = new Float32Array(n * 3);
    G.forEach(([gx, gy, cc], i) => {
      const z = zAt(gx, gy, i >= own) + 0.25, x = gx - S.ax, y = S.ay - gy;
      pos.push(x, y - 1, z, x + 1, y - 1, z, x + 1, y, z, x, y - 1, z, x + 1, y, z, x, y, z);
      c.setStyle(pix.at(gx, gy) || cc, THREE.SRGBColorSpace); base.set([c.r, c.g, c.b], i * 3);
      c.setStyle(cc, THREE.SRGBColorSpace); hue.set([c.r, c.g, c.b], i * 3);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    col = new THREE.Float32BufferAttribute(new Float32Array(n * 18), 3);
    g.setAttribute('color', col);
    spots = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true }));
    spots.userData.noShadow = true; spots.visible = false;
    grp.add(spots);
  }
  return (it2, now) => {
    const k = Math.min(1, now.L * 1.4), w = (it2.lit || 0) * k;
    glass.visible = w > 0.02;
    if (glass.visible) for (const m of mats) m.opacity = w;
    if (!spots) return;
    spots.visible = now.L > 0.01;
    if (!spots.visible) return;
    const a = col.array;
    for (let i = 0; i < n; i++) {
      const tw = G[i][4] !== undefined ? 0.78 + 0.22 * Math.sin(now.t * 1.7 + (G[i][4] || 0) * 2.4) : 1, f = Math.min(1, k * tw);
      const r = base[i * 3] + (hue[i * 3] - base[i * 3]) * f, gg = base[i * 3 + 1] + (hue[i * 3 + 1] - base[i * 3 + 1]) * f, b = base[i * 3 + 2] + (hue[i * 3 + 2] - base[i * 3 + 2]) * f;
      for (let v = 0; v < 6; v++) { a[i * 18 + v * 3] = r; a[i * 18 + v * 3 + 1] = gg; a[i * 18 + v * 3 + 2] = b; }
    }
    col.needsUpdate = true;
  };
}
function finish(grp, it, S, zAt) {
  const up = shine(grp, it, S, zAt);
  grp.userData.update = up;
  return grp;
}

/* ---------- each building, built ---------- */
const BUILT = {
  hall(it) {
    const S = { img: it.img, ax: 42, ay: 60 }, grp = new THREE.Group();
    grp.add(front(S, rect(6, 40, 78, 60)));
    const at = block(grp, { x0: -36, x1: 36, zf: 0, zb: -36, H: 20, hr: 38, ox: 4, side: 'planks' });
    // the gable over the doors, with its round window: a small roof of its own running back into the big one
    grp.add(front(S, [[30, 39], [54, 39], [42, 27]], 1));
    const em = [SN, SN, snowTex(16, 20, 7), W3, edgeTex(16, W1), SN].map(matOf);
    grp.add(slabZ(13, 23, 0, 35.5, 3, -16, em), slabZ(0, 35.5, -13, 23, 3, -16, em));
    // carved ends to the ridge, crossed like horns
    for (const x of [-39.5, 39.5]) for (const s of [-1, 1]) {
      const b = box(1, 4, 1, W3, x, 37, -18);
      b.rotation.z = s * 0.45;
      grp.add(b);
    }
    stack(grp, 24.5, -13, at(-13) - 2, 60 - 5 - 6.5, 7, false);
    grp.add(step(0, 2, 22));
    return finish(grp, it, S, (x, y) => y < 40 ? 1 : 0);
  },
  sauna(it) {
    const S = { img: it.img, ax: 23, ay: 39 }, grp = new THREE.Group();
    grp.add(front(S, rect(6, 24, 38, 39)));
    const at = block(grp, { x0: -17, x1: 15, zf: 0, zb: -24, H: 15, hr: 24, side: 'logs' });
    // the stovepipe, with a cap and the snow on it
    const zp = -8, b0 = at(zp) - 2;
    grp.add(box(2, 33 - b0, 2, { side: '#3a3a44', px: '#5c5c68' }, 8, b0, zp), box(4, 1, 4, '#4a4a55', 8, 33, zp), box(4, 1, 4, SN, 8, 34, zp));
    grp.add(bench(19.5, -2, 7, 5));
    grp.add(box(4, 4, 4, { side: paint('bucket', 4, 4, g => { R(g, 0, 0, 4, 4, '#8d6743'); R(g, 0, 1, 4, 1, '#4f4f5b'); R(g, 3, 0, 1, 4, '#6a4a30'); }), py: '#bfe0e2' }, -20, 0, 2));
    grp.add(step(-10, 2, 8));
    return finish(grp, it, S);
  },
  bakery(it) {
    const S = { img: it.img, ax: 27, ay: 51 }, grp = new THREE.Group();
    grp.add(front(S, rect(8, 30, 46, 51)));
    const at = block(grp, { x0: -19, x1: 19, zf: 0, zb: -28, H: 21, hr: 31, side: 'plaster' });
    stack(grp, 12.5, -10, at(-10) - 2, 51 - 2 - 5, 9, true);       // the oven's chimney: broad, and brick
    // a gilt pretzel, out past the corner on an iron arm, and the loaves' shelf under the window
    grp.add(box(7, 1, 1, IRON, -21.5, 19, 1.5), box(1, 2, 1, IRON, -22.5, 17, 1.5));
    grp.add(cutout(cropOf(it.img, 2, 34, 5, 5), -25, 12, 1.5));
    grp.add(box(16, 1, 2, { side: W3, py: W1 }, -10, 3, 1));
    grp.add(step(7, 2, 12));
    return finish(grp, it, S);
  },
  smithy(it) {
    const S = { img: it.img, ax: 28, ay: 45 }, grp = new THREE.Group();
    // the forge is an open arch: the wall goes round it, and the fire is at the back of it
    grp.add(front(S, [[8, 45], [13, 45], [13, 30], [16, 28], [28, 28], [31, 30], [31, 45], [48, 45], [48, 24], [8, 24]]));
    const ZA = -10;
    grp.add(front(S, rect(13, 28, 31, 45), ZA));
    const dark = lambert('#221a20');
    grp.add(endWall(-15, 0, ZA, 0, 17, 0, dark, EAST), endWall(3, 0, ZA, 0, 17, 0, dark, WEST));
    grp.add(poly(rect(-15, ZA, 3, 0), (u, v) => [u, 17, v], () => [0, 0], DOWN, dark));
    grp.add(box(8, 3, 4, { side: '#3d3640', py: '#5a5460' }, -3.5, 0, ZA + 2.5));        // the hearth, with the fire banked on it
    const at = block(grp, { x0: -20, x1: 20, zf: 0, zb: -28, H: 21, hr: 29, side: 'stone', dark: '#33313a', mid: '#55525e' });
    stack(grp, 13, -9, at(-9) - 2, 45 - 0 - 4.5 + 1, 10, false, true);
    // the anvil on its block, and the quenching tub
    grp.add(box(5, 4, 4, { side: '#5a4636', py: '#453833' }, 8.5, 0, 4), box(3, 1, 2, IRON, 8.5, 4, 4), box(7, 1, 3, { side: '#3a3640', py: SN }, 8.5, 5, 4), box(1, 1, 1, '#5a5866', 4.5, 5, 4));
    grp.add(box(6, 6, 6, { side: paint('tub', 6, 6, g => { R(g, 0, 0, 6, 6, '#8d6743'); R(g, 0, 2, 6, 1, '#4f4f5b'); R(g, 5, 0, 1, 6, '#6a4a30'); }), py: '#bfe0e2' }, 25, 0, 1));
    return finish(grp, it, S, (x, y) => x >= 13 && x <= 30 && y >= 30 ? ZA : 0);
  },
  store(it) {
    const S = { img: it.img, ax: 23, ay: 61 }, grp = new THREE.Group();
    // the false front, without the awning painted on it: that stands out from it
    let img = storeFronts.get(it.img);
    if (!img) {
      img = mk(it.img.width, it.img.height);
      const g = img.getContext('2d');
      g.drawImage(it.img, 0, 0);
      for (let y = 39; y < 46; y++) R(g, 8, y, 30, 1, (y - 16) % 3 === 0 ? TEAL[0] : (y - 16) % 3 === 2 ? TEAL[2] : TEAL[1]);
      R(g, 8, 39, 2, 7, TRIM); R(g, 9, 39, 1, 7, TRIM2); R(g, 36, 39, 2, 7, TRIM); R(g, 37, 39, 1, 7, TRIM2);
      storeFronts.set(it.img, img);
    }
    grp.add(front(S, rect(8, 16, 38, 61), 0, img));
    const tealM = matOf(wallTex('teal', 30, 9, 9));
    grp.add(box(30, 9, 1, { all: tealM }, 0, 36, -0.6));
    const at = block(grp, { x0: -15, x1: 15, zf: 0, zb: -28, H: 36, hr: 49, ox: 1, oz: 2, ozf: -1, side: 'teal' });
    // the cornice along its top, with snow on it
    grp.add(box(34, 3, 4, { side: TRIM2, pz: cropOf(img, 6, 14, 34, 3), py: SN }, 0, 45, 0.5), box(34, 2, 4, { side: SN, py: SW }, 0, 48, 0.5));
    // the awning: striped, out over the boardwalk on two posts
    const aw = paint('awning', 34, 7, g => { for (let x = 0; x < 34; x++) R(g, x, 0, 1, 7, ((x >> 1) & 1) ? '#e5dcc8' : '#a8443f'); R(g, 0, 0, 34, 1, SN); });
    const val = cropOf(it.img, 6, 42, 34, 3);
    grp.add(slabX(34, 0, 4.5, 21, 0, 23.5, [SN, SN, aw, '#86343a', val, SN].map(matOf)));
    for (const x of [-16.5, 16.5]) grp.add(box(1, 18, 1, x < 0 ? TRIM : TRIM2, x, 0, 3.5));
    grp.add(box(1, 1, 1, IRON, 0, 17, 3.5));
    // the boardwalk, a barrel and a couple of crates
    grp.add(box(38, 1, 5, { side: '#6f5340', py: paint('boards', 38, 5, g => { R(g, 0, 0, 38, 5, '#9a7a58'); for (let y = 2; y < 5; y += 3) R(g, 0, y, 38, 1, '#8a6a52'); }) }, 0, 0, 1.5));
    grp.add(barrel(20.5, 2, 8));
    grp.add(box(5, 5, 5, { side: '#b89870', py: '#cfb28a', px: '#8a6a52' }, -20.5, 0, 2), box(4, 4, 4, { side: '#a58a6c', py: SN }, -20, 5, 2));
    const zp = -10, b0 = at(zp) - 2;
    grp.add(box(2, 55 - b0, 2, { side: '#3a3a44', px: '#5c5c68' }, 9, b0, zp), box(4, 1, 4, SN, 9, 55, zp));
    return finish(grp, it, S, (x, y) => y >= 43 && y <= 46 ? 4 : 0);
  },
  inn(it) {
    const S = { img: it.img, ax: 36, ay: 63 }, grp = new THREE.Group();
    // stone below; above, timber and plaster, oversailing it on a beam
    grp.add(front(S, rect(8, 46, 64, 63)));
    const stoneM = matOf(wallTex('stone', 30, 17, 17));
    grp.add(endWall(-28, 0, -30, 0, 17, 0, stoneM, WEST), endWall(28, 0, -30, 0, 17, 0, stoneM, EAST), backWall(-28, 28, -30, 0, 17, matOf(wallTex('stone', 56, 17, 17))));
    grp.add(front(S, rect(6, 30, 66, 46), 2));
    grp.add(poly(rect(-30, -32, 30, 2), (u, v) => [u, 17, v], () => [0, 0], DOWN, lambert(W4)));
    const at = block(grp, { x0: -30, x1: 30, zf: 2, zb: -32, y0: 17, H: 33, hr: 46.5, side: 'timber' });
    stack(grp, -19.5, -11, at(-11) - 2, 63 - 0 - 5.5, 7, false);
    stack(grp, 18.5, -11, at(-11) - 2, 63 + 1 - 5.5, 7, true);
    // the sign, out on its iron arm past the corner: a tankard, with a head on it
    grp.add(box(9, 1, 1, IRON, 32.5, 29, 2.5), box(1, 1, 1, IRON, 30, 28, 2.5), box(1, 1, 1, IRON, 35, 28, 2.5));
    const sg = cropOf(it.img, 65, 35, 8, 8);
    grp.add(box(8, 8, 1, { side: '#8f7a4a', py: '#c9a86a', pz: sg, nz: sg }, 33, 20, 2.5));
    grp.add(bench(13.5, 3, 11, 2));
    grp.add(barrel(32.5, 2, 9));
    grp.add(step(1, 2, 12));
    return finish(grp, it, S, (x, y) => y < 46 ? 2 : 0);
  },
  barn(it) {
    const S = { img: it.img, ax: 32, ay: 59 }, grp = new THREE.Group();
    // the gable end faces the village: red boards up to the ridge, the doors standing a little proud of them
    grp.add(front(S, [[8, 59], [56, 59], [56, 30], [32, 15], [8, 30]]));
    const red = matOf(wallTex('red', 32, 29, 29));
    grp.add(endWall(-24, 0, -32, 0, 29, 0, red, WEST), endWall(24, 0, -32, 0, 29, 0, red, EAST));
    const back = wallTex('red', 48, 44, 29);
    grp.add(poly([[0, 0], [48, 0], [48, 29], [24, 44], [0, 29]], (u, v) => [24 - u, v, -32], (u, v) => [u / 48, v / 44], BACK, matOf(back)));
    // the roof: two long slopes of snow, white boards along their ends
    const L = Math.ceil(Math.hypot(30, 19)), sn = snowTex(L, 36, 9), ed = edgeTex(36, TRIM), fe = edgeTex(L, TRIM);
    const right = [ed, SN, sn, W3, fe, fe].map(matOf), left = [SN, ed, sn, W3, fe, fe].map(matOf);
    grp.add(slabZ(30, 29, 0, 48, 2, -34, right), slabZ(0, 48, -30, 29, 2, -34, left));
    grp.add(box(22, 20, 1, { side: TRIM, pz: cropOf(it.img, 21, 39, 22, 20) }, 0, 0, 0.5));
    // the beam the bales go up on, its rope, the lamp by the doors, and a ramp of planks up to them
    grp.add(box(2, 2, 5, W4, 0, 40, 2.5), box(1, 2, 1, '#bfae93', 0.5, 38, 4));
    grp.add(box(3, 1, 2, IRON, 13.5, 17, 1), box(2, 3, 2, { side: IRON, pz: paint('blamp', 2, 3, g => { R(g, 0, 0, 2, 3, IRON); R(g, 0, 1, 2, 1, '#aeb9cc'); }) }, 14, 14, 1.5));
    grp.add(box(22, 1, 4, { side: '#6f5340', py: '#9a7a58' }, 0, 0, 2));
    // (lights go along the bargeboards, under the front edge of the roof)
    return finish(grp, it, S, (x, y, bulb) => bulb ? 2.2 : x >= 44 && x <= 47 && y >= 41 && y <= 45 ? 2.5 : x >= 21 && x < 43 && y >= 39 ? 1 : 0);
  },
  belfry(it) {
    const S = { img: it.img, ax: 14, ay: 56 }, grp = new THREE.Group();
    grp.add(front(S, rect(5, 22, 23, 56)));
    const st = matOf(wallTex('stone', 18, 34, 34));
    grp.add(endWall(-9, 0, -18, 0, 34, 0, st, WEST), endWall(9, 0, -18, 0, 34, 0, st, EAST), backWall(-9, 9, -18, 0, 34, st));
    const zc = -9;
    grp.add(box(20, 2, 20, { side: cropOf(it.img, 4, 21, 20, 2), py: SN }, 0, 34, zc));
    // the belfry: a pillar at each corner, and the bell hung from a beam between them
    for (const x of [-7.5, 7.5]) for (const z of [-1.5, -16.5]) grp.add(box(3, 8, 3, { side: '#989299', pz: z > -2 ? cropOf(it.img, x < 0 ? 5 : 20, 13, 3, 8) : '#989299' }, x, 36, z));
    grp.add(box(16, 1, 1, W2, 0, 42, zc), box(2, 1, 2, '#a47a33', 0, 41, zc));
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.6, 4, 8).translate(0, 2, 0), lambert('#d4a94e'));
    bell.position.set(0, 37, zc);
    grp.add(bell, box(1, 1, 1, '#3a302b', 0, 36, zc));
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 1, 8).translate(0, 0.5, 0), lambert('#e8c56a'));
    rim.position.set(0, 37, zc); grp.add(rim);
    // a steep cap of snow over a dark eave, and the post at its top
    grp.add(box(22, 1, 22, '#4e3a2e', 0, 44, zc), box(22, 1, 22, { side: S2, py: SW }, 0, 45, zc));
    const cap = new THREE.Mesh(new THREE.ConeGeometry(11 * Math.SQRT2, 10, 4).rotateY(Math.PI / 4).translate(0, 5, 0).toNonIndexed(), faceted(SW));
    cap.geometry.computeVertexNormals();
    cap.position.set(0, 46, zc); grp.add(cap, box(1, 2, 1, W4, 0, 55.5, zc));
    return finish(grp, it, S, (x, y) => y >= 14 && y <= 20 && x >= 8 && x <= 19 ? -4 : 0);
  },
  square(it) {
    // only the fountain: its basin frozen over, a column, a bowl with icicles under it, and a lamp on top
    const S = { img: it.img, ax: 11, ay: 27 }, grp = new THREE.Group(), zc = -10;
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 10.5, 3, 20).translate(0, 1.5, zc), lambert('#8f8f9a'));
    const ice = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 8.5, 0.4, 20).translate(0, 3.1, zc), lambert('#e6f1fa'));
    grp.add(basin, ice, box(3, 9, 3, { side: '#8f8f9a', px: '#5f5f6b', nx: '#b7bac6' }, 0, 3, zc));
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 3.5, 2, 12).translate(0, 13, zc), lambert('#b7bac6'));
    const snow = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 0.6, 12).translate(0, 14.3, zc), lambert('#f4f8fd'));
    grp.add(bowl, snow);
    for (const [x, z] of [[-4, 2], [2, 4], [4, -2]]) grp.add(box(1, 2, 1, '#dcebf7', x, 10.5, zc + z));
    grp.add(box(1, 2, 1, '#5f5f6b', 0, 14.5, zc));
    const glass = new THREE.MeshLambertMaterial({ color: new THREE.Color().setStyle('#aeb9cc', THREE.SRGBColorSpace), emissive: 0 });
    grp.add(box(3, 1, 3, IRON, 0, 16.5, zc), box(3, 3, 3, glass, 0, 17.5, zc), box(3, 1, 3, IRON, 0, 20.5, zc), box(3, 1, 3, SN, 0, 21.5, zc));
    const warm = new THREE.Color().setStyle('#ffd98a', THREE.SRGBColorSpace);
    grp.userData.update = (_, now) => glass.emissive.copy(warm).multiplyScalar(Math.min(1, now.L * 1.4));
    return grp;
  }
};
const storeFronts = new WeakMap();

/* ---------- going up ---------- */
// Where each plot is pegged out, and what it is built of, as in works.js; and how big the finished walls are.
const PLAN = {
  belfry: { ax: 14, ay: 56, stakes: [3, 24, 50, 56], pile: [7, 'stone'], x0: -9, x1: 9, D: 18, H: 34, side: 'stone' },
  hall: { ax: 42, ay: 60, stakes: [5, 78, 46, 60], pile: [12, 'log'], x0: -36, x1: 36, D: 36, H: 20, side: 'planks' },
  sauna: { ax: 23, ay: 39, stakes: [5, 39, 30, 39], pile: [9, 'log'], x0: -17, x1: 15, D: 24, H: 15, side: 'logs' },
  barn: { ax: 32, ay: 59, stakes: [7, 56, 44, 59], pile: [14, 'log'], x0: -24, x1: 24, D: 32, H: 29, side: 'red' },
  bakery: { ax: 27, ay: 51, stakes: [7, 46, 37, 51], pile: [13, 'log'], x0: -19, x1: 19, D: 28, H: 21, side: 'plaster', top: 30 },
  smithy: { ax: 28, ay: 45, stakes: [7, 48, 31, 45], pile: [13, 'stone'], x0: -20, x1: 20, D: 28, H: 21, side: 'stone', top: 24 },
  store: { ax: 23, ay: 61, stakes: [7, 38, 47, 61], pile: [13, 'log'], x0: -15, x1: 15, D: 28, H: 36, side: 'teal', top: 16 },
  inn: { ax: 36, ay: 63, stakes: [5, 66, 49, 63], pile: [11, 'log'], x0: -28, x1: 28, D: 30, H: 33, side: 'stone', top: 30 }
};
const clamp = v => Math.max(0, Math.min(1, v));
// How high the side walls stand after n loads, going by the picture of the front (works.js).
function raised(type, n) {
  const K = WORKS[type], p = (n - K.site) / (K.loads - K.site), P = PLAN[type];
  if (type === 'belfry') return Math.min(34, 8 + Math.round(p * 25));
  if (type === 'hall') { const r = Math.round(clamp((p - 0.5) / 0.32) * 18); return r ? r + 2 : 0; }
  if (type === 'sauna') return Math.min(15, 3 + Math.round(p / 0.75 * 12));
  if (type === 'barn') return Math.min(29, Math.round(clamp((p - 0.42) / 0.42) * 45));
  return Math.min(P.H, Math.max(4, Math.round(Math.min(1, p / 0.78) * (P.ay - P.top))));
}
function site(it) {
  const P = PLAN[it.type], grp = new THREE.Group(), [sx0, sx1, sy0, sy1] = P.stakes;
  const x0 = sx0 - P.ax, x1 = sx1 - P.ax, z0 = (sy0 - P.ay) * DZ, z1 = (sy1 - P.ay) * DZ;
  for (const x of [x0, x1]) for (const z of [z0, z1]) grp.add(box(1, 4, 1, { side: W2, py: '#c9a57a' }, x + 0.5, 0, z));
  const pts = [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]].map(([x, z]) => new THREE.Vector3(x + 0.5, 2.5, z));
  grp.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: new THREE.Color().setStyle('#b9a892', THREE.SRGBColorSpace) })));
  const n = Math.min(6, 1 + (it.uses | 0)), px = P.pile[0] - P.ax + 5;
  if (P.pile[1] === 'log') {
    const g = new THREE.CylinderGeometry(1, 1, 11, 6).rotateZ(Math.PI / 2), mats = [lambert(W2), lambert('#c9a57a'), lambert('#c9a57a')];
    for (let k = 0; k < n; k++) {
      const row = k >> 1, m = new THREE.Mesh(g, mats);
      m.position.set(px + (row & 1), 1 + row * 1.8, z1 - 4 + ((k & 1) ? -2.1 : 0) - (row ? 1.05 : 0) * (row & 1));
      grp.add(m);
    }
    if (n > 1) grp.add(box(4, 0.5, 2, SN, px - 2, 1 + ((n - 1) >> 1) * 1.8 + 0.9, z1 - 5));
  } else {
    [[0, 0], [5, 0], [10, 0], [2, 1], [7, 1], [5, 2]].slice(0, n).forEach(([dx, lv], k) => grp.add(box(4, 2, 3, { side: k & 1 ? '#82808a' : '#8c877f', py: '#aaa6a8' }, px - 5 + dx, lv * 2, z1 - 4 - (lv & 1))));
  }
  return grp;
}
function rising(it) {
  const P = PLAN[it.type], K = WORKS[it.type], grp = new THREE.Group();
  const n = it.uses >= K.site && it.uses < K.loads ? it.uses : (K.site + K.loads) >> 1;
  // the front as the 2D picture has it, scaffolding, frame and all; and the rest of the walls going up behind it
  const S = { img: it.img, ax: it.ax, ay: it.ay };
  grp.add(front(S, rect(0, 0, it.img.width, it.img.height), 0));
  const h = raised(it.type, n);
  if (h > 0) {
    // (the insides of the walls in their own shadow, so that what is going up reads as walls and not as a block)
    const sideM = matOf(cropTex(P.side, P.D, P.H, h)), backM = matOf(cropTex(P.side, P.x1 - P.x0, P.H, h)), inner = INNER[P.side];
    grp.add(box(2, h, P.D - 1, { side: sideM, px: inner, py: W3 }, P.x0 + 1, 0, -P.D / 2 - 0.5), box(2, h, P.D - 1, { side: sideM, nx: inner, py: W3 }, P.x1 - 1, 0, -P.D / 2 - 0.5));
    grp.add(box(P.x1 - P.x0, h, 2, { side: backM, pz: inner, py: W3 }, (P.x0 + P.x1) / 2, 0, -P.D + 1));
  }
  return grp;
}
const INNER = { stone: '#5f5e68', planks: W3, logs: W3, red: RED[2], teal: TEAL[2], plaster: CREAM[2] };
// the bottom h rows of a finished wall
const cropTex = (kind, w, H, h) => paint('part' + kind + H, w, h, g => g.drawImage(wallTex(kind, w, H, H), 0, H - h, w, h, 0, 0, w, h));

/* ---------- the registry ---------- */
// Everyone who comes to a door stands at about the anchor's y, or a little in front of it, and is drawn as an upright
// card turned to face the camera: so every front wall stands SET behind the anchor, with only low steps, the barn's
// ramp and the store's boardwalk between it and the anchor, and nothing solid in front of the anchor at all.
const SET = 4;
function setBack(m) {
  const out = new THREE.Group();
  m.position.z = -SET;
  out.add(m);
  out.userData.update = m.userData.update;
  return out;
}
function paving(it) {
  const g = new THREE.Group(), n = Math.min(6, 1+(it.uses >> 1));
  for (const x of [-13,13]) g.add(box(1,6,1,{ side: W2, py: W1 },x,0,0));
  for (let i=0; i<n; i++) g.add(box(2.95,2.49,3,{ side: i%2 ? '#7f7f8a' : '#696974', py: '#b7bac6' },
    -3+i%3*3+(i>2 ? 1 : 0),i>2 ? 2.5 : 0,0));
  if (it.form === 'rising') g.add(box(3,2,2,'#5f5e68',7,0,0), box(1,9,1,W1,7,2,0));
  return g;
}
function make(it) {
  if (!it.img) return null;
  if (it.type === 'square') return it.form === 'built' ? BUILT.square(it) : paving(it);
  if (it.form === 'built') return setBack(BUILT[it.type](it));
  if (it.form === 'site') return site(it);
  if (it.form === 'rising') return setBack(rising(it));
  return null;
}
export const MODELS = Object.fromEntries(['belfry', 'hall', 'sauna', 'barn', 'bakery', 'smithy', 'store', 'inn', 'square'].map(t => [t, make]));
