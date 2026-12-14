// Trees in three dimensions: every pine and every broadleaf, in every kind and form, made from its own 2D sprite.
//
// Pines, spruces, firs and larches grow folded sprays of needles (needles.js), in their sprite's colours and
// proportions. A Scots pine carries the same sprays in pads high on its trunk. For a holly the
// sprite is read row by row, its tiers are found where the outline steps in, and each tier becomes a skirt (a cone cut
// off at the top, hanging in points at the hem, with a dark underside) wrapped in the sprite itself, so the snow lies on
// the tops of the tiers just where it is painted and the greens are the sprite's own, a pixel to a unit. A bare tree
// (oak, birch, rowan, and the willow's withies) is a real trunk with the sprite's branches stood on three crossed cards
// round it: a branch turned on a lathe is a bowl. Small things (stumps, logs, a felled trunk, a snag) are chunky blocks.
//
// The numbers: a village can hold 240 pines and 80 oaks, so everything that can be shared is: a crown's geometry and
// material are made once per sprite (and there are only a few dozen sprites), and a model is a group of meshes that
// point at them. Lights are points, one Points object per tree, coloured from the set and twinkling after dark.
import { THREE, tex, lambert, glowing, pixels, voxels, parts } from './kit.js';
import { look, lightSet, coniferProfile, BAUBLES } from '../sprites.js';
import { evergreen } from './needles.js';
import { strand, strandGeometry } from './lights.js';
import { hash2, sprite } from '../util.js';

const SRGB = THREE.SRGBColorSpace;

/* ---------- reading a sprite ---------- */
// Bark: the colours trunks, boughs and stumps are drawn in (everything else on a tree is needles, leaves or snow).
const BARK = new Set(['#3f2f27', '#2e221d', '#b06a40', '#8a4c2e', '#c98856', '#5e4a42', '#463632', '#6d3c26', '#4a3d38', '#372d2a', '#5a4b44', '#463a36', '#6b5a51']);
const SNOWY = hex => { const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16); return b > 170 && r > 150 && b >= r; };
const lum = hex => { const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16); return r * 0.3 + g * 0.59 + b * 0.11; };

// The crown of a sprite: its foliage split into pieces (a conifer is one piece; a Scots pine is a pad or four), each with
// its outline row by row, and the bark that is left over.
const studies = new WeakMap();
function study(img) {
  let s = studies.get(img);
  if (s) return s;
  const P = pixels(img), w = P.w, h = P.h, leaf = new Uint8Array(w * h), part = new Int16Array(w * h).fill(-1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = P.at(x, y); if (c && !BARK.has(c)) leaf[y * w + x] = 1; }
  // pieces: what is joined to what, side by side or one above the other
  const parts = [];
  for (let i = 0; i < w * h; i++) {
    if (!leaf[i] || part[i] >= 0) continue;
    const st = [i], px = []; part[i] = parts.length;
    while (st.length) {
      const j = st.pop(), x = j % w, y = (j / w) | 0; px.push(j);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + dx, Y = y + dy, k = Y * w + X;
        if (X >= 0 && Y >= 0 && X < w && Y < h && leaf[k] && part[k] < 0) { part[k] = parts.length; st.push(k); }
      }
    }
    parts.push(px);
  }
  const pieces = [];
  for (const px of parts) {
    if (px.length < 6) continue;                          // a speck of snow on a stub
    const rows = new Map();
    for (const j of px) { const x = j % w, y = (j / w) | 0, r = rows.get(y); if (!r) rows.set(y, [x, x]); else { if (x < r[0]) r[0] = x; if (x > r[1]) r[1] = x; } }
    const ys = [...rows.keys()].sort((a, b) => a - b);
    let dark = null;
    for (const j of px) { const c = P.at(j % w, (j / w) | 0); if (!SNOWY(c) && (!dark || lum(c) < lum(dark))) dark = c; }
    pieces.push({ rows, y0: ys[0], y1: ys[ys.length - 1] + 1, n: px.length, dark: dark || '#1a3632' });
  }
  pieces.sort((a, b) => b.n - a.n);
  s = { P, w, h, leaf, pieces };
  studies.set(img, s);
  return s;
}

// A picture with a strip of plain colours under it, so that a whole tree (crown, underside, bark; or cards and trunk) is
// one mesh with one material: a surface that wants a plain colour takes its uv from the strip. at(hex) is that uv.
function strip(w, h, hexes) {
  const pal = [...new Set(hexes)], rows = Math.max(1, Math.ceil(pal.length / w)), c = document.createElement('canvas');
  c.width = w; c.height = h + rows;
  const g = c.getContext('2d');
  pal.forEach((hex, i) => { g.fillStyle = hex; g.fillRect(i % w, h + Math.floor(i / w), 1, 1); });
  const at = hex => { const i = Math.max(0, pal.indexOf(hex)); return [(i % w + 0.5) / w, 1 - (h + Math.floor(i / w) + 0.5) / c.height]; };
  return { c, g, H: c.height, at };
}
// The sprite with the gaps in every row filled from its neighbours, so that a surface wrapped in it is never see-through.
function fillInto(img, g) {
  const { P, w, h, leaf } = study(img), out = g.createImageData(w, h), d = out.data;
  const put = (i, hex) => { d[i * 4] = parseInt(hex.slice(1, 3), 16); d[i * 4 + 1] = parseInt(hex.slice(3, 5), 16); d[i * 4 + 2] = parseInt(hex.slice(5, 7), 16); d[i * 4 + 3] = 255; };
  for (let y = 0; y < h; y++) {
    const xs = [];
    for (let x = 0; x < w; x++) if (leaf[y * w + x]) xs.push(x);
    for (let x = 0; x < w; x++) {
      let best = -1, bd = 1e9;
      for (const X of xs) { const dd = Math.abs(X - x); if (dd < bd) { bd = dd; best = X; } }
      let hex = best >= 0 ? P.at(best, y) : null;
      if (!hex) for (let k = 1; k < h && !hex; k++) for (const Y of [y - k, y + k]) if (!hex && Y >= 0 && Y < h) for (let X = 0; X < w; X++) if (leaf[Y * w + X]) { hex = P.at(X, Y); break; }
      put(y * w + x, hex || '#2a4f42');
    }
  }
  g.putImageData(out, 0, 0);
}
// Plain-coloured geometry (voxels, or anything with one colour) given uvs into a strip instead of its colours.
const linear = new THREE.Color();
const hexesOf = geo => { const c = geo.attributes.color, out = []; for (let i = 0; i < c.count; i++) out.push('#' + linear.setRGB(c.getX(i), c.getY(i), c.getZ(i)).getHexString(SRGB)); return out; };
function paint(geo, S, hex) {
  const n = geo.attributes.position.count, uv = new Float32Array(n * 2), hexes = hex ? null : hexesOf(geo);
  for (let i = 0; i < n; i++) { const [u, v] = S.at(hex || hexes[i]); uv[i * 2] = u; uv[i * 2 + 1] = v; }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.deleteAttribute('color');
  return geo;
}
// Several geometries as one (each made non-indexed): positions, normals and uvs.
function merge(list) {
  const out = { position: [], normal: [], uv: [] };
  for (let g of list) {
    if (!g) continue;
    if (g.index) g = g.toNonIndexed();
    for (const k in out) { const a = g.attributes[k]; for (let i = 0; i < a.array.length; i++) out[k].push(a.array[i]); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(out.normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2));
  g.computeBoundingSphere();
  return g;
}

/* ---------- building surfaces ---------- */
// A ring of points round the axis: radius r at height y, with the u it should take its colour from (u is in sprite
// pixels: the front half of the ring reads the sprite from left to right, the back half reads it again, mirrored).
function ringUV(n, r, y, ax, ext, v, jit, seed, droop = 0) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = (i % n) / n * Math.PI * 2, k = 1 + (hash2(seed + i % n, 17) - 0.5) * jit, tooth = droop && (i % 2) ? 1 : 0;
    const rr = r * k * (tooth ? 0.82 : 1), hh = y + (tooth ? droop : 0);
    let s = a <= Math.PI ? a / (Math.PI / 2) : (a - Math.PI * 2) / (Math.PI / 2);         // 0 at the front, 1 at the right, 2/-2 at the back
    if (s > 1) s = 2 - s; else if (s < -1) s = -2 - s;
    const e = s >= 0 ? ext[1] : ext[0];
    pts.push([Math.sin(a) * rr, hh, Math.cos(a) * rr * 1, ax + 0.5 + s * (e + 0.49), v]);
  }
  return pts;
}
// A band joining two rings (each n + 1 points round), as indexed triangles so that the light falls smoothly round it.
function band(B, A, C) {
  const base = B.pos.length / 3;
  for (const p of A) { B.pos.push(p[0], p[1], p[2]); B.uv.push(p[3], p[4]); }
  for (const p of C) { B.pos.push(p[0], p[1], p[2]); B.uv.push(p[3], p[4]); }
  const n = A.length - 1;
  for (let i = 0; i < n; i++) {
    const a = base + i, b = base + i + 1, c = base + n + 1 + i, d = base + n + 2 + i;
    B.idx.push(a, c, b, b, c, d);
  }
}
function finish(B, w, h) {
  const g = new THREE.BufferGeometry();
  const uv = B.uv.map((v, i) => i % 2 ? 1 - v / h : v / w);
  g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(B.idx);
  g.computeVertexNormals();
  return g;
}
const segs = r => Math.max(8, Math.min(20, Math.round(Math.PI * 2 * r / 2.6)));

// One piece of crown as a solid. A conifer's piece is a stack of tiers, each a skirt from a narrow top to a hem hanging in
// points, with its underside going back in under it; anything else (a pad, a holly) is turned row by row.
function crownGeo(img, piece, ax, ay, seed, h) {
  const { w } = study(img), rows = piece.rows;
  const ext = y => { const r = rows.get(Math.max(piece.y0, Math.min(piece.y1 - 1, y))) || [ax, ax]; return [ax - r[0], r[1] - ax]; };
  const rad = y => { const e = ext(y); return (e[0] + e[1] + 1) / 2; };
  const H = y => ay - y;                                   // a row's top, as a height above the foot
  const T = { pos: [], uv: [], idx: [] }, U = { pos: [], uv: [], idx: [] };
  // tiers: a row much narrower than the one above starts a new one
  const tiers = [], shape = [];
  let t0 = piece.y0;
  for (let y = piece.y0 + 1; y < piece.y1; y++) {
    const a = rad(y - 1), b = rad(y);
    if (b < a * 0.8 && a - b >= 1.5 && y - t0 >= 2) { tiers.push([t0, y]); t0 = y; }
  }
  tiers.push([t0, piece.y1]);
  const tiered = tiers.length >= 2;
  // the centre of the piece (a Scots pine's pads are off to one side)
  let cx = ax;
  if (!tiered) { let s = 0, n = 0; for (const [, r] of rows) { s += r[0] + r[1]; n += 2; } cx = Math.round(s / n); }
  const extC = y => { const r = rows.get(Math.max(piece.y0, Math.min(piece.y1 - 1, y))) || [cx, cx]; return [cx - r[0], r[1] - cx]; };
  const radC = y => { const e = extC(y); return (e[0] + e[1] + 1) / 2; };
  const ox = cx - ax;
  if (tiered) {
    for (let k = 0; k < tiers.length; k++) {
      const [y0, y1] = tiers[k], rb = Math.max(rad(y1 - 1), rad(y1 - 2 >= y0 ? y1 - 2 : y1 - 1)) + 0.3, n = segs(rb);
      const rt = k === 0 ? 0 : rad(y0) * 0.75;
      const ringT = ringUV(n, rt, H(y0), ax, ext(y0), y0, 0, seed + k * 31);
      // a tier more than four rows deep bellies out a little half way down, as boughs do under their snow
      const mid = (y0 + y1) / 2, rm = Math.max(rad(Math.floor(mid)), (rt + rb) / 2) + 0.25;
      const ringM = ringUV(n, rm, H(mid), ax, ext(Math.floor(mid)), mid, 0.16, seed + k * 31 + 7);
      const ringB = ringUV(n, rb, H(y1), ax, ext(y1 - 1), y1 - 0.01, 0.2, seed + k * 31 + 13, -1.3);
      band(T, ringT, ringM); band(T, ringM, ringB);
      shape.push({ y0, y1, rt, rm, rb });
      // underside: from the hem back in to whatever comes next (the next tier's top, or the trunk)
      const ri = k + 1 < tiers.length ? Math.max(1.2, rad(tiers[k + 1][0]) * 0.7) : 1.2;
      const ringI = ringUV(n, ri, H(y1) + 1.2, ax, ext(y1 - 1), y1 - 0.01, 0, seed + k * 31 + 21);
      band(U, ringB, ringI);
    }
  } else {
    // a blob: rings every row or two, closed at the top and bottom
    const step = piece.y1 - piece.y0 > 12 ? 2 : 1, rings = [];
    const rmax = Math.max(...[...rows.keys()].map(radC)), n = segs(rmax);
    rings.push(ringUV(n, radC(piece.y0) * 0.45, H(piece.y0), cx, extC(piece.y0), piece.y0, 0, seed));
    for (let y = piece.y0 + step; y < piece.y1; y += step) rings.push(ringUV(n, Math.max(radC(y - 1), radC(y)) , H(y), cx, extC(y), y, 0.18, seed + y * 7));
    rings.push(ringUV(n, radC(piece.y1 - 1) * 0.5, H(piece.y1), cx, extC(piece.y1 - 1), piece.y1 - 0.01, 0, seed + 99));
    const apex = ringUV(n, 0, H(piece.y0) + 0.3, cx, [0, 0], piece.y0, 0, seed);
    const foot = ringUV(n, 0, H(piece.y1) + 0.2, cx, [0, 0], piece.y1 - 0.01, 0, seed);
    band(T, apex, rings[0]);
    for (let i = 0; i + 1 < rings.length; i++) band(T, rings[i], rings[i + 1]);
    band(U, rings[rings.length - 1], foot);
  }
  const gT = finish(T, w, h), gU = finish(U, w, h);
  if (ox) { gT.translate(ox, 0, 0); gU.translate(ox, 0, 0); }
  // how far out the surface is at a row (for stringing lights round it)
  const surface = tiered ? y => {
    const t = shape.find(t => y < t.y1) || shape[shape.length - 1], f = Math.min(0.97, Math.max(0, (y - t.y0) / (t.y1 - t.y0)));
    return f < 0.5 ? t.rt + (t.rm - t.rt) * f * 2 : t.rm + (t.rb - t.rm) * (f - 0.5) * 2;
  } : y => Math.max(radC(Math.floor(y)), radC(Math.ceil(y)));
  return { top: gT, under: gU, tiers: tiered ? tiers : [[piece.y0, piece.y1]], cx: ox, surface };
}

// The bark of a sprite as blocks: the trunk two deep, boughs and stubs one.
function barkGeo(img, ax, ay, deep = 2) {
  const { P, w, h, leaf } = study(img), V = voxels();
  for (let y = 0; y < h; y++) {
    const xs = [];
    for (let x = 0; x < w; x++) { const c = P.at(x, y); if (c && !leaf[y * w + x]) xs.push(x); }
    if (!xs.length) continue;
    const trunk = xs.length <= 4 && xs[xs.length - 1] - xs[0] <= 3;
    for (const x of xs) {
      const c = P.at(x, y), d = trunk ? deep : 1;
      for (let z = -Math.floor(d / 2); z < d - Math.floor(d / 2); z++) V.put(x - ax, ay - 1 - y, z, c);
    }
  }
  return V.size ? V.geometry() : null;
}

/* ---------- conifers ---------- */
// Short sprays of needles break the silhouette of each skirt. Two folds to a bough, one
// shared cutout and one mesh per crown. Only trees near the camera show these fine tips.
const spray = sprite([
  '.......WWW.......',
  '.....WWWWWW......',
  '....WWWWWWWS.....',
  '..WWWWSWWSSSS....',
  '...WWSSSSSddSS...',
  '.WWSSdSSddggdSS..',
  '..SSdggdgggGggSS.',
  '.SSdggGggGgGGgdS.',
  '.dggGgGGgGGGgGgd.',
  'ggG.GGgGGgGGGg.gg',
  'gG.GG.GGgGG.GG..g',
  'G..G.GG.GGG..GG..',
  '.....G..G.G...G..',
  '........G........'
], { W:'#f3f7ff', S:'#d3e0f3', d:'#96adc5', g:'#345c53', G:'#173d38' });
const needleMat = new THREE.MeshLambertMaterial({ map: tex(spray), alphaTest: .45 });

function boughs(parts, height, seed) {
  const pos = [], uv = [], index = [];
  for (const part of parts) for (const [lo,hi] of part.tiers) {
    const r = part.surface(hi-.1);
    if (r < 3 || hi-lo < 3) continue;
    const count = Math.ceil(r*1.5);
    for (let i=0; i<count; i++) {
      const k = hash2(i+lo,seed), a = (i+k*.3+lo*.61) * Math.PI * 2 / count;
      const dx = Math.sin(a), dz = Math.cos(a), width = 2.3 + k;
      const y = height - hi + (hi-lo) * (.13 + hash2(i,lo)*.32);
      const start = pos.length/3;
      for (const [reach,up,v] of [[-.32,1.9,1],[.9,.18,.55],[1.48,-2.6,0]]) {
        const rad = part.surface(height-y-up) + reach;
        for (const s of [-1,1]) {
          pos.push(part.cx + dx*rad + dz*width*s, y+up + s*(k-.5), dz*rad - dx*width*s);
          uv.push((s+1)/2,v);
        }
      }
      for (const j of [start,start+2]) index.push(j,j+2,j+1,j+1,j+2,j+3);
    }
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// A crown, its underside and its bark as one mesh (one draw for each of 240 pines, not three).
const crowns = new WeakMap();
function crownOf(img, ax, ay) {
  let c = crowns.get(img);
  if (c) return c;
  const profile = coniferProfile(img);
  if (profile) {
    c = evergreen(ay, profile);
    crowns.set(img, c);
    return c;
  }
  const s = study(img), seed = img.width * 131 + img.height * 7, bark = barkGeo(img, ax, ay);
  const S = strip(s.w, s.h, s.pieces.map(p => p.dark).concat(bark ? hexesOf(bark) : []));
  fillInto(img, S.g);
  const parts = s.pieces.map((p, i) => crownGeo(img, p, ax, ay, seed + i * 977, S.H));
  const geo = merge(parts.flatMap((p, i) => [p.top, paint(p.under, S, s.pieces[i].dark)]).concat(bark ? [paint(bark, S)] : []));
  // (each piece's two halves were made apart: drawn into the shadows from both sides, the light cannot find the seam)
  c = { parts, geo, tips: boughs(parts, ay, seed), mat: new THREE.MeshLambertMaterial({ map: tex(S.c), shadowSide: THREE.DoubleSide }) };
  crowns.set(img, c);
  return c;
}
function conifer(it, img) {
  const C = crownOf(img, img.width >> 1, img.height), g = new THREE.Group();
  g.add(new THREE.Mesh(C.geo, C.mat));
  if (C.tips) {
    const tips = new THREE.Mesh(C.tips, needleMat);
    tips.userData.noShadow = true;
    g.add(tips);
    g.userData.tips = tips;
  }
  g.userData.tip = C.tipX;
  g.rotation.y = (hash2(it.seed, 5) - 0.5) * 0.6;       // each tree turned a little its own way
  return { g, C };
}
const VERTEXC = new THREE.MeshLambertMaterial({ vertexColors: true });

/* ---------- lights ---------- */
// a name for each sprite, to key what is shared by it
const keys = new WeakMap();
let keyN = 0;
const keyOf = img => { let k = keys.get(img); if (!k) keys.set(img, k = 's' + keyN++); return k; };
const bulbSets = new Map();
const cord = new THREE.LineBasicMaterial({ color: '#243339', transparent: true, opacity: .65, depthWrite: false });
function bulbs(key, make) {
  let set = bulbSets.get(key);
  if (!set) {
    const wire = [], lights = strandGeometry(make(wire));
    const cable = wire.length ? new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)) : null;
    bulbSets.set(key, set = { lights, cable });
  }
  const points = strand(set.lights);
  if (set.cable) points.add(new THREE.LineSegments(set.cable, cord));
  return points;
}
// Strings wound round each tier of a crown, a little below its middle, and a star on top.
function windLights(C, img, set, wire) {
  const ay = img.height, list = [];
  let k = 0;
  for (const p of C.parts) for (const [t0, t1] of p.tiers) {
    // a tier gets one string; a round crown (a holly, a pad) one every five rows
    const turns = [];
    if (p.tiers.length > 1 || t1 - t0 < 9) turns.push([t0, t1]);
    else for (let y = t0 + 2; y + 4 <= t1; y += 5) turns.push([y - 2, y + 5]);
    for (const [y0, y1] of turns) {
      if (y1 - y0 < 3) continue;
      // Loose scallops around the lower boughs, closer together on the tip.
      const yy = y0 + (y1-y0)*.36, drop = Math.min(2.4, (y1-y0)*.36);
      const n = Math.max(4, Math.round(Math.PI*2*p.surface(yy + drop/2)/2.8));
      const loops = Math.max(1, Math.round(n/6)), start = list.length;
      for (let i = 0; i < n; i++) {
        const angle = i/n*Math.PI*2, a = angle+y0;
        const y = yy + drop*(.48 + .46*Math.sin(angle*loops+y0) + .25*Math.cos(angle-y0*.62));
        const r = p.surface(y) + .56;
        list.push([p.cx + .5 + Math.sin(a)*r, ay-y, Math.cos(a)*r, set[k++ % set.length]]);
      }
      // Close each loop at the sockets. Most of the wire lies among the needles.
      for (let i = 0; i < n; i++) {
        const a = list[start+i], b = list[start+(i+1)%n];
        wire.push(a[0],a[1]+.37,a[2], b[0],b[1]+.37,b[2]);
      }
    }
  }
  return list;
}
function pine(it) {
  const form = it.form;
  if (form === 'stump') return stump();
  if (form === 'log') return log();
  if (form === 'felled') return felled(it);
  if (form === 'snag') return snag(it);
  const festive = form === 'festive', lit = festive || (it.lights && (form === 'young' || form === 'ancient'));
  const img = lit ? look('pine', festive ? 'grown' : form, it.seed, it.uses, it.style, 0).img : it.img;
  const { g, C } = conifer(it, img);
  if (lit) {
    const set = lightSet(it.seed, it.lights), key = keyOf(img) + (festive ? '*' : '') + set.join();
    const pts = bulbs(key, wire => {
      const list = windLights(C, img, set, wire);
      if (festive) list.push([C.tipX, img.height+1.08, 0, '#ffd98a', true]);
      return list;
    });
    g.add(pts);
  }
  return g;
}

/* ---------- small things a pine comes to ---------- */
const STUMP = { s: '#f4f8fd', c: '#c9a57a', C: '#dbbd94', b: '#5a4b44', B: '#453833' };
function stumpVox(V, x0, z0) {
  for (let x = 0; x < 4; x++) for (let z = 0; z < 4; z++) {
    if ((x === 0 || x === 3) && (z === 0 || z === 3)) continue;
    for (let y = 0; y < 3; y++) V.put(x0 + x, y, z0 + z, x < 2 ? STUMP.b : STUMP.B);
    V.put(x0 + x, 3, z0 + z, (x + z) % 3 === 0 ? STUMP.C : STUMP.c);
  }
  V.put(x0 + 1, 4, z0 + 1, STUMP.s); V.put(x0 + 2, 4, z0 + 1, STUMP.s);
}
let stumpG = null, logG = null;
function stump() {
  if (!stumpG) { const V = voxels(); stumpVox(V, -2, -2); stumpG = V.geometry(); }
  return new THREE.Mesh(stumpG, VERTEXC);
}
// a trunk lying on the snow, along x from x0, len long, three thick
function logVox(V, x0, len, marks) {
  for (let x = 0; x < len; x++) for (let y = 0; y < 3; y++) for (let z = -1; z <= 1; z++) {
    const end = x === 0 || x === len - 1;
    if (y === 2 && Math.abs(z) === 1 && !end) continue;            // rounded off along the top
    const c = end ? '#c9a57a' : marks && marks(x) ? '#2e2522' : y === 0 ? '#4a3d38' : '#6b5a51';
    V.put(x0 + x, y, z, c);
  }
}
function log() {
  if (!logG) {
    const V = voxels();
    logVox(V, -6, 13);
    for (let x = -4; x < 4; x++) V.put(x, 3, 0, '#f4f8fd');
    V.put(-5, 2, 1, '#f4f8fd'); V.put(4, 2, -1, '#f4f8fd');
    logG = V.geometry();
  }
  return new THREE.Mesh(logG, VERTEXC);
}
const felledG = new Map();
function felled(it) {
  const n = it.uses ?? 3, left = it.seed % 2 === 1, key = n + (left ? 'l' : 'r');
  let geo = felledG.get(key);
  if (!geo) {
    const V = voxels(), len = n ? 5 + n * 7 - 5 : 0;
    stumpVox(V, -2, -2);
    if (len) {
      logVox(V, 4, len + 1, x => x > 0 && (x + 4 - 14) % 7 === 0 && x < len);
      let s = n * 37 + 3;
      const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let x = 8; x < 4 + len + 2; x++) if (rnd() < 0.5) V.put(x, 2 + (rnd() < 0.3 ? 1 : 0), Math.floor(rnd() * 3) - 1, rnd() < 0.4 ? '#f4f8fd' : rnd() < 0.5 ? '#2a4f42' : '#1a3632');
    }
    geo = V.geometry();
    if (left) { geo.scale(-1, 1, 1); flipWinding(geo); }
    felledG.set(key, geo);
  }
  return new THREE.Mesh(geo, VERTEXC);
}
// (mirrored, every triangle is wound the wrong way round: turn each back)
function flipWinding(g) {
  for (const a of Object.values(g.attributes)) {
    const n = a.itemSize, v = a.array;
    for (let i = 0; i < a.count; i += 3) for (let k = 0; k < n; k++) { const t = v[(i + 1) * n + k]; v[(i + 1) * n + k] = v[(i + 2) * n + k]; v[(i + 2) * n + k] = t; }
  }
}
// a snag: the sprite's dead trunk and stubs, as blocks (the trunk two through, each stub one, with its snow on it)
function snag(it) {
  const img = it.img;
  let geo = snagG.get(img);
  if (!geo) {
    const P = pixels(img), V = voxels(), ax = img.width >> 1, ay = img.height;
    for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) {
      const c = P.at(x, y);
      if (!c) continue;
      const trunk = x === 4 || x === 5;
      V.put(x - ax, ay - 1 - y, 0, c);
      if (trunk) V.put(x - ax, ay - 1 - y, -1, c);
    }
    geo = V.geometry(); snagG.set(img, geo);
  }
  return new THREE.Mesh(geo, VERTEXC);
}
const snagG = new WeakMap();

/* ---------- broadleaves ---------- */
// Which kind of broadleaf a tree is (TREE_KINDS.oak: 0 oak, 1 birch, 2 rowan, 3 willow, 4 holly); one with no kind is
// one of the first three, by its seed.
const kindOf = it => it.style != null && it.style >= 0 ? it.style % 5 : 0;

// Crossed cards: the sprite stood on three planes through the trunk (two for a sapling), lit as the ground is, as every
// card in the scene is; and under them a real trunk, the sprite's lowest stretch of bark as blocks. All one mesh.
const CROSS = [0, Math.PI / 3, Math.PI * 2 / 3];
const cardSets = new Map();
function crossed(img, n = 3) {
  const key = img, have = cardSets.get(key);
  let C = have && have[n];
  if (!C) {
    const P = pixels(img), w = P.w, h = P.h, axis = trunkAxis(img), trunk = trunkOf(img, axis);
    const S = strip(w, h, trunk ? hexesOf(trunk) : ['#000000']);
    S.g.drawImage(img, 0, 0);
    const planes = [];
    for (let i = 0; i < n; i++) {
      const g = new THREE.PlaneGeometry(w, h);
      g.translate(w / 2 - axis, h / 2, 0);
      const nr = g.attributes.normal, uv = g.attributes.uv;
      for (let k = 0; k < nr.count; k++) { nr.setXYZ(k, 0, 1, 0); uv.setY(k, 1 - (1 - uv.getY(k)) * h / S.H); }
      g.rotateY(n === 3 ? CROSS[i] : i * Math.PI / 2);
      const nn = g.attributes.normal; for (let k = 0; k < nn.count; k++) nn.setXYZ(k, 0, 1, 0);      // (turning them turned the normals)
      // and a back of its own, also lit from above: a two-sided material turns the normal round for the back face, which
      // would light the back of a card as if it faced the ground
      const back = g.toNonIndexed();
      flipWinding(back);
      planes.push(g, back);
    }
    C = { geo: merge(planes.concat(trunk ? [paint(trunk, S)] : [])), axis,
      mat: new THREE.MeshLambertMaterial({ map: tex(S.c), alphaTest: 0.5, shadowSide: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }) };
    cardSets.set(key, { ...have, [n]: C });
  }
  const m = new THREE.Mesh(C.geo, C.mat);
  // a card in the shadow of its own branches (on the other cards) is speckled all over: it takes the light as the snow
  // under it does, and casts its shadow but takes none
  m.userData.noReceive = true;
  m.userData.axis = C.axis;
  return m;
}
// The axis of a bare tree: the trunk's middle on its bottom row.
function trunkAxis(img) {
  const P = pixels(img); let s = 0, n = 0;
  for (let x = 0; x < P.w; x++) if (P.at(x, P.h - 1)) { s += x; n++; }
  return n ? (s / n) + 0.5 : img.width >> 1;
}
// The trunk: rows from the bottom up that are no more than three across, two deep.
function trunkOf(img, axis) {
  const P = pixels(img), V = voxels(), ax = Math.floor(axis);
  for (let y = P.h - 1; y >= 0; y--) {
    const xs = []; for (let x = 0; x < P.w; x++) if (P.at(x, y)) xs.push(x);
    if (!xs.length || xs.length > 3 || xs[xs.length - 1] - xs[0] > 2) break;
    for (const x of xs) { const c = P.at(x, y); V.put(x - ax, P.h - 1 - y, 0, c); V.put(x - ax, P.h - 1 - y, -1, c); }
  }
  return V.size ? V.geometry() : null;
}
function bare(img, it) {
  const g = new THREE.Group(), m = crossed(img);
  g.add(m);
  g.rotation.y = (hash2(it.seed, 5) - 0.5) * 0.8;
  return { g, axis: m.userData.axis };
}
function holly(img, it) {
  return conifer(it, img);
}

// What grows on an oak, as pieces of its own: the swing, the nest, the owl, the treehouse.
const EYE_ON = glowing('#ffd45e'), EYE_OFF = lambert('#2a2028'), WIN_ON = glowing('#ffdf8e'), WIN_OFF = lambert('#2e3b52');
const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(boxG(w, h, d), mat); m.position.set(x, y, z); return m; };
const boxes = new Map();
const boxG = (w, h, d) => { const k = w + ',' + h + ',' + d; let g = boxes.get(k); if (!g) { g = new THREE.BoxGeometry(w, h, d); g.translate(0, h / 2, 0); boxes.set(k, g); } return g; };
// sprite (x, y) -> model x, height: the oak sheets are 23 x 30 with the trunk at x 11
const OX = x => x - 11, OY = y => 30 - y;
function swing(g, img, loft) {
  const P = pixels(img), wood = lambert('#6f5340'), rope = lambert('#c3af8b');
  let y = 14; while (y > 8 && !P.at(16, y)) y--;
  // Leave room under the bough for a grown-up in a woolly hat. At the
  // treehouse the swing hangs from the beam under the edge of the deck.
  const height = loft ? 14 : OY(y), length = height - 3, x = 6, z = 4.4;
  if (!loft) {
    g.add(box(7,.95,1.16,wood,3,height,.72));
    g.add(box(7,.32,1.19,lambert('#eef4fb'),3,height+.95,.72));
  }
  g.add(box(1.12,1,8.5,wood,x,height-.48,z-.34));
  const pivot = new THREE.Group(), seat = new THREE.Group();
  pivot.userData.part = 'swing';
  pivot.position.set(x,height,z);
  seat.position.y = -length;
  seat.rotation.y = Math.PI/2;                   // always face out, even on the return stroke
  g.add(pivot); pivot.add(seat);
  for (const s of [-1,1]) {
    const side = s*2.68;
    pivot.add(box(.32,length,.32,rope,0,-length,side));
    seat.add(box(.61,.36,.6,wood,side,0,0));
    seat.add(box(6.05,.66,1.29,lambert(s>0 ? '#9f6746' : '#b78256'),0,-.66,s*.69));
    g.add(box(1.27,1.15,.54,rope,x,height-.51,z+side));
  }
  // A moving plank would leave its shadow behind in the static shadow map.
  pivot.traverse(m => { if (m.isMesh) m.userData.noShadow = true; });
  g.userData.occupants = (it, spots) => {
    // A claim includes the walk over. Only the seated rider drives the ropes.
    // Use the very same stroke as swingRide, including its wind-up and coast.
    const v = it.by, aboard = v?.swing != null && !v.hide;
    seat.userData.stroke = aboard ? v.swing : 0;
    pivot.rotation.z = Math.asin(4*seat.userData.stroke/length);
    if (aboard) spots.set(v,seat);
    if (loft && it.loft && !it.loft.hide) loft(it.loft,spots);
  };
}
function owl(g) {
  const body = lambert('#8a7a6a'), eyes = [];
  g.add(box(3, 4, 2, body, OX(11) + 1.5, OY(17), 1.5));
  g.add(box(3, 2, 0.4, lambert('#b7a996'), OX(11) + 1.5, OY(17), 2.6));
  g.add(box(1, 1, 0.4, lambert('#6b5d50'), OX(11) + 0.5, OY(14), 1.2));
  g.add(box(1, 1, 0.4, lambert('#6b5d50'), OX(13) + 0.5, OY(14), 1.2));
  for (const x of [11, 13]) { const e = box(1, 1, 0.4, EYE_OFF, OX(x) + 0.5, OY(15), 2.6); eyes.push(e); g.add(e); }
  return eyes;
}
function nest(g) {
  g.add(box(5, 2, 4, lambert('#3a2a20'), OX(9) + 2.5, OY(19), 1));
  g.add(box(3, 1, 3, lambert('#6b5a51'), OX(10) + 1.5, OY(17), 1));
  g.add(box(3, 1, 3, lambert('#eef4fb'), OX(10) + 1.5, OY(16), 1));
}
function treehouse(g) {
  const plank = lambert('#9a7a58'), dark = lambert('#7d6248'), snow = lambert('#f4f8fd');
  // The front of the platform is deep enough to stand outside the hut.
  const floor = OY(15), edge = 10, ladderX = -3.5;
  g.add(box(13,1,15,lambert('#8a6a52'),0,floor-1,edge-7.5));
  g.add(box(9, 5, 8, plank, OX(6) + 4.5, floor, -.5));
  for (const x of [8, 11]) g.add(box(1, 5, 0.4, dark, OX(x) + 0.5, floor, 3.6));
  g.add(box(11, 1, 10, lambert('#4e3a2e'), OX(5) + 5.5, OY(11), -.5));
  g.add(box(11, 2, 10, snow, OX(5) + 5.5, OY(10), -.5));
  g.add(box(7, 1, 6, snow, OX(7) + 3.5, OY(8), -.5));
  const win = box(2, 2, 0.4, WIN_OFF, OX(9) + 1, OY(14), 3.6);
  g.add(win);
  g.userData.update = (it, now) => { win.material = now.L > 0.3 ? WIN_ON : WIN_OFF; };
  for (const s of [-1,1]) g.add(box(.73,floor+1,.84,dark,ladderX+s*1.91,0,edge));
  for (let h=2;h<=floor;h+=2) g.add(box(4,.52,.72,plank,ladderX,h-.52,edge));
  const spot = new THREE.Group();
  g.add(spot);
  return (v, spots) => {
    if (!v.z && v.pose !== 'upback') return;             // on the way over
    // Step up to the ladder, climb, then cross the lip onto the deck.
    // Coming down runs the same path backwards. The map's loft is at z=17.
    const u = v.z/17, cross = THREE.MathUtils.smoothstep(u,.77,1);
    const h = floor*THREE.MathUtils.clamp((u-.15)/.62,0,1);
    spot.position.set(ladderX+5.2*cross,h,edge+1.89-4.57*cross);
    spot.rotation.y = Math.PI*(1-cross);
    spot.userData.approach = 1-THREE.MathUtils.smoothstep(u,0,.15);
    spot.userData.climb = u < 1 ? h : null;
    spots.set(v,spot);
  };
}

function oak(it) {
  const form = it.form, k = kindOf(it);
  if (form === 'sapling') return crossed(it.img, 2);
  if (k === 4) {                                          // a holly: a solid crown, as a pine has
    const img = it.lights ? look('oak', form, it.seed, it.uses, it.style, 0).img : it.img;
    const base = form === 'young' ? img : look('oak', 'grown', it.seed, 0, it.style, 0).img;
    const { g, C } = holly(base, it);
    extras(g, it, base);
    if (it.lights) {
      const set = lightSet(it.seed, it.lights), pts = bulbs(keyOf(base) + set.join(), wire => windLights(C, base, set, wire));
      g.add(pts);
    }
    return g;
  }
  const base = form === 'young' ? look('oak', 'young', it.seed, 0, it.style, 0).img : look('oak', 'grown', it.seed, 0, it.style, 0).img;
  const { g, axis } = bare(base, it);
  extras(g, it, base);
  if (it.lights && it.glow) {
    // the 2D bulbs, each put on one of the three cards
    const list = [];
    for (const b of it.glow) {
      if (b.length < 5) continue;
      const a = CROSS[b[4] % 3], x = b[0] + 0.5 - axis, y = base.height - b[1] - 0.5;
      list.push([Math.cos(a) * x, y, -Math.sin(a) * x, b[2]]);
    }
    if (list.length) {
      const pts = bulbs(keyOf(base) + ':' + it.seed + ':' + it.lights, () => list); g.add(pts);
    }
  }
  return g;
}
// the later forms of an oak, at the places the 2D sheet has them
function extras(g, it, base) {
  const form = it.form;
  if (form === 'swing' || form === 'treehouse') swing(g, base, form === 'treehouse' && treehouse(g));
  else if (form === 'nest') nest(g);
  else if (form === 'owl') { const eyes = owl(g); g.userData.update = (it, now) => { const m = now.dark > 0.5 ? EYE_ON : EYE_OFF; for (const e of eyes) e.material = m; }; }
  else if (form === 'carved') {
    const heart = lambert('#d9b48a');
    for (const [x, y] of [[10, 22], [12, 22], [10, 23], [11, 23], [12, 23], [11, 24]]) g.add(box(1, 1, 0.4, heart, OX(x) + 0.5, OY(y + 1), 1.2));
  }
}

// The midwinter fir is dressed a tier at a time from the foot up. Keep the
// ornaments on the unlit tree too, and light the candle wicks on the night.
const trimmings = new WeakMap();
function yule(it) {
  const base = look('yule','stood',0,0).img, { g, C } = conifer(it,base);
  let set = trimmings.get(it.img);
  if (!set) {
    const b = parts(), lit = it.form === 'lit', lights = [];
    b.drum(0,0,0,3.67,3.67,3.95,'#875d41').drum(0,3.69,0,3.86,3.86,.57,'#b68d5a');
    for (const y of [.61,2.78]) b.drum(0,y,0,3.76,3.76,.42,'#4c3c37');
    const count = it.form === 'stood' ? Math.max(0, Math.min(5, it.uses | 0)) : 6;
    const tiers = C.parts[0].tiers;
    for (let i=0; i<count; i++) {
      const [top,bottom] = tiers[tiers.length-1-i], row = top+(bottom-top)*.55;
      const r = C.parts[0].surface(row)+.44, n = Math.max(6,Math.round(r*2.4));
      for (let j=0; j<n; j++) {
        const a = i+j*2*Math.PI/n, x = Math.cos(a)*r, z = Math.sin(a)*r;
        const y = base.height-row+.86*Math.sin(a*4);
        if (j%3 === 0) {
          b.box(x,y,z,.53,1.53,.53,'#efe6da');
          if (lit) lights.push([x,y+1.78,z,'#ffe8a1']);
        } else {
          const c = BAUBLES[(j+i)%BAUBLES.length];
          b.box(x,y-.62,z,1.23,1.26,1.23,c,[0,a,0]).box(x,y+.59,z,.53,.3,.53,'#d9b860');
          if (lit) lights.push([x*1.1,y+.24,z*1.1,c]);
        }
      }
    }
    if (count === 6) {
      const y = base.height+.69;
      if (lit) lights.push([0,y,0,'#ffd98a',true]);
      else {
        b.box(0,y-2,0,1,4,1,'#ffd98a');
        for (const a of [0,Math.PI/2]) b.box(0,y-.5,0,3.69,1,.84,'#efb747',[0,a,0]);
      }
    }
    set = { geo: b.geometry(), lights: lit ? strandGeometry(lights) : null };
    trimmings.set(it.img,set);
  }
  g.add(new THREE.Mesh(set.geo,VERTEXC));
  if (set.lights) g.add(strand(set.lights));
  return g;
}

export const MODELS = { pine, oak, yule };
