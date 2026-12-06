# Story bible: Storm Night

One page. Read it first, every session, before any other file. It is planning: never served, never pasted into the story.

## Folder laws

1. **Only picked takes reach the build.** Every picture and every sound has a line in `generations.jsonl`: what made it, the full prompt or source, and the verdict. The game serves only takes marked picked; `every-road check` (generations) holds it.
2. **Every picture of a character is made from their passport**, word for word (`cast/<id>/passport.md`). A reference picture is never made again. A new look is a new passport (`cast/bo@mud/`).
3. **The plan is signed before words are written.** `plans/demo-rebuild.md`, signed by the author on 2026-11-14: Premise A, look A3.
4. **Plain words.** No sentence over 18 words, no hard words (`"plain": { "strict": true }`: the check fails, not warns).

## Folder map

| Path | What it holds |
|---|---|
| `BIBLE.md` | This page |
| `cast/` | Five passports: you, Bo, Bo after the night out, June, June after the night |
| `plans/demo-rebuild.md` | The signed plan: the showcase map (every engine feature at a screen ID) and the premise |
| `content/ch1`, `content/ch2` | The two chapters (Ink), their points, small-game data, reads and beats |
| `content/shared/` | Recaps (the end cards' sentences), portraits (who wears which face), sounds |
| `art/` | Recipes (one per picture), renders and rejected rolls (not in git), picks, the contact sheet |
| `public/` | What the game serves: packed pictures, sound beds and their sources |
| `generations.jsonl` | Every picture and sound made, and the verdict on each |

## Logline

A storm is coming to a small ranch, and you have one evening, one old dog and one pair of hands to save what you can.

## World

- **Place:** one small ranch: the yard, the barn, the big gate, the creek field, the porch. The story never leaves it.
- **Time:** one evening into the storm (Chapter 1), and the morning after (Chapter 2).
- **Light:** the last band of light under a storm front; night lit by one barn window and lightning; then a washed gold morning.

## Engine

- **What goes wrong every time:** one pair of hands. Every job you do is a job you did not do, and the storm does not wait.
- **Why it can never be solved:** there is always one more animal than there are hands, and the weather picks its own time.

## Tone

Warm, plain, a little dry. Nobody is hurt. An animal can be lost and found, never worse.

## Palette (60:30:10)

| Share | Role | Colour | Hex |
|---|---|---|---|
| 60% | Dominant | Storm blue | `#1F2B3A` |
| 30% | Secondary | Dry grass | `#B89A6A` |
| 10% | Accent | Lamp amber | `#E8A23C` |

The game's theme takes its ink and panels from the storm blue, its accent from the lamp amber, and its demo notes from the dry grass.

## The look

A3, chalk pastel on dark paper. The style line, in front of every prompt, unchanged:
"Soft chalk pastel drawing on dark blue paper, dusty blended textures, glowing warm light against cold shadow, loose expressive marks, simple strong shapes."

## Never

- A gun, a death, an animal hurt.
- A second person in a scene picture. June is a voice on the radio: her face shows only beside her words.
- Your face. You are seen from behind, or far off.
- Words in a picture: no text, letters, signature, watermark, border or frame.

## Cast

| Who | Passport | The one fixed flaw |
|---|---|---|
| You: the rancher, seen from behind | `cast/you/passport.md` | a red bandana round the left wrist |
| Bo: your old cattle dog | `cast/bo/passport.md`; after a night out, `cast/bo@mud/passport.md` | a black patch over his left eye |
| June: your neighbour, a voice on the radio | `cast/june/passport.md`; the morning after she took in your mare, `cast/june@tired/passport.md` | reading glasses pushed up on her head |

Pip, the old mare, the six horses and the six calves have no passports: they are never drawn close.

## Chapters

| # | Title | One line |
|---|---|---|
| 1 | Before It Breaks | The storm comes; you bring one field in, hold the gate, and decide where Bo spends the night |
| 2 | What Held | The morning after: you see what held, find the radio, mend the fence and bring the rest home |

## The premise test

Three Chapter 1 choices that visibly pay off in Chapter 2. There are five.

| Chapter 1 choice (screen) | Where it pays off (screen) | What the reader sees |
|---|---|---|
| Horses or calves first (1·1·3) | 2·1·1, 2·2·5 | Which six stand out in the far field all night, and which six you round up |
| Free Pip or shut the shed (1·1·5) | 2·1·1, 2·1·2, 2·3·2 | Pip in her stall, or gone; June's tired face and her news that the mare walked into her yard at two in the morning |
| Hold the gate (1·2·4) | 1·2·5, 2·1·2 | What went through the gap; then the gate standing on its broken chain, or hanging broken off its post |
| Run for the feed (1·2·6) | 1·3·1, 2·1·5 | You on the far bank, or in the ditch; then half the morning's feed gone |
| Keep Bo in, or send him out (1·3·3) | 2·1·4, 2·2·5 | Bo at your side all morning, or found out with the herd, muddy to the ears, holding them |

## Set pieces

- **1·2·4, the gate:** the storm breaks. Thunder lands as the impact, rain falls as particles, the storm bed at its loudest. Then the gate is in your hands: gusts swing it open in the picture, you push it to the post and hold it there while each gust shoves back, and the thunder is the big gust (a flash and a shake, so it reads with the sound off). Lose it and the herd goes through the gap.
- **2·2·5, the round-up:** first light. The field turns gold, particles of light in the mist, the warm layer of birds rising over the creek, and you bring them in: a tap on each painted animal as it lifts its head.

## Interactions (a playtest, 2026-11-15: "interactions", not button pushes)

Each is played on the picture: an amber ring on the thing, an ask line that names the action, a ghost hand after 3 s, a tap that still works, misses felt and never punished.

| Screen | Interaction | On the picture |
|---|---|---|
| 1·1·2 | Something to touch: the windmill | its glint; its line comes back at 1·2·1 |
| 1·1·5 | Countdown: Pip or the hay shed | (the words) |
| 1·2·2 | Whistle: drag up | Bo at the fence; his ears prick half way, his head turns at the top |
| 1·2·4 | The gate: press on it, push to the post and hold | the gate's halves swing in the gusts; each gust shoves the push back; the thunder flashes and shakes |
| 1·2·6 | The die: run for the feed | the ditch in the storm, the feed on the far bank; a make and a miss each get their own picture |
| 2·1·3 | Three to pick from: the radio | three places; June's voice (or Bo's stare) the tell |
| 2·1·4 | Lift: swing the post up to the line | the post lies with its foot in its hole; a dashed line where it has to stand; it follows the hand, stands at the line and drops in |
| 2·2·2 | Find: the three signs in the mud | a glint on each; its line stays on it |
| 2·2·3 | Wrap: the wire round the post | the close-up of the post; one strand coils round it, behind and in front; once round is a stop on it, twice is its end; no clock |
| 2·2·5 | Gather: tap the animals | a ring round each animal; the lit one is wide and dark-edged and comes when tapped; the clock waits for the first light |
