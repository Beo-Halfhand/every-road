# New author: start here

Every Road turns your story into a game that plays in a phone's browser. The reader makes choices, and the choices change what they read later. You write the story and make every decision. Your AI does the technical part: the files, the commands and the checks.

This is the **dev version** (0.0.x). It works and passes its own checks, but it can still change between versions. What you run into decides what gets fixed next.

## What you need

- **A computer** with a terminal (the window where you type commands: Terminal on a Mac). It is built and tested on a Mac; Linux should work; Windows is untested.
- **Node 20 or newer** (it runs the engine). Get the version marked LTS (long-term support) from [nodejs.org](https://nodejs.org). Check it with `node --version`.
- **git.** Check it with `git --version`. On a Mac, running `git --version` the first time offers to install it.
- **An AI that can read files and run commands in a folder on your computer** (a coding agent, such as Claude Code). A chat window alone is not enough: it has to run the checks. "Open your AI in a folder" means start it there: for a terminal agent, `cd` into the folder and start it; for an app, choose that folder as the project.
- **Later, only if you want a link to send people:** a free Cloudflare account. You log in yourself; nobody else handles it.

## Get the engine

Make one folder for your work, and put the engine in it:

```sh
mkdir my-stories && cd my-stories
git clone --branch v0.0.33 https://github.com/Beo-Halfhand/every-road.git
```

git may print `warning: refs/tags/v0.0.33 … is not a commit!` and a note about a "detached HEAD": both are normal when you clone a fixed version, not errors. You don't need a GitHub account to clone it. If git asks you to log in, check the address: a typo makes GitHub answer as if the repo were private.

Your AI will run `npm install` inside `every-road/` once. That only adds a `node_modules/` folder of the engine's own parts, which git ignores; the engine itself is not changed.

Your folder will end up like this:

```
my-stories/
  every-road/     the engine: you and your AI read it, never edit it
  my-story/       your story (your AI makes it in the first sitting)
  world/          optional: your world bible (see the end of this page)
```

## The one thing to tell your AI

Open your AI in the `my-stories` folder and give it this:

> Read every-road/README.md and every-road/skill/story-engine/ first (SKILL.md, then references/AUTHORS-GUIDE.md). Then follow the README's "Your first story, in one sitting" to make my-story next to it, using the engine I cloned, run the checks, and start the local preview so I can play it. Use my premise instead of the README's example words: <one or two lines of your own>. Call it "<your title>", and make the second choice count too.

In one sitting you get a short story with two scenes and a choice in each, that passes every check and plays in your browser. It is a try-out. If you'd rather just see it work first, you can leave out the premise sentence: your AI then uses the README's own example (a knock at a door, a cat on the stairs).

**Playing it.** Your AI starts the preview and gives you an address, `http://127.0.0.1:8790/`. Open it in your browser. It works only on your computer, and only while the preview is running: if it has stopped, open a terminal, type `cd ` and the path to your `my-story` folder (for example `cd ~/my-stories/my-story`), then `npx every-road dev` (Ctrl+C stops it). It opens with a dev bar at the foot of the screen (screen IDs, Back); add `?dev=0` to the address to see it the way a reader will.

**Three things to expect, so they don't look like mistakes:**

- Every check shows two warnings at first. `no plan`: a chapter has no plan you have signed yet; the try-out has none on purpose, and your real Chapter 1 starts with one. `DRAFT ART`: the pictures are still placeholder cards.
- Your AI may ask whether your story will ever be public, for example as a project anyone can see on GitHub. Your private notes (the bible and the plans) are kept out of the story's version history (git). They go in only if you say the story will stay private. If you're not sure, say "not sure": that keeps them out.
- The title is "My Story" until you give one. Tell your AI the real title whenever you have it.

**After the try-out,** the skill walks you and your AI through a whole story, one step at a time: the bible, a plan per chapter that you sign, the scenes, the choices that carry, pictures, sound, and a preview link. Read the author's guide yourself first: it is written for you. It is `every-road/skill/story-engine/references/AUTHORS-GUIDE.md`, and when the real story starts your AI puts a copy in your story folder (the same text).

## Where your story lives

- **On your computer, in your own folder.** Making, checking and playing it all happen on your machine. The engine has no account, no tracking and no upload. Nobody who works on the engine sees your story unless you send it to them.
- **Nothing leaves until you choose.** Only `deploy` and `promote` put anything online, on your own Cloudflare account. `deploy` makes a preview that search engines are told not to list, but it is not locked: anyone who has its address can play every chapter on it. The address is your game's name plus `-preview`, so someone who knows your public address can guess it. `promote` makes a chapter public, and only after you type a confirmation. In this dev version `promote` does not yet keep everything of a later chapter out of the public build: pictures, sounds and notes it names outside its story file, and earlier drafts of a released chapter, can still go out. Before you promote, look through `dist-public/` (or ask your AI to).
- **Your notes stay out of git.** Your story's `BIBLE.md`, `bible/` and `plans/` folders are kept out of git by default, so they can't end up in a public repo by accident. The checks also look for lines from them copied word for word into the game: one or two short lines are a warning (you may have meant those words to be on screen), and a long line or three or more fail the check. Read the warnings. A sentence lifted out of a longer line is not caught, so keep your notes' words out of the story yourself.
- **What a story's repo holds.** Everything else in the story folder is committed when you commit: every chapter's words (released or not), the checks' records, the character passports in `cast/`, the picture recipes and log (`art/recipes.json`, `generations.jsonl`). Full-size pictures and the contact sheet (`art/render/`, `art/sheet.*`) stay out of git. If the story's repo will ever be public, keep that list in mind, or keep the repo private.
- **Your AI is the exception.** Whatever your AI reads is sent to the company that runs its model, under that company's terms. If that matters to you, check its privacy and training settings before you show it your world, or use a model that runs on your own machine. The same goes for an AI you seat in the game itself (the agent seats, off unless you turn them on): it sees the screens it plays.
- **It's yours.** A story you build on the engine belongs to you: its words, world, characters, pictures and sound. The engine's code is under the Apache-2.0 licence (a standard open-source licence: you may use and change the code freely, and keep its notice; every build puts the notices in a `licenses.txt` for you), and that covers the code only, not what you make with it.

## Pictures

- **To start:** every picture is a named placeholder card, so the story plays on day one.
- **The usual way: your own pictures.** Drawings, scans of sketches, photographs, or art you made or commissioned. Put each one in `art/render/` with the name the story gives it, and your AI packs it in (README, "Pictures").
- **A local model** can paint them on your own machine, but only on an **Apple-silicon Mac** (M1 or later) with a lot of memory (20 GB free while it works). The model downloads once; after that nothing is sent out to make them.

## Sound and voices

- **Sound** works from the start: the engine makes its own (a low hum or a chord under a scene, and short sounds such as thunder, a gust of wind, a drip, a latch, a chime). Rain, a fire, a crowd and the like are recordings you add: your own, or public-domain ones, each with its source written down.
- **A narrator's voice** can read the story aloud. Today that is a machine voice recorded on your own computer (Apple-silicon Mac, set up once: `every-road/docs/NARRATION.md`). Reading it in **your own recorded voice** isn't built yet. If you want it, say so (below).
- The reader can always mute, and Settings has the voice speed and volume.

## Tell us what broke

- **Open an issue** on GitHub: [github.com/Beo-Halfhand/every-road/issues](https://github.com/Beo-Halfhand/every-road/issues). Say what you did, what you expected and what happened; paste what the check printed. Your AI can write it for you. An issue is public: leave out any lines of your story you want to keep to yourself, or send a DM instead.
- **Or DM Beo Halfhand on X** ([@Beo_Halfhand](https://x.com/Beo_Halfhand)).
- Your AI can name any screen by its ID (`1·2·3`: chapter, scene, screen). Put the ID in the note and we can find it at once.

## Optional: a world bible in Obsidian

If your world is big (a long history, many people, places, rules), keep it in an [Obsidian](https://obsidian.md) vault: a folder of plain text notes that link to each other. It sits **next to** your story folder (`my-stories/world/`), so it is never built into the game and never pushed with the story. Obsidian is optional; any folder of Markdown notes works the same.

A starter vault is in `every-road/templates/world-bible/`. Copy it once:

```sh
cp -R every-road/templates/world-bible world
```

Then open `world/` in Obsidian ("Open folder as vault"). It has:

- `00 Start here.md`: the front door. One paragraph on the world, and a link to every note that matters most. Your AI reads this first.
- Five blank notes in `Templates/`: a **character**, a **place**, a **timeline** entry, a piece of **lore** (a rule of the world, a faction, a technology) and a **chapter plan**. Copy one into `Characters/`, `Places/`, `Timeline/`, `Lore/` or `Chapters/`, rename it and fill it in.

**How your AI uses it.** Before it writes a chapter, tell it: "Read world/00 Start here.md, then only the notes this chapter needs." It reads the front door, follows the links for the people and places in that chapter, and writes the story's one-page `BIBLE.md` and the chapter plan from them, for you to sign. It never copies whole notes into the story. The vault stays the full truth; the story takes what each chapter needs.

**Keep it findable, not just full.** A short front door with good links beats a big pile of notes. Give each note one subject, a one-line summary at the top, and links to the notes it touches.

(If you would rather keep the vault inside the story folder, put it at `my-story/bible/world/`: still out of git by default, and then the checks also look for whole lines from it copied word for word into the game. Lines with `[[links]]` or other Markdown marks rarely match word for word, so don't count on it.)
