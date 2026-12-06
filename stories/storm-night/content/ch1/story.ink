// Storm Night, Chapter 1: Before It Breaks. Told to "you", one evening on a small ranch, from dusk to the worst of it.
// Plan: plans/demo-rebuild.md (signed 2026-11-14, Premise A). Every screen is placed by the showcase map: the ID in
// each note below (1·2·4) is the screen the map puts it on. A choice's outcome is glued (<>) onto the next screen, so
// the IDs stay where the map put them. Chapter 2 reads first, mare, gate and bo.
// Weather and light (sky:, 2026-11-16): dusk, then far lightning, the storm, the storm at its worst from the gate on,
// lantern light in the barn, the lantern low at the end. Sound cues (sfx:): Bo's bark, the gust, the chain.
VAR first = ""
VAR mare = ""
VAR shed = ""
VAR whistle = ""
VAR gate = ""
VAR wash = ""
VAR bo = ""
VAR saw_vane = false

-> yard

=== function left() ===
{ first == "horses":
    ~ return "calves"
- else:
    ~ return "horses"
}

=== yard ===
// 1·1·1 the place, wide
The sky to the west has gone as dark as a bruise. The storm is an hour off, maybe less. ¶ The wind is already in the grass. # scene:scene1 # bg:yard-dusk # ctx:The yard. Evening. # fx:evening # sky:dusk # portrait:none
// 1·1·2 something on the picture to touch (the windmill)
Six horses are in the top field. Six calves are down by the creek. ¶ You have one pair of hands and one old dog. You will not get them all in before dark.
// 1·1·3 the first choice. Carry 1
There is time to bring in one field before the rain. Whatever you leave out spends the night in the storm. # ask:Which do you bring in first? # point:first
+ [The horses # id:horses]
    ~ first = "horses"
    You bring the horses down and shut them in the yard pen. <>
+ [The calves # id:calves]
    ~ first = "calves"
    You walk the calves up and shut them in the yard pen. <>
// 1·1·4 the helper arrives and speaks
- ¶ Bo, your old dog, trots round the barn. Your radio crackles: June, your neighbour down the road. ¶ ^june @June: Storm's nearly on us. Did you get them all in? # portrait:bo # sky:dusk-late # sfx:bark
// 1·1·5 a choice against a countdown. Carry 2
You have not. Now two things go wrong at once. ¶ Pip, the old mare you keep by the house, has her head caught in the wire. And the hay shed door bangs open. The rain will soak the hay. # ask:There is time for one. Which? # point:mare # timed:7 # portrait:none
+ [Free Pip # id:free]
    ~ mare = "safe"
    ~ shed = "open"
    You work the wire off her neck and lead her into her stall. <>
+ [Shut the hay shed # id:shed]
    ~ mare = "loose"
    ~ shed = "shut"
    You bolt the shed door. When you turn, Pip has pulled free and gone. <>
+ [Stand frozen # id:freeze # hidden]
    ~ mare = "loose"
    ~ shed = "open"
    You wait one breath too long. Pip pulls free and runs into the dark. <>
// 1·2·1 the sound turns: the place's wind gives way to the storm, mid-scene (bed:storm)
- ¶ Then the wind changes. You hear it coming across the fields like a train. ¶ {saw_vane:The windmill you looked at is spinning so hard it shakes.|The first rain hits your face like thrown gravel.} # scene:scene2 # bg:yard-storm # ctx:The yard. Night. # bed:storm # sky:storm # sfx:gust
// 1·2·2 drag to shape a sound: the whistle (a playtest, 2026-11-15). Drag up and the whistle rises; at the top Bo turns.
// A tap is a short whistle (weaker, he comes in his own time); too low or too slow, the wind takes it.
Bo has run out to the far fence. He is barking at the thunder. ¶ Once the rain really comes, he will not hear you. # ask:Whistle him back. Drag up. # point:whistle # timed:8 # game:whistle
+ [Whistle # id:whistle]
    ~ whistle = "came"
    You whistle, high and sharp. Bo comes flat out across the yard. <>
+ [Wait too long # id:late # hidden]
    ~ whistle = "late"
    You wait too long, and the thunder eats your whistle. Bo comes back in his own time. <>
+ [A short whistle # id:short # hidden]
    ~ whistle = "short"
    A short whistle, half lost in the wind. Bo hears it the second time and trots back. <>
// 1·2·3 the picture changes mid-screen: the view turns to the gate
- ¶ Then you see the gate. ¶ The gate chain is pulled tight as a wire. The {first} press against it, eyes white. # cue:gate-storm # sky:storm-heavy
// 1·2·4 SET PIECE 1: the gate against the wind (a playtest, 2026-11-15; a push, not a drag, 2026-11-16). Gusts swing the gate
// open in the picture; press on it, push toward the post and hold it there. Each gust shoves back. The thunder is the
// big gust: a flash, a shake and the sound. Carry 3
The wind hits the yard all at once. The chain snaps, and the gate swings wide. ¶ {whistle == "late":Bo skids in late, low, barking them back.|Bo is right there, low, barking them back.} ¶ You throw yourself at the gate. # hit:gate-hold # fx:particles-high # ask:Hold the gate. Push it to the post, and hold. # point:gate # timed:7 # game:tug
+ [Hold on # id:held]
    ~ gate = "held"
    You hold it with your shoulder until the gust drops. Then you loop the broken chain round twice. <>
+ [Let go # id:lost # hidden]
    ~ gate = "lost"
    The gate tears out of your hands. The {first} pour past you into the dark. <>
// 1·2·5 what it cost: a consequence note, and what went through the gap
- { gate == "held":
    ¶ ◆ The gate held. Your arms will feel it for a week. # fx:particles-off # sfx:chain
  - else:
    { first == "horses":
        ¶ ◆ The gate is gone. The horses are out in the storm now. # fx:particles-off # bg:gate-lost-horses
      - else:
        ¶ ◆ The gate is gone. The calves are out in the storm now. # fx:particles-off # bg:gate-lost-calves
    }
  }
// 1·2·6 the die: honestly luck. The ditch has its own picture (2026-11-16: this screen still showed the gate). A make
// and a miss each land with their own picture (1·3·1), and a miss costs the morning's feed (Chapter 2 reads wash)
One more job. The ditch below the barn is filling fast. ¶ The feed for the morning is on the far side. Run, and you might make it. Or you might go in. # bg:ditch-storm # ask:Run for it. # point:wash # game:dice
+ [You make it # id:made]
    ~ wash = "made"
    You make it there and back, the feed sack dry on your shoulder. <>
+ [You go in # id:soaked]
    ~ wash = "soaked"
    Your boot slips, and you go in. Half the feed is soaked. <>
// 1·3·1 a story told inside the scene: June's last big storm, and a mood layer under it. The picture is the ditch
// first (made or missed), then the barn
- { wash == "soaked":
    ¶ In the barn, rain roars on the tin roof. Your radio crackles. ¶ ^june @June: This is nothing. Back in sixty-one, the wind took my whole roof off. # scene:scene3 # bg:ditch-soaked # cue:barn-night # cueat:2 # ctx:The barn. Late. # fx:barn # mood:memory # sky:lantern
  - else:
    ¶ In the barn, rain roars on the tin roof. Your radio crackles. ¶ ^june @June: This is nothing. Back in sixty-one, the wind took my whole roof off. # scene:scene3 # bg:ditch-made # cue:barn-night # cueat:2 # ctx:The barn. Late. # fx:barn # mood:memory # sky:lantern
  }
// 1·3·2 back to the room
^june @June: I found it in the creek the next day, upside down, with my cat asleep on top. ¶ ^bo June's story ends, and the rain is only rain again.{shed == "open": Outside, the hay shed door still bangs.} Bo is shaking by the door. # mood:off
// 1·3·3 the last choice. Carry 4
{wash == "soaked":Your wet clothes steam. }The {left()} you left out are out in this{gate == "lost":, and now the {first} too}. Bo looks at the door, then at you. ¶ Out there, he could keep them together. In here, he stays dry. # ask:Bo wants to go out to them. Do you let him? # point:bo
+ [Keep him in # id:barn]
    ~ bo = "barn"
    You shut the door. Bo sighs and leans against your leg. <>
+ [Send him out # id:out]
    ~ bo = "out"
    You open the door a crack, and Bo is gone into the rain. <>
// 1·3·4 the closing line
- ¶ You sit up with the lantern until the worst has passed. ¶ Whatever is out there tonight will still be out there in the morning. # portrait:none # sky:lantern-low
- # end
-> END
