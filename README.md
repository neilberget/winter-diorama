# Winter Pixel Diorama

A small build-your-own winter scene in pixel art. You start with an empty snowfield and place pines, oaks, rocks, a cabin, lanterns, a snowman and a pond. What you place brings the scene to life.

## Run it

```sh
npm install
npm run dev
```

Then open the address Vite prints (http://localhost:5173 by default). `npm run build` writes a static copy to `dist/`.

## How it plays

- You start with a small staked-out patch of snow and one thing to plant: the pine.
- Pick an item in the bottom tray (or press its number), then click the snow inside the stakes. Drag to plant trees and rocks in a row. The Shovel removes whatever you click.
- Life earns snowflakes: a bird landing, the fox reaching a tree, a villager coming back from an outing (skating pays best), and each new thing that takes the clearing past its fullest so far.
- Snowflakes unlock the other items (the price is on each tray button) and buy more land: click a signpost on a plot next to yours.
- Paths: with the Path tool, drag to lay a path; the Shovel digs it up again. Villagers plan their walks to use paths and move faster on them.
- Trails: wherever villagers (and the fox) keep walking, the snow packs down into a visible trail. Worn trails are quicker to walk and attract more traffic; unused ones slowly snow over.
- Three pines bring a cardinal (one more for every three grown pines, and for each ancient pine or nesting oak, up to eight). A cabin brings a villager. Six trees bring a fox.
- The world is bigger than the screen. Scroll with the trackpad or mouse wheel, hold W A S D, drag with the right or middle button, drag with the Move tool, or use two fingers on a touch screen.
- Lanterns and cabin windows light up at dusk. The slider sets the time of day; Pause holds it.
- Keyboard: focus the field, move the cursor with the arrow keys (Shift for bigger steps), Enter to place.
- The game saves itself in the browser. New (top left) starts over.
- Adding `#dawn`, `#day`, `#dusk` or `#night` to the address jumps to that light and holds it.

## Lifecycles

Nothing you place stays as you placed it. Every item has a form and an age, and each form lists what it can become next, depending on time and on what is around it: a pine planted by a cabin door ends up decorated, one left with room to itself grows ancient and seeds a small grove, one in a crowded stand may die back to a snag and fall. There are 33 forms across the seven item types.

- The Notes button opens the field notes: every form found so far, and a one-line clue for each one still hidden. Finding a new form is worth 3 snowflakes.
- All of it is data in `src/life.js` (forms, timings, conditions, names, clues). The matching sprites are in `look()` in `src/sprites.js`.
- Add `#fast` to the address to run every lifecycle twenty times quicker while exploring or tuning.

## Sound

All sound is synthesised in the browser with Web Audio; there are no audio files. Browsers only allow sound after a click or key press, so it starts on the first one. Placing something plays a note that is lower on the left of the field and higher on the right.

## Layout

- `index.html`, `src/style.css`: the page and the controls
- `src/main.js`: the game (placing, villagers, fox, birds, light and shadow, drawing)
- `src/life.js`: what each item turns into over time, and when
- `src/route.js`: route finding (A*) for the villagers
- `src/sprites.js`: all the pixel art, drawn in code
- `src/audio.js`: the music and sound effects
- `src/util.js`: drawing and noise helpers
- `tools/`: scripts that drive the game in headless Chrome and take screenshots (`npm run snap`, with the dev server running)
- `legacy/artifact-v2.html`: the earlier single-file diorama, kept for reference

`CLAUDE.md` has the working notes: how the code fits together, how to check a change, and how to add a new item or form.
