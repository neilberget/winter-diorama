// A ready-made saved game for the test drivers: everything unlocked, plenty of snowflakes, and a small settled
// scene on the four starting plots (world x 448 to 672, y 240 to 400).
// The save format is the one written by save() in src/main.js; an item is [type, x, y, seed, form, age, uses].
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
