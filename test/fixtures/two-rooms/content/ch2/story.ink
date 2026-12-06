// The engine's test story, Chapter 2: the neighbour tells it. Reads "answer"; one countdown.
VAR answer = ""
VAR told = ""

-> start

=== start ===
# scene:scene1 # bg:kitchen # ctx:Next door. Morning. # portrait:neighbour
{ answer == "open": I saw your door standing open at midnight. | Your door stayed shut all night. I know, because I knocked. } # payoff:answer
# cue:street
Now you are at my gate, and you ask me who knocked. # bed:rain # ask:Do I tell you it was me? # point:tell # timed:5
+ [Tell # id:tell]
    ~ told = "tell"
    I tell you. You laugh, and the morning goes on.
+ [Lie # id:lie]
    ~ told = "lie"
    I say it must have been the wind. The morning goes on.
+ [Say nothing # id:quiet # hidden]
    ~ told = "quiet"
    I say nothing at all. The morning goes on.
- # scene:scene2 # bg:door-day # ctx:Your door. Day. # bed:back
Your door, in daylight, looks like any door.
- # end
-> END
