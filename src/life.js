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
//   w.has(key)            is this in the field notes yet ('find:coin', 'moment:toll', 'pine:ancient')?
// kind is a type ('cabin', 'pond'...), 'tree' for any standing pine or oak, or 'type:form' for one exact form.
// it.luck is a number from 0 to 1 fixed when the item is placed, so two things in the same spot can still fare differently.
//
// name is what the field notes call a form once found; clue is all they say before then.

// The shops a village puts up along a lit path (src/works.js has the buildings, src/folk.js who builds and keeps them).
export const SHOPS = ['bakery', 'smithy', 'store', 'inn'];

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
      swing: {
        name: 'Oak with a swing', clue: 'A sturdy branch near a home is too good to waste.',
        next: [{ to: 'treehouse', after: 220, when: (it, w) => w.near(it, 'cabin:homestead', 110) && !w.near(it, 'oak:treehouse', 260) }]
      },
      treehouse: { name: 'Treehouse oak', clue: 'A swing, a family close by, and some planks left over.' },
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
          { to: 'mossy', after: 100, when: (it, w) => w.near(it, 'spring', 84) },
          { to: 'cairn', after: 90, when: (it, w) => w.path(it, 14) && w.near(it, 'cabin', 200) },
          { to: 'seat', after: 120, when: (it, w) => w.near(it, 'pond', 66) && w.near(it, 'cabin', 220) },
          { to: 'den', after: 150, when: (it, w) => w.count(it, 'tree', 36) >= 3 && !w.near(it, 'cabin', 80) && !w.near(it, 'rock:den', 400) },
          { to: 'mound', after: 420, when: (it, w) => !w.near(it, 'tree', 30) && !w.near(it, 'cabin', 60) && !w.path(it, 30) }
        ]
      },
      cairn: { name: 'Cairn', clue: 'Walkers stack stones beside a path.' },
      den: { name: 'Fox den', clue: 'A boulder among trees, away from people, makes a good front door.' },
      mound: { name: 'Buried boulder', clue: 'Out in the open with nothing near it, a rock just collects snow.' },
      seat: { name: "Skaters' rock", clue: 'A boulder on the bank of a pond is somewhere to sit and lace up.' },
      mossy: { name: 'Mossy boulder', clue: 'Close to warm water, a rock keeps its green all winter.' }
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
      dapper: {
        name: 'Dapper snowman', clue: 'Neighbours look after a snowman.',
        next: [
          { to: 'watchman', after: 150, when: (it, w) => w.near(it, 'lantern', 40) },
          { to: 'family', after: 240, when: (it, w) => w.count(it, 'cabin', 140) >= 2 }
        ]
      },
      watchman: { name: 'Night watchman', clue: 'Stood beside a lantern long enough, he is given one of his own.' },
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
          { to: 'post', after: 200, when: (it, w) => it.luck < 0.62 && w.path(it, 9) && w.count(it, 'cabin', 180) >= 2 },
          { to: 'twin', after: 300, when: (it, w) => w.near(it, 'cabin', 130) },
          { to: 'dim', after: 200, when: (it, w) => !w.near(it, 'cabin', 130) }
        ]
      },
      twin: { name: 'Twin lantern', clue: 'A lantern someone keeps tending.' },
      post: { name: 'Street lamp', clue: 'A lantern beside a path between two houses becomes the village\'s business. Watch at dusk.' },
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
      rink: {
        name: 'Skating rink', clue: 'Skated often enough, a pond gets looked after.',
        next: [
          { to: 'hockey', after: 160, when: (it, w) => it.luck < 0.5 && w.rink(it) && w.near(it, 'cabin:homestead', 190) },
          { to: 'fishing', after: 200, when: (it, w) => w.near(it, 'cabin', 160) }
        ]
      },
      hockey: { name: 'Hockey pond', clue: 'A rink with a family living by it, and room for two goals. A great deal of noise.' },
      fishing: { name: 'Fishing hole', clue: 'A well-used rink, later on.' },
      drifted: { name: 'Snowed-over pond', clue: 'Ice nobody skates on.', next: [{ to: 'fresh', when: it => it.idle < 10 }] }
    }
  },
  well: {
    title: 'Wells', start: 'new',
    forms: {
      new: {
        name: 'Well',
        next: [
          { to: 'roofed', when: it => it.uses >= 4 },
          { to: 'frozen', after: 220, when: it => it.idle > 220 }
        ]
      },
      roofed: { name: 'Village well', clue: 'Drawn from often enough, a well gets a roof and a windlass.', next: [{ to: 'wishing', after: 120, when: (it, w) => w.has('find:coin') }] },
      wishing: { name: 'Wishing well', clue: 'A well everybody uses, and an old coin to start it off.' },
      frozen: { name: 'Frozen well', clue: 'A well nobody draws from.', next: [{ to: 'new', when: it => it.idle < 10 }] }
    }
  },
  feeder: {
    title: 'Bird tables', start: 'bare',
    forms: {
      bare: {
        name: 'Bird table',
        next: [
          { to: 'stocked', when: it => it.uses >= 1 },
          { to: 'capped', after: 240, when: (it, w) => !w.near(it, 'cabin', 190) }
        ]
      },
      stocked: {
        name: 'Bird table, with seed', clue: 'Somebody from a house nearby remembers the birds.',
        next: [
          { to: 'busy', when: it => it.uses >= 4 },
          { to: 'capped', after: 300, when: (it, w) => !w.near(it, 'cabin', 190) }
        ]
      },
      busy: { name: 'Busy bird table', clue: 'Filled morning after morning, until word gets round.', next: [{ to: 'capped', after: 300, when: (it, w) => !w.near(it, 'cabin', 190) }] },
      capped: { name: 'Snowed-up bird table', clue: 'A bird table with nobody to fill it.', next: [{ to: 'bare', after: 20, when: (it, w) => w.near(it, 'cabin', 190) }] }
    }
  },
  hill: {
    title: 'Hills', start: 'fresh',
    forms: {
      fresh: { name: 'Snowy hill', next: [{ to: 'run', when: it => it.uses >= 3 }] },
      run: {
        name: 'Sledding hill', clue: 'A hill, children, and a few goes down it.',
        next: [
          { to: 'lit', after: 60, when: (it, w) => it.uses >= 7 && w.near(it, 'lantern', 76) },
          { to: 'jump', after: 60, when: it => it.uses >= 12 }
        ]
      },
      jump: { name: 'Sled jump', clue: 'Down the same hill often enough, and somebody builds a bump at the bottom.' },
      lit: { name: 'Torchlit run', clue: 'A sledding hill with a lantern beside it does not have to stop at dusk.' }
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
  // The village's notice board: somebody knocks it in once there are two households, and what the village would like
  // is pinned up on it, a notice at a time (`wishes` in src/main.js). Touch it to read them, and to send for things.
  board: {
    title: 'Notice board', start: 'bare',
    forms: {
      bare: { name: 'Notice board', clue: 'Two households, and something to say to each other.' },
      pinned: { name: 'Notice board, with notices', clue: 'A village that wants something says so. Tap the board.' }
    }
  },
  // The midwinter tree: the village brings one in two days before the night (cut from your own wood, if there are trees
  // to spare), dresses it, and lights it when the lantern procession reaches it. Two days after, it comes down.
  yule: {
    title: 'Midwinter tree', start: 'stood',
    forms: {
      stood: { name: 'Midwinter tree', clue: 'The board counts the days. Two before the night, somebody goes for a tree.' },
      dressed: { name: 'Midwinter tree, dressed', clue: 'A box of ornaments, and a turn round the tree for anyone passing.' },
      lit: { name: 'Midwinter tree, lit', clue: 'On the night itself, when the lanterns have come.' }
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
  // Shops: one for every three households, once there is a path with a lamp on it for them to stand along. Which comes
  // first depends on what the village has: a well for the bakery, boulders for the smithy, four households for the inn,
  // and the store goes up beside a shop that is already there.
  bakery: {
    title: 'Bakery', start: 'site',
    forms: {
      site: { name: 'A plot on the street', clue: 'Three households, a path with a lamp on it, and a well to draw from.' },
      rising: { name: 'A bakery going up', clue: 'Walls first, and the oven chimney last.' },
      built: { name: 'Bakery', clue: 'The oven lit before anyone else is up.' }
    }
  },
  smithy: {
    title: 'Smithy', start: 'site',
    forms: {
      site: { name: 'A plot, and a heap of stone', clue: 'Three households, a path with a lamp on it, and boulders to build a forge of.' },
      rising: { name: 'A forge going up', clue: 'Stone on stone, round an arch.' },
      built: { name: 'Smithy', clue: 'A fire at the back of the arch, and an anvil out in front.' }
    }
  },
  store: {
    title: 'Village store', start: 'site',
    forms: {
      site: { name: 'A plot beside a shop', clue: 'One shop brings another.' },
      rising: { name: 'A shopfront going up', clue: 'Tall, and all at the front.' },
      built: { name: 'Village store', clue: 'An awning, two windows full of things, and a name over the door.' }
    }
  },
  inn: {
    title: 'Inn', start: 'site',
    forms: {
      site: { name: 'A big plot on the street', clue: 'Four households, and a path with a lamp on it.' },
      rising: { name: 'An inn going up', clue: 'Stone below, timber and plaster above.' },
      built: { name: 'Inn', clue: 'A sign out on an iron arm, and a lamp either side of the door.' }
    }
  },
  square: {
    title: 'Village square', start: 'site',
    forms: {
      site: { name: 'A plot in the middle of things', clue: 'Two shops, and a boulder to break up for cobbles.' },
      rising: { name: 'Cobbles going down', clue: 'A barrowful of stone at a time.' },
      built: { name: 'Village square', clue: 'The last cobble, a fountain, and somewhere to sit. Look in on a market day.' }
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
// `diary` is the line the village's diary has for the first time (see "the diary" in main.js), in the past tense,
// with a `%` for whoever did it; `again` the line for any later day it happens on, and `aw` what that is worth
// beside the day's other news. One with neither is something you did, and the village keeps no note of it.
export const MOMENTS = {
  trail: { name: 'A trail worn in', clue: 'Enough feet going the same way.', diary: 'The first trail wore into the snow.' },
  timber: { name: 'Timber', clue: 'A household with plenty of trees nearby.', diary: '% felled the first pine for firewood.' },
  bonfire: { name: 'Round the fire', clue: 'Three people, one bonfire.', diary: 'Everyone was round the bonfire.', again: 'An evening round the bonfire.', aw: 2 },
  chat: { name: 'A word in passing', clue: 'Two people meet on their way somewhere.', diary: '% stopped to talk on the way past.' },
  plant: { name: 'Replanted', clue: 'Some people put back what they take.', diary: '% planted a seedling where a pine was cut.' },
  dog: { name: 'A dog moves in', clue: 'Not every settled cabin, but some.', diary: 'A dog moved in.' },
  build: { name: "A child's snowman", clue: 'Where there are children, there are snowmen.', diary: '% built a snowman without being asked.' },
  angel: { name: 'Snow angel', clue: 'Soft snow and somebody small.', diary: '% made the first snow angel.' },
  snowball: { name: 'Snowball fight', clue: 'Two children out at once, usually.', diary: 'The first snowball fight.' },
  deer: { name: 'Deer', clue: 'Eight trees, early or late in the day.', diary: 'Deer came to the edge of the trees.' },
  startle: { name: 'A startled deer', clue: 'They do not care for company.' },
  nose: { name: 'A cold nose', weight: 8, clue: 'Out walking, stand still a few steps from a grazing deer.', diary: 'A deer came right up and sniffed your mitten.' },
  mist: { name: 'Morning mist', clue: 'Some nights end in it.', diary: 'Mist lay over the snow in the morning.', again: 'A misty morning.', aw: 2 },
  storm: { name: 'Blizzard', clue: 'Snow, and then a good deal more.', diary: 'The first blizzard blew in.', again: 'A blizzard blew in.', aw: 4 },
  dugout: { name: 'Digging out', clue: 'A path, a snowfall, and someone who has to get by.', diary: '% dug the path out after the snow.' },
  aurora: { name: 'Northern lights', clue: 'Some clear nights, late in the evening.', diary: 'The northern lights were out.', again: 'The northern lights were out again.', aw: 4 },
  star: { name: 'A falling star', clue: 'Do not look up. Look at the ice.', diary: 'A falling star went over the ice.' },
  carols: { name: 'Carol singers', clue: 'Neighbours, an evening, and a tune they all know.', diary: 'Carol singers went from door to door.', again: 'Carol singers were out.', aw: 3 },
  sleigh: { name: 'A shadow on the snow', clue: 'Children, a lit pine, close to midnight.', diary: 'Something went over in the night.', again: 'Something went over in the night again.', aw: 5 },
  walk: { name: 'The snowmen walk', clue: 'Three of them, a full moon, and nobody looking.', diary: 'The snowmen were not where they had been left.', again: 'The snowmen had moved again by morning.', aw: 5 },
  together: { name: 'A walk together', clue: 'Two from the same house, with nothing that needs doing.', diary: '% went out for a walk together.' },
  sled: { name: 'Sled ride', clue: 'It came in the night, with a ribbon on.', diary: '% took the new sled out for the first time.' },
  cat: { name: 'Cat and dog', clue: 'One house keeps the one, one the other.', diary: 'The cat met the dog.' },
  bathe: { name: 'In hot water', clue: 'Somewhere warm, and somebody brave.', diary: '% was the first into the hot spring.' },
  hare: { name: 'A white hare', clue: 'Three trees, sharp eyes. Look for the shadow.', diary: 'A white hare was seen.' },
  chase: { name: 'The chase', clue: 'The fox and the hare, the same evening.', diary: 'The fox went after the hare.' },
  bear: { name: 'A late bather', clue: 'The spring is never quite empty, even at three in the morning.', diary: 'Somebody large sat in the hot spring in the small hours.', again: 'The bear was back in the hot spring.', aw: 5 },
  pike: { name: 'The old pike', clue: 'Something goes round and round under the ice.', diary: '% caught the old pike.', again: '% caught the old pike again.', aw: 6 },
  wave: { name: 'Hello', clue: 'People like to be noticed.' },
  splat: { name: 'Got you', clue: 'So do children.' },
  knock: { name: 'Nobody there', clue: 'Knock, and wait.' },
  squirrel: { name: 'Squirrel', clue: 'Shake enough trees.' },
  box: { name: 'The box opened', clue: 'Two things under the snow that belong together.', diary: 'The brass key opened the box. Inside, a letter, unsigned.' },
  toll: { name: 'The bell', clue: 'Noon, and every bird in the air at once.', diary: 'The bell rang for the first time.' },
  dance: { name: 'A dance at the hall', clue: 'Some evenings everyone has somewhere to be.', diary: 'The first dance at the hall.', again: 'A dance at the hall.', aw: 3 },
  plunge: { name: 'Out of the heat', clue: 'Very hot, then very cold, on purpose.', diary: '% was the first out of the sauna and into the snow.' },
  ride: { name: 'A sleigh ride', clue: 'Two people at home, a fine afternoon, and bells.', diary: 'The horse and sleigh took people round the village.', again: 'The horse and sleigh came by.', aw: 3 },
  stock: { name: 'Company for the barn', clue: 'An empty barn, and a day or two.' },
  feed: { name: 'Feeding time', clue: 'First thing, and again before dark.', diary: '% put out the first hay for the animals.' },
  perch: { name: 'King of the castle', clue: 'A goat, and a boulder not far from the barn.', diary: 'The goat got up on the boulder.' },
  water: { name: 'Drawing water', clue: 'A well, and a household that is up.', diary: '% drew the first water from the well.' },
  wish: { name: 'A wish', clue: 'Children know what a wishing well is for.', diary: '% made the first wish at the well.' },
  tits: { name: 'Small birds', clue: 'Seed on a table, and somewhere close by to perch.', diary: 'Small birds found the bird table.' },
  stalk: { name: 'Under the bird table', clue: 'A cat has all day.' },
  loft: { name: 'Up in the treehouse', clue: 'A ladder, and somebody small enough to want to climb it.', diary: '% was the first up into the treehouse.' },
  lamps: { name: 'The lamplighter', clue: 'Street lamps do not light themselves. Dusk.', diary: '% lit the street lamps for the first time.' },
  hockey: { name: 'A goal', clue: 'Two goals on the ice, and children with sticks.', diary: '% scored the first goal on the pond.' },
  inn: { name: 'A full house', clue: 'An inn, and an evening with nothing else on.', diary: 'The first full house at the inn.', again: 'A full house at the inn.', aw: 2 },
  open: { name: 'Open for business', clue: 'A shop is only a building until somebody unlocks the door.', diary: 'The first shop opened its door.' },
  ski: { name: 'Ski tracks', clue: 'A fine day, and no reason to keep to the paths.', diary: '% was the first out on skis.' },
  bread: { name: 'Fresh bread', clue: 'A bakery, and somebody in it, first thing in the morning.', diary: '% brought home the first loaf from the bakery.' },
  forge: { name: 'At the forge', clue: 'A smith at work is worth stopping to watch.', diary: 'People stopped to watch the smith at work.' },
  market: { name: 'Market day', clue: 'A square, and every third day.', diary: 'The first market in the square.', again: 'Market day.', aw: 3 },
  sledding: { name: 'Down the hill', clue: 'A hill, and somebody to drag a sled up it.', diary: '% was first down the hill.' },
  spill: { name: 'A spill', clue: 'Not every run ends the right way up.', diary: '% was the first to come off a sled at the bottom.' },
  notice: { name: 'A notice answered', clue: 'The village asks, on its board. Somebody listens.' },
  sent: { name: 'Sent for', clue: 'Snowflakes will bring most things, if you ask at the notice board.' },
  fireworks: { name: 'Fireworks', clue: 'Sent for, and worth staying up for.', diary: 'Fireworks over the village.', again: 'Fireworks again.', aw: 6 },
  trade: { name: 'A calling', clue: 'Open the same door often enough and it is yours to open.' },
  midwinter: { name: 'Midwinter', clue: 'One night, counted down to on the board. Everyone is out, with a lantern.' },
  word: { name: 'A word with you', clue: 'Go for a walk, and stop by somebody. They have a moment.' },
  ownrun: { name: 'Your own run', clue: 'Out walking, there is a sled for you too. Take it to the top.' },
  ownman: { name: 'A snowman of your making', clue: 'Out walking, in open snow: three balls, the biggest first.' },
  lenthand: { name: 'Lent a hand', clue: 'Somebody digging out their path after snow, and you beside them.' },
  gaze: { name: 'Looking up', clue: 'Hang lights where people walk. Somebody small will stop under them.', diary: '% was the first to stop and look up at the lights.' },
  whodunit: { name: 'Who hung the lights?', clue: 'New lights, and an evening for somebody to wonder about them.' },
  already: { name: 'Found it done', clue: 'A lamp lit at dusk, or a bird table filled, before whoever was on their way to do it.' },
  search: { name: 'Not home yet', clue: 'Some afternoons a child forgets the time, and somebody goes looking.' },
  foundyou: { name: 'There you are', clue: 'Out walking, when somebody is being looked for. Find them first.' },
  kettle: { name: 'The kettle', clue: 'A hard frost, a frozen well, and a bakery with its stove lit.', diary: '% thawed the frozen well with a kettle from the bakery.', again: '% took the kettle to the frozen well.', aw: 4 },
  hat: { name: 'A hat for him', clue: 'Out walking, begin a snowman where a child can see you at it.', diary: '% brought a hat for a new snowman.' },
  sledpair: { name: 'Down together', clue: 'Out walking, take your sled to the top when a child is on the hill.', diary: '% had company on the sledding hill.', again: '% had company on the hill again.', aw: 3 }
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
