# story-engine skill

Teaches an AI agent to turn an author's own story into a playable choice game for phones, with the [Every Road](https://github.com/Beo-Halfhand/every-road) engine: chapters, choices that change later words, choices that carry from one chapter to the next, a second narrator who remembers, a choice map, save slots, painted pictures, sound, and a preview on the author's own Cloudflare account. The engine's checks prove what the author planned: the fixed beats land on every road, every choice is real, every carry changes the words, old saves still open, and every screen fits a phone.

The author decides and signs off. The agent proposes, writes and checks, and never ships on its own.

## What to bring

- **A story or an outline.** A page is enough. It does not have to be finished.
- **Why you want to tell it,** in a sentence or two. It is the first thing your agent reads before every job.
- **Your main characters:** what each wants and how each talks.
- **Your world's rules:** what can never happen, what always does.
- **A look and a tone:** a sentence each, or pictures you like.
- **An AI coding agent** that can read this folder, and a computer with Node 20 or newer.
- **Later, not on day one:** a way to make pictures (a local model on your own machine, or your own art), headphones, and a free Cloudflare account for the preview.

You do not need to know Ink, JavaScript or how to deploy. Your agent does that part. You make the decisions, read the chapters, and play the preview. Start with [the author's guide](references/AUTHORS-GUIDE.md).

## Files

| File | For |
|---|---|
| `SKILL.md` | The agent: when to use it, the eleven steps and their "done when", the safety rules, what to report |
| `references/AUTHORS-GUIDE.md` | The author, in plain words: planning, choices that matter, art, sound, pacing, how to work |
| `references/plan-template.md` | The chapter plan the author signs before a chapter is written |
| `references/story-format.md` | Every tag and file, a worked scene, the traps |
| `references/choices-and-carries.md` | Fixed beats, real choices, values, carries, a second narrator, keeping branches small |
| `references/art.md` | The look, recipes, the local model or your own pictures, the contact sheet, rerolls, hand fixes, pack |
| `references/sound.md` | Sound kinds, recordings and their licences, the audition page |
| `references/checks.md` | Each check, what a failure means, what to do |
| `references/release.md` | Preview, playtest, promote, the link card, What changed, credit |

**The sample.** "Storm Night", a two-chapter story made with these steps, is in the engine repo under `stories/storm-night/`: its one-page bible, its passports, its signed plan with every engine feature at a planned screen, and its generation log.

**Needs:** Node 20+, git, and the engine (a clone of the repo, or `npx github:Beo-Halfhand/every-road#v0.0.33`). For pictures from the local model: a recent Mac with a lot of memory and mflux. For the preview: a free Cloudflare account, which the author logs in to themselves. No keys are handled by the agent.

**Status:** dev version, pinned to every-road v0.0.33. Fresh agents with only the engine repo, its README, this skill and the one-page [NEW-AUTHOR.md](../../NEW-AUTHOR.md) built a two-scene story from their own premise that passed every check and played locally (2026-12-05); what they stalled on was fixed in the docs. The first cold run (2026-11-13, v0.0.4) found 42 things, all fixed since.
