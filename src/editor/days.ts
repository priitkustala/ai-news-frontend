// The day list of the editor page (priitkustala/ai-news#303, mockup 01): the next date, today and the three days
// before, by the Europe/Tallinn date, each with the state of its edition against the 07:00 Europe/Tallinn publish time
// of its date (12:00 for a draft nobody approved, priitkustala/ai-news#304 added scope, Decisions row 2125) and, for a
// date with an edition, its words against the limit (./words.ts).
import { el } from '../dom.js';
import type { EditorEdition } from './data.js';
import { editionWords, WORD_LIMIT } from './words.js';

const ZONE = 'Europe/Tallinn';
const DAY = 24 * 60 * 60 * 1000;

export type DayState = 'No draft yet' | 'No edition' | 'Draft' | 'Not approved' | 'Approved, out at 07:00' | 'Published';

// The Tallinn date of an instant, as YYYY-MM-DD.
export function tallinnDate(instant: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(instant));
}

// A date moved by days, as YYYY-MM-DD.
function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T12:00:00Z`) + days * DAY).toISOString().slice(0, 10);
}

// The dates of the day list at an instant: the next date first, then today and the three days before.
export function editorDates(instant: number): string[] {
  const today = tallinnDate(instant);
  return [1, 0, -1, -2, -3].map((days) => addDays(today, days));
}

// The Tallinn wall clock of an instant, read as if it were UTC (epoch milliseconds).
function wallClock(instant: number): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(instant))
      .map((part) => [part.type, part.value]),
  );
  return Date.parse(`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}Z`);
}

// The instant of 07:00 Europe/Tallinn of a date, when an approved edition of that date is out.
export function outMoment(date: string): number {
  const guess = Date.parse(`${date}T07:00:00Z`);
  return guess - (wallClock(guess) - guess);
}

// The instant of 12:00 Europe/Tallinn of a date, when a draft of that date nobody approved is out with its drafted
// content (priitkustala/ai-news#304 added scope, Decisions row 2125, point 1).
export function noonMoment(date: string): number {
  const guess = Date.parse(`${date}T12:00:00Z`);
  return guess - (wallClock(guess) - guess);
}

// The state of a draft: Draft before 07:00 of its date, Not approved from 07:00 to 12:00, Published from 12:00.
function draftState(date: string, now: number): DayState {
  if (now >= noonMoment(date)) return 'Published';
  return now >= outMoment(date) ? 'Not approved' : 'Draft';
}

// The state of a date: no edition (the next date is the one the job drafts), a draft (draftState), or its approved
// edition before or after 07:00.
export function dayState(date: string, edition: EditorEdition | undefined, next: string, now: number): DayState {
  if (!edition) return date === next ? 'No draft yet' : 'No edition';
  if (edition.status === 'draft') return draftState(date, now);
  return now >= outMoment(date) ? 'Published' : 'Approved, out at 07:00';
}

// A date as the editor's headings show it: Wednesday 23 December 2026.
export function longDate(date: string): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    .format(new Date(`${date}T12:00:00Z`))
    .replace(',', '');
}

// The pill class of each state (the v1 values of mockup 01, src/styles.css).
const PILL: Record<DayState, string> = {
  'No draft yet': 'editor-pill-empty',
  'No edition': 'editor-pill-empty',
  Draft: 'editor-pill-draft',
  'Not approved': 'editor-pill-missed',
  'Approved, out at 07:00': 'editor-pill-approved',
  Published: 'editor-pill-published',
};

function dayRow(date: string, state: DayState, edition: EditorEdition | undefined, open: (date: string) => void): HTMLElement {
  const words = edition ? [el('span', { class: 'block text-[13px] text-muted-foreground', 'data-testid': 'editor-day-words' }, `${editionWords(edition)} of ${WORD_LIMIT} words`)] : [];
  const row = el(
    'button',
    { type: 'button', class: 'editor-day', 'data-testid': 'editor-day', 'data-date': date },
    el('span', { class: 'block text-[17px] font-bold' }, longDate(date)),
    el('span', { class: 'block' }, el('span', { class: `editor-pill ${PILL[state]}`, 'data-testid': 'editor-day-state' }, state)),
    ...words,
  );
  row.addEventListener('click', () => open(date));
  return row;
}

// The day list; open shows the edition editor of a date.
export function dayList(editions: EditorEdition[], dates: string[], now: number, open: (date: string) => void): HTMLElement {
  const next = dates[0];
  const rows = dates.map((date) => {
    const edition = editions.find((candidate) => candidate.date === date);
    return dayRow(date, dayState(date, edition, next, now), edition, open);
  });
  return el('section', { class: 'flex flex-col', 'data-testid': 'editor-days' }, ...rows);
}
