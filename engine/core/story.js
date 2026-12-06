// The only file that touches Ink. Everything else sees beats, choices and plain values.
import { Story } from 'inkjs';

// "bg:landing" -> { bg: 'landing' };  "consequence" -> { consequence: true };  sfx and fx collect into lists.
export function parseTags(tags) {
  const out = { sfx: [], fx: [] };
  for (const raw of tags || []) {
    const t = raw.trim();
    const i = t.indexOf(':');
    const k = (i === -1 ? t : t.slice(0, i)).trim();
    const v = i === -1 ? true : t.slice(i + 1).trim();
    if (k === 'sfx' || k === 'fx') out[k].push(v);
    else out[k] = v;
  }
  return out;
}

function varNamesOf(story) {
  const vs = story.variablesState;
  if (vs._globalVariables && typeof vs._globalVariables.keys === 'function') return [...vs._globalVariables.keys()];
  return [...vs];
}

// Ink's saved state without its random seed: equal for two stories at the same place.
export function placeKeyOf(inkJson) { const o = JSON.parse(inkJson); delete o.storySeed; delete o.previousRandom; return JSON.stringify(o); }

export function loadStory(json) {
  const s = new Story(json);
  const names = varNamesOf(s);
  return {
    names,
    canContinue: () => s.canContinue,
    // One line of output: its text (trimmed) and its tags.
    step: () => { const text = s.Continue().trim(); return { text, tags: parseTags(s.currentTags) }; },
    choices: () => s.currentChoices.map((c) => {
      const tags = parseTags(c.tags);
      return { index: c.index, id: typeof tags.id === 'string' ? tags.id : String(c.index), text: c.text.trim(), hidden: !!tags.hidden };
    }),
    choose: (index) => s.ChooseChoiceIndex(index),
    vars: () => { const o = {}; for (const k of names) o[k] = s.variablesState[k]; return o; },
    setVar: (k, v) => { s.variablesState[k] = v; },
    save: () => s.state.ToJson(),
    load: (j) => s.state.LoadJson(j),
    // Reading currentChoices writes each choice's index into the state (the old engine read it after every line).
    placeKey: () => { void s.currentChoices; return placeKeyOf(s.state.ToJson()); },
  };
}

// Continue until the story stops (a choice point or the end), without collecting anything.
export function runAhead(st) { while (st.canContinue()) st.step(); }

// The names of a compiled chapter's story values (its VARs). Compiled Ink keeps them inside the story, not in a field.
export const valueNames = (json) => loadStory(json).names;
