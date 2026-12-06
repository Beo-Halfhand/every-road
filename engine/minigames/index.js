// The small-game list. A new small game is one file and one line here (and its name in story.config.json).
//
// Which one for which moment (UX rules M1 to M3): pick the game from the verb, so what the reader's hand does is what
// the character does. Each game names its verbs below (`verbs`). Never the same game twice in a row; at most one new
// kind in a chapter (a demo story is let off: it is there to show the range).
//
//   timed    decide in a hurry          two or more options against a countdown      # timed:8
//   tap      strike, knock, ring        one button against a countdown               # timed:6 with one visible option
//   hold     push, lean, haul           press and hold until it is done              # hold:2.4 # timed:7
//   grip     hang on, hold the gate     keep hold until it is over                   # grip:1.5 # timed:6
//   trace    cut, tie, lead, steer      drag along a line (full screen)              # game:trace
//   dice     throw, chance it           flick the die; the number decides            # game:dice
//   runes    pick blind, read the tell  three face down, one glints; take one        # game:runes
//   layers   read, sift, dig            drag down through bands (full screen)        # game:layers
//   gather   round up, catch, collect   a short game of its own (full screen)        # game:gather
//   whistle  whistle, call across        drag up to shape a sound (full screen)       # game:whistle # timed:8
//   tug      hold the gate, pull against drag back against gusts (full screen)       # game:tug # timed:7
//   lift     lift, raise, heave up       drag up slowly; it sinks back (full screen)  # game:lift # timed:10
//   cast     choose who, pick a place    pick from big picture cards (full screen)    # game:cast (no clock: kids edition)
//   (find    look, search, spot          touch every glint on the picture: spots marked "need", not a game)
import timed from './timed.js';
import tap from './tap.js';
import hold from './hold.js';
import grip from './grip.js';
import trace from './trace.js';
import dice from './dice.js';
import runes from './runes.js';
import layers from './layers.js';
import gather from './gather.js';
import whistle from './whistle.js';
import tug from './tug.js';
import lift from './lift.js';
import cast from './cast.js';

export const MINIGAMES = { timed, tap, hold, grip, trace, dice, runes, layers, gather, whistle, tug, lift, cast };

// Which plug-in runs a choice point: an explicit game:<id> tag on the question line, or the first that claims it.
export function gameFor(cp, enabled = Object.keys(MINIGAMES)) {
  if (cp.tagGame && MINIGAMES[cp.tagGame] && enabled.includes(cp.tagGame)) return MINIGAMES[cp.tagGame];
  for (const id of ['grip', 'hold', 'tap', 'timed']) if (enabled.includes(id) && MINIGAMES[id].claims(cp)) return MINIGAMES[id];
  return null;
}
