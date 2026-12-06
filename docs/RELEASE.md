# Releasing the engine

Two kinds of release. A **preview tag** (`v0.0.N`) is what the sample stories and the games built on the engine pin to before the 0.1 release. The **public release** is the engine (and its skill) made public. Each step names what holds it.

## Every tag

1. `npm test` and `npm run browser`: every unit test and every browser test passes. Run everything CI runs before tagging: a red CI on a pushed tag means a new tag, never a moved one.
2. `every-road check` and `every-road check --browser` (Chromium and `--webkit`) in each sample story (stories/storm-night, stories/loud-barn). A timing check that fails once under a busy machine is run again alone before anything is blamed (LESSONS.md 79).
3. CHANGELOG.md has the version's entry; package.json, package-lock.json, the README's install line, the skill's SKILL.md and the sample stories' package.json carry the version.
4. A leak and name scan of everything changed (the prepublish leak check): no private name, address, key or path; only the public author name.
5. Commit, tag `v0.0.N`, push the branch and the tag; CI green on the tag before any story deploys from it.
6. Deploy a sample story's preview from the tag (`every-road deploy`); the deploy proves the agent seat works on it.
7. A new lesson learned while making the release goes into LESSONS.md the same day, held by a check or a playbook line.

## The public release

Everything above, and:

8. **Playbook complete.** `npm run release-check` passes. It reads LESSONS.md: every lesson names what holds it, every check file it names exists, every playbook section it names is a heading in [PLAYBOOK.md](PLAYBOOK.md), and the owner has written the line `Playbook complete: agreed by <name>, <date>` at the top of LESSONS.md, agreeing the playbook covers what has been learned. Nobody but the owner writes that line. A lesson added after it was written means it is agreed again.
9. The engine repo, the skill repo and their histories are scanned for leaks before either is made public.
10. The README, docs/PLAYBOOK.md, docs/SEAT-API.md and /agent/ read true for the version being released.
