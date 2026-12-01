// Watches the horse and sleigh come by: it is sent for at eleven, and followed in, round and out again. Saves a
// picture at each stage, with a close-up, and fails if nobody got a ride, it never left, or the page logs an error.
//
//   npm run dev                      (in another terminal)
//   node tools/sleigh.mjs            -> tools/out/sleigh-*.png   (six households)
//   node tools/sleigh.mjs small      -> the demo scene: one cabin, a couple and perhaps a child
//   node tools/sleigh.mjs dusk       -> sent for at four, so the round ends by lantern light
import { open } from './drive.mjs';
import { demoSave, villageSave } from './scene.mjs';

const kind = process.argv[2] || '';
const out = n => new URL('./out/sleigh-' + (kind ? kind + '-' : '') + n + '.png', import.meta.url).pathname;
const g = await open({ width: 1500, height: 900 });
let bad = 0;
const check = (what, ok, extra = '') => { console.log(ok ? 'ok   ' : 'WRONG', what, extra); if (!ok) bad++; };
try {
  await g.start({ ...(kind === 'small' ? demoSave() : villageSave()), time: kind === 'dusk' ? 16 : 11 });
  await g.lookAt(560, 330);
  const ride = () => g.ev('window.diorama.ride()');
  // the whole view, and the sleigh four times as large
  const shots = async name => {
    const r = await ride();
    await g.wait(250);
    await g.shot(out(name));
    if (!r) return;
    const [x0, y0] = await g.ev(`window.diorama.toPage(${r.sleigh[0] - 70}, ${r.sleigh[1] - 45})`), [x1, y1] = await g.ev(`window.diorama.toPage(${r.sleigh[0] + 70}, ${r.sleigh[1] + 25})`);
    await g.shot(out(name + '-close'), { x: x0, y: y0, width: x1 - x0, height: y1 - y0, scale: 4 });
  };
  await g.ev('window.diorama.ride(true)');
  let was = '', rode = new Set(), came = false, secs = 0, n = 0, mid = 0;
  for (; secs < 420 && !g.errors.length; secs += 2) {
    await g.ev('window.diorama.step(2)');
    const r = await ride();
    if (!r) { if (came) break; continue; }
    came = true;
    for (const name of r.riders) rode.add(name);
    const now = r.phase + ' ' + r.round + (r.riders.length ? ' with ' + r.riders.join(', ') : '');
    if (r.phase === 'round') mid += 2;
    if (now !== was || (r.phase === 'round' && mid % 14 === 0)) {
      if (now !== was) console.log(String(secs).padStart(4) + 's', (await g.info()).time.toFixed(1) + 'h', now, 'horse at', r.horse.join(','), r.coming ? '(' + r.coming + ' seats taken)' : '');
      was = now;
      await g.lookAt(Math.max(300, Math.min(820, r.sleigh[0])), Math.max(200, Math.min(440, r.sleigh[1])));
      await shots(++n + '-' + r.phase);
    }
  }
  const i = await g.info();
  console.log('who was doing what at the end:'); for (const f of i.folk) console.log('   ', f);
  check('the sleigh came', came);
  check('somebody had a ride', rode.size > 0, [...rode].join(', '));
  check('it is in the field notes', (await g.ev('window.diorama.moments()')).includes('moment:ride'));
  check('it went away again', !(await ride()), 'after ' + secs + ' seconds, at ' + i.time.toFixed(1) + 'h');
  check('nobody is left sitting in the air', !i.folk.some(f => f.includes('sleigh ride')), i.folk.filter(f => f.includes('sleigh ride')).join('; '));
  await g.lookAt(560, 330);
  await g.wait(300); await g.shot(out('after'));
  check('no page errors', !g.errors.length, g.errors.join('; '));
} finally { await g.close(); }
process.exitCode = bad ? 1 : 0;
