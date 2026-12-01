// Watching (the Watch button, src/kiosk.js): the scene left to build and show itself. Fails if a check does, or the page
// logs an error.
//
//   npm run dev                      (in another terminal)
//   node tools/kiosk.mjs             -> an empty field handed over for two hours, faster than life: what it had built and
//                                       bought by each stage, and tools/out/kiosk-*.png as a television would show it
//   node tools/kiosk.mjs village     -> a settled village watched as it happens for a minute: where the view goes, the
//                                       frame rate, tools/out/kiosk-village-*.png, and the button, pointer and keys
import { open } from './drive.mjs';
import { villageSave } from './scene.mjs';

const which = process.argv[2] || 'empty';
const out = n => new URL('./out/kiosk-' + n + '.png', import.meta.url).pathname;
let bad = 0;
const check = (what, ok, extra = '') => { console.log(ok ? 'ok   ' : 'WRONG', what, extra); if (!ok) bad++; };
const tally = list => Object.entries(list.reduce((m, k) => (m[k] = (m[k] || 0) + 1, m), {})).map(e => e.join(' ')).join(', ');

const g = await open({ width: 1920, height: 1080, scale: 1 });
const watch = yes => g.ev(`window.diorama.watch(${yes === undefined ? '' : yes})`);
const body = () => g.ev('document.body.className');
try {
  if (which === 'empty') {
    await g.start();
    await watch(true);
    let t = 0;
    for (const m of [1, 3, 6, 10, 15, 20, 30, 45, 60, 90, 120]) {
      await g.ev(`window.diorama.step(${(m - t) * 60})`); t = m;
      await g.wait(500);
      await g.shot(out(String(m).padStart(3, '0') + 'min'), null, false);
      const i = await g.info(), w = await watch();
      console.log(('minute ' + m).padEnd(11), 'day', i.day + 1, 'hour', String(i.time).padEnd(5), 'flakes', String(i.flakes).padStart(4), 'plots', String(i.plots).padStart(2), 'people', String(i.villagers).padStart(2),
        '|', tally(i.items.map(k => k.split(':')[0])), '| did', JSON.stringify(w.did), '| paths', i.pathCells, '| notes', i.found);
      if (m === 30) check('half an hour in there is a cabin, and somebody in it', i.villagers > 0, tally(i.items));
      if (m === 120) {
        check('two hours in the land has grown', i.plots > 6, i.plots + ' plots');
        check('everything is unlocked', i.unlocked.length === 11, i.unlocked.join(' '));
        check('paths have been laid', i.pathCells > 40);
        console.log('forms:', tally(i.items));
        console.log('earned:', JSON.stringify(i.earned));
        // and then as it happens for a minute and a half, to see how much the view moves about once the village is grown
        await g.ev('window.__frames = 0; (function f() { window.__frames++; requestAnimationFrame(f); })()');
        let far = 0, was = w.at, slow = 99, fast = 0;
        for (let k = 1; k <= 30; k++) {
          const f0 = await g.ev('window.__frames');
          await g.wait(3000);
          const fps = ((await g.ev('window.__frames')) - f0) / 3, v = await watch();
          far += Math.hypot(v.at[0] - was[0], v.at[1] - was[1]); was = v.at; slow = Math.min(slow, fps); fast = Math.max(fast, v.speed);
          console.log(String(k * 3).padStart(3) + 's', 'view', v.at.join(',').padEnd(8), 'speed', String(v.speed).padEnd(5), 'frames/s', fps.toFixed(0).padStart(3), '|', (v.shot || '-').padEnd(26), v.doing ? 'building: ' + v.doing : '', '|', await g.status());
          if (k % 10 === 0) await g.shot(out('late-' + k / 10), null, false);
        }
        console.log('the view went', Math.round(far), 'pixels in ninety seconds, never faster than', fast, 'a second');
        check('the frame rate held on a grown village', slow > 45, 'slowest ' + slow.toFixed(0));
      }
    }
  } else {
    await g.start({ ...villageSave(), time: 15.2 });
    await g.ev('window.__frames = 0; (function f() { window.__frames++; requestAnimationFrame(f); })()');
    // the button, by hand
    const [bx, by] = await g.ev(`(() => { const r = document.getElementById('btn-watch').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    await g.clickPage(bx, by);
    await g.wait(900);
    check('Watch hands the scene over and puts the controls away', (await watch()).on && (await body()) === 'watching', await body());
    await g.shot(out('village-0'), null, false);
    let far = 0, was = (await watch()).at, slow = 99;
    for (let k = 1; k <= 20; k++) {
      const f0 = await g.ev('window.__frames');
      await g.wait(3000);
      const fps = ((await g.ev('window.__frames')) - f0) / 3, w = await watch();
      far += Math.hypot(w.at[0] - was[0], w.at[1] - was[1]); was = w.at; slow = Math.min(slow, fps);
      console.log(String(k * 3).padStart(3) + 's', 'view', w.at.join(',').padEnd(8), 'speed', String(w.speed).padEnd(5), 'frames/s', fps.toFixed(0).padStart(3), '|', (w.shot || '-').padEnd(26), w.doing ? 'building: ' + w.doing : '', '|', await g.status());
      if (k % 5 === 0) await g.shot(out('village-' + k / 5), null, false);
    }
    check('the view moved about', far > 60, Math.round(far) + ' pixels in a minute');
    check('the frame rate held', slow > 45, 'slowest ' + slow.toFixed(0));
    await g.move(900, 500); await g.move(910, 510);
    await g.wait(700);
    check('moving the pointer brings the top bar up', (await body()).includes('stirred'), await body());
    await g.shot(out('village-stirred'), null, false);
    const n = (await g.info()).items.length;
    await g.clickPage(960, 600);
    await g.wait(300);
    check('a click on the snow takes the scene back, and places nothing', !(await watch()).on && (await body()) === '' && (await g.info()).items.length === n, await body());
    await watch(true);
    await g.send('Input.dispatchKeyEvent', { type: 'keyDown', key: '5', code: 'Digit5', windowsVirtualKeyCode: 53 });
    await g.wait(200);
    check('so does a key, which is not then taken for a tool', !(await watch()).on && (await g.ev(`document.querySelector('.tool[aria-pressed="true"]').dataset.tool`)) === 'pine');
    await g.shot(out('village-back'));
  }
  check('no page errors', !g.errors.length, g.errors.join('; '));
} finally { await g.close(); }
process.exitCode = bad ? 1 : 0;
