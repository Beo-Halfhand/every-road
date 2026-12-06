# Sound

You cannot hear. You can prove that the right sound is playing; whether it is the right sound is the author's call, with headphones on.

## Sound kinds

A scene's sound is a **kind**, set by a tag and kept until the next one:

```ink
# scene:scene1 # bg:landing # fx:river
```

| Kind | What plays |
|---|---|
| `hum` | Built in: a low soft drone. The default, and what plays under a recording until it loads, or if it never does |
| `chord` | Built in: a far-off held chord, for a strange or dreamlike scene |
| `silence` | Nothing. A cue in its own right: before a question that matters, after a loss |
| any name in `sounds.json` | The recorded beds listed for it |

Short sounds, for one moment: `# sfx:` and one of `tick`, `pick`, `beat`, `chime`, `snap`, `thud`, `hoof`, `miss`, `twang`, `gust`, `impact`, `rumble`, `thunder`, `latch`, `chain`, `squelch`, `ting`, `flurry`, `dawn`, `drip`. They are made in the browser and cost no download.

Start with the built-in kinds. A whole story can ship on them.

### Told stories and flashbacks: moods and bed changes

Two tools, for the few places a story leaves its scene without changing scene: someone tells what happened years ago, a memory takes over. Use them sparingly (rules A7, A8); most scenes need neither.

- **A bed change mid-scene:** `# bed:memory` swaps the place's bed for another kind's, over a long crossfade; `# bed:back` brings the place back. The must-have for a told story: the place's sound (a drip, a river) goes away while the story takes the player out of it, and returns with the present.
- **Mood layers:** `# mood:battle` sets each bed a mood names to a level, over a 2 to 4 second crossfade, with every layer running unbroken (a layer at 0 keeps playing silently). One piece of music changes with the story instead of beds swapping.

```json
"moodFade": 3,
"moods": {
  "memory": { "levels": { "memory": 1, "drip": 0 } },
  "battle": { "levels": { "memory": 0.6, "pulse": 1, "drip": 0 } },
  "present": { "levels": { "memory": 0.5, "pulse": 0, "drip": 0.3 } }
}
```

`# mood:off` hands the sound back to the scene's kind. A new `# fx:` sound kind ends both. `every-road check` refuses a mood that names a bed that does not exist, a level outside 0 to 1, or a fade outside 2 to 4 seconds; `check --browser` proves the levels in a real page. You cannot hear them: the author listens.

### Cues and stirs: small sounds, rare and quiet (rule A10)

Use these for a light pass over a story that already has its beds: the things a place would have in it.

- **A cue** is a short recording played once, on a moment that earns it: `"cues": { "bark": { "file": "dog-bark", "gain": 0.8 } }` in `sounds.json`, then `# sfx:bark`. Where the story lists no recording of that name, `# sfx:` plays the engine's own.
- **A stir** is heard now and then under a scene's sound kind: an animal out in the field, a drip off the roof.

```json
"stirs": {
  "evening": [{ "cue": "nicker", "every": [26, 52], "gain": 0.4, "first": 9 }],
  "barn":    [{ "cue": "drip",   "every": [6, 13],  "gain": 0.5 }]
}
```

`every` is a stretch of seconds; the sound comes once at a random moment in each. `first` is when the first one comes. A stir names a cue or one of the engine's own sounds. `every-road check` refuses one that comes more often than every 4 seconds, is louder than 0.6, or names nothing. A recorded cue needs its row in `sources.json` and a picked take in the generation log, like a bed. Make a cue the way a bed is made (below), but short: one to three seconds, mono, a short fade at each end, about -22 LUFS; about 15 KB. A stir never plays before the first tap, with sound off, or in a hidden tab.

### Weather and light: `# sky:` (rule A9)

Not sound, but it goes with it: the hour's light and weather laid over the picture, with no new art. `# sky:dusk`, `dusk-late` (nearly dark, lightning far off), `rain`, `storm`, `storm-heavy`, `lantern`, `lantern-low`, `first-light` (it comes up slowly), `morning`, `mist`, `gold`, `day`, `off`. A state lasts until a later screen changes it, so tag the screens where the hour turns, not every screen. Lightning brings its own far thunder a moment after the flash; do not add a thunder stir under the same scene.

### The reader's sound (rule A11)

Nothing to do: the engine keeps it. Nothing sounds before the first tap; a mute button is on every screen; Settings has Volume; the device keeps both.

## Recordings

Only **public domain** (including CC0) or **the author's own**. Not "free to use", not Creative Commons with conditions, unless the author knowingly accepts what the licence asks.

For each recording:

1. **Read its own page,** not a search result or a category. Files labelled public domain have turned out to be old film effects, or to hold someone speaking. Read the description and the licence block.
2. **Download it without logging in** and keep the original, untouched, outside `public/`.
3. **Make the bed:** 45 to 90 seconds, no fade (it loops), mono, about -23 LUFS so beds sit at one level.
4. **Put it in** `public/sound/<file>.m4a` (or `.mp3`).
5. **Write its row** in `public/sound/sources.json`:

```json
{ "sounds": [ {
  "file": "river-low", "bed": "river",
  "title": "<the recording's title>", "by": "<the author as the page credits them>",
  "source": "<the address of the recording's own page>",
  "licence": "CC0 1.0 Universal Public Domain Dedication",
  "checked": "2026-11-13",
  "note": "what was done to it: the cut, any filter, the level"
} ] }
```

6. **Name it** in `content/shared/sounds.json`:

```json
{ "beds": { "river": { "file": "river-low", "gain": 0.55 } },
  "kinds": { "river": ["river"] } }
```

A kind can play several beds at once (`"cave": ["air", "drips"]`). `kindGain` and `kindFade` (optional maps by kind) lower a kind or bring it in slowly.

7. **Log it** in the generation log, as a take, with what made it and where it came from, then its verdict once the author has heard it:

```sh
npx every-road log sound river --take 1 --file river-low --tool "ffmpeg cut of a CC0 recording: 75 s from 5:37, mono, -23 LUFS" --source "<its own page>"
npx every-road log pick sound river 1          # only after the author has listened
```

A bed you make yourself (from noise, a synth) is logged the same way, with how it was made as its tool, and "Own work, made for this story" as its licence in `sources.json`.

The lists check fails when a bed has no file or no row, and warns when a licence is not public domain, CC0 or the author's own.

## The audition page

The preview has `/audition/`: every bed, the recording it plays, and any other candidates (a row in `sources.json` with `"bed": "<name>"` and a different file). It is not linked from the game. The author plays each on a loop, ticks one, and the game on that device uses it straight away. The picks at the bottom of the page are what to write into `sounds.json`.

Give the author two or three candidates for a bed that matters. They pick by ear.

## What the author listens for

- Every scene, with headphones, at the level they would really play at.
- A bed that tires the ear within a few seconds: lower its `gain`, give its kind a slow `kindFade`, or replace it.
- Hiss, in a recording that had to be made much louder.
- A one-off event in a loop (a splash, a bird) that gives the loop away the second time round.
- The join where the loop starts again.

## What you can check

`npx every-road check --browser` runs "sound beds": the first scene with a recorded kind really plays its beds, nothing is fetched before the reader's first tap, and nothing at all with sound off. Phones need recorded sound served in byte ranges; the engine's Worker does that.

Say plainly in your report: "I checked that the river bed plays. I have not heard it."
