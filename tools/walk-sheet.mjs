// Models side by side in 3D, for working on them: lays out the items in a sheet file on fresh snow, walks in, waits for
// every model to be made, and photographs them from a few places. -> tools/out/sheet-<name>-<light>-<n>.png
//
//   node tools/walk-sheet.mjs sheet.json            (day)
//   node tools/walk-sheet.mjs sheet.json night      (dawn, day, dusk or night)
//
// The sheet is JSON: { "name": "houses", "items": [[type, x, y, seed, form, age, uses, { style, lights, ... }], ...],
// "views": [{ "x", "y", "yaw", "pitch", "dist" }, ...], "strings": [[item index, item index, colours], ...] }. x and y are world pixels (the four starting plots are x 448 to
// 672, y 240 to 400; the whole world is 1120 x 640 and every plot is yours here). A view puts the walker at x, y and the
// camera yaw radians round from behind them (0 looks north, up the map; pi/2 looks west), pitch radians above level,
// dist pixels back. Without views it takes four, round the middle of the items. The view from above is -0-above.
//
// It runs on a build of its own (made afresh each time, in a folder of its own, served on a port of its own), not on
// `npm run dev`: so files being changed by somebody else meanwhile cannot reload the page under it. LIVE=1 uses the
// dev server instead.
import { readFileSync } from 'node:fs';
import { open } from './drive.mjs';
import { demoSave } from './scene.mjs';
import { privateBuild, SOFT_GL } from './private.mjs';

const own = process.env.LIVE ? null : await privateBuild(), base = own ? own.base : 'http://localhost:5173/';
const file = process.argv[2], light = process.argv[3] || 'day';
if (!file) { console.error('usage: node tools/walk-sheet.mjs sheet.json [dawn|day|dusk|night]'); process.exit(1); }
const sheet = JSON.parse(readFileSync(file, 'utf8')), name = sheet.name || 'sheet';
const out = n => new URL('./out/sheet-' + name + '-' + light + '-' + n + '.png', import.meta.url).pathname;
const plots = [];
for (let c = 0; c < 10; c++) for (let r = 0; r < 8; r++) plots.push([c, r]);
const xs = sheet.items.map(i => i[1]), ys = sheet.items.map(i => i[2]);
const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2, span = Math.max(...xs) - Math.min(...xs);
const views = sheet.views || [
  { x: cx, y: Math.max(...ys) + 40, yaw: 0, pitch: 0.3, dist: Math.max(110, span * 0.9) },
  { x: cx, y: Math.max(...ys) + 30, yaw: 0, pitch: 0.12, dist: 70 },
  { x: cx + span * 0.3, y: cy, yaw: 2.4, pitch: 0.35, dist: Math.max(110, span * 0.8) },
  { x: cx, y: cy, yaw: -0.9, pitch: 0.75, dist: Math.max(160, span * 1.1) }
];

const g = await open({ base, width: 1200, height: 760, scale: 1, args: SOFT_GL });
try {
  await g.start({ ...demoSave({ items: sheet.items, plots }), time: 12, ...(sheet.strings ? { strings: sheet.strings } : {}) }, '#' + light);
  await g.lookAt(cx, cy);
  await g.wait(600);
  await g.shot(out('0-above'));
  await g.ev('window.diorama.walk(true)');
  await g.ev('window.diorama.walk3d.buildAll()');
  await g.wait(2200);
  for (let i = 0; i < views.length; i++) {
    await g.ev(`window.diorama.walk3d.pose(${JSON.stringify(views[i])})`);
    await g.ev('window.diorama.walk3d.buildAll()');
    await g.wait(600);
    console.log('saved', await g.shot(out(String(i + 1))));
  }
  console.log(await g.ev('window.diorama.walk()'));
  if (g.errors.length) { console.error('page errors:', g.errors); process.exitCode = 1; }
} finally {
  await g.close();
  if (own) own.close();
}
