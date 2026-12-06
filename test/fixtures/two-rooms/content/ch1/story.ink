// The engine's test story, Chapter 1. Two scenes, two choices and a press-and-hold; it leaves "answer" for Chapter 2.
VAR answer = ""
VAR lit = false
VAR shut = ""

-> start

=== start ===
# scene:scene1 # bg:door # ctx:The door. Night. # fx:rain # portrait:you
Rain on the window. Someone knocks at the door, three times, and then waits. # ask:Do you open it? # point:door
+ [Open it # id:open]
    ~ answer = "open"
    You open the door. Nobody is there. The wind comes in, and the candle goes out. # cue:door-dark
+ [Wait # id:wait]
    ~ answer = "wait"
    You wait. The knocking does not come again. The wind finds the gap under the door, and the candle goes out. # cue:door-dark
- # scene:scene2 # bg:hallway # ctx:The hallway. Later. # fx:hum
In the dark hallway the rain sounds closer. # cue:window # mood:inside
The front door has come open again, and the wind is leaning on it. # ask:Push it shut. Press and hold. # point:shut # hold:1.2 # timed:4
+ [Push # id:push]
    ~ shut = "you"
    You lean on it until the latch drops.
+ [Let it go # id:let # hidden]
    ~ shut = "wind"
    The wind takes it out of your hands and slams it for you.
- {shut == "wind": The slam is still in your ears. | The latch was cold under your hand.} The window is the only light. # ask:Do you light the candle again? # point:candle
+ [Light it # id:light]
    ~ lit = true
    You light it. The hallway comes back, wall by wall. # mood:off
+ [Leave it dark # id:dark]
    You leave it dark, and listen to the rain until morning.
- # end
-> END
