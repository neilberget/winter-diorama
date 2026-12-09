// Drive the running game in headless Chrome with real mouse input, and take screenshots of it.
// Needs the dev server (`npm run dev`), Node 22 or later and Google Chrome. No packages: it talks to Chrome's
// DevTools protocol over a WebSocket. See tools/snap.mjs for a complete example.
//
//   const g = await open();                     // a fresh browser with no saved game
//   await g.start(demoSave());                  // load the game, optionally from a save (see tools/scene.mjs)
//   await g.tool('path');                       // click a tray button
//   await g.drag([[470, 330], [540, 322]]);     // press, move through and release, in world pixels
//   await g.click(500, 300);                    // click a world pixel
//   await g.shot('tools/out/x.png');            // the whole page; pass a clip in CSS pixels for a part of it
//   await g.move(600, 400);                     // move the pointer, in page pixels
//   console.log(await g.info(), g.errors);
//   await g.close();
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SAVE_KEY = 'winter-diorama-save-v1';

export async function open({ base = 'http://localhost:5173/', width = 1200, height = 760, scale = 2, mobile = false, args = [] } = {}) {
  if (!existsSync(CHROME)) throw new Error('Chrome not found at ' + CHROME + '. Set the CHROME environment variable to its path.');
  try { await fetch(base); } catch (e) { throw new Error('Nothing is answering at ' + base + '. Start the game first with `npm run dev`.'); }

  const port = 9400 + Math.floor(Math.random() * 500);
  const profile = mkdtempSync(join(tmpdir(), 'diorama-chrome-'));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + profile,
    '--hide-scrollbars', '--no-first-run', '--mute-audio', ...args, 'about:blank'], { stdio: 'ignore' });

  let ws;
  for (let i = 0; i < 100 && !ws; i++) {
    try {
      const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page');
      if (page) ws = new WebSocket(page.webSocketDebuggerUrl);
    } catch (e) { await sleep(200); }
  }
  if (!ws) { chrome.kill(); throw new Error('Chrome started but did not open its debugging port.'); }
  await new Promise(r => ws.addEventListener('open', r));

  let id = 0;
  const waiting = new Map(), errors = [];
  ws.addEventListener('message', m => {
    const d = JSON.parse(m.data);
    if (d.id && waiting.has(d.id)) { const w = waiting.get(d.id); waiting.delete(d.id); d.error ? w.rej(new Error(d.error.message)) : w.res(d.result); }
    else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
    else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map(a => a.value || a.description).join(' '));
  });
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; waiting.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  // run an expression in the page and get its value back; a throw in the page is a throw here
  const ev = async expression => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const go = async url => { await send('Page.navigate', { url }); await sleep(300); };
  const mouse = (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', { type, x, y, ...extra });
  // clicks and drags in page (CSS) pixels
  const clickPage = async (x, y) => {
    await mouse('mouseMoved', x, y);
    await mouse('mousePressed', x, y, { button: 'left', buttons: 1, clickCount: 1 });
    await mouse('mouseReleased', x, y, { button: 'left', clickCount: 1 });
    await sleep(60);
  };
  const toPage = (x, y) => ev(`window.diorama.toPage(${x}, ${y})`);

  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile });

  return {
    send, ev, errors, clickPage,
    move: (x, y) => mouse('mouseMoved', x, y),
    // Load the game. With a save object, the game starts from it; without, from an empty field.
    // A hash such as '#dusk' or '#fast' is passed on to the game.
    async start(save, hash = '') {
      await go(base + 'package.json');                     // any page on the same address, so the save can be put in place first
      await ev('localStorage.clear(); sessionStorage.clear()');              // every world, and the list of them
      if (save) await ev(`localStorage.setItem('${SAVE_KEY}', ${JSON.stringify(JSON.stringify(save))})`);
      await go(base + hash);
      for (let i = 0; i < 100; i++) { if (await ev('!!window.diorama')) return; await sleep(100); }
      throw new Error('The game did not start. Errors so far: ' + JSON.stringify(errors));
    },
    // everything below takes world pixels (the 1120 x 640 world), wherever the view happens to be
    async click(x, y) { const p = await toPage(x, y); await clickPage(p[0], p[1]); },
    async hover(x, y) { const p = await toPage(x, y); await mouse('mouseMoved', p[0], p[1]); },
    async drag(points, steps = 6) {
      const P = [];
      for (const [x, y] of points) P.push(await toPage(x, y));
      await mouse('mouseMoved', P[0][0], P[0][1]);
      await mouse('mousePressed', P[0][0], P[0][1], { button: 'left', buttons: 1, clickCount: 1 });
      for (let i = 1; i < P.length; i++) for (let k = 1; k <= steps; k++) {
        await mouse('mouseMoved', P[i - 1][0] + (P[i][0] - P[i - 1][0]) * k / steps, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * k / steps, { button: 'left', buttons: 1 });
      }
      const L = P[P.length - 1];
      await mouse('mouseReleased', L[0], L[1], { button: 'left', clickCount: 1 });
      await sleep(80);
    },
    lookAt: (x, y) => ev(`window.diorama.lookAt(${x}, ${y})`),
    // click a tray button by its name: pine, oak, rock, snowman, cabin, path, lantern, lights, pond, move, shovel
    async tool(name) {
      const [x, y] = await ev(`(() => { const r = document.querySelector('[data-tool="${name}"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
      await clickPage(x, y);
      const on = await ev(`document.querySelector('.tool[aria-pressed="true"]').dataset.tool`);
      if (on !== name) throw new Error(`Clicked ${name} but ${on} is selected (is it still locked?)`);
    },
    // set the time of day (0 to 24) and hold it there
    setTime: h => ev(`(() => { const s = document.getElementById('time'); s.value = ${h}; s.dispatchEvent(new Event('input')); const p = document.getElementById('btn-play'); if (p.textContent === 'Pause') p.click(); })()`),
    info: () => ev('window.diorama.info()'),
    status: () => ev(`document.getElementById('status').textContent`),
    savedGame: () => ev(`JSON.parse(localStorage.getItem(window.diorama.saveKey()))`),
    wait: sleep,
    // Save a PNG. clip is { x, y, width, height } in page pixels; add scale to enlarge it. Pass park = false to leave
    // the pointer where it is (while watching, a pointer that moves brings the top bar up).
    async shot(file, clip, park = true) {
      if (park) await mouse('mouseMoved', 2, 2);           // park the pointer so no ghost preview is in the picture
      await sleep(120);
      const r = await send('Page.captureScreenshot', clip ? { format: 'png', clip: { scale: 1, ...clip } } : { format: 'png' });
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, Buffer.from(r.data, 'base64'));
      return file;
    },
    async close() {
      try { ws.close(); } catch (e) { /* already gone */ }
      chrome.kill();
      await sleep(300);
      try { rmSync(profile, { recursive: true, force: true }); } catch (e) { /* Chrome may still hold a file; the system clears temp files */ }
    }
  };
}
