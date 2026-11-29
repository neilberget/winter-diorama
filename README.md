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
- Three pines bring a cardinal (one more for every three pines, up to six). A cabin brings a villager. Six trees bring a fox.
- The world is bigger than the screen. Scroll with the trackpad or mouse wheel, hold W A S D, drag with the right or middle button, drag with the Move tool, or use two fingers on a touch screen.
- Lanterns and cabin windows light up at dusk. The slider sets the time of day; Pause holds it.
- Keyboard: focus the field, move the cursor with the arrow keys (Shift for bigger steps), Enter to place.
- The game saves itself in the browser. New (top left) starts over.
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
