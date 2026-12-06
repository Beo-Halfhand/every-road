# The Night the Barn Got Loud

Every Road's kids-edition sample: a bedtime picture book a grown-up reads aloud while a child plays it on a tablet.
The child picks where the barn is (one of four places) and who lives in it (three of eight animals); the story says
their names, shows them on every page, and gives each one its own noise. Four choices, each a different funny way to
a quiet barn. No clock, no wrong answers, no agent, nothing sent anywhere.

- `story.config.json`: `"edition": "kids"` (see the engine's `docs/KIDS.md`).
- `content/ch1/story.ink`: ten pages. `chapter.json` holds the cards: each animal's name, picture, sound and words
  (its snore, its hiccup), in one place.
- `art/recipes.json`: four night backgrounds and eight stickers, FLUX.1-schnell on this machine. Picks are provisional.
- `public/sound/sources.json`: every recording, CC0, with what was done to it.

Play it: `every-road dev`, then open the address it prints. Check it: `every-road check` and `every-road check --browser`.
