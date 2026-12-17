// The decision of the push of a critical alert (priitkustala/ai-news-frontend#60, MON-4). After the
// alert step of MON-2 it reads the state that step wrote for this check, the state of the previous
// check, the rules of monitor/alert-rules.json and the open reports; a critical rule gets a push when
// its probe count reaches the rule's for value in this check and was below it in the previous one, so
// the owner gets one push when a rule starts to fire and none while it stays fired. With such rules it
// writes push.json (a title naming their probes and a body naming the start time and the open report,
// or this run when no report is open) into the out folder for monitor/send-push.mjs; it sends nothing.
// It prints one line, whether a push was written and its title, never another value of an input,
// because the logs of this public repository are readable by anyone.
//
// node monitor/push.mjs --previous <folder> --open <file> --run <address of this run> --out <folder>
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { PROBES } from './probes.mjs';
import { STATE_FILE, covers, readJson, readOpen, readPrevious, readRules, stateFault } from './alert.mjs';

const ARGUMENTS = ['previous', 'open', 'run', 'out'];
const REPORT_ADDRESS = 'https://github.com/priitkustala/ai-news-frontend/issues/';

export const PUSH_FILE = 'push.json';

// The four arguments, each required; a missing one is refused by its name.
export function readArguments(argv) {
  const options = Object.fromEntries(ARGUMENTS.map((name) => [name, { type: 'string' }]));
  const { values } = parseArgs({ args: argv, options, strict: true });
  const missing = ARGUMENTS.filter((name) => values[name] === undefined || values[name] === '');
  if (missing.length > 0) throw new Error(`argument missing: ${missing.map((name) => `--${name}`).join(' ')}`);
  return values;
}

// The state alert.mjs wrote for this check. A missing or faulty one is refused, never counted as 0:
// a push decided on a guessed count could be a second push or a lost one.
function readState(folder) {
  const document = readJson(join(folder, STATE_FILE), 'state of this check');
  const fault = stateFault(document);
  if (fault !== null) throw new Error(`state of this check not valid (${fault})`);
  return document;
}

// The critical rules that start to fire in this check: the count reaches the for value now and was
// below it in the previous check.
export function startingRules(rules, previous, state) {
  return rules.filter(
    (rule) => rule.severity === 'critical' && state.counts[rule.probe] >= rule.for && previous.counts[rule.probe] < rule.for,
  );
}

// 2026-11-24T09:23:00Z gives 2026-11-24 09:23.
function minutesOf(time) {
  return `${time.slice(0, 10)} ${time.slice(11, 16)}`;
}

// Per rule, the open report that covers it or this run; each address once.
function addressesOf(rules, open, run) {
  const addresses = rules.map((rule) => {
    const report = open.find((issue) => covers(issue.title, rule.uid));
    return report === undefined ? run : `${REPORT_ADDRESS}${report.number}`;
  });
  return [...new Set(addresses)];
}

// The message: the probes of the rules in the order of PROBES, the earliest start time of those
// probes and the report addresses.
export function messageOf(rules, state, open, run) {
  const probes = PROBES.filter((probe) => rules.some((rule) => rule.probe === probe));
  const since = probes.map((probe) => state.since[probe]).sort()[0];
  return {
    title: `${probes.join(' ')} FAIL`,
    body: `Since ${minutesOf(since)} UTC. Report: ${addressesOf(rules, open, run).join(' ')}`,
  };
}

function run(argv) {
  const args = readArguments(argv);
  const state = readState(args.out);
  const previous = readPrevious(args.previous).state;
  const rules = readRules();
  const open = readOpen(args.open);
  const starting = startingRules(rules, previous, state);
  if (starting.length === 0) {
    console.log('push written: no');
    return;
  }
  const message = messageOf(starting, state, open, args.run);
  writeFileSync(join(args.out, PUSH_FILE), `${JSON.stringify(message, null, 2)}\n`);
  console.log(`push written: yes (${message.title})`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    run(process.argv.slice(2));
  } catch (error) {
    console.error(`push: ${error.message}`);
    process.exitCode = 1;
  }
}
