// every-road init: a new story folder with one bare chapter (two screens, one choice), placeholder art and every
// switch off. It never writes over an existing story.
import { readFileSync, writeFileSync, mkdirSync, existsSync, cpSync, readdirSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { ENGINE } from './build.mjs';
import { placeholderSvg } from './placeholder.mjs';

// notesInGit: commit bible/ and plans/ with the story. Off by default: a new story's planning files are git-ignored,
// so a repo that goes public never carries a manuscript or the bible by accident.
export function init(dir, { id, title, engine, notesInGit = false } = {}) {
  const root = resolve(dir);
  if (existsSync(join(root, 'story.config.json'))) throw new Error(`there is already a story here (${join(dir, 'story.config.json')}): init never writes over one`);
  mkdirSync(root, { recursive: true });
  const gameId = (id || basename(root)).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'story';
  const name = title || gameId.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
  const tpl = join(ENGINE, 'templates/bare');
  cpSync(join(tpl, 'content'), join(root, 'content'), { recursive: true });
  mkdirSync(join(root, 'content/archive'), { recursive: true });
  writeFileSync(join(root, 'content/archive/.gitkeep'), '');
  const cfg = readFileSync(join(tpl, 'story.config.json'), 'utf8').replace('__ID__', gameId).replace('__TITLE__', name.replace(/"/g, '\\"'));
  writeFileSync(join(root, 'story.config.json'), cfg);
  writeFileSync(join(root, '.gitignore'), readFileSync(join(tpl, 'gitignore'), 'utf8') + (notesInGit ? '' : '# Planning files: never served, and kept out of git unless you choose otherwise (every-road init --notes-in-git).\nBIBLE.md\nbible/\nplans/\n'));
  mkdirSync(join(root, 'plans'), { recursive: true });
  // The one-page story bible (planning, like plans/), the cast's passports and the generation log (both drive the art,
  // so they are kept with the story).
  if (!existsSync(join(root, 'BIBLE.md'))) writeFileSync(join(root, 'BIBLE.md'), readFileSync(join(tpl, 'BIBLE.md'), 'utf8').replace('__TITLE__', name));
  mkdirSync(join(root, 'cast'), { recursive: true });
  if (!existsSync(join(root, 'generations.jsonl'))) writeFileSync(join(root, 'generations.jsonl'), '');
  // The default UX rules: the story's own copy, to change and add to (planning files are never served).
  mkdirSync(join(root, 'bible'), { recursive: true });
  if (!existsSync(join(root, 'bible/UX-RULES.md'))) cpSync(join(ENGINE, 'rules/UX-RULES.md'), join(root, 'bible/UX-RULES.md'));
  mkdirSync(join(root, 'public/art'), { recursive: true });
  writeFileSync(join(root, 'public/art/bg-door.svg'), placeholderSvg('the door'));
  writeFileSync(join(root, 'public/art/manifest.json'), JSON.stringify({ style: 'placeholder', items: { 'bg.door': { src: 'bg-door.svg' } } }, null, 2) + '\n');
  const pkg = JSON.parse(readFileSync(join(ENGINE, 'package.json'), 'utf8'));
  const spec = engine || `github:Beo-Halfhand/every-road#v${pkg.version}`;
  if (!existsSync(join(root, 'package.json'))) writeFileSync(join(root, 'package.json'), JSON.stringify({ name: gameId, private: true, type: 'module', scripts: { check: 'every-road check', build: 'every-road build', dev: 'every-road dev', record: 'every-road record' }, devDependencies: { 'every-road': spec } }, null, 2) + '\n');
  return { root, gameId, title: name, files: readdirSync(root) };
}
