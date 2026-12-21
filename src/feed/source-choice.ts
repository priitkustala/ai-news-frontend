// The source choice of priitkustala/ai-news#299 (SFB-1): the set of switched-off sources, by the
// source_name their stories show (A-4), kept on the phone in localStorage under ai-news-sources-off as
// a JSON array of names, for a reader signed in or not; nothing is stored on an account, and sign-in
// and sign-out leave it (A-2: clearOffline of src/offline does not touch it). This module is the one
// reader and writer of that key: the Sources list (./source-filter.ts) and SFB-2 (priitkustala/ai-news#300)
// and DDB-5 (priitkustala/ai-news#305) read the choice only through it. A refused or full storage keeps
// the choice for the open page.

const KEY = 'ai-news-sources-off';

// The page's choice, read from storage once, on the first use.
let current: Set<string> | null = null;

// The one guard of this module's storage calls: a refused read or write, or a kept value the reader
// refuses, logs its cause with its message, shows no error and gives fallback.
function guarded<T>(what: string, work: () => T, fallback: T): T {
  try {
    return work();
  } catch (error) {
    console.error(`source choice ${what}:`, error instanceof Error ? error.message : String(error));
    return fallback;
  }
}

// The kept text as a set of names: no text is no source off; a text that is not a JSON array of
// strings is refused with an error that names the key.
function sourceNames(text: string | null): Set<string> {
  if (text === null) return new Set();
  const value: unknown = JSON.parse(text);
  if (!Array.isArray(value) || !value.every((name) => typeof name === 'string')) {
    throw new Error(`${KEY} is not an array of source names`);
  }
  return new Set(value);
}

// The page's choice: read from storage the first time, kept for the page. A refused read or value
// reads as no source off, so that the feed shows every source.
function choice(): Set<string> {
  current ??= guarded('could not be read', () => sourceNames(localStorage.getItem(KEY)), new Set<string>());
  return current;
}

// The switched-off source names of the page, as a copy the caller may change.
export function readSourcesOff(): Set<string> {
  return new Set(choice());
}

// Sets the switched-off source names for the page and keeps them on the phone; the choice stays for
// the open page when the storage refuses it.
export function writeSourcesOff(off: ReadonlySet<string>): void {
  current = new Set(off);
  const text = JSON.stringify([...current].sort());
  guarded('could not be kept', () => localStorage.setItem(KEY, text), undefined);
}

// Whether the source of this name is switched off.
export function isSourceOff(sourceName: string): boolean {
  return choice().has(sourceName);
}
