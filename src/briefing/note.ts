// The not-out-yet rule of the Briefing tab (priitkustala/ai-news#214, AC-4, W-56): the note shows when no
// edition is published, or when the newest published one is dated before today's date in TIME_ZONE of src/settings.ts,
// where an edition is published at PUBLISH_TIME (priitkustala/ai-news#304, the added scope of 2026-12-25 on no
// hardcoded values). The edition's own date is never moved by the phone's clock (AC-3).
import { TIME_ZONE } from '../settings.js';

const EDITION_DATE = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });

export const NOT_OUT_YET = "Today's edition is not out yet.";

// edition_date is YYYY-MM-DD, as the en-CA format writes the date in TIME_ZONE, so the strings compare as dates.
export function showsNote(edition: { date: string } | null, now: Date): boolean {
  return edition === null || edition.date < EDITION_DATE.format(now);
}
