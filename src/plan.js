// The lie of the village that Watch builds toward (src/kiosk.js). Left to score each thing against its neighbours
// alone, a builder that never takes anything away ends up with a muddle: what was the edge of the clearing at ten
// minutes is the middle of the village at two hours. So the whole map is thought out once, before the first pine goes
// in, and everything is put where it will still look right when the last plot is bought.
//
// There are two kinds of plan, and a world keeps the one it was begun under (it is saved with it, as its land is):
//
//   0, the ladder: a street right across the map, a lane behind it and one in front, and two cross lanes. Every world
//      has the same ladder, with its own bends. It is what Watch built toward at first, and still does in a world from
//      then, so that a village half built is finished the way it was begun.
//   1, winding ways: no two worlds have the same skeleton. A way is found across the land as somebody on foot would
//      find it (round a bank, through the gap in it, a little wide of the straight line), the houses stand where
//      there is level ground beside a way, at odd distances from it and from each other, and the woods fill in behind.
//
// Either way the picture, from the back of the scene to the front, keeps to one rule: nothing tall is planned in front
// of anything it would hide. A house has pines close behind it, to stand dark against, and open snow in front.
//
// It is all worked out from the world's own number (and its land, which comes from the same number), so it comes out
// the same every time the world is opened. There is nothing of the game in here: only where things would go.
//
// What a plan is, whichever kind (src/kiosk.js reads nothing else):
//   ways      each a list of points 6 px apart, in the order it would be walked; the street first
//   wanted    which stretches of them there is a use for yet, given what stands (one test for each way)
//   lots      where the houses go, in the order they are built
//   keep      ground the village will want for itself: 'civic', 'green', or 'verge' (the edge of the green)
//   pond, oak, tree   the first pond, on the green; the oak between the first two houses; the village's pine
//   wood, cells, room   where the pines go, and how many of them a plot comes to
//   meadow    open snow outside the village with no wood planned on it
//   meets     where two ways meet
//   high      is a spot beside the stretch of the street the shops will want?
//   rank      the order to buy land in
import { clamp, fbm, hash2 } from './util.js';

export const PLAN = 1;                                   // the kind of plan a world begun now is built toward
const C = 8;                                             // the wood is planned on a grid of 8 px cells
const PINES = 232;                                       // how many pines the whole map is planned for (it holds 240)

export function makePlan(world, COLS, ROWS, CW, CH, land, kind) {
  return kind ? winding(world, COLS, ROWS, CW, CH, land) : ladder(world, COLS, ROWS, CW, CH);
}

// No tree on a way, or just in front of one, where it would hide it; nor on a house lot, nor in front of it. Then the
// wood as a list of cells, and what it comes to on each plot.
function thin(woodG, gw, gh, ways, lots, COLS, ROWS, CW, CH) {
  const clear = (x, y) => { const cx = Math.floor(x / C), cy = Math.floor(y / C); if (cx >= 0 && cy >= 0 && cx < gw && cy < gh) woodG[cy * gw + cx] = 0; };
  for (const w of ways) for (const p of w.pts) for (let y = p.y - 8; y <= p.y + 40; y += C) for (let x = p.x - 12; x <= p.x + 12; x += C) clear(x, y);
  for (const l of lots) for (let y = l.y - 26; y <= l.y + 46; y += C) for (let x = l.x - 58; x <= l.x + 58; x += C) clear(x, y);
  const cells = [], room = new Float32Array(COLS * ROWS);
  for (let cy = 0; cy < gh; cy++) for (let cx = 0; cx < gw; cx++) {
    const code = woodG[cy * gw + cx];
    if (!code) continue;
    const x = cx * C + 4, y = cy * C + 4;
    cells.push({ x, y, band: code > 1 });
    room[Math.floor(y / CH) * COLS + Math.floor(x / CW)] += C * C / (code > 1 ? 180 : 200);
  }
  return { cells, room: (c, r) => room[r * COLS + c], wood: (x, y) => x < 0 || y < 0 || x >= gw * C || y >= gh * C ? 0 : woodG[Math.floor(y / C) * gw + Math.floor(x / C)] };
}

/* ---------- the ladder ---------- */
// From the back of the scene to the front:
//   a wood along the top, behind everything
//   the north lane, with a row of houses along its far side
//   a broken line of pines close behind the next row, so that every roof has something dark to stand against
//   the street, right across the map, with the first two houses on it, an oak between them, and room left along it
//     for shops
//   the green, in front of the street: a pond, with one pine at its head, and otherwise kept open for the square and whatever
//     else the village builds
//   the south lane, with a house or two either side of the green
//   open snow in front, for ponds and hills, with a few groves out at the sides
// Two cross lanes join the three rows into a ladder.
function ladder(world, COLS, ROWS, CW, CH) {
  const WW = COLS * CW, WH = ROWS * CH, gx = WW / 2;
  const h = k => hash2(world | 0, 7919 + k);             // this world's own numbers, 0 to 1
  const ph = k => h(k) * 6.283;
  const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const flip = h(0) < 0.5 ? -1 : 1;                      // which side things are begun on

  // The street's height at x: nearly level across the starting plots, with longer swings further out. The two lanes
  // follow it, a row of houses and a band of trees away, each with a little wander of its own.
  const street = x => { const o = x - gx; return WH / 2 + 14 + 6 * Math.sin(o / 140 + ph(1)) + 2.5 * Math.sin(o / 47 + ph(2)) + 20 * Math.sin(o / 230 + ph(3)) * smooth((Math.abs(o) - 150) / 250); };
  const north = x => street(x) - 130 + 3 * Math.sin((x - gx) / 90 + ph(4));
  const south = x => street(x) + 150 + 5 * Math.sin((x - gx) / 100 + ph(5));
  const CROSS = [-104, 118];                             // the cross lanes, either side of the first two houses
  const crossX = k => y => gx + CROSS[k] + 4 * Math.sin(y / 40 + ph(6 + k));

  // Each way as a list of points, 6 px apart, in the order it would be walked.
  const along = (x0, x1, f) => { const pts = []; for (let x = x0; x <= x1; x += 6) pts.push({ x, y: Math.round(f(x)) }); return pts; };
  const down = k => {
    const x = gx + CROSS[k], f = crossX(k), y0 = Math.round(north(x)), y1 = Math.round(south(x)), pts = [];
    for (let y = y0; y < y1; y += 6) pts.push({ x: Math.round(f(y)), y });
    pts.push({ x: Math.round(f(y1)), y: y1 });
    return pts;
  };
  const ways = [
    { name: 'street', pts: along(gx - 468, gx + 468, street) },
    { name: 'cross', pts: down(0) }, { name: 'cross', pts: down(1) },
    { name: 'north', pts: along(gx - 306, gx + 312, north) },
    { name: 'south', pts: along(gx - 302, gx + 308, south) }
  ];
  // Is a planned way within (rx, ry) of a spot?
  const onWay = (x, y, rx = 7, ry = 5) => ways.some(w => w.pts.some(p => Math.abs(p.x - x) < rx && Math.abs(p.y - y) < ry));
  // Which stretches there is a use for: the street as far along as anything stands on it (and right across, once all
  // the land is yours), a lane as far as the houses on it and back to the cross lane that joins it to the street.
  function wanted(homes, others, whole) {
    const things = homes.concat(others);
    const reach = whole ? 1e9 : Math.max(112, ...things.filter(t => Math.abs(t.y - street(t.x)) < 80).map(t => Math.abs(t.x - gx) + 64));
    const meet = [ways[1].pts[0].x, ways[2].pts[0].x];
    const row = f => {
      const hs = homes.filter(c => Math.abs(c.y + 15 - f(c.x)) < 16);
      if (!hs.length) return null;
      const lo = Math.min(...hs.map(c => c.x)) - 34, hi = Math.max(...hs.map(c => c.x)) + 44;
      const j = Math.abs(meet[0] - (lo + hi) / 2) < Math.abs(meet[1] - (lo + hi) / 2) ? meet[0] : meet[1];
      return [Math.min(lo, j - 6), Math.max(hi, j + 6)];
    };
    const n = row(north), s = row(south), within = (r, x) => r && x >= r[0] && x <= r[1];
    return [p => Math.abs(p.x - gx) <= reach, p => p.y < street(p.x) ? within(n, meet[0]) : within(s, meet[0]), p => p.y < street(p.x) ? within(n, meet[1]) : within(s, meet[1]),
      p => within(n, p.x), p => within(s, p.x)];
  }

  // Where the houses go, in the order they are built: the first two on the street, on the starting plots, then a
  // row at a time out from the middle. Each stands a door's depth back from its lane, no two quite in line. They go in
  // front of the street and behind it turn and turn about, so that the middle of the village stays where the green is:
  // the middle is where the village looks first for somewhere to build. The last two are spares.
  const ROW = { M: street, N: north, S: south };
  const LOTS = [['M', -62], ['M', 62], ['S', -156], ['S', 160], ['N', -52], ['N', 52], ['S', -260], ['S', 264], ['N', -156], ['N', 156], ['N', -260], ['N', 260], ['M', -346], ['M', 346]];
  if (flip < 0) for (let k = 0; k < LOTS.length; k += 2) LOTS.splice(k, 2, LOTS[k + 1], LOTS[k]);
  const lots = LOTS.map(([row, o], k) => {
    const x = Math.round(gx + o + (row === 'M' ? 0 : (h(20 + k) - 0.5) * 8));
    return { row, k, x, y: Math.round(ROW[row](x) - 15 - (row === 'M' ? 0 : h(40 + k) * 6)) };
  });
  // The first pond, on the green, where the first two houses look out on it: far enough down that there is room
  // between it and the street for their fires. And the oak that stands between the two of them, in a gap too narrow
  // for the village to build in.
  const px = gx - 36, pond = { x: px, y: Math.round(street(px) + 78) };
  const oak = { x: gx + 10, y: Math.min(lots[0].y, lots[1].y) - 5 };
  // One pine at the head of the green, across the street from the oak and near enough to both doors to be hung with
  // lights: the village's tree. (It stands clear of the side of the green the hall and the square will want.)
  const tree = { x: gx, y: Math.round(street(gx) + 20) };

  // Ground the village will want for itself. 'civic' is the far side of the street beyond the first two houses, where
  // shops go, and the hall; 'green' is the open ground in front of the street; 'verge' is the strip of the green along
  // the street and along the south lane, where a lantern or a snowman is no trouble to anyone.
  function keep(x, y) {
    const o = x - gx, d = y - street(x);
    if (d > -46 && d < 4 && ((o > -302 && o < -112) || (o > 126 && o < 302))) return 'civic';
    if (o > -98 && o < 112 && d >= 5 && y < south(x) - 7) return d < 26 || y > south(x) - 24 ? 'verge' : 'green';
    return '';
  }
  // Inside the village: the block the three rows stand in.
  const inBlock = (x, y) => Math.abs(x - gx) <= 345 && y > north(x) - 104 && y < south(x) + 34;

  // The wood. Three bands of pines inside the village, each behind a row of houses and broken into clumps so that the
  // row behind shows through; and out beyond it a few groves, wherever a slow noise is highest. The top of the map is
  // favoured (a wood behind everything), then the sides; the snow in front of the village is left open.
  const gw = Math.ceil(WW / C), gh = Math.ceil(WH / C), woodG = new Uint8Array(gw * gh), outer = [];
  let inBands = 0;
  for (let cy = 2; cy < gh - 1; cy++) for (let cx = 1; cx < gw - 1; cx++) {
    const x = cx * C + 4, y = cy * C + 4, o = Math.abs(x - gx), d = y - street(x), g = y - north(x), e = y - south(x);
    let code = 0;
    if (o <= 336 && g >= -104 && g <= -74 && fbm(x / 36 + ph(10), 8.3) > 0.36) code = 2;                    // behind the north row
    else if (o <= 318 && d >= -86 && d <= -70 && fbm(x / 30 + ph(11), 1.7) > 0.42) code = 3;                 // behind the street
    else if (o >= 126 && o <= 326 && e >= -98 && e <= -78 && fbm(x / 30 + ph(12), 5.1) > 0.45) code = 3;     // behind the south row
    else if (!inBlock(x, y)) {
      const zw = g < -104 ? 1 + (o < 380 ? 0.25 * clamp(1 + (g + 104) / 80, 0, 1) : 0) : e >= 34 ? (o < 230 && e < 120 ? 0 : 0.6) : 0.85;
      if (zw) outer.push({ i: cy * gw + cx, f: zw * (0.2 + fbm(x / 150 + ph(13), y / 100 + ph(14))) });
    }
    if (code) { woodG[cy * gw + cx] = code; inBands++; }
  }
  outer.sort((a, b) => b.f - a.f);
  for (const c of outer.slice(0, Math.round((PINES - inBands * C * C / 180) * 200 / (C * C)))) woodG[c.i] = 1;
  const { cells, room, wood } = thin(woodG, gw, gh, ways, lots, COLS, ROWS, CW, CH);

  // The order to buy land in: the rest of the green, the plots the street's shops will stand on, then a row at a
  // time out from the middle, in front and behind turn and turn about, and after the village itself whatever is nearest.
  const c0 = COLS / 2 - 1, r0 = ROWS / 2 - 1;            // the top left of the four starting plots
  const SEQ = [[0, 2], [1, 2], [-1, 0], [-1, 1], [2, 0], [2, 1], [-1, 2], [2, 2], [0, -1], [1, -1], [0, 3], [1, 3], [0, -2], [1, -2], [-1, 3], [2, 3], [-1, -1], [2, -1], [-1, -2], [2, -2],
    [-2, 0], [-2, 1], [3, 0], [3, 1], [-2, 2], [3, 2], [-2, -1], [3, -1], [-2, 3], [3, 3], [-2, -2], [3, -2]];
  const order = new Map(SEQ.map(([dc, dr], k) => [(r0 + dr) * COLS + c0 + (flip < 0 ? 1 - dc : dc), k]));
  const rank = (c, r) => order.has(r * COLS + c) ? order.get(r * COLS + c) : 100 + Math.hypot(c - c0 - 0.5, (r - r0 - 0.5) * 1.3) * 10;

  return {
    kind: 0, name: 'ladder', ways, wanted, onWay, lots, pond, oak, tree, keep, wood, cells, room, rank,
    // open snow outside the village with no wood planned on it: where ponds and hills go, and a pine on its own
    meadow: (x, y) => !inBlock(x, y) && !wood(x, y),
    // where two ways meet: good places for a well
    meets: [0, 1].flatMap(k => [street, north, south].map(f => { const x = gx + CROSS[k]; return { x, y: f(x) }; })),
    // beside the street, where it will be lit first
    high: (x, y) => Math.abs(y - street(x)) < 14 && Math.abs(x - gx) < 310
  };
}

/* ---------- winding ways ---------- */
// Every world begins the same way, because every world begins on the same four level plots: a short stretch of street
// across them, two houses on its far side with an oak between, and the green in front with a pond on it. What differs
// is everything beyond: which of four skeletons the ways make, how each of them bends, and so where the houses, the
// shops' ground and the woods fall.
//
//   a long street   one street in a slow S right across the map, with three lanes off it at odd angles
//   a ring          a lane that leaves the street, goes round a big green and comes back to it, houses round the outside
//   a fork          the street parts in two at one end, with a lane behind and another away to the far corner
//   two clearings   the street goes off through a wood to a hamlet of its own, a few houses round a crossing
//
// A skeleton is only a handful of places to go by, as offsets from the middle. `route` then finds each way across the
// ground between them: what a step costs is how steep it is there (so a way goes along a bank to where it fades out,
// and through a gap), a slow noise that makes some snow dearer than the rest (so no way is straight even on a level
// field), and keeping clear of the ways there already are. `ease` takes the corners off.
function winding(world, COLS, ROWS, CW, CH, land) {
  const WW = COLS * CW, WH = ROWS * CH, gx = WW / 2, gy = WH / 2 + 14;
  const h = k => hash2(world | 0, 9173 + k), ph = k => h(k) * 6.283, pm = k => h(k) * 2 - 1;      // this world's own numbers
  const flip = h(0) < 0.5 ? -1 : 1, kind = Math.floor(h(1) * 4);
  const slope = land && land.on ? (x, y) => land.slope(x, y) : () => 0;
  const high = land && land.on ? (x, y) => land.h(x, y) : () => 0;
  const at = ([ox, oy]) => ({ x: clamp(gx + flip * ox, 30, WW - 30), y: clamp(gy + oy, 64, WH - 34) });
  const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  // how much of an oval of ground is level enough to build on, 0 to 1
  const level = (m, rx, ry) => { let n = 0, ok = 0; for (let y = -ry; y <= ry; y += 8) for (let x = -rx; x <= rx; x += 8) if ((x / rx) ** 2 + (y / ry) ** 2 < 1) { n++; if (slope(m.x + x, m.y + y) < 0.15) ok++; } return ok / n; };

  // The skeleton. `a` and `b` are the two arms of the street beyond the starting plots; each lane leaves a way
  // (`from`, by its place in the list: 0 is the street) near `at` and goes by `via`, and may come back to a way
  // (`to`). `lots` is how good a place to live it is, `south` whether houses may stand below it with their backs to it.
  // `green` is how wide and deep the green is, `civic` which stretches of the street are kept for shops (each side, as
  // distances from the middle), `forest` where a wood is wanted whatever the noise says.
  const j = (k, n) => pm(30 + k) * n;                    // a wander of up to n either way
  const s = h(2) < 0.5 ? -1 : 1, A = 46 + h(3) * 44;
  const S = [
    () => ({
      name: 'a long street',
      a: [[-250, s * A * 0.7 + j(0, 14)], [-395, s * A + j(1, 20)], [-505, s * A * 0.6 + j(2, 24)]],
      b: [[250, -s * A * 0.6 + j(3, 14)], [395, -s * A + j(4, 20)], [505, -s * A * 0.5 + j(5, 24)]],
      lanes: [
        { name: 'back lane', from: 0, at: [-176 + j(6, 22), 0], via: [[-214, -92], [-160 + j(7, 26), -176], [-36 + j(8, 30), -196 + j(9, 14)]], lots: 1 },
        { name: 'low lane', from: 0, at: [152 + j(10, 16), 0], via: [[196, 94], [136 + j(11, 26), 176], [6 + j(12, 30), 196 + j(13, 12)]], lots: 1 },
        { name: 'far lane', from: 0, at: [322 + j(14, 20), 0], via: [[352, -96], [400 + j(15, 30), -176 + j(16, 16)]], lots: 0.8 }
      ],
      green: [105, 128 + h(4) * 22], civic: [[-300, -112], [126, 296]], forest: []
    }),
    () => ({
      name: 'a ring',
      a: [[-262, j(0, 40)], [-420, j(1, 70)]],
      b: [[262, j(2, 40)], [425, j(3, 70)]],
      lanes: [
        { name: 'ring', from: 0, at: [-172, 0], via: [[-208 + j(4, 10), 78], [-150, 160 + j(5, 12)], [j(6, 30), 188 + j(7, 10)], [150, 160 + j(8, 12)], [208 + j(9, 10), 78]], to: [0, [172, 0]], lots: 1, south: 0.95 },
        { name: 'top lane', from: 0, at: [236 + j(10, 24), 0], via: [[262, -104], [196 + j(11, 30), -172 + j(12, 14)], [70 + j(13, 30), -190]], lots: 0.9 },
        { name: 'out lane', from: 1, at: [-150, 160], via: [[-250, 196 + j(14, 16)], [-360 + j(15, 30), 180 + j(16, 30)]], lots: 0.7 }
      ],
      green: [146, 172], civic: [[-306, -112], [126, 306]], forest: [], pond: [0, 96]
    }),
    () => ({
      name: 'a fork',
      a: [[-250, j(0, 36)], [-405, 16 + j(1, 60)], [-505, j(2, 70)]],
      b: [[196, -34], [318, -92 + j(3, 20)], [404, -116 + j(4, 24)], [505, -128 + j(5, 30)]],
      lanes: [
        { name: 'low road', from: 0, at: [142, 0], via: [[232, 68 + j(6, 12)], [342, 118 + j(7, 22)], [440, 140 + j(8, 26)], [505, 150 + j(9, 30)]], lots: 1 },
        { name: 'back lane', from: 0, at: [-150 + j(10, 20), 0], via: [[-204, -98], [-124 + j(11, 26), -178], [14 + j(12, 30), -194 + j(13, 12)]], lots: 1 },
        { name: 'far lane', from: 0, at: [-128 + j(14, 12), 0], via: [[-188, 92], [-252 + j(15, 20), 168], [-372 + j(16, 30), 198 + j(17, 16)]], lots: 0.9 }
      ],
      green: [105, 128 + h(4) * 22], civic: [[-300, -112], [126, 250]], forest: [[330, 10, 60, 40]]
    }),
    () => {
      // the hamlet: up in the far corner or down in the near one, whichever has the more level ground to build on
      const [, hx, hy] = [-1, 1].flatMap(v => [-398, -352, -436].map((ox, n) => { const x = ox + j(1, 14), y = v * (v < 0 ? 138 : 150) + j(0, 12); return [level(at([x, y]), 124, 60) + (v === s ? 0.06 : 0) - n * 0.02, x, y]; })).sort((p, q) => q[0] - p[0])[0];
      return {
        name: 'two clearings',
        a: [[-214, hy * 0.2], [-296, hy * 0.72], [hx + 62, hy], [hx - 86, hy + j(2, 16)]],
        b: [[250, j(3, 44)], [396, j(4, 70)]],
        lanes: [
          { name: 'hamlet lane', from: 0, at: [hx + 10, hy], via: [[hx + 30 + j(5, 14), hy - 84], [hx - 40 + j(6, 20), hy - 128]], lots: 1.1 },
          { name: 'low lane', from: 0, at: [152 + j(7, 16), 0], via: [[196, 94], [128 + j(8, 26), 178], [-4 + j(9, 30), 198 + j(10, 12)]], lots: 1 },
          { name: 'back lane', from: 0, at: [214 + j(11, 20), 0], via: [[244, -100], [176 + j(12, 26), -172], [52 + j(13, 30), -192 + j(14, 12)]], lots: 1 }
        ],
        green: [105, 128 + h(4) * 22], civic: [[-112, -112], [126, 330]], forest: [[-262, hy * 0.5 - 30, 84, 74]], hamlet: [hx, hy]
      };
    }
  ][kind]();
  const GRX = S.green[0], GD = S.green[1], gcx = gx + 7;

  /* the ground as a way finds it */
  // Cells 8 px across and 4 px up the picture, which is square on the ground.
  const AX = 8, AY = 4, NX = WW / AX, NY = WH / AY;
  const dear = new Float32Array(NX * NY), hug = new Float32Array(NX * NY), shut = new Uint8Array(NX * NY);
  for (let r = 0; r < NY; r++) for (let c = 0; c < NX; c++) {
    const x = c * AX + 4, y = r * AY + 2, sl = Math.max(slope(x - 2, y), slope(x + 2, y)), n = fbm(x / 140 + ph(5), y / 70 + ph(6));
    const edge = Math.min(x, WW - x, (y - 44) * 2, (WH - y) * 2);
    dear[r * NX + c] = 1 + Math.min(14, 34 * sl * sl) + 1.9 * n * n + (edge < 44 ? (44 - edge) / 9 : 0);
    // not across the green, nor through the first two houses' yards
    const dx = Math.abs(x - gcx) / (GRX + 14), dy = (y - gy - 8) / (GD + 12);
    if ((dy > 0 && dx * dx * dx + dy * dy * dy < 1) || (Math.abs(x - gx) < 104 && y > gy - 74 && y < gy - 6)) shut[r * NX + c] = 1;
  }
  // The way from a to b, as cell middles between the two.
  function route(a, b) {
    const ci = p => clamp(Math.floor(p.x / AX), 0, NX - 1), cj = p => clamp(Math.floor(p.y / AY), 0, NY - 1);
    const si = ci(a), sj = cj(a), gi = ci(b), gj = cj(b), goal = gj * NX + gi;
    const cost = new Float32Array(NX * NY).fill(Infinity), came = new Int32Array(NX * NY).fill(-1), done = new Uint8Array(NX * NY), heap = [];
    const push = (f, k) => { let i = heap.length; heap.push([f, k]); while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= f) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; }
      }
      return top;
    };
    // (near either end a way is let off keeping clear: it has to leave the way it begins on, and may be going to another)
    const fac = k => { const c = k % NX, r = (k / NX) | 0, e = Math.min(Math.hypot(c - si, r - sj), Math.hypot(c - gi, r - gj)) * 8; return dear[k] + (e < 64 ? 0 : hug[k] + shut[k] * 40); };
    const guess = (c, r) => { const dx = Math.abs(c - gi), dy = Math.abs(r - gj); return 8 * (Math.max(dx, dy) + 0.414 * Math.min(dx, dy)); };
    cost[sj * NX + si] = 0; push(guess(si, sj), sj * NX + si);
    while (heap.length) {
      const [, k] = pop();
      if (done[k]) continue;
      done[k] = 1;
      if (k === goal) break;
      const c = k % NX, r = (k / NX) | 0, fk = fac(k);
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const nc = c + dc, nr = r + dr;
        if ((!dc && !dr) || nc < 0 || nr < 0 || nc >= NX || nr >= NY) continue;
        const n = nr * NX + nc;
        if (done[n]) continue;
        const g = cost[k] + (dc && dr ? 11.31 : 8) * (fk + fac(n)) / 2;
        if (g < cost[n]) { cost[n] = g; came[n] = k; push(g + guess(nc, nr), n); }
      }
    }
    const out = [];
    for (let k = came[goal]; k >= 0 && k !== sj * NX + si; k = came[k]) out.push({ x: (k % NX) * AX + 4, y: ((k / NX) | 0) * AY + 2 });
    return out.reverse();
  }
  // Take the corners off a line of points (those `held` stay where they are), and space it out at 6 px.
  function ease(pts, held = () => false, turns = 14) {
    let p = pts.map(q => ({ x: q.x, y: q.y }));
    for (let n = 0; n < turns; n++) p = p.map((q, i) => i === 0 || i === p.length - 1 || held(i) ? q : { x: (p[i - 1].x + 2 * q.x + p[i + 1].x) / 4, y: (p[i - 1].y + 2 * q.y + p[i + 1].y) / 4 });
    const out = [{ x: Math.round(p[0].x), y: Math.round(p[0].y) }];
    let need = 6;
    for (let i = 1; i < p.length; i++) {
      let a = p[i - 1];
      const b = p[i];
      for (let l = gap(a, b); l >= need; l = gap(a, b)) { a = { x: a.x + (b.x - a.x) * need / l, y: a.y + (b.y - a.y) * need / l }; out.push({ x: Math.round(a.x), y: Math.round(a.y) }); need = 6; }
      need -= gap(a, b);
    }
    const end = p[p.length - 1], last = out[out.length - 1];
    if (gap(end, last) > 2.5) out.push({ x: Math.round(end.x), y: Math.round(end.y) }); else { last.x = Math.round(end.x); last.y = Math.round(end.y); }
    return out;
  }
  const through = stops => { const out = [stops[0]]; for (let i = 1; i < stops.length; i++) out.push(...route(stops[i - 1], stops[i]), stops[i]); return out; };
  // once a way is settled, the next keeps its distance from it
  function mark(pts) {
    for (const p of pts) for (let r = Math.floor(p.y / AY) - 7; r <= Math.floor(p.y / AY) + 7; r++) for (let c = Math.floor(p.x / AX) - 4; c <= Math.floor(p.x / AX) + 4; c++)
      if (c >= 0 && r >= 0 && c < NX && r < NY) hug[r * NX + c] = 2.6;
  }

  /* the ways */
  // the street across the starting plots, which is the same kind of thing in every world
  const mid = [];
  for (let o = -108; o <= 108; o += 6) mid.push({ x: gx + o, y: gy + 6 * Math.sin(o / 140 + ph(7)) + 2.5 * Math.sin(o / 47 + ph(8)) });
  const arms = [through([mid[0], ...(flip > 0 ? S.a : S.b).map(at)]).slice(1).reverse(), through([mid[mid.length - 1], ...(flip > 0 ? S.b : S.a).map(at)]).slice(1)];
  const street = ease([...arms[0], ...mid, ...arms[1]], i => i >= arms[0].length + 2 && i < arms[0].length + mid.length - 2);
  const ways = [{ name: 'street', pts: street, root: street.reduce((b, p, i) => Math.abs(p.x - gx) < Math.abs(street[b].x - gx) ? i : b, 0), lots: 0.8, south: 0 }];
  mark(street);
  const nearestOn = (w, q) => w.pts.reduce((b, p, i) => gap(p, q) < gap(w.pts[b], q) ? i : b, 0);
  for (const l of S.lanes) {
    const from = ways[l.from], i0 = nearestOn(from, at(l.at)), stops = [from.pts[i0], ...l.via.map(at)];
    const way = { name: l.name, from: l.from, at: i0, root: 0, lots: l.lots, south: l.south || 0.5 };
    if (l.to) { way.to = l.to[0]; way.toAt = nearestOn(ways[way.to], at(l.to[1])); stops.push(ways[way.to].pts[way.toAt]); }
    way.pts = ease(through(stops));
    ways.push(way);
    mark(way.pts);
  }
  const onWay = (x, y, rx = 7, ry = 5) => ways.some(w => w.pts.some(p => Math.abs(p.x - x) < rx && Math.abs(p.y - y) < ry));
  // how far each point of each way is from the middle of the village, going by the ways
  const reach = ways.map(() => null);
  ways.forEach((w, k) => {
    reach[k] = w.pts.map((p, i) => k === 0 ? Math.abs(i - w.root) * 6 : Math.min(reach[w.from][w.at] + i * 6, w.to === undefined ? 1e9 : reach[w.to][w.toAt] + (w.pts.length - 1 - i) * 6));
  });
  // (a hamlet is a middle of its own: nothing there is far out)
  if (S.hamlet) { const m = at(S.hamlet); ways.forEach((w, k) => w.pts.forEach((p, i) => { reach[k][i] = Math.min(reach[k][i], 70 + Math.hypot(p.x - m.x, (p.y - m.y) * 1.6)); })); }
  // how high up the picture the street is at x (it is asked only about the middle of the map, where it runs across)
  const streetY = x => { let b = street[0]; for (const p of street) if (Math.abs(p.x - x) < Math.abs(b.x - x)) b = p; return b.y; };

  /* ground the village will want for itself */
  // 'civic' is the far side of the street along the stretches kept for shops, and the hall; 'green' is the open ground
  // in front of the street, rounded at the corners; 'verge' is its edge, where a lantern or a snowman is no trouble to
  // anyone. Kept on a grid of 4 px cells.
  const K = 4, KW = WW / K, KH = WH / K, keepG = new Uint8Array(KW * KH);
  const isCivic = p => { const o = (p.x - gx) * flip; return S.civic.some(([a, b]) => o > a && o < b); };
  for (const p of street) if (isCivic(p)) for (let y = p.y - 45; y < p.y + 4; y += K) for (let x = p.x - 4; x <= p.x + 4; x += K) if (x >= 0 && y >= 0 && x < WW && y < WH) keepG[Math.floor(y / K) * KW + Math.floor(x / K)] = 1;
  for (let x = gcx - GRX; x <= gcx + GRX; x += K) {
    const top = streetY(x) + 5, dx = Math.abs(x - gcx) / GRX;
    for (let y = top; y < top + GD; y += K) {
      const dy = (y - top) / GD, dv = (y + 22 - top) / GD;
      if (dx * dx * dx + dy * dy * dy < 1) keepG[Math.floor(y / K) * KW + Math.floor(x / K)] = y - top < 21 || dx * dx * dx + dv * dv * dv >= 1 || Math.abs(x - gcx) > GRX - 16 ? 3 : 2;
    }
  }
  const keep = (x, y) => x < 0 || y < 0 || x >= WW || y >= WH ? '' : ['', 'civic', 'green', 'verge'][keepG[Math.floor(y / K) * KW + Math.floor(x / K)]];

  // The first pond, on the green, where the first two houses look out on it; the oak that stands between the two of
  // them, in a gap too narrow for the village to build in; and one pine at the head of the green, across the street
  // from the oak and near enough to both doors to be hung with lights: the village's tree.
  const first = [-62, 62].map((o, k) => { const x = Math.round(gx + o * flip + pm(50 + k) * 5); return { x, y: Math.round(streetY(x) - 15), way: 0, i: nearestOn(ways[0], { x, y: streetY(x) }), side: 'far' }; });
  const pox = S.pond ? gx + S.pond[0] : gx - 36, pond = { x: pox, y: Math.round(streetY(pox) + (S.pond ? S.pond[1] : 78)) };
  const oak = { x: gx + 10, y: Math.min(first[0].y, first[1].y) - 5 };
  const tree = { x: gx, y: Math.round(streetY(gx) + 20) };

  /* where the houses go */
  // Every few steps along every way, somewhere a house might stand: on the far side of a way that runs across the
  // picture, a door's depth back from it or a good deal more; on the near side now and then, far enough down that the
  // way still shows over its roof; either side of a way that runs up the picture. Each is kept only if the ground is
  // level under it, no way runs through its picture, and it is off the ground the village wants. Then the best are
  // taken one at a time, each keeping its neighbours at arm's length: better beside a lane than the street, better
  // near the middle than far out, and better where a slow noise says so, which is what leaves a gap here and a knot of
  // three houses there.
  const LEVEL = 0.17, N = 17;
  const fits = (x, y) => {
    if (x < 46 || x > WW - 46 || y < 66 || y > WH - 26) return false;
    if (land && land.on && land.slopeIn(x, y - 8, 37, 14) > LEVEL) return false;
    for (const [dx, dy] of [[0, -8], [-34, -8], [34, -8], [0, -20], [0, 4], [-30, 6], [30, 6]]) if (keep(x + dx, y + dy)) return false;
    if (Math.abs(x - pond.x) < 92 && y - pond.y > -44 && y - pond.y < 62) return false;
    for (const w of ways) for (const p of w.pts) if (Math.abs(p.x - x) < 35 && p.y - y > -52 && p.y - y < 7) return false;
    return true;
  };
  const cands = [];
  ways.forEach((w, k) => {
    for (let i = 2; i < w.pts.length - 1; i++) {
      const p = w.pts[i], a = w.pts[Math.max(0, i - 3)], b = w.pts[Math.min(w.pts.length - 1, i + 3)], steep = Math.abs(b.y - a.y) / (gap(a, b) || 1);
      const r = n => hash2(world * 31 + k * 977 + i, 4001 + n), tries = [];
      if (steep < 0.5) {
        tries.push(['far', p.x, p.y - 15 - (r(0) < 0.68 ? r(1) * 6 : 9 + r(1) * 15), 1]);
        if (k) tries.push(['near', p.x, p.y + 58 + r(2) * 9, w.south]);
        if (i % 2) tries.push(['back', p.x, p.y - 36 - r(9) * 30, 0.5]);      // (well back from the way, up a path of its own: taken where there is nowhere nearer)
      } else for (const sd of [-1, 1]) {
        tries.push(['side', p.x + sd * (47 + r(3 + sd) * 12), p.y + 6 + r(5 + sd) * 8, 0.9]);
        if (i % 2) tries.push(['back', p.x + sd * (70 + r(10 + sd) * 34), p.y + 2 + r(12 + sd) * 14, 0.5]);
      }
      for (const [side, cx, cy, sw] of tries) {
        const x = Math.round(cx), y = Math.round(cy);
        if (k === 0 && isCivic(p)) continue;
        if (S.forest.some(([fx, fy, rx, ry]) => ((x - gx - flip * fx) / rx) ** 2 + ((y - gy - fy) / ry) ** 2 < 1)) continue;
        if (!fits(x, y)) continue;
        cands.push({ x, y, way: k, i, side, s: w.lots * sw * (0.4 + 1.2 * fbm(x / 76 + ph(9), y / 48 + ph(10))) - reach[k][i] / 520 + r(8) * 0.08 });
      }
    }
  });
  cands.sort((a, b) => b.s - a.s);
  const apart = (a, b) => !(Math.abs(a.x - b.x) < 80 && Math.abs(a.y - b.y) < 66);
  const picked = first.slice();
  for (const c of cands) { if (picked.length >= N) break; if (picked.every(l => apart(l, c))) picked.push(c); }
  // (Where the land is too broken for that to find a village's worth, any level ground a short walk from a way will
  // do, the nearest to the middle first.)
  if (picked.length < 14) {
    const loose = [];
    for (let y = 70; y < WH - 26; y += 12) for (let x = 50; x < WW - 46; x += 14) {
      if (!fits(x, y)) continue;
      let b = null, bd = 150;
      ways.forEach((w, k) => w.pts.forEach((q, i) => { const d = Math.hypot(q.x - x, (q.y - y) * 1.4); if (d < bd) { bd = d; b = [k, i]; } }));
      if (b) loose.push({ x, y, way: b[0], i: b[1], side: 'loose', s: -reach[b[0]][b[1]] - bd * 2 });
    }
    loose.sort((a, b) => b.s - a.s);
    for (const c of loose) { if (picked.length >= 14) break; if (picked.every(l => apart(l, c))) picked.push(c); }
  }
  // The order they are built in: out from the middle along the ways, and to this side and that turn and turn about, so
  // that the middle of the houses stays where the green is (the middle is where the village looks first for somewhere
  // to build something of its own).
  const lots = picked.slice(0, 2), rest = picked.slice(2), heart = { x: gx, y: gy + 24 };
  while (rest.length) {
    let bi = 0, bs = 1e9;
    rest.forEach((c, i) => {
      const n = lots.length + 1, mx = (lots.reduce((t, l) => t + l.x, 0) + c.x) / n, my = (lots.reduce((t, l) => t + l.y, 0) + c.y) / n;
      const v = reach[c.way][c.i] + 2.4 * Math.hypot(mx - heart.x, (my - heart.y) * 1.6) * Math.sqrt(n);
      if (v < bs) { bs = v; bi = i; }
    });
    lots.push(rest.splice(bi, 1)[0]);
  }
  lots.forEach((l, k) => { l.k = k; });

  // Which stretches of the ways there is a use for: each as far out from where it begins as anything stands beside
  // it, and whatever joins that to the street. (A lane that comes back to a way is begun from whichever end is nearer.)
  function wanted(homes, others, whole) {
    if (whole) return ways.map(() => () => true);
    const lo = ways.map(w => w.root), hi = ways.map(w => w.root), tail = ways.map(w => w.pts.length), head = ways.map(() => false);
    const serve = (k, i, pad) => {
      const w = ways[k], n = w.pts.length;
      if (w.to !== undefined && i > n * 0.55) tail[k] = Math.min(tail[k], i - pad);
      else { head[k] = true; lo[k] = Math.min(lo[k], i - pad); hi[k] = Math.max(hi[k], i + pad); }
    };
    const beside = (t, r) => {
      let b = null, bd = r;
      ways.forEach((w, k) => w.pts.forEach((p, i) => { const d = Math.hypot(p.x - t.x, (p.y - t.y) * 1.3); if (d < bd) { bd = d; b = [k, i]; } }));
      return b;
    };
    for (const c of homes) {
      const l = lots.find(q => Math.abs(c.x - q.x) < 44 && Math.abs(c.y - q.y) < 34), b = l ? [l.way, l.i] : beside(c, 110);
      if (b) serve(b[0], b[1], 7);
    }
    for (const t of others) { const b = beside(t, 100); if (b) serve(b[0], b[1], 4); }
    lo[0] = Math.min(lo[0], ways[0].root - 19); hi[0] = Math.max(hi[0], ways[0].root + 19);
    for (let n = 0; n < ways.length; n++) ways.forEach((w, k) => {
      if (!k) return;
      if (head[k]) serve(w.from, w.at, 1);
      if (tail[k] < w.pts.length) serve(w.to, w.toAt, 1);
    });
    return ways.map((w, k) => (_, i) => (i >= lo[k] && i <= hi[k] && (k === 0 || head[k])) || i >= tail[k]);
  }

  /* the wood */
  // Pines close behind every house, and behind the ground kept for shops, broken into clumps so that whatever is
  // behind shows through; and beyond the village a few groves, wherever a slow noise is highest: behind everything for
  // choice, then the sides, and on a rise sooner than in a hollow. The snow in front of the houses is left open.
  const gw = Math.ceil(WW / C), gh = Math.ceil(WH / C), woodG = new Uint8Array(gw * gh), town = new Uint8Array(gw * gh), outer = [];
  const civic = street.filter(isCivic);
  for (let cy = 2; cy < gh - 1; cy++) for (let cx = 1; cx < gw - 1; cx++) {
    const x = cx * C + 4, y = cy * C + 4, i = cy * gw + cx;
    let code = 0, inside = !!keep(x, y), front = false, behind = true, near = 1e9;
    for (const l of lots) {
      const dx = Math.abs(x - l.x), dy = y - l.y;
      if (dx <= 64 && dy >= -92 && dy <= -56 && fbm(x / 34 + ph(11), y / 40 + l.k) > 0.4) code = 2;
      near = Math.min(near, Math.hypot(x - l.x, (y - l.y) * 1.5));
      if (dx <= 100 && dy > -100 && dy < 52) inside = true;
      if (dx < 170 && dy >= 34 && dy < 128) front = true;
      if (dx < 250 && dy > -96) behind = false;
    }
    for (const p of civic) {
      const dx = Math.abs(x - p.x), dy = y - p.y;
      if (dx <= 5 && dy >= -88 && dy <= -70 && fbm(x / 30 + ph(12), 1.7) > 0.42) code = code || 3;
      if (dx <= 16 && dy > -100 && dy < 44) inside = true;
      if (dx < 60 && dy >= 44 && dy < 110) front = true;
    }
    town[i] = inside ? 1 : 0;
    if (code && !keep(x, y)) woodG[i] = code;
    else if (!inside) {
      const deep = S.forest.reduce((m, [fx, fy, rx, ry]) => Math.max(m, 1 - ((x - gx - flip * fx) / rx) ** 2 - ((y - gy - fy) / ry) ** 2), 0);
      // (and nearer the houses sooner than far out: a village in a wood, not a wood at the edge of the map)
      const zw = ((front ? 0 : behind ? 1.1 : 0.8) + clamp(high(x, y) / 90, -0.12, 0.22)) * clamp(1.3 - near / 400, 0.4, 1.1) + (deep > 0 ? 1 + deep : 0);
      if (zw > 0.2) outer.push({ i, f: zw * (0.2 + fbm(x / 150 + ph(13), y / 100 + ph(14))) });
    }
  }
  // (what is cleared from the ways and the lots is cleared first, so that the groves make the number up)
  for (const c of outer) woodG[c.i] = 9;
  thin(woodG, gw, gh, ways, lots, COLS, ROWS, CW, CH);
  let pines = 0;
  for (let i = 0; i < woodG.length; i++) if (woodG[i] === 2 || woodG[i] === 3) pines += C * C / 180;
  outer.sort((a, b) => b.f - a.f);
  for (const c of outer) if (woodG[c.i] === 9) { if (pines < PINES) { woodG[c.i] = 1; pines += C * C / 200; } else woodG[c.i] = 0; }
  const { cells, room, wood } = thin(woodG, gw, gh, ways, lots, COLS, ROWS, CW, CH);
  const inTown = (x, y) => x >= 0 && y >= 0 && x < WW && y < WH && !!town[Math.floor(y / C) * gw + Math.floor(x / C)];

  // The order to buy land in: whatever the next house wants, the green and the shops' ground early, and each plot
  // sooner the nearer it is to a lot that is soon to be built on (land is only sold next to land that is yours).
  const ranks = new Float32Array(COLS * ROWS).fill(1e3);
  const want = (x, y, v) => { const c = clamp(Math.floor(x / CW), 0, COLS - 1), r = clamp(Math.floor(y / CH), 0, ROWS - 1); for (let q = 0; q < ROWS; q++) for (let p = 0; p < COLS; p++) ranks[q * COLS + p] = Math.min(ranks[q * COLS + p], v + 4 * Math.max(Math.abs(p - c), Math.abs(q - r))); };
  lots.forEach((l, k) => { for (const [dx, dy] of [[-33, -8], [33, -8], [0, -19], [0, 3], [0, 30]]) want(l.x + dx, l.y + dy, k * 1.5); });
  for (let x = gcx - GRX; x <= gcx + GRX; x += 30) for (let y = gy + 10; y < gy + GD; y += 30) want(x, y, 1);
  civic.forEach(p => want(p.x, p.y - 20, 2.5 + Math.abs(p.x - gx) / 60));
  const rank = (c, r) => ranks[r * COLS + c] + Math.hypot(c - COLS / 2 + 0.5, (r - ROWS / 2 + 0.5) * 1.3) * 0.2;

  return {
    kind: 1, name: S.name, ways, wanted, onWay, lots, pond, oak, tree, keep, wood, cells, room, rank,
    meadow: (x, y) => !inTown(x, y) && !wood(x, y),
    meets: ways.slice(1).flatMap(w => [w.pts[0]].concat(w.to === undefined ? [] : [w.pts[w.pts.length - 1]])),
    high: (x, y) => civic.some(p => Math.abs(p.x - x) < 8 && Math.abs(p.y - y) < 14)
  };
}
