// Tests of the settings of the debrief day in the build binding (priitkustala/ai-news#304, the added scope of
// 2026-12-25 on no hardcoded values; Decisions rows 2321 and 2345): scripts/build.mjs writes publish_time, draft_time,
// time_zone and word_limit into config.js, each from its default or its environment variable of the build, and
// editionConfig of src/config reads the four, each required, and refuses a missing or malformed one by name. The
// values come from a build of a fresh folder, never from a copy here. Each test compiles src with the tsc of
// node_modules into a fresh folder under test, and runs the build script of that folder on the folder alone, with an
// explicit environment and invented values only; nothing here reaches the network; the folder is removed at its end.
// The frontend-only parameters of src/parameters.ts load without a window and src/settings.ts hands on the same.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TSC = join(ROOT, 'node_modules', '.bin', 'tsc');
const PUBLISHABLE_KEY = ['sb', 'publishable', 'invented'].join('_');
const FIELDS = ['publish_time', 'draft_time', 'time_zone', 'word_limit'];

function run(command, args, { cwd, env }) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => (stdout += chunk));
    child.stderr.on('data', (chunk) => (stderr += chunk));
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

// A fresh folder under test with src compiled into its dist, the build script, public/ and a link to node_modules.
async function inFolder(body) {
  const folder = mkdtempSync(join(HERE, '.settings-'));
  try {
    const compiled = await run(TSC, ['-p', join(ROOT, 'tsconfig.json'), '--outDir', join(folder, 'dist')], { cwd: ROOT, env: { PATH: process.env.PATH } });
    assert.equal(compiled.code, 0, `tsc failed: ${compiled.stdout}${compiled.stderr}`);
    mkdirSync(join(folder, 'scripts'));
    copyFileSync(join(ROOT, 'scripts', 'build.mjs'), join(folder, 'scripts', 'build.mjs'));
    cpSync(join(ROOT, 'public'), join(folder, 'public'), { recursive: true });
    symlinkSync(join(ROOT, 'node_modules'), join(folder, 'node_modules'), 'dir');
    return await body(folder);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

// The build of the folder with the given variables of the build; returns the object config.js sets.
async function built(folder, variables = {}) {
  const env = { PATH: process.env.PATH, SUPABASE_URL: 'http://ai-news-api:8000', AI_NEWS_BUILD_TARGET: 'local', PUBLISHABLE_KEY, ...variables };
  const result = await run(process.execPath, [join('scripts', 'build.mjs')], { cwd: folder, env });
  assert.equal(result.code, 0, `the build failed: ${result.stderr}`);
  const match = /^window\.AI_NEWS_CONFIG = (.*);\n$/s.exec(readFileSync(join(folder, 'dist', 'config.js'), 'utf8'));
  assert.ok(match, 'config.js has no AI_NEWS_CONFIG line');
  return JSON.parse(match[1]);
}

// editionConfig of the compiled src/config with window.AI_NEWS_CONFIG set to the binding, in a fresh module instance.
let count = 0;
async function readEdition(folder, binding) {
  const url = pathToFileURL(join(folder, 'dist', 'config', 'index.js')).href;
  globalThis.window = { AI_NEWS_CONFIG: binding };
  try {
    count += 1;
    return (await import(`${url}?settings=${count}`)).editionConfig();
  } finally {
    delete globalThis.window;
  }
}

test('S1 the build writes the four settings into config.js and editionConfig reads exactly those values', async () => {
  await inFolder(async (folder) => {
    const binding = await built(folder);
    for (const field of FIELDS) assert.ok(binding[field] !== undefined, `config.js holds ${field}`);
    const edition = await readEdition(folder, binding);
    assert.deepEqual(Object.keys(edition).sort(), [...FIELDS].sort());
    for (const field of FIELDS) assert.equal(edition[field], binding[field], field);
  });
});

test('S2 a variable of the build replaces its default in config.js', async () => {
  await inFolder(async (folder) => {
    const defaults = await built(folder);
    const changed = await built(folder, { EDITION_WORD_LIMIT: String(defaults.word_limit + 1), EDITION_DRAFT_TIME: defaults.publish_time });
    assert.equal(changed.word_limit, defaults.word_limit + 1);
    assert.equal(changed.draft_time, defaults.publish_time);
    assert.equal(changed.publish_time, defaults.publish_time);
    assert.equal(changed.time_zone, defaults.time_zone);
  });
});

test('S3 editionConfig refuses each missing key by its name', async () => {
  await inFolder(async (folder) => {
    const binding = await built(folder);
    for (const field of FIELDS) {
      const { [field]: _left, ...rest } = binding;
      await assert.rejects(readEdition(folder, rest), new RegExp(`config: ${field} `), field);
    }
  });
});

test('S4 editionConfig refuses a malformed time of day by its name', async () => {
  await inFolder(async (folder) => {
    const binding = await built(folder);
    await assert.rejects(readEdition(folder, { ...binding, publish_time: 'seven' }), /config: publish_time /);
    await assert.rejects(readEdition(folder, { ...binding, draft_time: binding.draft_time.slice(0, 5) }), /config: draft_time /);
  });
});

test('S5 editionConfig refuses an unknown time zone by its name and keeps the cause', async () => {
  await inFolder(async (folder) => {
    const binding = await built(folder);
    await assert.rejects(readEdition(folder, { ...binding, time_zone: 'not-a-zone' }), (error) => {
      assert.match(error.message, /config: time_zone not-a-zone /);
      assert.ok(error.cause instanceof RangeError, 'the cause is the RangeError of Intl.DateTimeFormat');
      return true;
    });
  });
});

test('S6 editionConfig refuses a word limit that is not a positive whole number by its name', async () => {
  await inFolder(async (folder) => {
    const binding = await built(folder);
    for (const word_limit of [0, -binding.word_limit, binding.word_limit + 0.5, String(binding.word_limit)]) {
      await assert.rejects(readEdition(folder, { ...binding, word_limit }), /config: word_limit /, JSON.stringify(word_limit));
    }
  });
});

test('S7 the frontend-only parameters load without a window, are positive whole numbers, and src/settings.ts gives the same', async () => {
  await inFolder(async (folder) => {
    const names = ['MARKS_PLAIN_LIMIT', 'EDITOR_DAYS_AHEAD', 'EDITOR_DAYS_BEFORE'];
    // The shown values of the module, tested by test/parameters.test.mjs (priitkustala/ai-news#304, cfg round 2);
    // LEAD_TITLE_SIZE, STORY_TITLE_SIZE and SOURCES_OFF_NOTE are tested by test/briefing-filter.test.mjs (priitkustala/ai-news#305).
    const shown = ['CATEGORY_NAMES', 'DRAFTED_DATE_TEXT', 'DRAFT_JOB_TEXT', 'TAGLINE', 'LEAD_TITLE_SIZE', 'STORY_TITLE_SIZE', 'SOURCES_OFF_NOTE'];
    assert.equal(globalThis.window, undefined, 'no window while src/parameters.ts loads');
    const parameters = await import(pathToFileURL(join(folder, 'dist', 'parameters.js')).href);
    assert.deepEqual(Object.keys(parameters).sort(), [...names, ...shown].sort());
    for (const name of names) assert.ok(Number.isInteger(parameters[name]) && parameters[name] > 0, `${name} is a positive whole number`);
    globalThis.window = { AI_NEWS_CONFIG: await built(folder) };
    try {
      const settings = await import(pathToFileURL(join(folder, 'dist', 'settings.js')).href);
      for (const name of names) assert.equal(settings[name], parameters[name], name);
    } finally {
      delete globalThis.window;
    }
  });
});
