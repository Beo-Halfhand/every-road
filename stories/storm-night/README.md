# Storm Night

The sample story for Every Road. A storm is an hour off. You have one evening, one old dog and one pair of hands: bring in one field, hold the gate, and decide where the dog spends the night. In the morning you see what held.

Two chapters, sixteen screens each, about ten minutes in all. It is the engine's showcase: every feature sits at a planned screen, and its words are kept plain by a check that fails on a long sentence or a hard word. Its small games are played on the pictures themselves (a playtest, 2026-11-15): you whistle Bo back by dragging up, hold the gate against the gusts, lift the fallen post, find three signs in the mud, wrap the wire round the post and tap each animal to bring it in. `BIBLE.md` has the list by screen ID.

On the preview (`every-road-preview`; the old address redirects there) the together seat is on: Settings > Agent seat lets your own agent sit in your run with you, and in the dev sandbox the run keeps a shared play log by screen ID.

Read first: [`BIBLE.md`](BIBLE.md), one page. The signed plan, with the showcase map (every feature at its screen ID): [`plans/demo-rebuild.md`](plans/demo-rebuild.md).

| Where | What |
|---|---|
| `BIBLE.md` | The story on one page: folder laws, logline, world, engine, tone, palette, never-list, cast, chapters, the premise test, the set pieces |
| `cast/` | Passports for you, Bo and June (and Bo and June the morning after) |
| `content/ch1`, `content/ch2` | The chapters |
| `art/recipes.json` | One recipe per picture; renders are not in git |
| `generations.jsonl` | Every picture and sound made for the story, and the verdict on each (`every-road log`) |
| `public/sound/sources.json` | Where each sound came from, and its licence |
| `bible/UX-RULES.md` | The rules the game keeps for the player |
| `redirect/` | The preview's old address, kept as a redirect to the new one |

From this folder:

```sh
node ../../bin/every-road.mjs check          # every check
node ../../bin/every-road.mjs play --new     # play it a screen at a time in the terminal
node ../../bin/every-road.mjs dev            # play it in the browser
node ../../bin/every-road.mjs log            # every picture and sound made, and its verdict
```
