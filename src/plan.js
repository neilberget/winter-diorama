// The lie of the land that Watch builds toward (src/kiosk.js). Left to score each thing against its neighbours alone,
// a builder that never takes anything away ends up with a muddle: what was the edge of the clearing at ten minutes is
// the middle of the village at two hours. So the whole map is thought out once, before the first pine goes in, and
// everything is put where it will still look right when the last plot is bought.
//
// The picture it works toward, from the back of the scene to the front:
//   a wood along the top, behind everything
//   the north lane, with a row of houses along its far side
//   a broken line of pines close behind the next row, so that every roof has something dark to stand against
//   the street, right across the map, with the first two houses on it, an oak between them, and room left along it
//     for shops
//   the green, in front of the street: a pond, with one pine at its head, and otherwise kept open for the square and whatever
//     else the village builds
//   the south lane, with a house or two either side of the green
//   open snow in front, for ponds and hills, with a few groves out at the sides
// Nothing tall is planned in front of anything it would hide. Two cross lanes join the three rows into a ladder.
//
// It is all worked out from the world's own number, so each world has its own bends and its own woods, and comes out
// the same every time it is opened. There is nothing of the game in here: only where things would go.
import { clamp, fbm, hash2 } from './util.js';

const C = 8;                                             // the wood is planned on a grid of 8 px cells
const PINES = 232;                                       // how many pines the whole map is planned for (it holds 240)

export function makePlan(world, COLS, ROWS, CW, CH) {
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
  // and no tree on a way, or just in front of one, where it would hide it
  for (const w of ways) for (const p of w.pts) for (let y = p.y - 8; y <= p.y + 40; y += C) for (let x = p.x - 12; x <= p.x + 12; x += C) {
    const cx = Math.floor(x / C), cy = Math.floor(y / C);
    if (cx >= 0 && cy >= 0 && cx < gw && cy < gh) woodG[cy * gw + cx] = 0;
  }
  // nor on a house lot, nor in front of it
  for (const l of lots) for (let y = l.y - 26; y <= l.y + 46; y += C) for (let x = l.x - 58; x <= l.x + 58; x += C) woodG[Math.floor(y / C) * gw + Math.floor(x / C)] = 0;
  const cells = [], room = new Float32Array(COLS * ROWS);
  for (let cy = 0; cy < gh; cy++) for (let cx = 0; cx < gw; cx++) {
    const code = woodG[cy * gw + cx];
    if (!code) continue;
    const x = cx * C + 4, y = cy * C + 4;
    cells.push({ x, y, band: code > 1 });
    room[Math.floor(y / CH) * COLS + Math.floor(x / CW)] += C * C / (code > 1 ? 180 : 200);
  }
  const wood = (x, y) => x < 0 || y < 0 || x >= WW || y >= WH ? 0 : woodG[Math.floor(y / C) * gw + Math.floor(x / C)];

  // The order to buy land in: the rest of the green, the plots the street's shops will stand on, then a row at a
  // time out from the middle, in front and behind turn and turn about, and after the village itself whatever is nearest.
  const c0 = COLS / 2 - 1, r0 = ROWS / 2 - 1;            // the top left of the four starting plots
  const SEQ = [[0, 2], [1, 2], [-1, 0], [-1, 1], [2, 0], [2, 1], [-1, 2], [2, 2], [0, -1], [1, -1], [0, 3], [1, 3], [0, -2], [1, -2], [-1, 3], [2, 3], [-1, -1], [2, -1], [-1, -2], [2, -2],
    [-2, 0], [-2, 1], [3, 0], [3, 1], [-2, 2], [3, 2], [-2, -1], [3, -1], [-2, 3], [3, 3], [-2, -2], [3, -2]];
  const order = new Map(SEQ.map(([dc, dr], k) => [(r0 + dr) * COLS + c0 + (flip < 0 ? 1 - dc : dc), k]));
  const rank = (c, r) => order.has(r * COLS + c) ? order.get(r * COLS + c) : 100 + Math.hypot(c - c0 - 0.5, (r - r0 - 0.5) * 1.3) * 10;

  return {
    gx, street, north, south, ways, onWay, lots, pond, oak, tree, keep, inBlock, wood, cells, rank,
    // how many pines the wood planned for a plot comes to
    room: (c, r) => room[r * COLS + c],
    // open snow outside the village with no wood planned on it: where ponds and hills go, and a pine on its own
    meadow: (x, y) => !inBlock(x, y) && !wood(x, y),
    // where two ways meet: good places for a well
    meets: [0, 1].flatMap(k => [street, north, south].map(f => { const x = gx + CROSS[k]; return { x, y: f(x) }; }))
  };
}
