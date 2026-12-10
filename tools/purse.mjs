// The purse: what the land will hold, and where the snowflakes come from. Fails if a land check does, or the page logs
// an error. The income table is for tuning: read it after changing what anything pays.
//
//   npm run dev                      (in another terminal)
//   node tools/purse.mjs             -> the land checks, then snowflakes by source in three scenes over twenty minutes
//   node tools/purse.mjs land        -> the land checks only (pines, onecabin or village for one scene's income)
import { open } from './drive.mjs';
import { demoSave, villageSave } from './scene.mjs';

const which = process.argv[2] || 'all';
let bad = 0;
const check = (what, ok, extra = '') => { console.log(ok ? 'ok   ' : 'WRONG', what, extra); if (!ok) bad++; };

// two cabins and so much ice on the four starting plots; a third cabin, and more ice, once three more plots are claimed
if (which === 'all' || which === 'land') {
  const g = await open();
  const status = () => g.ev(`document.getElementById('status').textContent`);
  const n = async t => (await g.info()).items.filter(i => i.startsWith(t + ':')).length;
  const sign = (c, r) => g.click(c * 112 + 56, r * 80 + 42);
  try {
    await g.start(demoSave({ flakes: 300, items: [['pine', 460, 250, 3, 'grown', 0, 0]] }));
    await g.lookAt(600, 320);
    await g.tool('cabin'); await g.click(500, 300); await g.click(610, 300);
    check('two cabins fit on the starting plots', await n('cabin') === 2);
    await g.click(555, 380);
    check('a third is turned away', await n('cabin') === 2 && (await status()).includes('two cabins'), await status());
    // ice is painted, and the land holds so much of it: about a pond and a half on the starting plots
    const ice = () => g.ev('window.diorama.ice()');
    await g.tool('pond');
    for (let k = 0; k < 6; k++) await g.drag([[470, 350 + k * 8], [640, 350 + k * 8]], 10);
    let ic = await ice();
    check('the starting plots hold 850 cells of ice, and no more', ic.cap === 850 && ic.cells <= 850 && ic.cells > 838 && (await status()).includes('holds no more ice'), ic.cells + ' of ' + ic.cap + '; ' + await status());
    const before = (await g.info()).flakes;
    await sign(6, 3); await sign(6, 4);
    await g.tool('cabin'); await g.click(730, 300);
    check('two more plots are not enough for a third cabin', await n('cabin') === 2);
    await sign(3, 3);
    check('three plots cost 15, 20 and 25', before - (await g.info()).flakes === 60);
    await g.click(730, 300);
    check('three more plots are', await n('cabin') === 3);
    ic = await ice();
    await g.tool('pond'); await g.drag([[700, 350], [770, 350], [770, 365], [700, 365]], 10);
    check('and they hold more ice', ic.cap === 850 + 3 * 142 && (await ice()).cells > ic.cells + 100, (await ice()).cells + ' of ' + ic.cap);
    check('no page errors', !g.errors.length, g.errors.join('; '));
  } finally { await g.close(); }
}

// snowflakes by source, by the minute; step() runs the scene without drawing it
const pines = async g => { await g.tool('pine'); for (const [x, y] of [[500, 290], [540, 300], [590, 285], [620, 330], [520, 350], [570, 360]]) await g.click(x, y); };
for (const [name, save, setup] of [['pines', null, pines], ['onecabin', demoSave({ flakes: 0 })], ['village', { ...villageSave(), flakes: 0 }]]) {
  if (which !== 'all' && which !== name) continue;
  const g = await open();
  try {
    await g.start(save);
    if (setup) await setup(g);
    let t = 0;
    for (const m of [2, 5, 10, 20]) {
      await g.ev(`window.diorama.step(${(m - t) * 60})`); t = m;
      const i = await g.info();
      console.log((name + ', minute ' + m).padEnd(20), String(i.flakes).padStart(5), JSON.stringify(i.earned), '| people', i.villagers, 'birds', i.birds);
    }
    check(name + ': no page errors', !g.errors.length, g.errors.join('; '));
  } finally { await g.close(); }
}
process.exitCode = bad ? 1 : 0;
