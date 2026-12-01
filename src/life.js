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
//   w.hour()              the time of day, 0 to 24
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
          { to: 'snag', after: 200, when: (it, w) => it.luck < 0.3 && w.count(it, 'tree', 24) >= 4 },
          { to: 'ancient', after: 300, when: (it, w) => w.count(it, 'tree', 30) === 0 }
        ]
      },
      festive: { name: 'Decorated pine', clue: 'People string lights on a pine that grows near their door.' },
      ancient: { name: 'Ancient pine', clue: 'A pine with room to itself never stops growing.' },
      snag: { name: 'Snag', clue: 'In a crowded stand, not every pine makes it.', next: [{ to: 'log', after: 180 }] },
      log: { name: 'Fallen log', clue: 'What a snag comes to in the end.' },
      // the next two are people's doing (src/folk.js); left alone, a stump seeds itself again
      felled: { name: 'Felled pine', clue: 'Someone needs firewood, and there are trees to spare.' },
      stump: { name: 'Stump', clue: 'What is left once the logs are carried home.', next: [{ to: 'sapling', after: 300 }] }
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
      carved: { name: 'Carved oak', clue: 'Two people, one walk, and a pocket knife.' },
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
      homestead: { name: 'Homestead', clue: 'A path to the door and something to do nearby, and a family moves in.' },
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
  },
  // the rest are never placed by you: the people who live here make them
  woodpile: {
    title: 'Firewood', start: 'block',
    forms: {
      block: { name: 'Chopping block', clue: 'Someone has brought a log home.' },
      few: { name: 'Split logs', clue: 'The first of the winter wood.' },
      stack: { name: 'Woodpile', clue: 'Several trips to the trees.' },
      full: { name: 'Full woodpile', clue: 'Ready for any amount of weather.' }
    }
  },
  fire: {
    title: 'Bonfires', start: 'ring',
    forms: {
      ring: { name: 'Fire ring', clue: 'Room in the front yard, and wood to burn.' },
      laid: { name: 'Laid fire', clue: 'Stacked and waiting for the evening.', next: [] },
      lit: { name: 'Bonfire', clue: 'Somebody has to strike the match.', next: [{ to: 'embers', after: 30, when: (it, w) => w.hour() > 22 || w.hour() < 15 }] },
      embers: { name: 'Embers', clue: 'Late, after everyone has gone to bed.', next: [{ to: 'ring', after: 40 }] }
    }
  },
  fort: {
    title: 'Snow forts', start: 'wall',
    forms: {
      wall: { name: 'The start of a fort', clue: 'Children with a plan.', next: [{ to: 'ruin', after: 320 }] },
      fort: { name: 'Snow fort', clue: 'The plan, carried out.', next: [{ to: 'ruin', after: 460 }] },
      ruin: { name: 'Fallen fort', clue: 'Every fort, in the end.' }
    }
  },
  gifts: {
    title: 'Presents', start: 'wrapped',
    forms: {
      wrapped: { name: 'Presents', clue: 'A lit pine by a house with children. Be up late.' },
      opened: { name: 'Wrapping paper', clue: 'Early the next morning.' }
    }
  },
  spring: {
    title: 'Hot spring', start: 'spring',
    forms: {
      spring: { name: 'Hot spring', clue: 'Somewhere near your land the snow is thin and the air is warm. Dig.', next: [{ to: 'bath', after: 90, when: (it, w) => it.uses >= 3 }] },
      bath: { name: 'Stone bath', clue: 'A spring people keep coming back to.' }
    }
  },
  // What a village of three households or more builds for itself, a load at a time (src/works.js, and `build` in
  // src/folk.js). Which comes first depends on what there is most of within reach: boulders, trees, water or families.
  belfry: {
    title: 'Bell tower', start: 'site',
    forms: {
      site: { name: 'A plot and a heap of stones', clue: 'Three households, and more boulders about than anything else.' },
      rising: { name: 'Half a tower', clue: 'A stone at a time, carried from the nearest boulder.' },
      built: { name: 'Bell tower', clue: 'The last stone, and then the bell.' }
    }
  },
  hall: {
    title: 'Village hall', start: 'site',
    forms: {
      site: { name: 'A plot and a stack of timber', clue: 'Three households with a wood behind them.' },
      rising: { name: 'A hall going up', clue: 'Posts first, then rafters, then walls.' },
      built: { name: 'Village hall', clue: 'A roof on it, and a fire inside.' }
    }
  },
  sauna: {
    title: 'Sauna', start: 'site',
    forms: {
      site: { name: 'A plot by the water', clue: 'Three households, and ice or warm water close by.' },
      rising: { name: 'Log walls', clue: 'One course of logs on another.' },
      built: { name: 'Sauna', clue: 'A stove, a bench, and a bucket of snow.' }
    }
  },
  barn: {
    title: 'Barn', start: 'site',
    forms: {
      site: { name: 'A plot at the edge of the village', clue: 'Three households, and a homestead or two among them.' },
      rising: { name: 'A barn going up', clue: 'A frame of posts and rafters, then the boards.' },
      built: { name: 'Barn', clue: 'Doors hung, hay in the loft. It will not stand empty.' }
    }
  }
};

// Things that happen, rather than things that are. Seen once, they go in the field notes as well.
export const MOMENTS = {
  trail: { name: 'A trail worn in', clue: 'Enough feet going the same way.' },
  timber: { name: 'Timber', clue: 'A household with plenty of trees nearby.' },
  bonfire: { name: 'Round the fire', clue: 'Three people, one bonfire.' },
  chat: { name: 'A word in passing', clue: 'Two people meet on their way somewhere.' },
  plant: { name: 'Replanted', clue: 'Some people put back what they take.' },
  dog: { name: 'A dog moves in', clue: 'Not every settled cabin, but some.' },
  build: { name: "A child's snowman", clue: 'Where there are children, there are snowmen.' },
  angel: { name: 'Snow angel', clue: 'Soft snow and somebody small.' },
  snowball: { name: 'Snowball fight', clue: 'Two children out at once, usually.' },
  deer: { name: 'Deer', clue: 'Eight trees, early or late in the day.' },
  startle: { name: 'A startled deer', clue: 'They do not care for company.' },
  mist: { name: 'Morning mist', clue: 'Some nights end in it.' },
  storm: { name: 'Blizzard', clue: 'Snow, and then a good deal more.' },
  dugout: { name: 'Digging out', clue: 'A path, a snowfall, and someone who has to get by.' },
  aurora: { name: 'Northern lights', clue: 'Some clear nights, late in the evening.' },
  star: { name: 'A falling star', clue: 'Do not look up. Look at the ice.' },
  carols: { name: 'Carol singers', clue: 'Neighbours, an evening, and a tune they all know.' },
  sleigh: { name: 'A shadow on the snow', clue: 'Children, a lit pine, close to midnight.' },
  walk: { name: 'The snowmen walk', clue: 'Three of them, a full moon, and nobody looking.' },
  together: { name: 'A walk together', clue: 'Two from the same house, with nothing that needs doing.' },
  sled: { name: 'Sled ride', clue: 'It came in the night, with a ribbon on.' },
  cat: { name: 'Cat and dog', clue: 'One house keeps the one, one the other.' },
  bathe: { name: 'In hot water', clue: 'Somewhere warm, and somebody brave.' },
  hare: { name: 'A white hare', clue: 'Three trees, sharp eyes. Look for the shadow.' },
  chase: { name: 'The chase', clue: 'The fox and the hare, the same evening.' },
  bear: { name: 'A late bather', clue: 'The spring is never quite empty, even at three in the morning.' },
  pike: { name: 'The old pike', clue: 'Something goes round and round under the ice.' },
  wave: { name: 'Hello', clue: 'People like to be noticed.' },
  splat: { name: 'Got you', clue: 'So do children.' },
  knock: { name: 'Nobody there', clue: 'Knock, and wait.' },
  squirrel: { name: 'Squirrel', clue: 'Shake enough trees.' },
  box: { name: 'The box opened', clue: 'Two things under the snow that belong together.' },
  toll: { name: 'The bell', clue: 'Noon, and every bird in the air at once.' },
  dance: { name: 'A dance at the hall', clue: 'Some evenings everyone has somewhere to be.' },
  plunge: { name: 'Out of the heat', clue: 'Very hot, then very cold, on purpose.' },
  ride: { name: 'A sleigh ride', clue: 'Two people at home, a fine afternoon, and bells.' },
  stock: { name: 'Company for the barn', clue: 'An empty barn, and a day or two.' },
  feed: { name: 'Feeding time', clue: 'First thing, and again before dark.' },
  perch: { name: 'King of the castle', clue: 'A goat, and a boulder not far from the barn.' }
};

// Things lost under the snow. Each is somewhere on the map, and gives itself away with a glint once the land is yours.
export const FINDS = {
  mitten: { name: 'A lost mitten', clue: 'Small, red, and one of a pair.', words: 'A red mitten. Somebody small has been missing this.' },
  bell: { name: 'A sleigh bell', clue: 'Doors would sound better with it.', words: 'A sleigh bell. It will do for the doors.' },
  key: { name: 'A brass key', clue: 'It must open something.', words: 'A brass key. There is nothing here for it to open. Not yet.' },
  box: { name: 'A locked box', clue: 'It must open with something.', words: 'A small box, locked.' },
  tune: { name: 'A music box', clue: 'A tune nobody has heard for years.', words: 'A music box, and it still plays.' },
  map: { name: 'A scrap of map', clue: 'A cross, and what looks like steam.', words: 'A scrap of map: a cross, and a drawing of steam rising from the snow.' },
  coin: { name: 'An old coin', clue: 'Worth a little still.', words: 'An old coin, worn smooth.' },
  marble: { name: 'A glass marble', clue: 'It has a bit of the sky in it.', words: 'A glass marble, with green lights in it.' }
};

export const FORM_COUNT = Object.keys(FINDS).length + Object.values(LIFE).reduce((n, t) => n + Object.keys(t.forms).length, 0) + Object.keys(MOMENTS).length;
