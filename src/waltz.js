import { rng } from './util.js';

/* ---------- the tune ---------- */
export const BEAT = 60 / 92;
// root (bass) and three chord notes around middle C
export const CH = {
  D: [50, [62, 66, 69]], G: [43, [62, 67, 71]], Bm: [47, [62, 66, 71]],
  A: [45, [61, 64, 69]], Fs: [42, [61, 66, 69]], Em: [40, [59, 64, 67]]
};
export const BARS1 = ['D', 'D', 'G', 'D', 'Bm', 'G', 'A', 'A', 'D', 'Fs', 'G', 'D', 'Em', 'A', 'D', 'D'];
// melody, one entry per bar: [beat, midi note]
export const TUNE1 = [
  [[0, 69], [1, 74], [2, 78]],
  [[0, 81], [2, 78]],
  [[0, 79], [2, 76]],
  [[0, 78]],
  [[0, 74], [1, 78], [2, 83]],
  [[0, 83], [2, 79]],
  [[0, 76], [1, 81], [2, 79]],
  [[0, 76]],
  [[0, 69], [1, 74], [2, 78]],
  [[0, 81], [2, 85]],
  [[0, 83], [1.5, 81], [2, 79]],
  [[0, 78], [2, 74]],
  [[0, 76], [1, 79], [2, 83]],
  [[0, 81], [1, 79], [2, 76]],
  [[0, 74]],
  [[2, 69]]
];
// The tune in the buried music box: slower to make up its mind, and in the minor.
export const BARS2 = ['Bm', 'Bm', 'Fs', 'Bm', 'Em', 'Bm', 'A', 'Fs', 'G', 'D', 'Em', 'Bm', 'G', 'Fs', 'Bm', 'Bm'];
export const TUNE2 = [
  [[0, 78]], [[0, 74], [1, 76], [2, 78]], [[0, 73], [2, 78]], [[0, 71]],
  [[0, 79], [2, 76]], [[0, 78], [2, 74]], [[0, 76], [1, 73], [2, 76]], [[0, 73]],
  [[0, 83]], [[0, 81], [1, 78], [2, 74]], [[0, 79], [2, 76]], [[0, 78], [2, 74]],
  [[0, 74], [1, 76], [2, 79]], [[0, 78], [2, 73]], [[0, 71]], [[2, 74]]
];
// D major pentatonic: placing things plays one of these, low on the left of the field and high on the right
export const PENTA = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83];
// The tune belongs to the two people, whichever one came up to the other.
export function friendTune(world, a, b) {
  const pick = rng(world ^ Math.imul(Math.min(a,b)+1, 7919) ^ Math.imul(Math.max(a,b)+1, 3943));
  const i = 1 + Math.floor(5 * pick()), j = i + 1 + Math.floor(3 * pick());
  const notes = [PENTA[i], PENTA[j], PENTA[i + (pick() < .5 ? -1 : 0)]];
  return pick() < .5 ? notes : notes.reverse();
}
export const note = x => PENTA[Math.max(0, Math.min(9, Math.floor(x * 10)))];

// Learn the two waltzes' intervals once. Give a transition more weight where the beat,
// the starting pitch or the previous interval matches. Never learn across the seam between tunes.
const steps = [];
for (const tune of [TUNE1, TUNE2]) {
  const seq = tune.flat();
  for (let i = 1; i < seq.length; i++) {
    const prev = seq[i - 1][1];
    steps.push({ beat: seq[i][0], prev, delta: seq[i][1] - prev, from: i > 1 ? prev - seq[i - 2][1] : 0 });
  }
}
const scale = [62, 64, 66, 67, 69, 71, 73, 74, 76, 78, 79, 81, 83];
const fits = (n, chord) => CH[chord][1].some(m => (m - n) % 12 === 0);
function nextNote(rand, prev, from, beat, chord) {
  let sum = 0;
  const choices = [];
  for (const n of scale) {
    const delta = n - prev, on = fits(n, chord);
    if (Math.abs(delta) > 7 || (!beat && !on)) continue;
    let count = 0.12;
    for (const t of steps) if (t.delta === delta) count += 1 + (t.beat === beat ? 1.6 : 0) + (t.prev === prev ? 3 : 0) + (t.from === from ? 2 : 0);
    // Favour small steps, especially back towards the singing register.
    sum += count * (on ? 1.6 : 1) * (delta === 0 ? 0.07 : 1) * Math.exp(-Math.abs(delta) * 0.075 - Math.abs(n - 76) * 0.1);
    choices.push({ n, sum });
  }
  const r = rand() * sum;
  return choices.find(c => c.sum > r).n;
}

// A teacher borrows one note from the village, then finds a little turn of
// their own. Keep the three notes with the pupil, even if the grove changes.
export function skatingTune(world, who, pine) {
  const rand = rng(world + Math.imul(who + 1, 7919));
  const first = pine?.[who % pine.length] ?? [74, 78, 81][Math.floor(rand() * 3)];
  const a = first < 72 ? first + 12 : first;
  const b = nextNote(rand, a, 0, 1, 'D');
  return [a, b, nextNote(rand, b, b - a, 2, 'D')];
}

// A grove planted with one drag often sounds the same note many times. Fold repeats.
// After ten pines, answer a short phrase in the same way we answer a full one.
export function motif(pines, world) {
  const notes = pines.filter((n, i) => n !== pines[i - 1]);
  if (notes.length >= 5) return notes.slice(0, 5);
  if (pines.length < 10) return null;
  const rand = rng(world);
  while (notes.length < 5) {
    const last = notes.at(-1), from = last - (notes.at(-2) ?? last);
    notes.push(nextNote(rand, last, from, [0, 1, 2, 0, 1.5][notes.length], 'D'));
  }
  return notes;
}

// Two bars of planting, an answer, the same two bars again and a cadence. The
// ornamentation can change as the village grows, but the tune belongs to this world.
export function compose(pine, world) {
  const rand = rng(pine.reduce((s, n) => Math.imul(33, s) + n, world));
  const minor = pine[4] < pine[0], chords = (minor ? BARS2 : BARS1).slice();
  const opening = [[[0, pine[0]], [1, pine[1]], [2, pine[2]]], [[0, pine[3]], [1.5, pine[4]]]];
  const tune = [];
  let prev = pine[0], from = 0;
  for (let i = 0; i < 16; i++) {
    const fixed = i % 8 < 2 ? opening[i % 8] : i >= 13 ? (minor ? TUNE2 : TUNE1)[i] : null;
    if (i % 8 < 2 && !fits(fixed[0][1], chords[i])) {
      chords[i] = Object.keys(CH).find(c => fits(fixed[0][1], c) && fits(fixed.at(-1)[1], c)) || Object.keys(CH).find(c => fits(fixed[0][1], c));
    }
    const rhythm = fixed || (rand() < 0.5 ? TUNE1 : TUNE2)[i];
    tune.push(rhythm.map(([b, m]) => {
      const n = fixed ? m : nextNote(rand, prev, from, b, chords[i]);
      from = n - prev; prev = n;
      return [b, n];
    }));
  }
  return { tune, chords, pine };
}
