# Winter Pixel Diorama: working notes

A build-your-own winter scene in pixel art, seen from a 3/4 top-down angle. The player starts with an empty staked-out snowfield, places things, and the scene comes to life and keeps changing. `README.md` describes how it plays; this file is for whoever works on the code next.

The details live in `docs/dev/`. This file is the index: read the doc for the area you are about to touch before you change it.

## How this project is worked on

- It is developed in rounds of look-and-feel feedback: make a change, look at it, adjust. Always look at the result before reporting (see "Checking your work").
- Direction so far, from that feedback:
  - It is a living scene first and a game second. Game elements (plot borders, prices, signposts, stakes) must blend into the scene: faint, sparse, in-world. Nothing harsh or in your face.
  - Paths are thin and must read as one continuous line across the scene, never as blocks or painted-on mud.
  - Depth comes from discovery: things placed should keep changing over time, with more than one possible future.
  - Sound and music matter to the feel.
  - Watch must still look good hours in. Left to score each thing against its neighbours, it "starts very nice but as the village fills in it's looking very random and things placed all over and on top of each other". It now builds toward a plan of the whole map (`src/plan.js`).
- Much that has been built is parked with open questions, waiting on the owner to play it: `docs/dev/open-questions.md`. Read the entry before reworking one of those things, and keep it up to date.
- Commit only when asked. Commits go straight to `main`.
- The project is on GitHub, in a public repository: `neilberget/winter-diorama` (the remote `origin`). A commit is not finished until it is pushed: after committing, run `git push`.

## Run

```sh
npm install
npm run dev        # http://localhost:5173
npm run build      # static copy in dist/
```

Address-bar switches: `#dawn`, `#day`, `#dusk`, `#night` jump to that light and hold it; `#fast` runs lifecycles twenty times quicker; `#kiosk` starts with the scene building and showing itself (the Watch button); `#show` does that on a world of its own and starts it over every four hours (`#show=6` for six).

## Checking your work

There are no unit tests. With `npm run dev` running, an `npm run <check>` script drives the real game in headless Chrome and writes screenshots to `tools/out/`; read the PNGs. `npm run snap` is the quick one; each feature has its own (`docs/dev/testing.md` lists them all, and `docs/dev/debug-api.md` what `window.diorama` lets a script do).

- Never edit `src/` or `index.html` while a script is running: Vite reloads the page under it.
- A thrown error stops the frame loop for good, and a stopped game looks like a fast one: check `g.errors`.
- Sound can't be heard this way. Say so when a change touches `src/audio.js`.
- Some checks fail now and then on their own: the list is at the end of `docs/dev/testing.md`.
- When you build something, add what you could not check to `docs/dev/unchecked.md`.

## Rules that are easy to break

- Saves must keep loading: `load()` reads every old save, and a save without `land` or `plan` is a world from before (flat, built toward the ladder). Extend `load()` when the format changes. (`engine.md`, "Saving")
- Saved indexes are append-only: house designs (`STYLES`), tree kinds (`CONE`, `BROAD`). Never give a kind to a tree that has none. (`player.md`, "Kinds")
- Never change what land `SHAPE` 1 or plan `PLAN` 1 make once worlds exist: add a new number. (`recipes.md`)
- Page pixels to art pixels: always divide by `PX` as it is now, never a fixed number. (`engine.md`, "World and view")
- Ask `cap(type)`, not `SPEC.max`; use `lightNow()`, not `lighting()`.
- In a villager's job: check the target again at the start, claim it with `it.by`, release it in `finally`, and never yield in a `finally`. (`villagers.md`, "People")

## Where to look

| Working on | Read | Its sections |
| --- | --- | --- |
| Which file holds what, the sections of `main.js` | `docs/dev/code-map.md` | |
| The core: map, items, forms, grids, paths and trails, light, weather, touch, money, saving | `docs/dev/engine.md` | World and view, Items, Lifecycles, Three grids, Drawing trails, Drawing paths, Light, Weather, Touch, Economy, Saving, Worlds |
| Ponds and ice; the shape of the ground | `docs/dev/ice-and-land.md` | Ice, The lie of the land |
| People and their jobs, animals, the sleigh, rare nights | `docs/dev/villagers.md` | People, Asking someone along, A word, Windows, Things you place that people use, Street lamps, Skis and hockey, Small birds, Other movers, Rare nights, The horse and sleigh, The barn's animals, Someone is being looked for, A hard frost |
| What the village builds and its occasions | `docs/dev/village-builds.md` | Village works, Shops, The square, The hill, The notice board, Sending for things, Fireworks, Callings, Midwinter |
| What the player chooses, strings and keeps | `docs/dev/player.md` | Kinds, Lights, They saw the lights, Lending a hand, The card, The diary, Remembered for |
| Watch, the plan it builds toward, a show on a TV | `docs/dev/watch-and-show.md` | Watching (with winding ways), A show |
| The 3D walk | `docs/dev/walk-3d.md` | Walking in 3D, Company out walking |
| Adding something new (a form, job, shop, house, tree, item, model, land, skeleton...) | `docs/dev/recipes.md` | |
| Check scripts, the drive library, flaky checks | `docs/dev/testing.md` | |
| `window.diorama` for scripts | `docs/dev/debug-api.md` | |
| What nobody has looked at yet | `docs/dev/unchecked.md` | |
| Parked work and its open questions | `docs/dev/open-questions.md` | |

Ideas not yet built are in `IDEAS.md`; how it plays is in `README.md`.

## Conventions

- Plain ES modules. Dense code in labelled sections, with comments that explain why. British spelling in names and comments (`pathColour`).
- Keep the frame loop cheap: bake what does not change (`gndC`, `pathC`, sprite canvases memoised in `look()`), and only draw what is in view.
- Visible text is short and plain: the status line, clues in the field notes.
