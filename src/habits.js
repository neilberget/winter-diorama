// Each optional outing is an arm of a bandit. Keep a recency-weighted estimate
// of its reward, in hundredths. The draw itself is still the village job lottery.
import { clamp, hash2 } from './util.js';

export const pleasures = {
  ice: ['the ice', 'I like the sound the blades make.'],
  hill: ['the sledding hill', 'Just one more run. I always say that.'],
  birds: ['the bird table', 'Stand still and they come right back.'],
  fire: ['the fireside', 'My coat still smells of woodsmoke.'],
  spring: ['the hot spring', 'I like it when my hair freezes.'],
  snow: ['snowball fights', 'I keep a spare one behind my back.'],
  swing: ['the swing', 'From the top I can see over the roofs.'],
  angel: ['making snow angels', 'Fresh snow is for making wings.'],
  stroll: ['long walks', 'I take the long way home.']
};
const kinds = Object.keys(pleasures);
export const learn = (value, reward, rate) => Math.round(value + rate * (100 * clamp(reward, -1, 1) - value));

// An entry is [value, days tried, last day]. An old household starts with no opinions.
export function readTastes(me) {
  const l = me[8];
  if (l != null && !([l.teacher, l.pond, l.day].every(n => Number.isSafeInteger(n) && n >= 0)
    && (l.way === 1 || l.way === -1) && Array.isArray(l.notes) && l.notes.length === 3
    && l.notes.every(n => Number.isInteger(n) && n >= 62 && n <= 83))) me[8] = null;
  const game = me[7];
  if (game != null && !(Array.isArray(game) && game.length === 3 && game.every(Number.isSafeInteger)
    && Math.abs(game[0]) <= 100 && Math.abs(game[1]) <= 100 && game[2] >= 0)) me[7] = null;
  if (me[6] == null) return;
  const saved = me[6], tastes = me[6] = {};
  for (const key of kinds) {
    const a = saved[key];
    if (Array.isArray(a) && a.length === 3 && a.every(Number.isSafeInteger) && Math.abs(a[0]) <= 100 && a[1] > 0 && a[2] >= 0)
      tastes[key] = a;
  }
}

// A quick throw or a feint? Keep trying both. The ball carries the choice
// until it lands, by which time the child might have started their next turn.
export function feintChance(me) {
  const [quick, feint] = me[7] || [0, 0];
  return clamp(.5 + (feint - quick) / 250, .15, .85);
}
export function landed(me, pal, feint, hit) {
  const game = me[7] ??= [0, 0, pal];
  game[+feint] = learn(game[+feint], hit ? 1 : -1, .3);
  game[2] = pal;
}

export function favourite(v) {
  const tastes = v.me[6];
  if (!tastes) return;
  let best, score = 24;
  for (const key of kinds) {
    const a = tastes[key];
    if (a && a[1] >= 2 && a[0] > score) { score = a[0]; best = key; }
  }
  return best;
}

// A favourite at home gives a child a head start. Two days of their own
// experience replace that prior completely, whichever way it went.
export const example = (v, key) => v.kid && v.c.vils.find(o => !o.kid && favourite(o) === key);
export function inclination(v, key) {
  const [value, days] = v.me[6]?.[key] || [0, 0];
  const home = v.kid && days < 2 && example(v, key) ? 32 * (2 - days) : 0;
  return Math.pow(2, Math.min(100, value + home) / 100);
}

// Some like company, some prefer quiet. A flock of birds, a tumble or a race
// with the walker can outweigh either. Only sample after the event.
export function experience(v, key, day, company, outcome = 0) {
  const tastes = v.me[6] ??= {};
  const [value, days, last] = tastes[key] || [0, 0, -1];
  const social = hash2(v.who, v.c.seed + 601) - .5;
  const pleasure = .12 + .52 * hash2(v.who, v.c.seed + 700 + kinds.indexOf(key));
  const reward = pleasure + (company ? social : -social) + outcome;
  tastes[key] = [learn(value, reward, last === day ? .16 : .48), days + (last === day ? 0 : 1), day];
}

// The herd shares a short memory of the wood. Nearby trees share an estimate
// too. Only trees still standing can be chosen, and an unfamiliar patch
// always has a chance. Remember places, never references to scene objects.
export function grazing(changed) {
  const places = new Map();
  const patch = t => Math.floor(t.x / 48) + ',' + Math.floor(t.y / 32);
  const value = t => places.get(patch(t)) || 0;
  function put(key, score) {
    places.delete(key);
    places.set(key, score);
    if (places.size > 32) places.delete(places.keys().next().value);
  }
  function record(t, reward) {
    put(patch(t), learn(value(t), reward, reward < 0 ? .8 : .5));
    changed();
  }
  function choose(trees, roll) {
    const weights = trees.map(t => Math.pow(16, value(t) / 100));
    let r = roll * weights.reduce((a, b) => a + b, 0);
    return trees.find((t, i) => (r -= weights[i]) <= 0);
  }
  function restore(data) {
    places.clear();
    if (!Array.isArray(data)) return;
    for (const a of data.slice(-32)) {
      if (Array.isArray(a) && typeof a[0] === 'string' && /^\d{1,2},\d{1,2}$/.test(a[0]) && Number.isInteger(a[1]) && Math.abs(a[1]) <= 100)
        put(a[0], a[1]);
    }
  }
  return { record, choose, value, restore, keep: () => [...places] };
}
