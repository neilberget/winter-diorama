// Takes the picture at the top of README.md: a village with a barn, left to Watch for a while so that it builds itself
// out (paths, lanterns, more land, whatever the village decides to put up), then looked at late on a clear afternoon.
// No two runs come out the same, so it saves a few views to choose from; copy the best to docs/village.png.
//
//   npm run dev                      (in another terminal)
//   node tools/picture.mjs           -> tools/out/picture-*.png   (pass a number for how many minutes it is left to build: 40 unless told)
import { open } from './drive.mjs';
import { farmSave } from './scene.mjs';

const mins = +process.argv[2] || 40;
const out = n => new URL('./out/picture-' + n + '.png', import.meta.url).pathname;
// a window this size is drawn at two screen pixels to one of the art's, which shows most of a village at once
const g = await open({ width: 1160, height: 860, scale: 2 });
const set = h => g.ev(`(() => { const s = document.getElementById('time'); s.value = ${h}; s.dispatchEvent(new Event('input')); })()`);
try {
  await g.start({ ...farmSave(600), flakes: 1200 });
  await g.ev('window.diorama.watch(true)');
  for (let m = 0; m < mins; m += 5) { await g.ev('window.diorama.step(300)'); const i = await g.info(); console.log('minute', m + 5, '| plots', i.plots, 'people', i.villagers, 'flakes', i.flakes, 'paths', i.pathCells); }
  await g.ev('window.diorama.watch(false)');
  await g.wait(3500);                                    // until "Yours again." has left the status line
  const items = await g.ev('window.diorama.items()'), homes = items.filter(i => i.type === 'cabin'), barn = items.find(i => i.type === 'barn');
  const mid = { x: homes.reduce((s, c) => s + c.x, 0) / homes.length, y: homes.reduce((s, c) => s + c.y, 0) / homes.length };
  console.log('built:', items.filter(i => ['belfry', 'hall', 'sauna', 'barn'].includes(i.type)).map(i => i.type + ':' + i.form + ' @' + i.x + ',' + i.y).join('; '), '| homes', homes.length, '| middle', Math.round(mid.x) + ',' + Math.round(mid.y));
  for (const [name, h] of [['afternoon', 14.6], ['late', 16.1], ['dusk', 16.55], ['evening', 17.5]]) {
    await g.ev(`window.diorama.weather('clear')`);
    await set(h); await g.ev('window.diorama.step(7)');
    for (const [where, x, y] of [['village', mid.x, mid.y - 22], ['barn', (mid.x + barn.x * 2) / 3, (mid.y + barn.y * 2) / 3 - 22]]) {
      await g.lookAt(Math.round(x), Math.round(y));
      await g.wait(400);
      await g.shot(out(name + '-' + where));
    }
    console.log(name, 'at', (await g.info()).time + 'h:', await g.status());
  }
  if (g.errors.length) { console.error('page errors:', g.errors); process.exitCode = 1; }
} finally { await g.close(); }
