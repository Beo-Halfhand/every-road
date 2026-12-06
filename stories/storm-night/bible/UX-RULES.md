# UX rules

The rules every story made with Every Road keeps for the person playing it, one line each. `every-road init` copies this file into a new story as `bible/UX-RULES.md`. Every chapter is checked against it. When a player or the author gives a new note, it goes here first, the day it arrives, and is then swept across every chapter, not only the newest. A rule that a check enforces names the check.

These came from four chapters of a real story played on real phones. Change them for your story if you need to, and write down why in your `DECISIONS.md`.

## Reading and pace

| # | Rule | Held by |
|---|---|---|
| R1 | A countdown never runs out before the reader has had time to read, and the pressure is felt the whole time. The screen before it, the question and the options count at 220 words a minute, plus 2 seconds: that is the reading time (`reading` in `story.config.json`). On a long passage the meter is moving before a normal reader finishes: past 17.5 seconds of reading (about 64 words) each word counts half, the whole wait never passes 26 seconds, and the bar is never still for more than 9.8 seconds (a playtest, 2026-11-14: "by the time I finish reading, the meter has barely started to move"). The choices show at once. The bar is full and still for the first half of the reading time, drains to half by its end, then the story's own window (its `timed:` tag) runs: the bar turns urgent and drains the rest, faster. The end point is reading time plus the window, never earlier, and a reader who reads everything first still has time to act. | the engine (`engine/core/reading.js`); `check` reading; `check --browser` "reading time (R1)" |
| R2 | "Relaxed timing" in Settings doubles every countdown, and the device remembers it. Off by default. | the engine; Settings |
| R3 | Timing never changes a story path. Which option a countdown falls to is fixed by the story (`# hidden`); only when it starts and how long it runs change. | `check`: transcripts (every recorded path re-plays exactly) |
| R4 | While a choice is on screen, the text above it stays at full size and full contrast. Nothing shrinks or greys while the player is still deciding. After the pick it steps back gently, in contrast only, never in size. | `check --browser` "text stays put (R4)" |
| R5 | Only the text panel and the Continue button move the story on. A tap on the picture never skips a line. | `check --browser` "continue, art, first choice, reload" |
| R6 | Continue is a big target on a phone: at least 56 px tall and as wide as the panel. At least 44 px on a desktop. | `check --browser` "continue, art, first choice, reload" |
| R7 | No dead stretches: never more than 3 screens in a row with nothing to do (`rules.maxIdle`), from a chapter's first screen. | `check`: walk |
| R8 | The first choice of the story comes inside 30 seconds, at typewriter pace. | `check --browser` "continue, art, first choice, reload" |
| R9 | A press that is under way is never cut off (a hold that has started always finishes). While a finger, the mouse or a key is down on a press-and-hold, or on any option, the countdown waits. Letting go decides it: a full meter or a tap that lands takes that option; anything else takes the fallback, as it would have. (A playtest, 2026-11-14: "his side never moved and it fell to the fallback".) | `check --browser` "every moment against the clock" |
| R10 | A press-and-hold takes every kind of press, from the moment it is on the page: a finger, the mouse, and Space, Enter or 1 on the keyboard wherever the focus is. A press that began a moment before the options armed and is still down counts. The meter moves at once. (The same playtest.) | `check --browser` "every moment against the clock" |
| R11 | A choice against the clock (a countdown, a press-and-hold) is on screen from the first moment of its passage, while the words come, so the reader can see it and time it. Its countdown starts once per screen and counts from the start of the passage. A tap on the words (Continue) only finishes them: it never restarts the countdown, never moves the bar, never touches the choice's input. (A playtest, 2026-11-14: the hold appeared only after the words, and a tap to finish them seemed to start it over.) | `check --browser` "every moment against the clock" |
| R12 | Nothing moves while the words come. The choice under a passage is laid out below it before the first word (its room held, not yet seen), so the passage, the panel and the picture's edge stay where they are when the choice shows, at every text speed. A screen taller than its panel is the one exception: it is brought down to its choice once, after the words are out. (A playtest, 2026-11-14: the text jumped up when the choices arrived.) | `check --browser` "text holds still (R12)" |

## Where you are

| # | Rule | Held by |
|---|---|---|
| W1 | Every screen says where it is: "Chapter 1 · Scene 3 · The kitchen". In a chapter told by someone other than the main narrator, the narrator's name takes the scene number's place: "Chapter 2 · Neighbour · Next door". | the engine; `check`: walk (a screen with no scene fails) |
| W2 | A Chapters screen, from the title screen, Settings and every end card, lists every chapter. A player can replay any chapter they have finished, as a side trip, and play the next one they have not. Later ones show as locked. | `check --browser` "chapters (W2)" |
| W3 | Playing a chapter uses the player's own choices from the chapters before it. Where one is missing, the author's own road stands in, and the player is told so before it starts. | the engine (`road` on each choice point in `chapter.json`) |
| W4 | The choice map: one run drawn as a branching map, from the end card. Choices and sentences only, never a hidden value. View only. At its foot: "Continue to Chapter N+1" (when this chapter is finished and the next is still ahead) and "Back to the story", both at least 44 px, both straight into the run. A chapter the run cannot play yet is locked on the map, by the same rule as W2: its tab says "Unlocks after Chapter N" and shows no path and no choices. "Copy my map" gives the run's choices in words, for comparing with someone else's. | `check --browser` "choice map (W4)" |
| W5 | Every change of narrator is announced. A chapter told by someone else opens on a card with the chapter number, its title and the narrator's name, large, held until a tap. The narrator's face and name stay in the top-left corner for the whole chapter. The first chapter back with the main narrator opens on the same card. | `check --browser` "narrator card (W5)" |
| W6 | Returning players are told what changed. When a chapter goes live, the title screen and the Chapters screen carry a short "What's new" line, so players who have been through it know to replay, and their saves keep working (S4). | `every-road promote` writes it |
| W7 | Optional carry notices. Where a story turns them on, a choice that a later chapter reads is marked by one short line in the interface's look, at the top of the picture. It goes by itself, takes no taps, and never covers the words, a button, the narrator's corner or a face; where there is no room clear of all of them it is not shown. Only choices that carry get one, so the player learns which moments matter. Its words are in the story's voice, never a value's name. | `check --browser` "carry notices" |

## Saves

| # | Rule | Held by |
|---|---|---|
| S1 | Nothing wipes a run without asking. "Start over" asks first, says what will be lost, and offers a side trip or an empty slot instead. | `check --browser` "start over asks (S1)" |
| S2 | Replaying a chapter is a side trip: it is never written to the saved run, and the screen says so while it plays and at its end. | `check --browser` "side trip (S2)" |
| S3 | Three save slots, each with a name the player chooses, so one player can keep a real run and an experiment. Clearing one takes a second, named press. | `check --browser` "save slots (S3)" |
| S4 | Every save ever made keeps working: an old save resumes on the screen it was on, even after the chapter's words change. | `check`: frozen (ids of a live chapter never change); the engine's release test |
| S5 | The dev sandbox (`?dev=1`, preview builds only) plays in its own slot and never writes to a player's run. Once a tab has opened with `?dev=1` it stays in dev mode until the tab closes or `?dev=0`, whatever the address does. It is compiled out of a public build. | the engine's tests (`test/browser-dev.mjs`) |
| S6 | Your place is saved as you play. Reload and you are back on the same screen. | `check --browser` "continue, art, first choice, reload" |

## Telling, not counting

| # | Rule | Held by |
|---|---|---|
| T1 | People stay in words. The end card says what the run did in sentences, never a score, a grade, a bar or a number. | the recap files (`content/shared/recap-<chapter>.json`) |
| T2 | No option or question reads like placeholder text. A term the story invents carries its meaning on the button. | reading a full run printed out |

## Pictures and sound

| # | Rule | Held by |
|---|---|---|
| A1 | The picture can be dragged a little and eases back; pinch or double-tap zooms lightly; a few things on it can be touched, each one optional, each noticed in a line, none of them moving the story on. | the engine (`spots.json`) |
| A2 | Faces follow the story: who is on screen, and how they look, comes from what has happened in the run. The narrator's corner face uses the same pictures, so a face never changes between being seen and telling. | `content/shared/portraits.json` |
| A3 | Draw people from their visual file; never invent a look on the fly. A face, a build, an age or a scar comes from that file, and every picture recipe names the people in it. | `art/recipes.json` ("people" lines) |
| A4 | No sound grates. A bed that tires the ear within a few seconds is lowered, brought in slowly, or replaced. Recorded sound is public domain or your own, each file with a row saying where it came from. | `check`: lists (a bed with no source row fails); `check --browser` "sound beds (A4)"; the audition page |
| A5 | A long scene changes picture at real shifts of thought, place, time or memory, and every few screens brings a new picture or a visible variant (a new angle, crop or light). Reuse a picture only for the same place, and even then make it look different for the different moment. | the contact sheet (`every-road art sheet`) |
| A6 | Every picture matches its words. A picture never shows something the text says is no longer true. A screen that starts a scene names its own picture. When a screen moves to a new place partway through, the picture and the place line change together on that paragraph (`cue:` and `hit:` tags). | `check`: lists (a scene that opens with no picture fails) |
| A7 | Mood layers, sparingly. A told story or a flashback inside a scene may turn sound layers up and down (a screen's `mood`): one piece runs unbroken while its layers rise and fall, and every change is a long crossfade (2 to 4 seconds). Nothing jumps, nothing restarts. Not for every scene. | `check` lists (moods name beds, levels 0 to 1, fades 2 to 4 s); `check --browser` "sound beds" |
| A8 | A bed may change mid-scene (`bed:<kind>`) for a story told within it or a flashback, with the same long crossfade, and come back (`bed:back`). The place's own sound goes away while the story takes the player out of it, and returns with the present. | `check` lists; `check --browser` "sound beds" |

## Layout

| # | Rule | Held by |
|---|---|---|
| L1 | Nothing breaks mid-word, overflows or scrolls sideways at any width from 320 to 1920 px. | `check --browser` "fit at nine widths (L1)" |
| L2 | Every tap target is at least 44 px. | `check --browser` (Continue, the map's buttons) |
| L3 | Nothing is drawn on top of anything else: no text across text, no name across a label, no list across something to tap. Text over the picture is the design; a card with its own background may cover what is behind it. A screen taller than the text panel scrolls instead of squeezing. | `check --browser` "overlap (L3)" |
| L4 | Words are readable on what they sit on: the story's text on the page, on buttons and on cards at a contrast of at least 4.5 to 1. | the config check (`theme.colors`) |
| L5 | Only the game page is locked in place. Every other page (the choice map, What changed, the make page, a story's own pages) scrolls like any page, to its last line, with a finger and with a wheel, and never sideways. | `check --browser` "pages scroll (L5)" |

## Agents

| # | Rule | Held by |
|---|---|---|
| G1 | An agent sees only what a person sees: never a hidden value. | `check`: walk (played by an agent through the agent door) |
| G2 | An agent is held to a pace floor: a minimum time on each screen, from its word count, and before each choice. | the engine; `check`: walk |
| G3 | A story says which seats it offers (watch, together, crew) and which characters an agent may play. The engine refuses any other seat, and any move outside it. | the config check; the engine |
| G4 | A run an agent or a chain touches is held and re-played by the Worker, never taken on the browser's word. | the config check (refused until Worker-held runs are built) |

## Small games

Between the big choices a story gives the reader small things to do. The library: a choice against a countdown, one tap in time, press and hold, keep hold, trace a line, throw the die, three to pick from, drag to read, and gather (a short game of its own). The reference for how one should feel is a press-and-hold that comes up with its passage, waits while the reader reads, and finishes what the reader starts.

| # | Rule | Held by |
|---|---|---|
| M1 | The input matches the action. The game is picked from the verb: what the reader's hand does is what the character does (push: press and hold; hang on: keep hold; tie or cut: trace; chance it: the die; pick blind: three to pick from; round up: gather). A point may name its verb (`"verb"` in `chapter.json`), and the check prints each game beside it. | `check` games (the list of each game and its verb, for the author to read over) |
| M2 | Never the same small game twice in a row, on any road, inside a chapter. A plain choice between two of them does not break the row. | `check` games (a warning; a failure with `"rules": { "games": "strict" }`) |
| M3 | A chapter brings in at most one kind of small game the story has not used before. A demo story is let off: it is there to show the range. | `check` games (the same) |
| M4 | Every small game keeps the same three promises. A started action always finishes (a press is never cut off, a throw lands, a turn completes, a round runs to its end). A tap on the words (Continue) never resets it. And the time to read scales with the passage: a game against the clock waits out the reading time (R1), one with no clock comes up only when the words are out (its room held from the first word, R12), and nothing can be done twice. | `check` reading; `check --browser` "every moment against the clock", "small games (M4 M5)" |
| M5 | A full-screen game never covers words the reader has not finished. It opens on the reader's own press of its button, and what it shows fits every screen. | `check --browser` "small games (M4 M5)" |

## Demo

For a story that is also a showcase of the engine (`features.demo`). The author's ruling, 2026-11-14: someone who opens the link should know within a minute that this is a tool they could put their own story into.

| # | Rule | Held by |
|---|---|---|
| D1 | The pill ("Build your own story ↗") is on every screen, small, in one place: top left, under the narrator's face in a chapter someone else tells, and like Settings not while a countdown runs. It never covers words or a button. The intro under the title is one line. | `check --browser` "demo mode" (the pill at nine widths on the title, a line, a choice, a narrator's chapter and the end cards) |
| D2 | A demo note sits inside the panel, in the layout, above the question it is about, with an arrow down at the options: at a choice a later chapter reads, and at the first small game of each kind. It is there from the first moment of the screen, so nothing moves when it shows, and it never covers words or a button. Its × hides it and keeps its room until the next screen. Each note shows once a run. | `check --browser` "demo mode" (each note at nine widths; a real tap on ×) |
| D3 | A payoff note sits above the paragraph where a carry pays off (`# payoff:<value>`), in the same style, from the first moment of the screen. It names the earlier choice in that chapter's recap words. | `check` carries (a payoff tag names a value its chapter reads); `check --browser` "demo mode" |
| D4 | Demo notes never hide a choice's real stakes: they say a choice carries, and where, never which option is better. Each end card says which carries the chapter made and where they land, and which came back in it; the last says how to make your own. | the engine's own words (`engine/core/demo.js`); `check --browser` "demo mode" (the end cards) |
| D5 | One switch turns all of it off for a story (`features.demo`), and one setting turns the notes and the end-card cards off for a player (Settings, "Demo notes"); the device remembers. | `check --browser` "demo mode" (the setting, then a reload) |
| D6 | A demo story reads with no effort, so attention goes to what the engine does: short sentences (18 words at most unless the story sets its own limit) and plain words. A story may list its own words that are not hard for its readers (`plain.allow`). (The author's ruling, 2026-11-14: the first demo story was hard to follow.) | `check` plain language (every screen by its ID; warnings, or failures with `"plain": { "strict": true }`) |

## Release

| # | Rule | Held by |
|---|---|---|
| P1 | Everything goes to the preview first. A chapter goes live only on the author's own typed words. | `every-road deploy` (preview only); `every-road promote` (asks) |
| P2 | Nothing leaves the player's browser unless they share it. | the read API answers from the device |
| P3 | A player whose idea is used is credited, by name, where it shows. Ask them first. | the What changed page (`content/shared/changes.json`) |

## How a new note is handled

1. Add it above, one line, with who said it and the date.
2. Sweep it across every chapter: it belongs in the shared engine or the shared look, not in one chapter's story. Look for anything one chapter does differently (a style, a timer, a sound) and bring it in line.
3. Add or change the check that holds it, and name that check in the last column.
