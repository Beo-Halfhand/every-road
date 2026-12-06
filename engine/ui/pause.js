// One switch for every clock on screen (0.0.33, from a sister game: mute and Settings are reachable on every screen, a
// countdown's and a full-screen game's included). While a sheet is open over the screen (Settings, the Saves and
// Chapters sheets reached from it, the dev sheets, the seat panel), time stands still for everything that counts it: the
// countdown (engine/ui/main.js), a keep hold's pull, a scene game's clock and motion, the gather's clock and drift. Each
// loop reads clocksPaused() and counts no time while it is on. main.js turns it on and off as sheets come and go.
let on = false;
export const clocksPaused = () => on;
export function setClocksPaused(v) { on = !!v; }
