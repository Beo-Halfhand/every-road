# Cold review

A reader with no context plays every chapter before the author does, and says where it got lost. Every reviewer before this has had the plan in its head; this one must not.

## How to run it

1. Start a **fresh session**: a new agent, with nothing from the session that wrote the story. Give it only the brief below.
2. It plays with `every-road play`, from the story's folder. `play` goes through the agent door: it shows the words, the questions, the options and what a small game asks of the hand, never a hidden value, never the files.
3. It must not open any file in the story folder (`BIBLE.md`, `bible/`, `plans/`, `content/`, `cast/`, `art/`): the brief says so. Where you can, run it in a copy of the folder without the planning files.
4. It plays both (all) chapters twice: once as it likes, once choosing differently at every choice, so it can say whether the later chapter changed.

## The brief (paste it as it is)

> You are a first-time reader of a short story game. You know nothing about it. Play it in the terminal with `every-road play --new`, then `every-road play --pick <number>` at each choice, until it says the story is over. Do not open or read any file in this folder; only run the play command. Read every screen as a player would. Play it through twice: the second time, start again with `--new` and choose differently at every choice.
>
> Then report, with the screen ID (the `[1·2·4]` above each screen) for every point:
>
> 1. **Lost:** the first screen where you were not sure what was happening, who was speaking, or where you were. Any others after it.
> 2. **Hard words:** any word or sentence you had to read twice.
> 3. **Stakes:** at each choice, say in one line what you thought each option would cost. Mark the choices where you could not tell.
> 4. **Payoffs:** each time a later screen showed the result of an earlier choice, name the earlier choice. Mark any you only noticed on the second play.
> 5. **The second play:** what changed in the later chapter when you chose differently. What did not change that you expected to.
>
> For each of the five, give PASS (it worked for a first-time reader) or FAIL (it did not), with the screen IDs. Mark as UNCHECKED anything you cannot judge from text alone: pictures, sound, timing, how a small game feels in the hand. Do not suggest rewrites; say what happened to you as a reader.

## Reading the report

- A FAIL with a screen ID is a fact about a reader, not a rewrite: decide the fix yourself, from the plan.
- Compare its stakes lines with the plan's "trade" column: where they differ, the choice does not say what it costs.
- A payoff it did not notice until the second play is a carry that is not visible enough.
- Write what you fixed and what you did not (and why) in the report to the author, with the reviewer's own report beside it.
