// The frontend-only parameters (priitkustala/ai-news#304, the added scope of 2026-12-25 on no hardcoded values;
// settlement 297 section 5.1; Decisions row 2321): the values that rule the app alone and that no backend copy holds,
// each named once here. This module imports nothing and reads no window, document or configuration, so a module
// loaded without a page (src/marks.ts in test/marks.test.mjs) reads it as src/settings.ts does.

// The characters of one text field read for marks at most; a longer text is shown whole as plain text.
export const MARKS_PLAIN_LIMIT = 20_000;
// The days after today in the day list of the editor: the next date, the one date the daily job drafts.
export const EDITOR_DAYS_AHEAD = 1;
// The days before today in the day list of the editor: the editions an owner may still correct after they are out.
export const EDITOR_DAYS_BEFORE = 3;

// The shown names of the categories of the v1 design (design/ai-news-app/v1, Colours and contrast pairs), by category
// id, read by the Briefing tab and the editor; a category this list does not know shows its id.
export const CATEGORY_NAMES: Readonly<Record<string, string>> = {
  releases: 'Model and product releases',
  research: 'Research',
  policy: 'Regulation and policy',
  business: 'Business and developer tools',
  other: 'Other',
};
// The title size of the first story shown on the Briefing tab, the lead place (priitkustala/ai-news#305), whole for the class scan.
export const LEAD_TITLE_SIZE = 'text-[22px]';
// The title size of every other story shown on the Briefing tab (priitkustala/ai-news#305), whole for the class scan.
export const STORY_TITLE_SIZE = 'text-[17px]';
// The note of DD-24 when the source of every story of the edition is switched off, for the count of sources off (#305).
export const SOURCES_OFF_NOTE = (count: number): string =>
  `Every story of this edition is from a source you switched off (${count} ${count === 1 ? 'source' : 'sources'} off). Use Sources on the Feed tab to switch them on again.`;
// The line under the app name in the app bar (priitkustala/ai-news-frontend#86).
export const TAGLINE = 'Your 30 second digest for every important AI news';
// The date the daily job drafts, EDITOR_DAYS_AHEAD days after today, as the editor's sentences name it.
const DRAFTED_DATE = EDITOR_DAYS_AHEAD === 1 ? 'the next date' : `the date ${EDITOR_DAYS_AHEAD} days ahead`;
// What the daily job does, as the editor says it for a date with no edition yet (the state line and the empty text).
export const DRAFT_JOB_TEXT = `The daily job makes one attempt a day to draft ${DRAFTED_DATE}.`;
// Which date the daily job drafts, as the editor says it for any other date with no edition.
export const DRAFTED_DATE_TEXT = `Only ${DRAFTED_DATE} is drafted.`;
