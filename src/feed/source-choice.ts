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

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// The kept value as a set of names. A value that is not an array of strings is refused, its cause
// logged, and reads as no source off, so that the feed shows every source.
function parse(text: string): Set<string> {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    console.error(`source choice refused: ${KEY} is not JSON:`, message(error));
    return new Set();
  }
  if (!Array.isArray(value) || !value.every((name) => typeof name === 'string')) {
    console.error(`source choice refused: ${KEY} is not an array of source names`);
    return new Set();
  }
  return new Set(value);
}

function load(): Set<string> {
  let text: string | null;
  try {
    text = localStorage.getItem(KEY);
  } catch (error) {
    console.error('source choice could not be read:', message(error));
    return new Set();
  }
  return text === null ? new Set() : parse(text);
}

// The switched-off source names of the page: read from storage the first time, kept for the page.
export function readSourcesOff(): Set<string> {
  current ??= load();
  return new Set(current);
}

// Sets the switched-off source names for the page and keeps them on the phone. A refused or full
// storage logs its cause and shows no error; the choice stays for the open page.
export function writeSourcesOff(off: ReadonlySet<string>): void {
  current = new Set(off);
  try {
    localStorage.setItem(KEY, JSON.stringify([...current].sort()));
  } catch (error) {
    console.error('source choice could not be kept:', message(error));
  }
}

// Whether the source of this name is switched off.
export function isSourceOff(sourceName: string): boolean {
  current ??= load();
  return current.has(sourceName);
}
