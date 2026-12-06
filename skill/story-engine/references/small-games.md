# Small games

Between the big choices, a story gives the reader small things to do. Each one is an ordinary choice underneath, so the story, the choice map and an agent treat it like any other. What changes is what the reader's hand does.

## Pick the game from the verb

Ask what the character does at that moment, in one verb. The reader's hand should do the same thing.

| The character | The reader | Game | On the question line |
|---|---|---|---|
| decides in a hurry | picks one of two or three before time runs out | `timed` | `# timed:8` and a `# hidden` option |
| strikes, knocks, rings, shouts | taps once, in time | `tap` | `# timed:6`, one visible option, one `# hidden` |
| pushes, leans, hauls, lifts | presses and holds until it is done; with a `"ring"`, the picture pushes in toward the thing as it fills | `hold` | `# hold:2.4 # timed:7`, one visible option, one `# hidden` |
| hangs on, holds the gate, keeps hold | presses and keeps hold until it is over | `grip` | `# grip:1.5 # timed:6`, one visible option, one `# hidden` |
| cuts, ties, leads, steers | drags along a line | `trace` | `# game:trace` |
| throws, chances it | flicks the die | `dice` | `# game:dice` |
| picks blind, reads a tell | takes one of three, face down | `runes` | `# game:runes` |
| reads, sifts, digs | drags down through bands | `layers` | `# game:layers` |
| rounds up, catches, collects | taps moving things before time is up | `gather` | `# game:gather` |
| whistles, calls across | drags up on the picture to shape a whistle | `whistle` | `# game:whistle # timed:8`, one visible option, one `# hidden` |
| holds the gate, pulls against | presses on it, pushes toward the post and holds it there against gusts, on the picture | `tug` | `# game:tug # timed:7`, one visible option, one `# hidden` |
| lifts, raises, heaves up | takes hold of it and swings it up to a line; let go and it sinks back | `lift` | `# game:lift # timed:10`, one visible option, one `# hidden` |
| looks, searches, spots | touches every glint on the picture | a find (not a game) | spots with `"need": true`, and `# find:<the ask line>` on the screen |

`timed`, `tap` and `hold` are on in every story. The others are switched on by name: `"content": { "minigames": ["timed", "tap", "hold", "grip", "dice"] }` in `story.config.json`.

Say the verb on the point in `chapter.json` (`"verb": "hang on"`). The games check prints each game beside its verb so the author can read the list over, and a demo story's note uses it ("because here you hang on").

## Play it on the picture

A playtester's word for these is "interactions", not button pushes. The best ones are played on the scene's picture itself: the dog you whistle to, the gate you hold, the post you lift, the animals you bring in. `whistle`, `tug`, `lift`, the find, and `trace` and `gather` with their picture data (below) do that. Every one keeps the same look:

- **One look:** an amber ring on the thing itself, and nowhere else.
- **The ask line names the action:** "Whistle him back. Drag up."
- **A ghost hand** shows the gesture after about 3 s with nothing pressed.
- **A tap still works:** a fallback that always does something (a short whistle, a brace, a heave).
- **New kinds debut on calm moments.** A set piece may be the exception, if the author asks for it there.
- **Misses are felt, not punished:** the picture flinches, a soft sound, a buzz where the phone has one.
- **A countdown starts only once the screen is readable:** the picture and its ask line are up 1.2 s before any clock moves.
- **No clock before its targets (UX rule R13):** that 1.2 s does not even begin until the picture has loaded and the things the clock is about are drawn (the gate's halves, the post, a lit marker on one of the animals). A game says when (`ready` on the frame's clock).
- **A marker shows on any ground:** a ring has a dark edge inside and out. Thin amber on gold grass is not a marker.

A thing that moves (a gate that swings, a post that rises) is cut out of its own picture in the page (`cutOut` in `engine/ui/scene-games.js`), so it needs no new art. Paint the thing on flat paper (`warm` keeps warm wood off cold paper; `paperGone` keeps anything that is not the paper's blue).

## The picture answers a hold (rule M6)

A press-and-hold or a keep-hold can be about a thing in the scene's own picture. Say where it is, in percent of the picture, under the point's id in `chapter.json`:

```json
"games": { "shut": { "ring": [50, 52] }, "still": { "ring": [50, 48], "pull": "Keep holding. Don't let go." } }
```

- **`hold` with a ring:** an amber ring sits on the thing and is one more way to press. The picture pushes slowly in toward it as the hold fills (by a fifth at full) and eases back when it is let go. The button and its bar are unchanged.
- **`grip` with a ring:** there is no bar. At the pull the ask line says the `pull` words. While it is held the picture pushes in and trembles a little. Letting go for more than 150 ms is a flinch: the picture jerks back and the hidden option is taken at once, so nothing is won back. A finger's bounce is forgiven. `# grip:` is then the time allowed to take hold once the pull begins.
- **A quiet beat** (0.0.33): `"soft": true` beside the ring (`"still": { "ring": [50, 48], "soft": true }`) makes letting go gentle: no jerk, no miss sound; the picture glows once, slowly. For a moment that should not shake the screen (a child let go of).
- Where the words leave under 104 px of picture there is no room for a ring: the button is the way in, and the picture still pushes.
- With motion reduced nothing moves: the hold has its bar, and the keep-hold gets its bar back.
- An agent is unchanged: it has the same one move.

Use it on a calm picture, where the push draws the reader to the thing, and on any keep-hold where letting go should be felt.

## The author's rules

1. **Pick the game from the verb** (above). If no game fits the verb, use a plain choice.
2. **Never the same game twice in a row**, inside a chapter. A plain choice between two of them does not count as a break.
3. **At most one new kind in a chapter.** The reader learns one thing at a time. A demo story is let off: it exists to show the range.

The games check warns on rules 2 and 3. `"rules": { "games": "strict" }` makes them fail.

## What every game promises

- **A started action always finishes.** A press is never cut off, a throw always lands, a turn always completes, a round runs to its end.
- **Continue never resets it.** A tap on the words only finishes the words.
- **The reader has time to read.** A game against the clock (`timed`, `tap`, `hold`, `grip`) waits out the reading time for its passage, however long. A game with no clock (`dice`, `runes`) comes up when the words are out. A full-screen game (`trace`, `gather`, `layers`) opens only when the reader presses its button.

## Each game's data

`grip`, like `hold`, needs only its tags. The others take data in `chapter.json`, under `"games"`, by the point's id.

**`grip`**: `# grip:1.5 # timed:6`. The pull lasts 6 seconds once the reading time is over. The meter is the reader's grip: it starts full and runs down only while they are not holding, and it forgives 1.5 seconds of letting go in all. Held to the end takes the visible option; a grip that runs out takes the hidden one.

**`dice`**: the options are what can happen, not what is offered; the number decides.

```json
"hen": { "sides": 6, "bands": [{ "upTo": 2, "id": "away" }, { "upTo": 6, "id": "caught" }], "flag": "roll", "label": "Run" }
```

- `bands`: lowest first; each leads to an option id; together they cover every number.
- `add`: the name of a whole-number value the story keeps, added to the throw. `flag`: a value to put the number in. `label`: the die's word.
- The number comes from the run and the moment, so the same run throws the same number when it is played again. An agent cannot choose it.
- `faces`: the die the reader sees, when it should be a bigger tabletop die than the roll. `"sides": 6, "faces": 12` throws a six as it always did (the same bands, the same odds, every saved run unchanged) and shows it on a d12: each number of the roll is one of two faces (a 1 is 1 or 2, a 2 is 3 or 4 … a 6 is 11 or 12), so the face shown always lies in the band taken. Read the bands in faces as `ceil(face / 2)`: `upTo: 2` is faces 1 to 4. It cannot go with `add`. A die with `"sides": 12` is drawn as a d12 too.
- The words after a throw are plain: "Rolled 9", and under them "out of 12".

**`runes`**: exactly three options, none hidden, left to right.

```json
"pots": { "glint": "middle", "noun": "pot", "faces": { "left": "An egg", "middle": "A chick", "right": "A snail" } }
```

- `glint`: the option that glints (it may be honest or a lie; that is the author's to decide). `faces`: a word or two under each, shown only when all three turn.

**`trace`**: one line for each option (one to three), none hidden.

```json
"knot": { "hint": "Draw the rope round the post.", "start": "Take the rope", "routes": [
  { "id": "once", "label": "Once round", "path": [[18, 62], [30, 36], [50, 26], [70, 36], [82, 62]] } ] }
```

- `path`: points from 0 to 100 across and down the pad. Keep two lines' starts well apart.
- `start`: the word on the button that opens it.

**`gather`**: the options are what can happen; how many came in decides.

```json
"chicks": { "items": 6, "seconds": 8, "noun": "chick", "glyph": "", "start": "Go", "hint": "Tap each chick to bring it in.", "flag": "chicks",
  "bands": [{ "upTo": 2, "id": "few" }, { "upTo": 5, "id": "most" }, { "upTo": 6, "id": "all" }] }
```

- `items` 2 to 12, `seconds` 4 to 30. `flag`: a whole-number value to put the count in, so the next line can say it.
- With Relaxed timing the round is twice as long. With motion reduced the things stand still.

**`trace` on a picture**: add `"art": "<bg>"` and the lines are drawn on that picture, in percent of it, so they can wrap round a thing in it. A point `[x, y, 1]` lies behind the thing (the stretch leading to it fades). What is drawn stays on, and the strand pulls tight at the end.

**A line that goes on** (one strand with a stop on it): give a route `"from": "<another route's id>"` and it carries on from that route's end. Reaching the stop ends nothing. Its label turns into a button ("Once round: stop here"); the reader taps it to stop there, or keeps drawing to the end of the strand. Use it when the options are "this far" and "further" on the same thing: a wire wrapped once or twice. `"side": "below"` puts a route's label under its end.

```json
"routes": [{ "id": "once", "label": "Once round", "side": "below", "path": [[35, 74], [44, 68], [48, 64]] },
           { "id": "twice", "label": "Twice round", "from": "once", "path": [[48, 64], [44, 62, 1], [58, 57]] }]
```

**`gather` on a picture**: add `"targets": { "<bg>": [[x, y, w, h], ...] }`, one box per animal painted in that picture (in percent of it, as many as `items`). Each gets a hit area over its body and a ring round it: small and quiet while it stands, wide, pale and dark-edged when it is the one to tap. One at a time lifts its head (its ring lights) for about a second, and a tap then brings it in. The first one lights as soon as the picture is in, and the clock's lead starts from that light, never before it. The picture is fitted so every box shows at phone width.

**`whistle`**: the visible option is the call; the first hidden one is what happens when the time runs out.

```json
"whistle": { "art": ["bo-fence", "bo-ears", "bo-turn"], "weak": "short", "start": "Whistle", "hint": "Drag up to whistle. Let go at the top." }
```

- `art`: up to three pictures: away, half way (the ears), at the top (the head turns). `weak`: a hidden option a tap takes (the short whistle).
- Let go low, or too slowly: the wind takes it, and they may go again while the time lasts.
- The press that opens it is the whistle: pressing the button and dragging up is one gesture. A plain tap on the button only opens the picture; there, a tap on the ring is the short whistle, and a tap anywhere else spends nothing.

**`tug`**: the visible option is "it held"; the hidden one is "the latch snaps".

```json
"gate": { "shut": "gate-storm", "panel": { "left": 20.5, "meet": 51, "right": 81.5, "top": 45.5, "bottom": 79 },
  "lost": [{ "when": { "flag": "first", "is": "horses" }, "art": "gate-lost-horses" }, { "art": "gate-lost-calves" }], "gusts": 3, "start": "Take the gate" }
```

- `panel`: where the gate's two halves are in its picture (percent): they are cut out and swing about `left` and `right`, meeting at `meet`. `lost`: the picture once it snaps (the first whose `when` holds). `gap`: a picture of the empty gateway, if you have one (without it the gap is darkened).
- The gesture is a push, held: press on the gate, push toward the post (where the halves meet), and keep the finger there. How far it has been pushed is how hard the reader leans, so there is nothing to scrub; a press alone only braces it, and loses to the thunder. Each gust shoves back: a short track from the finger toward the post shows the push, and its end turns red where the gust has knocked it back. Push further, or ride it out. Space held leans in; a tap is one shove.
- The last gust is the thunder: a flash and a shake as well as the sound, so it reads with the sound off.

**`lift`**: the visible option is "it is up"; the hidden one is "it drops".

```json
"post": { "art": "post-path", "thing": "post-down", "thingBox": [9.4, 38.2, 90.8, 60.2], "turn": -90, "pivot": [59, 66], "hole": [42, 44, 76, 78],
  "rim": 77.5, "sink": 8, "length": 54, "from": 78, "target": "Stand it here", "start": "Lift",
  "intro": "The post is down. Swing it up and stand it in its hole." }
```

- `thing`: the thing alone, standing upright on flat paper; `thingBox`: the part of that picture it stands in. `pivot`: where its foot goes; `length`: how tall it stands (percent of the picture's height); `from`: the angle it lies at.
- `turn`: 90 or -90, for a thing painted lying on its side (a whole post fits a wide picture that way): it is stood up by a quarter turn, -90 putting its left end at the foot. It is drawn as wide for its height as its own picture shows it; `aspect` overrides that.
- `intro`: one plain line said first ("The post is down. Swing it up and stand it in its hole."). While it shows, a ghost hand makes the swing once along the arc, and the clock stands still until the hand has finished or the reader has taken hold (UX rule M7).
- `aspect`: its width over its height as it should be drawn (a tall post packed into a wide picture comes out fat without it). `hole`: the hole in the place's picture, so all of it stays on screen. `sink`: how far it drops into the hole at the end; `rim`: the near edge of the hole (what goes below it is hidden). `target`: the words on the line.
- What the reader sees: the thing lying with its foot at its hole, a dashed line (with its own outline) where it has to stand, and a dotted arc from where it lies up to the line. They take hold of it and swing it up; a plain drag up anywhere else raises it too.
- It is heavy, and smooth: it follows the hand as fast as a heavy thing can and no faster, eased every frame, never in steps. Held still it stays; let go, it sinks back slowly. At the line it stands, then drops into its hole with a thud, and the words say it is in. Out of time with no hand on it, it falls back and the words say so. The check stands it up with one swing of a finger, and with a mouse dragged straight up in a half-width window in three strokes or fewer.

**A find**: spots in the chapter's `spots.json` with `"need": true`, on the screen's picture, and `# find:Find the three signs. Touch each one.` on that screen. Continue shows only once every one is found. No timer. A spot's `when` lets one place say different things on different roads; give those spots the same neutral `"as"` (`"paws"` for `paws-bo` and `paws-fox`), so an agent in the seat is not told by the name what touching it will say. Where filling the screen would crop a sign away or put it under the words (a half-width window, a wide screen), the whole picture is shown in the room above the words, so every sign is on its thing and in reach.

**`layers`**: see `story-format.md`.

## What the checks hold

| Check | What it proves |
|---|---|
| `check` games | Each game has what it needs (the game says what is missing); the rules above |
| `check` reading | Every game against the clock leaves a reader time to act |
| `check` walk | Every outcome of every game is reached on some road |
| `check --browser` small games | Each newer game played with a real finger, the mouse and the keyboard: what is started finishes, a tap on the words resets nothing, nothing can be done twice, a full-screen game opens only on its button, the result is the one the data gives. On the picture: a ring and an ask line; the whistle's picture answers half way and at the top; the gate's thunder flashes and shakes; the post sinks back when the finger stops; a find cannot be read past; every animal of a round-up is on screen at 320 px |
