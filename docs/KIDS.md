# The kids edition

A picture book on a tablet: a grown-up reads it aloud, a child plays it. One line in `story.config.json` turns it on:

```json
{ "edition": "kids" }
```

The sample is `stories/loud-barn/` ("The Night the Barn Got Loud").

## What the switch promises

Each promise is enforced, not only drawn: by the config check, by the build, by `every-road check` (the `kids` check)
and by `every-road check --browser` (the `kids` group, in Chromium and WebKit). The audit that plays every place with a
spread of casts, and what it looks for, is in "A place has its own words and sounds" below.

| | Promise | How it is kept |
|---|---|---|
| K1 | **No agent.** No seat, no pairing, no agent page, no `llms.txt`, nothing that listens. | The config check refuses `agents`, `chain` and a run held by the Worker. The build swaps the seat's one file for a stand-in that seats no one (`engine/ui/seat-off.js`), and an import of anything in `engine/agents/` stops the build. The Worker is `worker/files.js`: files and nothing else, no held runs; asked at the agent door it answers 404. The check looks for the seat's code in the bundle and knocks on the door. |
| K2 | **No clock.** No countdown, no press-and-hold, no keep-hold, no game with seconds of its own. | The config check refuses the eight clocked small games. The fast check walks every road and fails on any clock; the page itself never starts one (a second lock). The Timing row leaves Settings. |
| K3 | **Nothing leaves the device.** No sign-in, no name asked for, no analytics. | A run lives in the browser's own storage. The browser group records every request a whole play-through makes and fails on any that is not one of the story's own files. The title screen says so in one line. |
| K4 | **No wrong answers that punish.** | The engine cannot know what is kind; the author can. The plan sheet asks for it; no clock means no choice is ever taken away. |
| K5 | **Big targets.** | Every button at least 44 px, the options at least 72 px tall, Continue a 64 px pill, cards and stickers sized from the screen. The browser group measures every target on every screen. |
| K6 | **Read aloud.** | The words of a screen are up at once (no typewriter), unless a recorded voice is reading them: then they come in with the voice, as captions. The picture sits above the words at every size, never under them. Reduced motion is respected: nothing on the picture moves. |
| K7 | **Every tap answers.** A sound and a small motion, at once, for everything a child can tap: no dead taps. What the child picked shows up later. | One layer (`engine/ui/kids-touch.js`) answers every tap: a small squash-and-hop and the thing's own sound, or a soft "pop" where it has none; a burst of stars and a bell note (one of eight, by how far across the screen) where the finger lands on the picture, the words or any bare place; a character wiggles and makes its animal's sound; a card makes its own. With reduced motion every motion is a soft glow. The fast check wants a sound on every card and every pick used later; the browser group taps everything on every screen, twice (motion on, motion reduced), and fails on any tap with no sound or no motion. |
| K8 | **Delight, not compulsion.** Small, immediate rewards; nothing that nags. | The one celebration is at the end: stars come down and bells ring, once, then everything is still. The fast check searches the words, the config and the page for a streak, a return, a prize, a score or a notification; the browser group checks the end is still after its celebration. A scene's own decoration may move while the scene is on screen (a sleeper's z's, a hiccup); nothing loops to ask for more play. |
| K9 | **Easy undo.** A big Back on every screen. | `engine/ui/back.js` remembers where each screen began and re-plays the run from there (the engine's one door, no patching), so Back unmakes a pick. It is 64 px or more on every screen but the title, on the cards (`cast-back`), in Settings and in every list. From the first page it goes to the title; the run is kept and Begin takes it up again. The browser group makes a place, a friend and a later choice again after Back. |

Demo mode is off in the kids edition (its pill and notes lead away from the story).

## Pick your cast (`# game:cast`)

A small game any story can use; it was made for this. A full screen of big picture cards. Picking one of one goes
straight on; picking several fills a row in order (tap a card again, or tap its picture in the row, to put it back) and
lights the go button when the row is full. Every card makes its own sound when it is tapped. A big Back goes out of the
cards with nothing picked. No clock.

```ink
VAR friend1 = ""
VAR friend1_name = ""
...
The barn stood {place_where}. And in it lived three good friends. # ask:Who lives in the barn? # point:friends # game:cast
+ [These three # id:these]
- {friend1_name} the {friend1_kind}…
```

```json
"games": { "friends": {
  "pick": 3, "vars": ["friend1", "friend2", "friend3"],
  "title": "Who lives in the barn? Pick three friends.", "start": "Choose three friends", "go": "Off to bed!",
  "cards": [{ "id": "cow", "name": "Daisy", "art": "sticker.cow", "sound": "moo", "kind": "cow", "snore": "MOOO-zzz…" }] } }
```

A pick sets each value in `vars` to a card's id, and every other word on that card to `<value>_<field>` wherever the
story declares one (`VAR friend1_snore`). So everything a card says lives in one place. The pick is one event in the
run's log, like a die's throw: saved, re-played byte for byte, carried into later chapters.

A place works the same way, with `bg.` pictures for its cards, and the story names the picture with a dynamic tag:
`# bg:{place}`.

## A place has its own words and sounds

Put the place's words on its card and the story uses them by name, so a snowy hill is lain on in snow, a pond's grass is soft, and the quiet that comes is the pond's:

```json
{ "id": "barn-snow", "name": "On a snowy hill", "art": "bg.barn-snow", "sound": "crunch",
  "where": "on a snowy hill", "bed": "in the soft snow", "hush": "The snow went quiet.", "noun": "hill", "night": "night-snow" }
```

```ink
VAR place_bed = "in the soft grass"      // set by the pick, from the card
Everybody found a cosy spot {place_bed}. ¶ They shut their eyes. {place_hush}
# fx:{place_night}
```

`night` names a sound kind in `sounds.json`: the place's own bed and its own small stirs (a pond's drop of water, a wave, leaves). Nothing in the words, the pictures or the sounds may belong to another place or to an animal that was not picked: the audit that plays every place with a spread of casts looks for exactly that.

## Sticker scenes (`# stickers:`)

A screen's picture plus characters laid on it live, so any cast stands on any scene and no picture is made per child.

```ink
# stickers: friend1 at 22 90, friend2 at 50 92 big, friend3 at 78 90 flip drag sleep
# stickers: none
```

Each entry: who (a value holding a card's id, or a card's id), `at`, then where its feet are: across, in percent of the screen; down, in percent of the picture's height (the picture is cropped to fill the screen, so on a wide screen and a tall one a character stands on the same ground). Words: `big`, `small`, `flip`, `drag` (the child may move it; it moves nothing in the story),
`sleep` (z's float up), `hop` (a hiccup, a fidget). A set stays until the next tag. Every sticker can be tapped: it
wiggles and plays its card's sound. A character the child drags stays on the ground (a picture's `"ground"` in `art/recipes.json`: how far down it the ground begins, in percent of its height). They stand under the sky layer, so the night falls on them too. A background the picture model painted a pale frame on is cropped in its recipe (`"fix": [{ "crop": [x, 0, w, 800] }]`; the pack keeps the cropped shape, and a crop of the sides leaves every percentage down the picture, and so the ground, as it was). The fast `pictures` check fails a background with a pale border down the sky rows of either side.

## Stickers in the art pipeline

`"kind": "sticker"` in `art/recipes.json` (keys `sticker-<id>`): one character on a plain backdrop. `every-road art
pack` lifts it out with the Mac's own subject lift (`lib/cutout.swift`, macOS 14+, nothing sent anywhere),
keeps only the largest thing found, trims it, gives it a thin white sticker edge (`"outline"`, px) and stands it on its
feet in a transparent 512x512 PNG. On another machine, put a transparent PNG in `art/render/` yourself.
