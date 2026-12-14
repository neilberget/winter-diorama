/* Ice you paint. A pond is no longer one oval of one size: the Pond tool is dragged as the Path tool is, and whatever
   it paints is ice. `F` is that paint, on the 2 px grid the paths use, and every sheet of it that hangs together is one
   pond: an ordinary item (for its forms, and the count of times it has been skated on) whose place is the middle of its
   ice and whose shape is here. Paint two sheets into each other and they are one pond; cut one in two with the shovel
   and they are two.

   What the rest of the game asks of a pond's shape it asks here: is this ice (`at`), whose (`pondAt`), how far out
   from the bank (`depth`), which way is further out (`lean`), where is the nearest bank (`bank`). Each pond carries
   what follows from its shape as `p.ice`: how much there is (`n` cells), the box it lies in, how far its middle is
   from the bank (`deep`), how far out the skaters go round (`ring`), how long a hockey rink it has room for (`span`,
   0 for none), and where its bench and its fishing hole go.

   It is drawn as paths are (see "Drawing paths" in src/main.js): the grid blurred into a smooth field, the bank where
   the field crosses an edge, so any shape comes out with a soft bank and nothing blocky. */
import { mk, R, rng, fbm, bayer, hash2, clamp, blurOf } from './util.js';
import { pondD } from './sprites.js';

export const BRUSH = [12, 6], BITE = [8, 4];              // what paints ice, and the shovel's bite out of it: half width, half depth
export const POND_CELLS = 567;                             // what one of the old round ponds comes to, in cells
const PC = 2, K = 7, LEAST = 10;                           // a cell is 2 px; the blur reaches K px; a scrap under LEAST cells melts

const FAR = [120, 149, 184], RIM = [195, 216, 232], DUST = [213, 227, 240], DARK = [125, 157, 192], MID = [137, 169, 201], PALE = [159, 188, 214];
const BANK_FAR = [205, 219, 238], BANK_NEAR = [248, 251, 255], CRACK = [207, 226, 240], SWEPT = [211, 229, 242];
const KEPT = { rink: 1, fishing: 1, hockey: 1 };           // the forms of a pond somebody looks after: a swept line, and a bench

// G: { WW, WH, ponds() the pond items, born(x, y) makes one, gone(p) takes one away }
export function makeIce(G) {
  const { WW, WH } = G, GW = WW / PC, GH = WH / PC, N = GW * GH;
  const F = new Uint8Array(N), own = new Uint16Array(N), raw = new Float32Array(N), deep = new Float32Array(N), lab = new Int32Array(N);
  const blur = blurOf(PC, GW, GH, 2, K), cv = mk(WW, WH), g = cv.getContext('2d');
  const byId = new Map();
  let n = 0, nextId = 1, stale = [];

  const cell = (x, y) => clamp(Math.floor(y / PC), 0, GH - 1) * GW + clamp(Math.floor(x / PC), 0, GW - 1);
  const at = (x, y) => x >= 0 && y >= 0 && x < WW && y < WH && F[cell(x, y)] === 1;
  const pondAt = (x, y) => (at(x, y) && byId.get(own[cell(x, y)])) || null;
  const mark = (x0, y0, x1, y1) => { stale.push([Math.floor(x0), Math.floor(y0), Math.ceil(x1), Math.ceil(y1)]); };
  const touch = p => { if (p.ice) mark(p.ice.x0 - 14, p.ice.y0 - 14, p.ice.x1 + 14, p.ice.y1 + 14); };

  // How far out on the ice a spot is: the distance to the nearest bank, counted on the ground, where a step up the
  // screen is two steps across (the view is at three-quarters). Nothing off the ice; about 2 at the very edge.
  function depth(x, y) {
    const fx = x / PC - 0.5, fy = y / PC - 0.5, c = Math.floor(fx), r = Math.floor(fy), u = fx - c, v = fy - r;
    const d = (c, r) => c < 0 || r < 0 || c >= GW || r >= GH ? 0 : deep[r * GW + c];
    return (d(c, r) * (1 - u) + d(c + 1, r) * u) * (1 - v) + (d(c, r + 1) * (1 - u) + d(c + 1, r + 1) * u) * v;
  }
  // Which way the ice gets deeper from here, as a step on the ground ([0, 0] where it does not say: the middle, or snow)
  function lean(x, y) {
    const gx = (depth(x + 2, y) - depth(x - 2, y)) / 4, gy = (depth(x, y + 2) - depth(x, y - 2)) / 8, l = Math.hypot(gx, gy);
    return l < 0.04 ? [0, 0] : [gx / l, gy / l];
  }

  /* ---------- painting ---------- */
  // One stroke of the brush from one spot to the next, or of the shovel. `ok(x, y)` says whether a spot may be ice and
  // `room` how many more cells of it there may be. Says how many cells changed. (The brush swells and narrows a little
  // as it goes, so a line drawn straight still has a bank that wanders.)
  function paint(fx, fy, x, y, erase, ok, room = N) {
    const [rx, ry] = erase ? BITE : BRUSH, steps = Math.max(1, Math.ceil(Math.hypot(x - fx, y - fy) / 3));
    let did = 0;
    for (let k = 0; k <= steps; k++) {
      const px = fx + (x - fx) * k / steps, py = fy + (y - fy) * k / steps, s = erase ? 1 : 0.78 + 0.44 * fbm(px / 23 + 7, py / 23 + 3), ax = rx * s, ay = ry * s;
      for (let r = Math.floor((py - ay) / PC); r <= Math.floor((py + ay) / PC); r++) for (let c = Math.floor((px - ax) / PC); c <= Math.floor((px + ax) / PC); c++) {
        if (c < 0 || r < 0 || c >= GW || r >= GH || ((c * PC + 1 - px) / ax) ** 2 + ((r * PC + 1 - py) / ay) ** 2 > 1) continue;
        const i = r * GW + c;
        if (erase) { if (F[i]) { F[i] = 0; n--; did++; } }
        else if (!F[i] && did < room && ok(c * PC + 1, r * PC + 1)) { F[i] = 1; n++; did++; }
      }
    }
    if (did) mark(Math.min(fx, x) - rx * 1.3 - K - 3, Math.min(fy, y) - ry * 1.3 - K - 3, Math.max(fx, x) + rx * 1.3 + K + 3, Math.max(fy, y) + ry * 1.3 + K + 3);
    return did;
  }
  // One of the old round ponds, as it was: an oval with a wobble to its edge that follows from its seed. This is what
  // a pond saved before ice was painted comes back as, and what is put down by whoever does not paint.
  function stamp(x, y, seed) {
    const r = rng(seed * 131 + 7), p = { x, y, ph: [r() * 6.283, r() * 6.283, r() * 6.283] };
    let did = 0;
    for (let cy = Math.max(0, Math.floor((y - 26) / PC)); cy <= Math.min(GH - 1, Math.floor((y + 26) / PC)); cy++) for (let cx = Math.max(0, Math.floor((x - 50) / PC)); cx <= Math.min(GW - 1, Math.floor((x + 50) / PC)); cx++) {
      if (F[cy * GW + cx] || pondD(p, cx * PC + 0.5, cy * PC + 0.5) >= 1) continue;
      F[cy * GW + cx] = 1; n++; did++;
    }
    if (did) mark(x - 60, y - 36, x + 60, y + 36);
    return did;
  }
  // all of one pond's ice, gone
  function clear(p) {
    if (!p.pid) return;
    for (let i = 0; i < N; i++) if (F[i] && own[i] === p.pid) { F[i] = 0; n--; }
    touch(p);
  }

  /* ---------- which ice is which pond ---------- */
  // After any change to the paint: find the sheets, and say which pond each is. A sheet is the pond most of it was
  // before; one that is two ponds run together is the more skated of them, and has the skating of both; one that is
  // nobody's is a new pond. Then how far out every cell is, and what follows from each pond's shape. Says which ponds
  // were made and which are gone.
  function sync() {
    const list = G.ponds().filter(p => !p.dead), made = [], lost = [];
    byId.clear();
    for (const p of list) {
      if (!p.pid) p.pid = nextId++;
      byId.set(p.pid, p);
      if (p.ice) continue;
      let i = cell(p.x, p.y);                              // a pond out of a save: it is whichever sheet lies under it
      if (!F[i]) { let bd = 400; i = -1; for (let j = 0; j < N; j++) if (F[j] && !own[j]) { const d = ((j % GW) * PC - p.x) ** 2 + (((j / GW) | 0) * PC - p.y) ** 2 * 4; if (d < bd) { bd = d; i = j; } } }
      if (i >= 0 && !own[i]) own[i] = p.pid;
    }
    lab.fill(0);
    const comps = [], stack = [];
    for (let i = 0; i < N; i++) {
      if (!F[i] || lab[i]) continue;
      const c = { cells: [], votes: new Map(), p: null, v: 0, c0: GW, r0: GH, c1: 0, r1: 0 };
      stack.push(i); lab[i] = 1;
      while (stack.length) {
        const j = stack.pop(), x = j % GW, y = (j / GW) | 0;
        c.cells.push(j);
        if (x < c.c0) c.c0 = x; if (x > c.c1) c.c1 = x; if (y < c.r0) c.r0 = y; if (y > c.r1) c.r1 = y;
        if (own[j]) c.votes.set(own[j], (c.votes.get(own[j]) || 0) + 1);
        if (x > 0 && F[j - 1] && !lab[j - 1]) { lab[j - 1] = 1; stack.push(j - 1); }
        if (x < GW - 1 && F[j + 1] && !lab[j + 1]) { lab[j + 1] = 1; stack.push(j + 1); }
        if (y > 0 && F[j - GW] && !lab[j - GW]) { lab[j - GW] = 1; stack.push(j - GW); }
        if (y < GH - 1 && F[j + GW] && !lab[j + GW]) { lab[j + GW] = 1; stack.push(j + GW); }
      }
      if (c.cells.length < LEAST) {                        // too little to be anything: it melts
        for (const j of c.cells) F[j] = 0;
        n -= c.cells.length;
        mark(c.c0 * PC - K - 3, c.r0 * PC - K - 3, c.c1 * PC + K + 4, c.r1 * PC + K + 4);
      } else comps.push(c);
    }
    const pick = new Map();
    for (const c of comps) for (const [id, v] of c.votes) { const p = byId.get(id); if (p) { const b = pick.get(p); if (!b || v > b.v) pick.set(p, { c, v }); } }
    for (const p of list) {
      const b = pick.get(p);
      if (!b) { lost.push(p); continue; }
      const q = b.c.p;
      if (!q) { b.c.p = p; b.c.v = b.v; }
      else if (p.uses > q.uses || (p.uses === q.uses && b.v > b.c.v)) { p.uses += q.uses; lost.push(q); b.c.p = p; b.c.v = b.v; }
      else { q.uses += p.uses; lost.push(p); }
    }
    for (const p of lost) { touch(p); byId.delete(p.pid); G.gone(p); }
    own.fill(0);
    for (const c of comps) {
      if (!c.p) { c.p = G.born((c.cells[0] % GW) * PC + 1, ((c.cells[0] / GW) | 0) * PC + 1); c.p.pid = nextId++; byId.set(c.p.pid, c.p); made.push(c.p); }
      for (const j of c.cells) own[j] = c.p.pid;
    }
    // how far each cell of ice is from the nearest snow: two sweeps, each cell taking the least of its neighbours' and a step
    raw.fill(0); deep.fill(0);
    let c0 = GW, r0 = GH, c1 = -1, r1 = -1;
    for (const c of comps) { c0 = Math.min(c0, c.c0); r0 = Math.min(r0, c.r0); c1 = Math.max(c1, c.c1); r1 = Math.max(r1, c.r1); }
    const v = (c, r) => c < 0 || r < 0 || c >= GW || r >= GH ? 0 : raw[r * GW + c];
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (F[r * GW + c]) raw[r * GW + c] = 1e9;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const i = r * GW + c;
      if (F[i]) raw[i] = Math.min(raw[i], v(c - 1, r) + 2, v(c, r - 1) + 4, v(c - 1, r - 1) + 4.472, v(c + 1, r - 1) + 4.472, v(c - 2, r - 1) + 5.657, v(c + 2, r - 1) + 5.657);
    }
    for (let r = r1; r >= r0; r--) for (let c = c1; c >= c0; c--) {
      const i = r * GW + c;
      if (F[i]) raw[i] = Math.min(raw[i], v(c + 1, r) + 2, v(c, r + 1) + 4, v(c + 1, r + 1) + 4.472, v(c - 1, r + 1) + 4.472, v(c + 2, r + 1) + 5.657, v(c - 2, r + 1) + 5.657);
    }
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {      // and smoothed a little, so that `lean` turns gently
      const i = r * GW + c;
      if (F[i]) deep[i] = (v(c - 1, r - 1) + v(c, r - 1) + v(c + 1, r - 1) + v(c - 1, r) + raw[i] + v(c + 1, r) + v(c - 1, r + 1) + v(c, r + 1) + v(c + 1, r + 1)) / 9;
    }
    for (const c of comps) {
      const p = c.p, was = p.ice, I = { n: c.cells.length, x0: c.c0 * PC, y0: c.r0 * PC, x1: c.c1 * PC + 1, y1: c.r1 * PC + 1, rim: [] };
      let top = 0, sx = 0, sy = 0;
      for (const j of c.cells) {
        const x = j % GW, y = (j / GW) | 0;
        if (deep[j] > top) top = deep[j];
        sx += x; sy += y;
        if (x === 0 || y === 0 || x === GW - 1 || y === GH - 1 || !F[j - 1] || !F[j + 1] || !F[j - GW] || !F[j + GW]) I.rim.push(j);
      }
      sx /= I.n; sy /= I.n;
      // the pond's place is the middle of its ice: the deepest of it, and of that the nearest to the middle of the sheet.
      // It stays where it was while that is still nearly so, so that a little painting does not move everything on it.
      // (and where a save had it, so that a scene opens as it was left)
      let m = cell(p.x, p.y);
      if (own[m] !== p.pid || deep[m] < top * 0.9) {
        let bd = 1e18;
        for (const j of c.cells) if (deep[j] >= top * 0.97) { const d = (j % GW - sx) ** 2 + (((j / GW) | 0) - sy) ** 2 * 4; if (d < bd) { bd = d; m = j; } }
      }
      p.x = (m % GW) * PC + 1; p.y = ((m / GW) | 0) * PC + 1;
      I.deep = top; I.ring = clamp(top * 0.45, 2.5, 15);
      // hockey wants a straight run through the middle, with room for a goal at either end
      const open = (x, y) => depth(x, y) >= 6.5 && depth(x, y - 4) > 2 && depth(x, y + 5) > 2;
      let L = 0, Rt = 0;
      while (L < 34 && open(p.x - L - 1, p.y + 1)) L++;
      while (Rt < 34 && open(p.x + Rt + 1, p.y + 1)) Rt++;
      I.span = Math.min(L, Rt) >= 18 ? Math.min(L, Rt, 30) : 0;
      // the bench stands on the far bank, straight up from the middle; the fishing hole is a little to one side of it
      let yb = p.y;
      while (yb > 0 && at(p.x, yb - 1)) yb--;
      I.bench = [p.x, yb - 4];
      I.hole = [p.x, p.y];
      for (const [dx, dy] of [[11, 3], [8, 3], [-11, 3], [6, 2], [0, 2]]) if (depth(p.x + dx, p.y + dy) >= 4 && at(p.x + dx + 6, p.y + dy + 3)) { I.hole = [p.x + dx, p.y + dy]; break; }
      I.sig = [I.n, p.x, p.y, Math.round(top), I.span].join();
      p.ice = I;
      if (!was || was.sig !== I.sig) { if (was) touch({ ice: was }); touch(p); }
    }
    return { made, lost };
  }

  /* ---------- the bank ---------- */
  // The nearest bit of a pond's bank to a spot: somewhere to stand in the snow just off the ice (`out` px off it), and
  // (ix, iy), the ice just inside it.
  function bank(p, x, y, out = 3.8) {
    const I = p.ice;
    if (!I || !I.rim.length) return { x: p.x, y: p.y, ix: p.x, iy: p.y };
    let best = I.rim[0], bd = 1e18;
    for (const j of I.rim) { const dx = (j % GW) * PC + 1 - x, dy = (((j / GW) | 0) * PC + 1 - y) * 2, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = j; } }
    const cx = (best % GW) * PC + 1, cy = ((best / GW) | 0) * PC + 1;
    let [gx, gy] = lean(cx, cy);
    if (!gx && !gy) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!at(cx + dx * PC, cy + dy * PC)) { gx = -dx; gy = -dy; break; }      // a spit too thin to say which way is in
    let ox = cx - gx * (1 + out), oy = cy - gy * (1 + out / 2);
    if (at(ox, oy)) { ox = cx - gx * (4 + out); oy = cy - gy * (2.5 + out / 2); }
    return { x: ox, y: oy, ix: cx + gx * 3, iy: cy + gy * 1.5 };
  }
  // How far a spot is from a pond's ice, on the ground (0 on it).
  function gap(p, x, y) {
    const I = p.ice;
    if (!I) return Math.hypot(p.x - x, (p.y - y) * 2);
    if (at(x, y) && own[cell(x, y)] === p.pid) return 0;
    let bd = 1e18;
    for (const j of I.rim) { const dx = (j % GW) * PC + 1 - x, dy = (((j / GW) | 0) * PC + 1 - y) * 2, d = dx * dx + dy * dy; if (d < bd) bd = d; }
    return Math.sqrt(bd);
  }

  /* ---------- the picture ---------- */
  // Hairline cracks. They belong to the place and not to the pond, so painting more ice never moves the ones there are:
  // one starts in most squares of a coarse lattice over the world, and shows wherever it runs over ice.
  function cracks(x0, y0, W, H) {
    const m = new Uint8Array(W * H), LX = 34, LY = 19;
    for (let cy = Math.floor((y0 - 16) / LY); cy <= Math.floor((y0 + H + 16) / LY); cy++) for (let cx = Math.floor((x0 - 24) / LX); cx <= Math.floor((x0 + W + 24) / LX); cx++) {
      if (hash2(cx * 7 + 3, cy * 13 + 1) > 0.85) continue;
      const r = rng(cx * 9173 + cy * 331 + 5), len = 12 + r() * 10;
      let x = (cx + r()) * LX, y = (cy + r()) * LY, a = r() * 6.28;
      for (let s = 0; s < len; s++) {
        a += (r() - 0.5) * 0.7; x += Math.cos(a); y += Math.sin(a) * 0.6;
        const px = Math.round(x) - x0, py = Math.round(y) - y0;
        if (px >= 0 && py >= 0 && px < W && py < H) m[py * W + px] = 1;
      }
    }
    return m;
  }
  // Redraw the ice inside a pixel rectangle. The far bank throws its shade onto the ice and the near one is a bright
  // lip, as with a path; out from the bank it is darker toward the middle, dusted with snow in patches (all over, on a
  // pond nobody skates on), and on a pond that is looked after there is a line swept where the skaters go round.
  function redraw(x0, y0, x1, y1) {
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(WW - 1, x1); y1 = Math.min(WH - 1, y1);
    if (x1 < x0 || y1 < y0) return;
    const W = x1 - x0 + 1, H = y1 - y0 + 1, w = W + 2, h = H + 2, Fd = blur(F, x0 - 1, y0 - 1, w, h), S = new Float32Array(w * h);      // a pixel more all round, to measure slope
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (Fd[y * w + x] > 0.3) S[y * w + x] = depth(x0 + x - 0.5, y0 + y - 0.5);
    const crack = cracks(x0, y0, W, H), im = g.createImageData(W, H), d = im.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const X = x0 + x, Y = y0 + y, i = (y + 1) * w + x + 1, f = Fd[i];
      if (f < 0.05) continue;
      const T = 0.5 + (fbm(X / 13 + 5, Y / 13 + 2) - 0.5) * 0.1;      // the edge wanders in and out a little
      if (f < T - 0.3) continue;
      // which bank this pixel is by: s > 0 the far one (up the screen), s < 0 the near one
      const gy = Fd[i + w] - Fd[i - w], gx = Fd[i + 1] - Fd[i - 1], s = gy / (Math.hypot(gx, gy) || 1), b = bayer(X, Y);
      let col = null;
      if (f < T) col = s > 0.25 ? (T - f < 0.3 ? BANK_FAR : null) : T - f < 0.2 ? BANK_NEAR : null;      // trampled snow along the bank
      else if (s > 0.25 && f - T < 0.36) col = FAR;
      else if (f - T < 0.15) col = RIM;
      else {
        const c = (Y >> 1) * GW + (X >> 1), id = own[c] || own[c - 1] || own[c + 1] || own[c - GW] || own[c + GW], p = byId.get(id), sd = S[i];
        const rg = p && p.ice && KEPT[p.form] ? p.ice.ring : 0, top = p && p.ice ? p.ice.deep : 30;
        if (rg && ((sd - rg) * (S[i + 1] - rg) < 0 || (sd - rg) * (S[i + w] - rg) < 0)) col = SWEPT;
        else if (crack[y * W + x] && sd > 5) col = CRACK;
        else {
          const nz = fbm(X / 15 + 20, Y / 9 + 4), dust = fbm(X / 9 + 50, Y / 6 + 31);
          if (dust > (p && p.form === 'drifted' ? 0.38 : 0.63) + b * 0.1) col = DUST;
          else if (sd > top * 0.45 && nz > 0.42 + b * 0.2) col = DARK;
          else col = nz > 0.4 + b * 0.25 ? MID : PALE;
        }
      }
      if (!col) continue;
      const o = (y * W + x) * 4;
      d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
    }
    g.putImageData(im, x0, y0);
  }
  // Add the furnishings when composing the ground. Walk stands its own models here,
  // so only the markings and the hole itself belong in both views.
  function draw(g, flat) {
    bake();
    g.drawImage(cv, 0, 0);
    for (const p of G.ponds()) {
      const I = p.ice;
      if (!I || p.dead) continue;
      if (flat && KEPT[p.form]) { const [bx, by] = I.bench; R(g, bx - 4, by, 9, 1, '#8a6a52'); R(g, bx - 4, by + 1, 1, 2, '#553d2e'); R(g, bx + 4, by + 1, 1, 2, '#553d2e'); }
      if (p.form === 'hockey' && I.span) {                 // a goal at either end: two posts, a bar and a bit of net, and a line across the middle
        if (flat) for (const s of [-1, 1]) {
          const x = p.x + s * I.span, y = p.y + 1;
          R(g, x, y - 4, 1, 8, '#b8483f'); R(g, x + s, y - 4, 2, 1, '#b8483f'); R(g, x + s, y + 3, 2, 1, '#b8483f');
          for (let j = -3; j < 3; j++) R(g, x + s * (1 + ((j + 4) % 2)), y + j, 1, 1, '#eef4fb');
        }
        for (let y = p.y - 7; y < p.y + 10; y += 2) if (depth(p.x + 0.5, y + 0.5) > 3) R(g, p.x, y, 1, 1, '#c96a62');
      }
      if (p.form === 'fishing') {                          // a hole cut through the ice, with a tip-up flag beside it
        const [hx, hy] = I.hole;
        R(g, hx, hy, 4, 3, '#dbe7f5'); R(g, hx + 1, hy + 1, 2, 1, '#22324f');
        if (!flat) continue;
        R(g, hx + 4, hy - 2, 1, 3, '#6f5340'); R(g, hx + 5, hy - 2, 1, 1, '#d2483e');
      }
    }
  }
  // Draw whatever is waiting to be drawn. True if anything was.
  function bake() {
    if (!stale.length) return false;
    let list = stale;
    stale = [];
    const all = list.reduce((a, r) => [Math.min(a[0], r[0]), Math.min(a[1], r[1]), Math.max(a[2], r[2]), Math.max(a[3], r[3])]);
    const area = r => Math.max(0, r[2] - r[0]) * Math.max(0, r[3] - r[1]);
    if (area(all) <= 2 * list.reduce((s, r) => s + area(r), 0)) list = [all];      // patches that lie together are one patch
    for (const [a, b, c, e] of list) redraw(a, b, c, e);
    return true;
  }

  /* ---------- keeping it ---------- */
  // the paint, as runs of cells: where each starts and how long it is
  function keep() {
    const out = [];
    for (let i = 0; i < N; i++) if (F[i]) { let j = i; while (j < N && F[j]) j++; out.push(i, j - i); i = j; }
    return out;
  }
  function restore(runs) {
    for (let k = 0; k + 1 < runs.length; k += 2) for (let i = Math.max(0, runs[k] | 0), e = Math.min(N, i + (runs[k + 1] | 0)); i < e; i++) if (!F[i]) { F[i] = 1; n++; }
    mark(0, 0, WW - 1, WH - 1);
  }

  return { F, GW, GH, PC, draw, cells: () => n, at, pondAt, depth, lean, paint, stamp, clear, sync, bank, gap, touch, keep, restore };
}
