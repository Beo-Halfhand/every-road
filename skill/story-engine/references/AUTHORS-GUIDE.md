# Author's guide

This is for you, the person with the story. Your AI agent has its own instructions. Read this once before you start, and again before each chapter.

Everything here was learned by building real games with this engine, then stripped of anything that only fit one story.

## 1. What to bring

You do not need a finished book. You need six things, and rough is fine:

- **A story or an outline.** One page is enough: who, where, what goes wrong, how it could end.
- **Why you want to tell it.** A sentence or two, in your own words.
- **Your main characters.** For each: what they want, how they talk, and one or two lines only they would say.
- **The rules of your world.** The few things that can never happen, and the few that always do.
- **A look.** A sentence, or some pictures you like: painted, inked, bright, dark.
- **The tone.** Funny, grim, tender. Say it plainly.

You do not need to know how to code, or how the story file is written. Your agent does that. You make the decisions, read the chapters and play the game.

## 2. Plan it with your AI before you build

Spend your first sessions talking, not building. Your agent turns the talk into a small set of files, the story bible. You read and correct each one. They are short, and they are what keeps chapter five from contradicting chapter one.

| File | What it holds |
|---|---|
| Your vision | Why you are telling this, in your own words. Every later job reads it first. |
| The story | The whole thing in a page, then a table of chapters. |
| One file per character | Who they are, how they talk, and what they know from which chapter on. |
| The world | Its rules and limits, as a short list. |
| The glossary | Names and terms, spelled once. A column for the wrong spellings to catch. |
| Decisions | Every ruling you make, dated, one line each, in your words. |
| Continuity | Anything that clashes, written down the moment it is noticed. |
| A one-page index | Every file above and when to read it. |

Four habits make these files work:

- **You decide. The agent proposes.** When two things clash, the agent writes both down and asks. It does not pick.
- **Write decisions down the day you make them.** A week later neither of you will remember why.
- **One home for the truth.** If a fact is in two places, one of them will go stale.
- **Keep a "probably intended" list.** The odd spelling, the character who never says a certain word. Write those down so nobody helpfully fixes them.

If you are working from influences, name the feeling you want from each, not the parts. If a scene reads as "that's from the other thing", rework it.

The bible is for you and your agent. It is never part of the game, and by default it is kept out of your public code as well. The engine's checks look for its lines copied word for word into the game: one or two short lines are a warning (they may be words you meant to put on screen), and a long line or three or more fail.

**If you are adapting a finished book,** there is more to do. The book wins every argument. Put the text where your agent can read it, and have it prove it can before you start. Each chapter plan gets checked against the text before anything is written. Have your agent list anything the book says twice in two different ways, for you to settle. Start with two chapters, not twenty.

## 3. Choices that matter

**Plan one chapter at a time, and approve the plan before any of it is written.** A plan lists the fixed beats, the scenes, the choices, what the chapter remembers from earlier, what it leaves for later, the pictures and the sounds. It lists anything new the game adds that your outline did not say. It ends with a short list of calls only you can make. When you agree, you type one line into it yourself: "Signed off:", your name and the date. Nothing is written before that line, and a chapter without it cannot be released.

**Fixed beats.** Pick the handful of moments that must happen whatever the player does: the meeting, the loss, the last line. Every road passes through them, in order. This is what lets you write one story instead of twenty.

**A real choice is a trade.** Both options cost something. The cost shows up later, not on the next screen, so the player can come to regret it. Never tell them which one was right. If a choice changes two lines and nothing else, players feel it, so cut it or give it weight.

**Ask four questions of every option:**

1. Do all the fixed beats still land?
2. Does everything later still read as true?
3. Does anyone now know something too early?
4. Is the thing it changes yours to change, or does the story need it fixed?

One "no" and the option changes.

**Hidden state.** Each choice quietly sets a value: what you threw away, who saw you, what you said. The player never sees the value. They see what people say and do because of it. Keep feelings in sentences. No meters, no scores, no percentages. A number invites people to chase it.

**Small things to do.** Between the big choices, give the reader small ones that fit the scene: where to look, whether to hold on, a thing in the picture to touch. Each should change a later line. Never go more than three screens with nothing to do.

**Small games.** Some small things are games: a tap in time, a press and hold, keeping hold while something pulls, a line to trace, a throw of the die, three things face down to pick from, a short round of gathering. Pick the game from the verb, so your reader's hand does what your character does: if she pushes, they press and hold; if she hangs on, they keep hold. Never use the same game twice in a row, and bring in one new kind at a time.

**A countdown is an ordinary choice with a fallback.** You decide what happens when the reader does not choose in time. Timing never opens a road that an untimed reader could not take.

**Carries across chapters.** The best moment in a game like this is when a later chapter remembers. Plan it with a table:

| Came from | What was remembered | Where it shows | What changes |
|---|---|---|---|
| Chapter 1, the river | what went over the side | Chapter 2, the meeting | what she can hand over, and what she says about you |

Also list what you are choosing not to carry, and why. A later chapter reads what an earlier one already left behind. You never go back and edit a finished chapter to make a carry work.

A strong pattern: tell a later chapter from another person's side. They remember what you did. Let them choose only things the first person could not see, so nothing already shown gets changed.

**Keeping branches from exploding.** Choices change values and lines, not the map. After a choice, the roads rejoin at the next fixed beat. Three to eight story choices a chapter is plenty. If a choice needs its own separate scene, ask whether it could be the same scene with different words.

**Fuller screens.** Two or three short paragraphs on a screen read better than one line and a tap. The same chapter in half as many screens feels like more story, not less.

**Read it on two opposite roads.** When a chapter is written, have your agent print one whole run for you, then another that takes the other option every time. A line that is only true on one road hides until you read the road where it is false.

## 4. Art

**Decide how everyone looks before you make a single picture.** For each character, your agent writes a visual file: what your story already says about them, then every open detail as two options with a reason. You pick. The file then lists:

- **Constants:** hair, eyes, build, marks, the thing they always carry. These never change.
- **Stages:** what does change, and when. Older, wounded, dressed for the city.
- **Never:** what must not appear.

The rule that saves the most trouble: **never invent a look on the fly.** If a detail is not decided, ask, or keep it out of the frame. If a mark or a wound matters, write down the chapter it starts in.

**Test the style first.** Make the same picture in two or three styles before committing. Pick the one that still reads at thumbnail size, because most people will see it behind text on a phone.

**Keep the style line about style.** It goes in front of every picture, so anything in it shows up in every picture. A style line that says "night" paints your morning scenes at night. Time of day and weather belong to each picture.

**One recipe per picture.** A recipe is the style line (the same for every picture), the subject, who is in it and at which stage, and a number that controls the roll. Places first, then people. Every recipe ends with: no text, no letters, no signature, no watermark.

**Look at the contact sheet.** Your agent can lay out every picture beside the words it goes with. Look at that, not at the word "done". It is where you see that a picture is in the wrong light, that one is never shown, or that the model has signed its work in a corner.

**Rerolls.** Expect three to six tries for a picture that matters. Look at them side by side. Say why the others lost; the reason is written down and the rejects are kept.

**Hand fixes.** Picture models add stray lettering and fake signatures however you ask, and there are things they will not draw. Crop it, paint over it, or flip it. The fix is written into the recipe as a step, so it happens again if the picture is ever remade.

**Keeping a face.** A model will not reliably draw the same face twice from words. So make one good portrait per character and reuse it. Change the light or the crop for a new moment instead of making a new face. Starting a new picture from an old one mostly gives you the old one again; use that for a small change of light, not for a new scene.

**Cheap variants.** A crop, a darker light or a cooler tint turns one painting into two moments, and costs nothing.

**Check pictures against the words.** When a chapter's art is in, read every screen beside its picture. Look for: a picture that shows something the text says is gone; one picture held too long (aim for a new picture or a visible change every two to four taps); a choice you would have seen that the picture ignores.

**Ask for the compromises.** Every art job should end with a short list from your agent of what is not right yet and why. If the list is empty, ask again.

**No art yet? Keep going.** The engine makes placeholder cards so you can play the story on day one. You can also bring your own pictures.

If you use a picture model that needs an account, you log in yourself. Your agent never handles your keys.

## 5. Sound

Start with the built-in sound. Add recordings later if you want them. Use only public-domain recordings or your own, and keep a line for each: where it came from, its licence, the date you checked, and what was done to it. Read the recording's own page, not only its label: files marked public domain have turned out to be old film effects, or to have someone talking in them.

Your agent cannot hear. It can only prove that sound plays. Put on headphones and listen to every scene yourself. There is an audition page for this: each sound, its candidates, and a way to try one in the game on your own device. If a sound tires you within a few seconds, lower it, fade it in, or replace it. Silence before a big moment is a sound too.

## 6. Pacing and how it feels to play

These are built into the engine. Know them so you do not fight them:

- **Reading time.** A countdown never starts until the reader has had time to read the passage, the question and the options. Then the pressure builds. A setting doubles every countdown for anyone who wants it.
- **Text stays put.** While a choice is on screen, the words above it do not shrink or fade.
- **Timing never changes the story.** What happens when a countdown runs out is fixed by you.
- **The first choice comes fast.** Inside thirty seconds.
- **Only the text and the Continue button move the story.** A touch on the picture never skips a line.
- **Every screen says where it is.** Chapter, scene, place. A change of narrator gets its own title card, and the narrator's face stays in the corner.
- **Saves.** The game saves as you play. Three named slots. Replaying a chapter is a side trip that never overwrites a run. Starting over always asks first. A save made today must still work after every change you make later.
- **The choice map.** At the end of a chapter the player sees their run as a map: what they chose, and the roads they did not take, dimmed. Sentences only, nothing hidden. It has a button back into the story. Chapters they have not reached stay locked. Two players can copy their maps and compare where they parted.
- **Phones first.** Most people will play on one. Nothing may break, overlap or scroll sideways from the narrowest phone to a wide monitor.

Keep a rule file. Your story starts with one. When a player or you notices something ("I hadn't finished reading", "nothing told me the narrator changed"), it goes in as one line with who said it and the date. Then it is fixed in every chapter, not only the newest, and a check is added so it stays fixed.

## 7. How to work

**Preview first.** Everything goes to a preview address first. It is unlisted, not locked: search engines skip it, but anyone who has the address, or guesses it from your public one, can read every chapter there. Nothing goes public until you have played it there, on a phone, start to finish, and said so. Your agent stops and waits. It never ships on its own: making a chapter public takes words that only you type.

**Play it yourself before anyone else does.** Write notes as you go. The best notes are feelings: "I regret that", "I got bored here", "who is talking?".

**Check every chapter the same way:**

1. Do the fixed beats land on every road?
2. Does each carry really change the words?
3. Is any choice fake?
4. Did anything in a finished chapter change that you did not mean to change?
5. Does an old save still open?
6. Does every screen fit on a phone?
7. Does every picture match its text?
8. Have you listened to it?

The engine checks the first six. The last two are yours.

**Be suspicious of a clean result.** A check can pass because it looked at the wrong thing: a fit check that only ever saw the title screen, a picture taken while the text was still typing. Ask your agent what it did not check.

**Keep what you make.** Picks, rejected pictures and their reasons, the originals of your sounds: on disk, in your story's folder, as you go.

**Know the way back.** Every time something is put online, have your agent tell you the version to go back to.

**When you release,** tell returning players what changed, in a line on the title screen. Their saves keep working.

**Credit people.** When a player's idea makes the game better, say so by the name they go by, on a public "What changed" page. Ask them first, and approve each entry yourself. This engine exists because players did exactly that.
