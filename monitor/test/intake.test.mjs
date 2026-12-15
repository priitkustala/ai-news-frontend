// Tests of the intake of the hourly check (priitkustala/ai-news#232, OPS-3): the real script
// monitor/intake.mjs runs as a child process in a fresh folder under monitor/test, with a stub gh
// first on the PATH. The stub logs each call as one line in a call log that starts with a sentinel
// line, answers the three reads from the fixture files of monitor/test/intake-fixtures/ (boards,
// issues; all made up, with plain-word ids) and the two board writes with made-up ids, and fails on
// any call it does not know. Nothing here reaches the network or a board; each folder is removed when
// its test ends.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const SCRIPT = fileURLToPath(new URL('../intake.mjs', import.meta.url));
const FIXTURES = join(HERE, 'intake-fixtures');
const CALL_LOG_SENTINEL = '# call log of the stub gh, written before the intake runs; not a call';
const REFUSAL = 'stub refused the add';

// The queries of the five call forms, as the item names them; the stub knows only these.
const QUERY_BOARDS =
  'query($login:String!){user(login:$login){projectsV2(first:20){nodes{id title fields(first:30){nodes{... on ProjectV2SingleSelectField{id name options{id name}}}}}}}}';
const MUTATION_ADD =
  'mutation($project:ID!,$content:ID!){addProjectV2ItemById(input:{projectId:$project,contentId:$content}){item{id}}}';
const MUTATION_LANE =
  'mutation($project:ID!,$item:ID!,$field:ID!,$option:String!){updateProjectV2ItemFieldValue(input:{projectId:$project,itemId:$item,fieldId:$field,value:{singleSelectOptionId:$option}}){projectV2Item{id}}}';
const ISSUE_FIELDS = 'id,number,title,labels,body,projectItems';

const I1_ADDS = [
  'priitkustala/ai-news#230 to Operations board Triage',
  'priitkustala/ai-news-frontend#110 to Operations board Triage',
  'priitkustala/ai-news-frontend#111 to Product Discovery Inbox',
];

// A fixture file by name; a missing one fails the reading, so a lost fixture never reads as no issue.
function fixtureFile(folder, name) {
  const path = join(folder, name);
  assert.ok(existsSync(path), `the fixture file ${name} is missing`);
  return path;
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

// The expected call lines of a fixture file, asserted non-empty.
function readExpected(name) {
  const lines = readFileSync(fixtureFile(FIXTURES, name), 'utf8').split('\n').filter(Boolean);
  assert.ok(lines.length > 0, `the expected calls of ${name} are empty`);
  return lines;
}

function quoted(path) {
  assert.ok(!path.includes("'"), `a quote in the path ${path}`);
  return `'${path}'`;
}

// The stub gh: it appends its arguments as one line to calls.log in the folder above its own, answers
// the five call forms (the reads from the fixture files, the add with item-<n> for issue-node-<n>,
// the lane with nothing) and fails on any other line.
function stubGh({ boards, aiNews, frontend, refuseAdd }) {
  const add = refuseAdd ? `echo "${REFUSAL}" >&2; exit 1` : 'echo "item-${8#content=issue-node-}"; exit 0';
  const issues = (repository) => `issue list --repo priitkustala/${repository} --state open --limit 1000 --json ${ISSUE_FIELDS}`;
  return [
    '#!/usr/bin/env bash',
    'printf "%s\\n" "$*" >> "$(dirname "$0")/../calls.log"',
    `BOARDS='${QUERY_BOARDS}'`,
    `ADD='${MUTATION_ADD}'`,
    `LANE='${MUTATION_LANE}'`,
    `if [ "$*" = "api graphql -f query=$BOARDS -f login=priitkustala" ]; then cat ${quoted(boards)}; exit $?; fi`,
    `if [ "$*" = "${issues('ai-news')}" ]; then cat ${quoted(aiNews)}; exit $?; fi`,
    `if [ "$*" = "${issues('ai-news-frontend')}" ]; then cat ${quoted(frontend)}; exit $?; fi`,
    'if [ "$#" = 10 ] && [ "$1 $2 $3 $4 $5" = "api graphql -f query=$ADD -f" ] && [[ "$6" == project=project-* ]] && [ "$7" = -f ] && [[ "$8" == content=issue-node-* ]] && [ "$9 ${10}" = "--jq .data.addProjectV2ItemById.item.id" ]; then',
    `  ${add}`,
    'fi',
    'if [ "$#" = 13 ] && [ "$1 $2 $3 $4 $5" = "api graphql -f query=$LANE -f" ] && [[ "$6" == project=project-* ]] && [ "$7" = -f ] && [[ "$8" == item=item-* ]] && [ "$9" = -f ] && [[ "${10}" == field=field-* ]] && [ "${11}" = -f ] && [[ "${12}" == option=option-* ]] && [ "${13}" = --silent ]; then exit 0; fi',
    'echo "stub gh: unknown call" >&2',
    'exit 1',
    '',
  ].join('\n');
}

// The call log is required data: it is written with its sentinel line before the intake runs, and a
// log that is missing or has lost that line fails the reading, so a lost log never reads as no call.
function readCallLog(log) {
  assert.ok(existsSync(log), `the call log ${log} is missing`);
  const lines = readFileSync(log, 'utf8').split('\n').filter(Boolean);
  assert.equal(lines[0], CALL_LOG_SENTINEL, `the call log ${log} has lost its sentinel line`);
  return { sentinel: lines[0], calls: lines.slice(1) };
}

// The board writes among the logged calls.
function writeCalls(calls) {
  return calls.filter((call) => call.includes('addProjectV2ItemById') || call.includes('updateProjectV2ItemFieldValue'));
}

// Writes the stub gh and the call log into a folder; the bin folder and the log path.
function prepare(folder, files) {
  const bin = join(folder, 'bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'gh'), stubGh(files), { mode: 0o755 });
  const log = join(folder, 'calls.log');
  writeFileSync(log, `${CALL_LOG_SENTINEL}\n`);
  return { bin, log };
}

// Runs monitor/intake.mjs in a fresh folder under monitor/test with the stub gh on the named fixture
// files. dryRunFixture joins the three read answers into one file and runs with --fixture and
// --dry-run. The damage option removes the call log (remove) or its sentinel line (drop-sentinel)
// after the run, for I8. Its exit code, output, printed lines, sentinel and logged calls.
async function runIntake({
  boards = 'boards.json',
  aiNews = 'issues-ai-news.json',
  frontend = 'issues-ai-news-frontend.json',
  fixtures = FIXTURES,
  refuseAdd = false,
  dryRunFixture = false,
  damage = null,
} = {}) {
  const files = { boards: fixtureFile(fixtures, boards), aiNews: fixtureFile(fixtures, aiNews), frontend: fixtureFile(fixtures, frontend) };
  const folder = mkdtempSync(join(HERE, '.intake-'));
  try {
    const { bin, log } = prepare(folder, { ...files, refuseAdd });
    const args = [];
    if (dryRunFixture) {
      const joined = join(folder, 'fixture.json');
      const answers = { boards: readJson(files.boards), 'ai-news': readJson(files.aiNews), 'ai-news-frontend': readJson(files.frontend) };
      writeFileSync(joined, JSON.stringify(answers));
      args.push('--fixture', joined, '--dry-run');
    }
    const { code, stdout, stderr } = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [SCRIPT, ...args], { cwd: folder, env: { PATH: `${bin}:${process.env.PATH}` }, stdio: ['ignore', 'pipe', 'pipe'] });
      let stdout = '';
      let stderr = '';
      child.stdout.on('data', (chunk) => (stdout += chunk));
      child.stderr.on('data', (chunk) => (stderr += chunk));
      child.on('error', reject);
      child.on('close', (code) => resolve({ code, stdout, stderr }));
    });
    if (damage === 'remove') rmSync(log);
    if (damage === 'drop-sentinel') writeFileSync(log, readFileSync(log, 'utf8').split('\n').slice(1).join('\n'));
    return { code, stdout, stderr, output: `${stdout}${stderr}`, lines: stdout.split('\n').filter(Boolean), ...readCallLog(log) };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

// Calls the stub gh alone with the given arguments; its exit code, error output and logged calls.
function runStub(args) {
  const folder = mkdtempSync(join(HERE, '.intake-stub-'));
  try {
    const files = { boards: fixtureFile(FIXTURES, 'boards.json'), aiNews: fixtureFile(FIXTURES, 'issues-ai-news.json'), frontend: fixtureFile(FIXTURES, 'issues-ai-news-frontend.json') };
    const { bin, log } = prepare(folder, { ...files, refuseAdd: false });
    const result = spawnSync(join(bin, 'gh'), args, { encoding: 'utf8' });
    return { code: result.status, stderr: result.stderr, ...readCallLog(log) };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

// No title, body text or id of the fixtures in the output: the logs of this public repository are
// readable by anyone.
function assertNothingPrivate(output) {
  const issues = [...readJson(fixtureFile(FIXTURES, 'issues-ai-news.json')), ...readJson(fixtureFile(FIXTURES, 'issues-ai-news-frontend.json'))];
  assert.ok(issues.length > 0, 'no fixture issue to compare');
  for (const issue of issues) assert.ok(!output.includes(issue.title), `a title is printed: #${issue.number}`);
  for (const word of ['issue-node-', 'item-', 'project-', 'field-', 'option-', '###']) assert.ok(!output.includes(word), `printed: ${word}`);
}

test('I1 one intake across both repositories: the alert report and the Bug-form report go to Operations board Triage, the Feature request report to Product Discovery Inbox, and the two reports on a board are skipped (AC-1)', async () => {
  const expected = readExpected('expected-calls-i1.txt');
  assert.equal(expected.length, 9, 'expected-calls-i1.txt holds no nine calls');
  const result = await runIntake();
  assert.equal(result.code, 0, result.stderr);
  assert.equal(result.sentinel, CALL_LOG_SENTINEL);
  assert.ok(result.calls.length > 0, 'no gh call logged');
  assert.deepEqual(result.calls, expected);
  assert.ok(result.lines.length > 0, 'nothing printed');
  assert.deepEqual(result.lines, [...I1_ADDS.map((add) => `ADDED ${add}`), 'INTAKE DONE 3 added 2 skipped']);
  assertNothingPrivate(result.output);
});

test('I2 once only: the same fixture with the three adds applied makes no add and skips all five (AC-2)', async () => {
  const expected = readExpected('expected-calls-i1.txt');
  const result = await runIntake({ aiNews: 'issues-ai-news-applied.json', frontend: 'issues-ai-news-frontend-applied.json' });
  assert.equal(result.code, 0, result.stderr);
  assert.ok(result.calls.length > 0, 'no gh call logged');
  assert.deepEqual(result.calls, expected.slice(0, 3));
  assert.deepEqual(result.lines, ['INTAKE DONE 0 added 5 skipped']);
});

test('I3 a Source request report with no Precondition heading goes to Product Discovery Inbox (AC-2)', async () => {
  const result = await runIntake({ aiNews: 'issues-source-request.json', frontend: 'issues-none.json' });
  assert.equal(result.code, 0, result.stderr);
  assert.ok(result.calls.length > 0, 'no gh call logged');
  assert.deepEqual(writeCalls(result.calls), [
    `api graphql -f query=${MUTATION_ADD} -f project=project-pd -f content=issue-node-6 --jq .data.addProjectV2ItemById.item.id`,
    `api graphql -f query=${MUTATION_LANE} -f project=project-pd -f item=item-6 -f field=field-pd -f option=option-inbox --silent`,
  ]);
  assert.deepEqual(result.lines, ['ADDED priitkustala/ai-news#240 to Product Discovery Inbox', 'INTAKE DONE 1 added 0 skipped']);
});

test('I4 a closed issue is not read: both issue reads ask for open issues only, and the stub fails any other state (AC-2)', async () => {
  const expected = readExpected('expected-calls-i1.txt');
  const result = await runIntake();
  assert.equal(result.code, 0, result.stderr);
  const reads = result.calls.filter((call) => call.startsWith('issue '));
  assert.equal(reads.length, 2, reads.join('\n'));
  assert.deepEqual(reads, expected.slice(1, 3));
  for (const read of reads) assert.ok(read.includes(' --state open '), read);
  for (const state of ['all', 'closed']) {
    const stub = runStub(['issue', 'list', '--repo', 'priitkustala/ai-news', '--state', state, '--limit', '1000', '--json', ISSUE_FIELDS]);
    assert.equal(stub.code, 1, `the stub answered --state ${state}`);
    assert.ok(stub.stderr.includes('stub gh: unknown call'), stub.stderr);
    assert.equal(stub.calls.length, 1, stub.calls.join('\n'));
  }
});

test('I5 a missing board or lane ends the intake non-zero with its name and no board write (AC-3)', async () => {
  const cases = [
    ['boards-without-operations.json', 'INTAKE FAILED no board titled Operations board'],
    ['boards-without-triage.json', 'INTAKE FAILED no lane Triage on Operations board'],
  ];
  for (const [boards, line] of cases) {
    const result = await runIntake({ boards });
    assert.equal(result.code, 1, `${boards}: ${result.output}`);
    assert.ok(result.output.includes(line), result.output);
    assert.ok(result.calls.length > 0, 'no gh call logged');
    assert.deepEqual(writeCalls(result.calls), [], result.calls.join('\n'));
    assert.ok(!result.output.includes('INTAKE DONE'), result.output);
  }
});

test('I6 a failed gh call keeps its cause: a refused add ends the intake with the error gh printed and no later call (AC-3)', async () => {
  const expected = readExpected('expected-calls-i1.txt');
  const result = await runIntake({ refuseAdd: true });
  assert.equal(result.code, 1, result.output);
  assert.ok(result.output.includes(`INTAKE FAILED ADD: ${REFUSAL}`), result.output);
  assert.ok(result.calls.length > 0, 'no gh call logged');
  assert.deepEqual(result.calls, expected.slice(0, 4));
  assert.ok(!result.output.includes('INTAKE DONE'), result.output);
});

test('I7 a malformed issue record is refused naming the field, before any board write (AC-3, rule 1)', async () => {
  const result = await runIntake({ aiNews: 'issues-without-number.json' });
  assert.equal(result.code, 1, result.output);
  assert.ok(result.output.includes('INTAKE FAILED issue record without number'), result.output);
  assert.ok(result.calls.length > 0, 'no gh call logged');
  assert.deepEqual(writeCalls(result.calls), [], result.calls.join('\n'));
  assert.ok(!result.output.includes('INTAKE DONE'), result.output);
});

test('I8 missing data fails the reading: a removed fixture file, a removed call log or a call log without its sentinel line is never read as no call (rule 4)', async () => {
  const copy = mkdtempSync(join(HERE, '.intake-fixtures-'));
  try {
    cpSync(FIXTURES, copy, { recursive: true });
    rmSync(join(copy, 'boards.json'));
    await assert.rejects(runIntake({ fixtures: copy }), /the fixture file boards\.json is missing/);
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
  assert.throws(() => readExpected('expected-calls-removed.txt'), /the fixture file expected-calls-removed\.txt is missing/);
  for (const dryRunFixture of [false, true]) {
    for (const damage of ['remove', 'drop-sentinel']) {
      await assert.rejects(runIntake({ dryRunFixture, damage }), /call log/, `dry run ${dryRunFixture}, damage ${damage}`);
    }
  }
});

test('I9 a dry run on a fixture file prints what it would add and calls no gh (Scope 1)', async () => {
  const result = await runIntake({ dryRunFixture: true });
  assert.equal(result.code, 0, result.stderr);
  assert.equal(result.sentinel, CALL_LOG_SENTINEL);
  assert.deepEqual(result.calls, [], result.calls.join('\n'));
  assert.ok(result.lines.length > 0, 'nothing printed');
  assert.deepEqual(result.lines, [...I1_ADDS.map((add) => `WOULD ADD ${add}`), 'INTAKE DRY RUN 3 to add 2 skipped']);
  assertNothingPrivate(result.output);
});
