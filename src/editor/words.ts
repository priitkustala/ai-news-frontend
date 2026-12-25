// The word count of an edition (priitkustala/ai-news#303, assumption A-2 of the item; the rule of DDB-1 that
// approve_edition counts by): the runs of non-space characters of every ticker line and of each story's title and
// What happened, against the limit of 400 words a reader sees. Each text is counted as a reader reads it, by plainText
// of src/marks.ts: its marks are not words (priitkustala/ai-news#304, owner corrections OC-2).
import { plainText } from '../marks.js';
import type { EditorEdition } from './data.js';

export const WORD_LIMIT = 400;

function wordsOf(text: string): number {
  return text.split(/\s+/).filter((word) => word !== '').length;
}

export function editionWords(edition: EditorEdition): number {
  const texts = [...edition.ticker, ...edition.stories.flatMap((story) => [story.title, story.what_happened])];
  return texts.reduce((sum, text) => sum + wordsOf(plainText(text)), 0);
}
