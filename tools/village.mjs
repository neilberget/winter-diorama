// Watches a small village live through a day, faster than life: every house design, plenty of trees, and people with
// things to do. Prints what they got up to and saves a picture at each stage. Fails if the page logs an error.
//
//   npm run dev                      (in another terminal)
//   node tools/village.mjs           -> tools/out/village-*.png
import { open } from './drive.mjs';
import { villageSave } from './scene.mjs';

const out = n => new URL('./out/village-' + n + '.png', import.meta.url).pathname;
const g = await open({ width: 1500, height: 900 });
try {
  await g.start(villageSave());
  await g.lookAt(560, 330);
  const step = s => g.ev(`window.diorama.step(${s})`);
  const set = h => g.ev(`(() => { const s = document.getElementById('time'); s.value = ${h}; s.dispatchEvent(new Event('input')); })()`);
  await g.wait(300);
  await g.shot(out('0-start'));
  for (const [name, h, secs] of [['1-morning', 8, 30], ['2-midday', 10.5, 25], ['3-afternoon', 12, 60], ['4-dusk', 16.3, 12], ['5-evening', 17.2, 45], ['6-late', 21.2, 14], ['7-small-hours', 23.5, 8]]) {
    await set(h); await step(secs); await g.wait(250);
    await g.shot(out(name));
    const i = await g.info();
    console.log(name, 'time', i.time, 'wood', i.wood, 'worn', i.worn, 'deer', i.deer, 'dogs', i.dogs, 'flakes', i.flakes);
    for (const f of i.folk) console.log('   ', f);
  }
  console.log('moments', await g.ev('window.diorama.moments()'));
  console.log('forms', Object.entries((await g.info()).items.reduce((m, k) => (m[k] = (m[k] || 0) + 1, m), {})).map(e => e.join(' ')).join(', '));
  if (g.errors.length) { console.error('page errors:', g.errors); process.exitCode = 1; }
} finally {
  await g.close();
}
