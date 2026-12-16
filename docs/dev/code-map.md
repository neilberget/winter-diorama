# Where things are

Part of the working notes for this project; `CLAUDE.md` at the top of the repository is the index. A section named in quotes may be in another file of `docs/dev/`: the table in `CLAUDE.md` says which.

No framework, and one runtime dependency: three.js, for walking in 3D only, and loaded only when Walk is pressed. No image or audio files either: every sprite is drawn in code and every sound is synthesised.

| File | What is in it |
| --- | --- |
| `index.html`, `src/style.css` | The page: canvas, top bar (Music, Sound, Notes, Card, New, Open, Watch, time slider), field notes panel (the diary is its second page), the card panel, the two worlds panels, purse, status line, the row of kinds, tray of tools |
| `src/main.js` | The game. One file, in labelled sections (below) |
| `src/folk.js` | Villagers and dogs: households, the jobs they choose between and carry out (their own, and the village's building work), lit windows, what each person is remembered for (`did`, `past`) |
| `src/habits.js` | Learned preferences for outings, children's snowball games and the herd's grazing spots |
| `src/neighbours.js` | Friendships between households and the lights they put up together |
| `src/sky.js` | `makeSky`: weather kinds and their easing, moon phase, aurora, mist, what ponds reflect |
| `src/wonders.js` | `makeWonders`: buried finds and the hidden spring, hare, squirrel, pike, and the rare nights (sleigh, snowmen walking, bear) |
| `src/sleigh.js` | `makeSleigh`: the horse and sleigh that comes by: which days, where it stops, the rounds it takes, the seats |
| `src/worlds.js` | `Worlds`: the list of saved worlds and which is open. `makeWorldPanels`: the New and Open panels |
| `src/card.js` | `makeCard`: the greeting card: the panel, drawing the card round a photograph of the scene, saving and sharing it |
| `src/kiosk.js` | `makeKiosk`: Watch. The builder (what to buy and put down next, and where) and the director (what the view looks at, and how it gets there) |
| `src/plan.js` | `makePlan`: the layout Watch builds toward, worked out from the world's number and its land: the ways (found across the ground in one of four skeletons, or the old ladder in a world from before), the house lots beside them, the green and the ground kept for shops, where the woods go, the order to buy land in |
| `src/life.js` | Lifecycle data: every form of every item, what it turns into, when, its name and clue. `MOMENTS`: things that happen (and what the diary says of each), `FINDS`: things buried, for the field notes |
| `src/cabins.js` | The nine house designs: `house(style, form, seed, lights)`, window glass, open doors, the mill's sails (`sails(k)`). `LIGHT_SETS`: the colours a string of lights comes in. Its roof, wall, door and chimney parts are exported for `works.js` |
| `src/works.js` | What the village builds for itself: `WORKS` (loads and material for the bell tower, hall, sauna, barn, the four shops and the square), `workLook(type, form, n, lights)` (the picture after n loads; `STRUNG` is where lights go on each), the shops' drawings (`SHOP`), and the square's cobbles, benches and market stalls |
| `src/stock.js` | `makeStock`: the animals that come to live in the barn: who comes and when (`ROLL`), how each kind behaves (`KIND`), the yard, the hay |
| `src/sprites.js` | All other pixel art. `look(type, form, seed, n, style, lights)` returns the sprite and stance for a form (`style` is a tree's kind or a house's design, `lights` the bulbs strung on it); `TREE_KINDS` names the kinds; `person(...)` composes a figure in a pose carrying something, dressed for a calling if it has one (`TRADES`); `stock(kind, n, pose, dir)` is a barn animal; `ICONS` are the tray icons |
| `src/waltz.js` | The two original waltzes, pine notes and the interval model for the village tune |
| `src/memory.js` | Saved pitches, memories of particular villagers and time estimates for Watch |
| `src/audio.js` | `Snd`: the music-box waltz, wind, and every sound effect (Web Audio) |
| `src/walk/world3d.js` | `makeWorld3D`: walking in 3D. The renderer, the ground, hills with height, light matched to the 2D view's, things as models or as their 2D pictures stood upright, people turned to face the way they go, strings of lights, falling snow, the woods round the edge, the camera, pointer and keys |
| `src/walk/walker.js` | `makeWalker`: you, out walking: keys or a tap to move, bumping into walls and trunks, sliding on ice, footprints and trails, touching things, and the one touch that does whatever there is to do where you stand: the sled, a snowman a ball at a time, the shovel |
| `src/walk/kit.js`, `models.js` | What models are made with (units and axes at the top of `kit.js`), and which model stands for an item |
| `src/walk/figures.js`, `models-held.js` | The walker and villagers in 3D, their outfits, poses, tools and other things they carry |
| `src/walk/models-animals.js`, `models-sleds.js` | Animals, birds, sleds and the horse-drawn sleigh |
| Other `src/walk/models-*.js` | Scenery by family, including `houses` (the nine designs), `trees` (pines, broadleaves and the midwinter fir), `works` (what the village builds, shops and market stalls), `props` (rocks, lanterns, snowmen, wells, bird tables, woodpiles, fires, forts, gifts, the hill and the rink) |
| `src/ice.js` | `makeIce`: the ice you paint. The grid of it, which sheet is which pond, how deep each spot is from the bank, the nearest bank, the picture of it all, and how it is saved |
| `src/land.js` | `makeLand`: the lie of the land. A height for every spot on the map from the world's number, how steep each cell is and what that adds to a step, and how the snow is shaded by it |
| `src/route.js` | `findRoute`: A* over a grid, used by people, the fox, deer and the sleigh |
| `src/util.js` | Canvas helpers, `sprite()` (rows of characters plus a palette), noise (`hash2`, `fbm`, `bayer`), a tiny pixel font, and `blurOf`, the blur that paths and ice are both drawn from |
| `tools/` | Test drivers (above) |
| `legacy/artifact-v2.html` | The earlier single-file version. Reference only |

Sections of `src/main.js`, in order (search for the `/* ---------- name` banners):

1. the world, what can be placed, state
2. paths you lay, and trails that wear in on their own
3. status line (and the day's line), snowflakes, ground
4. placing, removing, claiming (and the row of kinds, beside `chooseTool`); lifecycles; lights (and, after them, who notices new ones, and lending a hand); the diary; saving
5. getting around, what the villagers can see and do (the `W` object handed to `folk.js`), midwinter, the fox, deer, birds, everything else that moves (`update`)
6. light, drawing (`render`), camera
7. touching things (`poke`, `touch`), the notice board (notices, sending for things, fireworks, the panel), pointer and keyboard, field notes (and the diary's page), worlds (the picture of a scene, and `photo` for the card), time of day, watching (the Watch button), go (start-up and the frame loop)
