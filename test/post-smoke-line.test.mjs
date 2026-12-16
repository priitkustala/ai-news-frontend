// Tests of the smoke line on every item in Ready for Live (priitkustala/ai-news-frontend#67): the real
// script release/post-smoke-line.mjs runs as a child process in a fresh folder under test, with an
// explicit environment: a stub gh first on the PATH, GITHUB_RUN_NUMBER 41 and a made-up token word.
// The stub logs each call as one line in a call log that starts with a sentinel line, answers the board
// read from a fixture file of test/smoke-line-fixtures/ (made-up issue numbers from 900001 on) or from a
// variant of it made in the folder, answers a comment with a made-up address, and fails on any call it
// does not know. Nothing here reaches the network or a board; each folder is removed when its test ends.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const SCRIPT = fileURLToPath(new URL('../release/post-smoke-line.mjs', import.meta.url));
const FIXTURES = join(HERE, 'smoke-line-fixtures');
const CALL_LOG_SENTINEL = '# call log of the stub gh, written before the script runs; not a call';
const LINK = 'https://github.com/priitkustala/ai-news-frontend/actions/runs/900041';
const RUN_NUMBER = '41';
const TOKEN = 'stubtokenplainword';
const BOARD_REFUSAL = 'stub refused the board read';
const COMMENT_REFUSAL = 'stub refused the comment';
const CHECK = '\u2705';
const STOP = '\u{1F6D1}';
const NOTHING = 'no item in Ready for Live, nothing posted';
const NOT_WHOLE = 'SMOKE LINE FAILED board answer not whole: ';

// The board read as the item names it; the stub knows only this query.
const QUERY =
  'query($endCursor:String){user(login:"priitkustala"){projectV2(number:1){items(first:100,after:$endCursor){pageInfo{hasNextPage endCursor} nodes{fieldValueByName(name:"Status"){... on ProjectV2ItemFieldSingleSelectValue{name}} content{... on Issue{number state repository{nameWithOwner}}}}}}}}';
const BOARD_READ = `api graphql --paginate --slurp -f query=${QUERY}`;

// The two items in Ready for Live of board-mixed.json, in the order of the board: one open, one closed.
const RELEASED = ['priitkustala/ai-news#900001', 'priitkustala/ai-news-backend#900003'];

// A fixture file by name; a missing one fails the reading, so a lost fixture never reads as no item.
function fixtureFile(name) {
  const path = join(FIXTURES, name);
  assert.ok(existsSync(path), `the fixture file ${name} is missing`);
  return path;
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function quoted(path) {
  assert.ok(!path.includes("'"), `a quote in the path ${path}`);
  return `'${path}'`;
}

// The stub gh: it appends its arguments as one line to calls.log in the folder above its own, answers
// the board read from the board file (or refuses it), answers a comment with a made-up address (or
// refuses the one on 900001, the first item in Ready for Live) and fails on any other call.
function stubGh({ board, refuseBoard, refuseComment }) {
  const boardAnswer = refuseBoard ? `echo "${BOARD_REFUSAL}" >&2; exit 1` : `cat ${quoted(board)}; exit $?`;
  const refusal = refuseComment ? `if [ "$3" = 900001 ]; then echo "${COMMENT_REFUSAL}" >&2; exit 1; fi; ` : '';
  return [
    '#!/usr/bin/env bash',
    'printf "%s\\n" "$*" >> "$(dirname "$0")/../calls.log"',
    `BOARD='${QUERY}'`,
    `if [ "$*" = "api graphql --paginate --slurp -f query=$BOARD" ]; then ${boardAnswer}; fi`,
    `if [ "$#" = 7 ] && [ "$1 $2" = "issue comment" ] && [ "$4" = --repo ] && [ "$6" = --body ]; then ${refusal}echo "https://comments.example/$3"; exit 0; fi`,
    'echo "stub gh: unknown call" >&2',
    'exit 1',
    '',
  ].join('\n');
}

// The call log is required data: it is written with its sentinel line before the script runs, and a
// log that is missing or has lost that line fails the reading, so a lost log never reads as no call.
function readCallLog(log) {
  assert.ok(existsSync(log), `the call log ${log} is missing`);
  const lines = readFileSync(log, 'utf8').split('\n').filter(Boolean);
  assert.equal(lines[0], CALL_LOG_SENTINEL, `the call log ${log} has lost its sentinel line`);
  return { sentinel: lines[0], calls: lines.slice(1) };
}

// Writes the stub gh and the call log into a folder; the bin folder and the log path.
function prepare(folder, stub) {
  const bin = join(folder, 'bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'gh'), stubGh(stub), { mode: 0o755 });
  const log = join(folder, 'calls.log');
  writeFileSync(log, `${CALL_LOG_SENTINEL}\n`);
  return { bin, log };
}

function spawnScript(args, env, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [SCRIPT, ...args], { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => (stdout += chunk));
    child.stderr.on('data', (chunk) => (stderr += chunk));
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

// Runs release/post-smoke-line.mjs in a fresh folder under test with the stub gh. env overrides the
// explicit environment (a key set to undefined is left out); variant changes a copy of board-mixed.json,
// written into the folder, that the stub answers instead of the board file. Its exit code, output,
// printed lines, error lines, the times before and after the run, sentinel and logged calls.
async function runScript({ args, env = {}, board = 'board-mixed.json', variant = null, refuseBoard = false, refuseComment = false }) {
  let boardPath = fixtureFile(board);
  const folder = mkdtempSync(join(HERE, '.smoke-line-'));
  try {
    if (variant !== null) {
      const pages = readJson(boardPath);
      variant(pages);
      boardPath = join(folder, 'board-variant.json');
      writeFileSync(boardPath, JSON.stringify(pages));
    }
    const { bin, log } = prepare(folder, { board: boardPath, refuseBoard, refuseComment });
    const explicit = { PATH: `${bin}:${process.env.PATH}`, GITHUB_RUN_NUMBER: RUN_NUMBER, GH_TOKEN: TOKEN, ...env };
    const childEnv = Object.fromEntries(Object.entries(explicit).filter(([, value]) => value !== undefined));
    const started = Date.now();
    const result = await spawnScript(args, childEnv, folder);
    const ended = Date.now();
    const lines = result.stdout.split('\n').filter(Boolean);
    const errors = result.stderr.split('\n').filter(Boolean);
    return { ...result, lines, errors, started, ended, ...readCallLog(log) };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

function escaped(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// The line as a whole: its form with the icon, and its time within the minute before and after the run.
function assertLine(line, icon, { started, ended }) {
  const form = new RegExp(
    `^Smoke after deploy: ${escaped(icon)}, (\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}) UTC, production, release run ${RUN_NUMBER}, ${escaped(LINK)}$`,
    'u',
  );
  const match = form.exec(line);
  assert.ok(match !== null, `the line is not of the form: ${line}`);
  const time = Date.parse(`${match[1].replace(' ', 'T')}:00Z`);
  assert.ok(time >= started - 60_000 && time <= ended + 60_000, `the time ${match[1]} is not within the minute of the run`);
}

// The one LINE line of a dry run, without its prefix.
function dryRunLine(result) {
  assert.ok(result.lines.length > 0, 'nothing printed');
  const lines = result.lines.filter((line) => line.startsWith('LINE '));
  assert.equal(lines.length, 1, result.stdout);
  return lines[0].slice('LINE '.length);
}

// The comment calls among the logged calls, each compared whole with its item and the line.
function assertComments(result, items, icon) {
  const comments = result.calls.filter((call) => call.startsWith('issue comment '));
  assert.ok(comments.length > 0, 'no comment call logged');
  assert.equal(comments.length, items.length, comments.join('\n'));
  items.forEach((item, index) => {
    const [repository, number] = item.split('#');
    const prefix = `issue comment ${number} --repo ${repository} --body `;
    assert.ok(comments[index].startsWith(prefix), comments[index]);
    assertLine(comments[index].slice(prefix.length), icon, result);
  });
}

test('P1 a dry run on a saved board lists the open and the closed item in Ready for Live and not the Done item', async () => {
  const result = await runScript({ args: ['green', LINK, '--dry-run', '--board-json', fixtureFile('board-mixed.json')] });
  assert.equal(result.code, 0, result.stderr);
  const line = dryRunLine(result);
  assertLine(line, CHECK, result);
  const would = result.lines.filter((printed) => printed.startsWith('WOULD POST '));
  assert.ok(would.length > 0, 'no WOULD POST line');
  assert.deepEqual(would, RELEASED.map((item) => `WOULD POST ${item}`));
  assert.deepEqual(result.lines, [...would, `LINE ${line}`]);
  assert.ok(!result.stdout.includes('900002'), 'the Done item is listed');
  assert.equal(result.sentinel, CALL_LOG_SENTINEL);
  assert.deepEqual(result.calls, [], result.calls.join('\n'));
});

test('P2 no item in Ready for Live: a dry run on the empty board prints the one line and ends 0', async () => {
  const result = await runScript({ args: ['green', LINK, '--board-json', fixtureFile('board-empty.json'), '--dry-run'] });
  assert.equal(result.code, 0, result.stderr);
  assert.ok(result.lines.length > 0, 'nothing printed');
  assert.deepEqual(result.lines, [NOTHING]);
  assert.equal(result.stderr, '');
  assert.equal(result.sentinel, CALL_LOG_SENTINEL);
  assert.deepEqual(result.calls, [], result.calls.join('\n'));
});

test('P3 the live path reads the board once and posts the line once on each item in Ready for Live', async () => {
  const result = await runScript({ args: ['green', LINK] });
  assert.equal(result.code, 0, result.stderr);
  assert.ok(result.calls.length > 0, 'no gh call logged');
  assert.equal(result.calls.length, 1 + RELEASED.length, result.calls.join('\n'));
  assert.equal(result.calls[0], BOARD_READ);
  assertComments(result, RELEASED, CHECK);
  assert.ok(result.lines.length > 0, 'nothing printed');
  assert.deepEqual(result.lines, RELEASED.map((item) => `POSTED ${item}`));
  assert.equal(result.stderr, '');
  assert.ok(!result.stdout.includes(TOKEN) && !result.stderr.includes(TOKEN), 'the token is printed');
});

test('P4 a red smoke: the line holds the stop sign icon and neither the word green, the word red nor the check icon', async () => {
  const result = await runScript({ args: ['red', LINK, '--dry-run', '--board-json', fixtureFile('board-mixed.json')] });
  assert.equal(result.code, 0, result.stderr);
  const line = dryRunLine(result);
  assertLine(line, STOP, result);
  assert.ok(!/\bgreen\b/i.test(line), line);
  assert.ok(!/\bred\b/i.test(line), line);
  assert.ok(!line.includes(CHECK), line);
  assert.deepEqual(result.calls, [], result.calls.join('\n'));
});

test('P5 a refused post: the other item is still posted, one FAILED line names the refused item and the error text, exit 1', async () => {
  const result = await runScript({ args: ['green', LINK], refuseComment: true });
  assert.equal(result.code, 1, result.stderr);
  assert.ok(result.calls.length > 0, 'no gh call logged');
  assert.equal(result.calls[0], BOARD_READ);
  assertComments(result, RELEASED, CHECK);
  assert.ok(result.lines.length > 0, 'nothing printed');
  assert.deepEqual(result.lines, [`POSTED ${RELEASED[1]}`]);
  const failed = result.errors.filter((line) => line.startsWith('FAILED '));
  assert.ok(failed.length > 0, `no FAILED line: ${result.stderr}`);
  assert.deepEqual(failed, [`FAILED ${RELEASED[0]}: ${COMMENT_REFUSAL}`]);
});

test('P6 a refused board read ends with exit 1, the error text on stderr and no comment call', async () => {
  const result = await runScript({ args: ['green', LINK], refuseBoard: true });
  assert.equal(result.code, 1, result.stderr);
  assert.ok(result.errors.length > 0, 'nothing on stderr');
  assert.ok(result.errors[0].startsWith('SMOKE LINE FAILED '), result.stderr);
  assert.ok(result.stderr.includes(BOARD_REFUSAL), result.stderr);
  assert.ok(result.calls.length > 0, 'no gh call logged');
  assert.deepEqual(result.calls, [BOARD_READ]);
  assert.equal(result.stdout, '');
});

test('P7 a board answer that is not whole is refused with its reason and no comment call', async () => {
  const items = (page) => page.data.user.projectV2.items;
  const cases = [
    ['the last page says hasNextPage true', (pages) => (items(pages[1]).pageInfo.hasNextPage = true)],
    ['the pages hold no item', (pages) => pages.forEach((page) => (items(page).nodes = []))],
    ['an item in Ready for Live has no issue content', (pages) => (items(pages[0]).nodes[0].content = null)],
  ];
  for (const [reason, variant] of cases) {
    const result = await runScript({ args: ['green', LINK], variant });
    assert.equal(result.code, 1, `${reason}: ${result.stderr}`);
    assert.ok(result.stderr.includes(`${NOT_WHOLE}${reason}`), `${reason}: ${result.stderr}`);
    assert.ok(result.calls.length > 0, `${reason}: no gh call logged`);
    assert.deepEqual(result.calls, [BOARD_READ], reason);
    assert.equal(result.stdout, '', reason);
  }
});

test('P8 refused inputs: another colour word, a link of another form, no GITHUB_RUN_NUMBER and --board-json without --dry-run', async () => {
  const cases = [
    ['colour', ['blue', LINK], {}],
    ['run page link', ['green', `${LINK}/attempts/2`], {}],
    ['GITHUB_RUN_NUMBER', ['green', LINK], { GITHUB_RUN_NUMBER: undefined }],
    ['--board-json', ['green', LINK, '--board-json', fixtureFile('board-mixed.json')], {}],
  ];
  for (const [name, args, env] of cases) {
    const result = await runScript({ args, env });
    assert.equal(result.code, 1, `${name}: ${result.stderr}`);
    assert.ok(result.errors.length > 0, `${name}: nothing on stderr`);
    assert.ok(result.errors[0].startsWith('SMOKE LINE FAILED '), `${name}: ${result.stderr}`);
    assert.ok(result.errors[0].includes(name), `${name}: ${result.stderr}`);
    assert.equal(result.sentinel, CALL_LOG_SENTINEL);
    assert.deepEqual(result.calls, [], `${name}: ${result.calls.join('\n')}`);
    assert.equal(result.stdout, '', name);
  }
});
