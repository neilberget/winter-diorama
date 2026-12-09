// Zooming the view from above: a pinch on the trackpad (the wheel with Ctrl held), the + and - keys, and two fingers on
// a touch screen. Checks that what is under the pointer stays under it, that the art stays on whole device pixels, that
// the whole map fits at the farthest, that Watch keeps its own distance, and that placing still lands where it is aimed.
//
//   npm run dev                      (in another terminal)
//   node tools/zoom.mjs              -> tools/out/zoom-*.png, and frames a second at each distance
import { open } from './drive.mjs';
import { doingsSave } from './scene.mjs';

const out = n => new URL('./out/zoom-' + n + '.png', import.meta.url).pathname;
const g = await open();
const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
const view = () => g.ev('window.diorama.view2d()');
const px = () => g.ev('window.diorama.zoom()');
const pinch = async (x, y, dy, n = 1) => { for (let i = 0; i < n; i++) { await g.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: dy, modifiers: 2 }); await g.wait(20); } await g.wait(100); };
const key = async k => { await g.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, text: k }); await g.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k }); await g.wait(100); };
const fps = async () => {
  await g.ev('window.__frames === undefined && (window.__frames = 0, (function f() { window.__frames++; requestAnimationFrame(f); })())');
  await g.wait(500);
  const f0 = await g.ev('window.__frames');
  const t0 = await g.ev('performance.now()'), p0 = JSON.stringify((await g.info()).folk);
  await g.wait(3000);
  const n = ((await g.ev('window.__frames')) - f0) * 1000 / ((await g.ev('performance.now()')) - t0);
  return n.toFixed(0) + (JSON.stringify((await g.info()).folk) === p0 ? ' (but nobody moved: stopped?)' : '');
};
// the world pixel under a point on the page
const under = (x, y) => g.ev(`(() => { const r = document.getElementById('scene').getBoundingClientRect(), z = window.diorama.zoom(), v = window.diorama.view2d(); return [Math.round(v.camX + (${x} - r.left) / z.PX), Math.round(v.camY + (${y} - r.top) / z.PX)]; })()`);

try {
  await g.start(doingsSave(), '#day');
  await g.wait(1500);
  let z = await px();
  console.log('usual', z);
  await g.shot(out('1-usual'));
  console.log('frames a second, usual:', await fps());

  // pinch in over a spot, and that spot stays put
  const [mx, my] = [760, 420];
  const before = await under(mx, my);
  await pinch(mx, my, -12, 8);
  z = await px();
  const after = await under(mx, my);
  console.log('in', z, 'under the pointer', before, '->', after);
  check(z.PX > z.base, 'a pinch outwards zooms in');
  check(Math.abs(before[0] - after[0]) <= 1 && Math.abs(before[1] - after[1]) <= 1, 'what is under the pointer stays under it');
  check(Math.abs(z.PX * 2 - Math.round(z.PX * 2)) < 1e-9, 'whole device pixels (' + z.PX * 2 + ')');
  await g.shot(out('2-in'));

  // the keys: in to the nearest, then out to the farthest
  for (let i = 0; i < 12; i++) await key('=');
  z = await px();
  check(z.PX === z.hi, 'the keys go in as far as ' + z.hi);
  await g.shot(out('3-closest'));
  for (let i = 0; i < 20; i++) await key('-');
  z = await px();
  const v = await view();
  console.log('farthest', z, 'view', v);
  check(z.PX === z.lo, 'the keys go out as far as ' + z.lo);
  check(v.LW >= 1120 && v.LH >= 640, 'the whole map is in view at the farthest');
  await g.shot(out('4-farthest'));
  console.log('frames a second, farthest:', await fps());
  await g.setTime(21.5);
  await g.wait(800);
  await g.shot(out('5-farthest-night'));
  console.log('frames a second, farthest by night:', await fps());
  await g.setTime(12);

  // placing still lands where it is aimed
  await pinch(600, 300, -12, 10);
  console.log('frames a second, back in a little:', await fps(), await px());
  // a few spots across the view, until one has room for a pine (the village may have put something on the first)
  await g.tool('pine');
  let hit = null;
  const pines = () => g.ev(`window.diorama.items().filter(i => i.type === 'pine').map(i => [i.x, i.y])`);
  for (let k = 0; k < 12 && !hit; k++) {
    const at = await g.ev(`(() => { const v = window.diorama.view2d(); return [v.camX + (v.LW * (0.2 + 0.06 * ${k}) | 0), v.camY + (v.LH * (0.3 + 0.03 * ${k % 4}) | 0)]; })()`);
    const was = (await pines()).length;
    await g.click(at[0], at[1]);
    const now = await pines();
    if (now.length > was) hit = { at, got: now.find(p => Math.abs(p[0] - at[0]) <= 2 && Math.abs(p[1] - at[1]) <= 2) };
  }
  console.log('placed', hit);
  check(hit && hit.got, 'a pine lands where it is clicked');

  // Watch keeps its own distance, and gives the zoom back after
  const was = (await px()).PX;
  await g.ev('window.diorama.watch(true)');
  await g.wait(300);
  z = await px();
  check(z.PX === z.base, 'Watch keeps its own distance');
  await pinch(600, 400, -20, 3);
  check((await px()).PX === z.base, 'a pinch does nothing while watching');
  await g.ev('window.diorama.watch(false)');
  await g.wait(300);
  check((await px()).PX === was, 'and the zoom comes back after');

  if (g.errors.length) { console.error('page errors:', g.errors); fails.push('page errors'); }
} finally {
  await g.close();
}
if (fails.length) { console.error(fails.length + ' failed'); process.exitCode = 1; }
