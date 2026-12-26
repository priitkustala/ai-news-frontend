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
