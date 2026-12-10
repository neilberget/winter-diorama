// A show (#show in the address): a world of its own, watched from the start and begun again when its hours are up.
// Starts beside a village somebody made, and checks that the show never touches it. Fails if a check does, or the page
// logs an error. Pictures go to tools/out/show-*.png.
//
//   npm run dev                      (in another terminal)
//   npm run show
import { open } from './drive.mjs';
import { villageSave } from './scene.mjs';

const out = n => new URL('./out/show-' + n + '.png', import.meta.url).pathname;
const g = await open({ width: 1920, height: 1080, scale: 1 });
let bad = 0;
const check = (what, ok, got) => { console.log((ok ? 'ok    ' : 'WRONG ') + what + (ok ? '' : ': ' + JSON.stringify(got))); if (!ok) bad++; };
const body = () => g.ev('document.body.className');
const press = async sel => {
  const p = await g.ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
  if (!p) throw new Error('nothing at ' + sel);
  await g.clickPage(...p);
};
const mine = () => g.ev(`localStorage.getItem('winter-diorama-save-v1')`);
const index = () => g.ev(`JSON.parse(localStorage.getItem('winter-diorama-worlds'))`);
// the page starts again: wait for the new one
const turn = async f => {
  await g.ev('window.stale = true');
  await f();
  for (let i = 0; i < 150; i++) { try { if (await g.ev('!window.stale && !!window.diorama')) { await g.wait(300); return; } } catch (e) { /* between pages */ } await g.wait(100); }
  throw new Error('the page did not start again');
};

try {
  // 0.02 of an hour is 72 seconds
  await g.start(villageSave(), '#show=0.02');
  const village = await mine();
  check('a show opens a world of its own', (await g.ev('window.diorama.saveKey()')).endsWith(':show') && (await g.info()).items.length === 0, [await g.ev('window.diorama.saveKey()'), (await g.info()).items.length]);
  check('and is watched from the start', (await body()).includes('watching'), await body());
  check('it is in the list, and the village is still the one to come back to', (await index()).list.some(w => w.name === 'On Show') && (await index()).current !== 'show', await index());
  await g.wait(3200);
  await g.shot(out('1-start'), null, false);

  await g.ev('window.diorama.step(50)');
  await g.wait(2600);
  const a = await g.savedGame(), n = (await g.info()).items.length;
  check('fifty seconds in it has put something down, and kept count', n > 0 && a.shown >= 50 && a.shown < 62, [n, a.shown]);

  await turn(() => g.ev('location.reload()'));
  const b = await g.savedGame() || {}, i = await g.info();
  check('loaded again, it carries on', (await body()).includes('watching') && i.items.length >= n && b.world === a.world, [await body(), i.items.length, b.world, a.world]);

  await g.wait(3000);                                      // (until it has arrived out of the snow, for the picture's sake)
  await g.ev('window.diorama.step(25)');
  check('its time up, it says so and saves no more', (await g.status()).includes('Snowed under') && await g.ev('localStorage.getItem(window.diorama.saveKey())') === null, await g.status());
  await g.shot(out('2-over'), null, false);
  // the snow closes over it: the paths first, then everything, and only then does the page take it
  await g.wait(2800);
  const half = await g.ev('window.diorama.board().bury');
  check('the snow is closing over it', half > 0.15 && half < 0.6 && !(await body()).includes('over'), [half, await body()]);
  await g.shot(out('2-burying'), null, false);
  await g.wait(3200);
  await g.shot(out('2-buried'), null, false);
  await g.wait(2900);
  check('and it is gone under', (await body()).includes('over') && await g.ev('window.diorama.board().bury') > 0.9, await body());
  await g.shot(out('2-snowed'), null, false);

  await turn(() => g.wait(100));
  const c = await g.info();
  check('then it starts over on fresh snow', c.items.length === 0 && c.plots === 4 && (await body()).includes('watching') && await g.ev('location.hash') === '#show=0.02', [c.items.length, c.plots, await body()]);
  await g.ev('window.diorama.step(20)');
  await g.wait(2600);
  const d = await g.savedGame() || {};
  check('in a world with a number of its own', d.world && d.world !== a.world && d.shown < 40, [d.world, a.world, d.shown]);
  check('the village is as it was', await mine() === village && (await index()).current !== 'show');
  await g.shot(out('3-again'), null, false);

  // taken back, the show waits: the address is still its own, and nothing says to watch whatever is opened next
  await g.clickPage(960, 540);
  check('a touch takes it back', !(await body()).includes('watching') && await g.ev('location.hash') === '#show=0.02' && await g.ev(`sessionStorage.getItem('winter-diorama-watch')`) === null, [await body(), await g.ev('location.hash')]);
  await g.ev('window.diorama.step(60)');
  check('and it does not start over while it is in your hands', await g.status() !== 'Snowed under. A new clearing begins.' && await g.savedGame() !== null, await g.status());
  await press('#btn-open');
  await g.shot(out('4-open'));
  await turn(async () => { const k = (await g.ev(`[...document.querySelectorAll('#open-list b')].map(b => b.textContent)`)).indexOf('First Snow'); await press(`#open-list li:nth-child(${k + 1}) .world-go`); });
  const e = await g.info();
  check('Open goes to the village, in your hands', e.items.length > 40 && !(await body()).includes('watching') && await g.ev('location.hash') === '' && (await g.ev('document.title')).startsWith('First Snow'), [e.items.length, await body(), await g.ev('location.hash'), await g.ev('document.title')]);
  check('with the show still in the list', (await index()).list.some(w => w.id === 'show'), await index());

  // an address that only looks like a show's is not one
  await turn(() => g.ev(`location.hash = '#show=soon'; location.reload()`));
  check('#show=soon is not a show', !(await body()).includes('watching') && (await g.info()).items.length > 40, await body());

  // and going to the address from a page that is open starts the show
  await turn(() => g.ev(`location.hash = '#show'`));
  check('#show typed into an open page starts one', (await body()).includes('watching') && (await g.ev('window.diorama.saveKey()')).endsWith(':show'), await body());

  check('the page logged no errors', g.errors.length === 0, g.errors);
} finally {
  await g.close();
}
process.exit(bad ? 1 : 0);
