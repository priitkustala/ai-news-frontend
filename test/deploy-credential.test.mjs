// Tests of where the live deploy credential is read (priitkustala/ai-news#290): the secret
// FIREBASE_SERVICE_ACCOUNT can change the live site, so only a job that runs in the environment production
// (whose approval the owner gives) may read it, by name or through secrets: inherit. The workflows are read
// as text, line by line, with no YAML library: the jobs start after the line jobs: at column 0 and each job
// starts at a line of two spaces, its name and a colon. A workflow the reader cannot split fails the test
// with the file's name, never passes silently. Nothing here reaches the network or writes a file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const WORKFLOWS = join(import.meta.dirname, '..', '.github', 'workflows');
const LIVE_KEY = /secrets\.FIREBASE_SERVICE_ACCOUNT\b/;
const INHERIT = 'secrets: inherit';
const PRODUCTION = '    environment: production';
const JOB = /^ {2}([A-Za-z0-9_-]+):\s*$/;
const TOP_LEVEL = /^[^\s#]/;

// The jobs of a workflow text, each with its name and its own lines; throws, naming the file, when the
// text has no line jobs: at column 0 or that block holds no job.
function splitJobs(text, file) {
  const lines = text.split(/\r?\n/);
  const start = lines.indexOf('jobs:');
  if (start === -1) throw new Error(`${file}: no line jobs: at column 0`);
  const jobs = [];
  for (const line of lines.slice(start + 1)) {
    if (TOP_LEVEL.test(line)) break;
    const name = JOB.exec(line);
    if (name) jobs.push({ name: name[1], lines: [] });
    else if (jobs.length > 0) jobs.at(-1).lines.push(line);
  }
  if (jobs.length === 0) throw new Error(`${file}: no job under jobs:`);
  return jobs;
}

function readsLiveKey(job) {
  return job.lines.some((line) => LIVE_KEY.test(line) || line.includes(INHERIT));
}

function runsInProduction(job) {
  return job.lines.some((line) => line === PRODUCTION);
}

// The names of the jobs of one workflow text that read the live credential outside production.
export function liveKeyOutsideProduction(text, file) {
  return splitJobs(text, file)
    .filter((job) => readsLiveKey(job) && !runsInProduction(job))
    .map((job) => job.name);
}

function workflowFiles() {
  return readdirSync(WORKFLOWS).filter((file) => file.endsWith('.yml') || file.endsWith('.yaml'));
}

// An invented workflow: one job that writes the live credential into a step.
const INVENTED = [
  'name: invented',
  'on: push',
  'jobs:',
  '  deploy:',
  '    runs-on: ubuntu-24.04',
  '    steps:',
  '      - env:',
  '          FIREBASE_SERVICE_ACCOUNT: ${{ secrets.FIREBASE_SERVICE_ACCOUNT }}',
  '        run: echo invented',
];

test('D1 a job that reads the live credential is found without environment: production and not with it', () => {
  assert.deepEqual(liveKeyOutsideProduction(INVENTED.join('\n'), 'invented.yml'), ['deploy']);
  const inProduction = [...INVENTED.slice(0, 5), PRODUCTION, ...INVENTED.slice(5)];
  assert.deepEqual(liveKeyOutsideProduction(inProduction.join('\n'), 'invented.yml'), []);
});

test('D2 no job of .github/workflows reads the live credential outside the environment production', () => {
  const files = workflowFiles();
  assert.ok(files.length > 0, 'no workflow file');
  assert.ok(files.includes('release.yml') && files.includes('rollback.yml'), `workflow files: ${files.join(' ')}`);
  const findings = [];
  let readers = 0;
  for (const file of files) {
    const text = readFileSync(join(WORKFLOWS, file), 'utf8');
    readers += splitJobs(text, file).filter(readsLiveKey).length;
    for (const job of liveKeyOutsideProduction(text, file)) findings.push(`${file}: ${job}`);
  }
  assert.equal(findings.length, 0, `jobs that read the live credential outside production: ${findings.join(', ')}`);
  assert.ok(readers > 0, 'no job of .github/workflows reads FIREBASE_SERVICE_ACCOUNT');
});

test('D3 a workflow text with no jobs: line makes the reader throw, naming the file', () => {
  assert.throws(() => liveKeyOutsideProduction('name: invented\non: push\n', 'invented.yml'), /invented\.yml/);
});
