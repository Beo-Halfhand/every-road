# Every Road

A story engine. It turns your own story into a choice game that plays in a phone's browser: chapters, choices that change hidden values and later words, choices that carry from one chapter to the next, a choice map at the end of each chapter, save slots, reading time before every countdown, pictures and sound. You write the story; the engine plays it, and its checks prove that the story does what you planned.

**Status: dev version (0.0.x), in development.** Ready for an outside author to try and to build a first story on; not the 0.1 release yet, so things may still change between versions (each one is listed in [CHANGELOG.md](CHANGELOG.md)). The engine, its one command, the fast checks and the browser checks, the art and sound pipelines, the link card, the preview deploy and promote, theme settings and the default UX rules are here, with a bare chapter to start from, a two-chapter test story, and a sample story, [Storm Night](stories/storm-night/). The skill that walks an author and their AI through a whole story, with an author's guide, is `story-engine`, in [`skill/story-engine/`](skill/story-engine/).

**New here and writing your own story?** Read [NEW-AUTHOR.md](NEW-AUTHOR.md) first (one page, for the person). Then give your AI this README and [`skill/story-engine/`](skill/story-engine/).

## Your first story, in one sitting

You need **Node 20 or newer** (`node --version`) and **git**. Nothing else: no account, no model, no pictures of your own yet. Every command here runs on your own machine, and none of them sends your story anywhere.

By the end you have a one-chapter story with **two scenes**, each with a choice, that passes every fast check and plays in your browser.

### 1. Make a story

Use your own title in place of `"My Story"` if you have one (it is `title` in `story.config.json`, changed any time).

**If you cloned the engine** (the way [NEW-AUTHOR.md](NEW-AUTHOR.md) does: a folder with `every-road/` in it), work from that folder. The story uses the copy you already have, and nothing is fetched from GitHub again:

```sh
cd every-road && npm install && cd ..
node every-road/bin/every-road.mjs init my-story --title "My Story" --engine file:../every-road
cd my-story && git init && npm install
```

`npm install` inside `every-road/` only adds its `node_modules/` folder, which git ignores: that is not editing the engine, and `git status` there stays clean. `--engine file:../every-road` means "the engine is in the folder next to this story": keep the two folders side by side. To move to a newer engine later: `cd every-road && git fetch --tags && git checkout v<new version> && npm install`.

**Without a clone,** one command fetches this version from GitHub and pins the story to it:

```sh
npx --yes github:Beo-Halfhand/every-road#v0.0.33 init my-story --title "My Story"
cd my-story && git init && npm install
```

Either way, `npm install` may warn that esbuild's install script is "not yet covered by allowScripts", or that some packages look for funding. Leave both: the build works. `init` keeps `BIBLE.md`, `bible/` and `plans/` out of git; leave that as it is unless you know the story's repo stays private (`init --notes-in-git`).

You get one bare chapter: one scene, two screens and one choice, with a placeholder picture. The files you will touch:

| File | What is in it |
|---|---|
| `content/ch1/story.ink` | the words, the choices, the values (Ink, with `# ...` tags) |
| `content/ch1/chapter.json` | the chapter's shape: its scenes, its choice points, the beat every road passes |
| `content/shared/recap-ch1.json` | the end card's sentences, picked by what the reader chose |
| `public/art/manifest.json` | the art list: every picture a screen can name |

### 2. Check it as it comes

```sh
npx every-road record --because "first record"
npx every-road check
```

`record` writes down what every road through the chapter says, so a later change that alters it by accident is caught. It prints one line, `| 2026-12-05 | ch1 | 2 | - | first record |`: the date, the chapter, how many roads it recorded, how many of the roads recorded before came out different (`-` the first time), and your reason. `check` runs the fast checks. A new story ends with:

```
every-road check: all 20 passed
```

with two warnings, both expected: **plans** (`ch1: no plan`: nothing is wrong; this first sitting is a try-out, and a real chapter gets a plan the author signs first, see the author's guide) and **release ready** (`DRAFT ART`: the placeholder picture; fine until you make the chapter public). A warning never fails a check. (A story with `"demo": true` or the kids edition runs one more check, so 21.)

### 3. Make the first scene yours

Open `content/ch1/story.ink`. Under `=== start ===` there is a knock at a door. Replace the question line, the two options and what follows each with your own (in your own premise, if you have one), and keep the tags (the `# ...` parts) as they are:

```ink
A dog is barking at the gate. It will not stop. # ask:What do you do? # point:door
+ [Go and look # id:open]
    ~ answer = "open"
    You go out. The gate is open, and the dog is gone.
+ [Call it in # id:wait]
    ~ answer = "wait"
    You call. The dog runs in, wet, and lies down by the fire.
```

Keep these as they are for now, or change each in both places together:

- the line `- The wind finds the gap under the door, and the candle goes out.`: `chapter.json` names it (its `beats`, `"anchor": "the candle goes out"`) as the beat every road passes;
- the ids `door`, `open`, `wait`: `chapter.json` lists the point `door` and its `"road": "open"`;
- the value `answer` and `"open"`: the end card (`content/shared/recap-ch1.json`) picks its sentence with them;
- the picture `# bg:door`: the art list's `bg.door` (step 4 shows how a new picture name gets its card).

The starter's other words are only words, safe to change at any time: in `chapter.json`, the chapter's `"title"` ("The Door"), each scene's `"title"`, each point's `"title"`, and the end card's `"end"` (`"title"`, `"kicker"`, `"hint"`); in `recap-ch1.json`, each section's `"label"` and `"text"`.

Then `npx every-road record --because "my first scene"` and `npx every-road check`: `all 20 passed` again.

### 4. Add a second scene

A scene is a place and a time with its own picture. It takes three things: the words in the Ink, two entries in `chapter.json`, and a picture.

**The words.** In `content/ch1/story.ink`, put the new scene between the candle line and `- # end`. Its first line is tags only: `scene:` names it, `bg:` names its picture, `ctx:` is the place-and-time line.

```ink
- The wind finds the gap under the door, and the candle goes out.
# scene:scene2 # bg:hall # ctx:The hall. Later.
Something moves at the top of the stairs. # ask:What now? # point:stairs
+ [Go up # id:up]
    You climb. A cat looks down at you, and yawns.
+ [Light the candle # id:light]
    The match flares. The stairs are empty.
- The house is quiet again.
- # end
```

**The shape.** In `content/ch1/chapter.json`, add the scene to `"scenes"` and its choice point to `"points"`, so both lists read:

```json
"scenes": [
 { "id": "scene1", "title": "The door" },
 { "id": "scene2", "title": "The hall" }
],
"points": [
 { "id": "door", "scene": "scene1", "kind": "choice", "title": "The knock", "road": "open" },
 { "id": "stairs", "scene": "scene2", "kind": "choice", "title": "The stairs", "road": "up" }
],
```

`road` is the option you think of as the story's own; the other is still played and checked. Keep each JSON file valid: a comma between entries, none after the last.

**The picture.** `bg:hall` names a picture called `hall` (in the art list, `bg.hall`). Make a placeholder card for it:

```sh
npx every-road art placeholders
```

It writes `public/art/bg-hall.svg` and adds `bg.hall` to `public/art/manifest.json`. (To reuse the first picture instead, write `# bg:door` and skip this.) Your own picture comes later: see [Pictures](#pictures).

**Record and check.** The roads have changed on purpose, so record them again first:

```sh
npx every-road record --because "a second scene"
npx every-road check
```

Expect `every-road check: all 20 passed`, the same two warnings, and `DRAFT ART: bg.door …, bg.hall …` under release ready. `record` says `4 | 2 of 2`: four roads now (two choices, two options each), and both roads recorded before changed, as they should. `npx every-road show 1·2` lists the new scene's screens, along the story's own road (each point's `road` option; `print --picks` shows the others):

```
1·2 · The hall
  1·2·1    passage          8 words  Something moves at the top of the stairs.
  1·2·1    plain choice   What now?
  1·2·2    passage         10 words  You climb. A cat looks down at you, and yawns.
  1·2·3    passage          5 words  The house is quiet again.
```

A screen ID is chapter · scene · screen: `1·1·n` is the first scene, `1·2·n` the second. Plain dots work too: `npx every-road show 1.2`. `npx every-road print` prints one whole run as plain text; `npx every-road print --picks wait,light` prints the run with those options picked.

**Make the second choice count (optional).** As written, the second choice changes only the next line. To have the story remember it, give it a value, let a later line read it, and add it to the end card:

1. At the top of `story.ink`, under `VAR answer = ""`, add `VAR stairs = ""`.
2. Under each option, set it, the way the first scene sets `answer`:
   ```ink
   + [Go up # id:up]
       ~ stairs = "up"
       You climb. A cat looks down at you, and yawns.
   + [Light the candle # id:light]
       ~ stairs = "light"
       The match flares. The stairs are empty.
   - The house is quiet again. {stairs == "up": The cat follows you down.|Nothing follows you.}
   ```
   `{value == "x": these words|or these}` is Ink's way to change words with a value.
3. In `content/shared/recap-ch1.json`, add a section after the first one in `"sections"` (a comma between the two):
   ```json
   {
    "label": "The stairs",
    "lines": [
     { "when": { "flag": "stairs", "is": "up" }, "text": "You went up, and met the cat." },
     { "text": "You lit the candle, and saw nothing." }
    ]
   }
   ```
4. `npx every-road record --because "the stairs choice counts"`, then `npx every-road check`: `all 20 passed`, the same two warnings. A value that nothing reads (no `{…}` line, no end-card line) is a third warning under **values**: `"stairs" is set but never read`.

**If `check` fails,** it names the check and the reason. The ones a second scene can hit:

| It says | What to do |
|---|---|
| `choice point "stairs" is not declared in ch1/chapter.json` | add the point to `"points"` |
| `point "stairs" is in scene "scene2", which is not in its scenes` | add the scene to `"scenes"` |
| `picture "hall" is named but is not in the art list (bg.hall)` | `npx every-road art placeholders` (or put your own picture in, below) |
| `scene "scene2" opens on a screen that names no picture` | give the scene's first line a `# bg:` tag |
| `transcripts`: `recorded paths came out different` | you changed the words on purpose: `npx every-road record --because "<why>"` |
| `endcard`: a sentence `is never shown on any road` | a value or option the end card reads was renamed; change `content/shared/recap-ch1.json` to match |
| `beats`: a beat is missing | the beat line in the Ink and its `anchor` in `chapter.json` no longer match |

### 5. Play it

```sh
npx every-road dev
```

It runs until you stop it. (An AI running it for you: start it in the background, or ask the author to run it in their own terminal, in `my-story/`, and give them the address.) Open `http://127.0.0.1:8790/` in your browser (another port: `npx every-road dev --port 8795`). It opens in **dev mode**: the dev bar at the foot of the screen shows each screen's ID (`1·1·1`, then `1·2·1` in the second scene), Back, a Test map and a Journal. Add `?dev=0` to the address to see it as a reader will. Play both scenes, both ways. `Ctrl+C` stops it. That is a story.

An AI working for you can prove the first part (`check` passes, and the address answers: `curl -sI http://127.0.0.1:8790/` says `200 OK`); the playing is yours to do.

**Keep it.** When `check` passes, commit: `git add -A && git commit -m "first story"`. (If git answers "Please tell me who you are", it needs a name for your commits once: `git config --global user.name "<a name>"` and `git config --global user.email "<an email>"`; any name you like.) Commit again after each change that passes and after every `record`. Git keeps every version on your machine; nothing is uploaded unless you push it somewhere yourself.

### Next

- `npx every-road check --browser` runs the slow checks in a real browser (once: `npx playwright install --only-shell chromium`).
- To plan a whole story with your AI, start with the author's guide, [`skill/story-engine/references/AUTHORS-GUIDE.md`](skill/story-engine/references/AUTHORS-GUIDE.md), and the skill's steps in [`skill/story-engine/SKILL.md`](skill/story-engine/SKILL.md).
- A link you can send someone: `npx every-road deploy` puts a preview on your own free Cloudflare account (below). Until you do, nothing leaves your machine.

Everything below is the reference.

## Start

```sh
npx --yes github:Beo-Halfhand/every-road#v0.0.33 init my-story --title "My Story"
cd my-story && git init && npm install
npx every-road record --because "first record"
npx every-road check
npx every-road dev                                  # http://127.0.0.1:8790/  (opens in dev; the reader's view: ?dev=0)
npx every-road check --browser                      # the slow checks, in a real browser
npm install --save-dev wrangler                     # once, in the story: deploy uses the story's own wrangler
npx wrangler login                                  # you log in to Cloudflare yourself, once
npx every-road deploy                               # your preview address (unlisted, not locked)
```

A story is pinned to one version of the engine in its own `package.json` (`"every-road": "github:Beo-Halfhand/every-road#v0.0.33"`). The engine is never edited from inside a story.

**The engine from a copy on your machine.** With a clone of this repo (`git clone https://github.com/Beo-Halfhand/every-road.git`, then `npm install` inside it), `node every-road/bin/every-road.mjs init my-story --title "My Story" --engine file:../every-road` (run from the folder that holds the clone) makes a story that uses that copy instead of a tagged version: for working offline, or trying an engine change. Everything else is the same.

## The one command

| Command | What it does |
|---|---|
| `init [dir] [--id] [--title] [--notes-in-git] [--engine <spec>]` | A new story: one bare chapter (two screens, one choice), a placeholder picture, the default UX rules, every switch off. `bible/` and `plans/` are git-ignored unless `--notes-in-git`. `--engine` sets the engine the story pins (default: this version's GitHub tag; `file:<path>` for a local copy) |
| `build [--public]` | Compiles every chapter and builds the site into `dist/`. `--public` compiles the dev sandbox out |
| `dev [--port 8790]` | Builds, then serves `dist/` on this machine. It opens in dev mode; `?dev=0` is the reader's view |
| `check [--paths 2000]` | Every check below, in order |
| `show <screen ID> [--json]` | One screen by the ID the dev sandbox shows (`2·1·4`: chapter · scene · screen): its words, its kind, its settings, and what carries from it. `show 2·1` lists every screen of a scene. See below |
| `walk [--paths 2000]` | Only the walk |
| `print [--ch ch1] [--picks a,b,c] [--seed n] [--touch] [--values]` | One whole run as plain text, to read: the author's own road, the picks named, or a random road |
| `check --browser [--quick]` | The slow checks in a real browser (below) |
| `check --browser --only scroll,fit` | Part of them while you work on one thing. It says it is a partial run; a release needs the whole run |
| `record --because "<why>"` | Records the transcripts again after a deliberate change, logs why in `fixtures/RECORDS.md`, and freezes the ids of every live chapter |
| `art <step>` | Pictures: `render`, `sheet`, `pick`, `reroll`, `pack`, `placeholders`, `status` (below) |
| `card [--ch] [--scene] [--at]` | The link card, 1200x630, from a real choice screen; the pages carry its address with a hash |
| `deploy [--dry-run]` | Builds and deploys the **preview** Worker (`<game>-preview`): every chapter, the dev sandbox, not indexed. Unlisted, not locked: anyone with the address can play every chapter, and the name can be guessed from the public one. The first deploy writes the address into `sites.preview` |
| `promote <ch> [--note]` | Makes a chapter live: every check, then the words you type at the terminal (`promote ch1`), then the chapter is marked live, its ids frozen, the What's new line written, and the public build (live chapters only, no sandbox, indexable) deployed to the public Worker (`<game>`) |
| `play [--new] [--pick <n>]` | The story a screen at a time, through the agent door, as a reader sees it: each call shows the words up to the next choice, with screen IDs, and numbers what can be done. For an agent that plays, and for a cold reviewer who must not read the files |
| `mcp [--base <url>] [--code ABC-234 --as <name>] [--seat <file>]` | The story's agent door as an MCP server over stdio, for tool agents: look, say, suggest, act, point, map, leave, pair, read. The seat is kept in a file (mode 600). See [`docs/SEAT-API.md`](docs/SEAT-API.md) |
| `narrate --samples` · `narrate --voice <id> --chapter <ch>` · `--list` · `--dry` | The narration: the sample page's screens in every sample voice, or a whole chapter in one voice, recorded on this machine (Kokoro-82M; needs `EVERY_ROAD_TTS_PYTHON`). See [`docs/NARRATION.md`](docs/NARRATION.md) |
| `log [show]` · `log sound <bed> …` · `log pick\|reject <kind> <key> <take>` | The generation log (below) |
| `compare <a.json> <b.json>` | Two copied choice maps ("Copy my map" on the map page): where the two runs parted, and what each never saw |

## A story's folder

```
story.config.json        title, credit, narrator, chapters (preview or live), features, theme, agents, chain, runs
BIBLE.md                 one page, read first: folder laws, logline, world, engine, tone, palette, never, cast, chapters, the premise test
cast/<id>/passport.md    one per character look: the words pasted into every picture of them, and one fixed flaw
generations.jsonl        every picture and sound made, what made it, and the verdict on each
bible/UX-RULES.md        the rules every chapter keeps (a copy of the engine's rules/UX-RULES.md, yours to change)
theme.css                optional: anything the theme settings do not cover
content/ch1/story.ink    the words, the branches, the values (Ink)
content/ch1/chapter.json title, scenes, choice points, beats, reads, end card
content/ch1/spots.json   optional: things on a picture that can be touched
content/shared/          recap-<chapter>.json, portraits.json, sounds.json, changes.json, news.json (What's new)
content/archive/         every compiled chapter by hash, so any old save can be re-checked
art/recipes.json         one recipe per picture; art/render/, art/rejected/, art/rolls.log, art/picks.json
public/art/              manifest.json and the pictures (written by every-road art pack)
public/sound/            recorded beds and sources.json (where each came from, its licence, the date checked)
fixtures/                recorded transcripts, frozen ids of live chapters
```

### Tags in the Ink

| Tag | Meaning |
|---|---|
| `# scene:scene2` | A scene starts here. Every screen says where it is |
| `# bg:landing` · `# cue:landing` · `# hit:landing` | The picture; a cue changes it partway down a screen; a hit also lands an impact |
| `# ctx:The landing. Dusk.` | The place-and-time line |
| `# portrait:odalys` | Who is on screen. Which picture they wear comes from the run (`portraits.json`) |
| `# fx:<kind>` | A sound kind (`hum`, `chord`, `silence`, or a kind from `sounds.json`), an effect (`shake`, `tremor`, `flicker`) or `particles-low/mid/high/gold` |
| `# sfx:<name>` | A short sound, made by the engine (`tick`, `pick`, `beat`, `chime`, `snap`, `thud`, `hoof`, `miss`, `twang`, `gust`, `impact`, `rumble`, `thunder`, `latch`, `chain`, `squelch`, `ting`, `flurry`, `dawn`, `drip`), or one of the story's own cues (a short recording, `sounds.json` `"cues"`) |
| `# sky:<name>` | Weather and light over the picture, until a later screen changes it: `dusk`, `dusk-late`, `rain`, `storm`, `storm-heavy`, `lantern`, `lantern-low`, `first-light`, `morning`, `mist`, `gold`, `day`, `off` (rule A9) |
| `# ask:What goes over the side? # point:lighten` | On the question line: the question, and the choice point's id |
| `+ [Her case # id:case]` | An option and its id. `# hidden` marks what a countdown falls to |
| `# timed:8` · `# hold:2.4` · `# grip:1.5` · `# game:dice` | Small games (below): a countdown in seconds; press and hold; keep hold; a game by name (`trace`, `dice`, `runes`, `layers`, `gather`) |
| `# mood:memory` · `# mood:off` | Turn sound layers up and down with long crossfades (`sounds.json` `moods`); `off` gives the sound back to the scene. For told stories and flashbacks |
| `# bed:<kind>` · `# bed:back` | Change the bed mid-scene with a long crossfade; `back` returns to the scene's own |
| `# payoff:rope` · `# payoffat:2` | Demo mode: this screen is where a carried value pays off (a value the chapter `reads`). The note sits above the first paragraph, or the one `payoffat` names. Two carries on one screen: `# payoff:pushed,asked` (a note above the first paragraph and one above the second, or `# payoffat:1,3`) |
| `# end` | The chapter's end card |
| `¶` · `◆` · `@Name:` · `^key` | New paragraph · a consequence note · a spoken paragraph (the name may be several words) · switch portrait |

**Carries.** A later chapter declares a value with the same name as one an earlier chapter set, and the engine hands it over. The earlier chapter is never edited. List what a chapter reads in its `chapter.json` (`"reads": [{ "value": "dropped", "from": "ch1:lighten", "scenes": ["scene2"] }]`) and the carries check proves the words change with it.

## The checks

| Check | Fails when |
|---|---|
| build | the config makes no sense, a chapter does not compile, or a declared choice point is never reached |
| walk | thousands of random runs, played by an agent through the agent door (below) with the pace floor on, find more than `rules.maxIdle` screens in a row with nothing to do, a choice with no question, a countdown that cannot be waited out, a hidden value in what an agent sees, markup or a space before punctuation on a screen, an option or spot nobody can reach, or a log that does not fold back into the story's own values |
| transcripts | any recorded path comes out different from its recording, in what its screens show or what its spots say |
| plans | (warning) a chapter has no `plans/<id>.md`, or the plan has no line `Signed off: <name>, <date>` typed by the author. `promote` refuses such a chapter |
| beats | a beat listed in `chapter.json` is missing, or out of order, on any road |
| carries | a chapter reads a value but its words never change with it, or it does not declare the value, or nothing earlier sets it |
| choices | two options at a choice point leave the same values and say the same thing before the next choice |
| values | (warning) a value is set but nothing ever reads it |
| reading | a countdown or press-and-hold falls before a reader who reads everything first has time to act: the hold's length and half a second, or 2 s for a tap or a choice (rule R1). It also prints each one's wait, how long its bar is still, and when it falls |
| games | a small game is missing what it needs (a grip its window and fallback, a die its bands, three stones their faces, a trace its lines, a gather its bands). Warns when the same game comes twice in a row in a chapter, or a chapter brings in more than one new kind (a demo story is let off); `"rules": { "games": "strict" }` makes those fail |
| plain language | (a demo story only) never, unless `"plain": { "strict": true }`: it warns, by screen ID, on a sentence over `plain.maxSentenceWords` (18) and on hard words (three syllables or more, not a name, not on the engine's list of long words everyone knows, not in `plain.allow`). The whole list goes to `build/plain-language.txt` |
| generations | a served picture or a recorded bed does not trace to a take marked picked in `generations.jsonl`; a verdict has no take; a take does not say what made it; a picked reference picture was made again. Warns when a story with pictures or beds has no log yet |
| endcard | an end-card sentence can never be reached, or its condition names a value no chapter declares. Warns when a section can come up empty or a sentence has a digit in it |
| frozen | a live chapter's choice point, option or value has been renamed or removed (saves stand on them) |
| lists | a picture a screen names is not in the art list or not on disk, a scene opens with no picture, a sound kind or short sound does not exist, or a recorded bed has no source row |
| forbidden | a served file matches `EVERY_ROAD_FORBIDDEN` (a pattern you keep outside the repo), or holds three whole lines (or one long one) from `bible/` or `plans/`. One short line is a warning |
| words on screen | a question, option or screen holds placeholder words (TODO, lorem ipsum, "Option 2"), or one of the story's `rules.neverWords`. Warns on more than `rules.maxSameBg` (4) screens in a row on one picture, and on a shake or tremor with no sound on its screen |
| narration | a paragraph a player can see on any road has no clip (where the story is read aloud) |
| canon colours | (a story with `art/colours.json`) a person's hair, eyes or skin in a picture is outside their picked tone, or a picture in the art list does not say who in it shows a picked colour |
| pictures | a background is nearly flat (a blank render), or a pale border runs down its side |
| release ready | a live chapter shows a stand-in picture or sound (all stand-ins are listed, as DRAFT ART, on every run); the public build carries a file named for a chapter that is not live, a background picture only such a chapter shows, or a piece of its words (known limits of the dev version: it does not yet catch every picture, sound or note a hidden chapter names outside its Ink, and a public build still carries every earlier compiled draft of a live chapter; look through `dist-public/` before a promote); card.json's count of playable chapters is not the build's, or its share link is not the card's own; a screen ID is in a card, a page title or a description |

`promote` also refuses a chapter that still shows a stand-in, and a story folder with changes that are not committed, and prints the link to post for the release (a fresh one each time: X keeps a page's card for days).

## The Author's Playbook

What building whole games on this engine taught, as checks where a machine can hold it and as lines in [docs/PLAYBOOK.md](docs/PLAYBOOK.md) where it is judgement. [LESSONS.md](LESSONS.md) is the running list: each lesson, where it came from, and the check or the playbook line that holds it. Read the playbook before a new story's first chapter, and add to LESSONS.md the day something is learned.

## The browser checks

**No check plays out loud.** Every browser the checks, the tests and the tools open goes through `launch()` in `lib/browser.mjs`, which silences every page in both engines: Chromium runs with `--mute-audio`, and an init script on every context sends Web Audio's last connection (into the speakers) through a node at zero gain and mutes every `<audio>` as it plays. The page's sound still runs in full, so the meters read the same levels and clips end when they end; only the speakers get nothing. `check --browser` refuses to start if a page is not under that lock. A new check or tool must open its browser with `launch()` (never `chromium.launch()` or `webkit.launch()` directly) and must not take the lock off. (Added 2026-11-17, after a check's narration was heard in the earbuds of the person at the machine.)

`every-road check --browser` builds the preview and plays it in a real browser (Playwright's Chromium) at a phone and a desktop size. The states are real saves the engine makes; pictures of each go into `build/browser/`. Each check holds a rule from `bible/UX-RULES.md`.

| Check | Fails when |
|---|---|
| reading time (R1) | a countdown starts moving before half the reading time, turns urgent before the reading time is up, or runs out early |
| text stays put (R4) | the text above a choice changes size or contrast while the choice is up |
| every moment against the clock, real input (R9 R10 R11) | a press-and-hold or countdown, played with real input (a finger through the browser's own touch pipeline with the phone's CPU slowed 4x, the mouse, the keyboard) by readers who read slowly, tap the words, skim, or arrive from two screens back: its option is not on screen within 600 ms of its passage starting, the countdown starts more than once or its bar fills again, a tap on the words does anything but finish them, the meter does not move within 150 ms of a press, or the held or tapped option is not taken. Also when letting go short after time is up does not take the fallback, or a tap that is down as time runs out is lost |
| continue, art, first choice, reload | Continue is not a big button, a tap on the picture moves the story on, the first choice takes more than 30 s at typewriter pace, or a reload does not come back to the same screen |
| chapters, start over, side trip, save slots | a new player sees anything but Chapter 1 to play; Start over wipes without asking; a side trip touches the saved run; slots do not keep two runs apart, or clearing one takes one press |
| narrator card (W5) | a change of narrator does not open on a card that names them |
| choice map (W4) | Back to the story is missing or under 44 px, the picks are not lit, or a chapter the run has not reached is not locked |
| sound beds (A4 A7 A8) | a recording is fetched before the first tap or with sound off, or a scene's sound kind does not play its recorded bed. A screen's mood does not set each layer to its level (a layer at 0 must keep running), or a mid-scene bed change does not play its kind's beds |
| small games (M4 M5) | one of the newer small games (keep hold, the die, three stones, trace, gather, whistle, tug, lift, and a find), played with a real finger, the mouse and the keyboard, does not finish what was started, is reset by a tap on the words, can be done twice, opens over the words by itself, gives a result the story's data does not, or splits a word. On the picture: there is no amber ring or ask line; no ghost hand after 3 s; the whistle's picture does not answer; a whistle let go low ends the game; the gate's thunder does not flash and shake (it must read with the sound off); the post does not sink back when the finger stops; a tap on the words reads past a find, or a found thing's line is not on it; an animal of a round-up is off the screen at 320 px or comes in unlit |
| dev mode stays on | on a preview build: the dev bar goes after Back, a reload, a resume, the plain address, the make page and back, a new tab, or Continue into the next chapter; or Back is dead after a reload |
| the reader's sound: first tap, mute, volume (A10 A11) | an audio context exists or a sound file is fetched before the first tap (also on a page that goes into the story by itself, `?go=story`); the mute button does not turn the sound off in one tap, or a reload does not keep that and the volume; with sound off a file is fetched or a stir waits; with sound on a scene's stirs are not waiting |
| weather and light (A9) | a `sky:` state the story names never shows on its screen, or shows the wrong rain, glow, light or tint; the layer runs outside the picture or can take a tap; lightning is more than one soft flash at a time; with motion reduced there is rain or a flash |
| narration | where a story has a recorded voice: the voice does not start within 2.5 s of a screen, the words do not come in with it, the music does not step back while it speaks (the voice must lead it by 12 dB) or come back after, moving on does not stop the old line at once, reduced motion does not put the words up at once and still read them, Settings lacks Narration, Voice volume or Music volume or offers "all at once", the device does not keep them, sound off leaves the voice on, or a seated agent's observe does not say when a line is being read aloud (or the voice moves the run on) |
| the picture answers a hold (M6) | a hold or keep-hold with a `"ring"`: a press on the ring is not the hold; the picture does not push in while held or ease back when let go; a keep-hold shows a bar, does not tremble, does not flinch and take the let-go option at once when let go, or takes a finger's bounce for a let-go; with motion reduced the picture moves |
| every screen fits at 360, 768, 1280 and 1920 px (L1) | on any screen of any chapter, played through on two roads (every passage, every choice, every game on the picture once opened, every end card), a word is split in the middle, text runs out of its box or is cut off, or the page scrolls sideways |
| the live seat | where a story turns outside agents on, with a scripted agent beside a real page. **A chat agent (0.0.24):** a quiet agent's window does not say it is still seated and when it was last heard, a nudge or a question does not wait for it, an out-of-date answer about the held run makes the screen re-play itself, a seat that left or was let go does not say why in Settings, or the old key is not told why. **Co-op:** the seat sheet does not offer exactly Co-op and Agent drives; an agent waiting on `observe` is not woken within 1 s of the person's Continue, or of a Nudge; a line it says does not show in its window; a thing it points at does not pulse; at a choice the window does not say "<name> is thinking…", or a countdown runs while it does; its advice shows without the options, or over words still coming; a question typed in the window does not reach it; after dev Back, the agent's view is not the person's screen at every step, or the log does not show the step back; the window lies over anything (the story panel, the buttons, a thing to touch, the dev bar) or does not fit its words at 320, 390, 800, 1040 or 1440 px; Take the seat back leaves its key working. **The clock:** the agent is not told how long is left. **Agent drives:** the person's screen does not follow the agent's moves |
| no clock before its targets (R13) | a game on the picture starts its clock before its picture is in or its things are drawn (the picture is held back several seconds to see), or less than its lead after them; a round-up's first lit marker is small, has no dark edge, or is off the screen; a countdown under a passage starts before its options are up |
| text holds still (R12) | at a choice with no clock (a plain one, a die, three stones, a full-screen game's button), watched frame by frame at 390 and 320 px with the words coming at each text speed: the choice's room is not held from before the first word, or the passage or the panel moves by half a pixel while the words come or when the choice shows; or the typewriter is off its own pace |
| pages scroll (L5) | a page that is not the game (the choice map, What changed, `make/`, the audition) does not scroll to its last line under a real finger or a real wheel at 320, 390 or 1440 px, or scrolls sideways; or the game page itself scrolls |
| fit at nine widths (L1) | a word splits mid-word, text overflows or is cut off, or the page scrolls sideways, at 320 to 1920 px, in any state or page |
| sheets fit and are reachable (L6) | Settings, the chapter list or the save slots is taller than the window and cut off (its top, its bottom or its way out off the screen), cannot scroll, or has a control a finger cannot reach, at 360x740, 740x360, 390x844, 844x390, 430x932, 932x430, 768x1024, 1024x768, 1024x1366, 1366x1024, 1440x900, 1440x1800 or 800x700 |
| overlap (L3) | two things are drawn on top of each other, in any state, or anywhere on several whole play-throughs at five screen sizes |
| demo mode (D1 to D5) | where a story turns it on: the pill is missing, cut off or covering anything on the title, a line, a choice, a narrator's chapter or an end card, at any of nine widths; a carry or small-game note is missing, says other words, is not above the question, is cut off or covers anything; a real tap on its × does not hide it, moves an option or moves the story on; the payoff note is not above its paragraph while the words are still coming; Your roads or Now make yours is missing or in the wrong place; a reader playing through never meets one of each note; or Hide in Settings leaves a note up or is not remembered |
| carry notices (W7) | where a story turns them on: after a choice that carries, the notice does not come up with its line, is cut off, covers the words, a button, the narrator's corner or a face, or stays up, at any of nine widths |
| page errors | any, anywhere |

## The dev sandbox

**A preview opens in dev by default** (0.0.33, `"features": { "devDefault": true }`, the default): the plain address of the preview is the dev sandbox, with a chapter picker in the dev bar (each chapter's first screen). `?dev=0` shows the game as a player sees it, for that tab, until `?dev=1` or the tab closes. Set `devDefault` to `false` for the older rule below. A public build has none of it.

A preview build opened with `?dev=1` plays in its own save slot and never touches a real save. Once a page has opened with `?dev=1` it stays in dev mode whatever the address does afterwards: Back, Continue, a chapter change, a reload, back from the choice map or the make page, a new tab, a link with no `?dev=1`. It lasts twelve hours in that browser (refreshed on every dev page), until a page is opened with `?dev=0`. While it is on, `?dev=1` is kept in the address and on every way back to the game, and Back keeps its history through a reload. A public build has none of it (it is compiled out). At the foot of the screen is the dev bar:

| Tool | What it does |
|---|---|
| ◀ Back | One screen back, as often as you like, back to the screen you came in on. A choice already made is unmade. Backspace, ← and the browser's own Back do the same |
| The screen ID | `1·2·4`: chapter, scene, screen of that scene. A choice keeps the ID of the passage it sits under. `every-road show 1·2·4` prints that screen |
| Test map | Every scene, and every screen that needs input, with its ID and its kind (plain choice, timed choice, hold, tap, drag, touch). One tap opens that exact screen, on the story's own road; an input screen only another road reaches opens on a road that reaches it |
| Journal | Every choice in this run, with the screen it was made on. One tap opens that screen with everything before it as played; choose again from there |
| Flags | Every value the run holds, and the picks so far |
| Log | With the agent seat set up: the shared play log (every screen, every choice and who made it, what each of you said, the agent's advice, a step back, notes by screen ID), and a note for the screen you are on |
| The strip | After each pick, the values it set. At a press-and-hold: which input the page saw go down (pointer, touch, key), what let it go, and any press that landed somewhere other than the hold button |

To replay one small thing without restarting the chapter: Test map, its row, play it, Back, play it again. The Chapters screen also starts any chapter at any scene, with the earlier choices set as you like.

## Talking in screen IDs

`every-road show 1·2·5` prints one screen, so an author and their agent can talk about it without a screenshot:

```
1·2·5 · Chapter 1, The Last Crossing · Scene 2, Mid-river
kind: hold (under the passage below) · found on the story's own road

  You put the pole over the side, find gravel, and lean.

question (push, "The push"): Push her off. Press and hold.
  countdown: 7 s after the reading time · hold: 2.4 s, the first option · game: hold
  • Push [push]  ← the story's own road
      sets pushed = "pole"
  (if time runs out) Lose your footing [slip]
      sets pushed = "water"

carries: nothing (no later chapter reads what this sets)
```

Dots or spaces work too (`1.2.5`). `show 1·2` lists a whole scene, one line a screen; `--json` is for tools. A screen is found on the story's own road first; an input screen only another road reaches is found on a random road, and the output says so.

## Small games

Between the big choices a story gives the reader small things to do. Each is an ordinary choice underneath; what changes is what the reader's hand does. **Pick the game from the verb**: the hand does what the character does.

| Game | The character | The reader | On the question line |
|---|---|---|---|
| `timed` | decides in a hurry | picks before time runs out | `# timed:8` |
| `tap` | strikes, knocks, rings | one tap, in time | `# timed:6`, one visible option |
| `hold` | pushes, leans, hauls | presses and holds until it is done | `# hold:2.4 # timed:7` |
| `grip` | hangs on, holds the gate | presses and keeps hold until it is over | `# grip:1.5 # timed:6` |
| `trace` | cuts, ties, leads, steers | drags along a line (full screen) | `# game:trace` |
| `dice` | throws, chances it | flicks the die (a d12 with carved numbers when the story sets `"faces": 12`, or a cube with six pipped faces; it tumbles for a second and lands with its number toward the reader, "Rolled 9"); the number decides | `# game:dice` |
| `runes` | picks blind | takes one of three, face down; one glints; all three turn | `# game:runes` |
| `layers` | reads, sifts | drags down through bands (full screen) | `# game:layers` |
| `gather` | rounds up, catches | a short game of its own: taps moving things before time is up (full screen); or, with `"targets"`, taps the animals painted in the picture as each lifts its head | `# game:gather` |
| `whistle` | whistles, calls across | drags up on the picture: a real whistle rises with the finger | `# game:whistle # timed:8` |
| `tug` | holds the gate against the wind | presses on the gate (cut out of its picture), pushes toward the post and holds it there while each gust shoves back | `# game:tug # timed:7` |
| `lift` | lifts, heaves up | first one plain line (`"intro"`) and a hand that shows the swing once, with the clock held; then takes hold of it and swings it up to a line, where it stands and drops into its hole; let go and it sinks back | `# game:lift # timed:10` |
| a find | looks, searches | touches every glint on the picture before reading on | spots with `"need": true`, `# find:<ask>` |

**Played on the picture** (2026-11-15): `whistle`, `tug`, `lift`, a find, and `trace` (`"art"`) and `gather` (`"targets"`) with their picture data, are played on the scene's picture itself. Every one has an amber ring on the thing, an ask line that names the action, a ghost hand after 3 s, a tap that still does something, misses that are felt and never punished, and no clock until the picture is readable and its targets are drawn (UX rule R13: a round-up's clock does not move before a marker is lit, and a marker has a dark edge so it shows on any ground). A thing that moves is cut out of its own picture in the page (`engine/ui/scene-games.js`), so it needs no new art.

- `timed`, `tap` and `hold` are on in every story; the rest by name in `"content": { "minigames": [...] }`. Their data goes in `chapter.json` under `"games"`, by the point's id. `skill/story-engine/references/small-games.md` has each one's data.
- **The author's rules** (UX rules M1 to M3): pick the game from the verb; never the same game twice in a row; at most one new kind in a chapter (a demo story is let off). A point may say its verb (`"verb": "hang on"`).
- **Every game promises** (M4, M5): a started action always finishes; a tap on the words resets nothing; the reader has time to read first (a game against the clock waits out the reading time, one with no clock comes up when the words are out, a full-screen game opens only on its button).
- **A quiet beat** (0.0.33): a keep-hold on the picture (`grip` with a `"ring"`) whose letting go should not shake the screen (a child let go of, a hand that slips gently) takes `"soft": true` in its `"games"` data. Letting go glows the picture once, slowly; no jerk, no miss sound, one light buzz on a phone.
- **Settings stops the clock** (0.0.33): while Settings, or any sheet, is open over a countdown, a keep-hold or a full-screen game, its time stands still, and it goes on from where it was when the sheet closes.
- A throw of the die is the engine's, from the run and the moment: the same run throws the same number when it is played again, and an agent cannot choose it.
- `runes` is the three-stone pick from Runecast, a Shieldwall game by the same author.

## Carry notices

Optional, per story: `"features": { "carryNotices": true }`. When a choice that a later chapter reads is made, a short line in the interface's look comes up at the top of the picture ("This will be remembered.", from `carryNotice.line`), and goes by itself after `carryNotice.seconds` (4). A point in `chapter.json` may give its own line, or one per option: `"notice": { "case": "The river has her case." }`. It takes no taps and never covers the words, a button, the narrator's corner or a face: where there is no room clear of all of them, it is not shown. Rule W7; `check --browser` "carry notices" proves it at nine widths.

## Demo mode

For a story that also shows people the engine: `"features": { "demo": true }`. One switch, and a player who opens the link sees that it is a tool they could use (rules D1 to D5):

| Piece | Where | What it says |
|---|---|---|
| The pill | Top left on every screen (under the narrator's face in a chapter someone else tells; like Settings, not while a countdown runs) | "Build your own story ↗", to `demo.make` |
| The intro | One line under the title | `demo.intro` |
| A carry note | In the panel above the question, at a choice a later chapter reads, the first time | "Pay attention to this one. It changes the first scene of Chapter 2." (from `reads[].from` and `scenes`; a point's own `"demo"` line wins) |
| A small-game note | The same place, the first time each kind comes up. The first one of a run carries the author's rules; it uses the point's `"verb"` when it has one | "This is a small game: press and hold, because here you push. Authors match the game to the verb, never use one twice in a row, and add one new kind a chapter." Then: "A small game: throw the die, because here you chance it." |
| A payoff note | Above its paragraph on a `# payoff:<value>` screen | "From your Chapter 1 · The bar", then that chapter's recap sentence for what this run chose (a read's own `"payoff"` line wins: one line, or one per value) |
| Your roads | Each end card, above the recap | Every carry made in the chapter and where it lands; every carry that came back in it, by screen ID; a link to the choice map |
| Now make yours | The last chapter's end card | Three steps, and the pill's link |

Every note is in the layout from the first moment of its screen, so nothing moves when it shows. Its × hides it and keeps its room until the next screen. Each shows once a run. A player hides the notes and the cards from Settings ("Demo notes"); the device remembers. The pill and the intro stay. A note says a choice carries, never which option is better.

```json
"features": { "demo": true },
"demo": { "intro": "A story game made with Every Road. You can make one from your own story.", "pill": "Build your own story", "make": "make/" }
```

`make/` is a page the engine serves with the game: what the engine does, what to bring, how it goes. It carries no repo address. `make` can instead be a full `https://` address of your own. The link card is made without the pill or the notes. `check --browser` "demo mode" proves all of it at nine widths.

## Pictures

One pipeline whichever way a picture is made. `art/recipes.json` holds a style paragraph, a constants line for each person, and one recipe per picture: its key, size, seed (`roll`) and subject. A variant (`from` and `steps`) is made from another picture with no render; with `"raw": true` it is made from that picture's render as it came, before its fixes (two crops of one tall render). Hand fixes (`fix`: crop, light, tint, vignette, flip, paint over) are steps in the recipe, so a re-render gets them again.

```sh
every-road art render                     # the local model: FLUX.1-schnell via mflux (an Apple-silicon Mac, 20 GB+ free memory), 8-bit, one at a time
every-road art sheet                      # art/sheet.html: every picture beside the words it goes with
every-road art reroll bg-landing --why "the lamp is on the wrong side"
every-road art pick --all                 # or: every-road art pick bg-landing portrait-wren
every-road art pack                       # picked pictures, with their fixes, to public/art/*.webp and manifest.json
```

**Your own pictures** (drawings, photographs, art you made or commissioned; no model and no special machine needed). A picture a screen names as `# bg:hall` has the key `bg-hall`:

1. Give it a recipe in `art/recipes.json` (the file can be this small; `subject` and `alt` are plain words for what is in it, and `alt` is what an agent is told):
   ```json
   { "style": "My own drawings.",
     "items": [ { "key": "bg-hall", "kind": "bg", "size": [1280, 800], "roll": 1, "subject": "the hall at night, stairs going up", "alt": "A dark hall with stairs going up." } ] }
   ```
2. Put the picture in `art/render/` as `bg-hall.png` or `bg-hall.jpg` (a wide one; it is packed to 1280x800, and `"pos"` says which part a phone keeps). Skip `render`.
3. `npx every-road art pick bg-hall`, then `npx every-road art pack`. The pick logs it in `generations.jsonl` as your own picture, and the pack replaces the placeholder card in `public/art/`.
4. `npx every-road check`: the placeholder is gone from the DRAFT ART line.

Until a picture exists, `art placeholders` makes a named card for it: for every recipe and every picture the story names, so it works before any recipe is written. `"pos"` in a recipe says which part of a wide picture a phone keeps. Packing needs `sharp` (an optional dependency).

**Passports.** A character's look lives in one file, `cast/<id>/passport.md`, with a `Prompt:` line (pasted word for word into every prompt for a picture whose recipe names them in `"people"`), a `Flaw:` line (one fixed detail, part of the prompt, that shows drift at a glance: the contact sheet asks it under every picture of them) and an optional `Reference:` (the picture that fixes the look). A new look is a new passport (`cast/bo@mud/`). Once a reference is picked it is never rendered again: `reroll` refuses it. A person may have a passport or a constants line in `recipes.json`, never both.

**The generation log.** `generations.jsonl` at the story's root has a line for every picture rendered (its key, roll, the whole prompt, a hash of it, the tool, the seconds) and every sound made (`every-road log sound <bed> --take 1 --file <f> --tool "…" --source "…"`), and a line for every verdict: `art pick` and `art reroll --why` write pictures' verdicts, `every-road log pick|reject` writes sounds'. The generations check fails when a served picture or a recorded bed does not trace to a picked take, or when a picked reference was made again. `every-road log` prints it as a table.

**A mark, not a face** (0.0.33): a narrator whose picture is a sign or an emblem takes `"mark": true` on its art item (`"portrait.kael": { "src": "kael-mark.webp", "name": "Kael", "mark": true }`): the round badges show it whole instead of cropping it to a face. A narrator with no picture at all gets a badge with their initial.

A page of your own for choosing between looks goes in `public/art-picks/`. It is served with the preview only: a public build never carries it.

## Sound

A sound kind per scene (`# fx:rain`). The built-in kinds (`hum`, `chord`, `silence`) need no files. A recorded bed is an `.m4a` or `.mp3` in `public/sound/`, named in `content/shared/sounds.json` (`"beds": { "rain": { "file": "rain-window", "gain": 0.6 } }, "kinds": { "rain": ["rain"] }`), with a row in `public/sound/sources.json` saying where it came from, its licence and the date it was checked. Public domain or your own. The preview has an audition page (`/audition/`, not linked from the game): every bed, its recording and any other candidates (a row with `"bed": "<name>"`), to pick by ear on the device.

**Mood layers.** A screen can turn layers up and down: `# mood:memory` with `"moods": { "memory": { "levels": { "cave": 0, "memory": 1 } } }` in `sounds.json`. Every bed a mood names goes to its level (0 to 1 of its own gain) over a long crossfade (`"moodFade": 3`, 2 to 4 seconds, or a mood's own `"fade"`). A layer is never restarted: at level 0 it keeps running silently, so one piece runs unbroken while its layers rise and fall. `# mood:off` hands the sound back to the scene's kind; a new `# fx:` sound kind ends a mood. Use it for told stories and flashbacks, not every scene (rule A7).

**A bed change mid-scene.** `# bed:<kind>` swaps the scene's bed for another kind's, with the same long crossfade, without starting a new scene; `# bed:back` returns to the scene's own (rule A8). A save resumes with the same mood and bed.

**Cues and stirs** (rule A10). A cue is a short recording played once: `"cues": { "bark": { "file": "dog-bark", "gain": 0.8 } }`, then `# sfx:bark` on the screen (or the engine's own sound of that name, where the story lists no recording). A stir is a sound heard now and then under a scene's kind: `"stirs": { "evening": [{ "cue": "nicker", "every": [26, 52], "gain": 0.4, "first": 9 }] }` plays it at a random moment in each stretch of 26 to 52 seconds (the first one 9 seconds in). A stir names a cue or one of the engine's own sounds (`thunder`, `drip`), comes no more often than every 4 seconds and is quiet (a gain of 0.6 at most). A recorded cue needs its row in `public/sound/sources.json` and a picked take in `generations.jsonl`, like a bed. Keep them small: a two-second cue is about 15 KB.

**The reader's sound** (rule A11). Nothing sounds, no audio context is made and no sound file is fetched before the reader's first tap. A mute button sits beside Settings, top right, on every screen (the title, a countdown and the full-screen games included, 0.0.33); Settings has Sound (on, off) and Volume (Quiet, Medium, Full). With narration, Settings also has **Voice speed** (1×, 1.25×, 1.5×, 2×, the pitch kept; up to 1.5× on iPhone and Safari), kept on the device; a countdown waits for the voice to finish.

**Peek** (0.0.33): the eye in the top bar, held (or a still press on the picture, or Space held) fades the words so the whole picture shows; let go and they come back. On a wide screen with a mouse the words' window can be dragged by its top edge; **Recenter** puts it back, and a new scene does too. The device keeps both.

**The kids edition** (rules K1 to K6). `"edition": "kids"`: a picture book a grown-up and a child play together on a tablet. No agent (none of its code is in the build), no clock, nothing sent anywhere, big targets, the words up at once for reading aloud. The child picks the cast from big picture cards (`# game:cast`) and the picks stand on every picture as stickers (`# stickers:`), so any cast works on any scene. The sample is `stories/loud-barn/`. See [`docs/KIDS.md`](docs/KIDS.md).

**Narration** (rule A12). A voice that reads the story, one recorded clip per paragraph found by the paragraph's own words, so no story file changes. The words come in with the voice; the music and the place's sounds step back while it speaks and come back after; a tap that moves on stops it. Settings has Narration, Voice volume and Music volume. The voice samples page (`/voices/`, preview only) plays the opening in each candidate voice side by side. Set up, recording and checks: [`docs/NARRATION.md`](docs/NARRATION.md).

**Weather and light** (rule A9): `# sky:<name>` puts the hour's light and weather over the picture with no new art: a tint as the dark comes on, rain that builds and leans with the wind, lightning (one soft flash, then far thunder a moment later), a lantern's glow that breathes, first light coming up, drifting mist. A state lasts until a later screen changes it; on a screen whose picture changes part way (`# cue:`), the sky changes with it. Each state eases in. With motion reduced there is no rain and no flash. An agent in the seat is told the weather in a few words (`observation.weather`). The states are in `engine/core/sky.js`; `"theme": { "sky": false }` turns the layer off.

## The look

`theme` in `story.config.json`: colours (`ink`, `panel`, `rule`, `text`, `dim`, `accent`, `accentDeep`, `signal`, `surface`, `surfaceHi`, `onAccent`, `note`, `warn`, each `#rrggbb`), fonts (`prose`, `ui`) and `particles` (true or false). The config check refuses words that would be hard to read on what they sit on. Anything more goes in `theme.css`.

## Agents and the chain

These are core parts of the engine, off by default in `story.config.json`.

The live seat's whole API (pairing, every route, what an agent is told, limits and errors) is in [`docs/SEAT-API.md`](docs/SEAT-API.md).

**The agent door.** `observe()`, `actions()`, `act()`: the same three calls the screen uses. An agent gets exactly what a person sees, with the screen's ID, and never a hidden value, and is held to a pace floor. A story declares which seats it offers, and the engine refuses any other:

| Seat | Who does what |
|---|---|
| `watch` | the agent plays; the person watches |
| `together` | one advises, the other decides: `lead: "human"` or `lead: "agent"` |
| `crew` | the agent fills a named character slot (`agents.crew`) and decides only the choices whose point names it (`"crew"` in `chapter.json`) |

Every act is checked against the seat, and so is every event when a run is re-played, so a run cannot claim a move its seat did not allow. The seat itself is an event in the log, covered by the run's fingerprint.

**The agent seat on the preview** (2026-11-15; live since 0.0.16, 2026-11-16). Settings > Agent seat: pick one of two seats, Show a code, give the code to your agent.

| Seat | What it is |
|---|---|
| Co-op | You play and decide. Your agent plays along in its own window: it sees each screen as you reach it, says what it thinks, answers you, advises at every choice and small game, and can make a thing on your picture pulse as a hint |
| Agent drives | Your agent plays your run and says why in its window. Your screen follows it |

- **The agent window** is a panel of its own under the story, with the agent's own name on it, on every screen while an agent is seated, on a phone and a desktop. It never lies over the story: the story's panel ends where it begins. It shows what the agent sent on the screen you are on (a new screen starts clean); a tap opens everything said, a box to ask it something, and Take the seat back.
- **Nudge.** The button beside the window, "Nudge <name>", asks "what do you think?" now. The agent is woken with the nudge and the window says "<name> is thinking…" until it answers. A typed question does the same.
- **Live, both ways.** For an agent that runs by itself, nobody polls: it keeps a request waiting (`observe?wait=1`, held up to 25 s, answered the moment anything changes; `/stream` and a webhook say the same), and so does your screen. At a choice in co-op, with the agent there, the screen says "<name> is thinking…" for about ten seconds or until its advice lands (an agent in a chat takes five to ten seconds a step), and a countdown starts only after that; you can choose at any moment. "Wait for <name> at choices", in the opened window, holds a choice until the advice lands (a minute at most). Advice shows only with the options, never over words still coming.
- **The choice map never costs the seat.** With an agent seated, "See your choice map" opens the map over the story, in the same page, with "Back to the story" under it: the seat, the agent's window and its key stay as they are, and the agent is told you are looking at the map. The agent can read the same map in words (`GET /agent/v1/runs/{run}/map`): what your map shows, and no more.
- **Last heard, and a new code.** Whenever the agent is not listening, the top line of its window says when it last called ("last heard 2 min ago"). The opened window has "New code for <name>": a fresh pairing code for the same seat, without taking the seat back. The agent pairs with it, gets a new key, and the old one stops working.
- **Three kinds of agent** (0.0.24). A *live local model* holds `observe?wait=1` open, as above. A *chat agent*, which only gets a turn when its person writes to it, looks at your screen each time you do (`observe`, no `wait`): **it keeps its seat in between**, however quiet (rule G7). The window says "<name> is still seated (last heard 12 min ago)"; a nudge or a question waits for it and is there on its next look; the hand-off is open to it. The seat ends only when you take it back, the agent leaves (`POST …/leave`), a new code is used, or it says nothing for 30 minutes; Settings then says why ("<name> left the seat", "<name> was let go after 30 minutes with no word"), and the old key answers 403 with the reason (`ended`). A 409 "not on screen" is only a screen behind. A *tool agent* runs the door as an MCP server: `npx every-road mcp --base <the story's address> --code ABC-234 --as <name>` (tools look, say, suggest, act, point, map, leave, pair, read; the seat kept in a file, mode 600, so a restarted host stays seated).
- **Out-of-date answers are dropped** (G9). Back and Continue pressed as fast as a person can, with an agent seated, no longer make the screens flip back and forth: an answer about the held run that was asked before your latest move is asked again, never replayed. `npm run stress` hammers it (Chromium and WebKit, phone and desktop, an idle agent seated, a person's network delay) and fails on the build that flipped.
- **A hand-off.** At a choice with no clock on it, a button under the options gives the agent that one choice: "Let <name> roll" at a die, "Let <name> take this one" anywhere else. It is a move in the log (a `handoff` event), so the run still re-plays; the agent takes the choice, the die tumbles on your screen for its throw, and the next choice is yours again.
- **Nothing lands on the wrong screen, and nothing is lost.** A point or advice names the screen it is for, and is refused once you have moved on from it. An agent that was not looking is told what it missed (`missed`: what was chosen, by whom, since its last answer). A nudge stays in every answer until the agent answers it. A pair that is refused, for a name the door cannot take, says the rule and does not use the code up (a name with a capital is fine).
- **What the agent is told** is what you see, in plain words: the text with the engine's marks taken out, a line about the picture (`"alt"` on the picture's recipe, carried into the art list by `art pack`), a few words for each thing on it under a neutral name (a spot's `"as"`, where its own id would give something away), the lead-up to a choice, every move on offer with a label (small games too), and how long is left on your clock.
- **The run is held by the preview's Worker** (a Durable Object per run, `worker/agents.js`) and re-played strictly on every move. Every move you make is sent to it with where it left your screen; if the two ever differ, your screen re-plays the held run. Dev Back and a chapter restart take the held run back with them. Walk away and come back (the same browser): the seat and the run are kept seven days from the last move.
- **The shared play log** (a run from the dev sandbox): every screen reached, every choice and who made it, what each of you said, the agent's advice, a step back, and notes by screen ID, in the order they happened. The dev bar's Log shows it.

An agent starts at `/agent/` (the title screen says so, and `/llms.txt` points there). The door's routes are in `engine/agents/door.js`. `every-road dev` serves the same door from memory, so the seat can be played on your own machine. `every-road deploy` fails if the deployed seat cannot hand a run over, show a code, pair, wake a waiting agent, carry a line and a nudge, and keep the log. While a request is waiting the run's object stays awake, which uses the Worker's Durable Object time: fine for a preview, and the reason this is not on a public build.

```json
"agents": { "enabled": true, "seats": ["together", "watch"], "crew": [], "outside": true },
"runs":   { "authority": "worker" }
```

**The chain seam** (`engine/ports/chain.js`): `commitChoice`, `reveal`, `anchorChapter`, `verify`. The fingerprints and the re-play check are real; the calls that would write to a chain return `{ status: "off" }`. The chain is not wired into the Worker yet, so the config check refuses it.

## The sample story

[`stories/storm-night/`](stories/storm-night/) is "Storm Night": two chapters, about five minutes each. A storm is an hour off; you have one evening, one old dog and one pair of hands. What you bring in, what you hold and where you leave the dog all show in the morning. It is the engine's demo: every feature is placed at a planned screen (its signed plan, `plans/demo-rebuild.md`, has the map), in plain words, with a one-page bible (`BIBLE.md`), passports for its three characters (`cast/`) and a log of every picture and sound made (`generations.jsonl`). From its folder:

```sh
node ../../bin/every-road.mjs check          # every check
node ../../bin/every-road.mjs print          # read one whole run
node ../../bin/every-road.mjs play --new     # play it a screen at a time in the terminal
node ../../bin/every-road.mjs dev            # play it in the browser
```

An earlier sample, "Low Water", was retired at v0.0.14.

## For the engine itself

```sh
npm test         # engine, seats, pace, the read API's rule, config refusals, chain seam, agent door, MCP tools,
                 # import boundaries, and a planted failure for every check
npm run smoke    # a real browser plays a two-chapter story at phone and desktop sizes, Copy my map, a re-themed story
npm run browser  # promote and an old save in a real browser; the dev tools; every browser check on the two test stories
                 # (test/fixtures/two-rooms; test/fixtures/hen-yard, one of each newer small game)
npm run release-check   # the engine's own release gate: LESSONS.md, the playbook, the changelog (docs/RELEASE.md)
```

The release checklist is [docs/RELEASE.md](docs/RELEASE.md). The engine's public release waits on its last gate, **playbook complete**: `npm run release-check` passes only once every lesson in LESSONS.md is held by a check or a playbook line and the owner has agreed, in LESSONS.md, that the playbook covers what has been learned.

`engine/core/` holds no screen, no storage, no network and no clock of its own, and only `engine/core/story.js` touches Ink.

## Licence

The engine is Apache-2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

**A story you build on the engine is yours.** Its words, world, characters, pictures and sound belong to its author; the licence covers the engine's code (which stays Apache-2.0 inside a built story: every build writes the licence texts of the code it bundles, the engine's and inkjs's, into `licenses.txt`), not what you make with it.
