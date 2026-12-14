// Matching Walk views at several times of day. Run with a tag before and after changing the renderer.
// node tools/walk-detail.mjs before
// node tools/walk-detail.mjs before bench          (software WebGL)
// GPU=1 node tools/walk-detail.mjs before bench    (Chrome's normal graphics settings)
// GPU=1 node tools/walk-detail.mjs before bench lights    (decorate the village)
import { open } from './drive.mjs';
import { doingsSave } from './scene.mjs';
import { privateBuild, SOFT_GL } from './private.mjs';

const save = doingsSave();
for (const [type, x, y, form] of [
  ['pine', 393, 307, 'grown'], ['pine', 397, 295, 'ancient'], ['oak', 486, 332, 'grown'],
  ['pine', 515, 295, 'grown'], ['pine', 523, 303, 'grown'], ['pine', 578, 301, 'grown'],
  ['oak', 351, 333, 'grown'], ['pine', 405, 191, 'ancient'], ['pine', 485, 182, 'grown'],
  ['lantern', 434, 201, 'post'], ['pine', 490, 191, 'grown'], ['snowman', 468, 201, 'dapper']
]) save.items.push([type, x, y, save.items.length * 7 + 3, form, 0, 0]);
// Pass 'bench' as the second argument for a repeatable pan through a busier village.
const bench = process.argv[3] === 'bench';
if (bench) {
  for (let i = 0; i < 240; i++) {
    const x = 80 + (i * 71) % 960, y = 60 + (i * 93) % 520;
    if (!save.items.some(a => Math.hypot(a[1] - x, (a[2] - y) * 2) < (a[0] === 'pine' ? 20 : 64)))
      save.items.push(['pine', x, y, 101 + i % 13, 'grown', 0, 0]);
  }
}
if (process.argv.includes('lights')) {
  for (const item of save.items) {
    const [type, , , seed, form] = item;
    if (type === 'pine' && form === 'grown') item[4] = 'festive';
    if (item[4] === 'festive' || type === 'cabin' || type === 'oak' || form === 'ancient')
      item[7] = { ...item[7], lights: 1 + seed % 6 };
  }
  console.log('Decorated', save.items.filter(item => item[7]?.lights).length);
}
const own = await privateBuild();
const g = await open({ base: own.base, width: 1320, height: 840, scale: 1, args: process.env.GPU ? [] : SOFT_GL });
const tag = process.argv[2] || 'detail';
try {
  await g.start(save, '#dusk');
  await g.setTime(17.6);
  await g.ev("diorama.setDay(4); diorama.weather('clear'); diorama.step(35); diorama.walk(true)");
  await g.wait(500);
  await g.ev('diorama.walk3d.buildAll()');
  if (bench) {
    await g.setTime(19);
    console.log(await g.ev(`(async () => {
      const canvas = document.querySelector('#walk3d'), gl = canvas.getContext('webgl2');
      const frame = () => new Promise(resolve => requestAnimationFrame(() => resolve(performance.now())));
      const pan = async (n) => {
        const times = [];
        let previous = await frame();
        for (let i = 0; i < n; i++) {
          diorama.walk3d.pose({ x: 435, y: 334, yaw: Math.sin(i / 24) * 0.54, pitch: 0.12, dist: 88 });
          const now = await frame();
          times.push(now - previous);
          previous = now;
        }
        return times.sort((a, b) => a - b);
      };
      const count = ${process.env.GPU ? 360 : 120};
      await pan(45);
      const times = await pan(count);
      return { size: [canvas.width, canvas.height], median: times[count / 2], p95: times[count * .95],
        fps: count * 1000 / times.reduce((a,b) => a + b, 0), renderer: gl.getParameter(gl.RENDERER) };
    })()`));
  } else for (const [name, hour, x, y, yaw, pitch, dist] of [
    ['street', 19, 435, 334, -0.04, 0.065, 65],
    ['cottage', 18.5, 447, 204, -0.24, 0.065, 54],
    ['noon', 12, 452, 197, 0.51, 0.22, 66],
    ['town', 16.7, 516, 341, 0.48, 0.18, 98],
    ['woods', 21, 391, 171, 0.16, 0.04, 67],
    ['square', 19, 559, 350, 0.04, 0.35, 120]
  ]) {
    await g.setTime(hour);
    await g.ev(`diorama.walk3d.pose(${JSON.stringify({ x, y, yaw, pitch, dist })})`);
    await g.wait(500);
    await g.shot(new URL('./out/walk-' + tag + '-' + name + '.png', import.meta.url).pathname);
    console.log(name);
  }
  console.log(await g.ev('diorama.walk()'));
  if (g.errors.length) { console.error(g.errors); process.exitCode = 1; }
} finally {
  await g.close();
  own.close();
}
