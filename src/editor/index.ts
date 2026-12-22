// The editor page of the Daily debrief (priitkustala/ai-news#303, DDB-3), at the address /#editor (A-1), which no
// reader screen links to: the owner, signed in, reads the day list (./days.ts) and opens a date in the edition
// editor (./edition.ts). It reads and writes only through the client src/app.ts passes in, the signed-in session's
// (./data.ts), and reads no source choice of the Feed tab: every story of an edition shows (DD-25). What another
// account or a visitor gets is what the data interface lets them read, which holds no edition.
import type { SupabaseClient } from '@supabase/supabase-js';
import { el, icon } from '../dom.js';
import { readEditions, type EditorEdition } from './data.js';
import { dayList, editorDates, longDate } from './days.js';
import { editionView } from './edition.js';

const BACK = 'M15 5l-7 7 7 7';

function header(title: string, line: string, back?: () => void): HTMLElement {
  const nav = back ? [control(back)] : [];
  return el('header', { class: 'editor-header' }, ...nav, el('h1', { class: 'text-[22px] font-bold leading-tight' }, title), el('p', { class: 'text-[13px] text-muted-foreground' }, line));
}

function control(back: () => void): HTMLElement {
  const button = el('button', { type: 'button', class: 'editor-back', 'data-testid': 'editor-back' }, icon(20, BACK), 'Days');
  button.addEventListener('click', back);
  return button;
}

function failureLine(text: string): HTMLElement {
  return el('p', { role: 'alert', class: 'editor-error', 'data-testid': 'editor-read-error' }, text);
}

// A failed read: one line with its message (./data.ts logs it).
function readFailure(message: string): HTMLElement {
  return failureLine(`The editions could not be read (${message}). Reload the page to try again.`);
}

// What a failed read draws: the line unread when the view was asked with one (the read after a failed reorder or
// removal, whose order it cannot confirm; ./data.ts logs the read's message), else readFailure.
function unreadView(unread: string | undefined): (message: string) => HTMLElement {
  return unread ? () => failureLine(unread) : readFailure;
}

function loading(): HTMLElement {
  return el('p', { class: 'editor-empty', 'data-testid': 'editor-loading' }, 'Loading the editions…');
}

export function editorScreen(client: SupabaseClient): HTMLElement {
  const screen = el('main', { class: 'flex flex-1 flex-col', 'data-testid': 'editor' });
  // Counts the views asked for, so that the answer of a read a newer view has overtaken draws nothing.
  let generation = 0;

  // Reads the editions of the dates, then draws what draw makes of them with the dates and the instant they were
  // read at; a failed read draws what failed makes of its message under the heading.
  async function view(heading: HTMLElement, dates: string[], draw: (editions: EditorEdition[], now: number) => HTMLElement, failed = readFailure): Promise<void> {
    const asked = ++generation;
    screen.replaceChildren(heading, loading());
    const read = await readEditions(client, dates);
    if (asked !== generation) return;
    screen.replaceChildren(heading, read.ok ? draw(read.editions, Date.now()) : failed(read.message));
  }

  function showDays(): void {
    const dates = editorDates(Date.now());
    void view(header('Daily debrief editor', 'The next date, today and the three days before.'), dates, (editions, now) => dayList(editions, dates, now, showDate));
  }

  // The editor of a date; note is the line drawn above it, unread the line shown alone if its read fails.
  function showDate(date: string, note?: string, unread?: string): void {
    const next = editorDates(Date.now())[0];
    const reload = (line?: string, lineUnread?: string): void => showDate(date, line, lineUnread);
    void view(header(longDate(date), 'Edition editor.', showDays), [date], (editions, now) => editionView({ client, date, next, now, edition: editions[0], reload }, note), unreadView(unread));
  }

  showDays();
  return screen;
}
