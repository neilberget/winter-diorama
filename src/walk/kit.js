// What every 3D model is made with. Shared by the families of models (models-*.js) and the world itself (world3d.js).
//
// Units and axes: one unit is one art pixel of the 2D scene. X is the world's x (east), Y is up, Z is south (toward
// whoever looks at the 2D view). The 2D view is drawn at three-quarters, with depth halved (a round pond is 38 across
// and 19 deep), so here a world y counts double: Z = DZ * y, with DZ = 2. A footprint ry deep on the map (SPEC in main.js)
// is 2 * ry deep here; a house whose 2D shadow block is d deep is 2 * d deep. Widths and heights are as drawn: a thing
// that stands h pixels tall on screen is h units tall, and w wide is w wide.
// A model's origin is its item's anchor (it.x, it.y) on the snow, so a model is built round (0, 0, 0) and the world
// puts it in place. The front of a building, the side the 2D picture shows, faces +Z.
//
// Colours are the 2D palettes' sRGB hex. Everything is lit by the scene's lights (ambient sky, sun or moon, lamps), with
// the light worked out as the 2D view works it out: so a model wants its colours as the sprite has them in full light.
import * as THREE from 'three';

export const DZ = 2;

const SRGB = THREE.SRGBColorSpace;

// A texture of a canvas, crisp (no smoothing, no mipmaps), made once per canvas.
const texs = new WeakMap();
export function tex(canvas) {
  let t = texs.get(canvas);
  if (!t) {
    t = new THREE.CanvasTexture(canvas);
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
    t.colorSpace = SRGB;
    texs.set(canvas, t);
  }
  return t;
}

// A flat-coloured material, one per colour.
const flats = new Map();
export function lambert(hex) {
  let m = flats.get(hex);
  if (!m) { m = new THREE.MeshLambertMaterial({ color: new THREE.Color().setStyle(hex, SRGB) }); flats.set(hex, m); }
  return m;
}
// For voxel and other vertex-coloured geometry.
export const VERTEX = new THREE.MeshLambertMaterial({ vertexColors: true });
// Something that gives its own light (a lit window, a flame): not shaded, and its colour can be changed every frame.
export function glowing(hex) { return new THREE.MeshBasicMaterial({ color: new THREE.Color().setStyle(hex, SRGB) }); }

// The pixels of a canvas: at(x, y) is '#rrggbb', or null where it is see-through.
const pixs = new WeakMap();
export function pixels(canvas) {
  let p = pixs.get(canvas);
  if (!p) {
    const w = canvas.width, h = canvas.height, d = canvas.getContext('2d').getImageData(0, 0, w, h).data;
    const at = (x, y) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return null;
      const i = (y * w + x) * 4;
      if (d[i + 3] < 128) return null;
      return '#' + ((1 << 24) | (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]).toString(16).slice(1);
    };
    p = { w, h, at };
    pixs.set(canvas, p);
  }
  return p;
}

// Voxels: put(x, y, z, '#hex') one unit cube at a time (y up), then geometry() gives a single mesh's worth, with only the
// faces that show and a colour per face. scale makes each voxel that many units (a model can be built finer or coarser
// than the art pixel). Faces toward the sky are lit as the ground is; others take the light as it falls on them.
export function voxels(scale = 1) {
  const cells = new Map(), key = (x, y, z) => x + ',' + y + ',' + z;
  const api = {
    put(x, y, z, hex) { if (hex) cells.set(key(x, y, z), hex); return api; },
    has: (x, y, z) => cells.has(key(x, y, z)),
    get: (x, y, z) => cells.get(key(x, y, z)),
    get size() { return cells.size; },
    geometry() {
      const pos = [], nor = [], col = [], c = new THREE.Color(), cache = new Map();
      const FACES = [
        [[1, 0, 0], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]],
        [[-1, 0, 0], [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]]],
        [[0, 1, 0], [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]]],
        [[0, -1, 0], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]],
        [[0, 0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]],
        [[0, 0, -1], [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]]]
      ];
      for (const [k, hex] of cells) {
        const [x, y, z] = k.split(',').map(Number);
        let rgb = cache.get(hex);
        if (!rgb) { c.setStyle(hex, SRGB); rgb = [c.r, c.g, c.b]; cache.set(hex, rgb); }
        for (const [n, q] of FACES) {
          if (cells.has(key(x + n[0], y + n[1], z + n[2]))) continue;
          const v = q.map(([a, b, d]) => [(x + a) * scale, (y + b) * scale, (z + d) * scale]);
          for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...v[i]); nor.push(...n); col.push(...rgb); }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.computeBoundingSphere();
      return g;
    },
    mesh() { const m = new THREE.Mesh(api.geometry(), VERTEX); m.castShadow = true; m.receiveShadow = true; return m; }
  };
  return api;
}

// A box with a texture on each side: faces is { px, nx, py, ny, pz, nz } of canvases (or '#hex'), any left out plain white.
// Its origin is the middle of its base.
export function texturedBox(w, h, d, faces) {
  const order = ['px', 'nx', 'py', 'ny', 'pz', 'nz'];
  const mats = order.map(k => {
    const f = faces[k];
    if (!f) return lambert('#ffffff');
    if (typeof f === 'string') return lambert(f);
    return new THREE.MeshLambertMaterial({ map: tex(f) });
  });
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(0, h / 2, 0);
  const m = new THREE.Mesh(g, mats);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

// Part of a canvas, as a canvas of its own (to texture one face of a model with one part of a 2D sprite).
export function crop(canvas, x, y, w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').drawImage(canvas, x, y, w, h, 0, 0, w, h);
  return c;
}

export { THREE };
