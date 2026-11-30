// A quick look at the game without opening a browser: loads the demo scene, lays two paths with real mouse drags,
// lets it run for a few seconds and saves a screenshot. Also a smoke test: it fails if the page logs an error.
//
//   npm run dev                      (in another terminal)
//   node tools/snap.mjs              -> tools/out/snap.png
//   node tools/snap.mjs dusk         -> tools/out/snap-dusk.png   (dawn, day, dusk or night)
import { open } from './drive.mjs';
import { demoSave } from './scene.mjs';

const light = process.argv[2] || '';
const out = new URL('./out/snap' + (light ? '-' + light : '') + '.png', import.meta.url).pathname;

const g = await open();
try {
  await g.start(demoSave(), light ? '#' + light : '');
  await g.tool('path');
  await g.drag([[520, 300], [520, 322], [498, 344], [478, 350]]);        // cabin door to the snowman
  await g.drag([[520, 322], [552, 334], [584, 352]]);                    // and a branch to the pond
  await g.tool('pine');
  await g.click(590, 310);
  await g.wait(4000);
  console.log(await g.info());
  console.log('saved', await g.shot(out));
  if (g.errors.length) { console.error('page errors:', g.errors); process.exitCode = 1; }
} finally {
  await g.close();
}
