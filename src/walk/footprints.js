// The overhead map reserves room around things. Here we want the part you can actually
// bump into, in model units (x across, z toward the front). A runner has shoulders too.
import { findRoute } from '../route.js';
import { STYLES } from '../cabins.js';
import { BENCHES, STALLS } from '../works.js';

const RADIUS = 2.1;
const cabins = {       // half width, depth, height to ridge
  log: [27,36,37], cottage: [26,36,39], aframe: [28,32,50], stone: [27,36,40],
  chalet: [24,36,50], porch: [26,38,37], ginger: [23,34,46], tall: [16,34,49]
};
const works = {
  hall: [36,36,38], sauna: [17,24,24], bakery: [19,28,31], smithy: [20,28,29],
  store: [15,28,49], inn: [30,32,47], barn: [24,32,48], belfry: [9,18,55]
};

function shapes(it, market, add) {
  const { type, form } = it;
  // A circle is a rounded rectangle with no straight sides.
  const disc = (r, x = 0, z = 0, height = 0) => add(x, z, 0, 0, r, height);
  const box = (x, z, w, d, height = 0) => add(x, z, w/2, d/2, 0, height);
  if (type === 'cabin' || it.wall) {
    const style = STYLES[it.style] || 'log';
    if (type === 'cabin' && style === 'mill') return disc(16, 0, -15, 52);
    const [half, depth, height] = type === 'cabin' ? cabins[style] : works[type];
    const front = type === 'inn' ? 2 : 0;
    box(0, (front-depth)/2, half*2, depth+front, form === 'rising' ? it.ay : height);
    if (type === 'cabin' && style === 'cottage') for (const x of [-7,7]) box(x, 5.5, 2, 2);
    if (type === 'inn') { box(13.5, 3, 11, 3); disc(3, 32.5, 2); }
    if (type === 'sauna') { box(19.5, -2, 7, 3); box(-20, 2, 4, 4); }
    return;
  }
  switch (type) {
    case 'square':
      if (form !== 'built') return;
      disc(10.5, 0, -10);
      for (const [x,y] of BENCHES) box(x, y*2, 13, 3);
      if (market) for (const [x,y] of STALLS) box(x, y*2, 20, 7);
      break;
    case 'pine': case 'oak': case 'yule':
      if (form === 'log') return box(.5, .5, 13, 3);
      if (form === 'felled') {
        disc(2);
        const length = (it.uses ?? 3) * 7;
        if (length) box((it.seed % 2 ? -1 : 1) * (4.5 + length/2), .5, length+1, 3);
        return;
      }
      // Allow a path under the tips, clear of the solid lower branches.
      disc(form === 'sapling' ? 1 : form === 'stump' ? 2 : type === 'oak' ? 2.5 :
        Math.max(2, Math.min(9, it.img.width * .29)), 0, 0, it.ay);
      break;
    case 'lantern': disc(1.7); break;
    case 'feeder': disc(2); break;
    case 'board': box(0, 0, 13, 2); break;
    case 'rock': disc(form === 'cairn' ? 3 : 5.5); break;
    case 'snowman':
      if (form === 'family') { disc(3.5, -3); disc(2.4, 5); }
      else disc(3.5);
      break;
    case 'well': disc(6.8, 0, -5); break;
    case 'woodpile':
      box(-8, 0, 5, 5);
      if (it.uses || form !== 'block') box(3, -3, 14, 8);
      break;
    case 'fire':
      disc(8, 0, -4);
      for (const x of [-15,15]) box(x, -4, 7, 3);
      break;
    case 'fort': box(0, -4, 25, 7); break;
    case 'gifts': box(0, 0, 12, 5); break;
  }
}

export function footprints(G, DZ) {
  let stamp = -1, market;
  const bins = new Map(), bodiesByItem = new Map(), tall = [];
  function refresh() {
    if (stamp === G.sceneStamp() && market === G.marketOn()) return;
    stamp = G.sceneStamp(); market = G.marketOn();
    bins.clear(); bodiesByItem.clear(); tall.length = 0;
    for (const it of G.items()) {
      if (it.away || it.dead) continue;
      shapes(it, market, (dx, dz, w, d, r, height) => {
        const x = it.x + dx, z = it.y * DZ + dz, radius = r + RADIUS;
        const b = { x, z, w, d, radius, height, it };
        if (!bodiesByItem.has(it)) bodiesByItem.set(it, []);
        bodiesByItem.get(it).push(b);
        if (height > 12) tall.push(b);
        // Index the expanded footprint once. Most steps only consult an empty cell.
        const min = G.cell(x-w-radius-1, (z-d-radius-1)/DZ);
        const max = G.cell(x+w+radius+1, (z+d+radius+1)/DZ);
        for (let row = Math.floor(min/G.GW); row <= Math.floor(max/G.GW); row++) {
          for (let col = min % G.GW; col <= max % G.GW; col++) {
            const i = row * G.GW + col;
            if (!bins.has(i)) bins.set(i, []);
            bins.get(i).push(b);
          }
        }
      });
    }
  }
  // Reach the nearest wall or rim, not the centre of the building. The
  // benches and stalls in the square are separate targets from the fountain.
  function edge(it, x, y) {
    let best = it, distance = Infinity;
    for (const b of bodiesByItem.get(it) || []) {
      const dx = x-b.x, dz = y*DZ-b.z;
      const u = dx - Math.max(-b.w, Math.min(b.w, dx)), v = dz - Math.max(-b.d, Math.min(b.d, dz));
      const len = Math.hypot(u,v), d = len - (b.radius - RADIUS);
      if (len && d < distance) {
        best = { x: x - u*d/len, y: y - v*d/len/DZ };
        distance = d;
      }
      if (it.type === 'square') break;
    }
    return best;
  }
  function solid(x, y, pad = 0, ignore) {
    if (x < 4 || y < 6 || x > G.WW-4 || y > G.WH-3) return true;
    const i = G.cell(x, y);
    if (G.block(i) === 3) return true;   // the spring has its own irregular shoreline
    const bodies = bins.get(i);
    if (!bodies) return false;
    for (const b of bodies) {
      if (b.it === ignore) continue;
      const dx = Math.max(0, Math.abs(x-b.x) - b.w), dz = Math.max(0, Math.abs(y*DZ-b.z) - b.d);
      if (dx*dx + dz*dz < (b.radius+pad)**2) return true;
    }
    return false;
  }
  function free(x, y) {
    x = Math.max(4, Math.min(G.WW-4, x));
    y = Math.max(6, Math.min(G.WH-3, y));
    if (!solid(x, y)) return [x,y];
    for (let r = 1; r <= 100; r++) for (let i = 0; i < 24; i++) {
      const a = i * Math.PI / 12, u = x + r*Math.cos(a), v = y + r*Math.sin(a)/DZ;
      if (!solid(u, v)) return [u,v];
    }
    return [x,y];
  }
  function clear(x, y, tx, ty, ignore) {
    const n = Math.ceil(Math.hypot(tx-x, (ty-y)*DZ) / 1.5);
    for (let k = 1; k <= n; k++) if (solid(x+(tx-x)*k/n, y+(ty-y)*k/n, 0, ignore)) return false;
    return true;
  }

  // Keep the villagers' familiar routes on worn paths if there's room. For a blocked
  // route or a tap behind a solid object, route around it on square four-unit cells.
  const size = 4, width = G.WW / size, height = G.WH * DZ / size;
  const center = (i, j) => [i*size+2, (j*size+2)/DZ];
  function nearest(x, y) {
    const i = Math.floor(x/size), j = Math.floor(y*DZ/size);
    let best, dist = Infinity;
    for (let u=i-1; u<=i+1; u++) for (let v=j-1; v<=j+1; v++) {
      const [a,b] = center(u,v), d = (x-a)**2 + ((y-b)*DZ)**2;
      if (d < dist && !solid(a,b,.65) && clear(x,y,a,b)) { best = [u,v]; dist = d; }
    }
    return best;
  }
  function route(m, tx, ty, village = false) {
    refresh();
    const [x,y] = free(m.x,m.y), end = free(tx,ty);
    const wanted = village ? G.route(m, ...end) : [end];
    let from = [x,y];
    if (wanted.every(to => { const ok = clear(...from, ...to); from = to; return ok; })) return wanted;
    const start = nearest(x,y), finish = nearest(...end);
    if (!start || !finish) return null;
    const cells = findRoute(width, height, ...start, ...finish, i => {
      const a = i % width * size + 2, b = (Math.floor(i / width) * size + 2)/DZ;
      if (solid(a,b,.65)) return 0;
      return village ? G.stepCost(G.cell(a,b)) || 3 : 1;
    });
    if (!cells) return null;
    // Keep only visible corners, checking the actual segments as well as their ends.
    const path = cells.map(([u,v]) => center(u,v));
    path.push(end);
    const out = [];
    from = [x,y];
    for (let i=0; i<path.length;) {
      let j = Math.min(path.length-1, i+12);
      while (j >= i && !clear(...from, ...path[j])) j--;
      if (j < i) return null;
      from = path[j]; out.push(from); i = j+1;
    }
    return out;
  }
  return { refresh, tall, solid, free, clear, route, edge };
}
