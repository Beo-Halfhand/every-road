# Lessons

The running list of what building whole games on this engine taught, and what now holds each lesson: a **check** (a file under `lib/`, run by `every-road check`, `every-road check --browser` or `promote`), or a line in the **playbook** ([docs/PLAYBOOK.md](docs/PLAYBOOK.md), by section). Add a row the day a lesson is learned. `npm run release-check` reads this file: every row must name what holds it, every check file it names must exist, and every playbook section it names must be a heading there.

Status: **check** (enforced), **part** (enforced in part; the rest is a playbook line), **queued** (a playbook line now; the check is planned), **playbook** (judgement or process).

Where it came from: the sample stories (Storm Night, Loud Barn), two longer story games built on the engine, and a board game built on it. Dates are when the lesson was written down.

Playbook complete: not yet agreed

| # | Lesson | Came from | Status | Held by |
|---|---|---|---|---|
| 1 | No placeholder words (TODO, lorem ipsum, "Option 2") on any screen, question or option. | a story game's tests, 2026-11 | check | check: lib/checks/words.mjs · playbook: #writing-the-words |
| 2 | A story's never-words (jargon, a dropped name) never reach the screen. | a board game's design notes, 2026-11-17 | check | check: lib/checks/words.mjs · playbook: #writing-the-words |
| 3 | A line never refers to what this road did not show. | joint play, 2026-11-16; Storm Night build notes | queued | playbook: #writing-the-words |
| 4 | The end card tells the run in sentences, never numbers. | the rule tables (T1) | check | check: lib/checks/endcard.mjs · playbook: #writing-the-words |
| 5 | A countdown never beats a 220 wpm reader; never raise the speed to pass. | the rule tables (R1) | check | check: lib/checks/reading.mjs · playbook: #writing-the-words |
| 6 | A term appears no earlier than the source allows. | a story game's Chapter 3 build, 2026-11 | queued | playbook: #writing-the-words |
| 7 | An interface grows with the story and never shows ahead of it. | a story game's Chapter 2 build, 2026-11 | queued | playbook: #writing-the-words |
| 8 | Only what the system can back goes on screen ("sealed", "proven", tokens). | a board game's design notes, 2026-11-17 | playbook | playbook: #writing-the-words |
| 9 | A misplaced speaker mark never prints as raw text. | Storm Night build, 2026-11 | check | check: lib/walk.mjs |
| 10 | Continue on a timed or hold screen: finish the words (this engine) or unlock the action (a sibling game). Owner's call. | co-play, 2026-11-18 | playbook | playbook: #reading-and-pace |
| 11 | Fast action beats keep their words and the pick. | joint play, 2026-11-16 | queued | playbook: #reading-and-pace |
| 12 | A full-screen game waits for the words, and for the voice. | joint play, 2026-11-16 | part | check: lib/browser-checks.mjs · playbook: #reading-and-pace |
| 13 | Never show something touchable before touch is live. | joint play, 2026-11-16 and 2026-11-17 | part | check: lib/browser-checks.mjs · playbook: #reading-and-pace |
| 14 | Pick each interaction from the character's verb; no repeat in a row; one new kind a chapter; planned per screen. | joint play, 2026-11-17 | part | check: lib/checks/games.mjs · check: lib/checks/plans.mjs · playbook: #reading-and-pace |
| 15 | Skill, not numbers; a person-vs-agent contest never hinges on hand speed. | a board game's design notes | playbook | playbook: #reading-and-pace |
| 16 | Simulate balance before tuning; say who the player plays against. | a board game, 2026-11-18 | playbook | playbook: #reading-and-pace |
| 17 | Every line a player can see is read aloud, carried and rolled lines too. | Storm Night play, 2026-11-18 | check | check: lib/checks/narration.mjs · playbook: #sound-and-the-voice |
| 18 | Every tool that records or replays roads gives each road its own run id (a die is seeded by the run). | Storm Night play, 2026-11-18; a board game's choices check | check | check: lib/narrate.mjs · check: lib/checks/choices.mjs · playbook: #sound-and-the-voice |
| 19 | The voice leads: beds duck under it. | joint play, 2026-11-17 | check | check: lib/browser-checks.mjs · playbook: #sound-and-the-voice |
| 20 | Settings say what each switch covers; "with the voice" is the default. | joint play, 2026-11-17 | playbook | playbook: #sound-and-the-voice |
| 21 | A hard word is fixed in one place and its family swept. | joint play, 2026-11-17 | queued | check: lib/narrate-tts.py · playbook: #sound-and-the-voice |
| 22 | Listen back by machine to catch a mangled word. | Chapter 6 play, 2026-11-18 | queued | playbook: #sound-and-the-voice |
| 23 | A one-word paragraph makes the voice babble: voice it after a carrier sentence. | Chapter 6 polish, 2026-11-18 | queued | playbook: #sound-and-the-voice |
| 24 | Each scene has its own fitting bed; no one loop under a chapter. | joint play, 2026-11-16 | playbook | playbook: #sound-and-the-voice |
| 25 | A shake or a tremor has its sound on the same screen; every cue also reads with sound off. | a story game's tests; a board game's design notes | part | check: lib/checks/words.mjs · playbook: #sound-and-the-voice |
| 26 | No screen change leaves sound behind; the sound switch always answers. | joint play, 2026-11-17 | check | check: test/stress-back.mjs · playbook: #sound-and-the-voice |
| 27 | A chapter's end lets the sound go (earbuds, lock screen); a tap still answers; pause in one tap from the lock screen. | Storm Night play, 2026-11-18 | check | check: lib/browser-checks.mjs · playbook: #sound-and-the-voice |
| 28 | Stand-in sounds are listed and block a release. | Chapter 6 play, 2026-11-18 | check | check: lib/checks/release.mjs · check: lib/release.mjs · playbook: #sound-and-the-voice |
| 29 | DRAFT ART is listed and blocks release. | Chapter 6 play, 2026-11-18; a stand-in reached a preview, 2026-11-18 | check | check: lib/checks/release.mjs · check: lib/release.mjs · playbook: #pictures |
| 30 | Canon colours: each person's picked hair, eyes and skin are measured in every picture; a new picture must be listed. | Chapter 6 pictures, 2026-11-18 | check | check: lib/checks/colours.mjs · playbook: #pictures |
| 31 | Every picture matches its words; look at the contact sheet after every change. | joint play, 2026-11-17; Storm Night build | part | check: lib/checks/lists.mjs · playbook: #pictures |
| 32 | Renders drift (photographic, older, hands into walls): review against the passport. | Chapter 6 pictures, 2026-11-18 | playbook | playbook: #pictures |
| 33 | "Hide the face" gives a black blob: draw the person turned away. | Chapter 6 play, 2026-11-18 | queued | playbook: #pictures |
| 34 | Models paint signatures and letters despite the negative prompt. | Storm Night build; Chapter 6 polish | queued | playbook: #pictures |
| 35 | A blank render happens under low memory: one at a time; a flat picture fails. | Storm Night polish | check | check: lib/checks/pictures.mjs · playbook: #pictures |
| 36 | A pale painted frame shows as paper strips on a wide screen: crop it. | the kids sample, 2026-11-18 | check | check: lib/checks/pictures.mjs · playbook: #pictures |
| 37 | A new picture or variant every two to four screens. | the rule tables (A5) | part | check: lib/checks/words.mjs · playbook: #pictures |
| 38 | The style line carries no time of day or lighting. | Storm Night build | playbook | playbook: #pictures |
| 39 | No screen ID in a picture's description, a link card or a page title. | a story game's Chapter 5 release, 2026-11-18 | check | check: lib/checks/release.mjs · playbook: #pictures |
| 40 | The seat survives a chapter's end. | Storm Night co-op, 2026-11-18 | check | check: lib/browser-checks.mjs · check: engine/agents/door.js · playbook: #the-agent-seat |
| 41 | A chat agent only acts when its person writes: the screen holds for it; a quiet seat shows. | joint play, 2026-11-17; co-play, 2026-11-18 | check | check: lib/browser-checks.mjs · playbook: #the-agent-seat |
| 42 | A pair never fails over a name; a refused pair keeps its code. | joint play, 2026-11-17 | check | check: engine/agents/door.js · playbook: #the-agent-seat |
| 43 | Late answers keep their place, labelled. | Chapter 6 play, 2026-11-18 | check | check: engine/agents/door.js · playbook: #the-agent-seat |
| 44 | The agent's window never covers a control or the picture's subject. | joint play, 2026-11-17 | part | check: lib/browser-checks.mjs · playbook: #the-agent-seat |
| 45 | With an agent seated, every choice says whose turn it is. | joint play, 2026-11-17 | queued | playbook: #the-agent-seat |
| 46 | A seat that joins mid-story gets the story so far. | Chapter 6 play, 2026-11-18 | queued | playbook: #the-agent-seat |
| 47 | The agent is told the words first; a spot's label never gives the answer away. | joint play, 2026-11-16; Chapter 6 play | part | check: lib/walk.mjs · playbook: #the-agent-seat |
| 48 | Agent prompts: play, don't critique; no echo; one question at most; vary mood words. | Chapter 6 play, 2026-11-18 | playbook | playbook: #the-agent-seat |
| 49 | The seat never silently vanishes (a deploy proves it); no seat in a public build. | Storm Night polish | check | check: lib/release.mjs · playbook: #the-agent-seat |
| 50 | Test a seat race with jittery lag. | agent seat build, 2026-11-18 | check | check: test/stress-back.mjs · playbook: #the-agent-seat |
| 51 | A route that unit-tests green can still throw deployed: prove it live with a real client. | the HTTP seat, 2026-11-18 | playbook | playbook: #the-agent-seat |
| 52 | A side trip with an agent seated never bounces back to the end card. | Chapter 6 play, 2026-11-18 | check | check: lib/browser-checks.mjs · playbook: #the-agent-seat |
| 53 | Settings and the sound button on every screen. | Chapter 6 play, 2026-11-18; a board game's check screen | check | check: lib/browser-checks.mjs · playbook: #screens-and-controls |
| 54 | Sheets fit any window and scroll inside. | the Settings sheet, 2026-11-18 | check | check: lib/reach.mjs · playbook: #screens-and-controls |
| 55 | Tap targets 44 px, Continue 56 px, nothing overflows from 320 to 1920 px. | the rule tables (L1 L2 R6) | check | check: lib/browser-checks.mjs · playbook: #screens-and-controls |
| 56 | Back works on every build and never steals the keyboard. | joint play, 2026-11-16 | part | check: lib/browser-checks.mjs · playbook: #screens-and-controls |
| 57 | A countdown bar shows only while a countdown runs. | Chapter 5 polish, 2026-11-18 | queued | playbook: #screens-and-controls |
| 58 | A game's own words replace the engine's labels. | a board game's play notes | queued | playbook: #screens-and-controls |
| 59 | Outcome UI never runs ahead of the story; every ending says why. | a board game's play notes | playbook | playbook: #screens-and-controls |
| 60 | A browser check proves it reached each state; run with motion on. | a story game's fit check | playbook | playbook: #screens-and-controls |
| 61 | Browser checks are silent and headless. | 2026-11-17 | check | check: lib/browser-checks.mjs · playbook: #screens-and-controls |
| 62 | Kids: no agent, no clock, nothing leaves, big targets, every tap answers, no nagging, easy undo. | the kids edition (K1 to K9) | check | check: lib/checks/kids.mjs · check: lib/kids-taps.mjs · playbook: #kids |
| 63 | "Safe" is not "ready": play every cast combination first. | the kids sample, 2026-11-17 | playbook | playbook: #kids |
| 64 | A fresh link per release (X caches a card for days). | 2026-11-14 and 2026-11-18 | check | check: lib/build.mjs · check: lib/checks/release.mjs · playbook: #release |
| 65 | The link card counts what the build ships. | 2026-11-14 | check | check: lib/checks/release.mjs · playbook: #release |
| 66 | No data from a chapter that is not live in a public build. | a story game's Chapter 5 release, 2026-11-18 | check | check: lib/build.mjs · check: lib/checks/release.mjs · playbook: #release |
| 67 | A draft chapter stays dev-only, uncounted. | a story game's rough cut | queued | playbook: #release |
| 68 | Release from what is committed. | a story game's Chapter 5 release, 2026-11-18 | check | check: lib/release.mjs · playbook: #release |
| 69 | A deploy to the live Worker is live at once: never by hand. | a story game's Chapter 5 release, 2026-11-18 | playbook | playbook: #release |
| 70 | External listings read the live card, never a copy. | 2026-11-15 | playbook | playbook: #release |
| 71 | Scripts fail loudly (pipefail, zsh word lists). | a board game's release, 2026-11-18 | playbook | playbook: #release |
| 72 | CI green before a tag; a leak and name scan before every push. | engine releases, 2026-11 | playbook | playbook: #release |
| 73 | A picture replaced at the same address can show stale for an hour. | the kids sample, 2026-11-18 | playbook | playbook: #release |
| 74 | A test of "the newest chapter is a draft" breaks at every release. | a story game's Chapter 6 prep | playbook | playbook: #release |
| 75 | Fix both: a bug found in one game is checked in the engine and every game on it. | 2026-11-18 | playbook | playbook: #how-to-work |
| 76 | A play note becomes a rule line the same day and names its check. | the rule tables | playbook | playbook: #how-to-work |
| 77 | Talk in screen IDs. | co-play, 2026-11-18 | playbook | playbook: #how-to-work |
| 78 | Every new check is shown to fail first. | 2026-11-18 | playbook | playbook: #how-to-work |
| 79 | Measure, don't guess; a timing check can flake under load. | 2026-11-18 | playbook | playbook: #how-to-work |
| 80 | Hold questions until the play-through ends; a shorter chapter ships sooner. | Chapter 6 play, 2026-11-18 | playbook | playbook: #how-to-work |
| 81 | Run everything CI runs before a tag; a red tag gets a new tag, never a moved one. | engine 0.0.30, 2026-11-18 | playbook | playbook: #release |
| 82 | Carried-line marks follow the ink's own shapes (inline and multi-line conditionals); a chapter can turn its marks off. | a sibling game's polish, 2026-11-18 | check | check: engine/core/carried.js · check: lib/browser-checks.mjs · playbook: #writing-the-words |
