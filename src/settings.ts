// The settings the editor page and the Briefing tab read (priitkustala/ai-news#304, the added scope of 2026-12-25 on
// no hardcoded values; Decisions rows 2321, 2322 and 2345), the one place they read them from. The four settings of the
// debrief day come with the build (src/config, from config.js of scripts/build.mjs), never from the database: no
// visitor reads the settings row, so the app keeps this copy, and the scenario 304-CFG-3 keeps it equal to the row.
// The two parameters below are the app's own, each with its reason. The limit of src/marks.ts is not here: that module
// and src/editor/words.ts are loaded by test/marks.test.mjs without a page, where src/config cannot be read.
import { editionConfig } from './config/index.js';

const edition = editionConfig();

// The hour (HH:MM:SS) at which an approved edition of a date is out, in time_zone.
export const PUBLISH_TIME = edition.publish_time;
// The hour (HH:MM:SS) at which a draft of a date nobody approved is out with its drafted content, in time_zone.
export const DRAFT_TIME = edition.draft_time;
// The zone of the date of an edition and of both hours.
export const TIME_ZONE = edition.time_zone;
// The words a reader sees of one edition at most (the rule approve_edition counts by).
export const WORD_LIMIT = edition.word_limit;

// The day list shows the next date: the one date the daily job drafts.
export const EDITOR_DAYS_AHEAD = 1;
// The day list shows three days before today: the editions an owner may still correct after they are out.
export const EDITOR_DAYS_BEFORE = 3;
