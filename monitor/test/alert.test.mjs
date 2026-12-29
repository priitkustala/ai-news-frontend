// Tests of the alert step of MON-2 (priitkustala/ai-news-frontend#58): the real script
// monitor/alert.mjs runs as a child process on the fixture files of monitor/test/alert-fixtures/
// (result lines, previous states, open reports and context files, all made up), and its printed
// line, its state file and its report files are asserted. Each run writes into its own out folder
// under monitor/test, removed when the test ends; nothing here sends a request.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { covers } from '../alert.mjs';
import { destinationOf, OPERATIONS } from '../intake.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const SCRIPT = fileURLToPath(new URL('../alert.mjs', import.meta.url));
const FIXTURES = join(HERE, 'alert-fixtures');
const NO_PREVIOUS = join(FIXTURES, 'no-previous-state');
const HEADINGS = [
  '## Degradation',
  '## Start time',
  '## Blast radius',
  '## Checks run and their output',
  '## Checks not completed',
  '## Ingestion log end',
  '## Latest changes',
  '## First runbook step',
];

function fixture(name) {
  return join(FIXTURES, name);
}

// Runs the test body with a fresh out folder under monitor/test and removes it afterwards.
async function withOut(body) {
  const out = mkdtempSync(join(HERE, '.alert-out-'));
  try {
    return await body(out);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

// A module for the node option --import that sets the clock of the child: a Date made with no
// argument holds the given time, every other Date is the real one.
function clockModule(now) {
  const source = `const at = ${JSON.stringify(now)};
const RealDate = globalThis.Date;
globalThis.Date = class extends RealDate {
  constructor(...args) {
    if (args.length === 0) super(at);
    else super(...args);
  }
};`;
  return `data:text/javascript,${encodeURIComponent(source)}`;
}

// Runs monitor/alert.mjs on the named results, previous folder, open reports and context folder
// into the out folder, at the time now when it is given (else on the real clock); its exit code,
// printed line, state, report files and bug files.
async function runAlert({ results, previous = NO_PREVIOUS, open = fixture('open-none.json'), context = fixture('context'), out, now }) {
  const args = ['--results', fixture(results), '--previous', previous, '--open', open, '--context', context, '--out', out];
  const clock = now === undefined ? [] : ['--import', clockModule(now)];
  const { code, stdout, stderr } = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [...clock, SCRIPT, ...args], { env: { PATH: process.env.PATH }, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => (stdout += chunk));
    child.stderr.on('data', (chunk) => (stderr += chunk));
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
  assert.equal(code, 0, `alert.mjs failed: ${stderr}`);
  const lines = stdout.split('\n').filter(Boolean);
  assert.equal(lines.length, 1, stdout);
  const statePath = join(out, 'state.json');
  assert.ok(existsSync(statePath), 'no state file written');
  const titlePath = join(out, 'report-title.txt');
  const bodyPath = join(out, 'report-body.md');
  assert.equal(existsSync(titlePath), existsSync(bodyPath), 'a report needs both its title and its body');
  const bugTitlePath = join(out, 'bug-title.txt');
  const bugBodyPath = join(out, 'bug-body.md');
  assert.equal(existsSync(bugTitlePath), existsSync(bugBodyPath), 'a bug needs both its title and its body');
  return {
    line: lines[0],
    state: JSON.parse(readFileSync(statePath, 'utf8')),
    title: existsSync(titlePath) ? readFileSync(titlePath, 'utf8').trim() : null,
    body: existsSync(bodyPath) ? readFileSync(bodyPath, 'utf8') : null,
    bugTitle: existsSync(bugTitlePath) ? readFileSync(bugTitlePath, 'utf8').trim() : null,
    bugBody: existsSync(bugBodyPath) ? readFileSync(bugBodyPath, 'utf8') : null,
  };
}

// The text under one heading of a report body, up to the next heading.
function section(body, heading) {
  const start = body.indexOf(`${heading}\n`);
  assert.ok(start >= 0, `no heading ${heading}`);
  const next = body.indexOf('\n## ', start + heading.length);
  return body.slice(start + heading.length, next < 0 ? undefined : next);
}

test('R2 green check opens nothing: five passes fire no rule and write no report', () =>
  withOut(async (out) => {
    const result = await runAlert({ results: 'results-green.txt', out });
    assert.match(result.line, /^fired: none; report written: no;/);
    assert.equal(result.title, null);
    assert.deepEqual(Object.values(result.state.counts), [0, 0, 0, 0, 0]);
  }));

test('R2 failure fires a for 1 rule: one feed-read failure fires mon-feed-read and not its outage rule', () =>
  withOut(async (out) => {
    const result = await runAlert({ results: 'results-feed-read-fail.txt', out });
    assert.match(result.line, /^fired: mon-feed-read; report written: yes \(mon-feed-read\);/);
    assert.equal(result.title, 'Monitor alert mon-feed-read');
    assert.equal(result.state.counts['feed-read'], 1);
    assert.match(result.state.since['feed-read'], /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  }));

test('R2 for 2 rule needs two consecutive failures: the outage rule fires on the second failed check', () =>
  withOut((first) =>
    withOut(async (second) => {
      const one = await runAlert({ results: 'results-client-site-fail.txt', out: first, now: '2026-12-16T10:13:00Z' });
      assert.match(one.line, /^fired: mon-client-site; /);
      assert.equal(one.state.counts['client-site'], 1);
      const two = await runAlert({ results: 'results-client-site-fail.txt', previous: first, out: second, now: '2026-12-16T11:13:00Z' });
      assert.match(two.line, /^fired: mon-client-site mon-client-site-outage; report written: yes \(mon-client-site\); bug written: yes \(mon-client-site-outage\);/);
      assert.match(two.line, /; previous state read$/);
      assert.equal(two.state.counts['client-site'], 2);
      assert.equal(two.state.since['client-site'], one.state.since['client-site']);
    }),
  ));

test('R2 a pass resets the count: a pass after one failure sets 0, so the next failure counts 1 again', () =>
  withOut((first) =>
    withOut(async (second) => {
      const pass = await runAlert({ results: 'results-green.txt', previous: fixture('previous-client-site-1'), out: first });
      assert.match(pass.line, /^fired: none; report written: no; .*; previous state read$/);
      assert.equal(pass.state.counts['client-site'], 0);
      assert.equal(pass.state.since['client-site'], null);
      const again = await runAlert({ results: 'results-client-site-fail.txt', previous: first, out: second });
      assert.match(again.line, /^fired: mon-client-site; /);
      assert.equal(again.state.counts['client-site'], 1);
      assert.notEqual(again.state.since['client-site'], '2026-11-24T09:23:00Z');
    }),
  ));

test('R2 no previous state starts at zero: a missing or unreadable state counts the failure as the first', () =>
  withOut((first) =>
    withOut(async (second) => {
      const missing = await runAlert({ results: 'results-client-site-fail.txt', previous: NO_PREVIOUS, out: first });
      const unreadable = await runAlert({ results: 'results-client-site-fail.txt', previous: fixture('previous-unreadable'), out: second });
      for (const result of [missing, unreadable]) {
        assert.match(result.line, /^fired: mon-client-site; report written: yes \(mon-client-site\);/);
        assert.match(result.line, /; previous state not read \(.+\), counts start at 0$/);
        assert.deepEqual(result.state.counts, { ingestion: 0, 'data-interface': 0, 'feed-read': 0, 'client-site': 1, 'not-paused': 0 });
      }
    }),
  ));

test('R3 report holds the template fields: every heading in order, the probe output, the start time and the rule', () =>
  withOut(async (out) => {
    const result = await runAlert({ results: 'results-data-interface-fail.txt', out });
    assert.equal(result.title, 'Monitor alert mon-data-interface');
    const body = result.body;
    assert.ok(body !== null, 'no report body');
    const positions = HEADINGS.map((heading) => body.indexOf(`${heading}\n`));
    positions.forEach((position, index) => assert.ok(position >= 0, `no heading ${HEADINGS[index]}`));
    assert.deepEqual(positions, [...positions].sort((a, b) => a - b), 'headings out of order');
    assert.match(section(body, '## Degradation'), /- mon-data-interface: severity critical, outage no; /);
    assert.ok(section(body, '## Start time').includes(`- data-interface: ${result.state.since['data-interface']} (UTC`));
    assert.match(section(body, '## Blast radius'), /- data-interface: the data interface/);
    const output = section(body, '## Checks run and their output');
    assert.ok(output.includes('data-interface FAIL unauthenticated read answered 200'), output);
    assert.equal(output.split('\n').filter((line) => / (PASS|FAIL) /.test(line)).length, 5, output);
    assert.match(section(body, '## Checks not completed'), /^\s*none\s*$/);
    assert.match(section(body, '## Ingestion log end'), /^\s*not applicable\s*$/);
    assert.ok(section(body, '## Latest changes').includes('aaaaaaa 2026-11-24T08:00:00Z stub frontend change'));
    assert.match(section(body, '## First runbook step'), /- data-interface: \S/);
    assert.ok(body.includes('A person executes any mitigation; nothing is rolled back by this workflow.'));
    assert.deepEqual(body.split('\n').filter((line) => line.startsWith('Rule: ')), ['Rule: mon-data-interface']);
  }));

test('R3 ingestion failure carries the log end: the failed run log lines stand under Ingestion log end', () =>
  withOut(async (out) => {
    const result = await runAlert({ results: 'results-ingestion-fail.txt', out });
    assert.equal(result.title, 'Monitor alert mon-ingestion');
    assert.ok(result.body !== null, 'no report body');
    const log = section(result.body, '## Ingestion log end');
    assert.ok(log.includes('stub-ingest-step Error: stub source answered 503'), log);
    assert.ok(log.includes('stub-ingest-step Process completed with exit code 1.'), log);
  }));

test('R4 open report suppresses a second: an open report naming the rule as a whole word writes none', () =>
  withOut((first) =>
    withOut(async (second) => {
      const covered = await runAlert({ results: 'results-feed-read-fail.txt', open: fixture('open-feed-read.json'), out: first });
      assert.match(covered.line, /^fired: mon-feed-read; report written: no; bug written: no; covered by an open report: mon-feed-read;/);
      assert.equal(covered.title, null);
      assert.equal(covered.state.counts['feed-read'], 1);
      const other = await runAlert({ results: 'results-feed-read-fail.txt', open: fixture('open-feed-read-outage.json'), out: second });
      assert.equal(other.title, 'Monitor alert mon-feed-read');
    }),
  ));

test('R4 open report with the uid before a period suppresses a second: Investigate mon-feed-read. covers mon-feed-read', () =>
  withOut(async (out) => {
    const result = await runAlert({ results: 'results-feed-read-fail.txt', open: fixture('open-feed-read-period.json'), out });
    assert.match(result.line, /^fired: mon-feed-read; report written: no; bug written: no; covered by an open report: mon-feed-read;/);
    assert.equal(result.title, null);
  }));

test('R4 open report with the uid in brackets suppresses a second: {mon-feed-read} covers mon-feed-read', () =>
  withOut(async (out) => {
    const result = await runAlert({ results: 'results-feed-read-fail.txt', open: fixture('open-feed-read-brackets.json'), out });
    assert.match(result.line, /^fired: mon-feed-read; report written: no; bug written: no; covered by an open report: mon-feed-read;/);
    assert.equal(result.title, null);
  }));

test('R4 one report per run: a wrong data address fails three probes and one report names all three rules', () =>
  withOut(async (out) => {
    const result = await runAlert({ results: 'results-wrong-data-address.txt', out });
    const uids = ['mon-data-interface', 'mon-feed-read', 'mon-not-paused'];
    assert.match(result.line, /^fired: mon-data-interface mon-feed-read mon-not-paused; report written: yes /);
    assert.equal(result.title, `Monitor alert ${uids.join(' ')}`);
    assert.ok(result.body !== null, 'no report body');
    assert.deepEqual(
      result.body.split('\n').filter((line) => line.startsWith('Rule: ')),
      uids.map((uid) => `Rule: ${uid}`),
    );
    const notCompleted = section(result.body, '## Checks not completed');
    for (const probe of ['data-interface', 'feed-read', 'not-paused']) {
      assert.ok(notCompleted.includes(`- ${probe} FAIL no answer within 5000 ms`), notCompleted);
    }
  }));

// The five headings of the five bug fields (Precondition, Steps to reproduce, Actual, Expected, Evidence), in their order.
const BUG_HEADINGS = ['## Precondition', '## Steps to Reproduce', '## Actual', '## Expected', '## Evidence'];

function ruleLines(body) {
  return body.split('\n').filter((line) => line.startsWith('Rule: '));
}

test('B1 two failed checks write one bug: the second client-site failure writes the bug of mon-client-site-outage and no plain report for it', () =>
  withOut(async (out) => {
    const result = await runAlert({ results: 'results-client-site-fail.txt', previous: fixture('previous-client-site-1'), out });
    assert.match(
      result.line,
      /^fired: mon-client-site mon-client-site-outage; report written: yes \(mon-client-site\); bug written: yes \(mon-client-site-outage\); covered by an open report: none;/,
    );
    assert.equal(result.bugTitle, 'Production outage: client-site FAIL since 09:23Z (mon-client-site-outage)');
    assert.equal(result.title, 'Monitor alert mon-client-site');
    assert.ok(result.body !== null, 'no report body');
    assert.deepEqual(ruleLines(result.body), ['Rule: mon-client-site']);
    const body = result.bugBody;
    assert.ok(body !== null, 'no bug body');
    const positions = BUG_HEADINGS.map((heading) => body.indexOf(`${heading}\n`));
    positions.forEach((position, index) => assert.ok(position >= 0, `no heading ${BUG_HEADINGS[index]}`));
    assert.deepEqual(positions, [...positions].sort((a, b) => a - b), 'headings out of order');
    const precondition = section(body, '## Precondition');
    assert.ok(precondition.includes('- ai-news-frontend: aaaaaaa 2026-11-24T08:00:00Z stub frontend change'), precondition);
    assert.ok(precondition.includes('- ai-news-backend: bbbbbbb 2026-11-23T08:00:00Z stub backend change'), precondition);
    const steps = section(body, '## Steps to Reproduce');
    assert.ok(steps.includes('the probe client-site of monitor/probes.mjs'), steps);
    assert.ok(steps.includes('MONITOR_SITE_URL'), steps);
    assert.ok(steps.includes(`2 consecutive failed checks: the first at 2026-11-24T09:23:00Z (UTC), this one at ${result.state.checkedAt} (UTC)`), steps);
    assert.ok(section(body, '## Actual').includes('client-site FAIL no manifest: answered 404'));
    assert.ok(section(body, '## Expected').includes('client-site PASS manifest with a name'));
    assert.ok(section(body, '## Evidence').includes('- Triage report of mon-client-site: none open'));
    assert.deepEqual(ruleLines(body), ['Rule: mon-client-site-outage']);
    assert.ok(body.includes('A person executes any mitigation; nothing is rolled back by this workflow.'));
  }));

test('B2 one failed check writes the report and no bug: the first client-site failure opens the report of mon-client-site only', () =>
  withOut(async (out) => {
    const result = await runAlert({ results: 'results-client-site-fail.txt', out });
    assert.match(result.line, /^fired: mon-client-site; report written: yes \(mon-client-site\); bug written: no; covered by an open report: none;/);
    assert.equal(result.title, 'Monitor alert mon-client-site');
    assert.equal(result.state.counts['client-site'], 1);
    assert.equal(result.bugTitle, null);
  }));

test('B3 an open bug for the rule writes no second bug: a third failed check while the bug is open names mon-client-site-outage as covered', () =>
  withOut(async (out) => {
    const result = await runAlert({
      results: 'results-client-site-fail.txt',
      previous: fixture('previous-client-site-2'),
      open: fixture('open-client-site-outage.json'),
      out,
    });
    assert.equal(result.state.counts['client-site'], 3);
    assert.equal(result.bugTitle, null);
    assert.match(
      result.line,
      /^fired: mon-client-site mon-client-site-outage; report written: yes \(mon-client-site\); bug written: no; covered by an open report: mon-client-site-outage;/,
    );
  }));

test('B4 a green check writes no bug: five passes after a failure write no report and no bug', () =>
  withOut(async (out) => {
    const result = await runAlert({ results: 'results-green.txt', previous: fixture('previous-client-site-1'), out });
    assert.match(result.line, /^fired: none; report written: no; bug written: no; covered by an open report: none;/);
    assert.equal(result.title, null);
    assert.equal(result.bugTitle, null);
    assert.deepEqual(Object.values(result.state.counts), [0, 0, 0, 0, 0]);
  }));

test('B5 the run addresses: the bug names this run, the previous run and the covering report, or not available with the cause', () =>
  withOut((first) =>
    withOut(async (second) => {
      const both = await runAlert({
        results: 'results-client-site-fail.txt',
        previous: fixture('previous-client-site-1-run-url'),
        open: fixture('open-client-site.json'),
        context: fixture('context-run-url'),
        out: first,
      });
      assert.match(both.line, /; bug written: yes \(mon-client-site-outage\); covered by an open report: mon-client-site;/);
      assert.equal(both.title, null);
      assert.ok(both.bugBody !== null, 'no bug body');
      const found = section(both.bugBody, '## Evidence');
      assert.ok(found.includes('- This run: https://github.com/priitkustala/ai-news-frontend/actions/runs/1002'), found);
      assert.ok(found.includes('- Previous run: https://github.com/priitkustala/ai-news-frontend/actions/runs/1001'), found);
      assert.ok(found.includes('- Triage report of mon-client-site: #11'), found);
      const neither = await runAlert({ results: 'results-client-site-fail.txt', previous: fixture('previous-client-site-1'), out: second });
      assert.ok(neither.bugBody !== null, 'no bug body');
      const missing = section(neither.bugBody, '## Evidence');
      assert.match(missing, /- This run: not available \(.*run-url\.txt.*\)/);
      assert.match(missing, /- Previous run: not available \(.*run-url\.txt.*\)/);
      assert.ok(missing.includes('- Triage report of mon-client-site: none open'), missing);
    }),
  ));

// The counting rule of priitkustala/ai-news#267: the check starts three times an hour, and a probe
// that keeps failing counts at most once in 50 minutes. Each test below writes its previous state
// into a fresh folder and runs the real alert.mjs at a fixed time.
const PROBE_NAMES = ['ingestion', 'data-interface', 'feed-read', 'client-site', 'not-paused'];

// One value per probe: the given ones, and the rest value for every other probe.
function perProbe(given, rest) {
  return Object.fromEntries(PROBE_NAMES.map((probe) => [probe, Object.hasOwn(given, probe) ? given[probe] : rest]));
}

// A previous state with the given count, since, checkedAt and, when given, countedAt of client-site;
// every other probe 0 and null. A checkedAt or countedAt that is not given is left out of the file.
function clientSiteState({ count, since, checkedAt, countedAt }) {
  const state = { checkedAt, counts: perProbe({ 'client-site': count }, 0), since: perProbe({ 'client-site': since }, null) };
  if (countedAt !== undefined) state.countedAt = perProbe({ 'client-site': countedAt }, null);
  return state;
}

// The usual previous state: one counted failure of client-site at 10:13, and a check at 10:33.
const USUAL = { count: 1, since: '2026-12-16T10:13:00Z', checkedAt: '2026-12-16T10:33:00Z', countedAt: '2026-12-16T10:13:00Z' };

// Runs the test body with a fresh previous folder holding the given state, removed afterwards.
function withPrevious(state, body) {
  return withOut((folder) => {
    writeFileSync(join(folder, 'state.json'), `${JSON.stringify(state, null, 2)}\n`);
    return body(folder);
  });
}

// The count, since and countedAt of a new state, to be compared whole.
function counting(state) {
  return { counts: state.counts, since: state.since, countedAt: state.countedAt };
}

// The expected count, since and countedAt: the given entries, 0 and null for every other probe.
function expected(counts, since, countedAt) {
  return { counts: perProbe(counts, 0), since: perProbe(since, null), countedAt: perProbe(countedAt, null) };
}

function clientSite(count, since, countedAt) {
  return expected({ 'client-site': count }, { 'client-site': since }, { 'client-site': countedAt });
}

// The previous state was read, and this check's time is the checkedAt of the new state.
function assertReadAt(result, now) {
  assert.match(result.line, /; previous state read$/);
  assert.equal(result.state.checkedAt, now);
}

test('C1 a failure 10 minutes after the last counted one does not count: the count stays 1 and the outage rule does not fire', () =>
  withPrevious(clientSiteState({ ...USUAL, checkedAt: '2026-12-16T10:13:00Z' }), (previous) =>
    withOut(async (out) => {
      const now = '2026-12-16T10:23:00Z';
      const result = await runAlert({ results: 'results-client-site-fail.txt', previous, out, now });
      assertReadAt(result, now);
      assert.match(result.line, /^fired: mon-client-site; /);
      assert.deepEqual(counting(result.state), clientSite(1, '2026-12-16T10:13:00Z', '2026-12-16T10:13:00Z'));
    }),
  ));

test('C2 a failure 50 minutes after the last counted one counts, also with a check in between: 11:03:00 counts 2, 11:02:59 keeps 1', () =>
  withPrevious(clientSiteState(USUAL), (previous) =>
    withOut((first) =>
      withOut(async (second) => {
        const at50 = '2026-12-16T11:03:00Z';
        const counted = await runAlert({ results: 'results-client-site-fail.txt', previous, out: first, now: at50 });
        assertReadAt(counted, at50);
        assert.deepEqual(counting(counted.state), clientSite(2, '2026-12-16T10:13:00Z', at50));
        const before50 = '2026-12-16T11:02:59Z';
        const kept = await runAlert({ results: 'results-client-site-fail.txt', previous, out: second, now: before50 });
        assertReadAt(kept, before50);
        assert.deepEqual(counting(kept.state), clientSite(1, '2026-12-16T10:13:00Z', '2026-12-16T10:13:00Z'));
      }),
    ),
  ));

test('C3 a pass sets the count to 0 and clears both times, however short the gap', () =>
  withPrevious(clientSiteState(USUAL), (previous) =>
    withOut(async (out) => {
      const now = '2026-12-16T10:53:00Z';
      const result = await runAlert({ results: 'results-green.txt', previous, out, now });
      assertReadAt(result, now);
      assert.deepEqual(counting(result.state), expected({}, {}, {}));
    }),
  ));

test('C4 a previous state without countedAt is read with its check time: 10:33 keeps 1 and counts from 10:23, 11:13 counts 2', () =>
  withPrevious(clientSiteState({ count: 1, since: '2026-12-16T09:23:00Z', checkedAt: '2026-12-16T10:23:00Z' }), (previous) =>
    withOut((first) =>
      withOut(async (second) => {
        const soon = '2026-12-16T10:33:00Z';
        const kept = await runAlert({ results: 'results-client-site-fail.txt', previous, out: first, now: soon });
        assertReadAt(kept, soon);
        assert.deepEqual(counting(kept.state), clientSite(1, '2026-12-16T09:23:00Z', '2026-12-16T10:23:00Z'));
        const later = '2026-12-16T11:13:00Z';
        const counted = await runAlert({ results: 'results-client-site-fail.txt', previous, out: second, now: later });
        assertReadAt(counted, later);
        assert.deepEqual(counting(counted.state), clientSite(2, '2026-12-16T09:23:00Z', later));
      }),
    ),
  ));

test('C5 the first failure after a pass counts 1 whatever the gap: feed-read counts 1 from this check', () =>
  withPrevious(clientSiteState(USUAL), (previous) =>
    withOut(async (out) => {
      const now = '2026-12-16T10:53:00Z';
      const result = await runAlert({ results: 'results-feed-read-fail.txt', previous, out, now });
      assertReadAt(result, now);
      assert.deepEqual(counting(result.state), expected({ 'feed-read': 1 }, { 'feed-read': now }, { 'feed-read': now }));
    }),
  ));

test('C6 each probe has its own counted time: data-interface counts 2, feed-read keeps 1, not-paused counts 1', () => {
  const state = {
    checkedAt: '2026-12-16T10:33:00Z',
    counts: perProbe({ 'data-interface': 1, 'feed-read': 1 }, 0),
    since: perProbe({ 'data-interface': '2026-12-16T10:13:00Z', 'feed-read': '2026-12-16T10:33:00Z' }, null),
    countedAt: perProbe({ 'data-interface': '2026-12-16T10:13:00Z', 'feed-read': '2026-12-16T10:33:00Z' }, null),
  };
  return withPrevious(state, (previous) =>
    withOut(async (out) => {
      const now = '2026-12-16T11:03:00Z';
      const result = await runAlert({ results: 'results-wrong-data-address.txt', previous, out, now });
      assertReadAt(result, now);
      assert.deepEqual(
        counting(result.state),
        expected(
          { 'data-interface': 2, 'feed-read': 1, 'not-paused': 1 },
          { 'data-interface': '2026-12-16T10:13:00Z', 'feed-read': '2026-12-16T10:33:00Z', 'not-paused': now },
          { 'data-interface': now, 'feed-read': '2026-12-16T10:33:00Z', 'not-paused': now },
        ),
      );
    }),
  );
});

test('C7 a state with a count and no valid time to count from is refused and the counts start at 0', () =>
  withPrevious(clientSiteState({ ...USUAL, countedAt: 'yesterday' }), (wrongTime) =>
    withPrevious(clientSiteState({ count: 1, since: '2026-12-16T10:13:00Z' }), (noTime) =>
      withOut((first) =>
        withOut(async (second) => {
          const now = '2026-12-16T11:13:00Z';
          for (const [previous, out] of [[wrongTime, first], [noTime, second]]) {
            const result = await runAlert({ results: 'results-client-site-fail.txt', previous, out, now });
            assert.ok(result.line.endsWith('; previous state not valid (counted time of client-site missing), counts start at 0'), result.line);
            assert.deepEqual(counting(result.state), clientSite(1, now, now));
          }
        }),
      ),
    ),
  ));

test('C8 two starts 20 minutes apart in one outage write one bug: the second start counts nothing and is covered by the open bug', () =>
  withPrevious(clientSiteState({ ...USUAL, checkedAt: '2026-12-16T10:53:00Z' }), (previous) =>
    withOut((first) =>
      withOut((openFolder) =>
        withOut(async (second) => {
          const firstStart = '2026-12-16T11:13:00Z';
          const one = await runAlert({ results: 'results-client-site-fail.txt', previous, open: fixture('open-client-site.json'), out: first, now: firstStart });
          assertReadAt(one, firstStart);
          assert.deepEqual(counting(one.state), clientSite(2, '2026-12-16T10:13:00Z', firstStart));
          assert.equal(one.bugTitle, 'Production outage: client-site FAIL since 10:13Z (mon-client-site-outage)');
          assert.equal(one.title, null);
          const open = join(openFolder, 'open.json');
          const entries = JSON.parse(readFileSync(fixture('open-client-site.json'), 'utf8'));
          writeFileSync(open, JSON.stringify([...entries, { number: 12, title: one.bugTitle }]));
          const secondStart = '2026-12-16T11:33:00Z';
          const two = await runAlert({ results: 'results-client-site-fail.txt', previous: first, open, out: second, now: secondStart });
          assertReadAt(two, secondStart);
          assert.deepEqual(counting(two.state), clientSite(2, '2026-12-16T10:13:00Z', firstStart));
          assert.equal(two.bugTitle, null);
          assert.equal(two.title, null);
          assert.match(two.line, /; covered by an open report: mon-client-site mon-client-site-outage; /);
        }),
      ),
    ),
  ));

// The card of priitkustala/ai-news#275: an ingestion failure whose whole failed log holds the line
// database is behind the code. Each test below runs the real alert.mjs at a fixed time on the
// results of a failed ingestion run and one of three context folders.
const SCHEMA_NOW = '2026-12-19T06:00:00Z';
const SCHEMA_RESULTS = 'results-ingestion-fail-18h.txt';
const SCHEMA_CONTEXT = fixture('context-schema-behind');
const SCHEMA_TITLE = 'Monitor alert mon-ingestion: database behind the code, run deploy database';
const OWNER_SECTION = [
  '## Owner action',
  '',
  'The log of the failed ingestion run holds the line database is behind the code: a migration of ai-news-backend is not applied to the production database yet.',
  '',
  '1. In the private database repository, run the workflow deploy database on main with Dry run unticked.',
  '2. When it has passed, start the workflow ingest of ai-news-backend by hand on main with Dry run unticked.',
  '',
  '',
].join('\n');

// The text of a fixture file, asserted present and not empty, so that a test never passes on no data.
function present(file) {
  assert.ok(existsSync(file), `fixture missing: ${file}`);
  const text = readFileSync(file, 'utf8');
  assert.ok(text.length > 0, `fixture empty: ${file}`);
  return text;
}

// The lines of a fixture file that ends with one line feed.
function linesOf(text) {
  assert.ok(text.endsWith('\n'), 'fixture does not end with a line feed');
  return text.slice(0, -1).split('\n');
}

test('S1 a whole failed log holding database is behind the code gives the title of the deploy step and Owner action first, then the eight headings in order', () =>
  withOut(async (out) => {
    present(fixture(SCHEMA_RESULTS));
    assert.ok(present(join(SCHEMA_CONTEXT, 'ingestion-log-full.txt')).includes('database is behind the code'));
    const result = await runAlert({ results: SCHEMA_RESULTS, context: SCHEMA_CONTEXT, out, now: SCHEMA_NOW });
    assert.equal(result.title, SCHEMA_TITLE);
    assert.ok(result.body !== null, 'no report body');
    assert.ok(result.body.startsWith(OWNER_SECTION), result.body);
    assert.ok(result.body.startsWith('## Degradation\n', OWNER_SECTION.length), result.body);
    const positions = HEADINGS.map((heading) => result.body.indexOf(`${heading}\n`));
    positions.forEach((position, index) => assert.ok(position >= OWNER_SECTION.length, `no heading ${HEADINGS[index]} after Owner action`));
    assert.deepEqual(positions, [...positions].sort((a, b) => a - b), 'headings out of order');
  }));

test('S2 the line above the last 40 lines of the failed log still names the cause: the kept log end lacks it and the title names the deploy step', () =>
  withOut(async (out) => {
    const full = linesOf(present(join(SCHEMA_CONTEXT, 'ingestion-log-full.txt')));
    assert.ok(full.length > 40, `the whole log has ${full.length} lines`);
    const at = full.findIndex((line) => line.includes('database is behind the code'));
    assert.ok(at >= 0, 'the whole log holds no line database is behind the code');
    assert.ok(at < full.length - 40, `the line is at index ${at}, inside the last 40 lines`);
    const end = present(join(SCHEMA_CONTEXT, 'ingestion-log.txt'));
    assert.equal(end, `${full.slice(-40).join('\n')}\n`);
    assert.ok(!end.includes('database is behind the code'));
    const result = await runAlert({ results: SCHEMA_RESULTS, context: SCHEMA_CONTEXT, out, now: SCHEMA_NOW });
    assert.equal(result.title, SCHEMA_TITLE);
  }));

test('S3 an ingestion failure with no whole log writes the card of today: title and body equal the golden made from the base code', () =>
  withOut(async (out) => {
    const golden = present(fixture('report-ingestion-fail.md'));
    present(fixture(SCHEMA_RESULTS));
    present(join(fixture('context'), 'ingestion-log.txt'));
    assert.ok(!existsSync(join(fixture('context'), 'ingestion-log-full.txt')), 'the folder context holds a whole log');
    const result = await runAlert({ results: SCHEMA_RESULTS, out, now: SCHEMA_NOW });
    assert.equal(result.title, 'Monitor alert mon-ingestion');
    assert.equal(result.body, golden);
  }));

test('S4 an ingestion failure whose whole log lacks the line writes the card of today: title and body equal the golden made from the base code', () =>
  withOut(async (out) => {
    const golden = present(fixture('report-ingestion-fail.md'));
    const context = fixture('context-ingestion-other');
    present(fixture(SCHEMA_RESULTS));
    assert.ok(!present(join(context, 'ingestion-log-full.txt')).includes('database is behind the code'));
    const result = await runAlert({ results: SCHEMA_RESULTS, context, out, now: SCHEMA_NOW });
    assert.equal(result.title, 'Monitor alert mon-ingestion');
    assert.equal(result.body, golden);
  }));

test('S5 an open card of the new title covers mon-ingestion: no second report is written', () =>
  withOut(async (out) => {
    assert.equal(covers(SCHEMA_TITLE, 'mon-ingestion'), true);
    const open = fixture('open-ingestion-schema-behind.json');
    assert.deepEqual(JSON.parse(present(open)).map((issue) => issue.title), [SCHEMA_TITLE]);
    present(join(SCHEMA_CONTEXT, 'ingestion-log-full.txt'));
    const result = await runAlert({ results: SCHEMA_RESULTS, open, context: SCHEMA_CONTEXT, out, now: SCHEMA_NOW });
    assert.ok(
      result.line.startsWith('fired: mon-ingestion; report written: no; bug written: no; covered by an open report: mon-ingestion;'),
      result.line,
    );
    assert.equal(result.title, null);
  }));

test('S6 the intake puts a card of the new title on the Operations board: it is an alert report', () => {
  assert.equal(destinationOf({ onBoard: false, labels: ['agent-discovered'], title: SCHEMA_TITLE, body: '' }), OPERATIONS);
});
