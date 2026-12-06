// The shape every check returns. ok is false only for problems; warnings and notes never fail a check.
export const result = (name, { problems = [], warnings = [], notes = [] } = {}) => ({ name, ok: problems.length === 0, problems, warnings, notes });
