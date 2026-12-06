// The pace floor for agent seats: a minimum time per screen from its word count, and a minimum time before a choice.
// People are never slowed. An action that arrives too soon is refused with the time to wait.
export const DEFAULT_PACE = { wordsPerMinuteMax: 600, minScreenMs: 400, minChoiceMs: 1200 };
const words = (t) => String(t || '').replace(/[¶◆]/g, ' ').trim().split(/\s+/).filter(Boolean).length;

export function minMsFor(obs, pace = DEFAULT_PACE) {
  if (!obs) return 0;
  if (obs.type === 'line') return Math.max(pace.minScreenMs, Math.round((words(obs.text) / pace.wordsPerMinuteMax) * 60000));
  if (obs.type === 'choice') return pace.minChoiceMs;
  return 0;
}
