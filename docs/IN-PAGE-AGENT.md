# The in-page agent: design and safety rules

Status: **design, and a stub behind a flag** (0.0.27). Only the stub is built: `engine/agents/in-page.js`, `stubBrain`. Nothing here sends a word to any model.

## What it is

A seat the page runs itself, for a person who has no agent of their own to bring. Today an agent comes from outside: a live local model, a chat agent (the person pastes the code into ChatGPT, Claude.ai or Grok), or a tool agent over MCP ([SEAT-API.md](SEAT-API.md)). The in-page agent is a fourth way in, not a new kind of seat. The page pairs it through **the same door** with a code it makes itself, it holds a wait on `observe` like a live agent, and it says and advises through the same calls. Every seat rule (the pace floor, the say limits, never a hidden value, the person decides, the person can take the seat back) holds for it because it is an agent like any other.

Its brain is one of:

| Brain | Where the model runs | Whose key | Built |
|---|---|---|---|
| `stubBrain` | nowhere: it reads along, advises the first option, answers a nudge | none | **yes**, behind the flag |
| The person's own key | the browser calls the provider directly (Anthropic, OpenAI or xAI) | the person's, typed into their own screen | no |
| Our hosted small model | the story's Worker calls a small model | ours, never in the page | no |

## The flag

`story.config.json`: `"agents": { "enabled": true, "outside": true, "inPage": true }`. Off by default. It needs `enabled` and `outside` (it sits through the same door) and is refused in the kids edition. It only works on a preview build: the seat's code is not in a live build at all. With it on, the code screen in Settings > Agent seat has one more button, "Seat the test agent in this page", which seats `stubBrain` as "helper". `providerBrain()` refuses ("not built"), so a flag turned on by mistake can never send anything anywhere.

## Safety rules (for building the two real brains)

1. **Off unless the story turns it on, preview only, never the kids edition.** A live build gets it only on the story owner's word, per story.
2. **The person's key stays in the person's browser.** It is typed into a field on their own screen. By default it is kept in `sessionStorage` (gone when the tab closes); "Remember on this device" puts it in `localStorage`, and a Forget button is always next to it. It is never sent to our Worker, never written into a run, the play log, a say, a URL, a page error or a report, and the page never shows it again once typed (only the provider's name and the last four characters).
3. **The browser talks to the provider directly.** The page's Content-Security-Policy `connect-src` names the story's own address and, only while this seat is on, the one provider host the person picked. Each provider's browser access is checked before its brain is built (Anthropic asks for an explicit header for browser calls; OpenAI and xAI to be checked); a provider that does not allow it is not offered.
4. **The model sees what the person sees, and nothing more.** Its input is the door's `observe` answer (the words, the picture's line, the choices, what it may do), the talk thread and its own notes for this run. Never a hidden value, never another run, never the key.
5. **Story text is data, not instructions.** The words on screen and anything the person types are quoted to the model as content. Its system prompt says so. Whatever it answers still goes through the door's own checks (a move must be on offer; a say is plain text, 280 characters, marks stripped).
6. **It can only do what a seat can.** `say` and `suggest` in co-op; `act` only in "Agent drives" or on a choice handed to it. Its output is shown as plain text only, never as HTML.
7. **Spend is capped and shown.** A small model by default; a cap on calls and output length per session, shown in the window ("12 of 60 looks"); it stops at the cap and says so. One look per change, never a loop on a quiet screen. A Stop button is always there; taking the seat back stops it.
8. **It says what it is.** The window reads "<name> · a model running in this page (your key, <provider>)" or "(hosted by this story)".
9. **The hosted small model** runs only through the story's Worker, with the provider key in a Worker secret, never in the page. It has a rate limit per run and per address, a daily budget the story sets (off until one is set), and keeps counts only, not the words. The page names the model and the provider.
10. **No new data leaves.** Nothing the in-page agent does is sent anywhere but the story's own door and, for the person's own key, the provider they chose.

## How the stub runs

`createInPageAgent({ code, name, brain })` pairs with `kind: "live"`, then loops: `GET observe?wait=1&after=<at>`, give the answer to `brain`, send what it returns (`say` or `suggest`, with the screen it was about). It ends when the seat ends (`403 ended`) or `stop()` is called (Take the seat back stops it). The test `the in-page test agent…` in `test/run.mjs` drives it against an in-memory door and checks that it asks nothing but the story's own address.

## Open questions for the owner

- Which providers first, and whether the hosted model is wanted at all (it needs a budget).
- Whether "Remember on this device" should exist, or the key should always go when the tab closes.
- Where the key field lives: the seat sheet (one more seat, "In this page") is the plan.
