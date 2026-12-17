// The sender of the push of a critical alert (priitkustala/ai-news-frontend#60, MON-4). It reads the
// message monitor/push.mjs wrote, the owner's push subscription (PUSH_SUBSCRIPTION, one line of JSON)
// and the private half of the signing key (PUSH_VAPID_PRIVATE_KEY, base64url; the public half is
// derived from it), and sends the message once, in the form the push sender of ai-news-backend uses:
// web-push's generateRequestDetails builds the request (the payload encrypted as aes128gcm, the VAPID
// signature in the authorization header) and fetch sends it, with a limit of ten seconds and no
// retry, so a lost push is preferred to a second one. It prints the title of a sent message or the
// cause of a failure, never the push address, its host, a key or a part of them: they are the
// owner's personal data or a secret, and the logs of this public repository are readable by anyone.
//
// node monitor/send-push.mjs <message file>
import { createECDH } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import webpush from 'web-push';
import { readJson } from './alert.mjs';

const SUBJECT = 'https://github.com/priitkustala/ai-news-frontend';
const TTL_SECONDS = 86_400;
const SEND_TIMEOUT_MS = 10_000;
const BASE64URL = /^[A-Za-z0-9_-]+$/;

// The fields of a subscription, each required, in the order they are checked.
const SUBSCRIPTION_FIELDS = [
  ['endpoint', (document) => document.endpoint],
  ['keys.p256dh', (document) => document.keys?.p256dh],
  ['keys.auth', (document) => document.keys?.auth],
];

// The message file: a title and a body, both required.
export function readMessage(file) {
  const document = readJson(file, 'message');
  for (const field of ['title', 'body']) {
    if (typeof document?.[field] !== 'string' || document[field] === '') throw new Error(`message has no ${field}`);
  }
  return { title: document.title, body: document.body };
}

function parseSubscription(text) {
  if (text === undefined || text === '') throw new Error('input PUSH_SUBSCRIPTION missing or not JSON');
  try {
    return JSON.parse(text);
  } catch {
    // The message of a failed parse quotes the text, which is the owner's push address: only the
    // input's name is kept, by design.
    throw new Error('input PUSH_SUBSCRIPTION missing or not JSON');
  }
}

// The subscription: an endpoint that is an http or https address, keys.p256dh and keys.auth; each
// missing field is refused by its name.
export function readSubscription(text) {
  const document = parseSubscription(text);
  if (document === null || typeof document !== 'object') throw new Error('input PUSH_SUBSCRIPTION is not an object');
  const missing = SUBSCRIPTION_FIELDS.find(([, read]) => typeof read(document) !== 'string' || read(document) === '');
  if (missing !== undefined) throw new Error(`input PUSH_SUBSCRIPTION has no ${missing[0]}`);
  const protocol = URL.canParse(document.endpoint) ? new URL(document.endpoint).protocol : null;
  if (protocol !== 'https:' && protocol !== 'http:') throw new Error('input PUSH_SUBSCRIPTION endpoint is not an address');
  return { endpoint: document.endpoint, keys: { p256dh: document.keys.p256dh, auth: document.keys.auth } };
}

// The signing pair of the curve P-256 from its private half alone, so that one secret is enough.
export function readSigningKeys(text) {
  if (text === undefined || text === '') throw new Error('input PUSH_VAPID_PRIVATE_KEY missing');
  const raw = Buffer.from(text, 'base64url');
  if (!BASE64URL.test(text) || raw.length !== 32) throw new Error('input PUSH_VAPID_PRIVATE_KEY is not a base64url key of 32 bytes');
  const curve = createECDH('prime256v1');
  try {
    curve.setPrivateKey(raw);
  } catch (error) {
    throw new Error(`input PUSH_VAPID_PRIVATE_KEY is not a key of the curve P-256 (${error.message})`, { cause: error });
  }
  return { publicKey: curve.getPublicKey('base64url'), privateKey: text };
}

function requestOf(message, subscription, keys) {
  try {
    return webpush.generateRequestDetails(subscription, JSON.stringify(message), {
      vapidDetails: { subject: SUBJECT, publicKey: keys.publicKey, privateKey: keys.privateKey },
      TTL: TTL_SECONDS,
    });
  } catch (error) {
    throw new Error(`request not built: ${error.message}`, { cause: error });
  }
}

// One request, no retry.
async function send(details) {
  let response;
  try {
    response = await fetch(details.endpoint, {
      method: details.method,
      headers: details.headers,
      body: new Uint8Array(details.body),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
  } catch (error) {
    // The cause of a failed fetch can name the host of the push address: only its error code or
    // name is kept, by design.
    throw new Error(`the push service was not reached (${error.cause?.code ?? error.name})`);
  }
  await response.body?.cancel();
  if (!response.ok) throw new Error(`the push service answered ${response.status}`);
}

async function run(argv, env) {
  if (argv.length !== 1 || argv[0] === '') throw new Error('argument missing: <message file>');
  const message = readMessage(argv[0]);
  const subscription = readSubscription(env.PUSH_SUBSCRIPTION);
  const keys = readSigningKeys(env.PUSH_VAPID_PRIVATE_KEY);
  await send(requestOf(message, subscription, keys));
  console.log(`push sent: ${message.title}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await run(process.argv.slice(2), process.env);
  } catch (error) {
    console.error(`push not sent: ${error.message}`);
    process.exitCode = 1;
  }
}
