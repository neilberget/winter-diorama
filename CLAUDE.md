# Winter Pixel Diorama: working notes

A build-your-own winter scene in pixel art, seen from a 3/4 top-down angle. The player starts with an empty staked-out snowfield, places things, and the scene comes to life and keeps changing. `README.md` describes how it plays; this file is for whoever works on the code next.

## How this project is worked on

- It is developed in rounds of look-and-feel feedback: make a change, look at it, adjust. Always look at the result before reporting (see "Checking your work").
- Direction so far, from that feedback:
  - It is a living scene first and a game second. Game elements (plot borders, prices, signposts, stakes) must blend into the scene: faint, sparse, in-world. Nothing harsh or in your face.
  - Paths are thin and must read as one continuous line across the scene, never as blocks or painted-on mud.
  - Depth comes from discovery: things placed should keep changing over time, with more than one possible future.
  - Sound and music matter to the feel.
- Commit only when asked. Commits so far go straight to `main`; there is no remote.

## Run

```sh
npm install
npm run dev        # http://localhost:5173
npm run build      # static copy in dist/
```

Address-bar switches: `#dawn`, `#day`, `#dusk`, `#night` jump to that light and hold it; `#fast` runs lifecycles twenty times quicker.

## Checking your work

There are no unit tests. Changes are checked by driving the real game in headless Chrome and looking at screenshots.

```sh
npm run dev                 # must be running
npm run snap                # demo scene at midday -> tools/out/snap.png
npm run snap dusk           # or dawn, day, night  -> tools/out/snap-dusk.png
```

- `tools/snap.mjs` loads a ready-made scene, lays two paths with real mouse drags, waits, saves a screenshot and prints the game's state. It exits with an error if the page logged one. Read the PNG to see the result.
- `tools/drive.mjs` is the library behind it: `open()`, then `start(save, hash)`, `tool(name)`, `click(x, y)`, `drag(points)`, `lookAt(x, y)`, `setTime(h)`, `info()`, `shot(file, clip)`, `close()`. Positions are world pixels. Write a new short script next to `snap.mjs` for anything specific.
- `tools/scene.mjs` builds the save file those scripts start from (`demoSave({ flakes, items, plots })`).
- The scripts use a throwaway browser profile, so they never touch a save in a real browser.
- The game exposes `window.diorama` (`toPage`, `lookAt`, `info`) for these scripts, under `npm run dev` only.
- To check lifecycles, start with `#fast` and wait, or write the wanted `form`, `age` and `uses` into the save.
- Sound can't be heard this way. Say so when a change touches `src/audio.js`.

Not yet checked by anyone: touch gestures (two-finger pan, tap-twice to claim), the Move tool, right-drag and W A S D panning, the keyboard cursor, shovelling up a path, how lifecycles pace at normal speed, and the `pond:drifted` form.

## Where things are

No framework and no runtime dependencies. No image or audio files either: every sprite is drawn in code and every sound is synthesised.

| File | What is in it |
| --- | --- |
| `index.html`, `src/style.css` | The page: canvas, top bar (Music, Sound, Notes, New, time slider), field notes panel, purse, status line, tray of tools |
| `src/main.js` | The game. One file, in labelled sections (below) |
| `src/life.js` | Lifecycle data: every form of every item, what it turns into, when, its name and clue |
| `src/sprites.js` | All pixel art. `look(type, form, seed)` returns the sprite and stance for a form; `ICONS` are the tray icons |
| `src/audio.js` | `Snd`: the music-box waltz, wind, and every sound effect (Web Audio) |
| `src/route.js` | `findRoute`: A* over a grid, used by villagers |
| `src/util.js` | Canvas helpers, `sprite()` (rows of characters plus a palette), noise (`hash2`, `fbm`, `bayer`), a tiny pixel font |
| `tools/` | Test drivers (above) |
| `legacy/artifact-v2.html` | The earlier single-file version. Reference only |

Sections of `src/main.js`, in order (search for the `/* ---------- name` banners):

1. the world, what can be placed, state
2. paths you lay, and trails that wear in on their own
3. status line, snowflakes, ground
4. placing, removing, claiming; lifecycles; saving
5. getting around, villagers, the fox, birds, everything else that moves (`update`)
6. light, drawing (`render`), camera
7. pointer and keyboard, field notes, time of day, go (start-up and the frame loop)

## How it works

**World and view.** The world is 1120 x 640 art pixels: 10 x 8 plots of 112 x 80 (`COLS`, `ROWS`, `CW`, `CH`). Four centre plots are owned at the start (`START`); the rest are claimed with snowflakes at signposts. The canvas is the viewport in art pixels (`LW` x `LH`), scaled up by `PX` CSS pixels per art pixel (a whole number of device pixels, chosen in `layout()`), with `image-rendering: pixelated`. `camX`, `camY` is the view's top-left in the world. Everything is drawn at whole art pixels.

**Items.** An item is `{ type, x, y, seed, form, age, luck, uses, idle, ... }` anchored at its base. `SPEC` holds each type's footprint and cap, `COST` the price to unlock it. `applyLook(it)` copies sprite and stance from `look()`. After anything is added, removed or changes form, `changed()` rebuilds the derived lists (trees, cabins, lights, blocked cells, signposts, the ground).

**Lifecycles.** `lifeTick` runs every 2 seconds. For each item it walks `LIFE[type].forms[form].next` and takes the first entry whose `after` and `when` pass (`setForm`). The tests ask questions of `world` in `main.js` (`near`, `count`, `path`, `birds`). A form seen for the first time is added to `found` and pays 3 snowflakes; the Notes panel lists found forms and clues for the rest. The comment at the top of `src/life.js` explains the data format.

**Three grids.** Routing uses a 4 px grid: `pathG` (path here) and `blockG` (1 cabin, 2 pond ice). Paths are stored on a 2 px grid, `pathF`; `syncPathGrid()` derives `pathG` from it. Wear from footsteps is a 2 px grid of floats, `wear`, which fades over time.

**Drawing paths.** `pathF` is never drawn cell by cell. `pathField()` blurs it into a smooth field; a pixel is path where the field is above `P_EDGE`, and `pathColour()` picks the colour from the field's height (middle or side), its slope (near or far edge) and noise (how worn this stretch is). `redrawPaths()` bakes that into the `pathC` layer. Tune the look with `P_EDGE` (width), `P_KEEP` (how much bare ground shows) and the colour constants beside them. The edge shading is baked for a southern sun and does not move with the time of day.

**Light.** Each frame, `render()` builds a lightmap the size of the view: ambient colour from the time-of-day keyframes (`KEYS`), cast shadows (sprite silhouettes sheared by the sun's direction, `castShadows`), and pools of light from lanterns and windows (`LIGHTS`, `poolAt`). It is multiplied onto the ground; sprites are tinted individually (`drawTinted`). Draw order in `render()`: ground, wear, footprints, lightmap, sparkles, entities sorted by y, smoke, lit windows and lamps, glows, signpost prices, earn pops, the placement ghost, snowfall.

**Movers.** One villager per cabin (two for a homestead), a state machine in `updateVillager`; they pick somewhere to go in `chooseDest` and walk a route from `routeTo`, quicker on paths and worn trails. The fox appears with six trees, birds with every three grown pines.

**Economy.** Snowflakes come from life in the scene (`earn`): birds landing, the fox reaching a tree, villagers coming home from outings, each placement that takes the scene past its fullest, first-time events and discoveries. They are spent on unlocking types (`chooseTool`) and claiming plots (`claim`, price from `landCost`).

**Saving.** `save()` writes one JSON object to `localStorage` under `winter-diorama-save-v1`, about every 2 seconds when something changed. `load()` must keep reading old saves: items without a form come back as the type's `legacy` form, and the old coarse `paths` list is converted to `paths2`. If the format changes, extend `load()` the same way so existing scenes are not lost.

## Recipes

**A new form for an existing item**
1. `src/life.js`: add the form (name, clue) and a `next` entry on the form it grows from. Order matters: the first entry that passes wins.
2. `src/sprites.js`: add a `case 'type:form'` in `look()`.
3. If it changes behaviour (somewhere to walk, a light, a perch), add that in `main.js`: `chooseDest`, `changed()`.
4. Check it with `#fast`, or by putting the form in `tools/scene.mjs`. Update the form count in `README.md`.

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
