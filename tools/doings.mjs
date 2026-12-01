// The newer goings-on, looked at one by one: a village with a well, bird tables, street lamps, an inn, a treehouse,
// a hockey pond and skis, taken through a day faster than life. Prints who did what at each stage, saves a picture of
// each, and a close-up of whatever the stage is about. Fails if the page logs an error.
//
//   npm run dev                      (in another terminal)
//   node tools/doings.mjs            -> tools/out/doings-*.png
//   node tools/doings.mjs sheet      -> tools/out/doings-sheet.png: every new form side by side, by day and by night
import { open } from './drive.mjs';
import { demoSave, doingsSave } from './scene.mjs';

const out = n => new URL('./out/doings-' + n + '.png', import.meta.url).pathname;
const g = await open({ width: 1500, height: 900 });
const step = s => g.ev(`window.diorama.step(${s})`);
const set = h => g.ev(`(() => { const s = document.getElementById('time'); s.value = ${h}; s.dispatchEvent(new Event('input')); })()`);
// a close-up of a patch of the world, four times life size
async function close(name, x, y, w = 150, h = 100) {
  await g.lookAt(x, y); await g.wait(120);
  const [px, py] = await g.ev(`window.diorama.toPage(${x - w / 2}, ${y - h / 2})`), [qx, qy] = await g.ev(`window.diorama.toPage(${x + w / 2}, ${y + h / 2})`);
  await g.shot(out(name), { x: px, y: py, width: qx - px, height: qy - py, scale: 2 });
}
try {
  if (process.argv[2] === 'sheet') {
    const items = [], put = (type, x, y, form, uses = 0, extra) => items.push([type, x, y, items.length * 7 + 3, form, 0, uses, ...(extra ? [extra] : [])]);
    ['new', 'roofed', 'wishing', 'frozen'].forEach((f, k) => put('well', 380 + k * 34, 300, f, 9));
    ['bare', 'stocked', 'busy', 'capped'].forEach((f, k) => put('feeder', 530 + k * 22, 300, f, f === 'bare' || f === 'capped' ? 0 : f === 'busy' ? 9 : 1));
    ['new', 'twin', 'post', 'dim'].forEach((f, k) => put('lantern', 640 + k * 20, 300, f));
    ['rock', 'seat', 'mossy', 'cairn'].forEach((f, k) => put('rock', 380 + k * 26, 340, f));
    ['dapper', 'watchman', 'family'].forEach((f, k) => put('snowman', 500 + k * 28, 340, f));
    ['grown', 'swing', 'treehouse'].forEach((f, k) => put('oak', 610 + k * 40, 345, f));
    put('pond', 300, 300, 'hockey');
    ['fresh', 'run', 'jump', 'lit'].forEach((f, k) => put('hill', 380 + k * 100, 420, f, 20));
    // each shop as a plot, at three stages of going up, and finished
    [['bakery', 9], ['smithy', 10], ['store', 9], ['inn', 14]].forEach(([t, n], row) => [1, Math.round(n * 0.45), Math.round(n * 0.7), n - 1, n].forEach((u, k) => put(t, 290 + k * 86 + (row % 2) * 430, row < 2 ? 170 : 258, u >= n ? 'built' : u < 3 + (t === 'inn') ? 'site' : 'rising', u)));
    ['site', 'rising', 'rising', 'built'].forEach((f, k) => put('square', 380 + k * 100, 500, f, [1, 5, 9, 12][k]));
    const plots = [];
    for (let c = 1; c <= 9; c++) for (let r = 0; r <= 6; r++) plots.push([c, r]);
    await g.start({ ...demoSave({ items, plots }), time: 12 });
    await g.lookAt(560, 320); await set(12); await step(1); await g.wait(300);
    await g.shot(out('sheet'));
    await close('sheet-forms', 560, 325, 400, 110);
    await close('sheet-shops-1', 462, 146, 440, 76); await close('sheet-shops-2', 892, 146, 440, 76);
    await close('sheet-shops-3', 462, 230, 440, 84); await close('sheet-shops-4', 892, 228, 440, 88);
    await close('sheet-hills', 550, 455, 480, 130);
    await set(19.5); await step(2); await g.wait(300);
    await close('sheet-forms-night', 560, 325, 400, 110);
    await close('sheet-shops-night', 800, 190, 380, 190);
    await close('sheet-hills-night', 550, 455, 480, 130);
  } else {
    await g.start(doingsSave());
    await g.ev('window.diorama.setDay(2)');             // a market day
    await g.lookAt(545, 330);
    await g.wait(300);
    // (from dusk on the clock is left to run: moved by hand, the street lamps would simply be lit, with nobody to light them)
    for (const [name, h, secs, at, send] of [['1-morning', 6.6, 40, [450, 320]], ['2-midday', 10.5, 14, [540, 340], 'ski'], ['3-afternoon', 13.5, 45, [540, 400], 'market'], ['4-dusk', 16.15, 14, [540, 330]], ['5-lamps', 0, 14, [540, 330]], ['6-evening', 0, 34, [480, 320], 'sit'], ['7-night', 0, 60, [540, 320]]]) {
      if (h) await set(h);
      if (send) for (let k = 0; k < 2; k++) console.log('   sent', await g.ev(`window.diorama.send('${send}')`), send);
      await step(secs); await g.lookAt(545, 330); await g.wait(250);
      await g.shot(out(name));
      await close(name + '-close', at[0], at[1], 240, 150);
      const i = await g.info();
      console.log(name, 'time', i.time, 'small birds', i.tits, 'ski tracks', i.tracks, 'lamps', i.lamps, 'market', i.market, 'flakes', i.flakes);
      for (const f of i.folk) if (!f.includes('indoors')) console.log('   ', f);
    }
    console.log('moments', (await g.ev('window.diorama.moments()')).join(' '));
    console.log('forms', Object.entries((await g.info()).items.reduce((m, k) => (m[k] = (m[k] || 0) + 1, m), {})).map(e => e.join(' ')).join(', '));
    console.log('earned', JSON.stringify((await g.info()).earned));
  }
  if (g.errors.length) { console.error('page errors:', g.errors); process.exitCode = 1; }
} finally {
  await g.close();
}
