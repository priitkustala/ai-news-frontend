// Tests of the Google Analytics start (priitkustala/ai-news#260): src/analytics starts the Firebase SDK
// once when the build carries its web configuration and does nothing without one; src/config reads that
// configuration as optional; scripts/build.mjs writes it and the two SDK browser files into dist/ only
// when FIREBASE_WEB_CONFIG is set; release.yml passes the variable to the hosted build step only. Each
// test compiles src with the tsc of node_modules into a fresh folder under test, and a build test runs
// the build script of that folder on the folder alone, with an explicit environment and invented values
// only. Nothing here reaches the network; each folder is removed when its test ends.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TSC = join(ROOT, 'node_modules', '.bin', 'tsc');
const WORKFLOWS = join(ROOT, '.github', 'workflows');
const BUILD_STEP = 'Build for the hosted project';
const ENV_LINE = 'FIREBASE_WEB_CONFIG: ${{ vars.FIREBASE_WEB_CONFIG }}';
const PUBLISHABLE_KEY = ['sb', 'publishable', 'invented'].join('_');

// An invented web configuration: plain words, never the form of a real value.
const INVENTED = Object.freeze({
  apiKey: 'invented-key',
  authDomain: 'invented.invalid',
  projectId: 'invented-project',
  storageBucket: 'invented-bucket',
  messagingSenderId: 'invented-sender',
  appId: 'invented-app',
  measurementId: 'invented-measurement',
});
const FIELDS = Object.keys(INVENTED);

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

// A fresh folder under test with src compiled into its dist; withBuild also gives it the build script,
// public/ and a link to node_modules, so that its build reads nothing of the copy but node_modules.
async function makeFolder({ withBuild }) {
  const folder = mkdtempSync(join(HERE, '.analytics-'));
  const compiled = await run(TSC, ['-p', join(ROOT, 'tsconfig.json'), '--outDir', join(folder, 'dist')], {
    cwd: ROOT,
    env: { PATH: process.env.PATH },
  });
  assert.equal(compiled.code, 0, `tsc failed: ${compiled.stdout}${compiled.stderr}`);
  if (withBuild) {
    mkdirSync(join(folder, 'scripts'));
    copyFileSync(join(ROOT, 'scripts', 'build.mjs'), join(folder, 'scripts', 'build.mjs'));
    cpSync(join(ROOT, 'public'), join(folder, 'public'), { recursive: true });
    symlinkSync(join(ROOT, 'node_modules'), join(folder, 'node_modules'), 'dir');
  }
  return folder;
}

async function inFolder(options, body) {
  const folder = await makeFolder(options);
  try {
    return await body(folder);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

// The build script of the folder; analytics undefined leaves FIREBASE_WEB_CONFIG out of the environment.
function build(folder, analytics) {
  const env = {
    PATH: process.env.PATH,
    SUPABASE_URL: 'http://ai-news-api:8000',
    AI_NEWS_BUILD_TARGET: 'local',
    PUBLISHABLE_KEY,
  };
  if (analytics !== undefined) env.FIREBASE_WEB_CONFIG = analytics;
  return run(process.execPath, [join('scripts', 'build.mjs')], { cwd: folder, env });
}

async function buildOk(folder, analytics) {
  const result = await build(folder, analytics);
  assert.equal(result.code, 0, `the build failed: ${result.stderr}`);
}

// What a build left in dist/: the configuration object of config.js, the files of dist/vendor and the
// shell list of sw.js.
function readings(folder) {
  const dist = join(folder, 'dist');
  const match = /^window\.AI_NEWS_CONFIG = (.*);\n$/s.exec(readFileSync(join(dist, 'config.js'), 'utf8'));
  assert.ok(match, 'config.js has no AI_NEWS_CONFIG line');
  const shell = /const SHELL_FILES = (\[.*?\]);/.exec(readFileSync(join(dist, 'sw.js'), 'utf8'));
  assert.ok(shell, 'sw.js has no shell list');
  return {
    config: JSON.parse(match[1]),
    vendor: readdirSync(join(dist, 'vendor')).sort(),
    shell: JSON.parse(shell[1]),
  };
}

function assertNoAnalytics(folder) {
  const { config, vendor, shell } = readings(folder);
  assert.deepEqual(Object.keys(config).sort(), ['draft_time', 'publish_time', 'publishableKey', 'supabaseUrl', 'time_zone', 'word_limit']);
  assert.deepEqual(vendor, ['supabase.js']);
  assert.ok(shell.length > 0, 'the shell list of sw.js is empty');
  assert.deepEqual(shell.filter((file) => file.includes('firebase')), []);
}

// A stub SDK that counts its calls; initializeApp gives back one app object.
function stubSdk() {
  const app = { name: 'stub-app' };
  const calls = { load: 0, initializeApp: [], getAnalytics: [] };
  const sdk = {
    initializeApp: (options) => {
      calls.initializeApp.push(options);
      return app;
    },
    getAnalytics: (given) => {
      calls.getAnalytics.push(given);
      return {};
    },
  };
  const load = async () => {
    calls.load += 1;
    return sdk;
  };
  return { app, calls, load };
}

async function analyticsModule(folder) {
  return import(pathToFileURL(join(folder, 'dist', 'analytics', 'index.js')).href);
}

function stepRange(lines, name) {
  const indentOf = (line) => line.length - line.trimStart().length;
  const start = lines.findIndex((line) => line.trim() === `- name: ${name}`);
  assert.ok(start >= 0, `no step ${name} in release.yml`);
  let end = start + 1;
  while (end < lines.length && (lines[end].trim() === '' || indentOf(lines[end]) > indentOf(lines[start]))) end += 1;
  return { start, end };
}

test('U1 with a configuration startAnalytics calls initializeApp once with it and getAnalytics once with the app it returned', async () => {
  await inFolder({ withBuild: false }, async (folder) => {
    const { startAnalytics } = await analyticsModule(folder);
    const { app, calls, load } = stubSdk();
    await startAnalytics(INVENTED, load);
    assert.equal(calls.load, 1);
    assert.equal(calls.initializeApp.length, 1);
    assert.deepEqual(calls.initializeApp[0], INVENTED);
    assert.equal(calls.getAnalytics.length, 1);
    assert.equal(calls.getAnalytics[0], app);
  });
});

test('U2 without a configuration startAnalytics loads nothing and calls neither function, and does not throw', async () => {
  await inFolder({ withBuild: false }, async (folder) => {
    const { startAnalytics } = await analyticsModule(folder);
    const { calls, load } = stubSdk();
    await startAnalytics(INVENTED, load);
    assert.deepEqual([calls.load, calls.initializeApp.length, calls.getAnalytics.length], [1, 1, 1]);
    await assert.doesNotReject(startAnalytics(null, load));
    assert.deepEqual([calls.load, calls.initializeApp.length, calls.getAnalytics.length], [1, 1, 1]);
  });
});

test('U3 a failed load does not stop the app: the promise resolves and console.error logs analytics did not start with the cause', async () => {
  await inFolder({ withBuild: false }, async (folder) => {
    const { startAnalytics } = await analyticsModule(folder);
    const logged = [];
    const original = console.error;
    console.error = (...args) => logged.push(args);
    try {
      await assert.doesNotReject(startAnalytics(INVENTED, () => Promise.reject(new Error('stub loader failed'))));
    } finally {
      console.error = original;
    }
    assert.deepEqual(logged, [['analytics did not start', 'stub loader failed']]);
  });
});

test('U4 src/config reads analytics as optional: absent gives null, an object is given back, the text value is refused naming analytics', async () => {
  await inFolder({ withBuild: false }, async (folder) => {
    const url = pathToFileURL(join(folder, 'dist', 'config', 'index.js')).href;
    let count = 0;
    const load = async (binding) => {
      globalThis.window = { AI_NEWS_CONFIG: { supabaseUrl: 'http://ai-news-api:8000', publishableKey: PUBLISHABLE_KEY, ...binding } };
      try {
        count += 1;
        return (await import(`${url}?import=${count}`)).config;
      } finally {
        delete globalThis.window;
      }
    };
    assert.equal((await load({})).analytics, null);
    assert.deepEqual((await load({ analytics: INVENTED })).analytics, INVENTED);
    await assert.rejects(load({ analytics: 'text' }), /analytics/);
  });
});

test('U5 the build without FIREBASE_WEB_CONFIG, or with it empty, writes no analytics key and no Firebase file', async () => {
  for (const analytics of [undefined, '']) {
    await inFolder({ withBuild: true }, async (folder) => {
      await buildOk(folder, analytics);
      assertNoAnalytics(folder);
    });
  }
});

test('U6 the build with FIREBASE_WEB_CONFIG writes the configuration and the two SDK files, the analytics file importing ./firebase-app.js only', async () => {
  await inFolder({ withBuild: true }, async (folder) => {
    await buildOk(folder, JSON.stringify(INVENTED));
    const { config, vendor, shell } = readings(folder);
    assert.deepEqual(config.analytics, INVENTED);
    assert.deepEqual(vendor, ['firebase-analytics.js', 'firebase-app.js', 'supabase.js']);
    const vendorDir = join(folder, 'dist', 'vendor');
    const text = readFileSync(join(vendorDir, 'firebase-analytics.js'), 'utf8');
    const sources = [...text.matchAll(/\bfrom\s*["']([^"']+)["']|\bimport\s*["']([^"']+)["']/g)].map((match) => match[1] ?? match[2]);
    assert.deepEqual(sources, ['./firebase-app.js']);
    for (const file of ['/vendor/firebase-app.js', '/vendor/firebase-analytics.js']) assert.ok(shell.includes(file), `${file} is not in the shell list`);
    const app = await import(pathToFileURL(join(vendorDir, 'firebase-app.js')).href);
    const analytics = await import(pathToFileURL(join(vendorDir, 'firebase-analytics.js')).href);
    assert.equal(typeof app.initializeApp, 'function');
    assert.equal(typeof analytics.getAnalytics, 'function');
  });
});

test('U7 a build without FIREBASE_WEB_CONFIG after one with it, in the same folder, leaves no analytics key and no Firebase file', async () => {
  await inFolder({ withBuild: true }, async (folder) => {
    await buildOk(folder, JSON.stringify(INVENTED));
    const first = readings(folder);
    assert.deepEqual(first.vendor, ['firebase-analytics.js', 'firebase-app.js', 'supabase.js']);
    assert.deepEqual(first.config.analytics, INVENTED);
    await buildOk(folder, undefined);
    assertNoAnalytics(folder);
  });
});

test('U8 a broken FIREBASE_WEB_CONFIG stops the build: text that is not JSON and each missing field end with exit 1 naming the variable and the field, never a value', async () => {
  assert.equal(FIELDS.length, 7);
  await inFolder({ withBuild: true }, async (folder) => {
    const notJson = await build(folder, 'not json');
    assert.equal(notJson.code, 1, 'the build accepted text that is not JSON');
    assert.ok(notJson.stderr.includes('FIREBASE_WEB_CONFIG'), notJson.stderr);
    assert.ok(!`${notJson.stdout}${notJson.stderr}`.includes('not json'), 'the given text appears in the output');
    for (const field of FIELDS) {
      const given = { ...INVENTED };
      delete given[field];
      const result = await build(folder, JSON.stringify(given));
      const output = `${result.stdout}${result.stderr}`;
      assert.equal(result.code, 1, `the build accepted a configuration without ${field}`);
      assert.ok(result.stderr.includes('FIREBASE_WEB_CONFIG') && result.stderr.includes(field), result.stderr);
      for (const value of Object.values(given)) assert.ok(!output.includes(value), `a given value appears in the output without ${field}`);
    }
  });
});

test('U9 release.yml passes FIREBASE_WEB_CONFIG on one line inside the step Build for the hosted project, and no other workflow names it', () => {
  const lines = readFileSync(join(WORKFLOWS, 'release.yml'), 'utf8').split('\n');
  const found = lines.map((line, index) => ({ line, index })).filter(({ line }) => line.includes('FIREBASE_WEB_CONFIG:'));
  assert.equal(found.length, 1, `lines with FIREBASE_WEB_CONFIG: ${found.map(({ index }) => index + 1).join(' ')}`);
  assert.equal(found[0].line.trim(), ENV_LINE);
  const { start, end } = stepRange(lines, BUILD_STEP);
  assert.ok(found[0].index > start && found[0].index < end, `line ${found[0].index + 1} is not inside the step ${BUILD_STEP}`);
  const others = readdirSync(WORKFLOWS).filter((file) => file !== 'release.yml');
  assert.ok(others.length > 0 && others.includes('smoke.yml'), `other workflows: ${others.join(' ')}`);
  for (const file of others) assert.ok(!readFileSync(join(WORKFLOWS, file), 'utf8').includes('FIREBASE_WEB_CONFIG'), file);
});
