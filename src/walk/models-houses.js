// The houses in 3D: every one of the nine designs (STYLES in cabins.js), in every form a cabin has.
//
// A house is a box and a roof with its own 2D picture laid back onto it. The picture is projected along the line the 2D
// view looks down (one unit up is one row up, two units back is one row up: DZ), so every face that the 2D view can see
// (the front wall, the front of the roof, the bargeboards, a chimney's front) shows exactly the pixels it shows in 2D,
// at about one texel to the unit, and from the 2D view's own angle the model looks just like the sprite. The faces the
// 2D view never sees (the sides, the back, the back of the roof, the undersides) are painted from the design's own
// parts: its wall sampled from a plain stretch of the front, its windows, its snow. Snow lies on every roof as a slab
// with a lip of snow over the wood where it overhangs.
//
// The picture used is the house as first built (form 'new': no lights, nothing by the wall), so that what stands apart
// in 3D (skis, a barrel, a sled, a bench, porch posts, a balcony, a canopy over the door) is not also painted on the
// wall behind it; the wreath and a lodge's antlers lie flat on the wall and are painted back on. Where a design has a
// piece standing in front of the wall, the wall's picture is patched behind it ("clean" below).
//
// Each design is a short function of its own below, with its numbers worked out from its drawing in cabins.js: the wall
// at sheet x 5 to 59 is X -27 to 27 (the sheet's x 32 is the anchor), the snow line (row 66) is the ground, the front
// wall stands at Z 0, and a point at height Y and depth Z shows in 2D at row 66 + Z / 2 - Y.
//
// Made once for each look (design, colourway, form, what stands by the wall, lights) and shared; each house only has
// its own window glass (its lamps go on and off room by room, as in 2D) and, on a mill, its own sails.
import { THREE, lambert, tex, pixels, parts } from './kit.js';
import { strand, strandGeometry } from './lights.js';
import { doorway, eave, sash, trim, windowLight } from './joinery.js';
import { house, STYLES, LIGHT_SETS, bulbs, sails, SAIL_N, SAIL_R, slope, stones, windowAt, panes as glass, AX, AY, HW, HH } from '../cabins.js';
import { mk, R, hash2, rng } from '../util.js';

const SRGB = THREE.SRGBColorSpace;
const IW = HW + 14, IH = HH;                               // the sheet every house is drawn on
const SN = '#eaf1f9', SS = '#c4d4ea';
// (depth counts double, DZ in kit.js: so the projection below goes up a row for every two units back, z / 2)

/* ---------- a mesh made of flat faces, one material per group ---------- */
const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3(), vo = new THREE.Vector3();
function shape() {
  const parts = new Map();
  const api = {
    // a flat convex polygon, its points in any order round; `out` is roughly the way it faces, and settles the winding
    face(spec, pts, out) {
      const [mat, uv] = spec;
      va.set(...pts[1]).sub(vb.set(...pts[0])); vc.set(...pts[2]).sub(vb);
      if (va.cross(vc).dot(vo.set(...out)) < 0) pts = pts.slice().reverse();
      let g = parts.get(mat);
      if (!g) parts.set(mat, g = { p: [], u: [] });
      for (let i = 1; i < pts.length - 1; i++) for (const k of [0, i, i + 1]) { g.p.push(...pts[k]); g.u.push(...uv(pts[k])); }
      return api;
    },
    // a box from (x0, y0, z0) to (x1, y1, z1); m is { f, b, l, r, t, d } (front +Z, back, left -X, right, top, bottom),
    // each a spec or '#hex'; s is what any left out are
    box(x0, x1, y0, y1, z0, z1, m, s) {
      const S = k => spec(m[k] || s);
      api.face(S('f'), [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1]);
      api.face(S('b'), [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1]);
      api.face(S('l'), [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0]);
      api.face(S('r'), [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0]);
      api.face(S('t'), [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0]);
      if (y0 > 0.01) api.face(S('d'), [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0]);
      return api;
    },
    mesh() {
      const pos = [], uv = [], mats = [], geo = new THREE.BufferGeometry();
      let n = 0;
      for (const [m, g] of parts) { geo.addGroup(n, g.p.length / 3, mats.length); mats.push(m); n += g.p.length / 3; pos.push(...g.p); uv.push(...g.u); }
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, mats);
      mesh.castShadow = true; mesh.receiveShadow = true;
      return mesh;
    }
  };
  return api;
}
const none = () => [0, 0];
const spec = s => typeof s === 'string' ? [lambert(s), none] : s;
// The sprite laid back along the 2D view's line of sight. shift moves the picture down that many rows (for a piece that
// stands a little in front of where the 2D picture has it, so its pixels still land on it).
const projUV = (shift = 0) => p => [(p[0] + AX) / IW, 1 - (AY + p[2] / 2 - p[1] + shift) / IH];
// A canvas laid flat on a face: o is the point at the canvas's top left, U the way along its rows, V the way down it.
const planar = (o, U, V, w, h) => p => {
  const dx = p[0] - o[0], dy = p[1] - o[1], dz = p[2] - o[2];
  return [(dx * U[0] + dy * U[1] + dz * U[2]) / w, 1 - (dx * V[0] + dy * V[1] + dz * V[2]) / h];
};
// Where a pixel of the sheet (x, row) lands on a plane { p, n }, going along the 2D view's line of sight.
function hit(x, row, pl) {
  const X = x - AX, [px, py, pz] = pl.p, [nx, ny, nz] = pl.n;
  const t = (-nx * (X - px) - nz * (2 * (row - AY) - pz) + ny * py) / (ny + 2 * nz);
  return [X, t, 2 * (row - AY + t)];
}

/* ---------- pictures ---------- */
const mats = new Map();
const mapMat = (c, key, extra) => { let m = mats.get(key); if (!m) { m = new THREE.MeshLambertMaterial({ map: tex(c), ...extra }); mats.set(key, m); } return m; };
// Fill see-through pixels from their neighbours, a few deep, so a face that reaches a pixel past the drawing's edge
// takes the edge's colour and not black.
function dilate(c, n = 6) {
  const g = c.getContext('2d'), w = c.width, h = c.height, im = g.getImageData(0, 0, w, h), d = im.data;
  for (let k = 0; k < n; k++) {
    const s = new Uint8ClampedArray(d);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (s[i + 3] >= 128) continue;
      for (const [dx, dy] of [[0, 1], [0, -1], [-1, 0], [1, 0]]) {
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const j = (Y * w + X) * 4;
        if (s[j + 3] >= 128) { d[i] = s[j]; d[i + 1] = s[j + 1]; d[i + 2] = s[j + 2]; d[i + 3] = 255; break; }
      }
    }
  }
  g.putImageData(im, 0, 0);
  return c;
}
function copy(g, src, x, y, w, h, fx, fy) { g.clearRect(x, y, w, h); g.drawImage(src, fx, fy, w, h, x, y, w, h); }
// what a lived-in house has on its front (from house() in cabins.js)
function wreath(g, cx, y) {
  R(g, cx - 1, y, 3, 1, '#3a6650'); R(g, cx - 2, y + 1, 1, 2, '#3a6650'); R(g, cx + 2, y + 1, 1, 2, '#2a4f42'); R(g, cx - 1, y + 3, 3, 1, '#2a4f42');
  R(g, cx, y + 3, 1, 1, '#a8443f');
}
function antlers(g, door) {
  const dx = door[0] + (door[2] >> 1), y = door[1] - 3, A = '#d9ccb0';
  R(g, dx - 1, y + 1, 3, 1, A); R(g, dx - 3, y - 1, 1, 2, A); R(g, dx - 2, y + 1, 1, 1, A); R(g, dx + 3, y - 1, 1, 2, A); R(g, dx + 2, y + 1, 1, 1, A);
  R(g, dx - 4, y - 2, 1, 1, A); R(g, dx + 4, y - 2, 1, 1, A);
}
// The front picture of a house: 'O' as drawn, 'C' with whatever stands in front of the wall painted out behind it.
const fronts = new Map();
function front(D, style, seed, form, which) {
  const H = house(style, 'new', seed, 0), tint = Math.floor(hash2(seed, 17) * 3), lived = form !== 'new';
  const key = style + ':' + tint + ':' + (form === 'lodge' ? 'l' : lived ? 's' : 'n') + which;
  let c = fronts.get(key);
  if (!c) {
    c = mk(IW, IH);
    const g = c.getContext('2d');
    g.drawImage(H.img, 0, 0);
    if (which === 'C' && D.clean) D.clean(g, H.img, tint);
    if (lived && STYLES[style] !== 'cottage') wreath(g, D.wreath[0], D.wreath[1]);
    if (form === 'lodge') antlers(g, H.doorAt);
    fronts.set(key, dilate(c));
  }
  return c;
}
// A wall the 2D view never sees, w wide and h high, painted from a plain stretch of the front: columns x0 to x1 of the
// sheet, the row for each height counted up from the snow line, rows above `top` repeating the last p of them. wins are
// windows on it, [u, up, w, h] with u from its left edge and up from the ground to the bottom of the glass.
const walls = new Map();
function wallPic(key, src, o, w, h, wins, frame, paint) {
  let r = walls.get(key);
  if (!r) {
    const c = mk(w, h), g = c.getContext('2d'), P = pixels(src), sw = o.x1 - o.x0;
    for (let v = 0; v < h; v++) {
      const up = h - 1 - v;
      let row = 65 - (up < 3 ? up + o.p * Math.ceil(3 / o.p) : up);           // (the bottom rows of the front are snow blown against it)
      if (row < o.top || o.fix) row = o.top + (((row - o.top) % o.p) + o.p) % o.p;
      for (let u = 0; u < w; u++) R(g, u, v, 1, 1, P.at(o.x0 + (u % sw), row) || '#888888');
    }
    if (paint) paint(g, w, h);
    for (let u = 0; u < w; u++) {                       // and snow blown up against the foot of this one
      const n = Math.sin(u * 0.7) + Math.sin(u * 0.23 + 2);
      if (n > 0.1) R(g, u, h - 1, 1, 1, SN);
      if (n > 0.9) R(g, u, h - 2, 1, 1, SN);
      if (n > 1.5) R(g, u, h - 3, 1, 1, '#f8fbff');
    }
    const list = wins.map(([u, up, ww, hh]) => [Math.round(u), Math.round(h - up - hh), ww, hh]);
    for (const p of list) windowAt(g, p, frame, true);
    glass(g, 0, 0, list, false);
    r = { c, list };
    walls.set(key, r);
  }
  return r;
}
// snow on a roof, w by h, seen from above
const snows = new Map();
function snowPic(w, h, seed) {
  const key = w + 'x' + h + ':' + seed;
  let c = snows.get(key);
  if (!c) { c = mk(w, h); slope(c.getContext('2d'), 0, 0, w, h, seed, w * 3); snows.set(key, c); }
  return c;
}
// A finer blanket on the cottage. Both slopes use the same three-texel
// brush strokes, with short ridges of windblown powder along the gutter.
function powder(w, h, seed) {
  const key = 'powder:' + w + 'x' + h + ':' + seed;
  if (snows.has(key)) return snows.get(key);
  const W = 3*w, H = 3*h, c = mk(W,H), g = c.getContext('2d'), r = rng(seed);
  R(g, 0,0,W,H, '#dbe8fa');
  for (let i = 0; i < w*2.3; i++) {
    const x = Math.floor(r()*(W+7))-6, y = Math.floor(r()*H);
    const n = 2+Math.floor(26*r()), rows = 2+Math.floor(4*r());
    for (let j = 0; j < rows && j < n; j++) R(g, x+j,y+j,n-j,1, i%2 ? '#e9f5ff' : '#c1d7ee');
  }
  for (let x = 2; x < W; x += 6) {
    const n = 4+Math.floor(r()*8), d = 2+Math.floor(r()*6);
    R(g, x,H-d,n,d, '#c1d7ee');
    R(g, x+1,H-d+1,n-3,d-1, '#e9f5ff');
  }
  snows.set(key,c);
  return c;
}
// The edge of a slab of roof: snow over the wood, top to bottom. Laid on a face so that v runs from its bottom edge (0) to
// its top edge (1).
const verges = new Map();
function vergeMat(wood) {
  let m = verges.get(wood);
  if (!m) { const c = mk(1, 4); R(c.getContext('2d'), 0, 0, 1, 1, SN); R(c.getContext('2d'), 0, 1, 1, 1, SN); R(c.getContext('2d'), 0, 2, 1, 1, SS); R(c.getContext('2d'), 0, 3, 1, 1, wood); m = new THREE.MeshLambertMaterial({ map: tex(c) }); verges.set(wood, m); }
  return m;
}

/* ---------- roofs ---------- */
// A roof whose ridge runs across the front (along X): a slab t thick from the front eave (zf, top at yf) up to the
// ridge (zr, yr) and down to the back eave (zb, yb). Its front slope and the lip of its front eave take the picture.
function sideRoof(b, o) {
  const { x0, x1, zf, zr, zb, yf, yr, yb, t } = o, V = [vergeMat(o.wood), null];
  const bl = Math.hypot(zr - zb, yr - yb), sb = (o.powder ? powder : snowPic)(Math.ceil(x1 - x0), Math.ceil(bl), o.seed);
  const front = o.powder ? [mapMat(sb, sb), planar([x0, yr, zr], [1, 0, 0], [0, (yf-yr)/bl, (zf-zr)/bl], x1-x0, bl)] : o.front;
  b.face(front, [[x0, yf, zf], [x1, yf, zf], [x1, yr, zr], [x0, yr, zr]], [0, 1, 1]);
  b.face(o.lip, [[x0, yf - t, zf], [x1, yf - t, zf], [x1, yf, zf], [x0, yf, zf]], [0, 0, 1]);
  b.face([mapMat(sb, sb), planar([x1, yb, zb], [-1, 0, 0], [0, (yr - yb) / bl, (zr - zb) / bl], x1 - x0, bl)], [[x0, yr, zr], [x1, yr, zr], [x1, yb, zb], [x0, yb, zb]], [0, 1, -1]);
  b.face([V[0], p => [0, (p[1] - (yb - t)) / t]], [[x0, yb - t, zb], [x1, yb - t, zb], [x1, yb, zb], [x0, yb, zb]], [0, 0, -1]);
  b.face(spec(o.under), [[x0, yf - t, zf], [x1, yf - t, zf], [x1, yr - t, zr], [x0, yr - t, zr]], [0, -1, 0]);
  b.face(spec(o.under), [[x0, yr - t, zr], [x1, yr - t, zr], [x1, yb - t, zb], [x0, yb - t, zb]], [0, -1, 0]);
  for (const [x, s] of [[x0, -1], [x1, 1]]) {
    const topF = z => yf + (yr - yf) * (z - zf) / (zr - zf), topB = z => yr + (yb - yr) * (z - zr) / (zb - zr);
    b.face([V[0], p => [0, 1 - (topF(p[2]) - p[1]) / t]], [[x, yf, zf], [x, yr, zr], [x, yr - t, zr], [x, yf - t, zf]], [s, 0, 0]);
    b.face([V[0], p => [0, 1 - (topB(p[2]) - p[1]) / t]], [[x, yr, zr], [x, yb, zb], [x, yb - t, zb], [x, yr - t, zr]], [s, 0, 0]);
  }
}
// A roof whose gable faces the front (the ridge runs back along Z): a slab t thick (measured straight down), its top at
// ya over the middle falling s for every unit out to the eaves at +-xe, from the front (z0) back to z1. Its front edge,
// the bargeboards, takes the picture.
function frontRoof(b, o) {
  const { z0, z1, ya, s, xe, t } = o, ye = ya - s * xe, V = vergeMat(o.wood), top = x => ya - s * Math.abs(x);
  const sl = Math.hypot(xe, ya - ye), sn = snowPic(Math.ceil(z0 - z1), Math.ceil(sl), o.seed);
  for (const k of [-1, 1]) {
    const X = k * xe;
    b.face([mapMat(sn, sn), planar([X, ye, z0], [0, 0, -1], [-k * xe / sl, (ya - ye) / sl, 0], z0 - z1, sl)], [[X, ye, z0], [0, ya, z0], [0, ya, z1], [X, ye, z1]], [k, 1, 0]);
    b.face([V, p => [0, (p[1] - (ye - t)) / t]], [[X, ye - t, z0], [X, ye, z0], [X, ye, z1], [X, ye - t, z1]], [k, 0, 0]);
    b.face(spec(o.under), [[X, ye - t, z0], [0, ya - t, z0], [0, ya - t, z1], [X, ye - t, z1]], [-k, -1, 0]);
    b.face(o.front, [[X, ye, z0], [0, ya, z0], [0, ya - t, z0], [X, ye - t, z0]], [0, 0, 1]);
    b.face([V, p => [0, 1 - (top(p[0]) - p[1]) / t]], [[X, ye, z1], [0, ya, z1], [0, ya - t, z1], [X, ye - t, z1]], [0, 0, -1]);
  }
  return top;
}
// A chimney standing on the roof: body w wide (sheet x sx on), its front at z, from y0 up to where row `row` of the
// sheet is, and a cap of snow; its front takes the picture.
function chimney(b, F, o) {
  const { sx, row, w, z, y0, brick } = o, x0 = sx - AX, x1 = x0 + w, d = o.d || w, top = AY + z / 2 - row;
  const a = brick ? '#9a5a48' : '#85858f', dk = brick ? '#7a4438' : '#63636e';
  b.box(x0, x1, y0, top, z - d, z, { f: F, r: dk, t: SN }, a);
  b.box(x0 - 1, x1 + 1, top, top + 3, z - d - 1, z + 1, { f: F, t: SN, r: SS, b: SS }, SN);
  b.box(x0 + 1, x1 - 1, top + 3, top + 4, z - d + 1, z - 1, {}, '#f8fbff');
  b.perch = [(x0 + x1) / 2, top + 4, z - d / 2];
}

/* ---------- what is left by the wall (house() in cabins.js) ---------- */
function kit(b, which, x, z, tint) {
  const X = x - AX, shovel = X0 => { b.box(X0 + 1, X0 + 2, 2, 10, z - 1, z, {}, '#8a6a52'); b.box(X0, X0 + 3, 0, 3, z - 0.5, z + 0.5, { t: '#f4f8fd' }, '#aeb9cc'); };
  if (which === 0) {                                      // skis, and a shovel
    const c = ['#b8483f', '#3d6f78', '#c99a45'][tint];
    b.box(X, X + 1, 0, 12, z - 1, z, { t: '#efe6da' }, c); b.box(X, X + 1, 12, 13, z - 1, z + 0.5, {}, '#efe6da');
    b.box(X + 2, X + 3, 0, 13, z - 1, z, { t: '#efe6da' }, c); b.box(X + 2, X + 3, 13, 14, z - 1, z + 0.5, {}, '#efe6da');
    shovel(X + 4);
  }
  if (which === 1) {                                      // a barrel
    b.box(X, X + 5, 0, 8, z - 4, z + 1, { t: '#f4f8fd', r: '#6a4a30' }, '#8d6743');
    b.box(X - 0.2, X + 5.2, 1, 2, z - 4.2, z + 1.2, { t: '#4f4f5b' }, '#4f4f5b'); b.box(X - 0.2, X + 5.2, 6, 7, z - 4.2, z + 1.2, {}, '#4f4f5b');
    shovel(X + 6);
  }
  if (which === 2) {                                      // a sled
    b.box(X, X + 11, 0, 1, z - 2, z - 1, {}, '#4f4f5b'); b.box(X, X + 11, 0, 1, z + 2, z + 3, {}, '#4f4f5b');
    b.box(X + 1, X + 2, 1, 2, z - 2, z + 3, {}, '#6f5340'); b.box(X + 7, X + 8, 1, 2, z - 2, z + 3, {}, '#6f5340');
    b.box(X, X + 10, 2, 3, z - 2.5, z + 3.5, { t: '#f4f8fd' }, '#a8443f');
  }
  if (which === 3) {                                      // a bench
    b.box(X + 1, X + 2, 0, 4, z - 2, z, {}, '#6f5340'); b.box(X + 9, X + 10, 0, 4, z - 2, z, {}, '#6f5340');
    b.box(X, X + 11, 2, 3, z - 1.5, z - 0.5, {}, '#7d6248');
    b.box(X, X + 11, 4, 5, z - 3, z + 1, { t: '#f4f8fd' }, '#9a7a58');
  }
}

/* ---------- the designs ---------- */
// Each returns what the rest needs to know: the plane each window of the picture lies on (planes, by window, default
// the front wall), the extra windows on the sides and back (their glass meshes come back in `more`), where bulbs go
// (runs: lines of points), and where the sails go on a mill.
const FRONT = { p: [0, 0, 0], n: [0, 0, 1] };
// the walls of a box house: front (picture, up to h, then a band of eaves wood up to hf), sides with a gable up to the
// roof's underside, back. g: 'x' if the ridge runs along X (the sides are gables), 'z' if it runs back (front and back are).
function body(b, k, o) {
  const { x0, x1, z0, z1, h } = o, more = [];
  const side = (key, w, H, wins, paint) => wallPic(k.key + key, k.C, k.strip, w, H, wins, k.frame, paint);
  if (o.g === 'x') {
    const { zr, peak, hf, hb } = o, W = z1 - z0;
    b.face(k.F, [[x0, 0, z1], [x1, 0, z1], [x1, h, z1], [x0, h, z1]], [0, 0, 1]);
    if (hf > h) b.face(spec(k.eave), [[x0, h, z1], [x1, h, z1], [x1, hf, z1], [x0, hf, z1]], [0, 0, 1]);
    for (const [x, s] of [[x0, -1], [x1, 1]]) {
      const pic = side('side', Math.ceil(W), Math.ceil(peak), k.sideWins || [], k.paintSide);
      const o2 = s > 0 ? [x, peak, z1] : [x, peak, z0], U = s > 0 ? [0, 0, -1] : [0, 0, 1];
      const sp = [mapMat(pic.c, pic.c), planar(o2, U, [0, -1, 0], W, peak)];
      b.face(sp, [[x, 0, z1], [x, 0, z0], [x, hb, z0], [x, peak, zr], [x, hf, z1]], [s, 0, 0]);
      more.push({ pic, o: o2, U, w: W, h: peak, n: [s, 0, 0] });
    }
    const bw = x1 - x0, pic = side('back', Math.ceil(bw), Math.ceil(hb), k.backWins || [], k.paintBack), o2 = [x1, hb, z0];
    b.face([mapMat(pic.c, pic.c), planar(o2, [-1, 0, 0], [0, -1, 0], bw, hb)], [[x0, 0, z0], [x1, 0, z0], [x1, hb, z0], [x0, hb, z0]], [0, 0, -1]);
    more.push({ pic, o: o2, U: [-1, 0, 0], w: bw, h: hb, n: [0, 0, -1] });
  } else {
    const { hc, peak, xa } = o, W = x1 - x0, D = z1 - z0;
    const gable = z => hc > 2 ? [[x0, 0, z], [x1, 0, z], [x1, hc, z], [0, peak, z], [x0, hc, z]] : [[-xa, 0, z], [xa, 0, z], [0, peak, z]];
    b.face(k.F, gable(z1), [0, 0, 1]);
    const bw = hc > 2 ? W : 2 * xa, pic = side('back', Math.ceil(bw), Math.ceil(peak), k.backWins || [], k.paintBack), o2 = [bw / 2, peak, z0];
    b.face([mapMat(pic.c, pic.c), planar(o2, [-1, 0, 0], [0, -1, 0], bw, peak)], gable(z0), [0, 0, -1]);
    more.push({ pic, o: o2, U: [-1, 0, 0], w: bw, h: peak, n: [0, 0, -1] });
    if (hc > 2) for (const [x, s] of [[x0, -1], [x1, 1]]) {
      const sp = side('side', Math.ceil(D), Math.ceil(hc), k.sideWins || [], k.paintSide), o3 = s > 0 ? [x, hc, z1] : [x, hc, z0], U = s > 0 ? [0, 0, -1] : [0, 0, 1];
      b.face([mapMat(sp.c, sp.c), planar(o3, U, [0, -1, 0], D, hc)], [[x, 0, z1], [x, 0, z0], [x, hc, z0], [x, hc, z1]], [s, 0, 0]);
      more.push({ pic: sp, o: o3, U, w: D, h: hc, n: [s, 0, 0] });
    }
  }
  return more;
}
// points every `gap` along a line (bulbs)
function run(a, b2, gap = 5) {
  const n = Math.max(1, Math.round(Math.hypot(b2[0] - a[0], b2[1] - a[1], b2[2] - a[2]) / gap)), out = [];
  for (let i = 0; i <= n; i++) { const t = (i + 0.5) / (n + 1); out.push([a[0] + (b2[0] - a[0]) * t, a[1] + (b2[1] - a[1]) * t, a[2] + (b2[2] - a[2]) * t]); }
  return out;
}
// A house with its ridge along the front: log, cottage, porch (and stone, hipped, below).
function sideGabled(b, k, o) {
  const { x0, x1, z0, z1, h, r } = o, t = r.t;
  const under = z => (z > r.zr ? r.yf + (r.yr - r.yf) * (z - r.zf) / (r.zr - r.zf) : r.yb + (r.yr - r.yb) * (z - r.zb) / (r.zr - r.zb)) - t;
  const more = body(b, k, { g: 'x', x0, x1, z0, z1, h, zr: r.zr, peak: r.yr - t, hf: under(z1), hb: under(z0) });
  sideRoof(b, { ...r, front: k.F, lip: k.F, wood: k.wood, under: k.eave, seed: k.tint + 3 });
  const runs = [run([r.x0, r.yf - t - 0.7, r.zf + 0.4], [r.x1, r.yf - t - 0.7, r.zf + 0.4]), run([r.x0, r.yb - t - 0.7, r.zb - 0.4], [r.x1, r.yb - t - 0.7, r.zb - 0.4])];
  const ridge = [run([r.x0 + 1, r.yr + 0.6, r.zr], [r.x1 - 1, r.yr + 0.6, r.zr])];
  return { more, runs, ridge, roofY: z => under(z) + t };
}
function frontGabled(b, k, o) {
  const { x0, x1, z0, z1, r } = o, inner = x => r.ya - r.t - r.s * Math.abs(x), hc = inner(x1);
  const more = body(b, k, { g: 'z', x0, x1, z0, z1, hc, peak: r.ya - r.t, xa: (r.ya - r.t) / r.s });
  const top = frontRoof(b, { ...r, front: k.F, wood: k.wood, under: k.eave, seed: k.tint + 3 });
  const ye = r.ya - r.s * r.xe, edge = (z, d) => [run([-r.xe + 0.5, ye - r.t - 0.6, z + d], [0, r.ya - r.t - 0.6, z + d], 4.5), run([0, r.ya - r.t - 0.6, z + d], [r.xe - 0.5, ye - r.t - 0.6, z + d], 4.5)];
  const runs = [...edge(r.z0, 0.4), ...edge(r.z1, -0.4)];
  if (ye - r.t > 4) runs.push(run([-r.xe - 0.4, ye - r.t - 0.6, r.z0], [-r.xe - 0.4, ye - r.t - 0.6, r.z1]), run([r.xe + 0.4, ye - r.t - 0.6, r.z0], [r.xe + 0.4, ye - r.t - 0.6, r.z1]));
  return { more, runs, ridge: [], top };
}

const MILL = [['#ece6d8', '#d8cfbc', '#b5ab93'], ['#94735a', '#775a45', '#5a4132'], ['#ab4f45', '#923f37', '#74302b']];      // (the mill's colourways, from cabins.js)
const D = {
  log: {
    wreath: [32, 53], kit: 60, frame: '#8f7a60', wood: '#4e3a2e', eave: '#3a2a20', strip: { x0: 22, x1: 26, top: 50, p: 4 },
    sideWins: [[14, 6, 7, 7]], backWins: [[12, 6, 9, 7], [33, 6, 9, 7]],
    build(b, k) {
      const R = { x0: -30, x1: 30, zf: 4, zr: -18, zb: -40, yf: 24, yr: 37, yb: 24, t: 3 };
      const s = sideGabled(b, k, { x0: -27, x1: 27, z0: -36, z1: 0, h: 20, r: R });
      // the logs' ends at the corners, crossing
      for (const x of [-27, 25]) for (const z of [0, -36]) for (let y = 1; y < 20; y += 4) b.box(x - 0.5, x + 2.5, y, y + 3, z - 1.5, z + 1.5, { f: k.F, t: '#8a6a52' }, '#553d2e');
      chimney(b, k.F, { sx: 45, row: 19, w: 7, z: -8, y0: s.roofY(-8) - 3, brick: false });
      return s;
    }
  },
  cottage: {
    wreath: [32, 55], kit: 60, frame: '#e9e4da', wood: '#6a4a44', eave: '#3a2a2c', strip: { x0: 8, x1: 10, top: 47, p: 3 },
    sideWins: [[14, 6, 8, 8]], backWins: [[10, 6, 8, 8], [34, 6, 8, 8]],
    clean(g, src) {                                       // the posts and the little gable over the door stand out in front
      for (let x = 20; x < 45; x++) { copy(g, src, x, 31, 1, 16, x < 32 ? x - 12 : x + 12, 31); copy(g, src, x, 47, 1, 4, 8, 47); }
      for (const x of [24, 25, 38, 39]) copy(g, src, x, 51, 1, 12, 8, 51);
    },
    build(b, k) {
      const R = { x0: -28, x1: 28, zf: 4, zr: -18, zb: -40, yf: 24, yr: 39, yb: 24, t: 3, powder: true };
      const s = sideGabled(b, k, { x0: -26, x1: 26, z0: -36, z1: 0, h: 20, r: R });
      // the hood over the door, on two posts, a little in front of the wall (its picture moved down to stay on it)
      const z = 6, sh = z / 2, O = [k.O[0], projUV(-sh)];
      frontRoof(b, { z0: z, z1: 0, ya: 27, s: 9 / 11, xe: 11.5, t: 3, front: O, wood: '#c9c6c2', under: k.eave, seed: 2 });
      const ya = 27, inner = x => ya - 3 - 9 / 11 * Math.abs(x);
      b.face(O, [[-9, inner(9), z - 0.5], [9, inner(9), z - 0.5], [0, ya - 3, z - 0.5]], [0, 0, 1]);
      for (const x of [-8, 6]) b.box(x, x + 2, 0, inner(8), z - 1.5, z + 0.5, { f: O }, '#c9c6c2');
      chimney(b, k.F, { sx: 14, row: 17, w: 7, z: -8, y0: s.roofY(-8) - 3, brick: true });
      return s;
    }
  },
  aframe: {
    wreath: [32, 55], kit: 53, frame: '#d8c7a8', wood: '#5a4234', eave: '#3d2c23', strip: { x0: 20, x1: 24, top: 51, p: 1, fix: true },
    backWins: [[22, 8, 8, 8]], kitZ: 4,
    build(b, k) {
      const r = { z0: 2, z1: -32, ya: 50, s: 46 / 27, xe: 29, t: 5 };
      const s = frontGabled(b, k, { x0: -26, x1: 26, z0: -30, z1: 0, r });
      chimney(b, k.F, { sx: 41, row: 14, w: 5, z: -11, y0: s.top(11.5) - 4, brick: false });
      return s;
    }
  },
  stone: {
    wreath: [32, 54], kit: 60, frame: '#cfc7b8', wood: '#57515a', eave: '#33313a', strip: { x0: 24, x1: 26, top: 48, p: 4 },
    sideWins: [[14, 6, 7, 7]], backWins: [[12, 6, 7, 7], [35, 6, 7, 7]],
    paintSide(g, w, h) { stones(g, 0, 2, w, h - 2, 3); R(g, 0, 0, w, 2, '#3b3a44'); },
    paintBack(g, w, h) { stones(g, 0, 2, w, h - 2, 5); R(g, 0, 0, w, 2, '#3b3a44'); },
    build(b, k) {
      const x0 = -30, x1 = 30, zf = 4, zb = -40, ye = 24, t = 3, yr = 40, zr = -18, rx = 16;
      const more = body(b, k, { g: 'x', x0: -27, x1: 27, z0: -36, z1: 0, h: 20, zr: -18, peak: 21, hf: 21, hb: 21 });
      // a hipped roof: a slab with a sloping face on all four sides
      const Ef = [[x0, ye, zf], [x1, ye, zf]], Eb = [[x1, ye, zb], [x0, ye, zb]], Rl = [-rx, yr, zr], Rr = [rx, yr, zr];
      b.face(k.F, [Ef[0], Ef[1], Rr, Rl], [0, 1, 1]);
      const sb = snowPic(60, 30, 7), sm = mapMat(sb, sb);
      b.face([sm, planar([x1, ye, zb], [-1, 0, 0], [0, -0.6, 0.8], 60, 30)], [Eb[0], Eb[1], Rl, Rr], [0, 1, -1]);
      b.face([sm, planar([x0, ye, zb], [0, 0, 1], [0.7, -0.7, 0], 60, 30)], [Ef[0], Rl, Eb[1]], [-1, 1, 0]);
      b.face([sm, planar([x1, ye, zf], [0, 0, -1], [-0.7, -0.7, 0], 60, 30)], [Ef[1], Rr, Eb[0]], [1, 1, 0]);
      const V = vergeMat(k.wood);
      b.face(k.F, [[x0, ye - t, zf], [x1, ye - t, zf], [x1, ye, zf], [x0, ye, zf]], [0, 0, 1]);
      b.face([V, p => [0, (p[1] - ye + t) / t]], [[x0, ye - t, zb], [x1, ye - t, zb], [x1, ye, zb], [x0, ye, zb]], [0, 0, -1]);
      for (const [x, s] of [[x0, -1], [x1, 1]]) b.face([V, p => [0, (p[1] - ye + t) / t]], [[x, ye - t, zf], [x, ye - t, zb], [x, ye, zb], [x, ye, zf]], [s, 0, 0]);
      b.face(spec(k.eave), [[x0, ye - t, zf], [x1, ye - t, zf], [x1, ye - t, zb], [x0, ye - t, zb]], [0, -1, 0]);
      chimney(b, k.F, { sx: 13, row: 13, w: 9, z: -9, y0: 30, brick: false });
      const runs = [run([x0, ye - t - 0.7, zf + 0.4], [x1, ye - t - 0.7, zf + 0.4]), run([x0, ye - t - 0.7, zb - 0.4], [x1, ye - t - 0.7, zb - 0.4]),
        run([x0 - 0.4, ye - t - 0.7, zf], [x0 - 0.4, ye - t - 0.7, zb]), run([x1 + 0.4, ye - t - 0.7, zf], [x1 + 0.4, ye - t - 0.7, zb])];
      return { more, runs, ridge: [run([-rx, yr + 0.6, zr], [rx, yr + 0.6, zr])] };
    }
  },
  chalet: {
    wreath: [32, 56], kit: 53, frame: '#dcc9a6', wood: '#3f2c20', eave: '#2f221b', strip: { x0: 9, x1: 12, top: 19, p: 4 },
    sideWins: [[8, 4, 7, 6], [21, 4, 7, 6], [14, 21, 6, 7]], backWins: [[10, 4, 7, 6], [31, 4, 7, 6], [21, 21, 6, 7]], kitZ: 3,
    paintSide(g, w, h) { stones(g, 0, h - 13, w, 13, 4); },
    paintBack(g, w, h) { stones(g, 0, h - 13, w, 13, 6); },
    clean(g, src) {                                       // the balcony stands out in front: the timber goes on behind it
      for (let x = 6; x < 58; x++) for (let y = 46; y < 53; y++) { if (x < 8 || x > 55) g.clearRect(x, y, 1, 1); else copy(g, src, x, y, 1, 1, x >= 46 ? 50 : 10, y - 8); }
    },
    build(b, k) {
      const r = { z0: 2, z1: -38, ya: 50, s: 19 / 30, xe: 30.5, t: 4 };
      const s = frontGabled(b, k, { x0: -24, x1: 24, z0: -36, z1: 0, r });
      // the balcony across the front, at the upper floor, its rail taking the picture
      const O = k.O, z = 8;
      b.box(-26, 26, 15.5, 17, 0, z, { t: '#8c613d', f: O }, k.eave);
      b.box(-26, 26, 17, 24, z - 1, z, { f: O, t: SN, b: k.wood }, k.wood);
      for (const x of [-26, 25]) b.box(x, x + 1, 17, 24, 0, z - 1, { t: SN }, k.wood);
      for (const x of [-20, -8, 7, 19]) b.box(x, x + 1.5, 9, 15.5, 0, 1.5, {}, k.wood);
      chimney(b, k.F, { sx: 15, row: 14, w: 7, z: -6, y0: s.top(-13.5) - 4, brick: false });
      return s;
    }
  },
  porch: {
    wreath: [20, 52], kit: 60, frame: '#e4e2dc', wood: '#bfbfc2', eave: '#33313a', strip: { x0: 9, x1: 13, top: 46, p: 3 },
    sideWins: [[16, 5, 8, 8]], backWins: [[10, 6, 8, 8], [34, 6, 8, 8]],
    clean(g, src) {                                       // the posts and rails stand on the porch in front
      for (const x of [5, 6, 26, 27, 41, 42, 57, 58]) copy(g, src, x, 47, 1, 16, 10, 47);
      for (let x = 28; x < 58; x++) copy(g, src, x, 58, 1, 5, 10, 58);
    },
    build(b, k) {
      const R = { x0: -29, x1: 29, zf: 2, zr: -22, zb: -41, yf: 21, yr: 37, yb: 21 + 0.667 * 2, t: 3 };
      R.yb = R.yr - (R.zr - R.zb) * (R.yr - R.yf) / (R.zf - R.zr);
      const s = sideGabled(b, k, { x0: -26, x1: 26, z0: -38, z1: -6, h: 17, r: R });
      const O = k.O;
      b.box(-28, 28, 0, 3, -6, 0, { f: O, t: '#a08a70' }, '#75614d');                       // the porch floor
      b.box(-18, -6, 0, 1.5, 0, 4, { t: '#a08a70' }, '#75614d');                              // and its step
      for (const x of [5, 26, 41, 57]) b.box(x - AX, x - AX + 2, 3, 18.5, -1.5, 0.5, { f: O }, '#e4e2dc');
      for (const [a, c] of [[28, 41], [43, 57]]) {
        b.box(a - AX, c - AX, 7, 8, -1, 0, { f: O, t: SN }, '#e4e2dc');
        for (let x = a + 1; x < c; x += 3) b.box(x - AX, x - AX + 1, 3, 7, -0.8, -0.2, { f: O }, '#bfbfc2');
      }
      chimney(b, k.F, { sx: 48, row: 15, w: 6, z: -14, y0: s.roofY(-14) - 3, brick: true });
      return s;
    },
    planes: [{ p: [0,0,-6], n: [0,0,1] }, { p: [0,0,-6], n: [0,0,1] }, { p: [0, 21, 2], n: [0, 1, 2 / 3] }]
  },
  ginger: {
    wreath: [32, 55], kit: 57, frame: '#fbf6ee', wood: '#d6cfc6', eave: '#6b4124', strip: { x0: 9, x1: 12, top: 50, p: 15 },
    sideWins: [[13, 5, 7, 7]], backWins: [[19, 5, 7, 7], [19, 22, 6, 6]], kitZ: 2,
    paintSide(g, w, h) { for (let x = 0; x < w; x++) R(g, x, h - 20 + ((x >> 1) & 1), 1, 1, '#fbf6ee'); },
    build(b, k) {
      const r = { z0: 2, z1: -36, ya: 52, s: 26 / 29, xe: 29.5, t: 4 };
      const s = frontGabled(b, k, { x0: -23, x1: 23, z0: -34, z1: 0, r });
      chimney(b, k.F, { sx: 44, row: 12, w: 6, z: -6, y0: s.top(14.5) - 4, brick: true });
      return s;
    }
  },
  tall: {
    wreath: [32, 56], kit: 50, frame: '#e9e4da', wood: '#c4bfb6', eave: '#4a3a3a', strip: { x0: 25, x1: 27, top: 29, p: 12 },
    sideWins: [[8, 4, 5, 6], [21, 4, 5, 6], [8, 16, 5, 7], [21, 16, 5, 7], [8, 28, 5, 7], [21, 28, 5, 7]], backWins: [[6, 16, 5, 7], [14, 16, 5, 7], [22, 16, 5, 7], [6, 28, 5, 7], [14, 28, 5, 7], [22, 28, 5, 7], [14, 4, 5, 6]],
    paintSide(g, w, h) { R(g, 0, 0, 2, h, '#e9e4da'); R(g, w - 2, 0, 2, h, '#c4bfb6'); },
    build(b, k) {
      const r = { z0: 2, z1: -36, ya: 58, s: 17 / 19, xe: 19.5, t: 4 };
      const s = frontGabled(b, k, { x0: -16, x1: 16, z0: -34, z1: 0, r });
      chimney(b, k.F, { sx: 39, row: 5, w: 5, z: -8, y0: s.top(9.5) - 4, brick: true });
      return s;
    }
  },
  mill: {
    wreath: [32, 55], kit: 49, frame: '#e9e4da', wood: '#553d2e', eave: '#3d2c23', strip: { x0: 32, x1: 33, top: 21, p: 4 }, kitZ: 3,
    clean(g, _src, tint) {                                 // the gallery goes round in front of the tower: the tower goes on behind it
      const c = MILL[tint], white = tint === 0;
      for (let y = 36; y < 50; y++) {
        const w = Math.round(9 + 6 * (y - 21) / 44);
        for (let x = 10; x < 54; x++) {
          const i = x - 32, f = i < -w * 0.42 ? 0 : i < w * 0.4 ? 1 : 2;
          if (i < -w || i >= w) g.clearRect(x, y, 1, 1);
          else R(g, x, y, 1, 1, !white && y % 4 === 1 ? c[Math.min(2, f + 1)] : c[f]);
        }
      }
    },
    build(b, k) {
      // an eight-sided tower, narrowing as it rises: its front, and the two faces either side of it, take the picture
      const cz = -15, a0 = 15, a1 = 9, H = 42, tint = k.tint, white = tint === 0, c = MILL[tint];
      const wc = mk(16, 44), wg = wc.getContext('2d');
      for (let y = 0; y < 44; y++) R(wg, 0, y, 16, 1, !white && y % 4 === 1 ? c[2] : c[1]);
      const wm = mapMat(wc, wc), ring = (a, y) => { const r = a / Math.cos(Math.PI / 8); return [...Array(8)].map((_, i) => { const t = Math.PI / 8 + i * Math.PI / 4; return [r * Math.sin(t), y, cz + r * Math.cos(t)]; }); };
      const lo = ring(a0, 0), hi = ring(a1, H), planes = [];
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8, mid = (Math.PI / 8 + i * Math.PI / 4) + Math.PI / 8, out = [Math.sin(mid), 0.15, Math.cos(mid)];
        const facing = Math.cos(mid) > 0.5 ? k.F : [wm, p => [((p[0] + p[2]) * 0.7 % 16) / 16, p[1] / 44]];
        b.face(facing, [lo[i], lo[j], hi[j], hi[i]], out);
        const n = new THREE.Vector3().subVectors(new THREE.Vector3(...lo[j]), new THREE.Vector3(...lo[i])).cross(new THREE.Vector3().subVectors(new THREE.Vector3(...hi[i]), new THREE.Vector3(...lo[i])));
        if (n.dot(new THREE.Vector3(...out)) < 0) n.negate();
        n.normalize();
        planes.push({ p: lo[i], n: [n.x, n.y, n.z], mid });
      }
      // the windows are on the front face and the faces either side (sheet x 21 is left of the front, 39 right of it)
      const byMid = m => planes.reduce((a, p) => Math.abs(Math.atan2(Math.sin(p.mid - m), Math.cos(p.mid - m))) < Math.abs(Math.atan2(Math.sin(a.mid - m), Math.cos(a.mid - m))) ? p : a);
      const fr = byMid(0), lf = byMid(-Math.PI / 4), rt = byMid(Math.PI / 4);
      // the gallery: a walk of planks right round, on struts, with a rail; its front edge takes the picture
      const gy = 22.5, gt = 3, ga = 20, inA = 15 - 6 * gy / H - 0.5, go = ring(ga, 0), gi = ring(inA, 0), G = '#9a7a58';
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8, mid = Math.PI / 4 + i * Math.PI / 4, out = [Math.sin(mid), 0, Math.cos(mid)];
        const P = (q, y) => [q[0], y, q[2]];
        b.face(spec(SN), [P(gi[i], gy + gt), P(gi[j], gy + gt), P(go[j], gy + gt), P(go[i], gy + gt)], [0, 1, 0]);
        b.face(spec('#553d2e'), [P(gi[i], gy), P(gi[j], gy), P(go[j], gy), P(go[i], gy)], [0, -1, 0]);
        b.face(Math.cos(mid) > 0.9 ? k.F : spec(G), [P(go[i], gy), P(go[j], gy), P(go[j], gy + gt), P(go[i], gy + gt)], out);
        // posts, and the rail along the edge
        const rr = ring(ga - 0.8, 0);
        for (const q of [rr[i], [(rr[i][0] + rr[j][0]) / 2, 0, (rr[i][2] + rr[j][2]) / 2]]) b.box(q[0] - 0.5, q[0] + 0.5, gy + gt, gy + gt + 5, q[2] - 0.5, q[2] + 0.5, {}, '#6f5340');
        const A = rr[i], B = rr[j], ux = B[0] - A[0], uz = B[2] - A[2], L = Math.hypot(ux, uz), nx = uz / L * 0.6, nz = -ux / L * 0.6;
        const top = gy + gt + 5;
        b.face(spec(SN), [[A[0] - nx, top + 1, A[2] - nz], [B[0] - nx, top + 1, B[2] - nz], [B[0] + nx, top + 1, B[2] + nz], [A[0] + nx, top + 1, A[2] + nz]], [0, 1, 0]);
        for (const s of [-1, 1]) b.face(spec('#8a6a52'), [[A[0] + s * nx, top, A[2] + s * nz], [B[0] + s * nx, top, B[2] + s * nz], [B[0] + s * nx, top + 1, B[2] + s * nz], [A[0] + s * nx, top + 1, A[2] + s * nz]], [s * nx, 0, s * nz]);
        // a strut under every other corner
        if (i % 2 === 0) { const q = ring(ga - 2, 0)[i], w = ring(inA + 1.5, 0)[i]; b.box(Math.min(q[0], w[0]) - 0.5, Math.max(q[0], w[0]) + 0.5, gy - 1, gy, Math.min(q[2], w[2]) - 0.5, Math.max(q[2], w[2]) + 0.5, {}, '#553d2e'); }
      }
      // the cap, round as an upturned boat, on a brim of wood, and the stovepipe out of the back of it
      const dome = new THREE.SphereGeometry(11.5, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2), brim = new THREE.CylinderGeometry(11.8, 11.8, 2, 10);
      dome.scale(1, 6 / 11.5, 1); dome.translate(0, H + 1, cz); brim.translate(0, H, cz);
      const cap = [[dome, CAP], [brim, lambert('#6f5340')]];
      b.box(5, 7, H, H + 9, cz - 6, cz - 4, { t: SN }, '#3a3a44');
      // the windshaft, out of the front of the cap, and the boss the sails hang on
      const hub = [0, H + 6.5, 7];
      b.box(-1, 1, H + 4, H + 6, cz + 8, hub[2] - 1, {}, '#3a2a20');
      b.box(-2, 2, hub[1] - 2, hub[1] + 2, hub[2] - 1.5, hub[2] - 0.5, { f: '#8a6a52' }, '#3a2a20');
      const runs = [];
      for (let i = 0; i < 8; i++) { const A = ring(ga + 0.5, 0)[i], B = ring(ga + 0.5, 0)[(i + 1) % 8]; runs.push(run([A[0], gy - 0.6, A[2]], [B[0], gy - 0.6, B[2]], 5)); }
      return { more: [], runs, ridge: [], cap, hub, planes: [lf, rt, fr] };
    }
  }
};

/* ---------- putting a house together ---------- */
const looks = new Map();
const SAILS = [];
const sailMat = k => SAILS[k] || (SAILS[k] = new THREE.MeshLambertMaterial({ map: tex(sails(k)), alphaTest: 0.5, side: THREE.DoubleSide }));
const sailGeo = new THREE.PlaneGeometry(SAIL_R * 2 + 1, SAIL_R * 2 + 1);
const CAP = new THREE.MeshLambertMaterial({ color: new THREE.Color().setStyle('#eef3fa', SRGB), flatShading: true });

// Raised details share the cottage's trim mesh. The upper window follows the
// right-hand room, including the gradual fade as people come and go.
function cottageTrim(b, glassOf, tint, lived) {
  const cream = '#f4dfb2', brass = '#d28d38', wood = '#844139';
  const paint = ['#b84736', '#bc8339', '#54766a'][tint];
  for (const s of [-1, 1]) {
    for (const u of [10.05, 21.95]) {
      b.box(u*s, 5.59, .66, 2.17, 8.58, .74, '#306565');
      for (let j = 0; j < 4; j++) b.box(u*s, 6.1 + j*1.93, 1.08, 1.62, .57, .16, '#70858b');
    }
    b.box(s*16, 14.46, .71, 11.8, 1, 1.06, cream);
    b.box(s*16, 4.5, 1.31, 11.4, .88, .78, wood);
    b.box(s*16, 5, 1.54, 11.86, .44, .98, SN);
    b.box(s*25, .1, .65, 2.1, 20, 1.41, cream);
    b.box(s*7, 0, 6.42, 1.45, 14, .44, '#ffe8cd');
    for (const y of [1.08, 2.23, 12.44]) b.box(s*7, y, 6.46, 2.04, .57, .61, brass);
    b.box(0, 24.6, 6.26, 1.37, 14.1, 1.1, cream, [0, 0, s*2.257]);
    b.box(.15*s, 26.5, 6.48, 1.44, 14.9, .94, SN, [0, 0, s*2.257]);
  }
  b.box(0, 0, 5, 11.1, 1, 4.3, wood);
  b.box(0, .92, 5.2, 11.34, .4, 4.48, SN);
  for (let i = 0; i < 3; i++) b.box(0, 18.45 + i*.5, 6.52, 3 - i*1.1, .56, .48, brass);
  if (lived) for (let i = 0; i < 14; i++) {
    const a = i*Math.PI/7, x = 2.27*Math.sin(a), y = 8.67 + 2.14*Math.cos(a);
    b.box(x, y, 1.31, 1.16, .96, .67, i%2 ? '#1f5050' : '#326856');
    if (i%3 === 0) b.box(x, y, 1.81, .59, .6, .32, '#f4613e');
  }
  // Dormer on the near pitch. The roof runs from (z=4,y=24) to (-18,39).
  const x = 12, z = -3.9, y = 24 + (4-z)*15/22 - 1, w = 5.38;
  b.box(x, y, z-5, 9.8, 6.78, 10.5, wood);
  b.box(x, y+.18, z+.32, 10.3, 5.94, .86, cream);
  sash(b, x-3, y+1.35, z+.76, 6, 4, cream);
  const front = z+.91, bottom = y+1.35, top = bottom+4;
  const geo = quad([[x-3,top,front], [x+3,top,front], [x+3,bottom,front], [x-3,bottom,front]]);
  glassOf.push({ geo, map: windowLight(6, 4), i: 1 });
  for (let i = 0; i < 9; i++) b.box(x, y+6+i*.5, z-3.33, 10*(1-i/9), .55, 8.58, paint);
  for (const s of [-1, 1]) {
    const angle = [0, 0, s*(Math.PI/2 + Math.atan2(4.5, w))];
    b.box(x, y+10.27, z-3.8, 1, 8.23, 11, wood, angle);
    b.box(x, y+11.28, z-3.7, 1.42, 8.6, 11.6, SN, angle);
  }
}

function made(it) {
  const style = STYLES[it.style] ? it.style : 0, name = STYLES[style], d = D[name];
  const tint = Math.floor(hash2(it.seed, 17) * 3), kitN = it.form === 'new' ? -1 : Math.floor(hash2(it.seed, 23) * 4);
  const set = it.lights ? (it.lights - 1) % LIGHT_SETS.length + 1 : 0;
  const cols = set ? LIGHT_SETS[set - 1] : it.form === 'homestead' ? bulbs(it.seed) : null;
  const key = [name, tint, it.form === 'lodge' ? 'l' : it.form === 'new' ? 'n' : 's', kitN, set ? 'L' + set : cols ? cols.join() : ''].join(':');
  let L = looks.get(key);
  if (L) return L;
  const H = house(style, 'new', it.seed, 0), C = front(d, style, it.seed, it.form, 'C'), O = front(d, style, it.seed, it.form, 'O');
  const k = { key: name + tint, tint, C, F: [mapMat(C, C), projUV()], O: [mapMat(O, O), projUV()], strip: d.strip, frame: d.frame, wood: d.wood, eave: d.eave,
    sideWins: d.sideWins, backWins: d.backWins, paintSide: d.paintSide, paintBack: d.paintBack };
  const b = shape(), s = d.build(b, k);
  if (kitN >= 0) kit(b, kitN, d.kit, d.kitZ ?? 2, tint);
  const mesh = b.mesh();
  // Frames stand forward of the front wall. Side and angled panes have their bars painted on.
  const detail = parts(), glassOf = [];
  if (name === 'cottage') cottageTrim(detail, glassOf, tint, it.form !== 'new');
  if (name !== 'mill') doorway(detail, H, k.frame, name === 'porch' ? -6 : 0);
  for (const row of s.runs) {
    const a = row[0], b = row[row.length-1];
    if (a[2] > 0 && b[0]-a[0] > 12 && b[1] === a[1]) eave(detail,a[0],b[0],a[1]+2,a[2]-.4);
  }
  H.panes.forEach(([x, y, w, h], i) => {
    const pl = (s.planes || d.planes || [])[i] || FRONT, q = [hit(x, y, pl), hit(x + w, y, pl), hit(x + w, y + h, pl), hit(x, y + h, pl)].map(p => [p[0] + pl.n[0] * 0.15, p[1] + pl.n[1] * 0.15, p[2] + pl.n[2] * 0.15]);
    if (pl === FRONT || name === 'porch' && i < 2) sash(detail, x-AX, q[2][1], pl.p[2], w, h, k.frame);
    glassOf.push({ geo: quad(q), map: windowLight(w, h, pl.n[1] !== 0), i });
  });
  for (const m of s.more) m.pic.list.forEach(([u, v, w, h], j) => {
    const at = (a, c) => [m.o[0] + m.U[0] * a + m.n[0] * 0.15, m.o[1] - c, m.o[2] + m.U[2] * a + m.n[2] * 0.15];
    const q = [at(u, v), at(u + w, v), at(u + w, v + h), at(u, v + h)];
    glassOf.push({ geo: quad(q), map: windowLight(w, h, true), i: j });
  });
  // bulbs: along the eaves, and the ridge too when they were put up by hand
  let lights = null;
  if (cols) {
    const pts = [].concat(...s.runs, ...(set ? s.ridge : []));
    lights = strandGeometry(pts.map((p,i) => [...p, cols[i % cols.length]]));
  }
  L = { mesh, perch: b.perch, detail: trim(detail), cap: s.cap || null, hub: s.hub || null, glassOf, lights };
  looks.set(key, L);
  return L;
}
function quad(q) {
  const g = new THREE.BufferGeometry(), p = [q[0], q[1], q[2], q[0], q[2], q[3]];
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0,1, 1,1, 1,0, 0,1, 1,0, 0,0], 2));
  return g;
}

function cabin(it) {
  const L = made(it), grp = new THREE.Group();
  grp.userData.perch = L.perch;
  grp.add(new THREE.Mesh(L.mesh.geometry, L.mesh.material));
  grp.add(L.detail.clone());
  if (L.cap) for (const [g, m] of L.cap) grp.add(new THREE.Mesh(g, m));
  // window glass, each its own, so each can light on its own
  const panes = L.glassOf.map(gl => {
    const m = new THREE.Mesh(gl.geo, new THREE.MeshBasicMaterial({ map: gl.map, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    m.visible = false; m.renderOrder = 1; m.userData.noShadow = true; grp.add(m);
    return { m, i: gl.i };
  });
  if (L.lights) grp.add(strand(L.lights));
  let sail = null;
  if (L.hub) {
    sail = new THREE.Mesh(sailGeo, sailMat(0));
    sail.position.set(...L.hub);
    grp.add(sail);
  }
  grp.userData.update = (it, now) => {
    const lamp = Math.min(1, now.L * 1.4), n = it.panes ? it.panes.length : 1;
    for (const p of panes) {
      // a window is lit when somebody is in that room (it.win, as in 2D); the side and back ones follow the front ones
      const w = it.win && it.win[p.i % n], k = (w ? w.k : it.form === 'new' ? 0 : 1) * lamp;
      p.m.visible = k > 0.03;
      p.m.material.opacity = k;
    }
    if (sail) {
      const k = ((Math.floor(now.t * 0.3 / (Math.PI / 2) * SAIL_N) + it.seed * 5) % SAIL_N + SAIL_N) % SAIL_N;
      sail.material = sailMat(k);
    }
  };
  return grp;
}

export const MODELS = { cabin };
