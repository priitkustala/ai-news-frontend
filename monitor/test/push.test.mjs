// Tests of the push of a critical alert (priitkustala/ai-news-frontend#60, MON-4): the real scripts
// monitor/alert.mjs, monitor/push.mjs and monitor/send-push.mjs run as child processes with node and
// an explicit environment, on the fixture files of monitor/test/alert-fixtures/ (all made up). The
// sender only ever reaches a server of this test process on 127.0.0.1; every key is made here, in
// memory, and thrown away. Each test works in a fresh folder under monitor/test, removed at its end.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createECDH, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ece from 'http_ece';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ALERT = fileURLToPath(new URL('../alert.mjs', import.meta.url));
const PUSH = fileURLToPath(new URL('../push.mjs', import.meta.url));
const SEND = fileURLToPath(new URL('../send-push.mjs', import.meta.url));
const FIXTURES = join(HERE, 'alert-fixtures');
const RUN = 'https://github.com/priitkustala/ai-news-frontend/actions/runs/900060';
const SUBJECT = 'https://github.com/priitkustala/ai-news-frontend';
const MESSAGE = {
  title: 'client-site FAIL',
  body: 'Since 2026-11-24 09:23 UTC. Report: https://github.com/priitkustala/ai-news-frontend/issues/12',
};

function fixture(name) {
  return join(FIXTURES, name);
}

// Runs the test body with a fresh folder under monitor/test and removes it afterwards.
async function withFolder(body) {
  const folder = mkdtempSync(join(HERE, '.push-test-'));
  try {
    return await body(folder);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

// A new empty folder inside the test folder.
function folderIn(root, name) {
  const folder = join(root, name);
  mkdirSync(folder);
  return folder;
}

// Runs one script with node, no shell, and only PATH and the given variables in its environment.
function runNode(script, args, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script, ...args], { env: { PATH: process.env.PATH, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => (stdout += chunk));
    child.stderr.on('data', (chunk) => (stderr += chunk));
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

function runPush({ previous, open, out }) {
  return runNode(PUSH, ['--previous', previous, '--open', open, '--run', RUN, '--out', out]);
}

// The message push.mjs wrote into the out folder, or null when it wrote none.
function pushOf(out) {
  const file = join(out, 'push.json');
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
}

// One check as the workflow runs it: alert.mjs on the results with no open report, then push.mjs with
// the same previous folder, the open reports after the check and the same out folder.
async function check({ results, previous, open = 'open-none.json', out, context }) {
  const alert = await runNode(ALERT, [
    '--results', fixture(results),
    '--previous', previous,
    '--open', fixture('open-none.json'),
    '--context', context,
    '--out', out,
  ]);
  assert.equal(alert.code, 0, `alert.mjs failed: ${alert.stderr}`);
  const push = await runPush({ previous, open: fixture(open), out });
  return { ...push, message: pushOf(out) };
}

// The minutes of a state start time as push.mjs writes them: 2026-11-24T09:23:00Z gives 2026-11-24 09:23.
function minutes(time) {
  assert.match(time, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  return `${time.slice(0, 10)} ${time.slice(11, 16)}`;
}

function stateOf(out) {
  return JSON.parse(readFileSync(join(out, 'state.json'), 'utf8'));
}

test('N1 a critical rule that fires writes one push: the second client-site failure names the probe, the start time and the open report', () =>
  withFolder(async (root) => {
    const out = folderIn(root, 'out');
    const result = await check({ results: 'results-client-site-fail.txt', previous: fixture('previous-client-site-1'), open: 'open-client-site-outage.json', out, context: fixture('context') });
    assert.equal(result.stderr, '');
    assert.equal(result.code, 0);
    assert.equal(result.stdout, 'push written: yes (client-site FAIL)\n');
    assert.deepEqual(result.message, MESSAGE);
  }));

test('N2 a check that fires warning rules only writes no push: a first client-site, feed-read or ingestion failure', () =>
  withFolder(async (root) => {
    const fixtures = ['results-client-site-fail.txt', 'results-feed-read-fail.txt', 'results-ingestion-fail.txt'];
    for (const [index, results] of fixtures.entries()) {
      const previous = folderIn(root, `previous-${index}`);
      const out = folderIn(root, `out-${index}`);
      const result = await check({ results, previous, out, context: fixture('context') });
      assert.equal(result.stderr, '', results);
      assert.equal(result.code, 0, results);
      assert.equal(result.stdout, 'push written: no\n', results);
      assert.equal(result.message, null, results);
      assert.ok(existsSync(join(out, 'report-title.txt')), `${results}: no warning rule fired`);
    }
  }));

test('N3 a green check writes no push: five passes', () =>
  withFolder(async (root) => {
    const out = folderIn(root, 'out');
    const result = await check({ results: 'results-green.txt', previous: folderIn(root, 'previous'), out, context: fixture('context') });
    assert.equal(result.stderr, '');
    assert.equal(result.code, 0);
    assert.equal(result.stdout, 'push written: no\n');
    assert.equal(result.message, null);
  }));

test('N4 two failed checks of the same critical rule write one push, and a new run of failures writes the next: push, none, none, push', () =>
  withFolder(async (root) => {
    const steps = ['results-data-interface-fail.txt', 'results-data-interface-fail.txt', 'results-green.txt', 'results-data-interface-fail.txt'];
    const pushed = [];
    let previous = folderIn(root, 'first-previous');
    for (const [index, results] of steps.entries()) {
      const out = folderIn(root, `out-${index}`);
      const result = await check({ results, previous, out, context: fixture('context') });
      assert.equal(result.stderr, '', `check ${index + 1}`);
      assert.equal(result.code, 0, `check ${index + 1}`);
      const since = stateOf(out).since['data-interface'];
      if (result.message === null) {
        assert.equal(result.stdout, 'push written: no\n', `check ${index + 1}`);
      } else {
        assert.equal(result.stdout, 'push written: yes (data-interface FAIL)\n', `check ${index + 1}`);
        assert.deepEqual(result.message, { title: 'data-interface FAIL', body: `Since ${minutes(since)} UTC. Report: ${RUN}` }, `check ${index + 1}`);
      }
      pushed.push(result.message !== null);
      previous = out;
    }
    assert.deepEqual(pushed, [true, false, false, true]);
  }));

test('N5 several critical rules in one check write one push with the address of the run when no report is open', () =>
  withFolder(async (root) => {
    const out = folderIn(root, 'out');
    const result = await check({ results: 'results-wrong-data-address.txt', previous: folderIn(root, 'previous'), out, context: fixture('context') });
    assert.equal(result.stderr, '');
    assert.equal(result.code, 0);
    assert.equal(result.stdout, 'push written: yes (data-interface not-paused FAIL)\n');
    const state = stateOf(out);
    const earliest = [state.since['data-interface'], state.since['not-paused']].sort()[0];
    assert.deepEqual(result.message, { title: 'data-interface not-paused FAIL', body: `Since ${minutes(earliest)} UTC. Report: ${RUN}` });
    assert.ok(result.message.body.endsWith(RUN));
  }));

test('N6 a missing or a faulty state of this check ends with exit code 1, names the cause on stderr and writes no push.json', () =>
  withFolder(async (root) => {
    const previous = folderIn(root, 'previous');
    const missing = folderIn(root, 'missing');
    const none = await runPush({ previous, open: fixture('open-none.json'), out: missing });
    assert.equal(none.code, 1);
    assert.equal(none.stdout, '');
    assert.equal(none.stderr, `push: state of this check unreadable: ENOENT: no such file or directory, open '${join(missing, 'state.json')}'\n`);
    assert.equal(pushOf(missing), null);
    const faulty = folderIn(root, 'faulty');
    writeFileSync(join(faulty, 'state.json'), '{}\n');
    const empty = await runPush({ previous, open: fixture('open-none.json'), out: faulty });
    assert.equal(empty.code, 1);
    assert.equal(empty.stdout, '');
    assert.equal(empty.stderr, 'push: state of this check not valid (no counts)\n');
    assert.equal(pushOf(faulty), null);
  }));

test('N7 a check whose count did not move since the previous one writes no second push', () =>
  withFolder(async (root) => {
    const out = folderIn(root, 'out');
    const first = await check({ results: 'results-data-interface-fail.txt', previous: folderIn(root, 'previous'), out, context: fixture('context') });
    assert.equal(first.stdout, 'push written: yes (data-interface FAIL)\n');
    assert.ok(first.message !== null, 'the first failure wrote no push');
    rmSync(join(out, 'push.json'));
    const again = await runPush({ previous: out, open: fixture('open-none.json'), out });
    assert.equal(again.stderr, '');
    assert.equal(again.code, 0);
    assert.equal(again.stdout, 'push written: no\n');
    assert.equal(pushOf(out), null);
  }));

// A push service of this test on 127.0.0.1: it answers every request with the given status and keeps
// what it got.
async function withPushService(status, body) {
  const requests = [];
  const server = createServer((request, response) => {
    const chunks = [];
    request.on('data', (chunk) => chunks.push(chunk));
    request.on('end', () => {
      requests.push({ method: request.method, url: request.url, headers: request.headers, body: Buffer.concat(chunks) });
      response.writeHead(status);
      response.end();
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    return await body({ port: server.address().port, requests });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

// Throwaway keys: the phone pair and its 16-byte secret, a signing pair of the same curve, and the
// subscription of the phone at a fresh path of the test service.
function throwawayKeys(port) {
  const phone = createECDH('prime256v1');
  phone.generateKeys();
  const signing = createECDH('prime256v1');
  signing.generateKeys();
  const raw = signing.getPrivateKey();
  const path = `/push/${randomBytes(12).toString('hex')}`;
  const host = `127.0.0.1:${port}`;
  const endpoint = `http://${host}${path}`;
  return {
    phone,
    auth: randomBytes(16).toString('base64url'),
    p256dh: phone.getPublicKey('base64url'),
    signingPublic: signing.getPublicKey('base64url'),
    signingPrivate: Buffer.concat([Buffer.alloc(32 - raw.length), raw]).toString('base64url'),
    endpoint,
    host,
    path,
  };
}

function subscriptionOf(keys) {
  return JSON.stringify({ endpoint: keys.endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } });
}

// No output holds the endpoint, its host with the port, its path, a phone key or the private signing key.
function assertNothingPrinted(result, keys) {
  const values = [keys.endpoint, keys.host, keys.path, keys.p256dh, keys.auth, keys.signingPrivate];
  for (const value of values) {
    assert.ok(typeof value === 'string' && value.length > 0, 'an empty value proves nothing');
    assert.ok(!result.stdout.includes(value), 'stdout holds a sensitive value');
    assert.ok(!result.stderr.includes(value), 'stderr holds a sensitive value');
  }
}

function writeMessage(root) {
  const file = join(root, 'push.json');
  writeFileSync(file, `${JSON.stringify(MESSAGE, null, 2)}\n`);
  return file;
}

test('S1 one encrypted and signed request that the phone can read: one POST, aes128gcm, a vapid signature, the message inside', () =>
  withFolder((root) =>
    withPushService(201, async ({ port, requests }) => {
      const keys = throwawayKeys(port);
      const result = await runNode(SEND, [writeMessage(root)], { PUSH_SUBSCRIPTION: subscriptionOf(keys), PUSH_VAPID_PRIVATE_KEY: keys.signingPrivate });
      assert.equal(result.stderr, '');
      assert.equal(result.code, 0);
      assert.equal(result.stdout, 'push sent: client-site FAIL\n');
      assert.equal(requests.length, 1);
      const [request] = requests;
      assert.equal(request.method, 'POST');
      assert.equal(request.url, keys.path);
      assert.equal(request.headers['content-encoding'], 'aes128gcm');
      assert.equal(request.headers.ttl, '86400');
      const authorization = /^vapid t=([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+), k=([A-Za-z0-9_-]+)$/.exec(request.headers.authorization ?? '');
      assert.ok(authorization !== null, 'no authorization header of the vapid form');
      assert.equal(authorization[4], keys.signingPublic);
      const claims = JSON.parse(Buffer.from(authorization[2], 'base64url').toString('utf8'));
      assert.equal(claims.aud, `http://${keys.host}`);
      assert.equal(claims.sub, SUBJECT);
      const plain = ece.decrypt(request.body, { version: 'aes128gcm', privateKey: keys.phone, authSecret: keys.auth });
      assert.deepEqual(JSON.parse(plain.toString('utf8')), MESSAGE);
      assertNothingPrinted(result, keys);
    }),
  ));

test('S2 a refusal: the push service answers 410, the send ends with exit code 1 and is not tried again', () =>
  withFolder((root) =>
    withPushService(410, async ({ port, requests }) => {
      const keys = throwawayKeys(port);
      const result = await runNode(SEND, [writeMessage(root)], { PUSH_SUBSCRIPTION: subscriptionOf(keys), PUSH_VAPID_PRIVATE_KEY: keys.signingPrivate });
      assert.equal(result.code, 1);
      assert.equal(result.stdout, '');
      assert.equal(result.stderr, 'push not sent: the push service answered 410\n');
      assert.equal(requests.length, 1);
      assertNothingPrinted(result, keys);
    }),
  ));

test('S3 a missing or faulty input is refused by its name, with no request', () =>
  withFolder((root) =>
    withPushService(201, async ({ port, requests }) => {
      const keys = throwawayKeys(port);
      const message = writeMessage(root);
      const noAuth = JSON.stringify({ endpoint: keys.endpoint, keys: { p256dh: keys.p256dh } });
      const cases = [
        [{ PUSH_VAPID_PRIVATE_KEY: keys.signingPrivate }, 'push not sent: input PUSH_SUBSCRIPTION missing or not JSON\n'],
        [{ PUSH_SUBSCRIPTION: keys.endpoint, PUSH_VAPID_PRIVATE_KEY: keys.signingPrivate }, 'push not sent: input PUSH_SUBSCRIPTION missing or not JSON\n'],
        [{ PUSH_SUBSCRIPTION: noAuth, PUSH_VAPID_PRIVATE_KEY: keys.signingPrivate }, 'push not sent: input PUSH_SUBSCRIPTION has no keys.auth\n'],
        [{ PUSH_SUBSCRIPTION: subscriptionOf(keys) }, 'push not sent: input PUSH_VAPID_PRIVATE_KEY missing\n'],
        [{ PUSH_SUBSCRIPTION: subscriptionOf(keys), PUSH_VAPID_PRIVATE_KEY: keys.signingPrivate.slice(0, 20) }, 'push not sent: input PUSH_VAPID_PRIVATE_KEY is not a base64url key of 32 bytes\n'],
      ];
      for (const [env, expected] of cases) {
        const result = await runNode(SEND, [message], env);
        assert.equal(result.code, 1, expected);
        assert.equal(result.stdout, '', expected);
        assert.equal(result.stderr, expected);
        assertNothingPrinted(result, keys);
      }
      assert.equal(requests.length, 0);
    }),
  ));
