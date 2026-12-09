// Watch going down into 3D to follow one of the villagers about, and coming back up: a village with a street, watched
// from mid-morning, sent down at once (diorama.stroll), looked at while it follows somebody, then run on to see the
// builder carry on meanwhile and the view come back up. -> tools/out/stroll-*.png. On a build of its own (private.mjs).
//
// Headless Chrome draws 3D in software, slower than the 15 frames a second Watch asks for, so here it gives up after
// ten seconds and stays up: that is the check of that, too.
import { open } from './drive.mjs';
import { doingsSave } from './scene.mjs';
import { privateBuild, SOFT_GL } from './private.mjs';

const own = process.env.LIVE ? null : await privateBuild();
const out = n => new URL('./out/stroll-' + n + '.png', import.meta.url).pathname;
const g = await open({ base: own ? own.base : undefined, width: 1200, height: 760, scale: 1, args: SOFT_GL });
const state = () => g.ev(`(() => { const k = window.diorama.watch(); return { stroll: k.stroll, doing: k.doing, did: k.did, shot: k.shot, walk: window.diorama.walk && document.body.classList.contains('walking'), status: document.getElementById('status')?.textContent } })()`);
try {
  await g.start(doingsSave());
  await g.setTime(10);
  await g.ev('window.diorama.step(30)');                  // people out and about
  await g.ev('window.diorama.watch(true)');
  await g.ev('window.diorama.step(8)');
  await g.ev('window.diorama.stroll()');
  let s;
  for (let i = 0; i < 120; i++) { await g.wait(250); s = await state(); if (s.stroll && !s.stroll.includes('going down') && s.walk) break; }
  console.log('down:', s);
  await g.wait(2500);
  await g.shot(out('1-down'));
  await g.wait(3500);
  console.log('a moment later:', await state());
  await g.shot(out('2-follow'));
  for (let i = 0; i < 200; i++) { await g.wait(500); s = await state(); if (!s.walk) break; }
  console.log('after:', s, await g.ev('window.diorama.walk3d && window.diorama.walk3d.info().fps'));
  await g.wait(1500);
  await g.shot(out('3-up'));
  if (g.errors.length) { console.error('page errors:', g.errors); process.exitCode = 1; }
} finally {
  await g.close();
  if (own) own.close();
}
