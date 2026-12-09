// Down into the clearing in 3D (the Walk button): a village with a street, entered from the view above, then looked at
// from a few places round the walker, at the time of day asked for. -> tools/out/walk-*.png
//
//   node tools/walk.mjs              day          node tools/walk.mjs dusk      (dawn, day, dusk or night)
//   node tools/walk.mjs day close    and a tag, which goes in the file names
import { open } from './drive.mjs';
import { doingsSave } from './scene.mjs';
import { privateBuild, SOFT_GL } from './private.mjs';

const own = process.env.LIVE ? null : await privateBuild();      // (see private.mjs; LIVE=1 uses `npm run dev`)

const light = process.argv[2] || 'day', tag = process.argv[3] ? '-' + process.argv[3] : '';
const out = n => new URL('./out/walk' + tag + '-' + light + '-' + n + '.png', import.meta.url).pathname;
const g = await open({ base: own ? own.base : undefined, width: 1200, height: 760, scale: 1, args: SOFT_GL });
try {
  await g.start(doingsSave(), '#' + light);
  await g.ev('window.diorama.step(40)');                 // let people come out
  await g.shot(out('0-above'));
  await g.ev('window.diorama.walk(true)');
  await g.wait(400);
  await g.shot(out('1-swoop'));
  await g.wait(2200);
  await g.ev('window.__w = null');
  const info = await g.ev('window.diorama.walk()');
  console.log('walker', info);
  const views = [
    { n: '2-behind', yaw: 0, pitch: 0.42, dist: 92 },
    { n: '3-low', yaw: 0.7, pitch: 0.16, dist: 60 },
    { n: '4-round', yaw: 2.6, pitch: 0.3, dist: 120 },
    { n: '5-high', yaw: -0.5, pitch: 0.9, dist: 260 }
  ];
  for (const v of views) {
    await g.ev(`window.diorama.walk3d.pose(${JSON.stringify(v)})`);
    await g.wait(700);
    await g.shot(out(v.n));
  }
  console.log(await g.ev('window.diorama.walk()'));
  if (g.errors.length) { console.error('page errors:', g.errors); process.exitCode = 1; }
} finally {
  await g.close();
  if (own) own.close();
}
