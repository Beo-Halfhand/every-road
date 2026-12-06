---
name: story-engine
description: Turn an author's own story into a playable choice game for phones, with the Every Road engine. Chapters, choices that change hidden values and later words, choices that carry from one chapter to the next, a second narrator who remembers, a choice map, save slots, reading time before countdowns, painted pictures, sound, a preview on the author's own Cloudflare account. The skill walks an agent and an author through it one step at a time (bible, chapter plan, scenes and choices, carries, end card, art, sound, browser checks, preview, release) and the engine's checks prove each promise (fixed beats on every road, real choices, carries that change the words, old saves that still open, fit on every screen). Use it when someone wants to make an interactive story, a text game, a choose-your-path game or a visual novel from their own outline or book, or asks how to make choices matter.
---

# story-engine

**What it does.** An author brings a story. You and the author turn it into a game that plays in a phone's browser: the reader makes choices, the choices quietly change what happens later, and a later chapter can be told by someone else who remembers what the reader did.

The game is built with [Every Road](https://github.com/Beo-Halfhand/every-road), an engine the author's story depends on at a pinned version. The author's repo holds only their story. You never edit the engine: if a check fails, the story changes, not the check.

**Who does what.** The author decides: the story, every ruling, every sign-off, when anything goes public. You propose, write, run the checks, and stop where a step says stop. Give the author [references/AUTHORS-GUIDE.md](references/AUTHORS-GUIDE.md) before step 1. It is written for them, in plain words.

**Not covered:** multiplayer, accounts, a server-side database, voice acting, translation, and stories that need free movement or combat. An AI agent playing as a character and writing choices to a chain exist in the engine and are switched off. The together seat (the author's own agent beside them in a run on the preview, advising or deciding, with a shared play log) can be turned on for the preview: step 10.

## When to use

- Someone has a story, an outline or a finished book and wants people to play it.
- Someone asks how to make choices matter, or how to make a later chapter remember an earlier one.
- Someone wants a small interactive piece (ten minutes, two chapters) and has no game experience.

## The steps

Do them in order. Each has a "done when". Do not start a step before the one above it is done; the order is what keeps the author from building the wrong chapter well.

| # | Step | Done when |
|---|---|---|
| 0 | [Setup](#0-setup) | The starter chapter plays on the author's machine |
| 1 | [The story bible](#1-the-story-bible) | The author has read and approved each file |
| 2 | [The chapter plan](#2-the-chapter-plan) | The author's sign-off line is in `plans/chN.md` |
| 3 | [Scenes, choices, values](#3-scenes-choices-values) | `every-road check` is clean and the author has read two opposite roads printed out |
| 4 | [Carries](#4-carries-chapter-2-and-after) | The carries check names every value the chapter reads |
| 5 | [The end card](#5-the-end-card) | Every sentence can be reached; none is a number |
| 6 | [Art](#6-art) | Every picture the story names exists, and the author has seen each one beside its words |
| 7 | [Sound](#7-sound) | The sound check is clean and the author has listened with headphones |
| 8 | [Browser checks](#8-browser-checks) | `every-road check --browser` is clean |
| 9 | [Cold review](#9-cold-review) | A fresh session with no context has played every chapter, and its report has no FAIL left |
| 10 | [Preview](#10-preview) | The author has played the preview on a phone, start to finish |
| 11 | [Release](#11-release) | The author typed the words; the live address plays; an old save still opens |

Steps 2 to 10 repeat for each chapter. Steps 6 and 7 can wait: placeholders and the built-in sound make every chapter playable on day one.

### 0. Setup

Needs Node 20 or newer and git. Later steps need more: step 6, a way to make pictures; step 8, a browser for the checks (one command); step 9, a free Cloudflare account.

**Before the first command, ask the author one question: will this repo ever be public?** `init` git-ignores `bible/` and `plans/`, so planning files, and any manuscript in them, never reach a public repo. Only if the author says the repo stays private, or wants their notes public, add `--notes-in-git` to the `init` line below. If you can't ask yet, leave it off: that is the safe default, and the two lines can come out of `.gitignore` later.

**If the author cloned the engine** (NEW-AUTHOR.md: a folder holding `every-road/`), use the README's clone lines ("Your first story, in one sitting", step 1) instead of the `npx` line below: `cd every-road && npm install && cd ..`, then `node every-road/bin/every-road.mjs init my-story --title "<title>" --engine file:../every-road`. Nothing is fetched from GitHub again.

Use the author's title if they gave one; `"My Story"` is fine for a try-out (it is `title` in `story.config.json`, changed any time).

```sh
node --version                                                        # 20 or newer
npx --yes github:Beo-Halfhand/every-road#v0.0.33 init my-story --title "My Story"     # add --notes-in-git only on the author's word
cd my-story && git init && npm install
npx every-road record --because "first record"
npx every-road check                                                  # expect: every-road check: all 20 passed (two warnings: plans, release ready)
npx every-road dev                                                    # http://127.0.0.1:8790/  (another port: dev --port 8795)
```

What to expect:

- `npm install` may warn that esbuild has an install script "not yet covered by allowScripts". Leave it: the build works without it.
- The first `check` passes with two warnings: **plans** (`ch1: no plan`: the starter chapter has none; it goes when the real Chapter 1 has a signed plan) and **release ready** (`DRAFT ART`: the placeholder picture; it goes when real pictures are packed).
- To try the engine before the real story, the README's "Your first story, in one sitting" adds a second scene to the starter in five steps.
- "Plays" means: `check` passes (it plays the chapter thousands of times), `dev` answers at its address, and the author has opened that address and tapped through the starter's two screens. You can prove the first two; ask the author for the third.

**The preview for the author.** `npx every-road dev` runs until it is stopped. Start it in the background (or ask the author to run it in their own terminal, in the story folder), give them the address, and tell them it lasts only while it runs. If your session will end, say how to start it again.

Before step 1 (the real story, not the README's first-sitting try-out), copy [references/AUTHORS-GUIDE.md](references/AUTHORS-GUIDE.md) into the story folder as `AUTHORS-GUIDE.md` and tell the author to read it.

**Commits.** Commit after each step that is done, and after every `record`: `story.config.json`, `content/` (with `content/archive/`), `fixtures/`, `art/recipes.json`, `public/`. Never commit `node_modules/`, `build/` or `dist/` (`init` ignores them).

If `npx` or `npm install` cannot reach the engine (GitHub answers "not found" or asks for a login), check the address and the version (the tag must exist on GitHub), then stop and say so. With a local copy of the engine, `init --engine file:<path>` works offline (README, "Start").

### 1. The story bible

Ask for what the author has ([what to bring](README.md#what-to-bring)). **Start with `BIBLE.md`**, the one page at the top of the story folder that `init` made: folder laws, logline, world, the engine (what goes wrong every time, and why it can never be solved), tone, the palette with hex values, the never-list, the cast with their passport paths, the chapters one line each, and the premise test. **The premise test:** name three Chapter 1 choices and where each visibly pays off later. If you cannot name three, the premise is too weak: say so before anything else is written. Every session reads `BIBLE.md` first.

Then write these with them, in `bible/`, short, one at a time. The author reads and corrects each before you write the next.

| File | Holds | Needed |
|---|---|---|
| `README.md` | One page: every planning file and when to read it. Its last line is the state: where the work stands, in a sentence or two ("Chapter 1 is on the preview. Nothing is live.") | Always |
| `VISION.md` | Why this story, what it should feel like (the tone) and what it is not, in the author's own words. Every later job reads it first | Always |
| `STORY.md` | The whole story in a page; a table of chapters; the carries table | Always |
| `WORLD.md` | The limits that cannot break, as a numbered list | Always |
| `characters/<name>.md` | Who, what they want, how they talk, two lines only they would say, what they know and from which chapter | Always, one per person who speaks |
| `DECISIONS.md` | The author's rulings: numbered, dated, one line each. Open questions marked WAITING and answered in place | Always |
| `GLOSSARY.md` | Names and terms spelled once, with a "Not" column for the wrong spellings | From the second chapter, or sooner if there are more than a handful of names |
| `CONTINUITY.md` | Anything that clashes, written down when noticed. And a "probably intended" list, so nobody fixes what was meant | From the first clash. A one-chapter story may never need it |
| `visual/STYLE.md` | The look. At this step, only the author's own sentence about it, as a note. It becomes the style line at step 6 | When the author has said anything about the look |
| `UX-RULES.md` | Already there: the rules the game keeps for the player. Read it now | Always |

Also fill the story's own fields in `story.config.json` now, from what the author has said: `title`, `author`, `credit` (the line on the title screen; ask for its wording), `description` (one or two sentences for link previews), and `narrator` (who tells the story by default; "You" if the reader is the main character). Colours (`theme.colors`) can be set as soon as the author has named a look; the config check refuses any pair that is hard to read.

Rules for this step:

- **You propose; the author decides.** When two things clash, write both in `CONTINUITY.md` and ask. Never pick.
- **An outline rarely says everything a file asks for.** Where it is silent (what someone wants, a line only they would say, why the author is telling this), ask. Until they answer, write WAITING in that place. Do not fill it with something plausible.
- **One home for each fact.** If you are about to write a fact in a second file, link to the first.
- **Do not paste the story's own sentences into the bible or a plan.** The forbidden check matches whole lines only: a line of forty characters or more from `bible/`, `plans/`, `cast/` or `BIBLE.md` found word for word in what players are served is a warning, and a line of 160 or more, or three such lines, fail. A sentence lifted out of a longer line is not caught. So the rule is yours to keep: describe a moment; quote at most a short phrase.
- **If the author is adapting a finished text,** put it inside the story folder (in `bible/source/`), check you can read it, and treat it as winning every argument. Check each chapter plan against it before step 3.

### 2. The chapter plan

One chapter only. Copy the fenced block in [references/plan-template.md](references/plan-template.md) into `plans/chN.md` and fill it with the author: the fixed beats, 3 to 8 scenes, 3 to 8 story choices (each a real trade), small things to do so no stretch is idle, what it reads from earlier chapters, what it leaves for later ones, the pictures, the sounds, and the calls only the author can make. [references/choices-and-carries.md](references/choices-and-carries.md) says how to choose beats and judge a choice.

Check the plan against the bible before showing it: every fact, name and rule.

Then **stop**. The plan is done when the author types their own sign-off line into the file, on a line of its own, anywhere in it (the template marks a place near the top):

```text
Signed off: <the author's name>, <date>
```

You never type that line, and you never leave an unfilled copy of it in the plan. `every-road check` warns while it is missing, and a chapter without it cannot go live.

### 3. Scenes, choices, values

Write `content/chN/story.ink` and `content/chN/chapter.json` from the signed plan. [references/story-format.md](references/story-format.md) has every tag, a worked scene and the traps.

- Each scene opens on a screen that names its picture (`# bg:`), and every screen belongs to a scene.
- Each story choice sets a value (`~ dropped = "case"`). Its cost lands later, not on the next screen.
- Declare every choice point in `chapter.json` with its id, its kind and the author's own road.
- List the fixed beats in `chapter.json` with a few words that appear on screen on every road.
- Fuller screens beat many thin ones: two or three short paragraphs a screen (`¶` between them).

When the chapter names a picture that does not exist yet, make its placeholder (this needs no recipes; it reads the names from the story, and takes away the starter's card once nothing uses it):

```sh
npx every-road art placeholders
```

After every change:

```sh
npx every-road check
```

Paste its summary line into your report. While you are drafting, **transcripts** will fail: the recorded roads are still the starter's, or your last draft's. That one failure is expected until you record. Everything else must pass.

Then print two opposite roads for the author to read:

```sh
npx every-road print --ch ch1 --touch                          # the author's own road, touching every spot
npx every-road print --ch ch1 --picks <id>,<id>,<id>          # the other option at each choice
```

`--picks` takes option ids, in the order the choices come, countdowns and holds included (name a `# hidden` option to see what a countdown falls to). Each print ends with that road's end card and a word count. Reading both roads catches what no check can: a line that is only true on one of them, or a speaker's name printed as raw text.

Once the chapter reads right, record it, and check again:

```sh
npx every-road record --because "Chapter 1, first full draft"
npx every-road check                               # now clean
```

`record` prints how many roads changed. From then on, any change to what a recorded road shows, or to what a spot says, fails the transcripts check until you record again, with a reason. That is how a finished chapter stays finished.

### 4. Carries (Chapter 2 and after)

The carries table in the plan becomes `"reads"` in `chapter.json`. The later chapter declares a value with the **same name** the earlier chapter set (`VAR dropped = ""`), and the engine hands it over. Write the lines that differ.

**Never edit an earlier chapter to make a carry work.** If the value you need was not left behind, the carry is not available; tell the author.

`every-road check` then proves each one: `ch2: "dropped" changes what the chapter shows in scene1, scene2, scene3`. A value that is read but changes no words fails.

If the story has demo mode on (`features.demo`), mark the screen where each carry pays off with `# payoff:<value>`; see `references/choices-and-carries.md`, "Demo mode".

### 5. The end card

`content/shared/recap-chN.json`: a few sections, each a list of sentences with conditions; the first that holds is shown. What the run did, in words. Never a score, a count or a grade (a number that is part of the story's own words, like a route number, is fine).

`every-road print` shows the end card for the road it printed. The **endcard** check proves the rest: every sentence is reached by some road, and every condition names a value a chapter really declares.

### 6. Art

[references/art.md](references/art.md) has the whole pipeline. In short: the look is decided before any picture is made (`bible/visual/`), one recipe per picture in `art/recipes.json`, then

```sh
npx every-road art placeholders        # day one: a named card for every picture
npx every-road art render              # the local model, one at a time, or put your own pictures in art/render/
npx every-road art sheet               # every picture beside the words it goes with
npx every-road art reroll <key> --why "<what is wrong>"
npx every-road art pick <key …>        # only after the author has looked and chosen
npx every-road art pack
```

**Passports.** Each character the pictures show gets `cast/<id>/passport.md`: a `Prompt:` line pasted word for word into every picture of them, and one `Flaw:`, a fixed detail the model can draw (an ear folded at the tip, a bandana on one wrist), so drift shows at a glance. The sheet asks the flaw as a question under each picture; a picture that fails it is rerolled with that reason. A new look is a new passport. Once its reference is picked it is never rendered again. **Every picture and sound goes in `generations.jsonl`** (the art tool writes pictures' lines; write sounds' with `every-road log sound`), and only picked takes reach the build: the generations check holds it.

**Never invent a look.** If a detail is not in the person's visual file, ask, or keep it out of frame. The author picks every picture from the sheet; you never run `pick` on your own judgement. End the job with a "compromises" list: what is not right yet and why.

### 7. Sound

[references/sound.md](references/sound.md). The built-in hum, chord and silence need no files. A recording must be public domain or the author's own, with a row saying where it came from. You cannot hear: you can only prove that sound plays. The author listens, with headphones, to every scene.

### 8. Browser checks

```sh
npx playwright install --only-shell chromium       # once
npx every-road check --browser                     # about three minutes; --quick for a shorter pass while fixing
```

[references/checks.md](references/checks.md) lists each check, what a failure means and what to do. Fix the story or its theme, never the check.

### 9. Cold review

Before the author plays, a reader with no context plays every chapter. Start a fresh session (a new agent, with nothing from this one), give it only the brief in [references/cold-review.md](references/cold-review.md), and let it play with `every-road play`, which shows only what a reader is shown. It must not open the story's files. It reports, by screen ID, where it got lost, which words were hard, where the stakes of a choice were unclear, and whether each carry was recognisable when it came back: PASS or FAIL for each, UNCHECKED for what it cannot judge (pictures, sound, timing, how a small game feels). Fix every FAIL that is real, say which you did not fix and why, and run it again if the fixes were large. Its report goes to the author with the preview address.

### 10. Preview

The author logs in to Cloudflare themselves. You never see, ask for or store a key.

```sh
npx wrangler login                 # the AUTHOR runs this, once
npx every-road card                # the link card, from a real choice screen
npx every-road deploy              # the preview only: every chapter, not indexed, not locked
```

Give the author the preview address and stop. They play it on a phone, start to finish, and make notes. Each note goes into `bible/UX-RULES.md` or `bible/CONTINUITY.md` first, then is fixed in **every** chapter, not only the newest. [references/release.md](references/release.md).

**Playing together** (optional, preview only). With `"agents": { "enabled": true, "seats": ["together", "watch"], "outside": true }` and `"runs": { "authority": "worker" }`, the author can play with their own agent in the seat: Settings > Agent seat > Co-op (the author decides, the agent plays along) or Agent drives (the agent plays, the author watches) > Show a code, and the agent pairs at `/agent/` (the title screen points there). The agent has a window of its own under the story, with its name on it: its advice at each choice, what it says, and a Nudge button to ask what it thinks now. It is live: the agent keeps a request waiting on the screen and is told the moment the author reads on. Three kinds of agent can sit: a live local model (it waits on the screen), a chat agent such as ChatGPT, Claude.ai or Grok (it looks each time the author writes to it; when the author nudges it or hands it a choice, the screen waits with "Waiting for <name>: tell it in your chat", a line to copy into that chat, and Skip), and a tool agent over MCP (`every-road mcp` locally, or `POST /agent/mcp` on the preview). The story's `/agent/` page tells any of them how to sit down. For the agent to know what a picture shows, give each picture's recipe an `"alt"` (one line; `art pack` carries it into the art list). Where a spot's id would give away what touching it says, give it a neutral `"as"`. In the dev sandbox (`?dev=1`) the run keeps a shared play log by screen ID that both can write notes in. `every-road deploy` fails if the seat does not work on the deployed preview.

### 11. Release

Only on the author's words, and only the author types them:

```sh
npx every-road promote ch1         # the AUTHOR runs this at a terminal and types: promote ch1
```

It runs every check, marks the chapter live, freezes its ids, writes the "What's new" line and deploys the public build, which carries only live chapters. Then stop. Tell the author the live address, the version to roll back to, and what changed.

## Safety rules

1. **The engine is not yours to edit.** It is a pinned dependency. If a check seems wrong, say so to the author and stop; do not work around it.
2. **By hand, write only in** `bible/`, `plans/`, `content/` (not `content/archive/`), `art/recipes.json`, `art/render/` (the author's own pictures), `public/sound/`, `theme.css`, `story.config.json` and the copy of `AUTHORS-GUIDE.md` at the story's root. The engine's own commands write the rest (`public/art/`, `fixtures/`, `content/archive/`, `build/`, `dist/`); never edit those by hand.
3. **No story before a signed plan.** The sign-off line is the author's. Never type it, and never write a chapter whose plan lacks it. The one exception is the README's first-sitting trial ("Your first story, in one sitting"): a try-out of the engine, even in the author's own premise, not their Chapter 1. Say so to the author, and plan the real Chapter 1 from step 1.
4. **Run `every-road check` after every change** and report its summary line. "It should work" is not a result.
5. **A recorded chapter changes only on purpose.** `record` needs `--because` and prints how many roads changed: its line is `| date | chapter | roads recorded | roads that changed (of those recorded before) | why |` (the columns of `fixtures/RECORDS.md`). Tell the author that number and the reason. If more roads changed than you meant to touch, stop and find out why before recording.
6. **A live chapter may change its words only.** Its choice points, option ids and values are frozen: saves stand on them.
7. **Never deploy anything but the preview.** `promote` asks for typed words at a terminal. If you find yourself able to answer for the author, stop.
8. **Keys.** The author runs `wrangler login`. You never read, print, ask for or write a key, a token or the contents of a `.env` file.
9. **Planning files and manuscripts are never served and, by default, never committed.** Do not move anything from `bible/` or `plans/` into `content/` or `public/`. The forbidden check fails if a planning file is served, and warns or fails when whole planning lines turn up word for word (see rule above); it cannot see a sentence lifted out of a longer line.
10. **Never invent a character's look,** and never `pick` a picture the author has not chosen.
11. **A player's or the author's note goes into the rule file first,** then into every chapter.
12. **Credit only with consent.** A player whose idea is used is named only after the author has asked them.
13. **Say what you did not check.** You cannot hear sound or judge a picture's likeness. A clean check proves what it measures and nothing else.

## What to report, after each step

- The step, and whether its "done when" is met.
- The summary line of `every-road check` (and of `check --browser` when it ran), pasted.
- What changed, in one or two lines; for a `record`, how many roads changed and why.
- What you could not check, and what the author must look at or listen to.
- Screens by their ID (`2·1·4`), so the author can open them in the dev sandbox's Test map; `every-road show <ID>` prints one.
- The preview address, when there is one, and the version to roll back to.
- The open calls for the author, numbered, each with your recommendation.

## References

| File | For |
|---|---|
| [references/AUTHORS-GUIDE.md](references/AUTHORS-GUIDE.md) | The author. Give it to them first |
| [references/plan-template.md](references/plan-template.md) | The chapter plan's headings |
| [references/story-format.md](references/story-format.md) | Every tag and file, a worked scene, the traps |
| [references/cold-review.md](references/cold-review.md) | The brief for the cold reviewer, and how to read its report |
| [references/small-games.md](references/small-games.md) | The small-game library: which game for which verb, the author's rules, each game's data |
| [references/choices-and-carries.md](references/choices-and-carries.md) | Beats, real choices, carries, keeping branches small |
| [references/art.md](references/art.md) | The look, recipes, the local model or your own pictures, rerolls, hand fixes |
| [references/sound.md](references/sound.md) | Sound kinds, recordings and their licences, the audition page |
| [references/checks.md](references/checks.md) | Each check, what a failure means, what to do |
| [references/release.md](references/release.md) | Preview, playtest, promote, What's new, the link card, credits |
