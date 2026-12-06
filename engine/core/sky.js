// Weather and light: the named states a screen can put over its picture with a "sky:<name>" tag (UX rule A9). No new
// art: the same picture, with the light and the weather of the hour laid over it, so a scene that stays in one place
// still moves through its night. A state lasts until another screen changes it; a new chapter starts clear.
//
// Each state is plain data (the page draws it: engine/ui/sky.js) and a few words (what an agent in the seat is told,
// since it sees no picture). Pure: no screen, no clock.
//
//   tint     a flat colour over the picture: [r, g, b, alpha]. The dusk going, the dark of the storm.
//   rain     0 to 1: how hard it falls. slant: how far the wind leans it.
//   bolts    lightning: [from, to] seconds between flashes; far: a dim one, with thunder late and low.
//   glow     a warm light that breathes: [x%, y%, alpha] (a lantern).
//   dawn     0 to 1: warm light coming up from the foot of the picture. grow: seconds it takes to come.
//   mist     0 to 1: two soft bands that drift across.
//
// All of it is quiet. With motion reduced there is no rain, no flash and nothing drifts: only the tint and the light.
export const SKY = {
  off:            { says: '' },
  dusk:           { says: 'Dusk. The light is going.', tint: [16, 22, 52, 0.08], dawn: 0.1 },
  'dusk-late':    { says: 'Nearly dark. Lightning flickers a long way off.', tint: [8, 14, 44, 0.2], bolts: [13, 26], far: true },
  rain:           { says: 'Rain.', tint: [8, 14, 40, 0.14], rain: 0.35, slant: 0.25 },
  storm:          { says: 'Hard rain, and lightning.', tint: [6, 10, 34, 0.18], rain: 0.7, slant: 0.5, bolts: [9, 19] },
  'storm-heavy':  { says: 'The storm at its worst: rain driven sideways, lightning close.', tint: [4, 8, 28, 0.22], rain: 1, slant: 0.85, bolts: [6, 13] },
  lantern:        { says: 'Lantern light, warm and unsteady.', tint: [10, 8, 20, 0.12], glow: [50, 58, 0.2] },
  'lantern-low':  { says: 'The lantern burning low. The rain easing outside.', tint: [8, 6, 18, 0.2], glow: [50, 60, 0.13] },
  'first-light':  { says: 'First light, coming up slowly.', tint: [20, 30, 60, 0.1], dawn: 0.5, grow: 28, mist: 0.35 },
  morning:        { says: 'A clear, wet morning.', dawn: 0.22, mist: 0.25 },
  mist:           { says: 'Mist lying low and drifting.', tint: [200, 208, 214, 0.05], dawn: 0.16, mist: 0.6 },
  gold:           { says: 'The sun is up: the mist has turned gold.', dawn: 0.6, grow: 7, mist: 0.45 },
  day:            { says: 'Full morning light.', dawn: 0.12 },
  // (0.0.21, for a bedtime story) a calm night with nothing in the sky but the moon, and the deeper dark after it
  night:          { says: 'Night. The moon is up and everything is still.', tint: [14, 22, 70, 0.26], glow: [74, 18, 0.1] },
  'night-deep':   { says: 'Deep in the night. Nearly everyone is asleep.', tint: [8, 12, 48, 0.3], glow: [74, 18, 0.07] },
};
export const SKY_NAMES = Object.keys(SKY);
export const skyOf = (name) => SKY[name] || SKY.off;
