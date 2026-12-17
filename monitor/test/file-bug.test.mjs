// Tests of the step File the outage bug of the hourly check (priitkustala/ai-news-frontend#59). The
// run block of that step is taken from the text of .github/workflows/monitor.yml (never retyped) and
// runs as bash -e in a fresh folder under monitor/test, with a stub gh first on the PATH that logs
// each call as one line and answers in the shapes gh prints. The text of the workflow is also read
// for the one secret of the filing step, which this file never names. Nothing here reaches the
// network; each folder is removed when its test ends.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const WORKFLOW = fileURLToPath(new URL('../../.github/workflows/monitor.yml', import.meta.url));
const STEP = 'File the outage bug';
const INTAKE_STEP = 'Put new reports on their board';
const ISSUE_URL = 'https://github.com/priitkustala/ai-news-frontend/issues/999';
const TITLE = 'Production outage: client-site FAIL since 09:23Z (mon-client-site-outage)';
const LABELS = ['type-bug', 'severity-critical', 'agent-discovered', 'effort-M'];
const PROBE_SECRETS = ['SMOKE_DATA_URL', 'MONITOR_READ_TOKEN'];
const PUSH_SECRETS = ['PUSH_SUBSCRIPTION', 'PUSH_VAPID_PRIVATE_KEY'];
const REFUSAL = 'stub gh: HTTP 403: issue create refused';
const CALL_LOG_SENTINEL = '# call log of the stub gh, written before the step; not a call';
// What gh project printed for board 1 of this user account in run 49389596683 (priitkustala/ai-news#259).
const OWNER_REFUSAL = 'unknown owner type';

// The answer of the board read: board 1 with its Status field and two options, Done first.
const BOARD = {
  data: {
    user: {
      projectV2: {
        id: 'project-stub-1',
        field: {
          id: 'field-status-stub',
          options: [
            { id: 'option-done-stub', name: 'Done' },
            { id: 'option-backlog-stub', name: 'Backlog' },
          ],
        },
      },
    },
  },
};
// The board of F8: the same board with the option Backlog renamed Later.
const BOARD_NO_BACKLOG = structuredClone(BOARD);
BOARD_NO_BACKLOG.data.user.projectV2.field.options[1].name = 'Later';
// The answer of the add: the new board item.
const ADDED = { data: { addProjectV2ItemById: { item: { id: 'item-stub-1' } } } };

// The three board calls whole, as the stub logs them.
const BOARD_READ = 'api graphql -f query={user(login:"priitkustala"){projectV2(number:1){id field(name:"Status"){... on ProjectV2SingleSelectField{id options{id name}}}}}} --jq .data.user.projectV2 | "\\(.id) \\(.field.id) \\(.field.options[]? | select(.name == "Backlog") | .id)"';
const BOARD_ADD = 'api graphql -f query=mutation($project:ID!,$content:ID!){addProjectV2ItemById(input:{projectId:$project,contentId:$content}){item{id}}} -f project=project-stub-1 -f content=issue-node-999 --jq .data.addProjectV2ItemById.item.id';
const BOARD_LANE = 'api graphql -f query=mutation($project:ID!,$item:ID!,$field:ID!,$option:String!){updateProjectV2ItemFieldValue(input:{projectId:$project,itemId:$item,fieldId:$field,value:{singleSelectOptionId:$option}}){projectV2Item{id}}} -f project=project-stub-1 -f item=item-stub-1 -f field=field-status-stub -f option=option-backlog-stub --silent';

function workflowLines() {
  const lines = readFileSync(WORKFLOW, 'utf8').split('\n');
  assert.ok(lines.length > 1, 'monitor.yml is empty');
  return lines;
}

function indentOf(line) {
  return line.length - line.trimStart().length;
}

// The lines of one step: from its - name: line up to the next line at the indent of that line or less.
function stepRange(lines, name) {
  const start = lines.findIndex((line) => line.trim() === `- name: ${name}`);
  assert.ok(start >= 0, `no step ${name} in monitor.yml`);
  const indent = indentOf(lines[start]);
  let end = start + 1;
  while (end < lines.length && (lines[end].trim() === '' || indentOf(lines[end]) > indent)) end += 1;
  return { start, end };
}

// The run block of the filing step: the lines after its run: | line up to the first line indented no
// deeper than run:, with the indent of the first block line removed.
function runBlock() {
  const lines = workflowLines();
  const { start, end } = stepRange(lines, STEP);
  const at = lines.slice(start, end).findIndex((line) => line.trim() === 'run: |');
  assert.ok(at >= 0, `no run: | line in the step ${STEP}`);
  const runIndent = indentOf(lines[start + at]);
  const block = [];
  for (let index = start + at + 1; index < lines.length; index += 1) {
    if (lines[index].trim() !== '' && indentOf(lines[index]) <= runIndent) break;
    block.push(lines[index]);
  }
  while (block.length > 0 && block[block.length - 1].trim() === '') block.pop();
  assert.ok(block.length > 0, 'the run block is empty');
  const cut = indentOf(block[0]);
  return `${block.map((line) => line.slice(cut)).join('\n')}\n`;
}

// The stub gh: it appends its arguments as one line to calls.log in the folder above its own, and
// answers by its arguments, through jq when it is given --jq, as gh does. A GraphQL call is answered
// by its query text (the fourth argument); every gh project call is refused as gh refused it for
// board 1. refuseBoard refuses the board read the same way; noBacklog answers it with BOARD_NO_BACKLOG.
function stubGh({ refuseCreate, refuseBoard, noBacklog }) {
  const create = refuseCreate ? `echo "${REFUSAL}" >&2; exit 1` : `echo "${ISSUE_URL}"`;
  const refusal = `echo "${OWNER_REFUSAL}" >&2; exit 1`;
  const board = refuseBoard ? refusal : `answer '${JSON.stringify(noBacklog ? BOARD_NO_BACKLOG : BOARD)}'`;
  return [
    '#!/usr/bin/env bash',
    'printf "%s\\n" "$*" >> "$(dirname "$0")/../calls.log"',
    'expression=""',
    'previous=""',
    'for argument in "$@"; do',
    '  if [ "$previous" = --jq ]; then expression="$argument"; fi',
    '  previous="$argument"',
    'done',
    'answer() {',
    '  if [ -n "$expression" ]; then printf "%s" "$1" | jq -r "$expression"; else printf "%s\\n" "$1"; fi',
    '}',
    'case "$1 $2" in',
    `  "issue create") ${create} ;;`,
    `  "api repos/priitkustala/ai-news-frontend/issues/999") answer '{"id": 4242, "node_id": "issue-node-999", "number": 999}' ;;`,
    '  "api --method") ;;',
    '  "api graphql")',
    '    case "$4" in',
    `      "query={user("*) ${board} ;;`,
    `      "query=mutation("*addProjectV2ItemById*) answer '${JSON.stringify(ADDED)}' ;;`,
    '      "query=mutation("*updateProjectV2ItemFieldValue*) ;;',
    '      *) echo "stub gh: unexpected query" >&2; exit 2 ;;',
    '    esac ;;',
    `  "project "*) ${refusal} ;;`,
    '  *) echo "stub gh: unexpected call" >&2; exit 2 ;;',
    'esac',
    '',
  ].join('\n');
}

// The call log is required data: it is written with this line before the step runs, and a log that is
// missing or has lost this line fails the reading, so a lost log never reads as no call.
function readCallLog(log) {
  assert.ok(existsSync(log), `the call log ${log} is missing`);
  const lines = readFileSync(log, 'utf8').split('\n').filter(Boolean);
  assert.equal(lines[0], CALL_LOG_SENTINEL, `the call log ${log} has lost its sentinel line`);
  return { sentinel: lines[0], calls: lines.slice(1) };
}

// Runs the run block of the filing step in a fresh folder under monitor/test, with or without the two
// bug files; its exit code, output, the sentinel line of the call log and the logged gh calls. The
// damage option removes the log (remove) or its sentinel line (drop-sentinel) after the step, for F5.
async function runStep({ withBug, refuseCreate = false, refuseBoard = false, noBacklog = false, damage = null }) {
  const block = runBlock();
  const folder = mkdtempSync(join(HERE, '.file-bug-'));
  try {
    const bin = join(folder, 'bin');
    mkdirSync(bin);
    writeFileSync(join(bin, 'gh'), stubGh({ refuseCreate, refuseBoard, noBacklog }), { mode: 0o755 });
    const log = join(folder, 'calls.log');
    writeFileSync(log, `${CALL_LOG_SENTINEL}\n`);
    if (withBug) {
      mkdirSync(join(folder, 'monitor-out'));
      writeFileSync(join(folder, 'monitor-out', 'bug-title.txt'), `${TITLE}\n`);
      writeFileSync(join(folder, 'monitor-out', 'bug-body.md'), '## Precondition\n\nstub body\n');
    }
    const env = { GITHUB_REPOSITORY: 'priitkustala/ai-news-frontend', GH_TOKEN: 'stub', PATH: `${bin}:${process.env.PATH}` };
    const { code, stdout, stderr } = await new Promise((resolve, reject) => {
      const child = spawn('bash', ['-e', '-c', block], { cwd: folder, env, stdio: ['ignore', 'pipe', 'pipe'] });
      let stdout = '';
      let stderr = '';
      child.stdout.on('data', (chunk) => (stdout += chunk));
      child.stderr.on('data', (chunk) => (stderr += chunk));
      child.on('error', reject);
      child.on('close', (code) => resolve({ code, stdout, stderr }));
    });
    if (damage === 'remove') rmSync(log);
    if (damage === 'drop-sentinel') writeFileSync(log, readFileSync(log, 'utf8').split('\n').slice(1).join('\n'));
    return { code, stdout, stderr, ...readCallLog(log) };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

test('F1 the filing step files the bug: the issue with its four labels, the sub-issue link under #27 and the board item in Backlog, in that order', async () => {
  const result = await runStep({ withBug: true });
  assert.equal(result.code, 0, result.stderr);
  assert.equal(result.sentinel, CALL_LOG_SENTINEL);
  assert.ok(result.calls !== null && result.calls.length > 0, 'no gh call logged');
  assert.equal(result.calls.length, 6, result.calls.join('\n'));
  const [create, idRead, link, read, add, lane] = result.calls;
  assert.ok(create.startsWith('issue create --repo priitkustala/ai-news-frontend '), create);
  const labels = [...create.matchAll(/--label (\S+)/g)].map((match) => match[1]);
  assert.deepEqual(labels.sort(), [...LABELS].sort(), create);
  assert.ok(create.includes(` --title ${TITLE} `), create);
  assert.ok(create.endsWith(' --body-file monitor-out/bug-body.md'), create);
  assert.equal(idRead, 'api repos/priitkustala/ai-news-frontend/issues/999 --jq "\\(.id) \\(.node_id)"');
  assert.ok(link.startsWith('api --method POST repos/priitkustala/ai-news/issues/27/sub_issues '), link);
  assert.match(link, / -F sub_issue_id=4242( |$)/);
  assert.equal(read, BOARD_READ);
  assert.equal(add, BOARD_ADD);
  assert.equal(lane, BOARD_LANE);
});

test('F6 no gh project call: with every gh project call refused as unknown owner type, the step ends 0 and makes none', async () => {
  const result = await runStep({ withBug: true });
  assert.equal(result.code, 0, result.stderr);
  assert.equal(result.sentinel, CALL_LOG_SENTINEL);
  assert.ok(result.calls.length > 0, 'no gh call logged');
  assert.deepEqual(result.calls.filter((call) => call.startsWith('project')), []);
});

test('F7 a refused board read stops the step: it ends with the refusal, and no call follows the board read', async () => {
  const result = await runStep({ withBug: true, refuseBoard: true });
  assert.notEqual(result.code, 0);
  assert.ok(result.stderr.includes(OWNER_REFUSAL), result.stderr);
  assert.equal(result.sentinel, CALL_LOG_SENTINEL);
  assert.equal(result.calls.length, 4, result.calls.join('\n'));
  assert.ok(result.calls[2].startsWith('api --method POST repos/priitkustala/ai-news/issues/27/sub_issues '), result.calls[2]);
  assert.ok(!result.calls[3].includes('addProjectV2ItemById') && !result.calls[3].includes('item-add'), result.calls[3]);
});

test('F8 a board without the lane Backlog stops the step: it says so, ends with exit code 1, and no call follows the board read', async () => {
  const result = await runStep({ withBug: true, noBacklog: true });
  assert.equal(result.code, 1, result.stderr);
  assert.ok(result.stdout.includes('board 1 has no Status field with the option Backlog'), result.stdout);
  assert.equal(result.sentinel, CALL_LOG_SENTINEL);
  assert.equal(result.calls.length, 4, result.calls.join('\n'));
  assert.equal(result.calls[3], BOARD_READ);
});

test('F2 no bug file, no GitHub call: without the two bug files the step exits 0 and says no bug to file', async () => {
  const result = await runStep({ withBug: false });
  assert.equal(result.code, 0, result.stderr);
  assert.ok(result.stdout.includes('no bug to file'), result.stdout);
  assert.equal(result.sentinel, CALL_LOG_SENTINEL);
  assert.equal(result.calls.length, 0, `gh was called: ${result.calls.join(' | ')}`);
});

test('F3 a refused call stops the step: a refused issue create ends the step with its error and no later call', async () => {
  const result = await runStep({ withBug: true, refuseCreate: true });
  assert.notEqual(result.code, 0);
  assert.ok(result.stderr.includes(REFUSAL), result.stderr);
  assert.equal(result.sentinel, CALL_LOG_SENTINEL);
  assert.ok(result.calls !== null && result.calls.length > 0, 'no gh call logged');
  assert.deepEqual(
    result.calls.map((call) => call.split(' ').slice(0, 2).join(' ')),
    ['issue create'],
  );
});

test('F4 the token in two steps only: two lines of monitor.yml read the one secret other than the probe secrets, one inside File the outage bug and one inside Put new reports on their board, the two push secrets only inside Send the push of a critical alert, and the job check holds one environment line', () => {
  const lines = workflowLines();
  const secretLines = lines
    .map((line, index) => ({ index, names: [...line.matchAll(/secrets\.([A-Za-z0-9_]+)/g)].map((match) => match[1]) }))
    .filter((entry) => entry.names.length > 0);
  assert.ok(secretLines.length > 0, 'no secret line in monitor.yml');
  const known = [...PROBE_SECRETS, ...PUSH_SECRETS];
  const others = secretLines.filter((entry) => entry.names.some((name) => !known.includes(name)));
  assert.equal(others.length, 2, `lines reading another secret: ${others.map((entry) => entry.index + 1).join(' ')}`);
  const names = others.flatMap((entry) => entry.names.filter((name) => !known.includes(name)));
  assert.equal(names.length, 2, 'more than one other secret on a line');
  assert.equal(names[0], names[1], 'the two lines read different secrets');
  [STEP, INTAKE_STEP].forEach((step, at) => {
    const { start, end } = stepRange(lines, step);
    assert.ok(others[at].index > start && others[at].index < end, `the secret line ${others[at].index + 1} is not inside the step ${step}`);
    assert.match(lines[others[at].index], /^\s+GH_TOKEN: \$\{\{ secrets\.[A-Za-z0-9_]+ \}\}$/);
  });
  assert.equal(lines.filter((line) => line.includes(names[0])).length, 2, 'the secret is named on a third line');
  const pushLines = secretLines.filter((entry) => entry.names.some((name) => PUSH_SECRETS.includes(name)));
  assert.equal(pushLines.length, 2, `lines reading a push secret: ${pushLines.map((entry) => entry.index + 1).join(' ')}`);
  const sending = stepRange(lines, 'Send the push of a critical alert');
  PUSH_SECRETS.forEach((name) => {
    const reading = pushLines.filter((entry) => entry.names.includes(name));
    assert.equal(reading.length, 1, `the push secret ${name} is not read on exactly one line`);
    assert.deepEqual(reading[0].names, [name], `the line ${reading[0].index + 1} reads more than the push secret ${name}`);
    assert.ok(reading[0].index > sending.start && reading[0].index < sending.end, `the push secret line ${reading[0].index + 1} is not inside the step Send the push of a critical alert`);
    assert.equal(lines.filter((line) => line.includes(name)).length, 1, `the push secret ${name} is named on another line`);
  });
  const job = lines.indexOf('  check:');
  assert.ok(job >= 0, 'no job check in monitor.yml');
  let jobEnd = job + 1;
  while (jobEnd < lines.length && (lines[jobEnd].trim() === '' || indentOf(lines[jobEnd]) > 2)) jobEnd += 1;
  assert.equal(lines.slice(job, jobEnd).filter((line) => /^    environment: \S+$/.test(line)).length, 1, 'the job check has no environment line');
  assert.equal(lines.filter((line) => /^\s*environment:/.test(line)).length, 1, 'an environment line outside the job check');
});

test('F5 a missing or truncated call log fails the reading: a removed log, or one whose sentinel line is gone, is never read as no call', async () => {
  for (const withBug of [false, true]) {
    for (const damage of ['remove', 'drop-sentinel']) {
      await assert.rejects(runStep({ withBug, damage }), /call log/, `with bug ${withBug}, damage ${damage}`);
    }
  }
});
