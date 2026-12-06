// The engine's small-games test story: one of each newer small game, in plain words. One chapter, two scenes.
// grip (the gate), dice (the hen), runes (the pots), trace (the rope), gather (the chicks), a keep-hold on the
// picture (hold still: a ring, no bar, a flinch if it is let go), then a plain choice.
VAR gate = ""
VAR hen = ""
VAR pot = ""
VAR knot = ""
VAR chicks = 0
VAR roll = 0
VAR lamp = ""
VAR still = ""

-> yard

=== yard ===
# scene:scene1 # bg:door # ctx:The yard. Late in the day.
The wind is up. It bangs the yard gate on its post.
The gate swings wide, and the hens look at the road. # ask:Hold the gate. Press and keep hold. # point:gate # grip:1.2 # timed:4
+ [Hold on # id:held]
    ~ gate = "held"
    You hold it until the gust is gone. The latch drops.
+ [Let it go # id:lost # hidden]
    ~ gate = "lost"
    It pulls out of your hand. One hen is through before you can shut it.
- {gate == "lost": The red hen is in the road. | The red hen is by the fence, with a look in her eye.} Then she runs. # ask:Go after her. # point:hen # game:dice
+ [You get her # id:caught]
    ~ hen = "caught"
    You get a hand on her at the ditch. She is not pleased.
+ [She gets away # id:away]
    ~ hen = "away"
    She is over the ditch and gone. She will come back when she is hungry.
- By the shed are three pots, upside down. Something small moves under one of them. # ask:Lift one pot. # point:pots # game:runes
+ [The left pot # id:left]
    ~ pot = "left"
    Under the left pot is an egg, still warm.
+ [The middle pot # id:middle]
    ~ pot = "middle"
    Under the middle pot is a chick. It blinks at you.
+ [The right pot # id:right]
    ~ pot = "right"
    Under the right pot is a snail, and nothing else.
- # scene:scene2 # bg:door # ctx:The yard. Dusk.
The light is going. The gate needs tying for the night.
There is a rope on the post. # ask:Tie the gate shut. # point:knot # game:trace
+ [Once round # id:once]
    ~ knot = "once"
    You take the rope once round the post. It will do if the wind drops.
+ [Twice and under # id:twice]
    ~ knot = "twice"
    You take it round twice and under. It will hold in any wind.
- Then you hear them. The chicks are out, all six, and it is nearly dark. # ask:Bring the chicks in. # point:chicks # game:gather
+ [Only a few # id:few]
    You get {chicks} in before the light goes. The rest will have to hide.
+ [Most of them # id:most]
    You get {chicks} of the six in. The others call from the grass.
+ [All of them # id:all]
    All six are in. You count them twice.
- The red hen walks up and steps onto your boot. If you move, she will run. # ask:Hold still. Press and keep hold. # point:still # grip:1.2 # timed:4
+ [Hold still # id:calm]
    ~ still = "calm"
    You do not move. She looks at you, then walks into the coop.
+ [Move # id:moved # hidden]
    ~ still = "moved"
    You move, and she is off across the yard.
- {knot == "once": The gate knocks all night on its one loop of rope. | The gate does not move all night.} # ask:Do you leave the lamp on? # point:lamp
+ [Leave it on # id:on]
    ~ lamp = "on"
    You leave the lamp on in the window. {hen == "away": It is for the red hen, to find her way.|The red hen can see it from her perch.}
+ [Put it out # id:off]
    ~ lamp = "off"
    You put the lamp out. The yard goes quiet.
- # end
-> END
