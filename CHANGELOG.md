# Changelog

Every version of Every Road, newest first. Each is a git tag (`v0.0.33`), and a story pins one in its own `package.json`. Until 0.1 every version is a dev version and may still change. This repo starts at 0.0.33; the versions before it were tagged in an earlier, private history, and their entries are kept here as the record.

Rule numbers (R13, A11, G5…) are the UX rules in [`rules/UX-RULES.md`](rules/UX-RULES.md).

## 0.0.33 (2026-12-05)

The dev version for outside authors.

- **Before the repo went public (an outside review):** every build writes `licenses.txt` (the engine's Apache-2.0 text and NOTICE, and inkjs's MIT notice) and `game.js` names it in its first line; a preview with the agent seat open caps new held runs and new MCP sessions at 30 per address (IPv6 by /64) and 600 in all per day (`worker/gate.js`), answering 429 past either; the docs call the preview what it is, unlisted but not locked (anyone with its address, or who guesses `<game>-preview`, can play every chapter); `promote` is named next to `deploy` as the only commands that put anything online. A second review: a public build leaves out a whole shared file that belongs to a chapter not live (`recap-ch2.json` shipped whole); `promote` runs the release-ready check on the very build it would deploy and refuses on any problem; a public game's bundled config no longer carries `sites` or `workers`, and the release-ready check fails if the public build names the preview; the planning-line check also reads escaped text (`\u2019`), and the docs say what it does (one or two short lines warn, more fail). New stories git-ignore the full-size renders, rejected takes, contact sheet and social crops; `promote` re-runs both checks before its second deploy.
- **Known limits (accepted for the dev version, to fix before 0.1):** a public build can still carry pictures, sounds and notes that a chapter not yet live names outside its Ink (chapter.json small-game art, portraits, sound rows), and every earlier compiled draft of a live chapter (`content/archive/`). The docs say so: look through `dist-public/` before a promote.

- **NEW-AUTHOR.md**, one page for the person: what to install, the one sentence to give their AI, where the story lives (their own machine; nothing leaves until they deploy; their AI is the exception), pictures, sound and voices, how to send feedback, and that a story built on the engine is its author's.
- **The README's first hour** makes a story with two scenes: the second scene's Ink, its two `chapter.json` entries, its placeholder picture, the check count to expect (`all 20 passed`, two warnings), screen IDs `1·2·n`, and what each likely failure means. Local `dev` opens in dev mode (its printed line says so).
- **Your own pictures pass the checks.** `art pick` on a picture put in `art/render/` (never rendered) now logs it as the author's own take first; before, the generations check failed with "a verdict … with no take before it". The README gives the four steps.
- **A starter world bible** (`templates/world-bible/`): an Obsidian vault with a front-door note and five blank notes (character, place, timeline, lore, chapter plan), and how an AI reads it before a chapter.
- `init --engine file:<path>` (a story on a local copy of the engine) is documented. Install pins move to `#v0.0.33`.

From a sister game's polish, ported (fix both; 11 items):

- **Voice speed.** Settings > Voice speed: 1×, 1.25×, 1.5×, 2×, the pitch kept (an `<audio>` element with preservesPitch, routed into the same voice path; a watchdog falls back to the clip at 1× if the element goes quiet). Up to 1.5× on iOS and Safari. A new speed says the line again at once. A countdown's reading time now waits for what the voice still has to say (A13).
- **Mute and Settings top right on every screen**, the title and a countdown's screen included; full-screen games start below the bar. While any sheet is open, every clock stands still: the countdown, a keep-hold's pull, a scene game's clock (L7).
- **Peek.** Hold the eye in the top bar, a still press on the picture, or Space: the words fade so the whole picture shows. A Space press is still Continue (on the way up); Enter on a top-bar button is that button's (L8).
- **The window moved** (a wide screen with a mouse): its top 18 px are a handle (never a button, never a press with no place); a drag is never Continue; **Recenter** and a new scene put it back.
- **The top bar at 320 px** packs tighter; a spot or ring still on a top-bar button, a face or another spot moves to the nearest clear place in reach, and all re-place when the bar changes width.
- **Quiet beats.** A picture keep-hold with `"soft": true` glows once when let go: no jerk, no miss sound, one light buzz.
- **A mark, not a face.** An art item with `"mark": true` shows whole in the round narrator badges; a narrator with no picture gets their initial, never an empty circle.
- **The public-build leak gate, widened.** A public build's stylesheets carry no comments; its shared data carries no working notes (`_note…`), nothing keyed to a chapter not live (`ch3:…`, `"chapter": "ch3"`) and no sound kind or mood only such a chapter names. The release-ready check reads every file decoded and evened out and looks for every piece of a hidden chapter's text (10 characters or more, clauses of three words), its tags' words, its chapter.json strings, its keys, its screen IDs and its narration clips by name; a CSS comment fails.
- **The preview opens in dev** (`features.devDefault`, on by default): the plain address is the sandbox, with a chapter picker in the dev bar; `?dev=0` is the player's view for the tab. The browser checks open the player's view unless they ask for dev.
- **A find's glint**: a mouse click finds it at once (as a tap does); the games check now clicks one.

## 0.0.32 (2026-11-18)

From a sibling game's polish, ported the same day (fix both):

- **Carried lines inside multi-line conditionals.** Ink written as a block (`{ wash == "soaked":` on a line of its own, `- else:` or `- cond:` for the other branches, `}` to close, nested or not, or a bare `{` with a condition on each branch) now marks every paragraph line inside it with the values its conditions read. Before, only the inline `{cond: a|b}` form was marked. A block whose condition reads no carried value marks nothing; a choice line inside a block is skipped.
- **`"carriedMarks": false`** in a chapter's chapter.json turns its marks off (a chapter told by someone with no interface shows none).

## 0.0.31 (2026-11-18)

- **CI is green again.** The browser release test promoted a test story that still showed placeholder cards, which 0.0.30's DRAFT ART rule now refuses; it puts real pictures in first, as an author would. Nothing in the engine changed. (v0.0.30 was tagged with that test red; use 0.0.31.)
- **Carried lines, three fixes found by the test story** (`npm run browser`, which 0.0.30 skipped before tagging): a pattern's spaces may be empty, so a paragraph that is all one branch spaced inside its braces (`{ x == "open": I saw … | … }`) is matched; a carried line whose source has no end-card sentence is still marked ("from Chapter 1", plain words on a tap); and the browser check accepts a line that has its own payoff note (no second mark, by design).
- **The release checklist runs what CI runs**: `npm run browser` before a tag (docs/RELEASE.md, LESSONS.md 81).

## 0.0.30 (2026-11-18)

From a Storm Night play with a Claude Code tab in the seat.

- **A chapter's end is not the seat's end.** The end-card observation now says `continues: true` and names the `next` chapter (and `continues: false` at the story's last end), with a note: stay seated, no new code, unless the person says stop. `/agent/`, `/llms.txt`, the MCP instructions and the "Tell your agent" text say so too. A unit test and a browser check ("the live seat: across a chapter's end") prove the seat carries into the next chapter with the same key.
- **Chapter 2's first words no longer start over.** An agent leaving just as the person went on into the next chapter put a seat event in the held run between the person's last move and their next; the person's next move came back out of step, and the screen re-played (the words started, broke, and started again). Now a move that is out of step only by seat events gets them back (`seats`), and the screen keeps them with no re-play; and the screen puts a seat's end into its own run as soon as it learns of it, as it already did when an agent sat down. Reproduced on 0.0.29 (a re-play, every time); none on 0.0.30, in Chromium and WebKit.
- **Every line a player can see is read aloud.** The recorder's random roads all used one run id, and a die is seeded by the run, so every road rolled the same: the lines a different roll gives (Storm Night: the feed run made; "The calves are calling for breakfast. Down by the creek…", "You feed the calves, and the yard goes quiet at once.") were never recorded, and the voice went silent on them. Each road now has its own run. Seven clips recorded (3 in Chapter 1, 4 in Chapter 2). **A new fast check, `narration`**, fails when any paragraph a player can see (the story's road and narration.roads random roads) has no clip in the story's voice, or a sample screen in a sample voice.
- **Carried lines are marked.** A paragraph whose words come from an earlier chapter's choice gets a thin edge in the note's colour and a small **from Chapter 1** once its words are out; a tap says which choice put it there ("Your Chapter 1 · The mare: You freed Pip from the wire and put her in her stall."). Worked out at build time from the chapter's own ink (`engine/core/carried.js`): every paragraph that prints or turns on a value the chapter reads (chapter.json `reads`), through ink functions too. Still read aloud. In demo mode, where its own note already sits above a line, the light mark gives way. A unit test and a browser check.
- **Copy on the code screen.** One tap copies the code, and one copies the "Tell your agent" words (where a browser will not let a page write the clipboard, the words are selected). The code, the link and every line in the opened seat panel can be selected.
- **Settings and the sound button on every screen.** The top bar sits above the end card, the title card and every sheet (the code screen, the seat panel, notices), and goes under a full-screen game. Settings closes whatever sheet is up; a title card no longer eats a press on Settings. **A chapter's end lets the sound go**: the music fades and the sound lets go of the earbuds and the lock screen until the next chapter or a side trip asks for it. **The lock screen and an earbud's tap** pause and play the sound (a media session), the same switch as the sound button. A browser check ("settings and sound on every screen", phone and desktop).
- **A side trip with an agent seated** no longer bounces back to the chapter's end: the seat pauses on a side trip and the agent waits in the saved run (found in another game on this engine first; the same bug was here).
- **A pair is noticed while Settings is open.** The screen stopped following the run when the code's sheet closed (Settings opened over it), so an agent that then paired never showed. It follows while a code or link is out.
- **A tap still answers after a chapter's end.** With the sound let go, a sound asked for by a press (the kids edition's "every tap answers") plays, and the sound is let go again a moment later; the lock screen and earbuds are not taken back.
- **Carried lines: a branch that opens its own paragraph.** `{dest == "archive": ¶ The primary archive…}` marked the paragraph *before* the branch and missed the one it opens; now the opened paragraphs are carried and the one before is plain (a unit test).

### The lessons, as checks and a playbook

Everything building whole games on this engine taught, harvested into [LESSONS.md](LESSONS.md) (80 lessons, each with where it came from and what holds it) and [docs/PLAYBOOK.md](docs/PLAYBOOK.md), the Author's Playbook. New checks:

- **release ready**: every stand-in picture or sound is listed as DRAFT ART on every run, and a live chapter that shows one fails; the public build carries no file, picture or sentence of a chapter that is not live; card.json counts the build's own playable chapters and carries a **share** link (the page with a mark that changes whenever the card does: X keeps a card for days); no screen ID in a card, a title or a description.
- **The public build leaves out a chapter that is not live**: its narration manifest and clips, the pictures only it shows (files and art list) and their descriptions. Before, a public build copied all of `public/`.
- **words on screen**: placeholder words and a story's own `rules.neverWords` fail; more than `rules.maxSameBg` (4) screens on one picture, and a shake with no sound, are warnings.
- **canon colours**: for a story with `art/colours.json`, each person's picked hair, eye and skin tones are measured in every picture that shows them; a picture nobody listed fails.
- **pictures**: a nearly flat picture (a blank render) fails.
- **choices** replays each road under the walk's own run id, so a die rolls as the walk saw it.
- **promote** refuses a chapter that still shows a stand-in and a story folder with uncommitted changes, and prints the link to post.
- **`npm run release-check`**, the engine's own gate ([docs/RELEASE.md](docs/RELEASE.md)): every lesson is held by a check file that exists or a playbook section that exists, and the owner has written "Playbook complete: agreed by …" in LESSONS.md. The engine's public release waits on it.

## 0.0.29 (2026-11-18)

- **A connector link: one paste into a chat app seats its agent.** The code screen now offers, right under the code, "Or connect a chat app": **claude.ai**, **ChatGPT**, **Claude Code**. Each makes a link (`<site>/agent/mcp/c/<token>`, 32 random bytes), with a copy button and that app's own steps (claude.ai: Customize > Connectors > + Add > Add custom connector, No sign in; ChatGPT: Developer mode, Create, No authentication; Claude Code: `claude mcp add --transport http …`). The agent sits down at its first tool call through the link (never on `initialize` or `tools/list`), as a chat agent named for the app. No header, no terminal, no key the model can see: the door keeps the token's hash and the seat's key sealed with the token. One seat: the agent leaving, the seat taken back, a new code or link, a quiet seat let go, or seven days end it, and every tool then says so. New: `POST …/runs/{run}/connector`, `POST /agent/v1/connect`, the `/agent/mcp/c/<token>` endpoint (both MCP eras), `link` on the person's `follow`. The checks' local server now serves `/agent/mcp` too. A unit test (the whole life of a link, both eras, two first calls at once) and a browser check ("the live seat: a connector link").

## 0.0.28 (2026-11-18)

- **`POST /agent/mcp` answers on the Worker.** In 0.0.27 every call to it threw (Cloudflare error 1101): inside the Worker's route the door's helper was named `request`, which hid the request itself, so the transport was handed a function. The transport's own tests passed because they call it directly; the route is now proved by a live test on the preview (the official MCP SDK client, 2025-era with a session, and a modern client by hand).

## 0.0.27 (2026-11-18)

The agent seat's MCP tools over HTTP; a screen that waits for a chat agent; late answers that keep their place; a chat agent shown between turns.

- **A nudge or a hand-off to a chat agent holds the screen for it** (from a co-play: a chat agent only runs when its person types, so a nudge and a hand-off reached it a screen late, and the person chose without it). The agent says what it is at pairing (`"kind": "chat"` or `"live"`; `pair` tool `kind`; `every-road mcp --kind`), or the door works it out (never a held wait or a stream, no webhook: a chat agent; `agent.chat` on the person's `follow`, kept with the run). When the person nudges it or hands it a choice and it is not holding a request right then, the window says **"Waiting for <name>: tell it in your chat"**, with **Copy a line for your chat** ("Your turn: look at my screen (Storm Night, screen 1·1·3) and tell me what you think.") and **Skip**. Continue, the options and the countdown wait until the agent's line, advice or move for that screen, or Skip. A choice whose clock is already running is never held. The agent's name stays on its window throughout.
- **Late answers keep their place.** A `say` or `suggest` about a screen the person has left (its `screen`, or with none the screen the agent was last told of) is kept and shown in the window as **"about 1·1·3: …"** (advice as "about 1·1·3: would pick “The horses”: why"), answered `late: true`. It used to look current (a line) or be refused with 409 (advice). Late advice never becomes advice on the choice now up, and a late line does not answer a nudge on another screen. `say` takes `screen` now. A `point` for a screen left is still 409.
- **The in-page agent: designed, and a stub behind a flag** (`docs/IN-PAGE-AGENT.md`). A seat the page runs itself, with the person's own key (kept only in their browser) or a model the story hosts, sitting through the same door as a live agent; ten safety rules. Only the stub is built (`engine/agents/in-page.js`): with `"agents": { "inPage": true }` the code screen offers "Seat the test agent in this page", which reads along, advises the first option and answers a nudge, and asks nothing but the story's own door. The provider brains refuse until they are built.
- **The person's screen learns within ~1.5 s that a listening agent stopped listening** (it could be up to a 25 s hold late): found by the new check for the hollow "away" dot.
- **Empty `text` on a line screen**: not found in Every Road (Storm Night and the kids sample walked through the door on random roads, 1,007 screens, none empty).

- **A remote MCP endpoint: `POST /agent/mcp`** on a preview build (`worker/mcp-http.js`). The same nine tools as `every-road mcp` (look, say, suggest, act, point, map, leave, pair, read) and the same seat rules, for a host that cannot launch a local server. Streamable HTTP; every answer is one JSON object; `GET` is `405`. Both eras: a modern client (2026-07-28: one request per POST with its own `_meta`; the `MCP-Protocol-Version`, `Mcp-Method` and `Mcp-Name` headers must match the body, or `400` HeaderMismatch `-32020`; no sessions) and a 2025-era client (`initialize`, then the `Mcp-Session-Id` it is given; an unknown session is `404`; `DELETE` ends it). **The seat** comes from the host's `Authorization: Bearer er1.<run>.<key>` header (pair once with `POST /agent/v1/pair`; either era), or, for a 2025-era client, from the `pair` tool, kept with the session and sealed with its id (AES-GCM; the store is named by a hash of the id and holds no key in the clear). The key is never in an answer. A modern client with no header keeps nothing between calls, so `pair` there says so and points to the header. A request from another web page is `403` (`Origin`). The messages themselves moved to `engine/agents/mcp-rpc.js`, shared by both transports; the stdio server answers as before. Documented on `/agent/`, in `/llms.txt` and in `docs/SEAT-API.md`.
- **A chat agent that is still seated is shown between turns, not away.** The door now says how the agent's last call came (`agent.turns` on the person's `follow`: a plain call, no held wait, no stream, no webhook; kept with the run as `agentHow`, so it outlives the object; a pair counts as a turn). Once such an agent no longer counts as listening (40 s), its dot stays solid (no glow) and the window's top line says "between turns · last heard 12 min ago"; the window says "<name> is still seated, between turns (last heard …)". An agent whose last call was a held wait and that then stops calling still shows away (the hollow dot): that one has dropped.
- New unit tests for the HTTP transport (both eras, header checks, the header seat, the sealed session seat, an ended seat, origin, `GET`/`DELETE`/`OPTIONS`) and for `turns`; the browser check "the live seat: a chat agent…" now checks the solid dot and "between turns", and that a listening agent that stops calling goes hollow.

## 0.0.26 (2026-11-18)

The Settings sheet fits any window (found by Shieldwall, a story on the engine, in a half-screen window).

- **A sheet is never taller than the window** (rule L6). The Settings card had no height limit and no scroll, and sat pinned to the bottom of the screen. Storm Night's is about 770 px tall, the kids edition's about 620, so any window shorter than that (a 360x740 phone, every phone on its side, a tablet on its side, half a desktop screen) cut it off: the top rows went off the screen, or the bottom, and with them "Back to the story". Now a sheet is at most 85% of the screen tall (94% of a window under 500 px tall) and scrolls inside itself. **Settings has a header, a body that scrolls and a foot that is always there with "Back to the story"**, so a person never has to scroll to leave (the markup gains `.sheet-body` and `.sheet-foot`; a story that restyles `.sheet-card` should look at both). Where a window is 700 px wide and 500 tall there is room, so the sheet is a centred dialog (it used to take 1040 x 560). The restart question scrolls into view; the Agent seat row is added inside the body.
- **A new browser check, "sheets fit and are reachable (L6)", in the `fit` group.** Settings (and with the restart question open), the chapter list and the save slots are opened at 13 window sizes, both ways round (360x740, 740x360, 390x844, 844x390, 430x932, 932x430, 768x1024, 1024x768, 1024x1366, 1366x1024, 1440x900, 1440x1800 and 800x700), and fail if the card is not inside the screen, if the way out of Settings is not on the screen at the top and at the bottom of its scroll, or if any control cannot be scrolled to where a finger is the thing touching it (`lib/reach.mjs`). Put the old Settings back and it fails at six sizes; it passes in Chromium and WebKit on Storm Night and the kids edition.

## 0.0.25 (2026-11-18)

A cream border cut off the kids edition's woods picture.

- **The woods picture has no cream strip down its sides.** The picture model had painted a pale frame down both sides of "the woods" (a birch trunk and a page edge; 60 to 135 px of a 1280 px picture). On a wide screen it showed as a strip of paper. The recipe now crops it off (`"fix": [{ "crop": [90, 0, 1040, 800] }]`; no animal moves: the crop takes the sides only, so every picture percentage, and the ground, are the same). **A cropped background keeps its shape** in `every-road art pack` (it used to be squeezed back to 16:10, which would have cropped the top and bottom of a cropped picture); the engine already read each picture's own shape.
- **A new fast check, `pictures`:** a background fails if a pale border runs down the sky rows (the top 40%) of its left or right edge. A pale sand or snow floor, or pale sky between two posts, is the picture and passes (the sea, the snow and Storm Night's porch were measured). It fails the old woods picture (100% of the sky rows on both sides) and passes the cropped one.

## 0.0.24 (2026-11-17)

The agent seat for three kinds of agents: live local models (unchanged), chat agents, and tool agents.

- **A quiet agent keeps its seat** (rule G7). A chat agent only gets a turn when its person writes to it, and used to look dropped after 40 seconds. The seat is now kept while the key is good, however quiet. It ends only when the person takes it back, the agent leaves (new `POST …/leave`), a new code is used, or the agent has said nothing of any kind for 30 minutes (`LIVE.quietMs`), decided when the person's screen next asks, never while the agent calls. The old key answers `403 { "error": "your seat has ended: …", "ended": "person" | "left" | "quiet" | "code" }` (only that answer means the seat is over; a `409 not on screen` is a screen behind); the stream and webhook say `ended` too. Any call of the agent's counts as heard. The window says "<name> is still seated (last heard 12 min ago). It sees where you are, and anything you said, when it next checks in."; a nudge or a question waits for the agent and the talk thread is kept; a hand-off is open to an away agent; Settings says why a seat ended; the code screen's "Tell your agent" says to look at the screen each time the person writes.
- **The door as an MCP server** (rule G8): `every-road mcp` serves look, say, suggest, act, point, map, leave, pair and read over stdio, made the way an agent's own tools are: each tool has a title, hints and a closed schema, answers carry `structuredContent`, an unknown tool is `-32602`, identity is given at launch (`--code`, `--as`), and the key lives in a seat file (mode 600, never printed), so a restarted host stays seated. The tools lose the old `every_road_` prefix (the wrapper never had a transport). Documented on `/agent/` and in `docs/SEAT-API.md`, with a refusals table, a limits table and "When it ends". The page no longer says "do not poll".
- **Out-of-date answers are dropped** (rule G9). With an agent seated, Back and Continue pressed fast made the screens flip back and forth: the person's screen replayed an answer about the held run that was older than their latest move. A counter goes up when a move or a step back is sent; an answer asked for before the latest one is asked again; a reply to a move is used only if nothing was sent after it. The same pass fixed two lines of the door's wait loop: the person's wait is held against the change it last saw (it was answered at once, so the screen asked again every 40 ms), and it is told at once when the agent starts to listen. The person's own run gets the agent's seat event the moment the page learns the agent has sat down (it used to wait for a re-play, which waits for a quiet moment: a person who started playing at once ended with a run one event out of step with the held run, a Continue was taken for the screen catching up and never sent, and the next screen re-played back to where the held run stood).
- **A screen change takes the whole old screen with it** (rule M8): every game sound still going ends (`audio.stopGameSounds()`; a whistle's tone used to outlive its game), and a tap or key in the 160 ms after a screen is replaced is let fall. **A quick tap on a hold or a grip while the words come is Continue** (rule M9).
- **`npm run stress`** (`test/stress-back.mjs`): Back and Continue hammered at human speed (taps, arrow keys, Space, Enter, held keys, a choice's first button) in Chromium and WebKit, at phone and desktop sizes, with the voice on, with or without an idle agent seated and a person's network delay (`--seat`, `--lag`), or against a preview over the real network (`--base`). It fails the 0.0.22 seat (the screen goes back after a Continue) and passes this one.
- New browser check "the live seat: a chat agent, a stale answer, a seat that ends"; new unit tests for the chat-agent seat, the wait loop and the MCP server.

## 0.0.23 (2026-11-17)

- **The kids edition's three standing rules about touch** (K7 to K9, [`docs/KIDS.md`](docs/KIDS.md)). **K7 Every tap answers:** one layer answers everything a child taps with a sound and a small motion (a squash-and-hop and its own sound, or a soft "pop"; stars and a bell note where a finger lands on the picture, the words or any bare place; a soft glow where motion is reduced); every card has a sound; a picked animal plays its sound, and so does tapping it in a scene; the cast's row at the top is tappable (a picked friend goes back). **K8 Delight, not compulsion:** one small celebration at the end that plays once and is then still; the words, the config and the page are searched for streaks, returns, prizes, scores and notifications. **K9 Easy undo:** a big Back (64 px or more) on every screen but the title, on the cards, in Settings and in every list; it unmakes a pick, so a place or a friend can be chosen again, and from the first page it goes to the title.
- **Checks for them:** `check` (a sound on every card, every pick used later, nothing that nags, and every place with a spread of casts played through: the words, the pictures and the characters follow what was picked and nothing else); `check --browser` "the kids edition (K7 to K9)" taps every target on every screen, twice (motion on and reduced), writes what it tapped to `build/browser/kids-taps.json`, and makes a place, a friend and a later choice again after Back.
- **A place has its own words and sounds:** a place card carries its own words (`where`, `bed`, `hush`, `noun`) and a sound kind (`night`), so the story lies in snow on a snowy hill and in soft grass by a pond, and each place has its own quiet bed and small stirs. The sample story now follows the place on every screen (no more hay in the snow, no "duck pond" with no duck), and its sounds follow too: the meadow bed (crickets and frogs) is gone, replaced by a bed for each place.
- **Stickers stand on the ground.** Their height is set on the picture (percent of its height), not on the screen, so on a wide screen and a tall one they stand on the same ground; the kids picture no longer drifts under them; a picture says where its ground begins (`"ground"` in `art/recipes.json`) and a dragged character stays below it. In reduced motion a tapped character glows instead of wiggling.
- New built-in sounds: `pop`, `boop`, `twinkle`, `sparkle`, `tada`, `plink`, `crunch`, `swish`, `rustle`, `snore`.
- The kids sample is read aloud in voice B (941 clips, one for every paragraph a child can see, with every place and every cast).

## 0.0.22 (2026-11-17)

- **Storm Night is read aloud**, both chapters, in voice B (Kokoro af_heart at 0.95): one clip for each paragraph, levelled to -19 LUFS, the words in step with the voice, the beds and cues stepping back while it speaks. `narration.voice` is `"b"`.
- **A story whose words carry the reader's picks can be recorded whole.** The recorder's random roads now draw a pick of cards at random (any cards, any order), and a story sets how many roads it needs (`narration.roads`, 400 if left out). The kids sample uses this in the next version, once its words are settled.
- **A word the voice gets wrong** is fixed in one table (`SAY_AS` in `lib/narrate-tts.py`): "breathed" was read with the noun's vowel (bɹˈɛθt) and is now /briːðd/. `every-road narrate --phonemes [--grep <word>]` shows what the voice will say, as phonemes, with no sound.
- In a kids story, the kids browser group allows words that come in with a reading voice (K6), and still fails words that come in one by one with no voice. The narration group no longer expects a second line on a story that opens on its first question.
- Version pins in the README, the skill and both stories move to v0.0.22 (0.0.21 left them on 0.0.20); the lockfile says 0.0.22.

## 0.0.21 (2026-11-17)

- **The kids edition** ([`docs/KIDS.md`](docs/KIDS.md), rules K1 to K6). `"edition": "kids"` in `story.config.json`: no agent (the seat's code is not in the bundle, the Worker serves files only and answers 404 at the agent door), no clock anywhere, nothing fetched but the story's own files, big targets, the words of a screen up at once for reading aloud (or as captions to a voice), the picture above the words at every size. The config check refuses an agent, a chain, demo mode and every clocked small game; a new fast check (`kids`) and browser group (`kids`, Chromium and WebKit) prove it on the story as built.
- **Pick your cast** (`# game:cast`): big picture cards, pick one or several (put one back by tapping it again); each pick fills the story's values and the card's own words (`friend1_name`, `friend1_snore`). One event in the log, re-played byte for byte, carried like any other.
- **Sticker scenes** (`# stickers: friend1 at 22 90, …`): the picked characters stand on any picture, live, under the weather. Tap one: a wiggle and its sound. `drag`, `sleep`, `hop`, `flip`, `big`, `small`.
- **Stickers in the art pipeline**: `"kind": "sticker"`, cut out of a plain backdrop with the Mac's own subject lift at pack time, a white sticker edge, a transparent PNG.
- Two calm skies for bedtime, `night` and `night-deep`.
- **The Night the Barn Got Loud** (`stories/loud-barn/`): the kids sample. A bedtime picture book in ten pages: four places, eight animals, four choices and a carry that comes back for the farmer. Pictures and sounds are provisional picks.
- The every-screen fit check covers a kids story at both tablet shapes, both ways up (768x1024, 1024x768, 1024x1366, 1366x1024) as well as 360, 1280 and 1920.
- In a kids story, "text holds still" (R12) watches for words that come in one by one (they should be up at once) instead of timing a typewriter. Stickers in a scene never stand in each other's box (a tap finds the one it meant): on a narrow screen the scene comes down in size together. On a phone a kids Continue is the panel's width, and a long page stops below the top buttons.
- Storm Night is unchanged: its story, saves, transcripts and checks are exactly as they were.

## 0.0.20 (2026-11-17)

- **Narration** (rule A12, [`docs/NARRATION.md`](docs/NARRATION.md)). A story opts in with `narration` in `story.config.json`; one clip per paragraph, found by a key made from the paragraph's own words, so no story file, saved run or transcript changes. The words come in with the voice and stay on screen; a choice's question is read after its passage. The beds and stirs step back to 0.22 of their level while it speaks and the cues to 0.55, easing back after; a tap that moves on stops it at once. Settings: Narration, Voice volume, Music volume (no "all at once"). Sound off is all sound; reduced motion puts the words up at once and the voice still reads. Nothing waits on the voice.
- The agent seat is told: `observe` has `person.narration` ("a line is being read aloud" / "on, quiet just now"), sent by the page with `POST …/where {"narration"}`. Not a move; it wakes no one.
- `every-road narrate`: records the voice on the author's machine (Kokoro-82M through mlx-audio, no service), levelled to -19 LUFS, with a manifest per voice and chapter. `--samples` records the sample screens in every candidate voice.
- The voice samples page, `/voices/` (preview builds only): the opening read in each candidate voice side by side, each line in each voice, and "Hear it in the story" (a side trip read in that voice). A public build carries only the chosen voice.
- Storm Night: three candidate voices for its first three screens (an older man, a warm woman's voice, a younger man). The rest is recorded once one is picked.
- **No check plays out loud.** Every browser the checks open is silenced in both engines (Chromium `--mute-audio`, and an init script that sends Web Audio's output through a zero-gain node and mutes `<audio>`); the meters still measure inside the page. `check --browser` refuses to run without it.
- The narration browser checks, in Chromium and WebKit; unit tests for the key, the config, the recorder's list, the public build and the seat.

## 0.0.19 (2026-11-17)

- **The die is a tabletop d12.** A story sets `"faces": 12` on a six-sided roll and the reader throws a twelve-sided die: oxblood with carved bone-white numbers, its five real neighbours round the face that counts (opposite faces add to 13), a one-second throw that spins, rolls over face after face, bounces and settles upright. Each number of the roll is one of two faces, picked by the same seed, so the bands, the odds and every saved run are exactly as they were, and the face shown is always in the band taken. Reduced motion shows the result at once.
- The words after a throw are plain: "Rolled 9" and "out of 12" (it said "A 2").
- The die check now throws the run's die itself and fails unless the face toward the reader is that face, the five round it are real neighbours, and the words say so, in Chromium and WebKit.
- Storm Night's run for the feed (1·2·6) throws the d12: faces 1 to 4 send you into the ditch, 5 to 12 get you across, as before.
- `docs/SEAT-API.md`: the live seat's whole API in the repo (pairing, every route on both sides, what an agent is told, limits and errors), from the `/agent/` page and the routes table in `engine/agents/door.js`.
- README: "Your first chapter, in ten minutes" at the top (`init`, five lines of Ink, `record`, `check`, `dev`).
- This changelog.
- Playtest notes in code comments no longer carry a person's name ("a playtest, 2026-11-16").

## 0.0.18 (2026-11-16)

- **Sound.** Cues (a short recording or a sound made in the browser, on a moment: `# sfx:<name>`), stirs (a quiet sound now and then under a scene), a volume setting and a mute button, both kept on the device. No audio is set up and no sound file is fetched before the reader's first tap (A10, A11).
- **Weather and light.** A sky layer over the picture, set by `# sky:<name>`: tint, rain, lightning with its thunder, lantern glow, first light, mist; thirteen presets. Rain eases between skies; with reduced motion nothing moves or flashes. An agent is told the weather in words (A9). A story can turn it off (`theme.sky`).
- **The picture answers a hold.** A ring on the thing, a slow push in while held; a tremble, and a flinch when a keep-hold is lost (M6).
- **Lift.** A thing painted lying down is stood up by a quarter turn (`turn`) and drawn true to its picture. One plain line (`intro`) and a ghost hand show the swing once, and the clock waits until they have (M7).
- **Tug.** Gusts a touch stronger; the push-back bolder in red.
- **The die.** A real cube with six pipped faces and a one-second tumble. Looks only: the number is the run's, and a check confirms the face shown is the face thrown.
- **The seat survives the map.** With an agent seated, the choice map opens over the story in the same page, so the seat is never dropped (G5). `GET …/map` gives the agent the same map in words, and the end card carries the chapter's roads. The window says when the agent was last heard, and "New code" re-pairs the same seat without taking it back (G6).
- **Checks.** The browser checks run in WebKit too (`check --browser --webkit`). New checks for the reader's sound, weather and light, the picture answering a hold, every screen fitting at 360, 768, 1280 and 1920 px, and the seat with the map, a new code and last heard. A check that throws no longer loses the results before it.
- Storm Night: skies from dusk to full day; five CC0 animal recordings with their sources; a new picture of the whole post for the lift.

## 0.0.17 (2026-11-16)

- **The seat.** A refused pair never uses the code up; names are taken with capitals and spaces and kept in lowercase. `point` and `suggest` take `screen` and are refused once the person has moved on. The co-op hold is 10 s, and "Wait for <name> at choices" holds a choice until the advice lands. `observe?after=` answers with `missed`. A nudge stays until a line sent after the agent saw it.
- **The hand-off.** In co-op the person can give the agent one choice ("Let <name> roll"): a new event type, `handoff`, so the run still re-plays.
- **No clock before its targets (R13).** The frame's clock waits for the picture and the game's own things. Rings have a dark edge so they show on any ground.
- Small games: `tug` is a push toward the post, held; `lift` follows the hand to a target line and drops into its hole; `trace` routes may go on from another (`from`), one strand with a stop on it; a round-up's first marker lights before its clock's lead.

## 0.0.16 (2026-11-16)

- **The live agent seat.** Nobody polls: `observe` and `follow` hold a request open and answer the moment anything changes; `/stream` (server-sent events) and a webhook say the same. Every request for a run is taken in turn.
- **The agent window.** A panel of the agent's own under the story, on a phone and a desktop, with its lines, a box to ask it something, and "Nudge <name>". New routes: `say`, `point`, `nudge`, `clock`, `rewind`. Two seats: Co-op and Agent drives.
- **What the agent is told.** Plain words, a line about the picture (`alt`), neutral names for spots (`as`), the lead-up to a choice, `secondsLeft`, the last choice and who made it, and every move on offer with a label.
- Fixes to the seat across a scene change, while the agent drives, and after a reload. The agent page's code blocks wrap at every width.

## 0.0.15 (2026-11-15)

- **Small games on the picture** (`engine/ui/scene-games.js`): whistle, tug, lift; trace on a picture; gather on the animals painted in it; a find (spots that must all be touched). One look for all of them: an amber ring, an ask line, a ghost hand, misses felt not punished.
- **Dev mode stays on** through Back, Continue, a chapter change, a reload and a new tab.
- **The together seat** on the preview: a run handed to the Worker (a Durable Object per run), the agent's advice at a choice, a shared play log by screen ID, `/agent/` and `/llms.txt`. Deploy fails if the seat does not work on the deployed preview.

## 0.0.14 (2026-11-14)

- **Storm Night** replaces Low Water as the sample story: two chapters, every feature at a planned screen, plain words held by the strict plain-language check.
- A one-page story bible (`BIBLE.md`); character passports (`cast/<id>/passport.md`); the generation log (`generations.jsonl`) and `every-road log`; the generations check.
- `every-road play`: the story a screen at a time through the agent door, for a cold reviewer; each play is a run of its own.

## 0.0.13 (2026-11-14)

- **The small-game library**: grip, trace, dice, runes, gather, beside the countdown, the tap, the press-and-hold and layers. Every game keeps three promises (M4, M5); the author's rules for choosing them (M1 to M3) and a `games` check.
- Plain language for a demo story (D6). A test story with one of each game.

## 0.0.12 (2026-11-14)

- Nothing moves while the words come: the choice's room is held from the first word (R12), with a frame-by-frame browser check.

## 0.0.11 (2026-11-14)

- Pages that are not the game scroll; the page lock is the game page's alone. `check --browser --only <groups>`.

## 0.0.10 (2026-11-14)

- Dev mode stays with the tab. Reading time is capped on long passages (R1), with a fast `reading` check.

## 0.0.9 (2026-11-14)

- One screen may carry several payoff notes; raw variants (two crops of one render). The story-engine skill moves into this repo (`skill/story-engine/`).

## 0.0.8 (2026-11-14)

- **Demo mode** (`features.demo`, D1 to D5): a story as its own showcase, with notes at the choices that carry, `# payoff:` notes where they land, and "Your roads" on each end card.

## 0.0.7 (2026-11-14)

- A moment against the clock is up from the first word (R11). `every-road show <screen ID>`. Test map and Journal in the dev sandbox. Mood layers and bed changes (A7, A8). Carry notices (W7).

## 0.0.6 (2026-11-14)

- A press-and-hold never loses a press (R9, R10): pointer, touch and keys, from the moment it is on the page. The dev sandbox: Back, screen IDs, Screens.

## 0.0.5 (2026-11-13)

- What a fresh agent's test of the skill found: multi-word speaker names, placeholders with no recipes, the end-card check, spot lines pinned in transcripts.

## 0.0.4 (2026-11-13)

- `every-road print`; the plans check (promote refuses an unsigned chapter); `bible/` and `plans/` git-ignored by default.

## 0.0.3 (2026-11-13)

- Art: the contact sheet shows variants; reroll checks the model is ready first.

## 0.0.2 (2026-11-13)

- `deploy` (the preview) and `promote` (a chapter goes live); the browser checks; the art pipeline; sound beds and the audition page; the link card; theme settings; Copy my map and `every-road compare`.

## 0.0.1 (2026-11-13)

- The engine, its one command (`init`, `build`, `dev`, `check`, `walk`, `record`), the fast checks with a planted failure for each, agent seats declared by the story and enforced on every act, the door for outside agents and the chain seam (built, switched off).
