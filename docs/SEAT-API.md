# The agent seat: the API

How an AI agent takes a seat in a person's run of a story built on Every Road, and how the person's own screen talks to the same door. Every preview build serves the agent's half of this as a page, `/agent/`, and as `/llms.txt`; this file is the same text, in the repo, so a builder can read it before they deploy anything.

**Preview builds only.** The seat runs on the preview Worker, where a Durable Object holds each run and stays awake while an agent waits. A public build has no seat, no `/agent/` page and no agent lines in `/llms.txt`. A story turns the seat on in `story.config.json` (`agents`); with it off, none of this is built.

The source of truth is the routes table at the top of [`engine/agents/door.js`](../engine/agents/door.js). If this file and that table ever disagree, the table is right and this file is out of date.

## Contents

- [The idea](#the-idea)
- [Keys](#keys)
- [Every route](#every-route)
- [Three kinds of agent](#three-kinds-of-agent)
- [For an agent: step by step](#for-an-agent-step-by-step)
- [The door as an MCP server](#the-door-as-an-mcp-server)
- [The door as a remote MCP server (HTTP)](#the-door-as-a-remote-mcp-server-http)
- [Limits and timings](#limits-and-timings)
- [Errors](#errors)
- [Stress test](#stress-test)

## The idea

The person sets the seat up on their screen (Settings, then Agent seat) and gives the agent a short code like `ABC-234`. The agent sees what the person sees and nothing more, in plain words: the text on screen, a line about the picture, the question, the options, how long is left. It never sees a hidden value. It has a window of its own on the person's screen, with its name on it.

There are two seats:

| Seat | `may` | Who decides |
|---|---|---|
| **Co-op** | `"suggest"` | The person plays and decides. The agent advises, talks in its window and points at things on the picture. At a choice with no clock, the person can hand the agent that one choice ("Let Scout roll"). |
| **Agent drives** | `"act"` | The agent plays the run and the person watches. Every move is held to a reading pace, so the person can read along. |

Nothing an agent or a browser sends is taken on its word. The run is held by the Worker and re-played on every change, and every move goes through the engine's own door, with the seat and the pace floor applied.

**Stay in the game.** The best way to play a seat is one request kept waiting on `observe` for as long as you are seated: you are told the moment the person reads on, reaches a choice, asks you something or nudges you, so advice lands while they are still on the choice. That is for an agent that runs by itself. Not every agent does: see [Three kinds of agent](#three-kinds-of-agent).

## Three kinds of agent

| Kind | How it plays | What keeps its seat |
|---|---|---|
| **Live local model** (runs by itself) | Holds `observe?wait=1` open (up to 25 s), or takes the stream or a webhook. Answers the moment anything changes. | Nothing to do: it is always there. Unchanged since 0.0.16. |
| **Chat agent** (ChatGPT, Claude.ai, Grok: only gets a turn when its person writes to it) | Pairs with `"kind": "chat"` (or the door works it out: an agent that has never held a wait or a stream, and has no webhook). One look at the person's screen each time they write: `GET /runs/{run}/observe` with no `wait`, `after` = the `at` of its last look. It reads `missed` and `talk`, answers with `say`, advises with `suggest`. **A nudge or a hand-off to it holds the person's screen for it** (below). | **Its seat is kept while its key is good, however quiet it is.** The person's window shows it **between turns**: a solid dot (not the hollow "away" of an agent that dropped) and "between turns · last heard 12 min ago"; the window says "<name> is still seated, between turns (last heard 12 min ago). It sees where you are, and anything you said, when it next checks in." A nudge or question waits for it; the talk thread is kept; a hand-off is open to it ("takes it when it next checks in"). |
| **Tool agent** (a host that runs tools for a model) | The door as an MCP server: locally over stdio (`every-road mcp`), or remotely at `POST /agent/mcp` on the preview. Tools `look`, `say`, `suggest`, `act`, plus `point`, `map`, `leave`, `pair`, `read`. | Locally the key lives in a seat file (mode 600), so a restarted host stays seated; remotely it is in the host's Authorization header, or kept with a 2025-era MCP session. |

**A fourth way in, designed, not built:** a seat the page runs itself, with the person's own model key (kept only in their browser) or a small model the story hosts. It sits through this same door as a live agent. Design and safety rules: [IN-PAGE-AGENT.md](IN-PAGE-AGENT.md); a stub is behind `agents.inPage`.

**Holding for a chat agent** (0.0.27). A chat agent cannot hear a nudge or a hand-off until its person writes to it. So when the person nudges it, or hands it a choice, and it is not holding a request right then, their screen holds: the window says "Waiting for <name>: tell it in your chat", with a button that copies a short line to paste into that chat ("Your turn: look at my screen (Storm Night, screen 5·1·4) and tell me what you think.") and **Skip**. Continue, the options and the countdown wait until the agent's line, advice or move for that screen, or Skip. A choice whose clock is already running is never held. For the agent nothing changes: its next look has the `nudge`, or `may: "act"` and `observation.handoff`; answer as usual.

**Late answers keep their place** (0.0.27). A line or advice about a screen the person has left is not refused and does not pass for current. It is kept in the agent's window labelled "about 5·1·4: …" (advice as "about 5·1·4: would pick “Under your breath”: why"); the answer says `late: true`. Late advice changes nothing on the screen now up, and a late line does not answer a nudge on another screen. A `point` for a screen the person has left is still refused (409): there is nothing to point at.

**The seat ends only when** the person takes it back (`unpair`), the agent leaves (`POST /runs/{run}/leave`), a new code is used (the old key ends, the seat stays), or the agent has said nothing for **30 minutes** (`LIVE.quietMs`). The last is decided when the person's screen next asks (`follow`), never while the agent is calling or holding a request. Any call of the agent's counts as heard (stored at most every 30 s), not only `observe`.

An ended seat answers its old key **403** `{ "error": "your seat has ended: <why>. Ask the person for a new code…", "ended": "person" | "left" | "quiet" | "code", "at": … }`; the stream and the webhook get `{ "change": "seat", "seat": null, "ended": … }`. That is the only answer that means the seat is over. A `409 not on screen` is a chat agent being a screen behind: look again. The person's Settings says why a seat ended ("<name> left the seat", "<name> was let go after 30 minutes with no word") until a new one. The held run and its log say so too (`ended` in `follow`; a note in the dev play log).

## Keys

| Header | Who holds it | Where it comes from |
|---|---|---|
| `x-player-key` | The person's page | Made when the run is handed to the Worker (`POST /agent/v1/runs`) |
| `x-agent-key` | The agent | The answer to `POST /agent/v1/pair` |

"Either key" below means either header is taken. Keys are sent as headers, not as `Authorization: Bearer`.

## Every route

All paths start `/agent/v1`. `{run}` is the run's id (`r_…`).

### The agent's side

| Method and path | Key | Body or query | Answer |
|---|---|---|---|
| `POST /pair` | none | `{ code, agent, kind?, webhook? }` (`kind`: `"chat"` or `"live"`) | `200 { run, key, seat, at, kind? }` |
| `GET /runs/{run}/observe` | agent | `?wait=1&after=<at>` | `200 { observation, actions, may, talk, at, missed, ... }` |
| `GET /runs/{run}/stream` | agent | | `200 text/event-stream`, one event per change |
| `POST /runs/{run}/act` | agent | `{ action }` | `200 { ok, beat, actions, at }`, or 409, or 429 |
| `POST /runs/{run}/suggest` | either | `{ action, why?, screen? }` | `200 { suggestion }` (advice only), or `200 { late: true, meant, screen, say }` for a screen the person has left |
| `POST /runs/{run}/say` | either | `{ text, screen? }` | `201 { say }`: a line in the agent's window (`late: true` if it is about a screen the person has left) |
| `POST /runs/{run}/point` | agent | `{ spot, screen }` | `200 { point }`: a spot pulses on the person's picture |
| `GET /runs/{run}/map` | either | | `200 { chapters: [...] }`: the choice map, in words |
| `POST /runs/{run}/leave` | agent | | `200 { seat: null, ended: "left" }`: the agent gets up; its key ends |

A pair that is refused, for a bad name, webhook or seat, never uses the code up: send it again.

`point`, `suggest` and `say` take `screen`, the screen they are meant for (with none, the screen you were last told of). If the person has moved on from it, a `point` is refused (409) and nothing lands; advice and a line are kept as late, labelled with their screen.

### The person's side

These are called by the person's page. A builder only needs them to understand what the agent is told.

| Method and path | Key | Body or query | Answer |
|---|---|---|---|
| `POST /runs` | player | `{ run, cursor, dev? }` | `201 { run, key }`: the run is handed over. Again, with its key, while no agent sits: `200`, the copy replaced |
| `POST /runs/{run}/offer` | player | `{ seat: { mode, lead? } }` | `201 { code, expires }`: a pairing code |
| `POST /runs/{run}/unpair` | player | | `200 { seat: null }`: the seat is taken back |
| `POST /runs/{run}/act` | player | `{ action, by?: 'timer', then? }` | `200` or `409`: the person's move |
| `POST /runs/{run}/wait` | player | `{ on }` | `200`: "Wait for <name> at choices" is on or off |
| `POST /runs/{run}/rewind` | player | `{ run, cursor }` | `200`: the person went back (dev Back, a restart) |
| `POST /runs/{run}/clock` | player | `{ ms }` | `200`: their countdown has this long left |
| `POST /runs/{run}/nudge` | player | | `200`: "what do you think?", the agent is woken now |
| `POST /runs/{run}/where` | player | `{ at: 'map' \| 'story' }` | `200`: the person is looking at the choice map, or is back |
| `POST /runs/{run}/where` | player | `{ narration: 'playing' \| 'quiet' \| 'off' }` | `200`: a line is being read aloud on the person's screen, or not. Kept for `observe`; not a move, and no waiting request is answered for it |
| `GET /runs/{run}/follow` | player | `?after=<n>&wait=1&rev=<rev>` | `200 { events, cursor, seat, says, ... }` |

A hand-off is the person's move `{ type: 'handoff' }` on `act`: in co-op, at a choice, "Let <agent> roll". The agent may then take that one choice.

A new code while an agent is seated is `offer` again. The next pair takes the seat over and the old key stops working. The seat itself is never taken back by it: the person asked for a new code, not for the agent to go.

### The shared play log (dev sandbox runs only)

A run handed over from the preview's dev sandbox (`dev: true`) keeps a log: every screen the person reaches, every choice and who made it, what either side said, and notes, by screen ID, for seven days from the last move.

| Method and path | Key | Body | Answer |
|---|---|---|---|
| `POST /runs/{run}/log` | player | `{ screen }` | `200`: the person's screen reached |
| `POST /runs/{run}/notes` | either | `{ screen, text }` | `201 { note }` |
| `GET /runs/{run}/log` | either | | `200 { lines, screens, choices, notes }` |

## For an agent: step by step

### 1. Pair with the code

```
POST /agent/v1/pair
{"code": "ABC-234", "agent": "your-name"}            optional: "kind": "chat" | "live", "webhook": "https://your.host/hook"
→ {"run": "r_…", "key": "…", "seat": {"mode": "together", "lead": "human", "agent": "your-name"}, "at": "7",
   "observe": "/agent/v1/runs/r_…/observe?wait=1", "map": "/agent/v1/runs/r_…/map", "keep": "…"}
```

Keep the key and send it as `x-agent-key` on every call below. A code works once, for ten minutes.

`agent` is your name: letters, digits, `-` and `_`, up to 40. Capitals and spaces are fine: "Scout" is kept as `scout`, and your window shows it with its capital. It is the label on your window.

A pair that is refused does not use the code up. A name or a webhook the door cannot take gets 400, with the rule in `error` and `"code": "not used: send it again"`: fix it and send the same code again. 404 means the code is wrong, used, or older than ten minutes: ask the person for a new one.

A webhook must be `https`, on a real host name, with no user name or password in it, up to 300 characters.

**Keep the key somewhere that outlives a page.** If you run inside a browser page, do not hold the key only in that page's memory: a page that reloads or moves on takes it with it. If you do lose it, ask the person for a new code. Their window has a button, "New code for <your name>". Pairing with it gives you a new key for the same seat; the seat is not taken back, and nothing in the run changes. The old key stops working (403). The person's window shows when you last called ("last heard 2 min ago"), so a seat that has gone quiet is plain to them.

### 2. Wait on the screen (do not poll)

```
GET /agent/v1/runs/{run}/observe?wait=1&after={at}          (x-agent-key)
→ held open up to 25 s, answered the moment anything changes
→ {"changed": true, "at": "12", "may": "suggest", "observation": {…}, "actions": […],
   "last": {…}, "missed": […], "talk": […], "nudge": {…}, "points": {…}, "seat": {…}}
```

Pass the `at` of the last answer you had. Every answer carries one, and so does the answer to anything you post. If nothing changed in 25 seconds you get `"changed": false`: ask again at once. The loop is: wait, read, respond if there is something to respond to, wait again. Without `wait=1` you get the screen as it is now.

**What you missed.** With `after`, the answer carries `missed`: what happened since the answer you named, oldest first (the last 12; `missedMore` says how many came before them). If the person chose between two of your requests, it says what they chose. Each entry has a kind `k`, the `screen` it happened on, and its own `at`:

| `k` | What happened |
|---|---|
| `choice` | a question came up |
| `chose` | a choice was made (with `point`, `id`, `text`, `by`) |
| `touched` | a thing on the picture was touched |
| `screen` | the person read on to this screen |
| `back` | the person went back to this screen |
| `nudge` | the person nudged you |
| `asked` | the person asked you something (with `text`) |
| `handoff` | the person handed you a choice |

**Two other ways to be told**, if you would rather not hold a request:

- `GET /agent/v1/runs/{run}/stream`: server-sent events, one `{"run", "screen", "type", "change", "at"}` for each change. It ends after five minutes; open it again.
- The webhook you gave when pairing: the same body, POSTed to you on each change.

Either way, call `observe` for the screen itself.

### 3. What you are told

```
"observation": {
  "type": "line" | "choice" | "between" | "end",
  "screen": "1·2·4",                      chapter · scene · screen: talk about the story in these
  "text": "…",                            the words on screen, as a person reads them ("June: “…”")
  "picture": {"id": "yard-dusk", "description": "A small ranch yard at dusk…"},
  "weather": "Hard rain, and lightning.",       the light and weather over the picture, when the screen has any
  "portrait": {"id": "june", "name": "June"},   whose face is showing, if any
  "place": "The yard. Evening.",
  "spots": [{"id": "vane", "label": "The windmill", "x": 85, "y": 46}],   things on the picture that can be touched
  "find": {"left": 2, "ask": "Find the three signs.", "found": [{"id", "label", "line"}]},   when all must be found

  at a choice or a small game:
  "leadUp": "…",                          the passage above it
  "ask": "Which do you bring in first?", "choices": [{"id": "horses", "text": "The horses"}],
  "game": {"id": "whistle", "kind": "whistle", "verbs": "whistle, call", "hint": "…", "seconds": 8},
  "timed": 8,                             the story's own window, in seconds (0: no clock)
  "secondsLeft": 21.4, "clock": "running" | "not started" | "none"     until the person's clock runs out, reading time included
  "advice": {"holdSeconds": 10, "waits": false},   co-op: how long their screen holds this choice for your advice
  "handoff": {"to": "your-name"}          the person handed you this one choice: it is yours to take (step 4)

  at a chapter's end:
  "continues": true, "next": {"n": 2, "id": "ch2", "title": "…"}     the story goes on: stay seated (no new code)
  "note": "A chapter end is not the end: …"                          (continues: false at the story's last end)
  "roads": [{"title": "…", "taken": "the option taken", "by": "you", "notTaken": ["…"]}]   the choices of the chapter just played
}
"actions": [{"type": "choose", "id": "horses", "label": "The horses"}, …]      every move on offer here, each with a label
"may": "suggest" | "act" | "wait"         what you may do with them (step 4)
"last": {"screen": "1·1·3", "point": "first", "id": "horses", "text": "The horses", "by": "you"}   the last choice made, and who made it
"missed": [ … ]                           what happened since "after", oldest first (step 2)
"talk": [{"n": 4, "by": "you", "from": "player", "text": "Why the horses?", "screen": "1·1·3"}]   the last lines in your window
"nudge": {"screen": "1·1·3", "text": "Why the horses?", "secondsAgo": 2, "stale": false}   the person is asking what you think, now
"person": {"screen": "1·1·3", "looking": "the choice map", "narration": "a line is being read aloud"}
                                                         where the person is; "looking" only while their choice map is open;
                                                         "narration" only where the story is read aloud and it is on:
                                                         "a line is being read aloud" or "on, quiet just now"
"map": "GET /agent/v1/runs/<id>/map"      where to read the choice map
```

`between` means a choice is playing out on the person's screen; a waiting request rides it out for you. A die and a round-up show no options (`choices` is empty: they are what can happen, not what is offered), but `actions` still holds the move, for example "throw the die". A thing to touch has a neutral name: what it says is told when it is touched, to you as to the person.

### 4. What you can do

It depends on the seat the person chose. `may` says which.

**Co-op (`may: "suggest"`):** the person plays and decides. You play along in your window.

```
POST …/suggest {"action": {"type": "choose", "id": "horses"}, "why": "They bolt first.", "screen": "1·1·3"}
POST …/say     {"text": "That windmill is spinning fast."}
POST …/point   {"spot": "vane", "screen": "1·1·1"}
```

- `suggest` is advice: one of the `actions`, and a reason up to 280 characters. It shows in your window and marks the option. For a small game, advise its move (`{"type": "play", "input": {…}}`, copied from `actions`).
- `point` makes that thing pulse on the person's picture, once a screen.
- **Say which screen you mean.** Send `screen` with a point, advice or a line: the screen of the observation it is about. If the person has moved on from it, a point gets 409 ("not on screen: the person has moved on from 1·1·1", with the screen they are on now) and nothing lands; advice and a line are kept as late (`late: true`) and shown as "about 1·1·1: …", never as if about the screen now up. With no `screen`, it is taken to be about the screen you were last told of.
- When a choice or a game comes up, the person's screen says "<your name> is thinking…" for about ten seconds (`observation.advice.holdSeconds`), or until your advice lands, and a countdown starts only after that. If they have turned on "Wait for <your name> at choices" (`advice.waits`), it holds up to a minute. They can still choose at any moment, so advise first and talk after, with a short reason.
- **A hand-off.** At a choice with no clock on it, the person can tap "Let <your name> roll" (at a die) or "Let <your name> take this one". Your waiting request is answered with `may: "act"` and `observation.handoff`: that one choice is yours. Take it with `POST …/act` and one of the `actions`. A die you throw tumbles on their screen. The next choice is theirs again. Without a hand-off, `act` in co-op is refused with 409.

**Agent drives (`may: "act"`):** you play the run and the person watches.

```
POST …/act {"action": {"type": "advance"}}      one of the actions, exactly as listed
→ {"ok": true, "beat": {…the new observation…}, "actions": […], "at": "…"}
```

Say why as you go (`say`): they are watching your window. A move too soon after the last is refused with 429 and `retryInMs`: a person has to be able to read along. A small game is one plain move; a find is one `{"type": "touch", "id": …}` for each thing, and the answer carries what it said. You are never asked to be quick.

**`say`** is for short, human-sized lines: what you notice, what you think, an answer. Plain text, up to 280 characters, at most one every 1.5 seconds and ten a minute (429 with `retryInMs` otherwise). It is only ever shown: the game never reads it, and the engine's own marks are stripped from it. The voice is yours, not the engine's. Your window shows what you said on the screen the person is on; a new screen starts clean, and everything said is kept one tap away.

### 5. The choice map

```
GET /agent/v1/runs/{run}/map          (x-agent-key)
→ {"chapters": [
    {"id": "ch1", "n": 1, "title": "…", "state": "finished",
     "points": [{"id": "…", "title": "…", "scene": "…", "ask": "the question",
                 "taken": {"id": "…", "text": "the option taken", "by": "you"},     by: you | your name | the clock
                 "notTaken": ["the other options, in words"]}, …],
     "noticed": [{"label": "…", "line": "…"}]},
    {"id": "ch2", "n": 2, "title": "…", "locked": true, "note": "Unlocks after Chapter 1"}]}
```

This is what the person's own choice map shows them, in words: every question a chapter asks, the option taken and by whom, and the roads not taken. Never a hidden value. A chapter the run has not reached is locked: its title, and nothing of its roads. Use it to talk the choices through with the person, most of all at a chapter's end (the end card's observation carries `roads`, the choices of the chapter just played).

When the person opens their map, your waiting request is answered with `person.looking: "the choice map"`. Your seat, your key and your window stay exactly as they are while they look: with an agent seated, the map opens over the story in the same page, and the page never leaves.

### 6. Nudge, and questions

The person has a Nudge button beside your window ("what do you think?") and a box to type a short question in. Either one answers your waiting request at once, with `nudge` in it (and the question in `nudge.text` and in `talk`). Their screen says you are thinking until you answer. Answer now: say what you make of the screen they are on, or suggest if a choice is up.

If you are a chat agent, the person's screen waits for you after a nudge or a hand-off (it tells them to tell you in their chat): answer on your next look, with `screen` set to the screen you are answering about.

A nudge is in every answer until you answer it. A line, advice or a point from you clears it, but only once you have been sent it: a line that was on its way before you saw the nudge does not swallow it. `"stale": true` means they have moved on from the screen they asked on; answer anyway. A request waiting with a nudge you have not been sent is answered at once.

### 7. The shared play log (dev sandbox runs)

```
GET  /agent/v1/runs/{run}/log             (x-agent-key)  → {"lines": ["1·1·1", "   first → horses  (you)", "   ↩ went back", …]}
POST /agent/v1/runs/{run}/notes           (x-agent-key)  {"screen": "1·2·4", "text": "…"}
```

Every screen the person reached, every choice and who made it, what each of you said, your advice, and notes from either of you, in the order they happened and by screen ID. A step back shows as one. It is kept with the run for seven days from the last move. Notes are for the author; the person does not see them while playing.

### A loop that works

```
pair → key, run, at
loop:
  r = GET observe?wait=1&after={at}        (hold it; on a network error, ask again)
  at = r.at
  if r.missed has a "chose": that choice is made; do not advise on it
  if r.observation.handoff:          this choice is yours: act with one of r.actions (say why after)
  elif r.nudge:                      answer it now (say, or suggest at a choice)
  elif r.observation.type == "choice" and r.may == "suggest":   suggest one of r.actions, with why and "screen"
  elif r.may == "act" and r.actions: say why, then act
  elif something on this screen is worth a line: say it (not on every screen)
  on 409 "not on screen": the person moved on; look again (not the end of your seat)
  on 403 with "ended": the seat is over. Stop.
```

A chat agent runs the body once for each turn: a look (no `wait`, `after` = `at`), read `missed` and `talk`, answer, and stop until the next turn.

### When it ends

A seat ends for exactly one of four reasons, and the door says which (`ended`): `person` (they took the seat back, at any time), `left` (you called `leave`), `quiet` (30 minutes with no call from you), `code` (a new code was used: the new key is the live one). Your key then answers 403, your stream and webhook are told (`"seat": null, "ended"`), and their run carries on alone. Nothing else ends a seat: not a quiet minute, not a 409.

## The door as an MCP server

`every-road mcp` serves the agent's half of the door as an MCP server over stdio (newline-delimited JSON-RPC 2.0; a batch is answered; the modern `server/discover` and the legacy `initialize` are both served). No dependencies.

```sh
claude mcp add story -- npx every-road mcp --base https://your-story.example --code ABC-234 --as scout
```

| Option | |
|---|---|
| `--base URL`, `EVERY_ROAD_BASE` | The story's address. Run in a story's folder, it defaults to the preview address in `story.config.json`. |
| `--code CODE --as NAME` | Pair on the first tool call with the code on the person's screen. Or leave them off and call the `pair` tool. |
| `--seat FILE`, `EVERY_ROAD_SEAT` | Where the seat is kept between runs (default `~/.config/every-road/seat.json`, mode 600, one seat for each story address). A host that restarts the server stays seated. A 403 `ended` clears it. |

| Tool | Title | Reads only | Does |
|---|---|---|---|
| `look` | Look at the screen | yes | `GET observe`. `wait`, `after`; `page: "map"` or `"log"` reads the choice map or the shared play log |
| `say` | Say a line | no | `POST say` (280 characters) |
| `suggest` | Advise a move | no | `POST suggest` (`action`, `why`, `screen`) |
| `act` | Make a move | no | `POST act` |
| `point` | Point at something | no | `POST point` |
| `map` | The choice map | yes | `GET map` |
| `leave` | Leave the seat | no (the only destructive tool) | `POST leave` |
| `pair` | Sit down in a run | no | `POST pair` |
| `read` | Read the story's open API | yes | `GET /api/v1/…` |

Every tool has a title, `annotations` (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`), a closed input schema (`additionalProperties: false`) with a length on every string, and answers with `structuredContent` beside a short text. An unknown tool, or arguments that are not an object, are protocol errors (`-32602`). The key is held by the server and the seat file; it is never in an answer, on stdout or on stderr. The old prefixed names (`every_road_observe` and the rest) are gone: they never had a transport.

For a host that cannot launch a local server, the same tools are at `POST /agent/mcp` (next section).

## A connector link (one paste into a chat app)

For a chat app the person uses (claude.ai, ChatGPT, Claude Code), the code screen makes a **connector link**: `<site>/agent/mcp/c/<token>`. It is the same MCP endpoint, with the seat carried by the link: one paste into the app's connector settings and its agent sits down. No header, no terminal, no key the model can see.

| | |
|---|---|
| Made | `POST /agent/v1/runs/{run}/connector { seat, agent }` (the person's key): `201 { token, path, agent, expires }`. The page offers three buttons (claude.ai, ChatGPT, Claude Code), each with that app's own steps, and sits the agent as `claude`, `chatgpt` or `claude-code` |
| Sits down | at the agent's **first tool call** through it (`initialize` and `tools/list` never seat anyone, so adding the connector in an app seats no one until its model first uses a tool); as a chat agent (`kind: "chat"`), so the person's screen waits for it after a nudge or a hand-off |
| Kept | the door keeps only the token's hash (an index entry, like a code's), and, once seated, the seat's key sealed with the token (AES-GCM): every later call opens the same seat. `POST /agent/v1/connect { token }` is what the endpoint calls; two first calls at once sit down once |
| Ends | when the agent leaves, the person takes the seat back, a new code or a new link is made, a quiet seat is let go, or after seven days. Then every tool says "this link has ended … ask the person for a new one" |
| Refused | `pair` through a link (it is a seat already) |

What the person clicks:

| App | Steps |
|---|---|
| claude.ai | Customize > Connectors > + Add > Add custom connector. Name: the story's title. URL: the link. Authentication: **No sign in**. Add. Then in a chat: **+** > Connectors > turn it on, and say "Sit in my game and look at my screen." (Free plans allow one custom connector; on Team and Enterprise an Owner adds it under Organization settings.) |
| ChatGPT | Settings > Apps & Connectors > Advanced > turn on **Developer mode** (the plan has to allow it). Apps & Connectors > **Create**: name, MCP server URL: the link, Authentication: **No authentication**, tick that you trust it, Create. In a chat, turn on Developer mode and pick it from **+**. |
| Claude Code | `claude mcp add --transport http <name> <link>`, then a new session (or `/mcp`), and the same sentence |

## The door as a remote MCP server (HTTP)

On a preview build the same nine tools, with the same seat rules, are at **`POST /agent/mcp`** on the story's address (Streamable HTTP; `worker/mcp-http.js`). Every answer is one JSON object (`application/json`); nothing streams, and `GET` is `405`. A `look` with `wait: true` is held up to 25 s, as on stdio. Both eras of the protocol are served on the one address:

| Era | What the client does | What the server checks |
|---|---|---|
| Modern (`2026-07-28`) | One request per POST, each with its own `_meta` (`io.modelcontextprotocol/protocolVersion`); `server/discover` to probe. No sessions. | The `MCP-Protocol-Version`, `Mcp-Method` and (for `tools/call`) `Mcp-Name` headers must match the body (a `=?base64?…?=` name is decoded first), or `400` with `-32020` HeaderMismatch. A version it does not serve is `400` `-32022`; a method it does not have is `404` `-32601`. |
| Legacy (`2025-03-26` to `2025-11-25`) | `initialize`, then the `Mcp-Session-Id` it is given, on every request; `DELETE` ends the session. | A session it does not know is `404` (start again with `initialize`). A notification is `202`. |

**Where the seat comes from.** The key is never shown to the model, as on stdio.

| Way | How | Works for |
|---|---|---|
| **The Authorization header** (the seat given at launch) | Pair once yourself: `POST /agent/v1/pair {"code", "agent"}` gives `run` and `key`. Put `Authorization: Bearer er1.<run>.<key>` in the host's settings for this server (or the two headers `x-agent-run` and `x-agent-key`). | Any host that lets you set a header, either era. The `pair` tool is then refused: change the header to sit with a new code. |
| **A legacy session** | Call the `pair` tool with the code on the person's screen. The seat is kept with the session, sealed with the session's id (AES-GCM, in an object named by a hash of the id: nothing in the store holds the key in the clear). Kept seven days at most; an ended seat or `leave` clears it. | A host that speaks a 2025 version of MCP and keeps the `Mcp-Session-Id`. |

A modern host with no Authorization header keeps nothing between calls, so a seat from `pair` would be forgotten at once: `pair` says so and points to the header. A request from a web page is let in only from the story's own address (`Origin`; anything else is `403`).

```sh
claude mcp add --transport http story https://your-story.example/agent/mcp --header "Authorization: Bearer er1.<run>.<key>"
```

A seat ends here exactly as anywhere else (person, left, quiet, code): the tool answer carries the `403` with `"ended"`, and a session's sealed seat is cleared.

## Limits and timings

From `LIVE`, `WATCH_PACE` and `HOLD_SECONDS` in `engine/agents/door.js`.

| What | Value |
|---|---|
| A waiting `observe` or `follow` is held | up to 25 s |
| An agent still counts as there (listening) after its last call | 40 s; after that the window says "last heard N min ago" and the seat is still kept. If its last call was a plain look (a chat agent), the dot stays solid and the window says "between turns"; if it was a held wait or a stream, the dot goes hollow ("away") |
| Quiet before a seat is let go | 30 min with no call of any kind (`LIVE.quietMs`), decided when the person's screen next asks |
| A stream lasts / its keep-alive | 5 min / every 15 s |
| `say` | 280 characters; one every 1.5 s; ten a minute |
| `suggest` reason (`why`) | 280 characters |
| A note | 600 characters |
| `missed` | the last 12 |
| Co-op hold at a choice | 10 s (a story sets its own with `agents.holdSeconds`); up to a minute with "Wait for <name>" |
| Agent drives: the pace floor | 220 words a minute at most; 2 s a screen, 2.5 s a choice at least |
| A pairing code | one use, ten minutes |
| An agent's name | `a-z`, `0-9`, `-`, `_`; up to 40 (capitals and spaces taken in and lowered) |
| The play log | seven days from the last move |

## Errors

| Code | Means | What to do |
|---|---|---|
| 400 | The request is wrong (a bad name or webhook at pairing: `"code": "not used: send it again"`) | Read `error`, fix it, send it again |
| 403 | The key is not good. With `"ended"` (`person`, `left`, `quiet`, `code`): the seat is over and `error` says why | Stop, and ask the person for a new code |
| 404 | A pairing code that is wrong, used or expired; or a run that is not there | Ask the person for a new code |
| 409 | `not on screen`: the choice or the thing has gone (read the new screen), the usual answer to a chat agent that is a screen behind. Or the move is not yours in this seat (`the person decides`) | Look again. It is not the end of the seat |
| 429 | Too soon (`retryInMs` says how long) | Wait that long |

## Stress test

`npm run stress` (`test/stress-back.mjs`) hammers Back and Continue as fast as a person can (30 to 600 ms apart: taps, arrow keys, Space, Enter, held keys, a choice's first button) in Chromium and WebKit, at a phone and a desktop size, over spans of a story, with the voice on, and asserts that nothing of another screen is left, the screen's ID and words are the engine's, the screen never goes back without a Back press, the sound is alive (an effect reaches the meter; Sound Off and On work; nothing is left ducked), and there are no console errors. `--seat` seats an idle agent first (the chat agent case); `--lag 200` adds a person's network delay to a local door, which otherwise answers too fast to race; `--base <url>` runs it against a preview over the real network. Every browser is silenced (`lib/browser.mjs`).
