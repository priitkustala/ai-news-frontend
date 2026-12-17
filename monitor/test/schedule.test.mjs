// Tests of the schedule of the production check (priitkustala/ai-news#267): .github/workflows/monitor.yml
// is read from the file, and the lines of its on block (comment and empty lines left out) are
// asserted: three starts an hour at minutes 13, 33 and 53, and no trigger other than the schedule and
// the manual start. Each part is first asserted to be there, so a missing block fails. Nothing here
// sends a request or starts a workflow.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const WORKFLOW = fileURLToPath(new URL('../../.github/workflows/monitor.yml', import.meta.url));

// The lines between the line on: and the next line that starts with a character other than a space,
// comment and empty lines left out.
function onBlock() {
  const lines = readFileSync(WORKFLOW, 'utf8').split('\n');
  const start = lines.indexOf('on:');
  assert.ok(start >= 0, 'no line on: in monitor.yml');
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => line !== '' && !line.startsWith(' '));
  const block = (end < 0 ? rest : rest.slice(0, end)).filter((line) => line.trim() !== '' && !line.trim().startsWith('#'));
  assert.ok(block.length > 0, 'the on block of monitor.yml is empty');
  return block;
}

test('T1 three starts an hour: the schedule holds exactly the minutes 13, 33 and 53, in this order', () => {
  const block = onBlock();
  const at = block.indexOf('  schedule:');
  assert.ok(at >= 0, 'no schedule: under on:');
  const after = block.slice(at + 1);
  const end = after.findIndex((line) => !line.startsWith('   '));
  const entries = end < 0 ? after : after.slice(0, end);
  assert.deepEqual(entries, ["    - cron: '13 * * * *'", "    - cron: '33 * * * *'", "    - cron: '53 * * * *'"]);
});

test('T2 no other trigger: the keys of the on block are exactly schedule: and workflow_dispatch:', () => {
  const keys = onBlock().filter((line) => /^ {2}\S/.test(line)).map((line) => line.trim());
  assert.deepEqual(keys, ['schedule:', 'workflow_dispatch:']);
});
