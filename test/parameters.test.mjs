// Tests of the shown values of src/parameters.ts (priitkustala/ai-news#304, the added scope of 2026-12-25 on no
// hardcoded values; Decisions row 2321; findings F-304-CFG-2 a to c of cfg round 1): the category names, the tagline and
// the two sentences of what the daily job does are each one named value of the module that imports nothing, and the
// screens that show them (src/briefing/index.ts and src/editor/edition.ts the names, src/app.ts the tagline,
// src/editor/edition.ts the sentences) import them from it and keep no copy. The tests compile src with the tsc of
// node_modules into a fresh folder under test and load the compiled module from it, without a page, as
// test/marks.test.mjs does; the folder is removed when the tests end.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC = join(ROOT, 'src');
const TSC = join(ROOT, 'node_modules', '.bin', 'tsc');

let folder;
let parameters;

function run(command, args, { cwd, env }) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, output }));
  });
}

before(async () => {
  folder = mkdtempSync(join(HERE, '.parameters-'));
  const compiled = await run(TSC, ['-p', join(ROOT, 'tsconfig.json'), '--outDir', join(folder, 'dist')], { cwd: ROOT, env: { PATH: process.env.PATH } });
  assert.equal(compiled.code, 0, `tsc failed: ${compiled.output}`);
  parameters = await import(pathToFileURL(join(folder, 'dist', 'parameters.js')).href);
});

after(() => {
  if (folder) rmSync(folder, { recursive: true, force: true });
});

// The source files of src as path and text, src/parameters.ts left out; never empty.
function otherSources() {
  const files = readdirSync(SRC, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((file) => relative(SRC, file) !== 'parameters.ts');
  assert.ok(files.length > 0, 'src holds source files besides src/parameters.ts');
  return files.map((file) => ({ file: relative(ROOT, file), text: readFileSync(file, 'utf8') }));
}

// A named text of the module: a string that is not blank.
function namedText(name) {
  const value = parameters[name];
  assert.equal(typeof value, 'string', `src/parameters.ts exports ${name} as a text`);
  assert.notEqual(value.trim(), '', `${name} is not blank`);
  return value;
}

// No source file but src/parameters.ts holds the text as it is shown.
function heldOnce(text) {
  const copies = otherSources().filter(({ text: source }) => source.includes(text)).map(({ file }) => file);
  assert.deepEqual(copies, [], `no file of src but src/parameters.ts holds ${JSON.stringify(text)}`);
}

// The screen file imports every name from the parameters module.
function importsFrom(screen, names) {
  const text = readFileSync(join(SRC, screen), 'utf8');
  const imports = [...text.matchAll(/import\s*\{([^}]*)\}\s*from\s*'(?:\.\/|\.\.\/)parameters\.js'/g)].flatMap((match) => match[1].split(',').map((name) => name.trim()));
  for (const name of names) assert.ok(imports.includes(name), `src/${screen} imports ${name} from src/parameters.ts`);
}

test('P1 the category names are one named value, read by the Briefing tab and the editor, with no copy in src', () => {
  const names = parameters.CATEGORY_NAMES;
  assert.equal(typeof names, 'object', 'src/parameters.ts exports CATEGORY_NAMES');
  assert.ok(names !== null && Object.keys(names).length > 0, 'CATEGORY_NAMES holds categories');
  const shown = Object.values(names);
  assert.ok(shown.every((name) => typeof name === 'string' && name.trim() !== ''), 'every category has a shown name');
  for (const name of shown) heldOnce(name);
  importsFrom('briefing/index.ts', ['CATEGORY_NAMES']);
  importsFrom('editor/edition.ts', ['CATEGORY_NAMES']);
});

test('P2 the tagline is one named value, read by the app bar, with no copy in src', () => {
  heldOnce(namedText('TAGLINE'));
  importsFrom('app.ts', ['TAGLINE']);
});

test('P3 the two sentences of the daily job are named values, read by the state line and the empty text of the editor', () => {
  heldOnce(namedText('DRAFT_JOB_TEXT'));
  heldOnce(namedText('DRAFTED_DATE_TEXT'));
  importsFrom('editor/edition.ts', ['DRAFT_JOB_TEXT', 'DRAFTED_DATE_TEXT']);
  const edition = readFileSync(join(SRC, 'editor', 'edition.ts'), 'utf8');
  for (const name of ['DRAFT_JOB_TEXT', 'DRAFTED_DATE_TEXT']) {
    const uses = edition.split(name).length - 1;
    assert.ok(uses >= 3, `src/editor/edition.ts reads ${name} in the state line and in the empty text (uses besides the import: ${uses - 1})`);
  }
});
