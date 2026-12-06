// The small "when -> then" reader used by the data files in content/system/. Five operations, no more:
//   { flag, is: v }   { flag, not: v }   { flag, atLeast: n }   { all: [...] }   { any: [...] }
// No condition means "always". Anything harder is decided in the story and handed over as a flag.
export function test(cond, vars) {
  if (!cond) return true;
  if (cond.all) return cond.all.every((c) => test(c, vars));
  if (cond.any) return cond.any.some((c) => test(c, vars));
  const v = vars[cond.flag];
  if ('is' in cond) return v === cond.is;
  if ('not' in cond) return v !== cond.not;
  if ('atLeast' in cond) return Number.isInteger(v) && v >= cond.atLeast;
  throw new Error(`unknown condition ${JSON.stringify(cond)}`);
}
export const firstMatch = (list, vars) => (list || []).find((x) => test(x.when, vars)) || null;
export const allMatches = (list, vars) => (list || []).filter((x) => test(x.when, vars));

// Checks a rules file once, so a typo fails the build instead of a player's run.
export function checkCond(cond, where) {
  if (!cond) return;
  const keys = Object.keys(cond);
  if (cond.all || cond.any) { (cond.all || cond.any).forEach((c, i) => checkCond(c, `${where}[${i}]`)); return; }
  if (typeof cond.flag !== 'string' || !keys.some((k) => ['is', 'not', 'atLeast'].includes(k))) throw new Error(`bad condition at ${where}: ${JSON.stringify(cond)}`);
}
