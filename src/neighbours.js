// Encounters between households. Keep the numbers of the people, never their
// names (which repeat) or references to their cabins (which can disappear).
import { learn } from './habits.js';
import { hash2 } from './util.js';

export function friendships() {
  let pairs = [];
  const has = (p, who) => p.a === who || p.b === who;
  const weight = (p, today) => p.score - Math.min(30, Math.max(0, today - p.last) * 3);
  function meet(a, b, day, reward) {
    if (a === b) return;
    if (a > b) [a, b] = [b, a];
    let p = pairs.find(t => t.a === a && t.b === b);
    if (!p) {
      // Four neighbours apiece. Keep the people working on something together.
      const drop = [];
      for (const id of [a, b]) {
        const known = pairs.filter(t => has(t, id));
        if (known.length < 4) continue;
        const weak = known.filter(t => !t.set).sort((x, y) => weight(x, day) - weight(y, day))[0];
        if (!weak || weight(weak, day) >= 40) return;
        drop.push(weak);
      }
      pairs = pairs.filter(t => !drop.includes(t));
      pairs.push(p = { a, b, days: 0, last: -1, score: 0 });
    }
    if (day <= p.last) return;
    p.score = learn(p.score, reward, .45);
    p.days++; p.last = day;
    return p;
  }
  function closest(who, today) {
    let best;
    for (const p of pairs) if (has(p, who) && p.days >= 2 && (!best || weight(p, today) > weight(best, today))) best = p;
    return best;
  }
  // A second pair of friends on the same street can help with an existing
  // garland, even if the neighbours who started it are out for the afternoon.
  function project(pair, a, b) {
    return pairs.find(p => p.set && a.vils.some(v => has(p,v.who)) && b.vils.some(v => has(p,v.who))) || pair;
  }
  function restore(rows, living) {
    if (!Array.isArray(rows)) return;
    pairs = [];
    const count = new Map();
    for (const p of rows) {
      if (!p || ![p.a, p.b, p.days, p.last, p.score].every(n => Number.isSafeInteger(n) && n >= 0) ||
        p.a >= p.b || !living.has(p.a) || !living.has(p.b) || !p.days || p.score > 100 ||
        count.get(p.a) >= 4 || count.get(p.b) >= 4 || pairs.some(t => t.a === p.a && t.b === p.b)) continue;
      const { a, b, days, last, score } = p, t = { a, b, days, last, score };
      if (Number.isInteger(p.set) && p.set > 0 && p.set <= 6 && Number.isSafeInteger(p.lit) && p.lit >= 0) {
        t.set = p.set; t.lit = p.lit; t.tree = !!p.tree; t.ribbon = !!p.ribbon;
      }
      pairs.push(t);
      for (const id of [a, b]) count.set(id, (count.get(id) || 0) + 1);
    }
  }
  return { meet, closest, project, restore, keep: () => pairs, forget: who => { pairs = pairs.filter(t => !has(t, who)); } };
}

// One palette shared by the two households. A light already on an eave can
// start a fashion. Look for a tree by the way between the two front steps.
export function decoration(W, p, a, b) {
  if (p.lit === W.day() || !W.lightsOpen() || a.dead || b.dead || a === b || a.decorating || b.decorating) return;
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy * 1.5);
  if (d > 245) return;
  const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2 + 6;
  const distance = it => Math.hypot(it.x - x, (it.y - y) * 1.5);
  const set = p.set || a.lights || b.lights || 1 + Math.floor(hash2(p.a + W.world(), p.b + 401) * 6);
  const available = it => !it.by && !it.bare && !it.fall && !it.dead;
  const plain = it => available(it) && !it.lights && it.form !== 'festive' && W.canLight(it);
  const homes = W.cabins();
  const home = homes.filter(h => h.lights).length < Math.max(2, Math.ceil(homes.length * .6)) && [a,b].find(plain);
  if (home && !p.set) return { set, kind: 'home', ends: [home] };
  const trees = W.trees().filter(t => available(t) && t.form !== 'nest' && t.form !== 'owl' && distance(t) < Math.min(95, d * .5 + 22)).sort((l, r) => distance(l) - distance(r));
  if (!p.tree) {
    const tree = trees.find(t => plain(t) && ['grown','ancient','swing','treehouse','carved'].includes(t.form) && (W.onPath(t.x, t.y, 20) || distance(t) < 44));
    if (tree) return { set, kind: 'tree', ends: [tree] };
  }
  if (!p.ribbon) {
    const ends = overPath(W, [a, b, ...trees, ...W.lanterns().filter(l => distance(l) < 90)].filter(available), distance);
    if (ends) return { set, kind: 'ribbon', ends };
  }
  if (home) return { set, kind: 'home', ends: [home] };
}

// Keep the wire short and leave the skyline clear. The middle must span
// either a painted path or a real trail worn into the snow.
export function overPath(W, anchors, distance = () => 0) {
  const strings = W.strings();
  if (strings.length >= 14) return;
  const used = new Set(strings.flatMap(s => [s.a, s.b]));
  const near = anchors.filter(i => !used.has(i)).sort((a,b) => distance(a) - distance(b)).slice(0, 10);
  let best, cost = Infinity;
  for (const a of near) for (const b of near) {
    if (a.x >= b.x || Math.abs(a.y - b.y) > 28 || W.unstrung(a, b)) continue;
    const A = W.hook(a, b.x), B = W.hook(b, a.x);
    if (!A || !B || B.x - A.x < 24 || B.x - A.x > 98 || Math.abs(A.y - B.y) > 30) continue;
    const x = (A.x + B.x) / 2, y = (a.y + b.y) / 2;
    if (W.blocked(x, y) || W.onIce(x, y)) continue;
    const path = W.onPath(x, y, 10);
    if (!path && ![-6, 0, 6].some(dy => W.wearAt(x, y + dy) > .6)) continue;
    const score = distance({x, y}) + Math.abs(56 - (B.x - A.x)) * .3 + (path ? 0 : 10);
    if (score < cost) { best = [a,b]; cost = score; }
  }
  return best;
}

const number = n => Number.isSafeInteger(n) && n >= 0;
const palette = n => number(n) && n >= 1 && n <= 6;
const musicians = ids => Array.isArray(ids) && ids.length === 2 && ids.every(number) && ids[0] !== ids[1];
export function readRibbon(s, makers, paper) {
  if (!s.ribbon) return;
  if (palette(s.set) && musicians(makers)) s.makers = makers;
  if (number(paper?.by) && number(paper.to) && number(paper.from) && palette(paper.set))
    s.paper = { by: paper.by, from: paper.from, to: paper.to, set: paper.set, song: musicians(paper.song) ? paper.song : undefined };
}
export function readPattern(me) {
  const p = me[9];
  if (p?.song != null && !musicians(p.song)) delete p.song;
  if (p != null && !(me[1] && [p.day,p.from,p.a,p.b].every(number) && [p.x,p.y].every(Number.isFinite) &&
    palette(p.set) && (p.to == null || number(p.to)))) me[9] = null;
}

// A child keeps one pattern from a real walk. The next child can pick up
// the colours of the paper stars even if the original string is long gone.
export function noticeBow(v, s, day) {
  if (!v.kid || v.me[9] || !s.makers || s.makers.includes(v.who)) return;
  const from = s.paper?.by ?? s.makers[0];
  v.me[9] = { from, day, song: s.paper?.song || s.makers, set: s.paper?.set ?? s.set, a: s.a.seed, b: s.b.seed, x: s.mx, y: s.my };
  return v.me[9];
}

// One gift apiece. Prefer the friend's own handiwork over another garland
// near their door, and never take the pattern straight back to its source.
export function starGift(W, v) {
  const p = v.me[9];
  if (!p || p.to != null || p.day >= W.day() || !W.lightsOpen() || W.storm() > .5) return;
  const distance = (s, spot) => Math.hypot(s.mx - spot.x, (s.my - spot.y) * 1.5);
  const lane = W.strings().filter(s => s.makers && !s.paper && !s.by && !s.a.bare && !s.b.bare &&
    ![s.a.seed,s.b.seed].some(i => i === p.a || i === p.b) && distance(s,p) >= 56 && distance(s,v.c) < 250);
  if (!lane.length) return;
  let best, cost = Infinity;
  for (const pair of W.friends.keep()) {
    if (pair.days < 2 || pair.a !== v.who && pair.b !== v.who) continue;
    const pal = W.people().find(o => o.who === (pair.a === v.who ? pair.b : pair.a));
    if (!pal) continue;
    for (const s of lane) {
      const d = distance(s, pal.c);
      if (d > 105) continue;
      const score = d - pair.score * .5 - (s.makers.includes(pal.who) ? 110 : 0);
      if (score < cost) { cost = score; best = { s, pal }; }
    }
  }
  return best;
}
