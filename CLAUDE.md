# Winter Pixel Diorama: working notes

A build-your-own winter scene in pixel art, seen from a 3/4 top-down angle. The player starts with an empty staked-out snowfield, places things, and the scene comes to life and keeps changing. `README.md` describes how it plays; this file is for whoever works on the code next.

## How this project is worked on

- It is developed in rounds of look-and-feel feedback: make a change, look at it, adjust. Always look at the result before reporting (see "Checking your work").
- Direction so far, from that feedback:
  - It is a living scene first and a game second. Game elements (plot borders, prices, signposts, stakes) must blend into the scene: faint, sparse, in-world. Nothing harsh or in your face.
  - Paths are thin and must read as one continuous line across the scene, never as blocks or painted-on mud.
  - Depth comes from discovery: things placed should keep changing over time, with more than one possible future.
  - Sound and music matter to the feel.
- Parked, to come back to:
  - Watching (`src/kiosk.js`), which nobody has yet seen move. Open questions: the pace (`PACE`, about a plot every three minutes once there is an income, so a full map takes about four hours), how restless the view is (`HOLD`, and the speeds in `take` and `direct`), whether the caption belongs, and that it builds on whatever world is open, and spends its snowflakes.
  - The price of land (`landCost`, 15 plus 5 for each plot bought). A village earns about 65 snowflakes a minute, so a plot is roughly a minute's income all the way up. Play a first hour before changing it; a slope of about 12 was the suggestion.
  - Village works: six households get two of the four buildings, the third needs nine (about 25 plots) and the fourth twelve. The player cannot choose where one goes. A dance takes most of the village indoors for about a minute.
  - The barn and its animals, which nobody has yet watched at normal speed or heard. Open questions: whether homesteads are the right thing to make a village want one (a village with no homestead never gets a barn); which animals, and how many (nine now: a cock and two hens, three sheep, a goat, a cow, a donkey); how long they take to come (all nine by about the barn's second day); how much they tread the yard (`wear` in `KIND`); that the player can only watch, and touch them; and that the sleigh sometimes pulls up in the yard among them.
  - The horse and sleigh, which nobody has yet watched at normal speed or heard. Open questions: how often it should come (about every third day now) and whether the clock should run at half pace for the whole visit; tight turns, where the horse heads up or down the screen and both it and the sleigh are still drawn side-on; a one-cabin scene, where the grown-ups usually have their hands full and a child goes round alone; and that the player can only watch (and touch the horse).
- Commit only when asked. Commits go straight to `main`.
- The project is on GitHub, in a private repository: `neilberget/winter-diorama` (the remote `origin`). A commit is not finished until it is pushed: after committing, run `git push`.

## Run

```sh
npm install
npm run dev        # http://localhost:5173
npm run build      # static copy in dist/
```

Address-bar switches: `#dawn`, `#day`, `#dusk`, `#night` jump to that light and hold it; `#fast` runs lifecycles twenty times quicker; `#kiosk` starts with the scene building and showing itself (the Watch button).

## Checking your work

There are no unit tests. Changes are checked by driving the real game in headless Chrome and looking at screenshots.

```sh
npm run dev                 # must be running
npm run snap                # demo scene at midday -> tools/out/snap.png
npm run snap dusk           # or dawn, day, night  -> tools/out/snap-dusk.png
npm run village             # six households through a day -> tools/out/village-*.png, and what everyone did
npm run worlds              # making, opening, renaming and deleting worlds -> tools/out/worlds-*.png; fails if any check does
npm run purse               # what the land will hold (fails if a check does), then snowflakes by source over twenty minutes
npm run works               # six households build a hall and a sauna -> tools/out/works-*.png (rocks: tower first; three: one thing)
npm run sleigh              # the horse and sleigh sent for, followed in, round and out -> tools/out/sleigh-*.png, each with a close-up (small: one cabin; dusk: by lantern light)
npm run barn                # families build a barn and its animals walk in -> tools/out/barn-*.png, each with a close-up (day: a standing barn through a day, fed, out, in at dusk; sheet: every animal in every pose, and the barn at every stage)
npm run kiosk               # an empty field left to Watch for two hours, faster than life -> tools/out/kiosk-*.png, what it built by each stage, then how far the view travels (village: a minute as it happens, and the button, pointer and keys)
```

- `npm run picture` retakes the picture at the top of `README.md` (`docs/village.png`): a village with a barn left to Watch for forty minutes, then looked at from two spots at four times of day -> tools/out/picture-*.png. No two runs build the same village, so choose one and copy it to `docs/village.png` by hand. Retake it when something new would show in it.
- `tools/snap.mjs` loads a ready-made scene, lays two paths with real mouse drags, waits, saves a screenshot and prints the game's state. It exits with an error if the page logged one. Read the PNG to see the result.
- `tools/drive.mjs` is the library behind it: `open()`, then `start(save, hash)`, `tool(name)`, `click(x, y)`, `drag(points)`, `lookAt(x, y)`, `setTime(h)`, `info()`, `shot(file, clip, park)`, `move(x, y)`, `close()`. Positions are world pixels (`move` and `clickPage` take page pixels). `shot` parks the pointer first unless `park` is false, and while watching a pointer that moves brings the top bar up. Write a new short script next to `snap.mjs` for anything specific.
- `tools/scene.mjs` builds the save files those scripts start from (`demoSave({ flakes, items, plots })`, `villageSave()`, and `farmSave(stood)`: the village with families in it, and with `stood` a barn that has stood that many seconds).
- `window.diorama.weather(kind)`, `setDay(n, aurora)`, `wonder('carols' | 'sleigh' | 'walk' | 'bear')`, `buried()` and `at()` force and report the sky and the rare nights. Rare nights still wait for their hour, and for everyone to be home.
- `window.diorama.ride(true)` sends for the horse and sleigh whatever the day or hour; `ride()` says where it is, which part of the visit it has reached, and who is aboard (null when it is not about).
- `window.diorama.stock()` lists each barn's animals and what each is doing, with how long the barn has stood and how much hay is out.
- `window.diorama.watch(true)` hands the scene over as the Watch button does (without asking for the whole screen), `watch(false)` takes it back, and either says what the builder is doing, what it has done so far and what the view is on.
- `window.diorama.step(seconds)` runs the scene without drawing it, so a script can watch days go by in a moment. `info().folk` says what everyone is doing and where, `info().earned` what each source of snowflakes has paid since the page loaded.
- A thrown error stops the frame loop for good, and a stopped game looks like a fast one: always check `g.errors` when measuring frame rate. Measure it with nothing else running: a second headless Chrome at the same time took `npm run kiosk` from 60 frames a second to 35.
- The scripts use a throwaway browser profile, so they never touch a save in a real browser.
- The game exposes `window.diorama` (`toPage`, `lookAt`, `info`, `step`, `items`, `moments`, `ride`, `stock`, `watch`) for these scripts, under `npm run dev` only.
- To check lifecycles, start with `#fast` and wait, or write the wanted `form`, `age` and `uses` into the save.
- Sound can't be heard this way. Say so when a change touches `src/audio.js`.

Not yet checked by anyone: touch gestures (two-finger pan, tap-twice to claim), dragging the view with the Move tool, right-drag and W A S D panning, the keyboard cursor, shovelling up a path, how lifecycles pace at normal speed, the `pond:drifted` form, any of the sound, the key opening the box, a dog digging up a find, storms blowing lanterns out and people relighting them, touching the bear or hare, a blizzard at normal pace, the look of the aurora, mist and splats since they were toned down, frame rate on a village that has been running for a long time, twelve households on a phone (in headless Chrome on a laptop they hold 60 frames a second), how the purse paces a real first hour (it was tuned from `npm run purse`, which only simulates), the bell and the hall's fiddle (never heard), how village works pace at normal speed (only simulated), a work site shovelled up or a hall removed with people in it, and a village too crowded to find room for one. Of the horse and sleigh: its bells, hooves and snort (never heard), how a visit paces in a real browser (only simulated, and in still pictures), a village of twelve households, a storm blowing in while it is out, the time slider dragged to night in the middle of a round, and something placed where it is standing. Of the barn: every animal's voice and the cock at first light (never heard), anything in motion (their walk, the start they give when touched and the goat getting up on its boulder were only seen in stills and as states), how the yard wears over a long time, a barn with no room for a yard (the village waits for half of one to be open), a barn shovelled up while someone is inside it fetching hay, a storm blowing in while they are out, and a second barn after the first is removed. Touching them was only driven by a script, not looked at. The moon may be a phase off: one picture showed about half on what was probably day 5. Of watching: anything in motion (the glide and its part-pixel slide were only seen in stills and as numbers), a real television or its browser, the whole-screen and keep-awake requests, a touch to take the scene back, reduced motion (the view should hold still), a world built out to its last plot (two simulated hours reach about half the map), a change of world while watching, and the sound of a path being drawn (a scuff every stroke, as when dragging).

## Where things are

No framework and no runtime dependencies. No image or audio files either: every sprite is drawn in code and every sound is synthesised.

| File | What is in it |
| --- | --- |
| `index.html`, `src/style.css` | The page: canvas, top bar (Music, Sound, Notes, New, Open, Watch, time slider), field notes panel, the two worlds panels, purse, status line, tray of tools |
| `src/main.js` | The game. One file, in labelled sections (below) |
| `src/folk.js` | Villagers and dogs: households, the jobs they choose between and carry out (their own, and the village's building work), lit windows |
| `src/sky.js` | `makeSky`: weather kinds and their easing, moon phase, aurora, mist, what ponds reflect |
| `src/wonders.js` | `makeWonders`: buried finds and the hidden spring, hare, squirrel, pike, and the rare nights (sleigh, snowmen walking, bear) |
| `src/sleigh.js` | `makeSleigh`: the horse and sleigh that comes by: which days, where it stops, the rounds it takes, the seats |
| `src/worlds.js` | `Worlds`: the list of saved worlds and which is open. `makeWorldPanels`: the New and Open panels |
| `src/kiosk.js` | `makeKiosk`: Watch. The builder (what to buy and put down next, and where) and the director (what the view looks at, and how it gets there) |
| `src/life.js` | Lifecycle data: every form of every item, what it turns into, when, its name and clue. `MOMENTS`: things that happen, `FINDS`: things buried, for the field notes |
| `src/cabins.js` | The six house designs: `house(style, form, seed)`, window glass, open doors. Its roof, wall, door and chimney parts are exported for `works.js` |
| `src/works.js` | What the village builds for itself: `WORKS` (loads and material for the bell tower, hall, sauna and barn), `workLook(type, form, n)` (the picture after n loads) |
| `src/stock.js` | `makeStock`: the animals that come to live in the barn: who comes and when (`ROLL`), how each kind behaves (`KIND`), the yard, the hay |
| `src/sprites.js` | All other pixel art. `look(type, form, seed, n, style)` returns the sprite and stance for a form; `person(...)` composes a figure in a pose carrying something; `stock(kind, n, pose, dir)` is a barn animal; `ICONS` are the tray icons |
| `src/audio.js` | `Snd`: the music-box waltz, wind, and every sound effect (Web Audio) |
| `src/route.js` | `findRoute`: A* over a grid, used by people, the fox, deer and the sleigh |
| `src/util.js` | Canvas helpers, `sprite()` (rows of characters plus a palette), noise (`hash2`, `fbm`, `bayer`), a tiny pixel font |
| `tools/` | Test drivers (above) |
| `legacy/artifact-v2.html` | The earlier single-file version. Reference only |

Sections of `src/main.js`, in order (search for the `/* ---------- name` banners):

1. the world, what can be placed, state
2. paths you lay, and trails that wear in on their own
3. status line, snowflakes, ground
4. placing, removing, claiming; lifecycles; saving
5. getting around, what the villagers can see and do (the `W` object handed to `folk.js`), the fox, deer, birds, everything else that moves (`update`)
6. light, drawing (`render`), camera
7. touching things (`poke`, `touch`), pointer and keyboard, field notes, worlds (the picture of a scene), time of day, watching (the Watch button), go (start-up and the frame loop)

## How it works

**World and view.** The world is 1120 x 640 art pixels: 10 x 8 plots of 112 x 80 (`COLS`, `ROWS`, `CW`, `CH`). Four centre plots are owned at the start (`START`); the rest are claimed with snowflakes at signposts. The canvas is the viewport in art pixels (`LW` x `LH`), scaled up by `PX` CSS pixels per art pixel (a whole number of device pixels, chosen in `layout()`), with `image-rendering: pixelated`. `camX`, `camY` is the view's top-left in the world. Everything is drawn at whole art pixels.

**Items.** An item is `{ type, x, y, seed, form, age, luck, uses, idle, ... }` anchored at its base. `SPEC` holds each type's footprint and its most (`max`), `COST` the price to unlock it. `cap(type)` is how many the clearing holds right now: for cabins and ponds that follows the land owned (`LAND`), so always ask `cap`, not `SPEC.max`. `applyLook(it)` copies sprite and stance from `look()`. After anything is added, removed or changes form, `changed()` rebuilds the derived lists (trees, cabins, lights, blocked cells, signposts, the ground).

**Lifecycles.** `lifeTick` runs every 2 seconds. For each item it walks `LIFE[type].forms[form].next` and takes the first entry whose `after` and `when` pass (`setForm`). The tests ask questions of `world` in `main.js` (`near`, `count`, `path`, `birds`). A form seen for the first time is added to `found` and pays 3 snowflakes; the Notes panel lists found forms and clues for the rest. The comment at the top of `src/life.js` explains the data format.

**Three grids.** Routing uses a 4 px grid: `pathG` (path here) and `blockG` (1 cabin or anything the village has built, 2 pond ice, 3 the spring). Paths are stored on a 2 px grid, `pathF`; `syncPathGrid()` derives `pathG` from it. Wear from footsteps is a 2 px grid of floats, `wear`, which fades over time and is saved. `softG` marks trunks, rocks and furniture: passable, but dear, so people walk round them. `stepCost` gets cheaper the more a cell is worn, which is what makes separate walks merge into shared trails; `routeTo` then straightens the grid route wherever that costs no more.

**Drawing trails.** `bakeTrail` redraws one 32 px tile of `wearC` at a time, sampling `wear` smoothly and slightly warped by noise so a straight walk still meanders. `setWear` marks tiles stale; `render` bakes a few per frame.

**Drawing paths.** `pathF` is never drawn cell by cell. `pathField()` blurs it into a smooth field; a pixel is path where the field is above `P_EDGE`, and `pathColour()` picks the colour from the field's height (middle or side), its slope (near or far edge) and noise (how worn this stretch is). `redrawPaths()` bakes that into the `pathC` layer. Tune the look with `P_EDGE` (width), `P_KEEP` (how much bare ground shows) and the colour constants beside them. The edge shading is baked for a southern sun and does not move with the time of day.

**Light.** Standing things' shadows are kept in `maskC` until the sun (in small steps) or the scene changes (`sceneStamp`), or the view moves off them: they are drawn `PAD` pixels wider than the view on every side (`maskX`, `maskY` is their top left in the world), so a view that is gliding only needs them again every so often, and each item keeps its own tinted copy (`drawKept`); redoing either every frame halves the frame rate in a busy scene. Lights that move or change (windows, fires, hand lanterns) are gathered in `gatherLights`. Each frame, `render()` builds a lightmap the size of the view: ambient colour from the time-of-day keyframes (`KEYS`), cast shadows (sprite silhouettes sheared by the sun's direction, `standingShadows` and `drawShadows`), and pools of light from lanterns and windows (`LIGHTS`, `poolAt`). It is multiplied onto the ground; sprites are tinted individually (`drawTinted`). Draw order in `render()`: ground, drift, wear, angels and dug holes, footprints, lightmap (with the aurora in it), reflections in the ice, sparkles, entities sorted by y, smoke, mist, lit windows and lamps, strings of lights, sparks and notes, `wonders.over`, signpost prices, earn pops, the placement ghost, snowfall, splats.

**People.** Each villager runs a generator (`life` in `folk.js`) that yields once a frame: wait indoors, come out, pick a job from `options()` by weight, carry it out, perhaps another, go home. A job is a generator that reads as a list of steps (`walk`, `bend`, `swing`, `rest`). Rules for jobs: check the target again at the start (someone may have taken it between choosing and setting out), claim it with `it.by` and release it in `finally` (never yield in a `finally`), and pass the target to `walk` so a shovelled item ends the job. Household progress lives in items, not people: `pine:felled` with `uses` logs left, `woodpile` with `uses` pieces stacked, `fire` with `uses` armfuls laid. `woodpile` and `fire` are ordinary items that only people make; `changed()` gives each to its nearest cabin (`c.pile`, `c.fire`; neighbours share a fire). `mayFell` keeps the wood from being cut down. A job can also be cut short from outside: while someone is walking with nothing in `v.carry` and no `v.at`, the sleigh may call them away (see "Asking someone along"). So a walk that must not be abandoned needs one of those set first, and anything a job has claimed must be let go in its `finally`, as above.

**Village works.** One thing for every three households, one at a time. `nextWork()` in `folk.js` picks what (whichever there is most call for: boulders make a tower, trees a hall, water a sauna, homesteads a barn; `worldN` settles a close call, through `TIE`), `whereFor` and `W.siteSpot` pick where (the middle of the village; the bank of the nearest water for a sauna; for a barn the edge of the houses, on the side with the most open snow in front of it, by `W.openAt`, and nowhere at all until half a yard is open), and the `stakeOut` job makes the item. From then on it is an ordinary item whose `uses` is the loads carried so far: the `build` job fetches one (`supply`: a boulder, a tree that is down, or one to fell under `mayFell`) and calls `W.addLoad`, which moves it through `site`, `rising` and `built` (`workForm`). Once it has walls it blocks routing like a cabin (`it.wall`, `inWall`). Built, each does something: `ring` in `main.js` tolls the bell at the hours in `TOLLS` and puts the birds up; `dance` fills the hall every third evening (`danceNight`) while `slow()` holds the clock; `steamBath` is the sauna; the barn fills with animals (below), and has a lamp by its doors that is lit every night (`BARN_LAMP`, a light in `changed()`). Anyone inside one has `v.guest` set to it, which is what lights its windows (`w.lit`) and makes its smoke.

**The barn's animals.** In `stock.js`; nobody places or owns them. `ROLL` says who comes and how long the barn must have stood first (its `age`, which is saved, so nothing else about them is): a cock and two hens, three sheep, a goat, a cow, a donkey, all there by about the second day. `muster` adds whoever is due: on a barn just loaded they are simply there (indoors or in the yard, by the hour); after that newcomers walk in by day from the nearer edge of your land (`state: 'come'`). Each animal is an object in `barn.stock` with a `state` (`in`, `out`, `home`, `come`), and `step` moves it: out at the hour its kind keeps (`KIND`), wandering to spots in the yard in front of the doors (`spot`: open snow, by `G.free`; sheep keep together), in again at dusk or in a blizzard. They find their way with `routeTo`, leave wear and prints, and are drawn as entities (`stock.entities()`, which includes the hay). The goat climbs a boulder within reach (`a.perch`, the `perch` moment). Twice a day somebody feeds them (the `feed` job in `folk.js`: into the barn with `goIn`, out with `v.carry = 'hay'`, `W.fodder` puts a heap down as `barn.hay`); everyone but the hens takes one of `PLACES` round it and eats it down (`hay.n`, 1 to 0). The `pet` job is someone saying hello to one: it sets `a.with`, and the animal waits for them. `stock.poke` is the pointer (each answers in its own voice, `greet`), and `stock.rouse` a knock on the barn. `barn.out` (how many are outside) and `barn.hay` are what the Watch director goes by.

**Windows.** Everyone indoors is in a `room` (an index into the house's `panes`) and moves about; `updateWindows` fades each window's lamp up and down to follow and sends a shape across the glass now and then.

**Weather.** `sky` holds a handful of amounts (`fall`, `wind`, `mist`, `over`, `storm`) that ease from one kind of weather to the next. `lightNow()` is the hour's light with the weather and moon applied: use it, not `lighting()`. Snow settles on laid paths in `drift` (4 px grid, only on and beside paths), which slows walking and is drawn by `bakeDust` as the snow underneath showing through. Footsteps and `digOut` clear it. `sky.day` counts midnights; the moon is full on day 4 of 8.

**Rare nights.** `plan()` in `wonders.js` decides each afternoon what the night will bring. The one under way is `act`; `slow()` holds the clock back while it lasts (and until everyone is home). Snowmen that are out walking have `it.away` set on the item and are drawn as entities instead; they are never saved away from home. They stop when the pointer is near. What is buried, and where, follows from `worldN`, saved with the scene.

**Touch.** `poke(x, y, any)` tries wonders, people, animals, then items by opaque pixel; `touch(it)` is what each type does. A planting tool only reaches trees and rocks when there is no room to plant.

**Asking someone along.** A job can set `other.asked = { off, doing, run }` on someone indoors; `life()` picks it up next. See `together`, `sledRide`, `knock`. With `now` set as well, someone out of doors drops what they were on the way to, provided their hands are empty (`sleighCall`); the dropped job's `finally` runs as usual.

**The horse and sleigh.** A visitor, in `sleigh.js`; its passengers are villagers on the `sleighRide` job in `folk.js`. `wanted()` settles once a day whether it comes (the first day there are two people, never two days running, about three days in five after that, from `worldN`). It crosses from one edge of the world to the other, the other way next visit, and stops among the houses round one cabin, a different one each time (`findStop`). Standing, it has a `call` open: `folk.sleighCall` gives seats to people nearby (indoors, or out walking with empty hands) and they come at a run (`v.haste`). The last of the three seats is the gap between the other two, for a child. A round is a loop of waypoints above or below the stop (`loop`), each leg found with `routeTo` under `sleighCost` (ice and trunks dear); the sleigh trails the horse by `HITCH`, and both leave wear. One round for fewer than five people, otherwise two; none started after 17.8. `slow()` holds the clock back while it is about. Passengers are drawn as themselves, just behind the sleigh in the y order (its side hides their knees), so the horse, the sleigh and everyone in it must sit on whole pixels: `place()` rounds, and `sleigh.update` runs before `folk.update`. `v.riding` keeps a touched passenger's job running, so they wave from their seat. Only `last` and `visits` are saved: a reload in the middle of a visit ends it.

**Watching.** `watch(yes)` in `main.js` turns it on and off: the Watch button, `#kiosk`, a click on the snow or any key to take the scene back. It is remembered across a change of world (`sessionStorage`), keeps the screen awake, and asks for the whole screen when started by hand. Leaving the whole screen (Escape, or the browser's own way out) does not end it: it goes on in the window, and the next Escape takes the scene back. `makeKiosk` in `kiosk.js` has no page in it, only the builder and the director; `kiosk.update(dt)` runs after `update(dt)`, in the frame loop and in `step()`.

The builder is a generator of jobs, like a villager. `choose()` buys what it can afford (unlocks in `ORDER`; land once what it has is within three things of full, by `want(type)`), and otherwise puts down what the land is shortest of. The `...Spot` functions say where, each scoring a number of random tries (`best`) toward the forms that placing can lead to (a pine with room to grow old, an oak beside a house for a swing, a rock by a path for a cairn), and `fair` keeps doors, yards, the middle of the village, paths and the warm patch clear. It acts through the functions you do (`tryPlace`, `unlock`, `claim`, `stroke`, `wonders.dig`), so it can do nothing you could not, and it never removes anything. It stops at night, in a blizzard, and while the view is on something worth 6 or more. `PACE` is the wait between jobs, and sets how fast a clearing grows: the purse stops being the limit after about a quarter of an hour.

The director keeps a `shot`: `subjects()` lists what there is to look at, each with a weight `s`, and `nextShot` picks by weight, nearer sooner, not what it has just shown. `lead` (the builder asking the view over to where it is about to work) is taken up between shots, or from one that is only scenery; if the view does not come in twelve seconds the work goes ahead unseen. A `cue` (`kiosk.note`, called from `moment` and `discover`) cuts in if it is near, and so does a subject 3 better than the one on, but nothing before `HOLD` seconds. A shot's time runs from when the view gets there; one it cannot reach in fourteen seconds is dropped. Whatever is in view already is looked at from where the view is. `frameOn` keeps the view over your land and `glide` eases it there. `kiosk.hand()` is the faint picture `render` draws of what is about to be put down; `kiosk.caption()` is the status line while nothing else is being said.

While watching, `layout()` makes the canvas a pixel bigger than the window all round and `clampCam()` slides it by the part of a pixel the view is off by (`slip`), a device pixel at a time, so a slow glide does not judder. Anything placed against the canvas must go by `getBoundingClientRect`, as `toArt` and `toPage` do. The zoom goes up to 6 on a big screen, where it stops at 3 otherwise.

**Other movers.** The fox appears with six trees, deer with eight (`updateDeer`: always in by the same gate, so they wear a game trail), birds with every three grown pines. All but the birds find their way with `routeTo` and leave wear with `tread`/`addWear`.

**Economy.** Snowflakes come from life in the scene (`earn`, which takes a source name for the tally in `info().earned`): villagers finishing what they set out to do, the fox reaching a tree, first-time events and discoveries. People are meant to be the main income. Birds land every few seconds, so a landing pays only about once a minute per bird (`birdPay`), and only the first `FIRST_PAID` placements pay at all; paid every time, either one swamps the rest. They are spent on unlocking types (`chooseTool`) and claiming plots (`claim`, price from `landCost`). Land is what the village grows on: `LAND` gives two cabins and a pond on the starting plots, another cabin for every three plots and another pond for every six. A sleigh ride pays 5 a head, which is less for the time than most outings; with the sleigh in, the village in `npm run purse` took about 5% more over twenty minutes, from the longer afternoons. Feeding the barn's animals pays 4 and saying hello to one pays 2; a village with a barn took no more over twenty minutes than one without, to within the difference between two runs. Run `npm run purse` after changing what anything pays.

**Saving.** `save()` writes one JSON object to `localStorage` under `Worlds.key`, about every 2 seconds when something changed, and returns whether it worked. `load()` must keep reading old saves: items without a form come back as the type's `legacy` form, and the old coarse `paths` list is converted to `paths2`. If the format changes, extend `load()` the same way so existing scenes are not lost.

**Worlds.** Each world is one save. The first lives under the plain key `winter-diorama-save-v1` (a save from before worlds had names simply becomes it, called First Snow); the rest are under that key plus `:id`. `winter-diorama-worlds` lists their names, last day and a small picture, and which is open; a save missing from the list is put back in it. Switching saves, then reloads the page on the other world, so no state needs clearing; if the save fails it stays put. Names are used once. Deleting the open world is not offered. Two tabs on the same world overwrite each other.

## Recipes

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

**Something new for the village to build**
1. `src/works.js`: an entry in `WORKS`, a drawing for each of `site`, `rising` (by loads) and `built`, and a branch in `workLook`.
2. `src/life.js`: the three forms with names and clues. `src/main.js`: a `SPEC` entry (the footprint, with room to work round it).
3. `src/folk.js`: when it qualifies and how much it is wanted in `nextWork()` (and a number of its own in `TIE`), the words in `WORDS`, a line in `stakeOut`, and a job for what people do with it once built. `src/main.js`: what is said when it is finished (`addLoad`), and what a touch does (`touch`). `src/kiosk.js`: add it to the works in `subjects()`.
4. Check with `npm run works`, and look at every stage by putting `uses` and `form` in a save. Update the counts in `README.md`.

**A new house design**: a name in `STYLES` and a function in `DRAW` (`cabins.js`). Draw every gable roof with an edge: bright snow on bright snow disappears.

**A new kind of thing to place**
1. `src/main.js`: `SPEC`, `COST`, `NAME`; a list in `changed()` if other code needs to find it.
2. `src/life.js`: an entry with at least a starting form.
3. `src/sprites.js`: `look()` cases and a 16 x 16 `ICONS` entry.
4. `index.html`: a `.tool` button in the tray (number keys follow tray order).
5. `src/audio.js`: a `case` in `Snd.place`.
6. `tools/scene.mjs`: add it to `unlocked`.

**Changing how something looks**: sprites are rows of characters with a palette (`sprite()` in `util.js`); trees, rocks, cabins and ponds are generated from a seed in `sprites.js`. Take a screenshot at midday and at dusk or night: tints and shadows change a lot.

## Conventions

- Plain ES modules. Dense code in labelled sections, with comments that explain why. British spelling in names and comments (`pathColour`).
- Keep the frame loop cheap: bake what does not change (`gndC`, `pathC`, sprite canvases memoised in `look()`), and only draw what is in view.
- Visible text is short and plain: the status line, clues in the field notes.
