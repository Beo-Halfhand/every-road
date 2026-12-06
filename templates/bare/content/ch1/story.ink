// A bare chapter: two screens and one choice. Replace it with your own.
// Tags: scene: (where a scene starts), bg: (its picture), ctx: (the place line), ask: and point: (on the question
// line), id: (on each option). The line after the options (the gather, "-") is on every road, so the chapter's
// fixed beat is written there. # end closes the chapter, on a line of its own.
VAR answer = ""

-> start

=== start ===
# scene:scene1 # bg:door # ctx:The door. Night.
Someone knocks at the door, three times, and then waits. # ask:Do you open it? # point:door
+ [Open it # id:open]
    ~ answer = "open"
    You open the door. Nobody is there.
+ [Wait # id:wait]
    ~ answer = "wait"
    You wait. The knocking does not come again.
- The wind finds the gap under the door, and the candle goes out.
- # end
-> END
