# The checks

Two commands. Run the first after every change. Run the second before any preview the author will play.

```sh
npx every-road check              # under a minute
npx every-road check --browser    # about three minutes; --quick for a shorter pass while fixing
npx every-road check --browser --only scroll,fit   # part of them while fixing one thing (it says it is partial; never report it as the check)
```

A check fails for a reason in the story. **Fix the story, never the check.** If you believe a check is wrong, stop and tell the author; the engine is not yours to change.

## `every-road check`

| Check | It fails when | What to do |
|---|---|---|
| **build** | The config makes no sense, a chapter's Ink does not compile, or a choice point declared in `chapter.json` is never reached | Read the message: it names the file and the field. For Ink errors, the line number |
| **walk** | Thousands of random runs, played by an agent through the same door a person uses, find: more than three idle screens in a row; a choice with no question; a countdown or hold with no fallback; a hidden value in what a player sees; markup, a space before punctuation or a misplaced speaker mark on a screen; an option or spot nobody can reach | Each message names the chapter and quotes the screen. See the traps in [story-format.md](story-format.md) |
| **transcripts** | A recorded road now shows different words, or a spot says something different | If you meant it: `npx every-road record --because "<why>"`, and tell the author how many roads changed. If you did not: you have changed a finished chapter by accident. Undo it. While drafting a new chapter this fails until its first record; that is expected |
| **plans** | Never fails. Warns when a chapter has no `plans/chN.md` or no sign-off line | The author signs. `promote` refuses a chapter without it |
| **beats** | A fixed beat's words are missing on some road, or out of order | Move the words to a line every road passes. Do not weaken the anchor to make it pass |
| **carries** | A chapter says it reads a value, but its words never change with it; or it does not declare the value; or nothing earlier sets it | Write the lines that differ, in the scenes `reads` names. Declare the value with the same name |
| **choices** | Two options at a choice point leave the same values and show the same words | It is a fake choice. Give it a cost or cut it |
| **values** | Never fails. Warns when a value is set and never read | Write its consequence, or remove it |
| **reading** | A countdown or press-and-hold falls before a reader who reads the whole screen first has time to act (the hold's length and half a second; 2 s for a tap or a choice). A long passage waits less than its full reading time: past about 64 words each word counts half, and the wait is capped | Shorten the passage above the countdown, or give it a longer `# timed:` window. Never raise the reading settings to make one screen pass |
| **games** | A small game is missing what it needs; the message says what. Warns when the same game comes twice in a row in a chapter, or a chapter brings in more than one new kind (not in a demo story) | Add the data it names (`small-games.md`). For a warning: give one of the two a different game, picked from its verb |
| **plain language** | A demo story only. Warns, by screen ID, on sentences over 18 words and on hard words; fails only with `"plain": { "strict": true }` | Split the sentence; use the plain word; put the story's own words (names it cannot do without) in `plain.allow`. The whole list is in `build/plain-language.txt` |
| **generations** | A served picture or a recorded bed does not trace to a picked take in `generations.jsonl`; a verdict has no take; a take does not say what made it; a picked reference picture was made again. Warns when a story with pictures or beds has no log | Pick the take (`every-road art pick`, `every-road log pick sound …`), or log the sound you made (`every-road log sound …`). Never pick for the author on your own judgement |
| **endcard** | An end-card sentence can never be reached, or a condition names a value no chapter declares. Warns when a section can come up empty, or a sentence has a digit in it | Fix the condition or its order (the first line that holds wins). A digit is fine when it is part of the story's words; never a score |
| **frozen** | A live chapter's choice point, option id or value was renamed or removed | Put it back. Live chapters change words only |
| **lists** | A screen names a picture that is not in the art list or not on disk; a scene opens with no picture; a sound kind or short sound does not exist; a recorded bed has no file or no source row | Run `art placeholders`, fix the tag, or add the row |
| **forbidden** | A served file matches the author's private pattern (`EVERY_ROAD_FORBIDDEN`, kept outside the repo); or holds three or more whole lines from `bible/` or `plans/`, or one long one. A single whole line of forty characters or more is a warning: it may be the author's own sentence, used on screen on purpose | Something private is about to be published. Find how it got into `content/` or `public/` and take it out. For a warning, ask the author whether those words were meant to be on screen |

The summary line is what you report: `every-road check: all 20 passed` (21 for a demo story or the kids edition, which are also read for plain language), or `every-road check: 2 failed (beats, lists)`. Warnings do not fail a check; report them too.

## `every-road check --browser`

It builds the preview and plays it in a real browser at a phone and a desktop size. Pictures of each state go into `build/browser/`. Needs a browser once: `npx playwright install --only-shell chromium`.

| Check | It fails when | Usual cause |
|---|---|---|
| reading time (R1) | A countdown moves before half the reading time, turns urgent before it is up, or ends early | Engine behaviour: report it |
| text stays put (R4) | The text above a choice changes size or contrast | A `theme.css` rule on `.text` |
| every moment against the clock, real input (R9 R10 R11) | A hold or countdown is not up while its words come, its countdown starts twice or refills, a tap on the words touches the choice, a real press does not move the meter at once, or the option is not taken (readers: slow, fast, skim, arrive) | Engine behaviour: report it. "No countdown or press-and-hold" is a pass |
| demo mode (D1 to D5) | Only where the story turns it on: the pill, a carry or small-game note, or the payoff note is missing, says other words, is cut off or covers anything at one of nine widths; × does not hide a note or moves an option; an end card misses Your roads or Now make yours; Hide in Settings does not hold | A payoff tag on a screen the reader never reaches on the first road; a read with no `from` (its choice gets no note) |
| carry notices (W7) | Only where the story turns them on: the notice is cut off, covers words, a button or a face, or stays up, at one of nine widths | A very long `notice` line: keep it to one short sentence |
| continue, art, first choice, reload | Continue is small; a tap on the picture moves the story; the first choice takes over 30 s at typewriter pace; a reload does not return to the same screen | Too many words before the first choice: move it earlier |
| chapters, start over, side trip, save slots | A new player sees more than Chapter 1; Start over wipes without asking; a side trip changes the saved run | Engine behaviour: report it |
| narrator card (W5) | A chapter with `"pov"` does not open on the narrator's card | A missing `pov`, or text typed under the card |
| choice map (W4) | Its buttons are missing or small; picks are not lit; a chapter not reached is not locked | A point missing from `chapter.json` |
| sound beds (A4 A7 A8) | A recording loads before the first tap or with sound off; a scene's kind does not play its bed | A wrong file name in `sounds.json` |
| the reader's sound (A10 A11) | Sound is set up or fetched before the first tap; the mute button or the volume is not kept; a stir waits with sound off | Engine behaviour: report it |
| weather and light (A9) | A `sky:` state the story names never shows, or shows wrong; rain or a flash with motion reduced | A `sky:` tag on the wrong screen; otherwise engine behaviour |
| the picture answers a hold (M6) | A hold or keep-hold with a `"ring"` does not push the picture in, or a keep-hold does not flinch | A `"ring"` that is off the picture; otherwise engine behaviour |
| every screen fits at 360, 768, 1280 and 1920 px (L1) | On some screen a word splits, text spills or is cut off, or the page scrolls sideways | A long unbroken word in the story; a `theme.css` rule |
| small games (M4 M5) | One of the newer small games does not finish what was started, is reset by a tap on the words, can be done twice, opens over the words by itself, or gives a result the data does not | Engine behaviour: report it. Check the game's data first (`check` games) |
| text holds still (R12) | At a plain choice the passage or the panel moves while the words come or when the choice shows, or the typewriter is off its pace | Engine behaviour: report it. A `theme.css` rule that changes the choice box only once it shows |
| pages scroll (L5) | A page that is not the game (the choice map, What changed, `make/`, the audition) does not scroll to its last line with a real finger or wheel, or scrolls sideways; or the game page itself scrolls | A `theme.css` rule on `html` or `body`; a page of the story's own in `public/` that locks itself |
| fit at nine widths (L1) | A word splits mid-word, text overflows or is cut, the page scrolls sideways, from 320 to 1920 px | A very long word or name; a long option label; a `theme.css` rule |
| overlap (L3) | Two things are drawn on top of each other | A long scene title or place line; a `theme.css` rule |
| page errors | Any error from the story's pages | A missing file; a typo in a data file |

A warning about "the test browser's audio device" is the machine, not the story.

## Before you call it clean

A check can pass for the wrong reason. Ask of each clean result what it actually looked at.

- **Nothing to measure is not a pass.** "no countdown in this story: nothing to measure" means reading time was not checked.
- **Look at the pictures in `build/browser/`.** A state that did not load can still "fit".
- **A check proves what it measures.** No check reads the prose, hears the sound, or judges a likeness. Say so in your report.
- **Read two opposite roads** with `every-road print`. A line that is only true on one road passes every check.
- **Check the file, not the message.** After a render or a pack, list what exists.

## The author's own check

Eight questions, every chapter. The engine answers the first six; the last two are the author's.

1. Do the fixed beats land on every road? (beats)
2. Does each carry really change the words? (carries)
3. Is any choice fake? (choices)
4. Did anything in a finished chapter change by accident? (transcripts)
5. Does an old save still open? (frozen; the engine keeps every compiled version in `content/archive/`)
6. Does every screen fit on a phone? (`check --browser`)
7. Does every picture match its text? (the contact sheet, by eye)
8. Have they listened to it? (headphones)
