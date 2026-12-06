# Preview, playtest, release

Two addresses on the author's own Cloudflare account, so preview saves and public saves never mix:

| | Worker | Holds | Indexed | Who puts things there |
|---|---|---|---|---|
| **Preview** | `<game>-preview` | Every chapter, the dev sandbox, the audition page | No | `every-road deploy` |
| **Public** | `<game>` | Only chapters released live. No sandbox | Yes | `every-road promote`, on the author's typed words |

A free Cloudflare account is enough. No database.

## The preview

The author logs in once, themselves:

```sh
npx wrangler login
```

You never see a key. If `deploy` says wrangler is missing, install it in the story (`npm install --save-dev wrangler`), nothing else.

```sh
npx every-road check
npx every-road check --browser
npx every-road card                 # optional: the link card, from a real choice screen
npx every-road deploy
```

`deploy` builds the preview, runs the forbidden check, and deploys. The first time it learns the address, writes it into `story.config.json` (`sites.preview`) and deploys once more so the link card carries a full address. It prints the address and the version; write the version down.

Then **stop** and give the author:

- the preview address;
- what is new since they last played;
- what to listen and look for (anything you could not check);
- the version to go back to (`build/deploys.log` keeps every one; `npx wrangler rollback --name <game>-preview` returns to the one before).

## The playtest

The author plays on a phone, from the title screen to the last end card, sound on. Ask for notes as they go. The useful ones are feelings: "I regret that", "I got bored here", "who is talking?".

Each note:

1. Goes into `bible/UX-RULES.md` (how the game treats the player) or `bible/CONTINUITY.md` (what is true in the story), one line, with who said it and the date.
2. Is fixed in **every** chapter, not only the one it was noticed in.
3. Gets a check, if one can hold it.

The dev sandbox is for you and the author: `?dev=1` on the preview opens every chapter, a scene picker, and a way to set earlier choices. Once a tab has opened with `?dev=1` it stays in dev mode (back from the choice map, after a reload) until the tab is closed; `?dev=0` leaves it. `?dev=1` is kept in the address, so a bookmark made mid-game opens the sandbox. A bar at the foot of the screen has Back (one screen at a time, a choice unmade; Backspace and the browser's Back too), the screen's ID (chapter · scene · screen, like `2·1·4`), the Test map (any scene, or any screen that needs input, one tap away) and the Journal (every choice in this run; a row opens the screen where it was made). To replay one small thing: Test map, its row, play it, Back, play it again. It plays in its own save slot and never touches a real run. It is compiled out of the public build.

**Talk in screen IDs.** When the author says "2·1·4 feels slow", run `npx every-road show 2·1·4`: its words, its kind (passage, plain choice, timed choice, hold, tap, drag), its settings, and what carries from it (each option's values, and the later chapter and scenes that read them). `show 2·1` lists a whole scene. Quote the ID back in your answer. Never ask for a screenshot of a screen you can `show`.

## The link card

`npx every-road card [--ch ch1] [--scene scene2] [--at "words in an option"]` plays the sandbox to a real choice on a phone-sized screen and makes a 1200x630 card from it: the picture, the question and its options, the title and the credit. It is written to `public/social-card.jpg`, and the pages carry its address with a hash, so a new card is never shown stale.

Pick a choice that makes someone want to answer it. Make the card again when the art changes.

## Release

A chapter goes public only when the author has played it on the preview and says so. Then the **author** runs, at their own terminal:

```sh
npx every-road promote ch1
```

It runs every check, then asks them to type `promote ch1`. With no terminal it refuses: an agent cannot answer for the author. Then it:

1. marks the chapter `live` in `story.config.json`;
2. freezes its choice points, option ids and values (`fixtures/frozen.json`): saves now stand on them;
3. writes the "What's new" line players see on the title screen (`content/shared/news.json`; `--note "…"` to word it);
4. builds the public build, with only live chapters in it, and deploys the public Worker.

It refuses a chapter with no signed plan, a chapter whose earlier chapters are not live, and any failed check. `--no-deploy` does everything but the deploy.

After a release, tell the author the public address, the version to roll back to, and what changed. Commit `story.config.json`, `fixtures/` and `content/archive/`: they are what keeps old saves working.

## After a chapter is live

- **Words may change. Nothing else.** Fix a typo, sharpen a line, then `record --because`. A save made on the old words finds its screen in the new ones.
- **Never rename or remove** a choice point, an option id or a value in a live chapter. The frozen check fails if you do.
- **New chapters go to the preview first,** like the first one did.
- **Tell returning players what changed.** Each promote writes the line; keep it to one sentence.

## What changed, and credit

`content/shared/changes.json`, with `"changes": true` under `features`, makes a public "What changed" page:

```json
{ "entries": [ {
  "id": "choice-map", "date": "2026-11-12", "title": "The choice map",
  "body": ["At the end of a chapter you can now see your run as a map."],
  "credit": "Idea from <the name they go by>",
  "approved": false
} ] }
```

Only entries with `"approved": true` are shown, and only the author sets that. When a player's idea makes the game better, credit them by the name they go by, **after the author has asked them**. Never add a name on your own.
