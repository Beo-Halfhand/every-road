# Choices and carries

How to plan them, and what the checks will hold you to.

## Fixed beats

A beat is a moment that happens on every road: the meeting, the loss, the last line. A chapter has three to six. They are what let an author write one story instead of twenty.

- Write each beat's words on a line every road passes: a gather (`-`), or a screen before the next choice.
- List it in `chapter.json` with a few of those words as its `anchor`. The same words on every road, three to eight of them, plain enough not to change by accident.
- How an anchor is matched: against the story's words as shown, ignoring capitals, apostrophes and quote marks. It may be inside something a person says, and may run across a full stop. It may not include a speaker's name label, and it is never looked for in a question or on a button.
- The beats check plays thousands of random roads and fails if any road misses an anchor or meets them out of order.

If a beat cannot be written the same way on every road, it is not one beat. Either split it or stop calling it fixed.

## A real choice

| A real choice | A fake one |
|---|---|
| Both options cost something | One option is plainly right |
| The cost lands later: a scene on, or a chapter on | The cost is paid on the next screen and forgotten |
| It sets a value that later words read | It changes two lines and nothing else |
| Nobody in the story says which was right | The story rewards one |

Ask four questions of every option. One "no" and it changes:

1. Do all the fixed beats still land?
2. Does everything later still read as true?
3. Does anyone now know something too early?
4. Is the thing it changes the author's to change?

The choices check compares each pair of options at every choice point: if two leave the same values **and** show the same words before the next choice, it fails as a fake choice. Passing that check is the floor, not the goal. A choice can be technically real and still not matter; the author feels that on a read-through.

## Values

- One value per story choice, named for what it remembers: `dropped`, `asked`, `paid`. Text values (`"case"`, `"anchor"`) read better in conditions than numbers.
- The player never sees a value. They see what people say and do because of it.
- No counters that add up to a score. If the author wants "how far did this run stray", it is one sentence on the end card.
- Every value needs a reader: a later line, a condition, a recap sentence, a later chapter. The values check warns about any that have none.

## Small things to do

A touch on the picture, or a small game: a countdown, a tap, a press and hold, keeping hold, a line to trace, a throw of the die, three to pick from, a short game of gathering. They break up reading, and each should change a later line: who caught the rope shows in whose hands are marked.

**Pick the game from the verb**, never use the same one twice in a row, and bring in at most one new kind a chapter. The table of games, their data and the rules are in [small-games.md](small-games.md).

- They are `"kind": "interaction"` in `chapter.json`.
- They never change the road. The fixed beats do not care how they went.
- A countdown's fallback is a `# hidden` option. Write it as carefully as the others: readers who hesitate get it.
- Never more than three screens in a row with nothing to do. The walk counts, like this: a screen with only Continue is one. The screen a choice or a countdown appears on is not. The screens that follow a choice are. A spot on the picture does **not** break the count, because a reader may never touch it. The end card is not a screen. So after a choice you have three screens before the next choice, countdown or hold, or the chapter's end.

## Carries

A carry is a later chapter reading what an earlier one left. It is the reason to have chapters at all.

1. **Plan it as a table** in the later chapter's plan: came from, the value, where it shows, what changes. And a list of what is not carried, and why.
2. **Declare it.** The later chapter's Ink declares a value with the same name (`VAR dropped = ""`). The engine hands over the earlier chapter's value when the chapter starts. Nothing else is needed.
3. **Write the difference.** Lines that change with the value, in the scenes the plan named.
4. **List it** in the later chapter's `chapter.json` `reads`, with the scenes where words change.

The carries check then takes real runs, changes only that one value, plays the chapter twice down the same road and compares the words. If nothing differs in the scenes you named, it fails.

**The earlier chapter is never edited to make a carry work.** A finished chapter is recorded; players have saves in it. If the value the later chapter wants was never set, the answer is "that carry is not available", and the author decides what to do instead.

### Carry notices (optional)

A story can mark the moments that carry: `"features": { "carryNotices": true }` in `story.config.json`. When a choice that a later chapter reads is made, one short line comes up at the top of the picture and goes by itself. Give each point its own line in the story's voice (`"notice": "The river will keep it."` on the point in `chapter.json`, or one per option: `{ "case": "...", "anchor": "..." }`); otherwise it says "This will be remembered." Never a value's name. It never covers words or buttons (rule W7). It is the author's call whether their story wants it: it tells the player which moments matter, which some stories want and some do not.

### Demo mode (optional)

For a story that is also a showcase of the engine: `"features": { "demo": true }`. It adds a pill ("Build your own story ↗") and a line under the title, a note above the question at each choice a later chapter reads and at the first small game of each kind, a note where a carry pays off, and "Your roads" and "Now make yours" on the end cards (rules D1 to D5; the README's "Demo mode" has the table).

What the author's agent does for it:

- **Mark each payoff.** On the screen where a carried value shows, add `# payoff:<value>` (a value the chapter `reads`; the carries check refuses any other). The note sits above the screen's first paragraph, or the one `# payoffat:<n>` names. One payoff screen per carry is plenty: the note shows once a run. Where two carries land on one screen, list them: `# payoff:pushed,asked` puts a note above the first paragraph and one above the second (`# payoffat:1,3` to say otherwise).
- **Let the recap speak.** The payoff note names the earlier choice in that chapter's recap sentence, so check the recap has a sentence for every value. For words of its own, give the read a `"payoff"`: one line, or one per value (`{ "hands": "...", "cleat": "..." }`). Do not repeat "from Chapter 1": the note's small heading already says it.
- **Give `from` on every read.** The carry note at a choice is found by `reads[].from` (`"ch1:rope"`). A point may give its own `"demo"` line.
- The notes never say which option is better (rule D4). Keep any line of your own to the same rule.

### A second narrator

A strong pattern for a carry: the next chapter is told by the other person. They remember what the reader did.

- Give the chapter `"pov"` in `chapter.json`. The engine announces the change and keeps their face in the corner.
- Let the second narrator choose only things the first could not see. Then nothing already shown is changed, and question 2 above answers itself.
- Their memory of the earlier chapter is where the carry shows best: one paragraph that is different for each earlier choice.

## Keeping branches small

- A choice changes values and words, not the map. After it, the roads rejoin at the next gather.
- If an option seems to need its own scene, try writing it as the same scene with different lines first.
- Three to eight story choices a chapter. More than that and none of them has room to cost anything.
- Use inline conditions for a different sentence; a nested one for two values at once: `{dropped == "case": {told == "all": A | B} | {told == "all": C | D}}`.
- `every-road walk` prints how many distinct screens each chapter has. If that number jumps after an edit, a branch has opened that was not planned.

## The author's own road

Each choice point's `road` in `chapter.json` is the option the author's own telling takes. It is used when a player starts a later chapter without having played an earlier one (they are told so first), and by the sandbox. It is not "the right answer", and the game never says which it was unless the author asks for that.
