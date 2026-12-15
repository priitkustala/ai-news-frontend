// The client configuration (priitkustala/ai-news#43, S-05 plan step 4): the only place the
// client reads its build-time binding. scripts/build.mjs writes config.js with the local
// interface address and the local publishable key from .env.local; this module takes those
// two values and nothing else, and refuses a key that is not a publishable key, so a secret
// key never reaches the Supabase client even if a build were to write one. The key analytics,
// the Firebase web configuration (priitkustala/ai-news#260), is optional: only a build the owner
// configured with FIREBASE_WEB_CONFIG carries it and sends page views, so absent is null.
import type { FirebaseOptions } from 'firebase/app';

export interface ClientConfig {
  readonly supabaseUrl: string;
  readonly publishableKey: string;
  readonly analytics: FirebaseOptions | null;
}

// The binding of config.js with its optional key, unchecked like the two of src/globals.d.ts.
type Binding = NonNullable<Window['AI_NEWS_CONFIG']> & { analytics?: unknown };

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
