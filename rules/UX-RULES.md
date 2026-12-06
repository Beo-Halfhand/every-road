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
| R13 | No countdown starts before what it is about can be seen. A clock does not move, and the short lead before it does not count, until its picture is in and its targets are drawn: the options under a passage; on the picture, the thing to hold, to lift or to whistle along; at a round-up, a lit marker. And a marker has to show on the ground it sits on: a ring has a dark edge as well as a bright one, and the one to tap is wide and pale, so it reads on gold grass as well as on dark. (A playtest, 2026-11-16: "the lights on the horses didn't show until the timer was halfway down". The rings were thin amber on gold grass, and the clock ran whether they could be seen or not.) | `check --browser` "no clock before its targets (R13)" |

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
| A9 | Weather and light, quietly. A screen may put the hour's light and weather over its picture (`sky:<name>`: dusk, the dark coming on, rain that builds, lightning, a lantern's glow, first light, mist, gold). No new art: the same picture moves through its night. Every change eases in over a couple of seconds. Lightning is one soft flash at a time, seconds apart, with its thunder after it; never a strobe. The layer takes no tap and never leaves the picture. With motion reduced there is no rain and no flash, and the tint and the light still say what hour it is. | `check` lists (a sky the engine does not have fails); `check --browser` "weather and light (A9)" |
| A10 | Small sounds, rare and quiet. A cue is a short recording played once on a moment that earns it (a latch, a bark); a stir is a sound heard now and then under a scene (an animal out in the field, a drip, far thunder), no more often than every 4 seconds and never loud. A recording is public domain or your own, with a row saying where it came from, like a bed. | `check` lists (a cue with no source row, a stir too often or too loud, fail); `check` generations |
| A11 | The sound is the reader's. Nothing sounds, no audio is set up and no sound file is fetched before their first tap, even on a page that goes into the story by itself. One tap on the mute button turns it all off, from any screen; Settings has how loud. The device keeps both. With sound off nothing is fetched and nothing waits to play. | `check --browser` "the reader's sound: first tap, mute, volume (A10 A11)" |
| A12 | The voice leads, and is the reader's. Where a story is read aloud: the voice starts with the screen and the words come in with it (they are its captions and stay on screen); the music and the place's sounds step back while it speaks and come back after; a tap that moves on stops it at once. Settings says it plainly, in three rows: Narration (On, Off), Voice volume, Music volume, and nothing more (no "all at once"). Sound off is all sound, the voice too. Reduced motion puts the words up at once and the voice still reads. Nothing waits on the voice: a clip not in within 1.4 s is skipped, and an agent's seat is told a line is playing but never held up by it. | `check --browser` "narration" (Chromium and WebKit, silent); `npm test` narration |
| A13 | The voice's speed is the reader's. Settings > Voice speed: 1×, 1.25×, 1.5×, 2× with the pitch kept (up to 1.5× on iOS and Safari, where 2× dropped the voice); kept on the device. A new speed says the line playing now again at that speed; the words keep pace; a countdown's reading time waits for what the voice still has to say. (0.0.33, from a sister game) | `check --browser` narration: voice speed; `npm test` voice speed |
| A8 | A bed may change mid-scene (`bed:<kind>`) for a story told within it or a flashback, with the same long crossfade, and come back (`bed:back`). The place's own sound goes away while the story takes the player out of it, and returns with the present. | `check` lists; `check --browser` "sound beds" |

## Layout

| # | Rule | Held by |
|---|---|---|
| L1 | Nothing breaks mid-word, overflows or scrolls sideways at any width from 320 to 1920 px. | `check --browser` "fit at nine widths (L1)" |
| L2 | Every tap target is at least 44 px. | `check --browser` (Continue, the map's buttons) |
| L3 | Nothing is drawn on top of anything else: no text across text, no name across a label, no list across something to tap. Text over the picture is the design; a card with its own background may cover what is behind it. A screen taller than the text panel scrolls instead of squeezing. | `check --browser` "overlap (L3)" |
| L4 | Words are readable on what they sit on: the story's text on the page, on buttons and on cards at a contrast of at least 4.5 to 1. | the config check (`theme.colors`) |
| L5 | Only the game page is locked in place. Every other page (the choice map, What changed, the make page, a story's own pages) scrolls like any page, to its last line, with a finger and with a wheel, and never sideways. | `check --browser` "pages scroll (L5)" |
| L6 | A sheet (Settings, the chapter list, the save slots) is never taller than the window it opens in: it scrolls inside itself, at most about 85% of the screen tall, with the way out of Settings always on the screen, and it is a centred dialog wherever there is room (a tablet, half a desktop screen). Nothing is cut off at the top or the bottom, in portrait or landscape, at any size from a 360 px phone to a desktop. | `check --browser` "sheets fit and are reachable (L6)" (every control on a sheet is scrolled into reach and found to be what a finger would touch) |
| L7 | Mute and Settings are top right on every screen: the title, a countdown's choice and a full-screen game's included (a full-screen game starts below the bar). While any sheet is open, every clock stands still: the countdown, a keep-hold's pull, a game's clock; it goes on from where it was when the sheet closes. (0.0.33) | `check --browser` "Settings on a countdown", the every-screen check |
| L8 | Peek: held (the eye in the top bar, a still press on the picture, Space), the words fade so the whole picture shows, and come back on letting go. A Space press is still Continue; Enter on a top-bar button is that button's. On a wide screen with a mouse, the words' window moves by its top 18 px only (never a button, never a press with no place); a drag is never Continue; Recenter and a new scene put it back. Spots and rings stay clear of the top bar and the faces. (0.0.33) | `check --browser` "Peek and the window moved" |

## Agents

| # | Rule | Held by |
|---|---|---|
| G1 | An agent sees only what a person sees: never a hidden value. | `check`: walk (played by an agent through the agent door) |
| G2 | An agent is held to a pace floor: a minimum time on each screen, from its word count, and before each choice. | the engine; `check`: walk |
| G3 | A story says which seats it offers (watch, together, crew) and which characters an agent may play. The engine refuses any other seat, and any move outside it. | the config check; the engine |
| G4 | A run an agent or a chain touches is held and re-played by the Worker, never taken on the browser's word. | the config check (refused until Worker-held runs are built) |
| G5 | Looking is never leaving. With an agent seated, the choice map opens over the story in the same page: the seat, the agent's window and its key stay as they are, and the agent is told the person is looking at the map. The agent can read the same map in words (`GET …/map`): what the person's map shows, and no more. | unit test; `check --browser` "the live seat: the map, a new code, last heard" |
| G6 | A quiet seat shows. The agent's window says when the agent last called ("last heard 2 min ago") whenever it is not listening. The opened window has "New code for <name>": a fresh code for the same seat, which is not taken back; the next pair takes the place of the old key. | the same |
| G7 | A quiet agent keeps its seat. A chat agent, which only gets a turn when its person writes to it, is never looked at as dropped: the seat is kept while its key is good, however quiet. It ends only when the person takes it back, the agent leaves (`POST …/leave`), a new code is used, or the agent has said nothing of any kind for 30 minutes (decided when the person's screen next asks, never while the agent calls). The window says "<name> is still seated (last heard 12 min ago)"; a nudge or a question waits for it and the talk thread is kept; a hand-off is open to it ("takes it when it next checks in"). An ended seat answers its key 403 with why (`ended`: person, left, quiet, code), and Settings says why until a new seat. A 409 "not on screen" is a screen behind, never the end. | unit test "the live seat for a chat agent"; `check --browser` "the live seat: a chat agent, a stale answer, a seat that ends" |
| G8 | The door is also an MCP server for tool agents (`every-road mcp`): look, say, suggest, act, point, map, leave, pair, read. Identity is given at launch; the key is kept by the server in a seat file (mode 600) and is never in an answer, on stdout or on stderr; a restarted host stays seated; each tool has a title, hints and a closed schema with lengths; an unknown tool is -32602. It is documented on `/agent/`. | unit test "the MCP server over stdio" and "the MCP tool list" |
| G9 | Out-of-date answers are dropped. A counter goes up the moment the person sends a move or a step back; an answer about the held run that was asked before the latest one is a press out of date, and is asked again; a reply to a move is used only if nothing was sent after it. The screen is never re-played from news that is older than what the person just did. | `check --browser` (the stale answer); `npm run stress` |

## Small games

Between the big choices a story gives the reader small things to do. The library: a choice against a countdown, one tap in time, press and hold, keep hold, trace a line, throw the die, three to pick from, drag to read, and gather (a short game of its own). The reference for how one should feel is a press-and-hold that comes up with its passage, waits while the reader reads, and finishes what the reader starts.

| # | Rule | Held by |
|---|---|---|
| M1 | The input matches the action. The game is picked from the verb: what the reader's hand does is what the character does (push: press and hold; hang on: keep hold; tie or cut: trace; chance it: the die; pick blind: three to pick from; round up: gather). A point may name its verb (`"verb"` in `chapter.json`), and the check prints each game beside it. | `check` games (the list of each game and its verb, for the author to read over) |
| M2 | Never the same small game twice in a row, on any road, inside a chapter. A plain choice between two of them does not break the row. | `check` games (a warning; a failure with `"rules": { "games": "strict" }`) |
| M3 | A chapter brings in at most one kind of small game the story has not used before. A demo story is let off: it is there to show the range. | `check` games (the same) |
| M4 | Every small game keeps the same three promises. A started action always finishes (a press is never cut off, a throw lands, a turn completes, a round runs to its end). A tap on the words (Continue) never resets it. And the time to read scales with the passage: a game against the clock waits out the reading time (R1), one with no clock comes up only when the words are out (its room held from the first word, R12), and nothing can be done twice. | `check` reading; `check --browser` "every moment against the clock", "small games (M4 M5)" |
| M6 | The picture answers a hold. Where a press-and-hold or a keep-hold is about a thing in the picture, the chapter says where it is (`"ring"`): an amber ring sits on it and is one more way to press, and the picture pushes slowly in toward it while it is held and eases back when it is let go. A keep-hold on the picture has no bar: it trembles while it is held against the pull, and letting go is a flinch (the picture jerks back and the let-go option is taken at once); a finger's bounce is not one. A miss is felt, not punished. With motion reduced the picture does not move and the bar says it all. | `check --browser` "the picture answers a hold (M6)" |
| M7 | A gesture the reader has not made before is shown before it is timed. A game may open with one plain line and a hand that makes the gesture once (the lift: the swing along its arc). Its clock stands still until the hand has finished, or the reader has taken hold. | `check --browser` "small games (M4 M5)": the lift, never touched |
| M5 | A full-screen game never covers words the reader has not finished. It opens on the reader's own press of its button, and what it shows fits every screen. | `check --browser` "small games (M4 M5)" |
| M8 | A screen change takes the whole old screen with it. Going on, Back, a jump and a re-play from the agent seat end the old screen's words and voice, its countdown, its hold or grip and their listeners, its ring and cover, its full-screen game and every game sound still going (a whistle's tone ends with its game). A tap or a key in the 160 ms after a screen is replaced was aimed at the screen that has just gone, and is let fall. | `npm run stress` (nothing of another screen is left); unit tests |
| M9 | A quick tap on a hold or a grip while the words are still coming is Continue, as on any other screen. Once the pull has begun a press is the grip, never Continue. | `check --browser` "every moment against the clock" |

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

## Kids (the kids edition, docs/KIDS.md)

- **K1** No agent: no seat, no pairing, no agent page, none of the seat's code in the build, a Worker that serves files only.
- **K2** No clock anywhere: no countdown, no press-and-hold, no keep-hold, no small game with seconds of its own.
- **K3** Nothing leaves the device: every request a play-through makes is for the story's own files.
- **K4** No choice that punishes: every road is a different way to a good ending.
- **K5** Big targets: options at least 72 px tall, every other button at least 44 px, cards and stickers sized from the screen.
- **K6** Read aloud: the words of a screen are up at once (or come in with a voice, as captions); the picture sits above the words at every size; with motion reduced nothing on the picture moves.
- **K7** Every tap answers: everything a child can tap gives instant feedback, a sound and a small motion (a wiggle, a hop, a sparkle; a soft glow where motion is reduced): the title, a character, a card, a slot, the picture, the words, every button and switch, Continue, Back. Picking an animal plays its sound, and so does tapping it in any scene. No dead taps. Every choice the child made shows up later, in the words, the pictures and the sounds. (`check`: every card has a sound and every pick is used later; `check --browser` "the kids edition (K7 to K9)" taps everything on every screen and fails on any tap that made no sound or showed no motion.)
- **K8** Delight, not compulsion: rewards are small and immediate (a sound, a motion, one small celebration at the end that plays once and is then still). No streaks, no "come back tomorrow", no random prizes, no scores, no endless loops, no notifications, nothing that nags. A grown-up should feel good handing it over. (`check`: the words, the config and the page are searched for them; `check --browser`: the end is still after its celebration.)
- **K9** Easy undo: a big, friendly Back (64 px at least) on every screen but the title, and on the cards, Settings and every list, so a wrong tap is never a dead end. Back unmakes the last pick: a place or a friend can be chosen again. From the first page it goes to the title. (`check --browser`: the size of every Back; a place, a friend and a later choice are each made again after Back.)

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
