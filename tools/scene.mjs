// A ready-made saved game for the test drivers: everything unlocked, plenty of snowflakes, and a small settled
// scene on the four starting plots (world x 448 to 672, y 240 to 400).
// The save format is the one written by save() in src/main.js; an item is [type, x, y, seed, form, age, uses], and
// a cabin may add { style, folk } (which house design, and who lives there as [person, is a child]).
const COLS = 10, ROWS = 8;

export function demoSave({ flakes = 500, items = DEMO_ITEMS, plots = [[4, 3], [5, 3], [4, 4], [5, 4]] } = {}) {
  const claimed = new Array(COLS * ROWS).fill(0);
  for (const [c, r] of plots) claimed[r * COLS + c] = 1;
  return {
    v: 1, flakes, best: items.length, seedN: 100, housed: 0, time: 11,
    seen: { bird: true, fox: true, skate: true, seed: true },
    unlocked: ['pine', 'oak', 'rock', 'snowman', 'cabin', 'path', 'lantern', 'pond'],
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
