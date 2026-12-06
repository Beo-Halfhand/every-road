// Who tells a chapter, and when that is announced. Every change of narrator gets a title card and a marker that
// stays in the corner for the whole chapter (a reader must never wonder who is talking).
// The story's main narrator is "narrator" in story.config.json; a chapter told by someone else says so with "pov"
// in its chapter.json. Pure: no DOM, no storage.
export const DEFAULT_NARRATOR = 'You';
export const mainOf = (config) => (config && typeof config.narrator === 'string' && config.narrator.trim()) || DEFAULT_NARRATOR;
export const narratorOf = (meta, main = DEFAULT_NARRATOR) => (meta && typeof meta.pov === 'string' && meta.pov.trim()) || main;

// The title card: a chapter told by someone other than the main narrator opens on one (chapter number, title, the
// narrator's name). So does the first main-narrator chapter after one of those, so the switch back is just as
// clear. A main-narrator chapter after a main-narrator chapter has none.
export function povCard(chapters, id, main = DEFAULT_NARRATOR) {
  const i = chapters.findIndex((c) => c.id === id); if (i < 0) return null;
  const who = narratorOf(chapters[i].meta, main);
  const before = i > 0 ? narratorOf(chapters[i - 1].meta, main) : main;
  if (who === main && before === main) return null;
  const back = who === main;
  return {
    n: i + 1, title: chapters[i].meta.title || '', narrator: who, back,
    line: back ? `Back to ${who}. The choices are ${who}'s again.` : `This chapter is ${who}'s, and so are the choices.`,
  };
}

// Where you are, on every screen: "Chapter 1 · Scene 3 · The landing". In a chapter told by someone other than the
// main narrator, the narrator's name takes the scene number's place: "Chapter 2 · Odalys · The road in".
export function sceneLabel(n, meta, sceneId, main = DEFAULT_NARRATOR) {
  const scenes = (meta && meta.scenes) || []; const k = scenes.findIndex((x) => x.id === sceneId);
  if (k < 0) return '';
  const who = narratorOf(meta, main);
  return `Chapter ${n} · ${who === main ? `Scene ${k + 1}` : who} · ${scenes[k].title}`;
}
