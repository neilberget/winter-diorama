// Worlds: starts from a save made before worlds had names, makes two more, switches, renames and deletes, and checks
// that each one comes back as it was left. Pictures of the panels go to tools/out/worlds-*.png.
//
//   npm run dev                      (in another terminal)
//   npm run worlds
import { open } from './drive.mjs';
import { demoSave, villageSave } from './scene.mjs';

const out = n => new URL('./out/worlds-' + n + '.png', import.meta.url).pathname;
const g = await open(process.env.BASE ? { base: process.env.BASE } : {});
let bad = 0;
const check = (what, ok, got) => { console.log((ok ? 'ok    ' : 'WRONG ') + what + (ok ? '' : ': ' + JSON.stringify(got))); if (!ok) bad++; };
const press = async sel => {
  const p = await g.ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
  if (!p) throw new Error('nothing at ' + sel);
  await g.clickPage(...p);
};
const type = text => g.send('Input.insertText', { text });
const key = async (k, code = 0, text) => { for (const t of ['keyDown', 'keyUp']) await g.send('Input.dispatchKeyEvent', { type: t, key: k, windowsVirtualKeyCode: code, ...(t === 'keyDown' && text ? { text } : {}) }); };
const enter = () => key('Enter', 13, '\r');
const text = sel => g.ev(`document.querySelector(${JSON.stringify(sel)}).textContent`);
const names = () => g.ev(`[...document.querySelectorAll('#open-list b')].map(b => b.textContent)`);
const title = () => g.ev('document.title');
const placed = async () => (await g.info()).items.length;
// the page starts again when the world changes: wait for the new one
const turn = async f => {
  await g.ev('window.stale = true');
  await f();
  for (let i = 0; i < 100; i++) { try { if (await g.ev('!window.stale && !!window.diorama')) { await g.wait(300); return; } } catch (e) { /* between pages */ } await g.wait(100); }
  throw new Error('the page did not start again');
};
const goTo = async n => { await press('#btn-open'); await turn(async () => { const k = (await names()).indexOf(n); await press(`#open-list li:nth-child(${k + 1}) .world-go`); }); };

try {
  await g.start(villageSave());
  await g.setTime(11);
  const n0 = await placed();
  check('an old save is the first world', n0 > 40 && (await title()).startsWith('First Snow'), [n0, await title()]);

  await press('#btn-new');
  await g.shot(out('new'));
  for (const c of '2wasd') await key(c, c.toUpperCase().charCodeAt(0), c);
  check('typing goes in the box, not to the game', await g.ev(`document.getElementById('new-name').value`) === '2wasd' && await g.ev(`document.querySelector('.tool[aria-pressed="true"]').dataset.tool`) === 'pine');
  await g.ev(`document.getElementById('new-name').value = ''`);
  await type('first  SNOW'); await enter();
  check('a name is used once', (await text('#new-say')).includes('already'), await text('#new-say'));
  await g.ev(`document.getElementById('new-name').value = ''`);
  await type('Owl <b>Light'); await turn(enter);
  check('a new world is empty, and named', await placed() === 0 && (await title()).startsWith('Owl <b>Light'), [await placed(), await title()]);
  check('it says where you are', (await g.status()).includes('Owl'), await g.status());
  await g.tool('pine'); await g.click(540, 320); await g.click(580, 330); await g.click(600, 300);
  check('three pines planted', await placed() === 3, await placed());

  await press('#btn-music');
  await press('#btn-new'); const idea = await g.ev(`document.getElementById('new-name').placeholder`);
  await turn(enter);
  check('an unnamed world takes the suggestion', (await title()).startsWith(idea), [idea, await title()]);
  check('music stays off', await g.ev(`document.getElementById('btn-music').getAttribute('aria-pressed')`) === 'false');

  await goTo('First Snow');
  check('the first world is as it was', await placed() >= n0 && await g.ev('window.diorama.saveKey()') === 'winter-diorama-save-v1', [await placed(), n0]);
  await goTo('Owl <b>Light');
  check('so is the second', await placed() === 3, await placed());
  const view = await g.ev('JSON.stringify(window.diorama.toPage(0, 0))');
  await press('#btn-open'); await g.wait(200);
  check('taking a picture leaves the view alone', view === await g.ev('JSON.stringify(window.diorama.toPage(0, 0))'));
  check('three worlds, this one first', (await names()).length === 3 && (await names())[0].startsWith('Owl'), await names());
  await g.shot(out('open'));

  await press('#open-list li:first-child .btn');
  await type('Bramble End'); await g.shot(out('rename')); await enter();
  check('renamed', (await names())[0] === 'Bramble End' && (await title()).startsWith('Bramble End'), [await names(), await title()]);
  await press('#open-list li:first-child .btn'); await type('nope'); await key('Escape', 27);
  check('escape leaves the name and the panel', (await names())[0] === 'Bramble End' && await g.ev(`!document.getElementById('open-world').hidden`));
  check('the open world cannot be deleted', await g.ev(`document.querySelectorAll('#open-list li:first-child .btn').length`) === 1);

  const k = (await names()).indexOf(idea) + 1, del = `#open-list li:nth-child(${k}) .btn:last-child`;
  await press(del); check('delete asks first', (await names()).length === 3);
  await g.shot(out('delete'));
  await press(del); check('then deletes', !(await names()).includes(idea) && (await names()).length === 2, await names());
  check('and its save is gone', await g.ev(`Object.keys(localStorage).filter(k => k.startsWith('winter-diorama-save')).length`) === 2);

  // no room left: stay put
  await g.ev(`Storage.prototype.set0 = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('full'); }`);
  await press('#open-list li:nth-child(2) .world-go'); await g.wait(400);
  check('with no room to save, it stays', (await text('#open-say')).includes('no room') && (await title()).startsWith('Bramble End'), await text('#open-say'));
  await g.ev('Storage.prototype.setItem = Storage.prototype.set0');
  await key('Escape', 27);
  check('escape closes', await g.ev(`document.getElementById('open-world').hidden`));
  await press('#btn-notes'); await press('#btn-open');
  check('one panel at a time', await g.ev(`document.getElementById('notes').hidden`));
  await key('Escape', 27);

  // the list is lost, the worlds are not
  await turn(() => g.ev(`localStorage.removeItem('winter-diorama-worlds'); Storage.prototype.setItem = () => {}; location.reload()`));
  await press('#btn-open');
  check('a lost list is made again', (await names()).length === 2, await names());
  await key('Escape', 27);

  await g.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 700, deviceScaleFactor: 2, mobile: true });
  await g.wait(400); await press('#btn-open'); await g.wait(200); await g.shot(out('phone'));
  await press('#btn-new'); await g.wait(200); await g.shot(out('phone-new'));
  if (g.errors.length) { console.error('page errors:', g.errors); bad++; }
} finally { await g.close(); }
process.exitCode = bad ? 1 : 0;
