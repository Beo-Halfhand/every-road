// The Night the Barn Got Loud. A picture book for Every Road's kids edition: a grown-up reads it aloud, the child
// picks where the barn is and who lives in it, then helps each friend get to sleep. Ten pages. Nobody is ever in
// trouble, and no choice is a wrong one: each one is a different funny way to a quiet barn.
//
// The picks (# game:cast) fill friend1, friend2 and friend3 with an animal's id, and friend1_name, friend1_kind and
// the rest with that animal's own words from chapter.json, so the words and the stickers follow the child's picks.
// The place's own words come from its card the same way (place_where, place_bed, place_hush, place_noun, place_night):
// wherever the words name where the friends are, or what they are lying in, they follow the place that was picked,
// and each place has its own quiet sounds. The values below are only what a page would show before anything was picked.
VAR place = "barn-pond"
VAR place_where = "by a little pond"
VAR place_bed = "in the soft grass"
VAR place_hush = "The pond went quiet."
VAR place_noun = "pond"
VAR place_night = "night"
VAR friend1 = "cow"
VAR friend1_name = "Daisy"
VAR friend1_kind = "cow"
VAR friend1_sound = "moo"
VAR friend1_snore = "MOOO-zzz… MOOO-zzz…"
VAR friend2 = "pig"
VAR friend2_name = "Pickles"
VAR friend2_kind = "pig"
VAR friend2_sound = "oink"
VAR friend2_hic = "HIC! Oink! HIC! Oink!"
VAR friend3 = "duck"
VAR friend3_name = "Dot"
VAR friend3_kind = "duck"
VAR snore = ""
VAR hics = ""
VAR dark = ""
VAR farmer = ""

-> barn

=== barn ===
# scene:bedtime # bg:barn-pond # sky:dusk # fx:evening # stickers:none
Once upon a time there was a barn. It had a big door, and a little window that glowed in the dark. # ask:Where is the barn? # point:place # game:cast
+ [Here # id:here]
- # bg:{place} # sky:dusk # fx:{place_night}
The barn stood {place_where}. And in the barn lived three good friends. # ask:Who lives in the barn? # point:friends # game:cast
+ [These three # id:these]
- # stickers: friend1 at 22 90, friend2 at 50 92, friend3 at 78 90 flip
{friend1_name} the {friend1_kind}. {friend2_name} the {friend2_kind}. And {friend3_name} the {friend3_kind}. ¶ The sun went down, and up came the moon. ¶ “Bedtime!” said the moon. # sfx:chime
# sky:night # fx:{place_night} # stickers: friend1 at 22 90 drag sleep, friend2 at 50 92 drag sleep, friend3 at 78 90 flip drag sleep
Everybody found a cosy spot {place_bed}. (You can move them, if they want a different spot.) ¶ They shut their eyes. {place_hush} ¶ Very, very quiet.
- # scene:noises # bg:{place} # stickers: friend1 at 24 90 hop sleep, friend2 at 51 92 sleep, friend3 at 77 90 flip sleep
Then, out of the quiet, came a noise. ¶ {friend1_snore} ¶ It was {friend1_name}. {friend1_name} was snoring! # sfx:{friend1_sound} # ask:How can we stop the snoring? # point:snore
+ [Roll {friend1_name} over # id:roll]
    ~ snore = "roll"
+ [A pillow on the nose # id:pillow]
    ~ snore = "pillow"
+ [Whisper “Shhh!” # id:shh]
    ~ snore = "shh"
- # stickers: friend1 at 24 90 sleep, friend2 at 51 92 hop, friend3 at 77 90 flip sleep
{snore == "roll": Gently, gently, everybody rolled {friend1_name} over. “Mmf,” said {friend1_name}, and the snoring stopped.|}{snore == "pillow": {friend3_name} put a soft pillow on {friend1_name}’s nose. The snoring went “mmmf”, and stopped.|}{snore == "shh": Everybody leaned in and whispered, “Shhhh.” {friend1_name} smiled in a dream, and the snoring stopped.|} ¶ Quiet again. But not for long. ¶ {friend2_hic} ¶ {friend2_name} had the hiccups! # sfx:{friend2_sound} # ask:How can we stop the hiccups? # point:hiccups
+ [A big drink of water # id:water]
    ~ hics = "water"
+ [Everybody shout “BOO!” # id:boo]
    ~ hics = "boo"
+ [Hold your breath # id:breath]
    ~ hics = "breath"
- # scene:dark # bg:{place} # stickers: friend1 at 24 90 sleep, friend2 at 51 92 sleep, friend3 at 77 90 flip
{hics == "water": {friend2_name} drank a whole bucket of water. Glug, glug, glug! And the hiccups were gone.|}{hics == "boo": “BOO!” shouted everybody at once. {friend2_name} jumped so high that the hiccups fell right out.|}{hics == "breath": {friend2_name} held a big breath and counted to ten. Puff! The hiccups were gone.|} ¶ Now only {friend3_name} was awake. ¶ “It’s very dark,” said {friend3_name} in a small voice. “I can’t sleep.” # ask:What will help {friend3_name} sleep? # point:dark
+ [Light the little lamp # id:lamp]
    ~ dark = "lamp"
+ [Count the stars # id:stars]
    ~ dark = "stars"
+ [A great big hug # id:hug]
    ~ dark = "hug"
- # sky:{dark == "lamp": lantern|night} # stickers: friend1 at 24 91 sleep, friend2 at 51 92 sleep, friend3 at 77 91 flip sleep
{dark == "lamp": {friend1_name} lit the little lamp, and warm light glowed all around. “Oh,” said {friend3_name}. “That’s better.”|}{dark == "stars": Everybody looked up at the sky and counted. One star, two stars, three stars… {friend3_name} was asleep by seven.|}{dark == "hug": Everybody squeezed in close for a great big hug. It was warm, and soft, and just right.|} ¶ At last, the whole {place_noun} was asleep. ¶ Even the moon shut one eye.
- # scene:farmer # bg:{place} # sky:night # stickers: friend1 at 24 90 hop, friend2 at 51 92 hop, friend3 at 77 90 flip hop
Then came the loudest noise of all. ¶ HONK-SHOOOO! HONK-SHOOOO! ¶ Everybody sat up. It was the farmer, snoring in the farmhouse! # sfx:snore # ask:What should the friends do? # point:farmer
+ [Do what worked for {friend1_name} # id:same]
    ~ farmer = "same"
+ [Sing the farmer a lullaby # id:sing]
    ~ farmer = "sing"
+ [Put on earmuffs # id:earmuffs]
    ~ farmer = "earmuffs"
- # sky:night-deep # stickers: friend1 at 24 90 sleep, friend2 at 51 92 sleep, friend3 at 77 90 flip sleep
{farmer == "same": {snore == "roll": They tiptoed to the farmhouse and rolled the farmer over. “Mmf,” said the farmer, just like {friend1_name}.|}{snore == "pillow": They tiptoed to the farmhouse and put a soft pillow on the farmer’s nose. “Mmmf,” went the snoring, and stopped.|}{snore == "shh": They tiptoed to the farmhouse window and whispered, “Shhhh.” The farmer smiled in a dream, and stopped.|}|}{farmer == "sing": They sang the softest song they knew. “Hush now, farmer, close your eyes…” The snoring went soft, and softer, and stopped.|}{farmer == "earmuffs": {friend2_name} found three pairs of fluffy earmuffs. Now they could not hear the farmer at all. They could not hear anything at all!|} ¶ And at last, everybody slept. ¶ Goodnight, {friend1_name}. Goodnight, {friend2_name}. Goodnight, {friend3_name}. ¶ Goodnight, barn.
-> END
