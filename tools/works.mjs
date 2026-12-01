// Watches a village build something for itself, days at a time: six households pace out a plot, carry what it needs
// and raise it, then use it. Saves a picture at each stage and fails if nothing gets built, or the page logs an error.
//
//   npm run dev                      (in another terminal)
//   node tools/works.mjs             -> tools/out/works-*.png   (a wooded village with two families in it: the hall first, then the barn)
//   node tools/works.mjs rocks       -> the same village with boulders about: the bell tower first
//   node tools/works.mjs three       -> three households only: one thing, and it takes them longer
import { open } from './drive.mjs';
import { villageSave } from './scene.mjs';

const kind = process.argv[2] || '';
const out = n => new URL('./out/works-' + (kind ? kind + '-' : '') + n + '.png', import.meta.url).pathname;
const save = villageSave();
if (kind === 'three') { let k = 0; save.items = save.items.filter(i => i[0] !== 'cabin' || [0, 1, 4].includes(k++)); }
if (kind === 'rocks') for (let k = 0; k < 9; k++) save.items.push(['rock', 420 + k * 40, 500 + (k % 2) * 14, 900 + k, 'rock', 0, 0]);

const g = await open({ width: 1500, height: 900 });
let bad = 0;
const check = (what, ok, extra = '') => { console.log(ok ? 'ok   ' : 'WRONG', what, extra); if (!ok) bad++; };
try {
  await g.start(save);
  await g.lookAt(560, 340);
  const works = () => g.ev(`window.diorama.items().filter(i => ['belfry', 'hall', 'sauna', 'barn'].includes(i.type))`);
  let was = '', built = [], mins = 0;
  for (; mins < 45 && built.length < (kind === 'three' ? 1 : 2) && !g.errors.length; mins++) {
    await g.ev('window.diorama.step(60)');
    const w = await works(), now = w.map(i => i.type + ':' + i.form).join(' ');
    if (now !== was) {
      was = now;
      const i = await g.info();
      console.log('minute', mins + 1, 'at', i.time.toFixed(1) + 'h:', w.map(k => k.type + ' ' + k.form + ' (' + k.uses + ' loads) at ' + k.x + ',' + k.y).join('; '));
      await g.wait(300); await g.shot(out(mins + 1));
    }
    built = w.filter(i => i.form === 'built').map(i => i.type);
  }
  check('the village built something', built.length > 0, built.join(', ') + ' in ' + mins + ' minutes');
  if (kind === 'rocks') check('with boulders about, the tower came first', built[0] === 'belfry');
  if (kind === 'three') check('three households build one thing only', (await works()).length === 1);
  // then live with it for a few days: the bell, the sauna, a dance
  await g.ev('window.diorama.step(900)');
  const seen = (await g.ev('window.diorama.moments()')).filter(k => /toll|dance|plunge/.test(k));
  console.log('after four more days:', seen.join(', ') || 'none of the bell, the dance or the snow');
  if (built.includes('belfry')) check('the bell has rung', seen.includes('moment:toll'));
  await g.wait(300); await g.shot(out('after'));
  check('no page errors', !g.errors.length, g.errors.join('; '));
} finally { await g.close(); }
process.exitCode = bad ? 1 : 0;
