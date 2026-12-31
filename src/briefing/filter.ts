// The source filter of the Briefing tab (priitkustala/ai-news#305, DDB-5): the stories of the edition already read
// whose source the reader has not switched off in the Sources list of the Feed tab (SFB-1), in edition order, and the
// count of the switched-off sources of the kept choice for the note of DD-24. The choice is read only through
// ../feed/source-choice.ts, which logs a choice it cannot read with its cause and then reads it as no source off, so
// every story shows. No read of the data interface: the filter works on the stories given.
import { isSourceOff, readSourcesOff } from '../feed/source-choice.js';

// The stories whose source is not switched off, in the order given.
export function shownStories<T extends { source_name: string }>(stories: readonly T[]): T[] {
  return stories.filter((story) => !isSourceOff(story.source_name));
}

// The count of the switched-off sources of the kept choice, those of no story of the edition included.
export function sourcesOffCount(): number {
  return readSourcesOff().size;
}
