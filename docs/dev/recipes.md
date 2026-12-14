# Recipes

Part of the working notes for this project; `CLAUDE.md` at the top of the repository is the index. A section named in quotes may be in another file of `docs/dev/`: the table in `CLAUDE.md` says which.

**A new form for an existing item**
1. `src/life.js`: add the form (name, clue) and a `next` entry on the form it grows from. Order matters: the first entry that passes wins.
2. `src/sprites.js`: add a `case 'type:form'` in `look()`.
3. If it changes behaviour (somewhere to walk, a light, a perch), add that: `options()` in `folk.js`, `changed()` in `main.js`.
4. Check it with `#fast`, or by putting the form in `tools/scene.mjs`. Update the form count in `README.md`.

**A new job for villagers**
1. `src/folk.js`: a generator, and an `add(weight, 'what it is called', ...)` line in `options()`. The label shows when someone is pointed at.
2. Anything it needs from the game goes in the `W` object in `main.js`.
3. A pose or something to carry: `person()` in `sprites.js`. A sound: `audio.js`.
4. Worth noting the first time? An entry in `MOMENTS` (`life.js`), one in `MOMENT_PIC` (`main.js`), and a `W.moment(...)` call. Update the count in `README.md`.
5. Check with `npm run village`.

**Something new to lend a hand with**: a line in `handFor` (`main.js`), saying when a touch would help; what the touch does, in that type's `case` in `touch`, setting `it.yours`; in the villagers' own job for it (`folk.js`), a look for `yours` where they choose the thing and a `W.done(v, what, it)` when they get there, with their words and the line in `DONE`; and a line in `dayLine`. Check with `npm run hand`.

**Something new for the village to ask for**: an entry in `WISHES` (`main.js`), placed where it should come in the asking. `want` should be false until the village could use it, and `got` true as soon as it is there, or the notice never comes down. Keep the words to two lines of the panel.

**Something new to send for**: an entry in `SEND` (`main.js`) and whatever makes it happen in `sendTick`; the panel's buttons are made from the list. Check both with `npm run board`.

**A new calling**: a line in `TRADE` (`folk.js`, what is counted toward it), a `turn(v, ...)` call where a turn at it ends, how its holder is preferred in `options()`, and how they are dressed in `TRADES` (`sprites.js`). Look at it with `npm run board sheet`.

**A new kind of shop**: as "Something new for the village to build" below, with these differences. Its name goes in `SHOPS` (`life.js`); its drawing is a `...Walls` and a `...Done` function and an entry in `SHOP` (`works.js`), which is all `workLook` needs; when it is wanted goes in the second `most(...)` call in `nextWork`, not the first; and its hours and the words for keeping it go in `HOURS` and `KEEPING` (`folk.js`). Check it with `npm run doings sheet`, which shows every shop at every stage, and add it to `doingsSave()`.

**Something new for the village to build**
1. `src/works.js`: an entry in `WORKS`, a drawing for each of `site`, `rising` (by loads) and `built`, and a branch in `workLook`.
2. `src/life.js`: the three forms with names and clues. `src/main.js`: a `SPEC` entry (the footprint, with room to work round it).
3. `src/folk.js`: when it qualifies and how much it is wanted in `nextWork()` (and a number of its own in `TIE`), the words in `WORDS`, a line in `stakeOut`, and a job for what people do with it once built. `src/main.js`: what is said when it is finished (`addLoad`), and what a touch does (`touch`). `src/kiosk.js`: add it to the works in `subjects()`.
4. Check with `npm run works`, and look at every stage by putting `uses` and `form` in a save. Update the counts in `README.md`.

**A new house design**: a name at the end of `STYLES` (the place in the list is saved), one in `STYLE_NAMES`, and a function in `DRAW` (`cabins.js`). Draw every gable roof with an edge: bright snow on bright snow disappears. Keep the `box` its shadow is cast from inside the outline of the house: at midday the shadow lies straight up the picture, and a block as wide and tall as a narrow house's walls shows round its roof. Give it `hang` (where a string of lights ties on) unless the top corners of the box will do, `ridge` if lights should run along the roof as well as the eaves, and `kit` if the things left by the wall want a place of their own. Check it with `npm run festive sheet`.

**A new kind of tree**: a drawing in `sprites.js` pushed onto `CONIFERS` or `BARES`, and an entry at the end of `CONE` or `BROAD` (name, where its drawings start and how many, and for a broadleaf its `young` drawing). `wild` in `main.js` if it should turn up unasked. Check it with `npm run festive sheet`, and look at an oak's later forms on it.

**A new kind of thing to place**
1. `src/main.js`: `SPEC`, `COST`, `NAME`; a list in `changed()` if other code needs to find it; a `case` in `touch`.
2. `src/life.js`: an entry with at least a starting form.
3. `src/sprites.js`: `look()` cases and a 16 x 16 `ICONS` entry.
4. `index.html`: a `.tool` button in the tray (number keys follow tray order).
5. `src/audio.js`: a `case` in `Snd.place`.
6. `tools/scene.mjs`: add it to `unlocked`.
7. `src/kiosk.js`, so that Watch uses it: its place in `ORDER`, a `...Spot` function in `SPOT`, how many the land should hold in `want`, and a line each in `choose` (the `gap` list, and an `add`). Say in `fair` what it must keep clear of (and in `TALL` or `FLAT` if it stands tall or lies flat), and give it a place in `plan.js` only if it wants one of its own. Check with `npm run grown`.

**Something new to do out walking**: a line in `touch()` and the same line in `offering()` (`walker.js`), where it should come in the order; a state of its own if it lasts (`busy` if it only has to finish); what it needs of the scene on `scene3` in `main.js`; a line in `hint()` if it wants explaining; and anything to draw with the walker in `gear` (`world3d.js`), kept on `walk.me` as `tow`, `sled` or `prop` if the view from above should show it too. Check with `npm run outing`.

**Something new for the diary**: if it is a moment, `diary` (the first time) and `again` with `aw` (any later day) on its entry in `MOMENTS` (`life.js`), and whoever did it as the last argument of the `moment` call. Otherwise a `jot(w, words)` or a `tell(w, '% did this.', v)` where it happens (`W.jot` and `W.tell` in `folk.js`), with a weight from the list above `jot`. Past tense, the village's voice, one short sentence. For something routine that should only be remembered of the person, `did(v, 'did this')` in `folk.js`. Check with `npm run diary`.

**Something new for people to say**: a line in `ABOUT` (`folk.js`), matched against what they are doing, or a turn of its own in `words`. Keep it to five or six words: it has to be read over a head.

**A model for something in 3D**: a function in the right `src/walk/models-*.js` (or a new family file, added to `models.js`), keyed by the item's type. Start from the item's own 2D picture (`it.img`, and `pixels()` in `kit.js` to read it) so it stays the same design. Lay one of each form out in a sheet (`tools/sheets/`) and look at it with `node tools/walk-sheet.mjs`, by day and by night.

**A new shape of land**: never change what `SHAPE` 1 makes once worlds have been made with it: a village would find a bank under its houses. Give `SHAPE` the next number, branch on `land.kind` in `rough` and `shape` (`land.js`), and leave the old one as it was. To tune the one there is while nobody has a world on it, `npm run land ground` shows six worlds side by side, and prints how much of each is level, sloping and bank. Something new that should care about slopes asks `land.slope(x, y)` or `land.slopeIn(x, y, rx, ry)` (0 everywhere in a flat world), and something that must stand level gets a line in `LEVEL`.

**A new skeleton for Watch's ways**: an entry in `S` in `winding` (`plan.js`): the street's two arms, the lanes, how big the green is, which stretches of the street are kept for shops. Pick it by widening `kind`. Worlds already begun under plan 1 would then get a different skeleton from the one they were begun on, so either add it as plan 2 (`PLAN`, and a branch in `makePlan`) or do it before anybody has a world they care about. `npm run plan` draws eight worlds in a few seconds; then `npm run grown 2 a <world>` on a few.

**Changing how something looks**: sprites are rows of characters with a palette (`sprite()` in `util.js`); trees, rocks, cabins and ponds are generated from a seed in `sprites.js`. Take a screenshot at midday and at dusk or night: tints and shadows change a lot.
