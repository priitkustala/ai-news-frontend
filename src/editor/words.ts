// The word count of an edition (priitkustala/ai-news#303, assumption A-2 of the item; the rule of DDB-1 that
// approve_edition counts by): the runs of non-space characters of every ticker line and of each story's title and
// What happened, against the limit a reader sees, WORD_LIMIT of src/settings.ts, which the day list (./days.ts) shows
// beside the count (priitkustala/ai-news#304, the added scope of 2026-12-25 on no hardcoded values; this module reads
// no setting, so that test/marks.test.mjs loads it without a page). Each text is counted as a reader reads it, by
// plainText of src/marks.ts: its marks are not words (priitkustala/ai-news#304, owner corrections OC-2).
import { plainText } from '../marks.js';
import type { EditorEdition } from './data.js';

function wordsOf(text: string): number {
  return text.split(/\s+/).filter((word) => word !== '').length;
}

export function editionWords(edition: EditorEdition): number {
  const texts = [...edition.ticker, ...edition.stories.flatMap((story) => [story.title, story.what_happened])];
  return texts.reduce((sum, text) => sum + wordsOf(plainText(text)), 0);
}
