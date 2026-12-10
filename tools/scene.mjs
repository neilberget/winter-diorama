// A ready-made saved game for the test drivers: everything unlocked, plenty of snowflakes, and a small settled
// scene on the four starting plots (world x 448 to 672, y 240 to 400).
// The save format is the one written by save() in src/main.js; an item is [type, x, y, seed, form, age, uses], and
// a cabin may add { style, folk } (which house design, and who lives there as [person, is a child]). A tree may add
// { style } (its kind), and anything that can be strung { lights } (which colours, from 1). `strings` beside `items`
// lists the strings hung between things, each as [index of one item, index of the other, colours]. Lights that are
// still news to the village carry `hung` as well (the day they went up, and how far through it): a fourth number on a
// string, and beside `lights` on an item.
const COLS = 10, ROWS = 8;

export function demoSave({ flakes = 500, items = DEMO_ITEMS, plots = [[4, 3], [5, 3], [4, 4], [5, 4]] } = {}) {
  const claimed = new Array(COLS * ROWS).fill(0);
  for (const [c, r] of plots) claimed[r * COLS + c] = 1;
  return {
    v: 1, flakes, best: items.length, seedN: 100, housed: 0, time: 11,
    seen: { bird: true, fox: true, skate: true, seed: true },
    unlocked: ['pine', 'oak', 'rock', 'snowman', 'cabin', 'path', 'lantern', 'lights', 'feeder', 'well', 'pond', 'hill'],
    claimed, items, found: [], paths2: []
  };
}

export const DEMO_ITEMS = [
  ['cabin', 520, 292, 3, 'settled', 0, 0],
  ['pond', 620, 366, 5, 'fresh', 0, 0],
  ['snowman', 470, 352, 7, 'fresh', 0, 0],
  ['lantern', 548, 318, 9, 'new', 0, 0],
  ['rock', 566, 340, 11, 'rock', 0, 0],
  ['oak', 604, 284, 13, 'grown', 0, 0],
  ['pine', 460, 282, 15, 'grown', 0, 0],
  ['pine', 474, 304, 17, 'grown', 0, 0],
  ['pine', 648, 270, 19, 'grown', 0, 0],
  ['pine', 660, 292, 21, 'grown', 0, 0],
  ['pine', 636, 300, 23, 'young', 0, 0]
];

// A bigger scene for watching people live: a cabin of every design, a wood on either side, a pond and lanterns.
export function villageSave() {
  const items = [], add = (type, x, y, form) => items.push([type, x, y, items.length * 7 + 3, form, 0, 0]);
  const homes = [[400, 270, 'homestead'], [560, 250, 'settled'], [720, 270, 'lodge'], [400, 420, 'settled'], [560, 440, 'new'], [720, 420, 'homestead']];
  homes.forEach(([x, y, form], k) => items.push(['cabin', x, y, k * 5 + 2, form, 0, 0, { style: k }]));
  add('pond', 570, 350, 'fresh');
  for (const [x, y] of [[480, 320], [650, 320], [480, 460]]) add('lantern', x, y, 'new');
  add('snowman', 450, 300, 'dapper'); add('rock', 620, 460, 'rock'); add('oak', 470, 230, 'swing');
  for (let k = 0; k < 46; k++) {
    const left = k % 2, x = (left ? 345 : 660) + ((k * 53) % 115) * 1 + (left ? -8 : 10), y = 168 + ((k * 37) % 50);
    if (!items.some(i => Math.hypot(i[1] - x, (i[2] - y) * 1.6) < 15)) add(k % 7 === 5 ? 'oak' : 'pine', x, y, k % 11 === 4 ? 'snag' : 'grown');
  }
  for (const [x, y] of [[350, 300], [450, 252], [508, 262], [612, 246], [768, 300], [455, 415], [510, 430], [668, 415]]) add('pine', x, y, 'grown');
  for (const i of items) if (i[0] === 'oak' && i[4] === 'snag') i[4] = 'grown';
  const plots = [];
  for (let c = 3; c <= 6; c++) for (let r = 1; r <= 5; r++) plots.push([c, r]);
  return { ...demoSave({ items, plots }), time: 7.5 };
}

// The same village with families in it, which is what makes it want a barn. With `stood` (seconds), the barn is
// there already and has stood that long: 600 is long enough for all of its animals to have come.
export function farmSave(stood) {
  const save = villageSave();
  for (const i of save.items) if (i[0] === 'cabin' && i[4] !== 'lodge') i[4] = 'homestead';
  save.items.push(['rock', 430, 372, 901, 'rock', 0, 0]);
  if (stood !== undefined) save.items.push(['barn', 480, 366, 903, 'built', stood, 18]);
  return save;
}

// A village with a street in it, for the round that added wells, shops and hills: four shops along a lit path with a
// finished square in front of them, six households round about, a well, bird tables, a hockey pond with a skaters'
// rock, a sledding hill, a treehouse and a snowman with a lantern. Everything is already in the form it grows into.
export function doingsSave() {
  const items = [], put = (type, x, y, form, uses = 0, extra) => items.push([type, x, y, items.length * 7 + 5, form, 0, uses, ...(extra ? [extra] : [])]);
  [[300, 190, 'homestead'], [450, 180, 'settled'], [610, 180, 'homestead'], [770, 195, 'lodge'], [270, 530, 'homestead'], [545, 525, 'settled']].forEach(([x, y, form], k) => put('cabin', x, y, form, 0, { style: k }));
  put('bakery', 366, 302, 'built', 9); put('inn', 462, 300, 'built', 14); put('store', 556, 302, 'built', 9); put('smithy', 640, 302, 'built', 10);
  put('square', 500, 364, 'built', 12); put('well', 612, 362, 'roofed', 6); put('feeder', 400, 366, 'busy', 5); put('feeder', 660, 500, 'stocked', 1);
  put('pond', 716, 408, 'hockey'); put('rock', 770, 428, 'seat'); put('hill', 372, 448, 'run', 4);
  for (const [x, y] of [[336, 326], [420, 326], [600, 326], [690, 326], [770, 326]]) put('lantern', x, y, 'post');
  put('lantern', 298, 240, 'new'); put('snowman', 312, 250, 'watchman'); put('snowman', 590, 470, 'dapper');
  put('oak', 700, 230, 'treehouse'); put('oak', 250, 300, 'grown'); put('oak', 830, 360, 'grown');
  for (const [x, y] of [[690, 268], [820, 250], [838, 262]]) put('rock', x, y, 'rock');
  for (let k = 0; k < 40; k++) {                           // a wood along the top and down the right, and a few pines among the houses
    const x = 250 + (k * 53) % 600, y = 104 + (k * 37) % 44;
    if (!items.some(i => Math.hypot(i[1] - x, (i[2] - y) * 1.6) < 15)) put(k % 7 === 5 ? 'oak' : 'pine', x, y, k % 11 === 4 ? (k % 7 === 5 ? 'grown' : 'snag') : 'grown');
  }
  for (const [x, y] of [[850, 190], [862, 300], [846, 420], [860, 470], [236, 420], [250, 440], [470, 470], [640, 452], [380, 216], [540, 214], [700, 520], [820, 520]]) put('pine', x, y, 'grown');
  const cells = new Set(), PGW = 560, line = (x0, y0, x1, y1) => {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
    for (let k = 0; k <= n; k++) { const cx = Math.round((x0 + (x1 - x0) * k / n) / 2), cy = Math.round((y0 + (y1 - y0) * k / n) / 2); for (const [dx, dy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) cells.add((cy + dy) * PGW + cx + dx); }
  };
  line(290, 318, 420, 320); line(420, 320, 600, 316); line(600, 316, 800, 320);                    // the street
  line(300, 198, 304, 318); line(450, 188, 412, 250); line(412, 250, 410, 320); line(610, 188, 598, 316); line(770, 203, 760, 318);      // lanes down to it from the houses above
  line(440, 322, 452, 344); line(560, 320, 548, 344); line(500, 384, 520, 470); line(520, 470, 545, 531); line(330, 320, 290, 420); line(290, 420, 270, 536); line(690, 320, 700, 384);
  const plots = [];
  for (let c = 2; c <= 7; c++) for (let r = 1; r <= 6; r++) plots.push([c, r]);
  return { ...demoSave({ items, plots }), paths2: [...cells], time: 7.5 };
}

// (for looking at hills: one of each form in a row)
export function hillSheet() {
  const items = [];
  ['fresh', 'run', 'jump', 'lit'].forEach((f, k) => items.push(['hill', 400 + k * 100, 330, k * 7 + 3, f, 0, f === 'fresh' ? 0 : 20]));
  items.push(['cabin', 560, 240, 5, 'homestead', 0, 0, { style: 1 }], ['pine', 440, 300, 9, 'grown', 0, 0], ['snowman', 520, 380, 11, 'fresh', 0, 0]);
  const plots = [];
  for (let c = 2; c <= 7; c++) for (let r = 2; r <= 5; r++) plots.push([c, r]);
  return { ...demoSave({ items, plots }), time: 12 };
}
