# Art

One pipeline, whichever way a picture is made: **the look, a recipe, a render, the contact sheet, pick or reroll, a hand fix, pack.** The author decides the look and picks every picture. You never invent a look and never pick.

A story plays without any of this. `every-road art placeholders` makes a named card for every picture the story names, with no recipes and no style decided, so art can wait until the words are right. Run it again whenever a chapter names a new picture.

## 1. The look, before any picture

In `bible/visual/`:

**`STYLE.md`.** Its first paragraph is the style line: it goes in front of every picture's prompt, unchanged. Keep it about style only: medium, line, palette, texture. **No time of day, no weather, no place.** A style line that says "night" paints the morning scenes at night. The rest of the file is notes: what must read at phone size, what never appears.

Test the style before committing: the same subject in two or three style lines and two rolls each. The author picks the one that still reads small.

**One file per person.** What the story already says about them; then each open detail as two options with a reason; the author picks. Then:

- **Constants:** build, skin, hair, eyes, clothes, marks, the thing they always carry. These go into every picture of them, word for word.
- **Stages:** what changes and when (`wren@day`, `wren@wounded`). Every recipe names the stage.
- **Never:** what must not appear.

**Places.** One line each of what is always there.

If a detail is not decided, ask the author or keep it out of frame.

## 2. Recipes

`art/recipes.json`:

```json
{
 "styleFile": "bible/visual/STYLE.md",
 "people": { "wren@day": "a broad-shouldered woman of about forty-five, cropped iron-grey hair, a faded blue work shirt" },
 "never": ["text", "letters", "signature", "watermark"],
 "local": { "minFreeGB": 20 },
 "items": [
  { "key": "bg-landing", "kind": "bg", "size": [1280, 800], "roll": 7,
    "subject": "a weathered plank jetty on a wide low river at dusk, a wooden post with a small brass bell, nobody there" },
  { "key": "portrait-wren", "kind": "portrait", "size": [768, 1024], "roll": 3, "people": ["wren@day"], "name": "Wren",
    "subject": "chest-up portrait outdoors by a river, soft even daylight, a level steady look" },
  { "key": "portrait-wren-after", "kind": "portrait", "from": "portrait-wren", "name": "Wren",
    "steps": [ { "light": { "b": 1.0, "c": 0.92, "s": 0.5 } }, { "tint": { "rgb": [150, 170, 185], "amount": 0.16 } } ] }
 ]
}
```

- **`key`**: `bg-<name>` or `portrait-<name>`. The story names them without the prefix: `# bg:landing`, `# portrait:wren`.
- **`size`**: what is rendered, each side a multiple of 16. Backgrounds pack to 1280x800, portraits to 480x640.
- **`roll`**: the seed. A reroll is this one number.
- **`subject`**: what is in the picture, and its light and time of day. For a background, end with "nobody there": people belong in portraits, where their look is controlled.
- **`people`**: who is in the picture. Each one's passport `Prompt:` line is added word for word (or, with no passport, their constants line from `"people"` in recipes.json; never both).

### Passports

One file per character look, `cast/<id>/passport.md`, so every picture of them is made from the same words:

```
# Bo
One or two lines of notes (never pasted).
Prompt: an old blue heeler cattle dog with a stocky build, …, his left ear folded down at the tip and his right ear standing up
Flaw: his left ear folded down at the tip
Reference: portrait-bo
```

- **The flaw** is one fixed detail, part of the prompt, that a model can draw and a glance can check. The contact sheet asks it under every picture of them ("Check Bo: his left ear folded down at the tip? yes / no"). A picture that fails it is rerolled with that reason. If a model cannot draw the flaw at all (a torn ear came out whole three times), change the flaw before the reference is picked, not after.
- **A new look is a new passport:** `cast/bo@mud/` for the same dog after a night in the mud, made from his reference with `init`.
- **The reference** is the picture that fixes the look. Once it is picked, `reroll` refuses it: a reference is never made again.

### The generation log

`generations.jsonl` holds a line for every render (key, roll, the whole prompt, its hash, the tool, the seconds) and a line for every verdict (`pick` writes picked, `reroll --why` writes rejected with the reason). The generations check fails if a served picture does not trace to a picked take. `every-road log` prints it.
- **`from` + `steps`**: a variant made from another picture, with no render. A crop, a darker light or a cooler tint turns one painting into two moments. A variant is made from its source as packed (with the source's own fixes); add `"raw": true` to make it from the source's render as it came. That is how one tall render gives two pictures: the first keeps one crop as its `fix`, and a raw variant takes another crop.
- **`fix`**: hand fixes on a rendered picture. Same steps as `steps`.
- **`pos`**: which part of the picture a narrow screen keeps, as a CSS background-position (`"12% 50%"`: the left). A phone shows only the middle of a wide picture. Set it when the subject is off-centre, and look at the result at phone width.
- **`init` + `strength`**: start the render from another picture. With the local model, strength is how much of the starting picture is kept: 0.8 is nearly the same picture, 0.3 keeps the layout. It also keeps the colours, so it will not turn night into day. For a different light, render from words alone.

Steps: `{ "crop": [x, y, w, h] }`, `{ "light": { "b": 1, "c": 1, "s": 1 } }` (brightness, contrast, saturation), `{ "tint": { "rgb": [r, g, b], "amount": 0.2 } }`, `{ "vignette": 0.6 }`, `{ "flip": true }`, `{ "paint": { "box": [x, y, w, h], "from": [x, y] } }` (copy a same-size patch over a box). They are applied at pack time, so a re-render gets them again.

Places first, then people.

## 3. Render

Three ways in. The rest of the pipeline is the same for all of them.

| Way | How |
|---|---|
| **The local model** | `npx every-road art render`. FLUX.1-schnell through [mflux](https://github.com/filipstrand/mflux) on a recent Mac with a lot of memory: 8-bit, 4 steps, one picture at a time. It checks free memory before each picture (`local.minFreeGB`) and stops if another render is running. It skips pictures already rendered, so a stopped run picks up where it stopped |
| **The author's own pictures** | Put a PNG or JPEG named for the key in `art/render/` (`bg-landing.png`). Skip `render` |
| **Placeholders** | `npx every-road art placeholders`. Named cards, replaced as real pictures are packed |

If the local model needs an account to download, the author logs in themselves. You never handle the token.

If a render stops for memory, wait and run it again. Do not lower `minFreeGB` to get past it: the machine will swap and every picture after that takes ten times as long.

**Check the files, not the message.** After a render, `npx every-road art status` shows what exists. A run can end without error and without a picture.

## 4. The contact sheet

```sh
npx every-road art sheet        # art/sheet.html and art/sheet.png
```

Every picture as it will be packed (fixes and variants applied), with its key, roll, subject, and the screens that show it with their first words. A person is counted on a screen by a `# portrait:` tag or a paragraph that opens with `^name`. Send the author the sheet. It is where these are seen:

- a picture in the wrong light or time of day;
- "not used by any screen": a picture the story never shows, or a tag that was lost;
- a painted-in signature or stray lettering in a corner;
- a person whose look has drifted from their constants;
- one picture carrying too many screens (aim for a new picture or a visible variant every two to four taps).

## 5. Pick or reroll

The author looks and says which stay.

```sh
npx every-road art reroll bg-landing --why "the ferry is on the wrong side of the jetty"
npx every-road art pick bg-landing portrait-wren      # only what the author chose; --all only if they chose all
```

- A reroll moves the old render to `art/rejected/` with the reason in `REASONS.md`, raises the roll by one (or `--roll n`), renders again and clears the pick.
- Expect three to six rolls for a picture that matters. If the same thing is wrong every time, the roll is not the problem: change the subject, or fix it by hand.
- Every render is a line in `art/rolls.log`.

## 6. Hand fixes

Models add signatures and lettering whatever the prompt says, and there are things they will not draw (a named hand, an eye colour, a missing object). Fix it as a step in the recipe, never by editing the file:

```json
{ "key": "portrait-wren", "fix": [ { "crop": [0, 0, 768, 976] } ] }
```

A crop that removes a corner is the cheapest fix for a signature. `paint` covers a small mark with a clean patch from beside it. `flip` mirrors a picture whose detail is on the wrong side.

## 7. Pack

```sh
npx every-road art pack         # needs sharp, an optional dependency the engine installs
```

Picked pictures, with their fixes, go to `public/art/*.webp`, and `public/art/manifest.json` is updated. It refuses pictures that are not picked, or whose pick was for an earlier roll.

Then `npx every-road check`: the lists check fails if a screen names a picture that is not there.

## 8. The art audit

When a chapter's pictures are packed, read two roads with the sheet beside you, screen by screen:

| Look for | Meaning |
|---|---|
| Contradiction | The picture shows something the words say is gone, or not yet there |
| Stale | One picture across too many screens |
| Recycled | The same picture for two different places |
| Choice not shown | The reader did something visible and the picture ignores it |
| Missed moment | The strongest image in the scene has no picture |

A face that changes with the run goes in `content/shared/portraits.json` (see [story-format.md](story-format.md)). Use a variant of one portrait, not a second render: a model will not draw the same face twice.

## 9. End with the compromises

Finish every art job with a short list for the author: what is not right yet, what was fixed by hand, what was left because a reroll would not help. An empty list is almost never true.
