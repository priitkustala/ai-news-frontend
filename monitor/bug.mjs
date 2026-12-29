// The outage bug of MON-3 (priitkustala/ai-news-frontend#59). When an outage rule of
// monitor/alert-rules.json (outage yes) fires and no open agent-discovered issue covers it, the alert
// step writes this bug instead of a plain triage report: a title file and a body file in the out
// folder, which the step File the outage bug of the workflow files as an issue labelled type-bug,
// severity-critical, agent-discovered and effort-M, links as a sub-issue of priitkustala/ai-news#27
// and puts in Backlog of board 1. The title names the rule uids, so the open bug covers its rules and
// no second bug is written while it is open. The body holds the five fields of
// a bug (Precondition, Steps to reproduce, Actual, Expected, Evidence). It reads the context files of the workflow and writes into the out
// folder only; it sends no request, and it names an address input by its name, never by its value.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PROBES } from './probes.mjs';

export const BUG_TITLE_FILE = 'bug-title.txt';
export const BUG_BODY_FILE = 'bug-body.md';
// The address of a run of the workflow: this run's in the context folder, the previous run's in the
// previous folder; the workflow writes both.
export const RUN_URL_FILE = 'run-url.txt';
const CHANGES_FILE = 'changes.txt';
const REPOSITORIES = ['ai-news-frontend', 'ai-news-backend'];

// The input that holds the address each probe reads.
const ADDRESS_INPUT = {
  ingestion: 'MONITOR_GITHUB_API',
  'data-interface': 'MONITOR_DATA_URL',
  'feed-read': 'MONITOR_DATA_URL',
  'client-site': 'MONITOR_SITE_URL',
  'not-paused': 'MONITOR_DATA_URL',
};

// The PASS line of each probe, from the readings of monitor/probes.mjs; <...> stands for a figure of
// the check.
const PASS_LINE = {
  ingestion: 'ingestion PASS run <run id> success age <hours>h within window <window>h',
  'data-interface': 'data-interface PASS unauthenticated read refused <401 or 403>',
  'feed-read': 'feed-read PASS <count of 1 or more> rows',
  'client-site': 'client-site PASS manifest with a name',
  'not-paused': 'not-paused PASS answered <status>',
};

function probesOf(rules) {
  return PROBES.filter((probe) => rules.some((rule) => rule.probe === probe));
}

function fenced(lines) {
  return ['````', ...lines, '````'];
}

// Production outage: <probes> FAIL since <HH:MM of the earliest start time>Z (<uids>).
export function bugTitle(rules, state) {
  const probes = probesOf(rules);
  const earliest = probes.map((probe) => state.since[probe]).sort()[0];
  return `Production outage: ${probes.join(' ')} FAIL since ${earliest.slice(11, 16)}Z (${rules.map((rule) => rule.uid).join(' ')})`;
}

// The first commit line under each repository name of the changes file. A missing file or name never
// stops the bug by design: its line says not available, with the cause.
function newestCommits(contextFolder) {
  let lines;
  try {
    lines = readFileSync(join(contextFolder, CHANGES_FILE), 'utf8').split('\n');
  } catch (error) {
    return REPOSITORIES.map((repository) => `- ${repository}: not available (${error.message})`);
  }
  return REPOSITORIES.map((repository) => {
    const next = lines.includes(repository) ? lines[lines.indexOf(repository) + 1] : undefined;
    if (next === undefined || next.trim() === '' || REPOSITORIES.includes(next)) {
      return `- ${repository}: not available (no commit line under ${repository} in ${CHANGES_FILE})`;
    }
    return `- ${repository}: ${next}`;
  });
}

// A run address, or not available with the cause. A missing file never stops the bug by design (the
// first run has no previous run, and an artifact of an older run has no address); the line keeps the
// cause.
function runUrlOf(folder) {
  try {
    const url = readFileSync(join(folder, RUN_URL_FILE), 'utf8').trim();
    return url === '' ? `not available (${RUN_URL_FILE} is empty)` : url;
  } catch (error) {
    return `not available (${error.message})`;
  }
}

// Two steps per rule: the probe and the input naming its address, then the run of failed checks.
function stepLines(rule, state, first) {
  return [
    `${first + 1}. Run the probe ${rule.probe} of monitor/probes.mjs (rule ${rule.uid}) against the address of its input ${ADDRESS_INPUT[rule.probe]}: the production value, or the address given to the manual start of this check.`,
    `${first + 2}. Stop at this check: ${state.counts[rule.probe]} consecutive failed checks: the first at ${state.since[rule.probe]} (UTC), this one at ${state.checkedAt} (UTC).`,
  ];
}

// Per plain rule (outage no) of the same probes: the open issue that covers it, or none open.
function reportLines(rules, allRules, coverOf) {
  const probes = probesOf(rules);
  return allRules
    .filter((rule) => rule.outage === 'no' && probes.includes(rule.probe))
    .map((rule) => {
      const issue = coverOf(rule.uid);
      return `- Triage report of ${rule.uid}: ${issue === undefined ? 'none open' : `#${issue.number}`}`;
    });
}

// The body of the bug, in the order of the bug template's five fields.
export function bugBody({ rules, allRules, state, outcomes, coverOf, contextFolder, previousFolder }) {
  const probes = probesOf(rules);
  return [
    '## Precondition',
    '',
    'Production at the newest main commit of ai-news-frontend and ai-news-backend when this check ran (the first line under each name in the gathered changes); the person who refines this bug reads the deployed commit.',
    '',
    ...newestCommits(contextFolder),
    '',
    '## Steps to Reproduce',
    '',
    ...rules.flatMap((rule, index) => stepLines(rule, state, index * 2)),
    '',
    '## Actual',
    '',
    ...fenced(probes.map((probe) => outcomes[probe].line)),
    '',
    '## Expected',
    '',
    'The PASS line of the probe, from the readings of monitor/probes.mjs (<...> stands for a figure of the check):',
    '',
    ...fenced(probes.map((probe) => PASS_LINE[probe])),
    '',
    '## Evidence',
    '',
    `- This run: ${runUrlOf(contextFolder)}`,
    `- Previous run: ${runUrlOf(previousFolder)}`,
    ...reportLines(rules, allRules, coverOf),
    '',
    ...rules.map((rule) => `Rule: ${rule.uid}`),
    '',
    'A person executes any mitigation; nothing is rolled back by this workflow.',
    '',
  ].join('\n');
}

// Writes the title file and the body file of the bug into the out folder.
export function writeBug(outFolder, input) {
  writeFileSync(join(outFolder, BUG_TITLE_FILE), `${bugTitle(input.rules, input.state)}\n`);
  writeFileSync(join(outFolder, BUG_BODY_FILE), bugBody(input));
}
