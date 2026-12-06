# The Author's Playbook

What building whole story games on this engine taught. Each lesson is either a check (`every-road check`, `every-road check --browser`, or a refusal by `promote`) or a line here. The running list, with where each lesson came from and what holds it, is [LESSONS.md](../LESSONS.md). The rule tables the checks enforce are in [rules/UX-RULES.md](../rules/UX-RULES.md).

A line marked **(checked)** is held by a check; you only need to know what it means when it fails. A line marked **(check queued)** is a check not built yet: hold it by hand until it is. A line with neither mark is judgement, and stays yours.

## Writing the words

- **A line never refers to what this road did not show.** A reply about "the back of my neck" when the neck question was never asked; a thought that is true on one road only. Read two opposite roads printed out (`every-road print`) before a chapter is done: the first option every time, then the last. (check queued: a `# needs:` tag on such a line, which the walk enforces)
- **No placeholder words on screen** (checked: "words on screen"). TODO, TBD, lorem ipsum, "Option 2", a bare "Outcome A". Ink reads a line that *starts* with `TODO:` as its own note, which is never shown, so the check looks at what the walk saw.
- **Never-words.** A story keeps its own list of words that must never be on screen (`rules.neverWords` in story.config.json: a system's jargon such as hash or ZK, a name the story dropped). (checked: "words on screen")
- **The end card tells the run in sentences**, never numbers or grades. (checked: "endcard")
- **A countdown never beats a reader at 220 words a minute.** Cap the passage before a timed choice; never "fix" the check by raising the reading speed. (checked: "reading", browser "reading time (R1)")
- **A term appears no earlier than the source allows.** A word the story only earns in Chapter 4 does not slip into Chapter 1. Keep a glossary with the chapter each term arrives in. (check queued: a glossary with `firstChapter`, enforced over the walk)
- **An interface grows with the story.** A button, a meter or a system screen never shows before the chapter that brings it in. (check queued: tag-gated UI, enforced by the walk)
- **Carried lines are marked** "from Chapter N" wherever the words come from an earlier chapter's choice: inline `{cond: a|b}` and multi-line `{ cond:` … `- else:` … `}` blocks alike (checked: "carried lines are marked"). A chapter told by someone with no interface can turn its marks off with `"carriedMarks": false` in chapter.json.
- **Only what the system can back goes on screen.** "Sealed" only once the seal exists; "proven" only for what is proven, not what a house attests; a token is named only when it is real.

## Reading and pace

- **Continue and a skip.** In this engine Continue finishes the words (R11), and a timed choice's clock does not start early. A sibling game found players expect Continue on a timed or hold screen to *unlock the action at once*, with the voice fading. Decide per story; if you want the sibling's behaviour, ask for it as an engine option. (owner's call: open)
- **Fast action beats keep their words.** After a timed or hold action, the lines before it and the player's pick stay readable until the next Continue. (check queued: browser, after an action)
- **A full-screen game waits for the words above it**, and for the voice where it reads aloud. (checked: browser "small games (M4 M5)"; the wait for the voice is check queued)
- **Never show something touchable before touch is live.** When the interaction is on the picture, a quiet cue replaces a button; never a ring that does not answer yet. (checked in part: R13, M6; check queued: a poll on every picture interaction)
- **Pick each interaction from the character's verb**, never the same small game twice in a row, at most one new kind of game a chapter, and the plan proposes the interaction for each screen before it is built. (checked in part: "games" M2 M3, "plans" signed)
- **Skill, not numbers.** Progression adds options and never bigger numbers; a contest between a person and an agent never hinges on hand speed.
- **Simulate balance before tuning**, and say on screen who the player is playing against.

## Sound and the voice

- **Every line a player can see is read aloud**, including lines only a die roll or an earlier chapter's choice shows. (checked: "narration") Every tool that records or replays roads gives each road its own run id, or every die rolls the same and those lines are never seen. (checked: the recorder and "choices" replay under each road's own id)
- **The voice leads.** Beds and stirs duck under it and come back after. (checked: browser "narration")
- **Settings say what each switch covers**: "Sound effects and music" apart from "Narration (voice)". "With the voice" is the default way to read.
- **One place for a hard word.** A mispronounced word is fixed once, only the clips holding it are made again, and every chapter is swept for the word's family (breathe, breathed, breathing). (check queued: a per-story pronunciation list the narration check holds clips to)
- **Listen back by machine.** Speech-to-text on each clip, compared with its words, catches a mangled name. (check queued: `narrate --listen`)
- **A one-word paragraph makes the voice babble.** Voice it after a carrier sentence and keep only the word. (check queued: a slow one-word clip is listed)
- **Each scene has its own fitting bed**; open air sounds like open air, and one loop never sits under a whole chapter.
- **A shake or a tremor has its sound on the same screen** (checked: "words on screen", a warning), and every cue also reads with sound off: a flash, a shake or a mark.
- **No screen change leaves sound behind**, and the sound switch always answers. (checked: M8, `npm run stress`)
- **A chapter's end lets the sound go.** The music fades and the earbuds and the lock screen are released until the next chapter or a side trip; a tap still answers. (checked: browser "settings and sound on every screen")
- **Stand-in sounds are listed** (`"standIn": true` on their row in public/sound/sources.json) and block a release. (checked: "release ready", promote)

## Pictures

- **DRAFT ART is listed and blocks release.** A placeholder card, or an art-list item marked `"draft": true` or `"standIn": true`, is listed chapter by chapter on every check; a live chapter that shows one fails, and `promote` refuses a chapter that does. (checked: "release ready", promote)
- **Canon colours.** A story with people whose looks are canon keeps art/colours.json: the picked tone of each person's hair, eyes and skin, and for every picture who in it shows them and where. Each box is measured; a new picture must be listed (with boxes, or "none"), so none skips the check. (checked: "canon colours")
- **Every picture matches its words** (tally marks drawn as tallies; night when the words say night). Look at the contact sheet (`every-road art sheet`) after every change. (checked in part: "lists")
- **Renders drift.** Toward photographs, toward older faces (a six-month-old reads as a toddler), hands into walls. Review the contact sheet against each person's passport before calling a picture done.
- **"Hide the face" gives a black blob.** Draw the person turned away (a hood, a shadow, hands in focus). A person whose face is never shown is held per screen. (check queued: a passport `face` rule)
- **Models paint signatures and letters** despite the negative prompt. Look at the corners of every picked take. (check queued: a text detector on the corners)
- **A blank render happens under low memory.** Render one picture at a time, check free memory first, and the check fails a nearly flat picture. (checked: "pictures")
- **A pale painted frame down a background's sides** shows as paper strips on a wide screen. Crop it; the crop keeps its shape. (checked: "pictures")
- **A new picture often.** A new picture or a visible variant every two to four screens and at every real shift. (checked: "words on screen" lists a run over `rules.maxSameBg`, default 4)
- **The style line carries no time of day or lighting**: it forces every picture into one light.
- **No screen ID in a picture's description**, a link card or a page title. (checked: "release ready")

## The agent seat

- **The seat survives a chapter's end.** The end card says `continues: true` and names the next chapter; the same key carries on. Tell agents so in /agent/, llms.txt and the MCP instructions. (checked: browser "the live seat: across a chapter's end", unit test)
- **A chat agent only acts when its person writes.** A nudge or a hand-off holds the screen with "tell it in your chat", Copy and Skip; a quiet seat shows "between turns, last heard …". (checked: G6 G7, browser "the live seat: a chat agent …")
- **A pair never fails over a name**: capitals are folded, and a refused pair keeps its one-use code. (checked: door unit tests)
- **Late answers keep their place**: labelled with the screen they were about, never applied to the screen now up. (checked: G9, stress)
- **The agent's window never covers a control** or the picture's subject. (checked in part: the overlap checks on seat states; check queued: every screen at three sizes with an agent seated)
- **With an agent seated, every choice says whose turn it is** and what happens if the agent is silent. (check queued)
- **A seat that joins mid-story gets the story so far**: each earlier chapter's recap as this run earned it, and its picks; a full read-back for a model with room for it. (check queued in this engine; a sibling game has it)
- **The agent is told the words first** and the picture as scene only; a spot's label never gives the answer away. (checked in part: neutral spot names, G1)
- **Agent prompts**: play, do not critique the writing; no echo of itself; at most one question in a row; vary the mood words. This lives in the seat's own prompt (see SEAT-API.md).
- **The seat never silently vanishes.** A deploy pairs, observes and takes the seat back, or it has failed. (checked: deploy's seat smoke test) No seat in a public build. (checked: K1, the live Worker)
- **Test a seat race with jittery, uneven lag**; a fixed delay never reproduces it. (checked: `npm run stress -- --seat --lag 200`)
- **A route that unit-tests green can still throw when deployed.** Prove a new transport on the deployed preview with a real client before calling it done.

## Screens and controls

- **Settings and the sound button on every screen**: story, end card, title card, side trip, seat panel, code screen, notices. Pausing is one tap, from the lock screen or an earbud too. (checked: browser "settings and sound on every screen")
- **Sheets fit any window**, scroll inside, and the way out stays in view. (checked: L6)
- **Every tap target is 44 px or more**, Continue 56 px on a phone, nothing overflows from 320 to 1920 px. (checked: fit, continue, overlap)
- **Back works on every build** and never steals the keyboard. (checked in part: dev Back, K9)
- **A countdown bar shows only while a countdown runs.** (check queued)
- **A game's own words replace the engine's** "Chapter · Scene" and "Replay chapter" where it has its own vocabulary. (check queued with the `labels` setting)
- **Outcome UI never runs ahead of the story**, and every ending says why it ended.
- **A browser check proves it reached each state** before it measures it, and runs with motion on, as players have it.
- **Browser checks are silent and headless**, and never use the window the person is playing in. (checked: the browser checks refuse to run with sound)

## Kids

- **No agent, no clock, nothing leaves the device, big targets, every tap answers, no nagging, easy undo.** (checked: "kids", K1 to K9)
- **"Safe" is not "ready."** Play every combination of the cast before a kids listing goes on.

## Release

- **A fresh link per release.** X keeps a page's card for days, a failed one too. Post the share link `promote` prints (card.json `share`: the page with a mark that changes whenever the card does). (checked: "release ready")
- **The link card says what the build ships**: the count of playable chapters is the public build's own. (checked: "release ready")
- **No data from a chapter that is not live in a public build**: no narration manifest or clip, no picture only it shows, no description of it, no sentence of its words. (checked: the public build leaves them out; "release ready" looks)
- **A draft chapter stays dev-only** on the preview, uncounted on the card. (check queued: a `draft` stage)
- **Release from what is committed.** `promote` refuses a story folder with uncommitted changes. (checked: promote)
- **"Stage, check, go" does not hold on the live Worker**: a deploy there is live at once. `promote` runs every check before it deploys; do not deploy the live Worker by hand.
- **External listings match the release.** A portfolio card or a blurb reads the live card.json, never a copy.
- **Scripts fail loudly**: `set -o pipefail`; a zsh script is not run under sh; in zsh, split a word list with `${=list}`.
- **CI is green before a tag; a leak and name scan before every push.** Names in code comments come back. Run everything CI runs (`npm test`, `npm run browser`) before tagging; a tag pushed red gets a new tag, never a moved one.
- **A picture replaced at the same address** can show stale for an hour (the cache's max-age). Give it a new name, or wait.
- **A test that hard-codes "the newest chapter is a draft"** breaks at every release. Test the rule, not today's state.

## How to work

- **Fix both.** A bug found in one game is checked in the engine and every game on it, the same day.
- **A play note becomes a rule line the day it arrives**, is swept across every chapter, and names the check that holds it.
- **Talk in screen IDs** (1·2·3): the dev strip shows them; a public page does not.
- **Every new check is shown to fail** on the old build or a planted fault before it is trusted.
- **Measure, don't guess.** A timing check can flake under a busy machine: run it again alone before you blame the code.
- **Hold questions until the play-through ends**, and a shorter chapter can ship sooner.
