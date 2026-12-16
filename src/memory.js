// The diary has room for two lines a day. Keep a few quieter threads separately,
// including the time each errand takes. Only finished outings go into a save.
import { clamp } from './util.js';
import { PENTA, note, motif, compose } from './waltz.js';

const verbs = {
  lamps: 'lit a street lamp', water: 'drew water from the well', hill: 'rode down the hill',
  smith: 'became the smith', hat: 'brought a hat for your snowman', sledpair: 'rode down the hill with you',
  lesson: 'gave a skating lesson', stars: 'hung paper stars', candle: 'visited the bank for the lantern skate'
};
// Estimated time after the approach, including the climb and ride in the case of a hill.
const work = { lamps: 1, water: 3.2, hill: 7, lesson: 9, stars: 3, candle: 1.7 };

export function makeMemory({ clock, day, world, name, changed }) {
  let pines = [], score = null;
  const past = {}, active = new Map(), gifts = [];

  function plant(x) {
    if (score) return;
    pines.push(note(x));
    const phrase = motif(pines, world());
    if (phrase) score = compose(phrase, world());
    changed(true);
  }
  function remember(kind, v) {
    const entry = [day(), v.who];
    const h = past[kind] ??= { first: entry, count: 0, delay: 0 };
    const fresh = !h.last || h.last[0] !== entry[0] || h.last[1] !== entry[1];
    h.last = entry;
    h.count++;
    changed(fresh);
  }
  function begin(kind, v, place, x, y, pupil) {
    // Learn the residual over a straight walk at a typical pace. Paths, drifts,
    // a queue at the top and the shape of the village all affect the estimate.
    const walk = o => Math.hypot(x - o.x, y - o.y) / (o.kid ? 10 : 9);
    const seconds = Math.max(walk(v), pupil ? walk(pupil) : 0) + work[kind];
    const start = clock(), due = start + Math.max(1, seconds + (past[kind]?.delay || 0));
    const a = { kind, v, place, start, seconds, due, pupil, focus: pupil ? { x, y } : place };
    active.set(v, a);
    return a;
  }
  function finish(v) {
    const a = active.get(v);
    if (!a) return;
    active.delete(v);
    if (a.place.dead) return;
    a.end = clock();
    remember(a.kind, v);
    const h = past[a.kind];
    if (a.kind === 'stars') {
      const { day, from, to } = v.me[9];
      h.pattern = [day, from, to];
    }
    if (a.pupil) {
      const l = v.me[8];
      h.pupil = a.pupil.who;
      h.learnt = l ? [l.day, l.teacher] : null;
    }
    // A single blizzard or a long wait for the player shouldn't spoil tomorrow's shot.
    const error = clamp(a.end - a.start - a.seconds, -5, 8);
    h.delay += (error - h.delay) / Math.min(h.count + 1, 6);
  }
  function story(kind) {
    const h = past[kind];
    if (!h) return '';
    const [then, first] = h.first, [now, last] = h.last;
    if (kind === 'stars') {
      const [saw, from, to] = h.pattern;
      return 'On day ' + (saw + 1) + ', ' + name(last) + ' stopped under ' + name(from) + '’s lights. On day ' + (now + 1) + ', ' + name(last) + ' hung stars in those colours for ' + name(to) + '.';
    }
    if (kind === 'lesson') {
      const start = h.learnt ? name(h.learnt[1]) + ' showed ' + name(last) + ' a skating turn on day ' + (h.learnt[0] + 1) + '. ' : '';
      return start + 'On day ' + (now + 1) + ', ' + name(last) + ' taught ' + name(h.pupil) + (start ? ' the same turn.' : ' a turn on the ice.');
    }
    // A person can turn up in more than one thread, even if neither detail
    // won a line in the diary. Tie the two together by identity, never by name.
    for (const other of ['hat', 'sledpair', 'smith', 'hill', 'lamps', 'water']) {
      if (other === kind || !past[other]) continue;
      const [before, who] = past[other].first;
      if (who === last && before < now)
        return name(last) + ', who ' + verbs[other] + ' on day ' + (before + 1) + ', ' + verbs[kind] + ' on day ' + (now + 1) + '.';
    }
    if (now === then && last !== first) return 'On day ' + (then + 1) + ', ' + name(first) + ' ' + verbs[kind] + '. So did ' + name(last) + '.';
    let text = 'On day ' + (then + 1) + ', ' + name(first) + ' ' + verbs[kind] + '.';
    if (now > then) text += ' On day ' + (now + 1) + ', ' + (last === first ? name(last) + ' did it again.' : 'it was ' + name(last) + '’s turn.');
    return text;
  }
  function recall() {
    const keys = Object.keys(past);
    // Give memories involving the walker a turn before the everyday ones.
    const recent = keys.filter(k => (k === 'hat' || k === 'sledpair') && day() - past[k].last[0] <= 1)
      .sort((a, b) => past[b].last[0] - past[a].last[0])[0];
    return keys.length ? story(recent || keys[day() % keys.length]) : '';
  }
  function restore(data, trees) {
    if (Array.isArray(data?.pines)) {
      pines = data.pines.filter(n => PENTA.includes(n)).slice(0, 10);
    } else {
      // Old worlds never saved the view at planting. Read the trees still standing
      // from left to right in pitch, in the order they are in the save.
      pines = trees.slice(0, 10).map(x => note(x));
    }
    const phrase = motif(pines, world());
    if (phrase) score = compose(phrase, world());
    const valid = a => Array.isArray(a) && a.length === 2 && a.every(n => Number.isSafeInteger(n) && n >= 0);
    for (const kind of Object.keys(data?.past || {})) {
      const h = data.past[kind];
      if (kind === 'stars' && !(Array.isArray(h?.pattern) && h.pattern.length === 3 && h.pattern.every(n => Number.isSafeInteger(n) && n >= 0))) continue;
      if (kind === 'lesson' && !(Number.isSafeInteger(h?.pupil) && h.pupil >= 0 && (h.learnt == null || valid(h.learnt)))) continue;
      if (Object.hasOwn(verbs, kind) && valid(h?.first) && valid(h.last) && Number.isSafeInteger(h.count) && h.count > 0)
        past[kind] = { first: h.first, last: h.last, count: h.count, delay: Number.isFinite(h.delay) ? clamp(h.delay, -5, 8) : 0 };
      if (kind === 'lesson' && past.lesson) Object.assign(past.lesson, { pupil: h.pupil, learnt: h.learnt });
      if (kind === 'stars' && past.stars) past.stars.pattern = h.pattern;
    }
  }
  // Live threads only. A removed string or a new day closes the invitation.
  function gift(a, hour) {
    a.day = day(); a.evening = hour < 18.4;
    gifts.push(a);
    if (gifts.length > 6) gifts.shift();
  }
  function pending() {
    return gifts.filter(a => a.day === day() && !a.place.dead);
  }
  return { plant, remember, begin, finish, gift, pending, cancel: v => active.delete(v), active, story, recall, past,
    get score() { return score; }, keep: () => ({ pines, past }), restore };
}
