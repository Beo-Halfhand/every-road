# The story format

A story is a folder. The engine reads it; nothing in it is code.

```
my-story/
  story.config.json          title, credit, narrator, chapters, features, theme
  bible/  plans/             planning files. Never served. Git-ignored unless the author chose otherwise
  content/
    ch1/story.ink            the words, the branches, the values
    ch1/chapter.json         title, narrator, scenes, choice points, beats, reads, end card
    ch1/spots.json           optional: things on a picture that can be touched
    shared/                  recap-ch1.json, portraits.json, sounds.json, changes.json, news.json
    archive/                 every compiled version of every chapter. Commit it: old saves need it
  art/recipes.json           one recipe per picture; art/render/, art/rejected/, art/rolls.log, art/picks.json
  public/art/                manifest.json and the packed pictures
  public/sound/              recorded beds and sources.json
  fixtures/                  recorded transcripts, RECORDS.md, frozen ids. Commit it
  theme.css                  optional
```

## `story.config.json`

```json
{
 "game": "storm-night",
 "title": "Storm Night",
 "credit": "A story by Beo Halfhand",
 "author": "Beo Halfhand",
 "narrator": "Wren",
 "description": "One or two sentences for link previews.",
 "chapters": [
  { "id": "ch1", "dir": "content/ch1", "release": "preview" },
  { "id": "ch2", "dir": "content/ch2", "release": "preview" }
 ],
 "features": { "saves": true, "choiceMap": true, "changes": false, "dev": true },
 "theme": { "colors": { "accent": "#8fcfc0" } },
 "agents": { "enabled": false, "seats": [], "crew": [], "outside": false },
 "chain": { "enabled": false, "network": "none", "perChoice": false, "anchor": false },
 "runs": { "authority": "browser" }
}
```

- `game` names the save keys. Never change it after anyone has played.
- `narrator` is who tells the story by default. A chapter told by someone else says so with `"pov"` in its `chapter.json`.
- `release` is `preview` until the author promotes the chapter. Only `every-road promote` sets `live`.
- Leave `agents`, `chain` and `runs` as they are. The config check refuses to switch them on.
- `theme.colors`, each `#rrggbb`. `theme.fonts`: `prose` (the story's words), `ui` (labels and buttons). Every build checks that text can be read on what it sits on, and refuses the config if not; a clean build means the colours passed.

| Colour | What it is |
|---|---|
| `ink` | The page ground, behind everything |
| `panel` | The text panel's ground |
| `text` | The story's words |
| `dim` | Quieter words: the scene label, notes |
| `accent`, `accentDeep` | The one colour that stands out: the place line, borders, the main button |
| `onAccent` | Words on an accent-coloured button |
| `surface`, `surfaceHi` | Buttons, cards and sheets; the lighter one for a button under a finger |
| `rule` | Thin lines |
| `note` | A consequence note |
| `warn` | A destructive button (Clear, Start over) |
| `signal` | The dev sandbox's marks |

## A chapter's story: Ink, one line per screen

The story is written in [Ink](https://github.com/inkle/ink). **One line of Ink is one screen.** Tags (`# name:value`) tell the engine what the screen is.

| In the Ink | Meaning |
|---|---|
| `# scene:scene2` | A scene starts here. Every screen is in a scene |
| `# bg:deck` | The picture (`bg.deck` in the art list). Every scene's first screen names one |
| `# cue:bar` · `# hit:bar` | Change the picture partway down a screen, on its last paragraph (`# cueat:2`: the second from last). `hit` also lands an impact: a held silence, a sound, a shake |
| `# ctx:Mid-river. Last light.` | The place-and-time line under the scene label. It stays until changed. The label above it already reads "Chapter 1 · Scene 2 · Mid-river" from the scene's title, so do not repeat the title here |
| `# portrait:odalys` · `# portrait:none` | Who is on screen |
| `# fx:river` | A sound kind (`hum`, `chord`, `silence`, or one from `sounds.json`), or an effect: `shake`, `tremor`, `flicker`, `particles-low/mid/high/gold/off` |
| `# sfx:chime` | A short sound: one the engine makes (`tick`, `pick`, `beat`, `chime`, `snap`, `thud`, `hoof`, `miss`, `twang`, `gust`, `impact`, `rumble`, `thunder`, `latch`, `chain`, `squelch`, `ting`, `flurry`, `dawn`, `drip`) or one of the story's cues (see `sound.md`) |
| `# sky:storm` | Weather and light over the picture, until changed: `dusk`, `dusk-late`, `rain`, `storm`, `storm-heavy`, `lantern`, `lantern-low`, `first-light`, `morning`, `mist`, `gold`, `day`, `off`. See `sound.md` |
| `# ask:What goes over the side? # point:lighten` | On the line a choice hangs from: the question, and the choice point's id |
| `+ [Her case # id:case]` | An option and its id |
| `# hidden` on an option | Not shown as a button. It is what a countdown falls to. Give it a real label all the same (`[Let it ring # id:ring # hidden]`): the choice map and `print` show it |
| `# timed:8` | A countdown, in seconds, on the question line. Needs a `# hidden` option |
| `# hold:2.4 # timed:7` | Press and hold the first option for 2.4 s. Needs `timed` and a `# hidden` option. With `"ring": [x, y]` in `chapter.json` `"games"` the picture pushes in toward that thing as it fills |
| `# grip:1.5 # timed:6` | Keep hold of the first option through a 6 s pull; 1.5 s of letting go is forgiven. Needs `timed` and a `# hidden` option. See `small-games.md` |
| `# game:dice` · `# game:runes` · `# game:trace` · `# game:gather` · `# game:layers` | A small game by name, with its data in `chapter.json` `"games"`. Each must be listed in `story.config.json` `"content": { "minigames": [...] }`. See `small-games.md` |
| `# mood:<name>` · `# mood:off` | Sound layers up and down, long crossfades (see `sound.md`). Told stories and flashbacks only |
| `# bed:<kind>` · `# bed:back` | The bed changes mid-scene, and comes back (see `sound.md`) |
| `# payoff:<value>` · `# payoffat:<n>` | Demo mode only: where a carried value pays off; the note sits above paragraph n (the first by default). Two on one screen: `# payoff:a,b` (`# payoffat:1,3`). See `choices-and-carries.md` |
| `# end` | The chapter's end card. On a line of its own |

Inside a screen's text:

| Mark | Meaning |
|---|---|
| `¶` | A new paragraph on the same screen |
| `@Odalys: Sallow side.` | A paragraph spoken by Odalys. It must **start** the paragraph. The name may be more than one word (`@Mr. Abara: …`). The engine adds the quote marks and shows the name above the line |
| `^odalys ` | At the start of a paragraph: show that portrait from here |
| `◆` | At the start of a paragraph: a consequence note, set apart |
| `{asked: You know. \| You do not know.}` | Ink's own inline condition: different words for different values |

## A worked scene

```ink
VAR asked = false
VAR dropped = ""

-> landing

=== landing ===
# scene:scene1 # bg:landing # ctx:The east landing. Dusk. # fx:river
Third summer without rain. The river is a road of stones with a little water down the middle. ¶ You are coiling the bow line for the night when the bell on the landing post rings.
# portrait:odalys
She stands by the post with an iron-bound case at her feet. ¶ @Odalys: Sallow side. Tonight, if you still go. # ask:The case sits on the deck between you. # point:ask
+ [Ask what is in it # id:ask]
    ~ asked = true
    “What am I carrying?” ¶ @Odalys: Type. Lead type, in my mother’s case.
+ [Leave her her business # id:leave]
    You don’t ask. A ferry carries what is paid for.
- She puts the first coin on the thwart. Then she steps aboard. ¶ You cast off.
-> river
```

What to notice:

- The first line is tags only. They ride on the next line that has text.
- The second screen ends with the question. The choice appears on that screen.
- Each option sets a value or says something different, or both. Then the roads rejoin at the gather (`-`).
- "she steps aboard" is on the gather, so it is on every road: it can be a fixed beat.

## `chapter.json`

```json
{
 "id": "ch1",
 "title": "The Last Crossing",
 "story": "story.ink",
 "scenes": [ { "id": "scene1", "title": "The landing" }, { "id": "scene2", "title": "Mid-river" } ],
 "points": [
  { "id": "ask", "scene": "scene1", "kind": "choice", "title": "The case", "road": "ask" },
  { "id": "rope", "scene": "scene2", "kind": "interaction", "title": "The rope runs", "road": "hands" }
 ],
 "beats": [ { "id": "boards", "anchor": "she steps aboard", "note": "Odalys and the case come aboard" } ],
 "reads": [],
 "recap": "content/shared/recap-ch1.json",
 "end": { "kicker": "End of Chapter 1", "title": "The river is small tonight.", "next": "Chapter 2 is hers.", "hint": "" }
}
```

- `points`: every choice point in the Ink, by its `point:` id. `kind` is `choice` (a story choice) or `interaction` (a small thing to do). `title` is what the choice map calls it. `road` is the option the author's own road takes: the sandbox uses it, and so does a player who skips a chapter.
- `beats`: the fixed moments, each with a few words that are on screen on every road. In story text, not in a question or a button.
- `reads`: what this chapter reads from earlier ones (Chapter 2 and after). `{ "value": "dropped", "from": "ch1:lighten", "scenes": ["scene1", "scene2"], "changes": "…" }`.
- `"pov": "Odalys"`: this chapter is told by Odalys. It opens on a title card with her name, her face stays in the corner (`portrait.odalys` in the art list), and the scene label reads "Chapter 2 · Odalys · The road in".
- `end.recapTitle`: the heading over the end card's sentences (default "What you carry with you").

## Other files

**`content/shared/recap-ch1.json`**, the end card. The first line whose condition holds is shown in each section:

```json
{ "chapter": "ch1", "sections": [
  { "label": "The bar", "lines": [
    { "when": { "flag": "dropped", "is": "case" }, "text": "Her case went into the hole below the bar." },
    { "text": "Your father's anchor went into the hole below the bar." } ] } ] }
```

Conditions: `{ "flag": "x", "is": v }` (for a true-or-false value, `"is": true`), `{ "flag": "x", "not": v }`, `{ "flag": "x", "atLeast": n }`, `{ "all": [ … ] }`, `{ "any": [ … ] }`. Nothing harder: decide it in the story and hand it over as a value. A section where no line's condition holds shows nothing; end each section with a line that has no condition unless an empty section is meant.

**`content/chN/spots.json`**, things on a picture that can be touched. `x` and `y` are percent of the picture. Touching one shows its `line`, sets its `flag` to true, and never moves the story on. Declare the flag in the Ink (`VAR lit = false`) to use it in a later line.

```json
{ "spots": [ { "id": "lamp", "bg": "deck", "scene": "scene2", "x": 50, "y": 30, "flag": "lit", "label": "The lamp at the bow", "line": "You light it now." } ] }
```

A spot may carry `"when"`, so the same place says different things on different runs. What a spot says is part of the recorded chapter: change its line and the transcripts check fails until you record.

**`content/shared/portraits.json`**, a face that follows the run. The first rule that holds wins; with no rules, `# portrait:wren` shows `portrait.wren`.

```json
{ "people": { "wren": [ { "when": { "flag": "dropped", "is": "anchor" }, "art": "portrait.wren-after" }, { "art": "portrait.wren" } ] } }
```

**`content/shared/sounds.json`** and **`public/sound/sources.json`**: see [sound.md](sound.md). **`art/recipes.json`**: see [art.md](art.md). **`content/shared/changes.json`** and **`news.json`**: see [release.md](release.md).

## More Ink that works

- A condition with no "else": `{lit: The lamp is already burning.}`.
- Two values at once, nested: `{dropped == "case": {told == "all": A | B} | {told == "all": C | D}}`.
- A whole screen that differs: a multi-line block, each branch one line of text.

```ink
{ went == "back":
    The fourth stop is empty. You leave the note behind the glass.
- else:
    You go straight in.
}
```

- A tags-only line inside an option's body (a new picture for that road only): `# cue:shelter` on its own line before the text.
- A scene that can open on either of two branches: put `# scene:` and `# bg:` on both.

## Drafts and the archive

Every build keeps the compiled chapter in `content/archive/`, so a save made on an older version can find its place in today's. While you draft, that folder fills with versions nobody ever played. **Until the first deploy, you may empty `content/archive/` and build again.** After a deploy, never delete from it.

## Traps

Each of these cost a real chapter time. The checks catch most; knowing them is faster.

| Trap | What happens | Do this |
|---|---|---|
| A space before the bar or the closing brace of an inline condition that is followed by punctuation | `hands empty , and` on screen | Write `{x:hands empty\|on her case}, and`. The walk fails on a space before punctuation |
| `# end` on a line with text | That screen becomes the end card and its words are never shown | Put `- # end` on a line of its own, after the last screen |
| `@Name:` in the middle of a paragraph | It is shown as plain text. The walk fails | Start a new paragraph: `… not one. ¶ @Odalys: For the iron.` |
| A scene title and a place line that say the same thing | "The terminus · The terminus." on screen | Make the place line add something: the time, the weather |
| A countdown or a hold with no `# hidden` option | Nothing to fall to. The walk fails | Add the fallback, and write what it says |
| A `# hold:` with no `# timed:` | The fallback can never happen | Give it both |
| A beat's words inside a condition, a question or a button | The beat is "missing" on some roads | Put the words on a gather line that every road passes |
| A value set and never read | The choice changed nothing. The values check warns | Write the later line, or cut the value |
| A value read in Chapter 2 but not declared there | The engine hands over only what a chapter declares. The carries check fails | `VAR dropped = ""` at the top of Chapter 2, same name |
| `#` or `//` in the story's words | The rest of the line becomes a tag or a comment | Reword |
| A scene whose first screen has no `# bg:` | The lists check fails | Name the picture on the scene's first line |
| More than three screens in a row with nothing to do | The walk fails | Add a small interaction, or join two screens with `¶` |
| Renaming an option id in a live chapter | Old saves break. The frozen check fails | Never. Change the words, not the id |
