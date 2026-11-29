# Winter Pixel Diorama

A small build-your-own winter scene in pixel art. You start with an empty snowfield and place pines, oaks, rocks, a cabin, lanterns, a snowman and a pond. What you place brings the scene to life.

## Run it

```sh
npm install
npm run dev
```

Then open the address Vite prints (http://localhost:5173 by default). `npm run build` writes a static copy to `dist/`.

## How it plays

- Pick an item in the bottom tray (or press 1 to 8), then click the snow. Drag to plant trees and rocks in a row.
- The Shovel removes whatever you click.
- Three pines bring a cardinal (one more for every three pines, up to four).
- A cabin brings a villager, who walks to a pond to skate, visits the snowman or a lantern, or strolls.
- Six trees bring a fox.
- Lanterns and cabin windows light up at dusk. The slider sets the time of day; Pause holds it.
- Keyboard: focus the field, move the cursor with the arrow keys (Shift for bigger steps), Enter to place.
- Adding `#dawn`, `#day`, `#dusk` or `#night` to the address jumps to that light and holds it.

## Sound

All sound is synthesised in the browser with Web Audio; there are no audio files. Browsers only allow sound after a click or key press, so it starts on the first one. Placing something plays a note that is lower on the left of the field and higher on the right.

## Layout

- `index.html`, `src/style.css`: the page and the controls
- `src/main.js`: the game (placing, villagers, fox, birds, light and shadow, drawing)
- `src/sprites.js`: all the pixel art, drawn in code
- `src/audio.js`: the music and sound effects
- `src/util.js`: drawing and noise helpers
- `legacy/artifact-v2.html`: the earlier single-file diorama, kept for reference
