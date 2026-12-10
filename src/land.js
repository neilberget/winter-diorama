// The lie of the land. Every world has its own, worked out from the world's number: a rise at one side, a hollow where
// water would gather, perhaps a knoll, and a long slope across the whole map, cut into benches of nearly level ground
// with banks between them. The four plots a world starts with are always level.
//
// It is one height for every spot on the map, in pixels, and nothing in the view from above is moved by it: there the
// land is shown by how the snow is shaded (`lit`, which src/main.js paints into the ground), by where people would
// sooner walk (`climb`), and by what will and will not stand on a slope (`slope`, `slopeIn`). Down in the walk it is real
// (src/walk/world3d.js lifts the ground by `h`).
//
// The map is drawn at three-quarters, with depth halved, so the land is made in the ground's own measure (x, and twice
// y) and a round rise comes out as wide again as it is deep on the picture, as a pond does.
import { hash2, fbm } from './util.js';

// Which shape of land a new world is given. It is saved with the world, and 0 is the flat field every world was before
// there was any: change the shape only by adding a number, or villages will find banks under their houses.
export const SHAPE = 1;
const P = 2;                                               // heights are kept on a grid this fine, in pixels
const STEP = 12;                                           // a bench is about this much higher than the one below it
// The sun the snow is shaded for: low in the south-west, as it is for the paths and the hill you place, but with more
// of the sky in it, so that a bank facing you is a shade darker than the level ground above and below it.
// A slope shows from the first: the gentlest is a tone off level, and a bank only three or four (`BEND`).
const SUN = [-0.5, 0.3, 0.81], UP = 2.6, DOWN = 3.7, BEND = 0.12, LIP = 0.4;

const TAU = Math.PI * 2;
const ss = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// level: [x0, y0, x1, y1], the ground that is level in every world
export function makeLand({ WW, WH, CELL, level }) {
  const NW = WW / P + 1, NH = WH / P + 1, H = new Float32Array(NW * NH);
  const GW = WW / CELL, GH = WH / CELL, steep = new Float32Array(GW * GH), climb = new Float32Array(GW * GH);
  const cx = WW / 2, cz = WH;                              // the middle of the map, in the ground's measure

  // The shape before it is levelled and cut into benches: a height for a spot on the ground.
  function rough(n) {
    const r = k => hash2(n * 3 + k, 7001 + k * 13);
    const at = (a, d) => [cx + Math.cos(a) * d, cz + Math.sin(a) * d * 1.1];
    const a1 = r(1) * TAU, a2 = a1 + Math.PI + (r(6) - 0.5) * 2.2, a3 = a1 + (r(12) < 0.5 ? 1 : -1) * (1.3 + r(13) * 0.9), a4 = r(20) * TAU;
    const mound = (p, rad, h, a, sq) => ({ x: p[0], z: p[1], r: rad, h, c: Math.cos(a), s: Math.sin(a), sq });
    const lumps = [
      mound(at(a1, 430), 330 + r(2) * 110, 32 + r(3) * 12, r(4) * Math.PI, 0.6 + r(5) * 0.4),                // the rise
      mound(at(a2, 270 + r(7) * 120), 210 + r(8) * 80, -13 - r(9) * 6, r(10) * Math.PI, 0.65 + r(11) * 0.35)      // the hollow
    ];
    if (r(14) < 0.6) lumps.push(mound(at(a3, 330 + r(15) * 120), 150 + r(16) * 70, 14 + r(17) * 9, r(18) * Math.PI, 0.7 + r(19) * 0.3));      // a knoll
    const tx = Math.cos(a4) * (5 + r(21) * 7) / 640, tz = Math.sin(a4) * (5 + r(21) * 7) / 640, ox = r(22) * 900, oz = r(23) * 900;
    return (X, Z) => {
      let h = (X - cx) * tx + (Z - cz) * tz + (fbm((X + ox) / 340, (Z + oz) / 340) - 0.5) * 18 + (fbm((X + oz) / 150, (Z + ox) / 150) - 0.5) * 12;
      for (const b of lumps) {
        const dx = X - b.x, dz = Z - b.z, u = (dx * b.c + dz * b.s) / b.r, v = (dz * b.c - dx * b.s) / (b.r * b.sq), d = u * u + v * v;
        if (d < 1) h += b.h * (1 - d) * (1 - d);
      }
      return h;
    };
  }

  const land = {
    on: false, kind: 0, n: 0, lo: 0, hi: 0, steep, climb, P,
    // Make the land for world n (kind 0: none, and everything below says the ground is flat).
    shape(n, kind) {
      land.n = n; land.kind = kind | 0; land.on = land.kind > 0; land.lo = land.hi = 0;
      H.fill(0); steep.fill(0); climb.fill(0);
      if (!land.on) return;
      const f = rough(n), r = k => hash2(n * 3 + k, 7001 + k * 13), bx = r(30) * 700, bz = r(31) * 700;
      const lx = (level[0] + level[2]) / 2, ly = (level[1] + level[3]) / 2, lw = (level[2] - level[0]) / 2 + 8, lh = (level[3] - level[1]) / 2 + 6, h0 = f(lx, ly * 2);
      for (let j = 0; j < NH; j++) for (let i = 0; i < NW; i++) {
        const x = i * P, y = j * P, X = x, Z = y * 2;
        // level where every world begins, and easing into the land over a hundred pixels or so beyond it
        const m = ss(0, 130, Math.hypot(Math.max(0, Math.abs(x - lx) - lw), Math.max(0, Math.abs(y - ly) - lh) * 2));
        const v = (f(X, Z) - h0) * m;
        // benches and banks: most of each step's height is gathered into a bank, sharper in some places than others
        const t = v / STEP, k = Math.floor(t), q = 0.8 * ss(0.36, 0.58, fbm((X + bx) / 210, (Z + bz) / 210));
        const w = 0.1 + 0.12 * (1 - ss(0.3, 0.6, fbm((X + bz) / 160, (Z + bx) / 160)));
        // (a bank is steepest just under its top, where it breaks off sharply, and eases out at the foot: a lip of snow)
        const u = Math.max(0, Math.min(1, (t - k - 0.5 + w) / (2 * w))), h = v + (STEP * (k + u * u) - v) * q;
        H[j * NW + i] = h;
        if (h < land.lo) land.lo = h;
        if (h > land.hi) land.hi = h;
      }
      // how steep each cell of the routing grid is: rise over run on the ground itself (so half what it is up the picture)
      const k = CELL / P;
      for (let r = 0; r < GH; r++) for (let c = 0; c < GW; c++) {
        const a = H[r * k * NW + c * k], b = H[r * k * NW + (c + 1) * k], d = H[(r + 1) * k * NW + c * k], e = H[(r + 1) * k * NW + (c + 1) * k];
        const s = steep[r * GW + c] = Math.hypot((b + e - a - d) / (2 * CELL), (d + e - a - b) / (4 * CELL));
        // and what it adds to the cost of a step there (src/main.js, `stepCost`): next to nothing on a gentle slope, and on
        // a bank enough that the long way round by easier ground is the one taken
        climb[r * GW + c] = Math.min(40, 44 * s * s);
      }
    },
    // how high the ground is at a spot on the map
    h(x, y) {
      if (!land.on) return 0;
      const fx = Math.max(0, Math.min(NW - 1.001, x / P)), fy = Math.max(0, Math.min(NH - 1.001, y / P)), i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, o = j * NW + i;
      return (H[o] * (1 - u) + H[o + 1] * u) * (1 - v) + (H[o + NW] * (1 - u) + H[o + NW + 1] * u) * v;
    },
    // which way it rises there, and how fast, on the ground itself: [east, south] (down is the other way)
    grad(x, y) { return land.on ? [(land.h(x + 2, y) - land.h(x - 2, y)) / 4, (land.h(x, y + 1) - land.h(x, y - 1)) / 4] : [0, 0]; },
    // how steep it is at a spot (rise over run), and the steepest it gets anywhere in an oval of ground
    slope(x, y) { return land.on ? steep[Math.max(0, Math.min(GH - 1, Math.floor(y / CELL))) * GW + Math.max(0, Math.min(GW - 1, Math.floor(x / CELL)))] : 0; },
    slopeIn(x, y, rx, ry) {
      if (!land.on) return 0;
      let s = 0;
      for (let r = Math.max(0, Math.floor((y - ry) / CELL)); r <= Math.min(GH - 1, Math.floor((y + ry) / CELL)); r++)
        for (let c = Math.max(0, Math.floor((x - rx) / CELL)); c <= Math.min(GW - 1, Math.floor((x + rx) / CELL)); c++)
          if (steep[r * GW + c] > s && ((c * CELL + 2 - x) / (rx + 2)) ** 2 + ((r * CELL + 2 - y) / (ry + 2)) ** 2 < 1) s = steep[r * GW + c];
      return s;
    },
    // How the snow is shaded by it, for every pixel of the map: how many tones lighter (below nothing) or darker than
    // level ground. Null where there is no land to shade.
    lit() {
      if (!land.on) return null;
      const out = new Float32Array(WW * WH), rows = [];
      const row = y => { const to = rows.length > 4 ? rows.shift() : new Float32Array(WW); for (let x = 0; x < WW; x++) to[x] = land.h(x + 0.5, y + 0.5); rows.push(to); };
      for (let y = -2; y < 2; y++) row(y);
      for (let y = 0; y < WH; y++) {
        row(y + 2);
        const [a2, a, b, c, c2] = rows;
        for (let x = 0; x < WW; x++) {
          const xl = Math.max(0, x - 1), xr = Math.min(WW - 1, x + 1), hx = (b[xr] - b[xl]) / 2, hy = (c[x] - a[x]) / 2, l = (-hx * SUN[0] - hy * SUN[1] + SUN[2]) / Math.hypot(hx, hy, 1) - SUN[2];
          // the lip of a bank, where level ground breaks off: a line of bright snow along the top of it
          const lip = (4 * b[x] - b[Math.max(0, x - 2)] - b[Math.min(WW - 1, x + 2)] - a2[x] - c2[x]) / 2;
          const k = -l / (Math.abs(l) + BEND) * (l > 0 ? UP : DOWN), e = Math.max(0, Math.min(1, (lip - LIP) / 0.45));
          out[y * WW + x] = k + (-2.2 - k) * e;
        }
      }
      return out;
    }
  };
  return land;
}
