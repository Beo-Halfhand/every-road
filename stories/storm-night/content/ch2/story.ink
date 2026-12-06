// Storm Night, Chapter 2: What Held. The morning after, from first light to the porch.
// Plan: plans/demo-rebuild.md (signed 2026-11-14, Premise A). It reads first, mare, gate, bo and wash from Chapter 1
// (declared here with the same names); each is marked on the screen where it shows (# payoff:), for demo mode.
// A choice's outcome is glued (<>) onto the next screen, so the screen IDs stay where the showcase map put them.
// Weather and light (sky:, 2026-11-16): first light coming up, a clear wet morning, mist at the creek, gold when the
// sun clears the hill, full day after the round-up.
VAR first = ""
VAR mare = ""
VAR gate = ""
VAR bo = ""
VAR wash = ""
VAR found = ""
VAR lifted = ""
VAR job = ""
VAR wire = ""
VAR herd = 0
VAR way = ""
VAR ending = ""

-> morning

=== function left() ===
{ first == "horses":
    ~ return "calves"
- else:
    ~ return "horses"
}
=== function word(n) ===
{ n:
- 0: ~ return "none"
- 1: ~ return "one"
- 2: ~ return "two"
- 3: ~ return "three"
- 4: ~ return "four"
- 5: ~ return "five"
- else: ~ return "all six"
}

=== morning ===
// 2·1·1 PAYOFF 1 and 2: what you left out, and the mare. The same yard, the morning after
The storm has gone east. The whole yard shines wet in the low sun. ¶ {mare == "safe":Pip puts her head over her stall door and asks for breakfast.|Pip's stall is empty, and the door hangs open.} ¶ Out in their field stand the six {left()} you left out all night. # scene:scene1 # bg:yard-morning # ctx:The yard. Morning. # fx:morning # sky:first-light # sfx:dawn # portrait:none # payoff:first,mare # payoffat:3,2
// 2·1·2 PAYOFF 3: the gate. A face changed by the run: June, who took in a loose mare at two in the morning
{ gate == "held":
    The yard gate is still shut, tied with its broken chain. The {first} in the pen are wet and cross. ¶ ^june_am {mare == "safe":@June: Morning! You still in one piece over there?|@June: Your old mare walked into my yard at two this morning. I'm soaked.} # bg:gate-up # payoff:gate # sky:morning
- else:
    The yard gate hangs broken off its post. The mud is full of prints. The {first} came back at first light. ¶ ^june_am {mare == "safe":@June: Morning! You still in one piece over there?|@June: Your old mare walked into my yard at two this morning. I'm soaked.} # bg:gate-down # payoff:gate # sky:morning
}
// 2·1·3 three to pick from: the radio, lost in the yard; June's voice is the tell
Her voice comes from the radio, but it is not on your belt. It fell off somewhere in the yard. ¶ {bo == "barn":Bo is staring hard at one of three places.|Her voice seems to come from one of three places.} # bg:yard-morning # portrait:none # ask:Look in one. # point:radio # game:runes
+ [The log pile # id:woodpile]
    ~ found = "second"
    Only a cross wet hen. Then June speaks again, from the trough. <>
+ [The water trough # id:trough]
    ~ found = "first"
    The radio is in the trough, still talking. You shake it dry. <>
+ [The porch steps # id:steps]
    ~ found = "second"
    Only your hat. Then June speaks again, from the trough. <>
// 2·1·4 lift (a playtest, 2026-11-15; reworked 2026-11-16): take hold of the post and swing it up to the line; it stands and
// drops into its hole. Let go and it sinks back. PAYOFF: where Bo is
- ¶ The corner post is down across the path. Leave it, and you trip on it all day. ¶ {bo == "barn":^bo Bo stands beside it, ready to help.|You whistle for Bo. Nothing. He has been out all night.} # ask:Lift the post. Swing it up to the line. # point:post # timed:10 # game:lift # payoff:bo
+ [Lift # id:lift]
    ~ lifted = "up"
    You get it up and back into its hole, and stamp the mud down round it. <>
+ [Let it drop # id:drop # hidden]
    ~ lifted = "down"
    It slips back into the mud. It can wait. <>
// 2·1·5 a plain choice. PAYOFF: the feed from the ditch (1·2·6)
- ¶ The {first} are calling for breakfast.{wash == "soaked": Half the feed went in the ditch last night.}{gate == "lost": With no gate, they wander.} Down by the creek, the fence is down, and more could get out. # ask:What first? # point:job # portrait:none
+ [Feed them # id:feed]
    ~ job = "feed"
    {wash == "soaked":They get half each, and grumble.|You feed the {first}, and the yard goes quiet at once.} <>
+ [Fix the fence # id:fence]
    ~ job = "fence"
    You leave the feed. The fence is the job that will not wait. <>
// 2·2·1 a new scene, new picture and sound
- ¶ Down at the creek, the water is over its banks. The wire fence sags. ¶ The mud tells you what happened in the night. # scene:scene2 # bg:creek-field # ctx:The creek. Morning. # fx:creek # sky:mist
// 2·2·2 FIND (a playtest, 2026-11-15): three signs on the picture, each with a glint. Touch each one; its line shows on it.
// No timer. The paw prints say where Bo was (spots.json). Continue shows once all three are found
{job == "feed":Behind you, the yard has gone quiet.|Behind you, the {first} are still shouting for breakfast.} ¶ Three signs in the mud tell you about the night. # bg:creek-clues # find:Find the three signs. Touch each one. # payoff:bo
// 2·2·3 wrap the post (a playtest, 2026-11-15): the close-up of the broken post; the line coils round it. One strand
// (2026-11-16): once round is a stop on it, and the reader stops there or keeps going for twice. No clock
One post leans in the flood, and the wire has snapped. Once round is quick. Twice round takes longer, and holds. # bg:creek-field # ask:Mend the wire. Wrap it round the post. # point:wire # game:trace
+ [Once round # id:once]
    ~ wire = "once"
    One twist. It will hold, if nothing leans on it. <>
+ [Twice round # id:twice]
    ~ wire = "twice"
    Twice round and pulled tight. It would hold a bull. <>
// 2·2·4 the sound builds: a warm layer rises
- ¶ The sun comes up over the hill. The birds start up all at once, and the mist turns gold. ¶ Now for the {left()}. # mood:warm # sky:gold
// 2·2·5 SET PIECE 2: gather. Gold light, particles, the warm layer at its height. PAYOFF: Bo again
{ first == "horses":
    The six calves are spread across the wet field. {bo == "out":And there is Bo, muddy to the ears, walking slow circles round them. He has been with them all night.|Bo is already running wide round them, waiting for you.} # bg:field-calves # fx:particles-gold # payoff:bo # portrait:bo # ask:Bring them in. Tap each one. # point:herd # game:gather
- else:
    The six horses are spread across the wet field. {bo == "out":And there is Bo, muddy to the ears, walking slow circles round them. He has been with them all night.|Bo is already running wide round them, waiting for you.} # bg:field-horses # fx:particles-gold # payoff:bo # portrait:bo # ask:Bring them in. Tap each one. # point:herd # game:gather
}
+ [Only a few # id:few]
    You get {word(herd)} of the six together. Bo brings the rest in his own time. <>
+ [Most of them # id:most]
    You get {word(herd)} of the six together. The last ones follow Bo, one by one. <>
+ [All six # id:all]
    You get all six together. Bo lies down in the mud, done. <>
// 2·2·6 the count, in words
- ¶ {herd == 6:Not one lost.|By the time the sun is high, every one is with the herd.}{wire == "once": They lean on your one twist of wire. It holds, just.} # fx:particles-off # mood:off # sky:day
// 2·2·7 a plain choice
They are tired, and so are you.{lifted == "down": The fallen post is still across the path.} The creek path is slow and easy. The road is quick. # ask:Which way home? # point:way
+ [Along the creek # id:creek]
    ~ way = "creek"
    You walk them home along the creek, slow, in the sun. <>
+ [Up the road # id:road]
    ~ way = "road"
    You walk them home up the road, past the mailbox the wind knocked flat. <>
// 2·3·1 the first sound comes back: the wind in the dry grass from 1·1
- ¶ Back at the house, you sit down on the porch step. Bo lies down beside you. ¶ The wind in the grass is only wind again. # scene:scene3 # bg:porch # ctx:The porch. Morning. # fx:breeze # portrait:bo
// 2·3·2 the last choice
^june_am {mare == "safe":@June: Coffee's on, if you want some.|@June: Coffee's on. Come and get your mare.} # ask:Do you go over to June's? # point:coffee
+ [Go over # id:go]
    ~ ending = "go"
    You get up, and Bo gets up too. <>
+ [Stay on the step # id:stay]
    ~ ending = "stay"
    You stay on the step. Bo puts his head on your boot. <>
// 2·3·3 the line that answers Chapter 1's last
- ¶ Last night you thought it would all still be out there come morning. ¶ It was. And you brought it home{mare == "loose" and ending == "stay":, all but Pip, who is eating June's hay|}. # portrait:none
- # end
-> END
