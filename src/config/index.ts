// The client configuration (priitkustala/ai-news#43, S-05 plan step 4): the only place the
// client reads its build-time binding. scripts/build.mjs writes config.js with the local
// interface address and the local publishable key from .env.local; this module takes those
// two values and nothing else, and refuses a key that is not a publishable key, so a secret
// key never reaches the Supabase client even if a build were to write one. The key analytics,
// the Firebase web configuration (priitkustala/ai-news#260), is optional: only a build the owner
// configured with FIREBASE_WEB_CONFIG carries it and sends page views, so absent is null.
// The four settings of the debrief day (priitkustala/ai-news#304, Decisions rows 2321 and 2345: publish_time,
// draft_time, time_zone, word_limit) are required, because the build always writes them; editionConfig reads them on
// first use by src/settings.ts, the one module that hands them on, and refuses a missing or malformed one by name.
import type { FirebaseOptions } from 'firebase/app';

export interface ClientConfig {
  readonly supabaseUrl: string;
  readonly publishableKey: string;
  readonly analytics: FirebaseOptions | null;
}

export interface EditionConfig {
  readonly publish_time: string;
  readonly draft_time: string;
  readonly time_zone: string;
  readonly word_limit: number;
}

// The binding of config.js with its optional key and the four edition keys, unchecked like the two of src/globals.d.ts.
type Binding = NonNullable<Window['AI_NEWS_CONFIG']> & { analytics?: unknown } & { [key in keyof EditionConfig]?: unknown };

function fail(message: string): never {
  throw new Error(`config: ${message}`);
}

function readAnalytics(value: unknown): FirebaseOptions | null {
  if (value === undefined) return null;
  if (typeof value !== 'object' || value === null || Array.isArray(value)) fail('analytics is not an object.');
  return value as FirebaseOptions;
}

function read(): ClientConfig {
  const binding: Binding | undefined = window.AI_NEWS_CONFIG;
  if (!binding) fail('config.js did not set AI_NEWS_CONFIG (run npm run build).');
  const { supabaseUrl, publishableKey, analytics } = binding;
  if (typeof supabaseUrl !== 'string' || !URL.canParse(supabaseUrl)) fail('supabaseUrl is not an address.');
  if (typeof publishableKey !== 'string' || !publishableKey.startsWith('sb_publishable_')) {
    fail('publishableKey is not a publishable key; nothing else may enter the client.');
  }
  return Object.freeze({ supabaseUrl, publishableKey, analytics: readAnalytics(analytics) });
}

export const config: ClientConfig = read();

const TIME = /^([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]$/;

function readTime(name: 'publish_time' | 'draft_time', value: unknown): string {
  if (typeof value !== 'string' || !TIME.test(value)) fail(`${name} is not a time of day as HH:MM:SS.`);
  return value;
}

function readZone(value: unknown): string {
  if (typeof value !== 'string' || value === '') fail('time_zone is not a time zone name.');
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: value });
  } catch (error) {
    throw new Error(`config: time_zone ${value} is not a time zone.`, { cause: error });
  }
  return value;
}

function readLimit(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) fail('word_limit is not a positive whole number.');
  return value;
}

let edition: EditionConfig | undefined;

// The four edition keys of the binding, read once and then kept.
export function editionConfig(): EditionConfig {
  if (edition) return edition;
  const binding: Binding | undefined = window.AI_NEWS_CONFIG;
  if (!binding) fail('config.js did not set AI_NEWS_CONFIG (run npm run build).');
  edition = Object.freeze({
    publish_time: readTime('publish_time', binding.publish_time),
    draft_time: readTime('draft_time', binding.draft_time),
    time_zone: readZone(binding.time_zone),
    word_limit: readLimit(binding.word_limit),
  });
  return edition;
}
