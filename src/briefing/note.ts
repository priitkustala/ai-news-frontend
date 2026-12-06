// The not-out-yet rule of the Briefing tab (priitkustala/ai-news#214, AC-4, W-56): the note shows when no
// edition is published, or when the newest published one is dated before today's date in Europe/Tallinn, where
// an edition is published at 07:00. The edition's own date is never moved by the phone's clock (AC-3).
const TALLINN_DATE = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Tallinn', year: 'numeric', month: '2-digit', day: '2-digit' });

export const NOT_OUT_YET = "Today's edition is not out yet.";

// edition_date is YYYY-MM-DD, as the en-CA format writes the Tallinn date, so the strings compare as dates.
export function showsNote(edition: { date: string } | null, now: Date): boolean {
  return edition === null || edition.date < TALLINN_DATE.format(now);
}
