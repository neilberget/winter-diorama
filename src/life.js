// What becomes of each thing you place.
//
// Every item has a form and an age (seconds spent in that form). A form may list what it can turn into next:
//   to     the form it becomes
//   after  seconds it must have spent in its current form first
//   when   a test of the item and its surroundings; the first entry in the list that passes wins
// Forms with no "next" are where a story ends (until something around them changes).
//
// The tests get the item and a small set of questions about the world (see `world` in main.js):
//   w.near(it, kind, r)   is another item of that kind within r pixels?
//   w.count(it, kind, r)  how many are?
//   w.path(it, r)         is a laid path within r pixels (for a cabin: of its door)?
//   w.birds()             how many birds are about
// kind is a type ('cabin', 'pond'...), 'tree' for any standing pine or oak, or 'type:form' for one exact form.
// it.luck is a number from 0 to 1 fixed when the item is placed, so two things in the same spot can still fare differently.
//
// name is what the field notes call a form once found; clue is all they say before then.

export const LIFE = {
  pine: {
    title: 'Pines', start: 'sapling', legacy: 'grown',
    forms: {
      sapling: { name: 'Pine sapling', next: [{ to: 'young', after: 30 }] },
      young: { name: 'Young pine', clue: 'A sapling, given a little time.', next: [{ to: 'grown', after: 60 }] },
      grown: {
        name: 'Pine', clue: 'A young pine, given a little more.',
        next: [
          { to: 'festive', after: 40, when: (it, w) => w.near(it, 'cabin', 52) && !w.near(it, 'pine:festive', 80) },
          { to: 'snag', after: 200, when: (it, w) => it.luck < 0.3 && w.count(it, 'tree', 24) >= 4 },
          { to: 'ancient', after: 300, when: (it, w) => w.count(it, 'tree', 30) === 0 }
        ]
      },
      festive: { name: 'Decorated pine', clue: 'People dress up a pine that grows by their door.' },
      ancient: { name: 'Ancient pine', clue: 'A pine with room to itself never stops growing.' },
      snag: { name: 'Snag', clue: 'In a crowded stand, not every pine makes it.', next: [{ to: 'log', after: 180 }] },
      log: { name: 'Fallen log', clue: 'What a snag comes to in the end.' }
    }
  },
  oak: {
    title: 'Oaks', start: 'sapling', legacy: 'grown',
    forms: {
      sapling: { name: 'Oak sapling', next: [{ to: 'young', after: 35 }] },
      young: { name: 'Young oak', clue: 'A sapling, given a little time.', next: [{ to: 'grown', after: 70 }] },
      grown: {
        name: 'Oak', clue: 'A young oak, given a little more.',
        next: [
          { to: 'swing', after: 60, when: (it, w) => w.near(it, 'cabin', 64) && !w.near(it, 'oak:swing', 90) },
          { to: 'owl', after: 240, when: (it, w) => it.luck < 0.5 && !w.near(it, 'cabin', 90) && !w.near(it, 'lantern', 70) && !w.near(it, 'oak:owl', 200) },
          { to: 'nest', after: 150, when: (it, w) => it.luck >= 0.5 && !w.near(it, 'cabin', 64) && w.birds() > 0 }
        ]
      },
      swing: { name: 'Oak with a swing', clue: 'A sturdy branch near a home is too good to waste.' },
      nest: { name: 'Nesting oak', clue: 'Birds settle in an oak that people leave alone.' },
      owl: { name: 'Owl oak', clue: 'Something roosts where it is quiet and dark. Look at night.' }
    }
  },
  rock: {
    title: 'Rocks', start: 'rock',
    forms: {
      rock: {
        name: 'Boulder',
        next: [
          { to: 'cairn', after: 90, when: (it, w) => w.path(it, 14) && w.near(it, 'cabin', 200) },
          { to: 'den', after: 150, when: (it, w) => w.count(it, 'tree', 36) >= 3 && !w.near(it, 'cabin', 80) && !w.near(it, 'rock:den', 400) },
          { to: 'mound', after: 420, when: (it, w) => !w.near(it, 'tree', 30) && !w.near(it, 'cabin', 60) && !w.path(it, 30) }
        ]
      },
      cairn: { name: 'Cairn', clue: 'Walkers stack stones beside a path.' },
      den: { name: 'Fox den', clue: 'A boulder among trees, away from people, makes a good front door.' },
      mound: { name: 'Buried boulder', clue: 'Out in the open with nothing near it, a rock just collects snow.' }
    }
  },
  snowman: {
    title: 'Snowmen', start: 'fresh',
    forms: {
      fresh: {
        name: 'Snowman',
        next: [
          { to: 'dapper', after: 120, when: (it, w) => w.near(it, 'cabin', 100) },
          { to: 'slumped', after: 200, when: (it, w) => !w.near(it, 'cabin', 100) }
        ]
      },
      dapper: { name: 'Dapper snowman', clue: 'Neighbours look after a snowman.', next: [{ to: 'family', after: 240, when: (it, w) => w.count(it, 'cabin', 140) >= 2 }] },
      family: { name: 'Snow family', clue: 'Two households can do better than one.' },
      slumped: {
        name: 'Slumped snowman', clue: 'Nobody near to look after it.',
        next: [
          { to: 'dapper', after: 60, when: (it, w) => w.near(it, 'cabin', 100) },
          { to: 'lump', after: 240 }
        ]
      },
      lump: { name: 'Snow lump', clue: 'What a neglected snowman comes to.' }
    }
  },
  cabin: {
    title: 'Cabins', start: 'new',
    forms: {
      new: { name: 'Cabin', next: [{ to: 'settled', after: 100 }] },
      settled: {
        name: 'Settled cabin', clue: 'It takes a while to feel like home.',
        next: [
          { to: 'homestead', after: 240, when: (it, w) => w.path(it, 16) && (w.near(it, 'pond', 140) || w.near(it, 'snowman', 140)) },
          { to: 'lodge', after: 240, when: (it, w) => w.count(it, 'tree', 110) >= 8 && !w.near(it, 'pond', 140) }
        ]
      },
      homestead: { name: 'Homestead', clue: 'A path to the door and something to do nearby, and a second person moves in.' },
      lodge: { name: "Woodcutter's lodge", clue: 'Deep in the trees with no water near, a cabin turns to timber.' }
    }
  },
  lantern: {
    title: 'Lanterns', start: 'new',
    forms: {
      new: {
        name: 'Lantern',
        next: [
          { to: 'twin', after: 300, when: (it, w) => w.near(it, 'cabin', 130) },
          { to: 'dim', after: 200, when: (it, w) => !w.near(it, 'cabin', 130) }
        ]
      },
      twin: { name: 'Twin lantern', clue: 'A lantern someone keeps tending.' },
      dim: { name: 'Guttering lantern', clue: 'A lantern nobody tends.', next: [{ to: 'new', after: 20, when: (it, w) => w.near(it, 'cabin', 130) }] }
    }
  },
  pond: {
    title: 'Ponds', start: 'fresh',
    forms: {
      fresh: {
        name: 'Frozen pond',
        next: [
          { to: 'rink', when: it => it.uses >= 3 },
          { to: 'drifted', after: 240, when: it => it.idle > 240 }
        ]
      },
      rink: { name: 'Skating rink', clue: 'Skated often enough, a pond gets looked after.', next: [{ to: 'fishing', after: 200, when: (it, w) => w.near(it, 'cabin', 160) }] },
      fishing: { name: 'Fishing hole', clue: 'A well-used rink, later on.' },
      drifted: { name: 'Snowed-over pond', clue: 'Ice nobody skates on.', next: [{ to: 'fresh', when: it => it.idle < 10 }] }
    }
  }
};

export const FORM_COUNT = Object.values(LIFE).reduce((n, t) => n + Object.keys(t.forms).length, 0);
