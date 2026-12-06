# Narration

A voice that reads the story. One recorded clip for each paragraph a chapter can show, found by a key made from the
paragraph's own words (`engine/core/narr-key.js`). A branching story needs no table of screens, nothing in the story
files changes, and saved runs and transcripts are untouched: the voice is the page's, not the engine's. A paragraph
whose words change simply has no clip until it is recorded again; it is shown as usual and not read.

## What the reader gets (UX rule A12)

- The voice starts when a screen comes up, and the words come in with it: they are its captions and stay on screen.
  Paragraphs are read in order with a short gap (320 ms); a choice's question is read after the passage above it. The
  options are buttons and are not read.
- The music and the place's sounds step back while it speaks: the beds and stirs to 0.22 of their level, the cues and
  the small games' sounds to 0.55 (`DUCK` in `engine/ui/audio.js`). They ease down in about a quarter of a second and
  back over about two, and hold through the gap between two paragraphs so nothing pumps.
- A tap that moves on stops the voice at once, with a short fade. A tap that only finishes the words lets the voice
  read the rest of that screen.
- Settings: **Narration** (On, Off), **Voice volume** and **Music volume** (Quiet, Medium, Full). Nothing more: there
  is no "all at once" mode. The device keeps all three. A story with no voice shows its one Volume row as before.
- Sound off (the speaker button, or Settings: Sound) is all sound, the voice too.
- Reduced motion: the words are all up at once, and the voice still reads them.
- Nothing waits on the voice. A clip that is not in within 1.4 s is skipped. Nothing of it is fetched before the
  reader's first tap (A11).
- A seated agent is told: `observe` has `person.narration` ("a line is being read aloud", or "on, quiet just now")
  while the reader has it on. The page sends it with `POST …/where {"narration": "playing" | "quiet" | "off"}`. It is
  not a move and wakes no waiting request (docs/SEAT-API.md).

## Turning it on: story.config.json

```json
"narration": {
  "voice": "b",
  "voices": {
    "a": { "label": "An older man, low and slow", "engine": "kokoro", "voice": "am_onyx", "speed": 0.85, "lang": "a" },
    "b": { "label": "A warm woman's voice", "engine": "kokoro", "voice": "af_heart", "speed": 0.95, "lang": "a" }
  },
  "samples": { "screens": ["1·1·1", "1·1·2", "1·1·3"], "voices": ["a", "b"] }
}
```

- `voices`: each voice the story may be recorded in. `label` is plain words for a person; `voice` and `speed` are the
  engine's own.
- `voice`: the one the game reads with. Leave it `""` until one is chosen: then nothing is read in the game, except a
  voice named in the address (`?voice=<id>`, kept for that tab; `?voice=0` forgets it).
- `samples`: the voice samples page, `/voices/` (preview builds only, not linked from the game): these screens in each
  sample voice, side by side, each line playable in each voice, and "Hear it in the story" (`?voice=<id>&go=listen`:
  Chapter 1 from its first line as a side trip, so the saved run is not touched).
- A public build carries only the chosen voice; sample voices stay on the preview.
- `roads`: how many random roads the recorder walks to find every paragraph (400 if left out). A story whose words
  carry the reader's picks needs more: a pick of cards (`# game:cast`) is drawn at random on each road, any cards in any
  order, so every name is heard in every place. The kids sample has 934 paragraphs across its 4 places and 336 casts;
  3000 roads find all of them. Set it in the config, not on the command line: a chapter's recording removes the clips
  of paragraphs it did not find, so a run with too few roads would throw good clips away.

## Recording: every-road narrate

```sh
export EVERY_ROAD_TTS_PYTHON=/path/to/a/python/with/mlx-audio   # Kokoro-82M already downloaded
npx every-road narrate --list --samples          # what the sample page reads, by screen (no sound)
npx every-road narrate --samples                 # the sample screens in every sample voice
npx every-road narrate --voice b --chapter ch1   # a whole chapter in one voice: the story's own road and 400 random
                                                 # roads, only what is missing; clips whose paragraph has gone are removed
npx every-road narrate ... --dry | --force | --roads 1000
```

The voice is Kokoro-82M through mlx-audio, on the author's own machine: no service, no key, no fee, and nothing goes
out to the network while recording (`HF_HUB_OFFLINE`). Each clip is AAC in an `.m4a`, one channel, 24 kHz, 48 kbps,
with 60 ms of silence before the words and 150 ms after, levelled to -19 LUFS with the true peak under -1 dB. What the
voice is given may differ from the words only in writing (digits as words, a word in capitals read as a word, a dash
as a comma); the key never does.

Output, in the story's `public/sound/narration/`: `<voice>/<chapter>/<key>.m4a`, and `<voice>/<chapter>.json`
(`{ v, voice, chapter, engine, made, clips: { <key>: { ms, words, screen, kind, text } }, total }`).

### A word the voice gets wrong

```sh
npx every-road narrate --phonemes --grep breath   # what the voice will say for each paragraph, as phonemes (no sound)
```

The voice's own dictionary has a few words wrong. The fix lives in `SAY_AS` in `lib/narrate-tts.py`: the word and how
it is said, in the voice's phonemes. The voice is handed `[word](/phonemes/)` and reads it as given; the story's words
and the clip's key never change. In the table now:

| Word | The dictionary says | Said as |
|---|---|---|
| breathed | bɹˈɛθt ("brethd", the noun's vowel) | bɹˈiðd (/briːðd/) |

(breathe, breathes and breathing are right as they are: bɹˈið, bɹˈiðz, bɹˈiðɪŋ; and breath, the noun, is bɹˈɛθ.)

Log what was made in the generation log (`every-road log sound narration --take <voice> …`) and pick the take once the
author has heard it.

## Checks

- `npm test`: the key (the same in the page and the recorder), the config check, the recorder's list, a public build
  carrying only the chosen voice, the seat's `person.narration`.
- `every-road check --browser --only narration` (and `--webkit`): the voice starts with the screen and the words come
  in with it; the voice leads the music by 12 dB or more while it speaks and the music comes back after; moving on
  stops it; reduced motion; the Settings rows and that the device keeps them; sound off; a seated agent is told.

**No check plays out loud.** Every browser the checks open is silenced (`lib/browser.mjs`, SILENT): the meters measure
inside the page and the speakers get nothing. See the README, "The browser checks".
