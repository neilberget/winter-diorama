# Villagers, animals and visitors

Part of the working notes for this project; `CLAUDE.md` at the top of the repository is the index. A section named in quotes may be in another file of `docs/dev/`: the table in `CLAUDE.md` says which.

## People

Each villager runs a generator (`life` in `folk.js`) that yields once a frame: wait indoors, come out, pick a job from `options()` by weight, carry it out, perhaps another, go home. A job is a generator that reads as a list of steps (`walk`, `bend`, `swing`, `rest`). Rules for jobs: check the target again at the start (someone may have taken it between choosing and setting out), claim it with `it.by` and release it in `finally` (never yield in a `finally`), and pass the target to `walk` so a shovelled item ends the job. Household progress lives in items, not people: `pine:felled` with `uses` logs left, `woodpile` with `uses` pieces stacked, `fire` with `uses` armfuls laid. `woodpile` and `fire` are ordinary items that only people make; `changed()` gives each to its nearest cabin (`c.pile`, `c.fire`; neighbours share a fire). `mayFell` keeps the wood from being cut down. A job can also be cut short from outside: while someone is walking with nothing in `v.carry` and no `v.at`, the sleigh may call them away (see "Asking someone along"). So a walk that must not be abandoned needs one of those set first, and anything a job has claimed must be let go in its `finally`, as above.

## Favourites and rematches

`habits.js` models optional outings as a multi-armed bandit. The reward combines a stable individual taste, how much they enjoy company and what actually happened. A tumble can put someone off the hill. A run with you can win them back. `enjoyed` updates the estimate when they have had a turn, with less weight for more turns on the same day. The activity's usual draw in `options` gets a multiplier between one half and two. A child starts with a little encouragement to try a favourite of a grown-up at home. After two days of trying it their own estimate stands alone. A favourite needs two different days and a score above 24 out of 100. It can appear in the diary, chat, Watch or the line when you point at someone.

In a snowball fight children can recognise a previous playmate by person number. A raised mitten can draw an early dodge. Each child learns how often a quick throw or a feint pays off from the actual landings, with at least a 15% chance of trying either. The two children share a temporary score for their round. A late ball carries the identity of the old round so it cannot train the next one. Throws to the walker are separate.

## Skating lessons

A grown-up who enjoyed the ice on an earlier day can invite the first child at home. On a later day the pupil may take a later arrival to the same pond, looking first at home and then nearby. Each child learns once. This uses the order in which people arrived. People keep their ages.

The teacher claims `p.lesson` so other skaters can still use the pond. Both walk to the same bank and wait for one another. The leader steers around the painted contour and keeps the last 13 ground pixels of the route for the follower. Both get their usual turn skating independently afterwards. The pupil remembers the teacher, day, pond seed, direction and tune after following for 90 ground pixels. Removing the pond or a house before that point cancels the lesson. A pupil skating there again takes the same direction, drawing further into the pond for the high notes.

## Friends and decorations

`meet` counts the first shared encounter of a day between people from different cabins. A passing chat, a visit to somebody who is in, a shared fire, a lesson, a snowball game or putting up lights can count. `friendships()` in `src/neighbours.js` moves the score 45% of the way towards the encounter's reward. The second day earns a line in their histories. When choosing whom to visit or invite, `closest` discounts a score by three points per day apart, up to thirty. Each person remembers up to four neighbours. A weaker tie can give way to a new acquaintance.

With Lights open, a friend at home and a fine afternoon, `plans` can offer a joint job. The first success sets the colours for those two houses, taking a cue from any eaves the player has dressed. Other friends from the same houses can continue it. There's room for one job per day, one tree and one garland per pair of houses. Trees with an owl or a nest are left alone. A span needs two unused hooks and a path or sufficiently worn trail under its middle.

`dressTogether` reserves both houses and the work with a shared task. The helper goes out by `asked`. Both have to arrive before the four seconds of work begin. Moving a house or an anchor, calling everyone away or losing either person cancels the job. Check the path again before hanging a garland. Only a finished job advances the project. Release the reservations even on cancellation.

## Paper stars

A passing child with empty hands can pause by a bow in `lightsTick`. `noticeBow` remembers the first one they see, excluding their own work. The child takes the colours of any paper stars already there, otherwise the lights on the wire. A pattern can outlive the wire it came from. Children keep their ages.

From the next day, `starGift` offers a trip to a different garland near a friend's door. Score by distance to the door, strength of the friendship and who made it. Prefer the friend's own work. `giveStars` reserves the string, takes a box down the street, folds the stars and hangs them. There is room for one gift on each wire and each child makes one gift. Movement, a recolouring or removal can interrupt the trip. Only a finished gift updates the diary, the child's pattern and Watch's timing. A later child can borrow this pair's colours in turn.

## Asking someone along

A job can set `other.asked = { off, doing, run }` on someone indoors; `life()` picks it up next. See `together`, `sledRide`, `knock`. With `now` set as well, someone out of doors drops what they were on the way to, provided their hands are empty (`sleighCall`); the dropped job's `finally` runs as usual.

## The music friends keep

On the first meeting each day from the second day together, the sorted pair of person numbers and the world seed give `friendTune` its three pitches. The music bus gives ordinary meetings at least fourteen seconds apart. A child copies the original pair along with the colours in `noticeBow`. The gift plays the same pitches on a softer voice and leaves the pair on the new stars for the next child. A requested waltz and skating lessons take priority at bar boundaries.

## A word

Somebody touched says something. `folk.words(v)` gives the next turn of it (`{ turn, ask, say }`: hello, what they are about, which is their `doing` as a sentence or a line from `ABOUT`, something of the day or their calling, goodbye; a minute's silence starts it again), and `speak(e, text, secs, wait)` in `main.js` puts words over a head: a `.say` element on the page, kept in place each frame by `showSays` (by the camera from above, by `walk.project` in 3D) and cleared on going down or coming up (`hush`). From above a grown-up waves and says their half, and a child throws a snowball at the pointer, as ever (`v.lob`). Out walking it is `ask` over your head and `say` over theirs, they stand facing you (`v.chat`), and a child only throws now and then, at you (`W.walker()`). `passingBy` has somebody you walk close to say hello first, if `folk.mayStop` says they can spare a moment.

## Windows

Everyone indoors is in a `room` (an index into the house's `panes`) and moves about; `updateWindows` fades each window's lamp up and down to follow and sends a shape across the glass now and then.

## Things you place that people use

A `well` and a `feeder` (the bird table) are ordinary items whose `uses` counts buckets drawn and times filled, which is what moves them through their forms (`roofed` after four buckets, `busy` after four fillings); `idle` is how long since anyone came, and a well left a few minutes freezes. Each household draws water once a morning and once an afternoon (`c.drew`, against `drawTime()`), and a table is filled twice a day (`f.fedAt`, against `feedTime()`); neither is saved, so after a reload everyone goes once more.

## Street lamps

A lantern beside a path with two houses near becomes `lantern:post` (for about six in ten: `luck`). Posts use the same `out` flag as a lantern a storm has blown out. `setPosts(false)` puts them all out at 7.6 in the morning, and nothing lights them but the `lampRound` job (one person at a time, `lighter`, from 16.1), or after 18 anybody's `relight`. When the clock is moved by hand, or a scene is opened, they are set to whatever `lampsDue(hour)` says, since there may be nobody up to light them: so a script that jumps the clock to evening never sees the lamplighter. Let the clock run from 16.

## Skis and hockey

Someone on skis has `v.ski` set, which swaps the walking poses for the ski ones in `pose()` and has `walk()` leave `tracks` (pairs of dots, in `main.js`, drawn like footprints and gone in about three minutes) in place of footprints. The loop is nine short legs round an oval that bulges away from the middle of your land. Hockey is played on `pond:hockey`, between goals at `p.x` plus and minus `p.ice.span`: the puck is `pond.puck`, moved once a frame by whichever player's job runs first (`k.at`), and it is gone when the last player leaves. Odd-numbered people shoot right, even ones left.

## Small birds

`tits` in `main.js`, beside the cardinals but nothing to do with them: two for every bird table with seed on it (`tableOpen`), four for a busy one, by day. Each has a spot (`titSpot`: one of the table's `roost` points from `look()`, the snow under it, or a branch of a tree within a hundred pixels) and hops to another every few seconds. `scatter(f, secs)` sends them up into the trees and keeps them off the table for a while (`f.shy`): a cat, a dog or a person within a few pixels does it, and so does a touch. A cat on the prowl makes for the table half the time (`updateCat` in `folk.js`). They pay about one snowflake a minute between them (`titPay`), whatever their number.

## Other movers

The fox appears with six trees, deer with eight (`updateDeer`: always in by the same gate, so they wear a game trail), birds with every three grown pines. All but the birds find their way with `routeTo` and leave wear with `tread`/`addWear`.

The herd learns which patches of the wood are quiet. Finishing a stop raises the value of that patch, being startled nearby lowers it, and a greeting is especially memorable. `grazeSpot` draws from trees that are still standing and away from the houses. Each patch covers 48 by 32 map pixels. The gate stays where it was. In Walk, a clear approach and a few seconds of stillness let one deer come closer. Familiar places shorten that pause. A greeting extends the stop only once.

## Familiar visitors

`wildlife.js` keeps up to four ties per animal or place and 64 in total. A positive encounter moves the score 45% of the way to 100 once a day. Two good days take it to 70. The highest score of 60 or more earns recognition. A scare costs a deer 60% of its score with that person. Each deer has a stable place in the returning herd. A calm second and a half within 72 pixels counts. A trusted deer can come out early on its own for a sleeping friend. The walker can still offer a mitten.

Each table's flock remembers who delivered seed or bread. One bird may hop along behind the familiar person. A baker may leave crusts by the door after a shift. The fox learns only on reaching the crusts, and may check a familiar door while the baker is still inside. Chasing the hare or being called away interrupts the visit.

## Rare nights

`plan()` in `wonders.js` decides each afternoon what the night will bring. The one under way is `act`; `slow()` holds the clock back while it lasts (and until everyone is home). Snowmen that are out walking have `it.away` set on the item and are drawn as entities instead; they are never saved away from home. They stop when the pointer is near. What is buried, and where, follows from `worldN`, saved with the scene.

## The horse and sleigh

A visitor, in `sleigh.js`; its passengers are villagers on the `sleighRide` job in `folk.js`. `wanted()` settles once a day whether it comes (the first day there are two people, never two days running, about three days in five after that, from `worldN`). It crosses from one edge of the world to the other, the other way next visit, and stops among the houses round one cabin, a different one each time (`findStop`). Standing, it has a `call` open: `folk.sleighCall` gives seats to people nearby (indoors, or out walking with empty hands) and they come at a run (`v.haste`). The last of the three seats is the gap between the other two, for a child. A round is a loop of waypoints above or below the stop (`loop`), each leg found with `routeTo` under `sleighCost` (ice and trunks dear); the sleigh trails the horse by `HITCH`, and both leave wear. One round for fewer than five people, otherwise two; none started after 17.8. `slow()` holds the clock back while it is about. Passengers are drawn as themselves, just behind the sleigh in the y order (its side hides their knees), so the horse, the sleigh and everyone in it must sit on whole pixels: `place()` rounds, and `sleigh.update` runs before `folk.update`. `v.riding` keeps a touched passenger's job running, so they wave from their seat. Only `last` and `visits` are saved: a reload in the middle of a visit ends it.

## The barn's animals

In `stock.js`; nobody places or owns them. `ROLL` says who comes and how long the barn must have stood first (its `age`, which is saved, so nothing else about them is): a cock and two hens, three sheep, a goat, a cow, a donkey, all there by about the second day. `muster` adds whoever is due: on a barn just loaded they are simply there (indoors or in the yard, by the hour); after that newcomers walk in by day from the nearer edge of your land (`state: 'come'`). Each animal is an object in `barn.stock` with a `state` (`in`, `out`, `home`, `come`), and `step` moves it: out at the hour its kind keeps (`KIND`), wandering to spots in the yard in front of the doors (`spot`: open snow, by `G.free`; sheep keep together), in again at dusk or in a blizzard. They find their way with `routeTo`, leave wear and prints, and are drawn as entities (`stock.entities()`, which includes the hay). The goat climbs a boulder within reach (`a.perch`, the `perch` moment). Twice a day somebody feeds them (the `feed` job in `folk.js`: into the barn with `goIn`, out with `v.carry = 'hay'`, `W.fodder` puts a heap down as `barn.hay`); everyone but the hens takes one of `PLACES` round it and eats it down (`hay.n`, 1 to 0). The `pet` job is someone saying hello to one: it sets `a.with`, and the animal waits for them. `stock.poke` is the pointer (each answers in its own voice, `greet`), and `stock.rouse` a knock on the barn. `barn.out` (how many are outside) and `barn.hay` are what the Watch director goes by.

## Someone is being looked for

In `folk.js`, above the notice board's jobs. About one afternoon in three (`huntDue`, from `worldN` and the day; not in a storm, on midwinter's day or with fireworks sent for) `updateHunt` starts one between 15 and 16.1: `startHunt` picks a child who is free and has a grown-up at home, and `haunts(c)` lists where they might be within 330 pixels of their door (the hill, a pond, the barn, a treehouse, a swing, a snow fort; each with where they end up, where a seeker looks from, a pose, and what they say when found). There is one `hunt` at a time: `{ kid, place, tries, seeker, there, out, found, home, over }`. The child's job is `stayOut` (asked with `now`): they go there and stay until found, a storm, 20.4, or two and a half minutes. Five seconds after they arrive a grown-up of the house is asked to `seek` (one indoors, else one out with empty hands; after fourteen seconds a neighbour): up to three wrong places nearest first, a look each way and a call at each, then the right one, "There you are!", and the two walk home side by side (`alongside`). Both set `v.at = hunt`, which is what keeps the sleigh from calling either away. `folk.slow()` all but stops the clock while somebody is out looking. It is told in the diary at 5 (who went looking, and where they tried first) and remembered of both. `folk.lost()` is where the child is, for `dayLine` ("Oskar is not home yet.") and for the walker: within twenty pixels the one touch is "Found you!" (`lostHere` in `walker.js`, `scene3.foundThem`, `folk.foundByYou`), the child runs home, and the seeker is told when they next look.

## A hard frost

`frost()` in `main.js`, after `lifeTick`: between 4.6 and 6 on about one morning in three (from `worldN` and the day, not the first day, not in a storm) every well freezes, whatever its form, and remembers what it was (`it.was`, not saved). A frozen well with four buckets drawn is drawn with its roof (`well:iced` in `sprites.js`, which is a picture and not a form; the 3D model does the same). `openWell(it)` is the one way it opens: your third knock, the axe, or the kettle. In `fetchWater`, whoever comes to a frozen well with a built bakery within 420 pixels runs `thaw` in place of the axe: into the bakery, out with `v.carry = 'kettle'` and steam behind them, and a second grown-up asked along with the bucket (`standBy`; the two share a `pact`). Steam, a wait, the ice goes, and the second draws the first bucket.
