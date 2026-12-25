// The Briefing tab of priitkustala/ai-news#214 (ED-2): the newest published Radarnik edition, drawn as the top of
// artboard 01 of the Radarnik discovery without the parts of later items, in the v1 design values
// (design/ai-news-app/v1). From the top: the note Today's edition is not out yet. when it applies (./note.ts), the
// edition date (briefing-date, the app's date format), the ticker (the hint pair #1A1C21 on #EEF2FB, starting with its
// first line, no label), the lead story, then the other stories in edition order, each with the category on the
// metadata line, the title, the source and under the title the parts What happened, Why it matters and Your move in
// that order, each under its heading, a part with no text left out with its heading, beside the owned placeholder
// slot the feed draws (priitkustala/ai-news#304, owner corrections OC-1 and OC-3, Decisions rows 2281 and 2284). The
// ticker lines and the parts are drawn with their marks (src/marks.ts, OC-2: bold, italic, bullet list and link, a
// link in the accent #1F4FD1), every other character as typed. While the first read is open the panel holds the
// loading ring and words (artboard 04). Each selection of the tab reads the edition again (./data.ts): a failure
// draws the Offline banner or the Error state with Retry (artboard 05) above the kept edition. Every text is set as a
// text node, never as markup (B-03).
import type { SupabaseClient } from '@supabase/supabase-js';
import { el } from '../dom.js';
import { CATEGORY_TEXT } from '../feed/index.js';
import { shownDate } from '../feed/format.js';
import { imageSlot } from '../feed/image.js';
import { markedNodes, styleMarks } from '../marks.js';
import { ERROR, errorState, offlineBanner, retryButton, type Mode } from '../offline/index.js';
import { announce } from '../status.js';
import { briefingRead, type BriefingResult, type Edition, type EditionStory } from './data.js';
import { NOT_OUT_YET, showsNote } from './note.js';

export const OFFLINE_BRIEFING = "You're offline. Showing the saved edition.";

// The category names of the v1 design; a category this list does not know yet shows its id, as the feed does
// for a category missing from the categories view.
const CATEGORY_NAMES: Record<string, string> = {
  releases: 'Model and product releases',
  research: 'Research',
  policy: 'Regulation and policy',
  business: 'Business and developer tools',
  other: 'Other',
};

function note(): HTMLElement {
  return el('p', { class: 'mx-4 mt-3 rounded-xl bg-[#F4F5F7] px-3.5 py-3 text-sm text-[#1A1C21]', 'data-testid': 'briefing-note' }, NOT_OUT_YET);
}

function dateLine(date: string): HTMLElement {
  return el('p', { class: 'px-4 pt-3 text-[13px] text-muted-foreground', 'data-testid': 'briefing-date' }, shownDate(date));
}

// A text with its marks drawn, in a div with the attributes given.
function marked(text: string, attributes: Record<string, string>): HTMLElement {
  const box = el('div', attributes, ...markedNodes(text));
  styleMarks(box);
  return box;
}

function ticker(lines: string[]): HTMLElement {
  return el(
    'div',
    { class: 'mx-4 mt-2 mb-1 flex flex-col gap-1 rounded-xl bg-[#EEF2FB] px-3.5 py-2.5 text-sm text-[#1A1C21]', 'data-testid': 'briefing-ticker' },
    ...lines.map((line) => marked(line, { 'data-testid': 'briefing-ticker-line' })),
  );
}

type Part = 'what_happened' | 'why_it_matters' | 'your_move';

const PARTS: [Part, string, string][] = [
  ['what_happened', 'What happened', 'briefing-story-summary'],
  ['why_it_matters', 'Why it matters', 'briefing-story-why'],
  ['your_move', 'Your move', 'briefing-story-move'],
];

// The parts of a story in order, each a heading and its text in column 2; a part with no text has neither.
function parts(item: EditionStory): HTMLElement[] {
  return PARTS.filter(([key]) => item[key].trim() !== '').flatMap(([key, name, testid]) => [
    el('p', { class: 'col-start-2 text-[13px] font-bold text-muted-foreground', 'data-testid': 'briefing-story-heading' }, name),
    marked(item[key], { class: 'col-start-2 text-[15px] leading-[1.45]', 'data-testid': testid }),
  ]);
}

// One story in the compact layout of the feed (artboard 01): the placeholder slot at the left, then the metadata
// line (category, source), the title (the lead's at the screen title size) and the parts.
function story(item: EditionStory, lead: boolean): HTMLElement {
  const slot = imageSlot({ ...item, image_url: null, image_policy: null }, () => undefined);
  slot.classList.add('col-start-1', 'row-start-1', 'row-span-3');
  return el(
    'article',
    {
      class: 'grid min-h-28 grid-cols-[5.5rem_minmax(0,1fr)] content-start gap-x-3 gap-y-1 border-b border-[#E3E5E9] px-4 py-3',
      'data-testid': 'briefing-story',
      'data-position': String(item.position),
    },
    el(
      'p',
      { class: 'col-start-2 text-[13px] text-muted-foreground' },
      el('span', { class: `font-semibold ${CATEGORY_TEXT[item.category] ?? CATEGORY_TEXT.other}`, 'data-testid': 'briefing-story-category' }, CATEGORY_NAMES[item.category] ?? item.category),
      ' · ',
      el('span', { 'data-testid': 'briefing-story-source' }, item.source_name),
    ),
    el('h2', { class: `col-start-2 font-bold leading-[1.3] ${lead ? 'text-[22px]' : 'text-[17px]'}`, 'data-testid': 'briefing-story-title' }, item.title),
    ...parts(item),
    slot,
  );
}

// The note where it applies, then the edition: its date, the ticker and the stories in edition order.
function editionNodes(edition: Edition | null, now: Date): HTMLElement[] {
  const shown = showsNote(edition, now) ? [note()] : [];
  if (!edition) return shown;
  return [...shown, dateLine(edition.date), ticker(edition.ticker), ...edition.stories.map((item, index) => story(item, index === 0))];
}

// The loading state (artboard 04): a static ring hidden from assistive technology, and the words (role status).
function loadingState(): HTMLElement {
  return el(
    'div',
    { class: 'flex flex-col items-center gap-[12px] px-[16px] py-[56px] text-[15px] text-[#3D424C]', 'data-testid': 'briefing-loading', role: 'status' },
    el('div', { class: 'size-[36px] rotate-45 rounded-full border-[4px] border-[#D9DCE1] border-t-[#1F4FD1]', 'aria-hidden': 'true' }),
    el('span', {}, 'Loading the briefing…'),
  );
}

// The Offline banner or the Error state above the edition; nothing online.
function stateNodes(state: Mode, error: HTMLElement): HTMLElement[] {
  if (state === 'online') return [];
  return [state === 'offline' ? offlineBanner(OFFLINE_BRIEFING) : error];
}

// The Briefing panel and read, which the shell calls at each selection of the tab. Only the latest read draws.
// Online the fresh edition is drawn (or the note alone when none is published); offline or error the kept
// edition is drawn under the banner or the Error state, and nothing more when no copy is kept.
export function briefingPanel(client: SupabaseClient): { panel: HTMLElement; read: () => void } {
  const status = el('div', {});
  const body = el('div', {}, loadingState());
  const panel = el('section', { class: 'flex flex-1 flex-col', 'aria-label': 'Briefing', 'data-testid': 'briefing-panel' }, status, body);
  const retry = retryButton();
  const error = errorState(retry);
  let latest = 0;
  const draw = ({ state, edition }: BriefingResult) => {
    status.replaceChildren(...stateNodes(state, error));
    body.replaceChildren(...(state === 'online' || edition ? editionNodes(edition, new Date()) : []));
    if (state !== 'online') announce(state === 'offline' ? OFFLINE_BRIEFING : ERROR);
  };
  const read = () => {
    const request = ++latest;
    void briefingRead(client).then((result) => {
      if (request === latest) draw(result);
    });
  };
  // Retry reads the edition again in place.
  retry.addEventListener('click', read);
  return { panel, read };
}
