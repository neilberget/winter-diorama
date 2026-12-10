// The plan Watch builds toward (src/plan.js), drawn on its own: no game, no browser but for the picture. For each world,
// the lie of its land (darker where it is steeper), the ways, the house lots in the order they are built, the ground
// kept for the village (the green, and orange where the shops go), the first pond, and where the wood is planned.
//
//   node tools/plan.mjs                 -> tools/out/plan-1.png, plan-2.png: eight worlds, two of each skeleton
//   node tools/plan.mjs 31 77 5005      -> those worlds (four to a picture)
//   node tools/plan.mjs ladder 31       -> the ladder a world from before is built toward, on flat ground
// It also says, for each: which skeleton, how many lots it found, and how long the plan took to make.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { makeLand } from '../src/land.js';
import { makePlan } from '../src/plan.js';

const COLS = 10, ROWS = 8, CW = 112, CH = 80, WW = COLS * CW, WH = ROWS * CH;
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const args = process.argv.slice(2), old = args.includes('ladder'), nums = args.map(Number).filter(n => n > 0);
const out = n => new URL('./out/plan-' + n, import.meta.url).pathname;
mkdirSync(new URL('./out/', import.meta.url).pathname, { recursive: true });
const land = makeLand({ WW, WH, CELL: 4, level: [4 * CW, 3 * CH, 6 * CW, 5 * CH] });
const planOf = n => { land.shape(n, old ? 0 : 1); const t = performance.now(), p = makePlan(n, COLS, ROWS, CW, CH, land, old ? 0 : 1); return [p, performance.now() - t]; };

// with no worlds named: the first two of each skeleton
let worlds = nums;
if (!worlds.length) {
  const seen = {};
  for (let n = 1; n < 400 && worlds.length < 8; n++) { const [p] = planOf(n); if ((seen[p.name] = (seen[p.name] || 0) + 1) <= 2) worlds.push(n); if (old && worlds.length > 3) break; }
  worlds.sort((a, b) => planOf(a)[0].name.localeCompare(planOf(b)[0].name) || a - b);
}

function draw(n) {
  const [P, ms] = planOf(n), s = [];
  // (planOf has shaped the land for this world)
  for (let y = 0; y < WH; y += 8) for (let x = 0; x < WW; x += 8) {
    const sl = land.slopeIn(x + 4, y + 4, 4, 4), h = land.h(x + 4, y + 4), v = Math.round(236 - Math.min(1, sl / 0.9) * 120 + Math.max(-14, Math.min(14, h / 3)));
    s.push(`<rect x="${x}" y="${y}" width="8" height="8" fill="rgb(${v},${v + 4},${Math.min(255, v + 12)})"/>`);
  }
  for (let y = 2; y < WH; y += 4) for (let x = 2; x < WW; x += 4) { const k = P.keep(x, y); if (k) s.push(`<rect x="${x - 2}" y="${y - 2}" width="4" height="4" fill="${k === 'civic' ? '#e8a04c' : k === 'green' ? '#8fd08f' : '#c4e6b0'}" opacity="0.55"/>`); }
  for (let c = 1; c < COLS; c++) s.push(`<line x1="${c * CW}" y1="0" x2="${c * CW}" y2="${WH}" stroke="#fff" stroke-width="0.5" opacity="0.7"/>`);
  for (let r = 1; r < ROWS; r++) s.push(`<line x1="0" y1="${r * CH}" x2="${WW}" y2="${r * CH}" stroke="#fff" stroke-width="0.5" opacity="0.7"/>`);
  s.push(`<rect x="${4 * CW}" y="${3 * CH}" width="${2 * CW}" height="${2 * CH}" fill="none" stroke="#445" stroke-dasharray="4 4"/>`);
  for (const c of P.cells) s.push(`<path d="M${c.x - 4} ${c.y + 3} L${c.x} ${c.y - 7} L${c.x + 4} ${c.y + 3} Z" fill="${c.band ? '#1f5a3c' : '#3f8a5c'}"/>`);
  s.push(`<ellipse cx="${P.pond.x}" cy="${P.pond.y}" rx="42" ry="21" fill="#9fd4e6" stroke="#5a9ab0"/>`);
  P.ways.forEach((w, k) => s.push(`<polyline points="${w.pts.map(p => p.x + ',' + p.y).join(' ')}" fill="none" stroke="${k ? '#8a5a2a' : '#5a3410'}" stroke-width="${k ? 3 : 4}" stroke-linecap="round" stroke-linejoin="round"/>`));
  for (const m of P.meets) s.push(`<circle cx="${m.x}" cy="${m.y}" r="4" fill="none" stroke="#c03030" stroke-width="1.5"/>`);
  for (const l of P.lots.slice().sort((a, b) => a.y - b.y)) {
    s.push(`<rect x="${l.x - 27}" y="${l.y - 44}" width="54" height="44" fill="${l.k < 2 ? '#c8783c' : l.k < 12 ? '#d9a066' : '#e6cfa8'}" stroke="#5a3410" stroke-width="1.2" opacity="0.92"/>`);
    s.push(`<text x="${l.x}" y="${l.y - 14}" font-size="20" font-family="Helvetica" font-weight="bold" text-anchor="middle" fill="#2a1808">${l.k + 1}</text>`);
  }
  s.push(`<circle cx="${P.oak.x}" cy="${P.oak.y}" r="6" fill="#8a6a3a"/><path d="M${P.tree.x - 6} ${P.tree.y} L${P.tree.x} ${P.tree.y - 16} L${P.tree.x + 6} ${P.tree.y} Z" fill="#c03030"/>`);
  // the plots in the order they would be bought, for the first twenty
  const order = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (!(c >= 4 && c <= 5 && r >= 3 && r <= 4)) order.push([P.rank(c, r), c, r]);
  order.sort((a, b) => a[0] - b[0]).slice(0, 24).forEach(([, c, r], k) => s.push(`<text x="${c * CW + 5}" y="${r * CH + 13}" font-size="11" font-family="Helvetica" fill="#334" opacity="0.8">${k + 1}</text>`));
  s.push(`<text x="10" y="${WH - 10}" font-size="22" font-family="Helvetica" font-weight="bold" fill="#223">world ${n}: ${P.name}</text>`);
  console.log(String(n).padStart(7), '|', P.name.padEnd(14), '| lots', P.lots.length, '| ways', P.ways.map(w => w.pts.length * 6).join(' '), '| wood cells', P.cells.length, '|', ms.toFixed(0), 'ms');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WW}" height="${WH}" viewBox="0 0 ${WW} ${WH}">${s.join('')}</svg>`;
}

for (let k = 0; k * 4 < worlds.length; k++) {
  const set = worlds.slice(k * 4, k * 4 + 4), html = out((old ? 'ladder-' : '') + (k + 1) + '.html'), png = out((old ? 'ladder-' : '') + (k + 1) + '.png');
  writeFileSync(html, `<!doctype html><body style="margin:0;background:#223;display:grid;grid-template-columns:${WW}px ${WW}px;gap:8px;padding:8px">${set.map(draw).join('')}</body>`);
  const rows = Math.ceil(set.length / 2);
  spawnSync(CHROME, ['--headless=new', '--hide-scrollbars', '--force-device-scale-factor=1', `--window-size=${WW * 2 + 24},${rows * (WH + 8) + 8}`, '--screenshot=' + png, 'file://' + html], { stdio: 'ignore' });
  console.log('->', png);
}
