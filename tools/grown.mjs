// How Watch builds out over a long time (src/kiosk.js, src/plan.js): an empty field handed over for four hours, faster
// than life, and the whole map photographed every hour, at midday in clear weather. For each: what it had built, what
// the builder was still short of (~ for something it has given up on for now), and how much hides what.
//
//   npm run dev                      (in another terminal)
//   node tools/grown.mjs             -> tools/out/grown-*.png: the whole map at 1, 2, 3 and 4 hours, and each half of it
//                                       at twice the size at the end; tools/out/grown-items.json is where everything stood
//   node tools/grown.mjs 2 b         -> two hours only, saved as grown-b-*.png (to set one run beside another)
//   node tools/grown.mjs 2 b 9       -> on world 9 (tools/plan.mjs draws what a world's plan is)
//   node tools/grown.mjs 2 b 9 old   -> on world 9 as a world from before would be: flat, and built toward the ladder
// No two runs build the same world, so look at more than one.
import { writeFileSync } from 'node:fs';
import { open } from './drive.mjs';

const hours = +process.argv[2] || 4, tag = process.argv[3] ? process.argv[3] + '-' : '', world = +process.argv[4] || 0, old = process.argv[5] === 'old';
// an empty field, as a new world is, but with a number of our choosing
const empty = n => ({ v: 1, flakes: 0, best: 0, seedN: 1, housed: 0, time: 9.5, seen: {}, unlocked: ['pine'], claimed: Array.from({ length: 80 }, (_, i) => +[34, 35, 44, 45].includes(i)), items: [], found: [], paths2: [], world: n, land: old ? undefined : 1, plan: old ? undefined : 1 });
const out = n => new URL('./out/grown-' + tag + n, import.meta.url).pathname;
const tally = list => Object.entries(list.reduce((m, k) => (m[k] = (m[k] || 0) + 1, m), {})).map(e => e.join(' ')).join(', ');
// the window Watch is used in, and one big enough to hold the whole map at one screen pixel to one of the art's
const TV = { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false }, MAP = { width: 5600, height: 3800, deviceScaleFactor: 0.2, mobile: false };

const g = await open({ width: TV.width, height: TV.height, scale: 1 });
// How crowded is it? Every pair of standing things where the nearer one's picture covers part of the farther one's:
// houses and what the village builds hidden by anything, and anything standing on a pond's ice or a hill as drawn.
function crowding(items) {
  const big = i => ['cabin', 'belfry', 'hall', 'sauna', 'barn', 'bakery', 'smithy', 'store', 'inn'].includes(i.type);
  const flat = i => i.type === 'pond' || i.type === 'hill' || i.type === 'square' || i.type === 'spring';
  const box = i => ({ x0: i.x - i.ax, x1: i.x - i.ax + i.w, y0: i.y - i.ay, y1: i.y - i.ay + i.h });
  const over = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
  let hid = 0, onFlat = 0;
  const worst = [];
  for (const b of items) {
    if (big(b)) {
      const bb = box(b), area = b.w * b.h;
      let cover = 0;
      for (const f of items) if (f !== b && !flat(f) && f.y > b.y && f.w) cover += over(box(f), bb);
      if (cover / area > 0.3) { hid++; worst.push(b.type + ' @' + b.x + ',' + b.y + ' ' + Math.round(cover / area * 100) + '%'); }
    }
    if (flat(b)) { const bb = box(b); for (const f of items) if (f !== b && !flat(f) && f.y > b.y && over(box(f), bb) > 0.25 * f.w * f.h) onFlat++; }
  }
  return { hid, onFlat, worst };
}
try {
  await g.start(world ? empty(world) : undefined);
  await g.ev('window.diorama.watch(true)');
  let t = 0;
  for (let h = 1; h <= hours; h++) {
    await g.ev(`window.diorama.step(${h * 3600 - t})`); t = h * 3600;
    for (let k = 0; k < 40; k++) { const i = await g.info(); if (i.time > 10.5 && i.time < 14.5) break; await g.ev('window.diorama.step(15)'); t += 15; }      // on to the middle of the day
    await g.ev(`window.diorama.weather('clear')`); await g.ev('window.diorama.step(6)'); t += 6;
    if (await g.ev('window.diorama.walk()')) { await g.ev('window.diorama.walk(false)'); await g.wait(600); }      // (Watch had gone down to follow somebody: back up for the picture)
    await g.send('Emulation.setDeviceMetricsOverride', MAP);
    await g.wait(900);
    await g.shot(out(h + 'h.png'), null, false);
    const i = await g.info(), items = await g.ev('window.diorama.items()'), c = crowding(items), w = await g.ev('window.diorama.watch()');
    console.log(h + ' h', '| day', i.day + 1, 'hour', i.time, '| plots', i.plots, 'people', i.villagers, 'flakes', i.flakes, '|', tally(i.items.map(k => k.split(':')[0])), '| paths', i.pathCells);
    console.log('     did', JSON.stringify(w.did), '| still short of', JSON.stringify(w.short));
    console.log('     houses and buildings more than 30% hidden:', c.hid, '| things standing over a pond, a hill or the square:', c.onFlat, c.worst.length ? '| ' + c.worst.join('; ') : '');
    if (h === hours) {
      writeFileSync(out('items.json'), JSON.stringify(items));
      for (const [name, x] of [['west', 0], ['east', 560]]) await g.shot(out(h + 'h-' + name + '.png'), { x: x * 5, y: 300, width: 2800, height: 3200, scale: 2 }, false);
    }
    await g.send('Emulation.setDeviceMetricsOverride', TV);
    await g.wait(400);
  }
  if (g.errors.length) { console.error('page errors:', g.errors); process.exitCode = 1; }
} finally { await g.close(); }
