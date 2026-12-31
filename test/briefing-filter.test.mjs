// Tests of the source filter of the Briefing tab (priitkustala/ai-news#305, DDB-5): src/briefing/filter.ts shows the
// stories of an edition whose source the reader has not switched off, in edition order, and counts the switched-off
// sources of the kept choice, which it reads only through src/feed/source-choice.ts; SOURCES_OFF_NOTE of
// src/parameters.ts is the note of DD-24. The tests compile src with the tsc of node_modules into a fresh folder under
// test, as test/parameters.test.mjs does, and load a fresh copy of the compiled modules for each case, so that the
// choice the page caches is read again from the stand-in storage of that case; the folder is removed when the tests end.
// The stand-in storage answers any key with the kept text of its case.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TSC = join(ROOT, 'node_modules', '.bin', 'tsc');

// Three synthetic stories of three synthetic sources, in edition order.
const SYNTHETIC_SOURCES = ['Source A', 'Source B', 'Source C'];
const STORIES = SYNTHETIC_SOURCES.map((source_name, index) => ({ position: index + 1, title: `story ${index + 1}`, source_name }));

let folder;
let copies = 0;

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
  folder = mkdtempSync(join(HERE, '.briefing-filter-'));
  const compiled = await run(TSC, ['-p', join(ROOT, 'tsconfig.json'), '--outDir', join(folder, 'dist')], { cwd: ROOT, env: { PATH: process.env.PATH } });
  assert.equal(compiled.code, 0, `tsc failed: ${compiled.output}`);
});

after(() => {
  if (folder) rmSync(folder, { recursive: true, force: true });
});

// A stand-in localStorage on globalThis that answers every key with text (null: nothing kept).
function keep(text) {
  const storage = { getItem: () => text, setItem: () => undefined, removeItem: () => undefined };
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
}

// A fresh copy of the compiled modules, its filter module loaded, with the kept text of the case.
async function filterWith(text) {
  keep(text);
  copies += 1;
  const copy = join(folder, `copy-${copies}`);
  cpSync(join(folder, 'dist'), copy, { recursive: true });
  return import(pathToFileURL(join(copy, 'briefing', 'filter.js')).href);
}

const names = (stories) => stories.map((story) => story.source_name);

test('F1 no kept choice shows every story in edition order and counts no source off', async () => {
  const filter = await filterWith(null);
  assert.ok(STORIES.length > 0, 'the stories of the case');
  assert.deepEqual(filter.shownStories(STORIES), STORIES);
  assert.equal(filter.sourcesOffCount(), 0);
});

test('F2 a kept choice that cannot be read shows every story and logs its cause', async (t) => {
  const logged = t.mock.method(console, 'error', () => undefined);
  const filter = await filterWith('not a list of names');
  assert.deepEqual(filter.shownStories(STORIES), STORIES);
  assert.equal(filter.sourcesOffCount(), 0);
  assert.ok(logged.mock.calls.length > 0, 'the read error is logged');
  const cause = logged.mock.calls[0].arguments[1];
  assert.equal(typeof cause, 'string', 'the log holds the message of the error');
  assert.notEqual(cause.trim(), '', 'the message is not blank');
});

test('F3 a switched-off source that matches no story changes nothing and is counted', async () => {
  const filter = await filterWith(JSON.stringify(['Source of no story']));
  assert.deepEqual(filter.shownStories(STORIES), STORIES);
  assert.equal(filter.sourcesOffCount(), 1);
});

test('F4 the source of the lead off leaves it out and keeps the others in edition order', async () => {
  const filter = await filterWith(JSON.stringify([STORIES[0].source_name]));
  const shown = filter.shownStories(STORIES);
  assert.ok(shown.length > 0, 'stories are shown');
  assert.deepEqual(shown, STORIES.slice(1));
});

test('F5 the source of every story off shows none and counts every source of the choice', async () => {
  const filter = await filterWith(JSON.stringify(names(STORIES)));
  assert.deepEqual(filter.shownStories(STORIES), []);
  assert.equal(filter.sourcesOffCount(), STORIES.length);
});

test('F6 SOURCES_OFF_NOTE writes the note of DD-24 word for word and the singular for one source', async () => {
  const { SOURCES_OFF_NOTE } = await import(pathToFileURL(join(folder, 'dist', 'parameters.js')).href);
  assert.equal(typeof SOURCES_OFF_NOTE, 'function', 'src/parameters.ts exports SOURCES_OFF_NOTE');
  assert.equal(SOURCES_OFF_NOTE(3), 'Every story of this edition is from a source you switched off (3 sources off). Use Sources on the Feed tab to switch them on again.');
  assert.ok(SOURCES_OFF_NOTE(1).includes('(1 source off)'), `the note of one source: ${SOURCES_OFF_NOTE(1)}`);
});
